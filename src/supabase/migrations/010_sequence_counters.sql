-- ============================================================================
-- 010_sequence_counters.sql
-- Manajemen Custom & Reset Sequence Penomoran Dokumen pada Modul Setting
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.sequence_configs (
  seq_key VARCHAR(32) PRIMARY KEY,
  seq_name VARCHAR(64) NOT NULL UNIQUE,
  label VARCHAR(80) NOT NULL,
  default_prefix VARCHAR(10) NOT NULL,
  custom_prefix VARCHAR(10) NOT NULL,
  pad_length SMALLINT NOT NULL DEFAULT 6 CHECK (pad_length BETWEEN 3 AND 10),
  include_year_month BOOLEAN NOT NULL DEFAULT true,
  updated_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.sequence_configs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sequence_configs_select" ON public.sequence_configs;
CREATE POLICY "sequence_configs_select" ON public.sequence_configs
  FOR SELECT TO authenticated
  USING (
    public.has_page_access('setting', '/setting/sequences', 'read')
    OR public.has_page_access('setting', '/setting', 'read')
  );

INSERT INTO public.sequence_configs (
  seq_key, seq_name, label, default_prefix, custom_prefix, pad_length, include_year_month
)
VALUES
  ('transaction', 'public.seq_transaction_no', 'Nomor Transaksi Finance (TRX)', 'TRX', 'TRX', 6, true),
  ('receipt', 'public.seq_receipt_no', 'Nomor Kwitansi Resmi (KWT)', 'KWT', 'KWT', 6, true),
  ('invoice', 'public.seq_invoice_no', 'Nomor Invoice Tagihan (INV)', 'INV', 'INV', 6, true),
  ('journal', 'public.seq_journal_no', 'Nomor Jurnal Umum (JRN)', 'JRN', 'JRN', 6, true),
  ('adjusting', 'public.seq_adjusting_no', 'Nomor Jurnal Penyesuaian (AJE)', 'AJE', 'AJE', 6, true),
  ('correcting', 'public.seq_correcting_no', 'Nomor Jurnal Koreksi (COR)', 'COR', 'COR', 6, true),
  ('submission', 'public.seq_submission_no', 'Nomor Registrasi Responden (REG)', 'REG', 'REG', 6, true),
  ('coa', 'public.seq_coa_number', 'Nomor Kode Akun COA Otomatis', '1', '1', 4, false)
ON CONFLICT (seq_key) DO NOTHING;

-- Perbarui fungsi format_seq_number agar membaca custom_prefix & pad_length jika dikonfigurasi
CREATE OR REPLACE FUNCTION public.format_seq_number(
  p_prefix VARCHAR(8),
  p_seq REGCLASS
)
RETURNS VARCHAR(28)
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
  v_cfg RECORD;
  v_next BIGINT;
  v_prefix TEXT;
  v_pad SMALLINT;
BEGIN
  v_next := nextval(p_seq);

  SELECT custom_prefix, pad_length, include_year_month
  INTO v_cfg
  FROM public.sequence_configs
  WHERE seq_name::regclass = p_seq
  LIMIT 1;

  v_prefix := COALESCE(NULLIF(v_cfg.custom_prefix, ''), p_prefix);
  v_pad := COALESCE(v_cfg.pad_length, 6);

  IF v_cfg.include_year_month IS FALSE THEN
    RETURN (v_prefix || '-' || LPAD(v_next::TEXT, v_pad, '0'))::VARCHAR(28);
  END IF;

  RETURN (
    v_prefix || '-' ||
    TO_CHAR(CURRENT_DATE, 'YYYYMM') || '-' ||
    LPAD(v_next::TEXT, v_pad, '0')
  )::VARCHAR(28);
END;
$$;

-- RPC Baca Status Seluruh Sequence saat ini (beserta nomor berikutnya yang akan terbit)
CREATE OR REPLACE FUNCTION public.get_sequence_status()
RETURNS TABLE (
  seq_key VARCHAR,
  seq_name VARCHAR,
  label VARCHAR,
  default_prefix VARCHAR,
  custom_prefix VARCHAR,
  pad_length SMALLINT,
  include_year_month BOOLEAN,
  last_value BIGINT,
  is_called BOOLEAN,
  next_value BIGINT,
  next_preview VARCHAR,
  updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r RECORD;
  v_last BIGINT;
  v_called BOOLEAN;
  v_next BIGINT;
  v_ym TEXT := TO_CHAR(CURRENT_DATE, 'YYYYMM');
BEGIN
  FOR r IN SELECT * FROM public.sequence_configs ORDER BY seq_key LOOP
    EXECUTE format('SELECT last_value, is_called FROM %s', r.seq_name)
      INTO v_last, v_called;

    v_next := CASE WHEN v_called THEN v_last + 1 ELSE v_last END;

    seq_key := r.seq_key;
    seq_name := r.seq_name;
    label := r.label;
    default_prefix := r.default_prefix;
    custom_prefix := r.custom_prefix;
    pad_length := r.pad_length;
    include_year_month := r.include_year_month;
    last_value := v_last;
    is_called := v_called;
    next_value := v_next;
    next_preview := CASE
      WHEN r.include_year_month THEN
        (r.custom_prefix || '-' || v_ym || '-' || LPAD(v_next::TEXT, r.pad_length, '0'))::VARCHAR
      ELSE
        (r.custom_prefix || '-' || LPAD(v_next::TEXT, r.pad_length, '0'))::VARCHAR
    END;
    updated_at := r.updated_at;
    RETURN NEXT;
  END LOOP;
END;
$$;

-- RPC Reset / Custom Satu Sequence (misal reset Jurnal Entry saja ke angka 3)
CREATE OR REPLACE FUNCTION public.reset_sequence_counter(
  p_seq_key TEXT,
  p_next_value BIGINT DEFAULT 1,
  p_custom_prefix TEXT DEFAULT NULL,
  p_pad_length SMALLINT DEFAULT NULL,
  p_actor_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cfg RECORD;
  v_safe_next BIGINT := GREATEST(1, COALESCE(p_next_value, 1));
  v_new_prefix VARCHAR(10);
  v_new_pad SMALLINT;
BEGIN
  SELECT * INTO v_cfg FROM public.sequence_configs WHERE seq_key = p_seq_key FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kunci sequence % tidak ditemukan.', p_seq_key;
  END IF;

  v_new_prefix := UPPER(REGEXP_REPLACE(COALESCE(NULLIF(TRIM(p_custom_prefix), ''), v_cfg.custom_prefix), '[^A-Za-z0-9]', '', 'g'));
  IF length(v_new_prefix) = 0 THEN
    v_new_prefix := v_cfg.default_prefix;
  END IF;

  v_new_pad := LEAST(10, GREATEST(3, COALESCE(p_pad_length, v_cfg.pad_length)));

  -- Set sequence dengan is_called = false agar panggilan nextval() berikutnya tepat mengeluarkan v_safe_next
  PERFORM setval(v_cfg.seq_name::regclass, v_safe_next, false);

  UPDATE public.sequence_configs
  SET
    custom_prefix = v_new_prefix,
    pad_length = v_new_pad,
    updated_by = p_actor_id,
    updated_at = NOW()
  WHERE seq_key = p_seq_key;

  RETURN jsonb_build_object(
    'seq_key', p_seq_key,
    'next_value', v_safe_next,
    'custom_prefix', v_new_prefix,
    'pad_length', v_new_pad
  );
END;
$$;

-- RPC Reset Seluruh Sequence Dokumen ke 1 (Kecuali COA tetap 1001 kecuali diminta)
CREATE OR REPLACE FUNCTION public.reset_all_sequences(
  p_actor_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r RECORD;
  v_target BIGINT;
  v_count INTEGER := 0;
BEGIN
  FOR r IN SELECT * FROM public.sequence_configs FOR UPDATE LOOP
    v_target := CASE WHEN r.seq_key = 'coa' THEN 1001 ELSE 1 END;
    PERFORM setval(r.seq_name::regclass, v_target, false);
    UPDATE public.sequence_configs
    SET custom_prefix = r.default_prefix, updated_by = p_actor_id, updated_at = NOW()
    WHERE seq_key = r.seq_key;
    v_count := v_count + 1;
  END LOOP;

  RETURN jsonb_build_object('reset_count', v_count);
END;
$$;

REVOKE ALL ON FUNCTION public.get_sequence_status() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_sequence_status() TO service_role;

REVOKE ALL ON FUNCTION public.reset_sequence_counter(TEXT, BIGINT, TEXT, SMALLINT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_sequence_counter(TEXT, BIGINT, TEXT, SMALLINT, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.reset_all_sequences(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_all_sequences(UUID) TO service_role;
