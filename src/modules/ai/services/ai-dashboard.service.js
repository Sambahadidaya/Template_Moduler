import { createSupabaseAdminClient } from '@/supabase/admin';
import { listAiApiKeysMasked, listAiProviders } from './ai-config.service';

export async function getAiDashboardData() {
  const supabaseAdmin = createSupabaseAdminClient();
  const [providers, apiKeys] = await Promise.all([
    listAiProviders(),
    listAiApiKeysMasked(),
  ]);

  let mvRows = [];
  let recentLogs = [];
  let allUsageForLeaderboard = [];
  let lastRefreshedAt = new Date().toISOString();

  try {
    const [mvRes, recentRes, leaderRes, refreshRes] = await Promise.all([
      supabaseAdmin
        .from('mv_ai_dashboard')
        .select('*')
        .order('period_ym', { ascending: true }),
      supabaseAdmin
        .from('ai_usage_logs')
        .select(
          'id, admin_name_snapshot, source_channel, category, provider_code, model_name, account_label_snapshot, total_tokens, latency_ms, processing_ms, status, created_at'
        )
        .order('created_at', { ascending: false })
        .limit(12),
      supabaseAdmin
        .from('ai_usage_logs')
        .select('admin_id, admin_name_snapshot, total_tokens, latency_ms, status, created_at')
        .order('created_at', { ascending: false })
        .limit(1000),
      supabaseAdmin
        .from('mv_refresh_log')
        .select('last_refreshed_at')
        .eq('view_name', 'mv_ai_dashboard')
        .maybeSingle(),
    ]);

    mvRows = mvRes.data || [];
    recentLogs = recentRes.data || [];
    allUsageForLeaderboard = leaderRes.data || [];
    if (refreshRes.data?.last_refreshed_at) {
      lastRefreshedAt = refreshRes.data.last_refreshed_at;
    }
  } catch {
    // Fallback aman bila tabel belum dimigrasikan
  }

  let totalRequests = 0;
  let successCount = 0;
  let failedCount = 0;
  let totalTokensInput = 0;
  let totalTokensOutput = 0;
  let totalTokens = 0;
  let latencyWeightedSum = 0;

  const byPeriodMap = new Map();
  const byProviderMap = new Map();

  for (const row of mvRows) {
    const reqs = Number(row.total_requests || 0);
    const succ = Number(row.success_count || 0);
    const fail = Number(row.failed_count || 0);
    const tokIn = Number(row.total_tokens_input || 0);
    const tokOut = Number(row.total_tokens_output || 0);
    const tok = Number(row.total_tokens || 0);
    const lat = Number(row.avg_latency_ms || 0);

    totalRequests += reqs;
    successCount += succ;
    failedCount += fail;
    totalTokensInput += tokIn;
    totalTokensOutput += tokOut;
    totalTokens += tok;
    latencyWeightedSum += lat * reqs;

    const pPrev = byPeriodMap.get(row.period_ym) || { requests: 0, tokens: 0 };
    byPeriodMap.set(row.period_ym, {
      requests: pPrev.requests + reqs,
      tokens: pPrev.tokens + tok,
    });

    const provPrev = byProviderMap.get(row.provider_code) || { requests: 0, tokens: 0 };
    byProviderMap.set(row.provider_code, {
      requests: provPrev.requests + reqs,
      tokens: provPrev.tokens + tok,
    });
  }

  // Fallback jika MV belum di-refresh tetapi sudah ada log baru
  if (totalRequests === 0 && allUsageForLeaderboard.length > 0) {
    totalRequests = allUsageForLeaderboard.length;
    for (const log of allUsageForLeaderboard) {
      if (log.status === 'success' || log.status === 'failover_recovered') successCount += 1;
      else failedCount += 1;
      totalTokens += Number(log.total_tokens || 0);
      latencyWeightedSum += Number(log.latency_ms || 0);
    }
  }

  const avgLatencyMs = totalRequests > 0 ? Math.round(latencyWeightedSum / totalRequests) : 0;
  const successRate = totalRequests > 0 ? Math.round((successCount / totalRequests) * 100) : 100;

  // Leaderboard Top Admins
  const adminMap = new Map();
  for (const row of allUsageForLeaderboard) {
    const key = row.admin_id || row.admin_name_snapshot || 'unknown';
    const prev = adminMap.get(key) || {
      admin_id: row.admin_id,
      admin_name: row.admin_name_snapshot || 'Admin',
      request_count: 0,
      total_tokens: 0,
      last_used_at: row.created_at,
    };
    prev.request_count += 1;
    prev.total_tokens += Number(row.total_tokens || 0);
    if (row.created_at && (!prev.last_used_at || row.created_at > prev.last_used_at)) {
      prev.last_used_at = row.created_at;
    }
    adminMap.set(key, prev);
  }
  const topAdmins = Array.from(adminMap.values())
    .sort((a, b) => b.request_count - a.request_count)
    .slice(0, 5);

  const nowMs = Date.now();
  const activeProvidersCount = providers.filter((p) => p.is_enabled).length;
  const activeKeysCount = apiKeys.filter((k) => k.is_active).length;
  const cooldownKeysCount = apiKeys.filter(
    (k) => k.is_active && k.cooldown_until && new Date(k.cooldown_until).getTime() > nowMs
  ).length;

  const monthlyTrendLabels = Array.from(byPeriodMap.keys()).slice(-6);
  const monthlyTrendRequests = monthlyTrendLabels.map((k) => byPeriodMap.get(k).requests);
  const monthlyTrendTokens = monthlyTrendLabels.map((k) => byPeriodMap.get(k).tokens);

  const providerLabels = Array.from(byProviderMap.keys());
  const providerRequests = providerLabels.map((k) => byProviderMap.get(k).requests);

  return {
    lastRefreshedAt,
    totalRequests,
    successCount,
    failedCount,
    successRate,
    totalTokensInput,
    totalTokensOutput,
    totalTokens,
    avgLatencyMs,
    activeProvidersCount,
    totalProvidersCount: providers.length,
    activeKeysCount,
    cooldownKeysCount,
    monthlyTrendLabels,
    monthlyTrendRequests,
    monthlyTrendTokens,
    providerLabels,
    providerRequests,
    topAdmins,
    recentLogs,
  };
}
