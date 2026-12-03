'use server';

import { revalidatePath } from 'next/cache';
import { deleteJournalEntrySchema } from '../schemas/accounting.schema';
import { enforceRateLimit } from '@security/rate-limiter';
import { requirePagePermission } from '@security/rbac-guard';
import { sanitizePlainText } from '@security/sanitizer';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseAdminClient } from '@/supabase/admin';

const JOURNAL_PAGE_MAP = {
  general: '/accounting/journal',
  adjusting: '/accounting/adjusting',
  correcting: '/accounting/correction',
};

export async function deleteJournalEntryAction(rawInput) {
  const parsed = deleteJournalEntrySchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Parameter penghapusan jurnal tidak valid.' };
  }

  const rate = await enforceRateLimit('hardDelete');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan penghapusan. Tunggu sesaat.' };
  }

  const pagePath = JOURNAL_PAGE_MAP[parsed.data.kind] || '/accounting/journal';
  const guard = await requirePagePermission({
    moduleId: 'accounting',
    pagePath,
    action: 'delete',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin.rpc('delete_journal_entry', {
      p_kind: parsed.data.kind,
      p_id: parsed.data.entry_id,
      p_actor_id: guard.admin.id,
    });

    if (error) {
      return {
        ok: false,
        error: 'Gagal menghapus jurnal berantai. Pastikan migrasi 009 sudah dijalankan di Supabase.',
      };
    }

    const proofPaths = data?.cascade?.proof_storage_paths;
    if (Array.isArray(proofPaths) && proofPaths.length > 0) {
      try {
        await supabaseAdmin.storage.from('payment-proofs').remove(proofPaths);
      } catch {
        // Abaikan jika objek storage sudah tidak ada
      }
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'accounting',
      actionName: `HARD_DELETE_JOURNAL_${parsed.data.kind.toUpperCase()}`,
      targetTable:
        parsed.data.kind === 'adjusting'
          ? 'adjusting_entries'
          : parsed.data.kind === 'correcting'
            ? 'correcting_entries'
            : 'journal_entries',
      targetId: parsed.data.entry_id,
      payloadDiff: {
        ...data,
        reason: sanitizePlainText(parsed.data.reason || 'Dihapus manual oleh admin'),
      },
    });

    revalidatePath('/');
    revalidatePath('/finance');
    revalidatePath('/finance/transactions');
    revalidatePath('/finance/documents');
    revalidatePath('/accounting');
    revalidatePath('/accounting/journal');
    revalidatePath('/accounting/adjusting');
    revalidatePath('/accounting/correction');
    revalidatePath('/accounting/ledger');
    revalidatePath('/accounting/trial-balance');
    revalidatePath('/accounting/worksheet');
    revalidatePath('/accounting/reports');
    revalidatePath('/form');

    return { ok: true, result: data };
  } catch {
    return { ok: false, error: 'Terjadi kesalahan jaringan saat menghapus jurnal.' };
  }
}
