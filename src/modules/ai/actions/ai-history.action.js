'use server';

import { revalidatePath } from 'next/cache';
import { enforceRateLimit } from '@security/rate-limiter';
import { requirePagePermission } from '@security/rbac-guard';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseAdminClient } from '@/supabase/admin';
import { aiHistoryFilterSchema, aiHistoryPurgeSchema } from '../schemas/ai.schema';
import { queryAiHistoryData } from '../services/ai-history.service';

function parsePurgeInput(rawInput) {
  const normalized =
    typeof rawInput === 'number' || typeof rawInput === 'string'
      ? { operator: 'older_than', days: Number(rawInput || 90) }
      : rawInput || { operator: 'older_than', days: 90 };

  const parsed = aiHistoryPurgeSchema.safeParse(normalized);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Parameter pembersihan riwayat tidak valid.',
    };
  }

  const { operator, days } = parsed.data;
  const cutoffIso =
    operator === 'all'
      ? null
      : new Date(Date.now() - Number(days) * 86400 * 1000).toISOString();

  return {
    ok: true,
    operator,
    days: operator === 'all' ? null : Number(days),
    cutoffIso,
  };
}

export async function filterAiHistoryAction(rawFilters = {}) {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/history',
    action: 'read',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const parsed = aiHistoryFilterSchema.safeParse(rawFilters);
  if (!parsed.success) {
    return { ok: false, error: 'Parameter filter tidak valid.' };
  }

  const data = await queryAiHistoryData(parsed.data);
  return { ok: true, ...data };
}

export async function previewPurgeAiHistoryAction(rawInput = { operator: 'older_than', days: 90 }) {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/history',
    action: 'delete',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const parsed = parsePurgeInput(rawInput);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    let query = supabaseAdmin
      .from('ai_usage_logs')
      .select('id', { count: 'exact', head: true });

    if (parsed.operator === 'older_than') {
      query = query.lt('created_at', parsed.cutoffIso);
    } else if (parsed.operator === 'newer_than') {
      query = query.gt('created_at', parsed.cutoffIso);
    }

    const { count, error } = await query;
    if (error) {
      return { ok: false, error: `Gagal menghitung riwayat target: ${error.message}` };
    }

    return {
      ok: true,
      count: Number(count || 0),
      operator: parsed.operator,
      days: parsed.days,
      cutoffIso: parsed.cutoffIso,
    };
  } catch (err) {
    return { ok: false, error: err?.message || 'Gagal menghitung pratinjau pembersihan.' };
  }
}

export async function purgeOldAiHistoryAction(rawInput = { operator: 'older_than', days: 90 }) {
  const rate = await enforceRateLimit('hardDelete');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan pembersihan riwayat. Coba lagi sesaat.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/history',
    action: 'delete',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const parsed = parsePurgeInput(rawInput);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    let deleteQuery = supabaseAdmin.from('ai_usage_logs').delete();

    if (parsed.operator === 'older_than') {
      deleteQuery = deleteQuery.lt('created_at', parsed.cutoffIso);
    } else if (parsed.operator === 'newer_than') {
      deleteQuery = deleteQuery.gt('created_at', parsed.cutoffIso);
    } else {
      deleteQuery = deleteQuery.not('id', 'is', null);
    }

    const { data, error } = await deleteQuery.select('id');

    if (error) {
      return { ok: false, error: `Gagal membersihkan riwayat AI: ${error.message}` };
    }

    const deletedCount = (data || []).length;
    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'ai',
      actionName: 'AI_HISTORY_PURGED',
      targetTable: 'ai_usage_logs',
      targetId: parsed.cutoffIso || 'ALL_AI_USAGE_LOGS',
      payloadDiff: {
        operator: parsed.operator,
        days: parsed.days,
        cutoff_iso: parsed.cutoffIso,
        deleted_count: deletedCount,
      },
    });

    revalidatePath('/ai/history');
    revalidatePath('/ai');
    return {
      ok: true,
      deletedCount,
      operator: parsed.operator,
      days: parsed.days,
      cutoffIso: parsed.cutoffIso,
    };
  } catch (err) {
    return { ok: false, error: err?.message || 'Gagal membersihkan riwayat.' };
  }
}
