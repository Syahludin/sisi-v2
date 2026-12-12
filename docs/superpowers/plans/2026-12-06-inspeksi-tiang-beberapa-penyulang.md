# Inspeksi satu tiang untuk 2-3 penyulang sekaligus (Tier 1)

Status: RANCANGAN disetujui sebagian (6 Des 2026): Tier 2 tidak ikut, temuan Digabung di WA hanya di penyulang pertama. Mockup menunggu persetujuan Ketua; belum ada kode HP.
Mockup: `docs/superpowers/specs/mockup/inspeksi-tiang-tim-dan-c4a-hp.html` (frame Tim, v25). Contoh: tombol "2 penyulang sekaligus" dan "Tersimpan sekaligus" (tiang B0069, Palas + Toboali Kota). Salinan mockup sebelum v25: D:/hermes/cache/scratch/mockup-asli-backup.html.
Dasar: aturan v19/v20 (`2026-12-01-realisasi-tiang-design.md`): inspeksi dan laporan tetap PER PENYULANG; hanya ROW Antar Gawang (07), ROW Akar Merambat (08), Kondisi Tiang (16), Skur / Guy Wire (17) yang digabung (satu temuan per tiang).

## Revisi mockup (6 Des 2026, permintaan Ketua)
Nama fitur: "Inspeksi Lebih dari 1 Penyulang". Tidak ada card "Inspeksi bersamaan" dan tidak ada teks petunjuk tambahan. Papan: satu card per KATEGORI (bisa dibuka/ditutup dengan ikon panah), di dalamnya satu card per PENYULANG (identitas penyulang + progres + Sisa Baik). Kategori Digabung (ROW, Akar Merambat, Kondisi Tiang, Skur) = satu card "Semua penyulang". Tombol simpan: "Simpan Hasil Inspeksi". GPS + foto tiang tetap sekali, sebagai baris kecil di atas papan.

## Alur petugas
1. Buka tiang ber-2/3 penyulang -> kartu Data Inspeksi. Chip penyulang menjadi PILIHAN GANDA (centang). Bawaan: satu terpilih (perilaku sekarang). Centang lebih dari satu = mode sekaligus.
2. Papan menampilkan: bagian "Digabung" (4 kriteria, diisi SEKALI) lalu satu kartu per penyulang terpilih berisi kriteria per penyulang (Isolator, Andongan, Konduktor, Travers, Top Ties, Arrester, Benda Asing; Arrester hanya bila penyulang itu punya peralatannya). Rekap 4 angka per penyulang.
3. Satu GPS dan satu foto tiang untuk semua penyulang terpilih; foto temuan tetap per temuan (kamera saja).
4. Simpan -> HP membuat satu kiriman per penyulang (idLokal sendiri, urut). Kiriman penyulang PERTAMA membawa temuan baru kriteria gabungan; kiriman berikutnya hanya membawa status kriteria gabungan (Ada Temuan tanpa temuan baru, karena temuannya sudah terbuka dari kiriman pertama). Server tidak berubah: satu baris ins_tiang per penyulang, jumlah tiang dan kms WA tiap penyulang tetap benar; temuan gabungan muncul di WA penyulang pertama saja (sesuai aturan v20).
5. Kegagalan sebagian (mis. kiriman ke-2 gagal): tampil per penyulang (Terkirim / Menunggu), dan yang gagal bisa dikirim ulang tanpa mengisi lagi.

## Tugas
- T1 (selesai, belum rilis): kriteria gabungan ikut terisi di penyulang lain yang diinspeksi terpisah (`terapkanDariPenyulangLain`).
- T2: model `PapanGabungan` (daftar PapanPeriksa per penyulang + satu isian untuk 4 kriteria gabungan) + tes (tes dulu).
- T3: layar: chip pilihan ganda, bagian Digabung, kartu per penyulang, rekap.
- T4: penyusun kiriman N penyulang (urutan, temuan gabungan hanya di kiriman pertama, satu GPS + satu foto tiang) + tes antrean urut dan gagal sebagian.
- T5: uji semua (flutter analyze, flutter test, npm test), catat, APK 1.1.5 (Agent D).

## Di luar lingkup (usulan)
- Tier 2 (suhu) tidak ikut: pengukuran per fasa per penyulang, tetap satu penyulang per sesi.
- Server tidak diubah; tidak butuh deploy Apps Script atau PHP.

## Keputusan Ketua 6 Des 2026 (sesi lanjutan)
- Koordinat inspeksi = koordinat data verifikasi tiang (lapangan, selain itu terdaftar); GPS hanya bila tiang tanpa koordinat. SUDAH di kode HP lokal (`koordinatDariTiang`), mockup tidak lagi punya GPS / foto tiang.
- Rincian satu tiang (dari Data terisi hari ini) = layar penuh dengan tombol Kembali + header identitas (nomor, penyulang, section, segmen, sisi jalan, Tier, jam). SUDAH di kode lokal; server mengirim `identitas` di `getIsianInspeksiTiang`.
- Foto tiang di temuan: MENUNGGU keputusan (usulan: hanya foto temuan per temuan; foto tiang diambil dari foto tiang data verifikasi, bila belum ada diambil sekali per tiang lalu dipakai semua temuan tiang itu).
