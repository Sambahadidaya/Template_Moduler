import { createSupabaseAdminClient } from '@/supabase/admin';
import { writeAuditLog } from '@security/audit-logger';
import { getAiSettings } from '../services/ai-config.service';
import {
  buildIsolatedPromptPayload,
  enforceAiRateLimit,
  guardAndSanitizeAiOutput,
  validateAndInspectUserInput,
} from '../security/ai-guard';
import { findRelevantFaqContext } from './faq-matcher';
import { resolveRbacDataContext } from './data-query-resolver';
import { executeWithMultiAccountFailover } from './failover-router';
import { aiFinanceParsedDraftSchema } from '../schemas/ai.schema';

export async function recordAiUsageLog(entry) {
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    await supabaseAdmin.from('ai_usage_logs').insert({
      admin_id: entry.adminId || null,
      admin_name_snapshot: String(entry.adminName || 'System').slice(0, 120),
      session_id: entry.sessionId || null,
      source_channel: entry.sourceChannel || 'chat',
      category: String(entry.category || 'general').slice(0, 48),
      provider_code: String(entry.providerCode || 'system').slice(0, 32),
      model_name: String(entry.modelName || '-').slice(0, 120),
      api_key_id: entry.apiKeyId || null,
      account_label_snapshot: String(entry.accountLabel || '-').slice(0, 100),
      question_text: entry.logFullPayload === false
        ? String(entry.questionText || '').slice(0, 200)
        : String(entry.questionText || ''),
      answer_text: entry.logFullPayload === false
        ? String(entry.answerText || '').slice(0, 200)
        : String(entry.answerText || ''),
      tokens_input: Number(entry.tokensInput || 0),
      tokens_output: Number(entry.tokensOutput || 0),
      total_tokens: Number(entry.totalTokens || 0),
      processing_ms: Number(entry.processingMs || 0),
      latency_ms: Number(entry.latencyMs || 0),
      status: entry.status || 'success',
      failover_attempts: Number(entry.failoverAttempts || 0),
      security_flags: Array.isArray(entry.securityFlags) ? entry.securityFlags : [],
      error_message: entry.errorMessage ? String(entry.errorMessage).slice(0, 1000) : null,
    });
  } catch {
    // Non-blocking log
  }
}

/**
 * Pipeline utama percakapan Chat AI (6-Layer Security + FAQ + RBAC Data Query + Failover).
 */
export async function runAiChatTurn({
  admin,
  sessionId = null,
  historyMessages = [],
  userMessage = '',
  preferredProvider = 'auto',
  sourceChannel = 'chat',
}) {
  const startedAt = Date.now();
  const settings = await getAiSettings();
  const adminName = admin?.full_name || admin?.username || 'Admin';

  // Lapis 1: Stateless Rate Limiter (PostgreSQL)
  const rateCheck = await enforceAiRateLimit(admin.id, settings);
  if (!rateCheck.allowed) {
    const processingMs = Date.now() - startedAt;
    await recordAiUsageLog({
      adminId: admin.id,
      adminName,
      sessionId,
      sourceChannel,
      category: 'general',
      questionText: userMessage,
      answerText: rateCheck.reason,
      processingMs,
      status: 'rate_limited',
      errorMessage: rateCheck.reason,
      logFullPayload: settings.log_full_payload,
    });
    return {
      ok: false,
      status: 'rate_limited',
      error: rateCheck.reason,
    };
  }

  // Lapis 2: Input Sanitizer & Anti-Prompt Injection Guard
  const guardCheck = validateAndInspectUserInput(userMessage, settings);
  if (!guardCheck.allowed) {
    const processingMs = Date.now() - startedAt;
    const status = guardCheck.blockedBySecurity ? 'security_blocked' : 'failed';
    await recordAiUsageLog({
      adminId: admin.id,
      adminName,
      sessionId,
      sourceChannel,
      category: 'general',
      questionText: userMessage,
      answerText: guardCheck.reason,
      processingMs,
      status,
      securityFlags: guardCheck.flags,
      errorMessage: guardCheck.reason,
      logFullPayload: settings.log_full_payload,
    });

    if (guardCheck.blockedBySecurity) {
      await writeAuditLog({
        actorId: admin.id,
        moduleId: 'ai',
        actionName: 'AI_PROMPT_INJECTION_BLOCKED',
        targetTable: 'ai_usage_logs',
        targetId: sessionId || admin.id,
        payloadDiff: { flags: guardCheck.flags, sourceChannel },
      });
    }

    return {
      ok: false,
      status,
      securityBlocked: guardCheck.blockedBySecurity,
      error: guardCheck.reason,
    };
  }

  // Lapis 3: Zero-Trust RBAC Data Query Resolver
  const dataContext = await resolveRbacDataContext({
    queryText: guardCheck.sanitizedText,
    admin,
    settings,
  });

  if (dataContext.blockedByRbac) {
    const processingMs = Date.now() - startedAt;
    await recordAiUsageLog({
      adminId: admin.id,
      adminName,
      sessionId,
      sourceChannel,
      category: dataContext.category,
      questionText: guardCheck.sanitizedText,
      answerText: dataContext.blockedReason,
      processingMs,
      status: 'unauthorized_data',
      securityFlags: ['rbac_data_denied'],
      logFullPayload: settings.log_full_payload,
    });

    return {
      ok: true,
      status: 'unauthorized_data',
      answer: dataContext.blockedReason,
      providerCode: 'rbac_guard',
      modelName: 'deterministic-policy',
      accountLabel: '-',
      tokensInput: 0,
      tokensOutput: 0,
      totalTokens: 0,
      latencyMs: 0,
      processingMs,
      category: dataContext.category,
      failoverAttempts: 0,
      accessedModules: [],
      matchedFaqTitles: [],
    };
  }

  // Grounding FAQ & Data Mentah
  const faqMatch = await findRelevantFaqContext(guardCheck.sanitizedText, 4);
  const category =
    dataContext.isDataQuery
      ? dataContext.category
      : faqMatch.matchedCount > 0
        ? 'faq'
        : 'general';

  // Lapis 4: Structural Prompt Isolation
  const messages = buildIsolatedPromptPayload({
    settings,
    historyMessages,
    userMessage: guardCheck.sanitizedText,
    verifiedDataContext: dataContext.contextText,
    faqContext: faqMatch.contextText,
  });

  // Lapis 5: Multi-Provider & Multi-Account Failover
  const aiRes = await executeWithMultiAccountFailover({
    messages,
    settings,
    preferredProvider,
    expectJson: false,
  });

  const processingMs = Date.now() - startedAt;

  if (!aiRes.ok) {
    await recordAiUsageLog({
      adminId: admin.id,
      adminName,
      sessionId,
      sourceChannel,
      category,
      questionText: guardCheck.sanitizedText,
      answerText: '',
      processingMs,
      status: 'failed',
      failoverAttempts: aiRes.failoverAttempts || 0,
      securityFlags: guardCheck.flags,
      errorMessage: aiRes.error,
      logFullPayload: settings.log_full_payload,
    });

    return {
      ok: false,
      status: 'failed',
      error: aiRes.error,
    };
  }

  // Lapis 6: Output Secret Redaction & XSS Sanitizer
  const safeOut = guardAndSanitizeAiOutput(aiRes.text, settings);
  const allFlags = [...guardCheck.flags, ...safeOut.redactionFlags];
  const finalStatus = aiRes.recoveredViaFailover ? 'failover_recovered' : 'success';

  await recordAiUsageLog({
    adminId: admin.id,
    adminName,
    sessionId,
    sourceChannel,
    category,
    providerCode: aiRes.providerCode,
    modelName: aiRes.modelName,
    apiKeyId: aiRes.apiKeyId,
    accountLabel: aiRes.accountLabel,
    questionText: guardCheck.sanitizedText,
    answerText: safeOut.text,
    tokensInput: aiRes.tokensInput,
    tokensOutput: aiRes.tokensOutput,
    totalTokens: aiRes.totalTokens,
    processingMs,
    latencyMs: aiRes.latencyMs,
    status: finalStatus,
    failoverAttempts: aiRes.failoverAttempts,
    securityFlags: allFlags,
    logFullPayload: settings.log_full_payload,
  });

  return {
    ok: true,
    status: finalStatus,
    answer: safeOut.text,
    providerCode: aiRes.providerCode,
    modelName: aiRes.modelName,
    apiKeyId: aiRes.apiKeyId,
    accountLabel: aiRes.accountLabel,
    tokensInput: aiRes.tokensInput,
    tokensOutput: aiRes.tokensOutput,
    totalTokens: aiRes.totalTokens,
    latencyMs: aiRes.latencyMs,
    processingMs,
    category,
    failoverAttempts: aiRes.failoverAttempts,
    accessedModules: dataContext.accessedModules,
    matchedFaqTitles: faqMatch.matchedTitles,
  };
}

/**
 * Parser kalimat natural -> Draft Transaksi Finance terstruktur (Human-in-the-Loop).
 */
export async function runFinanceTextParser({ admin, text, coaAccounts = [] }) {
  const startedAt = Date.now();
  const settings = await getAiSettings();
  const adminName = admin?.full_name || admin?.username || 'Admin';

  if (!settings.route_finance_helper_enabled) {
    return {
      ok: false,
      error: 'Fitur AI Helper untuk input transaksi Finance sedang dinonaktifkan pada Konfigurasi Route.',
    };
  }

  const rateCheck = await enforceAiRateLimit(admin.id, settings);
  if (!rateCheck.allowed) {
    return { ok: false, error: rateCheck.reason };
  }

  const guardCheck = validateAndInspectUserInput(text, settings);
  if (!guardCheck.allowed) {
    return { ok: false, error: guardCheck.reason };
  }

  const paymentCoas = coaAccounts.filter((c) => c.is_payment_method);
  const counterpartCoas = coaAccounts.filter(
    (c) => !c.is_payment_method && c.account_type !== 'budget'
  );

  const coaReference = {
    payment_coas: paymentCoas.map((c) => ({ id: c.id, code: c.code, name: c.name })),
    counterpart_coas: counterpartCoas.map((c) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      type: c.account_type,
    })),
  };

  const taskDirective = [
    settings.finance_parser_prompt,
    'Kembalikan HANYA objek JSON valid tanpa markdown fence dengan struktur persis berikut:',
    '{ "direction": "in" | "out", "qty": number, "unit_amount": number, "payment_coa_id": "uuid dari payment_coas", "counterpart_coa_id": "uuid dari counterpart_coas", "payer_or_payee": "string", "reference_title": "string", "notes": "string", "confidence_note": "alasan singkat pemilihan kategori" }',
    'Konversi singkatan nominal Indonesia (mis. 600rb = 600000, 1.5jt = 1500000).',
  ].join('\n');

  const messages = buildIsolatedPromptPayload({
    settings,
    historyMessages: [],
    userMessage: guardCheck.sanitizedText,
    verifiedDataContext: JSON.stringify(coaReference),
    taskDirective,
  });

  const aiRes = await executeWithMultiAccountFailover({
    messages,
    settings,
    preferredProvider: 'auto',
    expectJson: true,
  });

  const processingMs = Date.now() - startedAt;

  if (!aiRes.ok) {
    await recordAiUsageLog({
      adminId: admin.id,
      adminName,
      sourceChannel: 'finance_helper',
      category: 'finance_parse',
      questionText: guardCheck.sanitizedText,
      processingMs,
      status: 'failed',
      failoverAttempts: aiRes.failoverAttempts || 0,
      errorMessage: aiRes.error,
      logFullPayload: settings.log_full_payload,
    });
    return { ok: false, error: aiRes.error };
  }

  // Ekstrak JSON dengan aman
  const cleanedRaw = String(aiRes.text || '')
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/i, '')
    .trim();

  let parsedJson;
  try {
    const startIdx = cleanedRaw.indexOf('{');
    const endIdx = cleanedRaw.lastIndexOf('}');
    const slice = startIdx >= 0 && endIdx > startIdx ? cleanedRaw.slice(startIdx, endIdx + 1) : cleanedRaw;
    parsedJson = JSON.parse(slice);
  } catch {
    return {
      ok: false,
      error: 'AI tidak mengembalikan format JSON transaksi yang valid. Silakan coba lagi.',
    };
  }

  // Validasi allowlist COA ID nyata (mencegah halusinasi UUID)
  const validPaymentIds = new Set(paymentCoas.map((c) => c.id));
  const validCounterpartIds = new Set(counterpartCoas.map((c) => c.id));

  if (!validPaymentIds.has(parsedJson.payment_coa_id)) {
    parsedJson.payment_coa_id = paymentCoas[0]?.id || null;
  }
  if (!validCounterpartIds.has(parsedJson.counterpart_coa_id)) {
    parsedJson.counterpart_coa_id = counterpartCoas[0]?.id || null;
  }

  const validated = aiFinanceParsedDraftSchema.safeParse(parsedJson);
  if (!validated.success) {
    return {
      ok: false,
      error: 'Hasil kategorisasi AI tidak lolos validasi skema transaksi.',
    };
  }

  await recordAiUsageLog({
    adminId: admin.id,
    adminName,
    sourceChannel: 'finance_helper',
    category: 'finance_parse',
    providerCode: aiRes.providerCode,
    modelName: aiRes.modelName,
    apiKeyId: aiRes.apiKeyId,
    accountLabel: aiRes.accountLabel,
    questionText: guardCheck.sanitizedText,
    answerText: JSON.stringify(validated.data),
    tokensInput: aiRes.tokensInput,
    tokensOutput: aiRes.tokensOutput,
    totalTokens: aiRes.totalTokens,
    processingMs,
    latencyMs: aiRes.latencyMs,
    status: aiRes.recoveredViaFailover ? 'failover_recovered' : 'success',
    failoverAttempts: aiRes.failoverAttempts,
    logFullPayload: settings.log_full_payload,
  });

  return {
    ok: true,
    draft: validated.data,
    meta: {
      providerCode: aiRes.providerCode,
      modelName: aiRes.modelName,
      accountLabel: aiRes.accountLabel,
      latencyMs: aiRes.latencyMs,
      totalTokens: aiRes.totalTokens,
    },
  };
}
