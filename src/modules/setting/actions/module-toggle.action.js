'use server';

import { revalidatePath } from 'next/cache';
import { moduleAndEntryConfigSchema } from '../schemas/setting.schema';
import { requirePagePermission } from '@security/rbac-guard';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseServerClient } from '@/supabase/server';

export async function saveModuleAndAccountingConfigAction(rawInput) {
  const parsed = moduleAndEntryConfigSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Konfigurasi modul tidak valid.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'setting',
    pagePath: '/setting/modules',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from('accounting_settings').upsert({
      id: 1,
      auto_post_from_finance: parsed.data.auto_post_from_finance,
      entry_mode: parsed.data.entry_mode,
      updated_by: guard.admin.id,
      updated_at: new Date().toISOString(),
    });

    if (error) {
      return { ok: false, error: 'Gagal menyimpan konfigurasi akuntansi.' };
    }
  } catch {
    return { ok: false, error: 'Terjadi kesalahan jaringan ke basis data.' };
  }

  await writeAuditLog({
    actorId: guard.admin.id,
    moduleId: 'setting',
    actionName: 'UPDATE_MODULE_AND_ENTRY_MODE',
    targetTable: 'accounting_settings',
    targetId: '1',
    payloadDiff: parsed.data,
  });

  revalidatePath('/setting/modules');
  revalidatePath('/accounting');
  return { ok: true, config: parsed.data };
}
