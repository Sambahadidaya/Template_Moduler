import { classifyProviderError, callOpenAiProvider } from './openai.adapter';

/**
 * Adapter Anthropic Claude & OpenAI-Compatible (DeepSeek, Groq, OpenRouter, dll.).
 */
export async function callAnthropicProvider({
  apiKey,
  baseUrl = 'https://api.anthropic.com/v1',
  model = 'claude-3-5-sonnet-latest',
  messages = [],
  providerParams = {},
  timeoutMs = 30000,
}) {
  const cleanBase = String(baseUrl || 'https://api.anthropic.com/v1').replace(/\/+$/, '');
  const endpoint = `${cleanBase}/messages`;

  const systemText = messages
    .filter((m) => m.role === 'system')
    .map((m) => String(m.content || ''))
    .join('\n\n');

  const chatMessages = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content || ''),
    }));

  const body = {
    model,
    max_tokens: Math.round(Number(providerParams.max_tokens ?? 2048)),
    messages: chatMessages.length > 0 ? chatMessages : [{ role: 'user', content: 'Halo' }],
  };

  if (systemText) {
    body.system = systemText;
  }
  if (providerParams.temperature !== undefined) {
    body.temperature = Number(providerParams.temperature);
  }
  if (providerParams.top_p !== undefined) {
    body.top_p = Number(providerParams.top_p);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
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

    const answerText = (json?.content || [])
      .filter((c) => c?.type === 'text')
      .map((c) => c.text)
      .join('\n')
      .trim();

    const tokensInput = Number(json?.usage?.input_tokens || 0);
    const tokensOutput = Number(json?.usage?.output_tokens || 0);
    const totalTokens = tokensInput + tokensOutput;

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
        ? `Permintaan ke Anthropic melebihi batas waktu (${timeoutMs} ms).`
        : String(err?.message || 'Koneksi ke Anthropic gagal.'),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function callOpenAiCompatibleProvider(args) {
  return callOpenAiProvider({
    ...args,
    baseUrl: args.baseUrl || 'https://api.deepseek.com/v1',
    providerParams: {
      ...args.providerParams,
      max_completion_tokens: args.providerParams?.max_tokens ?? args.providerParams?.max_completion_tokens ?? 2048,
    },
  });
}
