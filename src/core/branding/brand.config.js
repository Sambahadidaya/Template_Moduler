import { logoAssets } from './logo-assets';

/**
 * Konfigurasi identitas produk terpusat (Milik Lapisan Produk src/core/).
 * Saat repository di-clone ke proyek produksi baru, cukup ubah file ini.
 */
export const brandConfig = {
  appName: 'WebModuler1',
  shortName: 'WM1 Enterprise',
  organizationName: 'Divisi Keuangan & Akuntansi Terpadu',
  tagline: 'Sistem Keuangan, Akuntansi Multi-Entry & Formulir Terintegrasi',
  description:
    'Platform manajemen keuangan, akuntansi multi-entry (Double/Triple/Fourple), dan verifikasi formulir pembayaran dengan arsitektur Offline-First.',
  locale: 'id-ID',
  currencyCode: 'IDR',
  timezone: 'Asia/Jakarta',
  version: '1.0.0',
  seo: {
    titleTemplate: '%s | WebModuler1',
    defaultTitle: 'WebModuler1 — Sistem Keuangan & Akuntansi Modular',
    robotsIndexPublicForms: true,
  },
  socialLinks: [
    { id: 'github', label: 'GitHub Organisasi', href: 'https://github.com' },
    { id: 'linkedin', label: 'LinkedIn Resmi', href: 'https://linkedin.com' },
    { id: 'instagram', label: 'Instagram Resmi', href: 'https://instagram.com' },
  ],
  documentFooterNote:
    'Dokumen ini diterbitkan secara elektronik dan dilengkapi tanda tangan kriptografi QR terverifikasi.',
};

export function getSerializableBrandProps() {
  return {
    appName: brandConfig.appName,
    shortName: brandConfig.shortName,
    organizationName: brandConfig.organizationName,
    tagline: brandConfig.tagline,
    description: brandConfig.description,
    currencyCode: brandConfig.currencyCode,
    timezone: brandConfig.timezone,
    version: brandConfig.version,
    socialLinks: brandConfig.socialLinks,
    documentFooterNote: brandConfig.documentFooterNote,
    logoSrc: logoAssets.faviconSrc,
  };
}
