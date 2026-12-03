-- ============================================================================
-- 011_template_opacity_and_audit_purge.sql
-- 1. Transparansi & Overlay Redup Gambar Latar pada Desainer Template Cetak
-- 2. Pengelolaan & Auto-Purge Terjadwal Audit Log
-- ============================================================================

-- 1. Kolom Transparansi & Overlay Redup Background Template
ALTER TABLE public.print_templates
  ADD COLUMN IF NOT EXISTS bg_opacity SMALLINT NOT NULL DEFAULT 100
    CHECK (bg_opacity BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS bg_overlay_dim SMALLINT NOT NULL DEFAULT 0
    CHECK (bg_overlay_dim BETWEEN 0 AND 85);

-- 2. Tabel Pengaturan Retensi & Auto-Delete Audit Log
CREATE TABLE IF NOT EXISTS public.audit_retention_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  auto_purge_enabled BOOLEAN NOT NULL DEFAULT false,
  schedule_mode VARCHAR(24) NOT NULL DEFAULT 'weekly'
    CHECK (schedule_mode IN ('daily_12', 'weekly', 'custom_days')),
  custom_interval_days SMALLINT NOT NULL DEFAULT 7
    CHECK (custom_interval_days BETWEEN 1 AND 365),
  retention_days SMALLINT NOT NULL DEFAULT 30
    CHECK (retention_days BETWEEN 0 AND 365),
  purge_hour_wib SMALLINT NOT NULL DEFAULT 12
    CHECK (purge_hour_wib BETWEEN 0 AND 23),
  last_purged_at TIMESTAMPTZ,
  updated_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.audit_retention_settings (
  id, auto_purge_enabled, schedule_mode, custom_interval_days, retention_days, purge_hour_wib
)
VALUES (1, false, 'weekly', 7, 30, 12)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.audit_retention_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "audit_retention_select" ON public.audit_retention_settings;
CREATE POLICY "audit_retention_select" ON public.audit_retention_settings
  FOR SELECT TO authenticated
  USING (
    public.has_page_access('setting', '/setting/audit', 'read')
    OR public.has_page_access('setting', '/setting', 'read')
  );

DROP POLICY IF EXISTS "audit_retention_write" ON public.audit_retention_settings;
CREATE POLICY "audit_retention_write" ON public.audit_retention_settings
  FOR ALL TO authenticated
  USING (public.has_page_access('setting', '/setting/audit', 'write'))
  WITH CHECK (public.has_page_access('setting', '/setting/audit', 'write'));

-- Perluas policy baca audit_logs agar mencakup rute /setting/audit
DROP POLICY IF EXISTS "audit_logs_select" ON public.audit_logs;
CREATE POLICY "audit_logs_select" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (
    public.has_page_access('setting', '/setting', 'read')
    OR public.has_page_access('setting', '/setting/audit', 'read')
  );

-- 3. RPC Pembersihan / Format / Hapus Terpilih Audit Log (Mencatat 1 Baris Jejak Pembersihan)
CREATE OR REPLACE FUNCTION public.purge_audit_logs(
  p_actor_id UUID DEFAULT NULL,
  p_older_than TIMESTAMPTZ DEFAULT NULL,
  p_ids BIGINT[] DEFAULT NULL,
  p_mode VARCHAR(32) DEFAULT 'manual_format'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted INTEGER := 0;
BEGIN
  PERFORM set_config('app.allow_audit_purge', 'on', true);

  IF p_ids IS NOT NULL AND array_length(p_ids, 1) > 0 THEN
    DELETE FROM public.audit_logs WHERE id = ANY(p_ids);
  ELSIF p_older_than IS NOT NULL THEN
    DELETE FROM public.audit_logs WHERE created_at < p_older_than;
  ELSE
    DELETE FROM public.audit_logs;
  END IF;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  PERFORM set_config('app.allow_audit_purge', 'off', true);

  -- Selalu sisakan 1 catatan ringkas bahwa audit log telah dibersihkan
  INSERT INTO public.audit_logs (
    actor_id,
    module_id,
    action_name,
    target_table,
    target_id,
    payload_diff
  )
  VALUES (
    p_actor_id,
    'setting',
    'AUDIT_LOGS_PURGED',
    'audit_logs',
    COALESCE(p_mode, 'manual_format'),
    jsonb_build_object(
      'message', 'Audit log dibersihkan',
      'deleted_count', v_deleted,
      'mode', p_mode,
      'older_than', p_older_than
    )
  );

  UPDATE public.audit_retention_settings
  SET last_purged_at = NOW(), updated_at = NOW()
  WHERE id = 1;

  RETURN jsonb_build_object(
    'deleted_count', v_deleted,
    'mode', p_mode,
    'purged_at', NOW()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.purge_audit_logs(UUID, TIMESTAMPTZ, BIGINT[], VARCHAR) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_audit_logs(UUID, TIMESTAMPTZ, BIGINT[], VARCHAR) TO service_role;
