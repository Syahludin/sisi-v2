# Rencana R4: perbaikan Daftar Tiang Inspeksi (5 Des 2026)

**Status: usulan, menunggu persetujuan Ketua.** Disusun Agent P. Tidak ada kode diubah. Berkas: `mobile/lib/features/inspeksi_tiang/inspeksi_tiang_screen.dart`, `daftar_widgets.dart`, `daftar_model.dart`.

## Temuan Ketua dan dugaan penyebab

1. **Tab Peta menutup aplikasi.** Dugaan kuat (dari kode, BELUM dibuktikan di HP; tidak ada log): pilihan "Semua" memberi `tiangPeta` hingga ribuan tiang; `PetaInspeksiTiang.build` membuat ribuan `CircleMarker` dan memanggil `titikTiang` dua kali per tiang di tiap build (tiap geser/GPS). Memori dan waktu gambar habis. Langkah pertama T1 = ambil log (`adb logcat` atau pesan galat) untuk memastikan.
2. **Tampilan belum sesuai mockup.** Mockup acuan: `mockup/inspeksi-tiang-tim-dan-c4a-hp.html` (frame Daftar Tiang, Tab Peta) + tabel selisih S1-S26 di `2026-12-04-terapkan-mockup-inspeksi-tiang.md`. Perlu perbandingan ulang per bagian (T5).
3. **Kartu progres** "x/n tiang diinspeksi hari ini" + chip "belum terverifikasi" = `KartuProgresDaftar` (`daftar_widgets.dart` 49-79, dipanggil `inspeksi_tiang_screen.dart` 498).
4. **Daftar tiang hanya ±30% layar.** Di atas daftar ada: header, kartu laporan, kartu progres, baris "Data tiang diperbarui", dropdown penyulang, TabBar, semuanya di luar area gulir.
5. **Penyulang dikelompokkan 3 huruf pertama** (BEN, PLS, PAK, BIK, ...).

## Task

- **T1 Peta ringan (butir 1).** (a) Ambil bukti penyebab. (b) Hitung `tiangPeta` + titik SEKALI (cache di `DaftarInspeksi`, bukan tiap build). (c) Gambar hanya tiang dalam batas peta yang tampak (lakukan saringan per `onPositionChanged`) dengan batas atas ±800 pin; bila lebih, tampil pesan "Perbesar peta untuk melihat tiang" atau pin diringkas per kisi. (d) Pilih penyulang = hanya pin penyulang itu penuh, sisanya tidak digambar saat zoom jauh. (e) Peta dibuat lazy (hanya saat tab Peta dibuka). Tes: widget test peta dengan 5000 tiang tidak melempar galat dan jumlah marker tergambar <= batas.
- **T2 Hapus ringkasan (butir 3).** Hapus `KartuProgresDaftar` dari layar (kartu "x/n tiang diinspeksi hari ini" + chip "belum terverifikasi" + "ada temuan"). Chip "n menunggu dikirim" tetap lewat banner antrean yang sudah ada. Hapus kelas bila tak terpakai; sesuaikan tes yang menyebut teksnya.
- **T3 Tata letak daftar 50-60% layar (butir 4).** Header + kartu Laporan + info "Data tiang diperbarui" ikut TERGULIR bersama daftar (atau dilipat), tersisa tetap di atas hanya: kolom cari + penyulang (satu baris ringkas) + TabBar. Target: area daftar >= 55% tinggi layar 360x640 (diukur di widget test). Tombol "Perbarui data tiang" jadi ikon di header.
- **T4 Kolom pencarian (butir 4).** Kolom "Cari nomor tiang..." (mockup S13): saring nomor tiang tanpa peduli huruf besar/kecil, berlaku untuk Daftar dan Peta; tombol hapus (x). Pindai kode TIDAK dikerjakan (butuh paket baru). Letak: satu baris dengan pemilih penyulang (cari ±60%, penyulang ±40%) — tolong Ketua pilih di bawah.
- **T5 Cocokkan mockup per bagian (butir 2).** Bandingkan layar dengan frame mockup satu per satu: Daftar Tiang, baris tiang (S16), Tab Peta + kartu pin (S21), Pilih Tier (S12), Papan Periksa (S4-S7), Tersimpan (S9), Laporan Utama (S22), Tier 2 (S23). Hasil: tabel selisih terbaru (HP vs mockup, per bagian) SEBELUM kode diubah; Ketua memilih bagian mana yang dikerjakan di R5. Bagian ini tidak dikodekan di R4 kecuali selisih kecil di Daftar/Peta.
- **T6 Kelompok penyulang 3 huruf (butir 5).** Pemilih penyulang jadi dua tingkat: kelompok = 3 huruf pertama nama penyulang (huruf besar; mis. BEN, PLS, PAK, BIK), isi = penyulang di kelompok itu. Pilih kelompok = semua penyulang di kelompok; "Semua" tetap ada. Daftar kelompok dibangun di `daftar_model.dart` (fungsi murni `kelompokKode(nama)` + tes). Nama kurang dari 3 huruf = dipakai utuh; nama kosong = "Lainnya". Daftar tiang di mode "Semua"/kelompok dikelompokkan memakai kartu per penyulang yang sudah ada.
- **T7 Gerbang.** `flutter analyze`, `flutter test` penuh, `npm run test`. Catat di `docs/pratinjau-mingguan/2026-12-05.md`. APK staging baru oleh Agent D hanya setelah Ketua setuju. PHP tidak berubah.

## Pertanyaan untuk Ketua

- Q1 (T4): kolom cari + penyulang satu baris (hemat tempat, disarankan) atau dua baris?
- Q2 (T6): kelompok 3 huruf diambil dari nama penyulang (mis. "BEN_01" -> BEN) atau dari kode jalur tiang? Saya anggap nama penyulang.
- Q3 (T5): sebutkan bagian yang paling terasa tidak sesuai mockup, agar didahulukan.
- Q4 (T3): header "Inspeksi Tiang" ikut tergulir (disarankan) atau tetap?

## Keputusan Ketua (5 Des 2026, setelah rencana)

- Q1: kolom cari + penyulang SATU baris (T4 final).
- Q4: header Inspeksi Tiang TETAP di atas (T3: yang tergulir hanya kartu laporan + info pembaruan; header tidak).
- Q3a: indikator tiang HARUS ada, dua tempat: diagram tiang bergambar di Papan Periksa (S4) DAN indikator di baris daftar (ikon peralatan, penanda verifikasi, 🔒 n terbuka; S16). Masuk R5 setelah tabel T5.
- Peralatan: input jenis peralatan (data `db_Jenis_peralatan` sudah ada, inputnya belum) ditambahkan di form Data Tiang HP: pilih peralatan terpasang per penyulang. Task baru T8 (perlu baca `tiang_form_screen.dart` + endpoint daftar jenis peralatan dulu).
- Q2 FINAL (menggantikan T6 sebelumnya): grouping daftar tiang per TIANG, bukan per nama penyulang.
  - Tiang BELUM terverifikasi admin: grup = 3 huruf pertama nomor tiang (BEN0001 -> grup BEN).
  - Tiang SUDAH terverifikasi admin dan punya penyulang terverifikasi: grup = nama penyulang itu (BEN0001 yang terverifikasi di penyulang Bikang -> grup Bikang). Tiang dengan dua penyulang tampil di kedua grup (sudah begitu di kartu penyulang sekarang).
  - Fungsi murni `kelompokTiang(tiang)` di `daftar_model.dart` + tes: belum terverifikasi, terverifikasi satu penyulang, dua penyulang, nomor kurang dari 3 huruf, nomor kosong ("Lainnya"). Pemilih penyulang di atas daftar memakai grup yang sama (grup BEN, PLS, PAK, BIK, ... dan nama penyulang terverifikasi), digabung satu baris dengan kolom cari.
- Q3b: JAWAB Ketua: warna per kartu PERALATAN (kelompok di Papan Periksa) harus BERBEDA per kelompok seperti mockup (`warnaKel(g.k)` + ikon per kelompok di `inspeksi-tiang-tim-dan-c4a-hp.html`). Masuk R5 bersama diagram/indikator tiang; saat ini kartu kelompok di `papan_periksa_screen.dart` seragam.
