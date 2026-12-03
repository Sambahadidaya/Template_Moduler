-- ============================================================================
-- 012_notification_settings.sql
-- Pengaturan Notifikasi Gmail Realtime & Rekap Otomatis via Google Apps Script
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.notification_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  realtime_enabled BOOLEAN NOT NULL DEFAULT false,
  recap_enabled BOOLEAN NOT NULL DEFAULT false,
  recipient_emails TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  notify_all_forms BOOLEAN NOT NULL DEFAULT true,
  trigger_form_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  subject_template VARCHAR(160) NOT NULL DEFAULT '[Notifikasi Formulir] Pendaftaran Baru: {{form_title}}',
  body_template TEXT NOT NULL DEFAULT E'Halo Admin,\n\nTerdapat pengisian formulir baru:\n- Formulir: {{form_title}}\n- No. Registrasi: {{submission_number}}\n- Nama Responden: {{respondent_name}}\n- Email: {{respondent_email}}\n- Nominal: {{amount}}\n\nSilakan periksa Antrean Verifikasi pada dashboard.',
  recap_range_mode VARCHAR(24) NOT NULL DEFAULT 'weekly'
    CHECK (recap_range_mode IN ('weekly', 'monthly', 'custom_days')),
  recap_custom_days SMALLINT NOT NULL DEFAULT 7
    CHECK (recap_custom_days BETWEEN 1 AND 365),
  gas_notify_webhook_override TEXT NOT NULL DEFAULT '',
  gas_recap_webhook_override TEXT NOT NULL DEFAULT '',
  last_notified_at TIMESTAMPTZ,
  last_recap_at TIMESTAMPTZ,
  updated_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.notification_settings (id, realtime_enabled, recap_enabled, notify_all_forms)
VALUES (1, false, false, true)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.notification_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  channel VARCHAR(32) NOT NULL, -- 'realtime_form' | 'scheduled_recap' | 'test_ping'
  status VARCHAR(16) NOT NULL,  -- 'sent' | 'failed' | 'skipped'
  recipient_count SMALLINT NOT NULL DEFAULT 0,
  summary TEXT NOT NULL DEFAULT '',
  error_detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notification_logs_created_at
  ON public.notification_logs (created_at DESC);

ALTER TABLE public.notification_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notification_settings_select" ON public.notification_settings;
CREATE POLICY "notification_settings_select" ON public.notification_settings
  FOR SELECT TO authenticated
  USING (
    public.has_page_access('setting', '/setting/notifications', 'read')
    OR public.has_page_access('setting', '/setting', 'read')
  );

DROP POLICY IF EXISTS "notification_settings_write" ON public.notification_settings;
CREATE POLICY "notification_settings_write" ON public.notification_settings
  FOR ALL TO authenticated
  USING (public.has_page_access('setting', '/setting/notifications', 'write'))
  WITH CHECK (public.has_page_access('setting', '/setting/notifications', 'write'));

DROP POLICY IF EXISTS "notification_logs_select" ON public.notification_logs;
CREATE POLICY "notification_logs_select" ON public.notification_logs
  FOR SELECT TO authenticated
  USING (
    public.has_page_access('setting', '/setting/notifications', 'read')
    OR public.has_page_access('setting', '/setting', 'read')
  );
