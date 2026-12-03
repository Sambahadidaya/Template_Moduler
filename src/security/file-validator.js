import { fileTypeFromBuffer } from 'file-type';
import { SECURITY_CONFIG } from '@/config/security.config';

/**
 * Validasi ketat unggahan bukti pembayaran / gambar background template:
 * 1. Batasi ukuran maksimal byte (default 2MB)
 * 2. Inspeksi magic bytes biner menggunakan file-type (anti polyglot/malware)
 */
export async function validateUploadedImageBuffer(fileBuffer) {
  if (!Buffer.isBuffer(fileBuffer) || fileBuffer.byteLength === 0) {
    return { valid: false, error: 'Berkas unggahan kosong atau tidak terbaca.' };
  }

  if (fileBuffer.byteLength > SECURITY_CONFIG.upload.maxBytes) {
    return {
      valid: false,
      error: `Ukuran berkas melebihi batas maksimal ${Math.round(
        SECURITY_CONFIG.upload.maxBytes / (1024 * 1024)
      )} MB.`,
    };
  }

  const detected = await fileTypeFromBuffer(fileBuffer);
  if (!detected || !SECURITY_CONFIG.upload.allowedMimeTypes.includes(detected.mime)) {
    return {
      valid: false,
      error: 'Tipe berkas tidak diizinkan. Gunakan gambar asli berformat JPG, PNG, atau WebP.',
    };
  }

  return {
    valid: true,
    mime: detected.mime,
    ext: detected.ext,
  };
}
