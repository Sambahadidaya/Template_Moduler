-- ============================================================================
-- MIGRATION 014: DUA JENIS FORMULIR (PEMBAYARAN VS BIASA) & MIGRASI DESAINER
-- KWITANSI/INVOICE DARI MODUL SETTING KE FINANCE (/finance/design-kwt-inv)
-- ============================================================================

-- 1. Tambah kolom form_type pada dynamic_forms & izinkan revenue_coa_id NULL untuk formulir biasa
ALTER TABLE public.dynamic_forms
  ADD COLUMN IF NOT EXISTS form_type VARCHAR(16) NOT NULL DEFAULT 'payment';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_dynamic_forms_form_type') THEN
    ALTER TABLE public.dynamic_forms
      ADD CONSTRAINT chk_dynamic_forms_form_type
      CHECK (form_type IN ('payment', 'standard'));
  END IF;
END $$;

ALTER TABLE public.dynamic_forms
  ALTER COLUMN revenue_coa_id DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_dynamic_forms_type
  ON public.dynamic_forms (form_type, is_published, created_at DESC);

-- 2. Izinkan payment_coa_id NULL pada form_submissions untuk pengiriman formulir biasa
ALTER TABLE public.form_submissions
  ALTER COLUMN payment_coa_id DROP NOT NULL;

-- 3. Perbarui RPC verify_submission_atomic agar menolak verifikasi pada formulir biasa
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

  SELECT * INTO v_form FROM public.dynamic_forms WHERE id = v_sub.form_id;
  IF COALESCE(v_form.form_type, 'payment') = 'standard' THEN
    RAISE EXCEPTION 'Formulir biasa (tanpa pembayaran) tidak memerlukan verifikasi transaksi keuangan.';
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

    IF v_sub.amount > 0 THEN
      INSERT INTO public.journal_lines (journal_entry_id, line_no, coa_id, debit, credit, dimension, memo)
      VALUES (v_journal_id, v_line_no, v_sub.payment_coa_id, v_sub.amount, 0.00, 'accrual', 'Cash In terverifikasi');
      v_line_no := v_line_no + 1;
    END IF;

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

    INSERT INTO public.journal_lines (journal_entry_id, line_no, coa_id, debit, credit, dimension, memo)
    VALUES (v_journal_id, v_line_no, v_form.revenue_coa_id, 0.00, v_gross_revenue, 'accrual', v_form.title);
    v_line_no := v_line_no + 1;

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

-- 4. Migrasi ACL admin dari /setting/template-designer -> /finance/design-kwt-inv
INSERT INTO public.admin_page_acl (admin_id, module_id, page_path, can_read, can_write, can_approve)
SELECT admin_id, 'finance'::public.module_code_enum, '/finance/design-kwt-inv', can_read, can_write, can_approve
FROM public.admin_page_acl
WHERE page_path = '/setting/template-designer'
ON CONFLICT (admin_id, page_path) DO UPDATE SET
  module_id = 'finance'::public.module_code_enum,
  can_read = EXCLUDED.can_read OR public.admin_page_acl.can_read,
  can_write = EXCLUDED.can_write OR public.admin_page_acl.can_write,
  can_approve = EXCLUDED.can_approve OR public.admin_page_acl.can_approve;

DELETE FROM public.admin_page_acl
WHERE page_path = '/setting/template-designer';

-- 5. Perbarui Policy RLS untuk print_templates & bucket template-backgrounds ke rute Finance baru
DROP POLICY IF EXISTS "print_templates_admin_write" ON public.print_templates;
CREATE POLICY "print_templates_admin_write" ON public.print_templates
  FOR ALL TO authenticated
  USING (
    public.has_page_access('finance', '/finance/design-kwt-inv', 'write')
    OR public.has_page_access('finance', '/finance/documents', 'write')
  )
  WITH CHECK (
    public.has_page_access('finance', '/finance/design-kwt-inv', 'write')
    OR public.has_page_access('finance', '/finance/documents', 'write')
  );

DROP POLICY IF EXISTS "template_bg_admin_write" ON storage.objects;
CREATE POLICY "template_bg_admin_write" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'template-backgrounds'
    AND (
      public.has_page_access('finance', '/finance/design-kwt-inv', 'write')
      OR public.has_page_access('finance', '/finance/documents', 'write')
    )
  );

DROP POLICY IF EXISTS "template_bg_admin_update" ON storage.objects;
CREATE POLICY "template_bg_admin_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'template-backgrounds'
    AND (
      public.has_page_access('finance', '/finance/design-kwt-inv', 'write')
      OR public.has_page_access('finance', '/finance/documents', 'write')
    )
  );
