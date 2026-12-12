# Desain: Penanda Peralatan di Tiang (Verifikasi Tiang + Data Awal Tiang)

Tanggal: 1 Des 2026 · Peminta: Master Guswan · Status: menunggu persetujuan
Mockup: `docs/superpowers/specs/mockup/verifikasi-tiang-peralatan.html` (web) dan `verifikasi-tiang-peralatan-hp.html` (HP)

## Maksud dan alasan

Satu tiang tidak hanya bisa berisi switching. Di lapangan bisa ada arrester, GSW, IGSW, gardu, atau kombinasi
beberapa sekaligus. Sekarang sistem hanya bisa mencatat satu "peran titik" (tunggal) plus `switching_di_tiang`, jadi
kombinasi peralatan di satu tiang tidak tercatat dan tidak bisa dihitung atau disaring. Tujuannya: ada penanda
"apa saja yang ada di tiang ini" yang diisi saat verifikasi / data awal, tampil di daftar, dan bisa dipakai untuk
laporan.

## Tujuan

- Mencatat beberapa peralatan sekaligus pada satu tiang (per tiang, bukan per penyulang).
- Sumber pilihan = master `db_jenis_peralatan` (yang sudah dipakai Hartek), dengan pemisah pemakaian supaya daftar
  untuk tim inspeksi jaringan tidak sama dengan daftar Hartek.
- Tampil di web (Verifikasi Tiang) dan HP (Data Awal Tiang), serta di daftar tiang satu jalur.
- Ikut terekspor / terbaca laporan lewat data tiang yang sudah ada.

## Bukan tujuan

- Bukan kartu aset per peralatan (tanpa nomor aset / jumlah / foto sendiri per peralatan).
- Tidak mengubah data tiang lama, tidak mengubah angka progres verifikasi.
- Bukan halaman admin baru di web untuk mengelola master (master tetap di Sheet).

## Batasan

- Data master hidup di Sheet (`SiSi_Master`); pengisian id/aktif lewat `ADMIN_lengkapiMaster`.
- `ADMIN_siapkanSheetHartek` hanya menambah kolom di UJUNG; menyisipkan kolom di tengah butuh fungsi migrasi sendiri.
- HP hanya membaca master (petugas memilih), bukan mengubah.
- Aplikasi HP memakai `flutter_map` + ubin OpenStreetMap gratis (`PetaTile.urlOsm`); alamat ubin bisa diganti lewat
  Script Property `PETA_TILE_URL`.

## Pendekatan yang dipertimbangkan

- A. Dua kolom di `db_Tiang` (`peralatan_tiang` = daftar `peralatan_id` dipisah `|`, `peralatan_keterangan`) — dipilih.
- B. Tab baru `db_Tiang_Peralatan` (satu baris per peralatan, bisa beratribut). Paling fleksibel tetapi butuh CRUD,
  sinkronisasi, migrasi, dan mengubah cara baca tiang di HP/web.
- C. Satu kolom keterangan bebas teks. Cepat, tetapi tidak bisa dihitung atau disaring — tidak menjawab kebutuhan.

A dipilih karena yang diminta adalah penanda, bukan aset; tidak menambah beban sinkron dan tidak mengubah bentuk
data tiang.

## Keputusan yang sudah diambil

1. Pemisah pemakaian: kolom `dipakai` di `db_jenis_peralatan`, nilai `HARTEK` / `INSJAR` / `KEDUANYA`.
   **Posisi: disisipkan di antara kolom `aktif` dan `peralatan_id`** (bukan di ujung).
2. Baris lama tanpa nilai `dipakai` dibaca sebagai `HARTEK` (Hartek tidak berubah; daftar inspeksi hanya yang
   ditandai `INSJAR` / `KEDUANYA`).
3. `db_Tiang` menyimpan daftar `peralatan_id` (bukan nama), supaya nama master bisa diubah tanpa menyentuh data.
4. Pilihan peralatan tidak wajib untuk status `TERVERIFIKASI` (angka progres tiang lama tidak berubah).
5. Tanpa rincian per peralatan; satu isian "Keterangan peralatan" (maks 120) sebagai pelengkap, plus pilihan
   `Lainnya` untuk yang belum masuk master.
6. Ukuran Tiang di form memakai dropdown dari `db_Ukuran_Tiang` aktif (bukan isian bebas) — di HP sudah memakai
   `_pilih()`; di web disamakan.
7. Pratinjau peta kecil di bawah isian koordinat (HP dan web): ubin OpenStreetMap gratis, ketuk untuk buka peta penuh.
8. Master tetap di Sheet, dibantu fungsi admin — bukan halaman web/mobile baru.

## Rancangan

### Master

- `db_jenis_peralatan` (SiSi_Master), header baru:
  `nomor, jenis_peralatan, aktif, dipakai, peralatan_id, revision, timestamp_update, diubah_oleh`
- Migrasi sekali jalan: `ADMIN_sisipKolomDipakaiPeralatan({ uji })` — menyisipkan kolom `dipakai` sebelum
  `peralatan_id` (idempoten: kalau sudah ada, lewati), memasang data validation pilihan
  `HARTEK, INSJAR, KEDUANYA`, dan mencatat di log berapa baris yang masih kosong.
- Bantu penandaan massal: `ADMIN_tandaiPeralatan('INSJAR', ['Arrester','GSW','IGSW','Gardu'])` (mode uji + idempoten).
- Hartek (`jenisPeralatanAktifHartek_`) hanya menampilkan `HARTEK` / `KEDUANYA` / kosong.
- Sumber pilihan tiang hanya `INSJAR` / `KEDUANYA`.

### Data tiang

- `db_Tiang` bertambah di ujung: `peralatan_tiang` (teks, id dipisah `|`), `peralatan_keterangan` (teks 120).
- Validasi server: setiap id harus ada di master aktif dan berstatus `INSJAR`/`KEDUANYA`; id ganda ditolak;
  maksimum 10 peralatan. `Lainnya` hanya mengizinkan keterangan, bukan id.

### API

- `getVerifikasiTiang` menambah `peralatan: [{ peralatanId, nama }]` (hanya `INSJAR`/`KEDUANYA` + aktif).
- `tiangKeApi_` / data awal mengembalikan `peralatan: [id]` dan `peralatanKeterangan`.
- `simpanVerifikasiTiang` menerima `peralatan: [id]`, `peralatanKeterangan` untuk kedua mode (admin & data awal petugas).
- `getTiangJalur`, `getAntreanTiang`, `getPetaTiang` ikut membawa ringkasan nama peralatan (untuk daftar/peta).

### Tampilan

- HP (Data Awal / Verifikasi Tiang): blok `_Judul('Peralatan di Tiang')` + `Wrap` `FilterChip` (pilih banyak) +
  `TextFormField` keterangan, di antara "Lokasi Sisi Tiang" dan "Jumlah Penyulang". Daftar jalur: satu baris teks
  11 px di bawah subjudul.
- Web (Verifikasi Tiang, langkah 1): chip centang + isian keterangan di bagian Data Tiang; kolom "Peralatan" di
  tabel tiang jalur.
- Peta: pratinjau kecil di bawah isian koordinat pada kedua platform (OSM gratis; ketuk → layar peta penuh).

## Dampak

- Data lama: kolom baru kosong, dibaca "tanpa peralatan"; progres tidak berubah.
- Hartek: perilaku sama selama baris lama kosong dibaca `HARTEK`.
- Laporan: tiang yang punya gardu/arrester bisa disaring; belum masuk laporan apa pun sampai diminta.

## Uji yang harus ada

- Migrasi kolom: menyisipkan di antara `aktif` dan `peralatan_id`, idempoten, data lama tetap.
- Validasi: id di luar master / bukan INSJAR ditolak; `dipakai` kosong dibaca HARTEK pada dropdown Hartek.
- Simpan: daftar ganda ditolak, `Lainnya` tanpa keterangan ditolak, simpan dua kali idempoten.
- Data awal petugas & verifikasi admin sama-sama menulis peralatan.
- `getTiangJalur` membawa nama peralatan; tiang tanpa peralatan mengembalikan daftar kosong.

## Yang diserahkan ke pelaksana

- Nama fungsi migrasi/penandaan, susunan berkas, penamaan variabel.
- Bentuk ringkas peralatan di peta (label/titik), bila nanti diminta.
- Apakah perlu filter "tiang berarrester / bergardu" di daftar jalur (belum termasuk).
