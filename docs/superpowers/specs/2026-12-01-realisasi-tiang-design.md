# Desain: sheet realisasi per tiang hasil inspeksi (usulan 1 Des 2026)

Status: **usulan, belum disetujui**. Source code belum disentuh.

## Fungsi sheet

Satu tab baru di spreadsheet **SiSi_InsJar** (bersama insjar_header dan insjar_realisasi) yang mencatat **satu baris per tiang yang diinspeksi**. Dari tab inilah realisasi penyulang mengambil angka: `total_tiang` = jumlah baris, `panjang_km` = jumlah jarak antar baris berurutan (jarak rute, pola C4A), `tiang_awal_id`/`tiang_akhir_id` = baris pertama/terakhir, dan `koordinat_akhir` header = koordinat tiang terakhir.

## Kolom usulan (tab `insjar_tiang`)

| kelompok | kolom |
|---|---|
| kode & tanggal | nomor, kode_header, kode_realisasi, kode_tiang_realisasi (`<kodeRealisasi>-TTI.001`), tanggal, hari, ulp, tim |
| letak di jaringan | penyulang, tier, section, section_id |
| tiang | tiang_id, nomor_tiang, urutan_jalur (posisi sirkuit), urutan_inspeksi (urutan kunjungan petugas) |
| hasil inspeksi | hasil (`BAIK` / `PERLU_PERBAIKAN` / `TIDAK_DITEMUKAN`), keterangan, jumlah_temuan |
| koordinat | lat, lng, akurasi_m, sumber_koordinat (GPS / PETA / ASET) |
| foto | foto_tiang_file_id, foto_tiang_link, foto_kepala_file_id, foto_kepala_link |
| penghubung | `penghubung` (TRUE bila tiang belum TERVERIFIKASI saat dicatat), status_verifikasi_tiang (salinan saat inspeksi), induk_tiang_id, induk_status |
| jarak | jarak_dari_sebelum_m (jarak rute dari baris sebelumnya), jarak_dari_sebelum_metode (`RUTE_JALAN` / `NOL`) |
| kunci | realisasi_id, header_id, tim_id, ditambah kolom audit (dibuat_oleh, diubah_oleh, timestamp, timestamp_update, revision) |

## Alur

1. Petugas memilih realisasi (penyulang + section) lalu menambah tiang yang diinspeksi: pilih/pindai nomor tiang, isi hasil + keterangan + foto, koordinat terisi dari GPS (boleh Pilih di Peta).
2. Server menulis satu baris `insjar_tiang` dengan kode urut per realisasi (`-TTI.001`, `-TTI.002`, ...), mengisi `urutan_jalur` dari posisi sirkuit dan `urutan_inspeksi` dari waktu input.
3. Tiang yang belum TERVERIFIKASI dicatat dengan `penghubung = TRUE` (tetap boleh; realisasi tidak ditolak). Saat tiang itu diverifikasi (modul Verifikasi Tiang), server menautkan induk bila belum ada dan mengubah `penghubung = FALSE`.
4. Tombol **Selesaikan Pekerjaan** pada kartu laporan menandai pekerjaan selesai (tanpa mengambil koordinat). Sesudah itu server menghitung: `total_tiang`, `panjang_km` (jarak jalan antar baris berurutan, dijumlahkan), `tiang_awal_id`, `tiang_akhir_id`, dan mengisi `koordinat_akhir`.
5. Ada baris tanpa koordinat → hitungan ditolak, pesan menyebut nomor tiang yang harus diperbaiki.
6. Rekap realisasi (web + HP) menampilkan panjang (km) dan jumlah tiang dari hasil hitungan, dengan tanda bila masih ada tiang penghubung.

## Keputusan yang perlu dijawab

1. Nama tab: `insjar_tiang` (usulan) atau nama lain yang disukai Ketua?
2. Satu tiang boleh muncul lebih dari satu baris dalam satu hari (mis. diperiksa dua kali / pagi dan sore), atau dikunci satu baris per tiang per realisasi?
3. Jarak per baris (`jarak_dari_sebelum_m`) disimpan juga untuk pemeriksaan manual, atau cukup total panjang di realisasi?
4. Foto memakai slot yang sudah ada (TIANG, KEPALA) atau slot baru khusus inspeksi tiang?
5. Apakah hasil inspeksi tiang memicu pembuatan temuan (db_temuan_inspeksi) otomatis bila `hasil = PERLU_PERBAIKAN`, atau temuan tetap dicatat terpisah seperti sekarang?

## Tambahan dari Ketua (1 Des, malam)

- Kolom **segmen** dan **segmen_id** ditambahkan; posisi `section_id` dan `segmen_id` **di urutan belakang** (kolom id diletakkan paling akhir, kolom nama tetap di depan supaya enak dibaca).
- Form inspeksi tiang berbentuk **daftar periksa (checklist)**. Item contoh: Isolator Fasa R/S/T (Jalan/Tengah/Hutan), Andongan Fasa R/S/T, ROW Antar Gawang, ROW Akar Merambat, Traves, Top Ties, Kondisi Konduktor Fasa R, dst.
- **Daftar item diambil dari master, bukan ditulis di kode**: `db_Jenis_Temuan` dikelompokkan. Petugas cukup menandai/memfoto item; temuan **tidak dibuat manual lagi** karena server otomatis menulis baris di `db_temuan_inspeksi` dari item yang berfoto/bertanda ada temuan.

### Rancangan checklist

**Master baru `db_Checklist_Tiang`** (spreadsheet SiSi_Master, disiapkan `ADMIN_siapkanSheetInsJar`):
`nomor`, `item_id`, `kelompok` (Isolator / Andongan / ROW / Traves / Top Ties / Konduktor / ...), `label` (mis. "Isolator Fasa R (Fasa Jalan)"), `fasa` (R/S/T/kosong), `jenis_temuan_id` (temuan yang dibuat bila item bermasalah), `urutan`, `aktif`, `revision`, `diubah_oleh`.
Dengan begitu menambah/mengubah item cukup dari sheet, tanpa deploy.

**Hasil periksa per item** disimpan di tab `insjar_tiang_item` (satu baris per tiang+item):
`nomor`, `kode_tiang_realisasi`, `item_id`, `label`, `kelompok`, `status` (`OK` / `ADA_TEMUAN` / `TIDAK_DIPERIKSA`), `keterangan`,
`foto_1_file_id`, `foto_1_link`, `foto_2_file_id`, `foto_2_link`, `temuan_id` (diisi bila temuan otomatis dibuat),
`tiang_realisasi_id`, `realisasi_id`, audit.
Alasan tab terpisah: jumlah item bisa 20-40 per tiang, tidak muat enak sebagai kolom, dan bisa ditanya tanpa membaca seluruh baris tiang.

**Temuan otomatis**: saat item disimpan dengan `status = ADA_TEMUAN` (wajib ada minimal 1 foto), server membuat baris `db_temuan_inspeksi`: penyulang, section + section_id, segmen + segmen_id, nomor tiang, `jenis_temuan_id` dari master checklist, keterangan dari label + keterangan petugas, foto item, `sumber = INSPEKSI`, ditautkan `realisasi_id` dan `tiang_realisasi_id`. Baris temuan yang sudah ada tidak dibuat ganda (kunci: item + tiang).

### Pertanyaan lanjutan

1. Nama master checklist `db_Checklist_Tiang` (usulan) dan isinya di spreadsheet SiSi_Master — setuju?
2. Hasil per item disimpan di tab `insjar_tiang_item` (usulan), bukan digabung sebagai kolom/JSON di `insjar_tiang` — setuju?
3. Foto per item: 1 foto atau 2 (dekat + jauh)?
4. Status item: cukup `OK` / `ADA_TEMUAN` / `TIDAK_DIPERIKSA`? Item yang tidak diperiksa boleh disimpan?
5. Satu item berfoto = satu temuan, atau beberapa item bisa digabung menjadi satu temuan per kelompok?

## Jawaban & mockup (1 Des, malam lanjut)

Tujuan tiap sheet (supaya tidak tertukar):
- `db_Tiang` = data aset (tidak mencatat kegiatan).
- `insjar_tiang` = arsip kegiatan per tiang: tanggal, tim, penyulang/section/segmen, koordinat saat diperiksa, hasil, penanda penghubung. Inilah sumber angka realisasi (jumlah tiang, panjang, koordinat akhir).
- `insjar_tiang_item` = arsip per item periksa (Baik / Ada Temuan / Tidak Diperiksa) + 1 foto temuan + tautan temuan.
- `db_temuan_inspeksi` = temuan resmi, diisi otomatis dari item Ada Temuan (1 item = 1 temuan supaya foto cocok).
- `insjar_realisasi` = ringkasan per penyulang+section (jumlah tiang, panjang_km, tiang awal/akhir, metode).
- `db_Checklist_Tiang` = master daftar item (Isolator Fasa R/S/T, Andongan, ROW, Traves, Top Ties, Konduktor...), tiap item menunjuk jenis_temuan_id.

Keputusan yang sudah dijawab:
- Foto per item **1** (foto temuan).
- Status item: **Baik / Ada Temuan / Tidak Diperiksa**.
- Item Tidak Diperiksa **tetap dicatat sebagai arsip**.
- **1 item = 1 temuan**.
- Lebih dari 1 temuan pada kategori sama di satu titik: item yang sama boleh ditambah ulang ("+ Temuan lagi pada item ini") — tiap penambahan jadi baris sendiri (ITM.03, ITM.04) dengan 1 foto + 1 keterangan, dan masing-masing menjadi 1 temuan.
- `insjar_tiang` bertambah `segmen`, `segmen_id`; `section_id` dan `segmen_id` diletakkan paling belakang.

Mockup:
- `docs/superpowers/specs/mockup/inspeksi-tiang-flow.html` — penjelasan sheet + alur + kasus multi-temuan.
- `docs/superpowers/specs/mockup/inspeksi-tiang-hp.html` — 4 layar HP (kartu laporan, daftar tiang, checklist, ringkasan/tutup).
- `docs/superpowers/specs/mockup/inspeksi-tiang-web.html` — rekap web + rincian checklist satu tiang.

## Penegasan struktur (jawaban pertanyaan Ketua 1 Des)

Benar:
- `insjar_tiang` = **ringkasan per tiang**, hanya memuat penanda **ada temuan / tidak** (kolom `ada_temuan` + `jumlah_temuan`), ditambah identitas tiang, tanggal, tim, penyulang/section/segmen, koordinat, hasil, penanda penghubung, dan kolom jarak.
- `insjar_tiang_item` = **rincian**, satu baris per item periksa sesuai kriteria master checklist (Baik / Ada Temuan / Tidak Diperiksa), masing-masing dengan 1 foto temuan + keterangan dan (bila ada temuan) `temuan_id` hasil pembuatan otomatis di db_temuan_inspeksi.

Mockup alur pengisian HP yang mengikuti layar sekarang: `docs/superpowers/specs/mockup/inspeksi-tiang-hp-flow.html` (5 layar: Laporan → Pilih Penyulang → Tiang → Checklist → Ringkasan sesudah simpan).

## Kolom jumlah (usulan 1 Des, malam)

Ketua mengusulkan kolom **jumlah** pada item checklist — tidak semua item memakainya.

Rancangan:
- `db_Checklist_Tiang` + `pakai_jumlah` (YA / TIDAK) dan `satuan` (Titik / Gwg / Btg / M). Hanya item `pakai_jumlah = YA` yang menampilkan isian jumlah di form (mis. Isolator, ROW titik, Konduktor per meter). Item seperti Traves / Top Ties / Andongan umumnya `TIDAK` (cukup Baik / Ada Temuan).
- `insjar_tiang_item` + `jumlah` (default 1, hanya bermakna bila pakai_jumlah).
- `db_temuan_inspeksi` **+ kolom `jumlah`** (default 1). Rekap, volume UIW/UP3, dan WO memakai `jumlah` (bukan menghitung baris). Data lama otomatis 1 = angka rekap sekarang tidak berubah.
- With this, kasus dua temuan pada kriteria sama di satu titik diselesaikan dengan `jumlah = 2` + keterangan menyebut dua titik, sehingga tidak perlu item duplikat maupun tombol "+ Temuan lagi".
- Aturan validasi: bila status Ada Temuan dan item `pakai_jumlah = YA`, jumlah wajib bilangan bulat >= 1; foto + keterangan tetap wajib.
