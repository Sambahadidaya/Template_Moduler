# Architecture Blueprint: `webmoduler1` (Next.js 16 Modular Monolith)

> **Metadata Sistem (AI-Readable Context)**
> - **Repository Name:** `webmoduler1` (Upstream Core Template — siap di-clone ke repo produksi terpisah)
> - **Architecture Pattern:** Modular Monolith (Product Layer `src/core/` terpisah dari Developer Modules `src/modules/`)
> - **Framework & Language:** Next.js 16 App Router, JavaScript ES6 Murni (`.js` untuk logika, `.jsx` untuk UI; **tanpa TypeScript**)
> - **Default Deployment:** Vercel Serverless (`vercel.json` + `serverExternalPackages`)
> - **Data Architecture:** Offline-First (`@nozbe/watermelondb`) + Cloud (`@supabase/supabase-js` & `@supabase/ssr`) + Dashboard PostgreSQL Materialized View
> - **Distribution:** Web PWA (`@serwist/next`) + Android APK via Android Studio (`@capacitor/*`)
> - **Online Transport:** 100% Next.js Server Actions (`'use server'`), **Zero REST API** (`src/app/api/` dilarang selama tanpa pihak ketiga)
> - **Environment Policy:** **Zero `NEXT_PUBLIC_`** (100% server-only environment variables)
> - **UI/UX:** Desktop-First Responsive, Light Mode (default) & Dark Mode terpusat di `src/core/theme/theme.js`, Tailwind CSS v4, GSAP, `lucide-react` (UI), Font Awesome (sosmed)

---

## 01. Visi Arsitektur, Pemisahan Core vs Product & Strategi Multi-Repo

1. **Modular Monolith Terisolasi:** Empat modul bisnis awal (`finance`, `accounting`, `form`, `setting`) memiliki `manifest.js`, `pages/`, layanan, skema Zod, hook, komponen, dan view masing-masing sehingga dapat diaktifkan, dinonaktifkan, atau dilepas rutenya dari `src/app/` tanpa merusak modul lain.
2. **Pemisahan Product (`src/core/`) vs Developer:** Seluruh identitas produk (favicon, logo, tema warna `theme.js`, dan daftar modul aktif `registry.js`) dipusatkan di `src/core/`.
3. **Strategi Multi-Repo (Clone ke Repository Terpisah):**
   - `webmoduler1` berfungsi sebagai repository induk (*template/core*).
   - Untuk proyek produksi baru, clone `webmoduler1` lalu ubah remote `origin` ke repository terpisah agar pembaruan di `webmoduler1` tidak memengaruhi proyek yang sudah *production*.
   - Gunakan `.gitattributes` (`src/core/** merge=ours`) bila suatu saat ingin menarik patch keamanan dari `upstream` secara selektif tanpa menimpa konfigurasi produk.
4. **Konvensi File ES6:**
   - `.js`: logika bisnis, konfigurasi, skema Zod, Server Actions, hooks, model WatermelonDB, utilitas keamanan.
   - `.jsx`: komponen React, layout, dan halaman App Router.

---

## 02. Struktur Folder Lengkap (`webmoduler1` — 97 Folder, 202 File)

### 2.1 Root Proyek, Vercel Serverless, Multi-Repo & Android Studio

```text
webmoduler1/
├── android/                     # Proyek Android Studio (cap add android)
│   ├── app/src/main/
│   │   ├── AndroidManifest.xml  # Izin internet, network & file APK
│   │   └── assets/capacitor.config.json
│   └── build.gradle             # Konfigurasi signing release APK/AAB
├── docs/                        # Dokumentasi arsitektur, Apps Script & runbook
│   ├── appscript/
│   │   ├── Notify.gs            # Webhook 1 GAS: Notif Gmail realtime & Google Sheets
│   │   └── Recap.gs             # Webhook 2 GAS: Keep-Alive, Audit Check & Rekap Gmail
│   ├── architecture/
│   │   ├── adr-001-modular-monolith.md
│   │   ├── adr-002-zero-next-public.md
│   │   ├── adr-003-hard-delete-audited.md
│   │   ├── adr-004-gas-external-webhooks.md
│   │   ├── module-pages-pattern.md
│   │   └── erd-finance-accounting.md
│   ├── security/
│   │   ├── threat-model.md      # Threat model OWASP, HMAC & mitigasi RLS
│   │   └── rls-policy-matrix.md
│   └── runbooks/
│       ├── pwa-serwist-guide.md
│       ├── android-apk-build.md # Build APK via Android Studio
│       ├── vercel-serverless-deploy.md # Deploy & urutan SQL 001-013 Vercel
│       ├── multi-repo-upstream-sync.md # Clone ke repo produk terpisah
│       ├── github-multi-business-guide.md # Panduan 2 remote Git (template upstream & bisnis origin)
│       └── gas-gmail-setup.md   # Setup Google Sheets & Apps Script multi-webhook
├── public/                      # Aset statis publik
│   ├── icons/                   # Ikon PWA (192x192, 512x512, maskable)
│   ├── sw.js                    # Service Worker hasil @serwist/next
│   └── robots.txt
├── src/                         # Kode sumber ES6 (.js logika, .jsx UI)
│   └── proxy.js                 # Next.js 16 Proxy (pengganti middleware)
├── .env.example                 # Template env SERVER-ONLY (no NEXT_PUBLIC)
├── .env.local                   # Rahasia lokal (.gitignore)
├── .gitattributes               # Aturan merge=ours untuk isolasi core/
├── capacitor.config.json        # Config Capacitor (appId, server.url)
├── jsconfig.json                # Path alias (@core/*, @modules/*, dll.)
├── next.config.mjs              # withSerwistInit + serverExternalPackages
├── postcss.config.mjs           # Plugin @tailwindcss/postcss (v4)
├── vercel.json                  # Config fungsi serverless & region Vercel
└── package.json                 # Dependensi & skrip dev/build/cap:sync
```

### 2.2 Lapisan Produk (`src/core/`)

```text
src/core/
├── branding/
│   ├── brand.config.js          # Nama app, deskripsi, favicon, SEO
│   ├── favicon.ico              # Ikon utama tab browser
│   └── logo-assets.js           # Mapping logo light/dark & watermark
├── modules/
│   ├── manifest.js              # Kontrak standar manifest tiap modul
│   ├── registry.js              # Daftar modul aktif/nonaktif + guard
│   ├── module-loader.js         # Helper baca manifest untuk UI & proxy
│   └── navigation.js            # Generator sidebar dinamis (registry+RBAC)
└── theme/
    ├── theme.js                 # Sumber tunggal warna Light & Dark mode
    ├── theme-vars.js            # Konverter theme.js ke CSS Variables
    ├── theme.module.css         # CSS Module variabel & transisi tema
    └── ThemeProvider.jsx        # Wrapper next-themes (default: light)
```

### 2.3 Next.js 16 App Router (`src/app/`) — Thin Route Wrapper + Server Actions + 1 Webhook GAS

```text
src/app/
├── globals.css                  # @import "tailwindcss" + @theme vars
├── layout.jsx                   # Root Server Layout (props brand/theme)
├── manifest.js                  # Dynamic Web App Manifest untuk PWA
├── sw.js                        # Sumber Service Worker (@serwist/next)
├── not-found.jsx                # Halaman 404 global
├── error.jsx                    # Error boundary global
├── api/
│   └── webhooks/
│       └── gas-recap/route.js   # Endpoint eksternal HMAC khusus Recap.gs (ADR-004)
├── offline/
│   └── page.jsx                 # Fallback jika route belum ter-cache
├── (auth)/
│   ├── layout.jsx               # Layout autentikasi minimalis
│   └── login/page.jsx           # Halaman masuk admin
├── (public)/
│   ├── layout.jsx               # Layout bersih responden form publik
│   └── f/[slug]/
│       ├── page.jsx             # Thin wrapper -> @modules/form/pages/PublicFormPage
│       └── success/page.jsx     # Thin wrapper -> @modules/form/pages/PublicFormSuccessPage
└── (dashboard)/
    ├── layout.jsx               # Shell Desktop-First (Sidebar, Topbar)
    ├── loading.jsx              # Skeleton loading dashboard utama
    ├── page.jsx                 # Dashboard Eksekutif lintas-modul (Materialized View)
    ├── finance/
    │   ├── loading.jsx          # Skeleton loading segmen finance
    │   ├── page.jsx             # Thin wrapper -> @modules/finance/pages/FinanceDashboardPage
    │   ├── transactions/page.jsx # Thin wrapper -> @modules/finance/pages/FinanceTransactionsPage
    │   ├── pending/page.jsx     # Thin wrapper -> @modules/finance/pages/FinancePendingPage
    │   └── documents/page.jsx   # Thin wrapper -> @modules/finance/pages/FinanceDocumentsPage
    ├── accounting/
    │   ├── loading.jsx          # Skeleton loading segmen akuntansi
    │   ├── page.jsx             # Thin wrapper -> @modules/accounting/pages/AccountingDashboardPage
    │   ├── coa/page.jsx         # Thin wrapper -> @modules/accounting/pages/AccountingCoaPage
    │   ├── payment-methods/page.jsx # Thin wrapper -> @modules/accounting/pages/AccountingPaymentMethodsPage
    │   ├── journal/page.jsx     # Thin wrapper -> @modules/accounting/pages/AccountingJournalPage
    │   ├── adjusting/page.jsx   # Thin wrapper -> @modules/accounting/pages/AccountingAdjustingPage
    │   ├── correction/page.jsx  # Thin wrapper -> @modules/accounting/pages/AccountingCorrectionPage
    │   ├── ledger/page.jsx      # Thin wrapper -> @modules/accounting/pages/AccountingLedgerPage
    │   ├── trial-balance/page.jsx # Thin wrapper -> @modules/accounting/pages/AccountingTrialBalancePage
    │   ├── worksheet/page.jsx   # Thin wrapper -> @modules/accounting/pages/AccountingWorksheetPage
    │   └── reports/page.jsx     # Thin wrapper -> @modules/accounting/pages/AccountingReportsPage
    ├── form/
    │   ├── loading.jsx          # Skeleton loading segmen form
    │   ├── page.jsx             # Thin wrapper -> @modules/form/pages/FormDashboardPage
    │   ├── builder/[id]/page.jsx # Thin wrapper -> @modules/form/pages/FormBuilderPage
    │   ├── responses/[id]/page.jsx # Thin wrapper -> @modules/form/pages/FormResponsesPage
    │   └── theme/page.jsx       # Thin wrapper -> @modules/form/pages/FormThemePage
    └── setting/
        ├── loading.jsx          # Skeleton loading segmen setting
        ├── page.jsx             # Thin wrapper -> @modules/setting/pages/SettingOverviewPage
        ├── modules/page.jsx     # Thin wrapper -> @modules/setting/pages/SettingModulesPage
        ├── admins/page.jsx      # Thin wrapper -> @modules/setting/pages/SettingAdminsPage
        ├── template-designer/page.jsx # Thin wrapper -> @modules/setting/pages/SettingTemplateDesignerPage
        ├── sequences/page.jsx   # Thin wrapper -> @modules/setting/pages/SettingSequencesPage
        ├── audit/page.jsx       # Thin wrapper -> @modules/setting/pages/SettingAuditPage
        └── notifications/page.jsx # Thin wrapper -> @modules/setting/pages/SettingNotificationsPage
```

### 2.4 Empat Modul Bisnis Terisolasi (`src/modules/`)

```text
src/modules/
├── finance/
│   ├── manifest.js
│   ├── pages/
│   │   ├── FinanceDashboardPage.jsx
│   │   ├── FinanceTransactionsPage.jsx
│   │   ├── FinancePendingPage.jsx
│   │   └── FinanceDocumentsPage.jsx
│   ├── actions/
│   │   ├── transaction.action.js
│   │   ├── delete-transaction.action.js
│   │   ├── verify-payment.action.js
│   │   └── document-print.action.js
│   ├── services/
│   │   ├── cashflow.service.js
│   │   └── invoice-builder.service.js
│   ├── schemas/finance.schema.js
│   ├── hooks/useFinanceOffline.js
│   ├── components/
│   │   ├── PendingQueueTable.jsx
│   │   ├── TransactionFormModal.jsx
│   │   └── PrintPreviewDialog.jsx
│   └── views/FinanceDashboardView.jsx
├── accounting/
│   ├── manifest.js
│   ├── pages/
│   │   ├── AccountingDashboardPage.jsx
│   │   ├── AccountingCoaPage.jsx
│   │   ├── AccountingPaymentMethodsPage.jsx
│   │   ├── AccountingJournalPage.jsx
│   │   ├── AccountingAdjustingPage.jsx
│   │   ├── AccountingCorrectionPage.jsx
│   │   ├── AccountingLedgerPage.jsx
│   │   ├── AccountingTrialBalancePage.jsx
│   │   ├── AccountingWorksheetPage.jsx
│   │   └── AccountingReportsPage.jsx
│   ├── actions/
│   │   ├── coa.action.js
│   │   ├── payment-method.action.js
│   │   ├── journal.action.js
│   │   ├── adjusting.action.js
│   │   ├── correcting.action.js
│   │   ├── delete-journal.action.js
│   │   └── config-entry.action.js
│   ├── engines/
│   │   ├── entry-strategy.js
│   │   ├── ledger-aggregator.js
│   │   └── report-compiler.js
│   ├── services/
│   │   ├── accounting.service.js
│   │   └── payment-method.service.js
│   ├── schemas/accounting.schema.js
│   ├── hooks/useAccountingLedger.js
│   ├── components/
│   │   ├── EntryModeSelector.jsx
│   │   ├── PaymentMethodManager.jsx
│   │   ├── JournalEntryEditor.jsx
│   │   └── FinancialReportTable.jsx
│   └── views/AccountingHubView.jsx
├── form/
│   ├── manifest.js
│   ├── pages/
│   │   ├── FormDashboardPage.jsx
│   │   ├── FormBuilderPage.jsx
│   │   ├── FormResponsesPage.jsx
│   │   ├── FormThemePage.jsx
│   │   ├── PublicFormPage.jsx
│   │   └── PublicFormSuccessPage.jsx
│   ├── actions/
│   │   ├── form-builder.action.js
│   │   ├── form-theme.action.js
│   │   ├── public-submit.action.js
│   │   ├── proof-viewer.action.js
│   │   └── delete-submission.action.js
│   ├── services/
│   │   ├── slug.service.js
│   │   └── proof-upload.service.js
│   ├── schemas/form.schema.js
│   ├── hooks/useFormBuilder.js
│   ├── components/
│   │   ├── FieldPalette.jsx
│   │   ├── FormHeaderImageCropper.jsx
│   │   ├── FormPageThemeEditor.jsx
│   │   ├── PublicFormBackground.jsx
│   │   ├── MembersRepeater.jsx
│   │   ├── FormListTable.jsx
│   │   ├── ResponsesTable.jsx
│   │   ├── FormAnalyticsDashboard.jsx
│   │   ├── FormResponsesWorkspace.jsx
│   │   ├── PaymentProofUploader.jsx
│   │   └── PublicFormRenderer.jsx
│   └── views/FormBuilderView.jsx
└── setting/
    ├── manifest.js
    ├── pages/
    │   ├── SettingOverviewPage.jsx
    │   ├── SettingModulesPage.jsx
    │   ├── SettingAdminsPage.jsx
    │   ├── SettingTemplateDesignerPage.jsx
    │   ├── SettingSequencesPage.jsx
    │   ├── SettingAuditPage.jsx
    │   └── SettingNotificationsPage.jsx
    ├── actions/
    │   ├── admin-rbac.action.js
    │   ├── template-layout.action.js
    │   ├── module-toggle.action.js
    │   ├── sequence-reset.action.js
    │   ├── audit-log.action.js
    │   └── notification.action.js
    ├── services/
    │   ├── rbac-matrix.service.js
    │   ├── canvas-serializer.js
    │   ├── sequence.service.js
    │   └── gas-webhook.service.js
    ├── schemas/setting.schema.js
    ├── hooks/useCanvasDragDrop.js
    ├── components/
    │   ├── AdminPermissionMatrix.jsx
    │   ├── TemplateCanvasEditor.jsx
    │   ├── ElementInspectorPanel.jsx
    │   ├── SequenceResetPanel.jsx
    │   ├── AuditLogManager.jsx
    │   └── NotificationSettingsPanel.jsx
    └── views/SettingHubView.jsx
```

### 2.5 Shared Infrastructure, Data, Materialized View & Security

```text
src/
├── actions/
│   ├── auth.action.js
│   ├── sync.action.js
│   ├── dashboard-mv.action.js
│   ├── export.action.js
│   └── health.action.js
├── components/
│   ├── layout/
│   │   ├── AppSidebar.jsx
│   │   ├── AppTopbar.jsx
│   │   └── SocialFooterIcons.jsx
│   ├── feedback/
│   │   ├── SyncIndicatorBadge.jsx
│   │   ├── DashboardRefreshBar.jsx
│   │   └── OfflineBanner.jsx
│   └── data-display/
│       ├── ResponsiveDataTable.jsx
│       └── MarkdownViewer.jsx
├── ui/
│   ├── Button.jsx, Input.jsx, Select.jsx, Modal.jsx, Card.jsx, Badge.jsx, Icon.jsx, Chart.jsx, Skeleton.jsx, ExportMenu.jsx
├── hooks/
│   ├── useNetworkStatus.js, useGsapEntrance.js, useSyncController.js, useDashboardMV.js, useThemeTokens.js
├── services/
│   ├── pdf-generator.service.js, qr-generator.service.js, image-processor.service.js, export.service.js
├── schemas/
│   ├── common.schema.js, sync-payload.schema.js
├── config/
│   ├── env.server.js, security.config.js, accounting.defaults.js
├── lib/
│   ├── cn.js, currency.js, date.js, id-generator.js
├── db/
│   ├── repository.factory.js, sync-engine.js, conflict-resolver.js
├── watermelon/
│   ├── index.js, schema.js, migrations.js
│   └── models/
│       └── FinanceTransaction.js, JournalEntry.js, CoaAccount.js, DynamicForm.js, FormSubmission.js, PrintTemplate.js, SyncQueueItem.js
├── supabase/
│   ├── server.js, admin.js
│   └── migrations/
│       ├── 001_core_rbac_tables.sql
│       ├── 002_finance_accounting.sql
│       ├── 003_forms_templates.sql
│       ├── 004_strict_rls_policies.sql
│       ├── 005_materialized_views.sql
│       ├── 006_journal_separation.sql
│       └── 007_template_background.sql
└── security/
    ├── rate-limiter.js, rbac-guard.js, sanitizer.js, encryption.js
    └── file-validator.js, csp-headers.js, pdf-sandbox.js, audit-logger.js
```

---

## 03. Navigasi Dinamis, Registry Modul & Proteksi `src/proxy.js`

- Pada Next.js 16, `middleware.js` digantikan secara resmi oleh [`src/proxy.js`](https://nextjs.org/docs/app/api-reference/file-conventions/proxy) dengan fungsi `export function proxy(request)` pada Node.js runtime.
- **Alur Proteksi 4 Tahap:**
  1. **Rate Limit & Security Headers:** Menegakkan batas permintaan pada `/login` & `/f/[slug]`, serta menyuntikkan CSP, HSTS, dan `X-Content-Type-Options: nosniff`.
  2. **Module Registry Route Guard:** Memeriksa apakah prefix rute aktif di `src/core/modules/registry.js`. Jika nonaktif, akses langsung diblokir/dialihkan sebelum Server Component dieksekusi.
  3. **Validasi Sesi Cookie HttpOnly:** Mengecek sesi `@supabase/ssr` untuk seluruh rute `(dashboard)`; hanya `/f/[slug]` dan `/login` yang terbuka untuk anonim.
  4. **Delegasi RBAC Per Halaman:** Pengecekan RBAC mendalam per halaman (`rbac-guard.js`) tetap dilakukan di dalam `layout.jsx` dan setiap Server Action.

---

## 04. Offline-First Sync, PWA/APK & Deployment Vercel Serverless

1. **WatermelonDB + Supabase Sync:**
   - Penulisan UI berlangsung instan ke WatermelonDB lokal (LokiJS di Web/PWA; SQLite di Android APK).
   - Sinkronisasi latar belakang memakai protokol `synchronize()` ke Server Action `src/actions/sync.action.js` (`pullChanges`/`pushChanges`) tanpa REST API.
   - Resolusi konflik: *Last-Write-Wins* untuk draf, namun **Server-Wins & Immutable** untuk transaksi `valid` dan jurnal terposting.
2. **Vercel Serverless (Default Deploy):**
   - `vercel.json`: konfigurasi region terdekat (misal `sin1`) dan `maxDuration` (30–60 detik) untuk Server Action generator PDF.
   - `next.config.mjs`: wajib mencantumkan `serverExternalPackages: ['sharp', 'puppeteer-core', '@sparticuz/chromium-min', 'canvas']`.
   - **Stateless Rate Limiting:** Karena serverless tidak berbagi RAM antar instans, rate limiter memakai RPC sliding-window di PostgreSQL Supabase (tanpa pihak ketiga) + Vercel Firewall.
3. **PWA & Android APK:**
   - PWA dibangun dengan [`@serwist/next`](https://serwist.pages.dev/docs/next/getting-started) (`src/app/sw.js`, `src/app/manifest.js`).
   - Android APK (Capacitor + Android Studio) memakai pola **Hybrid Hosted Shell** (`server.url` mengarah ke domain HTTPS Vercel) agar Server Actions tetap bekerja saat online, sementara Service Worker dan WatermelonDB SQLite menangani operasi penuh saat offline.

---

## 05. Alur Bisnis Otomatis & Dashboard Materialized View

### 5.1 Alur End-to-End Form -> Finance -> Accounting
1. Admin membuat form di Modul `form` (judul, deskripsi Markdown, field dinamis seperti Nama/NIM/Prodi, pilihan metode pembayaran dari COA Accounting, nominal, upload bukti bayar) dan memublikasikan tautan `/f/[slug]` (short-ID `nanoid` atau custom slug).
2. Pengguna publik mengisi `/f/[slug]` dan mengunggah bukti pembayaran -> tersimpan di DB utama dengan status **`pending`**.
3. Admin Finance memverifikasi bukti pembayaran dan mengubah status menjadi **`valid`** -> otomatis menambah saldo pemasukan (Cash In) dan menyediakan cetak Kwitansi/Invoice.
4. Jika konfigurasi `auto_post_from_finance` aktif di Modul `accounting`, sistem otomatis memposting sesuai mode yang dipilih (**Double-Entry** 2 kaki, **Triple-Entry** 3 kaki dengan hash bukti SHA-256 / anggaran, atau **Fourple-Entry** 4 kaki akrual + anggaran simultan), tetap mendukung input/edit manual + jurnal koreksi (*reversal*), lalu mengalir otomatis ke:
   `Jurnal Entry` -> `Buku Besar` -> `Neraca Saldo` -> `Neraca Lajur` -> `Laporan Keuangan (Laba Rugi, Neraca, Arus Kas)`.

### 5.2 Dashboard Berbasis PostgreSQL Materialized View (MV)
- **Views & Metadata (`005_materialized_views.sql`):** `mv_finance_dashboard`, `mv_accounting_summary`, `mv_form_analytics` (masing-masing ber-`UNIQUE INDEX`) + tabel `mv_refresh_log (view_name, last_refreshed_at, refreshed_by)`.
- **Pemicu Refresh:**
  1. **Otomatis saat web pertama kali dibuka:** `src/hooks/useDashboardMV.js` memicu Server Action `refreshDashboardViewAction()` secara non-blocking pada inisialisasi sesi daring.
  2. **Manual:** Tombol *Refresh Data* di `DashboardRefreshBar.jsx` menampilkan label *"Terakhir diperbarui: [DD MMM YYYY, HH:mm WIB]"*.
- **Proteksi DB:** Menggunakan `REFRESH MATERIALIZED VIEW CONCURRENTLY` melalui fungsi `SECURITY DEFINER` terverifikasi RBAC dengan **cooldown 15–30 detik** per view untuk mencegah DB CPU DoS.

---

## 06. Keamanan Berlapis (Defense-in-Depth) & Zero `NEXT_PUBLIC_`

- **Zero `NEXT_PUBLIC_`:** Seluruh env (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ENCRYPTION_MASTER_KEY`, `APP_SIGNING_SECRET`) divalidasi di `src/config/env.server.js` dan tidak pernah dibundel ke klien.
- **8 Lapisan Pertahanan:**
  1. Validasi `zod` ganda (client + baris pertama setiap Server Action).
  2. Sanitasi XSS (`isomorphic-dompurify`) & `react-markdown` tanpa raw HTML.
  3. Rate limiting stateless via Supabase RPC + Vercel Firewall.
  4. Strict Supabase RLS berbasis `auth.uid()` dan `page_acl`.
  5. Granular RBAC level modul dan halaman (`src/security/rbac-guard.js`).
  6. Enkripsi TLS 1.3 + AES-256-GCM lokal (`src/security/encryption.js`).
  7. Upload hardening: inspeksi *magic bytes* (`file-type`) + re-encode WebP & hapus EXIF (`sharp`).
  8. Isolasi PDF (`puppeteer-core` blokir request eksternal / anti-SSRF) + `audit_logs` immutable.

---

## 07. UI/UX, Sentralisasi `theme.js` & Desainer Kwitansi

- **Desktop-First Responsive:** Sidebar kolapsibel, tabel padat di desktop yang beradaptasi menjadi kartu di mobile/APK.
- **Sentralisasi Tema:** Seluruh warna Light Mode (default) & Dark Mode berada di `src/core/theme/theme.js` -> dikonversi ke CSS Variables (`:root` & `[data-theme="dark"]`) -> diikat ke Tailwind v4 `@theme` & `next-themes`.
- **Ikon & Animasi:** `lucide-react` untuk UI, Font Awesome (`@fortawesome/react-fontawesome` + `@fortawesome/free-brands-svg-icons`) khusus media sosial, `gsap` dengan `prefers-reduced-motion`.
- **Desainer Kwitansi/Invoice Ala Canva:** Di `modules/setting/components/TemplateCanvasEditor.jsx`, admin mengatur ukuran kertas, background polos/gambar, dan drag-and-drop posisi elemen (judul, nama, nominal, QR code). Layout disimpan dalam `layout_json` (JSONB), dipratinjau via `react-pdf`/`canvas`, dan dicetak lewat `pdf-lib` atau `puppeteer-core` + `@sparticuz/chromium-min` + `qrcode`.

---

## 08. Matriks Library Wajib & Pelengkap

| Kategori | Library |
| :--- | :--- |
| **Offline & Cloud DB** | `@nozbe/watermelondb`, `@supabase/supabase-js`, `@supabase/ssr` |
| **PWA & Android APK** | `@serwist/next`, `serwist`, `@capacitor/core`, `@capacitor/network`, `@capacitor/preferences`, `@capacitor/cli`, `@capacitor/android` |
| **UI, Tema, Ikon & Animasi** | `@tailwindcss/postcss`, `clsx`, `tailwind-merge`, `next-themes`, `react-dom`, `lucide-react`, `gsap`, `@fortawesome/fontawesome-svg-core`, `@fortawesome/react-fontawesome`, `@fortawesome/free-brands-svg-icons` |
| **Validasi, ID & Keamanan** | `zod`, `nanoid`, `file-type`, `sharp`, `isomorphic-dompurify` |
| **PDF, Grafik, Media & CMS** | `pdf-lib`, `puppeteer-core`, `@sparticuz/chromium-min`, `react-pdf`, `qrcode`, `canvas`, `react-chartjs-2`, `chart.js`, `react-image-crop`, `react-markdown` |

---

## 09. Perintah Setup Awal Terminal (`webmoduler1`)

```bash
npx create-next-app@latest webmoduler1 --js --tailwind --eslint --app --src-dir --import-alias "@/*"
cd webmoduler1

npm install \
  @capacitor/core @capacitor/network @capacitor/preferences \
  @nozbe/watermelondb @serwist/next @supabase/ssr @supabase/supabase-js \
  clsx lucide-react react-dom tailwind-merge zod nanoid next-themes \
  pdf-lib puppeteer-core qrcode react-chartjs-2 chart.js \
  react-image-crop react-markdown react-pdf sharp file-type canvas \
  @sparticuz/chromium-min gsap isomorphic-dompurify \
  @fortawesome/fontawesome-svg-core @fortawesome/react-fontawesome \
  @fortawesome/free-brands-svg-icons

npm install -D @tailwindcss/postcss serwist @capacitor/cli @capacitor/android
```

---

## 10. Referensi Teknis Resmi

- Next.js 16 `proxy.js` File Convention: https://nextjs.org/docs/app/api-reference/file-conventions/proxy
- Next.js Proxy Architecture: https://nextjs.org/docs/app/getting-started/proxy
- Serwist Next.js PWA (`@serwist/next`): https://serwist.pages.dev/docs/next/getting-started
