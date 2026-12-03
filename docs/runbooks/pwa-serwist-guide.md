# Runbook: Konfigurasi PWA Offline-First dengan `@serwist/next`

Panduan ini mengacu pada dokumentasi resmi [`@serwist/next`](https://serwist.pages.dev/docs/next/getting-started) untuk membangun Progressive Web App (PWA) pada Next.js 16 dengan dukungan offline penuh dan sinkronisasi WatermelonDB (termasuk tombstone penghapusan).

## 1. Konfigurasi `next.config.mjs`

```js
import withSerwistInit from '@serwist/next';

const withSerwist = withSerwistInit({
  swSrc: 'src/app/sw.js',
  swDest: 'public/sw.js',
  cacheOnNavigation: true,
  reloadOnOnline: false,
  disable: process.env.NODE_ENV === 'development',
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  turbopack: {},
  experimental: {
    serverActions: {
      bodySizeLimit: '4mb',
    },
  },
  serverExternalPackages: [
    'sharp',
    'puppeteer-core',
    '@sparticuz/chromium-min',
    'canvas',
    'exceljs',
  ],
};

export default withSerwist(nextConfig);
```

## 2. Sumber Service Worker (`src/app/sw.js`)
- Menggunakan `NetworkOnly` untuk `/api/webhooks/*` dan `defaultCache` dari `@serwist/next/worker` untuk aset statis (`_next/static/*`, font, ikon).
- **Aturan Keamanan Cache:** Permintaan `POST` (Next.js Server Actions) tidak pernah disimpan di Cache Storage publik browser.
- Sinkronisasi data offline dikelola oleh WatermelonDB + `src/actions/sync.action.js` (membaca tabel `deleted_records` agar data yang telah dihapus permanen di server ikut terhapus di perangkat klien).

## 3. Dynamic Web App Manifest (`src/app/manifest.js`)
Manifest membaca identitas produk dari `src/core/branding/brand.config.js` dan warna utama dari `src/core/theme/theme.js` (`light` mode default).

## 4. Checklist Pengujian PWA
1. Jalankan `npm run build && npm run start` (Service Worker dinonaktifkan di mode `dev`).
2. Buka DevTools -> tab **Application** -> pastikan **Service Workers** aktif (`public/sw.js`) dan **Manifest** valid.
3. Uji mode **Offline** di tab Network -> pastikan shell aplikasi terbuka dan mutasi offline tersinkron saat kembali daring.
