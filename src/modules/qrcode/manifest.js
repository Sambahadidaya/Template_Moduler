import { defineModuleManifest } from '@core/modules/manifest';

export const qrcodeManifest = defineModuleManifest({
  id: 'qrcode',
  name: 'QR Code Studio',
  shortDescription: 'Buat, kelola riwayat, dan desain multi-template QR Code dinamis (render sisi web tanpa penyimpanan gambar).',
  basePath: '/qrcode',
  icon: 'QrCode',
  order: 4,
  routes: [
    { path: '/qrcode', label: 'Dashboard QR Code', icon: 'LayoutDashboard' },
    { path: '/qrcode/create', label: 'Buat QR Code', icon: 'QrCode' },
    { path: '/qrcode/design', label: 'Desain QR Code', icon: 'Palette' },
  ],
});
