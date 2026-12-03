'use server';

import { revalidatePath } from 'next/cache';
import { verifyPaymentDecisionSchema } from '../schemas/finance.schema';
import { enforceRateLimit } from '@security/rate-limiter';
import { requirePagePermission } from '@security/rbac-guard';
import { sanitizePlainText } from '@security/sanitizer';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseServerClient } from '@/supabase/server';

/**
 * Verifikasi Bukti Pembayaran Responden (pending -> valid | rejected)
 * secara atomik menggunakan RPC verify_submission_atomic dilengkapi idempotency_key.
 */
export async function verifyPaymentSubmissionAction(rawInput) {
  const parsed = verifyPaymentDecisionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Data verifikasi tidak valid.' };
  }

  const rate = await enforceRateLimit('serverMutation');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan verifikasi.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'finance',
    pagePath: '/finance/pending',
    action: 'approve',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const cleanNotes = sanitizePlainText(parsed.data.notes || '');

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc('verify_submission_atomic', {
      p_submission_id: parsed.data.submission_id,
      p_idempotency_key: parsed.data.idempotency_key,
      p_actor_id: guard.admin.id,
      p_decision: parsed.data.decision,
      p_notes: cleanNotes || null,
    });

    if (error) {
      return { ok: false, error: 'Gagal memproses transaksi atomik verifikasi pembayaran.' };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'finance',
      actionName: `VERIFY_SUBMISSION_${parsed.data.decision.toUpperCase()}`,
      targetTable: 'form_submissions',
      targetId: parsed.data.submission_id,
      payloadDiff: data || {},
    });

    revalidatePath('/finance');
    revalidatePath('/finance/pending');
    revalidatePath('/finance/transactions');
    revalidatePath('/finance/documents');
    revalidatePath('/accounting');
    revalidatePath('/form');
    return { ok: true, result: data };
  } catch {
    return { ok: false, error: 'Terjadi kesalahan saat memverifikasi bukti pembayaran.' };
  }
}
