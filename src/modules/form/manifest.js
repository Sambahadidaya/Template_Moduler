import { defineModuleManifest } from '@core/modules/manifest';

export const formManifest = defineModuleManifest({
  id: 'form',
  name: 'Formulir Publik',
  shortDescription: 'Form Builder terintegrasi COA Akuntansi, tautan publik /f/[slug], dan respons pembayaran.',
  basePath: '/form',
  icon: 'ClipboardList',
  order: 3,
  routes: [
    { path: '/form', label: 'Dashboard Formulir', icon: 'ClipboardList' },
    { path: '/form/builder/new', label: 'Buat Formulir Baru', icon: 'Plus' },
    { path: '/form/responses/all', label: 'Data Responden', icon: 'Inbox' },
    { path: '/form/theme', label: 'Tema Halaman Publik', icon: 'Palette' },
  ],
});
