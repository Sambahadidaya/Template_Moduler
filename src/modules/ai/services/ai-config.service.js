import { createSupabaseAdminClient } from '@/supabase/admin';
import { decryptSensitiveData } from '@security/encryption';

export const DEFAULT_AI_SETTINGS = {
  id: 1,
  route_finance_helper_enabled: true,
  route_finance_helper_auto_fill: false,
  route_chat_data_finance: true,
  route_chat_data_accounting: true,
  route_chat_data_form: true,
  route_chat_data_qrcode: true,
  route_mcp_enabled: false,
  system_prompt:
    'Anda adalah AI Assistant profesional internal perusahaan. Jawablah secara akurat, sopan, terstruktur, dan hanya berdasarkan data terverifikasi yang diberikan sistem.',
  finance_parser_prompt:
    'Ekstrak informasi transaksi keuangan dari kalimat pengguna ke dalam format JSON ketat sesuai daftar COA yang tersedia.',
  data_query_prompt:
    'Gunakan hanya data terverifikasi di dalam blok <verified_internal_data> untuk menjawab pertanyaan data operasional.',
  max_input_chars: 4000,
  max_output_chars: 8000,
  allowed_input_languages: ['id', 'en'],
  output_language: 'id',
  response_style: 'balanced',
  unauthorized_data_message:
    'Anda tidak memiliki akses ke data tersebut. Hubungi Superadmin apabila Anda memerlukan hak akses modul terkait.',
  rate_limit_per_minute: 20,
  global_rate_limit_per_minute: 120,
  request_timeout_ms: 30000,
  max_failover_attempts: 5,
  quota_cooldown_minutes: 15,
  context_window_messages: 10,
  history_retention_days: 90,
  enable_prompt_guard: true,
  prompt_guard_mode: 'block',
  enable_output_secret_redaction: true,
  log_full_payload: true,
};

export async function getAiSettings() {
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data } = await supabaseAdmin
      .from('ai_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    return {
      ...DEFAULT_AI_SETTINGS,
      ...(data || {}),
    };
  } catch {
    return { ...DEFAULT_AI_SETTINGS };
  }
}

export async function listAiProviders() {
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data } = await supabaseAdmin
      .from('ai_providers')
      .select('*')
      .order('priority_order', { ascending: true });
    return data || [];
  } catch {
    return [];
  }
}

/**
 * Mengembalikan daftar akun API Key TANPA plaintext maupun ciphertext (aman untuk UI Config).
 */
export async function listAiApiKeysMasked() {
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data } = await supabaseAdmin
      .from('ai_api_keys')
      .select(
        'id, provider_id, provider_code, account_label, key_hint, priority_order, is_active, daily_token_limit, monthly_token_limit, cooldown_until, last_error_code, last_error_message, last_used_at, total_requests, total_tokens_used, created_at, updated_at'
      )
      .order('provider_code', { ascending: true })
      .order('priority_order', { ascending: true });
    return data || [];
  } catch {
    return [];
  }
}

/**
 * Mengambil akun API Key terdekripsi KHUSUS untuk failover router di server.
 * DILARANG diekspor atau dikembalikan langsung ke client component.
 */
export async function getDecryptedApiKeysForRouting() {
  const supabaseAdmin = createSupabaseAdminClient();
  const { data } = await supabaseAdmin
    .from('ai_api_keys')
    .select('*')
    .eq('is_active', true)
    .order('priority_order', { ascending: true });

  const results = [];
  for (const row of data || []) {
    try {
      const plainKey = decryptSensitiveData(row.encrypted_api_key);
      if (plainKey) {
        results.push({
          ...row,
          decrypted_api_key: plainKey,
        });
      }
    } catch {
      // Lewati key yang gagal didekripsi
    }
  }
  return results;
}

export async function listAiFaqEntries(onlyActive = false) {
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    let query = supabaseAdmin
      .from('ai_faq_entries')
      .select('*')
      .order('priority', { ascending: true })
      .order('updated_at', { ascending: false });

    if (onlyActive) {
      query = query.eq('is_active', true);
    }

    const { data } = await query;
    return data || [];
  } catch {
    return [];
  }
}

export async function listAdminMcpTokens(adminId, isSuperadmin = false) {
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    let query = supabaseAdmin
      .from('ai_mcp_tokens')
      .select(
        'id, admin_id, token_name, token_prefix, scope, allowed_tools, is_active, expires_at, last_used_at, usage_count, created_at, admins(full_name, username)'
      )
      .order('created_at', { ascending: false });

    if (!isSuperadmin) {
      query = query.eq('admin_id', adminId);
    }

    const { data } = await query;
    return data || [];
  } catch {
    return [];
  }
}

export async function getCompleteAiConfigBundle(admin) {
  const [settings, providers, apiKeys, faqs, mcpTokens] = await Promise.all([
    getAiSettings(),
    listAiProviders(),
    listAiApiKeysMasked(),
    listAiFaqEntries(false),
    listAdminMcpTokens(admin.id, Boolean(admin.is_superadmin)),
  ]);

  return {
    settings,
    providers,
    apiKeys,
    faqs,
    mcpTokens,
  };
}
