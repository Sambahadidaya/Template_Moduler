import faviconAsset from './favicon.ico';

const resolvedFaviconSrc =
  typeof faviconAsset === 'string'
    ? faviconAsset
    : faviconAsset?.src || '/favicon.ico';

/**
 * Pemetaan aset logo utama (mengikuti favicon.ico produk di src/core/branding/)
 * & watermark dokumen cetak Kwitansi/Invoice.
 */
export const logoAssets = {
  faviconSrc: resolvedFaviconSrc,
  light: {
    src: resolvedFaviconSrc,
    alt: 'Logo Utama',
    width: 36,
    height: 36,
  },
  dark: {
    src: resolvedFaviconSrc,
    alt: 'Logo Utama',
    width: 36,
    height: 36,
  },
  pwaIcons: [
    {
      src: '/icons/icon-192x192.svg',
      sizes: '192x192',
      type: 'image/svg+xml',
      purpose: 'any',
    },
    {
      src: '/icons/icon-512x512.svg',
      sizes: '512x512',
      type: 'image/svg+xml',
      purpose: 'any',
    },
    {
      src: '/icons/icon-maskable.svg',
      sizes: '512x512',
      type: 'image/svg+xml',
      purpose: 'maskable',
    },
  ],
  documentWatermarkText: 'VALIDATED DIGITAL DOCUMENT',
};
