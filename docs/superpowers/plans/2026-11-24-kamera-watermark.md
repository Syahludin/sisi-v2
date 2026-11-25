# Menu Kamera (foto bergaya Timemark) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menu **Kamera** di HP: dibuka langsung ke kamera, foto (potret atau lanskap) mendapat stempel bergaya Timemark (peta mini OSM, logo PLN + SiSi, jam, koordinat, akurasi, nama petugas, rincian pekerjaan), hasil disimpan ke galeri HP.

**Architecture:** Fitur baru di `mobile/lib/features/kamera/`, memakai ulang kamera / GPS / simpan-galeri yang ada. Stempel digambar satu fungsi `gambarStempel(Canvas, ...)` yang dipakai pratinjau layar **dan** hasil akhir (supaya sama persis). Peta mini = 4 kepingan OSM (2×2, penanda di tengah) lewat pengambil berkas-cache yang mematuhi kebijakan tile OSM. Backend hanya menambah baris menu dan satu pengaturan alamat tile di `ping`.

**Tech Stack:** Flutter (`flutter test`, `flutter analyze`), paket yang sudah ada: `camera`, `geolocator`, `gal`, `flutter_map`, `http`, `path_provider`, `share_plus`. Apps Script (`npm test`) untuk `ping`.

**Spec:** `docs/superpowers/specs/2026-11-24-kamera-watermark-design.md`. Mockup: https://claude.ai/artifact/KrZNvJ876jdW5NjzfYut6P. Acuan gambar: `C:\Users\guswan.syahludin\Downloads\Format Watermark.jpeg`.

## Global Constraints

- Production tidak boleh dideploy tanpa perintah Master Guswan; staging hanya bila diminta. **Jangan commit** sampai diminta; tiap task berhenti di "lapor", bukan commit.
- Tahap ini **foto saja**. Tanpa video, unggah ke server / Drive, peta offline, alamat dari koordinat, kode verifikasi.
- Watermark modul lama (`Watermark.pasang` untuk ROW / Hartek / Inspeksi / P0 / BA) **tidak boleh berubah hasilnya**; `test/watermark_test.dart` harus tetap lulus.
- Hanya satu isian petugas: **rincian pekerjaan**, baris di bawah judul unit, maks **60 huruf**, disimpan per akun di HP. Semua isi stempel lain terkunci dan tidak bisa dimatikan.
- Isi stempel: unit (`Sesi.ulp`, tampil "ULP <ulp>"), rincian pekerjaan, jam (WIB, `HH:mm`) + hari + tanggal (Indonesia), koordinat (6 desimal, `3.000120°S, 106.500510°E`), `Akurasi GPS ±N m`, `Petugas: <Sesi.nama>` (nama dari `db_Users`), peta mini, logo PLN (hanya kotak kuning) dan logo SiSi. Tanpa alamat dan tanpa penyulang.
- Peta: OpenStreetMap saja. URL `https://tile.openstreetmap.org/{z}/{x}/{y}.png`; User-Agent `SiSi-ULP-Toboali/<versi> (contact: admin@ulptoboali.com)`; atribusi "© OpenStreetMap contributors" tercetak di kotak peta; cache sesuai header HTTP, minimal 7 hari bila tidak terbaca; tidak mengirim header no-cache; hanya kepingan yang dipakai foto itu, tidak ada pengambilan di muka, tidak ada unduh area. Peta hanya pelengkap: gagal / offline = kotak kosong + penanda di tengah, foto tetap jadi.
- Ukuran foto hasil: sisi terpanjang maks 1600 px, JPEG kualitas 85, maks 2 MB (`Watermark.sisiMaks`, `kualitas`, `FotoRepository.maksByte`).
- Lokasi palsu (mock GPS) ditolak seperti kamera yang ada.
- Menu baru `OPS_KAMERA` (MOBILE). Baris akses awal: ADMIN dan PETUGAS, semua tim, aksi UBAH (Master Guswan bisa menghapus baris di sheet).

## Review Focus

1. Peta lambat, diblokir (403 / 429), atau offline: foto tetap jadi dalam batas waktu (pengambilan peta maks 6 detik), kotak kosong + penanda, tanpa pengulangan beruntun ke server.
2. Tanpa GPS atau lokasi palsu: koordinat tidak dikarang; tampil "Koordinat belum didapat" dan hasil tidak bisa disimpan sebagai foto sah tanpa peringatan; mock ditolak.
3. Rincian pekerjaan kosong, 60 huruf, huruf aneh / emoji / banyak baris: tidak meluap dari blok stempel; kosong = baris itu hilang.
4. Orientasi: foto potret, lanskap, persegi, dan foto dengan EXIF terputar: stempel memakai tata letak yang benar dan tidak terpotong; HP diputar saat review tidak mengubah hasil.
5. Cache kepingan: kedaluwarsa memakai permintaan bersyarat, berkas rusak diabaikan, disk penuh tidak membuat foto gagal, dua foto bersamaan tidak mengambil kepingan yang sama dua kali.

---

### Task 1: Sumber peta bersama (identitas, alamat, atribusi) dan rapikan layar yang ada

**Files:**
- Create: `mobile/lib/core/peta_tile.dart`
- Modify: `mobile/lib/core/versi.dart` (`InfoVersi.petaTileUrl`), `mobile/lib/core/deps.dart` (simpan alamat seperti `AlamatTiang`), layar peta yang memakai `TileLayer`: `features/switching/switching_screen.dart`, `features/tiang/induk_peta.dart`, `features/tiang/jalur_tiang_screen.dart`, `features/tiang/pilih_titik_peta.dart`, `features/wo/wo_peta.dart`
- Modify: `backend/src/modules/01_Inti/0110_Versi.js` (properti `PETA_TILE_URL` -> `versi.petaTileUrl`)
- Test: `mobile/test/peta_tile_test.dart`, `tests/backend.test.js` (kontrak ping)

**Interfaces:**
- Produces: `class PetaTile { static const String urlOsm; static String agen(String versiApp); static String alamat(String? dariServer); static NetworkTileProvider penyedia(String versiApp); }`. `alamat` mengembalikan `urlOsm` bila kosong / bukan `https` / tidak memuat `{z}`, `{x}`, `{y}`. `InfoVersi.petaTileUrl` (String, default `''`). Ping backend: `versi.petaTileUrl` = nilai `PETA_TILE_URL` bila lolos validasi (https, memuat `{z}{x}{y}`, maks 200 karakter), selain itu `''`.

- [ ] **Step 1: Failing tests** `mobile/test/peta_tile_test.dart`: `agen('1.0.84')` bernilai `SiSi-ULP-Toboali/1.0.84 (contact: admin@ulptoboali.com)`; `alamat(null)`, `alamat('')`, `alamat('http://x/{z}/{x}/{y}.png')`, `alamat('https://x/tile.png')` semuanya = `urlOsm`; `alamat('https://t.contoh.id/{z}/{x}/{y}.png')` dipakai; `penyedia('1.0.84').headers['User-Agent']` = `agen(...)` dan tidak ada kunci `Cache-Control` / `Pragma`. Di `tests/backend.test.js`: ping memuat `versi.petaTileUrl === ''` tanpa properti, dan nilai valid lewat, nilai `http://` ditolak.
- [ ] **Step 2: Run** `flutter test test/peta_tile_test.dart` dan `npm test` -> FAIL.
- [ ] **Step 3: Implement** `PetaTile`, `InfoVersi.petaTileUrl` (parse dari ping), `PETA_TILE_URL` di `0110_Versi.js`, penyimpanan alamat di HP seperti `AlamatTiang`; ganti lima `TileLayer` OSM agar memakai `PetaTile.alamat(...)` dan `tileProvider: PetaTile.penyedia(...)`. Satelit Esri di `switching_screen.dart` / `pilih_titik_peta.dart` tidak diubah. Pastikan lewat tes bahwa header User-Agent benar-benar dipakai penyedia (periksa API `NetworkTileProvider.headers` di flutter_map ^8.3.2).
- [ ] **Step 4: Run** `flutter test`, `flutter analyze`, `npm test` -> PASS / bersih. Lapor.

### Task 2: Isi stempel dan rincian pekerjaan

**Files:**
- Create: `mobile/lib/features/kamera/stempel_data.dart`, `mobile/lib/features/kamera/rincian_kerja.dart`
- Test: `mobile/test/kamera_stempel_data_test.dart`

**Interfaces:**
- Produces:
  - `class DataStempel { final String unit; final String rincian; final DateTime waktu; final double? lat; final double? lng; final double? akurasiM; final String namaPetugas; DataStempel.dariSesi(Sesi s, {required String rincian, required DateTime waktu, double? lat, double? lng, double? akurasiM}); String get judul; String? get subJudul; String get jam; String get hari; String get tanggal; String get koordinat; String get akurasi; String get petugas; bool get adaKoordinat; }`
  - `class RincianKerja { RincianKerja(GudangHartek gudang); Future<String> baca(String userId); Future<void> simpan(String userId, String teks); static const int maks = 60; static String bersihkan(String t); }`
- Consumes: `Sesi.ulp`, `Sesi.nama`, `Wib.dinding` (`mobile/lib/core/wib.dart`), `GudangHartek.bacaMaster / tulisMaster` (pola `AlamatTiang` di `features/tiang/tiang_api.dart`).

- [ ] **Step 1: Failing tests:** untuk waktu `2026-11-24T07:32:00Z` (14:32 WIB): `jam == '14:32'`, `hari == 'Selasa'`, `tanggal == '24 November 2026'`; `judul == 'ULP Toboali'`; koordinat `-3.00012, 106.50051` -> `3.000120°S, 106.500510°E`, lintang positif = `°N`, bujur barat = `°W`; `akurasiM 4.4` -> `Akurasi GPS ±4 m`, `4.6` -> `±5 m`, null -> `Akurasi GPS tidak tersedia`; tanpa lat / lng -> `koordinat == 'Koordinat belum didapat'` dan `adaKoordinat == false`; `petugas == 'Petugas: Budi Santoso'`; `subJudul` null bila rincian kosong / spasi saja. `RincianKerja.bersihkan`: memangkas spasi, mengganti baris baru / tab dengan spasi, memotong di 60 huruf (huruf, bukan byte; emoji tidak dibelah di tengah), `simpan` lalu `baca` per akun terpisah, akun lain tidak ikut berubah.
- [ ] **Step 2: Run** `flutter test test/kamera_stempel_data_test.dart` -> FAIL.
- [ ] **Step 3: Implement** kedua kelas. Nama hari dan bulan Indonesia ditulis di file ini (tidak memakai locale perangkat). Konversi WIB lewat `Wib.dinding`.
- [ ] **Step 4: Run** -> PASS. Lapor.

### Task 3: Peta mini: kepingan, cache, pengambil

**Files:**
- Create: `mobile/lib/features/kamera/peta_mini.dart`
- Test: `mobile/test/kamera_peta_mini_test.dart`

**Interfaces:**
- Consumes: `PetaTile.alamat`, `PetaTile.agen` (Task 1); `package:http` (`MockClient` di tes).
- Produces:
  - `class Keping { final int z, x, y; }` dan `class RencanaPeta { final List<Keping> keping; final int ofsetX, ofsetY; }` (`keping` = 4 kepingan 2×2 berurutan baris; `ofsetX/Y` = posisi piksel pojok kiri-atas potongan 256×256 yang berpusat di titik, dalam kanvas gabungan 512×512).
  - `RencanaPeta rencanaPeta(double lat, double lng, {int z = 17})`.
  - `class CacheKeping { CacheKeping(Directory dir, {DateTime Function()? sekarang}); Future<CacheIsi?> baca(Keping k); Future<void> tulis(Keping k, Uint8List b, {Duration? umur, String? etag}); }` (`CacheIsi` memuat `bytes`, `kedaluwarsa` bool, `etag`).
  - `class PengambilPeta { PengambilPeta({required http.Client klien, required String urlTemplate, required String agen, required CacheKeping cache, Duration batas = const Duration(seconds: 6)}); Future<ui.Image?> petaMini(double lat, double lng); }` (null = tanpa peta; hasil 256×256 piksel; atribusi digambar oleh penggambar stempel, bukan di sini).

- [ ] **Step 1: Failing tests:** `rencanaPeta(-3.00012, 106.50051)` memberi tepat 4 kepingan z=17 yang saling bersebelahan dan titik berada di pusat potongan (selisih <= 1 piksel); titik tepat di sudut kepingan, di ekuator, di lintang ekstrem (±85) dan bujur ±180 tidak menghasilkan indeks di luar rentang dan tidak melempar galat. Pengambil: permintaan memuat header `User-Agent` = agen dan tidak memuat `Cache-Control: no-cache` / `Pragma`; kepingan di cache yang belum kedaluwarsa tidak diminta lagi; kedaluwarsa -> permintaan memuat `If-None-Match` dan jawaban 304 memakai berkas lama; tanpa header cache dari server = disimpan 7 hari; berkas cache rusak (bukan PNG) diabaikan lalu diminta ulang; jawaban 403 / 429 / galat jaringan / waktu habis (`batas`) -> `null` dan **permintaan berikutnya dalam 10 menit tidak menghubungi server** (pengaman agar tidak membanjiri); dua `petaMini` bersamaan untuk titik yang sama hanya satu permintaan per kepingan; penulisan cache gagal (disk penuh) tetap mengembalikan peta.
- [ ] **Step 2: Run** `flutter test test/kamera_peta_mini_test.dart` -> FAIL.
- [ ] **Step 3: Implement** perhitungan kepingan Web Mercator standar, cache berkas di folder aplikasi (`kamera_peta/<z>/<x>_<y>.png` + `.meta`), pengambil dengan `Future.wait` atas 4 kepingan, penggabungan 512×512 lalu potong 256×256 memakai `ui.PictureRecorder`.
- [ ] **Step 4: Run** -> PASS. Lapor.

### Task 4: Penggambar stempel (satu gambar untuk pratinjau dan hasil)

**Files:**
- Create: `mobile/lib/features/kamera/stempel_gambar.dart`
- Modify: `mobile/lib/features/row/watermark.dart` (hanya mengangkat rendering: `_render` memanggil `renderDengan`; hasil watermark lama tidak berubah)
- Test: `mobile/test/kamera_stempel_gambar_test.dart`, `mobile/test/watermark_test.dart` (tetap lulus)

**Interfaces:**
- Consumes: `DataStempel` (Task 2), `Watermark.logoSisi / logoPln / sisiMaks / kualitas`.
- Produces:
  - `class TataLetakStempel { final Rect peta, merek, blok; final double huruf; final bool lanskap; }` dan `TataLetakStempel hitungTataLetak(double lebar, double tinggi, DataStempel d)` (murni). Aturan dari mockup: lanskap (lebar >= tinggi): blok lebar `0.38 * lebar`, peta sisi `0.21 * lebar`; potret: blok lebar `0.74 * lebar`, peta sisi `0.27 * lebar`; blok menempel kiri-bawah, peta kiri-atas dengan jarak tepi `0.02 * lebar`, merek SiSi kanan-atas; ukuran huruf dari lebar blok; tinggi blok mengikuti isi (rincian panjang membungkus baris, tidak melebihi `0.45 * tinggi`, sisanya dipotong dengan "…").
  - `Future<void> gambarStempel(Canvas c, double lebar, double tinggi, DataStempel d, {ui.Image? peta})`: urutan gambar seperti `Format Watermark.jpeg` (kotak peta berbingkai putih + penanda biru di tengah + atribusi kecil "© OpenStreetMap contributors" di pojok kotak peta; merek SiSi kanan-atas; blok gelap transparan kiri-bawah: logo PLN (kotak kuning saja), judul unit hijau-limau `#b6f03c`, sub-judul rincian putih tebal, garis limau, deretan `>>>`, jam besar limau + hari dan tanggal, tiga baris berpenanda kotak limau: koordinat, akurasi, petugas). Tanpa `peta` = kotak abu dengan penanda di tengah.
  - `Future<Uint8List> pasangStempel(Uint8List jpeg, DataStempel d, {ui.Image? peta})` -> JPEG (orientasi dibaca dari piksel setelah dekode, sisi terpanjang <= 1600, kualitas 85).

- [ ] **Step 1: Failing tests:** `hitungTataLetak(1600,1200,d)`: `lanskap`, `blok.width ≈ 0.38*1600` (toleransi 1%), blok berada di dalam batas gambar, menempel kiri-bawah, `peta` dan `blok` tidak bertumpuk, `merek` di kanan-atas; `hitungTataLetak(1200,1600,d)`: tidak lanskap, `blok.width ≈ 0.74*1200`; foto persegi 1000×1000 diperlakukan lanskap; rincian 60 huruf dan rincian dengan banyak kata tidak membuat `blok.height > 0.45*tinggi`; rincian kosong menghasilkan blok lebih pendek daripada rincian terisi. `pasangStempel`: hasil dapat didekode, ukuran = ukuran masukan (<= 1600), piksel di tengah blok lebih gelap daripada foto asli (foto uji gradien terang), piksel di pojok kanan-bawah foto tidak berubah; tanpa `peta` tetap jadi; JPEG hasil <= 2 MB untuk foto uji 1600×1200 berisi derau.
- [ ] **Step 2: Run** `flutter test test/kamera_stempel_gambar_test.dart test/watermark_test.dart` -> tes baru FAIL, `watermark_test` PASS.
- [ ] **Step 3: Implement** `hitungTataLetak` (murni, tanpa `dart:ui` selain `Rect`), `gambarStempel`, `pasangStempel`; angkat `_render` di `watermark.dart` menjadi `renderDengan(Uint8List jpeg, Future<void> Function(Canvas, double, double) gambar, int q)` tanpa mengubah keluaran jalur lama.
- [ ] **Step 4: Run** `flutter test test/kamera_stempel_gambar_test.dart test/watermark_test.dart` -> PASS. Lapor.

### Task 5: Alur foto, layar Kamera, hasil, dan simpan galeri

**Files:**
- Create: `mobile/lib/features/kamera/proses_foto.dart`, `mobile/lib/features/kamera/kamera_bebas_screen.dart`, `mobile/lib/features/kamera/hasil_kamera_screen.dart`
- Test: `mobile/test/kamera_proses_foto_test.dart`

**Interfaces:**
- Consumes: `DataStempel`, `RincianKerja` (Task 2), `PengambilPeta` (Task 3), `pasangStempel` / `gambarStempel` (Task 4), `Gps` (`core/gps.dart`: `siapkan`, `aliran`, `MockGpsWarningDialog` di `widgets/mock_gps_warning_dialog.dart`), `FotoRepository.keGaleri / izinGaleri`.
- Produces:
  - `class ProsesFotoKamera { ProsesFotoKamera({required Future<ui.Image?> Function(double lat, double lng) peta, required Future<Uint8List> Function(Uint8List, DataStempel, {ui.Image? peta}) pasang, required DateTime Function() sekarang}); Future<HasilKamera> proses(Uint8List jpeg, Sesi sesi, String rincian, PosisiFoto? posisi); }`; `class PosisiFoto { final double lat, lng, akurasiM; final bool palsu; }`; `class HasilKamera { final Uint8List jpeg; final bool adaKoordinat; final bool adaPeta; final DateTime waktu; }`.
  - Layar: `KameraBebasScreen({required Sesi sesi, required Deps deps})` mengembalikan `HasilKamera?`; `HasilKameraScreen(hasil, sesi)` dengan tombol Simpan ke galeri, Bagikan (`share_plus`), Foto lagi.

- [ ] **Step 1: Failing tests** (`ProsesFotoKamera`, tanpa kamera nyata): dengan `peta` mengembalikan null -> `adaPeta == false`, tetap menghasilkan JPEG; `peta` lebih lama dari batas -> tetap selesai (pakai `Completer` yang tidak pernah selesai dan batas waktu uji); `posisi == null` -> stempel dibuat dengan `Koordinat belum didapat`, `adaKoordinat == false`; `posisi.palsu == true` -> melempar `RowError` berisi pesan lokasi palsu dan tidak menghasilkan foto; waktu stempel = `sekarang()` saat `proses` dipanggil, bukan nanti; rincian dipotong ke 60 huruf sebelum dipakai.
- [ ] **Step 2: Run** `flutter test test/kamera_proses_foto_test.dart` -> FAIL.
- [ ] **Step 3: Implement** `ProsesFotoKamera`. Layar kamera: paket `camera`, orientasi **tidak dikunci** (potret dan lanskap), pratinjau memakai `CustomPainter` yang memanggil `gambarStempel` dengan data yang sama (jam berjalan tiap detik, koordinat dari aliran GPS), tombol: tutup, ambil, foto terakhir, ikon "Rincian pekerjaan" (lembar bawah satu kolom isian maks 60 huruf + daftar terkunci seperti mockup layar 3, disimpan lewat `RincianKerja`), tab FOTO aktif dan VIDEO diredupkan dan tidak bisa dipilih. Hasil: simpan ke galeri album `SiSi Kamera` lewat `FotoRepository.keGaleri` dan salin ke folder aplikasi `kamera/` ; izin galeri ditolak = pesan jelas, foto tetap bisa dibagikan. Tanpa koordinat: kartu peringatan di layar hasil sebelum menyimpan.
- [ ] **Step 4: Run** `flutter test test/kamera_proses_foto_test.dart`, `flutter analyze` -> PASS / bersih. Lapor (layar diuji manual di perangkat, lihat Task 7).

### Task 6: Menu OPS_KAMERA dan pintu masuk

**Files:**
- Modify: `docs/db_Menu.tsv`, `docs/db_Akses.tsv`, `mobile/lib/features/operasi/katalog_operasi.dart`, `mobile/lib/features/operasi/operasi_screen.dart`, `mobile/lib/features/home/beranda_screen.dart`
- Test: `mobile/test/kamera_menu_test.dart`, `npm test` (uji daftar menu bila ada)

**Interfaces:**
- Consumes: `KameraBebasScreen` (Task 5).
- Produces: menu `OPS_KAMERA` (`Kamera`, MOBILE, urutan setelah menu terakhir, aktif, bukan khusus super, sejak versi berikutnya); baris akses `ADMIN * OPS_KAMERA UBAH` dan `PETUGAS * OPS_KAMERA UBAH`.

- [ ] **Step 1: Failing tests:** `KatalogOperasi.semua` memuat `OPS_KAMERA` (siap); sesi dengan menu `OPS_KAMERA` melihat tile "Kamera" di Akses cepat Beranda dan sesi tanpa menu itu tidak; mengetuk tile membuka `KameraBebasScreen` (dengan pengganti kamera di tes, tanpa perangkat).
- [ ] **Step 2: Run** `flutter test test/kamera_menu_test.dart` -> FAIL.
- [ ] **Step 3: Implement** baris TSV (ikuti kolom yang ada), `ModulOperasi` (grup "Jaringan & Gardu" atau grup baru bila lebih cocok), `case 'OPS_KAMERA'` di `operasi_screen.dart`, tile Akses cepat di `beranda_screen.dart` untuk siapa pun yang punya `aksiMenu('OPS_KAMERA') != null` (di luar rantai `else if` per role, supaya petugas semua tim melihatnya).
- [ ] **Step 4: Run** `flutter test`, `flutter analyze`, `npm test` -> PASS / bersih. Lapor.

### Task 7: Uji perangkat dan rilis staging (hanya bila diminta)

**Files:** tidak ada berkas baru; ikuti alur rilis yang ada (`npm run deploy:staging -- "<deskripsi>"`, build APK).

- [ ] **Step 1:** Jalankan `flutter test`, `flutter analyze`, `npm test` -> semua lulus.
- [ ] **Step 2:** Atas perintah Master Guswan: tambahkan baris `OPS_KAMERA` di sheet `db_Menu` dan `db_Akses` staging, deploy backend staging, bangun APK. `PETA_TILE_URL` dibiarkan kosong (memakai OSM).
- [ ] **Step 3:** Uji lapangan di HP: foto potret dan lanskap menyerupai `Format Watermark.jpeg` (peta, logo PLN, logo SiSi, jam, koordinat, akurasi, nama petugas, rincian); mode pesawat -> kotak peta kosong dengan penanda, foto tetap jadi; rincian 60 huruf tidak meluap; simpan ke galeri album "SiSi Kamera"; lokasi palsu ditolak. Catat jumlah permintaan tile OSM per hari selama bulan pertama.
