import sharp from 'sharp';
import { SECURITY_CONFIG } from '@/config/security.config';
import { validateUploadedImageBuffer } from '@security/file-validator';
import { sha256Hex } from '@security/encryption';

/**
 * Memvalidasi magic bytes, menghapus seluruh metadata EXIF/GPS berbahaya,
 * mengubah ukuran maksimal, dan mengonversi gambar ke format WebP murni.
 */
export async function hardenAndConvertToWebP(rawBuffer) {
  const validation = await validateUploadedImageBuffer(rawBuffer);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const webpBuffer = await sharp(rawBuffer, { limitInputPixels: 25_000_000 })
    .rotate() // Terapkan orientasi sebelum EXIF dihapus otomatis oleh sharp
    .resize({
      width: SECURITY_CONFIG.upload.maxDimensionPx,
      height: SECURITY_CONFIG.upload.maxDimensionPx,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({
      quality: SECURITY_CONFIG.upload.webpQuality,
      alphaQuality: 100,
    })
    .toBuffer();

  const digestSha256 = sha256Hex(webpBuffer);

  return {
    webpBuffer,
    mimeType: 'image/webp',
    byteLength: webpBuffer.byteLength,
    sha256: digestSha256,
  };
}
