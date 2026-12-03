# Runbook: Build Android APK via Android Studio (Capacitor)

Panduan ini menjelaskan cara membungkus aplikasi **`webmoduler1`** menjadi file `.apk` / `.aab` menggunakan Capacitor (`@capacitor/core`, `@capacitor/network`, `@capacitor/preferences`, `@capacitor/android`) tanpa mematikan Next.js Server Actions.

## 1. Pola Arsitektur APK (Hybrid Hosted Shell)
Karena `webmoduler1` menggunakan **100% Next.js Server Actions** di Vercel Serverless, proyek **tidak boleh** dikompilasi memakai `output: 'export'`. Sebagai gantinya:
- `capacitor.config.json` diarahkan ke domain HTTPS produksi Vercel melalui `server.url`.
- Aset UI dan halaman di-cache oleh Service Worker `@serwist/next`.
- Data operasional lokal disimpan di **WatermelonDB (SQLite adapter Android)**.
- `@capacitor/network` memantau konektivitas native dan otomatis memicu `src/db/sync-engine.js` saat perangkat kembali daring.

## 2. Konfigurasi `capacitor.config.json`

```json
{
  "appId": "com.webmoduler1.app",
  "appName": "WebModuler1",
  "webDir": "public",
  "server": {
    "url": "https://domain-produksi-anda.vercel.app",
    "cleartext": false,
    "androidScheme": "https"
  },
  "plugins": {
    "SplashScreen": {
      "launchShowDuration": 1200
    }
  }
}
```

## 3. Langkah Inisialisasi & Sinkronisasi

```bash
# 1. Inisialisasi Capacitor (lewati jika capacitor.config.json sudah ada)
npx cap init webmoduler1 com.webmoduler1.app --web-dir public

# 2. Tambahkan platform Android
npx cap add android

# 3. Sinkronisasi plugin & konfigurasi ke folder android/
npx cap sync android

# 4. Buka proyek di Android Studio
npx cap open android
```

## 4. Konfigurasi di Android Studio
1. **Periksa `android/app/src/main/AndroidManifest.xml`:**
   Pastikan izin berikut tersedia:
   - `android.permission.INTERNET`
   - `android.permission.ACCESS_NETWORK_STATE`
   - Set `android:usesCleartextTraffic="false"` (wajib HTTPS).
2. **Build Debug APK (Uji Coba):**
   Menu `Build` -> `Build Bundle(s) / APK(s)` -> `Build APK(s)`.
3. **Build Signed Release APK / AAB (Produksi):**
   Menu `Build` -> `Generate Signed Bundle / APK...` -> buat/pilih file `.jks` Keystore (jangan pernah commit file `.jks` ke Git).

## 5. Checklist Uji Sebelum Distribusi
- [ ] Aplikasi dapat dibuka saat Mode Pesawat aktif (memuat cache PWA + WatermelonDB lokal).
- [ ] Transaksi manual yang dicatat saat offline otomatis tersinkron ke Supabase begitu koneksi menyala.
- [ ] Pratinjau & unduh PDF Kwitansi/Invoice berjalan lancar di WebView Android (menggunakan Blob URL serta tombol fallback *"Buka di Tab Baru"* pada `PrintPreviewDialog.jsx` dan `TemplateCanvasEditor.jsx`).
- [ ] Tidak ada rahasia server (`.env`) yang ikut masuk ke folder `android/app/src/main/assets/`.
