# Tugas Agent C (haiku low): sisi HP rilis 1.0.98 (R1.6 - R1.12), langkah per langkah

Penulis: Agent P (Hermes), 4 Des 2026. Status: **disetujui Ketua** (keputusan di bagian 1). Dokumen induk (alasan lengkap, jangan diubah): `docs/superpowers/plans/2026-12-04-terapkan-mockup-inspeksi-tiang.md` bagian 4A. Dokumen ini = cara mengerjakannya, satu langkah kecil per kali.

## 0. Aturan kerja (WAJIB, baca dulu)

1. Kerjakan tugas **berurutan H1, H2, H3, ...** Jangan loncat. Satu tugas selesai = semua centang "Selesai bila" terpenuhi DAN `flutter analyze` bersih DAN `flutter test` hijau. Baru lanjut.
2. **Jangan mengambil keputusan desain.** Bila dokumen ini tidak jelas, atau kode berbeda dari yang ditulis di sini, atau tes gagal dengan sebab yang tidak tertulis di sini: **BERHENTI**, tulis pertanyaan di `docs/pratinjau-mingguan/2026-12-04.md` bagian `## Pertanyaan Agent C`, dan akhiri laporan. Jangan menebak. Jangan melemahkan asersi tes supaya lulus.
3. Jangan menambah paket (pubspec.yaml). Tiru gaya kode di sekitarnya (nama Indonesia, komentar singkat Indonesia).
4. Dilarang: `git commit/push/reset/checkout/clean`, deploy, upload ke Hostinger, naik versi, build APK, menyentuh production. Itu tugas Agent D / Hermes.
5. Hartek dan Inspeksi Gardu **tidak boleh berubah perilakunya**. Bila tes Hartek/Gardu gagal setelah ubahanmu, ubahanmu salah.
6. Perbaikan `mobile/lib/features/arsip/arsip_tim_view.dart` (tanpa `removeTop`) jangan dibatalkan.
7. Tes UI WAJIB lewat layar induk nyata (`InsJarScreen`, lalu `InspeksiTiangScreen` dibuka dari tombolnya). Yang boleh palsu hanya: `ApiClient` (jawaban server), `TiangApi`, folder `path_provider`. Dilarang membuat layar anak langsung dengan `repo:`/`pilihan:` yang kamu sendiri isi (itu yang dulu menyembunyikan bug).
8. Layar harus tanpa luapan (overflow) di lebar 360 px. Tes UI yang baru memakai `t.view.physicalSize = const Size(360 * 3, 900 * 3); t.view.devicePixelRatio = 3;`.
9. Bila limit/API error memotong kerja: berhenti di batas tugas yang utuh, catat "sampai H.." di `2026-12-04.md`.
10. Setiap tugas selesai: tambahkan satu baris di `docs/pratinjau-mingguan/2026-12-04.md` bagian `## Agent C HP (H1-H11)`: `H<n> selesai: <berkas>, <jumlah tes baru>`.

### Perintah baku (salin persis; shell Claude Code = PowerShell)
```
cd D:\vscode\sisi-v2\mobile
$env:FLUTTER_PREBUILT_ENGINE_VERSION = (Get-Content D:\flutter\bin\internal\engine.version)
D:\flutter\bin\flutter.bat --no-version-check analyze  > D:\hermes\cache\scratch\c_an.txt 2>&1 ; Get-Content D:\hermes\cache\scratch\c_an.txt -Tail 15
D:\flutter\bin\flutter.bat --no-version-check test     > D:\hermes\cache\scratch\c_ts.txt 2>&1 ; Get-Content D:\hermes\cache\scratch\c_ts.txt -Tail 6
# satu berkas tes saja:
D:\flutter\bin\flutter.bat --no-version-check test test\nama_test.dart
# server (di D:\vscode\sisi-v2): npm run test  dan  npm run test:web
```
`flutter test` penuh makan 1-3 menit; jangan dibungkus timeout pendek.

## 1. Keputusan final Ketua (jangan diubah, jangan ditafsir ulang)

- **Satu header laporan per Tier per hari per tim** (Tier 1 dan Tier 2 = dua laporan). Hanya Inspeksi Jaringan; Hartek dan Gardu tetap satu header per hari.
- **Satu pintu km = kartu utama** di layar Inspeksi Jaringan (`InsJarScreen`): form "Mulai inspeksi" berisi **Tier + KM awal saja** (tanpa koordinat). Km akhir (KM pulang) diisi lewat form yang sama pada kartu Tier itu. Tombol header "Inspeksi Tiang" (ikon `fact_check`) **dihapus**.
- Km disimpan di header (`insjar_header`), BUKAN tabel `ins_jar_km`. Km akhir **harus lebih besar** dari km awal; km akhir hanya di hari yang sama; km awal boleh diubah selama km akhir kosong; km awal boleh antre offline, km akhir harus online.
- **Aturan Tier:** Tier 2 hanya boleh dimulai bila tidak ada Tier 1 hari itu, ATAU Tier 1 sudah ditutup (km akhir terisi). Tier 1 boleh kapan saja. Server menolak dengan kode `TIER1_BELUM_DITUTUP`.
- **Sebelum km awal tersimpan: tidak ada pekerjaan.** Ikon peta (`Icons.add_location_alt_outlined`, "Daftar Tiang", di kanan lonceng) tidak tampil. Sesudah ada header ber-km awal: ikon tampil dan membuka **Daftar Tiang inspeksi** (`InspeksiTiangScreen`) untuk Tier header itu. Bila dua header berjalan: lembar pilih Tier dulu.
- **Daftar Tiang** punya dua tab **Daftar | Peta**, memuat **semua tiang jalur terpilih, terverifikasi dan belum**. Pin tiang belum terverifikasi diberi tepi kuning `#F59E0B`; terverifikasi tepi putih. Warna isi pin = hasil hari ini (sudah ada).
- Tiang "Tidak ditemukan" ikut Tier header yang sedang dikerjakan.
- Koordinat header diisi **server**, petugas tidak mengisi koordinat (kartu utama dan form km tanpa koordinat).
- Server (R1.1-R1.5) SUDAH SELESAI dan hijau. **Jangan mengubah server** kecuali di H11 (pencabutan). Jawaban server yang kamu butuhkan ada di bagian 2.

## 2. Kontrak server yang sudah jadi (hanya dibaca, jangan diubah)

`getInsJarHarian` (dan `getInspeksiTiangHarian`) mengembalikan:
```
{ tanggal: '2026-12-04',
  header: {headerId, kodeHeader},          // header pertama saja, untuk APK lama
  headers: [ {headerId, kodeHeader, tier: 'Tier 1', kmAwal: 12340, kmAkhir: null, kendala: '', revision: 1, ditutup: false}, ... ],
  laporan: [ {headerId, realisasiId, penyulang, tier: 'Tier 1', section, totalTiang, jumlahTemuan, kmAwal, kmAkhir, ditutupPada, statusPanjang, ...} ],   // getInspeksiTiangHarian
  tiang:   [ {headerId, tiangId, nomorTiang, penyulang, tier: '1' atau '2', hasil, ...} ] }                                                           // getInspeksiTiangHarian
```
Perhatikan: `headers[].tier` dan `laporan[].tier` bernilai teks **'Tier 1' / 'Tier 2'**, sedangkan `tiang[].tier` bernilai **'1' / '2'** (kode lama). Header lama (sebelum rilis) punya `tier: ''`.
Kode galat server (409/validasi) yang HP kenali: `TIER1_BELUM_DITUTUP`, `LAPORAN_UTAMA_SUDAH_DIBUAT`, `KM_AWAL_BELUM_ADA` (simpan tiang tanpa header ber-km Tier itu), `LAPORAN_SUDAH_DIKIRIM` (header sudah ditutup), `KM_AKHIR_KURANG` (km akhir <= km awal), `TIER_BEDA_HEADER`.

## 3. Keadaan kode sekarang (diverifikasi Hermes 4 Des 2026 malam)

SUDAH ada (hasil sesi sebelumnya, jangan tulis ulang):
- `mobile/lib/features/insjar/insjar_lokal.dart`: dokumen `{tanggal, headers[], realisasi[]}`; `InsJarLokal.headers(doc)`, `headerTier(doc, tier)`, `berjalan(doc)`, `ditutup(h)`, `tierBolehDimulai(doc, tier)`, `realisasiHeader(doc, headerId)`, dokumen lama (`header` tunggal) dibaca otomatis jadi `headers: [header]`.
- `mobile/lib/features/insjar/insjar_store.dart`: `buatHeader` per Tier (menolak Tier ganda `LAPORAN_UTAMA_SUDAH_DIBUAT` dan `TIER1_BELUM_DITUTUP`), `ubahHeader`.
- `mobile/lib/features/insjar/insjar_screen.dart`: form `_mulai`, `_ubahKmAwal`, `_isiKmAkhir`, `_kartuTier`, `_bukaDaftar` (ikon peta), kartu "Mulai Tier n". Ikon `fact_check` sudah tidak ada.
- `mobile/lib/features/hartek/hartek_form.dart`: `isianMulaiInsJar`, `isianKmAwalInsJar`, `isianKmAkhirInsJar`.

RUSAK / belum (inilah pekerjaanmu):
- `flutter analyze`: 4 masalah, semua di `insjar_screen.dart`: baris ~329 memanggil `InspeksiTiangScreen(tier:, headerId:)` padahal konstruktor belum punya parameter itu; baris ~1018 memakai `_header` yang sudah tidak ada; `_realisasi` (baris ~69) tidak dipakai.
- `flutter test`: 6 gagal: `bilah_bawah_test.dart` (gagal kompilasi karena error di atas), `insjar_lokal_test.dart` (3 tes), +2 lain (daftar setelah H1).
- `InspeksiTiangScreen` (`mobile/lib/features/inspeksi_tiang/inspeksi_tiang_screen.dart`) masih memakai alur km lama: `KmTierScreen` dibuka otomatis di `initState` (`_bukaKm`), `_BarisTier` dengan tombol "Km Akhir", `SegmentedButton` Daftar/Peta, dan peta hanya tiang terverifikasi.
- Belum ada satu pun tes widget untuk `InsJarScreen`.

---

## H1. Perbaiki build (analyze bersih)

Berkas: `mobile/lib/features/inspeksi_tiang/inspeksi_tiang_screen.dart`, `mobile/lib/features/insjar/insjar_screen.dart`.
1. Di `InspeksiTiangScreen` ubah konstruktor menjadi: `const InspeksiTiangScreen({super.key, required this.deps, required this.sesi, this.tier = '', this.headerId = ''});` dan tambah `final String tier, headerId;`. (Sengaja opsional dulu; dijadikan wajib di H5.) Perilaku belum diubah.
2. Di `insjar_screen.dart` ganti `if (_header == null) {` (di `_konten`, ~baris 1018) menjadi `if (_headers.isEmpty) {`.
3. Hapus getter `_realisasi` (~baris 69) bila memang tidak dipakai di mana pun (cari `_realisasi` dengan Select-String; jangan hapus bila ada yang memakai).
Selesai bila: `flutter analyze` = "No issues found". `flutter test test\bilah_bawah_test.dart` lulus.

## H2. Perbaiki tes lama yang masih berbentuk satu header

Berkas: `mobile/test/insjar_lokal_test.dart` (+ tes lain yang gagal setelah H1; jalankan `flutter test` penuh dan catat daftar yang gagal).
Penyebab yang sudah diketahui: sekarang realisasi harus membawa `headerId` (satu dokumen bisa punya dua header). Tes lama menambah realisasi tanpa `headerId`, jadi `InsJarLokal.idTurunan(d, 'h1')` hanya mengembalikan `['h1']`.
1. Di fungsi `docAwal()` ubah `InsJarLokal.tambahRealisasi(d, {'realisasiId': 'r1', ... })` menjadi memuat `'headerId': 'h1'`. Lakukan hal sama untuk semua peta realisasi di berkas itu (juga yang ada di dalam `server = {...}`: tambahkan `'headerId': 'h1'`, dan `'headers': [ {...header...} ]` di samping `'header'` bila tes memakai bentuk `headers`).
2. Jalankan `flutter test test\insjar_lokal_test.dart`. Bila masih gagal setelah penambahan `headerId`: baca pesan galat; bila sebabnya perilaku kode (bukan data tes) yang tidak sesuai komentar kodenya, **berhenti dan tulis pertanyaan** (jangan ubah `insjar_lokal.dart` tanpa izin).
3. Periksa tes lain yang gagal (`arsip_tim_test.dart`, `sinkron_atomik_test.dart`, dll.) dengan cara yang sama: hanya data tes yang diperbarui ke bentuk baru; asersi tidak dilemahkan.
Selesai bila: `flutter test` penuh hijau, `flutter analyze` bersih. Tes Hartek/Gardu tidak diubah.

## H3. Harness tes `InsJarScreen` + tes kartu utama (R1.7)

Berkas baru: `mobile/test/insjar_screen_ui_test.dart`. Pola: salin kerangka dari `mobile/test/km_tier_ui_test.dart` (kelas `_Server`/`_DepsPalsu`/`tenang()` dengan `runAsync`, mock `path_provider`), tetapi layar yang dibuka adalah `InsJarScreen(deps: ..., sesi: ...)` (konstruktor: lihat `insjar_screen.dart`). Cari tahu aksi server apa saja yang dipanggil `InsJarStore`/`InsJarScreen`: `Select-String -Path lib\features\insjar\*.dart -Pattern "\.call\("` lalu jawab tiap aksi di server palsu (jawaban kosong `{}` untuk yang tidak penting; `getInsJarHarian` memakai bentuk di bagian 2 tanpa `laporan/tiang`). Bila `_DepsPalsu` kekurangan anggota (muncul `UnimplementedError: Deps.xxx`), tambahkan anggota itu seperlunya. Sesi uji: seperti di `km_tier_ui_test.dart` (jenisTim INSPEKSI_JARINGAN, menu `OPS_INSJAR_INPUT` aksi UBAH; periksa `petugasInsJar`/`bisaUbah`/`bolehInput` di `sesi.dart` agar `_boleh` bernilai true; jam: pakai tanggal hari ini WIB).
Tes yang harus ada (judul tes boleh disesuaikan):
- (a) Hari ini belum ada header: tampil kartu "Mulai inspeksi" dan **tidak ada** teks "koordinat"/"Koordinat" di layar; **tidak ada** ikon `Icons.add_location_alt_outlined` maupun `Icons.fact_check_outlined`.
- (b) Buka form Mulai inspeksi: kolom Tier (Tier 1 / Tier 2) dan "KM awal (odometer)"; kosong / bukan angka / negatif ditolak, tidak ada panggilan server.
- (c) Pilih Tier 1 + km 12340, simpan: kartu "Tier 1" tampil dengan KM awal 12340, status "Berjalan"; ikon peta (`Icons.add_location_alt_outlined`) kini tampil; antrean/dokumen lokal memuat satu header `tier: 'Tier 1'`, `kmAwal: 12340`.
- (d) Tombol "Mulai Tier 2" aktif bila Tier 1 sudah ditutup; bila Tier 1 masih berjalan, tombol nonaktif dan tampil teks "Tier 2 baru bisa dimulai setelah KM akhir Tier 1 diisi."
- (e) "Isi KM pulang": km akhir <= km awal ditolak dengan teks "KM akhir harus lebih besar dari KM awal"; km akhir > km awal diterima, kartu Tier itu berubah "Ditutup", Tier lain tidak berubah.
- (f) Tanpa sinyal (server palsu melempar `SocketException`): km awal tetap tersimpan lokal dan kartu tampil.
- (g) Header lama (server mengirim `headers` dengan `tier: ''`): kartu berjudul "Tanpa Tier (laporan lama)".
- (h) Tanpa luapan pada lebar 360 px untuk keadaan (a), (c), dan dua kartu Tier.
Selesai bila: berkas tes baru lulus (minimal 8 tes), `flutter test` penuh hijau, analyze bersih. Bila sebuah tes mengungkap bug nyata di `insjar_screen.dart`, perbaiki bug itu secara minimal dan catat di pratinjau.

## H4. `RingkasanHarian` membaca `headers[]` (tanpa km lama)

Berkas: `mobile/lib/features/inspeksi_tiang/papan_model.dart`, `papan_api.dart`.
1. Tambah kelas `HeaderHarian` (di `papan_model.dart`): field `headerId, kodeHeader, tier ('Tier 1'|'Tier 2'|''), kmAwal (double?), kmAkhir (double?), kendala, revision, ditutup (bool)`, konstruktor dari `Map<String,dynamic>` (angka boleh `num` atau teks; gunakan pola `_t()`/`_i()` yang sudah ada di berkas).
2. Di `RingkasanHarian` tambah `late final List<HeaderHarian> headers` dari `j['headers']` (list kosong bila tidak ada) dan `HeaderHarian? headerTier(String tier)` (cocok persis dengan teks tier, mis. 'Tier 1').
3. Ubah `tierDitutup(String tier)` menjadi: header Tier itu ada dan `ditutup` true; selain itu fallback ke `laporan.any((l) => l.tier == tier && l.terkirim)`. (Jangan lagi memakai `km.untuk(...)`.)
4. Jangan hapus `KmHari/KmTier` dulu (masih dipakai tes lama; dicabut di H11). Tetapi `RingkasanHarian` tidak boleh lagi bergantung padanya untuk `tierDitutup`.
5. Tes unit baru di `mobile/test/papan_model_test.dart` (atau berkas baru `ringkasan_harian_test.dart`): dua header (Tier 1 ditutup, Tier 2 berjalan); `tierDitutup('Tier 1')` true, `tierDitutup('Tier 2')` false; jawaban lama tanpa `headers` tidak error; `headerTier('Tier 3')` null.
Selesai bila: tes baru lulus, `flutter test` penuh hijau.

## H5. `InspeksiTiangScreen` menerima Tier dan header; hapus alur km di dalamnya (R1.8)

Berkas: `mobile/lib/features/inspeksi_tiang/inspeksi_tiang_screen.dart` (+ `insjar_screen.dart` bila perlu).
1. Jadikan parameter wajib: `required this.tier, required this.headerId` (hapus default `''`). Pastikan semua pemanggil (cari `InspeksiTiangScreen(`) mengirimnya. `_bukaDaftar` di `insjar_screen.dart` sudah mengirim `tier: _teks(kunci['tier'])` dan `headerId: _teks(kunci['headerId'])`.
2. Di state: hapus `String? _tier` dan semua `_tier` (ganti dengan `widget.tier`), hapus `_bukaKm`, hapus `addPostFrameCallback(... _bukaKm())` di `initState`, hapus import `km_tier_screen.dart` dan `_BarisTier` (kelas + pemakaiannya). Tier **bukan** dipilih di sini lagi.
3. Nilai `tier` yang dikirim ke Papan: `widget.tier` bernilai 'Tier 1'/'Tier 2'. Periksa bagaimana `_ketuk` sekarang menentukan Papan Tier 1 vs Papan Suhu (`PapanPeriksaScreen` vs `PapanSuhuScreen`): pertahankan perilaku itu, hanya sumber nilainya diganti `widget.tier`.
4. Gerbang (K21): setelah data harian dimuat, bila `RingkasanHarian.headerTier(widget.tier)` null atau `kmAwal == null` -> tampilkan kartu di tengah layar: judul "KM awal belum diisi", teks "Isi KM awal di kartu utama Inspeksi Jaringan dulu.", tombol "Kembali" (`Navigator.maybePop`). Daftar tiang tidak ditampilkan. Bila offline dan data harian tidak ada: pakai pesan galat yang sudah ada (jangan menampilkan gerbang).
5. Bila header Tier ini sudah ditutup (`tierDitutup(widget.tier)`): daftar tetap tampil tetapi ketuk tiang menampilkan snackbar "Laporan Tier ini sudah ditutup." dan tidak membuka Papan (perilaku `_terkunci` yang ada boleh dipakai).
6. Kartu laporan ringkas di atas (`_KartuLaporan`, membuka `LaporanUtamaScreen`): biarkan, kecuali memakai km lama; bila bagian km lama dipakai di `LaporanUtamaScreen`, JANGAN diubah di tugas ini, catat sebagai pertanyaan.
Tes (tambahkan ke `insjar_screen_ui_test.dart`): (a) setelah simpan km, ketuk ikon peta -> `InspeksiTiangScreen` tampil, **tidak ada** layar km (`KmTierScreen` tidak ada di pohon widget), tidak ada `SegmentedButton` Tier; (b) ketuk tiang Tier 1 -> `PapanPeriksaScreen` terbuka dan `repo`/`pilihan` terisi (cukup assert layar tampil dan tombol "Isi Data Tiang" bekerja, bukan terkunci tanpa respons); (c) Tier 2 -> `PapanSuhuScreen`; (d) dua header berjalan: ikon peta membuka lembar "Daftar tiang Tier mana?"; (e) tanpa luapan 360 px.
Selesai bila: tes baru lulus; `km_tier_ui_test.dart` lama yang membuka `InspeksiTiangScreen` tanpa tier akan gagal -> **hapus berkas `mobile/test/km_tier_ui_test.dart` sekarang** (diganti tes baru; alasan: alurnya dicabut) dan catat; `flutter test` penuh hijau; analyze bersih.

## H6. Antrean tiang: galat km sementara + sinkron InsJar lebih dulu

Berkas: `mobile/lib/features/inspeksi_tiang/antrean_inspeksi_tiang.dart`, `papan_api.dart`, `inspeksi_tiang_screen.dart`.
1. Di `galatSementara(Object e)` (antrean_inspeksi_tiang.dart ~57) tambahkan `e.kode == 'KM_AWAL_BELUM_ADA'` ke daftar kode sementara (item tetap di antrean, tidak ditolak). Alasan: km awal bisa masih antre di HP dan belum sampai server.
2. Sebelum mengirim antrean tiang (`_kirimAntre` di `inspeksi_tiang_screen.dart`, dan `kirimSemuaAntrean` di `papan_api.dart`): panggil dahulu `widget.deps.syncCtl.sinkron()` (sinkron InsJar mengirim `buatHeader`), dalam `try/catch` yang menelan galat jaringan.
Tes: tambahkan di `mobile/test/antrean_foto_simpanan_test.dart` atau berkas antrean yang ada: `galatSementara(ApiException('KM_AWAL_BELUM_ADA'))` true; `galatSementara(ApiException('LAPORAN_SUDAH_DIKIRIM'))` false.
Selesai bila: tes lulus, hijau penuh.

## H7. Tab Daftar | Peta, semua tiang (v29) dengan penanda belum terverifikasi

Berkas: `daftar_model.dart` (~baris 117 `tiangPeta`, `tidakDiPeta`), `daftar_widgets.dart` (kelas `PetaInspeksiTiang`, ~baris 249), `inspeksi_tiang_screen.dart` (`SegmentedButton<bool>` + `_peta`). Acuan tampilan tab: `mobile/lib/features/tiang/tiang_data_awal_screen.dart` baris ~170-200 (`DefaultTabController`, `TabBar(tabs: [Tab(text: 'Daftar'), Tab(text: 'Peta')])`).
1. `DaftarInspeksi.tiangPeta`: ubah menjadi **semua tiang yang punya titik** (`titikTiang(t) != null`), tanpa syarat `status == 'TERVERIFIKASI'`. Perbarui komentar: "v29: semua tiang, terverifikasi dan belum (aturan v14-3 digantikan)". `tidakDiPeta` tetap = jumlah tiang tanpa koordinat.
2. `PetaInspeksiTiang`: gambar tepi pin kuning `Color(0xFFF59E0B)` bila `t.status != 'TERVERIFIKASI'`, tepi putih bila terverifikasi; warna isi pin tetap menurut `hasilTiang` (sudah ada). Tambah legenda satu baris di bawah peta: "Tepi kuning = belum terverifikasi". Catatan di bawah peta: "n tiang tanpa koordinat tidak tampil" (hapus kata "belum terverifikasi" dari teks lama di `daftar_widgets.dart` ~baris 313).
3. Ganti `SegmentedButton` Daftar/Peta dengan `TabBar` + `TabBarView` (atau dua tombol tab) yang bergaya sama dengan `TiangDataAwalScreen`; isi tab Daftar = daftar per penyulang yang sudah ada; isi tab Peta = `PetaInspeksiTiang`. Pemilih jalur dan pemilih penyulang tetap di atas tab. Pastikan tinggi layar cukup tanpa luapan di 360 px (tab bar kompak).
Tes: ubah tes lama yang menyatakan "hanya terverifikasi" di `daftar_inspeksi_test.dart` / `daftar_widgets_test.dart` menjadi menyatakan v29 (JANGAN dihapus diam-diam; catat di pratinjau tes mana yang diubah). Tambah tes: dua tiang berkoordinat (satu terverifikasi, satu DATA_AWAL) -> `tiangPeta.length == 2`; pin belum terverifikasi bertepi kuning (cari `Key`/widget penanda; bila perlu beri `ValueKey('pin-<id>-kuning')`); tiang tanpa koordinat dihitung di `tidakDiPeta`. Tes UI lewat `InsJarScreen`: ikon peta -> tab Peta tampil, legenda "Tepi kuning = belum terverifikasi" ada, ketuk tab Daftar kembali.
Selesai bila: tes lulus, `flutter test` hijau, analyze bersih, tanpa luapan 360 px.

## H8. Tes jalur nyata ketuk tiang (terverifikasi dan belum)

Berkas: `mobile/test/insjar_screen_ui_test.dart` (tambah). Tidak ada kode produksi baru kecuali bug yang ditemukan.
- (a) `InsJarScreen` -> simpan km Tier 1 -> ikon peta -> Daftar -> ketuk tiang **terverifikasi** -> `PapanPeriksaScreen` terbuka dengan checklist terbuka.
- (b) ketuk tiang **tanpa data** (status `BELUM`; DATA_AWAL = menunggu verifikasi, Papan TERBUKA, aturan v19) -> tampil kartu Data Tiang dengan tombol "Isi Data Tiang"; Papan Periksa terkunci (teks "Papan Periksa terkunci sampai Data Tiang diisi.") dan tombol "Isi Data Tiang" **membuka form** (`TiangFormScreen`), bukan diam. (Ini bug lama: `repo`/`pilihan` yang null membuat tombol tidak berfungsi. Bila tes ini gagal, perbaiki penyambungan di `inspeksi_tiang_screen.dart` baris pembuat `PapanPeriksaScreen`/`PapanSuhuScreen`: berikan `repo: _repo, pilihan: _pilihan` yang sudah dimiliki state itu; nama parameter lihat konstruktor di `papan_periksa_screen.dart` ~baris 38-60.)
- (c) Tier 2 + tiang belum terverifikasi: Papan Suhu terkunci / tombol sesuai aturan yang ada (jangan mengubah aturan; hanya uji dan catat hasilnya).
Selesai bila: tes lulus. Bila (b) mengungkap bug penyambungan, perbaiki dan catat (ini bug yang Ketua laporkan dari APK 1.0.96).

## H9. Arsip dan WA arsip menampilkan Tier

Berkas: `mobile/lib/features/arsip/arsip_tim.dart`, `arsip_tim_view.dart` (baris ~370-415, 436-447), `mobile/lib/features/insjar/insjar_lokal.dart` (`waTeksInsJar`).
1. Judul/baris laporan InsJar di arsip memuat Tier bila ada: "Tier 1", "Tier 2"; header lama tanpa Tier tidak diberi tambahan.
2. `waTeksInsJar`: teks per header; baris Tier di judul; baris koordinat hanya bila terisi. (Bila sudah per header, cukup tes.)
Tes: `arsip_tim_test.dart`: dua laporan InsJar satu tanggal (Tier 1, Tier 2) tampil terbedakan; `insjar_lokal_test.dart`: teks WA header Tier 2 memuat "Tier 2" dan hanya realisasi header itu.
Selesai bila: tes lulus, hijau penuh.

## H10. Gerbang akhir HP

Jalankan penuh: `flutter analyze`, `flutter test`, lalu di `D:\vscode\sisi-v2`: `npm run test`, `npm run test:web`. Semua hijau. Periksa manual (baca kode): tidak ada lagi `fact_check_outlined` di `insjar_screen.dart`; tidak ada `KmTierScreen` yang dibuka dari `InspeksiTiangScreen`; `TiangDataAwalScreen` tidak lagi dibuka dari header InsJar. Tulis hasil dan jumlah tes di pratinjau.

## H11. Cabut sisa km per Tier (HP dan server) - HANYA setelah H10 hijau

Alasan: R1 versi lama menyimpan km di tabel `ins_jar_km`; keputusan akhir km di header. Kode lama harus hilang sebelum production.
HP (hapus berkas dan referensi): `mobile/lib/features/inspeksi_tiang/km_tier_screen.dart`, `km_tier_model.dart` (pindahkan **dulu** fungsi `cekKmAwal`/`cekKmAkhir` bila masih dipakai ke `insjar_form.dart` atau berkas insjar; `cekKmAkhir` memakai `>` ketat), `PapanApi.kmHari/simpanKmAwal/simpanKmAkhir`, antrean km di `AntreanInspeksiTiang`, `KmHari`/`KmTier` di `papan_model.dart`/`RingkasanHarian.km`, tes `mobile/test/km_tier_test.dart` (bagian yang menguji km per Tier; tes `cekKm*` dipertahankan di berkas barunya).
Server: hapus aksi `simpanKmTier` + registrinya di `hosting/sisi-api/inspeksi_tiang.php`, tabel `ins_jar_km` dari `inspeksi_lib.php` (DDL dan daftar unik), `inspeksi_kolom.php`, `inspeksi_umum.php` (kode galat khusus km bila hanya dipakai simpanKmTier), Apps Script `0703_InsJar.js` (tab `insjar_km` di `INSJAR_HEADER_`/`INSJAR_SHEET_`), `0712_Inspeksi_Hostinger.js` (`INSPEKSI_TABEL_` entri `ins_jar_km`), jalankan `node backend\scripts\inspeksi-kolom.js` agar `inspeksi_kolom.php` dibangkitkan ulang, dan hapus `tests/inspeksiTiangKm.test.js` (+ entri di `package.json` scripts.test bila ada) setelah memindahkan tes yang masih relevan (gerbang `KM_AWAL_BELUM_ADA`, kait tutup) ke `tests/insjarPerTier.test.js`. **Jangan** `DROP` tabel di staging.
Selesai bila: `Select-String -Path (git ls-files mobile/lib backend/src hosting tests mobile/test) -Pattern "ins_jar_km|simpanKmTier|KmTierScreen|insjar_km"` kosong (kecuali komentar sejarah di dokumen), `npm run test`, `npm run test:web`, `flutter analyze`, `flutter test` hijau, pin tes skema (slice(-N), jumlah kolom) diperbarui secara sadar bila berubah.
**Bila ragu pada langkah H11 mana pun: berhenti dan tanya.** Salah hapus di sini berisiko.

## Selesai total
Tulis ringkasan di `docs/pratinjau-mingguan/2026-12-04.md` bagian `## Agent C HP (H1-H11)`: berkas diubah, jumlah tes tiap tugas, yang belum terbukti (PHP belum dijalankan; HP belum diuji Ketua), pertanyaan yang tersisa. Laporan akhir ke Hermes: singkat, jujur, Bahasa Indonesia.
