# Security Threat Model (`webmoduler1` — STRIDE & OWASP)

Dokumen ini memetakan ancaman utama pada aplikasi keuangan-akuntansi modular dengan formulir publik, unggahan bukti pembayaran, mode offline-first, penghapusan berantai ter-audit, dan webhook Google Apps Script, beserta kontrol mitigasinya.

## 1. Batas Kepercayaan (Trust Boundaries)
1. **Boundary A (Internet Publik -> `src/proxy.js`):** Lalu lintas anonim menuju `/f/[slug]`, `/login`, dan panggilan bertanda tangan HMAC dari Google Apps Script menuju `/api/webhooks/gas-recap`.
2. **Boundary B (Browser / APK -> Server Actions):** Permintaan terautentikasi serta sinkronisasi WatermelonDB.
3. **Boundary C (Server Actions -> Supabase Cloud, GAS Webhook & PDF Renderer):** Eksekusi SQL/RPC, Storage, POST ke `Notify.gs`, dan rendering `pdf-lib` / `puppeteer-core`.
4. **Boundary D (Perangkat Lokal Offline):** Basis data WatermelonDB dan Capacitor Preferences di perangkat pengguna.

## 2. Matriks Ancaman & Mitigasi

| ID | Vektor Ancaman (STRIDE/OWASP) | Dampak | Mitigasi Wajib di `webmoduler1` | Modul / File Kontrol |
| :--- | :--- | :--- | :--- | :--- |
| **T-01** | **Bypass `proxy.js` / IDOR Admin** | Admin modul A memanggil aksi modul B atau menghapus akun dirinya sendiri / Superadmin terakhir. | Verifikasi `rbac-guard.js` di setiap Server Action + guard anti-self-delete & anti-last-superadmin-delete + strict Supabase RLS. | `src/security/rbac-guard.js`, `admin-rbac.action.js` |
| **T-02** | **Manipulasi Status / Kuota Anggota Formulir** | Responden mengirim `status: 'valid'` atau mem-bypass batas maksimal anggota di klien. | RLS memaksa `status = 'pending'`; `validateDynamicAnswers` memvalidasi ulang `min_members`, `max_members`, dan panjang teks di sisi server. | `public-submit.action.js`, `form.schema.js` |
| **T-03** | **Upload Malware / Polyglot Bukti & Background** | Eksekusi skrip atau EXIF berbahaya di bucket Storage. | Cek *magic bytes* via `file-type`, batas ukuran ketat, re-encode ulang ke WebP (strip EXIF) via `sharp`. | `file-validator.js`, `image-processor.service.js` |
| **T-04** | **SSRF / Pemblokiran Pratinjau PDF** | SSRF saat render HTML atau gagal tampilnya PDF di `<iframe>`. | Blokir jaringan eksternal di `pdf-sandbox.js`; pratinjau PDF lokal memakai `Blob` (`blob:` URL) dengan CSP ketat `frame-src 'self' blob:; object-src 'self' blob:` dan tetap mempertahankan `frame-ancestors 'none'`. | `csp-headers.js`, `PrintPreviewDialog.jsx` |
| **T-05** | **Penghapusan Liar / Data Yatim Lintas Modul** | Saldo kas dan jurnal tidak sinkron setelah penghapusan sebagian. | Trigger memblokir `DELETE` langsung; penghapusan hanya lewat RPC atomik `SECURITY DEFINER` (`app.allow_hard_delete`) dengan snapshot wajib ke `audit_logs` + tombstone `deleted_records`. | `009_hard_delete_and_tombstones.sql`, `delete-*.action.js` |
| **T-06** | **Pemalsuan / Replay Request ke Webhook GAS** | Penyerang memicu pengiriman spam email rekap atau auto-purge audit log. | Verifikasi header `X-Webhook-Timestamp` (drift ≤ 300 detik) + `X-Webhook-Signature` HMAC-SHA256 (`crypto.timingSafeEqual`) memakai `RECAP_ENDPOINT_SECRET` + rate limiter `webhookGas`. | `src/app/api/webhooks/gas-recap/route.js`, `encryption.js` |
| **T-07** | **Kebocoran Kredensial Cloud & URL Webhook** | Penyerang mencuri kunci Supabase atau URL GAS dari bundle klien. | Kebijakan **Zero `NEXT_PUBLIC_`** di `env.server.js`; seluruh rahasia hanya diakses dari server boundary. | `src/config/env.server.js` |
| **T-08** | **Penghapusan Jejak Audit Tanpa Bukti** | Admin menghapus log untuk menghilangkan jejak aktivitas. | Pembersihan `audit_logs` hanya melalui RPC `purge_audit_logs` yang secara atomik selalu menyisipkan catatan baru `AUDIT_LOGS_PURGED` berisi jumlah baris yang dihapus dan ID aktor. | `011_template_opacity_and_audit_purge.sql`, `audit-log.action.js` |
