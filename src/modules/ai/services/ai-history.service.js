import { createSupabaseAdminClient } from '@/supabase/admin';

export async function queryAiHistoryData(filters = {}) {
  const supabaseAdmin = createSupabaseAdminClient();
  const limit = Math.min(300, Math.max(10, Number(filters.limit || 100)));

  try {
    let query = supabaseAdmin
      .from('ai_usage_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (filters.provider_code && filters.provider_code !== 'all') {
      query = query.eq('provider_code', filters.provider_code);
    }
    if (filters.status && filters.status !== 'all') {
      query = query.eq('status', filters.status);
    }
    if (filters.category && filters.category !== 'all') {
      query = query.eq('category', filters.category);
    }
    if (filters.admin_id && filters.admin_id !== 'all') {
      query = query.eq('admin_id', filters.admin_id);
    }
    if (filters.date_from) {
      query = query.gte('created_at', `${filters.date_from}T00:00:00.000Z`);
    }
    if (filters.date_to) {
      query = query.lte('created_at', `${filters.date_to}T23:59:59.999Z`);
    }

    const [{ data: logs }, { data: allForSummary }] = await Promise.all([
      query,
      supabaseAdmin
        .from('ai_usage_logs')
        .select(
          'admin_id, admin_name_snapshot, provider_code, tokens_input, tokens_output, total_tokens, latency_ms, processing_ms, status, created_at'
        )
        .order('created_at', { ascending: false })
        .limit(1500),
    ]);

    let filteredLogs = logs || [];
    const searchQ = String(filters.search || '').trim().toLowerCase();
    if (searchQ) {
      filteredLogs = filteredLogs.filter(
        (r) =>
          String(r.question_text || '').toLowerCase().includes(searchQ) ||
          String(r.answer_text || '').toLowerCase().includes(searchQ) ||
          String(r.admin_name_snapshot || '').toLowerCase().includes(searchQ) ||
          String(r.model_name || '').toLowerCase().includes(searchQ) ||
          String(r.account_label_snapshot || '').toLowerCase().includes(searchQ)
      );
    }

    // Rekap per Provider & Leaderboard Admin
    const providerSummaryMap = new Map();
    const adminLeaderboardMap = new Map();

    for (const row of allForSummary || []) {
      const pKey = row.provider_code || 'system';
      const pPrev = providerSummaryMap.get(pKey) || {
        provider_code: pKey,
        total_requests: 0,
        success_count: 0,
        failed_count: 0,
        tokens_input: 0,
        tokens_output: 0,
        total_tokens: 0,
        latency_sum: 0,
        processing_sum: 0,
      };
      pPrev.total_requests += 1;
      if (row.status === 'success' || row.status === 'failover_recovered') pPrev.success_count += 1;
      else pPrev.failed_count += 1;
      pPrev.tokens_input += Number(row.tokens_input || 0);
      pPrev.tokens_output += Number(row.tokens_output || 0);
      pPrev.total_tokens += Number(row.total_tokens || 0);
      pPrev.latency_sum += Number(row.latency_ms || 0);
      pPrev.processing_sum += Number(row.processing_ms || 0);
      providerSummaryMap.set(pKey, pPrev);

      const aKey = row.admin_id || row.admin_name_snapshot || 'unknown';
      const aPrev = adminLeaderboardMap.get(aKey) || {
        admin_id: row.admin_id || aKey,
        admin_name: row.admin_name_snapshot || 'Admin',
        total_requests: 0,
        total_tokens: 0,
        latency_sum: 0,
        last_used_at: row.created_at,
      };
      aPrev.total_requests += 1;
      aPrev.total_tokens += Number(row.total_tokens || 0);
      aPrev.latency_sum += Number(row.latency_ms || 0);
      if (row.created_at && (!aPrev.last_used_at || row.created_at > aPrev.last_used_at)) {
        aPrev.last_used_at = row.created_at;
      }
      adminLeaderboardMap.set(aKey, aPrev);
    }

    const providerSummaries = Array.from(providerSummaryMap.values()).map((p) => ({
      ...p,
      avg_latency_ms: p.total_requests > 0 ? Math.round(p.latency_sum / p.total_requests) : 0,
      avg_processing_ms: p.total_requests > 0 ? Math.round(p.processing_sum / p.total_requests) : 0,
    }));

    const adminLeaderboard = Array.from(adminLeaderboardMap.values())
      .map((a) => ({
        ...a,
        avg_latency_ms: a.total_requests > 0 ? Math.round(a.latency_sum / a.total_requests) : 0,
      }))
      .sort((a, b) => b.total_requests - a.total_requests);

    return {
      logs: filteredLogs,
      providerSummaries,
      adminLeaderboard,
    };
  } catch {
    return {
      logs: [],
      providerSummaries: [],
      adminLeaderboard: [],
    };
  }
}
