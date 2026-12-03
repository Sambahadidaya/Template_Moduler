# ADR-002: Kebijakan Zero `NEXT_PUBLIC_` & Server Actions Utama

- **Status:** Accepted (Updated with ADR-004 External Webhook Exception)
- **Repository:** `webmoduler1`
- **Lingkup:** Keamanan Environment Variables & Lapisan Transport Daring

## 1. Konteks
Pada banyak proyek Next.js, kredensial klien seperti `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY` dibundel ke dalam JavaScript browser, serta berbagai endpoint REST API internal dibuka secara luas. Pendekatan tersebut memperbesar permukaan serangan.

## 2. Keputusan Arsitektur
1. **Zero `NEXT_PUBLIC_` Environment Variables:**
   - Seluruh variabel lingkungan pada `.env.local` dan Vercel Environment Variables **dilarang** memakai prefix `NEXT_PUBLIC_`.
   - Daftar variabel server-only yang divalidasi `src/config/env.server.js`:
     - Inti & Keamanan: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ENCRYPTION_MASTER_KEY`, `APP_SIGNING_SECRET`, `APP_BASE_URL`.
     - Integrasi Webhook Google Apps Script (opsional): `GAS_NOTIFY_WEBHOOK_URL`, `GAS_RECAP_WEBHOOK_URL`, `GAS_SHARED_SECRET`, `RECAP_ENDPOINT_SECRET`.
2. **100% Next.js Server Actions untuk Komunikasi Internal:**
   - Seluruh operasi daring dari UI (autentikasi, CRUD transaksi, hapus berantai, reset sequence, kelola audit log, verifikasi pembayaran, sinkronisasi WatermelonDB `pullChanges`/`pushChanges`, refresh Materialized View, upload bukti bayar, ekspor multi-tabel Excel/PDF, dan rendering PDF template) berjalan eksklusif melalui Server Actions (`'use server'`).
   - Satu-satunya endpoint `src/app/api/webhooks/gas-recap/route.js` dikhususkan untuk integrasi eksternal Google Apps Script yang wajib diverifikasi dengan tanda tangan kriptografi HMAC-SHA256 (lihat [ADR-004](./adr-004-gas-external-webhooks.md)).
3. **Nol Data Dummy di Kode Aplikasi:**
   - Seluruh layanan membaca 100% data riil dari Supabase Cloud / WatermelonDB tanpa fallback data dummy palsu. Data referensi awal Bagan Akun (COA) disediakan terpisah melalui `src/supabase/seeds/coa_standard.sql`.

## 3. Konsekuensi & Mitigasi
- Nol URL infrastruktur dan nol kunci API yang bocor ke bundle JavaScript browser.
- Setiap mutasi melewati jalur seragam: Validasi Zod -> Rate Limiter -> RBAC Guard -> Eksekusi SQL/RPC -> Audit Log.
