# Matriks Kebijakan Row Level Security (RLS) Supabase

Seluruh tabel pada `src/supabase/migrations/` (`001` sampai `017`) **WAJIB** mengaktifkan `ALTER TABLE <nama_tabel> ENABLE ROW LEVEL SECURITY;` dan menerapkan prinsip **Default Deny**.

## 1. Fungsi Helper RBAC di PostgreSQL
Fungsi `is_active_admin()` dan `has_page_access(p_module, p_page, p_action)` pada `004_strict_rls_policies.sql` memeriksa `auth.uid()` terhadap tabel `admins` dan `admin_page_acl` (Superadmin otomatis lolos).

## 2. Matriks Policy per Tabel

| Tabel / View | `anon` (Publik) | `authenticated` (Admin Terverifikasi ACL) | `service_role` | Catatan Keamanan |
| :--- | :--- | :--- | :--- | :--- |
| `admins` | Deny | `SELECT` profil sendiri; kelola/hapus hanya ACL `/setting/admins` (tidak bisa hapus diri sendiri atau Superadmin terakhir) | Full | Sinkron dengan `auth.users` via `admin-rbac.action.js`. |
| `admin_module_permissions` & `admin_page_acl` | Deny | `SELECT` milik sendiri; CRUD hanya ACL `/setting/admins` | Full | Penentu izin per halaman modul. |
| `audit_logs` | Deny | `SELECT` (ACL `/setting` atau `/setting/audit`); `INSERT` via `audit-logger.js`; **NO DIRECT UPDATE/DELETE** | Controlled RPC | Pembersihan/format hanya lewat RPC `purge_audit_logs` (`app.allow_audit_purge='on'`) yang selalu menyisakan 1 catatan `AUDIT_LOGS_PURGED`. |
| `audit_retention_settings` | Deny | `SELECT`/`WRITE` sesuai ACL `/setting/audit` | Full | Menyimpan jadwal auto-delete harian jam 12:00 / mingguan / custom. |
| `dynamic_forms` & `form_fields` | `SELECT` hanya jika `is_published = true` | CRUD sesuai ACL `/form` | Controlled RPC | Termasuk hapus permanen berantai via RPC `delete_dynamic_form`. |
| `form_public_theme_settings` | `SELECT` tema global aktif | `SELECT` admin aktif; CRUD sesuai ACL `/form/theme` atau `/form` | Full | Mengatur tampilan latar global untuk seluruh rute `/f/[slug]`. |
| `form_submissions` | `INSERT` hanya jika `status = 'pending'` & form aktif; **NO SELECT/UPDATE/DELETE** | `SELECT` (ACL `/form` & `/finance/pending`); `UPDATE status` via RPC `verify_submission_atomic` | Controlled RPC | Bukti bayar diakses lewat Signed URL terautentikasi; hard-delete via RPC `delete_form_submission`. |
| `payment_methods` | `SELECT` hanya jika `is_active = true` | `SELECT` admin aktif; CRUD sesuai ACL `/accounting/payment-methods` | Full | Menghubungkan rekening bank, E-Wallet, QRIS, dan kas tunai ke akun COA. |
| `coa_accounts` | `SELECT` metode pembayaran aktif | CRUD sesuai ACL `/accounting/coa` | Full | Seed standar dikelola langsung via `coa_standard.sql`. |
| `finance_transactions` | Deny | `SELECT`/`INSERT`/`UPDATE` sesuai ACL `/finance`; **NO DIRECT DELETE** | Controlled RPC | Hard-delete berantai hanya melalui RPC `delete_finance_transaction` + audit log. |
| `journal_entries`, `adjusting_entries`, `correcting_entries` (+ `*_lines`) | Deny | `SELECT`/`INSERT` sesuai ACL halaman jurnal masing-masing; **NO DIRECT UPDATE/DELETE** | Controlled RPC | Hard-delete berantai hanya melalui RPC `delete_journal_entry` + audit log. |
| `deleted_records` | Deny | `SELECT` untuk admin aktif (`is_active_admin()`) | Full | Tombstone untuk menghapus data yatim pada sinkronisasi WatermelonDB klien. |
| `sequence_configs` | Deny | `SELECT` sesuai ACL `/setting/sequences` | Controlled RPC | Reset & custom sequence dieksekusi lewat RPC `reset_sequence_counter` / `reset_all_sequences`. |
| `print_templates` | Deny | `SELECT` (ACL `/finance/documents`); CRUD hanya ACL `/setting/template-designer` | Full | Termasuk `bg_opacity`, `bg_overlay_dim`, dan properti font. |
| `notification_settings` & `notification_logs` | Deny | `SELECT`/`WRITE` sesuai ACL `/setting/notifications` | Full | Konfigurasi email Gmail Admin & log pengiriman webhook GAS. |
| `qr_codes` | Deny | CRUD untuk admin aktif (`is_active_admin()`) + penegakan granular ACL (`read`/`write`/`delete`) di Page & Server Action `/qrcode/create` | Full | Hanya menyimpan metadata teks (`qr_code_no` bertipe `SMALLINT`/INT2, `qr_name`, `qr_content`) tanpa file gambar QR; hapus permanen tercatat di `audit_logs`. |
| `qr_design_templates` | Deny | CRUD untuk admin aktif (`is_active_admin()`) + penegakan granular ACL (`read`/`write`/`edit`/`delete`) di `/qrcode/design`; `SELECT` dipakai juga di `/finance/design-kwt-inv` | Full | Menyimpan multi-template desain QR (logo tengah di-hardening via `file-type` + `sharp` ke WebP murni). |
| `ai_settings`, `ai_providers`, `ai_api_keys`, `ai_faq_entries` | Deny | CRUD untuk admin aktif (`is_active_admin()`) + penegakan granular ACL `/ai/config` | Full | `ai_api_keys.encrypted_api_key` dienkripsi AES-256-GCM at-rest dan tidak pernah diekspos ke klien. |
| `ai_chat_sessions` & `ai_chat_messages` | Deny | Hanya milik sendiri (`admin_id = auth.uid()`) atau Superadmin (`is_superadmin()`) | Full | Memastikan percakapan chat antar admin tetap privat. |
| `ai_usage_logs` | Deny | `SELECT` & pembersihan retensi sesuai ACL `/ai/history` | Full | Mencatat telemetri lengkap (tokens, latency, processing_ms, status, security_flags). |
| `ai_mcp_tokens` | Deny | Hanya milik sendiri (`admin_id = auth.uid()`) atau Superadmin (`is_superadmin()`) | Full | Hanya menyimpan `token_hash` (SHA-256); token plaintext tampil 1x saat pembuatan. |
| `mv_*` & `mv_refresh_log` | Deny | `SELECT` sesuai ACL modul (termasuk `mv_qrcode_dashboard` & `mv_ai_dashboard`); `REFRESH` via RPC `refresh_dashboard_mv_concurrently` + cooldown | Full | Mencegah DoS refresh Materialized View. |
