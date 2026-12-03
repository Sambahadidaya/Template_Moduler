import { createSupabaseAdminClient } from '@/supabase/admin';

const FALLBACK_SEQUENCE_CATALOG = [
  { seq_key: 'transaction', label: 'Nomor Transaksi Finance (TRX)', default_prefix: 'TRX', custom_prefix: 'TRX', pad_length: 6, include_year_month: true, next_value: 1, next_preview: 'TRX-YYYYMM-000001' },
  { seq_key: 'receipt', label: 'Nomor Kwitansi Resmi (KWT)', default_prefix: 'KWT', custom_prefix: 'KWT', pad_length: 6, include_year_month: true, next_value: 1, next_preview: 'KWT-YYYYMM-000001' },
  { seq_key: 'invoice', label: 'Nomor Invoice Tagihan (INV)', default_prefix: 'INV', custom_prefix: 'INV', pad_length: 6, include_year_month: true, next_value: 1, next_preview: 'INV-YYYYMM-000001' },
  { seq_key: 'journal', label: 'Nomor Jurnal Umum (JRN)', default_prefix: 'JRN', custom_prefix: 'JRN', pad_length: 6, include_year_month: true, next_value: 1, next_preview: 'JRN-YYYYMM-000001' },
  { seq_key: 'adjusting', label: 'Nomor Jurnal Penyesuaian (AJE)', default_prefix: 'AJE', custom_prefix: 'AJE', pad_length: 6, include_year_month: true, next_value: 1, next_preview: 'AJE-YYYYMM-000001' },
  { seq_key: 'correcting', label: 'Nomor Jurnal Koreksi (COR)', default_prefix: 'COR', custom_prefix: 'COR', pad_length: 6, include_year_month: true, next_value: 1, next_preview: 'COR-YYYYMM-000001' },
  { seq_key: 'submission', label: 'Nomor Registrasi Responden (REG)', default_prefix: 'REG', custom_prefix: 'REG', pad_length: 6, include_year_month: true, next_value: 1, next_preview: 'REG-YYYYMM-000001' },
  { seq_key: 'coa', label: 'Nomor Kode Akun COA Otomatis', default_prefix: '1', custom_prefix: '1', pad_length: 4, include_year_month: false, next_value: 1001, next_preview: '1-1001' },
];

export async function listAllSequenceStatuses() {
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin.rpc('get_sequence_status');
    if (!error && Array.isArray(data) && data.length > 0) {
      return data;
    }
  } catch {
    // Gunakan daftar katalog default bila migrasi 010 belum dieksekusi
  }
  return FALLBACK_SEQUENCE_CATALOG;
}
