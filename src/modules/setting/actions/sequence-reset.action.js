'use server';

import { revalidatePath } from 'next/cache';
import { resetSequenceCounterSchema } from '../schemas/setting.schema';
import { listAllSequenceStatuses } from '../services/sequence.service';
import { enforceRateLimit } from '@security/rate-limiter';
import { requirePagePermission } from '@security/rbac-guard';
import { sanitizePlainText } from '@security/sanitizer';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseAdminClient } from '@/supabase/admin';

export async function resetSingleSequenceAction(rawInput) {
  const parsed = resetSequenceCounterSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Parameter reset sequence tidak valid.',
    };
  }

  const rate = await enforceRateLimit('sequenceReset');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan reset sequence. Tunggu sesaat.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'setting',
    pagePath: '/setting/sequences',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const cleanPrefix = parsed.data.custom_prefix
      ? sanitizePlainText(parsed.data.custom_prefix).toUpperCase()
      : null;

    const { data, error } = await supabaseAdmin.rpc('reset_sequence_counter', {
      p_seq_key: parsed.data.seq_key,
      p_next_value: parsed.data.next_value,
      p_custom_prefix: cleanPrefix,
      p_pad_length: parsed.data.pad_length ?? null,
      p_actor_id: guard.admin.id,
    });

    if (error) {
      return {
        ok: false,
        error: 'Gagal mereset sequence. Pastikan migrasi 010_sequence_counters.sql sudah dijalankan di Supabase.',
      };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'setting',
      actionName: 'RESET_CUSTOM_SEQUENCE',
      targetTable: 'sequence_configs',
      targetId: parsed.data.seq_key,
      payloadDiff: data || parsed.data,
    });

    const refreshed = await listAllSequenceStatuses();
    revalidatePath('/setting/sequences');
    return { ok: true, sequences: refreshed };
  } catch {
    return { ok: false, error: 'Terjadi kesalahan saat mereset sequence.' };
  }
}

export async function resetAllSequencesAction() {
  const rate = await enforceRateLimit('sequenceReset');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan reset sequence. Tunggu sesaat.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'setting',
    pagePath: '/setting/sequences',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin.rpc('reset_all_sequences', {
      p_actor_id: guard.admin.id,
    });

    if (error) {
      return {
        ok: false,
        error: 'Gagal mereset seluruh sequence. Pastikan migrasi 010 sudah dijalankan di Supabase.',
      };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'setting',
      actionName: 'RESET_ALL_SEQUENCES',
      targetTable: 'sequence_configs',
      targetId: 'ALL',
      payloadDiff: data || {},
    });

    const refreshed = await listAllSequenceStatuses();
    revalidatePath('/setting/sequences');
    return { ok: true, sequences: refreshed };
  } catch {
    return { ok: false, error: 'Terjadi kesalahan saat mereset semua sequence.' };
  }
}
