/**
 * Adapter OpenAI Chat Completions (Native fetch, Server-Only).
 * Mendukung parameter spesifik OpenAI: temperature, max_completion_tokens, top_p,
 * presence_penalty, frequency_penalty, reasoning_effort, dan seed.
 */
export function classifyProviderError(statusCode, errorPayload = {}) {
  const errCode = String(
    errorPayload?.error?.code || errorPayload?.error?.type || errorPayload?.error?.status || ''
  ).toLowerCase();
  const errMsg = String(errorPayload?.error?.message || errorPayload?.message || 'Provider error');

  if (
    statusCode === 429 ||
    statusCode === 402 ||
    errCode.includes('quota') ||
    errCode.includes('insufficient_quota') ||
    errCode.includes('rate_limit') ||
    errCode.includes('resource_exhausted') ||
    errMsg.toLowerCase().includes('quota') ||
    errMsg.toLowerCase().includes('billing')
  ) {
    return {
      retryableFailover: true,
      shouldCooldown: true,
      code: statusCode === 402 || errCode.includes('quota') ? 'quota_exceeded' : 'rate_limited',
      message: errMsg,
    };
  }

  if (statusCode === 401 || statusCode === 403) {
    return {
      retryableFailover: true,
      shouldCooldown: true,
      code: 'auth_error',
      message: errMsg,
    };
  }

  if (statusCode >= 500 || statusCode === 408) {
    return {
      retryableFailover: true,
      shouldCooldown: false,
      code: `http_${statusCode}`,
      message: errMsg,
    };
  }

  return {
    retryableFailover: false,
    shouldCooldown: false,
    code: `http_${statusCode || 400}`,
    message: errMsg,
  };
}

export async function callOpenAiProvider({
  apiKey,
  baseUrl = 'https://api.openai.com/v1/chat/completions',
  model = 'gpt-6-luna',
  messages = [],
  providerParams = {},
  timeoutMs = 30000,
  expectJson = false,
}) {
  const cleanBase = String(baseUrl || 'https://api.openai.com/v1/chat/completions').replace(/\/+$/, '');
  const endpoint = `${cleanBase}/chat/completions`;
  const isReasoningModel = /^(o1|o3|o4)/i.test(String(model || ''));

  const body = {
    model,
    messages,
  };

  const maxCompletionTokens = Number(
    providerParams.max_completion_tokens ?? providerParams.max_tokens ?? 2048
  );
  if (Number.isFinite(maxCompletionTokens) && maxCompletionTokens > 0) {
    body.max_completion_tokens = Math.round(maxCompletionTokens);
  }

  if (isReasoningModel) {
    if (providerParams.reasoning_effort) {
      body.reasoning_effort = providerParams.reasoning_effort;
    }
  } else {
    if (providerParams.temperature !== undefined) {
      body.temperature = Number(providerParams.temperature);
    }
    if (providerParams.top_p !== undefined) {
      body.top_p = Number(providerParams.top_p);
    }
    if (providerParams.presence_penalty !== undefined) {
      body.presence_penalty = Number(providerParams.presence_penalty);
    }
    if (providerParams.frequency_penalty !== undefined) {
      body.frequency_penalty = Number(providerParams.frequency_penalty);
    }
  }

  if (providerParams.seed !== undefined && providerParams.seed !== null && providerParams.seed !== '') {
    body.seed = Number(providerParams.seed);
  }

  if (expectJson) {
    body.response_format = { type: 'json_object' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: 'no-store',
    });

    const latencyMs = Date.now() - startedAt;
    const rawText = await response.text();
    let json = {};
    try {
      json = rawText ? JSON.parse(rawText) : {};
    } catch {
      json = { message: rawText.slice(0, 300) };
    }

    if (!response.ok) {
      const classified = classifyProviderError(response.status, json);
      return {
        ok: false,
        latencyMs,
        ...classified,
      };
    }

    const answerText = String(json?.choices?.[0]?.message?.content || '').trim();
    const tokensInput = Number(json?.usage?.prompt_tokens || 0);
    const tokensOutput = Number(json?.usage?.completion_tokens || 0);
    const totalTokens = Number(json?.usage?.total_tokens || tokensInput + tokensOutput);

    return {
      ok: true,
      text: answerText,
      tokensInput,
      tokensOutput,
      totalTokens,
      latencyMs,
      modelUsed: json?.model || model,
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const isAbort = err?.name === 'AbortError';
    return {
      ok: false,
      latencyMs,
      retryableFailover: true,
      shouldCooldown: false,
      code: isAbort ? 'timeout' : 'network_error',
      message: isAbort
        ? `Permintaan ke OpenAI melebihi batas waktu (${timeoutMs} ms).`
        : String(err?.message || 'Koneksi ke OpenAI gagal.'),
    };
  } finally {
    clearTimeout(timer);
  }
}
