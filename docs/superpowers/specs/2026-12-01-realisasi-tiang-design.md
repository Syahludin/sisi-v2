# Desain: sheet realisasi per tiang hasil inspeksi (usulan 1 Des 2026)

Status: **usulan, belum disetujui**. Source code belum disentuh.

## Fungsi sheet

Satu tab baru di spreadsheet **SiSi_InsJar** (bersama insjar_header dan insjar_realisasi) yang mencatat **satu baris per tiang yang diinspeksi**. Dari tab inilah realisasi penyulang mengambil angka: `total_tiang` = jumlah baris, `panjang_km` = jumlah jarak antar baris berurutan (jarak rute, pola C4A), `tiang_awal_id`/`tiang_akhir_id` = baris pertama/terakhir, dan `koordinat_akhir` header = koordinat tiang terakhir.

## Kolom usulan (tab `insjar_tiang`)

| kelompok | kolom |
|---|---|
| kode & tanggal | nomor, kode_header, kode_realisasi, kode_tiang_realisasi (`<kodeRealisasi>-TTI.001`), tanggal, hari, ulp, tim |
| letak di jaringan | penyulang, tier, section, section_id |
| tiang | tiang_id, nomor_tiang, urutan_jalur (posisi sirkuit), urutan_inspeksi (urutan kunjungan petugas) |
| hasil inspeksi | hasil (`BAIK` / `PERLU_PERBAIKAN` / `TIDAK_DITEMUKAN`), keterangan, jumlah_temuan |
| koordinat | lat, lng, akurasi_m, sumber_koordinat (GPS / PETA / ASET) |
| foto | foto_tiang_file_id, foto_tiang_link, foto_kepala_file_id, foto_kepala_link |
| penghubung | `penghubung` (TRUE bila tiang belum TERVERIFIKASI saat dicatat), status_verifikasi_tiang (salinan saat inspeksi), induk_tiang_id, induk_status |
| jarak | jarak_dari_sebelum_m (jarak rute dari baris sebelumnya), jarak_dari_sebelum_metode (`RUTE_JALAN` / `NOL`) |
| kunci | realisasi_id, header_id, tim_id, ditambah kolom audit (dibuat_oleh, diubah_oleh, timestamp, timestamp_update, revision) |

## Alur

1. Petugas memilih realisasi (penyulang + section) lalu menambah tiang yang diinspeksi: pilih/pindai nomor tiang, isi hasil + keterangan + foto, koordinat terisi dari GPS (boleh Pilih di Peta).
2. Server menulis satu baris `insjar_tiang` dengan kode urut per realisasi (`-TTI.001`, `-TTI.002`, ...), mengisi `urutan_jalur` dari posisi sirkuit dan `urutan_inspeksi` dari waktu input.
3. Tiang yang belum TERVERIFIKASI dicatat dengan `penghubung = TRUE` (tetap boleh; realisasi tidak ditolak). Saat tiang itu diverifikasi (modul Verifikasi Tiang), server menautkan induk bila belum ada dan mengubah `penghubung = FALSE`.
4. Tombol **Selesaikan Pekerjaan** pada kartu laporan menandai pekerjaan selesai (tanpa mengambil koordinat). Sesudah itu server menghitung: `total_tiang`, `panjang_km` (jarak jalan antar baris berurutan, dijumlahkan), `tiang_awal_id`, `tiang_akhir_id`, dan mengisi `koordinat_akhir`.
5. Ada baris tanpa koordinat → hitungan ditolak, pesan menyebut nomor tiang yang harus diperbaiki.
6. Rekap realisasi (web + HP) menampilkan panjang (km) dan jumlah tiang dari hasil hitungan, dengan tanda bila masih ada tiang penghubung.

## Keputusan yang perlu dijawab

1. Nama tab: `insjar_tiang` (usulan) atau nama lain yang disukai Ketua?
2. Satu tiang boleh muncul lebih dari satu baris dalam satu hari (mis. diperiksa dua kali / pagi dan sore), atau dikunci satu baris per tiang per realisasi?
3. Jarak per baris (`jarak_dari_sebelum_m`) disimpan juga untuk pemeriksaan manual, atau cukup total panjang di realisasi?
4. Foto memakai slot yang sudah ada (TIANG, KEPALA) atau slot baru khusus inspeksi tiang?
5. Apakah hasil inspeksi tiang memicu pembuatan temuan (db_temuan_inspeksi) otomatis bila `hasil = PERLU_PERBAIKAN`, atau temuan tetap dicatat terpisah seperti sekarang?
