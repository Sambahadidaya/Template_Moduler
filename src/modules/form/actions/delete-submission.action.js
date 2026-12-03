'use server';

import { revalidatePath } from 'next/cache';
import { deleteFormSubmissionSchema } from '../schemas/form.schema';
import { enforceRateLimit } from '@security/rate-limiter';
import { requirePagePermission } from '@security/rbac-guard';
import { sanitizePlainText } from '@security/sanitizer';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseAdminClient } from '@/supabase/admin';

export async function deleteFormSubmissionAction(rawInput) {
  const parsed = deleteFormSubmissionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Parameter penghapusan responden tidak valid.' };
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
    const { data, error } = await supabaseAdmin.rpc('delete_form_submission', {
      p_id: parsed.data.submission_id,
      p_actor_id: guard.admin.id,
    });

    if (error) {
      return {
        ok: false,
        error: 'Gagal menghapus data responden berantai. Pastikan migrasi 009 sudah dijalankan di Supabase.',
      };
    }

    const proofPaths = Array.isArray(data?.proof_storage_paths) ? data.proof_storage_paths : [];
    if (proofPaths.length > 0) {
      try {
        await supabaseAdmin.storage.from('payment-proofs').remove(proofPaths);
      } catch {
        // Abaikan jika file bukti sudah terhapus
      }
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'form',
      actionName: 'HARD_DELETE_SUBMISSION_CASCADE',
      targetTable: 'form_submissions',
      targetId: parsed.data.submission_id,
      payloadDiff: {
        ...data,
        reason: sanitizePlainText(parsed.data.reason || 'Dihapus manual oleh admin'),
      },
    });

    revalidatePath('/');
    revalidatePath('/form');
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
    return { ok: false, error: 'Terjadi kesalahan saat menghapus data responden.' };
  }
}
