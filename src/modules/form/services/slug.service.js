import { generateShortSlug } from '@/lib/id-generator';
import { createSupabaseAdminClient } from '@/supabase/admin';
import { getCoaAccounts } from '@modules/accounting/services/accounting.service';
import {
  createFormAssetSignedUrl,
  listPaymentMethods,
} from '@modules/accounting/services/payment-method.service';

export function buildPublicFormPath(form) {
  return `/f/${form.custom_slug || form.short_id}`;
}

export function createUniqueFormShortId() {
  return generateShortSlug();
}

/**
 * Membaca pengaturan Tema & Latar Halaman Publik Global yang berlaku untuk seluruh form /f/[slug].
 */
export async function getGlobalPublicFormTheme() {
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin
      .from('form_public_theme_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    if (!error && data) {
      const themeConfig =
        data.theme_json && typeof data.theme_json === 'object' ? data.theme_json : {};
      const bgPath = data.bg_image_path || themeConfig.bg_image_path || null;
      const bgSignedUrl = bgPath ? await createFormAssetSignedUrl(bgPath, 7200) : null;

      return {
        themeConfig,
        bgImagePath: bgPath,
        bgSignedUrl,
        updatedAt: data.updated_at || null,
      };
    }
  } catch {
    // Fallback default bila tabel belum dimigrasikan
  }

  return {
    themeConfig: { base_mode: 'default' },
    bgImagePath: null,
    bgSignedUrl: null,
    updatedAt: null,
  };
}

function normalizeFormFields(rawFields = []) {
  return (rawFields || [])
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((fld) => ({
      ...fld,
      description: fld.description || '',
      options: Array.isArray(fld.options_json) ? fld.options_json : [],
      config: fld.config_json && typeof fld.config_json === 'object' ? fld.config_json : {},
    }));
}

export async function listPublishedAndDraftForms() {
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const [{ data, error }, { data: subStats }] = await Promise.all([
      supabaseAdmin
        .from('dynamic_forms')
        .select('*, form_fields(*)')
        .order('created_at', { ascending: false }),
      supabaseAdmin
        .from('form_submissions')
        .select('form_id, status'),
    ]);

    if (!error && Array.isArray(data)) {
      const statsByForm = new Map();
      if (Array.isArray(subStats)) {
        for (const row of subStats) {
          if (!statsByForm.has(row.form_id)) {
            statsByForm.set(row.form_id, { total: 0, valid: 0, pending: 0 });
          }
          const entry = statsByForm.get(row.form_id);
          entry.total += 1;
          if (row.status === 'valid') entry.valid += 1;
          if (row.status === 'pending') entry.pending += 1;
        }
      }

      const hydrated = await Promise.all(
        data.map(async (f) => {
          const st = statsByForm.get(f.id) || { total: 0, valid: 0, pending: 0 };
          const pageTheme =
            f.page_theme_json && typeof f.page_theme_json === 'object' ? f.page_theme_json : {};

          const [headerUrl, bgUrl] = await Promise.all([
            f.header_image_path ? createFormAssetSignedUrl(f.header_image_path, 7200) : null,
            pageTheme.bg_image_path ? createFormAssetSignedUrl(pageTheme.bg_image_path, 7200) : null,
          ]);

          return {
            ...f,
            form_type: f.form_type === 'standard' ? 'standard' : 'payment',
            enable_qty:
              typeof f.enable_qty === 'boolean' ? f.enable_qty : Boolean(f.allow_variable_qty),
            require_payment_proof:
              typeof f.require_payment_proof === 'boolean' ? f.require_payment_proof : true,
            discount_type: f.discount_type || 'none',
            discount_value: f.discount_value || '0.00',
            discount_mode: f.discount_mode || 'accounting',
            page_theme_json: pageTheme,
            header_signed_url: headerUrl,
            bg_signed_url: bgUrl,
            total_submissions: st.total,
            valid_count: st.valid,
            pending_count: st.pending,
            fields: normalizeFormFields(f.form_fields || []),
          };
        })
      );

      return hydrated;
    }
  } catch {
    // Kembalikan array kosong bila gagal memuat
  }
  return [];
}

export async function resolvePublicFormBySlug(slugOrId, { includeInactive = false } = {}) {
  const cleanSlug = String(slugOrId || '').trim().toLowerCase();
  if (!cleanSlug) return null;

  const [activePaymentMethods, paymentCoas] = await Promise.all([
    listPaymentMethods({ onlyActive: true }),
    getCoaAccounts({ onlyPaymentMethods: true }),
  ]);

  const attachPaymentAndAssets = async (form) => {
    const allowedMethodSet = new Set(form.allowed_payment_method_ids || []);
    const allowedCoaSet = new Set(form.allowed_payment_coa_ids || []);

    let resolvedMethods = [];

    if (activePaymentMethods.length > 0) {
      if (allowedMethodSet.size > 0) {
        resolvedMethods = activePaymentMethods.filter((m) => allowedMethodSet.has(m.id));
      } else if (allowedCoaSet.size > 0) {
        resolvedMethods = activePaymentMethods.filter((m) => allowedCoaSet.has(m.coa_id));
      } else {
        resolvedMethods = activePaymentMethods;
      }
    }

    // Fallback kompatibilitas bila tabel payment_methods belum diisi pada formulir lama
    if (resolvedMethods.length === 0 && paymentCoas.length > 0) {
      const filteredCoas = paymentCoas.filter(
        (c) => allowedCoaSet.size === 0 || allowedCoaSet.has(c.id)
      );
      resolvedMethods = (filteredCoas.length > 0 ? filteredCoas : paymentCoas).map((c) => ({
        id: c.id,
        is_legacy_coa: true,
        name: c.name,
        method_type: c.name.toLowerCase().includes('tunai') || c.name.toLowerCase().includes('kas')
          ? 'cash'
          : 'bank_transfer',
        coa_id: c.id,
        account_number: null,
        account_holder: null,
        qris_signed_url: null,
        instructions: null,
      }));
    }

    const pageTheme =
      form.page_theme_json && typeof form.page_theme_json === 'object'
        ? form.page_theme_json
        : {};

    const [headerUrl, bgUrl] = await Promise.all([
      form.header_image_path ? createFormAssetSignedUrl(form.header_image_path, 7200) : null,
      pageTheme.bg_image_path ? createFormAssetSignedUrl(pageTheme.bg_image_path, 7200) : null,
    ]);

    return {
      ...form,
      form_type: form.form_type === 'standard' ? 'standard' : 'payment',
      enable_qty:
        typeof form.enable_qty === 'boolean' ? form.enable_qty : Boolean(form.allow_variable_qty),
      require_payment_proof:
        typeof form.require_payment_proof === 'boolean' ? form.require_payment_proof : true,
      discount_type: form.discount_type || 'none',
      discount_value: form.discount_value || '0.00',
      discount_mode: form.discount_mode || 'accounting',
      page_theme_json: pageTheme,
      header_signed_url: headerUrl,
      bg_signed_url: bgUrl,
      paymentOptions: resolvedMethods,
    };
  };

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      cleanSlug
    );
    const orCondition = isUuid
      ? `id.eq.${cleanSlug},short_id.eq.${cleanSlug},custom_slug.eq.${cleanSlug}`
      : `short_id.eq.${cleanSlug},custom_slug.eq.${cleanSlug}`;

    let query = supabaseAdmin
      .from('dynamic_forms')
      .select('*, form_fields(*)')
      .or(orCondition)
      .limit(1);

    if (!includeInactive) {
      query = query.eq('is_published', true);
    }

    const { data: rows } = await query;

    if (rows && rows[0]) {
      const f = rows[0];
      return attachPaymentAndAssets({
        ...f,
        fields: normalizeFormFields(f.form_fields || []),
      });
    }
  } catch {
    // Kembalikan null
  }

  return null;
}

export async function listResponsesForForm(formIdOrAll = 'all') {
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    let query = supabaseAdmin
      .from('form_submissions')
      .select('*, dynamic_forms(id, title, form_type, custom_slug, short_id), coa_accounts(name, code), payment_methods(name, method_type)')
      .order('submitted_at', { ascending: false });

    if (formIdOrAll && formIdOrAll !== 'all') {
      query = query.eq('form_id', formIdOrAll);
    }

    let { data, error } = await query;

    // Fallback bila migrasi 013 (payment_methods) belum dijalankan
    if (error) {
      let legacyQuery = supabaseAdmin
        .from('form_submissions')
        .select('*, dynamic_forms(id, title, custom_slug, short_id), coa_accounts(name, code)')
        .order('submitted_at', { ascending: false });

      if (formIdOrAll && formIdOrAll !== 'all') {
        legacyQuery = legacyQuery.eq('form_id', formIdOrAll);
      }
      const retry = await legacyQuery;
      data = retry.data;
      error = retry.error;
    }

    if (!error && Array.isArray(data)) {
      return data.map((r) => ({
        ...r,
        form_title: r.dynamic_forms?.title || '-',
        form_type: r.dynamic_forms?.form_type === 'standard' ? 'standard' : 'payment',
        payment_method_name:
          r.dynamic_forms?.form_type === 'standard'
            ? '-'
            : r.payment_methods?.name || r.coa_accounts?.name || '-',
        coa_label: r.coa_accounts?.code
          ? `${r.coa_accounts.code} — ${r.coa_accounts.name}`
          : r.coa_accounts?.name || '-',
      }));
    }
  } catch {
    // Kembalikan array kosong
  }

  return [];
}
