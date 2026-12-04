'use server';

import { revalidatePath } from 'next/cache';
import { requirePagePermission } from '@security/rbac-guard';
import { writeAuditLog } from '@security/audit-logger';
import { decryptSensitiveData, encryptSensitiveData } from '@security/encryption';
import { createSupabaseAdminClient } from '@/supabase/admin';
import { aiApiKeyCreateSchema, aiApiKeyUpdateSchema } from '../schemas/ai.schema';
import { maskApiKeyForDisplay } from '../security/ai-guard';
import { testSingleApiKeyAdapter } from '../engines/failover-router';
import { recordAiUsageLog } from '../engines/ai-orchestrator';

export async function createAiApiKeyAction(rawInput) {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/config',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const parsed = aiApiKeyCreateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Data API Key tidak valid.',
    };
  }

  try {
    const encryptedKey = encryptSensitiveData(parsed.data.api_key);
    const keyHint = maskApiKeyForDisplay(parsed.data.api_key);

    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin
      .from('ai_api_keys')
      .insert({
        provider_id: parsed.data.provider_id,
        provider_code: parsed.data.provider_code,
        account_label: parsed.data.account_label,
        encrypted_api_key: encryptedKey,
        key_hint: keyHint,
        priority_order: parsed.data.priority_order,
        is_active: parsed.data.is_active,
        daily_token_limit: parsed.data.daily_token_limit || null,
        monthly_token_limit: parsed.data.monthly_token_limit || null,
        created_by: guard.admin.id,
      })
      .select(
        'id, provider_id, provider_code, account_label, key_hint, priority_order, is_active, daily_token_limit, monthly_token_limit, cooldown_until, last_error_code, last_error_message, last_used_at, total_requests, total_tokens_used, created_at, updated_at'
      )
      .single();

    if (error) {
      return { ok: false, error: `Gagal menambah akun API Key: ${error.message}` };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'ai',
      actionName: 'AI_API_KEY_CREATED',
      targetTable: 'ai_api_keys',
      targetId: data.id,
      payloadDiff: {
        provider_code: data.provider_code,
        account_label: data.account_label,
        priority_order: data.priority_order,
        key_hint: data.key_hint,
      },
    });

    revalidatePath('/ai/config');
    revalidatePath('/ai');
    return { ok: true, apiKey: data };
  } catch (err) {
    return { ok: false, error: err?.message || 'Gagal mengenkripsi & menyimpan API Key.' };
  }
}

export async function updateAiApiKeyAction(rawInput) {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/config',
    action: 'edit',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const parsed = aiApiKeyUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || 'Pembaruan API Key tidak valid.',
    };
  }

  try {
    const patch = {
      account_label: parsed.data.account_label,
      priority_order: parsed.data.priority_order,
      is_active: parsed.data.is_active,
      daily_token_limit: parsed.data.daily_token_limit || null,
      monthly_token_limit: parsed.data.monthly_token_limit || null,
      updated_at: new Date().toISOString(),
    };

    if (parsed.data.api_key && parsed.data.api_key.length >= 8) {
      patch.encrypted_api_key = encryptSensitiveData(parsed.data.api_key);
      patch.key_hint = maskApiKeyForDisplay(parsed.data.api_key);
      patch.cooldown_until = null;
      patch.last_error_code = null;
      patch.last_error_message = null;
    }

    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin
      .from('ai_api_keys')
      .update(patch)
      .eq('id', parsed.data.id)
      .select(
        'id, provider_id, provider_code, account_label, key_hint, priority_order, is_active, daily_token_limit, monthly_token_limit, cooldown_until, last_error_code, last_error_message, last_used_at, total_requests, total_tokens_used, created_at, updated_at'
      )
      .single();

    if (error) {
      return { ok: false, error: `Gagal memperbarui akun API Key: ${error.message}` };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'ai',
      actionName: 'AI_API_KEY_UPDATED',
      targetTable: 'ai_api_keys',
      targetId: data.id,
      payloadDiff: {
        account_label: data.account_label,
        priority_order: data.priority_order,
        is_active: data.is_active,
        key_rotated: Boolean(parsed.data.api_key),
      },
    });

    revalidatePath('/ai/config');
    return { ok: true, apiKey: data };
  } catch (err) {
    return { ok: false, error: err?.message || 'Gagal memperbarui API Key.' };
  }
}

export async function deleteAiApiKeyAction(apiKeyId) {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/config',
    action: 'delete',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { error } = await supabaseAdmin.from('ai_api_keys').delete().eq('id', apiKeyId);
    if (error) {
      return { ok: false, error: `Gagal menghapus akun API Key: ${error.message}` };
    }

    await writeAuditLog({
      actorId: guard.admin.id,
      moduleId: 'ai',
      actionName: 'AI_API_KEY_DELETED',
      targetTable: 'ai_api_keys',
      targetId: String(apiKeyId),
      payloadDiff: {},
    });

    revalidatePath('/ai/config');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Gagal menghapus API Key.' };
  }
}

export async function resetApiKeyCooldownAction(apiKeyId) {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/config',
    action: 'edit',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { error } = await supabaseAdmin
      .from('ai_api_keys')
      .update({
        cooldown_until: null,
        last_error_code: null,
        last_error_message: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', apiKeyId);

    if (error) {
      return { ok: false, error: error.message };
    }
    revalidatePath('/ai/config');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Gagal mereset cooldown.' };
  }
}

export async function testAiApiKeyConnectionAction(apiKeyId) {
  const guard = await requirePagePermission({
    moduleId: 'ai',
    pagePath: '/ai/config',
    action: 'write',
  });
  if (!guard.authorized) {
    return { ok: false, error: guard.reason };
  }

  const startedAt = Date.now();
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data: keyRow, error } = await supabaseAdmin
      .from('ai_api_keys')
      .select('*, ai_providers(*)')
      .eq('id', apiKeyId)
      .single();

    if (error || !keyRow) {
      return { ok: false, error: 'Akun API Key tidak ditemukan.' };
    }

    const plainKey = decryptSensitiveData(keyRow.encrypted_api_key);
    const provider = keyRow.ai_providers;

    const testRes = await testSingleApiKeyAdapter({
      provider,
      apiKey: plainKey,
      timeoutMs: 15000,
    });

    const processingMs = Date.now() - startedAt;

    await recordAiUsageLog({
      adminId: guard.admin.id,
      adminName: guard.admin.full_name || guard.admin.username,
      sourceChannel: 'test',
      category: 'general',
      providerCode: provider.provider_code,
      modelName: testRes.modelUsed || provider.default_model,
      apiKeyId: keyRow.id,
      accountLabel: keyRow.account_label,
      questionText: '[TEST KONEKSI]',
      answerText: testRes.ok ? testRes.text : '',
      tokensInput: testRes.tokensInput || 0,
      tokensOutput: testRes.tokensOutput || 0,
      totalTokens: testRes.totalTokens || 0,
      processingMs,
      latencyMs: testRes.latencyMs || 0,
      status: testRes.ok ? 'success' : 'failed',
      errorMessage: testRes.ok ? null : testRes.message,
    });

    if (!testRes.ok) {
      return {
        ok: false,
        error: `[${testRes.code}] ${testRes.message}`,
        latencyMs: testRes.latencyMs,
      };
    }

    return {
      ok: true,
      message: `Koneksi berhasil (${testRes.modelUsed}, ${testRes.latencyMs} ms).`,
      latencyMs: testRes.latencyMs,
    };
  } catch (err) {
    return { ok: false, error: err?.message || 'Gagal menguji koneksi API Key.' };
  }
}
