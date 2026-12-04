'use server';

import { z } from 'zod';
import { SECURITY_CONFIG } from '@/config/security.config';
import { enforceRateLimit } from '@security/rate-limiter';
import { getAuthenticatedAdminProfile } from '@security/rbac-guard';
import { createSupabaseServerClient } from '@/supabase/server';
import { getFinanceDashboardSummary } from '@modules/finance/services/cashflow.service';
import { getCompleteAccountingSnapshot } from '@modules/accounting/services/accounting.service';
import { listPublishedAndDraftForms } from '@modules/form/services/slug.service';

const refreshRequestSchema = z.object({
  viewName: z.enum([
    'mv_finance_dashboard',
    'mv_accounting_summary',
    'mv_form_analytics',
    'mv_qrcode_dashboard',
    'mv_ai_dashboard',
  ]),
});

export async function refreshDashboardViewAction(rawInput) {
  const parsed = refreshRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Nama Materialized View tidak valid.' };
  }

  const admin = await getAuthenticatedAdminProfile();
  if (!admin) {
    return { ok: false, error: 'Sesi autentikasi diperlukan.' };
  }

  const rate = await enforceRateLimit('mvRefresh', parsed.data.viewName);
  if (!rate.allowed) {
    return {
      ok: false,
      error: 'Permintaan refresh terlalu sering. Tunggu beberapa detik.',
    };
  }

  const nowIso = new Date().toISOString();

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc('refresh_dashboard_mv_concurrently', {
      p_view_name: parsed.data.viewName,
      p_cooldown_seconds: SECURITY_CONFIG.mvCooldownSeconds,
    });

    if (error) {
      return { ok: false, error: 'Gagal me-refresh Materialized View.' };
    }

    return {
      ok: true,
      refreshed: Boolean(data?.refreshed),
      throttled: Boolean(data?.throttled),
      viewName: parsed.data.viewName,
      lastRefreshedAt: data?.last_refreshed_at || nowIso,
      cooldownSeconds: SECURITY_CONFIG.mvCooldownSeconds,
    };
  } catch {
    return { ok: false, error: 'Gangguan koneksi saat memperbarui Materialized View.' };
  }
}

export async function getExecutiveDashboardDataAction() {
  const [financeSummary, accountingSnapshot, forms] = await Promise.all([
    getFinanceDashboardSummary(),
    getCompleteAccountingSnapshot(),
    listPublishedAndDraftForms(),
  ]);

  let lastRefreshedAt = new Date().toISOString();
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from('mv_refresh_log')
      .select('last_refreshed_at')
      .order('last_refreshed_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data?.last_refreshed_at) {
      lastRefreshedAt = data.last_refreshed_at;
    }
  } catch {
    // Gunakan waktu server saat ini
  }

  return {
    financeSummary,
    accountingSnapshot,
    publishedFormsCount: forms.filter((f) => f.is_published).length,
    forms,
    lastRefreshedAt,
  };
}
