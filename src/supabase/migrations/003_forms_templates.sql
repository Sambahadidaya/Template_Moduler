-- ============================================================================
-- MIGRATION 003: DYNAMIC FORMS, PUBLIC SUBMISSIONS & PRINT TEMPLATES
-- Prinsip Tipe Data:
--   - Nominal: NUMERIC(18,2)
--   - Qty, urutan field, ukuran kertas (mm): SMALLINT (INT2)
--   - Nomor registrasi responden: Sequence REG-YYYYMM-000001
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'field_type_enum') THEN
    CREATE TYPE public.field_type_enum AS ENUM ('text', 'number', 'select', 'textarea', 'email', 'file');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'template_type_enum') THEN
    CREATE TYPE public.template_type_enum AS ENUM ('kwitansi', 'invoice');
  END IF;
END $$;

-- 1. Formulir Dinamis Publik
CREATE TABLE IF NOT EXISTS public.dynamic_forms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  short_id VARCHAR(16) NOT NULL UNIQUE,
  custom_slug VARCHAR(64) UNIQUE,
  title VARCHAR(160) NOT NULL,
  description_md VARCHAR(4000) NOT NULL DEFAULT '',
  unit_amount NUMERIC(18,2) NOT NULL DEFAULT 0.00 CHECK (unit_amount >= 0),
  allow_variable_qty BOOLEAN NOT NULL DEFAULT false,
  max_qty SMALLINT NOT NULL DEFAULT 1 CHECK (max_qty BETWEEN 1 AND 1000),
  revenue_coa_id UUID NOT NULL REFERENCES public.coa_accounts(id) ON DELETE RESTRICT,
  allowed_payment_coa_ids UUID[] NOT NULL DEFAULT '{}',
  is_published BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_custom_slug_format CHECK (custom_slug IS NULL OR custom_slug ~ '^[a-z0-9-]{3,64}$')
);

CREATE INDEX IF NOT EXISTS idx_dynamic_forms_published ON public.dynamic_forms (is_published, created_at DESC);

-- 2. Daftar Field Formulir (sort_order memakai SMALLINT / INT2)
CREATE TABLE IF NOT EXISTS public.form_fields (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  form_id UUID NOT NULL REFERENCES public.dynamic_forms(id) ON DELETE CASCADE,
  field_key VARCHAR(48) NOT NULL,
  label VARCHAR(120) NOT NULL,
  placeholder VARCHAR(160),
  field_type public.field_type_enum NOT NULL DEFAULT 'text',
  options_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_required BOOLEAN NOT NULL DEFAULT true,
  sort_order SMALLINT NOT NULL DEFAULT 0,
  CONSTRAINT uq_form_field_key UNIQUE (form_id, field_key)
);

CREATE INDEX IF NOT EXISTS idx_form_fields_order ON public.form_fields (form_id, sort_order);

-- 3. Respons Publik & Bukti Pembayaran (status awal WAJIB 'pending', qty SMALLINT, amount NUMERIC)
CREATE TABLE IF NOT EXISTS public.form_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_number VARCHAR(28) NOT NULL UNIQUE DEFAULT public.format_seq_number('REG', 'public.seq_submission_no'),
  form_id UUID NOT NULL REFERENCES public.dynamic_forms(id) ON DELETE RESTRICT,
  respondent_name VARCHAR(120) NOT NULL,
  respondent_email VARCHAR(160),
  answers_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  payment_coa_id UUID NOT NULL REFERENCES public.coa_accounts(id) ON DELETE RESTRICT,
  qty SMALLINT NOT NULL DEFAULT 1 CHECK (qty > 0),
  unit_amount NUMERIC(18,2) NOT NULL CHECK (unit_amount >= 0),
  amount NUMERIC(18,2) NOT NULL CHECK (amount >= 0),
  proof_storage_path VARCHAR(255) NOT NULL,
  proof_sha256 CHAR(64) NOT NULL,
  status public.tx_status_enum NOT NULL DEFAULT 'pending',
  rejection_reason VARCHAR(300),
  verified_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_submission_amount_consistency CHECK (amount = ROUND(unit_amount * qty, 2))
);

CREATE INDEX IF NOT EXISTS idx_form_submissions_status ON public.form_submissions (status, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_form_submissions_form ON public.form_submissions (form_id, status);

-- Tambahkan FK dari finance_transactions ke form_submissions secara idempotent
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_finance_tx_source_submission'
  ) THEN
    ALTER TABLE public.finance_transactions
      ADD CONSTRAINT fk_finance_tx_source_submission
      FOREIGN KEY (source_submission_id) REFERENCES public.form_submissions(id) ON DELETE RESTRICT;
  END IF;
END $$;

-- 4. Template Cetak Kwitansi & Invoice Ala Canva (ukuran kertas dalam SMALLINT mm)
CREATE TABLE IF NOT EXISTS public.print_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_type public.template_type_enum NOT NULL,
  name VARCHAR(100) NOT NULL,
  paper_width_mm SMALLINT NOT NULL DEFAULT 210 CHECK (paper_width_mm BETWEEN 58 AND 420),
  paper_height_mm SMALLINT NOT NULL DEFAULT 148 CHECK (paper_height_mm BETWEEN 58 AND 594),
  bg_storage_path VARCHAR(255),
  layout_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_default BOOLEAN NOT NULL DEFAULT false,
  updated_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_print_templates_type_default ON public.print_templates (template_type, is_default);

-- 5. RPC Transaksi Atomik: Verifikasi Pembayaran Form -> Cash In Finance -> Auto-Post Jurnal Accounting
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

  -- 1. Tandai form_submission valid
  UPDATE public.form_submissions
  SET status = 'valid',
      verified_by = p_actor_id,
      verified_at = NOW()
  WHERE id = p_submission_id;

  -- 2. Buat transaksi Cash In (otomatis mendapat TRX, KWT, INV dari sequence trigger)
  INSERT INTO public.finance_transactions (
    idempotency_key, source_submission_id, direction, qty, unit_amount, amount,
    payment_coa_id, counterpart_coa_id, payer_or_payee, reference_title,
    status, verified_by, verified_at, notes, created_by
  ) VALUES (
    p_idempotency_key, v_sub.id, 'in', v_sub.qty, v_sub.unit_amount, v_sub.amount,
    v_sub.payment_coa_id, v_form.revenue_coa_id, v_sub.respondent_name, v_form.title,
    'valid', p_actor_id, NOW(), p_notes, p_actor_id
  )
  RETURNING * INTO v_tx;

  -- 3. Auto-post ke Jurnal Akuntansi sesuai mode (Double / Triple / Fourple)
  IF COALESCE(v_cfg.auto_post_from_finance, true) THEN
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

    -- Kaki 1 & 2: Dimensi Akrual (Debit Kas/Bank, Kredit Pendapatan)
    INSERT INTO public.journal_lines (journal_entry_id, line_no, coa_id, debit, credit, dimension, memo)
    VALUES
      (v_journal_id, 1::SMALLINT, v_sub.payment_coa_id, v_sub.amount, 0.00, 'accrual', 'Cash In terverifikasi'),
      (v_journal_id, 2::SMALLINT, v_form.revenue_coa_id, 0.00, v_sub.amount, 'accrual', v_form.title);

    -- Kaki 3: Dimensi Audit (Triple-Entry)
    IF v_cfg.entry_mode = 'triple' THEN
      INSERT INTO public.journal_lines (journal_entry_id, line_no, coa_id, debit, credit, dimension, memo)
      VALUES (v_journal_id, 3::SMALLINT, v_sub.payment_coa_id, 0.00, 0.00, 'audit', ('SHA256:' || v_sub.proof_sha256)::VARCHAR(240));
    END IF;

    -- Kaki 3 & 4: Dimensi Anggaran Simultan (Fourple-Entry)
    IF v_cfg.entry_mode = 'fourple' AND v_cfg.default_budget_coa_id IS NOT NULL AND v_cfg.default_budget_contra_coa_id IS NOT NULL THEN
      INSERT INTO public.journal_lines (journal_entry_id, line_no, coa_id, debit, credit, dimension, memo)
      VALUES
        (v_journal_id, 3::SMALLINT, v_cfg.default_budget_coa_id, v_sub.amount, 0.00, 'budget', 'Realisasi anggaran otomatis'),
        (v_journal_id, 4::SMALLINT, v_cfg.default_budget_contra_coa_id, 0.00, v_sub.amount, 'budget', 'Kontra realisasi anggaran');
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'status', 'valid',
    'transaction_id', v_tx.id,
    'transaction_number', v_tx.transaction_number,
    'receipt_number', v_tx.receipt_number,
    'invoice_number', v_tx.invoice_number,
    'journal_id', v_journal_id,
    'journal_number', v_journal_no
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verify_submission_atomic(UUID, VARCHAR, UUID, public.tx_status_enum, VARCHAR) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_submission_atomic(UUID, VARCHAR, UUID, public.tx_status_enum, VARCHAR) TO authenticated, service_role;
