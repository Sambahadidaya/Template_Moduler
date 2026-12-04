'use server';

import { revalidatePath } from 'next/cache';
import { requirePagePermission } from '@security/rbac-guard';
import { writeAuditLog } from '@security/audit-logger';
import { createSupabaseAdminClient } from '@/supabase/admin';
import {
  aiAdvancedConfigSchema,
  aiBehaviorConfigSchema,
  aiRouteConfigSchema,
} from '../schemas/ai.schema';

export async function saveAiRouteConfigAction(rawInput) {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/config',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const parsed = aiRouteConfigSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Konfigurasi Route tidak valid.',
    };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { error } = await supabaseAdmin
      .from('ai_settings')
      .upsert({
        id: 1,
        ...parsed.data,
        updated_by: guard.admin.id,
        updated_at: new Date().toISOString(),
      });

    if (error) {
      return { ok: false, error: `Gagal menyimpan Konfigurasi Route: ${error.message}` };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'ai',
      actionName: 'AI_ROUTE_CONFIG_UPDATED',
      targetTable: 'ai_settings',
      targetId: '1',
      payloadDiff: parsed.data,
    });

    revalidatePath('/ai/config');
    revalidatePath('/ai/chat');
    revalidatePath('/finance/transactions');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Gagal menyimpan konfigurasi.' };
  }
}

export async function saveAiBehaviorConfigAction(rawInput) {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/config',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const parsed = aiBehaviorConfigSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Konfigurasi AI tidak valid.',
    };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { error } = await supabaseAdmin
      .from('ai_settings')
      .upsert({
        id: 1,
        ...parsed.data,
        updated_by: guard.admin.id,
        updated_at: new Date().toISOString(),
      });

    if (error) {
      return { ok: false, error: `Gagal menyimpan Config AI: ${error.message}` };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'ai',
      actionName: 'AI_BEHAVIOR_CONFIG_UPDATED',
      targetTable: 'ai_settings',
      targetId: '1',
      payloadDiff: {
        max_input_chars: parsed.data.max_input_chars,
        max_output_chars: parsed.data.max_output_chars,
        output_language: parsed.data.output_language,
        response_style: parsed.data.response_style,
      },
    });

    revalidatePath('/ai/config');
    revalidatePath('/ai/chat');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Gagal menyimpan Config AI.' };
  }
}

export async function saveAiAdvancedConfigAction(rawInput) {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/config',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const parsed = aiAdvancedConfigSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Konfigurasi Advanced tidak valid.',
    };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { error } = await supabaseAdmin
      .from('ai_settings')
      .upsert({
        id: 1,
        ...parsed.data,
        updated_by: guard.admin.id,
        updated_at: new Date().toISOString(),
      });

    if (error) {
      return { ok: false, error: `Gagal menyimpan Config Advanced: ${error.message}` };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'ai',
      actionName: 'AI_ADVANCED_CONFIG_UPDATED',
      targetTable: 'ai_settings',
      targetId: '1',
      payloadDiff: parsed.data,
    });

    revalidatePath('/ai/config');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Gagal menyimpan Config Advanced.' };
  }
}
