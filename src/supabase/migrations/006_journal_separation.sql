-- ============================================================================
-- MIGRATION 006: PEMISAHAN 3 TABEL JURNAL SESUAI STANDAR AKUNTANSI
--   1. Jurnal Umum (journal_entries + journal_lines)       -> seq_journal_no    (JRN-YYYYMM-000001)
--   2. Jurnal Penyesuaian (adjusting_entries + lines)      -> seq_adjusting_no  (AJE-YYYYMM-000001)
--   3. Jurnal Koreksi (correcting_entries + lines)         -> seq_correcting_no (COR-YYYYMM-000001)
-- Dilengkapi kontrol Periode Akuntansi, Trigger Keseimbangan, Immutability,
-- View Buku Besar Gabungan (v_posted_journal_lines), dan RLS + Superadmin Bypass.
-- ============================================================================

-- 1. Domain ENUMs (4-byte compact storage)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'period_status_enum') THEN
    CREATE TYPE public.period_status_enum AS ENUM ('open', 'closed');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'adjustment_type_enum') THEN
    CREATE TYPE public.adjustment_type_enum AS ENUM (
      'accrued_revenue',
      'accrued_expense',
      'prepaid_expense',
      'unearned_revenue',
      'depreciation',
      'supplies',
      'other'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'correction_type_enum') THEN
    CREATE TYPE public.correction_type_enum AS ENUM ('reversal', 'error_correction');
  END IF;
END $$;

-- 2. Dua Sequence Baru untuk Penomoran Jangka Panjang Jurnal Penyesuaian & Jurnal Koreksi
CREATE SEQUENCE IF NOT EXISTS public.seq_adjusting_no AS BIGINT START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_correcting_no AS BIGINT START WITH 1 INCREMENT BY 1;

-- 3. Tabel Kontrol Periode Akuntansi (Mencegah posting ke periode yang sudah ditutup buku)
CREATE TABLE IF NOT EXISTS public.accounting_periods (
  period_ym CHAR(7) PRIMARY KEY CHECK (period_ym ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  status public.period_status_enum NOT NULL DEFAULT 'open',
  closed_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.accounting_periods (period_ym, status)
VALUES (TO_CHAR(CURRENT_DATE, 'YYYY-MM')::CHAR(7), 'open')
ON CONFLICT (period_ym) DO NOTHING;

CREATE OR REPLACE FUNCTION public.ensure_open_accounting_period()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_status public.period_status_enum;
BEGIN
  INSERT INTO public.accounting_periods (period_ym, status)
  VALUES (NEW.period_ym, 'open')
  ON CONFLICT (period_ym) DO NOTHING;

  SELECT status INTO v_status
  FROM public.accounting_periods
  WHERE period_ym = NEW.period_ym;

  IF v_status = 'closed' THEN
    RAISE EXCEPTION 'Periode akuntansi % sudah ditutup. Posting tidak diizinkan.', NEW.period_ym;
  END IF;

  RETURN NEW;
END;
$$;

-- 4. Tabel Jurnal Penyesuaian (Adjusting Entries & Lines)
CREATE TABLE IF NOT EXISTS public.adjusting_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_number VARCHAR(28) NOT NULL UNIQUE DEFAULT public.format_seq_number('AJE', 'public.seq_adjusting_no'),
  period_ym CHAR(7) NOT NULL DEFAULT (TO_CHAR(CURRENT_DATE, 'YYYY-MM'))::CHAR(7),
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  adjustment_type public.adjustment_type_enum NOT NULL DEFAULT 'other',
  description VARCHAR(300) NOT NULL,
  is_posted BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_adjusting_period_format CHECK (period_ym ~ '^\d{4}-(0[1-9]|1[0-2])$')
);

CREATE INDEX IF NOT EXISTS idx_adjusting_entries_period_date
  ON public.adjusting_entries (period_ym DESC, entry_date DESC);

CREATE TABLE IF NOT EXISTS public.adjusting_lines (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  adjusting_entry_id UUID NOT NULL REFERENCES public.adjusting_entries(id) ON DELETE CASCADE,
  line_no SMALLINT NOT NULL DEFAULT 1 CHECK (line_no > 0),
  coa_id UUID NOT NULL REFERENCES public.coa_accounts(id) ON DELETE RESTRICT,
  debit NUMERIC(18,2) NOT NULL DEFAULT 0.00 CHECK (debit >= 0),
  credit NUMERIC(18,2) NOT NULL DEFAULT 0.00 CHECK (credit >= 0),
  memo VARCHAR(240),
  CONSTRAINT chk_adjusting_single_side CHECK (
    (debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0)
  )
);

CREATE INDEX IF NOT EXISTS idx_adjusting_lines_entry ON public.adjusting_lines (adjusting_entry_id, line_no);
CREATE INDEX IF NOT EXISTS idx_adjusting_lines_coa ON public.adjusting_lines (coa_id);

-- 5. Tabel Jurnal Koreksi (Correcting Entries & Lines)
CREATE TABLE IF NOT EXISTS public.correcting_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_number VARCHAR(28) NOT NULL UNIQUE DEFAULT public.format_seq_number('COR', 'public.seq_correcting_no'),
  period_ym CHAR(7) NOT NULL DEFAULT (TO_CHAR(CURRENT_DATE, 'YYYY-MM'))::CHAR(7),
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  correction_type public.correction_type_enum NOT NULL DEFAULT 'reversal',
  original_journal_id UUID REFERENCES public.journal_entries(id) ON DELETE RESTRICT,
  original_adjusting_id UUID REFERENCES public.adjusting_entries(id) ON DELETE RESTRICT,
  reason VARCHAR(300) NOT NULL,
  description VARCHAR(300) NOT NULL,
  is_posted BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_correcting_single_origin CHECK (
    num_nonnulls(original_journal_id, original_adjusting_id) = 1
  ),
  CONSTRAINT chk_correcting_period_format CHECK (period_ym ~ '^\d{4}-(0[1-9]|1[0-2])$')
);

-- Cegah jurnal asal dibalik (reversal) lebih dari satu kali
CREATE UNIQUE INDEX IF NOT EXISTS uq_correcting_once_general
  ON public.correcting_entries (original_journal_id)
  WHERE correction_type = 'reversal' AND original_journal_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_correcting_once_adjusting
  ON public.correcting_entries (original_adjusting_id)
  WHERE correction_type = 'reversal' AND original_adjusting_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_correcting_entries_period_date
  ON public.correcting_entries (period_ym DESC, entry_date DESC);

CREATE TABLE IF NOT EXISTS public.correcting_lines (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  correcting_entry_id UUID NOT NULL REFERENCES public.correcting_entries(id) ON DELETE CASCADE,
  line_no SMALLINT NOT NULL DEFAULT 1 CHECK (line_no > 0),
  coa_id UUID NOT NULL REFERENCES public.coa_accounts(id) ON DELETE RESTRICT,
  debit NUMERIC(18,2) NOT NULL DEFAULT 0.00 CHECK (debit >= 0),
  credit NUMERIC(18,2) NOT NULL DEFAULT 0.00 CHECK (credit >= 0),
  memo VARCHAR(240),
  CONSTRAINT chk_correcting_single_side CHECK (
    (debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0)
  )
);

CREATE INDEX IF NOT EXISTS idx_correcting_lines_entry ON public.correcting_lines (correcting_entry_id, line_no);
CREATE INDEX IF NOT EXISTS idx_correcting_lines_coa ON public.correcting_lines (coa_id);

-- 6. Trigger Validasi Periode Terbuka, Keseimbangan Debit=Kredit, & Immutability
DROP TRIGGER IF EXISTS trg_adjusting_open_period ON public.adjusting_entries;
CREATE TRIGGER trg_adjusting_open_period
  BEFORE INSERT ON public.adjusting_entries
  FOR EACH ROW EXECUTE FUNCTION public.ensure_open_accounting_period();

DROP TRIGGER IF EXISTS trg_correcting_open_period ON public.correcting_entries;
CREATE TRIGGER trg_correcting_open_period
  BEFORE INSERT ON public.correcting_entries
  FOR EACH ROW EXECUTE FUNCTION public.ensure_open_accounting_period();

CREATE OR REPLACE FUNCTION public.validate_separated_journal_balance()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_debit NUMERIC(18,2);
  v_credit NUMERIC(18,2);
BEGIN
  IF TG_TABLE_NAME = 'adjusting_lines' THEN
    SELECT COALESCE(SUM(debit), 0), COALESCE(SUM(credit), 0)
    INTO v_debit, v_credit
    FROM public.adjusting_lines
    WHERE adjusting_entry_id = COALESCE(NEW.adjusting_entry_id, OLD.adjusting_entry_id);
  ELSE
    SELECT COALESCE(SUM(debit), 0), COALESCE(SUM(credit), 0)
    INTO v_debit, v_credit
    FROM public.correcting_lines
    WHERE correcting_entry_id = COALESCE(NEW.correcting_entry_id, OLD.correcting_entry_id);
  END IF;

  IF v_debit <= 0 OR v_debit <> v_credit THEN
    RAISE EXCEPTION 'Jurnal tidak seimbang pada %: Total Debit (%) != Total Kredit (%)',
      TG_TABLE_NAME, v_debit, v_credit;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_adjusting_balance ON public.adjusting_lines;
CREATE CONSTRAINT TRIGGER trg_validate_adjusting_balance
  AFTER INSERT OR UPDATE ON public.adjusting_lines
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.validate_separated_journal_balance();

DROP TRIGGER IF EXISTS trg_validate_correcting_balance ON public.correcting_lines;
CREATE CONSTRAINT TRIGGER trg_validate_correcting_balance
  AFTER INSERT OR UPDATE ON public.correcting_lines
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.validate_separated_journal_balance();

DROP TRIGGER IF EXISTS trg_adjusting_entries_immutable ON public.adjusting_entries;
CREATE TRIGGER trg_adjusting_entries_immutable
  BEFORE UPDATE OR DELETE ON public.adjusting_entries
  FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_mutation();

DROP TRIGGER IF EXISTS trg_adjusting_lines_immutable ON public.adjusting_lines;
CREATE TRIGGER trg_adjusting_lines_immutable
  BEFORE UPDATE OR DELETE ON public.adjusting_lines
  FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_mutation();

DROP TRIGGER IF EXISTS trg_correcting_entries_immutable ON public.correcting_entries;
CREATE TRIGGER trg_correcting_entries_immutable
  BEFORE UPDATE OR DELETE ON public.correcting_entries
  FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_mutation();

DROP TRIGGER IF EXISTS trg_correcting_lines_immutable ON public.correcting_lines;
CREATE TRIGGER trg_correcting_lines_immutable
  BEFORE UPDATE OR DELETE ON public.correcting_lines
  FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_mutation();

-- 7. Strict RLS Policies (Dijalankan SEBELUM migrasi data agar tidak bentrok deferred trigger)
ALTER TABLE public.accounting_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.adjusting_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.adjusting_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.correcting_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.correcting_lines ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "periods_read" ON public.accounting_periods;
CREATE POLICY "periods_read" ON public.accounting_periods
  FOR SELECT TO authenticated
  USING (public.is_active_admin());

DROP POLICY IF EXISTS "periods_manage" ON public.accounting_periods;
CREATE POLICY "periods_manage" ON public.accounting_periods
  FOR ALL TO authenticated
  USING (public.has_page_access('accounting', '/accounting/adjusting', 'write'))
  WITH CHECK (public.has_page_access('accounting', '/accounting/adjusting', 'write'));

DROP POLICY IF EXISTS "adjusting_entries_read" ON public.adjusting_entries;
CREATE POLICY "adjusting_entries_read" ON public.adjusting_entries
  FOR SELECT TO authenticated
  USING (
    public.has_page_access('accounting', '/accounting/adjusting', 'read')
    OR public.has_page_access('accounting', '/accounting', 'read')
  );

DROP POLICY IF EXISTS "adjusting_entries_insert" ON public.adjusting_entries;
CREATE POLICY "adjusting_entries_insert" ON public.adjusting_entries
  FOR INSERT TO authenticated
  WITH CHECK (public.has_page_access('accounting', '/accounting/adjusting', 'write'));

DROP POLICY IF EXISTS "adjusting_lines_read" ON public.adjusting_lines;
CREATE POLICY "adjusting_lines_read" ON public.adjusting_lines
  FOR SELECT TO authenticated
  USING (
    public.has_page_access('accounting', '/accounting/adjusting', 'read')
    OR public.has_page_access('accounting', '/accounting', 'read')
  );

DROP POLICY IF EXISTS "adjusting_lines_insert" ON public.adjusting_lines;
CREATE POLICY "adjusting_lines_insert" ON public.adjusting_lines
  FOR INSERT TO authenticated
  WITH CHECK (public.has_page_access('accounting', '/accounting/adjusting', 'write'));

DROP POLICY IF EXISTS "correcting_entries_read" ON public.correcting_entries;
CREATE POLICY "correcting_entries_read" ON public.correcting_entries
  FOR SELECT TO authenticated
  USING (
    public.has_page_access('accounting', '/accounting/correction', 'read')
    OR public.has_page_access('accounting', '/accounting', 'read')
  );

DROP POLICY IF EXISTS "correcting_entries_insert" ON public.correcting_entries;
CREATE POLICY "correcting_entries_insert" ON public.correcting_entries
  FOR INSERT TO authenticated
  WITH CHECK (public.has_page_access('accounting', '/accounting/correction', 'write'));

DROP POLICY IF EXISTS "correcting_lines_read" ON public.correcting_lines;
CREATE POLICY "correcting_lines_read" ON public.correcting_lines
  FOR SELECT TO authenticated
  USING (
    public.has_page_access('accounting', '/accounting/correction', 'read')
    OR public.has_page_access('accounting', '/accounting', 'read')
  );

DROP POLICY IF EXISTS "correcting_lines_insert" ON public.correcting_lines;
CREATE POLICY "correcting_lines_insert" ON public.correcting_lines
  FOR INSERT TO authenticated
  WITH CHECK (public.has_page_access('accounting', '/accounting/correction', 'write'));

-- 8. Migrasi Data Reversal Lama di journal_entries ke correcting_entries (Di paling akhir setelah DDL)
DO $$
DECLARE
  r RECORD;
  v_new_corr_id UUID;
BEGIN
  FOR r IN
    SELECT DISTINCT ON (je.reversed_entry_id) je.*
    FROM public.journal_entries je
    WHERE je.is_reversal = true
      AND je.reversed_entry_id IS NOT NULL
    ORDER BY je.reversed_entry_id, je.created_at ASC
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.correcting_entries ce
      WHERE ce.original_journal_id = r.reversed_entry_id
        AND ce.correction_type = 'reversal'
    ) THEN
      INSERT INTO public.correcting_entries (
        period_ym, entry_date, correction_type, original_journal_id,
        reason, description, is_posted, created_by, created_at
      ) VALUES (
        TO_CHAR(r.entry_date, 'YYYY-MM')::CHAR(7),
        r.entry_date,
        'reversal',
        r.reversed_entry_id,
        'Migrasi otomatis jurnal pembalik',
        r.description,
        true,
        r.created_by,
        r.created_at
      )
      RETURNING id INTO v_new_corr_id;

      INSERT INTO public.correcting_lines (
        correcting_entry_id, line_no, coa_id, debit, credit, memo
      )
      SELECT
        v_new_corr_id, jl.line_no, jl.coa_id, jl.debit, jl.credit, jl.memo
      FROM public.journal_lines jl
      WHERE jl.journal_entry_id = r.id
        AND jl.dimension = 'accrual'
        AND (jl.debit > 0 OR jl.credit > 0);
    END IF;
  END LOOP;
END $$;

SET CONSTRAINTS trg_validate_correcting_balance IMMEDIATE;
SET CONSTRAINTS trg_validate_correcting_balance DEFERRED;

-- 9. View Konsolidasi Buku Besar & Laporan (v_posted_journal_lines)
CREATE OR REPLACE VIEW public.v_posted_journal_lines AS
SELECT
  'general'::VARCHAR(16) AS source_journal,
  je.id AS entry_id,
  je.entry_number,
  je.entry_date,
  TO_CHAR(je.entry_date, 'YYYY-MM')::CHAR(7) AS period_ym,
  je.description,
  jl.line_no,
  jl.coa_id,
  jl.debit,
  jl.credit,
  jl.memo
FROM public.journal_entries je
JOIN public.journal_lines jl ON jl.journal_entry_id = je.id
WHERE je.is_posted = true
  AND je.is_reversal = false
  AND jl.dimension = 'accrual'

UNION ALL

SELECT
  'adjusting'::VARCHAR(16) AS source_journal,
  ae.id AS entry_id,
  ae.entry_number,
  ae.entry_date,
  ae.period_ym,
  ae.description,
  al.line_no,
  al.coa_id,
  al.debit,
  al.credit,
  al.memo
FROM public.adjusting_entries ae
JOIN public.adjusting_lines al ON al.adjusting_entry_id = ae.id
WHERE ae.is_posted = true

UNION ALL

SELECT
  CASE
    WHEN ce.original_adjusting_id IS NOT NULL THEN 'correcting_adj'::VARCHAR(16)
    ELSE 'correcting_gen'::VARCHAR(16)
  END AS source_journal,
  ce.id AS entry_id,
  ce.entry_number,
  ce.entry_date,
  ce.period_ym,
  ce.description,
  cl.line_no,
  cl.coa_id,
  cl.debit,
  cl.credit,
  cl.memo
FROM public.correcting_entries ce
JOIN public.correcting_lines cl ON cl.correcting_entry_id = ce.id
WHERE ce.is_posted = true;

GRANT SELECT ON public.v_posted_journal_lines TO authenticated, service_role;

-- 10. Perbarui Materialized View mv_accounting_summary agar membaca seluruh 3 jurnal
DROP MATERIALIZED VIEW IF EXISTS public.mv_accounting_summary;

CREATE MATERIALIZED VIEW public.mv_accounting_summary AS
SELECT
  c.id AS coa_id,
  c.code,
  c.name,
  c.account_type,
  c.normal_balance,
  COALESCE(SUM(vl.debit), 0)::NUMERIC(18,2) AS total_debit,
  COALESCE(SUM(vl.credit), 0)::NUMERIC(18,2) AS total_credit,
  CASE
    WHEN c.normal_balance = 'debit' THEN
      (COALESCE(SUM(vl.debit), 0) - COALESCE(SUM(vl.credit), 0))::NUMERIC(18,2)
    ELSE
      (COALESCE(SUM(vl.credit), 0) - COALESCE(SUM(vl.debit), 0))::NUMERIC(18,2)
  END AS ending_balance
FROM public.coa_accounts c
LEFT JOIN public.v_posted_journal_lines vl ON vl.coa_id = c.id
GROUP BY c.id, c.code, c.name, c.account_type, c.normal_balance;

CREATE UNIQUE INDEX IF NOT EXISTS uq_mv_accounting_summary_coa
  ON public.mv_accounting_summary (coa_id);

REVOKE ALL ON public.mv_accounting_summary FROM PUBLIC, anon;
GRANT SELECT ON public.mv_accounting_summary TO authenticated, service_role;
