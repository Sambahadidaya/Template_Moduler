import { classifyProviderError } from './openai.adapter';

/**
 * Adapter Google Gemini REST API generateContent (Native fetch, Server-Only).
 * Mendukung parameter spesifik Gemini: temperature, maxOutputTokens, topP, topK, thinkingBudget.
 */
export async function callGeminiProvider({
  apiKey,
  baseUrl = 'https://generativelanguage.googleapis.com/v1beta',
  model = 'gemini-2.5-flash',
  messages = [],
  providerParams = {},
  timeoutMs = 30000,
  expectJson = false,
}) {
  const cleanBase = String(
    baseUrl || 'https://generativelanguage.googleapis.com/v1beta'
  ).replace(/\/+$/, '');
  const cleanModel = String(model || 'gemini-2.5-flash').replace(/^models\//, '');
  const endpoint = `${cleanBase}/models/${encodeURIComponent(cleanModel)}:generateContent`;

  const systemParts = [];
  const contents = [];

  for (const msg of messages) {
    if (msg.role === 'system') {
      systemParts.push({ text: String(msg.content || '') });
    } else {
      contents.push({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(msg.content || '') }],
      });
    }
  }

  if (contents.length === 0) {
    contents.push({ role: 'user', parts: [{ text: 'Halo' }] });
  }

  const generationConfig = {};
  if (providerParams.temperature !== undefined) {
    generationConfig.temperature = Number(providerParams.temperature);
  }
  const maxOut = Number(providerParams.maxOutputTokens ?? providerParams.max_tokens ?? 2048);
  if (Number.isFinite(maxOut) && maxOut > 0) {
    generationConfig.maxOutputTokens = Math.round(maxOut);
  }
  if (providerParams.topP !== undefined || providerParams.top_p !== undefined) {
    generationConfig.topP = Number(providerParams.topP ?? providerParams.top_p);
  }
  if (providerParams.topK !== undefined) {
    generationConfig.topK = Math.round(Number(providerParams.topK));
  }
  if (
    providerParams.thinkingBudget !== undefined &&
    Number(providerParams.thinkingBudget) >= 0 &&
    cleanModel.includes('2.5')
  ) {
    generationConfig.thinkingConfig = {
      thinkingBudget: Math.round(Number(providerParams.thinkingBudget)),
    };
  }
  if (expectJson) {
    generationConfig.responseMimeType = 'application/json';
  }

  const body = {
    contents,
    generationConfig,
  };

  if (systemParts.length > 0) {
    body.systemInstruction = { parts: systemParts };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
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

    const parts = json?.candidates?.[0]?.content?.parts || [];
    const answerText = parts
      .filter((p) => typeof p?.text === 'string' && !p.thought)
      .map((p) => p.text)
      .join('\n')
      .trim();

    const usage = json?.usageMetadata || {};
    const tokensInput = Number(usage.promptTokenCount || 0);
    const tokensOutput = Number(usage.candidatesTokenCount || 0);
    const totalTokens = Number(usage.totalTokenCount || tokensInput + tokensOutput);

    return {
      ok: true,
      text: answerText,
      tokensInput,
      tokensOutput,
      totalTokens,
      latencyMs,
      modelUsed: json?.modelVersion || cleanModel,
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
        ? `Permintaan ke Gemini melebihi batas waktu (${timeoutMs} ms).`
        : String(err?.message || 'Koneksi ke Gemini gagal.'),
    };
  } finally {
    clearTimeout(timer);
  }
}
