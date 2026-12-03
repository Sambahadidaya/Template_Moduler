# Runbook: Integrasi Google Sheets & Google Apps Script (Notifikasi Gmail Otomatis + Rekapan Terjadwal)

Panduan ini menjelaskan cara menghubungkan aplikasi **`webmoduler1`** dengan **Google Sheets** dan **Google Apps Script (GAS)** menggunakan arsitektur **Multi-Webhook** untuk dua kebutuhan utama:
1. **Webhook 1 (`Notify.gs` — Realtime Push):** Mengirim email Gmail otomatis ke Admin sekaligus mencatat baris baru di Google Sheets setiap kali ada responden mengisi formulir publik (misal *Formulir A*).
2. **Webhook 2 (`Recap.gs` — Scheduled Keep-Alive & Recap Pull):** Menembak server website secara berkala agar server tetap hidup (*warm*), mengecek jadwal Auto-Delete Audit Log, meminta server menyusun teks rekapan pendaftar (seminggu terakhir, sebulan terakhir, atau custom hari), lalu mengirimkannya ke Gmail Admin.

---

## 1. Persiapan Kunci Rahasia di `.env.local` & Vercel

Tambahkan variabel **server-only** berikut pada `.env.local` dan **Vercel Project Settings -> Environment Variables** (ingat: **DILARANG** memakai `NEXT_PUBLIC_`):

```env
# URL Web App dari langkah Deploy Notify.gs di bawah
GAS_NOTIFY_WEBHOOK_URL="https://script.google.com/macros/s/AKfycb.../exec"

# Opsional: URL Web App ke-2 jika ingin memisahkan Web App khusus push manual rekap
GAS_RECAP_WEBHOOK_URL=""

# Kunci rahasia bersama untuk tanda tangan App -> GAS (minimal 16 karakter acak)
GAS_SHARED_SECRET="rahasia-hmac-gas-notify-minimal-16-karakter"

# Kunci rahasia bersama untuk tanda tangan Recap.gs -> /api/webhooks/gas-recap (minimal 16 karakter acak)
RECAP_ENDPOINT_SECRET="rahasia-hmac-recap-endpoint-minimal-16-karakter"
```

---

## 2. Setup Google Sheets & Proyek Google Apps Script

1. Buka [Google Sheets](https://sheets.new) menggunakan akun Gmail yang akan menjadi pengirim notifikasi, lalu beri nama misalnya **`Database Log & Notifikasi WebModuler1`**.
2. Klik menu **Extensions (Ekstensi)** -> **Apps Script**.
3. Ubah nama proyek Apps Script menjadi **`WebModuler1 Gmail Webhook`**.

### Langkah 2A — Pasang File Pertama (`Notify.gs`)
1. Ubah nama file bawaan `Code.gs` menjadi **`Notify.gs`**.
2. Buka file [docs/appscript/Notify.gs](../appscript/Notify.gs) dari repository ini, salin seluruh kodenya, dan tempelkan ke dalam `Notify.gs`.
3. Tekan `Ctrl + S` untuk menyimpan.

### Langkah 2B — Pasang File Kedua (`Recap.gs`)
1. Di panel kiri editor Apps Script, klik tombol **`+` (Add a file)** -> pilih **Script**.
2. Beri nama **`Recap`** (otomatis menjadi `Recap.gs`).
3. Buka file [docs/appscript/Recap.gs](../appscript/Recap.gs) dari repository ini, salin seluruh kodenya, dan tempelkan ke dalam `Recap.gs`.
4. **Penting:** Jika berada dalam satu proyek Apps Script yang sama dengan `Notify.gs`, hapus atau beri komentar fungsi `doPost(e)` di bagian paling bawah `Recap.gs` (karena satu proyek Apps Script hanya memerlukan satu fungsi `doPost(e)` yang sudah ada di `Notify.gs`). Jika Anda membuat proyek Apps Script terpisah khusus rekap, biarkan `doPost(e)` di `Recap.gs` tetap aktif.
5. Tekan `Ctrl + S` untuk menyimpan.

---

## 3. Isi Script Properties di Google Apps Script

1. Di bilah kiri editor Apps Script, klik ikon **Project Settings (Roda Gigi ⚙)**.
2. Gulir ke bagian paling bawah **Script Properties** -> klik **Add script property**.
3. Tambahkan 3 properti berikut:

| Property | Value |
| :--- | :--- |
| `GAS_SHARED_SECRET` | Isi sama persis dengan nilai `GAS_SHARED_SECRET` di `.env` |
| `APP_RECAP_WEBHOOK_URL` | `https://domain-anda.vercel.app/api/webhooks/gas-recap` |
| `RECAP_ENDPOINT_SECRET` | Isi sama persis dengan nilai `RECAP_ENDPOINT_SECRET` di `.env` |

4. Klik **Save script properties**.

---

## 4. Deploy Web App & Berikan Izin Gmail

1. Kembali ke tampilan **Editor (`< >`)** di Apps Script.
2. Klik tombol biru **Deploy** di kanan atas -> pilih **New deployment**.
3. Klik ikon roda gigi di samping *Select type* -> pilih **Web app**.
4. Isi konfigurasi berikut:
   - **Description:** `Webhook Notifikasi Gmail v1`
   - **Execute as:** **`Me`** (alamat Gmail Anda)
   - **Who has access:** **`Anyone`** *(agar server Vercel dapat mengirim POST tanpa terhalang layar login Google)*
5. Klik **Deploy** -> klik **Authorize access**:
   - Pilih akun Gmail Anda -> klik **Advanced** -> klik **Go to WebModuler1 Gmail Webhook (unsafe)** -> klik **Allow** (mengizinkan pengiriman Gmail & penulisan Google Sheets).
6. Salin **Web app URL** (`https://script.google.com/macros/s/.../exec`).
7. Tempelkan URL tersebut ke `GAS_NOTIFY_WEBHOOK_URL` pada Vercel / `.env.local` (atau langsung pada kolom **URL Web App Notify.gs** di halaman `/setting/notifications`).

---

## 5. Pasang Time-Driven Triggers untuk Rekapan Otomatis & Keep-Alive

Agar `Recap.gs` berjalan otomatis menjaga server tetap hidup dan mengirim rekapan terjadwal:

1. Di bilah kiri editor Apps Script, klik ikon **Triggers (Jam Alarm ⏰)**.
2. Klik tombol **+ Add Trigger** di kanan bawah:

### Trigger A — Menjaga Server Hidup & Cek Auto-Delete Audit Log
- **Choose which function to run:** `keepServerAliveAndCheckAudit`
- **Select event source:** `Time-driven`
- **Select type of time based trigger:** `Minutes timer` (pilih `Every 15 minutes` atau `Every 30 minutes`) — atau `Hour timer` (`Every hour`).
- Klik **Save**.

### Trigger B — Mengirim Rekapan Pendaftar ke Gmail Admin
- Klik **+ Add Trigger** lagi:
- **Choose which function to run:** `pullAndSendScheduledRecap`
- **Select event source:** `Time-driven`
- **Select type of time based trigger:**
  - Pilih **`Week timer`** (misal setiap hari Senin pukul 08:00–09:00) untuk rekap mingguan, **ATAU**
  - Pilih **`Month timer`** (misal tanggal 1 setiap bulan) untuk rekap bulanan, **ATAU**
  - Pilih **`Day timer`** bila Anda menggunakan rentang hari kustom di dashboard.
- Klik **Save**.

---

## 6. Konfigurasi & Pengujian dari Halaman Dashboard

1. Pastikan migrasi **`012_notification_settings.sql`** sudah dijalankan di Supabase SQL Editor.
2. Buka aplikasi dan masuk ke menu **Pengaturan & Keamanan -> Notifikasi & Webhook GAS (`/setting/notifications`)**.
3. Isi **Daftar Alamat Gmail Admin Penerima** (pisahkan dengan koma bila lebih dari satu).
4. Centang **Aktifkan pengiriman Gmail otomatis setiap ada responden baru**:
   - Biarkan **Pantau Semua Formulir Publik** tercentang, atau matikan centang tersebut untuk memilih formulir tertentu saja (misal hanya *Formulir A*).
5. Centang **Aktifkan pengiriman Rekapan Pendaftar Otomatis** dan pilih cakupan periode (**Seminggu Terakhir**, **Sebulan Terakhir**, atau **Custom Rentang Hari**).
6. Klik **Simpan Pengaturan**.
7. Klik tombol **Kirim Tes Notifikasi** dan **Kirim Rekapan Sekarang** -> periksa kotak masuk Gmail Admin serta tab `Log_Pendaftaran` pada Google Sheets Anda.

---

## 7. Troubleshooting Umum
- **HTTP 302 / HTML Login Google saat Tes:** Pastikan pada saat Deploy Web App di Apps Script, bagian *Who has access* disetel ke **`Anyone`** (bukan *Only myself*). Setiap kali mengubah kode GAS, gunakan **Deploy -> Manage deployments -> Edit -> Version: New version -> Deploy**.
- **HTTP 401 `Tanda tangan HMAC tidak valid` pada `Recap.gs`:** Pastikan nilai `RECAP_ENDPOINT_SECRET` di Script Properties Google Apps Script sama persis (tanpa spasi tambahan) dengan `RECAP_ENDPOINT_SECRET` di Vercel Environment Variables.
- **Email tidak terkirim padahal status `ok: true`:** Periksa kuota harian `GmailApp` (akun Gmail gratis memiliki kuota ~100 penerima email/hari; Google Workspace hingga 1.500 penerima/hari).
