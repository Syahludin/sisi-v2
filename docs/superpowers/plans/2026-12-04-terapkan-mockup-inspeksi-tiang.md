# Rencana: terapkan mockup Inspeksi Tiang ke HP (4 Des 2026)

**Status: usulan, menunggu persetujuan Ketua.** Disusun Agent P. Tidak ada kode yang diubah. Revisi 4 Des 2026 (sore): memuat keputusan Ketua K1, K2, K7 dan urutan rilis APK 1.0.97. **Revisi 4 Des 2026 (malam, ke-3): keputusan final Ketua "satu header per Tier", K20-K22, K24-K26 sudah MASUK (terjawab); bagian 4A ditulis ulang (tugas R1.1-R1.13). Keputusan terbuka sisa: Q1 (tiang "tidak ditemukan" ikut Tier kerja) di 4A.7.** Catatan penamaan: "R1.x" = nomor tugas revisi; titik cek rilis memakai huruf (R1b/R1c/R1d) dan tidak sama dengan tugas.

Acuan:
- Mockup: `docs/superpowers/specs/mockup/inspeksi-tiang-tim-dan-c4a-hp.html` (bagian Tim Inspeksi; frame: Daftar Tiang, Laporan Utama, Pilih Tier 1/2, Tab Peta, Terverifikasi (lihat), Ubah, Ada perubahan menunggu, Belum terverifikasi, Tiang 2 penyulang, Tier 1 terisi, Tier 2 terisi, Data tertahan di HP, Tersimpan Tier 1/2).
- Aturan: `docs/superpowers/specs/2026-12-01-realisasi-tiang-design.md` (v19-v27).
- Keadaan HP: APK staging 1.0.96+272, kode `mobile/lib/features/inspeksi_tiang/*.dart` dan `mobile/lib/features/tiang/tiang_form_screen.dart` (pohon kerja belum di-commit).
- Frame C4A di berkas mockup yang sama tidak dibahas di sini (bukan bagian temuan Ketua).

## 1. Temuan Ketua dan penyebabnya di kode

**Temuan 1: petugas masih mengisi koordinat.** Terbukti di `tiang_form_screen.dart` ~baris 525-541: `KolomKoordinat` (bisa diketik + tombol GPS) dan tombol "Pilih di Peta" untuk petugas (`modePetugas`) maupun usulan. `IsianTiang.cek` (`tiang_model.dart` ~613) malah mewajibkan koordinat "Ambil dengan GPS atau pilih di peta".

**Temuan 2: form inspeksi tidak terlihat.** Dua penyebab, keduanya terbukti dari kode:
1. `inspeksi_tiang_screen.dart` `_ketuk` (baris 196-198) membuat `PapanPeriksaScreen` **tanpa** `repo`, `pilihan`, `daftar`, `kode`, `sectionDari`. Akibatnya di layar Papan: tombol "Isi Data Tiang" / "Ubah Data Awal" / "Ada Perubahan Data" tidak melakukan apa-apa (`_bukaForm` keluar bila `repo == null`), foto tiang tidak dimuat, dan Papan tetap terkunci. `PapanSuhuScreen` dipanggil dengan cara yang sama (baris 185). Ini bug penyambungan, bukan desain.
2. `papanTerbuka()` (`data_tiang_model.dart`) mengunci Papan selama keadaan `belumAda`. Ini **sesuai** mockup/spec (v15 "Papan periksa terkunci sampai isian wajib lengkap"). Yang kurang: tidak ada alur dua langkah yang jelas dan tidak ada "lanjut otomatis" setelah Data Tiang diisi.

Catatan: kemungkinan Ketua membuka form Data Tiang dari menu Verifikasi Tiang / Data Awal (`verifikasi_tiang_screen.dart`, `tiang_data_awal_screen.dart`, `jalur_tiang_screen.dart`), bukan dari "Inspeksi Tiang". Itu menu lain yang memang hanya berisi form Data Tiang. Pintu Inspeksi Tiang hanya ikon di header Inspeksi Jaringan (`insjar_screen.dart` baris 987). (Pertanyaan asal-menu ini sudah tidak dipakai; K7 sekarang = alur km di awal.)

## 2. Keputusan Ketua (final, 4 Des 2026; menggantikan default lama)

- **K1 = GPS otomatis, diperkuat (disetujui).** Tanpa kolom ketik dan tanpa "Pilih di Peta" di alur Data Tiang. Akurasi ≤ 15 m lolos; 15-50 m boleh "Pakai juga"; > 50 m hanya "Coba lagi". GPS dipanaskan sejak daftar tiang dibuka; kumpulkan beberapa fiksasi 10-15 dtk, pilih terbaik / rata-rata berbobot; indikator akurasi langsung + hitung mundur; Simpan aktif saat lolos ambang atau waktu habis; akurasi + sumber dicatat. Rinci di T2a/T2b.
- **K2 = B2 (disetujui).** Form Data Tiang INLINE satu layar sesuai mockup, satu tombol kirim. Alur dua langkah (B1) **dibuang**. Dampak besar, dipecah jadi T3b-1..T3b-4.
- **K7 = ALUR BARU "Form km di awal" (disetujui; perubahan aturan v28, dicatat di spec setelah rencana ini disetujui).** Membuka Inspeksi Tiang → form km (pilih Tier + km awal wajib) → Daftar Tiang (petugas memilih sendiri tiang/penyulang) → km akhir di form yang sama (menutup laporan tier itu). Rinci di T1a-T1c.

Perubahan aturan yang harus dicatat di spec (v28): (a) km awal diisi di awal per Tier, bukan bersama km akhir di akhir; (b) laporan ditutup **per Tier** (semua penyulang pada Tier itu), bukan per penyulang+Tier seperti v22; (c) koordinat tiang tanpa Pilih di Peta; (d) form Data Tiang inline. Mockup (`bagForm` masih memuat tombol Peta, kartu "Kirim Laporan Tier n" per penyulang) perlu dikoreksi **setelah** rencana ini disetujui; belum saya ubah.

## 3. Tabel selisih per frame / layar

Tingkat: **wajib** = mockup disepakati dan HP tidak memilikinya / berbeda fungsi; **kecil** = tampilan atau kenyamanan. "Terbukti" artinya dibaca dari kode Dart; PHP belum pernah dijalankan (catatan 3 Des).

| # | Frame / layar | Mockup menunjukkan | HP sekarang | Selisih | Berkas Dart | Tingkat |
|---|---|---|---|---|---|---|
| S1 | Belum terverifikasi: koordinat | Kolom koordinat baca saja + tombol ⟳ GPS + 🗺 Peta (`bagForm`) | Kolom bisa diketik + Ambil GPS + "Pilih di Peta"; validasi menolak bila kosong | Bertentangan dengan temuan Ketua 1 (mockup sendiri masih memuat Peta). Ketua minta otomatis | `tiang/tiang_form_screen.dart` ~525-545, `tiang/tiang_model.dart` ~523-650 | wajib |
| S2 | Papan terbuka dari daftar | Data Tiang ① dan Inspeksi ② satu layar; tombol "Isi / Ubah Data" bekerja | `PapanPeriksaScreen` dibuat tanpa `repo/pilihan` → tombol Data Tiang mati, foto tiang kosong, Papan terkunci tanpa jalan keluar | Bug penyambungan (temuan 2) | `inspeksi_tiang_screen.dart` 182-199; `papan_periksa_screen.dart` 157-172; `papan_suhu_screen.dart` 144 | wajib |
| S3 | Belum terverifikasi → Papan | Bagian ② tampil terkunci "🔒 Lengkapi Data Tiang dulu" di bawah ①, form ① inline, satu tombol "Kirim Data Tiang + Simpan Inspeksi" | Form Data Tiang di layar terpisah (`TiangFormScreen`), Papan tidak lanjut otomatis setelah form ditutup; tombol simpan pudar "Isi Data Tiang dulu" | Alur beda: dua layar vs satu layar satu kirim (lihat K2) | `papan_periksa_screen.dart` 299-325, `data_tiang_kartu.dart` | wajib |
| S4 | Papan Tier 1 terisi: tampilan | Diagram tiang bergambar (bagian bisa diketuk, warna = status, 🔒 temuan lama), legenda, rekap 4 angka + bar, kelompok berwarna dengan ubin (R/S/T berdampingan), tombol "✓ Semua Baik / Sisa Baik (n)" per kelompok, "Sisa yang belum: Tidak Dicek" | Rekap angka + bar ada. Tidak ada diagram, ubin, atau tombol sisa Tidak Dicek. Kelompok = akordeon dengan kartu item panjang (3 tombol per item, temuan inline), tombol "Sisa Baik" ada | Tampilan dan cara isi beda jauh | `papan_periksa_screen.dart` 437-640 | wajib |
| S5 | Isi satu item | Lembar bawah per item: Baik / Ada Temuan / Tidak Dicek, kartu "Temuan baru n", daftar 🔒 temuan lama (kode, tanggal, tindak lanjut), riwayat item, "Simpan" dan "Simpan & Berikutnya ›" (loncat ke item belum diisi) | Isi inline di kartu; temuan terkunci tampil di kartu; tanpa riwayat item; tanpa loncat ke item berikutnya | Lembar bawah + riwayat + berikutnya belum ada | `papan_periksa_screen.dart` 537-640, `papan_model.dart` | wajib |
| S6 | Banner temuan lama | "🔒 n temuan lama belum ditindaklanjuti" di atas Papan | Tidak ada banner, hanya kotak terkunci per item | Banner belum ada | `papan_periksa_screen.dart` | kecil |
| S7 | Footer simpan Tier 1/2 | Status "Data tiang: acuan/lengkap/diubah", "Periksa x/y", "n temuan baru" + tombol sesuai mode ("Simpan Inspeksi Tier n", "Simpan Perubahan Tier n", "Kirim Perubahan + Simpan Inspeksi") | Satu tombol "Simpan Tier 1 (n belum lengkap)"; tanpa baris status | Baris status + label per mode belum ada | `papan_periksa_screen.dart` `_BarSimpan` | kecil |
| S8 | Pilih penyulang (tiang 2 penyulang) | Kartu "Penyulang yang diinspeksi *" dengan status per penyulang ("belum diinspeksi / Tier 1 …"), kotak "Penyulang n · belum diisi di Data Tiang" | `PemilihPenyulang` chip tanpa status per penyulang, tanpa kotak slot kosong | Status per penyulang belum tampil | `papan_periksa_screen.dart` 391-419 | kecil |
| S9 | Layar Tersimpan Tier 1/2 | Kartu hero (Baik / ada temuan, "data lama ditimpa", status verifikasi), 3 angka, daftar "Temuan baru" (jenis, fasa, kode TJR, 📷 foto, jumlah), tombol "Lanjut: tiang berikutnya ›" dan "Kembali ke Daftar" | Hanya SnackBar "Tersimpan: n temuan" lalu kembali ke daftar | Layar hasil belum ada | `inspeksi_tiang_screen.dart` `_pesanHasil` 208-219 | wajib |
| S10 | Tersimpan: kode TJR di daftar temuan | Setiap temuan menampilkan kode TJR.xxxx | Jawaban server hanya angka (`jumlahTemuan`, `temuanBaru`, `ditautkan`); kode per temuan tidak dikirim | Perlu PHP kecil bila kode wajib tampil | `hosting/sisi-api/inspeksi_tiang.php` ~332 | kecil |
| S11 | Ubah data tersimpan hari ini | Banner biru "✎ Mengubah data tersimpan", isian terakhir dimuat, tombol "Simpan Perubahan Tier n"; Tier tersimpan bertanda "tersimpan · ketuk untuk mengubah" | Papan selalu mulai kosong (`_muat` hanya memuat temuan terbuka). Label "tersimpan, ketuk untuk mengubah" ada di lembar tiang, tetapi isian lama tidak dimuat | Aturan v21-C/D (edit = menimpa) tidak bisa dijalankan dari HP. Butuh data isian tersimpan | `papan_periksa_screen.dart` 98-121; `papan_suhu_screen.dart`; PHP | wajib |
| S12 | Pilih Tier 1/2 (lembar tiang) | Kartu "Inspeksi Tier 1 · Visual" / "Tier 2 · ThermoVision" dengan tag tersimpan/terkunci; pesan 🔒; Tiang tidak ditemukan dengan form inline (alasan wajib, penjelasan riwayat dihitung/tidak, alasan yang tercatat ditampilkan, Tier tetap bisa dipilih) | Chip penyulang + 3 tombol; tidak ada penjelasan riwayat; alasan tidak ditemukan lewat dialog; alasan tercatat tidak ditampilkan | Tampilan dan teks bantu beda | `inspeksi_tiang_screen.dart` `_LembarTiang` 393-466, `_simpanTidakDitemukan` 221-246 | kecil |
| S13 | Daftar: pencarian | Kolom "Cari nomor tiang…" + Cari + ⌗ Pindai | Tidak ada | Belum ada. Pindai butuh paket pemindai (belum ada di `pubspec.yaml`) | `inspeksi_tiang_screen.dart` | wajib (Cari), kecil (Pindai) |
| S14 | Daftar: saringan | Chip Semua / Belum diinspeksi / Sudah / Perlu verifikasi dengan jumlah | Hanya chip penyulang ("Semua", nama penyulang) | Saringan status belum ada | `daftar_model.dart`, `daftar_widgets.dart` 185-207 | wajib |
| S15 | Daftar: buka / tutup semua | Dua tombol "Buka semua / Tutup semua" | Tidak ada | Belum ada | `inspeksi_tiang_screen.dart` `_isiDaftar` | kecil |
| S16 | Daftar: baris tiang | Nomor + nomor aset, chip status verifikasi (✓ ⏳ ✎), ikon peralatan penyulang, penanda (tertahan, ⚑ cek admin, 🔒 n terbuka, ada perubahan data, 2 penyulang), "Berikutnya" | Nomor + "status verifikasi · hasil", chip "Berikutnya" dan penanda (`b.tanda`); tanpa ikon peralatan, tanpa 🔒 n terbuka, tanpa nomor aset | Sebagian penanda belum ada | `daftar_widgets.dart` 140-183, `daftar_model.dart` | kecil |
| S17 | Daftar: kartu laporan + progres | Satu kartu: tautan Laporan Utama, cincin progres, "n ada temuan · n perlu verifikasi · n tertahan di HP", dan baris Laporan Tier per penyulang (Kirim Laporan Tier n inline) | Kartu laporan terpisah (teks) + `KartuProgresDaftar` (n/total); tanpa baris laporan Tier di daftar | Cincin dan baris laporan inline belum ada | `inspeksi_tiang_screen.dart` 318-322, 365-391; `daftar_widgets.dart` 49-79 | kecil |
| S18 | Daftar: banner data tertahan | Banner merah "n data tiang tertahan di HP" → ketuk ke Pilih Data | Tidak ada banner ke Pilih Data; hanya chip "Tertahan di HP" di baris; `_antre` banner untuk antrean | Banner tertahan belum ada | `inspeksi_tiang_screen.dart` 294-322 | wajib |
| S19 | Daftar: footer | "＋ Tiang tidak ada di daftar" → form Tiang Baru | Tidak ada | Belum ada (form Tiang Baru ada di modul Tiang) | `inspeksi_tiang_screen.dart`; `tiang/jalur_tiang_screen.dart` 171 | kecil |
| S20 | Daftar: pilih jalur | Tidak ada dropdown; kepala = section; semua penyulang tiang tampil | Dropdown "Jalur" + chip penyulang | Beda desain; mungkin sengaja (petugas punya banyak jalur) | `inspeksi_tiang_screen.dart` 323-344 | kecil (K5) |
| S21 | Tab Peta | Pin hijau/merah/putih, posisi Anda, skala, info "n tampil · n disembunyikan"; ketuk pin → kartu pin (nomor, jarak dari Anda, tombol per penyulang dengan status + peralatan) lalu pilih Tier | `flutter_map` (OSM) dengan pin berwarna, posisi Anda, skala, legenda, catatan tersembunyi. Ketuk pin langsung membuka lembar tiang; tanpa kartu pin / jarak | Kartu pin dan jarak belum ada; pin abu "tidak ditemukan" belum dicek | `daftar_widgets.dart` 209-319 | kecil |
| S22 | Laporan Utama | Ringkasan hari ini (n/total tiang, temuan baru, laporan terkirim, km), kartu per penyulang (bar, Tier 1, Tier 2, Temuan baru, Tdk ditemukan), baris Laporan Tier dengan form Km awal / Km akhir / Kendala inline | `LaporanUtamaScreen` memakai kartu per penyulang + dialog Kirim Laporan (km awal, km akhir, kendala), tolak bila antrean belum kosong. Tampilan kartu belum dicocokkan baris demi baris | Kemungkinan selisih tata letak (dialog vs inline, grid empat angka). Belum dibandingkan rinci | `laporan_utama_screen.dart` | kecil |
| S23 | Tier 2 terisi | Kartu Isolator selalu ada, Arrester / Switching dengan sakelar "tercatat di data tiang", 3 kotak fasa R/S/T per komponen dengan ΔT langsung, lencana Normal/Waspada/Kritis, kartu sambungan multi-fasa (jenis, fasa yang ada, gawang, jarak, acuan konduktor bila 1 fasa), pertanyaan "Titik ini sama?", cincin "x/y titik lengkap · waspada · kritis" | Kartu titik ukur satu fasa per kartu dengan dropdown komponen, acuan Fasa lain/Konduktor, tombol "Tambah titik ukur"; sakelar Arrester/Switching ada; "Titik sama?" ada sebagai dropdown; tanpa ringkasan x/y di footer | Cara isi beda (per titik vs per komponen 3 fasa); model server (satu baris per fasa) memungkinkan UI mockup tanpa ubah PHP | `papan_suhu_screen.dart` 111-300, `suhu_model.dart` | wajib |
| S24 | Tier 2 untuk tiang belum terverifikasi | Kartu "🔒 Data Tiang hanya di Inspeksi Tier 1" | Ada pesan serupa (merah) + tombol simpan mati | Sesuai (teks sedikit beda) | `papan_suhu_screen.dart` 144-150 | kecil |
| S25 | Data tertahan di HP: layar hasil | Layar "Sebagian tersimpan": hasil inspeksi masuk server, data tiang tertahan, tombol "Pilih Data yang Dipakai ›" / "Nanti saja" | Tidak ada layar khusus; SnackBar saja; tombol Pilih Data hanya ada di kartu Data Tiang | Layar penjelas belum ada | `inspeksi_tiang_screen.dart`, `data_tiang_kartu.dart` | kecil |
| S26 | Pilih Data yang Dipakai | Per kolom bandingkan HP vs server, tombol "Pakai semua isian saya / server", "Kirim ke Admin" aktif bila semua kolom dipilih | `PilihDataScreen` ada: perbandingan per kolom, "Kirim Usulan (n kolom dari HP)", "Pakai Data Server, Buang Data HP". Logika sama, label beda | Hampir sesuai | `pilih_data_screen.dart` | kecil |
| S27 | Terverifikasi (lihat) / usulan | Kartu foto + jarak + nomor + Fisik/Ukuran/Sisi + baris per penyulang; usulan tampil "dicoret → baru"; catatan perubahan (riwayat) bisa dibuka | `KartuDataTiang`: foto, jarak, nomor, 3 fakta, baris penyulang, kotak usulan (daftar teks). Tidak ada tampilan coret → baru per kolom dan tidak ada daftar catatan perubahan | Coret → baru dan riwayat catatan belum ada | `data_tiang_kartu.dart` | kecil |
| S28 | Komentar kode usang | — | Header `inspeksi_tiang_screen.dart` masih menulis "Tier 2 belum ada di HP" padahal sudah ada | Dokumentasi saja | `inspeksi_tiang_screen.dart` 25 | kecil |

Ringkasan: **28 selisih** (wajib 11: S1, S2, S3, S4, S5, S9, S11, S13 (Cari), S14, S18, S23; kecil 17).


## 4. Tugas bernomor (revisi: 14 tugas, 21 sub-tugas)

Urutan = urutan kerja Agent C. Tiap sub-tugas berdiri sendiri, selesai dengan `flutter analyze` + `flutter test` hijau; tes ditulis dulu (TDD). **[PHP]** = butuh PHP/backend, **PHP belum pernah dijalankan di mesin ini**: tesnya berbasis teks Node (`node --test tests/inspeksiTiang*.test.js`, baca berkas PHP sebagai teks seperti tes yang sudah ada; jalan sungguhan hanya bila `PHP_BIN` ada, selain itu hanya di staging dari APK). Aturan tes UI: **wajib menguji jalur nyata** (layar dibuat lewat jalur yang sama dengan produksi: `InspeksiTiangScreen` → `_ketuk` → Papan, dengan `repo` yang benar-benar diteruskan). Dilarang objek palsu yang sendiri menyertakan `repo`/`pilihan`; palsu hanya boleh di lapisan HTTP / berkas (`PapanApi`, `TiangRepo`), bukan di pintu masuk layar. Bug yang lolos justru karena tes membuat layar dengan `repo` palsu.

### Urutan rilis APK 1.0.97 (Ketua)

| Titik cek (build staging oleh Agent D) | Isi | Dampak server |
|---|---|---|
| **R1** | T1a + T1b + T1c (form km di awal → daftar tiang, km akhir di form yang sama) | PHP baru + skema `SKEMA_INSPEKSI_VERSI` 3→4 + backend Apps Script (daftar tabel) |
| **R2** | T2a + T2b (GPS otomatis) + T3a (penyambungan repo/pilihan Papan) | tidak ada |
| **R3 = 1.0.97** | T3b-1..T3b-4 (Data Tiang inline B2) | tidak ada (server menerima dua panggilan seperti sekarang) |
| **R1b (usulan, 4 Des malam; setelah R2/T3a)** | R1.1-R1.7 (km satu pintu di kartu utama = insjar_header, koordinat dibuang, ikon Inspeksi Tiang dihapus, tombol peta sesudah km, daftar tanpa form km lama) | **PHP + Apps Script + APK bersama** (server dulu, lalu APK; APK 1.0.97+273 tidak kompatibel dengan server baru, lihat 4A.5) |
| **R1c (usulan)** | R1.8-R1.9 (daftar + peta 2 tab semua tiang, penanda belum terverifikasi, ketuk belum terverifikasi) | tidak ada (APK saja pada default lingkup jalur; K24 "semua tiang ULP" bisa menambah PHP kecil) |
| **R1d (usulan)** | R1.10-R1.11 (pembersihan kode km per Tier, dokumen + spec v29) | Apps Script/PHP ikut deploy bila tabel `ins_jar_km` dicabut |

Bila B2 (R3) molor, 1.0.97 dirilis dari R2 dan B2 pindah ke 1.0.98. Tugas T4-T14 menyusul setelah Ketua menguji R3. R1 harus dideploy **bersama** server (APK baru butuh aksi baru; server baru menolak APK lama, lihat K15).

### T1. Form km di awal (K7). Menggantikan: alur "Kirim Laporan Tier n" dialog (km awal+akhir sekaligus) di `laporan_utama_screen.dart` dan aksi `kirimLaporanTier`.

**Jawaban penyimpanan km.** Km sekarang melekat pada `ins_jar_realisasi` (satu baris per tanggal+tim+penyulang+tier, `km_awal`, `km_akhir`, `kendala`, `ditutup_pada`; ditulis `aksiKirimLaporanTier` di `inspeksi_tiang.php` ~676, dibaca `aksiGetInspeksiTiangHarian` ~719). Realisasi dibuat otomatis saat tiang pertama penyulang itu disimpan (`tiangInsRealisasi` ~122), jadi saat km awal diisi belum ada realisasi. Rancangan:

- Tabel baru **`ins_jar_km`** (MySQL, mengikuti pola `ins_*`): satu baris per **header (tanggal+tim) + Tier**. Kolom: `km_id` (uuid), `header_id`, `kode_header`, `tanggal`, `tim`, `tim_id`, `tier` (teks 'Tier 1' / 'Tier 2', sama dengan `ins_jar_realisasi.tier`), `km_awal`, `km_akhir`, `kendala`, `ditutup_pada`, `id_baris` (idempotensi antrean), kolom audit standar (`dibuat_oleh`, `diubah_oleh`, `timestamp`, `timestamp_update`, `revision`). Kunci unik (`header_id`, `tier`).
- Realisasi per penyulang tidak diubah strukturnya. Saat dibuat memakai km_awal baris km Tier-nya (salinan, supaya Laporan Utama dan Apps Script `0713_InsJar_Panjang.js` yang membaca `ins_jar_realisasi` tetap berfungsi).
- Saat km akhir disimpan (= tutup): baris km diberi `ditutup_pada`; server menyalin `km_awal`, `km_akhir`, `kendala`, `ditutup_pada`, `status_panjang = 'MENUNGGU'`, `metode_panjang = ''` ke **setiap** `ins_jar_realisasi` pada header itu dengan Tier itu. Panjang tetap dihitung Apps Script dari jarak jalan tiang awal → tiang akhir (v25-v27). **Aturan "km hanya odometer, panjang dari jarak tiang" tidak berubah.**
- Simpan inspeksi (`simpanInspeksiTiang`) menolak bila baris km Tier itu belum ada (`KM_AWAL_BELUM_ADA`) atau sudah ditutup (`LAPORAN_SUDAH_DIKIRIM`; pengecekan realisasi ditutup ~238 tetap dipertahankan).
- Lupa km akhir: baris km tetap terbuka, realisasi tidak berstatus MENUNGGU (panjang tidak dihitung, data inspeksi tetap utuh). Hari berikutnya `getInspeksiTiangHarian` mengembalikan `kmTertunggak` (baris km terbuka milik tim dari hari sebelumnya, maks 7 hari); HP menampilkan banner "Km akhir Tier n tanggal … belum diisi" yang membuka form km tanggal itu. Isi susulan diizinkan sampai N hari (K12). Tidak ada tutup otomatis.
- Ganti Tier di hari yang sama: tiap Tier punya baris km sendiri; mulai Tier 2 = isi km awal Tier 2 (tidak mengubah Tier 1). Km Tier 1 dan Tier 2 adalah dua ruas odometer terpisah; tidak ada pemeriksaan silang (hanya km akhir > km awal dalam satu Tier).
- Offline: km awal masuk antrean berkas yang sama dengan inspeksi (`AntreanInspeksiTiang`, urutan terjaga: km awal selalu lebih dulu dari inspeksi Tier itu); form km dan daftar tetap bisa dibuka tanpa sinyal memakai status km tersimpan lokal. **Km akhir tetap harus online dan antrean Tier itu kosong** (aturan v21-7 tidak berubah).

#### T1a. [PHP] Penyimpanan km per Tier di server
- Berkas: `hosting/sisi-api/inspeksi_tiang.php` (aksi baru `simpanKmTier`; `tiangInsRealisasi`; `aksiSimpanInspeksiTiang`; `aksiGetInspeksiTiangHarian`; hapus `aksiKirimLaporanTier` + registri), `hosting/sisi-api/inspeksi_lib.php` (skema + `SKEMA_INSPEKSI_VERSI` '3'→'4', DDL `ins_jar_km`), `hosting/sisi-api/inspeksi_kolom.php` (dihasilkan ulang oleh `backend/scripts/inspeksi-kolom.js`), `backend/src/modules/07_Inspeksi/0712*.js` (`INSPEKSI_TABEL_`: tambah `ins_jar_km` supaya ikut impor/tarikan/ekspor/Koreksi Data), `backend/src/modules/07_Inspeksi/0703_InsJar.js` (daftar kolom bila tab Sheet `ins_jar_km` dibuat). Tab Sheet baru mengikuti aturan huruf kolom spec; bila Ketua mau tab-nya, kolom dituliskan di spec sebelum kode.
- Perilaku `simpanKmTier {tier, kmAwal?, kmAkhir?, kendala?, idBaris?, kmId?}` (menu `OPS_INSJAR_INPUT`, petugas):
  1. Tanpa baris: `kmAwal` wajib (0-100000) → buat baris (header hari ini lewat `tiangInsHeaderHariIni`, di luar transaksi seperti sekarang).
  2. Baris ada & terbuka: `kmAwal` boleh diubah (revisi dicatat audit); `kmAkhir` > `kmAwal` wajib bila ada (`KM_AKHIR_KURANG`); `kmAkhir` terisi = tutup dan salin ke realisasi seperti di atas, `INSJAR_KM_TUTUP` ke audit.
  3. Baris ada & sudah ditutup: kiriman sama = `duplikat: true`; berbeda = `LAPORAN_SUDAH_DIKIRIM`.
  4. `kmId` (opsional) menargetkan baris hari lalu (km tertunggak).
  5. Tutup tanpa satu pun tiang diinspeksi pada Tier itu: diizinkan (baris km ditutup, tanpa realisasi) bila K13 = ya; bila tidak, `LAPORAN_KOSONG`.
  6. Jawaban: `{kmId, tier, kmAwal, kmAkhir, kendala, ditutupPada, duplikat}`.
- `getInspeksiTiangHarian` menambah `km: [...]` (baris hari ini) dan `kmTertunggak: [...]`; `laporan` (per realisasi) tetap ada tanpa tombol kirim.
- Tes (teks Node, berkas baru `tests/inspeksiTiangKm.test.js`, gaya `tests/inspeksiTiang.test.js`): aksi `simpanKmTier` terdaftar dan `kirimLaporanTier` tidak lagi; `ins_jar_km` ada di `inspeksi_kolom.php` dan DDL `inspeksi_lib.php` dengan kunci unik (`header_id`,`tier`); `SKEMA_INSPEKSI_VERSI = '4'` (ubah asersi `inspeksiTiang.test.js` baris 246); kode galat `KM_AWAL_BELUM_ADA`, `KM_AKHIR_KURANG`, `LAPORAN_SUDAH_DIKIRIM` ada di PHP; `aksiSimpanInspeksiTiang` memeriksa baris km sebelum `tiangInsRealisasi`; `INSPEKSI_TABEL_` (0712) memuat `ins_jar_km` dan `inspeksi-kolom.js` menghasilkan daftar kolom yang sama dengan `inspeksi_kolom.php` (tes konsistensi). Jalan sungguhan bila `PHP_BIN` ada: lint `php -l`.
- Ketergantungan: tidak ada. Risiko: PHP belum pernah dijalankan; salah satu kolom/tabel meleset = impor Sheet→MySQL gagal. Migrasi skema dijalankan Agent D di staging dulu. Rilis server dan APK harus bersamaan.

#### T1b. Model + API Dart untuk km Tier
- Berkas: `papan_model.dart` (atau berkas baru `km_tier_model.dart`), `papan_api.dart` (`simpanKm`, hapus `kirimLaporan`), `antrean_inspeksi_tiang.dart` (item jenis km), `papan_model.dart` (`RingkasanHarian.km`, `kmTertunggak`).
- Perilaku: `KmTier` (tier, kmAwal, kmAkhir, kendala, ditutupPada); `cekKmAwal(teks)` dan `cekKmAkhir(awal, akhir)` murni (kosong, bukan angka, koma desimal, akhir ≤ awal ditolak, > 100000); simpan lokal status km (berkas HP) agar form dan daftar tahu km awal saat offline; km awal masuk antrean berurutan sebelum inspeksi; pesan galat `KM_AWAL_BELUM_ADA` ("Isi km awal dulu").
- Tes: model murni (cek km, parsing harian dengan/tanpa `km`, antrean: km awal mendahului inspeksi Tier itu, kirim ulang tidak menggandakan karena `idBaris`). Menggantikan `cekKmLaporan` bila ada.
- Ketergantungan: kontrak jawaban T1a (bisa dikerjakan dengan JSON contoh dari spec ini).

#### T1c. Layar Form Km + gerbang masuk + km akhir
> **DIGANTIKAN oleh R1.1-R1.7 (bagian 4A; keputusan Ketua K18 "sumber km = insjar_header"):** T1a (`ins_jar_km`, `simpanKmTier`, skema 4), T1b (`KmTier`/`KmHari`, antrean km di `AntreanInspeksiTiang`) dan T1c (`KmTierScreen`, km per Tier, banner tertunggak) **tidak dipertahankan**: km menjadi satu per hari per tim di `insjar_header` dan diisi di kartu utama Inspeksi Jaringan. Kode R1 itu hanya dipakai ulang sebagian (model murni `cekKmAwal/cekKmAkhir`; pola tes); sisanya dihapus di R1.10 setelah Ketua menguji. Teks T1a-T1c di bawah dibiarkan sebagai catatan sejarah R1 (sudah ada di staging 1.0.97+273).
- Berkas: berkas baru `km_tier_screen.dart`; `inspeksi_tiang_screen.dart` (pintu masuk, daftar, Tier aktif), `laporan_utama_screen.dart` (dialog diganti baris km), `insjar_screen.dart` baris ~987 bila perlu.
- Perilaku:
  1. Ikon Inspeksi Tiang → **KmTierScreen** dulu. Isi: kartu "Tier 1 · Visual" dan "Tier 2 · ThermoVision" (status: belum dimulai / km awal 12.340 · berjalan / km 12.340 → 12.384 · ditutup), satu kolom "Km awal (odometer) *". Ketuk Tier + Simpan → daftar tiang. Tier yang km awalnya sudah ada: tombol "Lanjut ke Daftar" dan "Isi Km Akhir". Tier ditutup: hanya lihat.
  2. Daftar tiang memakai **Tier aktif** (menentukan struktur: Tier 1 → Papan Periksa, Tier 2 → Papan Suhu). Lembar ketuk tiang tidak lagi menanyakan Tier (hanya penyulang bila tiang 2 penyulang + "Tiang tidak ditemukan" di Tier 1). Chip "Tier 1 ▾" di kepala daftar kembali ke KmTierScreen untuk ganti Tier. Petugas **memilih sendiri** tiang; penanda "Berikutnya" tetap hanya petunjuk, bukan auto-lompat.
  3. Km akhir: form yang sama (tombol "Km Akhir" di kepala daftar dan di Laporan Utama) menampilkan km awal terisi (baca saja kecuali "Ubah"), kolom km akhir wajib > km awal, kendala opsional; simpan = tutup Tier itu (semua penyulang). Tolak bila antrean Tier itu belum kosong (pesan sama seperti sekarang). Setelah ditutup, inspeksi Tier itu terkunci seperti aturan lama.
  4. Laporan Utama: baris "Kirim Laporan Tier n" per penyulang diganti satu baris km per Tier (dan baris per penyulang menampilkan panjang/status panjang bila sudah ada). Dialog `showDialog` dihapus.
  5. Banner "Km akhir Tier n tanggal … belum diisi" dari `kmTertunggak`.
- Tes (jalur nyata, lebar 360): (a) membuka `InspeksiTiangScreen` dari awal menampilkan KmTierScreen sebelum daftar; (b) simpan km awal Tier 1 → daftar Tier 1 tampil dan ketuk tiang membuka **PapanPeriksaScreen dengan `repo` terisi** (assert pada widget yang dibuat, bukan pada palsu); (c) Tier 2 → `PapanSuhuScreen`; (d) km akhir ≤ awal ditolak, > awal menutup, Tier 1 terkunci dan Tier 2 terbuka; (e) lupa km akhir: hari berikut banner tampil; (f) km awal tersimpan lokal saat offline masih membuka daftar. Model murni sudah di T1b.
- Ketergantungan: T1a, T1b. Risiko: layar pintu masuk baru mengubah kebiasaan; petugas yang sudah punya km awal harus bisa masuk satu ketukan.

### T2. Koordinat GPS otomatis (K1). Menggantikan T2 lama (GPS hanya saat Kirim, tanpa pemanasan).

#### T2a. Inti GPS: pemanasan + jendela 10-15 dtk + keputusan ambang
- Berkas: `core/gps.dart` (`PengambilanGps`: parameter `batas`, default 30 dtk dipertahankan untuk pemakai lain; `Gps.mulaiHangat/hentiHangat` sudah ada), `tiang/tiang_model.dart` (fungsi murni `KeputusanKoordinat`), `inspeksi_tiang_screen.dart` (panggil `mulaiHangat` di `initState` daftar, `hentiHangat` di `dispose`).
- Perilaku: GPS hangat sejak daftar tiang terbuka (`bestForNavigation` sudah dipakai `Gps.pengaturan`); saat Simpan ambil `PengambilanGps(batas: 15 dtk)` yang mulai dari sampel hangat, gabungan berbobot `Gps.gabung`; `KeputusanKoordinat.dari(akurasi)`: ≤ 15 → `lolos`; 15-50 → `bolehPakaiJuga`; > 50 atau tanpa titik → `cobaLagi`. Sampel palsu (`isMocked`) ditolak seperti sekarang. Akurasi + sumber ('lapangan') dikirim lewat `akurasiM` yang sudah ada di payload; server tidak berubah.
- Tes (Dart murni, `core/gps_test.dart` + `tiang_test.dart`): ambang 15/50 di batas (15.0, 15.1, 50.0, 50.1), `batas` 15 dtk mengakhiri dengan titik terbaik, pemanasan memberi sampel awal, rata-rata berbobot memilih titik lebih akurat, lokasi palsu tertolak.
- Ketergantungan: tidak ada PHP.

#### T2b. UI form Data Tiang: koordinat otomatis
- Berkas: `tiang/tiang_form_screen.dart` (hapus `KolomKoordinat` ketik + "Pilih di Peta" pada `modePetugas`/`modeUsulan`), `tiang/tiang_model.dart` (`IsianTiang.cek`: tidak lagi menolak koordinat kosong sebelum GPS; menolak bila GPS belum lolos saat kirim).
- Perilaku: baris baca saja "Koordinat otomatis dari GPS" dengan chip akurasi langsung (±n m) dan hitung mundur 15 dtk; tombol Simpan/Kirim aktif saat akurasi ≤ 15 m **atau** waktu habis; 15-50 m dialog "Pakai juga / Coba lagi"; > 50 m atau gagal: hanya "Coba lagi" (+ Batal); selisih > 10 m dari koordinat terdaftar → "Pilih Koordinat yang Dipakai" sesudah GPS terambil (K4 untuk usulan: tidak mengubah kecuali ketuk "Perbarui koordinat dengan GPS saya"). Koordinat tersimpan di draf HP supaya kirim ulang tidak mengambil GPS di tempat lain. Form admin (Simpan Verifikasi) tidak berubah (K3).
- Tes: ubah tes `tiang_test.dart` yang mengetik koordinat/"Pilih di Peta"; widget: tidak ada `TextField` koordinat dan tidak ada teks "Pilih di Peta" pada `modePetugas`, Simpan mati sebelum lolos dan hidup setelah lolos/waktu habis (jam palsu, GPS palsu hanya di lapisan sampel), 20 m → dialog dengan "Pakai juga", 60 m → hanya "Coba lagi".
- Ketergantungan: T2a. Risiko: GPS dalam ruangan menahan pengiriman (mitigasi: "Pakai juga" 15-50 m; > 50 m wajib pindah ke tempat terbuka).

### T3. Penyambungan Papan + Data Tiang inline (K2 = B2). Menggantikan T1 lama (dua langkah B1).

#### T3a. Perbaiki penyambungan repo/pilihan ke Papan (bug S2)
- Berkas: `inspeksi_tiang_screen.dart` (`_ketuk` ~182-199), `papan_periksa_screen.dart`, `papan_suhu_screen.dart`.
- Perilaku: teruskan `repo`, `pilihan`, `daftar` (`_tiangJalur`), `kode`, `sectionDari` ke `PapanPeriksaScreen`; `repo`/`pilihan` ke `PapanSuhuScreen`. Menghidupkan kembali tombol "Isi Data Tiang"/"Ubah Data Awal", foto tiang, buka-kunci Papan.
- Tes (jalur nyata): bangun `InspeksiTiangScreen` dengan `TiangRepo` palsu **di lapisan HTTP saja**, ketuk tiang → ketuk Tier → assert `tester.widget<PapanPeriksaScreen>(...).repo != null` dan `pilihan != null`; ketuk "Isi Data Tiang" membuka form (tidak diam); sama untuk `PapanSuhuScreen`. Tes lama yang membuat `PapanPeriksaScreen(repo: palsu)` langsung tetap ada tetapi tidak dihitung sebagai bukti jalur.
- Ketergantungan: tidak ada. Risiko rendah; dikerjakan dulu agar T3b punya dasar.

#### T3b. Data Tiang inline satu layar (B2). Dampak besar: `tiang_form_screen.dart` (1186 baris) dan `papan_periksa_screen.dart` (750 baris) dipakai bersama; dipecah supaya tiap langkah bisa dites dan dibangun bertahap.
- **T3b-1 Ekstrak tanpa ubah perilaku.** Pecah isi `TiangFormScreen` menjadi widget badan `FormDataTiangBody` + pengendali (`IsianTiang`, validasi, GPS dari T2) yang bisa ditanam; `TiangFormScreen` (menu Verifikasi/Data Awal/admin) memakainya dan perilakunya identik. Tes: semua `tiang_test.dart` lama tetap hijau tanpa ubahan selain yang dibahas T2b.
- **T3b-2 Sematkan inline di Papan Tier 1.** Bagian ① Data Tiang di `papan_periksa_screen.dart` menanam `FormDataTiangBody` (mode petugas/usulan) bila keadaan `belumAda`/`diubah`; bagian ② tampil terkunci "🔒 Lengkapi Data Tiang dulu" dan terbuka seketika saat ① lengkap (tanpa pindah layar). Terverifikasi: kartu baca saja + "Ubah Data". Tes widget lebar 360 (jalur nyata dari `InspeksiTiangScreen`): ② terkunci → isi ① → ② terbuka; `papanTerbuka` per keadaan tidak berubah (regresi `data_tiang_test.dart`).
- **T3b-3 Satu tombol "Kirim Data Tiang + Simpan Inspeksi".** Urutan: (1) kirim Data Tiang (`TiangRepo`), (2) kirim inspeksi (`simpanInspeksiTiang`). Kegagalan sebagian: Data Tiang terkirim/tertahan tetapi inspeksi gagal → inspeksi masuk antrean; Data Tiang `BelumTerkirim` (draf HP) tidak menghalangi inspeksi masuk antrean (layar "Sebagian tersimpan" = T5). Offline: keduanya antre berurutan. Tes model murni (urutan, sebagian berhasil, antrean) + widget.
- **T3b-4 Tier 2 tetap baca saja + pembersihan.** `PapanSuhuScreen` menampilkan kartu "Data Tiang hanya di Inspeksi Tier 1"; hapus kode B1 yang tidak terpakai; perbarui komentar header. Tes: Tier 2 tiang `belumAda` terkunci dan tombol simpan mati.
- Ketergantungan T3b: T2b (GPS di form), T3a. Risiko: regresi form admin (guard: tes lama hijau di T3b-1), form panjang di lebar 360 (tes tata letak), kehilangan isian saat layar berputar/ditutup (isian tertahan di state yang sama dengan draf).

### T4-T14. Menyusul setelah R3 (urutan tetap; nomor lama dalam kurung)

- **T4. Footer status + label tombol per mode + status per penyulang** (T3 lama; S7, S8). Berkas `papan_periksa_screen.dart`, `papan_suhu_screen.dart`, `papan_model.dart`. Label tombol disesuaikan dengan T3b-3 ("Kirim Data Tiang + Simpan Inspeksi"). Tes model teks status + widget 360. Ketergantungan T3b.
- **T5. Layar Tersimpan (hasil) Tier 1 dan 2** (T4 lama; S9, S10, S25). Berkas baru `hasil_simpan_screen.dart`; `inspeksi_tiang_screen.dart`. "Lanjut: tiang berikutnya ›" hanya usulan, petugas tetap bebas memilih (sejalan K7). Kode TJR: PHP opsional (K6). Tes model hasil + widget. Menampung layar "Sebagian tersimpan" dari T3b-3.
- **T6. Lembar tiang: penyulang + Tiang tidak ditemukan inline** (T5 lama, **diubah**: Pilih Tier dihapus dari lembar karena Tier ditentukan T1c; tersisa pemilih penyulang bertanda status, tag "tersimpan · ketuk untuk mengubah"/"terkunci", form tidak ditemukan inline dengan penjelasan riwayat). Tes widget.
- **T7. Daftar tiang: cari, saringan, buka/tutup semua, banner tertahan, footer** (T6 lama; S13 Cari, S14, S15, S18, S19). Ditambah banner km tertunggak bila belum dicakup T1c. Tes `daftar_model_test` + widget.
- **T8. Papan Tier 1 gaya mockup** (T7 lama; S4 tanpa diagram, S5, S6). Pecah `papan_periksa_screen.dart` ke `papan_ubin.dart`, `papan_lembar_item.dart`. 10 tes model lama + 2 tes UI lama tetap hijau.
- **T9. Ubah data tersimpan hari ini [PHP]** (T8 lama; S11). Aksi baru `getInspeksiTiangRekam`; K8.
- **T10. Tier 2 gaya mockup** (T9 lama; S23). Payload ke server tetap satu baris per fasa.
- **T11. Daftar: kartu laporan + cincin progres** (T10 lama, **dikurangi**: baris "Kirim Laporan Tier n" dan form km kini sudah ditangani T1c; tersisa cincin, ringkasan, tata letak Laporan Utama; K10).
- **T12. Peta: kartu pin + jarak dan penanda daftar** (T11 lama; S16, S21, S27).
- **T13. Diagram tiang + Pindai** (T12 lama; K9, berhenti dan tanya sebelum paket baru).
- **T14. Dokumentasi** (T13 lama): komentar header `inspeksi_tiang_screen.dart`, `docs/pratinjau-mingguan/2026-12-04.md`, **catat v28 di spec** (`2026-12-01-realisasi-tiang-design.md`: alur km di awal, tutup per Tier, koordinat tanpa Peta, form inline) dan koreksi mockup `bagForm` (tombol Peta) dan kartu "Kirim Laporan Tier n" menjadi form km.

Tugas lama yang **dihapus/digantikan**: T1 lama (B1 dua langkah) → T3a + T3b; T2 lama → T2a + T2b; dialog "Kirim Laporan Tier n" dan `kirimLaporanTier` → T1a-T1c; Pilih Tier di lembar tiang (T5 lama) → disederhanakan di T6; baris laporan inline (T10 lama) → sebagian ke T1c.

## 4A. Revisi 4 Des 2026 (malam, ke-3): satu header PER TIER, km di `insjar_header`, daftar + peta semua tiang (tugas R1.1-R1.13)

Status bagian ini: **usulan, menunggu persetujuan Ketua** (keputusan Ketua di 4A.1 sudah masuk dan ditandai terjawab). **4 Des 2026 malam: sisi server R1.1-R1.5 sudah dikodekan Agent C** (lihat docs/pratinjau-mingguan/2026-12-04.md, bagian "Agent C R1.1-R1.5"); HP (R1.6 dst.) belum disentuh. Sumber: uji APK staging 1.0.97+273 dan keputusan final Ketua 4 Des 2026. Tidak ada kode diubah; semua dibaca dari berkas. PHP belum pernah jalan di mesin ini; HP belum diuji selain oleh Ketua. Draf 4A sebelumnya (satu header per hari, km pulang menutup dua Tier, R1.1-R1.11) **digantikan seluruhnya** di sini.

### 4A.1 Keputusan Ketua (final, terjawab)

| # | Isi | Status |
|---|---|---|
| K18 | Sumber km = `insjar_header`. **Ditegaskan:** header jadi SATU PER TIER per hari per tim (kunci tanggal + tim + tier), hanya Inspeksi Jaringan; km awal/akhir melekat di header itu. Hartek dan Inspeksi Gardu tidak berubah | **terjawab** |
| K19 / v29 | Daftar dan peta memuat tiang terverifikasi DAN belum | **terjawab** |
| K20 | Tombol peta (kanan lonceng) sesudah km membuka Daftar Tiang inspeksi (Daftar \| Peta), bukan Data Awal lama | **terjawab** |
| K21 | Sebelum km tidak ada pekerjaan: tombol peta/daftar tidak tampil, tidak ada jalan masuk inspeksi, server menolak simpan tiang tanpa header ber-km awal untuk Tier itu | **terjawab** |
| K22 | Tier dipilih BERSAMAAN dengan km awal di kartu utama (satu form). Bukan di daftar tiang. Boleh dua Tier per hari (dua header) | **terjawab** |
| K23 (lama) | "km pulang menutup Tier 1 dan 2 sekaligus" | **DIGANTI**: km akhir menutup hanya header (Tier) itu |
| K24 | Lingkup daftar = jalur terpilih | **terjawab** |
| K25 | Koordinat header DIISI SERVER dari tiang pertama (awal) dan terakhir (akhir) yang diinspeksi; petugas tidak mengisi koordinat | **terjawab** |
| K26 | km akhir harus **lebih besar** dari km awal (HP dan server), hanya Inspeksi Jaringan | **terjawab** |
| K11 / K13 / K17 | tutup per Tier / min 1 tiang / tab `ins_jar_km` | K11: **hidup lagi** (tutup per Tier, kini per header); K13 gugur (tutup tanpa tiang boleh, supaya alur penyulang manual tetap bisa menutup); K17 gugur |
| K12, K14, K15, K16 | km akhir hari yang sama; km awal boleh diubah sebelum ditutup; APK lama tertolak; km awal boleh antre offline | tetap (rincian 4A.5) |
| K27 = **Q1** | Tiang "Tidak ditemukan" **ikut Tier kerja** (header Tier yang sedang dikerjakan), tidak lagi dipaksa Tier 1 (mengubah aturan v22-1). Kolom tier baris tiang tetap kosong | **terjawab** (Ketua, 4 Des 2026 malam) |
| K28 = **Q2** | **Aturan pembuatan header.** Tier 2 BOLEH dibuat bila (a) tidak ada header Tier 1 pada tanggal + tim itu, atau (b) header Tier 1 sudah DITUTUP (km akhir terisi). Tier 2 DITOLAK dengan kode `TIER1_BELUM_DITUTUP` (409) bila ada header Tier 1 yang masih terbuka. Tier 1 boleh dibuat kapan saja (juga bila Tier 2 sudah ada). Satu header per (tim, tanggal, Tier): pembuatan kedua untuk Tier yang sama mengembalikan header yang ada (id sama = `duplikat`; id beda perangkat sama = `LAPORAN_UTAMA_SUDAH_DIBUAT`; perangkat lain = gabung). Menggantikan usulan lama "lembar pilihan Tier" sebagai aturan server | **terjawab** (koreksi terbaru Ketua) |
| K21 (penegasan) | Tanpa header ber-km awal untuk Tier itu, server MENOLAK simpan inspeksi tiang (`KM_AWAL_BELUM_ADA`); admin tidak ikut terkunci (aksi data awal tiang tidak diberi gerbang header). Semua laporan Tier n memuat semua penyulang yang diinspeksi pada Tier n itu | **terjawab** |
| Migrasi | Header lama (tier kosong) dibaca apa adanya; server tetap menerima pembuatan header TANPA tier (APK lama jalan, kunci tier kosong); data lama tidak diubah. Skema inspeksi naik ke **versi 5** (kolom `tier` di `ins_jar_header`, kolom W `insjar_header` di ujung) | **terjawab** |

### 4A.2 Semua tempat yang mengasumsikan "satu header per tanggal+tim" (terbaca dari kode)

Jawaban inti: **kuncinya dijaga oleh kode, bukan oleh indeks unik database.** `ins_jar_header` tidak punya UNIQUE; kunci "tim + tanggal + AKTIF" ada di logika `insHeaderBuat` (transaksi, `SELECT ... FOR UPDATE`) dan kembarannya di Apps Script. Karena itu perubahan bisa dilokalkan, tetapi harus dilakukan di setiap kembaran.

**A. Server PHP (`hosting/sisi-api`)**

| Titik | Asumsi sekarang | Dampak / risiko |
|---|---|---|
| `inspeksi_umum.php` `insHeaderBuat` 240-278 (dipakai bersama Hartek, InsJar, InsDu) | cari baris `tim_id` + tanggal + AKTIF; ada dan ID sama = `duplikat:true`; ada dan beda ID, perangkat sama = `LAPORAN_UTAMA_SUDAH_DIBUAT`; beda perangkat = "gabung" | Perlu parameter konfigurasi `perTier` (hanya `INSJAR_HEADER`): pencocokan ditambah `tier`; kode kosong (APK lama) = tier '' tersendiri. **Risiko tertinggi di server:** fungsi dipakai tiga modul; salah ubah = Hartek/Gardu ikut berubah. Pagar: tes teks yang memastikan `HARTEK_HEADER`/`INSDU_HEADER` tidak memuat `perTier` |
| `insHeaderBuat`: kode `IJR-<ULP><YYMMDD>NNN` | `hartekUrutKode` menaikkan nomor | Dua header sehari otomatis `...001`, `...002`; aman, tetapi tes yang menganggap `001` perlu dicek |
| `insHeaderUbah` 280-311 (mode `ketat`) | cari lewat `header_id`, hari ini, milik tim | Tidak asumsi satu per hari; hanya perlu aturan km akhir `>` (K26) dan kait tutup. Gardu/Hartek tetap `>=` |
| `HARTEK_SKEMA_HEADER` 187 + `hartekIsianHeader` 199-205 | `kmAkhir < kmAwal` ditolak; koordinat opsional | K26 butuh opsi "ketat >" khusus InsJar; skema `buat` InsJar ditambah `tier` (pilihan) |
| `inspeksi_tiang.php` `tiangInsHeaderHariIni` 101-121 | cari header AKTIF hari ini milik tim (yang pertama), **membuat** bila belum ada | Harus: parameter `tier`, mencari (tim, hari ini, tier), **tidak membuat** (K21). Dipakai `aksiSimpanInspeksiTiang` 237 dan `aksiSimpanKmTier` 733 |
| `aksiSimpanInspeksiTiang` 225-248 | tiang "Tidak ditemukan" dipaksa `Tier 1` (v22-1) | **Temuan penting:** bila petugas hanya memulai Tier 2, tiang tidak ditemukan akan menuntut header Tier 1 dan ditolak `KM_AWAL_BELUM_ADA`. Perlu keputusan: ikut Tier kerja (usulan, Q1 di 4A.7) |
| `tiangInsRealisasi` 124-143 | realisasi = (header, penyulang, tier); `km_awal` disalin dari baris `ins_jar_km` | Disalin dari header; header ber-tier menjamin `realisasi.tier == header.tier` |
| `aksiGetInspeksiTiangHarian` 793-833 | mengambil satu header (yang pertama) lalu realisasi + tiang header itu | Ganti: semua header hari itu milik tim; jawaban memuat `headers: [{headerId, kodeHeader, tier, kmAwal, kmAkhir, kendala, revision, ditutup}]`; laporan/tiang menyertakan `headerId`. Blok `km`/`kmTertunggak` dan query `ins_jar_km` dihapus |
| `inspeksi_temuan.php` `aksiGetInsJarHarian` 28-62 | mengembalikan **satu** `header` (loop `return` pada baris pertama cocok) | Ganti: `headers: [...]` (tiap header + realisasinya) dan tetap isi `header` = header pertama selama masa peralihan (APK ≤1.0.96) |
| `inspeksi_temuan.php` simpan realisasi manual 93-96 (`hartekIndukMilikTim`, `insjarCekRealisasiGanda`) | realisasi duplikat dicek per header | Header ber-tier: tolak realisasi bertier lain (`TIER_BEDA_HEADER`); header tier kosong (lama) tidak dibatasi |
| `inspeksi_kolom.php` 15 + `inspeksi_lib.php` 16-17, 52-53, 68-84 | `ins_jar_header` 21 kolom; `SKEMA_INSPEKSI_VERSI = '4'`; DDL baru hanya jika versi beda | Kolom `tier` baru → **versi harus naik ke 5**, kalau tidak `ALTER TABLE ADD COLUMN` (baris 82) tidak pernah berjalan (cek versi baris 53 keluar lebih dulu). Tanpa UNIQUE baru: baris lama (tier kosong) tetap sah, UNIQUE pada (tim, tanggal, tier) berisiko bila ada baris non-AKTIF; pagarnya tetap transaksi + `FOR UPDATE` seperti sekarang (risiko balapan hanya pada pembuatan pertama dua perangkat bersamaan, sama seperti hari ini) |
| `inspeksi_hartek.php` 21/26, `inspeksi_insdu.php` 222/227 | memanggil `insHeaderBuat`/`Ubah` dengan konfigurasi sendiri | **Tidak berubah** selama konfigurasi mereka tanpa `perTier` |

**B. Apps Script (`backend/src/modules`)**

| Titik | Asumsi | Dampak / risiko |
|---|---|---|
| `0703_InsJar.js` 464, 526-539 `getInsJarHarian_`/`buatHeaderInsJar_` | `filter(...)[0]` pada tim + tanggal + AKTIF; `LAPORAN_UTAMA_SUDAH_DIBUAT`, gabung | Padanan PHP: ikut `tier`; dokumen harian `headers[]` + `header` pertama |
| `0703` 40-44 `INSJAR_HEADER_.insjar_header` | 22 kolom A..V, komentar "= db_Hartek_Header (kolom & urutan sama persis)" | `tier` jadi **kolom W**. Kesamaan dengan Hartek putus untuk tab ini; tes konsistensi kolom (`inspeksi-kolom.js`) dan impor Sheet→MySQL harus ikut (lihat R1.1). Tab `insjar_km` (baris 56) dicabut di R1.12 |
| `0703` 560-584 `ubahHeaderInsJar_`, `kmInsJar_` | km akhir ≥ awal | K26 `>` hanya InsJar |
| `0703` 1121-1163 `dataInspeksiHari_` + `0801_Laporan_UP3.js` 823-840 `statusTimHeader_` | status SIAP = koordinat awal+akhir + km awal+akhir pada header yang punya realisasi; `timLapor` = jumlah `tim_id` berbeda | Dua header satu tim tetap dihitung **satu tim** (kunci `tim_id`): aman. SIAP bila salah satu Tier lengkap, bukan menunggu dua Tier: perilaku baru yang perlu Ketua sadari. Koordinat tidak lagi dari petugas (K25: server mengisi dari tiang, tetapi alur penyulang manual tanpa tiang tetap kosong) → SIAP InsJar **tidak mensyaratkan koordinat**; parameter baru `tanpaKoordinat`, dipanggil `0703` saja. `0704_InsDu.js` (Gardu) tidak berubah |
| `0905_Arsip_Tim.js` 39-52 `getArsipInsJar_` | **sudah** satu laporan per baris header (`hdr.map`) | Dua header sehari = dua laporan: **tidak perlu kode**; HP hanya perlu menampilkan Tier (R1.11) |
| `0904_Kalender_Tim.js` 62-74 | satu entri kalender per baris header (`judul` = kode header) | Dua entri sehari; aman; judul sebaiknya memuat Tier (kecil, di R1.3) |
| `0713_InsJar_Panjang.js` 183-196 | membaca `ins_jar_realisasi` (`ditutup_pada` + `status_panjang MENUNGGU`), tidak membaca header | **Tidak berubah** selama kait tutup (R1.5) menulis kolom realisasi |
| `0705_Inspeksi_Migrasi.js`, `0712_Inspeksi_Hostinger.js`, `0805`, `1206/1207` (menyebut `INSJAR_SHEET_.HEADER`) | impor/migrasi/tarikan per baris | Kolom `tier` baru di akhir; baris lama tier kosong. Cek tiap pemakai membaca kolom berdasarkan nama (bukan posisi) |

**C. HP (`mobile/lib`)**

| Titik | Asumsi | Dampak / risiko |
|---|---|---|
| `insjar/insjar_lokal.dart` | dokumen harian `{tanggal, header, realisasi[]}`; `header(doc)` tunggal; `gantiHeaderId`, `gabung` server (358) pakai satu header; `kosong()` | **Perubahan paling besar di HP.** Dokumen menjadi `{tanggal, headers[], realisasi[]}`; tiap realisasi membawa `headerId`; baca dokumen lama (`header` tunggal) diubah otomatis jadi `headers:[header]` saat dibaca (tanpa menyentuh antrean) |
| `insjar/insjar_store.dart` 123-128, 143-151, 410-413, 439-460 | `buatHeader` menolak bila `header != null`; `simpanRealisasi` memakai satu header; `LAPORAN_UTAMA_SUDAH_DIBUAT` → ambil `getInsJarHarian.header` dan **tidak mengirim km** | `buatHeader` per Tier (menolak bila Tier itu sudah punya header lokal); `simpanRealisasi` memakai header sesuai Tier; penanganan `SUDAH_DIBUAT`: ambil header Tier itu dari server lalu, bila km awal server kosong dan HP punya, antre `ubahHeader` (menutup lubang km hilang) |
| `insjar/insjar_screen.dart` (`_header` 67, `_halamanAwal` 601, `_halamanLaporan` 847, `_kirimWa` 539, `_buatHeader` 249, `_ubahHeader` 264, ikon 981-988) | satu `_header`; `_header == null` = kartu mulai; satu kartu laporan; satu WA | Menjadi daftar header; kartu per Tier; WA per header; `_isianRealisasi` (Tier) hanya Tier yang punya header |
| `insjar/insjar_lokal.dart` 441-443 `waTeksInsJar` | teks satu header + semua realisasi + koordinat | Per header: realisasi disaring `headerId`, judul memuat Tier; baris koordinat hanya bila terisi (header Tier dari tiang terisi server, tetapi baru terlihat setelah sinkron) |
| `arsip/arsip_tim.dart` 55-108, `arsip_tim_view.dart` 370-415, 436-447 | per laporan (per `headerId`) sudah memuat `header`; urut tanggal | Tidak asumsi satu per hari; hanya tampilkan "Tier n" pada baris/judul agar dua laporan sehari terbedakan |
| `operasi/laporan_tim_screen.dart` 528-563 | laporan Hartek (bukan InsJar) | tidak berubah |
| `inspeksi_tiang/*` (`RingkasanHarian`, `papan_api.dart harian()`, `tierDitutup`) | satu harian dengan `km[]` dan `kmTertunggak` | Membaca `headers[]`; `tierDitutup(tier)` = header Tier itu `kmAkhir` terisi; banner km tertunggak dihapus |
| `hartek/hartek_form.dart` `isianLaporanUtama` | dipakai bersama Hartek, InsJar, InsGardu | Tidak diubah; InsJar dapat `isianLaporanUtamaInsJar` sendiri (Tier + km awal; km akhir + kendala saat pulang) |

**D. Web admin (`web/src`)**: hanya `koreksiData.js` (editor tabel generik, baris `ins_jar_header` 14): satu baris = satu header, jadi dua header sehari tampil sebagai dua baris. Perlu: label kolom `tier` di `LABEL_KOLOM` dan masuk daftar kolom; tidak ada rekap/laporan web yang membaca header InsJar (grep `web/src` selain itu kosong).

**E. Tes yang mengunci "satu header per hari"**: `tests/backend.test.js` 8380 (InsJar kedua kali = `LAPORAN_UTAMA_SUDAH_DIBUAT` **tanpa tier**: tetap lulus karena tier kosong = kunci tersendiri; ditambah tes tier), 6678/7164/8811 (Hartek, Gardu: **harus tetap hijau sebagai pagar**), `tests/inspeksi-php.test.js` 265 (Hartek), 579 (InsJar; tes ini memanggil API PHP: tidak berjalan di mesin tanpa PHP, jadi tidak dianggap bukti), `tests/inspeksiTiangKm.test.js` (ditulis ulang lalu dihapus di R1.12), `mobile/test/insjar_lokal_test.dart` (6 acuan `header`), `arsip_tim_test.dart` (5), `sinkron_atomik_test.dart`, `km_tier_ui_test.dart` (dicabut). **Belum ada satu pun tes widget `InsJarScreen`**: R1.7 membuat harness.

**Titik paling berisiko (urut):** (1) bentuk dokumen lokal HP `header → headers[]` dan antrean `buatHeader` yang sudah ada di HP (antrean lama tanpa tier harus tetap terkirim); (2) `insHeaderBuat` bersama tiga modul; (3) tiang "Tidak ditemukan" dipaksa Tier 1; (4) versi skema 4→5 (kolom `tier` tidak ditambahkan bila versi tak naik); (5) tidak ada UNIQUE di database.

### 4A.3 Migrasi data (header lama tetap terbaca, tanpa mengubah data)

- Header lama = `tier` kosong/NULL. Tidak ada `UPDATE`. Baris tetap sah, tetap tampil di arsip, kalender, laporan UP3, koreksi admin.
- Baca: `getInsJarHarian`/`getInspeksiTiangHarian` mengembalikan header lama sebagai satu header ber-tier kosong; HP menampilkan kartu "Tanpa Tier (laporan lama)" dengan km seperti apa adanya, tombol WA dan "Isi KM pulang" masih jalan, **tanpa** tombol Daftar Tiang (inspeksi tiang butuh header ber-tier).
- Tulis: server menerima `buatHeaderInsJar` tanpa `tier` = kunci (tim, tanggal, tier kosong), sehingga APK ≤1.0.96 di production tetap bekerja (satu header per hari). Pakai `minimum` 1.0.98 pada rilis agar campuran tak terjadi; server tetap toleran.
- Hari rilis: petugas yang sudah punya header lama di hari itu dan baru memasang 1.0.98 melihat kartu lama + tombol "Mulai Tier"; km Tier baru terpisah (odometer tidak disalin otomatis). Dampak kecil, hanya hari peralihan.
- Realisasi lama (tier campur di satu header lama) tidak disentuh; aturan `TIER_BEDA_HEADER` hanya untuk header ber-tier.

### 4A.4 Nasib kode R1 (sudah di staging 1.0.97+273; production belum menerimanya)

- **Dicabut (R1.12):** tabel `ins_jar_km` (DDL `inspeksi_lib.php` 16-17/68, `inspeksi_kolom.php` 17, `INSPEKSI_TABEL_` 0712, tab `insjar_km` 0703 baris 56), aksi `simpanKmTier` + registrinya, `km`/`kmTertunggak` di `getInspeksiTiangHarian`, `KmTierScreen`, `km_tier_screen.dart`, `KmTier`/`KmHari`/`gabungAntre`, `PapanApi.kmHari/simpanKmAwal/simpanKmAkhir`, antrean km di `AntreanInspeksiTiang`, `_BarisKm`, `tests/inspeksiTiangKm.test.js`, `km_tier_ui_test.dart`, bagian km `km_tier_test.dart`. Tabel `ins_jar_km` di staging dibiarkan yatim (tidak di-drop tanpa izin). **Harus selesai sebelum rilis production** supaya production tidak membuat tabel itu.
- **Dipakai ulang sebagian:** `cekKmAwal`/`cekKmAkhir` (`km_tier_model.dart`; `cekKmAkhir` diubah menjadi `>` ketat, dipindah ke berkas insjar), pola harness `tenang()` + `runAsync`, pengaman luapan 360 px, `InsJarStore`/`InsJarLokal` (antrean, duplikat, KONFLIK_REVISION), salinan km ke realisasi + kait tutup (`status_panjang='MENUNGGU'`) dari logika `aksiSimpanKmTier` 763-789 (dipindah ke kait header, R1.5).
- **Tidak dipakai lagi:** konsep baris km terpisah dengan kunci unik (header_id, tier): kunci unik kini ada pada header itu sendiri.

### 4A.5 Perilaku yang berlaku (ringkas)

1. **Kartu utama, belum ada header hari ini:** kartu "Mulai inspeksi hari ini": satu form berisi pilihan **Tier (Tier 1 / Tier 2)** + **KM awal** (wajib, angka, 0-100000). Tanpa koordinat, tanpa GPS. Simpan = header lokal (antrean `InsJarLokal`, `headerId` dibuat di HP) → kartu berubah.
2. **Header Tier itu sudah ada:** kartu menampilkan Tier, KM awal, status ("Berjalan" / "Ditutup"), tombol **Isi KM pulang** (km akhir `>` km awal; hari yang sama, K12), tombol **Daftar Tiang** (membuka daftar untuk Tier itu), tombol WA. Km awal boleh diubah selama belum ditutup (K14).
3. **Dua header sehari:** kartu utama menampilkan **dua kartu Tier bertumpuk** (Tier 1 lalu Tier 2, urut pembuatan), masing-masing dengan km, status, tombol sendiri. Bila baru satu Tier ada, di bawahnya tampil tombol "Mulai Tier 2" (atau "Mulai Tier 1") yang membuka form (Tier terisi otomatis lawannya, km awal kosong). **Aturan server (Q2, K28):** "Mulai Tier 2" hanya diterima bila tidak ada Tier 1 hari itu atau Tier 1 sudah ditutup; selain itu server menjawab `TIER1_BELUM_DITUTUP` (HP sebaiknya menyembunyikan / menonaktifkan tombol itu sebelum Tier 1 ditutup). "Mulai Tier 1" selalu diterima. Tier yang sudah ditutup tetap tampil (status Ditutup, WA, ubah tidak ada).
4. **Ikon peta kanan lonceng (K20):** tampil hanya bila ada ≥1 header ber-km awal (lokal atau server) dan menu `OPS_INSJAR_INPUT`. Satu header berjalan: langsung membuka Daftar Tiang Tier itu. Dua header berjalan: lembar pilihan kecil "Tier 1 / Tier 2" (Q2). Ikon `fact_check` "Inspeksi Tiang" dihapus. `TiangDataAwalScreen` tidak lagi dibuka dari header InsJar (tetap dari tab Operasi, admin).
5. **Server (K21):** `simpanInspeksiTiang` tanpa header AKTIF ber-tier dan ber-`km_awal` = `KM_AWAL_BELUM_ADA` (HP memperlakukannya galat sementara: item menunggu di antrean, bukan tertolak) dan header ditutup = `LAPORAN_SUDAH_DIKIRIM`. Header tidak lagi dibuat otomatis oleh alur tiang.
6. **Offline:** km awal masuk antrean `InsJarLokal` dan membuka gerbang HP seketika (offline-first; gerbang HP membaca header lokal). Antrean tiang menunggu `buatHeader` terkirim: HP menjalankan sinkron InsJar lebih dulu, dan `KM_AWAL_BELUM_ADA` menjaga bila urutan terbalik. Idempoten: kiriman ulang dengan `headerId` sama = `duplikat:true`; header Tier sama dengan ID beda dari perangkat sama = `LAPORAN_UTAMA_SUDAH_DIBUAT` (HP ambil header server dan, bila km server kosong, mengirim `ubahHeader`); perangkat lain tim sama = gabung ke header pertama (km perangkat kedua tidak dipakai: dicatat risiko).
7. **Koordinat (K25):** server mengisi `koordinat_awal` saat simpan inspeksi tiang pertama pada header itu (koordinat tiang: lapangan, jika kosong aset), dan `koordinat_akhir` dengan tiang terakhir disimpan; dikunci ulang dari data tiang saat km akhir menutup header. Petugas tidak melihat/ mengisi koordinat. Alur penyulang manual tanpa tiang: koordinat kosong, SIAP tidak mensyaratkannya.
8. **Tiang "tidak ditemukan" (Q1, terjawab):** ikut Tier kerja: disimpan pada header + realisasi Tier yang dikirim HP; gerbang K21 berlaku per Tier; kolom tier baris tiang kosong.
9. **Tutup (km akhir):** menutup header Tier itu saja; Tier lain tetap berjalan. Server menyalin `km_awal`, `km_akhir`, `kendala`, `ditutup_pada`, `status_panjang='MENUNGGU'`, `metode_panjang=''` ke realisasi **yang punya baris `ins_tiang`** pada header itu (realisasi manual tanpa tiang tidak disentuh agar `0713` tidak menghasilkan BUTUH_DATA/GAGAL). Km akhir yang diubah sesudah tutup tidak membuka kembali (koreksi lewat admin, Koreksi Data).
10. **Data Awal Tiang sebelum km (dampak K21):** petugas Inspeksi Jaringan (satu-satunya pemegang `OPS_TIANG_DATA_AWAL` selain admin) tidak bisa mengisi data awal/"Tiang Baru" sebelum memulai Tier. Tidak ada jalan buntu: form Tier + km awal selalu tersedia di kartu utama (offline pun), km salah bisa diubah (K14), dan sesudah km tersedia Daftar Tiang dengan Data Tiang inline serta "Tiang Baru". Konsekuensi yang harus diterima: untuk sekadar mengisi data awal, petugas harus "memulai Tier" (km awal dicatat). Server **tidak** menambah gerbang header pada aksi data awal tiang (agar akun admin Operasi tidak ikut terkunci); gerbang hanya di HP + gerbang simpan inspeksi di server.

### 4A.6 Tugas bernomor (kecil, bisa dites; server dulu)

Aturan: tes UI **wajib lewat `InsJarScreen` nyata** (palsu hanya di lapisan HTTP/berkas: `ApiClient`/`InsJarStore`/berkas antrean, bukan objek layar atau `repo` yang dimasukkan sendiri). Server lewat tes teks Node (`npm run test`; PHP tidak ada di mesin ini sehingga PHP **tidak** terbukti jalan). Selesai tiap tugas = `flutter analyze` + `flutter test` (HP) / `npm run test` (server) hijau, dan tes Hartek/Gardu tetap hijau (pagar).

**R1.1 [PHP + Apps Script + web] Skema: kolom `tier` pada header Inspeksi Jaringan; versi 4 → 5.**
- Berkas: `hosting/sisi-api/inspeksi_kolom.php` 15 (`ins_jar_header` + `tier`, akhir daftar), `inspeksi_lib.php` 17 (`SKEMA_INSPEKSI_VERSI = '5'`, komentar), `backend/src/modules/07_Inspeksi/0703_InsJar.js` 41-44 (`insjar_header` + `tier` = **kolom W**), `0712_Inspeksi_Hostinger.js`/`0705` bila memetakan kolom, `web/src/koreksiData.js` (`LABEL_KOLOM.tier` = "Tier", kolom header).
- Perilaku: kolom `tier` ('' = lama). Tanpa UNIQUE baru. `ins_jar_km` belum diubah.
- Tes (teks Node): daftar kolom PHP = daftar kolom Apps Script untuk `insjar_header`; versi '5'; `tier` ada di kolom wajib impor; tes konsistensi kolom `inspeksi-kolom` hijau; Hartek/Gardu tidak memuat `tier`.
- Server: aman dirilis sendiri (kolom opsional). Risiko: kesamaan "= db_Hartek_Header" putus untuk tab ini; versi tak naik = kolom tak tertambah.

**R1.2 [PHP] Header per Tier: buat/ubah/baca + aturan km akhir `>`.**
- Berkas: `inspeksi_umum.php` (`insHeaderBuat` memakai `$k['perTier']`: kunci tim+tanggal+AKTIF+tier; `HARTEK_SKEMA_HEADER` + `tier` hanya untuk InsJar via `$tambah`; `hartekIsianHeader` opsi `kmAkhirLebihBesar`; `insHeaderUbah` mode ketat memakai opsi yang sama), konfigurasi `INSJAR_HEADER` (`perTier => true`, `kmAkhirLebihBesar => true`), `inspeksi_temuan.php` `aksiGetInsJarHarian` (`headers[]` + `header` pertama), `aksiSimpanRealisasiInsJar` (`TIER_BEDA_HEADER` bila header ber-tier).
- Perilaku: Tier 1 dan Tier 2 hari yang sama = dua header (`IJR-…001`, `…002`); Tier sama dua kali = `LAPORAN_UTAMA_SUDAH_DIBUAT` / duplikat bila ID sama; tanpa `tier` = kunci lama; `kmAkhir` ≤ `kmAwal` = `KM_AKHIR_KURANG` untuk InsJar, Hartek/Gardu tetap boleh sama.
- Tes (teks Node): `perTier` hanya di `INSJAR_HEADER`; kolom `tier` ikut insert; `KM_AKHIR_KURANG` memakai `<=` hanya bila opsi; `aksiGetInsJarHarian` memuat `headers`; `TIER_BEDA_HEADER` ada.
- Server: rilis bersama R1.3-R1.5 (jangan sendiri ke staging yang dipakai APK 1.0.97). Risiko: fungsi bersama tiga modul.

**R1.3 [Apps Script] Padanan R1.2 + SIAP tanpa koordinat.**
- Berkas: `0703_InsJar.js` (`INSJAR_ISI_HEADER_.buat` + `tier`; `buatHeaderInsJar_` kunci tier; `getInsJarHarian_` `headers[]` + `header`; `kmInsJar_` ketat; `dokInsJarBaris_` memuat `tier`), `0801_Laporan_UP3.js` 823 `statusTimHeader_(…, opsi)` parameter `tanpaKoordinat`, `0703` 1163 memberi `{tanpaKoordinat:true}`, `0904_Kalender_Tim.js` judul memuat Tier. `0704_InsDu.js` tidak berubah.
- Tes: `tests/backend.test.js` (InsJar dua Tier = dua header; tier sama kedua kali ditolak; Gardu/Hartek tetap meminta koordinat; SIAP InsJar dengan km saja; `0905` mengembalikan dua laporan).
- Server: Apps Script ikut deploy staging. Risiko rendah-sedang.

**R1.4 [PHP] Alur tiang: header ber-tier dan ber-km awal, tanpa pembuatan otomatis.**
- Berkas: `inspeksi_tiang.php`: `tiangInsHeaderHariIni($pdo,$p,$tier)` hanya mencari (tidak memanggil `insHeaderBuat`); `aksiSimpanInspeksiTiang` 225-248 (gerbang `KM_AWAL_BELUM_ADA` bila header Tier itu tak ada/`km_awal` kosong; `LAPORAN_SUDAH_DIKIRIM` bila `km_akhir` terisi; tiang "Tidak ditemukan" memakai Tier kerja bila Q1 disetujui; `tiangInsRealisasi` tanpa param `$km`, `km_awal` dari header); `aksiGetInspeksiTiangHarian` 793-833 (`headers[]`, laporan/tiang dengan `headerId`, tanpa `km`/`kmTertunggak`).
- Tes (teks Node, `tests/inspeksiTiangKm.test.js` ditulis ulang sementara): `tiangInsHeaderHariIni` tidak memuat `insHeaderBuat`; `KM_AWAL_BELUM_ADA` dan `LAPORAN_SUDAH_DIKIRIM` ada; `aksiSimpanKmTier` tidak lagi dipanggil dari APK baru (masih terdaftar sampai R1.12).
- Server: **APK 1.0.97+273 menjadi tidak kompatibel** (menulis `simpanKmTier`) → rilis server ini dan APK 1.0.98 bersama (K15). Risiko: PHP belum pernah jalan; header kosong buatan uji staging sebelumnya dianggap tanpa km (benar).

**R1.5 [PHP] Km akhir menutup header: realisasi + panjang; koordinat dari tiang (K25).**
- Berkas: `inspeksi_umum.php` `insHeaderUbah` (kait `sesudahUbah` bila `km_akhir` baru terisi, hanya konfigurasi `INSJAR_HEADER`), `inspeksi_tiang.php` (`tiangInsTutupHeader($pdo,$hdr,$p)` memindahkan logika 763-789 ke header; `tiangInsKoordinatHeader($pdo,$hdr,$tiang)`: isi `koordinat_awal` pada simpan pertama header itu, `koordinat_akhir` tiap simpan, kunci ulang dari `ins_tiang` saat tutup; audit `INSJAR_KM_TUTUP`), satu transaksi.
- Tes (teks Node): kait hanya `INSJAR_HEADER`; hanya realisasi ber-`ins_tiang`; `status_panjang = 'MENUNGGU'`; `koordinat_awal` hanya bila kosong; Hartek/Gardu tidak memicu.
- Risiko: tiga tabel (`ins_jar_header`, `ins_jar_realisasi`, `ins_tiang`) dalam satu transaksi; format koordinat memakai `hartekTeksKoordinat`.

**R1.6 [HP] Dokumen harian per header: `headers[]`, antrean, gabung server, migrasi dokumen lama.**
- Berkas: `insjar/insjar_lokal.dart` (`kosong`, `header(doc)` → `headers(doc)`/`headerTier(doc,tier)`, `buatHeader` per Tier, `gantiHeaderId`, `gabung` 358 per `headerId`, `realisasi` membawa `headerId`, baca dokumen lama → `headers:[header]`), `insjar/insjar_store.dart` (`buatHeader(s, isian)` menolak Tier yang sudah ada, `simpanRealisasi` per Tier, `SUDAH_DIBUAT` mengambil header Tier itu dan mengirim `ubahHeader` bila km server kosong, op `buatHeader` membawa `tier`).
- Tes: `insjar_lokal_test.dart`, `insjar_store_test.dart` baru (dokumen lama terbaca; dua Tier = dua header; antrean lama tanpa tier tetap terkirim; duplikat; gabung). Belum lewat layar: R1.7.
- Risiko tertinggi HP: kerusakan data lokal HP. Pagar: dokumen lama dibaca tanpa ditulis ulang sampai ada perubahan; tes cadangan dokumen.

**R1.7 [HP] Kartu utama: Mulai inspeksi = Tier + km awal; kartu per Tier; km akhir; WA per header; tanpa koordinat.** Menggantikan: `isianLaporanUtama` untuk InsJar, kartu "KM + koordinat berangkat", `KmTierScreen` sebagai pintu.
- Berkas: `hartek/hartek_form.dart` (daftar baru `isianLaporanUtamaInsJar`: `tier` wajib pilihan + `kmAwal` wajib; mode pulang: `kmAkhir` + `kendala`; `isianLaporanUtama` TIDAK diubah), `insjar/insjar_screen.dart` (`_headers`, `_halamanAwal`, `_halamanLaporan` = satu kartu per Tier, `_buatHeader`, `_ubahHeader(tier,fokus)`, `_kirimWa(header)`, `_isianRealisasi` hanya Tier yang punya header, `_cekHeader` buang koordinat), `insjar/insjar_lokal.dart` `waTeksInsJar` (per header + judul Tier; baris koordinat hanya bila terisi), `widgets/kartu_laporan_tim.dart` (sembunyikan koordinat kosong, bersama Hartek/Gardu; aman), km: `cekKmAwal`/`cekKmAkhir` (`>`).
- Tes (harness baru `mobile/test/insjar_screen_ui_test.dart`, lewat `InsJarScreen`): (a) kartu mulai tanpa kata "koordinat"; (b) km kosong/bukan angka/negatif ditolak tanpa panggilan server; (c) simpan Tier 1 + km → kartu Tier 1 tampil, antrean berisi satu `buatHeader` dengan `tier` dan `kmAwal`; (d) tombol "Mulai Tier 2" → dua kartu; (e) km pulang ≤ awal ditolak, > awal diterima, hanya menutup Tier itu; (f) offline tetap tersimpan; (g) tanpa luapan 360 px; (h) header lama (tier kosong) tampil sebagai kartu "Tanpa Tier"; (i) `hartek_ui_test.dart` lama hijau.
- Server: butuh R1.2-R1.3 terdeploy. Risiko: dua daftar isian harus dijaga terpisah.

**R1.8 [HP] Ikon peta sesudah km; hapus "Inspeksi Tiang"; daftar per Tier tanpa form km.** Menggantikan: `_bukaKm`/`KmTierScreen` di `initState`, ikon `fact_check`.
- Berkas: `insjar_screen.dart` 981-988 (hapus `fact_check`; `add_location_alt` tampil hanya bila ada header ber-`kmAwal` dan `OPS_INSJAR_INPUT`; satu header berjalan → buka langsung, dua → lembar pilihan Tier; tooltip "Daftar Tiang"), `inspeksi_tiang/inspeksi_tiang_screen.dart` (parameter `tier` dan `headerId` dari pemanggil; hapus `_bukaKm`, segmen Tier, `KmTierScreen`; gerbang: header Tier tanpa `kmAwal` → kartu "Isi KM awal di kartu utama" + kembali), `papan_api.dart harian()` memuat `headers[]`, `antrean_inspeksi_tiang.dart` (`galatSementara` memuat `KM_AWAL_BELUM_ADA`; sebelum kirim antrean tiang panggil sinkron InsJar).
- Tes (`InsJarScreen` → ikon peta → daftar): (a) sebelum km tak ada `add_location_alt_outlined` maupun `fact_check_outlined`; (b) sesudah simpan km ikon peta muncul tepat sesudah lonceng; (c) ketuk → `InspeksiTiangScreen` dengan Tier terkunci dari kartu; (d) ketuk tiang Tier 1 → `PapanPeriksaScreen` dengan `repo` dan `pilihan` terisi (bukan dibuat sendiri); (e) Tier 2 → `PapanSuhuScreen`; (f) `KM_AWAL_BELUM_ADA` → item tetap menunggu; (g) 360 px; (h) dua header → lembar pilihan Tier.
- Ketergantungan: R1.4, R1.6, R1.7. Risiko: petugas kehilangan pintu data awal sebelum km (dampak K21, 4A.5 butir 10).

**R1.9 [HP] Daftar | Peta 2 tab, semua tiang, penanda belum terverifikasi (v29).** Menggantikan: aturan v14-3, `SegmentedButton` Daftar/Peta.
- Berkas: `inspeksi_tiang/daftar_model.dart` (`tiangPeta` semua tiang `titikTiang != null`; `tanpaKoordinat`), `daftar_widgets.dart` (tepi pin kuning `#F59E0B` = belum terverifikasi, putih = terverifikasi; warna isi = hasil hari ini; legenda satu baris; catatan "n tanpa koordinat" tanpa kata "belum terverifikasi"), `inspeksi_tiang_screen.dart` (`TabBar` Daftar | Peta bergaya `TiangDataAwalScreen` 181-191).
- Tes: `daftar_inspeksi_test.dart` (tes lama "hanya terverifikasi" DIGANTI), `daftar_widgets_test.dart`; lewat `InsJarScreen` → ikon peta → tab Peta: dua pin dengan tepi berbeda, legenda, ketuk pin belum terverifikasi = lembar tiang yang sama dengan daftar.
- Server: tidak ada. Risiko: peta lambat jalur panjang (cluster hanya bila terbukti).

**R1.10 [HP] Ketuk tiang belum terverifikasi: Data Tiang dulu, lalu Papan.** Berkas `inspeksi_tiang_screen.dart` (`_ketuk`/lembar tiang), `papan_periksa_screen.dart` (T3a/T3b). Tes jalur nyata dari `InsJarScreen` (Papan terkunci sampai data lengkap; tiang terverifikasi langsung Papan; Tier 2 belum terverifikasi terkunci). Sempurna setelah T3b.

**R1.11 [HP] Arsip dan WA arsip: tampilkan Tier.** Berkas `arsip/arsip_tim_view.dart` 370-415, 436-447, `arsip_tim.dart` (judul/baris "Tier n" bila ada), `insjar_lokal.dart` WA arsip. Tes `arsip_tim_test.dart`: dua laporan satu tanggal terbedakan.

**R1.12 [campuran] Pembersihan km per Tier (setelah Ketua menguji R1.4-R1.8; WAJIB sebelum rilis production).** Daftar hapus: 4A.4. Tes: `inspeksiTiangKm.test.js` dan `km_tier_ui_test.dart` dihapus; grep `ins_jar_km|simpanKmTier|KmTierScreen|insjar_km` kosong; `npm run test` dan `flutter test` hijau (tes konsistensi kolom hijau). Risiko: salah hapus tabel yang masih diimpor `inspeksi-kolom.js`.

**R1.13 [dokumen] Spec + mockup + catatan (setelah Ketua setuju).** `docs/superpowers/specs/2026-12-01-realisasi-tiang-design.md`: **v28** (header Inspeksi Jaringan SATU PER TIER per hari per tim, kunci tanggal+tim+tier; km awal/akhir di `insjar_header`, bukan tabel km; km akhir `>` km awal dan menutup hanya Tier itu; tidak ada pekerjaan sebelum km awal; koordinat header dari tiang pertama/terakhir, petugas tanpa koordinat; tiang tidak ditemukan ikut Tier kerja bila Q1 disetujui; kolom `tier` = W di `insjar_header`) dan **v29** (daftar dan peta memuat semua tiang, penanda tepi kuning = belum terverifikasi, gantikan v14-3; tombol peta sesudah km membuka Daftar Tiang). Mockup `inspeksi-tiang-tim-dan-c4a-hp.html`: kartu "Mulai inspeksi" (Tier + km), dua kartu Tier, tab Daftar | Peta, tepi pin kuning; hapus tombol Peta koordinat dan kartu "Kirim Laporan Tier n". Komentar header `inspeksi_tiang_screen.dart` diperbarui.

**Tugas lama yang dicabut/digantikan:** R1.1-R1.11 versi draf pertama-kedua (satu header per hari) seluruhnya diganti R1.1-R1.13 di atas; T1a/T1b/T1c (tabel `ins_jar_km`, `simpanKmTier`, `KmTierScreen`, antrean km) → R1.2-R1.8 + R1.12; K23 (km pulang menutup dua Tier), "Tier dipilih di kepala Daftar Tiang" (default lama K22) dan "koordinat dibiarkan kosong" (default lama K25) **dicabut**; K13, K17 gugur; T7 "banner km tertunggak" gugur.

### 4A.7 Urutan rilis, keputusan terbuka, risiko

**Urutan rilis (APK 1.0.98; server dan APK naik bersama; APK 1.0.97+273 tidak cocok):**
1. R1.1 (skema) boleh ke staging lebih awal (aman, kolom opsional).
2. R1.2-R1.5 (server) selesai dan lulus tes teks, **ditahan**; deploy PHP + Apps Script staging **bersamaan** dengan APK.
3. R1.6-R1.8 → build APK 1.0.98 staging; Ketua uji alur: Mulai Tier + km → daftar → inspeksi → km akhir → Tier kedua. Titik cek: R1.8.
4. R1.9-R1.11 (daftar+peta, belum terverifikasi, arsip) → uji ulang.
5. R1.12 (cabut km per Tier) **sebelum** production; production menerima skema 3 → 5 langsung dengan `minimum` 1.0.98.
6. R1.13 dokumen sesudah Ketua setuju.

**Keputusan terbuka (usulan; sisa sedikit):**
- **Q1 ✔ TERJAWAB (Ketua, 4 Des 2026 malam):** tiang "Tidak ditemukan" **ikut Tier kerja** (header Tier yang sedang dikerjakan); tidak lagi dipaksa Tier 1; kolom tier baris tiang tetap kosong. Mengubah v22-1 (dicatat di komentar `aksiSimpanInspeksiTiang` dan di v28 nanti, R1.13). Server: R1.4 selesai.
- **Q2 ✔ TERJAWAB (koreksi terbaru Ketua):** aturan **pembuatan header** (bukan lembar pilihan): Tier 2 boleh bila tidak ada header Tier 1 atau Tier 1 sudah ditutup (km akhir terisi); ditolak `TIER1_BELUM_DITUTUP` bila Tier 1 masih terbuka; Tier 1 boleh kapan saja. Satu header per (tim, tanggal, Tier), idempoten lewat id lokal. Server: R1.2 (PHP) + R1.3 (Apps Script) selesai dan diuji. Sisa untuk HP (R1.8): ikon peta saat dua header terbuka sekaligus (hanya mungkin bila Tier 1 dibuat sesudah Tier 2) tetap membuka lembar pilihan Tier; Tier yang sudah ditutup tidak ditawarkan.
- Dari daftar lama yang belum dikonfirmasi Ketua: K12 (tanpa tutup otomatis, koreksi lewat admin), K14-K16 tetap berlaku sebagai default.

**Risiko ringkas:** (1) bentuk dokumen lokal HP berubah (`header` → `headers[]`) dengan antrean lama di HP; (2) `insHeaderBuat` bersama Hartek/Gardu: pagar tes teks; (3) server dan APK saling terkait: server dulu tetapi dirilis bersama; (4) versi skema harus naik ke 5; (5) tidak ada UNIQUE di database (balapan pembuatan pertama sama seperti sekarang); (6) dua perangkat satu tim: km perangkat kedua tidak dipakai (gabung); (7) tidak ada harness `InsJarScreen` sebelum R1.7; (8) data awal tiang sebelum km tidak lagi tersedia bagi petugas InsJar (K21); (9) PHP belum pernah jalan, semua klaim dari pembacaan kode dan tes teks.


## 5. Keputusan terbuka yang tersisa

Sudah dijawab Ketua dan tidak ditanyakan lagi: K1 (GPS), K2 (B2), K7 (km di awal).

| # | Pertanyaan | Default saya (menunggu konfirmasi) | Dampak |
|---|---|---|---|
| K3 | Form Data Tiang **admin** (Simpan Verifikasi): koordinat boleh diketik/Pilih di Peta? | Tidak diubah; aturan K1 hanya untuk petugas dan usulan. | Menjaga kerja admin di lapangan; T3b-1 menjaga perilaku admin. |
| K4 | **Usulan perubahan** pada tiang terverifikasi: koordinat? | Tidak berubah kecuali petugas mengetuk "Perbarui koordinat dengan GPS saya". | Tanpa ketik/peta, itu satu-satunya cara. |
| K5 | Dropdown "Jalur" di daftar tiang (tidak ada di mockup). | Dipertahankan. | Petugas dengan banyak jalur. |
| K6 | Kode TJR per temuan di layar Tersimpan (T5). | Tidak ditampilkan dulu; PHP opsional. | PHP belum pernah dijalankan. |
| K8 | Sumber isian lama untuk ubah data tersimpan (T9). | Dari server (aksi PHP baru). | Alternatif lokal gagal bila HP ganti. |
| K9 | Diagram tiang dan Pindai label (T13). | Diagram `CustomPainter` tanpa dependensi; Pindai ditunda sampai paket + format label disetujui. | Tidak ada dependensi baru tanpa izin. |
| K10 | Laporan Utama: dibandingkan baris demi baris dengan mockup (T11). | Ikuti mockup v24 + form km. | Selisih mungkin kecil. |
| K11 **(HIDUP LAGI, 4 Des malam ke-3: tutup per Tier = per header, lihat 4A.1/4A.5)** | **Tutup laporan per Tier (semua penyulang), bukan per penyulang+Tier (v22)** karena km awal dan akhir dipakai bersama satu Tier. Setuju? | Ya. | Satu km akhir menutup semua penyulang Tier itu hari itu; tidak bisa lagi menutup penyulang A dan melanjutkan B pada Tier sama. |
| K12 ✔ terjawab (kode R1, 4 Des 2026; belum dikonfirmasi Ketua) | **Lupa km akhir:** boleh diisi susulan sampai berapa hari? Tutup otomatis? | Susulan sampai 3 hari lewat banner; tidak ada tutup otomatis (tanpa km akhir panjang realisasi tidak dihitung). | Menentukan `kmTertunggak` dan aturan server; di atas batas admin yang menutup (di luar rencana ini). |
| K13 **(GUGUR, 4A.1)** | Tier ditutup **tanpa tiang satu pun** diinspeksi: boleh? | Boleh (baris km ditutup, tanpa realisasi). | Bila tidak, `LAPORAN_KOSONG` seperti sekarang. |
| K14 ✔ terjawab (kode R1, 4 Des 2026; belum dikonfirmasi Ketua) | Km awal boleh **diubah** sesudah daftar dibuka (sebelum km akhir)? | Boleh, tercatat di audit. | Salah ketik odometer tidak mengunci petugas. |
| K15 ✔ terjawab (kode R1, 4 Des 2026; belum dikonfirmasi Ketua) | **APK lama (≤ 1.0.96)** setelah server baru dipasang: server menolak simpan tanpa km awal. Setuju paksa perbarui (staging saja)? | Ya; `kirimLaporanTier` dihapus; server dan APK dirilis bersamaan. | Alternatif: server menerima APK lama tanpa km (menyimpang dari "km wajib di awal"). |
| K16 ✔ terjawab (kode R1, 4 Des 2026; belum dikonfirmasi Ketua) | Km awal saat **offline**: boleh antre dan masuk daftar tanpa sinyal? | Boleh (antre berurutan); km akhir tetap harus online. | Bila tidak, petugas di area tanpa sinyal tidak bisa mulai. |
| K17 **(GUGUR: `ins_jar_km` dicabut di R1.10)** | Tab Sheet `ins_jar_km` di SiSi (Apps Script) perlu ada, atau cukup MySQL? | Ada, ikut impor/tarikan/Koreksi Data seperti `ins_*` lain. | Kolom bertanda huruf harus ditulis di spec sebelum kode. (Catatan 4 Des malam: tab `insjar_km` sudah dibuat di kode `0703`; tinggal konfirmasi.) |
| K18-K26 | **Keputusan final Ketua 4 Des malam (header per Tier, km di `insjar_header`, v29, tombol peta, Tier+km satu form, koordinat server, km akhir >)** | **Terjawab semua**; lihat tabel 4A.1. Sisa terbuka: Q1 di 4A.7 | |

## 6. Risiko

1. **PHP belum pernah dijalankan** (catatan 3 Des). T1a menambah tabel, aksi, skema 3→4; tes hanya statis/teks sampai staging. R1 sengaja dipisah supaya Ketua bisa menguji server+APK lebih awal.
2. **Server dan APK saling terkait di R1** (K15): salah satu terlambat = petugas tidak bisa menyimpan. Deploy bersamaan oleh Agent D; cadangan: tetap bisa kembali ke APK 1.0.96 hanya bila server lama dipertahankan (tidak direncanakan).
3. **B2 besar** (T3b): form 1186 baris + Papan 750 baris. Dibagi empat; T3b-1 tanpa ubah perilaku dengan semua tes lama hijau sebagai pagar. Bila molor, rilis 1.0.97 tanpa T3b.
4. **Tes lama bisa memberi rasa aman palsu**: bug S2 lolos karena tes membuat layar dengan `repo` sendiri. Semua tes UI baru harus melalui `InspeksiTiangScreen` (lihat bagian 4).
5. **GPS dalam ruangan / tanpa izin** menahan pengiriman Data Tiang tanpa isian manual; mitigasi: 15-50 m "Pakai juga", pesan jelas, draf HP menyimpan koordinat.
6. **Lupa km akhir** membuat panjang realisasi tidak dihitung dan laporan terbuka; mitigasi: banner tertunggak + K12. Tanpa tutup otomatis data bisa menggantung bila petugas tidak pernah membuka lagi.
7. **Perubahan aturan v28** (tutup per Tier, koordinat tanpa Peta, form inline) bertentangan dengan mockup/spec lama sampai T14; jangan dianggap selesai sebelum spec dan mockup dikoreksi.
8. **Offline**: urutan antrean (km awal → Data Tiang → inspeksi) harus dijaga; tes antrean wajib. Km awal lokal bisa berbeda dari server bila HP lain mengisi Tier yang sama (kunci unik header+Tier; kiriman kedua = revisi atau duplikat, lihat T1a nomor 2-3).
9. **Layout 360 px**: ubin R/S/T (T8), kartu 3 fasa (T10), form inline (T3b) rawan terpotong; tes lebar 360 wajib.
10. **Tidak ada uji HP nyata** sampai Ketua menguji APK; semua klaim dari pembacaan kode.

15. **(4A, revisi ke-3) Header per Tier**: dokumen lokal HP `header → headers[]`, `insHeaderBuat` bersama Hartek/Gardu, versi skema 4→5, server dan APK dirilis bersama, kode km per Tier dicabut di R1.12 sebelum production: lihat 4A.2 dan 4A.7.
