# Inspeksi Gardu, Inspeksi Jaringan, Hartek, Temuan, dan Tindak Lanjut pindah ke Hostinger (MySQL): rancangan

Tanggal: 25 Nov 2026. Pemohon: Master Guswan (admin ULP Toboali). Status: DRAFT menunggu persetujuan (pertanyaan A, B, C sudah dijawab Master 25 Nov 2026). Belum ada kode.
Acuan pola: `2026-11-11-tiang-hostinger-design.md` (modul tiang, sudah jalan di staging). Dokumen ini hanya menulis apa yang BERBEDA atau BARU; selebihnya pola tiang dipakai apa adanya (tiket HMAC, `_lib.php`, transaksi InnoDB, `op_id` idempoten, ekspor ke Sheet, mode mundur lewat `ping`).

## 1. Maksud dan alasan

Master Guswan memutuskan (25 Nov 2026) memindah data inspeksi gardu, inspeksi jaringan, hartek, temuan inspeksi, dan tindak lanjut (WO) dari Google Sheet ke MySQL Hostinger lewat PHP. Alasan yang diucapkan: sama dengan tiang. Sheet dibaca utuh tiap panggilan, tulis di bawah kunci global, foto berpindah HP → Apps Script → Drive. Ukuran keberhasilan yang dipakai di sini (usulan, bukan kutipan): simpan dari HP terasa selesai dalam 1–2 detik; daftar WO, peta temuan, dan web admin langsung menampilkan data terbaru; data lapangan tidak hilang.

## 2. Keputusan Master Guswan (pegangan)

1. **Cakupan data yang pindah:** inspeksi gardu (`db_insdu_*`), inspeksi jaringan (`insjar_*`), hartek (`db_Hartek_*`), temuan (`db_temuan_inspeksi`), tindak lanjut (`db_temuan_tindak_lanjut`, `db_wo_riwayat`, `db_wo_ganda`). Master (gardu, jaringan, material, tim, jenis temuan, akses) tetap di Sheet.
2. **Foto lama tetap di Drive** (PHP hanya menyimpan link / id Drive yang sudah ada). **Foto baru disimpan di Hostinger.**
3. **Foto baru juga disalin ke Drive** (arsip dan cadangan di luar Hostinger).
4. **Cadangan darurat:** Apps Script menarik data dari Hostinger **tiap 10 menit** ke Sheet (salinan) dan menyalin foto baru ke Drive.
5. **Ekspor foto hanya saat dibutuhkan** (bukan terjadwal). Foto baru: unduh ZIP dari web. Foto lama: daftar link Drive (server Hostinger tidak bisa membuka Drive).
6. Production hanya atas perintah. Staging dulu.
7. **Realisasi WO ke ROW / Yandal: langsung + coba ulang.** Hostinger memanggil Apps Script saat WO selesai; bila gagal, WO tetap selesai di Hostinger dan tarikan 10 menit mencoba lagi sampai berhasil.
8. **C4A tetap di Sheet.** Hanya temuan yang pindah; C4A membaca temuan dari Hostinger.
9. **Admin kadang mengedit tab-tab ini langsung di Sheet** untuk memperbaiki data. Sesudah pindah itu tidak boleh menimpa data (MySQL sumber tunggal), jadi perlu jalan koreksi lain (bagian 7 butir 6).

## 3. Tujuan, bukan-tujuan, anti-tujuan

Tujuan: simpan cepat dan atomik (data + foto satu paket, sama alur tiang bagian 9); daftar WO, peta temuan, rekap, dan laporan tetap benar dan tidak lebih lambat; tidak ada data ganda saat kirim ulang; tarikan 10 menit membuat Sheet selalu bisa dipakai bila Hostinger mati.

Bukan-tujuan: memindah modul lain (ROW, Yandal, gudang, BA, absensi); memindah foto lama ke Hostinger; mengganti tampilan aplikasi.

Anti-tujuan: data lapangan hilang atau dobel; dua sumber data saling menimpa (Sheet salinan tidak boleh ditulis balik oleh modul lain); aturan validasi lebih longgar dari Apps Script tanpa keputusan tertulis; foto tanpa jejak di Drive; laporan UP3 / Gaspol / Workplan berubah angka.

## 4. Batasan

Sama dengan tiang (PHP 8.3, MySQL, tanpa exec/Node, memori 1536M, 360 dtk). Tambahan: ZIP memakai ekstensi `zip` (aktif). Tabel baru berawalan `ins_` (inspeksi / hartek / temuan / WO) supaya tidak bertabrakan dengan `tiang_`, `ggn_*`.

## 5. Arsitektur

```
HP / web ──tiket──▶ Apps Script (login saja)
HP / web ──data+foto──▶ Hostinger sisi-api/inspeksi.php  (PHP + MySQL)   ← jalur utama
Apps Script ──tarik tiap 10 menit──▶ ekspor (tanda HMAC) → tab Sheet (salinan) + foto baru → Drive
Modul lain di Apps Script (laporan, C4A, kalender, workplan) ──baca langsung──▶ endpoint baca ber-tanda HMAC (bukan salinan 10 menit)
```

Nama action dan bentuk jawaban **sama dengan kontrak sekarang** (`buatHeaderHartek`, `simpanPgHartek`, `simpanTemuanInsJar`, `getWoTim`, `getWoAdmin`, dst.; sekitar 50 action di `0103_Router.js`) supaya HP dan web berubah kecil. `ping` memberi `versi.inspeksiApi`; kosong = jalur Apps Script lama (jalur mundur).

## 6. Model data

Tabel MySQL = tab Sheet, kolom dan urutan sama persis (ekspor 1:1). Kunci teks `VARCHAR(40)`. `urut` menggantikan kolom `nomor`.

| Tabel | Tab asal | Spreadsheet |
|---|---|---|
| `ins_hartek_header`, `_penyulanggardu`, `_pekerjaan`, `_material`, `_grounding`, `_pemerataanbeban` | `db_Hartek_*` | SiSi_Hartek |
| `ins_jar_header`, `ins_jar_realisasi` | `insjar_header`, `insjar_realisasi` | SiSi_InsJar |
| `ins_du_header`, `_realisasi`, `_pengukuran` | `db_insdu_*` | SiSi_InsDu |
| `ins_temuan` | `db_temuan_inspeksi` | SiSi_Temuan |
| `ins_tindak_lanjut`, `ins_wo_riwayat`, `ins_wo_ganda` | `db_temuan_tindak_lanjut`, `db_wo_riwayat`, `db_wo_ganda` | SiSi_Temuan |
| `ins_foto` | kolom `foto_*_file_id` / `_link` | `kode, slot, path, sha256, bytes, drive_file_id, diarsip_pada` |
| `ins_op` | cache sinkron | `op_id` unik, hasil JSON (permanen) |
| `ins_audit` | `log_Audit` (INSJAR_/INSDU_/HARTEK_/WO_) | ikut ditarik ke `log_Audit` |
| `ins_salinan_master` | `db_Gardu`, `db_Jaringan`, `db_Material`, `db_Tim`, `db_Jenis_Temuan`, `db_Jenis_Pekerjaan`, ... | salinan baca-saja, diisi Apps Script, dipakai validasi PHP |

- Foto lama: kolom `foto_*_file_id` / `_link` diisi dari Sheet saat impor; PHP menyajikannya sebagai link Drive. Foto baru: `foto_*_file_id` kosong sampai disalin ke Drive oleh tarikan, lalu diisi.
- `revision` tetap naik tiap tulis; foto tidak menaikkan `revision` data (pelajaran tiang 8.1).
- Aturan validasi dan bisnis di `0701_Hartek.js`, `0703_InsJar.js`, `0704_InsDu.js`, `0707–0711_TindakLanjut*.js` dipindah **apa adanya** ke PHP (HP hanya tulis di hari ini; batas tim; kunci WO DIKERJAKAN; WO ganda; rantai temuan lanjutan Inspeksi Gardu; status temuan ↔ WO).

## 7. Yang BERBEDA dari tiang

1. **Tindak lanjut selesai menulis ke modul lain.** `0709_TindakLanjut_Selesai.js`: WO selesai = baris masuk realisasi tim: `row_Eksekusi` (ROW), `yan_P0` (Yandal), `db_Hartek_Pekerjaan` (pindah). ROW dan Yandal tetap di Sheet. Lihat pertanyaan A di bagian 11.
2. **Pembaca lain.** Laporan UP3 (`0801`), Gaspol (`0805`), Workplan UP3 (`0807`), kalender tim (`0904`), C4A (`1201`, `1203`), laporan ROW (`0305`), riwayat gardu (`0505`), lengkapi gardu (`0504`) membaca sheet ini langsung. Semua harus dialihkan ke satu fungsi baca (`bacaInspeksi_`) yang memanggil Hostinger, dengan bentuk keluaran sama.
3. **C4A satu spreadsheet dengan temuan.** `c4a_laporan` dan `uiw_antrean` ada di SiSi_Temuan tetapi bukan bagian permintaan. Temuan membawa `c4a_id` dan `uniqueid`. Lihat pertanyaan B.
4. **Foto banyak slot per baris** (grounding 2, pemerataan 6, temuan 2, tindak lanjut 3) dengan nama pola `<kode>_<SLOT>.jpg` + `foto_meta`. Foto baru memakai pola nama yang sama di Hostinger dan di Drive.
5. **Ekspor foto** (baru, tidak ada di tiang): web admin memilih kumpulan (satu WO / satu temuan / rentang tanggal / penyulang / tim) lalu mengunduh ZIP foto baru dari server + berkas daftar (CSV) berisi link Drive untuk foto lama. Batas satu ZIP dan cara bertahap ditentukan di rencana.
6. **Koreksi data oleh admin.** Sheet salinan diberi perlindungan (peringatan, agar tidak ditimpa tarikan berikutnya). Sebagai gantinya web admin mendapat layar **Koreksi Data** per tabel (cari baris, ubah kolom yang diizinkan, simpan lewat PHP, tercatat di `ins_audit` dengan alasan). Kolom yang boleh dikoreksi, aturan validasi, dan tabel yang tersedia ditentukan di rencana dari daftar kebiasaan koreksi admin (Master diminta menyebut 3–5 contoh koreksi yang paling sering).

## 8. Foto dan cadangan

- HP kirim satu paket: data + foto baru; server menulis berkas, commit DB, gagal = berkas dihapus (alur tiang bagian 9). `sha256` cocok sebelum foto lokal HP dihapus.
- Tarikan 10 menit (pemicu waktu Apps Script): (a) ambil baris berubah sejak `revision`/waktu terakhir ke tab Sheet; (b) ambil daftar foto yang `drive_file_id` kosong, ambil berkas lewat endpoint ber-tanda, simpan ke folder Drive sesuai pola sekarang, laporkan balik `drive_file_id`; (c) tulis log ringkas. Batas waktu 6 menit Apps Script: tarikan **bisa dilanjutkan** dan membatasi jumlah foto per putaran.
- Hostinger tidak menghapus foto setelah diarsip. Penghapusan foto lama dari Hostinger bukan bagian proyek ini.

## 9. Migrasi data dan peralihan

1. Impor satu kali Sheet → MySQL per modul (pola `impor.php`), idempoten, dengan laporan jumlah baris per tabel dan pembanding (jumlah baris, jumlah temuan per status, jumlah WO per status, jumlah per tim per bulan).
2. Uji paralel di staging: bandingkan keluaran `getWoAdmin`, `getWoTim`, `getPetaTemuan`, `getRekapJenisTemuan`, laporan UP3 / Gaspol / Workplan antara jalur lama dan baru dengan data yang sama.
3. Peralihan per modul lewat `ping.inspeksiApi` (urutan di rencana). Selama peralihan **satu sumber tulis per modul**; Sheet lama dikunci baca-saja setelah modul pindah.
4. Mundur: kosongkan `inspeksiApi`; Sheet salinan (tarikan terakhir) menjadi sumber lagi. Jendela kehilangan data maksimum = sejak tarikan terakhir; untuk itu tarikan dijalankan sekali penuh tepat sebelum mundur sengaja.

## 10. Urutan kerja usulan (untuk rencana, bukan keputusan)

0. Fondasi: tabel, impor, tiket, `ins_op`, endpoint baca ber-tanda untuk Apps Script, tarikan + salinan foto.
1. Hartek (paling mandiri, dipakai tindak lanjut tim Hartek).
2. Inspeksi Jaringan + Temuan.
3. Inspeksi Gardu (temuan lanjutan, pengukuran).
4. Tindak lanjut / WO (admin, tim, ganda, hapus) + jembatan ke ROW / Yandal.
5. Pengalihan pembaca (laporan, C4A, kalender, workplan, riwayat gardu).
6. Ekspor foto di web.
7. Staging penuh, APK, lalu production hanya atas perintah.

## 11. Pertanyaan terbuka untuk Master Guswan

Terjawab 25 Nov 2026: A (langsung + coba ulang), B (C4A tetap di Sheet), C (admin kadang mengedit Sheet, maka ada layar Koreksi Data). Sisa pertanyaan: contoh koreksi admin yang paling sering (untuk menentukan layar Koreksi Data), diminta saat rencana disusun.
Akibat B: `c4a_id` dan `uniqueid` pada `ins_temuan` ditulis lewat satu aksi khusus yang dipanggil Apps Script C4A (tanda HMAC), bukan lewat form HP.

## 12. Diserahkan kepada pembangun

Nama endpoint PHP persis; pembagian file PHP; format ZIP dan batas ukuran; skema indeks; cara tarikan memilih baris berubah; urutan tepat peralihan; nama tabel salinan master.

## 13. Pilihan saya (tandai bila tidak setuju)

- Polanya mengikuti tiang; nama tabel `ins_*`.
- Pembaca Apps Script lain membaca **langsung** dari Hostinger, bukan dari salinan 10 menit (supaya laporan tidak basi); salinan Sheet hanya cadangan.
- Master tetap di Sheet dan disalin ke `ins_salinan_master` oleh Apps Script (disegarkan tiap tarikan).
- Foto lama tidak disentuh; tidak ada migrasi foto.
- **Hostinger tidak terjangkau:** pembaca Apps Script (`bacaInspeksi_`) otomatis jatuh ke salinan Sheet terakhir dan laporan memberi catatan "data per <waktu tarikan>". Baca besar dipaging supaya muat kuota UrlFetch dan batas 6 menit.
- **Master di `ins_salinan_master`:** disegarkan tiap tarikan, plus didorong seketika saat admin mengubah master tim / gardu / user (satu hook di modul master). Jeda 10 menit tanpa hook tidak dipakai untuk aturan batas tim.
- **APK lama dan peralihan:** peralihan per modul disertai `VERSI_APP_MINIMUM` baru (paksa pembaruan). Antrean offline HP yang masih berisi payload lama dikirim ulang ke jalur baru dengan `op_id` yang sama (idempoten); rincian di rencana.
- **Skala data:** jumlah baris per tab, jumlah foto per bulan, dan ukuran rata-rata diukur dari Sheet pada awal rencana (Task 0) untuk menentukan ukuran batch tarikan dan impor.
- Akun yang dinonaktifkan: tabel `ins_cabut` seperti `tiang_cabut` (dipakai ulang bila sudah umum).
