# Runbook: Deployment Default di Vercel Serverless (`webmoduler1`)

Panduan ini mengatur konfigurasi, variabel lingkungan server-only, migrasi SQL, dan optimasi keamanan untuk men-deploy `webmoduler1` ke **Vercel Serverless**.

## 1. Konfigurasi `vercel.json`
Tempatkan di root proyek untuk memilih region terdekat dengan pengguna Indonesia & database Supabase (`sin1` — Singapura) serta memberi waktu eksekusi cukup bagi generator PDF & ekspor multi-tabel:

```json
{
  "regions": ["sin1"],
  "functions": {
    "src/app/**": {
      "maxDuration": 30
    }
  }
}
```

## 2. Daftar Environment Variables di Vercel (Zero `NEXT_PUBLIC_`)
Masukkan variabel berikut pada **Vercel Project Settings -> Environment Variables** (Production & Preview). Pastikan **tidak ada satu pun** yang diawali `NEXT_PUBLIC_`:

| Variabel | Wajib? | Deskripsi |
| :--- | :---: | :--- |
| `SUPABASE_URL` | Ya | URL proyek Supabase PostgreSQL |
| `SUPABASE_ANON_KEY` | Ya | Anon key untuk sesi user via `@supabase/ssr` |
| `SUPABASE_SERVICE_ROLE_KEY` | Ya | Khusus operasi admin, audit log, dan RPC `SECURITY DEFINER` di server |
| `ENCRYPTION_MASTER_KEY` | Ya | Kunci minimal 32 karakter / 64 hex untuk AES-256-GCM |
| `APP_SIGNING_SECRET` | Ya | Kunci HMAC minimal 32 karakter untuk segel QR Kwitansi & Invoice |
| `APP_BASE_URL` | Ya | Domain produksi HTTPS (`https://...`) |
| `GAS_NOTIFY_WEBHOOK_URL` | Opsional | URL Web App `Notify.gs` untuk notifikasi Gmail realtime & Google Sheets |
| `GAS_RECAP_WEBHOOK_URL` | Opsional | URL Web App ke-2 `Recap.gs` untuk push manual rekapan |
| `GAS_SHARED_SECRET` | Opsional | Kunci HMAC bersama untuk request App -> Google Apps Script |
| `RECAP_ENDPOINT_SECRET` | Opsional | Kunci HMAC bersama untuk memverifikasi trigger `Recap.gs` -> `/api/webhooks/gas-recap` |

## 3. Urutan Eksekusi SQL di Supabase Cloud
Jalankan seluruh file berikut secara berurutan pada **Supabase SQL Editor**:
1. `src/supabase/migrations/001_core_rbac_tables.sql`
2. `src/supabase/migrations/002_finance_accounting.sql`
3. `src/supabase/migrations/003_forms_templates.sql`
4. `src/supabase/migrations/004_strict_rls_policies.sql`
5. `src/supabase/migrations/005_materialized_views.sql`
6. `src/supabase/migrations/006_journal_separation.sql`
7. `src/supabase/migrations/007_template_background.sql`
8. `src/supabase/migrations/008_form_members_field.sql`
9. `src/supabase/migrations/009_hard_delete_and_tombstones.sql`
10. `src/supabase/migrations/010_sequence_counters.sql`
11. `src/supabase/migrations/011_template_opacity_and_audit_purge.sql`
12. `src/supabase/migrations/012_notification_settings.sql`
13. `src/supabase/migrations/013_payment_methods_and_form_enhancements.sql` (Master Metode Pembayaran, Diskon & Jurnal Diskon, Tipe Pertanyaan Baru, Latar Formulir Publik, Bukti Opsional & Hapus Formulir Berantai)
14. `src/supabase/migrations/014_form_types_and_designer_migration.sql` (Jenis Formulir Pembayaran/Biasa & Migrasi Desainer KWT-INV ke Modul Finance)
15. `src/supabase/migrations/015_admin_role_name_and_granular_rbac.sql` (Nama Role Admin Dinamis & Granular RBAC `can_edit`/`can_delete`)
16. `src/supabase/migrations/016_qrcode_module.sql` (Modul QR Code: tabel `qr_codes` dengan `SMALLINT`, multi-template `qr_design_templates`, RLS & `mv_qrcode_dashboard`)
17. `src/supabase/migrations/017_ai_assistant_module.sql` (Modul AI Assistant: `ai_settings`, `ai_providers`, `ai_api_keys` AES-256-GCM, `ai_faq_entries`, `ai_chat_sessions/messages`, `ai_usage_logs`, `ai_mcp_tokens` SHA-256, Strict RLS & `mv_ai_dashboard`)
18. *(Disarankan untuk inisialisasi awal)*: `src/supabase/seeds/coa_standard.sql` untuk mengisi Bagan Akun (COA) standar (termasuk akun E-Wallet & Potongan/Diskon Pendapatan) serta seed awal Metode Pembayaran.

## 4. Checklist Pre-Deploy & Post-Deploy
- [ ] Jalankan `npm run lint` dan `npm run build` tanpa error.
- [ ] Pastikan `serverExternalPackages` di `next.config.mjs` memuat `sharp`, `puppeteer-core`, `@sparticuz/chromium-min`, `canvas`, dan `exceljs`, serta `bodySizeLimit: '4mb'` aktif.
- [ ] Verifikasi di DevTools bahwa tidak ada kredensial Supabase atau webhook URL yang tampil di bundle klien.
- [ ] Ikuti [docs/runbooks/gas-gmail-setup.md](./gas-gmail-setup.md) bila mengaktifkan notifikasi Gmail & Keep-Alive Google Apps Script.
- [ ] Ikuti [docs/runbooks/github-multi-business-guide.md](./github-multi-business-guide.md) untuk mengelola cabang Git `upstream` (template) dan `origin` (repo tiap bisnis).
