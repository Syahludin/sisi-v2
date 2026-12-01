# Desain: realisasi Inspeksi Jaringan dari tiang yang diinspeksi (usulan 1 Des 2026)

Status: **usulan, belum disetujui**. Tidak ada source code yang diubah.

## Permintaan Ketua (kutipan)

> realisasi inspeksi jaringan menggunakan realisasi dari tiang yang diinspeksi lalu kita tambahkan kolom panjang kms, ini bukan dari total tiang * 0,05 tapi dari jarak perhitungan tiang awal dan tiang akhir, begitu juga koordinat akhir, diambil dari koordinat tiang terakhir mereka inspeksi

## Keadaan sekarang

- `insjar_realisasi` (spreadsheet SiSi_InsJar) menyimpan satu baris per penyulang utama: `penyulang`, `tier`, `section`, `total_tiang`, `jumlah_temuan`.
- `insjar_header` menyimpan `koordinat_awal`, `koordinat_akhir`, `km_awal`, `km_akhir` — diisi manual oleh tim, tidak terhubung ke tiang.
- Data tiang (MySQL `tiang_tiang`, Sheets `db_Tiang`) sudah punya `lat`, `lng`, `nomor_tiang`, `status_verifikasi`, `data_awal_oleh`, `data_awal_pada`, `verifikasi_terakhir`, plus `tiang_sirkuit.posisi` untuk urutan dalam penyulang.
- Jadi saat ini tidak ada hubungan antara realisasi inspeksi jaringan dengan tiang yang benar-benar diinspeksi tim hari itu.

## Usulan alur (pengguna: petugas inspeksi jaringan, admin verifikasi, admin laporan)

1. Petugas mengisi data awal / verifikasi tiang seperti sekarang (foto, koordinat, status). Tiap baris tiang mencatat siapa dan kapan.
2. Saat petugas menutup realisasi penyulang (atau admin menekan "Hitung dari tiang" pada realisasi), server menghimpun tiang yang **diinspeksi tim itu pada tanggal itu** untuk penyulang/section realisasi tersebut.
3. Server mengurutkan tiang menurut urutan jalur (`tiang_sirkuit.posisi`, cadangan `nomor_tiang`).
4. Dihitung:
   - `total_tiang` = jumlah tiang yang diinspeksi (bukan lagi angka manual) — kecuali Ketua memilih tetap manual.
   - `panjang_km` (kolom baru) = jarak **garis lurus** antara koordinat tiang pertama dan tiang terakhir yang diinspeksi (haversine), bukan `total_tiang × 0,05`.
   - `koordinat_akhir` di `insjar_header` = koordinat tiang terakhir yang diinspeksi (menggantikan isian manual).
   - `koordinat_awal` tetap seperti sekarang (atau juga dari tiang pertama — perlu keputusan).
5. Hasil hitungan disimpan ke realisasi (kolom baru `panjang_km`, `tiang_awal_id`, `tiang_akhir_id`) supaya bisa diaudit dari tiang mana angka itu berasal; tiang yang dihitung dicatat agar hitungan ulang tidak menggandakan.
6. Tampilan: kolom "Panjang (km)" pada rekap realisasi di web dan HP, dengan keterangan sumber (dihitung dari tiang, bukan manual).

## Keputusan yang perlu dijawab Ketua

1. **Panjang**: jarak garis lurus tiang awal → tiang akhir saja, atau jumlah jarak antar tiang berurutan (mengikuti jalur)? Permintaan tertulis mengarah ke garis lurus.
2. **Tiang mana yang dihitung**: semua tiang yang diverifikasi tim itu pada tanggal realisasi (termasuk tiang baru dari lapangan), atau hanya yang berstatus Terverifikasi?
3. **Cakupan**: kalau satu realisasi berisi satu section, apakah tiang pertama/terakhir dihitung per section itu, atau seluruh penyulang?
4. **Tiang tanpa koordinat**: dilewati (dan dicatat di peringatan) atau realisasi ditolak sampai koordinat dilengkapi?
5. **total_tiang**: diganti otomatis dari hitungan tiang, atau tetap seperti sekarang dan hanya `panjang_km` yang baru?
6. **koordinat_awal**: ikut diambil dari tiang pertama, atau tetap manual?

## Dampak teknis (perkiraan)

- Backend Apps Script `0703_InsJar.js`: kolom baru `insjar_realisasi` (`panjang_km`, `tiang_awal_id`, `tiang_akhir_id`), fungsi hitung + endpoint (`hitungRealisasiDariTiang`, admin) + `ADMIN_siapkanSheetInsJar` untuk menambah kolom.
- API PHP `tiang_*.php`: pembacaan tiang per penyulang/tanggal bila hitungan dijalankan dari jalur PHP (HP memakai API PHP untuk tiang).
- Web + HP: tampilan kolom panjang, tombol "Hitung dari tiang", keterangan asal angka.
- Migrasi data: realisasi lama tetap memakai angka manual sampai dihitung ulang.
