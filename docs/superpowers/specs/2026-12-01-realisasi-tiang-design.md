# Desain: sheet realisasi per tiang hasil inspeksi (usulan 1 Des 2026)

> **Cara membaca (2 Des 2026):** dokumen ini catatan berurutan. Bagian awal yang sudah tidak berlaku ditandai **Diganti**.
> Rujukan yang berlaku:
> - "Struktur kolom per tab dengan huruf kolom": kolom semua tab;
> - "Aturan berlaku v19" dan "Aturan berlaku v21": kunci temuan, realisasi, jumlah, edit, offline, penyimpanan;
> - revisi mockup v14–v21: tampilan HP.
>
> Mockup: `mockup/inspeksi-tiang-tim-dan-c4a-hp.html`.

Status: **usulan, belum disetujui**. Source code belum disentuh.

## Fungsi sheet

Satu tab baru di spreadsheet **SiSi_InsJar** (bersama insjar_header dan insjar_realisasi) yang mencatat **satu baris per tiang yang diinspeksi**. Dari tab inilah realisasi penyulang mengambil angka: `total_tiang` = jumlah baris, `panjang_km` = jumlah jarak antar baris berurutan (jarak rute, pola C4A), `tiang_awal_id`/`tiang_akhir_id` = baris pertama/terakhir, dan `koordinat_akhir` header = koordinat tiang terakhir.

## Kolom usulan (tab `insjar_tiang`)

> **Diganti:** kolom final ada di "Struktur kolom per tab dengan huruf kolom". Kolom jarak dihapus (v19).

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

> **Diganti:** realisasi dipisah (v19). Petugas mengisi km dan kendala di laporan realisasi. Hitungan panjang dari baris tiang tidak dipakai.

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

> **Diganti:** kolom `jenis_temuan_id`, `foto_*`, dan `temuan_id` di checklist/item tidak dipakai lagi (v3–v4). Kolom final ada di "Struktur kolom per tab dengan huruf kolom".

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

## Satu layar: Data Tiang (verifikasi) + Checklist (usulan 2 Des 2026)

Permintaan Ketua: daftar tiang dimuat → tiang dipilih → tampil data verifikasi dulu, di bawahnya checklist inspeksi; satu tampilan dari dua sumber data.

Mockup: `docs/superpowers/specs/mockup/inspeksi-tiang-hp-satu-layar.html`.

- **Daftar tiang** (urutan jalur) menampilkan dua status per tiang: verifikasi (Terverifikasi / Menunggu verifikasi / Perubahan menunggu admin / Belum) dan inspeksi hari ini.
- **Bagian ① Data Tiang** (sumber Verifikasi Tiang, format sama dengan form Data Awal Tiang sekarang):
  - Belum terverifikasi → form diisi petugas (koordinat, 2 foto, fisik, ukuran, sisi, peralatan, penyulang 1-3 + posisi/konstruksi/section/segmen/tiang hulu). Checklist **terkunci** sampai isian wajib lengkap. Dikirim sebagai data awal (status `DATA_AWAL`).
  - Terverifikasi → baca saja sebagai acuan (foto tiang & konstruksi, nomor, data penyulang, jarak posisi petugas ke koordinat tiang). Tombol **Ada Perubahan Data** membuka form terisi; perubahan + alasan dikirim sebagai **usulan**, admin memverifikasi ulang; data lama tetap berlaku sampai disetujui.
  - Menunggu verifikasi → baca saja; pengirim yang sama masih boleh mengubah data awalnya.
- **Bagian ② Checklist** = checklist yang sudah dirancang (Baik / Ada Temuan / Tidak Diperiksa, foto + keterangan + jumlah).
- **Satu tombol simpan**: bagian ① ke modul Verifikasi Tiang (hanya bila diisi/diubah), bagian ② ke `insjar_tiang` + `insjar_tiang_item` + temuan otomatis.

Perlu keputusan:
1. Rancangan 23 Nov menetapkan tiang terverifikasi **terkunci** (petugas hanya melihat, admin yang mengedit). Usulan di sini: petugas boleh **mengusulkan** perubahan, admin memverifikasi ulang. Setuju, atau tetap hanya admin yang mengedit (tombol disembunyikan untuk petugas)?
2. Bila bagian ① gagal disimpan (mis. bentrok dengan data awal rekan), apakah inspeksi tetap disimpan (usulan) atau keduanya dibatalkan?
3. Tempat usulan perubahan: kolom/tab baru (mis. `tiang_usulan`) atau memakai status `PERLU_PERBAIKAN` + kolom verifikasi yang ada?

## Jawaban Ketua + checklist dirombak (2 Des 2026, lanjutan)

Mockup: `docs/superpowers/specs/mockup/inspeksi-tiang-hp-satu-layar-v2.html`.

Keputusan:
1. **Tiang terverifikasi boleh diubah petugas**, tetapi wajib **persetujuan ulang admin**; data lama tetap berlaku sampai disetujui. **Catatan perubahan wajib disimpan** (siapa, kapan, kolom lama → baru, alasan, keputusan admin — termasuk usulan yang ditolak). Ini mengganti aturan "terkunci" pada rancangan 23 Nov.
2. Bila data tiang gagal tersimpan karena server sudah berubah: **data tiang tertahan di HP** (tidak hilang), hasil inspeksi tetap masuk server. Petugas membuka layar **Pilih Data yang Dipakai** (bandingkan per kolom: isian HP vs server), pilihan dikirim sebagai usulan ke admin. Kedua versi tercatat di catatan perubahan.
3. Penyimpanan memakai **kolom verifikasi yang sudah ada** + catatan perubahan (`tiang_audit`) + penanda **ada perubahan data** (usulan menunggu admin). Tidak ada tabel tiang baru.

Checklist dirombak menjadi **Papan Periksa**:
- Diagram kepala tiang (travers + isolator R/S/T = Jalan/Tengah/Hutan + konduktor) yang berwarna sesuai status dan bisa diketuk.
- Rekap 4 angka (Baik / Temuan / Tidak dicek / Belum) + bar progres.
- Per kelompok: kotak besar per item (kelompok berfasa = 3 kotak R/S/T), tombol **✓ Sisa Baik** satu ketukan per kelompok.
- Ketuk kotak → lembar bawah: 3 tombol besar (Baik / Ada Temuan / Tidak Dicek). Baik / Tidak Dicek langsung lanjut ke item berikutnya; Ada Temuan membuka foto wajib, contoh keterangan sekali ketuk (per kelompok), keterangan tambahan, dan jumlah dengan tombol − / +.
- Semua item tetap wajib; kotak yang belum diisi ditandai merah saat simpan.

Perlu keputusan:
- Contoh keterangan cepat per kelompok (Retak, Pecah, Flashover, ...) disimpan di master (kolom baru `contoh_keterangan` di `db_Checklist_Tiang`) atau tetap ditulis bebas?

## Jenis temuan sebagai dropdown per kelompok (2 Des 2026, lanjutan)

Keputusan Ketua: keterangan cepat **diambil dari `db_Jenis_Temuan`** sebagai dropdown, disaring menurut kelompok item checklist. Mockup: `docs/superpowers/specs/mockup/inspeksi-tiang-hp-satu-layar-v3.html`.

- `db_Jenis_Temuan` + kolom baru **`kelompok_checklist`** (ditambah di ujung header oleh `ADMIN_siapkanSheetInsJar`). Nilai: `Isolator`, `Andongan`, `Konduktor`, `ROW`, `Perlengkapan`, `Tiang` (6 kelompok; **Tiang** baru). Hanya untuk objek `Jaringan`; baris Gardu dibiarkan kosong.
- Usulan pengisian 38 jenis temuan: `docs/superpowers/specs/kelompok-jenis-temuan.tsv` (Isolator 7, Andongan 3, Konduktor 6, ROW 4, Perlengkapan 7, Tiang 11).
- Lembar temuan: **Jenis temuan*** (dropdown, hanya jenis sekelompok) + foto* + keterangan tambahan (opsional) + jumlah. **Satuan jumlah ikut kolom `satuan` jenis temuan** (Titik / Gwg / Btg), bukan dari item checklist.
- Jenis yang menyebut fasa (`(Fasa R)` dst.) hanya tampil di item fasa itu; bila pilihan tinggal satu, langsung terpilih.
- Akibatnya `jenis_temuan_id` temuan otomatis diambil dari **pilihan dropdown**, sehingga kolom `jenis_temuan_id` pada `db_Checklist_Tiang` tidak diperlukan lagi, begitu juga `pakai_jumlah` / `satuan`.
- Checklist menjadi 6 kelompok / 17 item: Isolator R/S/T, Andongan R/S/T, Konduktor R/S/T, ROW (Antar Gawang, Akar Merambat), Perlengkapan (Travers, Top Ties, Arrester, Switching (LBS)), Tiang (Kondisi Tiang, Skur / Guy Wire).

Perlu keputusan:
1. Penempatan yang belum pasti: Skur GW/HGW + Tiang GSW/HGW di **Tiang** (usulan) atau Perlengkapan; Sarang Burung di Jaringan + Layang-Layang di **Konduktor** (usulan) atau Perlengkapan.
2. Item Arrester dan Switching (LBS) tampil di semua tiang (pilih Tidak Dicek bila tidak ada), atau hanya muncul bila tiang punya peralatan itu (dari Peralatan di Tiang)?
3. Nama `1 Arrester Tidak Ada` di master berawalan "1" — dibiarkan atau dirapikan menjadi `Arrester Tidak Ada`?

## Beberapa temuan per item + temuan terbuka terkunci (2 Des 2026, lanjutan)

Keputusan Ketua. Mockup: `docs/superpowers/specs/mockup/inspeksi-tiang-hp-satu-layar-v4.html`.

1. **Satu item bisa berisi lebih dari satu temuan** (tombol "+ Tambah temuan lain"). Tiap temuan = 1 kartu: jenis temuan* (dropdown kelompok), foto*, keterangan tambahan (opsional), dan jumlah hanya untuk kelompok Isolator. Tiap kartu menjadi 1 baris `db_temuan_inspeksi`.
2. **Jenis yang sudah tercatat tidak bisa ditambah lagi** di tiang yang sama: di dropdown tampil abu-abu dengan alasan ("TJR.0003 (terbuka)" / "sudah dipilih di …"). Kuncinya tiang + jenis temuan + belum selesai (sama dengan aturan 23 Nov).
3. **Riwayat temuan per item** (lipat): temuan terbuka dan yang sudah selesai (tanggal ditemukan, petugas, tindak lanjut).
4. **Kolom jumlah hanya untuk kelompok Isolator**; kelompok lain tanpa jumlah (dicatat 1).
5. **Temuan yang belum ditindaklanjuti tim perbaikan tetap melekat di tiang**:
   - Tampil terkunci (🔒) di papan periksa dan lembar item, bersama status tindak lanjutnya (mis. "Dalam WO-0112").
   - Petugas **tidak bisa mengubah atau menghapusnya**. Item yang memilikinya otomatis berstatus Ada Temuan (Baik / Tidak Dicek dinonaktifkan).
   - Petugas **boleh menambah temuan dengan jenis berbeda**.
   - Daftar tiang menampilkan tanda "🔒 n temuan terbuka".
   - Sesudah ditindaklanjuti (selesai), temuan pindah ke riwayat, dan jenis yang sama boleh diinput lagi bila muncul kembali.

Dampak rancangan data:
- `insjar_tiang_item` tetap 1 baris per item (status Baik / Ada Temuan / Tidak Dicek); **foto, jenis, dan jumlah pindah ke baris temuan** (`db_temuan_inspeksi`) karena satu item bisa memuat beberapa temuan. Kolom `foto_1_*`, `temuan_id`, dan `jumlah` di `insjar_tiang_item` diganti daftar temuan yang tertaut ke `tiang_realisasi_id` + `item_id`.
- `db_temuan_inspeksi` perlu `item_id` (item checklist) supaya temuan terbuka bisa ditampilkan di item yang benar pada inspeksi berikutnya.
- Status "belum ditindaklanjuti" dibaca dari status tindak lanjut temuan yang sudah ada (TindakLanjut / WO), bukan kolom baru.

## Jawaban Ketua (2 Des 2026, lanjutan) — v5

Mockup: `docs/superpowers/specs/mockup/inspeksi-tiang-hp-satu-layar-v5.html`. Pengelompokan diperbarui di `kelompok-jenis-temuan.tsv`.

1. Skur GW/HGW tetap di **Tiang**. **Sarang Semut di Isolator, Sarang Burung di Jaringan, Layang - Layang** pindah ke kelompok baru **Lain-lain** (item checklist: "Benda Asing & Sarang"). Total 7 kelompok: Isolator 6, Andongan 3, Konduktor 4, ROW 4, Perlengkapan 7, Tiang 11, Lain-lain 3.
2. Item **Arrester** dan **Switching (LBS)** hanya tampil bila tiang mencatat peralatan itu di **Peralatan di Tiang** (data verifikasi). Saat petugas mengisi / mengubah data tiang, papan periksa mengikuti centang di form.
3. `1 Arrester Tidak Ada` dirapikan menjadi **`Arrester Tidak Ada`**. Nama ini juga dipakai di kode dan harus ikut diubah pada saat yang sama:
   - `backend/src/modules/07_Inspeksi/0703_InsJar.js` (tabel satuan awal, kunci nama);
   - `backend/src/modules/12_C4A/1207_C4A_Migrasi.js` `MIGRASI_C4A_KECUALI_BAWAAN_` + `tests/migrasiC4a.test.js`;
   - `web/test/rekapPenyulang.test.js`;
   - baris lama `db_temuan_inspeksi.jenis_temuan` (salinan nama). `0707_TindakLanjut.js` mencari satuan berdasarkan nama, jadi baris lama ikut diganti, atau pencarian satuan dipindah ke `jenis_temuan_id`.
   - Nama `Arrester Tidak Ada` juga ada di objek **Gardu**; pastikan pencarian nama selalu disertai `objek_inspeksi` (atau memakai id).
4. Isolator per fasa — **DISETUJUI Ketua (2 Des): satu jenis tanpa fasa** (mis. `Isolator Tumpu Miring`), fasa dari item. Andongan juga disatukan (`Andongan SUTM Kendur`). Bila master sudah berisi jenis per fasa (mis. `Isolator Tumpu Miring (Fasa Jalan/Tengah/Hutan)`), barisnya dinonaktifkan (`aktif` = TIDAK), tidak dihapus, supaya temuan lama tetap terbaca. Kunci "tidak boleh diinput lagi" menjadi **tiang + item + jenis**, sehingga jenis yang sama di fasa lain tetap boleh. Fasa temuan dibaca dari `item_id`.

## Temuan C4A memakai kosakata yang sama (2 Des 2026, lanjutan)

Mockup gabungan: `docs/superpowers/specs/mockup/inspeksi-tiang-tim-dan-c4a-hp.html` (kiri: alur tim = v5, kanan: alur C4A; bisa ditampilkan berdampingan atau salah satu).

Keputusan Ketua:
1. **Tiang opsional untuk C4A** (saat ini belum ada tiang terverifikasi). Bila ada tiang **terverifikasi dalam radius ≤ 70 m** dari GPS (antisipasi sinyal lemah), tiang itu dapat dipilih. Tiang data awal atau di luar radius tampil abu-abu dan tidak bisa dipilih.
2. Sebelum menginput temuan, **rincian + foto tiang terverifikasi ditampilkan** ("Benar tiang ini?"). Pegawai mencocokkan dengan tiang di depannya; bila bukan, **Bukan — ganti tiang** kembali ke daftar.
3. **Temuan terbuka di tiang itu tetap ditampilkan** sebagai referensi (🔒), sama seperti di Papan Periksa tim.

Alur C4A (melanjutkan rancangan 14 Nov): Buat Laporan (penyulang + section + titik awal) → Tambah Temuan: (1) tiang terdekat / lanjut tanpa tiang → (2) cek tiang → (3) bagian bermasalah (kotak item yang sama dengan Papan Periksa; Arrester/Switching hanya bila tiang memilikinya; tanpa tiang = semua bagian) → jenis temuan (dropdown per kelompok; jenis terbuka di tiang + bagian yang sama terkunci) → foto* → jumlah (hanya Isolator) → keterangan tambahan → **deskripsi UIW dibuat otomatis** (`Jenis · Fasa S (Tengah) · Tiang <nomor> · 2 Titik · keterangan`) → titik akhir → jarak jalan → kirim ke UIW.

Aturan tambahan (usulan pembangun, dapat dikoreksi):
- Tanpa tiang: pemeriksaan dobel memakai jarak — jenis yang sama masih terbuka dalam **10 m** → **peringatan**, tidak menolak.
- Temuan C4A bertiang menulis `tiang_id` + `item_id` di `db_temuan_inspeksi`, sehingga tampil terkunci di Papan Periksa tim (dan sebaliknya). Temuan tanpa tiang dapat ditautkan admin ke tiang setelah tiang terverifikasi.
- Kategori UIW (Komponen / Peralatan / Pohon) tetap dari kolom `uiw_*` jenis temuan; pemetaan di mockup hanya contoh.

## Revisi mockup gabungan (2 Des 2026, lanjutan)

Berkas: `docs/superpowers/specs/mockup/inspeksi-tiang-tim-dan-c4a-hp.html` (tim = v6, C4A = revisi 2).

1. C4A — daftar tiang terdekat **dikelompokkan per penyulang terdaftar** (sirkuit hasil verifikasi). Tiang dengan 2 penyulang muncul di kedua kelompok; penyulang laporan di paling atas. Tiang yang tidak bisa dipilih dikumpulkan di bawah ("Tidak bisa dipilih").
2. Jenis temuan yang **sudah diinput / masih terbuka dihilangkan dari dropdown** (tim dan C4A), bukan lagi ditampilkan abu-abu. Riwayatnya tetap terlihat di bagian riwayat / temuan belum ditindaklanjuti.
3. Tombol tim menjadi **"Tambah Temuan Lain"** (tanpa hitungan jenis).
4. Kartu indikator tim (gambar tiang) kini memuat **semua bagian**: isolator + top ties, **konduktor sebagai garis diagonal melewati isolator**, andongan (lendutan putus-putus), travers, arrester & LBS (bila ada), tiang, skur, akar merambat, pohon ROW, sarang. Semua bisa diketuk dan berwarna sesuai status.
5. Judul daftar temuan terbuka: **"Temuan Yang Belum Ditindaklanjuti (n temuan)"** (tim dan C4A).
6. C4A — tombol **"Ganti Tiang"** berwarna merah.
7. **Andongan SUTM Kendur = 1 jenis**; fasa dari item. Tiga jenis lama per fasa dinonaktifkan.
8. **ROW** (Pangkas, Rabas, Rabas / Tebang) dan **Akar Merambat** menjadi dua kelompok terpisah → total 8 kelompok.
9. **Hapus temuan** hanya untuk temuan yang diinput di pengisian / laporan yang sedang berjalan (C4A: di daftar temuan laporan dan di layar cek tiang, ditandai "laporan ini"). Temuan lama yang masih terbuka tidak punya tombol hapus.
10. Header C4A disamakan dengan header lain (judul kecil, judul, subjudul, garis emas, tombol Kembali); tab dan penanda langkah dipindah keluar dari header.
11. Kartu "Temuan bertiang ikut tampil di Papan Periksa tim" di layar selesai C4A dihapus.
12. C4A tanpa tiang: kolom **Koordinat temuan*** (Ambil GPS / Pilih di Peta), wajib diisi; dipakai untuk deskripsi UIW dan peringatan jenis sama ≤ 10 m.

## Revisi mockup gabungan ke-2 (2 Des 2026)

Berkas: `docs/superpowers/specs/mockup/inspeksi-tiang-tim-dan-c4a-hp.html` (tim = v7, C4A = revisi 3).

1. Tim — **daftar tiang dikelompokkan per penyulang** terdaftar (sirkuit verifikasi), sama seperti C4A. Tiang 2 penyulang muncul di keduanya; penyulang section paling atas; tiang belum terverifikasi masuk penyulang section.
2. **Kelompok penyulang bisa dibuka / ditutup** (ketuk judul; tim juga punya Buka semua / Tutup semua). Berlaku di tim dan C4A.
3. Indikator **ROW digambar sebagai pohon** (batang bercabang + tajuk), warna tajuk = status.
4. Chip "sumber: db_Checklist_Tiang" dihapus.
5. **Satuan jumlah isolator = Buah** (6 jenis Isolator di `kelompok-jenis-temuan.tsv`; kolom `satuan` db_Jenis_Temuan).
6. C4A — **daftar temuan yang akan disimpan** tampil di halaman isi temuan sebelum disimpan: tombol **＋ Tambahkan ke Daftar** (form dikosongkan, tiang tetap), tiap baris bisa **Hapus**, lalu **Simpan Temuan (n)** menyimpan semuanya sekaligus. Isian yang sedang diisi ikut masuk saat Simpan bila lengkap. Jenis yang sudah ada di daftar (tiang + bagian sama) hilang dari dropdown.

## Revisi mockup gabungan ke-3 + Tier 2 suhu (2 Des 2026)

Berkas: `docs/superpowers/specs/mockup/inspeksi-tiang-tim-dan-c4a-hp.html` (tim = v8, C4A = revisi 4). Contoh Tier 2: tombol "Tier 2: Pengukuran Suhu" atau centang "Inspeksi Tier 2".

1. **Kartu rincian tiang baru** (tim: Data Tiang terverifikasi; C4A: Cek Tiang): foto tiang besar + foto konstruksi, jarak dari GPS di atas foto, nomor tiang menonjol, 3 kotak fakta (Fisik / Ukuran / Sisi), chip peralatan berikon, satu baris per penyulang (posisi · konstruksi, section · segmen, tiang hulu). Usulan perubahan tampil di kotak yang sama (nilai baru biru, nilai lama dicoret).
2. **Kartu Laporan sebelumnya C4A** didesain ulang: ringkasan 7 hari (kms + temuan), kartu per laporan dengan blok tanggal, penyulang · section · jam, kms, chip Komponen / Peralatan / Pohon, jumlah bertiang, dan status kirim UIW.
3. **Dropdown per item**, bukan per kelompok saja, untuk kelompok yang itemnya tidak berfasa: Travers → Travers Bengkok/Miring; Top Ties → Top Ties Lepas; Arrester → Arrester Tidak Ada/Rusak; Kondisi Tiang → 6 jenis tiang; Skur / Guy Wire → 5 jenis skur. Master: kolom **`item_checklist`** (opsional) di `db_Jenis_Temuan`, kosong = berlaku untuk semua item kelompok itu.
4. Tombol hapus memakai **ikon tempat sampah** (dengan label aksesibilitas "Hapus").
5. **Suhu LBS >40° / >50° → kelompok Switching, Tier 2.** Joint Panas dan Suhu Schoen >50° juga **Tier 2**. Jenis Tier 2 **tidak muncul di dropdown checklist**; dibuat otomatis dari Pengukuran Suhu. Item Switching (LBS) keluar dari Papan Periksa Tier 1; LBS di gambar tiang diwarnai dari hasil ukur suhu. Master: kolom **`tier`** (Tier 1 / Tier 2) — sudah ada di `satuan-jenis-temuan.tsv`, kini juga di `kelompok-jenis-temuan.tsv`.

### 6. Sheet baru Tier 2: `insjar_tiang_suhu` (usulan)

> **Diganti:** ΔT tanpa ambient, komponen ISOLATOR/ARRESTER/SWITCHING/SAMBUNGAN/JOINT (v9–v11). Kolom final ada di "Struktur kolom per tab dengan huruf kolom".

Satu baris per **titik ukur** (bukan per tiang), di spreadsheet SiSi_InsJar, ditautkan ke `insjar_tiang` (tiang yang diinspeksi). Tampil di HP sebagai bagian **③ Pengukuran Suhu** pada layar tiang, hanya bila inspeksi **Tier 2** (thermovision).

| kelompok | kolom |
|---|---|
| kode & waktu | nomor, kode_suhu (`<kode_tiang_realisasi>-SUH.001`), tanggal, jam_ukur, tim, alat (opsional) |
| letak | penyulang, section, segmen, nomor_tiang, `lokasi` (`TIANG` / `GAWANG`), `gawang_dari`, `gawang_ke`, `jarak_dari_tiang_m` (untuk sambungan di tengah gawang) |
| titik | `komponen` (`SCHOEN` / `LBS` / `JOINT`, bisa ditambah dari master), `fasa` (R/S/T) |
| ukur | `suhu_c`, `suhu_ambient_c`, `selisih_c` (dihitung), `beban_a` (opsional) |
| hasil | `status` (`NORMAL` / `WASPADA` / `KRITIS`), `batas_c` (salinan batas yang dipakai), `jenis_temuan_id` (bila melewati batas), `temuan_id` (temuan otomatis) |
| foto | `foto_thermal_file_id`, `foto_thermal_link` (wajib bila melewati batas) |
| kunci | `tiang_realisasi_id`, `realisasi_id`, `tiang_id`, audit (dibuat_oleh, diubah_oleh, timestamp, timestamp_update, revision); id di kolom paling belakang |

Aturan (usulan, perlu keputusan):
- Titik di tiang dibuat otomatis: Schoen R/S/T selalu; Kontak LBS R/S/T bila tiang punya Switching (Peralatan di Tiang). Semua wajib diisi suhunya. Suhu ambient wajib.
- **Sambungan di tengah jaringan**: petugas menambah baris sendiri (gawang sebelum / sesudah tiang, fasa, jarak dari tiang, suhu). Gawang dicatat ke tiang yang sedang diperiksa (sesuai aturan temuan gawang → tiang awal gawang, 23 Nov).
- Batas: Schoen >50 °C → `Suhu Schoen >50°`; LBS >40 °C → `Suhu LBS >40°` (waspada), >50 °C → `Suhu LBS >50°` (kritis); Joint >50 °C → `Joint Panas` (**angka joint belum ditetapkan Ketua**). Batas sebaiknya disimpan di master (mis. tab `db_Batas_Suhu`: komponen, batas_c, status, jenis_temuan_id) supaya bisa diubah tanpa deploy.
- Melewati batas → 1 temuan otomatis di `db_temuan_inspeksi` (keterangan: suhu, ambient, Δ), aturan dobel sama (tiang + titik + jenis).

Perlu keputusan:
1. Batas suhu sambungan (joint) — 50 °C atau memakai selisih terhadap ambient / fasa lain (ΔT)?
2. Komponen Tier 2 lain yang perlu diukur per tiang (mis. klem, konektor percabangan, terminasi kabel, bushing trafo di tiang gardu)?
3. Inspeksi Tier 2 juga mengisi Papan Periksa (visual) atau hanya Pengukuran Suhu?
4. Nama tab `insjar_tiang_suhu` dan master batas `db_Batas_Suhu` — setuju?

## Jawaban Ketua Tier 2 + daftar tiang baru (2 Des 2026, mockup Tim v9)

Jawaban atas 4 pertanyaan di atas:
1. **Pakai ΔT.** Petugas hanya mengisi suhu per fasa pada peralatan yang bisa diukur. Tidak ada suhu ambient. ΔT = suhu fasa − suhu terendah fasa lain pada titik yang sama. Bila titik hanya punya 1 fasa (umumnya joint di gawang), acuannya suhu konduktor di dekat sambungan (wajib diisi).
2. **Tiap titik sambungan wajib diukur**, baik di tiang (jumper, konektor percabangan, schoen/terminal, klem) maupun joint di gawang. Bila tiang dan gawangnya tidak punya sambungan, petugas wajib mencentang "Tidak ada titik sambungan".
3. ~~Inspeksi Tier 2 tetap mengisi Papan Periksa.~~ Diganti di v14: Tier 2 hanya mengisi Inspeksi Tier 2 (suhu).
4. Nama `insjar_tiang_suhu` dan `db_Batas_Suhu` **disetujui**.

Peralatan yang diukur mengikuti data verifikasi tiang:

| Peralatan | Kapan muncul | Jenis temuan |
|---|---|---|
| Isolator | selalu | Suhu Isolator Tinggi |
| Arrester | bila tiang punya Arrester | Suhu Arrester Tinggi |
| Kontak LBS / Switching | bila tiang punya Switching | Suhu Switching Tinggi |
| Bushing trafo / FCO | bila tiang punya Gardu | Suhu Trafo/FCO Tinggi |

Titik sambungan diukur sebagai berikut:

| Titik | Isian | Jenis temuan |
|---|---|---|
| Sambungan di tiang | jenis, fasa yang ada, suhu per fasa | Suhu Sambungan Tinggi |
| Joint di gawang | gawang, jarak dari tiang, jenis, fasa, suhu, acuan bila 1 fasa | Joint Panas |

Batas ΔT berikut adalah usulan dan disimpan di `db_Batas_Suhu` supaya bisa diubah tanpa deploy. **Angkanya perlu dicocokkan dengan SOP thermovisi UP3.**

> **Diganti (v10):** Waspada juga menjadi temuan.

| ΔT | Status | Tindakan |
|---|---|---|
| ≤ 10 °C | Normal | – |
| 10–25 °C | Waspada | foto thermal wajib; dicatat untuk dipantau, tanpa temuan |
| > 25 °C | Kritis | foto thermal wajib + temuan otomatis |

Perubahan kolom `insjar_tiang_suhu` dibanding usulan sebelumnya:
- `komponen` kini berisi `ISOLATOR` / `ARRESTER` / `SWITCHING` / `TRAFO` / `SAMBUNGAN` / `JOINT`.
- Ditambah kolom `jenis_sambungan` dan `acuan_c` (suhu konduktor bila 1 fasa).
- `suhu_ambient_c` dihapus.
- `selisih_c` kini berarti ΔT antar fasa.
- `batas_c` diganti `batas_dt_c`.
- Satu baris tetap mewakili satu fasa pada satu titik.

Usulan perubahan nama jenis Tier 2 (lihat `kelompok-jenis-temuan.tsv`), supaya nama tidak memuat angka batas:
- `Suhu Schoen >50°` → `Suhu Sambungan Tinggi`.
- `Suhu LBS >40°` dan `Suhu LBS >50°` digabung → `Suhu Switching Tinggi`. Tingkatnya disimpan di `insjar_tiang_suhu.status`.
- Ditambah `Suhu Isolator Tinggi`, `Suhu Arrester Tinggi`, dan `Suhu Trafo/FCO Tinggi`.
- `Joint Panas` tetap.

Desain baru daftar tiang (Tim):
- **Kartu progres** di atas: cincin "x/7 diinspeksi", jumlah tiang dengan temuan, dan jumlah yang perlu verifikasi.
- **Kartu per penyulang** berisi bilah progres dan bisa dibuka/ditutup.
- Isinya berupa **jalur tiang** berurutan dengan garis putus-putus. Bulatan menunjukkan hasil inspeksi: ✓ hijau = baik, ! merah = ada temuan, nomor jalur = belum.
- Tiang pertama yang belum diinspeksi ditandai **Berikutnya** dengan sorotan emas.
- Tiap tiang menampilkan status verifikasi berikon, ikon peralatan, dan tanda "ada perubahan data" / "tertahan di HP" / "🔒 n terbuka".

Perlu keputusan:
1. Angka batas ΔT (10 / 25 °C): sesuaikan dengan SOP thermovisi UP3?
2. Status Waspada cukup dipantau tanpa temuan, atau tetap menjadi temuan?
3. Nama jenis Tier 2 di `db_Jenis_Temuan` diubah sesuai usulan di atas?

### Lanjutan (2 Des 2026, mockup Tim v10)

- **Gardu tidak diinspeksi oleh tim inspeksi jaringan**, jadi Bushing Trafo/FCO dihapus dari Pengukuran Suhu dan jenis `Suhu Trafo/FCO Tinggi` batal. Yang diukur hanya Isolator, Arrester dan Kontak LBS/Switching, ditambah semua titik sambungan.
- **Waspada tetap menjadi temuan.** Waspada dan Kritis sama-sama wajib foto thermal dan menghasilkan temuan otomatis. Tingkatnya ikut tercatat di keterangan temuan dan di `insjar_tiang_suhu.status`.
- **Nama jenis Tier 2 disetujui:**
  - `Suhu Sambungan Tinggi`
  - `Suhu Switching Tinggi`
  - `Suhu Isolator Tinggi`
  - `Suhu Arrester Tinggi`
  - `Joint Panas`
- **Sumber ΔT:**
  - Titik 3 fasa: ΔT = suhu fasa itu dikurangi suhu terendah dari fasa lain pada titik yang sama.
  - Titik 1 fasa: ΔT = suhu sambungan dikurangi suhu konduktor di dekatnya, yang diukur petugas sebagai acuan.
  - Petugas tidak mengisi suhu ambient.
- **Tampilan dibuat lebih renggang:**
  - kartu berbayang lembut;
  - garis aksen hijau di kartu penyulang;
  - bulatan bergradasi dan bulatan "Berikutnya" berdenyut, dan denyutnya mati bila HP memakai mode kurangi gerak;
  - kartu suhu bergaris kiri sesuai status;
  - ringkasan suhu dalam 3 kotak angka.
- Angka batas ΔT 10/25 °C sudah ditetapkan sesuai SOP (lihat bagian berikut).

## Struktur kolom Tier 1 dan Tier 2 (2 Des 2026, mockup Tim v11)

Keputusan yang sudah tetap:
- **Batas ΔT mengikuti SOP**: ≤10 °C Normal, 10–25 °C Waspada, >25 °C Kritis. Waspada dan Kritis sama-sama menjadi temuan.
- **Arrester diperiksa per fasa**: item `14` = Arrester Fasa R, `19` = Arrester Fasa S, `20` = Arrester Fasa T. Item `15` tetap kosong (bekas Suhu LBS). Jenis arrester memakai `item_checklist = 14,19,20`.
- Gardu tidak diinspeksi oleh tim inspeksi jaringan.

Aturan penulisan kolom:
- Pada tab baru, id diletakkan paling belakang, dengan audit tepat sebelum id.
- Pada tab yang sudah ada, kolom baru selalu ditambah di belakang tanpa memindah kolom lama.
- Audit = `dibuat_oleh, diubah_oleh, timestamp, timestamp_update, revision`.

### A. Master (SiSi_Master), dipakai Tier 1 dan Tier 2

**`db_Jenis_Temuan`** (sudah ada) ditambah 3 kolom di belakang:

| kolom baru | isi |
|---|---|
| `kelompok_checklist` | Isolator / Andongan / Konduktor / ROW / Akar Merambat / Perlengkapan / Switching / Tiang / Lain-lain |
| `item_checklist` | kosong = berlaku untuk semua item di kelompok itu; atau daftar item_id, mis. `09` (Travers), `14,19,20` (Arrester) |
| `tier` | `1` = muncul di dropdown Papan Periksa; `2` = dibuat otomatis dari Pengukuran Suhu |

**`db_Checklist_Tiang`** (baru): satu baris per item periksa.

| urutan | kolom | contoh / isi |
|---|---|---|
| 1 | `nomor` | 1 |
| 2 | `item_id` | `01` |
| 3 | `kelompok` | Isolator |
| 4 | `label` | Isolator Fasa R |
| 5 | `fasa` | R / S / T / kosong |
| 6 | `fasa_nama` | Jalan / Tengah / Hutan |
| 7 | `perlu_peralatan` | kosong; `Arrester` atau `Switching` = hanya muncul bila tiang punya peralatan itu (dari data verifikasi) |
| 8 | `urutan` | urutan tampil |
| 9 | `aktif` | YA / TIDAK |
| 10–14 | audit | |
| 15 | `checklist_id` | id baris |

Isi item: 01–03 Isolator R/S/T, 04–06 Andongan R/S/T, 07 ROW Antar Gawang, 08 Akar Merambat, 09 Travers, 10 Top Ties, 11–13 Konduktor R/S/T, 14/19/20 Arrester R/S/T, 16 Kondisi Tiang, 17 Skur / Guy Wire, 18 Benda Asing & Sarang.

**`db_Batas_Suhu`** (baru, khusus Tier 2): satu baris per komponen.

| urutan | kolom | isi |
|---|---|---|
| 1 | `nomor` | |
| 2 | `komponen` | ISOLATOR / ARRESTER / SWITCHING / SAMBUNGAN / JOINT |
| 3 | `nama_komponen` | Isolator, Arrester, Kontak LBS / Switching, Sambungan di tiang, Joint di gawang |
| 4 | `perlu_peralatan` | kosong / Arrester / Switching |
| 5 | `dt_waspada_c` | 10 |
| 6 | `dt_kritis_c` | 25 |
| 7 | `jenis_temuan_id` | Suhu Isolator Tinggi / Suhu Arrester Tinggi / Suhu Switching Tinggi / Suhu Sambungan Tinggi / Joint Panas |
| 8 | `aktif` | YA / TIDAK |
| 9–13 | audit | |
| 14 | `batas_id` | id baris |

### B. Tier 1: Papan Periksa (SiSi_InsJar)

**`insjar_tiang`** (baru): satu baris per tiang yang diinspeksi. Tabel ini dipakai Tier 1 dan Tier 2.

| kelompok | kolom |
|---|---|
| kode & waktu | `nomor`, `kode_header`, `kode_realisasi`, `kode_tiang_realisasi` (`<kodeRealisasi>-TTI.001`), `tanggal`, `jam`, `hari`, `ulp`, `tim` |
| letak | `penyulang`, `tier` (1 / 2), `section`, `segmen`, `nomor_tiang`, `urutan_jalur`, `urutan_inspeksi` |
| hasil | `hasil` (BAIK / PERLU_PERBAIKAN / TIDAK_DITEMUKAN), `ada_temuan` (YA / TIDAK), `jumlah_temuan`, `jumlah_item_baik`, `jumlah_item_temuan`, `jumlah_item_tidak_dicek`, `keterangan` |
| koordinat | `lat`, `lng`, `akurasi_m`, `sumber_koordinat` (GPS / PETA / ASET) |
| foto | `foto_tiang_file_id`, `foto_tiang_link`, `foto_kepala_file_id`, `foto_kepala_link` |
| verifikasi | `penghubung` (TRUE bila tiang belum terverifikasi), `status_verifikasi_tiang` (salinan saat inspeksi), `ada_perubahan_data` (YA bila petugas mengirim usulan ubah), `induk_tiang_id`, `induk_status` |
| jarak | `jarak_dari_sebelum_m`, `jarak_dari_sebelum_metode` (RUTE_JALAN / NOL) |
| Tier 2 (kosong pada Tier 1) | `jumlah_titik_suhu`, `jumlah_waspada`, `jumlah_kritis`, `beban_a`, `tanpa_sambungan` (YA bila dicentang "Tidak ada titik sambungan"), `alat_ukur` |
| audit | audit |
| id | `tiang_realisasi_id`, `tiang_id`, `realisasi_id`, `header_id`, `tim_id`, `section_id`, `segmen_id` |

**`insjar_tiang_item`** (baru): satu baris per item periksa per tiang. Item yang tidak berlaku (mis. Arrester di tiang tanpa arrester) tidak ditulis.

| kelompok | kolom |
|---|---|
| kode | `nomor`, `kode_tiang_realisasi`, `item_id`, `label`, `kelompok`, `fasa` |
| hasil | `status` (BAIK / ADA_TEMUAN / TIDAK_DICEK), `keterangan`, `jumlah_temuan_baru`, `jumlah_temuan_terbuka` (temuan lama yang masih terbuka saat diperiksa) |
| audit | audit |
| id | `item_realisasi_id`, `tiang_realisasi_id`, `tiang_id`, `realisasi_id` |

**`db_temuan_inspeksi`** (SiSi_Temuan, sudah ada) ditambah kolom di belakang:

| kolom baru | isi |
|---|---|
| `item_id` | item checklist asal temuan (Tier 1) |
| `jumlah` | default 1; diisi petugas bila jenis `pakai_jumlah = YA` (Isolator, satuan Buah; Sambungan Belitan, satuan Titik) (v19) |
| `tiang_id` | tiang master (kosong untuk C4A tanpa tiang) |
| `tiang_realisasi_id` | baris `insjar_tiang` asal temuan |
| `fasa` | R / S / T: Tier 1 dan C4A dari `db_Checklist_Tiang.fasa` item asal; Tier 2 = fasa yang melewati batas; kosong untuk item tanpa fasa (ROW, Akar, Travers, Top Ties, Tiang, Skur, Lain-lain) |
| `tingkat_suhu` | Tier 2: WASPADA / KRITIS (kosong pada Tier 1) |
| `suhu_id` | Tier 2: titik ukur asal temuan (`insjar_tiang_suhu`) |

Aturan Tier 1:
- Satu kartu temuan = satu baris temuan dengan 1 foto. Jenis diambil dari dropdown `db_Jenis_Temuan` (kelompok + item, tier 1).
- Temuan dobel dicegah dengan kunci `tiang_id + penyulang + item_id + jenis_temuan_id` selama temuan masih belum ditindaklanjuti. ROW, Akar Merambat dan Tiang (Kondisi Tiang, Skur / Guy Wire) memakai `tiang_id + item_id + jenis_temuan_id` tanpa penyulang (v19–v20).

### C. Tier 2: Pengukuran Suhu (SiSi_InsJar)

Inspeksi Tier 2 menulis `insjar_tiang` (baris dengan `tier = 2`), `insjar_tiang_suhu`, dan temuan otomatis di `db_temuan_inspeksi`. Tier 2 **tidak** mengisi Papan Periksa dan tidak menulis `insjar_tiang_item` (keputusan v14). Bila satu tiang perlu dua-duanya, tim menyimpan dua kali: Tier 1 lalu Tier 2.

**`insjar_tiang_suhu`** (baru): satu baris per fasa per titik ukur.

| kelompok | kolom |
|---|---|
| kode & waktu | `nomor`, `kode_suhu` (`<kode_tiang_realisasi>-SUH.001`), `kode_tiang_realisasi`, `tanggal`, `jam_ukur`, `tim` |
| letak | `penyulang`, `section`, `segmen`, `nomor_tiang`, `lokasi` (TIANG / GAWANG), `gawang_dari`, `gawang_ke`, `jarak_dari_tiang_m` (hanya GAWANG) |
| titik | `komponen` (ISOLATOR / ARRESTER / SWITCHING / SAMBUNGAN / JOINT), `jenis_sambungan` (Jumper / Konektor percabangan / Schoen / Klem / Joint / Konektor press / Lilitan; kosong untuk peralatan), `titik_ke` (urutan titik sambungan di tiang itu), `fasa` (R / S / T) |
| ukur | `suhu_c`, `acuan_c`, `sumber_acuan` (FASA_LAIN = suhu terendah fasa lain di titik yang sama; KONDUKTOR = suhu konduktor di dekat sambungan, untuk titik 1 fasa), `dt_c` (= `suhu_c − acuan_c`) |
| hasil | `status` (NORMAL / WASPADA / KRITIS), `dt_waspada_c`, `dt_kritis_c` (salinan batas saat diukur), `jenis_temuan_id` (bila WASPADA / KRITIS) |
| foto | `foto_thermal_file_id`, `foto_thermal_link` (wajib bila WASPADA / KRITIS; satu foto per titik, sama untuk semua fasa di titik itu) |
| audit | audit |
| id | `suhu_id`, `tiang_realisasi_id`, `tiang_id`, `realisasi_id`, `temuan_id`, `batas_id` |

Aturan Tier 2:
- Isolator selalu diukur. Arrester dan Switching diukur bila petugas menyalakan tombolnya (v15), dan tercatat di `arrester_diukur` / `switching_diukur`.
- Semua titik sambungan wajib diukur. Bila tidak ada sambungan, `insjar_tiang.tanpa_sambungan = YA`.
- **1 temuan per fasa** yang WASPADA atau KRITIS (disetujui 2 Des 2026). Temuan memakai jenis dari `db_Batas_Suhu`, mengisi `fasa` dan `tingkat_suhu` fasa itu. `temuan_id` ditulis di baris `insjar_tiang_suhu` fasa yang sama. Foto thermal titik dipakai bersama.
- Kunci dobel Tier 2: lihat aturan v19 (peralatan ditautkan otomatis; sambungan dan joint dikonfirmasi petugas).
- Contoh: jumper fasa R 38, S 66, T 41 °C menjadi 3 baris. Fasa S: acuan 38, ΔT +28, KRITIS, sehingga dibuat 1 temuan Suhu Sambungan Tinggi dengan `fasa = S`.

### Lanjutan (2 Des 2026, mockup v12)

- **Kolom `fasa` disetujui** di `db_temuan_inspeksi`, dan temuan Tier 2 dibuat per fasa (lihat tabel di atas).
- **Arrester di Perlengkapan**:
  - Kotak Papan Periksa sekarang menampilkan "R/S/T · Arrester". Sebelumnya tertulis "undefined".
  - Arrester opsional: hanya muncul bila tiang punya Arrester di data verifikasi.
  - Bila di lapangan ternyata tidak ada, petugas memilih jenis `Arrester Tidak Ada`.
- **Header atas mockup** memakai pola header utama: gradasi hijau, garis emas di bawah, dan teks kecil emas di atas judul.
- **Mockup gabungan** kini berisi 3 alur lengkap: Tier 1, Tier 2, dan C4A.
  - Bisa ditampilkan bersama atau satu per satu.
  - Tier 1 dan Tier 2 memakai berkas tim yang sama dengan mode tier tetap.
- **Arrester / Sejenisnya (mockup v13)** sekarang tampil sebagai sub-bagian sendiri di dalam kartu Perlengkapan, dipisah garis putus-putus.
  - Isinya satu baris 3 kotak R/S/T (Jalan/Tengah/Hutan), seperti Isolator, dengan chip "opsional".
  - Travers dan Top Ties tetap di atasnya.
  - Di `db_Checklist_Tiang` diusulkan kolom baru `sub_kelompok` (isi `Arrester / Sejenisnya` untuk item 14/19/20, kosong untuk item lain). Kolom ini mengatur pengelompokan tampilan di dalam satu kelompok.

## Revisi mockup v14: Tier dipilih per tiang, peta, tiang 2 penyulang (2 Des 2026)

1. **Judul bagian layar tiang:**
   - ② "Papan Periksa" diganti **Inspeksi Tier 1**.
   - "Pengukuran Suhu" diganti **Inspeksi Tier 2**.
   - Bagian ① Data Tiang dan ② Inspeksi bisa dibuka/ditutup lewat judulnya. Bila simpan ditolak, bagian yang salah terbuka sendiri.
2. **Tier dipilih saat kartu tiang diketuk.** Muncul lembar pilihan Inspeksi Tier 1 (visual) atau Inspeksi Tier 2 (thermovision).
   - Tier 1 menampilkan Data Tiang dan Inspeksi Tier 1 (Papan Periksa).
   - Tier 2 menampilkan Data Tiang dan Inspeksi Tier 2 (suhu per fasa).
   - **Perubahan dari keputusan sebelumnya:** Tier 2 tidak lagi mengisi Papan Periksa. Bila satu tiang perlu dua-duanya, tim menyimpan dua kali (Tier 1 lalu Tier 2).
   - Akibat ke data: `insjar_tiang.tier` diisi per baris tiang. Satu tiang bisa punya baris Tier 1 dan baris Tier 2. Tier 1 menulis `insjar_tiang_item`, Tier 2 menulis `insjar_tiang_suhu`.
3. **Daftar tiang punya 2 tab** di bawah tombol Buka/Tutup semua:
   - **Per Penyulang**: tampilan yang sudah ada.
   - **Peta**: hanya tiang **terverifikasi**, karena hanya tiang ini yang punya koordinat resmi. Tiang belum terverifikasi tidak ditampilkan, dan jumlahnya disebut di bawah peta.
   - Pin peta diberi warna menurut hasil inspeksi: hijau baik, merah temuan, putih belum. Posisi petugas ikut ditampilkan, lengkap dengan skala 100 m.
   - Pin yang diketuk membuka kartu tiang berisi jarak dari petugas, peralatan, dan satu tombol per penyulang menuju pilihan Tier.
4. **Halaman Tersimpan didesain ulang:**
   - kartu hijau dengan centang beranimasi dan garis emas;
   - 3 angka besar: Tier 1 Baik / Item temuan / Tidak dicek, atau Tier 2 Titik ukur / Waspada / Kritis;
   - kartu temuan bergaris merah dengan chip Fasa;
   - daftar "Tersimpan ke" (Data Tiang, insjar_tiang + item/suhu, db_temuan_inspeksi);
   - tombol "Lanjut: tiang · penyulang berikutnya".
5. **Header kartu disamakan dengan header utama:** gradasi hijau, garis emas di bawah, dan teks kecil putih pudar di atas judul. Ini berlaku untuk header mockup, header kolom di berkas gabungan, dan header halaman.
6. **Tiang 2 penyulang:** di layar tiang ada kartu **Penyulang yang diinspeksi** dengan pilihan tunggal dan status masing-masing penyulang.
   - Pilihan awalnya penyulang dari kelompok tempat tiang diketuk.
   - Hasil dan temuan dicatat ke penyulang yang dipilih. Penyulang lain diinspeksi terpisah dengan simpan lagi.
   - Akibat ke data: `insjar_tiang.penyulang` (beserta section/segmen) adalah penyulang yang dipilih, jadi tiang 2 penyulang bisa punya 2 baris pada hari yang sama. `db_temuan_inspeksi.penyulang` ikut penyulang yang dipilih.
   - Status di daftar dan progres dihitung per penyulang: tiang 2 penyulang dihitung 2.

Berkas gabungan kini berisi **2 mockup**: Tim Inspeksi (Tier 1 & 2 dipilih per tiang) dan C4A.

## Revisi mockup v15 (2 Des 2026)

- **Lembar pilih Tier**:
  - Keterangan Tier 1 diganti "Inspeksi Secara Visual".
  - Keterangan Tier 2 diganti "Inspeksi Secara ThermoVision".
  - Chip di judul ② Tier 2 diganti "Thermovision (ΔT)".
- **Data Tiang hanya bisa diubah di Tier 1.**
  - Di Tier 2, Data Tiang hanya dibaca dan tombol Ubah Data Tiang tidak tampil.
  - Bila tiang belum terverifikasi, Tier 2 terkunci dengan pesan "Data Tiang hanya di Inspeksi Tier 1".
- **Teks di Inspeksi Tier 2 diringkas:**
  - Keterangan "→ temuan otomatis…", baris batas ΔT, dan keterangan "Cukup isi suhu tiap fasa…" dihapus.
  - Aturannya tetap berlaku di sistem.
  - Label jarak diganti "Jarak dari Tiang ke Titik Sambungan".
- **Arrester dan Switching di Tier 2 memakai tombol aktifkan (on/off).**
  - Kartu suhunya baru muncul setelah tombol dinyalakan.
  - Bawaannya mati. Keterangan "tercatat di data tiang" muncul bila data verifikasi memuat peralatan itu.
  - Isolator selalu tampil.
  - Usulan kolom baru di `insjar_tiang`: `arrester_diukur` dan `switching_diukur` (YA / TIDAK).
- **Header kartu bagian** (① Data Tiang, ② Inspeksi) dan **header kartu penyulang** di daftar kini memakai pola header utama: gradasi hijau, garis emas di bawah, nomor bulat emas, dan panah emas.
- **Warna pembeda per kategori**, sama di Tier 1 (kartu kelompok) dan C4A (pemilih bagian):

  | Kategori | Warna |
  |---|---|
  | Isolator | biru |
  | Andongan | tosca |
  | Konduktor | jingga |
  | ROW | hijau |
  | Akar Merambat | cokelat |
  | Perlengkapan | ungu |
  | Tiang | abu |
  | Lain-lain | merah muda |

  Di Tier 1 warna tampil sebagai garis atas, latar tipis, dan ikon berwarna. Di C4A warna tampil sebagai garis kiri.
- **C4A, perbaikan:** kotak Arrester R/S/T sebelumnya tertulis "undefined" dan kini tertulis "Arrester".

### Master baru `db_Jenis_Sambungan` (SiSi_Master)

Isinya jenis sambungan di tiang dan joint di gawang, supaya pilihan di HP bisa ditambah tanpa deploy.

| urutan | kolom | isi |
|---|---|---|
| 1 | `nomor` | |
| 2 | `lokasi` | TIANG / GAWANG |
| 3 | `nama` | Jumper, Konektor percabangan, Schoen / terminal, Klem (TIANG); Joint / sleeve, Konektor press, Lilitan (GAWANG) |
| 4 | `urutan` | urutan tampil |
| 5 | `aktif` | YA / TIDAK |
| 6–10 | audit | |
| 11 | `jenis_sambungan_id` | id baris |

Akibat ke `insjar_tiang_suhu`:
- `jenis_sambungan` tetap berisi salinan nama.
- Ditambah `jenis_sambungan_id` di bagian id.

## Revisi mockup v16 (2 Des 2026)

- **Jenis temuan baru `Sambungan Belitan`**: satuan Titik, kelompok Konduktor, tier 1, berlaku untuk semua item Konduktor R/S/T. Fasanya terisi dari item, misalnya Konduktor Fasa S → `fasa = S`.
  - Jenis ini muncul di dropdown Konduktor, baik di Tier 1 maupun di C4A.
  - Urutan jenis di mockup C4A disamakan dengan Tim, termasuk 2 jenis Tier 2, supaya `jenis_temuan_id` sama.
- **Top nav mengikuti contoh design aplikasi (Operasi · ULP Toboali • ADMIN).**
  - Bentuknya bilah hijau tua rata dengan pola gelombang garis emas.
  - Isinya judul tebal, subjudul kecil, chip keterangan emas, ikon lonceng dengan badge emas, dan tombol muat ulang. Tombol kembali berupa ikon ‹ di kiri.
  - Pola yang sama dipakai di header kartu bagian, header kartu penyulang, header mockup, dan halaman gabungan.
- **Halaman Tersimpan**:
  - kartu putih bergaris krem dengan pita atas berpola gelombang emas;
  - ikon centang besar di tengah: hijau bila baik, emas bila ada temuan;
  - chip status, kotak angka berikon, dan kartu temuan bergaris krem.

## Revisi mockup v17 (2 Des 2026)

- **Teks dihapus:**
  - chip "sumber: Verifikasi Tiang" di judul Data Tiang;
  - keterangan di bawah banner temuan lama (judul banner tetap);
  - keterangan kunci Tier 1 "Isi data di atas…";
  - keterangan "Tiang ini dilewati 2 penyulang…";
  - banner "Data tiang belum terverifikasi" di lembar pilih Tier.
- **Chip Tier 1** ditulis "Visual".
- **Peralatan dicatat per penyulang, bukan per tiang.**
  - Pilihan "Peralatan di Tiang" pindah ke kartu tiap penyulang, di form isi/ubah dan di kartu rincian tiang.
  - Kartu penyulang bisa dibuka/ditutup. Dalam keadaan tertutup, kartu tetap menampilkan nama penyulang dan jumlah peralatannya.
  - Item opsional Tier 1 (Arrester) dan tanda "tercatat di data tiang" di Tier 2 mengikuti peralatan penyulang yang dipilih.
  - Daftar tiang dan kartu pin peta menampilkan peralatan per penyulang.
  - Catatan perubahan dan layar konflik membandingkan "Penyulang & Peralatan".
  - **Akibat ke data (perlu konfirmasi):** kolom `peralatan` di data tiang pindah ke data per penyulang (sirkuit) tiang.
- **Penyulang yang diinspeksi** (tiang dengan 2 penyulang ke atas):
  - Awalnya tidak ada penyulang yang terpilih, walaupun tiang dibuka dari kelompok penyulang tertentu.
  - Kartu Inspeksi Tier 1/2 baru muncul setelah penyulang dipilih.
  - Sebelum memilih: subjudul header berbunyi "Pilih penyulang yang diinspeksi", kartu pemilih bergaris merah, dan tombol simpan pudar. Bila simpan ditekan, muncul peringatan dan layar menggulir ke pemilih.
  - Tiang dengan 1 penyulang langsung memakai penyulang itu.

## Struktur kolom per tab dengan huruf kolom (2 Des 2026, diperbarui v23)

Setiap tab punya kolom **A = `nomor`**, berisi nomor urut biasa (1, 2, 3, …) dan bukan kode.
Tab yang sudah ada (`db_Jenis_Temuan`, `db_temuan_inspeksi`) sudah memakai `nomor` di kolom A, jadi kolom barunya tetap ditambah di belakang.
**Penyimpanan (v21):** data utama di **MySQL Hostinger**, dengan nama tabel mengikuti pola `ins_*` migrasi 25 Nov (mis. `ins_tiang`, `ins_tiang_item`, `ins_tiang_suhu`). Apps Script menulis salinannya ke tab Sheet di bawah tiap **30 menit** lewat trigger. Urutan kolom Sheet di bawah = urutan kolom salinan.
Tabel di bawah menggantikan daftar kolom per kelompok di bagian "Struktur kolom Tier 1 dan Tier 2".

### Tab yang sudah ada: kolom baru ditambah di belakang

| tab | kolom baru | isi |
|---|---|---|
| `db_Jenis_Temuan` (SiSi_Master) | `kelompok_checklist` | kelompok Papan Periksa |
| | `item_checklist` | kosong = semua item kelompok; atau daftar item_id, mis. `14,19,20` |
| | `tier` | 1 = dropdown Papan Periksa / C4A; 2 = otomatis dari Inspeksi Tier 2 |
| | `pakai_jumlah` | YA = petugas mengisi jumlah (6 jenis Isolator, satuan Buah; Sambungan Belitan, satuan Titik); TIDAK = dicatat 1 |
| `db_temuan_inspeksi` (SiSi_Temuan) | `item_id` | item checklist asal |
| | `jumlah` | isian petugas bila jenis `pakai_jumlah = YA`, selain itu 1 |
| | `tiang_id` | kosong untuk C4A tanpa tiang |
| | `tiang_realisasi_id` | baris `insjar_tiang` asal |
| | `fasa` | R / S / T / kosong |
| | `tingkat_suhu` | Tier 2: WASPADA / KRITIS |
| | `suhu_id` | Tier 2: baris `insjar_tiang_suhu` asal |
| `insjar_realisasi` (laporan harian per penyulang **per Tier**, v22) | `tier` | 1 / 2; satu laporan per tanggal + tim + penyulang + tier |
| | `km_awal` | diisi petugas saat menekan **Kirim Laporan Tier n** |
| | `km_akhir` | diisi bersama km awal, harus lebih besar; terisi = laporan Tier itu ditutup. Panjang realisasi = `km_akhir − km_awal` |
| | `kendala` | opsional |
| | `ditutup_pada` | waktu laporan dikirim; sesudahnya inspeksi Tier itu untuk penyulang itu hari itu terkunci (Tier lain tetap terbuka) |
| `tiang_tiang` (MySQL tiang) | `perlu_cek_lapangan` | YA bila petugas mencatat tiang tidak ditemukan; admin memverifikasi |
| `tiang_sirkuit` (MySQL tiang) | `peralatan_sirkuit`, `peralatan_keterangan` | peralatan per penyulang: Arrester, Gardu, Switching, Lainnya |
| `db_jenis_peralatan` (master peralatan) | `tingkat` | TIANG (GSW, IGSW → `tiang_tiang.peralatan_tiang`) / PENYULANG (Arrester, Gardu, Switching, Lainnya) |

### `db_Checklist_Tiang` (SiSi_Master): satu baris per item periksa (Tier 1)

| kolom | nama | isi |
|---|---|---|
| A | `nomor` | nomor urut biasa 1, 2, 3, … (bukan kode) |
| B | `item_id` | `01` … `20` |
| C | `kelompok` | Isolator / Andongan / Konduktor / ROW / Akar Merambat / Perlengkapan / Tiang / Lain-lain |
| D | `sub_kelompok` | mis. Arrester / Sejenisnya (usulan, perlu konfirmasi) |
| E | `label` | mis. Isolator Fasa R |
| F | `fasa` | R / S / T / kosong |
| G | `fasa_nama` | Jalan / Tengah / Hutan |
| H | `perlu_peralatan` | kosong / Arrester / Switching: item tampil hanya bila penyulang yang diinspeksi punya peralatan itu |
| I | `tier` | 1 = kotak Papan Periksa; 2 = hanya penanda item temuan Tier 2 (Switching Fasa R/S/T = 15/21/22) |
| J | `dipakai_bersama` | YA = ROW, Akar Merambat, Tiang: kunci temuan tanpa penyulang |
| K | `urutan` | urutan tampil |
| L | `aktif` | YA / TIDAK |
| M | `dibuat_oleh` | audit |
| N | `diubah_oleh` | audit |
| O | `timestamp` | audit |
| P | `timestamp_update` | audit |
| Q | `revision` | audit |
| R | `checklist_id` | id baris |

### `db_Batas_Suhu` (SiSi_Master): satu baris per komponen (Tier 2)

| kolom | nama | isi |
|---|---|---|
| A | `nomor` | nomor urut biasa 1, 2, 3, … (bukan kode) |
| B | `komponen` | ISOLATOR / ARRESTER / SWITCHING / SAMBUNGAN / JOINT |
| C | `nama_komponen` | nama tampil |
| D | `perlu_peralatan` | kosong / Arrester / Switching |
| E | `dt_waspada_c` | 10 |
| F | `dt_kritis_c` | 25 |
| G | `jenis_temuan_id` | jenis temuan otomatis |
| H | `aktif` | YA / TIDAK |
| I | `dibuat_oleh` | audit |
| J | `diubah_oleh` | audit |
| K | `timestamp` | audit |
| L | `timestamp_update` | audit |
| M | `revision` | audit |
| N | `batas_id` | id baris |

### `db_Jenis_Sambungan` (SiSi_Master): satu baris per jenis sambungan

| kolom | nama | isi |
|---|---|---|
| A | `nomor` | nomor urut biasa 1, 2, 3, … (bukan kode) |
| B | `lokasi` | TIANG / GAWANG |
| C | `nama` | Jumper, Konektor percabangan, Schoen / terminal, Klem / Joint / sleeve, Konektor press, Lilitan |
| D | `urutan` | urutan tampil |
| E | `aktif` | YA / TIDAK |
| F | `dibuat_oleh` | audit |
| G | `diubah_oleh` | audit |
| H | `timestamp` | audit |
| I | `timestamp_update` | audit |
| J | `revision` | audit |
| K | `jenis_sambungan_id` | id baris |

### `insjar_tiang` (SiSi_InsJar): satu baris per tiang + penyulang + tier

| kolom | nama | isi |
|---|---|---|
| A | `nomor` | nomor urut biasa 1, 2, 3, … (bukan kode) |
| B | `kode_header` |  |
| C | `kode_realisasi` |  |
| D | `kode_tiang_realisasi` | `<kodeRealisasi>-TTI.001` |
| E | `tanggal` |  |
| F | `jam` |  |
| G | `hari` |  |
| H | `ulp` |  |
| I | `tim` |  |
| J | `penyulang` | penyulang yang dipilih |
| K | `tier` | 1 / 2 |
| L | `section` |  |
| M | `segmen` |  |
| N | `nomor_tiang` |  |
| O | `urutan_jalur` |  |
| P | `urutan_inspeksi` |  |
| Q | `hasil` | BAIK / PERLU_PERBAIKAN / TIDAK_DITEMUKAN |
| R | `ada_temuan` | YA / TIDAK |
| S | `jumlah_temuan` |  |
| T | `jumlah_item_baik` | Tier 1 |
| U | `jumlah_item_temuan` | Tier 1 |
| V | `jumlah_item_tidak_dicek` | Tier 1 |
| W | `keterangan` |  |
| X | `alasan_tidak_ditemukan` | wajib bila hasil = TIDAK_DITEMUKAN |
| Y | `lat` |  |
| Z | `lng` |  |
| AA | `akurasi_m` |  |
| AB | `sumber_koordinat` | GPS / PETA / ASET |
| AC | `foto_tiang_file_id` |  |
| AD | `foto_tiang_link` |  |
| AE | `foto_kepala_file_id` |  |
| AF | `foto_kepala_link` |  |
| AG | `penghubung` | TRUE bila tiang belum terverifikasi (menunggu ditautkan ke tiang master) |
| AH | `status_verifikasi_tiang` | salinan saat inspeksi |
| AI | `ada_perubahan_data` | YA / TIDAK |
| AJ | `induk_tiang_id` |  |
| AK | `induk_status` |  |
| AL | `jumlah_titik_suhu` | Tier 2 |
| AM | `jumlah_waspada` | Tier 2 |
| AN | `jumlah_kritis` | Tier 2 |
| AO | `beban_a` | Tier 2 |
| AP | `tanpa_sambungan` | Tier 2: YA / TIDAK |
| AQ | `alat_ukur` | Tier 2 |
| AR | `arrester_diukur` | Tier 2: YA / TIDAK (usulan) |
| AS | `switching_diukur` | Tier 2: YA / TIDAK (usulan) |
| AT | `dibuat_oleh` | audit |
| AU | `diubah_oleh` | audit |
| AV | `timestamp` | audit |
| AW | `timestamp_update` | audit |
| AX | `revision` | audit |
| AY | `tiang_realisasi_id` | id baris |
| AZ | `tiang_id` |  |
| BA | `realisasi_id` |  |
| BB | `header_id` |  |
| BC | `tim_id` |  |
| BD | `section_id` |  |
| BE | `segmen_id` |  |

### `insjar_tiang_item` (SiSi_InsJar): satu baris per item periksa per tiang (Tier 1)

| kolom | nama | isi |
|---|---|---|
| A | `nomor` | nomor urut biasa 1, 2, 3, … (bukan kode) |
| B | `kode_tiang_realisasi` |  |
| C | `item_id` |  |
| D | `label` |  |
| E | `kelompok` |  |
| F | `fasa` | R / S / T / kosong |
| G | `status` | BAIK / ADA_TEMUAN / TIDAK_DICEK |
| H | `keterangan` |  |
| I | `jumlah_temuan_baru` |  |
| J | `jumlah_temuan_terbuka` |  |
| K | `dibuat_oleh` | audit |
| L | `diubah_oleh` | audit |
| M | `timestamp` | audit |
| N | `timestamp_update` | audit |
| O | `revision` | audit |
| P | `item_realisasi_id` | id baris |
| Q | `tiang_realisasi_id` |  |
| R | `tiang_id` |  |
| S | `realisasi_id` |  |

### `insjar_tiang_suhu` (SiSi_InsJar): satu baris per fasa per titik ukur (Tier 2)

| kolom | nama | isi |
|---|---|---|
| A | `nomor` | nomor urut biasa 1, 2, 3, … (bukan kode) |
| B | `kode_suhu` | `<kode_tiang_realisasi>-SUH.001` |
| C | `kode_tiang_realisasi` |  |
| D | `tanggal` |  |
| E | `jam_ukur` |  |
| F | `tim` |  |
| G | `penyulang` |  |
| H | `section` |  |
| I | `segmen` |  |
| J | `nomor_tiang` |  |
| K | `lokasi` | TIANG / GAWANG |
| L | `gawang_dari` |  |
| M | `gawang_ke` |  |
| N | `jarak_dari_tiang_m` | hanya GAWANG |
| O | `komponen` | ISOLATOR / ARRESTER / SWITCHING / SAMBUNGAN / JOINT |
| P | `jenis_sambungan` | salinan nama dari db_Jenis_Sambungan |
| Q | `titik_ke` |  |
| R | `fasa` | R / S / T |
| S | `suhu_c` |  |
| T | `acuan_c` |  |
| U | `sumber_acuan` | FASA_LAIN / KONDUKTOR |
| V | `dt_c` | suhu_c − acuan_c |
| W | `status` | NORMAL / WASPADA / KRITIS |
| X | `dt_waspada_c` | salinan batas |
| Y | `dt_kritis_c` | salinan batas |
| Z | `jenis_temuan_id` | bila WASPADA / KRITIS |
| AA | `foto_thermal_file_id` |  |
| AB | `foto_thermal_link` |  |
| AC | `sumber_temuan` | BARU = temuan dibuat dari baris ini; LAMA = ditautkan ke temuan terbuka di titik yang sama; kosong bila NORMAL |
| AD | `dibuat_oleh` | audit |
| AE | `diubah_oleh` | audit |
| AF | `timestamp` | audit |
| AG | `timestamp_update` | audit |
| AH | `revision` | audit |
| AI | `suhu_id` | id baris |
| AJ | `tiang_realisasi_id` |  |
| AK | `tiang_id` |  |
| AL | `realisasi_id` |  |
| AM | `temuan_id` |  |
| AN | `batas_id` |  |
| AO | `jenis_sambungan_id` |  |

## Revisi mockup v18 (2 Des 2026)

- **Pemilih penyulang di tiang belum terverifikasi (dan saat Ubah Data Tiang)** kini mengikuti isian Penyulang di form Data Tiang.
  - Kartu "Penyulang yang diinspeksi" selalu tampil selama form diisi atau diubah.
  - Pilihannya diperbarui setiap kali Penyulang 1/2/3 diisi atau diganti.
  - Bila hanya ada 1 penyulang, penyulang itu langsung terpilih.
  - Bila penyulang yang dipilih diganti di form, pilihan dikosongkan dan kartu inspeksi disembunyikan lagi sampai dipilih ulang.
  - Bila belum ada penyulang yang diisi, kartu menampilkan "Isi Penyulang di Data Tiang dulu."
  - Tiang terverifikasi tetap seperti v17: pemilih hanya muncul bila tiang punya 2 penyulang atau lebih.
- Subjudul header tidak lagi menampilkan section contoh bila section penyulang itu belum diisi.

## Aturan berlaku v19 (jawaban Master Guswan, 2 Des 2026)

Mockup: Tim v19, C4A revisi 11.

1. **Temuan dicatat per penyulang.**
   - Tiang 2 penyulang punya komponen terpisah per penyulang (isolator, konduktor, arrester, dan seterusnya). Jenis yang sama di item yang sama boleh diinput sekali untuk tiap penyulang.
   - Kunci: `tiang_id + penyulang + item_id + jenis_temuan_id`, selama temuan masih terbuka.
   - **Kecuali ROW, Akar Merambat, dan Tiang** (Kondisi Tiang, Skur / Guy Wire; v20): dipakai bersama semua penyulang karena tiangnya hanya satu fisik. Jenis yang sama hanya bisa diinput sekali per tiang. Kuncinya `tiang_id + item_id + jenis_temuan_id`, dan temuan terbukanya tampil di semua penyulang.
   - Temuan lama yang tampil terkunci di Papan Periksa dan di C4A disaring dengan aturan yang sama: penyulang yang dipilih / penyulang laporan, ditambah ketiga kelompok bersama.
2. **Kunci temuan Tier 2** (selama temuan masih terbuka, per tiang + penyulang):
   - **Peralatan** (Isolator, Arrester, Switching): `komponen + fasa + jenis`. Bila masih ada temuan terbuka, tidak dibuat temuan baru. Baris `insjar_tiang_suhu` diisi `temuan_id` temuan lama dengan `sumber_temuan = LAMA`, dan HP menampilkan "🔒 … masih terbuka".
   - **Sambungan di tiang dan joint di gawang** tidak dikunci otomatis, karena satu fasa bisa punya lebih dari satu titik.
     - Bila ada temuan terbuka dengan `lokasi + jenis_sambungan + fasa` yang sama (joint: ditambah gawang), HP bertanya **"Titik ini sama?"**.
     - **Sama · tautkan**: tidak dibuat temuan baru (`sumber_temuan = LAMA`).
     - **Titik lain · temuan baru**: dibuat temuan baru (`sumber_temuan = BARU`).
     - Pertanyaan ini wajib dijawab sebelum simpan.
3. **Joint di gawang boleh lebih dari 1 titik dalam fasa yang sama.** Tiap titik menjadi kartu sendiri: gawang, jarak dari tiang, jenis, fasa, dan suhu.
4. **Realisasi dipisah dari inspeksi tiang.**
   - Di laporan realisasi, petugas hanya mengisi **km** dan **kendala** (bila ada).
   - `insjar_tiang` tidak lagi dipakai untuk menghitung panjang. Kolom `jarak_dari_sebelum_m` dan `jarak_dari_sebelum_metode` dihapus dari rancangan.
   - "Selesaikan Pekerjaan" tidak lagi menghitung panjang dari baris tiang.
   - Bila satu tiang punya beberapa baris `insjar_tiang` (Tier 1 + Tier 2, atau per penyulang), jumlah tiang diinspeksi dihitung dari tiang unik per realisasi.
5. **Satu realisasi per penyulang.**
   - Tiang 2 penyulang yang diinspeksi untuk kedua penyulangnya menghasilkan 2 realisasi, masing-masing dengan section penyulangnya.
   - Baris `insjar_tiang` ditautkan ke realisasi penyulang yang dipilih.
   - Bila realisasi penyulang itu belum ada pada hari dan tim yang sama, server membuatnya saat simpan pertama. Petugas lalu mengisi km dan kendalanya.
   - Halaman Tersimpan menampilkan baris "Realisasi Penyulang …".
6. **Jumlah Sambungan Belitan dalam Titik.**
   - Petugas mengisi jumlah (− / +) untuk jenis Sambungan Belitan, sama seperti Isolator.
   - Diatur dari master: `db_Jenis_Temuan.pakai_jumlah = YA` untuk 6 jenis Isolator (satuan Buah) dan Sambungan Belitan (satuan Titik). Isinya sudah ada di `kelompok-jenis-temuan.tsv`.
   - Berlaku di Tim Tier 1 dan C4A.
7. **Peralatan melekat pada masing-masing penyulang, bukan tiang** (v17, **disetujui** 2 Des 2026):
   - Sekarang peralatan disimpan per tiang (`tiang_tiang.peralatan_tiang`, id dipisah `|`). Penyulang ada di `tiang_sirkuit` (satu baris per penyulang).
   - Usulan: kolom `peralatan_sirkuit` dan `peralatan_keterangan` ditambah di `tiang_sirkuit`.
   - Data lama:
     - tiang 1 penyulang: disalin ke sirkuitnya;
     - tiang 2 penyulang: disalin ke semua sirkuit dan ditandai perlu dicek saat verifikasi berikutnya.
   - C4A memakai peralatan penyulang laporan.
8. **Inspeksi Tier 2 menurut status tiang:**

   | Status tiang | Tier 2 | Keterangan |
   |---|---|---|
   | TERVERIFIKASI | boleh | Data Tiang dibaca saja. |
   | TERVERIFIKASI dengan perubahan menunggu admin | boleh | Memakai data terverifikasi yang berlaku; usulan belum dipakai. |
   | DATA_AWAL (menunggu verifikasi) | boleh | Data Tiang dibaca saja dari data awal; `penghubung = TRUE`. |
   | BELUM (belum ada data) | ditolak | Data Tiang harus diisi lewat Inspeksi Tier 1 dulu. |

   - Di semua status, Tier 2 tidak bisa mengubah Data Tiang.
   - Peralatan yang ditandai "tercatat di data tiang" dan penyulang yang bisa dipilih diambil dari data yang berlaku.
9. **Tiang tidak ditemukan** (v20):
   - Tombol **⊘ Tiang tidak ditemukan** ada di lembar pilih Tier.
   - Isiannya hanya **Alasan tidak ditemukan** (wajib), tanpa foto dan tanpa checklist.
   - Berlaku untuk semua penyulang tiang itu, karena tiang fisiknya satu. Ditulis satu baris `insjar_tiang` per penyulang: `hasil = TIDAK_DITEMUKAN`, `tier` kosong, `alasan_tidak_ditemukan` terisi, dan tanpa `insjar_tiang_item` / `insjar_tiang_suhu`.
   - Di daftar, tiang tampil abu-abu "Tidak ditemukan" (bulatan "?") dan dihitung sudah diinspeksi. Pin peta berwarna abu-abu.
   - Lembar pilih Tier menampilkan alasan yang tercatat. Petugas tetap bisa memilih Tier 1 / Tier 2 bila tiang ternyata ditemukan.

## Revisi mockup v20 (2 Des 2026)

- **Pemilih penyulang mengikuti jumlah penyulang di form.** Bila Jumlah Penyulang = 3, pemilih menampilkan 3 kotak. Slot yang belum diisi tampil "Penyulang n · belum diisi di Data Tiang" dan tidak bisa dipilih. Untuk 3 penyulang, kotak disusun 3 kolom.
- **Penyulang tidak bisa dipilih ganda.** Dropdown Penyulang di tiap kartu penyulang hanya menampilkan penyulang yang belum dipakai kartu lain. Sebelumnya, penyulang yang sama di dua kartu membuat pemilih hanya menampilkan 2.
- **Kelompok Tiang dipakai bersama** (aturan v19 nomor 1), di Tim dan C4A.
- **Tiang tidak ditemukan** (aturan v19 nomor 9).

## Aturan berlaku v21 (jawaban Master Guswan, 2 Des 2026)

Mockup: Tim v21, C4A revisi 13.

**A. Penyimpanan.** Data inspeksi tiang, temuan, dan master baru disimpan di **MySQL Hostinger** (pola `ins_*` migrasi 25 Nov). Sheet tetap ditulis sebagai salinan oleh trigger Apps Script **tiap 30 menit**.
- Kunci temuan dobel dibaca dari MySQL, jadi Tim dan C4A memakai satu sumber. C4A yang tetap di Sheet mengirim temuannya lewat jalur internal migrasi 25 Nov.
- Perubahan yang dibuat admin langsung di Sheet tidak ditarik balik otomatis. Koreksi dilakukan lewat layar Koreksi Data (web).

**B. `item_id` temuan Tier 2.** Supaya temuan Tier 2 tampil terkunci di Papan Periksa Tier 1, setiap temuan Tier 2 mengisi `item_id` sebagai berikut:

| Komponen Tier 2 | Fasa R | Fasa S | Fasa T |
|---|---|---|---|
| Isolator | 01 | 02 | 03 |
| Arrester | 14 | 19 | 20 |
| Sambungan di tiang, joint di gawang | 11 | 12 | 13 (Konduktor) |
| Switching | 15 | 21 | 22 (item baru, `tier = 2`) |

Item Switching 15/21/22 tidak tampil sebagai kotak di Papan Periksa (`db_Checklist_Tiang.tier = 2`). Item ini hanya menjadi tempat temuan Tier 2.

**C. Edit data tersimpan.**
- Petugas bisa membuka lagi inspeksi yang sudah tersimpan hari ini (Tier 1 atau Tier 2), selama **realisasi harian penyulang itu belum ditutup**.
- Realisasi ditutup saat **km akhir** diisi di kartu penyulang daftar tiang ("Isi km akhir"), opsional dengan kendala.
- Sesudah ditutup:
  - lembar pilih Tier menampilkan 🔒 dan tombol Tier / Tiang tidak ditemukan tidak bisa dipakai;
  - layar tiang menolak tambah atau ubah untuk penyulang itu.
- Di mockup, Tier yang sudah tersimpan diberi tanda "tersimpan · ketuk untuk mengubah". Saat dibuka, layar memuat isian terakhir dengan banner "Mengubah data tersimpan", dan tombol simpan bertuliskan "Simpan Perubahan Tier n".

**D. Simpan ulang dan edit = menimpa.**
- Kunci baris: `tanggal + tiang_id + penyulang + tier`. Tiang, penyulang, dan tier yang sama pada hari yang sama menimpa baris `insjar_tiang` yang lama beserta item dan suhunya. Tiang, penyulang, atau tier yang berbeda menjadi baris baru.
- Temuan dari baris itu dibandingkan per `item_id + jenis_temuan_id` (Tier 2: ditambah titik ukurnya):
  - yang sama → ditimpa, kodenya tetap (mis. TJR.0007 tetap TJR.0007);
  - yang baru → baris temuan baru;
  - yang tidak ada lagi di isian terakhir → dihapus, karena belum ditindaklanjuti dan masih di hari yang sama.
- Halaman Tersimpan menandai "data lama ditimpa".

**E. Tiang tidak ditemukan → tanda ke admin.**
- `tiang_tiang.perlu_cek_lapangan = YA`, ditambah catatan di `tiang_audit` ("Tiang tidak ditemukan · menunggu cek admin", berisi alasannya).
- Di daftar tiang tampil "⚑ cek admin".
- Admin memverifikasi: tiang dinonaktifkan (dibongkar), datanya diperbaiki, atau tanda dihapus bila ternyata ada.

**F. Arrester (dan peralatan lain) yang hilang.** Bila data terverifikasi penyulang mencatat Arrester, sedangkan saat inspeksi arrester tidak ada, petugas memilih jenis **Arrester Tidak Ada**. Ini menjadi **temuan** dan data tiang tidak diubah otomatis. Bila arrester memang dibongkar resmi, admin yang mengubah data tiang.

**G. Realisasi hanya untuk penyulang yang diinspeksi.**
- Realisasi harian dibuat untuk penyulang yang dipilih di "Penyulang yang diinspeksi" saat menyimpan Tier 1, Tier 2, atau tiang tidak ditemukan.
- Penyulang lain yang hanya ikut terisi di Data Tiang (verifikasi tiang) **tidak** mendapat realisasi.

**I. Dihitung "sudah diinspeksi"** bila penyulang itu minimal punya Inspeksi Tier 1 hari ini (atau tiang tidak ditemukan). Tier 2 saja tetap tersimpan dan tampil "Tier 2 · Tier 1 belum", tetapi belum dihitung di progres.

**J. Tingkat peralatan.**
- **Per tiang**: GSW, IGSW (`tiang_tiang.peralatan_tiang`).
- **Per penyulang**: Arrester, Gardu, Switching, Lainnya (`tiang_sirkuit.peralatan_sirkuit`).
- Diatur lewat kolom `tingkat` di master peralatan.
- Form Data Tiang punya "Peralatan di Tiang" (GSW/IGSW) ditambah "Peralatan di Penyulang ini" di tiap kartu penyulang.

### H. Aturan offline (usulan, mohon direview)

1. **Data disiapkan pagi hari.** Saat membuka section dengan sinyal ada, HP menyimpan ke penyimpanan lokal:
   - daftar tiang, Data Tiang (termasuk peralatan per penyulang), dan temuan terbuka per tiang + penyulang;
   - master checklist, jenis temuan, batas suhu, jenis sambungan;
   - status realisasi hari ini.

   Data ini berlaku sampai hari berganti atau ditarik ulang.
2. **Simpan selalu ke antrean lokal dulu**, lalu dikirim saat ada sinyal. Kartu tiang menampilkan status: ⏳ menunggu kirim, ✓ terkirim, ⚠ gagal (dengan alasan).
3. **Kode dibuat server.**
   - HP memberi `id_lokal` (UUID) untuk setiap baris dan temuan.
   - Server membuat `kode_tiang_realisasi` / `TJR.xxxx` saat menerima, lalu HP mengganti tampilannya.
   - Kiriman ulang dengan `id_lokal` yang sama tidak membuat baris ganda (idempoten).
4. **Foto dikirim terpisah.** Data baris dikirim dulu, lalu foto diunggah menyusul dengan `id_lokal` yang sama. Baris ditandai "foto belum lengkap" sampai semua foto masuk. Foto lokal disimpan minimal 90 hari, sesuai aturan Kamera + Foto Lokal.
5. **Kunci temuan dobel saat offline** memakai data temuan terbuka yang diambil pagi hari dan isian lain yang masih di antrean HP. Server memeriksa ulang saat menerima. Bila ternyata dobel (mis. rekan sudah menginput jenis yang sama), temuan tidak dibuat; baris diberi tanda "ditautkan ke TJR.xxxx" dan petugas diberi tahu.
6. **Edit saat offline** menimpa isi antrean yang sama bila belum terkirim. Bila sudah terkirim, dikirim sebagai perubahan (aturan D).
7. **Kirim Laporan Tier n (km akhir) harus online.** Bila antrean masih berisi baris Tier itu untuk penyulang itu, tombol "Kirim Laporan Tier n" menunggu antrean kosong. Tujuannya supaya realisasi tidak terkunci sebelum semua inspeksi masuk.
8. **Bentrok Data Tiang** tetap memakai alur "tertahan di HP" yang sudah ada.
9. **Antrean tidak dihapus otomatis.** Baris yang gagal 3 kali tetap di HP dan muncul di banner daftar tiang. Aplikasi meminta konfirmasi sebelum logout bila antrean belum kosong.

## Revisi desain v21: karakter PLN bernuansa hijau

- **Motif jaringan SUTM** menggantikan pola gelombang emas: siluet tiang, travers, 3 konduktor melendut, dan isolator kuning, berulang di dasar top nav dan pita atas halaman Tersimpan.
- **Garis "aliran" kuning listrik** (`#f7c600`) di tepi bawah top nav, memudar ke kanan. Kuning dipakai hemat sebagai warna energi: logo petir, badge lonceng, titik penyulang, chip keterangan.
- **Logo petir** di kiri top nav pada layar utama, menggantikan tombol kembali yang hanya ada di layar dalam.
- **Header kartu terang**: header bagian (① Data Tiang, ② Inspeksi) dan header kartu penyulang memakai kartu putih / hijau muda dengan garis hijau, sehingga tidak lagi menyaingi top nav.
- **Ikon SVG seragam** menggantikan emoji di lembar pilih Tier, tab, ikon kelompok Papan Periksa dan C4A, ikon peralatan, kotak fakta tiang, dan daftar "Tersimpan ke". Tampilannya sama di semua merek HP.
- **Warna kategori** hanya di garis tipis dan kotak ikon, dengan latar kartu putih. Merah dan kuning/emas hanya dipakai untuk status.
- **Layar tiang lebih pendek:**
  - Data Tiang terverifikasi tertutup sebagai bawaan, dengan ringkasan di judul ("✓ Beton · 12 m / 200 daN");
  - pemilih penyulang dipindah ke paling atas.
- **Tombol simpan menyebut alasannya**, mis. "Pilih penyulang yang diinspeksi dulu".
- **Daftar tiang** memuat paling banyak 2 chip per baris: status verifikasi dan 1 tanda terpenting (tertahan > cek admin > temuan terbuka > perubahan data > 2 penyulang).

## Aturan berlaku v22 (2 Des 2026)

Mockup: Tim v22, C4A revisi 13.

1. **Laporan realisasi dibedakan per Tier.**
   - Tiap penyulang punya laporan harian **Tier 1 · Visual** dan **Tier 2 · ThermoVision** yang terpisah.
   - Laporan untuk satu Tier dibuat otomatis saat Tier itu pertama kali disimpan untuk penyulang itu.
   - Kartu penyulang di daftar tiang menampilkan satu baris per laporan dengan tombol **Kirim Laporan Tier 1** / **Kirim Laporan Tier 2**. Isiannya km akhir (wajib) dan kendala (opsional).
   - Setelah laporan Tier n dikirim, inspeksi **Tier n** penyulang itu hari itu terkunci, baik untuk ditambah maupun diubah. **Tier lain tetap terbuka.** Contoh: Tier 1 sudah dikirim, Tier 2 masih bisa diisi dan diubah.
   - Penguncian dan pengiriman berlaku juga untuk inspeksi baru (disetujui).
   - "Tiang tidak ditemukan" ikut Laporan Tier 1, sehingga tombolnya hilang setelah Laporan Tier 1 dikirim.
2. **Tiang tidak ditemukan dihitung bila tiang punya riwayat inspeksi.**
   - Bila tiang pernah diinspeksi sebelumnya, tiang dianggap sudah pernah ada di lapangan. Hasil tidak ditemukan dihitung "sudah diinspeksi" dan masuk Laporan Tier 1.
   - Bila tiang belum punya riwayat inspeksi, hasilnya tetap dicatat dan diberi tanda ke admin (`perlu_cek_lapangan`), tetapi **tidak dihitung** di progres maupun laporan. Daftar menampilkan "Tidak ditemukan · tidak dihitung".
   - Form alasan menampilkan riwayat terakhir supaya petugas tahu hasilnya dihitung atau tidak.
3. **Nama tabel MySQL** `ins_tiang`, `ins_tiang_item`, `ins_tiang_suhu` dipakai, mengikuti pola `ins_*` migrasi 25 Nov.

## Revisi mockup v23 (2 Des 2026)

1. **Kartu "Tersimpan ke" dihapus** dari halaman Tersimpan. Isinya sekarang: kartu hasil, angka ringkas, dan temuan baru.
2. **Laporan Tier memakai km awal dan km akhir.**
   - Form Kirim Laporan berisi Km awal *, Km akhir * (harus lebih besar dari km awal), dan Kendala (opsional).
   - Laporan terkirim menampilkan "km 12.340 → 12.384 (44 km)".
   - Kolom `insjar_realisasi`: `km_awal`, `km_akhir`. Panjang realisasi = `km_akhir − km_awal`.
3. Keterangan "Setelah dikirim, inspeksi Tier … tidak bisa ditambah atau diubah. Tier lain tetap terbuka." **dihapus**. Aturannya tetap berlaku.
4. Status laporan yang belum dikirim tertulis **"Data Laporan Akhir Belum Lengkap"** (merah).
5. **Laporan Tier 1 dan Tier 2 pindah ke kartu laporan utama "Laporan Inspeksi Jaringan"** di atas daftar tiang.
   - Kartu ini memuat progres hari ini dan satu baris per penyulang per Tier, misalnya "Penyulang Palas · Tier 1 · Visual" dengan tombol **Kirim Laporan Tier 1**.
   - Kartu penyulang di daftar tiang tidak lagi memuat baris laporan.

## Revisi mockup v24: Laporan Utama Inspeksi Jaringan (2 Des 2026)

- Layar baru **Laporan Utama**, dibuka dengan mengetuk kepala kartu "Laporan Inspeksi Jaringan" di daftar tiang.
- Isinya:
  - kartu hijau ringkasan hari ini: tiang diinspeksi (dihitung per penyulang), temuan baru, laporan terkirim, dan km terlaporkan;
  - satu kartu per penyulang: bilah progres, jumlah Tier 1, Tier 2, temuan baru, dan tiang tidak ditemukan;
  - di tiap kartu penyulang, baris Laporan Tier 1 dan Tier 2 beserta tombol **Kirim Laporan Tier n** (km awal, km akhir, kendala).

## Aturan berlaku v25 (jawaban Master Guswan, 2 Des 2026)

Menjawab tiga pertanyaan setelah membaca v24. Mengoreksi sebagian v23.

1. **Panjang realisasi = jarak koordinat tiang awal → tiang akhir.**
   - Km awal / km akhir di form Kirim Laporan Tier n adalah **km kendaraan** (odometer). Hanya catatan, bukan ukuran panjang dan bukan hitungan pasti.
   - Rumus `km_akhir − km_awal` pada v23 **tidak dipakai** sebagai panjang realisasi.
   - `insjar_realisasi.panjang_km` dihitung server dari koordinat tiang awal dan tiang akhir yang diinspeksi hari itu pada penyulang tersebut. `metode_panjang` mencatat caranya, `status_panjang` mencatat hasilnya.
   - Kolom `tiang_awal_id`, `tiang_akhir_id` tetap dipakai; koordinat akhir realisasi = koordinat tiang akhir.
   - Kolom `km_awal` / `km_akhir` tetap ada, diberi arti odometer kendaraan.
   - Hal teknis yang perlu diputuskan saat menyusun tugas: urutan tiang awal/akhir (waktu inspeksi pertama dan terakhir, atau urutan jalur), jarak garis lurus atau jarak jalan, dan penanganan bila tiang tidak punya koordinat.
2. **Tiang tidak ditemukan digabung** di Laporan Utama.
   - Angkanya satu, tidak dipisah per Tier, karena tiang yang tidak ada memang tidak bisa diinspeksi.
   - Ikut dihitung di Laporan Tier 1 sesuai v22.
3. **Laporan Utama hanya untuk Inspeksi Jaringan.** Tidak ditampilkan di Hartek, Inspeksi Gardu, maupun C4A.

## Aturan berlaku v26 (jawaban Master Guswan, 2 Des 2026)

Menjawab tiga hal teknis dari v25.

1. **Tiang awal dan tiang akhir ditentukan menurut jarak, bukan waktu atau urutan jalur.** Alasannya inspeksi bisa memasuki percabangan, sehingga urutan waktu tidak mewakili ujung penyulang.
   - Tafsiran saya (mohon dikonfirmasi): dari semua tiang yang diinspeksi hari itu pada penyulang tersebut, tiang awal dan tiang akhir adalah **pasangan tiang dengan jarak jalan terjauh**. Panjang realisasi = jarak itu.
   - Bila dimaksud lain (mis. jarak dari GI / hulu), aturan ini diubah sebelum dikodekan.
2. **Jarak = jarak jalan**, sama seperti perhitungan C4A (bukan garis lurus). Perhitungan tetap di Apps Script.
3. **Tiang tanpa koordinat memakai tiang sebelumnya yang terverifikasi.** Tiang yang belum punya koordinat tidak dipakai sebagai tiang awal/akhir. Server mengambil tiang terverifikasi sebelumnya (menurut urutan jalur / `hulu`) sebagai penggantinya, dan `status_panjang` mencatat bahwa pengganti dipakai.

## Aturan berlaku v27 (jawaban Master Guswan, 2 Des 2026)

Mengganti tafsiran "pasangan terjauh" pada v26 nomor 1.

1. **Cakupan tiang:** tiang yang diinspeksi **pada hari itu, dengan tier dan penyulang yang sama**. Satu perhitungan panjang per kombinasi `tanggal + tier + penyulang`.
2. **Panjang = total jarak dari tiang ke tiang.** Jarak jalan antar tiang-tiang itu dijumlahkan (bukan jarak pasangan terjauh). Jarak jalan tetap seperti C4A, dihitung di Apps Script.
3. Tetap berlaku dari v26: tiang tanpa koordinat memakai tiang sebelumnya yang terverifikasi; tiang awal dan akhir dicatat di `tiang_awal_id` / `tiang_akhir_id`.
4. **Asumsi yang perlu dikonfirmasi:** urutan penjumlahan mengikuti urutan jalur (hulu → hilir) agar percabangan tidak menggandakan jarak; bukan urutan waktu inspeksi.

## Aturan v28 dan v29 (4 Des 2026, disetujui Ketua setelah uji APK staging 1.0.97)

Menggantikan bagian v24 (Laporan Utama per tier dengan Kirim Laporan Tier n) dan v14-3 (peta hanya tiang terverifikasi) di bagian yang bertentangan. Rincian pelaksanaan: `docs/superpowers/plans/2026-12-04-terapkan-mockup-inspeksi-tiang.md` bagian 4A dan `2026-12-04-r1-hp-tugas-agent-c.md`.

**v28, header laporan per Tier**
1. Inspeksi Jaringan: SATU header (`insjar_header`) per tanggal + tim + Tier. Tier 1 dan Tier 2 = dua laporan. Kolom baru `tier` (kolom W di Sheet, nilai 'Tier 1' / 'Tier 2'; header lama kosong). Hartek dan Inspeksi Gardu tidak berubah (satu header per hari).
2. Satu pintu km: kartu utama Inspeksi Jaringan. Form "Mulai inspeksi" = pilih Tier + KM awal saja, tanpa koordinat. Km awal dan km akhir disimpan di header itu (bukan tabel km terpisah). Tombol header "Inspeksi Tiang" dihapus.
3. Km akhir (KM pulang) diisi lewat form yang sama pada kartu Tier itu, harus LEBIH BESAR dari km awal, hanya pada hari yang sama, dan menutup hanya header Tier itu. Km awal boleh diubah selama km akhir kosong; km awal boleh antre offline, km akhir harus online.
4. Aturan Tier: Tier 2 boleh dibuat bila tidak ada header Tier 1 hari itu atau Tier 1 sudah ditutup; selain itu ditolak (`TIER1_BELUM_DITUTUP`). Tier 1 boleh kapan saja. Semua penyulang yang diinspeksi pada Tier n masuk laporan Tier n.
5. Tidak ada pekerjaan sebelum km awal: tombol peta/Daftar Tiang tidak tampil, dan server menolak simpan inspeksi tiang tanpa header ber-km awal untuk Tier itu (`KM_AWAL_BELUM_ADA`). Aksi data awal tiang oleh admin tidak digerbang.
6. Koordinat awal/akhir header diisi SERVER dari tiang pertama dan terakhir yang diinspeksi pada header itu; petugas tidak mengisi koordinat. Status SIAP laporan Inspeksi Jaringan tidak mensyaratkan koordinat.
7. Tiang "Tidak ditemukan" ikut Tier header yang sedang dikerjakan (mengubah v22-1 yang memaksa Tier 1).
8. Migrasi: header lama (tier kosong) dibaca apa adanya, tanpa mengubah data (tampil sebagai "Tanpa Tier").

**v29, daftar dan peta semua tiang**
1. Setelah km awal, ikon peta (kanan lonceng) membuka Daftar Tiang inspeksi untuk Tier header itu (dua header berjalan: pilih Tier dulu). Dua tab: Daftar dan Peta.
2. Daftar dan peta memuat SEMUA tiang jalur terpilih, terverifikasi dan belum, karena inspeksi awal sekaligus memverifikasi tiang. Pin belum terverifikasi bertepi kuning (#F59E0B); warna isi = hasil hari ini.
3. Ketuk tiang belum terverifikasi = Data Tiang dulu (Papan Periksa terkunci sampai data lengkap); terverifikasi langsung Papan Tier n.

**v30, daftar tiang per penyulang dan satu pintu inspeksi (5 Des 2026, disetujui Ketua setelah uji APK 1.0.98)**
1. Filter Daftar Tiang inspeksi = **Penyulang** (bukan kode jalur). Isi = semua tiang aktif yang punya sirkuit aktif pada penyulang itu, urut hulu ke hilir. Bukan "terdekat dari petugas", bukan semua tiang ULP. Tiang yang belum punya penyulang tidak tampil di filter ini. Server: `getTiangInspeksi {penyulang}`; tanpa parameter mengembalikan daftar penyulang + jumlah tiang (daftar jalur tetap untuk APK lama).
2. Satu pintu inspeksi: pada kartu Tier, ringkasan Penyulang dan Temuan hanya angka (tidak bisa diketuk); input penyulang dan temuan manual dihapus. Realisasi per penyulang dan temuan lahir dari Inspeksi Tiang. Layar temuan tindak lanjut dari lonceng tetap ada.

**v31, data tiang lokal, peta semua titik, filter "Semua" (5 Des 2026, disetujui Ketua)**
1. Seluruh tiang aktif diunduh ke HP (otomatis saat ada sinyal, versi data dibandingkan agar hemat; tombol "Perbarui data tiang"); daftar dan peta Inspeksi Tiang dibaca dari HP lebih dulu, jadi tetap jalan tanpa sinyal.
2. Peta selalu menampilkan semua titik tiang berkoordinat (terverifikasi dan belum); filter penyulang hanya menonjolkan tiangnya.
3. Filter penyulang punya pilihan "Semua" (default) = semua tiang ULP, terverifikasi dan belum (belum terverifikasi bertepi kuning); memilih penyulang = tiang yang punya sirkuit penyulang itu, urut hulu ke hilir. Menggantikan v30 butir 1 hanya pada default dan sumber data.
