import { formatCurrencyIDR } from '@/lib/currency';
import { formatDateTimeWIB } from '@/lib/date';
import { generateCanvasDocumentPdf } from '@/services/pdf-generator.service';
import { DEFAULT_RECEIPT_TEMPLATE } from './canvas-serializer';

/**
 * Mengikat data transaksi terverifikasi ke dalam layout template Kwitansi / Invoice
 * dan menghasilkan dokumen PDF ber-QR HMAC.
 */
export async function buildPrintableDocumentPdf({
  transaction,
  paymentMethodName = 'Rekening Utama',
  documentType = 'kwitansi',
  customTemplate = null,
}) {
  const template = customTemplate || {
    ...DEFAULT_RECEIPT_TEMPLATE,
    template_type: documentType,
    layout_json: DEFAULT_RECEIPT_TEMPLATE.layout_json.map((el) =>
      el.id === 'el_title'
        ? {
            ...el,
            text:
              documentType === 'invoice'
                ? 'INVOICE TAGIHAN RESMI'
                : 'KWITANSI PEMBAYARAN RESMI',
          }
        : el
    ),
  };

  const docNumber =
    documentType === 'invoice'
      ? transaction.invoice_number || transaction.transaction_number
      : transaction.receipt_number || transaction.transaction_number;

  const bindings = {
    document_number: docNumber,
    transaction_number: transaction.transaction_number,
    submission_number: transaction.submission_number || '-',
    payer_or_payee: transaction.payer_or_payee,
    reference_title: transaction.reference_title,
    qty_text: `${transaction.qty || 1} item`,
    amount_formatted: formatCurrencyIDR(transaction.amount),
    discount_formatted: formatCurrencyIDR(transaction.discount_amount || 0),
    amount_raw: String(transaction.amount),
    payment_method: paymentMethodName,
    verified_at: formatDateTimeWIB(transaction.verified_at || transaction.created_at),
    notes: transaction.notes || '-',
  };

  const result = await generateCanvasDocumentPdf({
    template,
    bindings,
  });

  return {
    documentNumber: docNumber,
    base64Pdf: result.base64Pdf,
    qrSignature: result.qrSignature,
  };
}
