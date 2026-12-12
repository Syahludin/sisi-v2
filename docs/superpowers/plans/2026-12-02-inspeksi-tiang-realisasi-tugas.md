# Rencana tugas: Inspeksi Tiang + realisasi dari tiang (2 Des 2026)

Dasar: `docs/superpowers/specs/2026-12-01-realisasi-tiang-design.md` (aturan v19-v27) dan mockup
`mockup/inspeksi-tiang-tim-dan-c4a-hp.html`. Status (3 Des 2026): **A, B, C, D1-D3, E dikerjakan; F1 selesai, F2 (staging + APK + versi) menunggu persetujuan Ketua.** D4 (offline), layar Tier 2 di HP, bagian Data Tiang satu layar, dan peralatan per penyulang BELUM. Rincian, tes, dan keputusan: `docs/pratinjau-mingguan/2026-12-03.md`.

Aturan panjang (v25-v27, disetujui): panjang realisasi = total jarak jalan tiang ke tiang, urutan hulu -> hilir (bukan urutan waktu),
per `tanggal + tier + penyulang`. Tiang tanpa koordinat diganti tiang terverifikasi sebelumnya. Km awal/akhir = odometer kendaraan saja.

## Tahap A. Data dan master (Apps Script + Sheet)
- A1. Master `db_Checklist_Tiang`, `db_Batas_Suhu`, `db_Jenis_Sambungan` + kolom `pakai_jumlah`/`satuan` pada jenis temuan (spec: struktur kolom per tab). Tes skema.
- A2. Tab `insjar_tiang`, `insjar_tiang_item`, `insjar_tiang_suhu` lewat `ADMIN_siapkanSheetInsJar` (kolom baru di belakang, `opsi = opsi || {}`). Perbaiki mock sheet tes (`insertColumnBefore`) bila perlu.
- A3. Kolom `jumlah` di `db_temuan_inspeksi` (default 1); rekap dan volume UIW memakai `jumlah`, data lama = 1. Tes regresi rekap.
- A4. `insjar_realisasi`: `km_awal`, `km_akhir` (odometer), `panjang_km`, `metode_panjang`, `status_panjang`, `tiang_awal_id`, `tiang_akhir_id` (sebagian sudah ada).

## Tahap B. Perhitungan panjang (Apps Script)
- B1. Fungsi urut tiang hulu -> hilir per penyulang (pakai `hulu` / urutan jalur), tahan percabangan.
- B2. Jarak jalan antar tiang berurutan (cara C4A), total dijumlahkan; pengganti tiang terverifikasi sebelumnya bila koordinat kosong; isi `status_panjang`.
- B3. Dipanggil saat Kirim Laporan Tier n; tes dengan data cabang dan tiang tanpa koordinat.

## Tahap C. API simpan (MySQL `ins_tiang*` + PHP)
- C1. Tabel MySQL `ins_tiang`, `ins_tiang_item`, `ins_tiang_suhu` + salinan ke Sheet tiap 30 menit.
- C2. Aksi PHP simpan/baca inspeksi tiang: kunci timpa `tanggal+tiang+penyulang+tier`, temuan otomatis (kode TJR), kunci temuan dobel, `id_lokal` idempoten.
- C3. Aksi Kirim Laporan Tier n: km awal/akhir, kendala, kunci tier, panggil perhitungan panjang (B3).

## Tahap D. HP (Flutter, Inspeksi Jaringan saja)
- D1. Layar Papan Periksa / checklist (3 pilihan per item, foto + keterangan wajib saat Ada Temuan, jumlah untuk item berjumlah).
- D2. Daftar tiang + Tier 1/Tier 2 + tiang tidak ditemukan (gabung satu angka).
- D3. Layar Laporan Utama (v24): ringkasan hari ini, kartu per penyulang, Kirim Laporan Tier n. Hanya muncul di Inspeksi Jaringan.
- D4. Antrean offline (aturan H) - dapat dipisah sebagai tahap lanjutan.

## Tahap E. Web admin
- E1. Rekap temuan memakai `jumlah`; kolom panjang/tiang awal-akhir pada realisasi; layar Koreksi Data.

## Tahap F. Uji dan deploy
- F1. `npm run test` + `npm run test:web` hijau; catat di `docs/pratinjau-mingguan/`.
- F2. Staging dulu (backend + PHP + APK, naik versi), uji Ketua di HP. Production hanya setelah izin.

## Urutan usulan
A -> B -> C -> D1/D2 -> D3 -> E -> F. D4 setelah alur online stabil.

## Risiko
- Flutter tidak bisa dijalankan di mesin agent; Dart hanya bisa ditinjau, uji lewat APK Ketua.
- Perubahan `db_temuan_inspeksi` menyentuh rekap/UIW: wajib tes regresi (A3).
- Jarak jalan bergantung rumus C4A; periksa rumusnya sebelum B2.
