# WebModuler1 — Sistem Keuangan, Akuntansi Multi-Entry & Formulir Dinamis

Aplikasi **Modular Monolith** berbasis **Next.js 16 (JavaScript ES6)**, **Offline-First** (WatermelonDB + Supabase Cloud), **Desktop-First Responsive**, siap di-deploy ke **Vercel Serverless**, dirancang sebagai **Master Template Multi-Bisnis**, serta dapat diinstal sebagai **PWA** maupun **Android APK (Capacitor)**.

## Fitur Utama
1. **Modul Formulir Publik (`form`):**
   - **Form Builder ala Google Forms:** Sticky bar publikasi + judul + custom slug, kartu pertanyaan dinamis (`text`, `textarea`, `radio` pilihan ganda, `checkbox`, `select`, `linear_scale`, `date`, `number`, `email`, `members` repeater), pemisah halaman **`section`**, naik/turun posisi, duplikat, hapus, dan menu titik tiga untuk deskripsi opsional.
   - **Banner Header Crop & Halaman Tema Publik Global (`/form/theme`):** Upload & crop rasio gambar header di tiap formulir, halaman khusus **`/form/theme`** untuk mengatur latar seluruh formulir publik `/f/[slug]` (warna solid, gradasi + sudut derajat, gambar latar WebP, elemen blob, pola garis/kotak-kotak), serta tombol **Light / Dark Mode** bagi responden.
   - **Pengaturan Fleksibel & Siklus Hidup Form:** Opsi aktif/nonaktif input Qty, wajib/opsional upload bukti transfer, pengaturan diskon (persentase/nominal, mode akuntansi riil vs marketing), fitur **Nonaktifkan Formulir** (menutup akses publik) maupun **Hapus Permanen Berantai**.
   - **Analitik Grafik Responden (`/form/responses/[id]`):** Filter per formulir di `/form/responses/all` serta 2 mode tampilan responden spesifik: Tabel Responden dan Dashboard Grafik/Rekap per pertanyaan.
2. **Modul Keuangan (`finance`):**
   - Pencatatan arus kas manual & antrean verifikasi bukti pembayaran atomik (`pending -> valid`).
   - **Pratinjau Bukti Transfer & Lampiran Ekspor:** Lihat bukti bayar langsung di `/form/responses/*`, `/finance/pending`, `/finance/transactions`, `/finance/documents`, maupun `/accounting/journal`, serta kolom & halaman tautan lampiran otomatis pada cetak **PDF & Excel**.
   - Pusat cetak Kwitansi & Invoice bersegel QR HMAC-SHA256 dengan pratinjau PDF `Blob` tanpa blokir CSP.
3. **Modul Akuntansi (`accounting`):**
   - **Master Metode Pembayaran (`/accounting/payment-methods`):** Atur rekening bank (mis. SeaBank, BCA — bisa disalin responden), nomor E-Wallet (DANA, OVO), upload kode **QRIS** (bisa diunduh responden), atau **Tunai / Cash** yang tetap terhubung ke Bagan Akun (COA).
   - **Multi-Entry & Jurnal Diskon Otomatis:** Mendukung mode **Double-Entry**, **Triple-Entry**, dan **Fourple-Entry**, pemisahan Jurnal Umum, Penyesuaian, dan Koreksi, serta pencatatan otomatis akun Potongan/Diskon saat verifikasi pembayaran berdiskon.
   - **Cetak PDF & Excel Multi-Tabel** yang menyesuaikan struktur halaman layar serta cetak terpisah per Laporan Keuangan (Laba Rugi, Posisi Keuangan, Arus Kas).
4. **Modul QR Code Studio (`qrcode`):**
   - **Dashboard QR Code (`/qrcode`):** Analitik pembuatan QR bulanan berbasis Materialized View (`mv_qrcode_dashboard`), komposisi konten Link/URL vs Teks, dan ringkasan QR terbaru.
   - **Buat & Riwayat QR Code (`/qrcode/create`):** Pop-up form pembuatan QR (No bertipe `SMALLINT`/`INT2`, Nama QR, Isi QR bebas/URL) dengan live preview & penyimpanan data ringan tanpa menyimpan file gambar QR; tabel riwayat lengkap dengan pratinjau real-time, unduh multi-format (`PNG` default, `SVG`, `JPEG`, `JPG` via dropdown `<ul><li>`), dan hapus ter-audit.
   - **Desain Multi-Template QR Code (`/qrcode/design`):** Kelola lebih dari 1 template gaya QR (warna code/mata/background/transparan, style modul kotak/titik/membulat/bintang/diamond/classy, crop logo tengah dengan upload hardening WebP, kepadatan ECC, bentuk kotak/bulat/custom radius border, serta teks statis/dinamis dengan tipografi lengkap). Seluruh template gaya QR ini juga dapat langsung dipilih pada elemen QR di **`/finance/design-kwt-inv`** dan hasil cetak PDF Kwitansi/Invoice.
5. **Penghapusan Berantai Ter-Audit:**
   - Hapus Formulir, Responden, Transaksi Finance, Jurnal Akuntansi, atau Data QR Code dilengkapi pop-up peringatan rincian terdampak dan rekaman snapshot di Audit Log.
6. **Modul Pengaturan & Keamanan (`setting`):**
   - **Manajemen Akun Admin & RBAC (`/setting/admins`)**, **Status Modul & Mode Akuntansi (`/setting/modules`)**, **Penomoran & Reset Sequence (`/setting/sequences`)**, **Audit Log & Retensi (`/setting/audit`)**, serta **Notifikasi Gmail & Rekapan Google Apps Script (`/setting/notifications`)**.

## Dokumentasi Penting
- **Pola Halaman Modul (`modules/*/pages/`) & Thin Wrapper `src/app/`:** [docs/architecture/module-pages-pattern.md](./docs/architecture/module-pages-pattern.md)
- **Panduan Pemakaian GitHub Multi-Bisnis (`upstream` Template & `origin` Bisnis):** [docs/runbooks/github-multi-business-guide.md](./docs/runbooks/github-multi-business-guide.md)
- Isolasi Multi-Repo & `.gitattributes`: [docs/runbooks/multi-repo-upstream-sync.md](./docs/runbooks/multi-repo-upstream-sync.md)
- Arsitektur & ERD (`001`–`016`): `docs/architecture/` (`adr-001` s/d `adr-004`, `module-pages-pattern.md`, `erd-finance-accounting.md`)
- Keamanan & Matriks RLS: `docs/security/` (`threat-model.md`, `rls-policy-matrix.md`)
- Panduan Setup Gmail & Google Apps Script: [docs/runbooks/gas-gmail-setup.md](./docs/runbooks/gas-gmail-setup.md)
- Panduan Deploy Vercel & Urutan SQL (`001`–`016` + `coa_standard.sql`): [docs/runbooks/vercel-serverless-deploy.md](./docs/runbooks/vercel-serverless-deploy.md)
