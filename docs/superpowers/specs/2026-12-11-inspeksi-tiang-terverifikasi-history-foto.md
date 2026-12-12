# Alur inspeksi tiang TERVERIFIKASI: History Tiang + foto terbaru + cek data (rancangan, 11 Des 2026)

Status: DIKERJAKAN (kode selesai, APK staging 1.2.2+306; PHP staging + backend belum diunggah). Kartu History Tiang untuk tiang terverifikasi, kartu Foto & Titik Tiang untuk tiang belum terverifikasi. Mengubah butir 4 spec 2026-12-09-alur-inspeksi-tiang-foto-titik.md.

## 1. Tujuan
Petugas yang menginspeksi tiang terverifikasi harus (a) membuktikan berada di tiang yang sama dengan inspeksi terakhir lewat foto lama sebagai pembanding,
(b) selalu melampirkan foto tiang + foto konstruksi TERBARU yang menjadi dasar penagihan, (c) memeriksa kecocokan data tiang di lapangan; ketidaksamaan diverifikasi ulang admin.

## 2. Alur petugas (tiang TERVERIFIKASI, Tier 1)
Pilih tiang -> pilih Tier -> layar Inspeksi Tiang:
  1 History Tiang  : koordinat (baca saja, dari db), foto tiang LAMA, foto konstruksi LAMA (pembanding) + dua kotak kamera foto BARU (wajib).
  2 Data Tiang     : per komponen, pilihan "Sama" / "Tidak sama". Tidak sama -> muncul isian ubah untuk komponen itu.
  3 Data Inspeksi  : terkunci sampai foto baru ada dan semua komponen sudah dijawab; isi seperti sekarang.
Tombol "Simpan Tier 1" mengirim semuanya sekaligus (antrean offline).
Tier 2: tanpa kartu History wajib foto; Data Tiang baca saja (tidak berubah).

## 3. Komponen yang dicek (keputusan Ketua 11 Des 2026, sesudah mockup)
Satu pilihan Sama / Tidak sama per komponen; Tidak sama membuka isian "Data yang benar":
- Fisik Tiang (dropdown), Ukuran Tiang (dropdown), Sisi Tiang (dropdown)
- Peralatan di Tiang (chip, boleh lebih dari satu)
- Jumlah Penyulang (dropdown 1-3) + rincian per penyulang (penyulang, section, segmen, konstruksi) TANPA data tiang hulu
- Peralatan di Penyulang (chip, boleh lebih dari satu) DIPISAH per penyulang
- Catatan Perubahan: muncul + WAJIB bila ada komponen Tidak sama (= `alasan` pada kirimUsulanTiang)
Semua komponen wajib dijawab; kartu Data Inspeksi terkunci sampai 2 foto terbaru ada + semua komponen dijawab + catatan terisi.
Kartu Data Inspeksi = TIDAK berubah dari layar sekarang (diagram Kepala Tiang, rekap, 8 kelompok berwarna, ubin, lembar bawah, Sisa Baik).
Semua kartu (1 History, 2 Data Tiang, Data Inspeksi, tiap kelompok) bisa dilipat; kartu 1 dan 2 terbuka secara default.
Mockup acuan: docs/superpowers/specs/mockup/inspeksi-tiang-terverifikasi-history.html (frame A terverifikasi, frame B belum).

## 4. Koordinat
Default: koordinat db tampil baca saja. Bila ada komponen/ foto yang berubah: koordinat memakai posisi HP (GPS) dan ikut dikirim sebagai usulan. Tanpa perubahan, koordinat db tidak diubah.

## 5. Aturan server (disusun dari aksi yang SUDAH ada; tidak ada aksi baru)
HP mengirim berurutan saat "Simpan Tier 1": (1) kirimFotoTiangPetugas (2 foto), (2) kirimUsulanTiang bila ada komponen Tidak sama, (3) simpanInspeksiTiang dengan wajibFotoTerbaru:true.
- kirimFotoTiangPetugas: foto baru menggantikan acuan db_Tiang (berkas lama tetap ada), menulis foto_*_pada + foto_*_oleh; status tidak berubah.
  Tiang TERVERIFIKASI: koordinat opsional dan TIDAK menimpa titik (T1, selesai). Tiang belum terverifikasi: koordinat tetap wajib, titik ditulis.
  Perbaikan ikutan: kunci `foto` dibuang sebelum validasiTiang (sebelumnya aksi ini selalu 422 "foto tidak dikenal").
- kirimUsulanTiang (sudah ada): perubahan komponen jadi usulan menunggu admin, data lama tetap berlaku; alasan = Catatan Perubahan.
  Koordinat HP ikut usulan (K2); bila selisih > TIANG_TOLERANSI_M dari titik terdaftar HP WAJIB mengirim dasarKoordinat (LAPANGAN).
  Usulan tidak membawa foto (foto lewat langkah 1). USULAN_TANPA_PERUBAHAN (409) bila tidak ada beda: HP jangan mengirim bila semua Sama.
- simpanInspeksiTiang: field baru wajibFotoTerbaru (opsional). Bila true dan Tier 1: tolak 409 FOTO_TERBARU_BELUM_ADA kecuali foto tiang DAN
  foto konstruksi diganti hari ini (WIB). APK lama tidak mengirim penanda ini = perilaku lama (kompatibel).
- tiangKeApi menambah fotoTiangPada / fotoTiangOleh / fotoKepalaPada / fotoKepalaOleh (History Tiang: "Sebelumnya · tanggal").

## 6. Tiang BELUM terverifikasi
Tetap form 3 isian (foto tiang, foto konstruksi, titik) tanpa pembanding; tampilan disamakan dengan kartu baru: kartu "1 Foto & Titik" bergaya History tanpa foto lama, lalu Data Inspeksi. Tidak ada cek Sama/Tidak sama.

## 7. Bukan tujuan
Tidak mengubah Tier 2, aturan km, warna status tiang, laporan WA. Tidak menghapus foto lama.

## 8. Yang dikunci Ketua
K1 foto lama pembanding; K2 koordinat HP bila ada perubahan; K3 wajib foto hanya Tier 1; K4 foto dikirim bersama Simpan Tier 1; K5 belum-terverifikasi tetap 3 isian dengan tampilan disamakan.

## 9. Pendekatan
Dipilih: kartu baru di Papan Periksa + mode kirim baru di PHP. Ditolak: memakai ulang kirimDataAwalTiang (menurunkan status ke DATA_AWAL dan menimpa data).

## 10. Tugas (T-n), berurutan; satu per giliran
T0 Mockup HP interaktif - SELESAI (disetujui Ketua 11 Des 2026).
T1 PHP - SELESAI 11 Des 2026 (lihat 5): tiang_aksi_tulis.php, tiang_aksi_baca.php, inspeksi_tiang.php, inspeksi_umum.php; tes tests/fotoTerbaruTiang.test.js + 2 tes di tests/tiang-php.test.js. BELUM diunggah ke staging/production.
T2 Model Dart murni: keadaan History, jawaban Sama/Tidak sama per komponen, payload usulan, kekurangan.
T3 UI kartu 1 History Tiang + penomoran + kartu bisa dilipat + kunci Data Inspeksi.
T4 UI cek Sama/Tidak sama (dropdown / chip, penyulang per kartu, Catatan Perubahan) memakai kontrol form yang ada.
T5 Kirim lewat Simpan Tier 1: foto -> usulan -> inspeksi (wajibFotoTerbaru), antrean offline + foto lokal.
T6 Tiang belum terverifikasi: kartu "Foto & Titik Tiang" bergaya sama.
T7 Tes Dart + npm run test, catatan pratinjau, versi build.
