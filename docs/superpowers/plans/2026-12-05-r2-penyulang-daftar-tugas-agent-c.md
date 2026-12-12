# Tugas Agent C (haiku low): daftar tiang per PENYULANG + satu pintu inspeksi (rilis 1.0.99)

Penulis: Agent P (Hermes), 5 Des 2026. Status: **disetujui Ketua** (keputusan bagian 1). Aturan kerja, perintah baku, dan cara berhenti-bertanya: SAMA dengan `docs/superpowers/plans/2026-12-04-r1-hp-tugas-agent-c.md` bagian 0 (baca bagian 0 itu dulu; berlaku penuh). Kerjakan **berurutan J1, J2, ...**; satu tugas selesai = analyze bersih + test hijau; catat tiap tugas di `docs/pratinjau-mingguan/2026-12-05.md` bagian `## Agent C J1-J6` (buat berkas bila belum ada). Bingung / kode beda dari dokumen = BERHENTI, tulis di `## Pertanyaan Agent C` berkas yang sama.

## 1. Keputusan Ketua (final)

Temuan Ketua dari uji APK staging 1.0.98+275:
1. Daftar tiang menampilkan "Belum ada tiang di jalur ini". Filter **harus berisi penyulang** (bukan kode jalur).
2. Ringkasan **Penyulang** dan **Temuan** di kartu Tier tidak boleh bisa diklik; input penyulang/temuan manual dihapus karena sekarang **satu pintu lewat Inspeksi Tiang**.

Jawaban Ketua:
- **Isi daftar tiang = semua tiang penyulang yang dipilih, urut hulu ke hilir.** Bukan "terdekat dari petugas" dan bukan "semua tiang ULP". Tiang yang belum punya penyulang tidak tampil di filter ini.
- Hapus klik ringkasan Penyulang/Temuan di kartu Tier, hapus halaman input penyulang/temuan manual yang tidak terpakai, TETAPI **pertahankan layar temuan untuk tindak lanjut dari lonceng** (`InputTemuanInspeksiScreen`, dibuka dengan `bukaTemuanId` dari notifikasi di `dashboard_shell.dart`).

## 2. Penyebab yang sudah diketahui (jangan diselidiki ulang)

- HP memanggil `getTiangInspeksi {kode}` = semua tiang SATU JALUR (awalan nomor, mis. `PLS`). Untuk petugas, `getPilihanTiang` tidak membawa daftar jalur, jadi pemilih Jalur kosong / jalur tanpa tiang. Kode jalur tidak bermakna di lapangan; penyulang bermakna.
- Tiang dan penyulang: tabel MySQL `tiang_tiang` (satu baris per tiang) dan `tiang_sirkuit` (satu baris per tiang x penyulang; kolom `tiang_id`, `penyulang`, `aktif`, `posisi`, `induk_tiang_id`, ...). Satu tiang bisa punya dua penyulang.
- Server (`hosting/sisi-api/tiang_aksi_baca.php`): `aksiGetTiangInspeksi` (baris ~465) tanpa `kode` = daftar jalur; dengan `kode` = `aksiGetTiangJalur`. Helper: `barisTiang($pdo,$tabel,$where,$param)`, `sirkuitAktifPerTiang($pdo,$subKueri,$param)`, `tiangKeApi($r,$sirkuit)`. HP: `TiangRepository` (`mobile/lib/features/tiang/tiang_repository.dart`) `tiangInspeksi`, `tiangInspeksiLokal`, `jalurInspeksi`.
- Layar: `mobile/lib/features/inspeksi_tiang/inspeksi_tiang_screen.dart` (`_kode`, `_bukaJalur`, dropdown 'Jalur', `PemilihPenyulangDaftar`, `_penyulang`). Model: `daftar_model.dart` (`DaftarInspeksi.saring(penyulang)`).

## J1. Server: `getTiangInspeksi` per penyulang (PHP + tes teks Node)

Berkas: `hosting/sisi-api/tiang_aksi_baca.php` (fungsi `aksiGetTiangInspeksi`). Server APK lama (parameter `kode`) tetap bekerja.
1. Tanpa parameter (`kode` dan `penyulang` kosong): jawaban tetap `['jalur' => ...]` seperti sekarang, DITAMBAH `'penyulang' => [['nama' => 'PNY-A', 'jumlah' => 12], ...]`: penyulang berbeda (huruf besar-kecil dianggap sama, tampilkan penulisan pertama yang ditemukan) dari `tiang_sirkuit` baris `aktif = 1` yang `tiang_id`-nya ada di `tiang_tiang` `aktif = 1`, `jumlah` = banyak tiang berbeda untuk penyulang itu, urut nama (`ksort`/`usort` dengan `strnatcasecmp`). Abaikan penyulang kosong.
2. Dengan `penyulang` (string, `trim`, tidak kosong, maks 100 karakter; selain itu `KumpulGalat` pesan 'Penyulang wajib diisi (maks 100 karakter).'): ambil semua tiang aktif yang punya sirkuit aktif dengan `UPPER(TRIM(penyulang)) = UPPER(TRIM(?))`. Caranya: `$sub = "SELECT tiang_id FROM tiang_sirkuit WHERE aktif = 1 AND UPPER(TRIM(penyulang)) = UPPER(TRIM(?))"`; `$filter = "aktif = 1 AND tiang_id IN ($sub)"`; `$param = [$penyulang]`; `$sirkuit = sirkuitAktifPerTiang($pdo, "SELECT tiang_id FROM tiang_tiang WHERE $filter", $param)` (semua sirkuit aktif tiang itu, termasuk penyulang lain); `$tiang[] = tiangKeApi($r, $sirkuit[teks($r['tiang_id'])] ?? [])` untuk tiap `barisTiang($pdo, 'tiang_tiang', $filter, $param)`. Jawaban `['penyulang' => $penyulang, 'tiang' => $tiang]`.
3. Dengan `kode` (APK lama): tidak berubah.
4. Registrasi aksi (`'getTiangInspeksi' => [...]` ~baris 607): tidak diubah.
Tes (Node, teks): tambah di `tests/inspeksiTiangLanjut.test.js` (atau berkas tes tiang yang sudah memeriksa `aksiGetTiangInspeksi`; cari dengan `Select-String -Path tests\*.js -Pattern "aksiGetTiangInspeksi"`): fungsi memuat `UPPER(TRIM(penyulang))`, `'penyulang' =>` pada cabang tanpa kode, validasi maks 100, dan tetap memanggil `aksiGetTiangJalur` untuk `kode`; tidak ada `getTiangJalur` yang dipindah ke petugas.
Selesai bila: `npm run test` hijau (jumlah tes naik). PHP tidak bisa dijalankan di mesin ini: tulis dengan teliti, tiru gaya fungsi tetangga.

## J2. HP: repositori tiang per penyulang

Berkas: `mobile/lib/features/tiang/tiang_repository.dart`.
1. Tambah `Future<List<PenyulangInspeksi>> penyulangInspeksi(Sesi s)`: `_panggil(s, 'getTiangInspeksi', const {}, detik: 60)`; simpan `_tulis(s, 'inspeksi_penyulang', j)`; bila gagal baca `_baca(s, 'inspeksi_penyulang')`; bila tidak ada, `rethrow`. Bila jawaban tidak memuat kunci `penyulang` (server lama): kembalikan daftar kosong.
2. Tambah kelas kecil `PenyulangInspeksi {String nama; int jumlah}` (di `tiang_model.dart`, dekat `Jalur`), dibuat dari `{nama, jumlah}`.
3. Tambah `tiangInspeksiPenyulang(Sesi s, String nama)`: `_panggil(s, 'getTiangInspeksi', {'penyulang': nama}, detik: 90)`; simpan lokal dengan kunci `inspeksi_pny_${aman(nama)}` (`aman` = ganti karakter selain `[0-9A-Za-z_-]` dengan `_`) lewat `Future.delayed(600ms)` seperti `tiangInspeksi`; kembalikan `_gabungDraf(s, _tiangDari(j))`. Tambah `tiangInspeksiPenyulangLokal(Sesi s, String nama)` untuk membaca cache itu (null bila tak ada).
4. JANGAN menghapus `tiangInspeksi`/`jalurInspeksi` (masih untuk APK lama / tes lain).
Tes: `mobile/test/` (berkas baru `tiang_repo_penyulang_test.dart` atau tambah ke tes repositori yang ada): server palsu `TiangApi` menjawab; daftar penyulang terbentuk, cache dipakai saat panggilan gagal, server lama tanpa `penyulang` = daftar kosong, nama dengan spasi/titik aman sebagai nama berkas. Lihat pola tes repositori lain (`Select-String -Path test\*.dart -Pattern "TiangRepository("`).
Selesai bila: tes lulus, analyze bersih, `flutter test` hijau.

## J3. HP: layar Inspeksi Tiang memakai filter Penyulang

Berkas: `mobile/lib/features/inspeksi_tiang/inspeksi_tiang_screen.dart` (+ `daftar_widgets.dart` bila perlu).
1. Ganti state `_kode` + `_bukaJalur` + dropdown "Jalur" dengan: `List<PenyulangInspeksi> _daftarPenyulang`, `String _penyulangPilih` (kosong = belum ada), `_bukaPenyulang(String nama)`.
2. `_awal()`: setelah `Future.wait` (pilihan, master, harian) panggil `_repo.penyulangInspeksi(widget.sesi)` (bungkus try; bila gagal / kosong: pakai cadangan = penyulang berbeda dari `_pilihan.jaringan` (`PilihanTiang.jaringan` = daftar `JaringanSwitching(sectionId, penyulang, section)` di `mobile/lib/features/switching/switching_model.dart`; ambil `.penyulang`), jumlah 0). Pilih otomatis penyulang pertama bila ada, lalu `_bukaPenyulang`.
3. `_bukaPenyulang(nama)`: seperti `_bukaJalur` lama tetapi memakai `_repo.tiangInspeksiPenyulang` dengan cadangan `...Lokal` (`galatSementara`), set `_penyulang = nama` (filter `DaftarInspeksi.saring`), `_terbuka` lewat `_api.terbukaJalur(nama, ids)` HANYA bila `terbukaJalur` menerima kunci bebas; periksa `papan_api.dart terbukaJalur`: bila parameter pertama dipakai sebagai kunci simpanan `terbuka_$kode`, pakai `nama` yang sudah dibersihkan (`aman`) sebagai kunci, tidak mengubah kontrak server.
4. Dropdown: label **"Penyulang"**, item `'${p.nama} · ${p.jumlah} tiang'` (jumlah 0 dari cadangan: hanya nama), `onChanged` memanggil `_bukaPenyulang`. HAPUS `PemilihPenyulangDaftar` (filter ganda) dan variabel `_kode`/`_bukaJalur` yang tidak terpakai.
5. `_isiDaftar`: `d.saring(_penyulang)`; pesan kosong: **"Belum ada tiang untuk penyulang ini."** Tiang dua penyulang tidak boleh muncul sebagai grup penyulang lain (saring sudah menjaga).
6. Tab Peta (`PetaInspeksiTiang`) memakai `penyulang: _penyulang`. Teks di bawah peta memakai kata "penyulang", bukan "jalur" (`daftar_widgets.dart` ~baris 273: 'Belum ada tiang berkoordinat di penyulang ini.').
7. Tidak boleh ada lagi kata "Jalur" di layar ini (cari `Select-String -Pattern "Jalur|jalur" inspeksi_tiang_screen.dart daftar_widgets.dart` dan ganti teks yang tampil ke pengguna).
Tes (tambah ke `mobile/test/insjar_screen_ui_test.dart`; perbarui server palsu): `getTiangInspeksi` tanpa parameter menjawab `{'jalur': [], 'penyulang': [{'nama':'PLG1','jumlah':2},{'nama':'PLG2','jumlah':1}]}` (meniru petugas: TANPA jalur); dengan `{'penyulang':'PLG1'}` menjawab tiang PLG1. Kasus: (a) layar menampilkan pemilih "Penyulang" berisi dua item dan TIDAK ada teks "Jalur"; (b) penyulang pertama otomatis terpilih dan tiangnya tampil; (c) memilih PLG2 memuat tiangnya; (d) penyulang tanpa tiang = "Belum ada tiang untuk penyulang ini."; (e) server 500 = galat + "Coba lagi" (tes `H5 (a2)` yang ada disesuaikan); (f) tanpa luapan 360 px; (g) server lama (tanpa kunci `penyulang`) memakai cadangan `getPilihanTiang.jaringan`. Tes lama yang masih memakai fake `{'jalur': [...]}` / 'getTiangInspeksi' + `kode` diperbarui, bukan dihapus.
Selesai bila: tes lulus, analyze bersih, `flutter test` hijau.

## J4. HP: kartu Tier satu pintu (hapus klik Penyulang/Temuan dan halaman input manual)

Berkas: `mobile/lib/features/insjar/insjar_screen.dart` (1111 baris; hati-hati).
1. Di `_kartuTier` (~baris 905): `AngkaRingkas('Penyulang', real.length)` dan `AngkaRingkas('Temuan', ...)` TANPA `onTap` (angka tetap tampil). `Total Tiang` tetap.
2. Hapus "halaman" Penyulang dan Temuan: enum `HalamanInsJar` menjadi hanya `utama` (atau hapus enum dan semua cabang `_halaman`; pilih yang paling kecil risikonya, mis. biarkan enum bernilai satu). Hapus `_halamanPenyulang`, `_halamanTemuan`, `_kartuPenyulang`, bagian "Penyulang utama per Tier" di halaman utama (`_bagianPenyulang`/pemakai `labelTambah: 'Tambah penyulang'` ~baris 850-960), tombol/Kembali header yang hanya untuk halaman itu, dan fungsi yang hanya dipakai oleh bagian itu (tambah/ubah/hapus penyulang & temuan manual, `_isianRealisasi`, `_tambahPenyulang`, dll.). CARA AMAN: hapus pemanggilnya dulu lalu jalankan `flutter analyze`; hapus hanya yang dilaporkan `unused_element`/`unused_field`/`unused_import`. Jangan menghapus yang masih dipakai (kartu Tier, form mulai/km, WA, sinkron, kartu status, penghapusan data hari lalu).
3. PERTAHANKAN: `InputTemuanInspeksiScreen` (`mobile/lib/features/insjar/input_temuan_inspeksi_screen.dart`) dan semua pemanggilnya selain dari kartu ini (`dashboard_shell.dart` lonceng `bukaTemuanId`, daftar temuan admin). `InsJarStore.simpanRealisasi/simpanTemuan` dan `InsJarLokal` TIDAK dihapus (antrean lama dan sinkron memakainya; realisasi tetap dibuat server dari inspeksi tiang).
4. Teks kartu "Mulai inspeksi" tidak lagi menjanjikan input penyulang manual: periksa `_halamanAwal` langkahnya ('Daftar tiang: Papan Periksa / Papan Suhu per tiang' sudah benar; pastikan tidak ada langkah "Penyulang utama: tier, section, total tiang").
Tes (`mobile/test/insjar_screen_ui_test.dart`): (a) kartu Tier tidak punya aksi ketuk pada angka Penyulang dan Temuan (ketuk angka tidak membuka halaman; layar tetap halaman utama); (b) teks "Tambah penyulang" tidak ada di mana pun; (c) tombol Kembali halaman anak tidak ada; (d) kartu tetap menampilkan angka Penyulang/Temuan/Total Tiang dari data server; (e) 360 px tanpa luapan. Tes lama yang menguji halaman/form penyulang atau temuan manual lewat `InsJarScreen` (cari `Select-String -Path test\*.dart -Pattern "Tambah penyulang|HalamanInsJar|halamanPenyulang"`): DIHAPUS bila memang menguji fitur yang dihapus (Ketua menyetujui); daftar tes yang dihapus dicatat di pratinjau satu per satu (nama tes + alasan). Tes `InsJarLokal`/`InsJarStore` (logika data) JANGAN dihapus.
Selesai bila: analyze bersih, `flutter test` hijau, tidak ada import/unused tersisa.

## J5. Gerbang akhir

`flutter analyze`, `flutter test`, `npm run test`, `npm run test:web` hijau. Cek manual (baca kode): tidak ada kata "Jalur" tampil ke pengguna di `InspeksiTiangScreen`; `fact_check`/`TiangDataAwalScreen` tetap tidak dibuka dari header InsJar; `InputTemuanInspeksiScreen` masih dibuka dari `dashboard_shell.dart`. Perbaikan `arsip_tim_view.dart` (tanpa `removeTop`) tetap ada. Tulis ringkasan di pratinjau: berkas, jumlah tes, tes yang dihapus, yang belum terbukti (PHP belum jalan; HP belum diuji).

## J6. (Hermes mengerjakan) spec dan rilis
Aturan baru v30 (daftar tiang per penyulang; satu pintu inspeksi) dicatat di spec oleh Agent P. Rilis 1.0.99 oleh Agent D / Hermes. Agent C tidak mengerjakan J6.
