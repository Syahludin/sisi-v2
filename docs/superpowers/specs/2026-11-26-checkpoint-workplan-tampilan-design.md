# Tampilan Workplan UP3 / Checkpoint Jaringan: rincian saat angka diklik

Status: desain disetujui Master untuk masuk implementasi (26 Nov 2026); bagian Workplan dianggap disetujui karena mockup final sudah ditinjau berulang. Belum ada kode. Mockup interaktif: `docs/superpowers/specs/mockup/workplan-rincian-popup.html` (data contoh, bukan data asli).

## Latar belakang
Master mengisi workplan penurunan gangguan (spreadsheet "WORKPLAN PRIORITAS PENYULANG") per penyulang, section, dan jenis pekerjaan. Web hanya punya angka mingguan, tanpa rincian harian, sehingga sulit disalin. Kebutuhan sekarang: hanya melihat dan menyalin angka (tidak menulis ke sheet).

## Keputusan (dari Master)
1. Tab Workplan UP3 (ROW dan HARKONS): tabel mingguan M1–M5 + Total.
2. Baris penyulang jadi header, bisa dibuka-tutup (▼/▶), berisi jumlah section, total titik, jumlah per minggu.
3. Section diurutkan dari terkecil ke terbesar, rata kiri, dengan indentasi.
4. Kolom "Pekerjaan" (bukan "Kegiatan"): Pangkas dan Tebang per section. Sel section digabung (rowspan) untuk semua pekerjaannya.
5. Kolom Pekerjaan dan angka rata tengah; penyulang dan section rata kiri.
6. Font: Source Sans 3 (teks, label, angka dengan tabular-nums); nama penyulang tetap Fraunces (tema Hijau Rimba); kode memakai IBM Plex Mono.
7. Klik angka biru membuka popup (jendela) rincian untuk minggu + penyulang + section + pekerjaan itu saja.
8. Popup memakai Gaya B "jalur mingguan": judul minggu, nama penyulang/section/pekerjaan, garis horizontal berisi semua hari minggu itu; hari berpekerjaan = lingkaran berisi jumlah titik (klik memilih), hari kosong = titik kecil. Kartu detail hari terpilih: pil nama tim, hari + tanggal, jumlah titik, tombol foto. Bawah: "Jumlah Mx: n titik dari k hari kerja" dan Tutup.
9. TIDAK ada: nomor tiang (datanya tidak tersedia), persentase, akumulasi mingguan, tombol Salin, Salin angka, Ekspor.
10. Tombol foto: pil hijau penuh, ikon kamera, "Lihat foto", lencana jumlah foto. Klik membuka penampil di dalam popup: foto besar berlabel SEBELUM/SESUDAH, keterangan titik/tanggal/tim/koordinat, panah kiri-kanan, deret gambar kecil (sepasang foto per titik), "Unduh foto ini", "Unduh semua (ZIP)", "← Kembali".

## Belum diputuskan / perlu dicek
- Sumber rincian harian per tim dan foto: ROW dari `row_Realisasi`/`row_Eksekusi`, HARKONS dari `db_Hartek_Pekerjaan` (Hostinger). Perlu endpoint rincian baru; pembacaan dari Hostinger agar cepat.
- Menu OPS_CHECKPOINT dan OPS_WORKPLAN_UP3 tidak ada di staging (kemungkinan baris `db_Menu`/`db_Akses` belum diimpor).
- Fitur serupa di hasil HAR (klik jumlah realisasi minggu → realisasi harian) dan rombak Rekap Temuan Inspeksi + Rincian Jenis Temuan (per penyulang buka-tutup, section kecil→besar, angka diklik → rincian + teruskan temuan): mockup belum dibuat.
- Jumlah foto asli dan tampilan HARKONS di popup belum dicek.

---

# Rekap Temuan Inspeksi (Checkpoint): desain per penyulang

Mockup interaktif: `docs/superpowers/specs/mockup/rekap-temuan.html` (data contoh). Pembanding gaya progres: `docs/superpowers/specs/mockup/progres-alternatif.html`.

## Keputusan (dari Master)
1. Tabel per penyulang. Baris penyulang = header yang bisa dibuka-tutup (▼/▶), berisi jumlah section dan jumlah per kolom. Section di bawahnya urut menurut **nomor section, kecil ke besar** (di produksi: kolom `urutan` `db_Jaringan`), label tiap baris memakai nomornya sendiri.
2. Tab **Jaringan** dan **Gardu** (jenis temuan berbeda).
3. Kolom = **kelompok jenis temuan** (usulan, bukan data): Jaringan: Isolator, Tiang & Skur, ROW, Arrester, Travers & Top Ties, Suhu & Joint, Konduktor, Lainnya. Gardu: Grounding & Arrester, Bangunan Gardu, Trafo & Busbar. "Sarang Semut di Isolator" masuk Lainnya (bersama Sarang Burung); kolom Isolator hanya jenis berawalan "Isolator". Pemetaan jenis→kelompok berdasarkan nama jenis di `db_Jenis_Temuan` (54 jenis: 38 Jaringan, 16 Gardu; tier 1/2; kode UIW hanya untuk Jaringan).
4. Klik angka kelompok membuka **popup rincian dikelompokkan per jenis temuan** (header jenis bisa dibuka-tutup: nama, Tier, jumlah, jumlah baru), di bawahnya temuan satuan (foto kecil, tanggal, inspektor, koordinat, status). Tanda ▸ di depan section membuka rincian per jenis langsung di tabel.
5. **Teruskan temuan**: centang temuan berstatus Baru (atau "Pilih semua yang baru"), pilih tim, "Teruskan jadi WO"; status berubah dan angka di tabel ikut.
6. **Filter** (satu baris, tidak wrap, di bawah baris ringkasan, dalam panel hijau muda berlabel FILTER): Penyulang dan Jenis temuan, keduanya **pilihan ganda**. Tombol bergaya kolom isian: label kecil kapital + nilai tebal ("Semua" / dua nama / "n dipilih") + lencana jumlah + cincin saat terbuka. Daftar: judul menempel, "Pilih semua" dan "Hapus", kotak centang hijau, jumlah temuan di kanan tiap baris, header kelompok menempel dengan "dipilih/total", kaki "n dari m dipilih"; klik nama kelompok mencentang seluruhnya. Menutup bila klik di luar atau Esc. "Reset filter" (merah) di ujung kanan bila ada filter aktif. Struktur kolom tetap; kolom di luar kriteria filter menampilkan "–".
7. **Progres selesai** (gaya D + tebal mengikuti tingkat): bar bergaris. Selesai = hijau solid, **On Progress** (status Diteruskan) = garis diagonal kuning, Belum = kosong. Tebal bar 12/9/6 px untuk penyulang/section/jenis; persen tebal; ✓ dan garis tepi hijau bila 100%. Keterangan: baris penyulang "44% · 4 selesai · 2 on progress · 3 belum"; section dan jenis "44% · 4/9". Kolom "Progres selesai" di ujung kanan; kolom "Belum" dihapus.
8. Baris atas satu baris rata: tab Jaringan/Gardu, **tiga kartu ringkasan** (Total temuan, On Progress, Selesai; "Baru" dihapus; ikon di kiri, angka besar Fraunces, label kapital kecil; Total hijau pucat, On Progress krem berikon bergaris, Selesai hijau muda berikon ✓), bar progres, Buka semua, Tutup semua. Tombol setinggi 34 px, kartu 46 px, semua sejajar tengah. Kolom nama penyulang/section/jenis tidak wrap.
9. **Kartu rincian (popup)**: Esc menutup kartu (bila tidak ada popup, Esc menutup daftar filter), tombol ✕ bulat di sudut kanan atas (merah saat disorot).
10. Label status di tampilan: "On Progress" (nilai data tetap Diteruskan).

## Belum diputuskan
- Pemetaan kelompok final (Master bisa meminta ubah) dan kelompok Gardu (belum ada kategori UIW di master).
- Daftar tujuan teruskan (di mockup: Tim 1–3) dan bagaimana penerusan memakai alur WO yang ada (`kirimWoKeTim_`).
- Tab Rincian Jenis Temuan (menu Temuan Inspeksi): **diputuskan memakai tampilan yang sama persis dengan Rekap Temuan di atas** (mockup `rekap-temuan.html`; versi matriks terbalik jenis-di-baris sudah dibuang). Tambahan dari Master: **filter rentang tanggal** (tombol ketiga di baris filter: label TANGGAL + rentang, daftar berisi Dari/Sampai dan pintasan Bulan ini / 7 hari / Pekan ini, ikut dihitung di tabel, ringkasan, dan popup; ikut direset oleh Reset filter) dan **satuan** (lencana satuan di rincian per jenis ▸ dan di header jenis pada popup, jumlah ditulis dengan satuannya; satuan memakai aturan yang sama dengan tab lama, `satuanTemuan` di `web/src/petaTemuan.js`: nama berisi "tebang" = Btg, berisi pohon/rabas/pangkas/vegetasi = Gwg, selain itu Titik). Tier muncul di rincian per jenis. **Volume** di tab lama = jumlah seluruh section untuk satu jenis, sama dengan kolom Total per jenis, jadi tidak perlu kolom terpisah (cukup Total + satuan).
- Sumber data cepat dari Hostinger (`db_temuan_inspeksi`) dan endpoint rekap baru.

## Keputusan satuan (Master, 26 Nov 2026)
Satuan jenis temuan **disimpan sebagai kolom tambahan `satuan` di `db_Jenis_Temuan`** dan kolom itu yang dipakai (bukan lagi ditebak dari nama).
- Temuan pemeriksaan: master `db_Jenis_Temuan` (production dan staging) belum punya kolom satuan. Satuan sekarang hanya ada di dua tempat yang tidak saling terhubung: tab web Rincian Jenis Temuan menebak dari nama (`satuanTemuan` di `web/src/petaTemuan.js`: tebang = Btg, pohon/rabas/pangkas/vegetasi = Gwg, lainnya = Titik), sedangkan teks laporan WA Inspeksi Jaringan (`waTeksInsJar`, `mobile/lib/features/insjar/insjar_lokal.dart:483`) menulis "Titik" tetap untuk semua jenis. Pola master bersatuan sudah ada di Hartek (`db_Jenis_Pekerjaan.satuan`, `db_Material.satuan`).
- Cakupan (untuk rencana, belum dikerjakan): kolom `satuan` di sheet master + `INSJAR_MASTER_HEADER_` + alat penyiapan admin; tabel dan impor Hostinger jenis temuan; `jenisTemuanAktifInsJar_` dan endpoint rekap membawa `satuan`; web memakai `satuan` dari data (aturan nama hanya cadangan bila kosong); master jenis temuan bisa diubah admin; **laporan WA Inspeksi Jaringan memakai satuan master** (contoh "Pangkas : 3 Gwg") bila Master mengonfirmasi; HP menerima satuan lewat master jenis yang sudah dikirim ke aplikasi.
- Nilai awal 54 jenis (38 Jaringan, 16 Gardu): **disetujui Master apa adanya** di `docs/superpowers/specs/satuan-jenis-temuan.tsv` (Gwg: Pangkas, Rabas; Btg: Rabas / Tebang; selain itu Titik). Berkas itu sumber impor ke kolom `satuan`. Volume dan Jumlah tetap tampil (Jumlah = kolom Total, Volume = jumlah beserta satuan per jenis; "–" di baris penyulang/section karena satuan berbeda tidak dijumlahkan).

---

# Har (Checkpoint): klik angka minggu menampilkan realisasi harian

Mockup interaktif: `docs/superpowers/specs/mockup/har-klik-minggu.html` (data contoh). **Disetujui Master 26 Nov 2026.**

## Keputusan
1. Tabel Har tetap seperti sekarang (`web/src/pages/checkpoint/Har.jsx`): kriteria dikelompokkan (Inspeksi, ROW, HARKOM, HARKONS SUTM, Gardu, SUTR / SR; grup bisa dibuka-tutup), kolom satuan, per bulan M1–M5 + Total, lalu Total tahun. Kolom kriteria menempel saat digulir horizontal. Tahun dipilih di baris atas; sub-tab Har / Cover / Gangguan / Temuan tetap.
2. Angka M1–M5 yang tidak kosong menjadi tautan biru. Klik membuka **popup (gaya sama dengan rincian Workplan)**: judul kriteria + satuan, periode minggu ("M2 · 8–14 Nov 2026"), total minggu dan jumlah kegiatan; jalur horizontal hari-hari minggu itu (lingkaran berisi jumlah untuk hari yang ada realisasinya, titik kecil untuk hari kosong, klik memilih hari); kartu hari terpilih berisi daftar kegiatan: penyulang, nomor + nama section, tim, sumber (Hartek / Inspeksi / ROW), jumlah + satuan; bawah: "Jumlah Mx: n satuan dari k hari kerja"; tombol ✕ dan Esc menutup.
3. Filter **Penyulang** dan **Section** keduanya pilihan ganda, gaya sama dengan Rekap Temuan (tombol berlabel, daftar berkotak centang, Pilih semua / Hapus, tutup bila klik di luar atau Esc, "Reset filter"). Daftar Section mengikuti penyulang yang dipilih. Angka tabel dan isi popup mengikuti filter; popup memberi tanda "difilter".
4. Total bulan dan Total tahun tidak diklik (hanya M1–M5).

## Dampak ke data (untuk rencana)
- Rekap GASPOL (`rekapGaspol_`, `getCheckpoint { bagian: 'har' }`) kini hanya memuat angka per tanggal dan section. Popup butuh rincian per kegiatan (tim, sumber, jumlah): endpoint rincian baru, mis. `getRincianHar { kriteria, tahun, bulan, minggu, penyulang?, section? }`, dibaca dari tabel Hartek / Inspeksi / ROW di Hostinger (cepat), memakai pemetaan kriteria -> kolom GASPOL yang sama dengan rekap agar jumlah di popup = angka di tabel.
- Minggu = ceil(tanggal / 7), sama dengan `mingguBulan`/`matriksHar`.

## Belum diputuskan
- Satuan kriteria Har mengikuti label kolom GASPOL (`KOLOM_GASPOL`): kmS, Gwg, Btg, Titik, Bh, Set; di mockup masih contoh.
- Apakah popup perlu tombol foto (seperti Workplan) untuk kriteria yang punya foto.

---

# Keputusan pembangun (dibuat 26 Nov 2026 setelah pemeriksaan pembangun; Master dapat mengoreksi)

1. **Lingkup**: keempat bagian (Workplan rincian + foto, Rekap Temuan + Rincian Jenis Temuan + kolom `satuan`, popup Har, perbaikan menu staging) masuk SATU rencana, diurutkan: (a) menu staging, (b) kolom `satuan` + master/endpoint, (c) Rekap Temuan + Rincian Jenis Temuan, (d) rincian Har, (e) rincian Workplan + foto, (f) laporan WA bila disetujui.
2. **Teruskan temuan jadi WO**: memakai alur yang SUDAH ada (`teruskanWo_` / `kirimWoKeTim_` di Apps Script, `penerusanWo.js` di web, daftar tim dari master tim yang sama dengan menu penerusan sekarang), tanpa mengubah aturan peran. Tombol hanya muncul untuk peran yang sudah boleh meneruskan WO. Setelah berhasil, status temuan dibaca ulang dari sumber yang sama dengan menu penerusan.
3. **Rincian Workplan** menampilkan REALISASI (bukan rencana) dari sumber yang sama dengan angka sel (`getWorkplanUp3_`: `row_Realisasi`/`row_Eksekusi` untuk ROW, `db_Hartek_Pekerjaan` untuk HARKONS), sehingga jumlah popup = angka sel. Angka sel TIDAK berasal dari sheet WORKPLAN yang diisi Master; Master menyalin sendiri.
4. **Foto**: dibaca lewat jalur foto Drive yang sudah ada (pola `fotoWoAdmin_` / `jawabFotoDriveWo_`, slot SEBELUM/SESUDAH sudah ada). Tombol foto disembunyikan untuk baris yang tidak punya foto (mis. HARKONS tanpa pasangan). "Unduh semua (ZIP)" dibuat di browser dari foto yang sudah dimuat. Popup Har TIDAK diberi tombol foto. Foto lokal HP yang tidak diunggah tidak tampil.
5. **Lokasi endpoint**: bila tabel sumber sudah ada di MySQL Hostinger (temuan inspeksi `db_temuan_inspeksi`, `db_Hartek_Pekerjaan`) rekap/rincian dibaca lewat endpoint PHP; sumber yang masih di Sheet (mis. ROW bila belum dipindah) dibaca lewat Apps Script. Tugas pertama tiap bagian memeriksa keberadaan dan kesegaran tabelnya; rincian Har wajib sama dengan rekap GASPOL (dites dengan data nyata).
6. **Pemetaan jenis -> kelompok** disimpan di modul konfigurasi web (satu berkas), bukan kolom master; jenis yang tak terpetakan masuk "Lainnya". Bisa dipindah ke kolom master kemudian bila Master ingin mengubahnya sendiri.
7. **Menu staging**: langkah pertama menyelidiki baris `db_Menu` / `db_Akses` staging (OPS_CHECKPOINT, OPS_WORKPLAN_UP3) dan mengimpornya dari `docs/db_Menu.tsv` / `docs/db_Akses.tsv`; penulisan ke sheet staging hanya atas persetujuan Master.

**Konfirmasi Master (26 Nov 2026):** laporan WA Inspeksi Jaringan IKUT memakai satuan master (menggantikan "Titik" tetap di `waTeksInsJar`). Tahap (f) wajib; butuh rilis APK dan master jenis temuan yang sudah membawa `satuan` ke aplikasi lebih dulu. Bila `satuan` kosong, jatuh ke "Titik" seperti sekarang.
