# Migrasi temuan inspeksi lama ke C4A wilayah

Tanggal: 27 Nov 2026 · Status: dibangun, menunggu dry-run dan unggah PHP

Revisi atas spec 2026-11-14-c4a-sinkron-uiw-design.md bagian 9 ("data lama tidak dikirim, tidak ada migrasi"): temuan lama terpilih kini ikut dikirim.

## Alur (keputusan Master Guswan 27 Nov 2026)
Tahap 1, uniqueid (`ADMIN_migrasiC4AUniqueid`):
1. Sumber: `db_temuan_inspeksi`, kolom H (`tim`) selain tim Inspeksi Gardu (nama diawali "inspeksi gardu", huruf besar diabaikan), belum bertaut C4A, tidak batal.
2. Jenis temuan: daftar 19 jenis di `MIGRASI_C4A_JENIS_BAWAAN_` (dicocokkan menurut nama), dikurangi `MIGRASI_C4A_KECUALI_BAWAAN_` (Akar Merambat, 1 Arrester Tidak Ada). Script Property `MIGRASI_C4A_JENIS` / `MIGRASI_C4A_KECUALI` (id atau nama, koma) menggantikan. Jenis yang belum dipetakan ke kategori UIW (`db_Jenis_Temuan.uiw_*`) dilewati.
3. Temuan yang uniqueid-nya kosong diberi 8 hex unik; yang sudah punya tetap memakainya. Hanya `uniqueid` yang ditulis (tanpa `c4a_id`), jadi belum ada yang masuk antrean wilayah (antrean mensyaratkan `c4a_id` + `uniqueid`).
4. Hostinger: aksi baru `isi_uniqueid` di `internal_inspeksi.php` (idempoten; uniqueid lain = 409 `UNIQUEID_SUDAH_ADA`; dipakai temuan lain = 409 `UNIQUEID_BENTROK`). Sheet: `ubahBaris_`.

Tahap 2, kirim ke wilayah (`ADMIN_migrasiC4AKirim`):
5. Baca sheet Temuan di file wilayah (`bacaIdTemuanUiw_`, salinan sementara, file asli tidak disentuh). Temuan yang uniqueid-nya SUDAH ada di sana dilewati: tidak disalin, tidak ditautkan, tidak menimpa. Bila file tidak terbaca, tahap berhenti dengan galat.
6. SEMUA realisasi (`insjar_realisasi`, header AKTIF, tim bukan Inspeksi Gardu, penyulang dan section terisi) masuk, dengan atau tanpa temuan (revisi 27 Nov 2026: sebelumnya hanya kelompok yang punya temuan). Kelompok = tanggal + penyulang + section. Baris yang tidak lengkap dihitung di `dilewati.realisasiTidakLengkap`.
7. Tiap kelompok mendapat satu laporan `c4a_laporan` sintetis (`dibuat_oleh = MIGRASI`, SELESAI, `metode_jarak = REALISASI`, `jarak_km` = jumlah `total_tiang` x `LAP_KMS_PER_TIANG_` = 0,05, `user_id` = `dibuat_oleh` realisasi / temuan pertama). Laporan yang sudah ada tetapi kmnya berbeda (realisasi bertambah) diperbarui; `jumlah_temuan` hanya bertambah sebanyak temuan yang baru ditautkan. Km sama dan tanpa temuan baru = tidak ada pekerjaan, jadi tahap aman diulang.
8. Temuan yang uniqueid-nya belum ada di wilayah ditautkan (`c4a_id`; Hostinger lewat `tautan_c4a`). Pemicu 5 menit antrean UIW (1203) lalu menulis Inspeksi, KMS (hasil realisasi), dan Temuan ke file wilayah; km yang berubah mengubah sidik sehingga KMS dikirim ulang.
9. Hasil C4A (1206) mengeluarkan laporan `REALISASI` sepenuhnya (km, jumlah laporan, aktivitas pegawai): realisasi yang sama sudah dihitung sebagai Tim Inspeksi.

## Pakai
- `ADMIN_migrasiC4ADryRun`: hanya baca, mencakup kedua tahap. Log memuat hanya jenis dan tim yang dimigrasikan, jumlah per tahap, dan baris PERIKSA (nama jenis tanpa temuan).
- `ADMIN_migrasiC4AUniqueid`: tahap 1. Berhenti sebelum 4 menit; ulangi sampai `sisa = 0`.
- `ADMIN_migrasiC4AKirim`: tahap 2. Ulangi sampai `sisa = 0`. Boleh dijalankan tanpa tahap 1 (uniqueid yang kosong dibuat saat menautkan).
- Belum ada: sinkron otomatis realisasi baru (setelah migrasi). Realisasi yang masuk sesudahnya baru ikut bila `ADMIN_migrasiC4AKirim` dijalankan lagi.
- Urutan penerapan: unggah `hosting/sisi-api/internal_inspeksi.php` + `inspeksi_umum.php` ke hosting (aksi `isi_uniqueid` baru), `clasp push`, dry-run, tahap 1, periksa, tahap 2.

## Batas
- Kode: `backend/src/modules/12_C4A/1207_C4A_Migrasi.js`, `1204_UIW_File.js` (`bacaIdTemuanUiw_`). Tes: `tests/migrasiC4a.test.js`; tes PHP `isi_uniqueid` di `tests/inspeksi-php.test.js` (butuh PHP_BIN, belum dijalankan).
- Temuan yang sudah ada di wilayah tidak lagi diperbarui oleh SiSi (mis. status tindak lanjut), karena tidak pernah ditautkan.
- Titik awal / akhir laporan kosong. Petugas di file UIW diambil dari `dibuat_oleh` temuan; nama kosong di `db_Users` membuat baris Inspeksi berstatus PERLU_DATA.
- Laporan migrasi dikenali dari `dibuat_oleh = MIGRASI`; temuan yang sudah bertaut ditolak tautan ulang ke `c4a_id` lain (`C4A_SUDAH_TERTAUT`).
