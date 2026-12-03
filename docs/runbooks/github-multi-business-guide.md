# Panduan Pemakaian GitHub Multi-Bisnis (Template `upstream` & Repo Bisnis `origin`)

Repository **`webmoduler1`** dirancang sebagai **Master Template** yang dapat digunakan untuk banyak bisnis/organisasi berbeda secara bersamaan tanpa saling mengganggu data, branding, tema warna, maupun deployment produksi.

---

## 1. Konsep Arsitektur 2 Remote Git

Setiap proyek bisnis lokal di komputer Anda memiliki **2 cabang remote Git**:
1. **`upstream` (Repository Template `webmoduler1`):** Sumber pembaruan fitur, perbaikan bug, keamanan, dan migrasi SQL baru. Anda hanya melakukan **`git pull upstream main`** dari sini.
2. **`origin` (Repository Bisnis Spesifik):** Repository GitHub milik masing-masing bisnis (misal: `bisnis-klinik`, `bisnis-event`, `bisnis-koperasi`) yang terhubung ke proyek **Vercel** dan **Supabase** milik bisnis tersebut.

```mermaid
flowchart TD
    T["GitHub: webmoduler1 (Master Template / upstream)"]
    B1["GitHub: repo-bisnis-a (origin Bisnis A)"]
    B2["GitHub: repo-bisnis-b (origin Bisnis B)"]
    V1["Vercel + Supabase Bisnis A"]
    V2["Vercel + Supabase Bisnis B"]

    T -- "git pull upstream main" --> B1
    T -- "git pull upstream main" --> B2
    B1 -- "git push origin main" --> V1
    B2 -- "git push origin main" --> V2
```

---

## 2. Batas Kepemilikan File (Agar `git pull` Bebas Konflik)

| Kategori | Lokasi Folder / File | Aturan Pengelolaan |
| :--- | :--- | :--- |
| **Khusus Tiap Bisnis (Aman dari Timpaan)** | `src/core/branding/*` (Nama bisnis, logo, favicon)<br>`src/core/theme/theme.js` (Palet warna Light/Dark)<br>`src/core/modules/registry.js` (Modul aktif/nonaktif)<br>`capacitor.config.json`, `vercel.json`, `.env.local` | Diubah sesuai identitas masing-masing bisnis. Dilindungi otomatis oleh `.gitattributes` (`merge=ours`). |
| **Inti Sistem / Template (`upstream`)** | `src/modules/*`, `src/app/*`, `src/ui/*`, `src/components/*`, `src/security/*`, `src/services/*`, `src/supabase/migrations/*` | Dikembangkan terpusat di repository template `webmoduler1`, lalu ditarik ke semua repo bisnis lewat `git pull upstream main`. |

---

## 3. Langkah Awal Membuat Repository Bisnis Baru dari Template

Lakukan langkah ini setiap kali Anda ingin membuka sistem untuk **bisnis baru**:

### Langkah 3.1: Buat Repository Kosong di GitHub
1. Buka GitHub dan klik **New Repository** (contoh nama: `sistem-bisnis-a`, disarankan **Private**).
2. **Jangan** centang *Add a README* atau *.gitignore* (biarkan benar-benar kosong).

### Langkah 3.2: Clone Template & Atur 2 Remote (`upstream` dan `origin`)
Jalankan perintah berikut di terminal (PowerShell / Git Bash):

```bash
# 1. Clone dari repository template utama ke folder bisnis baru
git clone https://github.com/<username-anda>/webmoduler1.git sistem-bisnis-a
cd sistem-bisnis-a

# 2. Ubah nama remote template menjadi 'upstream'
git remote rename origin upstream

# 3. Tambahkan repository bisnis baru sebagai 'origin'
git remote add origin https://github.com/<username-anda>/sistem-bisnis-a.git

# 4. Cek pastikan kedua remote sudah terdaftar
git remote -v
# Hasil yang benar:
# origin    https://github.com/<username-anda>/sistem-bisnis-a.git (fetch/push)
# upstream  https://github.com/<username-anda>/webmoduler1.git (fetch/push)
```

### Langkah 3.3: Aktifkan Pelindung `merge=ours` (Wajib 1 Kali per Folder Lokal)
Agar saat `git pull upstream main` file branding & warna di `src/core/` milik bisnis tidak pernah tertimpa oleh template, jalankan perintah ini **satu kali** di dalam folder bisnis tersebut:

```bash
git config merge.ours.driver true
```

*(Opsional tapi disarankan agar Anda tidak sengaja melakukan `git push` kode bisnis ke repo template):*
```bash
git remote set-url --push upstream DISABLED
```

### Langkah 3.4: Sesuaikan Identitas Bisnis & Push Pertama
1. Edit identitas bisnis pada `src/core/branding/brand.config.js`.
2. Edit warna aksen merek pada `src/core/theme/theme.js` (dan CSS variable di `src/app/globals.css` bila perlu).
3. Atur modul yang diaktifkan pada `src/core/modules/registry.js` *(bila ada modul yang sama sekali tidak dipakai dan Anda ingin menghapus folder rutenya dari `src/app/`, baca panduannya di [module-pages-pattern.md](../architecture/module-pages-pattern.md))*.
4. Simpan dan unggah ke GitHub bisnis:

```bash
git add .
git commit -m "chore: inisialisasi konfigurasi branding dan tema bisnis A"
git push -u origin main
```

5. Hubungkan repository `sistem-bisnis-a` ke proyek **Vercel** baru dan database **Supabase** baru milik Bisnis A sesuai panduan [vercel-serverless-deploy.md](./vercel-serverless-deploy.md).

---

## 4. Cara Mengembangkan Fitur Baru & Menarik Update (`git pull`) ke Semua Bisnis

### A. Saat Mengembangkan Fitur Inti (di Folder `webmoduler1` Template)
Seluruh penambahan fitur modul (`form`, `finance`, `accounting`, `setting`), komponen UI, atau migrasi SQL dilakukan pada folder template **`webmoduler1`**:

```bash
cd webmoduler1
git add .
git commit -m "feat: tambah fitur baru pada modul form dan accounting"
git push origin main
```

### B. Saat Menarik Update Fitur ke Folder Bisnis (`sistem-bisnis-a`)
Buka terminal pada folder bisnis, pastikan tidak ada perubahan lokal yang belum di-commit, lalu jalankan **`git pull`**:

```bash
cd sistem-bisnis-a

# 1. Pastikan working tree bersih
git status

# 2. Tarik dan gabungkan pembaruan terbaru dari template (upstream)
git pull upstream main --no-rebase
```

> **Catatan Penting:** Gunakan `--no-rebase` agar Git menjalankan mekanisme *merge* yang membaca aturan `merge=ours` pada `.gitattributes`, sehingga `src/core/**`, `capacitor.config.json`, dan `vercel.json` milik bisnis tetap utuh 100%.

### C. Checklist Wajib Setelah `git pull upstream main`
1. **Cek apakah ada dependensi `package.json` baru:**
   ```bash
   npm install
   ```
2. **Cek apakah ada file migrasi SQL baru di `src/supabase/migrations/`:**
   ```bash
   git diff HEAD@{1} HEAD --name-only src/supabase/migrations/
   ```
   Jika muncul file SQL baru (misalnya `013_payment_methods_and_form_enhancements.sql`), jalankan isi file SQL tersebut pada **Supabase SQL Editor** milik bisnis tersebut.
3. **Uji aplikasi secara lokal**, lalu kirim ke produksi bisnis tersebut:
   ```bash
   git push origin main
   ```

---

## 5. Penanganan Jika Terjadi Merge Conflict

Jika suatu saat terjadi *conflict* karena Anda pernah mengubah file di luar `src/core/` pada repo bisnis:
1. Buka file yang ditandai konflik di editor, pilih bagian kode yang benar, lalu simpan.
2. Tandai selesai dan lanjutkan commit merge:
   ```bash
   git add <nama-file-yang-konflik>
   git commit -m "chore: selesaikan sinkronisasi dari template upstream"
   git push origin main
   ```
3. Jika ingin membatalkan proses `pull` sebelum di-commit dan kembali ke kondisi semula:
   ```bash
   git merge --abort
   ```
