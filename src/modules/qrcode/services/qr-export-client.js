'use client';

import { themeTokens } from '@core/theme/theme';
import { buildStyledQrSvg } from './qr-renderer.service';

export const QR_DOWNLOAD_FORMATS = [
  { value: 'png', label: 'PNG', description: 'Default (Transparan & Tajam)' },
  { value: 'svg', label: 'SVG', description: 'Vektor Skala Tak Terbatas' },
  { value: 'jpeg', label: 'JPEG', description: 'Gambar Terkompresi Ringan' },
  { value: 'jpg', label: 'JPG', description: 'Gambar Standar Kompatibel' },
];

function sanitizeFilename(rawName = 'qrcode') {
  const cleaned = String(rawName || 'qrcode')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return cleaned || 'qrcode';
}

function triggerBrowserDownload(href, filename) {
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

/**
 * Mengunduh QR Code hasil render website dalam format png (default), svg, jpeg, atau jpg.
 */
export async function downloadStyledQrImage({
  content,
  design,
  bindings = {},
  filenameBase = 'qrcode',
  format = 'png',
}) {
  const normalizedFormat = ['png', 'svg', 'jpeg', 'jpg'].includes(String(format).toLowerCase())
    ? String(format).toLowerCase()
    : 'png';

  const { svgString, width, height } = buildStyledQrSvg({
    content,
    design,
    bindings,
  });

  const safeBase = sanitizeFilename(filenameBase);
  const finalFilename = `${safeBase}.${normalizedFormat}`;

  if (normalizedFormat === 'svg') {
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    triggerBrowserDownload(url, finalFilename);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return { ok: true, filename: finalFilename };
  }

  // Konversi SVG -> HTML5 Canvas -> PNG / JPEG / JPG resolusi tinggi (2x retina)
  const scale = 2;
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise((resolve, reject) => {
      const imageEl = new Image();
      imageEl.onload = () => resolve(imageEl);
      imageEl.onerror = () => reject(new Error('Gagal merender gambar QR untuk diunduh.'));
      imageEl.src = svgUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Konteks kanvas browser tidak tersedia.');
    }

    // JPEG/JPG tidak mendukung kanal alpha transparan, isi latar solid agar tidak menghitam
    if (normalizedFormat === 'jpeg' || normalizedFormat === 'jpg') {
      ctx.fillStyle = design?.bg_color || themeTokens.light.surface;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);

    const mimeType = normalizedFormat === 'png' ? 'image/png' : 'image/jpeg';
    const dataUrl = canvas.toDataURL(mimeType, 0.95);
    triggerBrowserDownload(dataUrl, finalFilename);
    return { ok: true, filename: finalFilename };
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
