import { createSupabaseAdminClient } from '@/supabase/admin';
import {
  getDecryptedApiKeysForRouting,
  listAiProviders,
} from '../services/ai-config.service';
import { validateProviderBaseUrl } from '../security/ai-guard';
import { callOpenAiProvider } from './providers/openai.adapter';
import { callGeminiProvider } from './providers/gemini.adapter';
import {
  callAnthropicProvider,
  callOpenAiCompatibleProvider,
} from './providers/compatible.adapter';

async function invokeSingleProviderAdapter({
  provider,
  apiKey,
  messages,
  timeoutMs,
  expectJson,
}) {
  const urlCheck = validateProviderBaseUrl(provider.base_url);
  if (!urlCheck.valid) {
    return {
      ok: false,
      latencyMs: 0,
      retryableFailover: true,
      shouldCooldown: false,
      code: 'ssrf_blocked',
      message: urlCheck.reason,
    };
  }

  const commonArgs = {
    apiKey,
    baseUrl: urlCheck.normalizedUrl || provider.base_url,
    model: provider.default_model,
    messages,
    providerParams: provider.provider_params || {},
    timeoutMs,
    expectJson,
  };

  switch (provider.provider_code) {
    case 'openai':
      return callOpenAiProvider(commonArgs);
    case 'gemini':
      return callGeminiProvider(commonArgs);
    case 'anthropic':
      return callAnthropicProvider(commonArgs);
    case 'openai_compatible':
      return callOpenAiCompatibleProvider(commonArgs);
    default:
      return {
        ok: false,
        latencyMs: 0,
        retryableFailover: true,
        shouldCooldown: false,
        code: 'unsupported_provider',
        message: `Provider tidak dikenali: ${provider.provider_code}`,
      };
  }
}

async function markApiKeyResult({
  apiKeyId,
  ok,
  tokensUsed = 0,
  shouldCooldown = false,
  cooldownMinutes = 15,
  errorCode = null,
  errorMessage = null,
}) {
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data: existing } = await supabaseAdmin
      .from('ai_api_keys')
      .select('total_requests, total_tokens_used')
      .eq('id', apiKeyId)
      .maybeSingle();

    const patch = {
      last_used_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (ok) {
      patch.total_requests = Number(existing?.total_requests || 0) + 1;
      patch.total_tokens_used = Number(existing?.total_tokens_used || 0) + Number(tokensUsed || 0);
      patch.cooldown_until = null;
      patch.last_error_code = null;
      patch.last_error_message = null;
    } else {
      patch.last_error_code = errorCode ? String(errorCode).slice(0, 64) : 'error';
      patch.last_error_message = errorMessage ? String(errorMessage).slice(0, 500) : null;
      if (shouldCooldown) {
        patch.cooldown_until = new Date(
          Date.now() + Math.max(1, cooldownMinutes) * 60 * 1000
        ).toISOString();
      }
    }

    await supabaseAdmin.from('ai_api_keys').update(patch).eq('id', apiKeyId);
  } catch {
    // Non-blocking telemetry update
  }
}

/**
 * Multi-Provider & Multi-Account Failover Router:
 * - Mengurutkan provider aktif berdasarkan priority_order (atau preferredProvider di posisi pertama).
 * - Untuk setiap provider, mencoba akun API Key aktif berdasarkan priority_order (Akun #1 -> #2 -> ...).
 * - Melewati akun yang sedang dalam masa cooldown (cooldown_until > NOW()).
 * - Saat terjadi error quota/429/402/401/5xx, otomatis beralih ke akun urutan berikutnya / provider berikutnya.
 */
export async function executeWithMultiAccountFailover({
  messages,
  settings = {},
  preferredProvider = 'auto',
  expectJson = false,
}) {
  const [providers, allKeys] = await Promise.all([
    listAiProviders(),
    getDecryptedApiKeysForRouting(),
  ]);

  let enabledProviders = providers.filter((p) => p.is_enabled);
  if (preferredProvider && preferredProvider !== 'auto') {
    const preferred = enabledProviders.filter((p) => p.provider_code === preferredProvider);
    const others = enabledProviders.filter((p) => p.provider_code !== preferredProvider);
    enabledProviders = [...preferred, ...others];
  }

  const nowMs = Date.now();
  const candidates = [];

  for (const provider of enabledProviders) {
    const keysForProvider = allKeys
      .filter((k) => k.provider_id === provider.id || k.provider_code === provider.provider_code)
      .sort((a, b) => Number(a.priority_order || 1) - Number(b.priority_order || 1));

    for (const keyRow of keysForProvider) {
      const cooldownMs = keyRow.cooldown_until ? new Date(keyRow.cooldown_until).getTime() : 0;
      if (cooldownMs > nowMs) {
        continue;
      }
      candidates.push({ provider, keyRow });
    }
  }

  if (candidates.length === 0) {
    return {
      ok: false,
      failoverAttempts: 0,
      error:
        'Belum ada Provider & API Key aktif yang siap digunakan (atau semua akun sedang dalam masa cooldown kuota). Silakan periksa halaman Konfigurasi AI.',
    };
  }

  const maxAttempts = Math.min(
    candidates.length,
    Math.max(1, Number(settings?.max_failover_attempts || 5))
  );
  const timeoutMs = Number(settings?.request_timeout_ms || 30000);
  const cooldownMinutes = Number(settings?.quota_cooldown_minutes || 15);

  const attemptErrors = [];

  for (let i = 0; i < maxAttempts; i += 1) {
    const { provider, keyRow } = candidates[i];
    const result = await invokeSingleProviderAdapter({
      provider,
      apiKey: keyRow.decrypted_api_key,
      messages,
      timeoutMs,
      expectJson,
    });

    if (result.ok) {
      await markApiKeyResult({
        apiKeyId: keyRow.id,
        ok: true,
        tokensUsed: result.totalTokens,
      });

      return {
        ok: true,
        text: result.text,
        tokensInput: result.tokensInput,
        tokensOutput: result.tokensOutput,
        totalTokens: result.totalTokens,
        latencyMs: result.latencyMs,
        providerCode: provider.provider_code,
        modelName: result.modelUsed || provider.default_model,
        apiKeyId: keyRow.id,
        accountLabel: keyRow.account_label,
        failoverAttempts: i,
        recoveredViaFailover: i > 0,
      };
    }

    await markApiKeyResult({
      apiKeyId: keyRow.id,
      ok: false,
      shouldCooldown: Boolean(result.shouldCooldown),
      cooldownMinutes,
      errorCode: result.code,
      errorMessage: result.message,
    });

    attemptErrors.push(
      `${provider.display_name} (${keyRow.account_label}): [${result.code}] ${result.message}`
    );

    if (!result.retryableFailover) {
      break;
    }
  }

  return {
    ok: false,
    failoverAttempts: attemptErrors.length,
    error: `Seluruh percobaan provider/akun AI gagal (${attemptErrors.length} percobaan). Terakhir: ${
      attemptErrors[attemptErrors.length - 1] || 'Unknown error'
    }`,
  };
}

/**
 * Menguji 1 akun API key spesifik secara langsung (untuk tombol "Test Koneksi").
 */
export async function testSingleApiKeyAdapter({ provider, apiKey, timeoutMs = 15000 }) {
  return invokeSingleProviderAdapter({
    provider,
    apiKey,
    messages: [
      { role: 'system', content: 'Jawab sangat singkat: OK' },
      { role: 'user', content: 'Ping koneksi' },
    ],
    timeoutMs,
    expectJson: false,
  });
}
