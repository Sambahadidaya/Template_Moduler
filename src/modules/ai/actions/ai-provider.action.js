'use server';

import { revalidatePath } from 'next/cache';
import { requirePagePermission } from '@security/rbac-guard';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseAdminClient } from '@/supabase/admin';
import { aiProviderUpdateSchema } from '../schemas/ai.schema';
import { validateProviderBaseUrl } from '../security/ai-guard';

export async function saveAiProviderConfigAction(rawInput) {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/config',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const parsed = aiProviderUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Konfigurasi Provider tidak valid.',
    };
  }

  const urlCheck = validateProviderBaseUrl(parsed.data.base_url);
  if (!urlCheck.valid) {
    return { ok: false, error: urlCheck.reason };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin
      .from('ai_providers')
      .update({
        display_name: parsed.data.display_name,
        is_enabled: parsed.data.is_enabled,
        priority_order: parsed.data.priority_order,
        default_model: parsed.data.default_model,
        available_models: parsed.data.available_models,
        base_url: urlCheck.normalizedUrl || '',
        provider_params: parsed.data.provider_params,
        updated_by: guard.admin.id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', parsed.data.id)
      .select('*')
      .single();

    if (error) {
      return { ok: false, error: `Gagal menyimpan provider: ${error.message}` };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'ai',
      actionName: 'AI_PROVIDER_UPDATED',
      targetTable: 'ai_providers',
      targetId: parsed.data.id,
      payloadDiff: {
        provider_code: data.provider_code,
        is_enabled: data.is_enabled,
        priority_order: data.priority_order,
        default_model: data.default_model,
      },
    });

    revalidatePath('/ai/config');
    revalidatePath('/ai/chat');
    revalidatePath('/ai');
    return { ok: true, provider: data };
  } catch (err) {
    return { ok: false, error: err?.message || 'Gagal memperbarui provider.' };
  }
}
