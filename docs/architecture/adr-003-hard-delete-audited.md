# ADR-003: Penghapusan Permanen Berantai Ter-Audit (Controlled Cascade Hard-Delete)

- **Status:** Accepted (Supersedes strict no-delete rule on operational records by explicit product requirement)
- **Repository:** `webmoduler1`
- **Lingkup:** Integritas Lintas Modul (`form`, `finance`, `accounting`, `setting`) & Sinkronisasi Offline

## 1. Konteks
Pada desain awal, seluruh transaksi `finance_transactions` dan jurnal terposting (`journal_entries`, `adjusting_entries`, `correcting_entries`) dikunci tanpa fitur hapus. Dalam operasional nyata, administrator berwenang membutuhkan kemampuan menghapus data salah input atau data uji secara bersih, dengan syarat:
1. Tidak meninggalkan data yatim (*orphan*) yang merusak keseimbangan antara daftar transaksi Finance, Jurnal Akuntansi, Buku Besar, Laporan Keuangan, dan Data Responden Formulir.
2. Menampilkan dialog peringatan eksplisit berisi daftar seluruh halaman/entitas yang ikut terdampak sebelum penghapusan dieksekusi.
3. Tetap meninggalkan jejak akuntabilitas keamanan di `audit_logs`.

## 2. Keputusan Arsitektur
1. **GUC Transaksi Lokal Terkontrol (`app.allow_hard_delete` & `app.allow_audit_purge`):**
   - Trigger `prevent_immutable_mutation()` dan `prevent_posted_journal_mutation()` tetap memblokir setiap perintah `DELETE` langsung dari klien maupun query biasa.
   - Penghapusan hanya diizinkan di dalam fungsi PostgreSQL `SECURITY DEFINER` (`009_hard_delete_and_tombstones.sql` & `011_template_opacity_and_audit_purge.sql`) yang menyetel `PERFORM set_config('app.allow_hard_delete', 'on', true)` secara lokal dalam satu transaksi atomik dan hanya dapat dipanggil oleh `service_role` setelah lolos `rbac-guard.js` dan `rate-limiter.js`.
2. **Kaskade Dua Arah Atomik:**
   - Menghapus **Transaksi Finance** otomatis menghapus Jurnal Umum & Jurnal Koreksi terkait serta (bila berasal dari formulir) menghapus baris Responden Formulir beserta file bukti bayar di Supabase Storage.
   - Menghapus **Jurnal Umum** yang terhubung ke transaksi Finance otomatis menjalankan kaskade yang sama ke Finance dan Responden Formulir.
   - Menghapus **Responden Formulir** otomatis menghapus Transaksi Finance dan Jurnal Akuntansi terkait.
3. **Pratinjau Dampak (`preview_delete_impact`) & Snapshot Audit:**
   - Sebelum penghapusan, UI memanggil RPC `preview_delete_impact` untuk merinci halaman mana saja yang ikut berubah pada `ConfirmDeleteDialog.jsx`.
   - Snapshot JSON dari entitas yang dihapus dicatat ke `audit_logs` (`HARD_DELETE_*`).
4. **Tombstone Sinkronisasi Offline (`deleted_records`):**
   - Setiap ID yang dihapus dicatat ke tabel `public.deleted_records` agar `pullChangesAction` pada `src/actions/sync.action.js` mengirimkan daftar `deleted: [ids]` ke WatermelonDB klien sehingga perangkat offline ikut bersih.

## 3. Konsekuensi
- Konsistensi matematis antara Kas Finance, Jurnal, Buku Besar, Neraca Saldo, Neraca Lajur, dan Laporan Keuangan selalu terjaga 100% setelah penghapusan.
- Pembersihan `audit_logs` sendiri dikendalikan terpisah di halaman `/setting/audit` (`purge_audit_logs`) dan selalu menyisakan minimal 1 baris penanda `AUDIT_LOGS_PURGED`.
