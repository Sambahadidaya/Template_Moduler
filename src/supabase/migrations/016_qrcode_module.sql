-- ============================================================================
-- MIGRATION 016: MODUL QR CODE (RIWAYAT QR, MULTI-TEMPLATE DESAIN QR & MV)
-- Prinsip:
-- 1. Kolom No (qr_code_no) bertipe SMALLINT (INT2, 2 byte, 1..32767).
-- 2. Gambar QR TIDAK disimpan di database (dirender dinamis dari website).
-- 3. Multi-template desain QR (qr_design_templates) mendukung > 1 preset
--    dan dapat dipakai kembali di modul Finance (/finance/design-kwt-inv).
-- 4. Strict RLS + Materialized View mv_qrcode_dashboard dengan cooldown refresh.
-- ============================================================================

-- 1. Tambah nilai 'qrcode' pada ENUM modul
ALTER TYPE public.module_code_enum ADD VALUE IF NOT EXISTS 'qrcode';

-- 2. Tabel Riwayat QR Code (Hanya metadata teks, tanpa penyimpanan gambar)
CREATE TABLE IF NOT EXISTS public.qr_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  qr_code_no SMALLINT NOT NULL,
  qr_name VARCHAR(160) NOT NULL,
  qr_content TEXT NOT NULL,
  content_type VARCHAR(8) NOT NULL DEFAULT 'text',
  created_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_qr_codes_no_positive CHECK (qr_code_no >= 1 AND qr_code_no <= 32767),
  CONSTRAINT chk_qr_codes_content_type CHECK (content_type IN ('url', 'text')),
  CONSTRAINT chk_qr_codes_content_len CHECK (LENGTH(TRIM(qr_content)) >= 1 AND LENGTH(qr_content) <= 2000)
);

CREATE INDEX IF NOT EXISTS idx_qr_codes_created_at ON public.qr_codes (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_qr_codes_no ON public.qr_codes (qr_code_no DESC);

-- 3. Tabel Multi-Template Desain QR Code (> 1 preset, reusable di /finance/design-kwt-inv)
CREATE TABLE IF NOT EXISTS public.qr_design_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT false,
  -- Warna kode, mata QR & latar belakang
  fg_color CHAR(7) NOT NULL DEFAULT '#09090B',
  eye_color CHAR(7),
  bg_color CHAR(7) NOT NULL DEFAULT '#FFFFFF',
  bg_transparent BOOLEAN NOT NULL DEFAULT false,
  -- Gaya modul & finder pattern
  dot_style VARCHAR(16) NOT NULL DEFAULT 'square',
  eye_style VARCHAR(16) NOT NULL DEFAULT 'square',
  -- Kepadatan (Error Correction Level), quiet zone & ukuran render
  error_correction CHAR(1) NOT NULL DEFAULT 'M',
  quiet_zone SMALLINT NOT NULL DEFAULT 2,
  qr_size_px SMALLINT NOT NULL DEFAULT 480,
  -- Bentuk wadah / frame hasil QR
  frame_shape VARCHAR(16) NOT NULL DEFAULT 'square',
  border_radius_px SMALLINT NOT NULL DEFAULT 0,
  frame_padding_px SMALLINT NOT NULL DEFAULT 16,
  frame_border_width SMALLINT NOT NULL DEFAULT 0,
  frame_border_color CHAR(7) NOT NULL DEFAULT '#E4E4E7',
  -- Logo tengah (WebP hasil upload hardening sharp)
  use_logo BOOLEAN NOT NULL DEFAULT false,
  logo_data_webp TEXT,
  logo_size_percent SMALLINT NOT NULL DEFAULT 22,
  logo_shape VARCHAR(16) NOT NULL DEFAULT 'rounded',
  logo_bg_padding BOOLEAN NOT NULL DEFAULT true,
  -- Teks statis / dinamis & tipografi ala /finance/design-kwt-inv
  show_text BOOLEAN NOT NULL DEFAULT false,
  text_mode VARCHAR(16) NOT NULL DEFAULT 'dynamic',
  static_text VARCHAR(160) NOT NULL DEFAULT '',
  dynamic_template VARCHAR(160) NOT NULL DEFAULT '{{qr_name}}',
  text_position VARCHAR(16) NOT NULL DEFAULT 'bottom',
  text_align VARCHAR(12) NOT NULL DEFAULT 'center',
  text_offset_x SMALLINT NOT NULL DEFAULT 0,
  text_offset_y SMALLINT NOT NULL DEFAULT 8,
  font_family VARCHAR(24) NOT NULL DEFAULT 'poppins',
  font_size SMALLINT NOT NULL DEFAULT 16,
  font_bold BOOLEAN NOT NULL DEFAULT true,
  font_italic BOOLEAN NOT NULL DEFAULT false,
  font_underline BOOLEAN NOT NULL DEFAULT false,
  text_color CHAR(7) NOT NULL DEFAULT '#09090B',
  letter_spacing SMALLINT NOT NULL DEFAULT 0,
  updated_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_qr_tpl_dot_style CHECK (dot_style IN ('square', 'dots', 'rounded', 'star', 'diamond', 'classy')),
  CONSTRAINT chk_qr_tpl_eye_style CHECK (eye_style IN ('square', 'rounded', 'circle')),
  CONSTRAINT chk_qr_tpl_ecc CHECK (error_correction IN ('L', 'M', 'Q', 'H')),
  CONSTRAINT chk_qr_tpl_quiet_zone CHECK (quiet_zone >= 0 AND quiet_zone <= 8),
  CONSTRAINT chk_qr_tpl_size CHECK (qr_size_px >= 200 AND qr_size_px <= 1024),
  CONSTRAINT chk_qr_tpl_frame_shape CHECK (frame_shape IN ('square', 'circle', 'custom')),
  CONSTRAINT chk_qr_tpl_radius CHECK (border_radius_px >= 0 AND border_radius_px <= 200),
  CONSTRAINT chk_qr_tpl_padding CHECK (frame_padding_px >= 0 AND frame_padding_px <= 64),
  CONSTRAINT chk_qr_tpl_border_w CHECK (frame_border_width >= 0 AND frame_border_width <= 12),
  CONSTRAINT chk_qr_tpl_logo_size CHECK (logo_size_percent >= 10 AND logo_size_percent <= 32),
  CONSTRAINT chk_qr_tpl_logo_shape CHECK (logo_shape IN ('square', 'rounded', 'circle')),
  CONSTRAINT chk_qr_tpl_text_mode CHECK (text_mode IN ('static', 'dynamic')),
  CONSTRAINT chk_qr_tpl_text_pos CHECK (text_position IN ('bottom', 'top')),
  CONSTRAINT chk_qr_tpl_text_align CHECK (text_align IN ('left', 'center', 'right')),
  CONSTRAINT chk_qr_tpl_font_size CHECK (font_size >= 8 AND font_size <= 48)
);

CREATE INDEX IF NOT EXISTS idx_qr_design_templates_default
  ON public.qr_design_templates (is_default DESC, updated_at DESC);

-- Seed 1 template default bawaan apabila tabel masih kosong
INSERT INTO public.qr_design_templates (name, is_default)
SELECT 'Standar Korporat', true
WHERE NOT EXISTS (SELECT 1 FROM public.qr_design_templates);

-- 4. Strict Row Level Security (RLS)
ALTER TABLE public.qr_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_design_templates ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.qr_codes FROM PUBLIC, anon;
REVOKE ALL ON public.qr_design_templates FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.qr_codes TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.qr_design_templates TO authenticated, service_role;

DROP POLICY IF EXISTS "qr_codes_admin_all" ON public.qr_codes;
CREATE POLICY "qr_codes_admin_all" ON public.qr_codes
  FOR ALL TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

DROP POLICY IF EXISTS "qr_design_templates_admin_all" ON public.qr_design_templates;
CREATE POLICY "qr_design_templates_admin_all" ON public.qr_design_templates
  FOR ALL TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- 5. Materialized View: QR Code Dashboard (Agregasi Bulanan)
CREATE MATERIALIZED VIEW IF NOT EXISTS public.mv_qrcode_dashboard AS
SELECT
  COALESCE(TO_CHAR(DATE_TRUNC('month', q.created_at), 'YYYY-MM'), TO_CHAR(CURRENT_DATE, 'YYYY-MM'))::VARCHAR(7) AS period_ym,
  COUNT(*)::INTEGER AS total_qr_count,
  COUNT(*) FILTER (WHERE q.content_type = 'url')::INTEGER AS url_qr_count,
  COUNT(*) FILTER (WHERE q.content_type = 'text')::INTEGER AS text_qr_count
FROM public.qr_codes q
GROUP BY 1;

CREATE UNIQUE INDEX IF NOT EXISTS uq_mv_qrcode_dashboard_period
  ON public.mv_qrcode_dashboard (period_ym);

REVOKE ALL ON public.mv_qrcode_dashboard FROM PUBLIC, anon;
GRANT SELECT ON public.mv_qrcode_dashboard TO authenticated, service_role;

-- 6. Perbarui fungsi RPC Refresh Materialized View agar mendukung mv_qrcode_dashboard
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

  IF p_view_name NOT IN (
    'mv_finance_dashboard',
    'mv_accounting_summary',
    'mv_form_analytics',
    'mv_qrcode_dashboard'
  ) THEN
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
  ELSIF p_view_name = 'mv_qrcode_dashboard' THEN
    REFRESH MATERIALIZED VIEW CONCURRENTLY public.mv_qrcode_dashboard;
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
