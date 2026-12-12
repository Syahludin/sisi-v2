# Rencana: Pengaturan → Master data dropdown

Rujukan desain: `docs/superpowers/specs/2026-12-09-pengaturan-master-data-design.md`
Mockup: `docs/superpowers/specs/mockup/pengaturan-master-data.html`

**Belum satu baris kode aplikasi diubah.** Kerjakan hanya setelah Ketua menyetujui desain dan memilih keputusan §4 (sumber kebenaran).

## T1 — Pustaka master (PHP murni, bisa diuji)

- Berkas baru `hosting/sisi-api/tiang_master.php`.
- Isi: `MASTER_TABEL` (daftar putih: `tiang_ukuran`, `tiang_konstruksi`, `tiang_jaringan`, `db_jenis_peralatan` + kolom wajib/nama/urutan/kunci/prefix), `normalNamaMaster()`, `kunciMasterBaru()`, `cekMaster()`, `barisMaster()`.
- Alasan dipisah: aturan validasi & pembuatan kunci bisa diuji Node sebagai teks, tanpa `php` terpasang di mesin ini.

## T2 — Aksi baca/tulis master (PHP)

- `tiang_aksi_baca.php`: `aksiGetMasterTiang` (daftar tabel + baris, saring `aktif` bila diminta).
- `tiang_aksi_tulis.php`: `aksiSimpanMasterTiang`, `aksiAturUrutanMasterTiang`, `aksiAktifMasterTiang`; daftarkan di `AKSI_TIANG` dengan `ubah => true`; audit `MASTER_UBAH` di `tiang_audit`.
- Perbaiki urutan baca peralatan: `db_jenis_peralatan` dulu, `ins_salinan_master` cadangan (sesuai temuan desain §7).

## T3 — Impor "tambah saja" untuk tabel master

- `impor.php` / `tiang_lib.php`: parameter `mode: 'tambah'` → untuk empat tabel master pakai `INSERT IGNORE` (bukan `ON DUPLICATE KEY UPDATE`), supaya editan web tidak tertimpa.
- Laporan impor menyebut jumlah `ditambah` dan `dilewati (sudah ada)`.
- Default tanpa parameter tetap perilaku lama (kompatibel).

## T4 — Modul murni web

- `web/src/pages/pengaturan/masterData.js`: daftar master + label kolom + validasi nama (dobel, kosong), format urutan, teks status.
- Tes `web/test/masterData.test.js` (ESM, daftarkan di `web/package.json`).

## T5 — UI di halaman Pengaturan

- `web/src/pages/Pengaturan.jsx`: kartu "Master data pilihan (dropdown)" (dua kolom, jatuh satu kolom < 840 px) mengikuti mockup; komponen tabel + form tambah/ubah sebaris; cari, saklar nonaktif, tombol urutan, ubah, nonaktifkan.
- `web/src/pages/pengaturan.css`: gaya `.pg-md-*` dengan warna eksplisit (jangan meminjam `.kd-kartu`).
- Peran non-admin: baca-saja + penjelasan (pola kartu cache).

## T6 — Uji harness sebelum unggah

- `web/harness.jsx`: mode `master` merender kartu master dengan `api` palsu (2 master, 3 baris) untuk memeriksa tabel, form, dan saklar nonaktif tanpa login.
- Bukti: screenshot 1200 px dan 762 px, `window.__err` kosong.

## T7 — Tes & build

- `npm run test` (root, termasuk tes PHP-teks baru), `npm run test:web`, `npm run build:web`.
- Laporkan angka lulus + chunk halaman Pengaturan yang baru.

## T8 — Staging lebih dulu

- Unggah PHP ke `sisi-api-staging`, web ke `/sisi-web-staging/`; buat satu baris percobaan ("12 Meter 200 daN") lewat menu baru; buka form Verifikasi Tiang staging → baris muncul; nonaktifkan → hilang dari pilihan baru, tiang lama tetap terbaca.
- Bukti: tangkapan layar + respons JSON aksi.

## T9 — Production (setelah Ketua setuju hasil staging)

- PHP ke `sisi-api`, web ke `/sisi/`, `index.html` terakhir; diff seluruh `dist` = 0 beda.
- Catat di `docs/pratinjau-mingguan/2026-12-09.md`.

## T10 — Paritas Apps Script (opsional, tertahan deploy)

- `1106_Verifikasi_Tiang.js` (`daftarUkuranTiang_` → `aktifAtauKosong`) dan `1109_Tiang_Hostinger.js` (impor tambah-saja) disamakan; deploy menyusul setelah `clasp login` diperbaiki.

## Keputusan yang dibutuhkan sebelum T2

1. Sumber kebenaran: **A (MySQL, saran)** atau B (tulis ke spreadsheet lewat Apps Script)?
2. Cakupan fase 1: empat master di §3 — cukup, atau tambah/hapus?
3. Hapus = nonaktifkan (tidak ada hapus permanen) — setuju?
4. Jenis kabel & Ukuran mm² ikut dipindah ke master sekarang atau nanti?
5. Hak: ADMIN / ADMIN_ES / SUPER saja?
