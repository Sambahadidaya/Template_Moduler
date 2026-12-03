'use server';

import { revalidatePath } from 'next/cache';
import { entryModeConfigSchema } from '../schemas/accounting.schema';
import { requirePagePermission } from '@security/rbac-guard';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseServerClient } from '@/supabase/server';

export async function updateEntryModeConfigAction(rawInput) {
  const parsed = entryModeConfigSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || 'Mode entry tidak valid.' };
  }

  const guard = await requirePagePermission({
    moduleId: 'accounting',
    pagePath: '/accounting/journal',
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
      return { ok: false, error: 'Gagal menyimpan pengaturan mode jurnal.' };
    }
  } catch {
    return { ok: false, error: 'Gagal menyimpan pengaturan mode jurnal.' };
  }

  await writeAuditLog({
    actorId: guard.admin.id,
    moduleId: 'accounting',
    actionName: 'CHANGE_ACCOUNTING_ENTRY_MODE',
    targetTable: 'accounting_settings',
    targetId: '1',
    payloadDiff: parsed.data,
  });

  revalidatePath('/accounting');
  revalidatePath('/accounting/journal');
  return { ok: true, settings: parsed.data };
}
