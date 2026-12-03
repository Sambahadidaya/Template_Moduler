import QRCode from 'qrcode';
import { signDocumentPayload } from '@security/encryption';

/**
 * Membuat QR Code bertanda tangan HMAC-SHA256 untuk Kwitansi & Invoice.
 */
export async function generateSignedDocumentQr({
  documentNumber,
  transactionNumber,
  amount,
  verifiedAt,
}) {
  const canonicalString = `${documentNumber}|${transactionNumber}|${amount}|${verifiedAt || ''}`;
  const signature = signDocumentPayload(canonicalString).slice(0, 32);
  const qrText = JSON.stringify({
    doc: documentNumber,
    trx: transactionNumber,
    amt: amount,
    sig: signature,
  });

  const pngBuffer = await QRCode.toBuffer(qrText, {
    type: 'png',
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 180,
  });

  const dataUrl = `data:image/png;base64,${pngBuffer.toString('base64')}`;

  return {
    qrText,
    signature,
    pngBuffer,
    dataUrl,
  };
}

/**
 * Membuat QR Code fleksibel dari teks, URL, atau string hasil substitusi data dinamis.
 */
export async function generateCustomQr(rawContent) {
  const safeText = String(rawContent || '').trim().slice(0, 500) || 'https://example.com';

  const pngBuffer = await QRCode.toBuffer(safeText, {
    type: 'png',
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 180,
  });

  const dataUrl = `data:image/png;base64,${pngBuffer.toString('base64')}`;

  return {
    qrText: safeText,
    pngBuffer,
    dataUrl,
  };
}
