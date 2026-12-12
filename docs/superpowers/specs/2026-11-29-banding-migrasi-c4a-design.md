# Banding migrasi C4A: sudah dimigrasikan vs belum

Tanggal: 29 Nov 2026 · Status: dibangun, menunggu uji di Apps Script (butuh UIW_FILE_ID dan salinan file wilayah)

Pelengkap spec `2026-11-27-migrasi-c4a-wilayah-design.md`. Migrasi 27 Nov menjawab "apa yang akan dikirim"; spec ini menjawab "apa yang benar-benar sudah sampai": satu perintah admin, hanya baca, yang membandingkan sasaran migrasi di SiSi v2 dengan isi file wilayah UIW.

## Kapan dipakai
Sesudah dry-run, sesudah tahap 1 / tahap 2, atau kapan pun untuk memeriksa hasil migrasi. Aman dijalankan kapan saja: tidak menulis ke Sheet, db, Drive, maupun file wilayah (salinan sementara dibuat lalu dihapus).

## Cara pakai
- `ADMIN_bandingkanMigrasiC4A()`: hanya baca. Hasil di log eksekusi. File wilayah dibaca bila Script Property `UIW_FILE_ID` terisi; kalau kosong, otomatis mode lokal (tanpa Drive) dan log menyebutnya.
- Mode lokal cepat: panggil `bandingkanMigrasiC4A_({ wilayah: false })` (atau `bandingMigrasiC4A_(src)` tanpa `src.wilayah`). Kategori yang bergantung isi file wilayah tidak bisa ditentukan; temuan yang sudah bertaut masuk `tertaut`.
- `{ wilayah: true }` tanpa `UIW_FILE_ID` = galat `CONFIG_TIDAK_LENGKAP` (tidak menebak).

## Sumber
Lokal (`bacaSumberMigrasiC4A_`): `db_temuan_inspeksi`, `insjar_realisasi` + header AKTIF, `c4a_laporan`, pemetaan UIW `db_Jenis_Temuan`, pilihan jenis dari Script Property (kriteria sama dengan `rencanaMigrasiC4A_`), ditambah `uiw_antrean` untuk status kirim.
Wilayah (`bacaWilayahUiw_`, baru di `1204_UIW_File.js`): satu salinan sementara file UIW dibaca sekali → `{ temuan: {uniqueid: InspeksiID}, inspeksi: {InspeksiID: true}, kms: {c4a_id: Panjang} }`. Kunci dinormalkan (awalan kutip teks dibuang, huruf kecil), judul kolom diperiksa (`STRUKTUR_UIW_BERUBAH`). Berbeda dari `bacaIdTemuanUiw_` yang hanya membaca sheet Temuan.

## Kategori temuan (saling eksklusif, urut prioritas)
| Kategori | Arti | Tindakan |
|---|---|---|
| `belumUniqueid` | `uniqueid` kosong | jalankan `ADMIN_migrasiC4AUniqueid` |
| `belumTertaut` | `uniqueid` ada, `c4a_id` kosong, uniqueid belum ada di wilayah | jalankan `ADMIN_migrasiC4AKirim` |
| `sudahDiWilayahTanpaTautan` | uniqueid sudah ada di file wilayah tetapi baris lokal tidak bertaut | sengaja dilewati migrasi (tidak disalin / ditimpa); tidak ada pekerjaan |
| `belumTerkirim` | sudah bertaut, uniqueid belum muncul di file; antrean belum `TERKIRIM` | tunggu antrean (cek kolom bantu `uiw_antrean`: ANTRE / MENUNGGU / GAGAL / PERLU_DATA) |
| `hilangDiWilayah` | antrean mencatat `TERKIRIM` tetapi uniqueid tidak ada lagi di file | periksa file wilayah (dihapus manual?); tautkan ulang bila perlu |
| `bedaInduk` | uniqueid ada di file, Inspeksi ID-nya beda dengan `c4a_id` lokal | periksa manual; jangan ditimpa otomatis |
| `terkirim` | uniqueid ada di file dan induknya cocok | selesai |
| `tertaut` | ada `c4a_id`, file wilayah tidak dibaca (mode lokal) | jalankan mode wilayah untuk memastikan |

Baris di luar sasaran migrasi tetap dihitung terpisah di `dilewati`: `gardu`, `batal`, `dikecualikan`, `jenisTidakDipilih`, `belumDipetakan`.

## Kelompok (tanggal + penyulang + section)
Dibangun dari realisasi AKTIF dengan kriteria yang sama dengan migrasi (tim bukan Inspeksi Gardu, penyulang + section terisi). Yang diperiksa per kelompok: laporan migrasi (`dibuat_oleh = MIGRASI`) sudah ada / belum, KMS di file wilayah ada dengan `Panjang` sama / beda / belum ada, baris Inspeksi sudah ada / belum, serta total `km` lokal (tiang x `LAP_KMS_PER_TIANG_`) vs km yang tercatat di file wilayah.

## Keluaran
Objek: `{ fileDibaca, wilayahDicek, sasaran, temuan: {kategori: jumlah}, contoh: {kategori: [..max 15]}, dilewati, kelompok: {total, laporanAda, laporanTidakAda, kmsSama, kmsBeda, kmsTidakAda, inspeksiTidakAda, inspeksiTanpaAntrean, kmLokal, kmWilayah}, antreanInspeksi: {alasan: jumlah}, contohKelompok: [..max 15] }`.
`antreanInspeksi` menjawab kenapa baris Inspeksi belum ada: status + kolom bantu baris antrean `INSPEKSI` ber-`kunci = c4a_id` (mis. `PERLU_DATA · kolom Petugas kosong`, `MENUNGGU`, `GAGAL`), atau `belum masuk antrean` bila barisnya tidak ada (dihitung di `inspeksiTanpaAntrean`).
`petugasKosong` (29 Nov 2026) memetakan `user_id` laporan yang belum punya `nama` di `db_Users` — dipakai untuk mengisi data sebelum migrasi diulang: `[{user_id, username, tim_id, tim, kelompok, contoh: [tanggal|penyulang|section]}]`, terurut dari kelompok terbanyak. `petaOrangC4A_` membaca `db_Users` (+ `db_Tim` bila ada; tanpa `db_Tim` tidak galat, tim kosong).
Log ringkas: satu baris jumlah per kategori, maksimal 15 contoh per kategori (temuan_id, kode, jenis, tanggal, penyulang/section, uniqueid, c4a_id, induk wilayah), ringkasan kelompok, rekap alasan Inspeksi belum ada, daftar kelompok yang perlu diperiksa beserta alasannya, dan alasan dilewati.

## Batas
- Hanya baca. Tidak memperbaiki apa pun: temuan `bedaInduk` / `hilangDiWilayah` / laporan yang KMS-nya beda tetap diselesaikan manual atau dengan menjalankan ulang migrasi (yang hanya memperbarui laporan buatannya sendiri).
- Arah balik tidak diperiksa: baris di file wilayah yang tidak punya pasangan di SiSi v2 (mis. data AppSheet lama) tidak dihitung sebagai selisih.
- Biaya: satu salinan sementara file wilayah per panggilan mode wilayah (± sebesar file) — sama seperti tahap 2 migrasi.
- Kolom bantu antrean tidak dirinci per status; periksa sheet `uiw_antrean` bila `belumTerkirim` banyak.
- Kode: `1207_C4A_Migrasi.js` (`bandingMigrasiC4A_` murni, `bandingkanMigrasiC4A_` I/O, `logBandingMigrasiC4A_`, `ADMIN_bandingkanMigrasiC4A`), `1204_UIW_File.js` (`bacaWilayahUiw_`). Tes: `tests/bandingMigrasiC4a.test.js` (terdaftar di `npm run test`).
- Belum diuji terhadap file wilayah asli: jalankan `ADMIN_bandingkanMigrasiC4A` sekali dan periksa log sebelum memakai angkanya untuk laporan.
