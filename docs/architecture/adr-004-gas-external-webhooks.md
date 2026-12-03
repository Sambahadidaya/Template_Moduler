# ADR-004: Multi-Webhook Eksternal Google Apps Script (Gmail Realtime & Rekapan Terjadwal)

- **Status:** Accepted
- **Repository:** `webmoduler1`
- **Lingkup:** Integrasi Pihak Ketiga Eksternal (`src/app/api/webhooks/gas-recap/route.js`) & Otomasi Terjadwal

## 1. Konteks
Aturan dasar `ADR-002` menetapkan 100% komunikasi internal memakai Next.js Server Actions tanpa folder `src/app/api/*`, kecuali terdapat kebutuhan eksplisit integrasi webhook pihak ketiga eksternal. Sistem membutuhkan:
1. Pengiriman notifikasi Gmail otomatis ke Admin setiap ada pengisian formulir publik baru melalui Google Sheets + Google Apps Script (`Notify.gs`).
2. Pengiriman rekapan berkala (seminggu terakhir, sebulan terakhir, atau custom hari) sekaligus penjaga server tetap hidup (*keep-alive*) dan pemicu Auto-Delete Audit Log yang ditembak dari luar oleh Time-driven Trigger Google Apps Script (`Recap.gs`).

## 2. Keputusan Arsitektur
1. **Webhook Keluar (App -> `Notify.gs`):**
   - Dipicu secara non-blocking dari Server Action `submitPublicFormAction` melalui `src/modules/setting/services/gas-webhook.service.js` menggunakan URL server-only `GAS_NOTIFY_WEBHOOK_URL` dan ditandatangani dengan `GAS_SHARED_SECRET`.
2. **Satu-satunya Route Handler Eksternal (`src/app/api/webhooks/gas-recap/route.js`):**
   - Dibuka khusus untuk menerima panggilan HTTP POST dari `Recap.gs` (karena klien eksternal non-browser tidak dapat memanggil internal Next.js Server Action ID).
   - Dilindungi tiga lapis keamanan:
     1. Stateless Rate Limiter (`enforceRateLimit('webhookGas')`),
     2. Validasi anti-replay `X-Webhook-Timestamp` (maksimal selisih ±300 detik),
     3. Verifikasi `X-Webhook-Signature` menggunakan `HMAC-SHA256` (`crypto.timingSafeEqual`) dengan rahasia server-only `RECAP_ENDPOINT_SECRET`.
3. **Tetap Patuh Zero `NEXT_PUBLIC_`:**
   - Keempat variabel baru (`GAS_NOTIFY_WEBHOOK_URL`, `GAS_RECAP_WEBHOOK_URL`, `GAS_SHARED_SECRET`, `RECAP_ENDPOINT_SECRET`) didefinisikan di `src/config/env.server.js` dan tidak pernah terekspos ke klien.

## 3. Konsekuensi
- Seluruh lalu lintas aplikasi internal browser/APK tetap 100% menggunakan Server Actions.
- Server dapat dibangunkan secara terjadwal oleh Google Apps Script secara gratis tanpa mengekspos endpoint terbuka tanpa autentikasi kriptografi.
