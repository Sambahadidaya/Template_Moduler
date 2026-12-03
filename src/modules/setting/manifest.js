import { defineModuleManifest } from '@core/modules/manifest';

export const settingManifest = defineModuleManifest({
  id: 'setting',
  name: 'Pengaturan & Keamanan',
  shortDescription: 'Manajemen akun Admin/Superadmin, aktivasi modul, sequence, audit log, dan webhook GAS.',
  basePath: '/setting',
  icon: 'Settings',
  order: 4,
  routes: [
    {
      path: '/setting',
      label: 'Ringkasan Pengaturan',
      icon: 'Sliders',
    },
    {
      path: '/setting/modules',
      label: 'Modul & Mode Akuntansi',
      icon: 'Layers',
    },
    {
      path: '/setting/admins',
      label: 'Akun Admin & RBAC',
      icon: 'ShieldCheck',
    },
    {
      path: '/setting/sequences',
      label: 'Penomoran & Reset Sequence',
      icon: 'Hash',
    },
    {
      path: '/setting/audit',
      label: 'Audit Log & Retensi',
      icon: 'FileClock',
    },
    {
      path: '/setting/notifications',
      label: 'Notifikasi & Webhook GAS',
      icon: 'Bell',
    },
  ],
});
