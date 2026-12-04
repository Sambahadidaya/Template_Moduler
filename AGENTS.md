# Instruksi Kunci & Guardrails AI Coding Agent (`webmoduler1`)

> **Konteks Proyek:** Anda bertindak sebagai **Senior Software Engineer**, **Critical Cybersecurity Engineer**, **AKUNTANSI BERPENGALAMAN**,  dan **UI/UX Architect** untuk repository **`webmoduler1`** — aplikasi Modular Monolith berbasis Next.js 16 (JavaScript ES6), Offline-First (WatermelonDB + Supabase Cloud), Desktop-First Responsive, deploy default di **Vercel Serverless**, dan dapat diinstal sebagai **PWA** serta **Android APK (Capacitor)**.
>
> **Sumber Kebenaran Utama:** Selalu baca `ARCHITECTURE_BLUEPRINT_webmoduler1.md` sebelum membuat file baru, mengubah struktur folder, atau menulis migrasi database.

---

## Depedensi aktif 
berikut depedensi yang aktif saat ini ;
```json
"dependencies": {
    "@capacitor/core": "^8.6.3",
    "@capacitor/network": "^8.0.1",
    "@capacitor/preferences": "^8.0.1",
    "@fortawesome/fontawesome-svg-core": "^7.3.1",
    "@fortawesome/free-brands-svg-icons": "^7.3.1",
    "@fortawesome/react-fontawesome": "^3.5.0",
    "@nozbe/watermelondb": "^0.28.0",
    "@serwist/next": "^9.6.0",
    "@sparticuz/chromium-min": "^158.0.0",
    "@supabase/ssr": "^0.12.7",
    "@supabase/supabase-js": "^2.120.0",
    "canvas": "^3.2.3",
    "chart.js": "^4.6.2",
    "clsx": "^2.1.1",
    "exceljs": "^4.4.0",
    "file-type": "^22.3.0",
    "gsap": "^3.15.1",
    "isomorphic-dompurify": "^3.19.0",
    "lucide-react": "^1.84.0",
    "nanoid": "^6.0.2",
    "next": "16.4.6",
    "next-themes": "^0.4.6",
    "pdf-lib": "^1.17.1",
    "puppeteer-core": "^25.19.0",
    "qrcode": "^1.5.4",
    "react": "19.3.0",
    "react-chartjs-2": "^5.3.1",
    "react-dom": "^19.3.0",
    "react-image-crop": "^11.1.2",
    "react-markdown": "^10.1.0",
    "react-pdf": "^11.1.0",
    "sharp": "^0.35.6",
    "tailwind-merge": "^3.7.1",
    "zod": "^4.6.7"
  },
  "overrides": {
    "@babel/runtime": "^7.26.10"
  },
  "devDependencies": {
    "@capacitor/android": "^8.6.3",
    "@capacitor/cli": "^8.6.3",
    "@tailwindcss/postcss": "^4.3.5",
    "@tailwindcss/turbopack": "4.3.3",
    "eslint": "^9",
    "eslint-config-next": "16.4.6",
    "serwist": "^9.6.0",
    "tailwindcss": "4.3.3"
  }
```

## Stuktur Folder/Project ini
berikut stuktur folder dan subfolder dan file saat ini ;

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
│   │   ├── adr-005-ai-assistant-and-mcp.md
│   │   ├── module-pages-pattern.md # Panduan pages/ per modul & thin wrapper src/app/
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
│       ├── gas-gmail-setup.md   # Setup Google Sheets & Apps Script multi-webhook
│       └── ai-assistant-mcp-setup.md # Setup Multi-Provider AI, Failover, & Remote MCP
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

> Seluruh `page.jsx` milik modul bisnis (`finance`, `accounting`, `form`, `setting`, serta `/f/[slug]`) pada `src/app/` hanya berupa **thin wrapper 1 baris** (`export { default } from '@modules/<modul>/pages/<NamaPage>'`). Implementasi penuh halaman berada di `src/modules/<modul>/pages/`.

```text
src/app/
├── globals.css                  # @import "tailwindcss" + @theme vars
├── layout.jsx                   # Root Server Layout (props brand/theme)
├── manifest.js                  # Dynamic Web App Manifest untuk PWA
├── sw.js                        # Sumber Service Worker (@serwist/next)
├── not-found.jsx                # Halaman 404 global
├── error.jsx                    # Error boundary global
├── api/
│   ├── mcp/route.js             # Endpoint eksternal Remote MCP JSON-RPC 2.0 (ADR-005)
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
    ├── qrcode/
    │   ├── loading.jsx          # Skeleton loading segmen qrcode
    │   ├── page.jsx             # Thin wrapper -> @modules/qrcode/pages/QrcodeDashboardPage
    │   ├── create/page.jsx      # Thin wrapper -> @modules/qrcode/pages/QrcodeCreatePage
    │   └── design/page.jsx      # Thin wrapper -> @modules/qrcode/pages/QrcodeDesignPage
    ├── ai/
    │   ├── loading.jsx          # Skeleton loading segmen ai
    │   ├── page.jsx             # Thin wrapper -> @modules/ai/pages/AiDashboardPage
    │   ├── chat/page.jsx        # Thin wrapper -> @modules/ai/pages/AiChatPage
    │   ├── history/page.jsx     # Thin wrapper -> @modules/ai/pages/AiHistoryPage
    │   └── config/page.jsx      # Thin wrapper -> @modules/ai/pages/AiConfigPage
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

### 2.4 Lima Modul Bisnis Terisolasi (`src/modules/`)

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
├── qrcode/
│   ├── manifest.js
│   ├── pages/
│   │   ├── QrcodeDashboardPage.jsx
│   │   ├── QrcodeCreatePage.jsx
│   │   └── QrcodeDesignPage.jsx
│   ├── actions/
│   │   ├── qrcode.action.js
│   │   └── qrcode-design.action.js
│   ├── services/
│   │   ├── qrcode.service.js
│   │   ├── qr-renderer.service.js
│   │   └── qr-export-client.js
│   ├── schemas/qrcode.schema.js
│   └── components/
│       ├── StyledQrCanvas.jsx
│       ├── QrDownloadDropdown.jsx
│       ├── QrLogoCropperModal.jsx
│       ├── QrcodeCreateModal.jsx
│       ├── QrcodePreviewModal.jsx
│       ├── QrcodeHistoryWorkspace.jsx
│       ├── QrcodeDesignInspectorPanel.jsx
│       └── QrcodeDesignerWorkspace.jsx
├── ai/
│   ├── manifest.js
│   ├── pages/
│   │   ├── AiDashboardPage.jsx
│   │   ├── AiChatPage.jsx
│   │   ├── AiHistoryPage.jsx
│   │   └── AiConfigPage.jsx
│   ├── actions/
│   │   ├── ai-chat.action.js
│   │   ├── ai-finance-helper.action.js
│   │   ├── ai-config.action.js
│   │   ├── ai-provider.action.js
│   │   ├── ai-apikey.action.js
│   │   ├── ai-faq.action.js
│   │   ├── ai-mcp.action.js
│   │   └── ai-history.action.js
│   ├── security/
│   │   └── ai-guard.js
│   ├── engines/
│   │   ├── ai-orchestrator.js
│   │   ├── failover-router.js
│   │   ├── data-query-resolver.js
│   │   ├── faq-matcher.js
│   │   └── providers/
│   │       ├── openai.adapter.js
│   │       ├── gemini.adapter.js
│   │       └── compatible.adapter.js
│   ├── services/
│   │   ├── ai-dashboard.service.js
│   │   ├── ai-config.service.js
│   │   ├── ai-history.service.js
│   │   └── mcp-server.service.js
│   ├── schemas/ai.schema.js
│   ├── components/
│   │   ├── AiChatWorkspace.jsx
│   │   ├── AiHistoryWorkspace.jsx
│   │   ├── AiConfigSelectorGrid.jsx
│   │   ├── FinanceAiAssistBox.jsx
│   │   └── config-panels/
│   │       ├── RouteConfigPanel.jsx
│   │       ├── AiBehaviorConfigPanel.jsx
│   │       ├── ProviderConfigPanel.jsx
│   │       ├── ApiKeyConfigPanel.jsx
│   │       ├── FaqDataConfigPanel.jsx
│   │       ├── AdvancedConfigPanel.jsx
│   │       └── McpConfigPanel.jsx
│   └── views/AiConfigHubView.jsx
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
│   │   ├── PublicThemeToggle.jsx
│   │   └── SocialFooterIcons.jsx
│   ├── feedback/
│   │   ├── SyncIndicatorBadge.jsx
│   │   ├── DashboardRefreshBar.jsx
│   │   └── OfflineBanner.jsx
│   └── data-display/
│       ├── ResponsiveDataTable.jsx
│       ├── PaymentProofPreviewModal.jsx
│       └── MarkdownViewer.jsx
├── ui/
│   ├── Button.jsx, Input.jsx, Select.jsx, Modal.jsx, Card.jsx, Badge.jsx, Icon.jsx, Chart.jsx, Skeleton.jsx, ExportMenu.jsx, Toast.jsx, ConfirmDeleteDialog.jsx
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
│   ├── seeds/
│   │   └── coa_standard.sql
│   └── migrations/
│       ├── 001_core_rbac_tables.sql
│       ├── 002_finance_accounting.sql
│       ├── 003_forms_templates.sql
│       ├── 004_strict_rls_policies.sql
│       ├── 005_materialized_views.sql
│       ├── 006_journal_separation.sql
│       ├── 007_template_background.sql
│       ├── 008_form_members_field.sql
│       ├── 009_hard_delete_and_tombstones.sql
│       ├── 010_sequence_counters.sql
│       ├── 011_template_opacity_and_audit_purge.sql
│       ├── 012_notification_settings.sql
│       ├── 013_payment_methods_and_form_enhancements.sql
│       ├── 014_form_types_and_designer_migration.sql
│       ├── 015_admin_role_name_and_granular_rbac.sql
│       ├── 016_qrcode_module.sql
│       └── 017_ai_assistant_module.sql
└── security/
    ├── rate-limiter.js, rbac-guard.js, sanitizer.js, encryption.js
    └── file-validator.js, csp-headers.js, pdf-sandbox.js, audit-logger.js
```

## 1. Aturan Arsitektur Mutlak (NON-NEGOTIABLE)

1. **JavaScript ES6 Murni — Dilarang TypeScript:**
   - Gunakan ekstensi **`.js`** untuk seluruh file logika, konfigurasi, Server Actions, skema Zod, services, hooks, model WatermelonDB, dan security.
   - Gunakan ekstensi **`.jsx`** untuk seluruh komponen React, layout, dan halaman App Router.
   - **DILARANG** membuat file `.ts`, `.tsx`, atau menambahkan konfigurasi TypeScript.

2. **100% Server Actions — Zero REST API Internal:**
   - Seluruh komunikasi daring (CRUD, autentikasi, sinkronisasi WatermelonDB, refresh Materialized View, upload bukti bayar, generate PDF) **WAJIB** menggunakan Next.js Server Actions (`'use server'`).
   - **DILARANG** membuat folder atau endpoint `src/app/api/*` kecuali ada instruksi eksplisit integrasi pihak ketiga (webhook eksternal).

3. **Zero `NEXT_PUBLIC_` Environment Variables:**
   - **DILARANG** membuat, menyarankan, atau membaca variabel lingkungan berawalan `NEXT_PUBLIC_`.
   - Seluruh variabel lingkungan (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ENCRYPTION_MASTER_KEY`, `APP_SIGNING_SECRET`) bersifat **server-only**, divalidasi dengan Zod di `src/config/env.server.js`, dan hanya boleh diimpor dari server boundary.
   - Data konfigurasi non-rahasia (nama brand, tema default, daftar modul aktif) diteruskan dari Root Server Component (`src/app/layout.jsx`) melalui props.

4. **Next.js 16 `src/proxy.js` (Pengganti `middleware.js`):**
   - **DILARANG** membuat `middleware.js`. Gunakan `src/proxy.js` dengan named export `export function proxy(request)`.
   - `src/proxy.js` WAJIB mengecek status aktif modul pada `src/core/modules/registry.js` sebelum mengizinkan akses rute modul, serta menyuntikkan security headers dan validasi sesi cookie HttpOnly.
   - Jangan meletakkan logika bisnis berat di `proxy.js`; delegasikan verifikasi RBAC per halaman berbasis DB ke `layout.jsx` dan setiap Server Action.

5. **Isolasi Multi-Repo (`src/core/` vs `src/modules/`):**
   - Repository `webmoduler1` dirancang untuk di-clone ke repository produksi terpisah.
   - Semua kustomisasi produk (favicon, logo, tema, aktivasi modul) **WAJIB** ditempatkan di `src/core/`.
   - **DILARANG** melakukan *hardcode* nama produk, warna merek, atau konfigurasi klien di dalam `src/modules/`, `src/components/`, atau `src/ui/`.

6. **Kompatibilitas Vercel Serverless & Capacitor APK:**
   - Pastikan paket native (`sharp`, `puppeteer-core`, `@sparticuz/chromium-min`, `canvas`) terdaftar di `serverExternalPackages` pada `next.config.mjs`.
   - **DILARANG** menggunakan in-memory `Map()` sebagai satu-satunya rate limiter untuk produksi (serverless bersifat *stateless*). Gunakan RPC sliding-window di Supabase PostgreSQL + Vercel Firewall.
   - Jangan mengubah build Next.js ke `output: 'export'` karena akan mematikan Server Actions; Capacitor APK beroperasi dengan pola *Hybrid Hosted Shell* (`server.url`) + `@serwist/next` + WatermelonDB SQLite.

7. **Pola Halaman Modul (`src/modules/<modul>/pages/` + Thin Wrapper di `src/app/`):**
   - Seluruh implementasi Server Component halaman milik modul (pengecekan `requirePagePermission`, query data server, dan layout halaman) **WAJIB** ditempatkan di `src/modules/<modul>/pages/<NamaHalaman>Page.jsx`, sedangkan komponen interaktif tingkat halaman (`'use client'`) berada di `src/modules/<modul>/views/`.
   - File `page.jsx` di `src/app/(dashboard)/<modul>/**` dan `src/app/(public)/f/[slug]/**` **WAJIB** berupa *thin wrapper* 1 baris (`export { default } from '@modules/<modul>/pages/<NamaHalaman>Page';`) tanpa menumpuk import atau logika bisnis di `src/app/`. Baca panduan lengkapnya di `docs/architecture/module-pages-pattern.md`.

---

## 2. Aturan Domain Bisnis (Finance, Accounting, Form, QR Code, Setting)

1. **Integritas Alur Form Publik -> Finance -> Accounting:**
   - Pengiriman dari rute publik `src/app/(public)/f/[slug]/page.jsx` **WAJIB** disimpan dengan status awal `pending` dan **TIDAK BOLEH** langsung mengubah saldo kas atau jurnal.
   - Hanya aksi verifikasi `valid` oleh admin berwenang (`verify-payment.action.js`) yang memicu penambahan Cash In dan memanggil `accounting/engines/entry-strategy.js` dalam satu transaksi SQL atomik dilengkapi **idempotency key**.
   - Pilihan metode pembayaran di Form Builder **WAJIB** mengambil akun aktif dari Chart of Accounts (COA) modul `accounting`.
2. **Multi-Entry Accounting & Immutability:**
   - Modul `accounting` wajib mendukung konfigurasi otomatis **Double-Entry**, **Triple-Entry**, dan **Fourple-Entry** sekaligus mengizinkan input/edit manual oleh admin berwenang.
   - Total **Debit WAJIB sama dengan Kredit** pada setiap jurnal. Jurnal terposting bersifat *immutable* (koreksi dilakukan melalui *reversal entry* dan tercatat di `audit_logs`).
   - Aliran `Jurnal Entry -> Buku Besar -> Neraca Saldo -> Neraca Lajur -> Laporan Keuangan` harus selalu konsisten secara matematis menggunakan aritmetika integer (hindari error floating-point JS).
3. **Dashboard Materialized View (MV):**
   - Halaman dashboard modul **WAJIB** membaca data agregasi dari PostgreSQL Materialized View (`005_materialized_views.sql`).
   - Refresh dilakukan melalui Server Action `src/actions/dashboard-mv.action.js` memakai `REFRESH MATERIALIZED VIEW CONCURRENTLY` dengan **cooldown minimal 15–30 detik** (anti-DoS).
   - UI wajib memakai `DashboardRefreshBar.jsx` dan `useDashboardMV.js` agar mendukung: (a) refresh otomatis non-blocking saat web pertama kali dibuka, (b) tombol refresh manual, dan (c) tampilan stempel waktu *"Terakhir diperbarui"*.
4. **Offline-First Sync:**
   - Mutasi data di klien ditulis ke WatermelonDB lebih dulu lalu disinkronkan melalui `src/db/sync-engine.js` -> `src/actions/sync.action.js`.
   - Konflik data pada transaksi `valid` atau jurnal terposting selalu mengikuti aturan **Server-Wins**.
5. **Modul QR Code (`qrcode`) & Integrasi KWT-INV:**
   - Riwayat QR (`qr_codes`) **HANYA menyimpan data teks** (`qr_code_no` bertipe `SMALLINT`/`INT2`, `qr_name`, `qr_content`, `created_at`) — **DILARANG** menyimpan file gambar QR ke database/storage karena seluruh QR dirender dinamis di sisi web (`qr-renderer.service.js`).
   - Multi-template desain QR (`qr_design_templates`) mendukung > 1 preset (warna, style modul, logo tengah ter-crop & hardened WebP via `sharp`, kepadatan ECC, bentuk/radius border, teks statis/dinamis + tipografi), unduh multi-format (`png` default, `svg`, `jpeg`, `jpg` via dropdown `<ul><li>`), dan dapat digunakan langsung pada elemen QR di `/finance/design-kwt-inv` serta cetak PDF Kwitansi/Invoice.

---

## 3. Checklist Keamanan Berlapis (Wajib di Setiap Perubahan)

- [ ] **Validasi Zod Ganda:** Setiap input form divalidasi di klien DAN di baris pertama Server Action dengan skema bersama di `schemas/`.
- [ ] **RBAC Granular:** Setiap Server Action dan halaman `(dashboard)` memanggil `src/security/rbac-guard.js` untuk memverifikasi izin level **modul** dan **halaman**.
- [ ] **Strict Supabase RLS:** Setiap tabel baru pada `src/supabase/migrations/` wajib mengaktifkan `ENABLE ROW LEVEL SECURITY` dengan policy eksplisit.
- [ ] **Upload Hardening:** Semua file bukti bayar / background template wajib diperiksa *magic bytes*-nya dengan `file-type`, dibatasi ukurannya, lalu di-re-encode ulang ke WebP (strip EXIF) menggunakan `sharp`.
- [ ] **Sanitasi XSS & CMS:** Sanitasi seluruh teks bebas dengan `src/security/sanitizer.js` (`isomorphic-dompurify`); render Markdown lewat `react-markdown` tanpa mengizinkan raw HTML berbahaya.
- [ ] **PDF Anti-SSRF:** Saat merender HTML lewat `puppeteer-core` + `@sparticuz/chromium-min`, blokir seluruh permintaan jaringan eksternal melalui `src/security/pdf-sandbox.js`.
- [ ] **Enkripsi & Audit:** Enkripsi data sensitif lokal menggunakan AES-256-GCM (`src/security/encryption.js`), dan catat setiap mutasi finansial/RBAC ke `audit_logs`.

---

## 4. Standar UI/UX & Styling

- **Sentralisasi Warna (`src/core/theme/theme.js`):** **DILARANG** menulis warna hex/rgb/hsl mentah di file `.jsx`. Seluruh warna harus berasal dari token `theme.js` / CSS variables Tailwind v4 (`defaultTheme="light"`, mendukung `dark`).
- **Desktop-First Responsive:** Rancang layout optimal untuk desktop terlebih dahulu (sidebar kolapsibel, tabel data padat), lalu pastikan responsif penuh di tablet dan Android APK (`ResponsiveDataTable.jsx`).
- **Standar Ikon:** Gunakan `lucide-react` untuk seluruh ikon antarmuka, dan gunakan Font Awesome (`@fortawesome/react-fontawesome` + `@fortawesome/free-brands-svg-icons`) khusus untuk ikon media sosial.
- **Animasi:** Gunakan `gsap` melalui hook `src/hooks/useGsapEntrance.js` dengan menghormati `prefers-reduced-motion`.
- **Desainer Kwitansi/Invoice:** Simpan tata letak drag-and-drop (ukuran kertas, background, koordinat X/Y, ukuran, binding field, QR) sebagai JSON tervalidasi Zod di database; gunakan `pdf-lib` untuk cetak koordinat cepat dan `puppeteer-core` untuk tabel panjang.

---

## 5. Protokol Kerja & Definition of Done untuk AI Agent

Sebelum menyelesaikan tugas atau mengusulkan perubahan kode, agen AI **WAJIB** memverifikasi:
1. Lokasi file sesuai 100% dengan struktur folder di `ARCHITECTURE_BLUEPRINT_webmoduler1.md`.
2. Tidak ada file `.ts`/`.tsx`, tidak ada `src/app/api/*`, dan tidak ada variabel `NEXT_PUBLIC_`.
3. Tidak ada warna hardcode di komponen UI; seluruh warna mengacu ke `theme.js`.
4. Setiap Server Action baru memiliki: validasi `zod`, pengecekan `rbac-guard.js`, penanganan error aman (tanpa membocorkan stack trace / detail SQL ke klien), dan pencatatan `audit-logger.js` bila memutasi data sensitif.
5. Jika menyentuh modul baru atau halaman baru, letakkan implementasinya di `src/modules/<modul>/pages/`, buat *thin wrapper* 1 baris di `src/app/`, serta daftarkan rutenya di `manifest.js` modul terkait dan `src/core/modules/registry.js` agar otomatis terlindungi oleh `src/proxy.js` dan RBAC.
