# Penamaan Tiang Baru — Rencana Pelaksanaan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (native) — kerjakan berurutan, satu task satu siklus tes.

**Goal:** Nomor tiang baru berformat `<Penyulang>.<JALUR>-<JURUSAN>.<NOMOR><SISIP>` (contoh `BIKANG.0001-A.0071`) dipakai di PHP, Apps Script, web, dan HP, tanpa kehilangan nomor lama.

**Architecture:** Satu daftar vektor uji (JSON) menjadi sumber kebenaran pola; PHP memegang logika runtime (Hostinger), Apps Script dan web/HP memakai aturan yang sama. Nomor lama disimpan di `nomor_lama`, nomor baru dihitung sekali saat migrasi dan saat verifikasi tiang tanpa nomor.

**Tech Stack:** PHP 8 (Hostinger MySQL), Apps Script (V8), React 18 + Vite (web admin), Flutter (HP), Node test runner.

**Spec:** `docs/superpowers/specs/2026-12-09-penamaan-tiang-baru-design.md`

## Global Constraints

- Pola baru: `^[A-Z][A-Z0-9]{2,11}\.\d{4}-[A-D]\.\d{4}(?:[A-Z]{1,2})?$` — huruf besar, tanpa spasi, 4 digit per blok.
- Pola lama WAJIB tetap terbaca: `^([A-Z]{3}\d{4})((?:\.[A-Z]\d{4})*)([A-Z]{1,2})?$`.
- Token penyulang & nomor jalur **dibekukan** di tabel (`tiang_penyulang`, `tiang_jalur_nomor`); ganti nama penyulang tidak mengubah nomor.
- Nomor tidak boleh berubah setelah `status_verifikasi = 'TERVERIFIKASI'`; koreksi hanya lewat `gantiNomorTiang` + alasan + audit.
- Semua tes repo lulus: `npm run test` (root) dan `npm run test:web`.
- Tidak ada perubahan pada arti `A/B/C/D` di luar jurusan/cabang.

## Review Focus

1. Penyulang dengan nama mirip (`SUKA BARU` vs `SUKABARU`) — dua token harus tetap berbeda, tidak boleh saling menimpa nomor.
2. Tiang tanpa penyulang/jalur jelas — tidak boleh mendapat nomor karangan; nomor lama tetap tampil.
3. Nomor lama berakhiran sisip (`B0071A`) — saat dipetakan ke format baru, huruf sisip harus ikut, bukan hilang.
4. Nomor jalur/jurusan penuh (9999 tiang pada satu jurusan) — harus ditolak dengan pesan jelas, bukan dipotong.
5. Nomor ganda dari dua petugas bersamaan — server menolak yang kedua (`NOMOR_TIANG_SUDAH_ADA`), bukan menimpa.

---

### Task 1: Vektor uji bersama

**Files:**
- Create: `tests/fixtures/nomorTiangBaru.json`
- Create: `tests/nomorTiangBaru.test.js`
- Modify: `package.json` (daftar tes)

**Interfaces:**
- Produces: `vektor = [{ lama, baru, jalur, jurusan, nomor, sisip, token, tolak }]` dipakai Task 2–7.

- [ ] **Step 1: Tulis berkas vektor** berisi minimal 10 contoh: `PLS0001.C0215.B0071` -> `BIKANG.0001-A.0071`; `B0071A` -> `…0071A`; `PUDING BESAR` -> token `PUDINGBESAR`; `tanpa penyulang` -> `baru: null`; `BIKANG.0001-E.0001` -> `tolak`.
- [ ] **Step 2: Tulis tes** yang memastikan berkas vektor valid JSON, tiap `baru` cocok pola, tiap `tolak` TIDAK cocok pola.
- [ ] **Step 3: Jalankan** `node --test tests/nomorTiangBaru.test.js` -> GAGAL bila berkas belum ada/format salah.
- [ ] **Step 4: Perbaiki berkas** sampai tes lulus; `npm run test` tetap 863 lulus.

### Task 2: Pustaka nomor di PHP

**Files:**
- Modify: `hosting/sisi-api/tiang_nomor.php`
- Create: `tests/nomorTiangPhp.test.js`

**Interfaces:**
- Produces (PHP): `tokenPenyulang(string $nama): string`, `bentukNomorTiang(string $token, string $jalur, string $jurusan, int $nomor, string $sisip = ''): string`, `kunciNomorTiang(string $nomor): ?string`, `pecahNomorTiangBaru(string $nomor): ?array`, `usulNomorBaru(array $nomorSekitar, array $nomorDekat, string $token, string $induk = '', string $arah = ''): string` (aturan lengkap di spec §2.1; penuh = `TiangGalat(422, 'NOMOR_TIANG_PENUH')`).
- Consumes: vektor Task 1.

- [ ] **Step 1: Tulis tes Node** yang membaca `tiang_nomor.php` dan memastikan: pola regex baru **identik** dengan pola di vektor/spec; kelima fungsi ada; `tokenPenyulang('Puding Besar')` tertulis menghasilkan `PUDINGBESAR` (uji perilaku dilakukan di JS kembar, lihat Step 3).
- [ ] **Step 2: Jalankan** `node --test tests/nomorTiangPhp.test.js` -> GAGAL (fungsi belum ada).
- [ ] **Step 3: Tulis fungsi PHP + kembarannya di `tests/nomorTiangBaru.test.js`** (salinan aturan dalam JS untuk menguji perilaku vektor), jalankan sampai lulus.
- [ ] **Step 4: Verifikasi teks PHP** dengan `php -l` bila php tersedia; bila tidak, catat "belum di-lint lokal" dan andalkan uji 401 di staging setelah unggah (Task 8).

### Task 3: Skema & migrasi nomor

**Files:**
- Modify: `hosting/sisi-api/tiang_lib.php` (SKEMA_TIANG_VERSI -> '10', tabel `tiang_penyulang`, `tiang_jalur_nomor`, kolom `nomor_lama`, indeks unik `nomor_kunci`)
- Modify: `hosting/sisi-api/tiang_aksi_tulis.php` (aksi `migrasiNomorTiang`, `gantiNomorTiang`)
- Create: `tests/migrasiNomorTiang.test.js`

**Interfaces:**
- Produces: aksi `migrasiNomorTiang { ulang?: bool }` -> `{ token: n, jalur: n, dinomori: n, dilewati: n, bentrok: [] }`; aksi `gantiNomorTiang { tiangId, nomorBaru, alasan }`.

- [ ] **Step 1: Tes** memastikan: skema versi naik; indeks unik memakai `nomor_kunci`; `gantiNomorTiang` menolak tanpa alasan dan menolak status bukan TERVERIFIKASI/TIDAK_DITEMUKAN; `migrasiNomorTiang` idempoten (`ulang: true` tidak menggandakan token/jalur).
- [ ] **Step 2: Jalankan** -> GAGAL.
- [ ] **Step 3: Implementasi** tabel + kolom + dua aksi + audit `TIANG_NOMOR_GANTI`; token bentrok diberi sufiks angka dan dicatat.
- [ ] **Step 4: Jalankan** tes + `npm run test` lulus.

### Task 4: Validasi simpan & baca PHP

**Files:**
- Modify: `hosting/sisi-api/tiang_aksi_tulis.php` (`skemaTiangSimpan`, `simpanVerifikasiTiangInti`)
- Modify: `hosting/sisi-api/tiang_aksi_baca.php` (`tiangKeApi`, `aksiGetUsulNomorTiang`)

**Interfaces:**
- Produces: jawaban tiang menambah `nomorLama`, `tokenPenyulang`; `getUsulNomorTiang` mengembalikan format baru.

- [ ] **Step 1: Tes** memastikan: simpan menerima pola baru **dan** pola lama; nomor pola lama yang diubah ke pola baru menyimpan `nomor_lama`; nomor duplikat -> `422 NOMOR_TIANG_SUDAH_ADA`; usul nomor berbentuk pola baru.
- [ ] **Step 2: Jalankan** -> GAGAL.
- [ ] **Step 3: Implementasi** validasi + penyimpanan `nomor_lama` + usul baru (nomor terakhir + 1; jarak <5 m -> huruf sisip).
- [ ] **Step 4: Jalankan** tes + suite root lulus.

### Task 5: Apps Script parity

**Files:**
- Modify: `backend/src/modules/11_Aset/1104_Tiang_Itb.js`
- Create: `tests/nomorTiangAppsScript.test.js`

**Interfaces:**
- Produces: `uraiNamaTiang_` mengenali pola baru (sisip tetap), `bentukNomorTiang_`, `usulNomorBaru_`, aksi admin `ADMIN_migrasiNomorTiang()`.

- [ ] **Step 1: Tes** memastikan fungsi baru ada dan regex di Apps Script sama dengan PHP (dibandingkan sebagai teks) serta vektor Task 1 diterima.
- [ ] **Step 2: Jalankan** -> GAGAL.
- [ ] **Step 3: Implementasi**; pola lama tetap dikenali lebih dulu agar data lama tidak pecah.
- [ ] **Step 4: Jalankan** `npm run test` lulus.

### Task 6: Web admin

**Files:**
- Modify: `web/src/tiang.js`
- Modify: `web/src/pages/verifikasiTiang/DetailTiang.jsx`
- Create: `web/test/nomorTiangBaru.test.js`

**Interfaces:**
- Produces (JS): `POLA_NOMOR_BARU`, `uraiNomorTiangBaru`, `nomorTampil(t)` (baru bila ada, selain itu lama), `nomorLamaTeks(t)`.

- [ ] **Step 1: Tes** memastikan vektor Task 1 lulus di JS, `nomorTampil` memilih nomor baru, dan `cekIsianTiang` menolak nomor berpola baru yang salah.
- [ ] **Step 2: Jalankan** `npm run test:web` -> GAGAL.
- [ ] **Step 3: Implementasi** validasi + tampilan "Nomor lama" di form dan daftar tiang.
- [ ] **Step 4: Jalankan** `npm run test:web` lulus (>= 270).

### Task 7: Aplikasi HP

**Files:**
- Modify: `mobile/lib/features/tiang/tiang_model.dart`
- Modify: `mobile/lib/features/tiang/tiang_form_screen.dart`
- Create: `mobile/test/nomor_tiang_baru_test.dart`

**Interfaces:**
- Produces: `nomorTampil`, `nomorLama` pada model; validasi pola baru di form.

- [ ] **Step 1: Tes Dart** memakai vektor yang sama (disalin ke `mobile/test/fixtures/`).
- [ ] **Step 2: Jalankan** `flutter test test/nomor_tiang_baru_test.dart` -> GAGAL.
- [ ] **Step 3: Implementasi**; usul nomor dari server tetap dipakai apa adanya.
- [ ] **Step 4: Jalankan** `flutter analyze` bersih + tes lulus.

### Task 8: Migrasi staging lalu production

**Files:**
- Modify: `docs/pratinjau-mingguan/2026-12-05.md`

- [ ] **Step 1: Unggah PHP** ke `sisi-api-staging` (TUS), cek endpoint 401 (parse sehat) dan ukuran berkas.
- [ ] **Step 2: Ketua jalankan** `ADMIN_migrasiNomorTiang()` di Apps Script staging; catat angka token/jalur/dinomori/dilewati/bentrok.
- [ ] **Step 3: Bandingkan** sampel 20 tiang staging (nomor baru, nomor lama, penyulang) terhadap MySQL.
- [ ] **Step 4: Setelah Ketua setuju**, ulangi di production; catat hasil di `docs/pratinjau-mingguan/2026-12-05.md`.
- [ ] **Step 5: Build APK staging**, Ketua uji satu verifikasi tiang (nomor usul baru tampil, nomor lama terlihat).
