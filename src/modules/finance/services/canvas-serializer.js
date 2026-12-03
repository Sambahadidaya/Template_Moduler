import { themeTokens } from '@core/theme/theme';
import { printTemplatePayloadSchema } from '../schemas/template.schema';

export const TEMPLATE_FONT_OPTIONS = [
  {
    value: 'poppins',
    label: 'Poppins (Modern Sans)',
    css: 'var(--font-poppins), "Poppins", ui-sans-serif, system-ui, sans-serif',
  },
  {
    value: 'lato',
    label: 'Lato (Humanist Sans)',
    css: 'var(--font-lato), "Lato", ui-sans-serif, system-ui, sans-serif',
  },
  {
    value: 'roboto',
    label: 'Roboto (Neo-Grotesque)',
    css: 'var(--font-roboto), "Roboto", ui-sans-serif, system-ui, sans-serif',
  },
  {
    value: 'akzidenz',
    label: 'Akzidenz-Grotesk (Classic Grotesque)',
    css: '"Akzidenz-Grotesk", var(--font-akzidenz), "Helvetica Neue", Helvetica, Arial, sans-serif',
  },
  {
    value: 'montserrat',
    label: 'Montserrat (Geometric Display)',
    css: 'var(--font-montserrat), "Montserrat", ui-sans-serif, system-ui, sans-serif',
  },
  {
    value: 'playfair',
    label: 'Playfair Display (Editorial Serif)',
    css: 'var(--font-playfair), "Playfair Display", Georgia, serif',
  },
  {
    value: 'merriweather',
    label: 'Merriweather (Classic Serif)',
    css: 'var(--font-merriweather), "Merriweather", Georgia, serif',
  },
  {
    value: 'helvetica',
    label: 'Helvetica (Standard Sans)',
    css: 'Helvetica, Arial, ui-sans-serif, system-ui, sans-serif',
  },
  {
    value: 'times',
    label: 'Times New Roman (Standard Serif)',
    css: '"Times New Roman", Times, Georgia, serif',
  },
  {
    value: 'courier',
    label: 'Courier New (Monospace)',
    css: '"Courier New", Courier, ui-monospace, monospace',
  },
];

export const CSS_FONT_MAP = Object.fromEntries(
  TEMPLATE_FONT_OPTIONS.map((f) => [f.value, f.css])
);

export const AVAILABLE_DOCUMENT_BINDINGS = [
  { key: 'document_number', label: 'Nomor Kwitansi / Invoice (Sequence)' },
  { key: 'transaction_number', label: 'Nomor Transaksi (TRX)' },
  { key: 'submission_number', label: 'Nomor Registrasi Formulir (REG)' },
  { key: 'payer_or_payee', label: 'Nama Pembayar / Penerima' },
  { key: 'reference_title', label: 'Keperluan / Judul Formulir' },
  { key: 'qty_text', label: 'Kuantitas (Qty)' },
  { key: 'amount_formatted', label: 'Nominal Rupiah Terformat' },
  { key: 'discount_formatted', label: 'Potongan / Diskon Terformat' },
  { key: 'payment_method', label: 'Akun Metode Pembayaran (COA)' },
  { key: 'verified_at', label: 'Tanggal & Waktu Verifikasi' },
  { key: 'notes', label: 'Catatan Transaksi' },
];

export const SAMPLE_PREVIEW_BINDINGS = {
  document_number: 'KWT-CONTOH-000001',
  transaction_number: 'TRX-CONTOH-000001',
  submission_number: 'REG-CONTOH-000001',
  payer_or_payee: 'Budi Santoso (Contoh Pratinjau)',
  reference_title: 'Pembayaran Registrasi Kegiatan Resmi',
  qty_text: '1 Paket',
  amount_formatted: 'Rp 350.000',
  discount_formatted: 'Rp 0',
  amount_raw: '350000.00',
  payment_method: 'Bank Nasional (Rekening Utama)',
  verified_at: '03 Des 2026, 14:30 WIB',
  notes: 'Pembayaran lunas terverifikasi',
};

/**
 * Mengganti placeholder {{binding_key}} pada string QR atau Barcode dinamis.
 */
export function resolveTemplatePlaceholders(templateStr = '', bindings = {}) {
  return String(templateStr || '').replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_, key) => {
    const val = bindings?.[key];
    return val !== undefined && val !== null ? String(val) : '';
  });
}

export const DEFAULT_RECEIPT_TEMPLATE = {
  id: '22222222-2222-4222-8222-000000000001',
  template_type: 'kwitansi',
  name: 'Kwitansi Resmi A5 Lanskap',
  paper_width_mm: 210,
  paper_height_mm: 148,
  bg_color: themeTokens.light.surface,
  text_color: themeTokens.light.textPrimary,
  bg_fit: 'cover',
  bg_rotation: 0,
  bg_scale: 100,
  bg_opacity: 100,
  bg_overlay_dim: 0,
  bg_storage_path: null,
  bg_data_webp: null,
  is_default: true,
  layout_json: [
    { id: 'el_title', type: 'text', label: 'Judul Dokumen', text: 'KWITANSI PEMBAYARAN RESMI', x: 16, y: 16, fontSize: 15, fontFamily: 'poppins', bold: true, italic: false, underline: false, align: 'left', muted: false },
    { id: 'el_doc_no', type: 'binding', label: 'Nomor Kwitansi', bindingKey: 'document_number', x: 16, y: 26, fontSize: 10, fontFamily: 'courier', bold: false, italic: false, underline: false, align: 'left', muted: true },
    { id: 'el_payer_lbl', type: 'text', label: 'Label Pembayar', text: 'Telah diterima dari:', x: 16, y: 44, fontSize: 10, fontFamily: 'lato', bold: false, italic: false, underline: false, align: 'left', muted: true },
    { id: 'el_payer_val', type: 'binding', label: 'Nama Pembayar', bindingKey: 'payer_or_payee', x: 58, y: 44, fontSize: 11, fontFamily: 'poppins', bold: true, italic: false, underline: false, align: 'left', muted: false },
    { id: 'el_ref_lbl', type: 'text', label: 'Label Keperluan', text: 'Untuk pembayaran:', x: 16, y: 56, fontSize: 10, fontFamily: 'lato', bold: false, italic: false, underline: false, align: 'left', muted: true },
    { id: 'el_ref_val', type: 'binding', label: 'Keperluan', bindingKey: 'reference_title', x: 58, y: 56, fontSize: 11, fontFamily: 'poppins', bold: false, italic: false, underline: false, align: 'left', muted: false },
    { id: 'el_amt_lbl', type: 'text', label: 'Label Nominal', text: 'Jumlah Terverifikasi:', x: 16, y: 74, fontSize: 11, fontFamily: 'lato', bold: true, italic: false, underline: false, align: 'left', muted: false },
    { id: 'el_amt_val', type: 'binding', label: 'Nominal Rupiah', bindingKey: 'amount_formatted', x: 58, y: 73, fontSize: 14, fontFamily: 'poppins', bold: true, italic: false, underline: true, align: 'left', muted: false },
    { id: 'el_date', type: 'binding', label: 'Waktu Verifikasi', bindingKey: 'verified_at', x: 16, y: 118, fontSize: 9, fontFamily: 'roboto', bold: false, italic: true, underline: false, align: 'left', muted: true },
    { id: 'el_qr', type: 'qr', label: 'QR Validasi HMAC', x: 162, y: 96, fontSize: 10, fontFamily: 'helvetica', bold: false, italic: false, underline: false, align: 'left', muted: false, sizeMm: 30, qrMode: 'hmac', qrContent: '' },
  ],
};

export function serializeAndValidateTemplate(rawTemplate) {
  return printTemplatePayloadSchema.parse(rawTemplate);
}
