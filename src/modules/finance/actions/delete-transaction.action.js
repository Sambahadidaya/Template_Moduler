'use server';

import { revalidatePath } from 'next/cache';
import {
  deleteFinanceTransactionSchema,
  previewDeleteImpactSchema,
} from '../schemas/finance.schema';
import { enforceRateLimit } from '@security/rate-limiter';
import { requirePagePermission } from '@security/rbac-guard';
import { sanitizePlainText } from '@security/sanitizer';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseAdminClient } from '@/supabase/admin';

const PERMISSION_MAP = {
  finance_transaction: { moduleId: 'finance', pagePath: '/finance/transactions' },
  journal_entry: { moduleId: 'accounting', pagePath: '/accounting/journal' },
  adjusting_entry: { moduleId: 'accounting', pagePath: '/accounting/adjusting' },
  correcting_entry: { moduleId: 'accounting', pagePath: '/accounting/correction' },
  form_submission: { moduleId: 'form', pagePath: '/form' },
  dynamic_form: { moduleId: 'form', pagePath: '/form' },
};

export async function previewDeleteImpactAction(rawInput) {
  const parsed = previewDeleteImpactSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Parameter pratinjau penghapusan tidak valid.' };
  }

  const targetPerm = PERMISSION_MAP[parsed.data.kind];
  const guard = await requirePagePermission({
    moduleId: targetPerm.moduleId,
    pagePath: targetPerm.pagePath,
    action: 'delete',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin.rpc('preview_delete_impact', {
      p_kind: parsed.data.kind,
      p_id: parsed.data.id,
    });

    if (error || !data) {
      return {
        ok: true,
        entityLabel: '',
        impactItems: [
          'Seluruh entitas yang terhubung pada Finance, Jurnal Akuntansi, Buku Besar, Laporan Keuangan, dan Data Responden akan ikut terhapus secara permanen.',
        ],
      };
    }

    return {
      ok: true,
      entityLabel: data.entity_label || '',
      impactItems: Array.isArray(data.impact_items) ? data.impact_items : [],
    };
  } catch {
    return {
      ok: true,
      entityLabel: '',
      impactItems: [
        'Data terkait pada halaman lain akan ikut dihapus secara berantai.',
      ],
    };
  }
}

export async function deleteFinanceTransactionAction(rawInput) {
  const parsed = deleteFinanceTransactionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Permintaan hapus transaksi tidak valid.' };
  }

  const rate = await enforceRateLimit('hardDelete');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan penghapusan. Tunggu sesaat.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'finance',
    pagePath: '/finance/transactions',
    action: 'delete',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin.rpc('delete_finance_transaction', {
      p_id: parsed.data.transaction_id,
      p_actor_id: guard.admin.id,
    });

    if (error) {
      return {
        ok: false,
        error: 'Gagal menghapus transaksi berantai. Pastikan migrasi 009 sudah dijalankan di Supabase.',
      };
    }

    const proofPaths = Array.isArray(data?.proof_storage_paths) ? data.proof_storage_paths : [];
    if (proofPaths.length > 0) {
      try {
        await supabaseAdmin.storage.from('payment-proofs').remove(proofPaths);
      } catch {
        // Abaikan jika objek di storage sudah tidak ada
      }
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'finance',
      actionName: 'HARD_DELETE_FINANCE_CASCADE',
      targetTable: 'finance_transactions',
      targetId: parsed.data.transaction_id,
      payloadDiff: {
        ...data,
        reason: sanitizePlainText(parsed.data.reason || 'Dihapus manual oleh admin'),
      },
    });

    revalidatePath('/');
    revalidatePath('/finance');
    revalidatePath('/finance/transactions');
    revalidatePath('/finance/pending');
    revalidatePath('/finance/documents');
    revalidatePath('/accounting');
    revalidatePath('/accounting/journal');
    revalidatePath('/accounting/correction');
    revalidatePath('/accounting/ledger');
    revalidatePath('/accounting/trial-balance');
    revalidatePath('/accounting/worksheet');
    revalidatePath('/accounting/reports');
    revalidatePath('/form');

    return { ok: true, result: data };
  } catch {
    return { ok: false, error: 'Terjadi gangguan jaringan saat menghapus transaksi.' };
  }
}
