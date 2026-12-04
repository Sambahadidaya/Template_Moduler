# Runbook: Setup Modul AI Assistant & Remote MCP (`webmoduler1`)

Panduan operasional untuk mengaktifkan dan mengonfigurasi modul **AI Assistant (`/ai`)**, Multi-Provider & Multi-Akun Failover, FAQ/Data Mentah, Finance AI Helper, serta koneksi **Remote MCP** ke ChatGPT, Claude, atau Gemini.

---

## 1. Prasyarat Database
Pastikan migrasi berikut sudah dijalankan pada **Supabase SQL Editor**:
- `src/supabase/migrations/017_ai_assistant_module.sql`

Pastikan juga variabel server-only `ENCRYPTION_MASTER_KEY` (minimal 32 karakter) sudah terisi di `.env.local` / Vercel Environment Variables karena seluruh API Key AI dienkripsi menggunakan **AES-256-GCM**.

---

## 2. Konfigurasi Multi-Provider & Multi-Akun Failover
1. Buka halaman **`/ai/config`**, lalu pilih kartu **Config Provider & Model**.
   - Aktifkan provider yang ingin digabungkan (mis. **OpenAI** di Prioritas `#1` dan **Google Gemini** di Prioritas `#2`).
   - Sesuaikan model aktif serta parameter spesifik provider (`temperature`, `max_completion_tokens` / `maxOutputTokens`, `topP`, `topK`, `reasoning_effort`, dll.).
2. Kembali ke daftar kartu lalu buka **Config API Key & Multi-Akun**.
   - Tambahkan akun pertama (mis. *OpenAI Akun 1*, Prioritas `#1`) dan akun kedua (*OpenAI Akun 2*, Prioritas `#2`).
   - Tambahkan juga akun Gemini (*Gemini Akun 1* `#1`, *Gemini Akun 2* `#2`).
   - Klik tombol **Test** pada masing-masing akun untuk memverifikasi koneksi & latency.
3. Ketika akun #1 habis kuota (HTTP 429/402), sistem otomatis menandainya `Cooldown Kuota` selama durasi pada **Config Advanced** (`quota_cooldown_minutes`) dan langsung berpindah ke akun #2 atau provider prioritas berikutnya.

---

## 3. Mengaktifkan Finance AI Helper & Data Query RBAC
1. Buka **`/ai/config` → Config Route & Integrasi**.
2. Aktifkan **AI Helper pada Input Transaksi Finance**:
   - Buka **`/finance/transactions`** → klik **Input Manual** → buka kotak **Bantuan Input Cepat AI**.
   - Ketik kalimat natural, misal: *"uang masuk 600rb dari pendaftaran atas nama fadli"*.
   - Klik **Analisis AI**, tinjau hasil kategorisasi, lalu klik **Terapkan ke Form (Bisa Diedit)** sebelum menyimpan.
3. Atur sakelar **Akses Query Data Modul dari Chat** (`Finance`, `Accounting`, `Form`, `QR Code`).
   - **Catatan Keamanan RBAC:** Akun admin yang tidak memiliki izin baca (`can_read`) pada suatu modul di `Setting -> Akun Admin & RBAC` akan tetap ditolak secara otomatis dengan pesan penolakan yang diatur pada **Config AI**.

---

## 4. Menghubungkan Remote MCP ke ChatGPT, Claude, atau Gemini
1. Aktifkan sakelar **Aktifkan Endpoint Remote MCP Server** di **`/ai/config` → Config Route & Integrasi**.
2. Buka **`/ai/config` → Config MCP (Remote AI)**.
3. Buat **Personal Access Token (PAT)** baru, pilih scope (`read_only` direkomendasikan) dan daftar tools yang diizinkan, lalu klik **Generate MCP Token**.
4. **Salin token segera** (hanya ditampilkan 1 kali; server hanya menyimpan hash SHA-256).
5. Gunakan URL Endpoint `https://<DOMAIN-ANDA>/api/mcp` dengan header:
   ```http
   Authorization: Bearer wbmcp_<TOKEN_ANDA>
   ```
   atau salin snippet JSON yang tersedia langsung pada panel **Config MCP** ke pengaturan MCP Client di ChatGPT, Claude, atau Gemini.
6. Seluruh pemanggilan tool MCP tercatat di **`/ai/history`** (kategori `mcp_tool`) dan dapat dicabut (Revoke) kapan saja dari panel **Config MCP**.
