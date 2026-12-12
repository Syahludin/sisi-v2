# Tampilan Checkpoint / Workplan UP3 / Rekap Temuan Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Web menampilkan rincian (popup) saat angka diklik di Workplan UP3 dan Har, merombak Rekap Temuan + Rincian Jenis Temuan (satu komponen), menambah kolom `satuan` di master jenis temuan, dan laporan WA Inspeksi Jaringan memakai satuan itu.

**Architecture:** Komponen web bersama (filter pilihan ganda, bar progres bergaris, kartu ringkasan, popup dengan Esc + ✕) dipakai tiga halaman. Logika murni (pengelompokan, pengurutan, penjumlahan, progres) ada di modul `web/src/*.js` yang diuji `node:test`; UI hanya merangkai. Backend Apps Script menambah endpoint rincian (baca saja; penerusan WO memakai `teruskanWo` yang ada). Kolom `satuan` mengalir sheet master -> Hostinger -> HP.

**Tech Stack:** React (web, Vite), Google Apps Script (`backend/src/modules`), PHP + MySQL Hostinger (`hosting/sisi-api`), Flutter (`mobile`), tes: `npm test` (root), `npm run test:web`, `flutter test`.

**Spec:** `docs/superpowers/specs/2026-11-26-checkpoint-workplan-tampilan-design.md` (mockup acuan di `docs/superpowers/specs/mockup/`, nilai satuan di `docs/superpowers/specs/satuan-jenis-temuan.tsv`).

## Global Constraints

- Production TIDAK disentuh; deploy / unggah staging hanya atas perintah Master Guswan. TIDAK commit kecuali diminta (karena itu rencana ini tanpa langkah commit).
- Rahasia / kredensial tidak lewat chat atau kode; config PHP server tidak dibaca atau diedit.
- Penulisan ke sheet master / menu staging hanya setelah Master menyetujui isi yang akan ditulis.
- Teks UI Bahasa Indonesia, menyebut "On Progress" untuk status Diteruskan (nilai data tetap `Diteruskan`/`TERKIRIM`/`DIKERJAKAN`).
- Satuan jenis temuan: kolom `satuan` di `db_Jenis_Temuan`; kosong -> aturan lama `satuanTemuan` (Btg / Gwg / Titik) sebagai cadangan.
- Section tiap penyulang diurut menurut nomor (`urutan` db_Jaringan) kecil ke besar, bukan jumlah; tanpa nomor paling kanan.
- Font web: Source Sans 3 (teks, angka `tabular-nums`), Fraunces (judul / nama penyulang), IBM Plex Mono (kode). Warna: hijau tua `#1f5f3f` selesai, kuning `#e0a21b` bergaris diagonal = On Progress, abu `#e3e8e5` = belum.
- Tes baru harus ditambahkan ke daftar skrip `test` di `package.json` (root) atau `web/package.json`; tes yang tidak terdaftar tidak berjalan.
- Backend `VERSI_BACKEND_` naik ke `1.0.90`; HP ke `1.0.91+267` (`mobile/pubspec.yaml`, `mobile/lib/core/versi.dart`).

## Review Focus

- Filter menghasilkan nol data: tabel / popup menampilkan "Tidak ada data" dan angka 0, bukan galat atau tabel rusak. (Task 4, 5)
- Section bernama sama di dua penyulang, atau `urutan` kosong / ganda: dikelompokkan per penyulang + section, tanpa nomor paling kanan, tidak tergabung. (Task 4)
- Jenis temuan baru tanpa kelompok / satuan: masuk "Lainnya" / cadangan satuan, tetap terhitung di total. (Task 2, 4)
- Teruskan sebagian gagal (WO ganda, sudah diteruskan orang lain, sesi habis): hasil per item, status tidak berubah palsu, hanya temuan berstatus Baru yang bisa dipilih. (Task 5)
- Rentang tanggal terbalik / lintas tahun, minggu ke-5 pendek, bulan 28–31 hari: minggu = `ceil(tanggal / 7)`, jumlah popup = angka sel. (Task 6, 7)

---

### Task 1: Menu Checkpoint dan Workplan UP3 di staging

**Files:**
- Baca: `docs/db_Menu.tsv`, `docs/db_Akses.tsv`; sheet `SiSi_Master_Staging` (id `1kBS6AkME8Q8DUyoe4XFd6ffz9zTWSzgNkskZLL50MaA`) tab `db_Menu`, `db_Akses`.

**Interfaces:** Produces: menu `OPS_CHECKPOINT` dan `OPS_WORKPLAN_UP3` ada di `db_Menu` + `db_Akses` staging untuk peran yang sama dengan production.

- [ ] **Step 1:** Baca `db_Menu` dan `db_Akses` staging dengan alat Google Sheets (hanya baca) dan bandingkan dengan dua berkas TSV; daftar baris yang hilang / berbeda untuk kedua kode menu.
- [ ] **Step 2:** Laporkan selisih ke Master (kode, kolom, peran). Tunggu persetujuan sebelum menulis apa pun.
- [ ] **Step 3:** Setelah disetujui, tambahkan baris yang hilang ke staging (append), jalankan `ADMIN_bersihkanCache` di staging (Master), dan minta Master memuat ulang web staging.
  Expected: kedua menu tampil untuk admin di web staging.

### Task 2: Kolom `satuan` di master jenis temuan (sheet, Hostinger, HP)

**Files:**
- Modify: `backend/src/modules/07_Inspeksi/0703_InsJar.js` (`INSJAR_MASTER_HEADER_.db_Jenis_Temuan`, `jenisTemuanAktifInsJar_`, penyiap sheet), `hosting/sisi-api/inspeksi_umum.php` (~baris 431–438), `hosting/sisi-api/inspeksi_kolom.php` (daftar kolom master jenis bila ada), `mobile/lib/features/insjar/insjar_form.dart` (model master jenis)
- Test: `tests/inspeksiHostinger.test.js`, `tests/inspeksi-php.test.js`, `mobile/test/` (tes model)

**Interfaces:**
- Produces: `jenisTemuanAktifInsJar_(objek, tier)` item memuat `satuan: string` ('' bila kosong); PHP master jenis memuat `'satuan'`; HP: `Map<String,String> satuanJenis` (nama jenis -> satuan, kosong diabaikan) di model `insjar_form.dart`.
- Produces: `ADMIN_isiSatuanJenisTemuan(uji)` mengisi sel `satuan` yang masih kosong dari tabel `SATUAN_JENIS_TEMUAN_` (54 nama -> satuan, isi sama dengan `satuan-jenis-temuan.tsv`); `uji=true` hanya melapor.

- [ ] **Step 1:** Tes gagal: `jenisTemuanAktifInsJar_` mengembalikan `satuan` dari kolom master (nilai 'Gwg' untuk 'Pangkas'; '' bila kolom kosong); tes PHP: master jenis memuat `satuan`; tes `ADMIN_isiSatuanJenisTemuan(true)` tidak menulis dan melaporkan jumlah sel kosong, `false` menulis hanya sel kosong.
- [ ] **Step 2:** Jalankan `node --test tests/inspeksiHostinger.test.js tests/inspeksi-php.test.js` -> GAGAL karena `satuan` belum ada.
- [ ] **Step 3:** Tambah `'satuan'` di akhir `db_Jenis_Temuan` pada `INSJAR_MASTER_HEADER_`; sertakan di `jenisTemuanAktifInsJar_`; PHP + daftar kolom + impor Hostinger membawa kolom itu; tulis `ADMIN_isiSatuanJenisTemuan` mengikuti pola `ADMIN_*` uji/sungguhan yang ada; penyiap sheet (`ADMIN_siapkanSheetInsJar`) menambah kolom bila belum ada tanpa menggeser kolom lama.
- [ ] **Step 4:** HP: `insjar_form.dart` membaca `j['satuan']` dari master jenis dan menyediakan `satuanJenis`; tes Flutter untuk pemetaan (kosong dilewati).
- [ ] **Step 5:** Jalankan tes tiga bagian di atas -> LULUS; `npm test`, `flutter test` tetap hijau.

### Task 3: Backend rekap + rincian temuan

**Files:**
- Modify: `backend/src/modules/07_Inspeksi/0707_TindakLanjut.js` (`getRekapJenisTemuan_`), `backend/src/modules/01_Inti/0103_Router.js`
- Create: `getRincianTemuan_` di berkas yang sama dengan `getPetaTemuan_`
- Test: `tests/rekapTemuan.test.js` (baru, daftarkan di root `package.json`)

**Interfaces:**
- Consumes: `tabelTemuanWo_`, `temuanBatalWo_`, `tglInsJar_`, `teksWo_`, `wajibAdminWo_`, `validasi_`, pembangun status WO yang dipakai `getPetaTemuan_`.
- Produces: `getRekapJenisTemuan_` baris `{ penyulang, section, urutan, objek, jenisTemuan, tier, satuan, jumlah, selesai, onProgress }` (belum = jumlah - selesai - onProgress; selesai = status WO SELESAI, onProgress = TERKIRIM / DIKERJAKAN).
- Produces: `getRincianTemuan { dari, sampai, penyulang?, section?, jenisTemuan?: string[], objek? }` -> `{ items: [{ temuanId, kodeTemuan, tanggal, penyulang, section, jenisTemuan, tier, satuan, tim, lat, lng, foto: { temuan: bool, tiang: bool }, wo: { status, tim, ganda } }], total, terpotong }` (maks 1000 item, `terpotong` bila lebih). Menu `OPS_PETA_TEMUAN`, tanpa cache.

- [ ] **Step 1:** Tes gagal pada konteks uji Inspeksi (pola `konteksInsJar`): rekap membawa `selesai`/`onProgress`/`satuan`/`objek`; jumlah per kunci sama dengan sebelum perubahan; `getRincianTemuan_` menyaring penyulang / section / jenis dan jumlah `items` = `jumlah` baris rekap yang sama; menolak non-admin.
- [ ] **Step 2:** `node --test tests/rekapTemuan.test.js` -> GAGAL.
- [ ] **Step 3:** Implementasikan dua fungsi dan entri router (`getRincianTemuan` tanpa `cache`, `batasMenit` 30); bila pembacaan temuan sudah lewat Hostinger (`barisInspeksi_`) pakai jalur itu.
- [ ] **Step 4:** Tes LULUS; `npm test` hijau.

### Task 4: Logika web: kelompok, rekap per penyulang, progres, font

**Files:**
- Create: `web/src/kelompokTemuan.js`, `web/src/rekapPenyulang.js`, `web/test/rekapPenyulang.test.js`
- Modify: `web/src/styles/font.css` + `web/public/fonts/` (Source Sans 3 variabel, self-host), `web/package.json` (daftar tes)

**Interfaces:**
- Produces: `KELOMPOK = { Jaringan: [[nama, RegExp]...], Gardu: [...] }` dan `kelompokJenis(objek, nama) -> string` ("Lainnya" untuk Jaringan / kelompok terakhir untuk Gardu bila tak cocok). Jaringan: Isolator `/^Isolator/`, Tiang & Skur `/Tiang|Skur/`, ROW `/Pangkas|Rabas|Akar/`, Arrester `/Arrester/`, Travers & Top Ties, Suhu & Joint, Konduktor `/Kawat|Andongan|SUTM|Layang/`, Lainnya. Gardu: Grounding & Arrester, Bangunan Gardu (Dinding|Lantai|Pintu), Trafo & Busbar.
- Produces: `rekapPerPenyulang(baris, { objek, penyulang: string[], jenis: string[], dari?, sampai? }) -> { kolom: string[], penyulang: [{ nama, section: [{ nama, nomor, perKelompok: {k: n}, total, selesai, onProgress, jenis: [{ jenisTemuan, tier, satuan, jumlah, selesai, onProgress }] }], total, ... }], total }`; section urut `nomor` (tanpa nomor paling kanan lalu nama); `progres(selesai, onProgress, total) -> { persenSelesai, persenOnProgress, belum, penuh }`.

- [ ] **Step 1:** Tes gagal: pengelompokan 54 nama sesuai tabel (Sarang Semut di Isolator dan Sarang Burung = Lainnya); section urut nomor (nomor 2 sebelum 1 di data masukan -> keluar 1 lalu 2); section sama nama di dua penyulang tidak tergabung; filter jenis kosong = semua; filter yang tak cocok apa pun -> `total 0` tanpa galat; `progres` 100% -> `penuh`, total 0 -> 0%.
- [ ] **Step 2:** `npm --prefix web test` -> GAGAL.
- [ ] **Step 3:** Implementasikan kedua modul; tambah font Source Sans 3 ke `font.css` mengikuti pola Fraunces (berkas lokal, `font.test.js` lulus).
- [ ] **Step 4:** Tes web LULUS.

### Task 5: UI Rekap Temuan + Rincian Jenis Temuan

**Files:**
- Create: `web/src/components/FilterGanda.jsx`, `BarProgres.jsx`, `KartuRingkas.jsx`, `PopupRincian.jsx` (Esc + tombol ✕ + klik latar), `web/src/pages/RincianTemuanPopup.jsx`
- Modify: `web/src/pages/TabelRekapTemuan.jsx` (dirombak, dipakai `Checkpoint.jsx` dan `RincianJenisTemuan.jsx`), `web/src/pages/checkpoint.css`
- Tambah rentang tanggal dan filter pada `RincianJenisTemuan.jsx` / tab temuan Checkpoint sesuai mockup

**Interfaces:**
- Consumes: `rekapPerPenyulang`, `progres`, `api('getRekapJenisTemuan', { dari, sampai })`, `api('getRincianTemuan', ...)`, `teruskanWo` / `bolehTeruskanDariDaftar(sesi, t)` dari `web/src/penerusanWo.js`.
- Produces: `<TabelRekapTemuan baris objek filter sesi api />` mengikuti `docs/superpowers/specs/mockup/rekap-temuan.html`: tab Jaringan/Gardu, tiga kartu (Total temuan, On Progress, Selesai), bar progres, Buka semua / Tutup semua, filter Penyulang + Jenis temuan (pilihan ganda) + Tanggal + Reset, penyulang buka-tutup, kolom Total, Volume (jumlah + satuan di baris jenis, "–" di baris penyulang / section), Progres; ▸ section membuka rincian per jenis; angka kelompok membuka popup dikelompokkan per jenis (header jenis buka-tutup, centang temuan Baru, "Pilih semua yang baru", tujuan tim, "Teruskan jadi WO (n)").

- [ ] **Step 1:** Bangun komponen bersama dan rombak tabel mengikuti mockup (tampilan acuan, nilai warna / ukuran dari mockup).
- [ ] **Step 2:** Popup: panggil `getRincianTemuan` hanya saat dibuka; teruskan lewat `teruskanWo` yang ada (hasil per item: berhasil / gagal dengan alasan); setelah selesai muat ulang rekap; centang hanya aktif untuk `bolehTeruskan(t)`.
- [ ] **Step 3:** `npm --prefix web run build` sukses dan `npm run test:web` hijau; periksa manual (Master) di staging: urutan section, filter pilihan ganda tutup di klik luar / Esc, Esc menutup popup, Volume + satuan, teruskan 1 temuan uji.

### Task 6: Har: klik angka minggu

**Files:**
- Modify: `web/src/checkpoint.js` (`rincianHariHar`), `web/src/pages/checkpoint/Har.jsx`, `web/test/checkpoint.test.js`
- Create: `web/src/pages/checkpoint/HarPopup.jsx`, `getRincianHar_` di `backend/src/modules/09_Operasional/0901_Checkpoint.js` + router, `tests/rincianHar.test.js` (daftarkan)

**Interfaces:**
- Produces: `rincianHariHar(har, kunciKriteria, bulan0, minggu, filter) -> { rentang: [dari, sampai], hari: [{ tanggal, jumlah, baris: [{ penyulang, section, nilai }] }], total }` dihitung dari `har.baris` yang sama dengan `matriksHar` (jumlah wajib sama dengan sel).
- Produces: `getRincianHar { tahun, kriteria, bulan, minggu, penyulang?, section? }` -> `{ items: [{ tanggal, penyulang, section, tim, sumber, nilai }] }` (sumber: Hartek / Inspeksi / ROW) dari tabel Hartek / Inspeksi / ROW; popup menambahkan tim + sumber dari endpoint ini; bila endpoint gagal, popup tetap menampilkan hari / section / nilai dari `rincianHariHar`.

- [ ] **Step 1:** Tes gagal (web): untuk setiap sel `matriksHar`, `rincianHariHar(...).total` sama persis dengan nilai sel; minggu ke-5 hanya tanggal 29..akhir bulan; filter penyulang / section memengaruhi keduanya sama. Tes gagal (backend): jumlah `items.nilai` per kriteria + minggu = rekap GASPOL.
- [ ] **Step 2:** Jalankan keduanya -> GAGAL.
- [ ] **Step 3:** Implementasi fungsi, endpoint, `HarPopup.jsx` (jalur harian + kartu hari, gaya `docs/superpowers/specs/mockup/har-klik-minggu.html`), angka M1–M5 yang tak nol menjadi tombol; total bulan / tahun tidak diklik; filter Penyulang + Section pilihan ganda memakai `FilterGanda`.
- [ ] **Step 4:** Tes LULUS (web + root).

### Task 7: Workplan UP3: tampilan baru, popup, foto

**Files:**
- Modify: `web/src/pages/WorkplanUp3.jsx`, `web/src/workplan.js` (bila ada), `web/src/pages/checkpoint.css`
- Create: `web/src/pages/WorkplanPopup.jsx`, `web/src/pages/FotoPenampil.jsx`, `getRincianWorkplanUp3_` + `getFotoWorkplan_` di `backend/src/modules/08_Laporan/0807_Workplan_Up3.js` + router, `tests/rincianWorkplan.test.js` (daftarkan), `web/test/workplan.test.js`

**Interfaces:**
- Consumes: `getWorkplanUp3 { tab, dari, sampai }` (baris per tanggal) untuk tabel; pembaca foto Drive `jawabFotoDriveWo_`.
- Produces: `mingguWorkplan(resp, bulan) -> [{ penyulang, section: [{ nama, nomor, pekerjaan: [{ jenis, satuan, perMinggu: [m1..m5], total }] }] }]` (section urut nomor; baris Pangkas / Tebang digabung dalam satu sel section).
- Produces: `getRincianWorkplanUp3 { tab, penyulang, section, pekerjaan, dari, sampai }` -> `{ items: [{ tanggal, tim, jumlah, satuan, foto: [{ slot, id }] }] }` dari sumber yang sama dengan angka sel (ROW: `row_Realisasi` / `row_Eksekusi` hanya foto lengkap; HARKONS: `db_Hartek_Pekerjaan`); `getFotoWorkplan { tab, id, slot, ukuran }` -> data foto.

- [ ] **Step 1:** Tes gagal: `mingguWorkplan` mengurut section menurut nomor dan menjumlah M1–M5 sama dengan `total`; backend: jumlah `items` rincian = angka baris `getWorkplanUp3_` untuk penyulang + section + pekerjaan + rentang yang sama (ROW dan HARKONS).
- [ ] **Step 2:** Jalankan -> GAGAL.
- [ ] **Step 3:** Implementasi tabel (header penyulang buka-tutup, kolom Pekerjaan rata tengah, penyulang / section rata kiri, sel section digabung), popup Gaya B tanpa nomor tiang / persen / akumulasi / Salin / Ekspor, tombol "Lihat foto" hanya bila ada foto, `FotoPenampil` (SEBELUM / SESUDAH, panah, deret gambar, Unduh foto ini, Unduh semua ZIP dibuat di browser dari foto yang sudah dimuat).
- [ ] **Step 4:** Tes LULUS; `npm --prefix web run build` sukses; Master memeriksa di staging.

### Task 8: Laporan WA Inspeksi Jaringan memakai satuan master (HP)

**Files:**
- Modify: `mobile/lib/features/insjar/insjar_lokal.dart` (`waTeksInsJar`), pemanggilnya (`mobile/lib/features/arsip/arsip_tim.dart`, layar Inspeksi Jaringan), `mobile/pubspec.yaml`, `mobile/lib/core/versi.dart`
- Test: `mobile/test/` (tes teks WA)

**Interfaces:**
- Consumes: `satuanJenis` (Task 2).
- Produces: `waTeksInsJar({ tanggalTampil, header, realisasi, Map<String,String> satuanJenis = const {} })`; baris temuan `- $j : ${n} ${satuanJenis[j]?.isNotEmpty == true ? satuanJenis[j] : 'Titik'}`.

- [ ] **Step 1:** Tes gagal: `Pangkas` x3 dengan satuan 'Gwg' menjadi "- Pangkas : 3 Gwg"; jenis tanpa satuan tetap "- X : n Titik"; teks lain tidak berubah.
- [ ] **Step 2:** `flutter test <berkas tes>` -> GAGAL; implementasi; LULUS; `flutter analyze` bersih; seluruh `flutter test` hijau.
- [ ] **Step 3:** Naikkan versi ke `1.0.91+267`. APK staging dibangun hanya atas perintah Master, setelah sheet master + Hostinger memuat `satuan` (urutan rilis: sheet/backend/PHP -> APK).

### Task 9: Dokumentasi, versi, ringkasan

**Files:** `docs/API-CONTRACT.md`, `backend/src/modules/01_Inti/0110_Versi.js`, `.superpowers/sdd/<rencana>/progress.md`

- [ ] **Step 1:** Catat kontrak `getRekapJenisTemuan` (kolom baru), `getRincianTemuan`, `getRincianHar`, `getRincianWorkplanUp3`, `getFotoWorkplan`, kolom `satuan`, dan aturan satuan cadangan di `docs/API-CONTRACT.md`; naikkan `VERSI_BACKEND_` ke `1.0.90`.
- [ ] **Step 2:** Jalankan `npm test`, `npm run test:web`, `npm run build:web`, `flutter analyze && flutter test`; catat hasil di ledger.
  Expected: semua hijau. Deploy / unggah staging dan build APK hanya atas perintah Master.
