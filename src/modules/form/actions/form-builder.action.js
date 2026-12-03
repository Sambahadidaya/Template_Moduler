'use server';

import { revalidatePath } from 'next/cache';
import {
  deleteDynamicFormSchema,
  saveDynamicFormSchema,
  toggleDynamicFormStatusSchema,
} from '../schemas/form.schema';
import { createUniqueFormShortId } from '../services/slug.service';
import { uploadWebpToFormAssets } from '@modules/accounting/services/payment-method.service';
import { hardenAndConvertToWebP } from '@/services/image-processor.service';
import { enforceRateLimit } from '@security/rate-limiter';
import { requirePagePermission } from '@security/rbac-guard';
import { sanitizeMarkdownInput, sanitizePlainText } from '@security/sanitizer';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseAdminClient } from '@/supabase/admin';

async function uploadFormImageAsset(base64DataUrl, folder = 'headers') {
  const stripped = String(base64DataUrl || '').replace(
    /^data:image\/[a-zA-Z0-9+.-]+;base64,/,
    ''
  );
  const rawBuffer = Buffer.from(stripped, 'base64');
  const hardened = await hardenAndConvertToWebP(rawBuffer);

  const storagePath = `${folder}/${new Date().getFullYear()}/${hardened.sha256.slice(0, 20)}.webp`;
  await uploadWebpToFormAssets(storagePath, hardened.webpBuffer);

  return storagePath;
}

function buildSanitizedFieldConfig(fld) {
  const cfg = fld.config || {};
  if (fld.field_type === 'members') {
    return {
      min_members: Number(cfg.min_members ?? 1),
      max_members: Number(cfg.max_members ?? 5),
      sub_fields: (cfg.sub_fields || []).map((sf) => ({
        key: sanitizePlainText(sf.key),
        label: sanitizePlainText(sf.label),
        type: sf.type || 'text',
        is_required: Boolean(sf.is_required),
        options: Array.isArray(sf.options)
          ? sf.options.map((opt) => sanitizePlainText(opt))
          : [],
      })),
    };
  }

  if (fld.field_type === 'linear_scale') {
    return {
      min_scale: Number(cfg.min_scale ?? 1),
      max_scale: Number(cfg.max_scale ?? 5),
      min_label: sanitizePlainText(cfg.min_label || ''),
      max_label: sanitizePlainText(cfg.max_label || ''),
    };
  }

  return {};
}

export async function saveDynamicFormAction(rawInput) {
  const parsed = saveDynamicFormSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Konfigurasi formulir tidak valid.',
    };
  }

  const rate = await enforceRateLimit('serverMutation');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan penyimpanan formulir.' };
  }

  const isEditing = Boolean(parsed.data.id);
  const guard = await requirePagePermission({
    moduleId: 'form',
    pagePath: '/form',
    action: isEditing ? 'edit' : 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const cleanTitle = sanitizePlainText(parsed.data.title);
  const cleanMd = sanitizeMarkdownInput(parsed.data.description_md);

  let headerImagePath = parsed.data.clear_header_image
    ? null
    : parsed.data.header_image_path || null;

  if (parsed.data.header_image_base64 && !parsed.data.clear_header_image) {
    try {
      headerImagePath = await uploadFormImageAsset(parsed.data.header_image_base64, 'headers');
    } catch (err) {
      return {
        ok: false,
        error: err?.message || 'Gambar header formulir tidak valid atau melebihi batas ukuran.',
      };
    }
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();

    // Validasi eksplisit custom_slug terhadap formulir LAIN (tidak bentrok dengan dirinya sendiri saat Edit)
    if (parsed.data.custom_slug) {
      let slugCheckQuery = supabaseAdmin
        .from('dynamic_forms')
        .select('id, title')
        .or(`custom_slug.eq.${parsed.data.custom_slug},short_id.eq.${parsed.data.custom_slug}`);

      if (isEditing) {
        slugCheckQuery = slugCheckQuery.neq('id', parsed.data.id);
      }

      const { data: slugConflict } = await slugCheckQuery.limit(1);
      if (Array.isArray(slugConflict) && slugConflict.length > 0) {
        return {
          ok: false,
          error: `Custom Slug "${parsed.data.custom_slug}" sudah dipakai oleh formulir "${slugConflict[0].title}".`,
        };
      }
    }

    const isStandardForm = parsed.data.form_type === 'standard';

    // Sinkronisasi daftar COA metode pembayaran dari tabel payment_methods yang dipilih (khusus formulir pembayaran)
    let syncedCoaIds = isStandardForm ? [] : [...(parsed.data.allowed_payment_coa_ids || [])];
    if (!isStandardForm && parsed.data.allowed_payment_method_ids.length > 0) {
      const { data: pmRows } = await supabaseAdmin
        .from('payment_methods')
        .select('id, coa_id')
        .in('id', parsed.data.allowed_payment_method_ids);

      if (Array.isArray(pmRows) && pmRows.length > 0) {
        syncedCoaIds = Array.from(new Set(pmRows.map((r) => r.coa_id).filter(Boolean)));
      }
    }

    const enableQty = isStandardForm ? false : Boolean(parsed.data.enable_qty);
    const commonPayload = {
      form_type: isStandardForm ? 'standard' : 'payment',
      custom_slug: parsed.data.custom_slug || null,
      title: cleanTitle,
      description_md: cleanMd,
      header_image_path: headerImagePath,
      unit_amount: isStandardForm ? '0.00' : parsed.data.unit_amount,
      enable_qty: enableQty,
      allow_variable_qty: enableQty,
      max_qty: enableQty ? parsed.data.max_qty : 1,
      require_payment_proof: isStandardForm ? false : parsed.data.require_payment_proof,
      discount_type: isStandardForm ? 'none' : parsed.data.discount_type,
      discount_value:
        isStandardForm || parsed.data.discount_type === 'none'
          ? '0.00'
          : parsed.data.discount_value,
      discount_mode: isStandardForm ? 'accounting' : parsed.data.discount_mode,
      discount_coa_id:
        !isStandardForm &&
        parsed.data.discount_type !== 'none' &&
        parsed.data.discount_mode === 'accounting'
          ? parsed.data.discount_coa_id || null
          : null,
      compare_at_amount: isStandardForm ? null : parsed.data.compare_at_amount || null,
      revenue_coa_id: isStandardForm ? null : parsed.data.revenue_coa_id || null,
      allowed_payment_method_ids: isStandardForm ? [] : parsed.data.allowed_payment_method_ids,
      allowed_payment_coa_ids: syncedCoaIds,
      is_published: parsed.data.is_published,
      updated_at: new Date().toISOString(),
    };

    let savedForm = null;
    let formErr = null;

    if (isEditing) {
      // Mode Edit: gunakan UPDATE langsung berdasarkan id agar short_id & created_by tetap utuh
      const updateRes = await supabaseAdmin
        .from('dynamic_forms')
        .update(commonPayload)
        .eq('id', parsed.data.id)
        .select()
        .single();

      savedForm = updateRes.data;
      formErr = updateRes.error;
    } else {
      // Mode Buat Baru: gunakan INSERT lengkap dengan short_id unik baru
      const insertRes = await supabaseAdmin
        .from('dynamic_forms')
        .insert({
          ...commonPayload,
          short_id: createUniqueFormShortId(),
          created_by: guard.admin.id,
        })
        .select()
        .single();

      savedForm = insertRes.data;
      formErr = insertRes.error;
    }

    if (formErr || !savedForm) {
      if (String(formErr?.code || '') === '23505') {
        return {
          ok: false,
          error: 'Custom Slug URL tersebut sudah terpakai oleh formulir lain. Gunakan slug berbeda.',
        };
      }
      return {
        ok: false,
        error:
          formErr?.message ||
          'Gagal menyimpan perubahan formulir. Pastikan skrip migrasi 014 sudah dijalankan di Supabase.',
      };
    }

    const { error: delFieldsErr } = await supabaseAdmin
      .from('form_fields')
      .delete()
      .eq('form_id', savedForm.id);

    if (delFieldsErr) {
      return {
        ok: false,
        error: 'Gagal memperbarui susunan pertanyaan formulir.',
      };
    }

    const fieldRows = parsed.data.fields.map((fld, index) => ({
      form_id: savedForm.id,
      field_key: fld.field_key,
      label: sanitizePlainText(fld.label),
      description: sanitizePlainText(fld.description || '') || null,
      placeholder: sanitizePlainText(fld.placeholder || ''),
      field_type: fld.field_type,
      options_json: (fld.options || []).map((opt) => sanitizePlainText(opt)),
      config_json: buildSanitizedFieldConfig(fld),
      is_required: fld.field_type === 'section' ? false : Boolean(fld.is_required),
      sort_order: index + 1,
    }));

    const { error: fieldsErr } = await supabaseAdmin.from('form_fields').insert(fieldRows);
    if (fieldsErr) {
      return {
        ok: false,
        error:
          'Gagal menyimpan daftar pertanyaan formulir. Pastikan migrasi 013 sudah dijalankan di Supabase.',
      };
    }

    const publicSlug = savedForm.custom_slug || savedForm.short_id;

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'form',
      actionName: isEditing ? 'UPDATE_DYNAMIC_FORM' : 'CREATE_DYNAMIC_FORM',
      targetTable: 'dynamic_forms',
      targetId: savedForm.id,
      payloadDiff: {
        title: cleanTitle,
        form_type: savedForm.form_type || 'payment',
        slug: publicSlug,
        is_published: savedForm.is_published,
        discount_type: savedForm.discount_type,
        require_payment_proof: savedForm.require_payment_proof,
      },
    });

    revalidatePath('/form');
    revalidatePath('/form/builder/new');
    revalidatePath(`/form/builder/${savedForm.id}`);
    revalidatePath(`/form/responses/${savedForm.id}`);
    revalidatePath(`/f/${publicSlug}`);
    return { ok: true, form: savedForm, isEditing };
  } catch {
    return { ok: false, error: 'Terjadi kesalahan saat menyimpan formulir.' };
  }
}

export async function toggleDynamicFormStatusAction(rawInput) {
  const parsed = toggleDynamicFormStatusSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Parameter status formulir tidak valid.' };
  }

  const rate = await enforceRateLimit('serverMutation');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan perubahan status.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'form',
    pagePath: '/form',
    action: 'edit',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin
      .from('dynamic_forms')
      .update({
        is_published: parsed.data.is_published,
        updated_at: new Date().toISOString(),
      })
      .eq('id', parsed.data.form_id)
      .select('id, title, short_id, custom_slug, is_published')
      .single();

    if (error || !data) {
      return { ok: false, error: 'Gagal mengubah status aktif formulir.' };
    }

    const slug = data.custom_slug || data.short_id;

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'form',
      actionName: data.is_published ? 'ACTIVATE_DYNAMIC_FORM' : 'DEACTIVATE_DYNAMIC_FORM',
      targetTable: 'dynamic_forms',
      targetId: data.id,
      payloadDiff: { title: data.title, slug, is_published: data.is_published },
    });

    revalidatePath('/form');
    revalidatePath('/form/builder/new');
    revalidatePath(`/form/builder/${data.id}`);
    revalidatePath(`/f/${slug}`);
    return { ok: true, form: data };
  } catch {
    return { ok: false, error: 'Terjadi kesalahan saat mengubah status formulir.' };
  }
}

export async function deleteDynamicFormAction(rawInput) {
  const parsed = deleteDynamicFormSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Parameter penghapusan formulir tidak valid.' };
  }

  const rate = await enforceRateLimit('hardDelete');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan penghapusan. Tunggu sesaat.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'form',
    pagePath: '/form',
    action: 'delete',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin.rpc('delete_dynamic_form', {
      p_id: parsed.data.form_id,
      p_actor_id: guard.admin.id,
    });

    if (error) {
      return {
        ok: false,
        error:
          'Gagal menghapus formulir secara permanen. Pastikan migrasi 013 sudah dijalankan di Supabase.',
      };
    }

    const proofPaths = Array.isArray(data?.proof_storage_paths) ? data.proof_storage_paths : [];
    if (proofPaths.length > 0) {
      try {
        await supabaseAdmin.storage.from('payment-proofs').remove(proofPaths);
      } catch {
        // Abaikan jika file sudah terhapus
      }
    }

    const assetPaths = Array.isArray(data?.form_asset_paths) ? data.form_asset_paths : [];
    if (assetPaths.length > 0) {
      try {
        await supabaseAdmin.storage.from('form-assets').remove(assetPaths);
      } catch {
        // Abaikan jika file sudah terhapus
      }
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'form',
      actionName: 'HARD_DELETE_FORM_CASCADE',
      targetTable: 'dynamic_forms',
      targetId: parsed.data.form_id,
      payloadDiff: {
        ...data,
        reason: sanitizePlainText(parsed.data.reason || 'Dihapus permanen oleh admin'),
      },
    });

    revalidatePath('/');
    revalidatePath('/form');
    revalidatePath('/form/builder/new');
    revalidatePath('/form/responses/all');
    revalidatePath('/finance');
    revalidatePath('/finance/pending');
    revalidatePath('/finance/transactions');
    revalidatePath('/finance/documents');
    revalidatePath('/accounting');
    revalidatePath('/accounting/journal');
    revalidatePath('/accounting/ledger');
    revalidatePath('/accounting/trial-balance');
    revalidatePath('/accounting/worksheet');
    revalidatePath('/accounting/reports');

    return { ok: true, result: data };
  } catch {
    return { ok: false, error: 'Terjadi gangguan jaringan saat menghapus formulir.' };
  }
}
