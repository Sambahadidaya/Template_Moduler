-- ============================================================================
-- 009_hard_delete_and_tombstones.sql
-- Penghapusan Permanen Berantai Ter-Audit (Finance <-> Accounting <-> Form)
-- serta Tabel Tombstone Sinkronisasi Offline WatermelonDB
-- ============================================================================

-- 1. Tabel Tombstone untuk Sinkronisasi Penghapusan ke Klien Offline
CREATE TABLE IF NOT EXISTS public.deleted_records (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  table_name VARCHAR(48) NOT NULL,
  record_id UUID NOT NULL,
  deleted_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_deleted_records_since
  ON public.deleted_records (deleted_at, table_name);

ALTER TABLE public.deleted_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "deleted_records_select" ON public.deleted_records;
CREATE POLICY "deleted_records_select" ON public.deleted_records
  FOR SELECT TO authenticated
  USING (public.is_active_admin());

-- 2. Pembaruan Trigger Immutability dengan GUC Transaksi Terkontrol
CREATE OR REPLACE FUNCTION public.prevent_immutable_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF TG_TABLE_NAME = 'audit_logs' AND current_setting('app.allow_audit_purge', true) = 'on' THEN
      RETURN OLD;
    END IF;

    IF TG_TABLE_NAME <> 'audit_logs' AND current_setting('app.allow_hard_delete', true) = 'on' THEN
      RETURN OLD;
    END IF;
  END IF;

  RAISE EXCEPTION 'Operasi % dilarang pada tabel immutable %', TG_OP, TG_TABLE_NAME;
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_posted_journal_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('app.allow_hard_delete', true) = 'on' THEN
    RETURN OLD;
  END IF;

  IF TG_TABLE_NAME = 'journal_entries' AND OLD.is_posted = true THEN
    RAISE EXCEPTION 'Jurnal terposting (%) bersifat immutable.', OLD.entry_number;
  END IF;

  IF TG_TABLE_NAME = 'journal_lines' THEN
    IF EXISTS (
      SELECT 1 FROM public.journal_entries je
      WHERE je.id = OLD.journal_entry_id AND je.is_posted = true
    ) THEN
      RAISE EXCEPTION 'Baris jurnal pada jurnal terposting bersifat immutable.';
    END IF;
  END IF;

  RETURN OLD;
END;
$$;

-- 3. RPC Pratinjau Dampak Penghapusan Lintas Modul (Untuk Pop-up Peringatan)
CREATE OR REPLACE FUNCTION public.preview_delete_impact(
  p_kind TEXT,
  p_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx RECORD;
  v_jrn RECORD;
  v_adj RECORD;
  v_cor RECORD;
  v_sub RECORD;
  v_entity_label TEXT := '';
  v_impacts JSONB := '[]'::jsonb;
  v_cor_count INTEGER := 0;
BEGIN
  IF p_kind = 'finance_transaction' THEN
    SELECT * INTO v_tx FROM public.finance_transactions WHERE id = p_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Data transaksi tidak ditemukan.';
    END IF;

    v_entity_label := v_tx.transaction_number || ' (' || v_tx.payer_or_payee || ')';
    v_impacts := v_impacts || jsonb_build_array(
      'Halaman Daftar Transaksi Finance: Transaksi ' || v_tx.transaction_number ||
      COALESCE(' & Kwitansi ' || v_tx.receipt_number, '')
    );

    FOR v_jrn IN SELECT id, entry_number FROM public.journal_entries WHERE source_transaction_id = v_tx.id LOOP
      v_impacts := v_impacts || jsonb_build_array(
        'Halaman Jurnal Umum Akuntansi: Entry ' || v_jrn.entry_number || ' beserta seluruh baris debit/kreditnya'
      );
      SELECT COUNT(*) INTO v_cor_count FROM public.correcting_entries WHERE original_journal_id = v_jrn.id;
      IF v_cor_count > 0 THEN
        v_impacts := v_impacts || jsonb_build_array(
          'Halaman Jurnal Koreksi: ' || v_cor_count || ' jurnal koreksi yang merujuk ke ' || v_jrn.entry_number
        );
      END IF;
    END LOOP;

    IF v_tx.source_submission_id IS NOT NULL THEN
      SELECT submission_number, respondent_name INTO v_sub
      FROM public.form_submissions WHERE id = v_tx.source_submission_id;
      IF FOUND THEN
        v_impacts := v_impacts || jsonb_build_array(
          'Halaman Data Responden Formulir: Pendaftaran ' || v_sub.submission_number || ' (' || v_sub.respondent_name || ') beserta file bukti bayar'
        );
      END IF;
    END IF;

    v_impacts := v_impacts || jsonb_build_array(
      'Halaman Buku Besar, Neraca Saldo, Neraca Lajur & Laporan Keuangan: Saldo mutasi otomatis dihitung ulang'
    );

  ELSIF p_kind = 'journal_entry' THEN
    SELECT * INTO v_jrn FROM public.journal_entries WHERE id = p_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Data jurnal umum tidak ditemukan.';
    END IF;

    v_entity_label := v_jrn.entry_number;
    v_impacts := v_impacts || jsonb_build_array(
      'Halaman Jurnal Umum: Entry ' || v_jrn.entry_number || ' beserta seluruh baris akunnya'
    );

    SELECT COUNT(*) INTO v_cor_count FROM public.correcting_entries WHERE original_journal_id = v_jrn.id;
    IF v_cor_count > 0 THEN
      v_impacts := v_impacts || jsonb_build_array(
        'Halaman Jurnal Koreksi: ' || v_cor_count || ' jurnal koreksi terkait'
      );
    END IF;

    IF v_jrn.source_transaction_id IS NOT NULL THEN
      SELECT * INTO v_tx FROM public.finance_transactions WHERE id = v_jrn.source_transaction_id;
      IF FOUND THEN
        v_impacts := v_impacts || jsonb_build_array(
          'Halaman Daftar Transaksi & Dokumen Finance: Transaksi ' || v_tx.transaction_number ||
          COALESCE(' / ' || v_tx.receipt_number, '')
        );
        IF v_tx.source_submission_id IS NOT NULL THEN
          SELECT submission_number, respondent_name INTO v_sub
          FROM public.form_submissions WHERE id = v_tx.source_submission_id;
          IF FOUND THEN
            v_impacts := v_impacts || jsonb_build_array(
              'Halaman Data Responden Formulir: ' || v_sub.submission_number || ' (' || v_sub.respondent_name || ')'
            );
          END IF;
        END IF;
      END IF;
    END IF;

    v_impacts := v_impacts || jsonb_build_array(
      'Halaman Buku Besar, Neraca Saldo, Neraca Lajur & Laporan Keuangan: Saldo akun terkait diperbarui'
    );

  ELSIF p_kind = 'adjusting_entry' THEN
    SELECT * INTO v_adj FROM public.adjusting_entries WHERE id = p_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Data jurnal penyesuaian tidak ditemukan.';
    END IF;

    v_entity_label := v_adj.entry_number;
    v_impacts := v_impacts || jsonb_build_array(
      'Halaman Jurnal Penyesuaian: Entry ' || v_adj.entry_number
    );
    SELECT COUNT(*) INTO v_cor_count FROM public.correcting_entries WHERE original_adjusting_id = v_adj.id;
    IF v_cor_count > 0 THEN
      v_impacts := v_impacts || jsonb_build_array(
        'Halaman Jurnal Koreksi: ' || v_cor_count || ' jurnal koreksi terkait'
      );
    END IF;
    v_impacts := v_impacts || jsonb_build_array(
      'Halaman Buku Besar, Neraca Saldo Disesuaikan, Neraca Lajur & Laporan Keuangan'
    );

  ELSIF p_kind = 'correcting_entry' THEN
    SELECT * INTO v_cor FROM public.correcting_entries WHERE id = p_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Data jurnal koreksi tidak ditemukan.';
    END IF;

    v_entity_label := v_cor.entry_number;
    v_impacts := v_impacts || jsonb_build_array(
      'Halaman Jurnal Koreksi: Entry ' || v_cor.entry_number,
      'Halaman Buku Besar, Neraca Saldo, Neraca Lajur & Laporan Keuangan'
    );

  ELSIF p_kind = 'form_submission' THEN
    SELECT * INTO v_sub FROM public.form_submissions WHERE id = p_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Data responden formulir tidak ditemukan.';
    END IF;

    v_entity_label := v_sub.submission_number || ' — ' || v_sub.respondent_name;
    v_impacts := v_impacts || jsonb_build_array(
      'Halaman Data Responden & Antrean Verifikasi Finance: ' || v_sub.submission_number || ' beserta berkas bukti pembayaran'
    );

    FOR v_tx IN SELECT * FROM public.finance_transactions WHERE source_submission_id = v_sub.id LOOP
      v_impacts := v_impacts || jsonb_build_array(
        'Halaman Daftar Transaksi & Kwitansi Finance: Transaksi ' || v_tx.transaction_number ||
        COALESCE(' / ' || v_tx.receipt_number, '')
      );
      FOR v_jrn IN SELECT id, entry_number FROM public.journal_entries WHERE source_transaction_id = v_tx.id LOOP
        v_impacts := v_impacts || jsonb_build_array(
          'Halaman Jurnal Umum Akuntansi: Entry ' || v_jrn.entry_number || ' (beserta Buku Besar & Laporan Keuangan)'
        );
      END LOOP;
    END LOOP;
  ELSE
    RAISE EXCEPTION 'Jenis entitas penghapusan tidak dikenali: %', p_kind;
  END IF;

  RETURN jsonb_build_object(
    'entity_label', v_entity_label,
    'impact_items', v_impacts
  );
END;
$$;

-- 4. RPC Hapus Transaksi Finance Berantai (Finance <-> Jurnal <-> Responden)
CREATE OR REPLACE FUNCTION public.delete_finance_transaction(
  p_id UUID,
  p_actor_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx RECORD;
  v_sub RECORD;
  v_jrn_ids UUID[];
  v_deleted_journals TEXT[] := ARRAY[]::TEXT[];
  v_proof_paths TEXT[] := ARRAY[]::TEXT[];
BEGIN
  SELECT * INTO v_tx FROM public.finance_transactions WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaksi tidak ditemukan.';
  END IF;

  PERFORM set_config('app.allow_hard_delete', 'on', true);

  SELECT COALESCE(array_agg(id), ARRAY[]::UUID[]),
         COALESCE(array_agg(entry_number), ARRAY[]::TEXT[])
  INTO v_jrn_ids, v_deleted_journals
  FROM public.journal_entries
  WHERE source_transaction_id = v_tx.id;

  IF array_length(v_jrn_ids, 1) > 0 THEN
    DELETE FROM public.correcting_entries WHERE original_journal_id = ANY(v_jrn_ids);
    DELETE FROM public.journal_entries WHERE reversed_entry_id = ANY(v_jrn_ids);
    DELETE FROM public.journal_entries WHERE id = ANY(v_jrn_ids);

    INSERT INTO public.deleted_records (table_name, record_id, deleted_by)
    SELECT 'journal_entries', unnest(v_jrn_ids), p_actor_id;
  END IF;

  DELETE FROM public.finance_transactions WHERE id = v_tx.id;
  INSERT INTO public.deleted_records (table_name, record_id, deleted_by)
  VALUES ('finance_transactions', v_tx.id, p_actor_id);

  IF v_tx.source_submission_id IS NOT NULL THEN
    SELECT * INTO v_sub FROM public.form_submissions WHERE id = v_tx.source_submission_id FOR UPDATE;
    IF FOUND THEN
      IF v_sub.proof_storage_path IS NOT NULL AND length(v_sub.proof_storage_path) > 0 THEN
        v_proof_paths := array_append(v_proof_paths, v_sub.proof_storage_path);
      END IF;
      DELETE FROM public.form_submissions WHERE id = v_sub.id;
      INSERT INTO public.deleted_records (table_name, record_id, deleted_by)
      VALUES ('form_submissions', v_sub.id, p_actor_id);
    END IF;
  END IF;

  PERFORM set_config('app.allow_hard_delete', 'off', true);

  RETURN jsonb_build_object(
    'deleted_transaction_id', v_tx.id,
    'transaction_number', v_tx.transaction_number,
    'receipt_number', v_tx.receipt_number,
    'amount', v_tx.amount,
    'payer_or_payee', v_tx.payer_or_payee,
    'deleted_journal_numbers', v_deleted_journals,
    'deleted_submission_id', v_tx.source_submission_id,
    'proof_storage_paths', v_proof_paths
  );
END;
$$;

-- 5. RPC Hapus Jurnal Akuntansi Berantai (Umum / Penyesuaian / Koreksi)
CREATE OR REPLACE FUNCTION public.delete_journal_entry(
  p_kind TEXT,
  p_id UUID,
  p_actor_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_jrn RECORD;
  v_adj RECORD;
  v_cor RECORD;
  v_cascade_tx JSONB;
BEGIN
  IF p_kind = 'general' THEN
    SELECT * INTO v_jrn FROM public.journal_entries WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Jurnal umum tidak ditemukan.';
    END IF;

    -- Jika terhubung ke transaksi Finance, jalankan penghapusan berantai utuh
    IF v_jrn.source_transaction_id IS NOT NULL THEN
      v_cascade_tx := public.delete_finance_transaction(v_jrn.source_transaction_id, p_actor_id);
      RETURN jsonb_build_object(
        'kind', 'general_linked',
        'entry_number', v_jrn.entry_number,
        'cascade', v_cascade_tx
      );
    END IF;

    PERFORM set_config('app.allow_hard_delete', 'on', true);
    DELETE FROM public.correcting_entries WHERE original_journal_id = v_jrn.id;
    DELETE FROM public.journal_entries WHERE reversed_entry_id = v_jrn.id;
    DELETE FROM public.journal_entries WHERE id = v_jrn.id;
    INSERT INTO public.deleted_records (table_name, record_id, deleted_by)
    VALUES ('journal_entries', v_jrn.id, p_actor_id);
    PERFORM set_config('app.allow_hard_delete', 'off', true);

    RETURN jsonb_build_object(
      'kind', 'general_manual',
      'entry_id', v_jrn.id,
      'entry_number', v_jrn.entry_number,
      'description', v_jrn.description
    );

  ELSIF p_kind = 'adjusting' THEN
    SELECT * INTO v_adj FROM public.adjusting_entries WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Jurnal penyesuaian tidak ditemukan.';
    END IF;

    PERFORM set_config('app.allow_hard_delete', 'on', true);
    DELETE FROM public.correcting_entries WHERE original_adjusting_id = v_adj.id;
    DELETE FROM public.adjusting_entries WHERE id = v_adj.id;
    PERFORM set_config('app.allow_hard_delete', 'off', true);

    RETURN jsonb_build_object(
      'kind', 'adjusting',
      'entry_id', v_adj.id,
      'entry_number', v_adj.entry_number,
      'period_ym', v_adj.period_ym,
      'description', v_adj.description
    );

  ELSIF p_kind = 'correcting' THEN
    SELECT * INTO v_cor FROM public.correcting_entries WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Jurnal koreksi tidak ditemukan.';
    END IF;

    PERFORM set_config('app.allow_hard_delete', 'on', true);
    DELETE FROM public.correcting_entries WHERE id = v_cor.id;
    PERFORM set_config('app.allow_hard_delete', 'off', true);

    RETURN jsonb_build_object(
      'kind', 'correcting',
      'entry_id', v_cor.id,
      'entry_number', v_cor.entry_number,
      'reason', v_cor.reason,
      'description', v_cor.description
    );
  ELSE
    RAISE EXCEPTION 'Kategori jurnal tidak valid: %', p_kind;
  END IF;
END;
$$;

-- 6. RPC Hapus Responden Formulir Berantai (Responden <-> Finance <-> Jurnal)
CREATE OR REPLACE FUNCTION public.delete_form_submission(
  p_id UUID,
  p_actor_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub RECORD;
  v_tx RECORD;
  v_jrn_ids UUID[];
  v_deleted_tx_numbers TEXT[] := ARRAY[]::TEXT[];
  v_deleted_jrn_numbers TEXT[] := ARRAY[]::TEXT[];
  v_proof_paths TEXT[] := ARRAY[]::TEXT[];
  v_tmp_jrns TEXT[];
BEGIN
  SELECT * INTO v_sub FROM public.form_submissions WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data responden tidak ditemukan.';
  END IF;

  PERFORM set_config('app.allow_hard_delete', 'on', true);

  IF v_sub.proof_storage_path IS NOT NULL AND length(v_sub.proof_storage_path) > 0 THEN
    v_proof_paths := array_append(v_proof_paths, v_sub.proof_storage_path);
  END IF;

  FOR v_tx IN SELECT * FROM public.finance_transactions WHERE source_submission_id = v_sub.id FOR UPDATE LOOP
    v_deleted_tx_numbers := array_append(v_deleted_tx_numbers, v_tx.transaction_number);

    SELECT COALESCE(array_agg(id), ARRAY[]::UUID[]),
           COALESCE(array_agg(entry_number), ARRAY[]::TEXT[])
    INTO v_jrn_ids, v_tmp_jrns
    FROM public.journal_entries
    WHERE source_transaction_id = v_tx.id;

    IF array_length(v_jrn_ids, 1) > 0 THEN
      v_deleted_jrn_numbers := v_deleted_jrn_numbers || v_tmp_jrns;
      DELETE FROM public.correcting_entries WHERE original_journal_id = ANY(v_jrn_ids);
      DELETE FROM public.journal_entries WHERE reversed_entry_id = ANY(v_jrn_ids);
      DELETE FROM public.journal_entries WHERE id = ANY(v_jrn_ids);

      INSERT INTO public.deleted_records (table_name, record_id, deleted_by)
      SELECT 'journal_entries', unnest(v_jrn_ids), p_actor_id;
    END IF;

    DELETE FROM public.finance_transactions WHERE id = v_tx.id;
    INSERT INTO public.deleted_records (table_name, record_id, deleted_by)
    VALUES ('finance_transactions', v_tx.id, p_actor_id);
  END LOOP;

  DELETE FROM public.form_submissions WHERE id = v_sub.id;
  INSERT INTO public.deleted_records (table_name, record_id, deleted_by)
  VALUES ('form_submissions', v_sub.id, p_actor_id);

  PERFORM set_config('app.allow_hard_delete', 'off', true);

  RETURN jsonb_build_object(
    'deleted_submission_id', v_sub.id,
    'submission_number', v_sub.submission_number,
    'respondent_name', v_sub.respondent_name,
    'status', v_sub.status,
    'amount', v_sub.amount,
    'deleted_transactions', v_deleted_tx_numbers,
    'deleted_journals', v_deleted_jrn_numbers,
    'proof_storage_paths', v_proof_paths
  );
END;
$$;

REVOKE ALL ON FUNCTION public.preview_delete_impact(TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.preview_delete_impact(TEXT, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.delete_finance_transaction(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_finance_transaction(UUID, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.delete_journal_entry(TEXT, UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_journal_entry(TEXT, UUID, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.delete_form_submission(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_form_submission(UUID, UUID) TO service_role;
