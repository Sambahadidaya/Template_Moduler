-- ============================================================================
-- SEED MANDIRI: Bagan Akun (Chart of Accounts) Standar & Pengaturan Akuntansi
-- Jalankan skrip ini secara langsung pada Supabase SQL Editor.
-- Bersifat Idempotent (aman dijalankan berulang kali).
-- ============================================================================

INSERT INTO public.coa_accounts (
  code,
  name,
  account_type,
  normal_balance,
  is_payment_method,
  is_active,
  sort_order
)
VALUES
  ('1-1101', 'Kas Operasional Tunai', 'asset', 'debit', true, true, 1),
  ('1-1102', 'Bank Nasional (Rekening Utama)', 'asset', 'debit', true, true, 2),
  ('1-1103', 'QRIS & Virtual Account Gateway', 'asset', 'debit', true, true, 3),
  ('1-1104', 'E-Wallet (DANA / OVO / GoPay)', 'asset', 'debit', true, true, 4),
  ('1-1201', 'Piutang Usaha / Kegiatan', 'asset', 'debit', false, true, 5),
  ('2-2101', 'Utang Operasional', 'liability', 'credit', false, true, 6),
  ('3-3101', 'Modal / Ekuitas Organisasi', 'equity', 'credit', false, true, 7),
  ('4-4101', 'Pendapatan Registrasi & Formulir', 'revenue', 'credit', false, true, 8),
  ('4-4102', 'Pendapatan Layanan Umum', 'revenue', 'credit', false, true, 9),
  ('4-4901', 'Potongan & Diskon Pendapatan', 'revenue', 'debit', false, true, 10),
  ('5-5101', 'Beban Operasional & Administrasi', 'expense', 'debit', false, true, 11),
  ('6-6101', 'Estimasi Realisasi Anggaran', 'budget', 'debit', false, true, 12),
  ('6-6102', 'Kontra Realisasi Anggaran', 'budget', 'credit', false, true, 13)
ON CONFLICT (code) DO NOTHING;

-- Seed awal Master Metode Pembayaran (jika tabel payment_methods dari migrasi 013 sudah tersedia)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'payment_methods'
  ) THEN
    IF NOT EXISTS (SELECT 1 FROM public.payment_methods LIMIT 1) THEN
      INSERT INTO public.payment_methods (name, method_type, coa_id, account_number, account_holder, instructions, is_active, sort_order)
      SELECT 'Tunai / Cash', 'cash'::public.payment_method_type_enum, id, NULL, NULL, 'Pembayaran tunai langsung kepada petugas resmi.', true, 1
      FROM public.coa_accounts WHERE code = '1-1101' LIMIT 1;

      INSERT INTO public.payment_methods (name, method_type, coa_id, account_number, account_holder, instructions, is_active, sort_order)
      SELECT 'Transfer Bank Utama', 'bank_transfer'::public.payment_method_type_enum, id, '1234567890', 'Bendahara Resmi', 'Silakan salin nomor rekening dan unggah bukti transfer.', true, 2
      FROM public.coa_accounts WHERE code = '1-1102' LIMIT 1;
    END IF;
  END IF;
END $$;

INSERT INTO public.accounting_settings (
  id,
  auto_post_from_finance,
  entry_mode,
  default_revenue_coa_id,
  default_budget_coa_id,
  default_budget_contra_coa_id
)
SELECT
  1::SMALLINT,
  true,
  'double'::public.entry_mode_enum,
  (SELECT id FROM public.coa_accounts WHERE code = '4-4101' LIMIT 1),
  (SELECT id FROM public.coa_accounts WHERE code = '6-6101' LIMIT 1),
  (SELECT id FROM public.coa_accounts WHERE code = '6-6102' LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM public.accounting_settings WHERE id = 1);
