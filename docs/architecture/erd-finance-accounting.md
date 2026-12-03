# ERD & Skema Basis Data: Core RBAC, Form, Finance, Accounting, Sequence, Audit & Webhook GAS

Dokumen ini menjadi acuan migrasi SQL berurutan pada `src/supabase/migrations/` (`001` hingga `013`), skrip seed mandiri `src/supabase/seeds/coa_standard.sql`, serta sinkronisasi model lokal WatermelonDB pada `src/watermelon/models/`.

## 1. Diagram Relasi Entitas (Mermaid ERD)

```mermaid
erDiagram
    admins ||--o{ admin_module_permissions : has
    admins ||--o{ admin_page_acl : has
    admins ||--o{ audit_logs : triggers
    admins ||--o{ deleted_records : records

    coa_accounts ||--o{ payment_methods : linked_coa
    coa_accounts ||--o{ dynamic_forms : default_income_and_discount_coa
    coa_accounts ||--o{ form_submissions : payment_method_coa
    coa_accounts ||--o{ journal_lines : posted_to

    payment_methods ||--o{ form_submissions : paid_via
    payment_methods ||--o{ finance_transactions : settled_via

    dynamic_forms ||--o{ form_fields : contains
    dynamic_forms ||--o{ form_submissions : receives

    form_submissions ||--o| finance_transactions : verified_into
    finance_transactions ||--o| journal_entries : auto_posts
    journal_entries ||--|{ journal_lines : consists_of
    journal_entries ||--o{ correcting_entries : corrected_by
    adjusting_entries ||--|{ adjusting_lines : consists_of
    adjusting_entries ||--o{ correcting_entries : corrected_by
    correcting_entries ||--|{ correcting_lines : consists_of

    print_templates ||--o{ finance_transactions : formats
```

## 2. Ringkasan Tabel & RPC per Migrasi

### `001_core_rbac_tables.sql`
- **`admins`**: `id (UUID PK, ref auth.users ON DELETE CASCADE)`, `username`, `full_name`, `email`, `is_superadmin`, `is_active`, `created_at`.
- **`admin_module_permissions`** & **`admin_page_acl`**: Matriks hak akses granular (`can_read`, `can_write`, `can_approve`) per rute modul.
- **`audit_logs`**: Rekam jejak aktivitas mutasi & keamanan (`id BIGINT`, `actor_id`, `module_id`, `action_name`, `target_table`, `target_id`, `payload_diff JSONB`, `ip_hash`, `created_at`).
- **`rate_limit_buckets`** + RPC **`check_rate_limit`**: Stateless sliding-window rate limiter di PostgreSQL.

### `002_finance_accounting.sql` (+ Seed Mandiri `src/supabase/seeds/coa_standard.sql`)
- **`coa_accounts`**: Bagan Akun (`code UNIQUE`, `name`, `account_type`, `normal_balance`, `is_payment_method`, `is_active`, `sort_order`). Seed standar 11 akun dipisahkan ke `src/supabase/seeds/coa_standard.sql`.
- **`accounting_settings`**: Konfigurasi mode jurnal (`double` | `triple` | `fourple`) dan `auto_post_from_finance`.
- **`finance_transactions`**: Transaksi arus kas dengan sequence `TRX`, `KWT`, `INV`, dan `idempotency_key`.
- **`journal_entries`** & **`journal_lines`**: Jurnal Umum tervalidasi keseimbangan `SUM(debit) = SUM(credit)`.

### `003_forms_templates.sql` & `008_form_members_field.sql`
- **`dynamic_forms`**: Formulir pembayaran publik (`short_id`, `custom_slug`, `unit_amount`, `max_qty`, `revenue_coa_id`, `allowed_payment_coa_ids`).
- **`form_fields`**: Field pertanyaan dinamis termasuk tipe `'members'` (repeater daftar anggota) dengan kolom `config_json JSONB` (`min_members`, `max_members`, `sub_fields`).
- **`form_submissions`**: Data responden publik & bukti bayar (`answers_json JSONB`, `status pending|valid|rejected`) + RPC atomik **`verify_submission_atomic`**.
- **`print_templates`**: Tata letak kanvas Kwitansi & Invoice (`layout_json` mencakup koordinat X/Y, `fontFamily`, `bold`, `italic`, `underline`, `align`, warna, dan QR).

### `004_strict_rls_policies.sql` & `005_materialized_views.sql`
- Kebijakan RLS Default-Deny di seluruh tabel beserta helper `is_active_admin()` dan `has_page_access()`.
- Materialized Views **`mv_finance_dashboard`**, **`mv_accounting_summary`**, **`mv_form_analytics`**, dan RPC **`refresh_dashboard_mv_concurrently`**.

### `006_journal_separation.sql` & `007_template_background.sql`
- **`accounting_periods`**, **`adjusting_entries` / `adjusting_lines`** (`AJE`), **`correcting_entries` / `correcting_lines`** (`COR`), dan view konsolidasi **`v_posted_journal_lines`**.
- Kolom latar gambar `print_templates` (`bg_color`, `text_color`, `bg_fit`, `bg_rotation`, `bg_scale`, `bg_data_webp`) & bucket `template-backgrounds`.

### `009_hard_delete_and_tombstones.sql`
- **`deleted_records`**: Tabel tombstone (`table_name`, `record_id`, `deleted_by`, `deleted_at`) untuk sinkronisasi penghapusan ke WatermelonDB klien.
- RPC `SECURITY DEFINER`: **`preview_delete_impact`**, **`delete_finance_transaction`**, **`delete_journal_entry`**, dan **`delete_form_submission`** (menggunakan GUC lokal `app.allow_hard_delete = 'on'`).

### `010_sequence_counters.sql`
- **`sequence_configs`**: Konfigurasi prefix kustom & panjang digit (`pad_length`) untuk 8 sequence sistem (`TRX`, `KWT`, `INV`, `JRN`, `AJE`, `COR`, `REG`, `COA`).
- RPC `SECURITY DEFINER`: **`get_sequence_status`**, **`reset_sequence_counter`** (mengatur urutan berikutnya secara spesifik misal ke `3`), dan **`reset_all_sequences`**.

### `011_template_opacity_and_audit_purge.sql`
- Ekstensi **`print_templates`**: `bg_opacity SMALLINT (0..100)` dan `bg_overlay_dim SMALLINT (0..85)`.
- **`audit_retention_settings`**: Jadwal Auto-Delete Audit Log (`daily_12`, `weekly`, `custom_days`, `retention_days`, `purge_hour_wib`).
- RPC `SECURITY DEFINER`: **`purge_audit_logs`** (mendukung hapus baris terpilih, berdasar umur, atau format penuh sambil menyisipkan 1 baris ringkas `AUDIT_LOGS_PURGED`).

### `012_notification_settings.sql`
- **`notification_settings`**: Daftar alamat Gmail Admin, filter formulir pemicu, template subjek & pesan, dan cakupan periode rekapan (`weekly`, `monthly`, `custom_days`).
- **`notification_logs`**: Riwayat pengiriman webhook ke Google Apps Script (`Notify.gs` & `Recap.gs`).

### `013_payment_methods_and_form_enhancements.sql`
- **`payment_methods`**: Master metode pembayaran (`bank_transfer`, `ewallet`, `qris`, `cash`) dengan nomor rekening/HP, atas nama, `qris_image_path`, dan relasi wajib ke `coa_accounts(id)`.
- **`form_public_theme_settings`**: Tabel singleton (`id = 1`) untuk pengaturan warna, gradasi + sudut derajat, gambar latar WebP (`bg_image_path`), elemen blob, dan pola garis/kotak-kotak yang berlaku seragam di seluruh halaman publik `/f/[slug]`.
- Ekstensi **`dynamic_forms`** & **`form_fields`**: Gambar header hasil crop (`header_image_path`), kontrol `enable_qty`, `require_payment_proof`, konfigurasi diskon (`discount_type`, `discount_value`, `discount_mode`, `discount_coa_id`), deskripsi per field, serta tipe pertanyaan baru (`radio`, `checkbox`, `linear_scale`, `date`, `section`).
- Pembaruan RPC **`verify_submission_atomic`** (mendukung posting jurnal akun potongan/diskon otomatis) serta RPC **`delete_dynamic_form`** & **`preview_delete_impact`** untuk hapus permanen formulir secara berantai.
