# ADR-001: Arsitektur Modular Monolith Next.js 16 (JavaScript ES6)

- **Status:** Accepted (Updated)
- **Repository:** `webmoduler1`
- **Lingkup:** Arsitektur Inti, Struktur Modul, dan Proteksi Rute

## 1. Konteks
Aplikasi membutuhkan fondasi yang mampu menampung berbagai domain bisnis terintegrasi (`finance`, `accounting`, `form`, `setting`) dengan tingkat keterikatan data yang kuat, namun tetap mudah diaktifkan/dinonaktifkan per produk dan dapat di-clone ke repository terpisah tanpa kerumitan operasional microservices.

## 2. Keputusan Arsitektur
1. **Modular Monolith dalam Satu Deployment Next.js 16:**
   Seluruh modul hidup di dalam `src/modules/<nama-modul>/` dengan batas internal tegas (`manifest.js`, `pages/`, `actions/`, `services/`, `schemas/`, `hooks/`, `components/`, `views/`). Halaman rute pada `src/app/` hanya bertindak sebagai *thin route wrapper* 1 baris (`export { default } from '@modules/<modul>/pages/<NamaPage>'`) sesuai panduan [module-pages-pattern.md](./module-pages-pattern.md):
   - **`finance`**: Dashboard Arus Kas, Transaksi Manual & Hapus Berantai, Antrean Verifikasi Bukti, dan Cetak Kwitansi/Invoice.
   - **`accounting`**: Dashboard Akuntansi, Bagan Akun (COA), Master Metode Pembayaran, Jurnal Umum, Jurnal Penyesuaian, Jurnal Koreksi, Buku Besar (cetak multi-tabel), Neraca Saldo, Neraca Lajur 10 Kolom, dan Laporan Keuangan (cetak terpisah Laba Rugi, Posisi Keuangan, Arus Kas).
   - **`form`**: Dashboard Analitik Formulir, Form Builder Dinamis (sub-input anggota/repeater + Daftar Formulir Terdaftar), Tema Halaman Publik (`/form/theme`), Data Responden, serta Halaman Publik Responden (`/f/[slug]` & `/f/[slug]/success`).
   - **`setting`**: Ringkasan Pengaturan, Aktivasi Modul & Mode Entry, Manajemen Akun Admin & RBAC (`/setting/admins`), Desainer Template Dokumen (`/setting/template-designer`), Penomoran & Reset Sequence (`/setting/sequences`), Audit Log & Auto-Delete Terjadwal (`/setting/audit`), serta Notifikasi Gmail & Webhook Google Apps Script (`/setting/notifications`).
2. **Pemisahan Lapisan Produk (`src/core/`) vs Developer (`src/modules/`):**
   - `src/core/branding/`: favicon, logo, dan metadata produk.
   - `src/core/theme/theme.js`: sumber kebenaran tunggal warna Light Mode (default) dan Dark Mode.
   - `src/core/modules/manifest.js` & `registry.js`: kontrak standar modul dan sakelar aktivasi (`enabled: true | false`).
3. **Konvensi JavaScript ES6 Murni:**
   - `.js` untuk seluruh berkas logika, validasi Zod, Server Actions, hooks, database, dan security.
   - `.jsx` khusus untuk komponen UI, layout, dan halaman App Router.
   - Tidak menggunakan TypeScript (`.ts`/`.tsx`).
4. **Proteksi Rute di `src/proxy.js` (Next.js 16):**
   Mengikuti konvensi resmi Next.js 16 `proxy.js` (pengganti `middleware.js`), `src/proxy.js` mengekspor `export function proxy(request)` untuk memeriksa status aktif modul di `src/core/modules/registry.js`, menyuntikkan header keamanan (termasuk CSP `blob:` untuk pratinjau PDF lokal), dan memvalidasi sesi cookie HttpOnly. Pengecekan RBAC mendalam per halaman tetap didelegasikan ke `page.jsx` dan setiap Server Action.

## 3. Konsekuensi
- Deployment tunggal sederhana di Vercel Serverless dengan transaksi SQL atomik lintas `form`, `finance`, dan `accounting` (termasuk penghapusan berantai pada [ADR-003](./adr-003-hard-delete-audited.md)).
- Risiko *orphan route* hilang karena navigasi sidebar, matriks RBAC admin, dan `src/proxy.js` membaca katalog `manifest.js` dan `registry.js` yang sama.
