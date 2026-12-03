# Runbook: Multi-Repo Clone & Isolasi Proyek Produksi (`webmoduler1`)

> **Panduan Lengkap Langkah-demi-Langkah:** Untuk alur kerja harian 2 remote (`upstream` template & `origin` bisnis) menggunakan `git pull upstream main --no-rebase`, baca juga **[docs/runbooks/github-multi-business-guide.md](./github-multi-business-guide.md)**.

Panduan ringkas ini memastikan repository template **`webmoduler1`** dapat di-clone ke repository terpisah untuk setiap bisnis/klien baru, sehingga kustomisasi tiap bisnis tetap terisolasi dan aman saat menarik pembaruan dari template.

## 1. Memisahkan Proyek Bisnis Baru dari `webmoduler1`

```bash
# 1. Clone repository template webmoduler1 ke folder bisnis baru
git clone https://github.com/<org>/webmoduler1.git proyek-bisnis-a
cd proyek-bisnis-a

# 2. Ubah remote template menjadi 'upstream' dan arahkan 'origin' ke repo bisnis baru
git remote rename origin upstream
git remote add origin https://github.com/<org>/proyek-bisnis-a.git

# 3. Kunci push ke upstream agar tidak sengaja menimpa template
git remote set-url --push upstream DISABLED

# 4. Aktifkan driver proteksi merge=ours (.gitattributes)
git config merge.ours.driver true

# 5. Push pertama ke repository bisnis baru
git push -u origin main
```

## 2. Batas File Produk vs File Inti

| Kategori | Path File / Folder | Aturan Pengelolaan |
| :--- | :--- | :--- |
| **Milik Bisnis (Unik per Repo)** | `src/core/branding/*`, `src/core/theme/theme.js`, `src/core/modules/registry.js`, `.env.local`, `capacitor.config.json`, `vercel.json` | Bebas diubah per proyek bisnis; dilindungi otomatis dari merge upstream via `.gitattributes`. |
| **Milik Inti (Master Template)** | `src/modules/*` (termasuk `pages/`), `src/app/*` (*thin route wrapper*), `src/ui/*`, `src/security/*`, `src/db/*`, `src/watermelon/*`, `src/proxy.js`, `src/supabase/migrations/*` | Dikembangkan di `webmoduler1`; ditarik ke repo bisnis menggunakan `git pull upstream main --no-rebase`. |

> **Tips Menonaktifkan / Menghapus Rute Modul:** Karena halaman modul di `src/app/` hanya berupa *thin wrapper* 1 baris yang memanggil `src/modules/<modul>/pages/`, Anda dapat menonaktifkan modul melalui `src/core/modules/registry.js` atau bahkan menghapus folder rutenya di `src/app/` tanpa merusak logika internal modul lain. Lihat panduan lengkap di **[docs/architecture/module-pages-pattern.md](../architecture/module-pages-pattern.md)**.

## 3. Proteksi Otomatis via `.gitattributes`
File `.gitattributes` pada root repository telah memuat aturan:

```text
src/core/** merge=ours
capacitor.config.json merge=ours
vercel.json merge=ours
```

Pastikan perintah `git config merge.ours.driver true` sudah dijalankan pada setiap clone lokal repo bisnis.

## 4. Menarik Pembaruan dari Template (`upstream`)

Untuk menarik seluruh fitur & perbaikan terbaru dari template `webmoduler1` ke repo bisnis:

```bash
git pull upstream main --no-rebase
npm install
git push origin main
```

Atau jika hanya ingin memilih satu commit perbaikan spesifik (*selective patch*):

```bash
git fetch upstream
git log upstream/main --oneline -n 10
git cherry-pick <commit-hash>
```

Jangan lupa menjalankan file migrasi SQL baru pada `src/supabase/migrations/` di Supabase SQL Editor bisnis terkait sebelum men-deploy ke produksi.
