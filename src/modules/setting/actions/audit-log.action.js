'use server';

import { revalidatePath } from 'next/cache';
import {
  auditRetentionSettingsSchema,
  purgeAuditLogsSchema,
} from '../schemas/setting.schema';
import { enforceRateLimit } from '@security/rate-limiter';
import { requirePagePermission } from '@security/rbac-guard';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseAdminClient } from '@/supabase/admin';

const DEFAULT_RETENTION = {
  auto_purge_enabled: false,
  schedule_mode: 'weekly',
  custom_interval_days: 7,
  retention_days: 30,
  purge_hour_wib: 12,
  last_purged_at: null,
};

export async function getAuditLogsAndSettings() {
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const [{ data: logs }, { data: retention }] = await Promise.all([
      supabaseAdmin
        .from('audit_logs')
        .select('id, actor_id, module_id, action_name, target_table, target_id, payload_diff, ip_hash, created_at, admins(username, full_name)')
        .order('created_at', { ascending: false })
        .limit(300),
      supabaseAdmin
        .from('audit_retention_settings')
        .select('*')
        .eq('id', 1)
        .maybeSingle(),
    ]);

    return {
      logs: Array.isArray(logs)
        ? logs.map((row) => ({
            ...row,
            actor_label: row.admins?.username
              ? `@${row.admins.username}`
              : row.actor_id
                ? row.actor_id.slice(0, 8)
                : 'Sistem',
          }))
        : [],
      retention: retention ? { ...DEFAULT_RETENTION, ...retention } : DEFAULT_RETENTION,
    };
  } catch {
    return {
      logs: [],
      retention: DEFAULT_RETENTION,
    };
  }
}

export async function saveAuditRetentionSettingsAction(rawInput) {
  const parsed = auditRetentionSettingsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Pengaturan retensi audit tidak valid.',
    };
  }

  const rate = await enforceRateLimit('serverMutation');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan penyimpanan.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'setting',
    pagePath: '/setting/audit',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin
      .from('audit_retention_settings')
      .upsert({
        id: 1,
        auto_purge_enabled: parsed.data.auto_purge_enabled,
        schedule_mode: parsed.data.schedule_mode,
        custom_interval_days: parsed.data.custom_interval_days,
        retention_days: parsed.data.retention_days,
        purge_hour_wib: parsed.data.purge_hour_wib,
        updated_by: guard.admin.id,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      return {
        ok: false,
        error: 'Gagal menyimpan jadwal auto-delete. Pastikan migrasi 011 sudah dijalankan di Supabase.',
      };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'setting',
      actionName: 'UPDATE_AUDIT_RETENTION_POLICY',
      targetTable: 'audit_retention_settings',
      targetId: '1',
      payloadDiff: parsed.data,
    });

    revalidatePath('/setting/audit');
    return { ok: true, retention: data };
  } catch {
    return { ok: false, error: 'Terjadi kesalahan saat menyimpan pengaturan auto-delete.' };
  }
}

export async function purgeAuditLogsAction(rawInput) {
  const parsed = purgeAuditLogsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Parameter pembersihan audit log tidak valid.' };
  }

  const rate = await enforceRateLimit('hardDelete');
  if (!rate.allowed) {
    return { ok: false, error: 'Terlalu banyak permintaan penghapusan log.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'setting',
    pagePath: '/setting/audit',
    action: 'delete',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    let olderThanIso = null;
    let targetIds = null;

    if (parsed.data.mode === 'selected') {
      if (!parsed.data.ids || parsed.data.ids.length === 0) {
        return { ok: false, error: 'Pilih minimal 1 baris audit log yang akan dihapus.' };
      }
      targetIds = parsed.data.ids;
    } else if (parsed.data.mode === 'older_than_days') {
      const days = Number(parsed.data.older_than_days || 30);
      olderThanIso = new Date(Date.now() - days * 86400 * 1000).toISOString();
    }

    const { data, error } = await supabaseAdmin.rpc('purge_audit_logs', {
      p_actor_id: guard.admin.id,
      p_older_than: olderThanIso,
      p_ids: targetIds,
      p_mode: parsed.data.mode,
    });

    if (error) {
      return {
        ok: false,
        error: 'Gagal menghapus/format audit log. Pastikan migrasi 011 sudah dijalankan di Supabase.',
      };
    }

    const refreshed = await getAuditLogsAndSettings();
    revalidatePath('/setting');
    revalidatePath('/setting/audit');
    return {
      ok: true,
      deletedCount: Number(data?.deleted_count || 0),
      logs: refreshed.logs,
      retention: refreshed.retention,
    };
  } catch {
    return { ok: false, error: 'Terjadi gangguan jaringan saat membersihkan audit log.' };
  }
}
