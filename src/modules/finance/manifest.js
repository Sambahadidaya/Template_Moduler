import { defineModuleManifest } from '@core/modules/manifest';

export const financeManifest = defineModuleManifest({
  id: 'finance',
  name: 'Keuangan & Verifikasi',
  shortDescription: 'Arus kas masuk/keluar, antrean verifikasi bukti bayar, serta cetak Kwitansi & Invoice.',
  basePath: '/finance',
  icon: 'Wallet',
  order: 1,
  routes: [
    { path: '/finance', label: 'Dashboard Keuangan', icon: 'TrendingUp' },
    { path: '/finance/transactions', label: 'Daftar Transaksi', icon: 'CreditCard' },
    {
      path: '/finance/pending',
      label: 'Verifikasi Pembayaran',
      icon: 'ClipboardCheck',
      requiresApprovalCap: true,
    },
    { path: '/finance/documents', label: 'Kwitansi & Invoice', icon: 'Receipt' },
    { path: '/finance/design-kwt-inv', label: 'Desain Kwitansi & Invoice', icon: 'LayoutTemplate' },
  ],
});
