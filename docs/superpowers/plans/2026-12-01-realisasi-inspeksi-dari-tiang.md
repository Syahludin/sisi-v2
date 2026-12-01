# Rencana: realisasi Inspeksi Jaringan dihitung dari tiang (usulan 1 Des 2026)

Status: **rencana, menunggu persetujuan Ketua**. Source code belum disentuh.
Desain: `docs/superpowers/specs/2026-12-01-realisasi-inspeksi-dari-tiang-design.md`.

## Keputusan Ketua (sudah dijawab)

1. Panjang = **jumlah jarak**, dihitung seperti mengukur jarak C4A (jarak rute/jalan, dijumlahkan per bagian rute).
2. Tiang yang dihitung = **tiang yang diinspeksi hari itu** (tanggal realisasi).
3. Pembagian realisasi **nanti dibuat per segmen**; tahap ini hitungan mengikuti section yang tercatat di baris realisasi.
4. Tiang **tanpa koordinat = realisasi ditolak**, harus diperbaiki koordinatnya lebih dulu (server menyebut tiang mana).
5. `total_tiang` = **dihitung dari realisasi** (jumlah tiang yang diinspeksi).

## Rancangan hitungan

- Sumber tiang: baris tiang yang diinspeksi tim pada tanggal realisasi untuk penyulang + section realisasi itu
  (`db_Tiang` / MySQL `tiang_tiang`: `data_awal_pada` atau `verifikasi_terakhir` bertanggal itu, plus tiang baru dari lapangan tanggal itu).
- Urutan: `tiang_sirkuit.posisi`, cadangan `nomor_tiang`.
- Jarak: seperti C4A - Maps DirectionFinder mode DRIVING, titik awal = tiang pertama, tujuan = tiang terakhir,
  tiang di antaranya jadi waypoint (maks 23, dipilih merata bila lebih; bila lebih banyak, rute dipecah beberapa
  bagian berurutan lalu dijumlahkan). Hasil = jumlah legs distance, km 3 desimal.
- Metode: `RUTE_JALAN`; bila Directions gagal - status `GAGAL`, dicoba lagi putaran berikutnya (pola `prosesJarakC4A_`).
- `koordinat_akhir` header realisasi = koordinat tiang terakhir. `koordinat_awal` tetap seperti sekarang.

## Tugas

**T1 - Kolom baru** (`0703_InsJar.js`)
- `insjar_realisasi` + `panjang_km`, `metode_panjang`, `status_panjang`, `tiang_awal_id`, `tiang_akhir_id`.
- `ADMIN_siapkanSheetInsJar` menambah kolom (cadangan sheet dulu). Tes skema + tes hitung.

**T2 - Fungsi hitung** (modul baru `0713_InsJar_Panjang.js`)
- `tiangInspeksiRealisasi_` -> daftar tiang + penolakan bila ada yang tanpa koordinat (`TANPA_KOORDINAT` + daftar nomor tiang).
- `hitungPanjangRealisasi_` -> rute bertahap + jumlah; `prosesPanjangInsJar_` untuk antrean GAGAL/MENUNGGU.
- `total_tiang` diisi jumlah tiang yang dipakai.

**T3 - Endpoint**
- `hitungRealisasiInsJar` (admin, ubah: true): hitung satu realisasi; menolak bila koordinat kurang.
- `getRealisasiInsJar` / rekap mengirim `panjangKm`, `metodePanjang`, `statusPanjang`, `tiangAwal`, `tiangAkhir`.

**T4 - PHP (staging & jalur HP)**
- `hosting/sisi-api/inspeksi_umum.php` (modul inspeksi terkait): versi PHP menyimpan kolom yang sama.
- Jarak rute jalan butuh Google Directions API key di `config.php`. Bila tidak ada key -> tolak dengan pesan jelas,
  atau fallback jumlah jarak garis lurus dengan `metode_panjang = GARIS` (perlu keputusan Ketua).

**T5 - Tampilan**
- Web rekap realisasi: kolom "Panjang (km)" + metode + tombol "Hitung dari tiang".
- HP: panjang pada kartu realisasi + tombol hitung (admin/tim); keterangan "dihitung dari N tiang (pertama-terakhir)".

**T6 - Uji & rilis**
- `npm run test`, `npm run test:web`; tes unit hitung (tanpa koordinat, tiang < 2, waypoint > 23).
- Deploy staging dulu, uji satu penyulang, lalu production setelah disetujui.

## Yang perlu diputuskan sebelum T1

a. Hitungan dijalankan otomatis saat realisasi ditutup, atau tombol admin/tim?
b. PHP tanpa API key rute: tolak, atau fallback garis lurus (metode GARIS)?
c. Tiang yang dipakai: semua tiang bertanggal itu untuk penyulang+section, atau hanya yang diisi anggota tim realisasi itu?
