'use server';

import { revalidatePath } from 'next/cache';
import { coaAccountSchema, deleteCoaAccountSchema } from '../schemas/accounting.schema';
import { enforceRateLimit } from '@security/rate-limiter';
import { requirePagePermission } from '@security/rbac-guard';
import { sanitizePlainText } from '@security/sanitizer';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseAdminClient } from '@/supabase/admin';

function revalidateCoaDependentPaths() {
  revalidatePath('/accounting');
  revalidatePath('/accounting/coa');
  revalidatePath('/accounting/payment-methods');
  revalidatePath('/accounting/journal');
  revalidatePath('/accounting/adjusting');
  revalidatePath('/accounting/correction');
  revalidatePath('/accounting/ledger');
  revalidatePath('/accounting/trial-balance');
  revalidatePath('/accounting/worksheet');
  revalidatePath('/accounting/reports');
  revalidatePath('/form');
  revalidatePath('/form/builder/new');
}

export async function saveCoaAccountAction(rawInput) {
  const parsed = coaAccountSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Data akun COA tidak valid.' };
  }

  const rate = await enforceRateLimit('serverMutation');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan penyimpanan. Coba sesaat lagi.' };
  }

  const isEditing = Boolean(parsed.data.id);
  const guard = await requirePagePermission({
    moduleId: 'accounting',
    pagePath: '/accounting/coa',
    action: isEditing ? 'edit' : 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const cleanAccount = {
    code: sanitizePlainText(parsed.data.code),
    name: sanitizePlainText(parsed.data.name),
    account_type: parsed.data.account_type,
    normal_balance: parsed.data.normal_balance,
    is_payment_method: Boolean(parsed.data.is_payment_method),
    is_active: Boolean(parsed.data.is_active),
    sort_order: parsed.data.sort_order,
    updated_at: new Date().toISOString(),
  };

  if (isEditing) {
    cleanAccount.id = parsed.data.id;
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();

    // Cek duplikasi kode akun terhadap akun lain
    let dupQuery = supabaseAdmin
      .from('coa_accounts')
      .select('id, code, name')
      .eq('code', cleanAccount.code);

    if (isEditing) {
      dupQuery = dupQuery.neq('id', parsed.data.id);
    }

    const { data: dupRow } = await dupQuery.maybeSingle();
    if (dupRow) {
      return {
        ok: false,
        error: `Kode akun "${cleanAccount.code}" sudah digunakan oleh akun "${dupRow.name}".`,
      };
    }

    const { data, error } = await supabaseAdmin
      .from('coa_accounts')
      .upsert(cleanAccount)
      .select()
      .single();

    if (error || !data) {
      return { ok: false, error: 'Gagal menyimpan akun COA. Pastikan kode akun unik.' };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'accounting',
      actionName: isEditing ? 'UPDATE_COA_ACCOUNT' : 'CREATE_COA_ACCOUNT',
      targetTable: 'coa_accounts',
      targetId: data.id,
      payloadDiff: {
        code: data.code,
        name: data.name,
        account_type: data.account_type,
        normal_balance: data.normal_balance,
        is_payment_method: data.is_payment_method,
        is_active: data.is_active,
      },
    });

    revalidateCoaDependentPaths();
    return { ok: true, account: data };
  } catch {
    return { ok: false, error: 'Terjadi gangguan jaringan saat menyimpan COA.' };
  }
}

export async function deleteCoaAccountAction(rawInput) {
  const parsed = deleteCoaAccountSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'ID akun COA tidak valid.' };
  }

  const rate = await enforceRateLimit('hardDelete');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan penghapusan. Tunggu sesaat.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'accounting',
    pagePath: '/accounting/coa',
    action: 'delete',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data: existing } = await supabaseAdmin
      .from('coa_accounts')
      .select('id, code, name, account_type, normal_balance')
      .eq('id', parsed.data.id)
      .maybeSingle();

    if (!existing) {
      return { ok: false, error: 'Akun COA tidak ditemukan.' };
    }

    // Periksa referensi integritas akuntansi sebelum hapus permanen
    const usageChecks = await Promise.all([
      supabaseAdmin
        .from('journal_lines')
        .select('id', { count: 'exact', head: true })
        .eq('coa_id', existing.id),
      supabaseAdmin
        .from('adjusting_lines')
        .select('id', { count: 'exact', head: true })
        .eq('coa_id', existing.id),
      supabaseAdmin
        .from('correcting_lines')
        .select('id', { count: 'exact', head: true })
        .eq('coa_id', existing.id),
      supabaseAdmin
        .from('finance_transactions')
        .select('id', { count: 'exact', head: true })
        .or(`payment_coa_id.eq.${existing.id},counterpart_coa_id.eq.${existing.id}`),
      supabaseAdmin
        .from('payment_methods')
        .select('id', { count: 'exact', head: true })
        .eq('coa_id', existing.id),
      supabaseAdmin
        .from('dynamic_forms')
        .select('id', { count: 'exact', head: true })
        .or(`revenue_coa_id.eq.${existing.id},discount_coa_id.eq.${existing.id}`),
      supabaseAdmin
        .from('form_submissions')
        .select('id', { count: 'exact', head: true })
        .eq('payment_coa_id', existing.id),
    ]);

    const labels = [
      'Jurnal Umum',
      'Jurnal Penyesuaian',
      'Jurnal Koreksi',
      'Transaksi Finance',
      'Master Metode Pembayaran',
      'Formulir Publik',
      'Data Responden Formulir',
    ];

    const usedIn = [];
    usageChecks.forEach((res, idx) => {
      if (!res.error && (res.count ?? 0) > 0) {
        usedIn.push(labels[idx]);
      }
    });

    if (usedIn.length > 0) {
      return {
        ok: false,
        error: `Akun "${existing.code} — ${existing.name}" tidak dapat dihapus karena masih digunakan pada: ${usedIn.join(', ')}. Silakan nonaktifkan akun melalui tombol Edit agar integritas laporan keuangan tetap terjaga.`,
      };
    }

    const { error: deleteErr } = await supabaseAdmin
      .from('coa_accounts')
      .delete()
      .eq('id', existing.id);

    if (deleteErr) {
      return {
        ok: false,
        error:
          'Akun COA tidak dapat dihapus karena masih direferensikan oleh data transaksi atau pengaturan akuntansi. Nonaktifkan akun melalui Edit sebagai gantinya.',
      };
    }

    // Catat tombstone agar klien offline WatermelonDB ikut menghapus akun ini saat sinkronisasi
    await supabaseAdmin.from('deleted_records').insert({
      table_name: 'coa_accounts',
      record_id: existing.id,
      deleted_by: guard.admin.id,
    });

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'accounting',
      actionName: 'DELETE_COA_ACCOUNT',
      targetTable: 'coa_accounts',
      targetId: existing.id,
      payloadDiff: {
        code: existing.code,
        name: existing.name,
        account_type: existing.account_type,
        normal_balance: existing.normal_balance,
      },
    });

    revalidateCoaDependentPaths();
    return { ok: true, deletedId: existing.id };
  } catch {
    return { ok: false, error: 'Terjadi kesalahan jaringan saat menghapus akun COA.' };
  }
}
