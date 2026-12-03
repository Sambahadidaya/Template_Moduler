import { hardenAndConvertToWebP } from '@/services/image-processor.service';
import { createSupabaseAdminClient } from '@/supabase/admin';

/**
 * Mengurai base64 gambar dari klien, memeriksa magic bytes, re-encode WebP (hapus EXIF),
 * dan menyimpan ke bucket privat Supabase Storage.
 */
export async function processAndStorePaymentProof(base64DataUrl, submissionRef = 'sub') {
  const cleanedBase64 = String(base64DataUrl || '').replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
  const rawBuffer = Buffer.from(cleanedBase64, 'base64');

  const hardened = await hardenAndConvertToWebP(rawBuffer);
  const storagePath = `proofs/${new Date().getFullYear()}/${submissionRef}_${hardened.sha256.slice(0, 16)}.webp`;

  const supabaseAdmin = createSupabaseAdminClient();
  const { error } = await supabaseAdmin.storage
    .from('payment-proofs')
    .upload(storagePath, hardened.webpBuffer, {
      contentType: 'image/webp',
      upsert: false,
    });

  if (error) {
    throw new Error('Gagal mengunggah bukti pembayaran ke penyimpanan terenkripsi.');
  }

  return {
    storagePath,
    sha256: hardened.sha256,
    byteLength: hardened.byteLength,
  };
}
