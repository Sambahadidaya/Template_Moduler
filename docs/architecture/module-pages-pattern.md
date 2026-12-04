# Panduan Pola `src/modules/<modul>/pages/` & Thin Route Wrapper (`src/app/`)

Dokumen ini menjelaskan standar penempatan halaman modul di **`webmoduler1`** agar arsitektur **Modular Monolith** tetap rapi, mudah dipelihara (*maintainable*), dan fleksibel ketika sebuah modul tidak dipakai pada proyek bisnis tertentu.

---

## 1. Latar Belakang & Tujuan Arsitektur

Pada aplikasi Next.js App Router konvensional, logika halaman (*RBAC guard*, *data fetching*, penyusunan layout, dan pemanggilan komponen) sering menumpuk langsung di dalam `src/app/`. Ketika aplikasi berkembang menjadi *Master Template* multi-bisnis dengan banyak modul (`finance`, `accounting`, `form`, `qrcode`, `setting`), pendekatan tersebut menimbulkan masalah:
1. **Logika modul tersebar di dua tempat** (`src/app/` dan `src/modules/`), sehingga developer harus berpindah-pindah folder saat memelihara satu fitur.
2. **Banyak import berulang di `src/app/`** ke berbagai service, komponen, dan guard.
3. **Membingungkan saat modul tidak dipakai:** Jika sebuah bisnis tidak memerlukan modul tertentu, menghapus folder rute di `src/app/` terasa berisiko karena berisi kode implementasi utama, bukan sekadar penghubung rute.

Untuk mengatasinya, **`webmoduler1`** menerapkan pola **Module-Owned Pages + Thin Route Wrapper**:
- Seluruh kode implementasi halaman disimpan penuh di dalam **`src/modules/<modul>/pages/`**.
- File `page.jsx` di dalam **`src/app/`** hanya berfungsi sebagai **jembatan rute 1 baris (*thin wrapper*)** yang melakukan *re-export* halaman dari modul terkait.

---

## 2. Pembagian Tanggung Jawab Folder di Dalam Modul

Setiap modul di `src/modules/<nama-modul>/` memiliki pemisahan lapisan UI yang tegas:

```text
src/modules/<nama-modul>/
├── manifest.js        # Kontrak rute, label navigasi sidebar, dan aksi RBAC
├── pages/             # [SERVER COMPONENT] Entry halaman utuh (RBAC + fetch data + susunan halaman)
├── views/             # [CLIENT COMPONENT] Orkestrasi state halaman interaktif ('use client')
├── components/        # Komponen UI spesifik modul (tabel, modal, form, editor)
├── actions/           # Next.js Server Actions ('use server') untuk mutasi data
├── services/          # Query & logika bisnis server-side
├── hooks/             # Custom React hooks spesifik modul
└── schemas/           # Validasi Zod bersama (klien & server)
```

| Folder | Jenis Komponen | Tanggung Jawab Utama |
| :--- | :--- | :--- |
| **`src/app/.../page.jsx`** | Next.js Route Entry | **Hanya 1 baris `export { default }`** ke `@modules/<modul>/pages/<NamaPage>`. Tanpa logika bisnis dan tanpa tumpukan `import`. |
| **`src/modules/<modul>/pages/`** | Server Component (`async`) | Memeriksa izin akses (`requirePagePermission`), mengambil data awal dari `services/` secara paralel (`Promise.all`), dan merender kerangka judul halaman beserta `views/` atau `components/`. |
| **`src/modules/<modul>/views/`** | Client Component (`'use client'`) | Mengelola state interaktif tingkat halaman (filter dinamis, tab, sinkronisasi lokal, dsb.). |
| **`src/modules/<modul>/components/`** | Server / Client Component | Potongan antarmuka modular seperti tabel, modal input, atau kartu ringkasan. |

---

## 3. Contoh Standar Implementasi

### A. Implementasi Halaman di Modul (`src/modules/finance/pages/FinanceDashboardPage.jsx`)
```jsx
import { Card } from '@ui/Card';
import { requirePagePermission } from '@security/rbac-guard';
import { getFinanceDashboardSummary } from '@modules/finance/services/cashflow.service';
import { FinanceDashboardView } from '@modules/finance/views/FinanceDashboardView';

export default async function FinanceDashboardPage() {
  const guard = await requirePagePermission({
    moduleId: 'finance',
    pagePath: '/finance',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const summary = await getFinanceDashboardSummary();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-text-primary">Dashboard Keuangan</h1>
        <p className="text-xs text-text-muted">
          Pemantauan arus kas terverifikasi, antrean pembayaran, dan dokumen resmi
        </p>
      </div>
      <FinanceDashboardView
        summary={summary}
        lastRefreshedAt={new Date().toISOString()}
      />
    </div>
  );
}
```

### B. Thin Wrapper di App Router (`src/app/(dashboard)/finance/page.jsx`)
```jsx
export { default } from '@modules/finance/pages/FinanceDashboardPage';
```

> **Catatan Dynamic Route (`[id]` / `[slug]`):** Next.js App Router secara otomatis meneruskan properti `{ params, searchParams }` ke fungsi default yang di-*re-export*, sehingga rute dinamis seperti `src/app/(dashboard)/form/builder/[id]/page.jsx` atau `src/app/(public)/f/[slug]/page.jsx` tetap cukup ditulis 1 baris.

---

## 4. Cara Menambah Halaman Baru pada Modul

Ikuti 3 langkah berikut setiap kali menambahkan halaman baru ke dalam sebuah modul:
1. **Buat komponen halaman di modul:** Buat file `src/modules/<modul>/pages/<NamaHalaman>Page.jsx` lengkap dengan pengecekan `requirePagePermission`.
2. **Buat *thin wrapper* di `src/app/`:** Buat file `src/app/(dashboard)/<modul>/<sub-rute>/page.jsx` berisi satu baris `export { default } from '@modules/<modul>/pages/<NamaHalaman>Page';`.
3. **Daftarkan di `manifest.js` modul:** Tambahkan path rute baru ke array `routes` pada `src/modules/<modul>/manifest.js` agar otomatis muncul di navigasi Sidebar, matriks RBAC Admin, dan dilindungi oleh `src/proxy.js`.

---

## 5. Cara Menonaktifkan atau Menghapus Modul yang Tidak Dipakai

Ketika meng-clone `webmoduler1` untuk bisnis baru yang tidak membutuhkan modul tertentu, tersedia dua pendekatan bersih:

### Opsi A — Nonaktifkan via Registry (*Recommended* agar tetap mudah `git pull upstream`)
Ubah sakelar modul menjadi `enabled: false` pada `src/core/modules/registry.js`:
```js
form: {
  enabled: false,
},
```
- Menu modul otomatis disembunyikan dari Sidebar.
- Seluruh akses URL ke rute modul langsung diblokir oleh `src/proxy.js`.
- File di `src/core/modules/registry.js` terlindungi oleh `.gitattributes` (`merge=ours`) saat menarik update dari `upstream`.

### Opsi B — Hapus Folder Rute di `src/app/` (*Clean App Router Tree*)
Jika tim developer pada proyek turunan ingin pohon rute `src/app/` benar-benar bersih dari modul yang tidak dipakai:
1. Set `enabled: false` pada `src/core/modules/registry.js`.
2. Hapus folder rute modul terkait di `src/app/`:
   - Modul `finance` → hapus `src/app/(dashboard)/finance/`
   - Modul `accounting` → hapus `src/app/(dashboard)/accounting/`
   - Modul `form` → hapus `src/app/(dashboard)/form/` dan `src/app/(public)/f/`
   - Modul `qrcode` → hapus `src/app/(dashboard)/qrcode/`
   - Modul `setting` → hapus `src/app/(dashboard)/setting/`
3. Karena `src/app/` hanya berisi *thin wrapper* 1 baris, penghapusan folder rute di `src/app/` **tidak akan memutus dependensi silang antar-service** (misalnya service COA di `src/modules/accounting/services/` tetap utuh bila masih dibutuhkan internal), sekaligus membuat struktur rute aktif di `src/app/` sangat jelas bagi developer baru.

---

## 6. Halaman yang Tetap Berada Langsung di `src/app/`

Halaman dan file infrastruktur global yang **tidak terikat pada satu modul spesifik** tetap diletakkan langsung di `src/app/`:
- Shell & konfigurasi global: `layout.jsx`, `not-found.jsx`, `error.jsx`, `globals.css`, `manifest.js`, `sw.js`, `favicon.ico`
- Autentikasi: `(auth)/layout.jsx` & `(auth)/login/page.jsx`
- Dashboard Eksekutif lintas-modul: `(dashboard)/layout.jsx`, `(dashboard)/loading.jsx`, `(dashboard)/page.jsx`, serta file `loading.jsx` per segmen
- Fallback luring & webhook eksternal: `offline/page.jsx` & `api/webhooks/gas-recap/route.js`
