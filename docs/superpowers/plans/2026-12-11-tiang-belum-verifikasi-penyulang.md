# Inspeksi Tier 1 tiang belum terverifikasi: Jumlah Penyulang, pilih penyulang, kartu 2 pembungkus, indikator bertingkat

Status: RENCANA disetujui Ketua 11 Des 2026 ("lanjut kerjakan task"). Mockup final:
`docs/superpowers/specs/mockup/tiang-belum-verifikasi-jumlah-penyulang.html` (acuan tampilan; buka di browser, ketuk "Isi contoh").
Dasar: `2026-12-11-inspeksi-tiang-terverifikasi-history-foto.md`, `2026-12-06-inspeksi-tiang-beberapa-penyulang.md`.

## Masalah
Tiang belum terverifikasi (mode `ModeAwalInspeksi.fotoTitik`) tidak punya penyulang, jadi `daftarPenyulang` kosong, papan tidak terbentuk, petugas tidak bisa lanjut ke Data Inspeksi.

## Keputusan Ketua (sesi 11 Des 2026)
1. Kartu 1 "Foto & Titik Tiang" (fotoTitik): tambah **Jumlah Penyulang** (1/2/3, wajib). Setelah dipilih muncul **kartu bantuan** per penyulang: Penyulang, Section, Segmen (berjenjang, master yang sudah ada; pola `_KartuSirkuit` di tiang_form_screen.dart / `IsianTiang.sirkuit`). Tidak ada tampilan baru.
2. Kartu 2 Data Inspeksi tetap terkunci sampai kartu 1 lengkap (jumlah, tiap penyulang punya penyulang+section+segmen tanpa kembar, 2 foto, GPS).
3. Kartu 2 = SATU kartu pembungkus (bisa minimize/expand): isi berurutan = kartu **Pilih penyulang yang diinspeksi** (centang, tidak ada bawaan bila tiang punya 2-3 penyulang; 1 penyulang otomatis terpilih; Pilih semua / Kosongkan) -> kartu **sorotan** penyulang terpilih (kuning-emas) -> **Indikator Tiang** (sub-bagian bisa minimize) -> **Komponen Inspeksi** (sub-bagian bisa minimize; kartu kategori di dalamnya). Tombol **Buka semua / Tutup semua** membuka/menutup sub-bagian DAN semua kartu kategori. Minimize judul kartu 2 menyembunyikan SEMUA isi (termasuk pilihan + sorotan); subjudul menampilkan nama penyulang + progres.
4. Kartu 1 juga bisa minimize/expand (subjudul ringkas: Lengkap / n penyulang / Foto n/2).
5. Indikator = 1 kartu, gambar kepala tiang bertingkat mengikuti jumlah penyulang TERPILIH: 1 -> 1 traves + 3 isolator (gambar sekarang); 2 -> 2 traves atas/bawah masing-masing 3 isolator; 3 -> 3 traves. Tiap tingkat berwarna/bernomor per penyulang (1 hijau, 2 biru, 3 ungu) + nama penyulang; traves/isolator/top ties diwarnai status penyulang itu (ketuk = lembar Baik/Temuan/Tidak Dicek). Tiang, ROW, Skur, Akar satu gambar (isian gabungan). Di bawah gambar: rekap per penyulang + 1 baris "Semua penyulang (digabung)". Chip "n traves" TIDAK dipakai.
6. Skema 2-3 penyulang sekaligus = papan gabungan yang SUDAH ADA (PapanGabungan, `_isiMulti`, `_kirimGabungan`: satu kiriman per penyulang, urut; temuan gabungan hanya di kiriman pertama). ROW(07), Akar(08), Kondisi Tiang(16), Skur(17) diisi sekali; lainnya per penyulang. Tier 2 tetap 1 penyulang.

## Tugas
- T1 (PHP, tes dulu): `kirimFotoTiangPetugas` menerima `sirkuit` opsional (1-3 elemen {penyulang, sectionId, segmenId}); untuk tiang BELUM/PERLU_PERBAIKAN/DATA_AWAL pengirim yang sama, tulis/ganti baris `tiang_sirkuit` (aktif) seperti jalur data awal (`bacaSirkuitKiriman`, `skemaSirkuitTiang`); tiang TERVERIFIKASI: abaikan. Validasi: penyulang tidak kembar, section milik penyulang, segmen milik section; galat 422 per field. `tiangKeApi` sudah mengembalikan `penyulangSemua`. Tes: `tests/tiang-php.test.js`.
- T2 (Dart model): `PenyulangAwal {penyulang, sectionId, segmenId}` + daftar (1-3), galat/lengkap/kembar, payload `sirkuit`; `kunciLangkahAwal` + `_penyulangAwal`; `PapanApi.kirimLangkahAwal` mengirim `sirkuit` ke `kirimFotoTiangPetugas`; antrean offline membawa kunci itu. Tes unit.
- T3 (Dart UI kartu 1): `KartuFotoTitik` (history_tiang_kartu.dart): jumlah penyulang + kartu bantuan (pakai ulang selektor penyulang/section/segmen yang ada), bisa minimize; `_awalLengkap`/`_kurangAwal` di papan_periksa_screen.dart ikut syarat penyulang; `_tiang` lokal diberi `penyulangSemua` + `sectionDari` lokal agar `daftarPenyulang` terisi tanpa menunggu server. Tes widget.
- T4 (Dart UI kartu 2): `_KepalaInspeksi` jadi pembungkus: pilih penyulang (pindah dari `PemilihPenyulang` di atas ke dalam kartu; tanpa bawaan untuk 2-3 penyulang), sorotan, sub-bagian Indikator/Komponen bisa minimize, Buka semua/Tutup semua, minimize menyembunyikan semua. Tes widget.
- T5 (Dart indikator bertingkat): `DiagramTiang` menerima daftar penyulang terpilih (n traves); rekap per penyulang + gabungan dalam satu kartu. Tes widget (jumlah traves = jumlah terpilih).
- T6: `flutter analyze` + `flutter test` + `npm run test`, catat di `docs/pratinjau-mingguan/2026-12-11.md`, naikkan build APK staging (1.2.2+307).
- T7 (Hermes): unggah PHP staging (resep skill sisi-v2-backend-workflow), uji HP oleh Ketua.

## Di luar lingkup
Tier 2, tiang terverifikasi (tidak berubah), server Apps Script (tidak berubah), produksi.
