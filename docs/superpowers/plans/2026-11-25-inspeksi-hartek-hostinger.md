# Inspeksi, Hartek, Temuan, dan WO ke Hostinger (MySQL) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Memindahkan sumber data inspeksi gardu, inspeksi jaringan, hartek, temuan inspeksi, dan tindak lanjut (WO) dari Google Sheets ke MySQL Hostinger lewat PHP, dengan simpan satu paket (data + foto), cadangan tarikan 10 menit ke Sheet + Drive, layar Koreksi Data, dan ekspor foto.

**Architecture:** Pintu PHP `hosting/sisi-api/inspeksi.php` (`{action, data}`, tiket HMAC, pola `tiang.php`) melayani HP dan web dengan nama action yang sama dengan kontrak Apps Script. Apps Script tinggal login/tiket, `ping` (`versi.inspeksiApi`), impor, tarikan 10 menit (MySQL → Sheet + foto baru → Drive), pembaca terpusat `bacaInspeksi_` untuk modul lain, dan jembatan realisasi WO ke ROW/Yandal.

**Tech Stack:** PHP 8.3 + PDO (MySQL produksi, SQLite untuk uji), Google Apps Script (harness `tests/harness.js`), Flutter/Dart, React (web admin), `node --test`.

**Spec:** `docs/superpowers/specs/2026-11-25-inspeksi-hartek-hostinger-design.md` (dirujuk "S§n"). Pola dasar: `docs/superpowers/plans/2026-11-11-tiang-hostinger.md` (dirujuk "PT§Task n"); yang tidak ditulis di sini mengikuti PT apa adanya.

## Global Constraints

- Production TIDAK dideploy tanpa perintah Master Guswan. Staging dulu. Jangan commit kecuali diminta; tiap "Commit" dilewati sampai diperintah. Sebut "Master Guswan"; teks UI dan galat berbahasa Indonesia.
- PHP 8.3, `declare(strict_types=1)`, kueri PDO berparameter, `Cache-Control: no-store`, rahasia hanya di berkas config di luar `public_html`.
- Tabel baru berawalan `ins_`; `tiang_*`, `ggn_*`, `jawaban*`, `sinkron_info` tidak disentuh. Nama tabel/kolom = tab/header sheet (S§6); kunci teks `VARCHAR(40)`; waktu `DATETIME(3)` UTC; `urut` menggantikan `nomor`.
- Aturan bisnis dipindah APA ADANYA dari `0701_Hartek.js`, `0703_InsJar.js`, `0704_InsDu.js`, `0706`–`0711_TindakLanjut*.js`. Satu-satunya pelonggaran: simpan dari HP tidak memeriksa `revision`; foto tidak menaikkan `revision` (S§6).
- Foto lama tetap di Drive (hanya link/id Drive disimpan). Foto baru: JPEG, target ≤ 500 KB, batas keras 2 MB, sisi panjang maks 1600 px, thumbnail 320 px, `sha256` diperiksa server, nama `<kode>_<SLOT>.jpg` (S§2, S§7.4).
- Tarikan Apps Script tiap **10 menit**, bisa dilanjutkan, batas 6 menit Apps Script; foto baru ikut disalin ke Drive (S§2.3, S§2.4, S§8).
- Ekspor foto hanya saat dibutuhkan: foto baru = ZIP, foto lama = CSV link Drive (S§2.5).
- Realisasi WO ke ROW/Yandal: Hostinger memanggil Apps Script langsung; gagal = WO tetap selesai, tarikan 10 menit mencoba ulang (S§2.7). C4A tetap di Sheet (S§2.8). Admin mengoreksi data lewat layar Koreksi Data, bukan Sheet (S§2.9).
- Versi: `VERSI_BACKEND_` tetap `1.0.85` selama staging; `VERSI_APP_MINIMUM` naik per modul saat peralihan (Task 12), nilai tepat diputuskan Master Guswan saat deploy.

## Review Focus

1. Paket gagal di tengah (commit DB gagal setelah berkas foto ditulis; proses mati): tidak boleh ada baris tanpa foto yang dijanjikan atau berkas yatim. Diuji di Task 3.
2. Kirim ulang paket yang sama (HP timeout lalu kirim lagi, atau antrean offline lama): hasil sama, tanpa baris ganda (`ins_op`). Diuji di Task 4.
3. Dua tim menyelesaikan WO yang sama / WO dipindah admin saat tim lama mengunggah: status dan `ins_wo_ganda` sama dengan Apps Script. Diuji di Task 7.
4. Jembatan ke ROW/Yandal gagal atau terkirim dua kali: tidak ada realisasi ganda atau hilang. Diuji di Task 8.
5. Hostinger mati saat laporan dibuat: laporan memakai salinan Sheet dan memberi catatan waktu, tidak error. Diuji di Task 9.
6. Impor Sheet berisi id angka panjang / tanggal / notasi ilmiah, atau kolom `foto_*_link` bernilai tautan AppSheet lama: baris ditolak dengan alasan, bukan rusak diam-diam. Diuji di Task 2.
7. Koreksi Data menulis kolom yang tidak diizinkan atau tanpa alasan: ditolak, dan setiap koreksi tercatat di `ins_audit`. Diuji di Task 10.

## File Structure

Buat (PHP, `hosting/sisi-api/`): `inspeksi_lib.php` (skema `ins_*`, tiket, galat, foto, `denganOperasi`), `inspeksi.php` (pintu + registri `inspeksiAksi()`), `inspeksi_hartek.php`, `inspeksi_temuan.php` (temuan + inspeksi jaringan), `inspeksi_insdu.php`, `inspeksi_wo.php`, `inspeksi_koreksi.php`, `inspeksi_foto_zip.php`, `impor_inspeksi.php`, `ekspor_inspeksi.php`.
Buat (Apps Script): `backend/src/modules/07_Inspeksi/0712_Inspeksi_Hostinger.js` (impor, tarikan, arsip foto, `bacaInspeksi_`, jembatan WO, pemicu).
Buat (HP): `mobile/lib/features/inspeksi/inspeksi_api.dart`, `alamat_inspeksi.dart`.
Buat (web): `web/src/pages/KoreksiData.jsx`, `web/src/pages/koreksiData.css`, `web/src/pages/ekspor/EksporFoto.jsx`.
Tes: `tests/inspeksi-php.test.js`, `tests/inspeksiHostinger.test.js`, `tests/duniaInspeksi.js` (fixture dunia uji), `mobile/test/inspeksi_api_test.dart`, `web/test/koreksiData.test.js`.
Ubah: `hosting/sisi-api/_lib.php` (`db()` memanggil `skemaInspeksi`), `backend/src/modules/01_Inti/0103_Router.js` (penanda `bekuInspeksi`), `0110_Versi.js` (`inspeksiApi`), modul pembaca (`0801`, `0805`, `0807`, `0904`, `1201`, `1203`, `0305`, `0504`, `0505`) memakai `bacaInspeksi_`, `mobile/lib/core/versi.dart` (`InfoVersi.inspeksiApi`), klien API HP modul hartek/insjar/insdu/wo, `docs/API-CONTRACT.md`, daftar guard `tests/backend.test.js`.
Dipensiunkan SETELAH production stabil (di luar rencana ini): jalur tulis Apps Script lama di `0701`, `0703`, `0704`, `0707`–`0711`.

---

### Task 0: Prasyarat dan ukur skala

**Files:** `backend/src/modules/07_Inspeksi/0712_Inspeksi_Hostinger.js` (fungsi ukur saja).

**Interfaces:** Produces `ADMIN_ukurSkalaInspeksi(): void` (log jumlah baris tiap tab S§6, jumlah foto per slot yang `*_file_id` terisi, perkiraan baris/bulan; hanya membaca).

- [ ] **Step 1:** Pastikan `PHP_BIN='D:\dev\php\php.exe'` dan `PHP_BIN=... node --test tests/php-api.test.js` lulus.
- [ ] **Step 2:** Tulis dan jalankan `ADMIN_ukurSkalaInspeksi` di staging (Master Guswan menjalankan); catat angka ke bagian "Skala" di spec. Angka menentukan `batas` per halaman di Task 2 dan 3 (default 300 baris impor, 500 baris tarikan, 10 foto per putaran).

### Task 1: Skema `ins_*`, pintu `inspeksi.php`, salinan master

**Files:** Create `inspeksi_lib.php`, `inspeksi.php`, `tests/inspeksi-php.test.js`; Modify `_lib.php`.

**Interfaces:** Produces `skemaInspeksi(PDO $pdo): void` (tabel S§6 + `ins_foto`, `ins_op`, `ins_audit`, `ins_salinan_master`, `ins_laju`; indeks pada `kode_header`, `kode_temuan`, `tim_id`, `tanggal`, `status`, `status_wo`; MySQL InnoDB utf8mb4, SQLite untuk uji); `wajibTiketInspeksi(string $menu, bool $ubah): array`; `inspeksiAksi(): array` (registri `[nama => ['menu'=>string|array,'ubah'=>bool,'fn'=>callable]]`); `denganOperasi(PDO $pdo, string $opId, callable $fn): array` (idempoten lewat `ins_op`, disalin dari `tiang_lib.php`; ekstrak ke fungsi bersama bila identik). `ins_salinan_master(tabel VARCHAR(40), kunci VARCHAR(40), data JSON/TEXT, diubah_pada)` diisi Apps Script lewat `impor_inspeksi.php` tabel `master`; `masterBaca(PDO, string $tabel, string $kunci): ?array`.

- [ ] **Step 1:** Tes gagal: `inspeksi pintu: tanpa tiket 401, env salah 401, menu tak ada 403, action tak dikenal 400 AKSI_TIDAK_DIKENAL, GET 405, no-store, tabel ins_* terbuat sekali, user tercabut ditolak (memakai tiang_cabut), rem laju 120/menit 429`.
- [ ] **Step 2:** Jalankan `PHP_BIN=... node --test tests/inspeksi-php.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement mengikuti `tiang_lib.php` / `tiang.php` (PT§Task 1). Badan maks 6 MB (413 `PAYLOAD_TERLALU_BESAR`).
- [ ] **Step 4:** Jalankan tes. Expected: PASS.

### Task 2: Impor Sheet → MySQL

**Files:** Create `impor_inspeksi.php`; Modify `0712_Inspeksi_Hostinger.js`; Test `tests/inspeksi-php.test.js`, `tests/inspeksiHostinger.test.js`.

**Interfaces:** `impor_inspeksi.php` (`wajibTandaAppsScript`): body `{tabel, baris:[{...kolom sheet...}], mode:'upsert'}` → `{ok, ditulis, ditolak:[{baris, alasan}]}`; kunci upsert = kolom id tabel (`header_id`, `realisasi_id`, `temuan_id`, `tl_id`, `pg_id`, `pekerjaan_id`, `material_id`, `grounding_id`, `pemerataan_id`, `pengukuran_id`, `riwayat_id`, `ganda_id`); id wajib `^[A-Za-z0-9_-]{1,40}$`. Kolom `foto_*_link` / `foto_*_file_id` disalin apa adanya (foto lama = tetap di Drive). Apps Script: `ADMIN_imporInspeksiKeHostinger(opsi: {modul?: string, lanjut?: boolean}): void` (membaca SiSi_Hartek/InsJar/InsDu/Temuan dan master, kirim potongan 300 baris, kemajuan di Script Property `INSPEKSI_IMPOR_POS`, bisa diulang); `ADMIN_bandingkanInspeksi(): void` (jumlah baris sheet vs MySQL, per status temuan, per status WO, per tim per bulan).

- [ ] **Step 1:** Tes gagal: `impor dua kali → jumlah baris tetap`; `id 1.2E+15 / Date ditolak dengan alasan`; `tanpa tanda HMAC 401`; `foto_*_link lama utuh`; (harness) `impor melanjutkan dari kemajuan dan mengirim potongan 300`; `bandingkan melaporkan selisih 0 setelah impor fixture`.
- [ ] **Step 2:** Jalankan; Expected: FAIL.
- [ ] **Step 3:** Implement. Tab c4a_laporan / uiw_antrean TIDAK diimpor (S§2.8).
- [ ] **Step 4:** Jalankan; Expected: PASS.

### Task 3: Ekspor, tarikan 10 menit, arsip foto baru ke Drive

**Files:** Create `ekspor_inspeksi.php`; Modify `inspeksi_lib.php` (foto paket), `0712_Inspeksi_Hostinger.js`; Test `tests/inspeksi-php.test.js`, `tests/inspeksiHostinger.test.js`.

**Interfaces:** `terimaFotoPaket(string $kode, string $slot, array $f): array` → `{path, sha256, bytes}` (pola PT§Task 5: JPEG magic, `sha256` cocok, ≤ 2 MB, resize 1600 px + thumbnail 320 px, tulis tmp lalu rename sesudah commit; berkas di `<luar public_html>/sisi-inspeksi-foto/<modul>/<kode>_<SLOT>_<sha8>.jpg`); `bersihkanYatimInspeksi(): int`. `ekspor_inspeksi.php` (tanda HMAC): `?tabel=<n>&setelah=<revision|waktu>&batas=500` → `{baris, kursor}`; `?foto_belum_diarsip=1&batas=10`; `?unduh=<id>` (base64); POST `?tandai_arsip` `{kode, slot, drive_file_id}` yang juga mengisi `foto_*_file_id` dan `foto_*_link` baris terkait; `?master=1` (master untuk salinan). Apps Script: `ADMIN_tarikInspeksi(opsi: {paksa?: boolean}): void` (tab Sheet = MySQL, catatan sel "SALINAN" di A1, tab server-kosong tidak menghapus Sheet berisi, hanya tab modul ini, bukan c4a/uiw); `ADMIN_arsipFotoInspeksi(): void` (simpan ke folder pola `uploadFotoInsJar_` / `FOTO_TEMUAN_FOLDER_` yang sudah ada, lalu tandai); `ADMIN_pasangPemicuInspeksi(): void` (pemicu tiap 10 menit untuk tarik + arsip; memulai dari kemajuan terakhir; berhenti sebelum 5,5 menit).

- [ ] **Step 1:** Tes gagal: `paket: DB commit gagal → berkas baru dihapus`; `proses berhenti sebelum commit → bersihkanYatimInspeksi menghapus berkas > 1 jam tanpa baris ins_foto`; `foto > 2 MB ditolak`; `sha256 salah → FOTO_RUSAK, tidak ada perubahan`; `foto tidak menaikkan revision`; `tarik hanya baris berubah, penuh = isi MySQL`; `tarik berhenti sebelum batas waktu dan lanjut putaran berikut`; `arsip memindah foto belum diarsip ke Drive tiruan dan menandai, nama <kode>_<SLOT>.jpg`; `ekspor tanpa HMAC 401`; `master tertarik ke ins_salinan_master`.
- [ ] **Step 2:** Jalankan; Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Jalankan; Expected: PASS.

### Task 4: Hartek

**Files:** Create `inspeksi_hartek.php`; Test `tests/inspeksi-php.test.js`, `tests/duniaInspeksi.js`.

**Interfaces:** Action (nama = kontrak sekarang, aturan dari `0701_Hartek.js`): baca `getMaterialHartek`, `getHartekHarian`, `getJaringanHartek`, `getJenisPekerjaanHartek`; tulis `buatHeaderHartek`, `ubahHeaderHartek`, `simpanPgHartek`, `simpanPekerjaanHartek`, `ubahPekerjaanHartek`, `simpanMaterialHartek`, `simpanGroundingHartek`, `simpanPemerataanHartek` (foto grounding 2 slot dan pemerataan 6 slot ikut dalam paket; `uploadFotoHartek` tetap ada hanya sebagai kompatibilitas lama, memanggil jalur paket). Menu `OPS_HARTEK_INPUT`. Tulis hanya hari ini, satu header per tim per hari (gabung perangkat), kode header/pg/pekerjaan/material sama format dengan Apps Script. Keluaran memakai master dari `ins_salinan_master`.

- [ ] **Step 1:** Tes kesetaraan gagal: fixture `tests/duniaInspeksi.js` dijalankan lewat Apps Script asli (harness) dan PHP; tiap action baca mengembalikan JSON sama; tiap action tulis menghasilkan baris sheet = baris MySQL. Tambah: `tulis bukan hari ini ditolak`, `gabung perangkat memakai header pertama`, `kirim ulang opId sama tidak ganda` (Review Focus 2), `foto grounding/pemerataan dalam paket`.
- [ ] **Step 2:** Jalankan; Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Jalankan; Expected: PASS.

### Task 5: Temuan dan Inspeksi Jaringan

**Files:** Create `inspeksi_temuan.php`; Test sama.

**Interfaces:** Action dari `0703_InsJar.js` dan `0706`: `getMasterInsJar`, `getInsJarHarian`, `buatHeaderInsJar`, `ubahHeaderInsJar`, `simpanRealisasiInsJar`, `ubahRealisasiInsJar`, `simpanTemuanInsJar`, `ubahTemuanInsJar`, `uploadFotoInsJar`, `getFotoTemuanInsJar`; admin (menu `OPS_INPUT_TEMUAN`): `getMasterTemuanInspeksi`, `getTemuanInspeksi`, `simpanTemuanInspeksi`, `ubahTemuanInspeksi`, `uploadFotoTemuanInspeksi`, `getFotoTemuanInspeksi`; peta (menu `OPS_PETA_TEMUAN`): `getPetaTemuan`, `getRekapJenisTemuan`, `getFotoPetaTemuan`. `getFoto*` menyajikan foto baru dari server dan foto lama sebagai tautan Drive (kunci `sumber: 'hostinger' | 'drive'`). Aksi tambahan **`setTautanC4aTemuan`** (`{kodeTemuan, c4aId, uniqueid}`, hanya tanda HMAC Apps Script, bukan tiket HP) untuk S§2.8; Apps Script C4A (`1201`) memanggilnya lewat `panggilInspeksi_(action, data)` (helper di `0712`, bertanda HMAC).

- [ ] **Step 1:** Tes gagal: kesetaraan baca/tulis seperti Task 4 untuk setiap action di atas; `kode temuan unik per tim per hari`; `setTautanC4aTemuan tanpa HMAC 401 dan idempoten`; `getPetaTemuan dan getRekapJenisTemuan angka sama dengan Apps Script pada fixture`; `getFotoTemuanInsJar: foto lama = tautan Drive, foto baru = berkas`.
- [ ] **Step 2:** Jalankan; Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Jalankan; Expected: PASS.

### Task 6: Inspeksi Gardu

**Files:** Create `inspeksi_insdu.php`; Test sama.

**Interfaces:** Action dari `0704_InsDu.js`, menu `OPS_INSDU_INPUT`: `getMasterInsDu`, `getInsDuHarian`, `buatHeaderInsDu`, `ubahHeaderInsDu`, `simpanRealisasiInsDu`, `ubahRealisasiInsDu`, `hapusRealisasiInsDu`, `simpanPengukuranInsDu`, `simpanTemuanInsDu`, `ubahTemuanInsDu`, `uploadFotoInsDu`, `getFotoTemuanInsDu`. Aturan: status ukur BELUM/LWBP/LENGKAP, rantai temuan lanjutan (`temuan_asal_id`, `belum_diperbaiki`, `jumlah_temuan_lanjutan`), kolom periode LWBP/WBP dan cover meter.

- [ ] **Step 1:** Tes gagal: kesetaraan seperti Task 4; `status_ukur menghitung LWBP lalu LENGKAP`; `temuan lanjutan menaikkan jumlah_temuan_lanjutan realisasi`; `hapusRealisasi mengikuti aturan v1.0.16`.
- [ ] **Step 2:** Jalankan; Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Jalankan; Expected: PASS.

### Task 7: Tindak lanjut (WO)

**Files:** Create `inspeksi_wo.php`; Test sama.

**Interfaces:** Action dari `0707`–`0711`: admin (`OPS_PENERUSAN_WO`) `getWoAdmin`, teruskan/pindah/tarik, `hapusPekerjaanWoAdmin`, `getFotoWoAdmin`; (`OPS_PINDAH_TIM_TO`) `getWoPindah`, `getFotoWoPindah`; tim (`OPS_WO_TIM`) `getWoTim`, mulai/catat pekerjaan/selesai, `getFotoWoTim`; ganda (action daftar dan putusan di `0103_Router.js` baris ±205, menu `OPS_WO_GANDA`). Semua nama persis seperti entri `0103_Router.js` baris 180–215. Tabel: `ins_tindak_lanjut`, `ins_wo_riwayat`, `ins_wo_ganda`, kolom WO pada `ins_temuan` (`status_wo`: `''` / TERKIRIM / DIKERJAKAN / SELESAI / BATAL). Fungsi `selesaikanWo(PDO $pdo, string $kodeTemuan, array $sesi): array` memanggil jembatan (Task 8) sesudah commit.

- [ ] **Step 1:** Tes gagal: kesetaraan baca/tulis; `WO DIKERJAKAN terkunci dari pindah`; `WO dipindah admin lalu tim lama mengunggah → WO_DIPINDAH bukan BUKAN_MILIK_TIM` (Review Focus 3); `dua tim selesai → ins_wo_ganda KLAIM/SIAP lalu DIPILIH/DITOLAK`; `hapus pekerjaan mengubah status BATAL`; `foto WO tiga slot dalam paket`.
- [ ] **Step 2:** Jalankan; Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Jalankan; Expected: PASS.

### Task 8: Jembatan realisasi WO ke ROW / Yandal

**Files:** Modify `inspeksi_wo.php`, `0712_Inspeksi_Hostinger.js`; Test kedua berkas tes.

**Interfaces:** Tabel `ins_jembatan(jembatan_id, kode_temuan, tl_id, modul, status 'MENUNGGU'|'TERKIRIM'|'GAGAL', percobaan, coba_lagi_setelah, galat)` (unik pada `tl_id`+`modul`). Saat WO selesai untuk tim ROW / YANDAL, baris dicatat `MENUNGGU` dalam transaksi yang sama dengan penyelesaian, lalu PHP memanggil `JEMBATAN_URL` (Script Property dan config PHP; bertanda HMAC, pola `getTiketApi_`) satu kali. Apps Script `terapkanRealisasiWo_(payload: {tlId, kodeTemuan, modul, baris}): {ok: boolean}` menulis ke `row_Eksekusi` / `yan_P0` secara idempoten menurut `tl_id` (bila `id baris modul = tl_id` sudah ada → tidak menulis ulang). Tarikan 10 menit memanggil `ADMIN_ulangiJembatan()` untuk baris `MENUNGGU`/`GAGAL` (maks 5 percobaan, jeda bertambah); setelah gagal terakhir `GAGAL` tampil di layar Koreksi Data. Hartek tidak memakai jembatan (tabelnya sudah di MySQL).

- [ ] **Step 1:** Tes gagal: `WO ROW selesai → baris MENUNGGU lalu TERKIRIM dan row_Eksekusi berisi satu baris`; `Apps Script mati → WO tetap SELESAI di MySQL dan jembatan MENUNGGU`; `panggilan dua kali → row_Eksekusi tetap satu baris` (Review Focus 4); `ulangi menyelesaikan baris MENUNGGU dan berhenti di 5 percobaan`; `tanpa HMAC 401`.
- [ ] **Step 2:** Jalankan; Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Jalankan; Expected: PASS.

### Task 9: Pembaca terpusat `bacaInspeksi_` dan pengalihan modul lain

**Files:** Modify `0712_Inspeksi_Hostinger.js`, `0801_Laporan_UP3.js`, `0805_Laporan_Gaspol.js`, `0807_Workplan_Up3.js`, `0904_Kalender_Tim.js`, `1201_C4A.js`, `1203_UIW_Antrean.js`, `0305_ROW_Laporan.js`, `0504_Gardu_Lengkapi.js`, `0505_Gardu_Riwayat.js`; Test `tests/inspeksiHostinger.test.js`.

**Interfaces:** `bacaInspeksi_(tabel: string, opsi: {filter?: object, kolom?: string[], halaman?: number}): {baris: object[], sumber: 'hostinger'|'salinan', per: string}` — memanggil `ekspor_inspeksi.php` berhalaman (UrlFetch, batas 6 menit); bila `INSPEKSI_API_URL` kosong atau panggilan gagal → membaca tab Sheet salinan dan mengisi `sumber:'salinan'`, `per` = waktu tarikan terakhir. Setiap pemanggil yang tadinya membaca tab langsung kini memanggil fungsi ini; laporan membawa catatan "data per <per>" bila `sumber==='salinan'`. Kolom/urutan/format keluaran sama dengan membaca tab.

- [ ] **Step 1:** Tes gagal: untuk tiap pemanggil, keluaran laporan sama pada fixture dengan jalur lama dan baru (Laporan UP3, Gaspol, Workplan, kalender, C4A, laporan ROW, riwayat gardu); `Hostinger mati → laporan jalan dari salinan dengan catatan waktu` (Review Focus 5); `baca besar dipaging dan tidak melampaui kuota UrlFetch pada fixture 5000 baris`.
- [ ] **Step 2:** Jalankan; Expected: FAIL.
- [ ] **Step 3:** Implement; cari semua pemakaian `TEMUAN_SHEET_ID`, `INSJAR_SHEET_ID`, `INSDU_SHEET_ID`, `HARTEK_SHEET_ID` di modul selain 07 dengan `grep` dan alihkan satu per satu.
- [ ] **Step 4:** Jalankan; Expected: PASS.

### Task 10: Koreksi Data (PHP + web admin)

**Files:** Create `inspeksi_koreksi.php`, `web/src/pages/KoreksiData.jsx`, `web/src/pages/koreksiData.css`, `web/test/koreksiData.test.js`; Modify daftar menu web (`web/src/` navigasi) dan `docs/db_Menu.tsv`, `docs/db_Akses.tsv`.

**Interfaces:** Menu baru `OPS_KOREKSI_DATA` (admin saja). Action: `getKoreksiTabel(): {tabel: [{nama, kolomBoleh: string[]}]}`, `cariKoreksi({tabel, cari, status?, tanggal?, halaman}): {baris, total}`, `simpanKoreksi({tabel, kunci, revision, perubahan: {kolom: nilai}, alasan: string(≥5)}): {baris}` (menolak kolom di luar `kolomBoleh`, `revision` basi 409, menaikkan `revision`, mencatat `ins_audit` aksi `KOREKSI`). Daftar `kolomBoleh` awal: status, tanggal, penyulang, section, no_gardu, jumlah, koordinat, deskripsi, tim, tim_id (konfirmasi dengan 3–5 contoh koreksi dari Master Guswan sebelum Step 3). Foto dan kolom id tidak boleh dikoreksi. Web: `KoreksiData` (pilih tabel, cari, kartu baris, ubah kolom, kolom alasan wajib, riwayat koreksi baris).

- [ ] **Step 1:** Tes gagal (PHP): `kolom di luar kolomBoleh ditolak`; `alasan kosong ditolak`; `revision basi 409`; `koreksi tercatat di ins_audit dengan nilai lama dan baru` (Review Focus 7); `bukan admin 403`. Tes web: `bentuk payload simpanKoreksi hanya memuat kolom yang berubah`.
- [ ] **Step 2:** Jalankan; Expected: FAIL.
- [ ] **Step 3:** Implement; tab Sheet salinan diberi catatan sel "Jangan diedit; koreksi lewat web (Koreksi Data)" oleh `ADMIN_tarikInspeksi`.
- [ ] **Step 4:** Jalankan `PHP_BIN=... node --test tests/inspeksi-php.test.js` dan `npm --prefix web test`. Expected: PASS.

### Task 11: Ekspor foto (ZIP + CSV)

**Files:** Create `inspeksi_foto_zip.php`, `web/src/pages/ekspor/EksporFoto.jsx`; Test `tests/inspeksi-php.test.js`.

**Interfaces:** `getDaftarFoto({jenis: 'wo'|'temuan'|'hartek', dari, sampai, penyulang?, tim?, kode?}): {baru: n, lama: n, ukuranByte: n}`; `unduhFotoZip({...sama, bagian: int}): berkas application/zip` (`ZipArchive`, foto baru saja, nama `<kode>_<SLOT>.jpg`, tiap bagian ≤ 100 MB atau 300 foto; jawaban menyebut jumlah bagian) dan `unduhDaftarFotoLama(...)`: CSV `kode,slot,link_drive` untuk foto lama. Menu `OPS_EKSPOR_FOTO` (admin). Web: pilih kumpulan, lihat jumlah dan ukuran, unduh per bagian.

- [ ] **Step 1:** Tes gagal: `ZIP hanya berisi foto baru dalam rentang`; `foto lama masuk CSV berisi link Drive, tidak masuk ZIP`; `lebih dari 300 foto → beberapa bagian`; `tanpa izin 403`; `ZIP valid dibuka ulang dan jumlah berkas cocok`.
- [ ] **Step 2:** Jalankan; Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Jalankan; Expected: PASS.

### Task 12: Pembekuan tulis, jalur mundur, hook master, versi minimum

**Files:** Modify `0103_Router.js`, `0110_Versi.js`, `0712_Inspeksi_Hostinger.js`, modul master (`0502_Gardu_Master.js` dan tempat tim/user/jenis temuan diubah); Test `tests/inspeksiHostinger.test.js`.

**Interfaces:** Penanda `bekuInspeksi: true` pada action tulis modul yang sudah pindah + `cekBekuInspeksi_(ep)` (Script Property `INSPEKSI_TULIS_BEKU` berisi daftar modul `hartek,insjar,insdu,wo`, jawaban `PINDAH_HOSTINGER`). `ping` membawa `versi.inspeksiApi` dari `INSPEKSI_API_URL` (kosong = jalur lama = jalur mundur). `ADMIN_tarikInspeksi({paksa:true})` wajib dijalankan sebelum mundur. `dorongMasterInspeksi_(tabel: string): void` dipanggil dari setiap fungsi yang mengubah master tim / gardu / user / jenis temuan / jenis pekerjaan / material / jaringan (menulis ke `ins_salinan_master` seketika; gagal = tarikan berikutnya menyusul). Peralihan per modul: urutan hartek → insjar+temuan → insdu → wo; tiap peralihan menaikkan `VERSI_APP_MINIMUM` (nilai oleh Master Guswan).

- [ ] **Step 1:** Tes gagal: `modul beku menjawab PINDAH_HOSTINGER, modul lain tetap jalan`; `INSPEKSI_API_URL kosong = jalur lama berjalan`; `dorongMasterInspeksi_ dipanggil saat tim diubah`; `ping membawa inspeksiApi`.
- [ ] **Step 2:** Jalankan; Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Jalankan; Expected: PASS.

### Task 13: HP — klien API, paket foto, antrean lama

**Files:** Create `mobile/lib/features/inspeksi/inspeksi_api.dart`, `alamat_inspeksi.dart`, `mobile/test/inspeksi_api_test.dart`; Modify `mobile/lib/core/versi.dart`, `mobile/lib/core/deps.dart`, klien/ penyimpanan hartek/insjar/insdu/wo di `mobile/lib/features/{hartek,insjar,insdu,wo}/`.

**Interfaces:** `AlamatInspeksi` (pola `AlamatTiang`: ingat `versi.inspeksiApi` di HP, kosong = jalur lama); `InspeksiApi.panggil(String action, Map data, {String? opId}): Future<Map>` (tiket MOBILE yang sama dengan tiang, HTTP ke `<alamat>/inspeksi.php`, 422 → `GalatValidasi`); `kAksiInspeksi: Set<String>` = semua action Task 4–7 (sumber tunggal); satu titik pengarah di klien API yang ada: `action ∈ kAksiInspeksi` dan alamat terisi → `InspeksiApi`, selain itu jalur lama. Foto temuan/WO/hartek dikirim dalam paket dengan `sha256` + `ukuranByte`; foto lokal dihapus hanya setelah jawaban memuat `sha256` yang sama. Antrean offline lama dengan payload jalur lama dikirim ulang ke jalur baru dengan `opId` yang sama (idempoten); HP versi di bawah minimum diwajibkan update.

- [ ] **Step 1:** Tes gagal (Dart): `aksi inspeksi + alamat terisi → inspeksi.php; alamat kosong → jalur lama`; `422 menghasilkan GalatValidasi dengan semua field`; `kirim ulang dengan opId sama memakai opId yang sama`; `foto lokal tidak dihapus bila sha256 jawaban beda`; `antrean lama tetap terkirim sesudah peralihan`.
- [ ] **Step 2:** Jalankan `flutter test mobile/test/inspeksi_api_test.dart`. Expected: FAIL.
- [ ] **Step 3:** Implement; tiket/alamat memakai pola `tiket_tiang.dart` dan `AlamatTiang` (jangan menyalin ulang bila bisa dipakai bersama).
- [ ] **Step 4:** Jalankan `flutter test` (seluruh) dan `flutter analyze`. Expected: PASS.

### Task 14: Staging berdampingan dan uji paralel

**Files:** `docs/API-CONTRACT.md`, catatan hasil di bagian bawah plan ini.

- [ ] **Step 1:** Unggah PHP ke API staging (`sisi-api-staging`, lewat TUS; jangan memakai deploy-static-site), set `INSPEKSI_API_URL`, `JEMBATAN_URL` dan config PHP di staging (rahasia tidak lewat chat/kode).
- [ ] **Step 2:** `npm run push:staging` dan `npm run deploy:staging -- "Inspeksi ke Hostinger"`; jalankan `ADMIN_imporInspeksiKeHostinger`, lalu `ADMIN_bandingkanInspeksi` (selisih 0), lalu `ADMIN_pasangPemicuInspeksi`.
- [ ] **Step 3:** Uji paralel: bandingkan `getWoAdmin`, `getWoTim`, `getPetaTemuan`, `getRekapJenisTemuan`, Laporan UP3 / Gaspol / Workplan antara jalur lama dan baru dengan data sama; catat selisih.
- [ ] **Step 4:** Bangun APK staging (`flutter build apk --release --flavor staging --dart-define-from-file=env/staging.json`, nomor build naik), web staging (`npm run zip:staging`, unggah TUS). Master Guswan menguji di lapangan modul demi modul sesuai urutan Task 12; tiap peralihan membekukan tulis jalur lama modul itu.
- [ ] **Step 5:** Uji mundur sekali di staging: kosongkan `INSPEKSI_API_URL` setelah `ADMIN_tarikInspeksi({paksa:true})`, pastikan HP dan laporan kembali memakai Sheet.

### Task 15: Production (HANYA atas perintah Master Guswan)

- [ ] Tidak dikerjakan sebelum Master Guswan memerintahkan. Isi: backup Sheet production, unggah PHP, config, impor + bandingkan (selisih 0), pasang pemicu, naikkan `VERSI_APP_MINIMUM`, rilis APK, peralihan per modul dengan jeda amatan, jalur mundur siap.

## Di luar rencana ini

Pemindahan foto lama ke Hostinger; pemindahan C4A dan antrean UIW; pensiun jalur tulis lama; pemangkasan foto Hostinger setelah diarsip.

## Celah yang ditemukan saat eksekusi (dicatat 25 Nov 2026, untuk dibahas)

Hal yang tidak ada di spec / rencana atau berubah selama pelaksanaan Task 0-7a. Belum diputuskan; tiap butir menyebut dampak dan usulan.

1. **Aksi di luar rencana (wajib sebelum HP dialihkan, Task 13):**
   - `segelSinkronHartek`, `segelSinkronInsJar`, `segelSinkronInsDu` (`0203_SinkronAtomik.js`): segel laporan tim sesudah semua antrean HP diterima.
   - Arsip laporan tim `getArsip*` (`0905_Arsip_Tim.js`).
   - Cache jawaban `getWoTim` per tim (Apps Script); di PHP tidak perlu cache serupa, tetapi perilaku "selisih" perlu dicek.
   Usulan: tambah tugas baru (mis. "Task 7d") sebelum Task 8.
2. **Penulisan balik ke Sheet yang tetap di Apps Script (jembatan Task 8, belum ada):**
   - `db_Gardu` oleh Inspeksi Gardu: merk / kapasitas trafo dan pengukuran terakhir + cover. Sampai jembatan jadi, jawaban membawa `masterGardu:false` / `diterapkan:'TIDAK'`. **Modul Inspeksi Gardu tidak boleh dialihkan sebelum Task 8.**
   - `row_Eksekusi`, `yan_P0` oleh WO tim ROW / YANDAL saat Selesai.
   - Temuan Laporan C4A (`simpanTemuanInspeksi` dengan `c4aId`, `ubahTemuanInspeksi`) dijawab 501 `C4A_DI_APPS_SCRIPT`; juga `jadwalkanSinkronUiw_`.
3. **Foto:**
   - `uploadFotoInsJar`, `uploadFotoInsDu`, `uploadFotoTemuanInspeksi`, `uploadFotoHartek`, `uploadFotoWo` (kirim foto terpisah SESUDAH data tersimpan) tidak dibuat; foto ikut paket. HP yang menambah foto setelah simpan belum punya jalur.
   - Foto lama yang hanya di Drive dijawab `{sumber:'drive', fileId, link}`; klien harus memanggil jalur Apps Script lama untuk menampilkannya.
   - Folder arsip Drive baru `Arsip Hostinger/<jenis>/<yyyy-mm>` berbeda dari struktur foto lama.
4. **Peran:** kode lama mengizinkan `ADMIN_ES` untuk aksi admin temuan / WO; PHP hanya `ADMIN` dan `SUPER` (batasan `izinkanAksi` bersama tiang). Perlu dicek apakah `ADMIN_ES` memakai menu ini.
5. **Penempatan tugas:** `getPetaTemuan`, `getRekapJenisTemuan`, `getFotoPetaTemuan` ada di `0707_TindakLanjut.js` (bersama WO), jadi dikerjakan di Task 7, bukan Task 5.
6. **Pengujian:**
   - Tes PHP memeriksa aturan yang tertulis di kode Apps Script, BELUM perbandingan jalan-ganda Apps Script vs PHP pada data yang sama (uji paralel Task 14).
   - TDD dilanggar sebagian pada Task 5a (kode sebelum tes); diperiksa dengan mutasi.
   - Berkas tes inspeksi sempat tidak ikut `npm test` (diperbaiki).
7. **Data / skema:** kolom ukur dan `kapasitas_kva` bertipe angka hanya pada tabel yang baru dibuat (tabel yang sudah ada tidak diubah otomatis); `''` disimpan sebagai NULL (jawaban tetap `''` lewat `teks()`); pembulatan PHP `round()` bisa beda tipis dari `Math.round`; urutan nama memakai perbandingan huruf kecil, bukan `localeCompare`.
8. **Master:** `ins_salinan_master` hanya terisi lewat impor / tarikan 10 menit; hook dorong seketika saat master berubah (Task 12) belum ada, jadi validasi memakai master yang bisa tertinggal sampai 10 menit.
9. **Pra-ada, bukan dari proyek ini:** `jawaban.php` menolak awalan grup berangka (`p0:`); sudah diperbaiki (perlu diunggah ulang ke API bila production terdampak).


### Celah tambahan dari Task 8 (25 Nov 2026)
- Sisi tim ROW / Yandal di PHP belum ada (getWoTim isi ROW/Yandal, mulaiWo, simpan/ubah/uploadFoto): masih 501 ROW_YANDAL_DI_APPS_SCRIPT. Jembatan sudah siap dan diuji, baru terpakai sesudah porting itu.
- Foto pekerjaan ROW/Yandal baru ada di Hostinger; saat realisasi ditulis ke row_Eksekusi / yan_P0 kolom foto/URL kosong. Putuskan: kirim foto dalam payload, atau perbarui baris sesudah arsip foto.
- Galat permanen dari Apps Script (WO_BUTUH_LAPORAN_UTAMA, SECTION_TIDAK_COCOK) baru tampak sebagai GAGAL sesudah 5 percobaan; HP tidak diberi tahu saat Selesai.


## Hasil Task 14 (25 Nov 2026, staging)
- PHP 28 berkas diunggah ke `public_html/sisi-api-staging` (TUS); `status.php` ok, `inspeksi.php` tanpa tiket = 401. config.php tidak disentuh.
- Backend: `push:staging` + `deploy:staging` @223 ("Inspeksi ke Hostinger (siap uji, flag mati)"): seluruh pohon kerja ikut (inspeksi + perubahan lain yang belum di-deploy: C4A, BA kubikel, ITB tiang, diagnosis). Flag `INSPEKSI_API_URL` belum diisi: perilaku inspeksi sama seperti sebelumnya.
- Web: build base `/sisi-web-staging/` diunggah (71 berkas, config.js server tidak ditimpa).
- BELUM (butuh Master Guswan): isi `jembatan_url` di `sisi-api-staging-config.php`; Script Property `INSPEKSI_API_URL`; jalankan `ADMIN_imporInspeksiKeHostinger` -> `ADMIN_bandingkanInspeksi` (selisih 0) -> `ADMIN_pasangPemicuInspeksi`; uji paralel; APK staging (naikkan nomor build); uji lapangan per modul; uji mundur (`ADMIN_mundurInspeksi`).

### Perbaikan celah Task 8 / 13 (25 Nov 2026)
- Penulisan balik `db_Gardu` selesai: pengukuran terakhir (`UKUR_L` / `UKUR_W`) dan merk / kapasitas trafo (`TRAFO`) dikirim lewat jembatan sesudah commit; `diterapkan` / `masterGardu` mengikuti jawaban Apps Script; gagal = MENUNGGU lalu diulang pemicu 10 menit.
- Temuan C4A selesai: laporan C4A tetap di Sheet (Apps Script), temuan ditulis ke MySQL lewat `simpan_temuan_c4a` / `ubah_temuan_c4a`; HP mengirim temuan ber-`c4aId` ke Apps Script; aksi Laporan C4A tidak ikut pembekuan; pembaca temuan / tindak lanjut di C4A, UIW, lonceng, arsip memakai `barisInspeksi_`.
- Kecocokan payload HP vs PHP: tes kesesuaian skema otomatis (semua kunci skema Apps Script diterima PHP).
