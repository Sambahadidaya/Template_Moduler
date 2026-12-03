-- ============================================================================
-- MIGRATION 005: DASHBOARD POSTGRESQL MATERIALIZED VIEWS & COOLDOWN REFRESH
-- Masing-masing Materialized View memiliki UNIQUE INDEX agar mendukung
-- REFRESH MATERIALIZED VIEW CONCURRENTLY tanpa mengunci pembacaan tabel.
-- ============================================================================

-- 1. Tabel Log Refresh MV (view_name VARCHAR(48), duration_ms INTEGER)
CREATE TABLE IF NOT EXISTS public.mv_refresh_log (
  view_name VARCHAR(48) PRIMARY KEY,
  last_refreshed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  refreshed_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  duration_ms INTEGER NOT NULL DEFAULT 0
);

ALTER TABLE public.mv_refresh_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mv_refresh_log_read" ON public.mv_refresh_log;
CREATE POLICY "mv_refresh_log_read" ON public.mv_refresh_log
  FOR SELECT TO authenticated
  USING (public.is_active_admin());

-- 2. Materialized View: Finance Dashboard (Agregasi Bulanan & Status)
CREATE MATERIALIZED VIEW IF NOT EXISTS public.mv_finance_dashboard AS
SELECT
  COALESCE(TO_CHAR(DATE_TRUNC('month', ft.created_at), 'YYYY-MM'), TO_CHAR(CURRENT_DATE, 'YYYY-MM'))::VARCHAR(7) AS period_ym,
  COALESCE(SUM(ft.amount) FILTER (WHERE ft.direction = 'in' AND ft.status = 'valid'), 0)::NUMERIC(18,2) AS total_cash_in,
  COALESCE(SUM(ft.amount) FILTER (WHERE ft.direction = 'out' AND ft.status = 'valid'), 0)::NUMERIC(18,2) AS total_cash_out,
  (
    COALESCE(SUM(ft.amount) FILTER (WHERE ft.direction = 'in' AND ft.status = 'valid'), 0) -
    COALESCE(SUM(ft.amount) FILTER (WHERE ft.direction = 'out' AND ft.status = 'valid'), 0)
  )::NUMERIC(18,2) AS net_cashflow,
  COUNT(*) FILTER (WHERE ft.status = 'valid')::INTEGER AS valid_tx_count,
  (SELECT COUNT(*)::INTEGER FROM public.form_submissions fs WHERE fs.status = 'pending') AS pending_queue_count
FROM public.finance_transactions ft
GROUP BY 1;

CREATE UNIQUE INDEX IF NOT EXISTS uq_mv_finance_dashboard_period
  ON public.mv_finance_dashboard (period_ym);

-- 3. Materialized View: Accounting Summary (Saldo per Akun COA)
CREATE MATERIALIZED VIEW IF NOT EXISTS public.mv_accounting_summary AS
SELECT
  c.id AS coa_id,
  c.code,
  c.name,
  c.account_type,
  c.normal_balance,
  COALESCE(SUM(jl.debit) FILTER (WHERE jl.dimension = 'accrual'), 0)::NUMERIC(18,2) AS total_debit,
  COALESCE(SUM(jl.credit) FILTER (WHERE jl.dimension = 'accrual'), 0)::NUMERIC(18,2) AS total_credit,
  CASE
    WHEN c.normal_balance = 'debit' THEN
      (COALESCE(SUM(jl.debit) FILTER (WHERE jl.dimension = 'accrual'), 0) -
       COALESCE(SUM(jl.credit) FILTER (WHERE jl.dimension = 'accrual'), 0))::NUMERIC(18,2)
    ELSE
      (COALESCE(SUM(jl.credit) FILTER (WHERE jl.dimension = 'accrual'), 0) -
       COALESCE(SUM(jl.debit) FILTER (WHERE jl.dimension = 'accrual'), 0))::NUMERIC(18,2)
  END AS ending_balance
FROM public.coa_accounts c
LEFT JOIN public.journal_lines jl ON jl.coa_id = c.id
GROUP BY c.id, c.code, c.name, c.account_type, c.normal_balance;

CREATE UNIQUE INDEX IF NOT EXISTS uq_mv_accounting_summary_coa
  ON public.mv_accounting_summary (coa_id);

-- 4. Materialized View: Form Analytics (Konversi Responden per Form)
CREATE MATERIALIZED VIEW IF NOT EXISTS public.mv_form_analytics AS
SELECT
  df.id AS form_id,
  df.short_id,
  df.custom_slug,
  df.title,
  df.is_published,
  COUNT(fs.id)::INTEGER AS total_submissions,
  COUNT(fs.id) FILTER (WHERE fs.status = 'pending')::INTEGER AS pending_count,
  COUNT(fs.id) FILTER (WHERE fs.status = 'valid')::INTEGER AS valid_count,
  COUNT(fs.id) FILTER (WHERE fs.status = 'rejected')::INTEGER AS rejected_count,
  COALESCE(SUM(fs.amount) FILTER (WHERE fs.status = 'valid'), 0)::NUMERIC(18,2) AS verified_amount
FROM public.dynamic_forms df
LEFT JOIN public.form_submissions fs ON fs.form_id = df.id
GROUP BY df.id, df.short_id, df.custom_slug, df.title, df.is_published;

CREATE UNIQUE INDEX IF NOT EXISTS uq_mv_form_analytics_form
  ON public.mv_form_analytics (form_id);

-- Cabut akses anon ke seluruh Materialized View
REVOKE ALL ON public.mv_finance_dashboard FROM PUBLIC, anon;
REVOKE ALL ON public.mv_accounting_summary FROM PUBLIC, anon;
REVOKE ALL ON public.mv_form_analytics FROM PUBLIC, anon;
GRANT SELECT ON public.mv_finance_dashboard TO authenticated, service_role;
GRANT SELECT ON public.mv_accounting_summary TO authenticated, service_role;
GRANT SELECT ON public.mv_form_analytics TO authenticated, service_role;

-- 5. Fungsi RPC Refresh Materialized View dengan Cooldown Anti-DoS (Default 20 detik)
CREATE OR REPLACE FUNCTION public.refresh_dashboard_mv_concurrently(
  p_view_name VARCHAR(48),
  p_cooldown_seconds SMALLINT DEFAULT 20
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_last TIMESTAMPTZ;
  v_start TIMESTAMPTZ := clock_timestamp();
  v_duration INTEGER;
  v_actor UUID := auth.uid();
BEGIN
  IF NOT (public.is_active_admin() OR current_user = 'service_role') THEN
    RAISE EXCEPTION 'Akses ditolak untuk me-refresh Materialized View.';
  END IF;

  IF p_view_name NOT IN ('mv_finance_dashboard', 'mv_accounting_summary', 'mv_form_analytics') THEN
    RAISE EXCEPTION 'Nama Materialized View tidak dikenali: %', p_view_name;
  END IF;

  SELECT last_refreshed_at INTO v_last
  FROM public.mv_refresh_log
  WHERE view_name = p_view_name;

  IF v_last IS NOT NULL AND v_last > (NOW() - (p_cooldown_seconds || ' seconds')::INTERVAL) THEN
    RETURN jsonb_build_object(
      'refreshed', false,
      'throttled', true,
      'view_name', p_view_name,
      'last_refreshed_at', v_last
    );
  END IF;

  IF p_view_name = 'mv_finance_dashboard' THEN
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_finance_dashboard;
  ELSIF p_view_name = 'mv_accounting_summary' THEN
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_accounting_summary;
  ELSIF p_view_name = 'mv_form_analytics' THEN
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_form_analytics;
  END IF;

  v_duration := EXTRACT(MILLISECONDS FROM (clock_timestamp() - v_start))::INTEGER;

  INSERT INTO public.mv_refresh_log (view_name, last_refreshed_at, refreshed_by, duration_ms)
  VALUES (p_view_name, NOW(), v_actor, v_duration)
  ON CONFLICT (view_name) DO UPDATE SET
    last_refreshed_at = EXCLUDED.last_refreshed_at,
    refreshed_by = EXCLUDED.refreshed_by,
    duration_ms = EXCLUDED.duration_ms;

  RETURN jsonb_build_object(
    'refreshed', true,
    'throttled', false,
    'view_name', p_view_name,
    'last_refreshed_at', NOW(),
    'duration_ms', v_duration
  );
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_dashboard_mv_concurrently(VARCHAR, SMALLINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.refresh_dashboard_mv_concurrently(VARCHAR, SMALLINT) TO authenticated, service_role;
