# Ubah pekerjaan WO sebelum Selesai + pesan FIELD_WAJIB menyebut isian: rancangan

Tanggal: 30 Nov 2026. Pemohon: Master Guswan. Status: DISETUJUI (pendekatan B dipilih Master 30 Nov 2026). Sudah dikerjakan.

## 1. Maksud dan alasan

Petugas tim tindak lanjut (ROW / HARTEK / YANDAL) mengisi WO lalu mengirim ke server; sebagian kiriman ditolak
`FIELD_WAJIB`. Aplikasi hanya menampilkan "Ada isian wajib yang masih kosong", tanpa nama isian, dan setelah semua
foto (termasuk Sesudah) diambil tombol Ubah hilang, sehingga isian tidak bisa diperiksa atau diperbaiki sebelum
petugas menekan Selesai.

Dua sebab yang ditemukan:

1. Server sebenarnya mengirim nama isian yang kosong (`SisiError_('FIELD_WAJIB', <nama isian>)` →
   `0103_Router.js` `KODE_VALIDASI_KOLOM_` → jawaban `kolom` → `ApiException.kolom`), tetapi `pesanWo(kode)` di
   `wo_bantu.dart` membuang `kolom` sehingga pesan jadi umum.
2. Kunci ubah terlalu cepat: `ubahPekerjaanWo_` (0708_TindakLanjut_Tim.js) menolak `FOTO_SEBELUM_BELUM_ADA` dan
   `FOTO_SESUDAH_SUDAH_ADA`; `_bisaUbah` di `wo_tim_screen.dart` memakai syarat foto yang sama. Begitu foto Sesudah
   ada (data lengkap), tombol Ubah hilang.

## 2. Tujuan, bukan-tujuan, anti-tujuan

Tujuan: petugas bisa membuka dan memperbaiki isian pekerjaan DRAFT kapan saja sebelum WO Selesai, dan pesan
`FIELD_WAJIB` menyebut isian yang harus dilengkapi sehingga penyebab penolakan terlihat langsung di kartu pekerjaan.

Bukan-tujuan: mengubah aturan foto wajib saat Selesai; mengubah alur realisasi tim; menambah endpoint hapus foto;
mengizinkan ubah sesudah WO Selesai.

Anti-tujuan: pekerjaan yang sudah masuk realisasi (status TERCATAT) bisa diubah; foto tertimpa tanpa jejak;
kompatibilitas APK lama rusak (kode galat lama tetap dikenali).

## 3. Batasan

Aturan server adalah penentu. APK lama (belum update) tetap bisa mengirim `ubahPekerjaanWo` dan diterima; APK baru
tidak butuh server baru untuk menampilkan nama isian karena `kolom` sudah ada di kontrak jawaban.

## 4. Pendekatan yang dipertimbangkan

- A. Hanya melonggarkan kunci ubah. Cepat, tetapi saat `FIELD_WAJIB` muncul petugas tetap tidak tahu isian mana.
- **B. A + pesan menyebut nama isian (dipilih Master).** Memakai `kolom` yang sudah dikirim server; tidak ada
  perubahan kontrak; risiko audit baru nol.
- C. B + wajib potret ulang foto Sesudah bila isian inti berubah. Perlu endpoint hapus foto per slot dan alur antrean
  baru di HP; pekerjaan besar, tidak diambil sekarang.

## 5. Keputusan yang berlaku

1. `ubahPekerjaanWo_` (backend): syarat = pekerjaan milik tim, status DRAFT, WO DIKERJAKAN (`wajibBolehKerjaWo_`),
   revision cocok. Cek foto Sebelum / Sesudah DIHAPUS.
2. `_bisaUbah` (HP): tombol Ubah tampil bila `_bisaKerja(t)` dan status pekerjaan DRAFT.
3. Foto tidak ikut berubah. Kartu pekerjaan menampilkan catatan "Isian masih bisa diubah sampai WO Selesai; foto
   tidak ikut berubah." bila pekerjaan sudah punya foto. Pengganti foto = hapus pekerjaan lalu catat ulang.
4. Pesan galat: `pesanWo(kode, {kolom})`. Bila `kode == FIELD_WAJIB` dan `kolom` ada →
   `Isian wajib '<label>' masih kosong. Lengkapi lalu simpan lagi.` Label dari peta `labelIsianWo`
   (`koordinat`, `diameter`, `sectionId`, `nomorTiang`, `jenisId`, `jumlah`, `rincian`, `namaPekerjaan`,
   `pekerjaanLainnya`, `lat`, `lng`, `alasan`, `daerah`, `jumlahGawang`, `tlId`, ...). Tanpa `kolom` → pesan umum lama.
5. `wo_store` meneruskan `e.kolom` saat menyimpan galat op; layar Penerusan WO dan lihat foto server ikut memakainya.
6. Sesudah WO Selesai pekerjaan tetap terkunci (`WO_SUDAH_SELESAI`), karena sudah masuk realisasi tim.

## 6. Berkas yang berubah

- `backend/src/modules/07_Inspeksi/0708_TindakLanjut_Tim.js` — `ubahPekerjaanWo_` tanpa cek foto.
- `mobile/lib/features/wo/wo_bantu.dart` — `labelIsianWo` + `pesanWo(kode, {kolom})`.
- `mobile/lib/features/wo/wo_store.dart` — `pesanWo(e.kode, kolom: e.kolom)`.
- `mobile/lib/features/wo/wo_tim_screen.dart` — `_bisaUbah` tanpa syarat foto, catatan di kartu pekerjaan.
- `mobile/lib/features/wo/wo_penerusan.dart`, `wo_foto_server.dart` — galat ikut menyebut isian.
- `tests/backend.test.js` — tes ubah (boleh tanpa foto, boleh sesudah foto Sesudah, tetap terkunci sesudah Selesai).
- `mobile/test/wo_store_test.dart` — pesan `FIELD_WAJIB` menyebut isian.

## 7. Yang tersisa untuk pembangun

- Bila kelak ingin audit stempel foto selalu cocok (pendekatan C): tambah action hapus foto per slot + dialog
  "ambil ulang foto Sesudah" saat isian inti berubah.
- APK baru perlu dibangun ulang agar perubahan pesan & tombol Ubah sampai ke HP petugas.
