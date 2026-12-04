import { z } from 'zod';

export const AI_PROVIDER_CODES = ['openai', 'gemini', 'anthropic', 'openai_compatible'];

export const aiRouteConfigSchema = z.object({
  route_finance_helper_enabled: z.boolean(),
  route_finance_helper_auto_fill: z.boolean(),
  route_chat_data_finance: z.boolean(),
  route_chat_data_accounting: z.boolean(),
  route_chat_data_form: z.boolean(),
  route_chat_data_qrcode: z.boolean(),
  route_mcp_enabled: z.boolean(),
});

export const aiBehaviorConfigSchema = z.object({
  system_prompt: z.string().trim().min(10, 'System prompt minimal 10 karakter').max(12000),
  finance_parser_prompt: z.string().trim().min(10).max(6000),
  data_query_prompt: z.string().trim().min(10).max(6000),
  max_input_chars: z.coerce.number().int().min(100).max(32000),
  max_output_chars: z.coerce.number().int().min(200).max(64000),
  allowed_input_languages: z
    .array(z.string().trim().min(2).max(16))
    .min(1, 'Pilih minimal 1 bahasa input')
    .max(12),
  output_language: z.string().trim().min(2).max(16),
  response_style: z.enum(['concise', 'balanced', 'detailed']),
  unauthorized_data_message: z.string().trim().min(5).max(1000),
});

export const aiAdvancedConfigSchema = z.object({
  rate_limit_per_minute: z.coerce.number().int().min(1).max(300),
  global_rate_limit_per_minute: z.coerce.number().int().min(5).max(2000),
  request_timeout_ms: z.coerce.number().int().min(3000).max(60000),
  max_failover_attempts: z.coerce.number().int().min(1).max(20),
  quota_cooldown_minutes: z.coerce.number().int().min(1).max(1440),
  context_window_messages: z.coerce.number().int().min(0).max(40),
  history_retention_days: z.coerce.number().int().min(1).max(3650),
  enable_prompt_guard: z.boolean(),
  prompt_guard_mode: z.enum(['block', 'sanitize_and_warn']),
  enable_output_secret_redaction: z.boolean(),
  log_full_payload: z.boolean(),
});

export const aiProviderParamsSchema = z
  .object({
    // OpenAI
    temperature: z.coerce.number().min(0).max(2).optional(),
    max_completion_tokens: z.coerce.number().int().min(64).max(32768).optional(),
    top_p: z.coerce.number().min(0).max(1).optional(),
    presence_penalty: z.coerce.number().min(-2).max(2).optional(),
    frequency_penalty: z.coerce.number().min(-2).max(2).optional(),
    reasoning_effort: z.enum(['low', 'medium', 'high']).optional(),
    seed: z.coerce.number().int().optional().nullable(),
    // Gemini
    maxOutputTokens: z.coerce.number().int().min(64).max(32768).optional(),
    topP: z.coerce.number().min(0).max(1).optional(),
    topK: z.coerce.number().int().min(1).max(100).optional(),
    thinkingBudget: z.coerce.number().int().min(0).max(24576).optional(),
    // Anthropic & OpenAI-Compatible
    max_tokens: z.coerce.number().int().min(64).max(32768).optional(),
  })
  .passthrough();

export const aiProviderUpdateSchema = z.object({
  id: z.string().uuid(),
  display_name: z.string().trim().min(2).max(80),
  is_enabled: z.boolean(),
  priority_order: z.coerce.number().int().min(1).max(100),
  default_model: z.string().trim().min(2).max(120),
  available_models: z.array(z.string().trim().min(1).max(120)).min(1).max(30),
  base_url: z.string().trim().max(300).optional().default(''),
  provider_params: aiProviderParamsSchema,
});

export const aiApiKeyCreateSchema = z.object({
  provider_id: z.string().uuid(),
  provider_code: z.enum(AI_PROVIDER_CODES),
  account_label: z.string().trim().min(2, 'Nama/label akun wajib diisi').max(100),
  api_key: z.string().trim().min(8, 'API Key terlalu pendek').max(512),
  priority_order: z.coerce.number().int().min(1).max(100).default(1),
  is_active: z.boolean().default(true),
  daily_token_limit: z.coerce.number().int().min(1000).max(50000000).nullable().optional(),
  monthly_token_limit: z.coerce.number().int().min(1000).max(500000000).nullable().optional(),
});

export const aiApiKeyUpdateSchema = z.object({
  id: z.string().uuid(),
  account_label: z.string().trim().min(2).max(100),
  api_key: z.string().trim().max(512).optional().default(''),
  priority_order: z.coerce.number().int().min(1).max(100),
  is_active: z.boolean(),
  daily_token_limit: z.coerce.number().int().min(1000).max(50000000).nullable().optional(),
  monthly_token_limit: z.coerce.number().int().min(1000).max(500000000).nullable().optional(),
});

export const aiFaqSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(2, 'Judul wajib diisi').max(180),
  category: z.string().trim().min(1).max(64).default('umum'),
  data_type: z.enum(['faq', 'raw_text', 'structured_json']).default('faq'),
  question_keywords: z.string().trim().max(1000).default(''),
  content: z.string().trim().min(2, 'Konten wajib diisi').max(20000),
  priority: z.coerce.number().int().min(1).max(100).default(10),
  is_active: z.boolean().default(true),
});

export const aiMcpTokenCreateSchema = z.object({
  token_name: z.string().trim().min(2, 'Nama token/perangkat wajib diisi').max(100),
  scope: z.enum(['read_only', 'read_write']).default('read_only'),
  allowed_tools: z.array(z.string().trim().min(2).max(64)).min(1).max(20),
  expires_in_days: z.coerce.number().int().min(1).max(365).nullable().optional(),
});

export const aiChatSendSchema = z.object({
  session_id: z.string().uuid().nullable().optional(),
  message: z.string().trim().min(1, 'Pesan tidak boleh kosong').max(32000),
  preferred_provider: z.enum(['auto', ...AI_PROVIDER_CODES]).optional().default('auto'),
});

export const aiFinanceParseSchema = z.object({
  text: z.string().trim().min(3, 'Masukkan deskripsi transaksi').max(1500),
});

export const aiFinanceParsedDraftSchema = z.object({
  direction: z.enum(['in', 'out']),
  qty: z.coerce.number().int().min(1).max(32767).default(1),
  unit_amount: z.coerce.number().min(0).max(999999999999),
  payment_coa_id: z.string().uuid().optional().nullable(),
  counterpart_coa_id: z.string().uuid().optional().nullable(),
  payer_or_payee: z.string().trim().max(160).default(''),
  reference_title: z.string().trim().max(200).default(''),
  notes: z.string().trim().max(500).default(''),
  confidence_note: z.string().trim().max(300).default(''),
});

export const aiHistoryFilterSchema = z.object({
  provider_code: z.string().trim().max(32).optional().default('all'),
  status: z.string().trim().max(32).optional().default('all'),
  category: z.string().trim().max(48).optional().default('all'),
  admin_id: z.string().trim().max(64).optional().default('all'),
  search: z.string().trim().max(120).optional().default(''),
  date_from: z.string().trim().max(24).optional().default(''),
  date_to: z.string().trim().max(24).optional().default(''),
  limit: z.coerce.number().int().min(10).max(300).optional().default(100),
});

export const aiHistoryPurgeSchema = z
  .object({
    operator: z.enum(['older_than', 'newer_than', 'all']).default('older_than'),
    days: z.coerce
      .number()
      .int('Jumlah hari harus berupa bilangan bulat')
      .min(1, 'Minimal 1 hari')
      .max(3650, 'Maksimal 3650 hari')
      .optional(),
  })
  .superRefine((val, ctx) => {
    if (val.operator !== 'all' && (!val.days || Number.isNaN(val.days))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['days'],
        message: 'Jumlah hari wajib diisi antara 1 hingga 3650 hari.',
      });
    }
  });
