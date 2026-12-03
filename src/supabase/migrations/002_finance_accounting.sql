-- ============================================================================
-- MIGRATION 002: FINANCE & MULTI-ENTRY ACCOUNTING
-- Prinsip Tipe Data:
--   - Nominal uang: NUMERIC(18,2) (presisi desimal eksak, anti floating-point)
--   - Kuantitas item / nomor baris: SMALLINT (INT2 - 2 byte)
--   - Nomor akun, kwitansi, invoice, transaksi, jurnal: VARCHAR terukur + SEQUENCE
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'account_type_enum') THEN
    CREATE TYPE public.account_type_enum AS ENUM ('asset', 'liability', 'equity', 'revenue', 'expense', 'budget');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'balance_side_enum') THEN
    CREATE TYPE public.balance_side_enum AS ENUM ('debit', 'credit');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'entry_mode_enum') THEN
    CREATE TYPE public.entry_mode_enum AS ENUM ('double', 'triple', 'fourple');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'tx_direction_enum') THEN
    CREATE TYPE public.tx_direction_enum AS ENUM ('in', 'out');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'tx_status_enum') THEN
    CREATE TYPE public.tx_status_enum AS ENUM ('pending', 'valid', 'rejected');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'journal_dimension_enum') THEN
    CREATE TYPE public.journal_dimension_enum AS ENUM ('accrual', 'budget', 'audit');
  END IF;
END $$;

-- 1. Chart of Accounts (COA) dengan Sequence Nomor Akun
CREATE TABLE IF NOT EXISTS public.coa_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(16) NOT NULL UNIQUE DEFAULT public.next_coa_code('1'),
  name VARCHAR(120) NOT NULL,
  account_type public.account_type_enum NOT NULL,
  normal_balance public.balance_side_enum NOT NULL,
  is_payment_method BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order SMALLINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coa_payment_active ON public.coa_accounts (is_payment_method, is_active);

-- 2. Konfigurasi Akuntansi Otomatis (Singleton row id = 1, SMALLINT PK)
CREATE TABLE IF NOT EXISTS public.accounting_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  auto_post_from_finance BOOLEAN NOT NULL DEFAULT true,
  entry_mode public.entry_mode_enum NOT NULL DEFAULT 'double',
  default_revenue_coa_id UUID REFERENCES public.coa_accounts(id) ON DELETE SET NULL,
  default_budget_coa_id UUID REFERENCES public.coa_accounts(id) ON DELETE SET NULL,
  default_budget_contra_coa_id UUID REFERENCES public.coa_accounts(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Transaksi Keuangan (Dilengkapi Sequence Nomor Transaksi, Kwitansi & Invoice, qty INT2, nominal NUMERIC)
CREATE TABLE IF NOT EXISTS public.finance_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_number VARCHAR(28) NOT NULL UNIQUE DEFAULT public.format_seq_number('TRX', 'public.seq_transaction_no'),
  receipt_number VARCHAR(28) UNIQUE,
  invoice_number VARCHAR(28) UNIQUE,
  idempotency_key VARCHAR(64) NOT NULL UNIQUE,
  source_submission_id UUID,
  direction public.tx_direction_enum NOT NULL,
  qty SMALLINT NOT NULL DEFAULT 1 CHECK (qty > 0),
  unit_amount NUMERIC(18,2) NOT NULL CHECK (unit_amount >= 0),
  amount NUMERIC(18,2) NOT NULL CHECK (amount >= 0),
  payment_coa_id UUID NOT NULL REFERENCES public.coa_accounts(id) ON DELETE RESTRICT,
  counterpart_coa_id UUID REFERENCES public.coa_accounts(id) ON DELETE RESTRICT,
  payer_or_payee VARCHAR(120) NOT NULL DEFAULT '-',
  reference_title VARCHAR(160) NOT NULL DEFAULT '-',
  status public.tx_status_enum NOT NULL DEFAULT 'pending',
  verified_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  notes VARCHAR(500),
  created_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_finance_amount_consistency CHECK (amount = ROUND(unit_amount * qty, 2))
);

CREATE INDEX IF NOT EXISTS idx_finance_tx_status_date ON public.finance_transactions (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_finance_tx_direction ON public.finance_transactions (direction, status);

-- Otomatis terbitkan Nomor Kwitansi (Cash In) & Nomor Invoice saat status menjadi 'valid'
CREATE OR REPLACE FUNCTION public.assign_finance_document_numbers()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'valid' THEN
    IF NEW.receipt_number IS NULL THEN
      NEW.receipt_number := public.format_seq_number('KWT', 'public.seq_receipt_no');
    END IF;
    IF NEW.invoice_number IS NULL THEN
      NEW.invoice_number := public.format_seq_number('INV', 'public.seq_invoice_no');
    END IF;
    IF NEW.verified_at IS NULL THEN
      NEW.verified_at := NOW();
    END IF;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assign_finance_doc_numbers ON public.finance_transactions;
CREATE TRIGGER trg_assign_finance_doc_numbers
  BEFORE INSERT OR UPDATE ON public.finance_transactions
  FOR EACH ROW EXECUTE FUNCTION public.assign_finance_document_numbers();

-- Larang penghapusan fisik pada finance_transactions
DROP TRIGGER IF EXISTS trg_finance_no_hard_delete ON public.finance_transactions;
CREATE TRIGGER trg_finance_no_hard_delete
  BEFORE DELETE ON public.finance_transactions
  FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_mutation();

-- 4. Jurnal Entry (Nomor Jurnal dari Sequence, Immutable setelah is_posted = true)
CREATE TABLE IF NOT EXISTS public.journal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_number VARCHAR(28) NOT NULL UNIQUE DEFAULT public.format_seq_number('JRN', 'public.seq_journal_no'),
  source_transaction_id UUID UNIQUE REFERENCES public.finance_transactions(id) ON DELETE RESTRICT,
  entry_mode public.entry_mode_enum NOT NULL DEFAULT 'double',
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  description VARCHAR(300) NOT NULL,
  receipt_hash_sha256 CHAR(64),
  is_manual BOOLEAN NOT NULL DEFAULT false,
  is_posted BOOLEAN NOT NULL DEFAULT true,
  is_reversal BOOLEAN NOT NULL DEFAULT false,
  reversed_entry_id UUID REFERENCES public.journal_entries(id) ON DELETE RESTRICT,
  created_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_journal_entries_date ON public.journal_entries (entry_date DESC, entry_number DESC);

-- 5. Baris Jurnal (line_no SMALLINT/INT2, debit & credit NUMERIC(18,2))
CREATE TABLE IF NOT EXISTS public.journal_lines (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  journal_entry_id UUID NOT NULL REFERENCES public.journal_entries(id) ON DELETE CASCADE,
  line_no SMALLINT NOT NULL DEFAULT 1 CHECK (line_no > 0),
  coa_id UUID NOT NULL REFERENCES public.coa_accounts(id) ON DELETE RESTRICT,
  debit NUMERIC(18,2) NOT NULL DEFAULT 0.00 CHECK (debit >= 0),
  credit NUMERIC(18,2) NOT NULL DEFAULT 0.00 CHECK (credit >= 0),
  dimension public.journal_dimension_enum NOT NULL DEFAULT 'accrual',
  memo VARCHAR(240),
  CONSTRAINT chk_journal_line_single_side CHECK (
    (dimension = 'audit' AND debit = 0 AND credit = 0)
    OR (debit > 0 AND credit = 0)
    OR (credit > 0 AND debit = 0)
  )
);

CREATE INDEX IF NOT EXISTS idx_journal_lines_entry ON public.journal_lines (journal_entry_id, line_no);
CREATE INDEX IF NOT EXISTS idx_journal_lines_coa ON public.journal_lines (coa_id, dimension);

-- Constraint Trigger Deferred: Pastikan SUM(debit) = SUM(credit) pada setiap dimensi
CREATE OR REPLACE FUNCTION public.validate_journal_balance()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_entry_id UUID := COALESCE(NEW.journal_entry_id, OLD.journal_entry_id);
  v_accrual_debit NUMERIC(18,2);
  v_accrual_credit NUMERIC(18,2);
  v_budget_debit NUMERIC(18,2);
  v_budget_credit NUMERIC(18,2);
BEGIN
  SELECT
    COALESCE(SUM(debit) FILTER (WHERE dimension = 'accrual'), 0),
    COALESCE(SUM(credit) FILTER (WHERE dimension = 'accrual'), 0),
    COALESCE(SUM(debit) FILTER (WHERE dimension = 'budget'), 0),
    COALESCE(SUM(credit) FILTER (WHERE dimension = 'budget'), 0)
  INTO v_accrual_debit, v_accrual_credit, v_budget_debit, v_budget_credit
  FROM public.journal_lines
  WHERE journal_entry_id = v_entry_id;

  IF v_accrual_debit <= 0 OR v_accrual_debit <> v_accrual_credit THEN
    RAISE EXCEPTION 'Jurnal tidak seimbang pada dimensi akrual: Debit (%) != Kredit (%)', v_accrual_debit, v_accrual_credit;
  END IF;

  IF v_budget_debit <> v_budget_credit THEN
    RAISE EXCEPTION 'Jurnal tidak seimbang pada dimensi anggaran: Debit (%) != Kredit (%)', v_budget_debit, v_budget_credit;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_journal_balance ON public.journal_lines;
CREATE CONSTRAINT TRIGGER trg_validate_journal_balance
  AFTER INSERT OR UPDATE ON public.journal_lines
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.validate_journal_balance();

-- Immutability untuk journal_entries dan journal_lines yang sudah posted
CREATE OR REPLACE FUNCTION public.prevent_posted_journal_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_TABLE_NAME = 'journal_entries' AND OLD.is_posted = true THEN
    RAISE EXCEPTION 'Jurnal terposting bersifat immutable. Gunakan jurnal koreksi (reversal entry).';
  END IF;
  IF TG_TABLE_NAME = 'journal_lines' THEN
    IF EXISTS (SELECT 1 FROM public.journal_entries je WHERE je.id = OLD.journal_entry_id AND je.is_posted = true) THEN
      RAISE EXCEPTION 'Baris jurnal terposting bersifat immutable.';
    END IF;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_journal_entries_immutable ON public.journal_entries;
CREATE TRIGGER trg_journal_entries_immutable
  BEFORE UPDATE OR DELETE ON public.journal_entries
  FOR EACH ROW EXECUTE FUNCTION public.prevent_posted_journal_mutation();

DROP TRIGGER IF EXISTS trg_journal_lines_immutable ON public.journal_lines;
CREATE TRIGGER trg_journal_lines_immutable
  BEFORE UPDATE OR DELETE ON public.journal_lines
  FOR EACH ROW EXECUTE FUNCTION public.prevent_posted_journal_mutation();

-- Catatan: Seed COA standar dipindahkan ke src/supabase/seeds/coa_standard.sql
-- agar tidak menyisipkan data otomatis tanpa kendali database administrator.
