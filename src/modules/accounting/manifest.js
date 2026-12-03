import { defineModuleManifest } from '@core/modules/manifest';

export const accountingManifest = defineModuleManifest({
  id: 'accounting',
  name: 'Akuntansi',
  shortDescription: 'COA, Jurnal Umum, Penyesuaian, Koreksi, Buku Besar, Neraca Lajur & Laporan Keuangan.',
  basePath: '/accounting',
  icon: 'BookOpen',
  order: 2,
  routes: [
    { path: '/accounting', label: 'Dashboard Akuntansi', icon: 'BarChart3' },
    { path: '/accounting/coa', label: 'Bagan Akun (COA)', icon: 'FolderKanban' },
    { path: '/accounting/payment-methods', label: 'Metode Pembayaran', icon: 'CreditCard' },
    { path: '/accounting/journal', label: 'Jurnal Umum', icon: 'FileText' },
    { path: '/accounting/adjusting', label: 'Jurnal Penyesuaian', icon: 'Sliders' },
    { path: '/accounting/correction', label: 'Jurnal Koreksi', icon: 'RotateCcw' },
    { path: '/accounting/ledger', label: 'Buku Besar', icon: 'BookOpen' },
    { path: '/accounting/trial-balance', label: 'Neraca Saldo', icon: 'Scale' },
    { path: '/accounting/worksheet', label: 'Neraca Lajur', icon: 'FileSpreadsheet' },
    { path: '/accounting/reports', label: 'Laporan Keuangan', icon: 'Landmark' },
  ],
});
