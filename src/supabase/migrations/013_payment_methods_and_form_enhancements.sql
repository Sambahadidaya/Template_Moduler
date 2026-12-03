-- ============================================================================
-- MIGRATION 013: MASTER METODE PEMBAYARAN, DISKON AKUNTANSI, TIPE PERTANYAAN
-- BARU, TEMA LATAR FORMULIR PUBLIK & HAPUS PERMANEN FORMULIR BERANTAI
-- ============================================================================

-- 1. Enum Tipe Metode Pembayaran & Tipe Pertanyaan Baru
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_method_type_enum') THEN
    CREATE TYPE public.payment_method_type_enum AS ENUM (
      'bank_transfer',
      'ewallet',
      'qris',
      'cash'
    );
  END IF;
END $$;

ALTER TYPE public.field_type_enum ADD VALUE IF NOT EXISTS 'members';
ALTER TYPE public.field_type_enum ADD VALUE IF NOT EXISTS 'radio';
ALTER TYPE public.field_type_enum ADD VALUE IF NOT EXISTS 'checkbox';
ALTER TYPE public.field_type_enum ADD VALUE IF NOT EXISTS 'linear_scale';
ALTER TYPE public.field_type_enum ADD VALUE IF NOT EXISTS 'date';
ALTER TYPE public.field_type_enum ADD VALUE IF NOT EXISTS 'section';

-- 2. Tabel Master Metode Pembayaran (Terhubung ke COA Akuntansi)
CREATE TABLE IF NOT EXISTS public.payment_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  method_type public.payment_method_type_enum NOT NULL DEFAULT 'bank_transfer',
  coa_id UUID NOT NULL REFERENCES public.coa_accounts(id) ON DELETE RESTRICT,
  account_number VARCHAR(80),
  account_holder VARCHAR(120),
  qris_image_path VARCHAR(255),
  instructions VARCHAR(400),
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order SMALLINT NOT NULL DEFAULT 0,
  created_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_methods_active
  ON public.payment_methods (is_active, sort_order, created_at);

CREATE INDEX IF NOT EXISTS idx_payment_methods_coa
  ON public.payment_methods (coa_id);

ALTER TABLE public.payment_methods ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "payment_methods_public_active_read" ON public.payment_methods;
CREATE POLICY "payment_methods_public_active_read" ON public.payment_methods
  FOR SELECT TO anon
  USING (is_active = true);

DROP POLICY IF EXISTS "payment_methods_admin_read" ON public.payment_methods;
CREATE POLICY "payment_methods_admin_read" ON public.payment_methods
  FOR SELECT TO authenticated
  USING (public.is_active_admin());

DROP POLICY IF EXISTS "payment_methods_admin_write" ON public.payment_methods;
CREATE POLICY "payment_methods_admin_write" ON public.payment_methods
  FOR ALL TO authenticated
  USING (
    public.has_page_access('accounting', '/accounting/payment-methods', 'write')
    OR public.has_page_access('accounting', '/accounting/coa', 'write')
  )
  WITH CHECK (
    public.has_page_access('accounting', '/accounting/payment-methods', 'write')
    OR public.has_page_access('accounting', '/accounting/coa', 'write')
  );

-- 3. Pembaruan Kolom form_fields & dynamic_forms
ALTER TABLE public.form_fields
  ADD COLUMN IF NOT EXISTS config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS description VARCHAR(500);

ALTER TABLE public.form_fields
  ALTER COLUMN label TYPE VARCHAR(200);

ALTER TABLE public.dynamic_forms
  ADD COLUMN IF NOT EXISTS header_image_path VARCHAR(255),
  ADD COLUMN IF NOT EXISTS page_theme_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS allowed_payment_method_ids UUID[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS enable_qty BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS require_payment_proof BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS discount_type VARCHAR(16) NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS discount_value NUMERIC(18,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS discount_mode VARCHAR(16) NOT NULL DEFAULT 'accounting',
  ADD COLUMN IF NOT EXISTS discount_coa_id UUID REFERENCES public.coa_accounts(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS compare_at_amount NUMERIC(18,2);

-- Sinkronisasi awal enable_qty dari kolom legacy allow_variable_qty
UPDATE public.dynamic_forms
SET enable_qty = allow_variable_qty
WHERE enable_qty IS DISTINCT FROM allow_variable_qty
  AND allow_variable_qty = true;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_dynamic_forms_discount_type') THEN
    ALTER TABLE public.dynamic_forms
      ADD CONSTRAINT chk_dynamic_forms_discount_type
      CHECK (discount_type IN ('none', 'percentage', 'fixed'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_dynamic_forms_discount_value') THEN
    ALTER TABLE public.dynamic_forms
      ADD CONSTRAINT chk_dynamic_forms_discount_value
      CHECK (discount_value >= 0);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_dynamic_forms_discount_mode') THEN
    ALTER TABLE public.dynamic_forms
      ADD CONSTRAINT chk_dynamic_forms_discount_mode
      CHECK (discount_mode IN ('accounting', 'marketing_only'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_dynamic_forms_compare_amount') THEN
    ALTER TABLE public.dynamic_forms
      ADD CONSTRAINT chk_dynamic_forms_compare_amount
      CHECK (compare_at_amount IS NULL OR compare_at_amount >= 0);
  END IF;
END $$;

-- 4. Pembaruan Kolom & Constraint form_submissions (Bukti Opsional & Diskon)
ALTER TABLE public.form_submissions
  ALTER COLUMN proof_storage_path DROP NOT NULL,
  ALTER COLUMN proof_sha256 DROP NOT NULL;

ALTER TABLE public.form_submissions
  ADD COLUMN IF NOT EXISTS payment_method_id UUID REFERENCES public.payment_methods(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS gross_amount NUMERIC(18,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(18,2) NOT NULL DEFAULT 0.00;

UPDATE public.form_submissions
SET gross_amount = ROUND(unit_amount * qty, 2)
WHERE gross_amount = 0.00 AND amount > 0.00;

ALTER TABLE public.form_submissions
  DROP CONSTRAINT IF EXISTS chk_submission_amount_consistency;

ALTER TABLE public.form_submissions
  ADD CONSTRAINT chk_submission_amount_consistency
  CHECK (
    discount_amount >= 0
    AND gross_amount >= 0
    AND amount = GREATEST(0.00, ROUND(unit_amount * qty, 2) - discount_amount)
  );

-- 5. Pembaruan Kolom & Constraint finance_transactions (Diskon & Metode Pembayaran)
ALTER TABLE public.finance_transactions
  ADD COLUMN IF NOT EXISTS payment_method_id UUID REFERENCES public.payment_methods(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(18,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS discount_coa_id UUID REFERENCES public.coa_accounts(id) ON DELETE RESTRICT;

ALTER TABLE public.finance_transactions
  DROP CONSTRAINT IF EXISTS chk_finance_amount_consistency;

ALTER TABLE public.finance_transactions
  ADD CONSTRAINT chk_finance_amount_consistency
  CHECK (
    discount_amount >= 0
    AND amount = GREATEST(0.00, ROUND(unit_amount * qty, 2) - discount_amount)
  );

-- 6. Tabel Singleton Tema & Latar Halaman Publik Global (Berlaku untuk Seluruh Form /f/[slug])
CREATE TABLE IF NOT EXISTS public.form_public_theme_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  theme_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  bg_image_path VARCHAR(255),
  updated_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.form_public_theme_settings (id, theme_json)
VALUES (1, '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.form_public_theme_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "form_public_theme_anon_read" ON public.form_public_theme_settings;
CREATE POLICY "form_public_theme_anon_read" ON public.form_public_theme_settings
  FOR SELECT TO anon
  USING (true);

DROP POLICY IF EXISTS "form_public_theme_admin_read" ON public.form_public_theme_settings;
CREATE POLICY "form_public_theme_admin_read" ON public.form_public_theme_settings
  FOR SELECT TO authenticated
  USING (public.is_active_admin());

DROP POLICY IF EXISTS "form_public_theme_admin_write" ON public.form_public_theme_settings;
CREATE POLICY "form_public_theme_admin_write" ON public.form_public_theme_settings
  FOR ALL TO authenticated
  USING (
    public.has_page_access('form', '/form/theme', 'write')
    OR public.has_page_access('form', '/form', 'write')
  )
  WITH CHECK (
    public.has_page_access('form', '/form/theme', 'write')
    OR public.has_page_access('form', '/form', 'write')
  );

-- 7. Bucket Privat Supabase Storage untuk Aset Formulir & QRIS (Maks 2MB, WebP murni)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'form-assets',
  'form-assets',
  false,
  2097152,
  ARRAY['image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "form_assets_admin_select" ON storage.objects;
CREATE POLICY "form_assets_admin_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'form-assets'
    AND public.is_active_admin()
  );

DROP POLICY IF EXISTS "form_assets_admin_write" ON storage.objects;
CREATE POLICY "form_assets_admin_write" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'form-assets'
    AND (
      public.has_page_access('form', '/form', 'write')
      OR public.has_page_access('form', '/form/theme', 'write')
      OR public.has_page_access('accounting', '/accounting/payment-methods', 'write')
    )
  );

-- 8. Pembaruan RPC verify_submission_atomic (Mendukung Entry Diskon Otomatis & Bukti Opsional)
CREATE OR REPLACE FUNCTION public.verify_submission_atomic(
  p_submission_id UUID,
  p_idempotency_key VARCHAR(64),
  p_actor_id UUID,
  p_decision public.tx_status_enum,
  p_notes VARCHAR(300) DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub public.form_submissions%ROWTYPE;
  v_form public.dynamic_forms%ROWTYPE;
  v_cfg public.accounting_settings%ROWTYPE;
  v_tx public.finance_transactions%ROWTYPE;
  v_journal_id UUID;
  v_journal_no VARCHAR(28);
  v_apply_acc_discount BOOLEAN := false;
  v_discount_coa UUID := NULL;
  v_gross_revenue NUMERIC(18,2) := 0.00;
  v_line_no SMALLINT := 1;
BEGIN
  IF p_decision NOT IN ('valid', 'rejected') THEN
    RAISE EXCEPTION 'Keputusan verifikasi harus valid atau rejected.';
  END IF;

  -- Cek idempotency key lebih dulu
  SELECT * INTO v_tx FROM public.finance_transactions WHERE idempotency_key = p_idempotency_key LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'already_processed', true,
      'transaction_id', v_tx.id,
      'transaction_number', v_tx.transaction_number,
      'receipt_number', v_tx.receipt_number,
      'invoice_number', v_tx.invoice_number
    );
  END IF;

  SELECT * INTO v_sub FROM public.form_submissions WHERE id = p_submission_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data pembayaran responden tidak ditemukan.';
  END IF;

  IF v_sub.status <> 'pending' THEN
    RAISE EXCEPTION 'Pembayaran sudah diverifikasi sebelumnya dengan status: %', v_sub.status;
  END IF;

  IF p_decision = 'rejected' THEN
    UPDATE public.form_submissions
    SET status = 'rejected',
        rejection_reason = p_notes,
        verified_by = p_actor_id,
        verified_at = NOW()
    WHERE id = p_submission_id;

    RETURN jsonb_build_object('status', 'rejected', 'submission_id', p_submission_id);
  END IF;

  SELECT * INTO v_form FROM public.dynamic_forms WHERE id = v_sub.form_id;
  SELECT * INTO v_cfg FROM public.accounting_settings WHERE id = 1;

  IF COALESCE(v_sub.discount_amount, 0) > 0
     AND COALESCE(v_form.discount_mode, 'accounting') = 'accounting'
     AND v_form.discount_coa_id IS NOT NULL THEN
    v_apply_acc_discount := true;
    v_discount_coa := v_form.discount_coa_id;
  END IF;

  v_gross_revenue := CASE
    WHEN v_apply_acc_discount THEN (v_sub.amount + v_sub.discount_amount)
    ELSE v_sub.amount
  END;

  -- 1. Tandai form_submission valid
  UPDATE public.form_submissions
  SET status = 'valid',
      verified_by = p_actor_id,
      verified_at = NOW()
  WHERE id = p_submission_id;

  -- 2. Buat transaksi Cash In (otomatis mendapat TRX, KWT, INV dari sequence trigger)
  INSERT INTO public.finance_transactions (
    idempotency_key, source_submission_id, payment_method_id, direction,
    qty, unit_amount, discount_amount, discount_coa_id, amount,
    payment_coa_id, counterpart_coa_id, payer_or_payee, reference_title,
    status, verified_by, verified_at, notes, created_by
  ) VALUES (
    p_idempotency_key, v_sub.id, v_sub.payment_method_id, 'in',
    v_sub.qty, v_sub.unit_amount, COALESCE(v_sub.discount_amount, 0.00), v_discount_coa, v_sub.amount,
    v_sub.payment_coa_id, v_form.revenue_coa_id, v_sub.respondent_name, v_form.title,
    'valid', p_actor_id, NOW(), p_notes, p_actor_id
  )
  RETURNING * INTO v_tx;

  -- 3. Auto-post ke Jurnal Akuntansi bila nilai ekonomi > 0
  IF COALESCE(v_cfg.auto_post_from_finance, true) AND v_gross_revenue > 0 THEN
    INSERT INTO public.journal_entries (
      source_transaction_id, entry_mode, entry_date, description,
      receipt_hash_sha256, is_manual, is_posted, created_by
    ) VALUES (
      v_tx.id,
      COALESCE(v_cfg.entry_mode, 'double'),
      CURRENT_DATE,
      ('Penerimaan Terverifikasi: ' || v_form.title || ' (' || v_sub.submission_number || ')')::VARCHAR(300),
      CASE WHEN v_cfg.entry_mode IN ('triple', 'fourple') THEN v_sub.proof_sha256 ELSE NULL END,
      false,
      true,
      p_actor_id
    )
    RETURNING id, entry_number INTO v_journal_id, v_journal_no;

    -- Baris Debit Kas/Bank (jika nominal bersih yang diterima > 0)
    IF v_sub.amount > 0 THEN
      INSERT INTO public.journal_lines (journal_entry_id, line_no, coa_id, debit, credit, dimension, memo)
      VALUES (v_journal_id, v_line_no, v_sub.payment_coa_id, v_sub.amount, 0.00, 'accrual', 'Cash In terverifikasi');
      v_line_no := v_line_no + 1;
    END IF;

    -- Baris Debit Potongan / Diskon Pendapatan (jika ada diskon akuntansi)
    IF v_apply_acc_discount AND v_sub.discount_amount > 0 THEN
      INSERT INTO public.journal_lines (journal_entry_id, line_no, coa_id, debit, credit, dimension, memo)
      VALUES (
        v_journal_id,
        v_line_no,
        v_discount_coa,
        v_sub.discount_amount,
        0.00,
        'accrual',
        ('Potongan / Diskon: ' || v_form.title)::VARCHAR(240)
      );
      v_line_no := v_line_no + 1;
    END IF;

    -- Baris Kredit Pendapatan Bruto (Debit Kas + Debit Diskon = Kredit Pendapatan)
    INSERT INTO public.journal_lines (journal_entry_id, line_no, coa_id, debit, credit, dimension, memo)
    VALUES (v_journal_id, v_line_no, v_form.revenue_coa_id, 0.00, v_gross_revenue, 'accrual', v_form.title);
    v_line_no := v_line_no + 1;

    -- Dimensi Audit (Triple-Entry)
    IF v_cfg.entry_mode = 'triple' THEN
      INSERT INTO public.journal_lines (journal_entry_id, line_no, coa_id, debit, credit, dimension, memo)
      VALUES (
        v_journal_id,
        v_line_no,
        v_sub.payment_coa_id,
        0.00,
        0.00,
        'audit',
        ('SHA256:' || COALESCE(v_sub.proof_sha256, 'TANPA_BUKTI_TRANSFER'))::VARCHAR(240)
      );
      v_line_no := v_line_no + 1;
    END IF;

    -- Dimensi Anggaran Simultan (Fourple-Entry) sebesar kas bersih terealisasi
    IF v_cfg.entry_mode = 'fourple'
       AND v_sub.amount > 0
       AND v_cfg.default_budget_coa_id IS NOT NULL
       AND v_cfg.default_budget_contra_coa_id IS NOT NULL THEN
      INSERT INTO public.journal_lines (journal_entry_id, line_no, coa_id, debit, credit, dimension, memo)
      VALUES
        (v_journal_id, v_line_no, v_cfg.default_budget_coa_id, v_sub.amount, 0.00, 'budget', 'Realisasi anggaran otomatis'),
        (v_journal_id, (v_line_no + 1)::SMALLINT, v_cfg.default_budget_contra_coa_id, 0.00, v_sub.amount, 'budget', 'Kontra realisasi anggaran');
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'status', 'valid',
    'transaction_id', v_tx.id,
    'transaction_number', v_tx.transaction_number,
    'receipt_number', v_tx.receipt_number,
    'invoice_number', v_tx.invoice_number,
    'discount_amount', COALESCE(v_sub.discount_amount, 0.00),
    'journal_id', v_journal_id,
    'journal_number', v_journal_no
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verify_submission_atomic(UUID, VARCHAR, UUID, public.tx_status_enum, VARCHAR) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_submission_atomic(UUID, VARCHAR, UUID, public.tx_status_enum, VARCHAR) TO authenticated, service_role;

-- 8. Pembaruan RPC preview_delete_impact (Menambahkan cabang 'dynamic_form')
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
  v_form RECORD;
  v_entity_label TEXT := '';
  v_impacts JSONB := '[]'::jsonb;
  v_cor_count INTEGER := 0;
  v_sub_count INTEGER := 0;
  v_tx_count INTEGER := 0;
  v_jrn_count INTEGER := 0;
  v_fld_count INTEGER := 0;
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

  ELSIF p_kind = 'dynamic_form' THEN
    SELECT * INTO v_form FROM public.dynamic_forms WHERE id = p_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Formulir tidak ditemukan.';
    END IF;

    v_entity_label := v_form.title || ' (/f/' || COALESCE(v_form.custom_slug, v_form.short_id) || ')';

    SELECT COUNT(*) INTO v_fld_count FROM public.form_fields WHERE form_id = v_form.id;
    SELECT COUNT(*) INTO v_sub_count FROM public.form_submissions WHERE form_id = v_form.id;

    SELECT COUNT(*) INTO v_tx_count
    FROM public.finance_transactions tx
    JOIN public.form_submissions sub ON sub.id = tx.source_submission_id
    WHERE sub.form_id = v_form.id;

    SELECT COUNT(*) INTO v_jrn_count
    FROM public.journal_entries je
    JOIN public.finance_transactions tx ON tx.id = je.source_transaction_id
    JOIN public.form_submissions sub ON sub.id = tx.source_submission_id
    WHERE sub.form_id = v_form.id;

    v_impacts := v_impacts || jsonb_build_array(
      'Formulir Publik & Struktur Pertanyaan: ' || v_form.title || ' (' || v_fld_count || ' komponen pertanyaan & aset gambar header/latar)'
    );

    IF v_sub_count > 0 THEN
      v_impacts := v_impacts || jsonb_build_array(
        'Halaman Data Responden & Antrean Verifikasi: ' || v_sub_count || ' data pendaftaran responden beserta berkas bukti transfer'
      );
    END IF;

    IF v_tx_count > 0 THEN
      v_impacts := v_impacts || jsonb_build_array(
        'Halaman Transaksi & Kwitansi Finance: ' || v_tx_count || ' transaksi pemasukan terverifikasi'
      );
    END IF;

    IF v_jrn_count > 0 THEN
      v_impacts := v_impacts || jsonb_build_array(
        'Halaman Jurnal Umum, Buku Besar & Laporan Keuangan Akuntansi: ' || v_jrn_count || ' jurnal terkait otomatis dihapus dan dihitung ulang'
      );
    END IF;

  ELSE
    RAISE EXCEPTION 'Jenis entitas penghapusan tidak dikenali: %', p_kind;
  END IF;

  RETURN jsonb_build_object(
    'entity_label', v_entity_label,
    'impact_items', v_impacts
  );
END;
$$;

-- 9. RPC Hapus Permanen Formulir Dinamis Berantai (Form -> Submissions -> Finance -> Accounting)
CREATE OR REPLACE FUNCTION public.delete_dynamic_form(
  p_id UUID,
  p_actor_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_form RECORD;
  v_sub RECORD;
  v_sub_res JSONB;
  v_deleted_sub_count INTEGER := 0;
  v_proof_paths TEXT[] := ARRAY[]::TEXT[];
  v_form_asset_paths TEXT[] := ARRAY[]::TEXT[];
  v_bg_path TEXT;
BEGIN
  SELECT * INTO v_form FROM public.dynamic_forms WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Formulir tidak ditemukan.';
  END IF;

  IF v_form.header_image_path IS NOT NULL AND length(v_form.header_image_path) > 0 THEN
    v_form_asset_paths := array_append(v_form_asset_paths, v_form.header_image_path);
  END IF;

  v_bg_path := v_form.page_theme_json ->> 'bg_image_path';
  IF v_bg_path IS NOT NULL AND length(v_bg_path) > 0 THEN
    v_form_asset_paths := array_append(v_form_asset_paths, v_bg_path);
  END IF;

  FOR v_sub IN SELECT id FROM public.form_submissions WHERE form_id = v_form.id LOOP
    v_sub_res := public.delete_form_submission(v_sub.id, p_actor_id);
    v_deleted_sub_count := v_deleted_sub_count + 1;

    IF v_sub_res ? 'proof_storage_paths' THEN
      SELECT v_proof_paths || COALESCE(array_agg(elem), ARRAY[]::TEXT[])
      INTO v_proof_paths
      FROM jsonb_array_elements_text(v_sub_res -> 'proof_storage_paths') AS elem;
    END IF;
  END LOOP;

  PERFORM set_config('app.allow_hard_delete', 'on', true);

  DELETE FROM public.form_fields WHERE form_id = v_form.id;
  DELETE FROM public.dynamic_forms WHERE id = v_form.id;

  INSERT INTO public.deleted_records (table_name, record_id, deleted_by)
  VALUES ('dynamic_forms', v_form.id, p_actor_id);

  PERFORM set_config('app.allow_hard_delete', 'off', true);

  RETURN jsonb_build_object(
    'deleted_form_id', v_form.id,
    'title', v_form.title,
    'slug', COALESCE(v_form.custom_slug, v_form.short_id),
    'deleted_submissions_count', v_deleted_sub_count,
    'proof_storage_paths', v_proof_paths,
    'form_asset_paths', v_form_asset_paths
  );
END;
$$;

REVOKE ALL ON FUNCTION public.preview_delete_impact(TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.preview_delete_impact(TEXT, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.delete_dynamic_form(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_dynamic_form(UUID, UUID) TO service_role;
