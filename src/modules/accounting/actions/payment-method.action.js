'use server';

import { revalidatePath } from 'next/cache';
import {
  deletePaymentMethodSchema,
  paymentMethodSchema,
  togglePaymentMethodSchema,
} from '../schemas/accounting.schema';
import { uploadQrisImageToStorage } from '../services/payment-method.service';
import { enforceRateLimit } from '@security/rate-limiter';
import { requirePagePermission } from '@security/rbac-guard';
import { sanitizePlainText } from '@security/sanitizer';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseAdminClient } from '@/supabase/admin';

export async function savePaymentMethodAction(rawInput) {
  const parsed = paymentMethodSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Data metode pembayaran tidak valid.',
    };
  }

  const rate = await enforceRateLimit('serverMutation');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan penyimpanan. Coba sesaat lagi.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'accounting',
    pagePath: '/accounting/payment-methods',
    action: parsed.data.id ? 'edit' : 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const cleanName = sanitizePlainText(parsed.data.name);
  const cleanNumber =
    parsed.data.method_type === 'cash' || parsed.data.method_type === 'qris'
      ? sanitizePlainText(parsed.data.account_number || '') || null
      : sanitizePlainText(parsed.data.account_number || '');
  const cleanHolder =
    parsed.data.method_type === 'cash'
      ? null
      : sanitizePlainText(parsed.data.account_holder || '') || null;
  const cleanInstructions = sanitizePlainText(parsed.data.instructions || '') || null;

  let qrisPath =
    parsed.data.method_type === 'qris' && !parsed.data.clear_qris
      ? parsed.data.qris_image_path || null
      : null;

  if (parsed.data.method_type === 'qris' && parsed.data.qris_base64) {
    try {
      const uploaded = await uploadQrisImageToStorage(parsed.data.qris_base64, cleanName);
      qrisPath = uploaded.storagePath;
    } catch (err) {
      return {
        ok: false,
        error: err?.message || 'Gagal memproses gambar QRIS.',
      };
    }
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const payload = {
      name: cleanName,
      method_type: parsed.data.method_type,
      coa_id: parsed.data.coa_id,
      account_number: parsed.data.method_type === 'cash' ? null : cleanNumber,
      account_holder: cleanHolder,
      qris_image_path: parsed.data.method_type === 'qris' ? qrisPath : null,
      instructions: cleanInstructions,
      is_active: parsed.data.is_active,
      sort_order: parsed.data.sort_order,
      created_by: guard.admin.id,
      updated_at: new Date().toISOString(),
    };

    if (parsed.data.id) {
      delete payload.created_by;
      payload.id = parsed.data.id;
    }

    const { data, error } = await supabaseAdmin
      .from('payment_methods')
      .upsert(payload)
      .select('*, coa_accounts(id, code, name, account_type)')
      .single();

    if (error || !data) {
      return {
        ok: false,
        error: 'Gagal menyimpan metode pembayaran. Pastikan migrasi 013 sudah dijalankan di Supabase.',
      };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'accounting',
      actionName: parsed.data.id ? 'UPDATE_PAYMENT_METHOD' : 'CREATE_PAYMENT_METHOD',
      targetTable: 'payment_methods',
      targetId: data.id,
      payloadDiff: {
        name: cleanName,
        method_type: data.method_type,
        coa_id: data.coa_id,
        is_active: data.is_active,
      },
    });

    revalidatePath('/accounting/payment-methods');
    revalidatePath('/form');
    revalidatePath('/form/builder/new');
    return { ok: true, paymentMethod: data };
  } catch {
    return { ok: false, error: 'Terjadi kesalahan saat menyimpan metode pembayaran.' };
  }
}

export async function togglePaymentMethodActiveAction(rawInput) {
  const parsed = togglePaymentMethodSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Parameter status metode pembayaran tidak valid.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'accounting',
    pagePath: '/accounting/payment-methods',
    action: 'edit',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin
      .from('payment_methods')
      .update({
        is_active: parsed.data.is_active,
        updated_at: new Date().toISOString(),
      })
      .eq('id', parsed.data.id)
      .select()
      .single();

    if (error || !data) {
      return { ok: false, error: 'Gagal memperbarui status metode pembayaran.' };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'accounting',
      actionName: 'TOGGLE_PAYMENT_METHOD',
      targetTable: 'payment_methods',
      targetId: data.id,
      payloadDiff: { name: data.name, is_active: data.is_active },
    });

    revalidatePath('/accounting/payment-methods');
    revalidatePath('/form/builder/new');
    return { ok: true, paymentMethod: data };
  } catch {
    return { ok: false, error: 'Gagal mengubah status metode pembayaran.' };
  }
}

export async function deletePaymentMethodAction(rawInput) {
  const parsed = deletePaymentMethodSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'ID metode pembayaran tidak valid.' };
  }

  const rate = await enforceRateLimit('hardDelete');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan penghapusan. Tunggu sesaat.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'accounting',
    pagePath: '/accounting/payment-methods',
    action: 'delete',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data: existing } = await supabaseAdmin
      .from('payment_methods')
      .select('*')
      .eq('id', parsed.data.id)
      .maybeSingle();

    if (!existing) {
      return { ok: false, error: 'Metode pembayaran tidak ditemukan.' };
    }

    const { error } = await supabaseAdmin
      .from('payment_methods')
      .delete()
      .eq('id', parsed.data.id);

    if (error) {
      return {
        ok: false,
        error: 'Metode pembayaran sedang digunakan pada data transaksi. Nonaktifkan saja jika tidak ingin ditampilkan lagi.',
      };
    }

    if (existing.qris_image_path) {
      try {
        await supabaseAdmin.storage.from('form-assets').remove([existing.qris_image_path]);
      } catch {
        // Abaikan bila berkas sudah tidak ada
      }
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'accounting',
      actionName: 'DELETE_PAYMENT_METHOD',
      targetTable: 'payment_methods',
      targetId: existing.id,
      payloadDiff: { name: existing.name, method_type: existing.method_type },
    });

    revalidatePath('/accounting/payment-methods');
    revalidatePath('/form/builder/new');
    return { ok: true };
  } catch {
    return { ok: false, error: 'Terjadi kesalahan saat menghapus metode pembayaran.' };
  }
}
