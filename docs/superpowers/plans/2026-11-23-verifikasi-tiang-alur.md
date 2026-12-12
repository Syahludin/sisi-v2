# Verifikasi Tiang: alur baru Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Petugas inspeksi jaringan mengirim data awal tiang, admin memverifikasi (HP atau web) dan memberi nomor berformat baru, tiang terverifikasi terkunci (edit hanya admin lewat tombol Edit).

**Architecture:** Semua aturan ada di API PHP modul tiang (`hosting/sisi-api/`, MySQL; SQLite di tes). Status baru `DATA_AWAL` di `tiang_tiang.status_verifikasi`, kolom baru di tabel yang sama, satu tabel kecil pemetaan awalan. Apps Script hanya menerbitkan tiket (menu baru) dan menyalin skema ke Sheet. HP dan web memakai satu pintu `tiang.php`.

**Tech Stack:** PHP 8.3 (`PHP_BIN='D:\dev\php\php.exe'`, `node --test tests/tiang-php.test.js`), Apps Script (node --test tests/*.test.js), Flutter (`flutter test`, `flutter analyze`), React + node:test (`web/`).

**Spec:** `docs/superpowers/specs/2026-11-23-verifikasi-tiang-alur-design.md`

## Global Constraints

- Production tidak boleh dideploy tanpa perintah Master Guswan; staging hanya bila diminta. **Jangan commit** sampai diminta (aturan Master Guswan); tiap task berhenti di "lapor", bukan commit.
- Kolom aset hasil ITB/GIS (`nama`, `kode_nama_aset`, `lat_aset`, `lng_aset`, `konstruksi_aset`, ...) tidak pernah ditimpa. Nomor lama = `nama`; nomor berformat baru = kolom baru `nomor_tiang`.
- Pola nomor: awalan 3 huruf + 4 angka, lalu `.C####` (cabang) dan `.B####` (tiang), akhiran huruf = sisip, mis. `PLS0001.C0215.B0071A`. Pola sama dengan `uraiNamaTiang_` (`backend/src/modules/11_Aset/1104_Tiang_Itb.js`).
- Tiang kurang dari **5 m** dari tiang lain = berdekatan = akhiran huruf. Kategori tiang baru: `SISIP`, `DOUBLE_GARDU`, `DOUBLE_KOOI`, `LAINNYA` (label: Tiang Sisip, Tiang Double (Gardu), Tiang Double (Kooi), Lain-lain; `LAINNYA` wajib `kategori_lain`).
- Petugas: hanya jenis tim inspeksi jaringan, menu baru `OPS_TIANG_DATA_AWAL`; nomor tiang tampil, tidak bisa diisi. Menu `OPS_VERIFIKASI_TIANG` tetap ADMIN / SUPER.
- Foto web tanpa watermark, sisi terpanjang maks 1600 px, maks 2 MB (aturan server `FOTO_SISI_MAKS`, `FOTO_MAKS_BYTE`). Tiang `TERVERIFIKASI` tidak bisa ditulis petugas.
- Setiap perubahan admin pada tiang terverifikasi dicatat lewat `catatAuditTiang`. Peta hanya `TERVERIFIKASI` (sudah demikian di `aksiGetPetaTiang`).

## Review Focus

1. Dua petugas / dua usulan sekaligus mengambil huruf sisip yang sama: usulan dihitung ulang saat admin menyimpan, bentrok = ditolak `NOMOR_TIANG_SUDAH_ADA`.
2. Tiang tanpa koordinat (belum ada GPS dan koordinat aset kosong): usulan `null` dengan alasan, bukan galat.
3. Awalan jalur belum ada di `tiang_awalan`: usulan tetap jalan dari nomor referensi, peringatan "awalan belum dipetakan", tidak menggagalkan simpan.
4. Kirim ulang data awal (jaringan putus, `opId` sama) tidak membuat tiang baru ganda; petugas lain tidak bisa menimpa `DATA_AWAL` orang lain.
5. Huruf sisip habis `Z`: lanjut `AA`; tiang terdekat tidak boleh dirinya sendiri; nomor lama (`nama`) tidak berubah setelah penomoran.

---

### Task 1: Skema (kolom, status, tabel awalan)

**Files:**
- Modify: `hosting/sisi-api/tiang_lib.php` (`TIANG_KOLOM`, `TIANG_KUNCI`, `SKEMA_TIANG_VERSI` '4' -> '5')
- Modify: `backend/src/modules/11_Aset/1102_Tiang_Master.js` (`TIANG_HEADER_`)
- Test: `tests/tiang-php.test.js`, `tests/tiangMaster.test.js`

**Interfaces:**
- Produces: kolom `tiang_tiang`: `nomor_tiang`, `nomor_usulan`, `kategori_tiang`, `kategori_lain`, `ref_sebelum_id`, `ref_sesudah_id`, `perlu_review` (0/1), `data_awal_oleh`, `data_awal_pada`. Tabel `tiang_awalan` (`awalan`, `penyulang`, `aktif`, `revision`, `diubah_pada`, `diubah_oleh`; kunci `awalan`). Nilai status baru `DATA_AWAL`.

- [ ] **Step 1: Failing test** di `tests/tiang-php.test.js`: `skema v5: kolom baru dan tiang_awalan ada, tabel lama naik versi` memeriksa `PRAGMA table_info(tiang_tiang)` memuat sembilan kolom di atas dan `tiang_awalan` ada. Di `tests/tiangMaster.test.js` pertahankan tes paritas header Sheet = `TIANG_KOLOM` (harus ikut gagal sampai Step 3).
- [ ] **Step 2: Run** `PHP_BIN='D:\dev\php\php.exe' node --test tests/tiang-php.test.js tests/tiangMaster.test.js` -> FAIL.
- [ ] **Step 3: Implement** tambah kolom di `TIANG_KOLOM['tiang_tiang']` (akhir daftar) dan tabel `tiang_awalan` (+ `TIANG_KUNCI`), samakan `TIANG_HEADER_.db_Tiang` dan tambah header tab `db_Tiang_Awalan` di `1102_Tiang_Master.js`; naikkan `SKEMA_TIANG_VERSI`. Migrasi kolom otomatis lewat logika "tambahkan di belakang" yang sudah ada.
- [ ] **Step 4: Run** perintah Step 2 -> PASS. Lapor, jangan commit.

### Task 2: Penomoran tiang (usulan)

**Files:**
- Create: `hosting/sisi-api/tiang_nomor.php` (di-`require` dari `tiang_lib.php`)
- Test: `tests/tiang-php.test.js`

**Interfaces:**
- Produces:
  - `pecahNomorTiang(string $nomor): ?array` -> `['awalan' => 'PLS0001', 'segmen' => ['C0215', 'B0071'], 'sisip' => 'A']`, `null` bila tidak berpola.
  - `hurufSisipBerikut(array $terpakai): string` -> `A`..`Z`, lalu `AA`..
  - `kodeCabangBerikut(PDO $pdo, string $awalan): string` -> `C####` berikutnya yang belum terpakai di awalan itu.
  - `usulNomorTiang(PDO $pdo, array $tiang): array` -> `['nomor' => ?string, 'sisip' => bool, 'terdekatId' => ?string, 'jarakM' => ?float, 'peringatan' => string]`. `$tiang` memuat `tiang_id`, `lat`, `lng`, `kategori_tiang`, `ref_sebelum_id`, `ref_sesudah_id`.
- Consumes: `jarakMeter()` dan `koordinatTerdaftar()` dari `tiang_lib.php`; konstanta baru `TIANG_JARAK_DEKAT_M = 5`.

- [ ] **Step 1: Failing tests** (nama dan assertion):
  - `pecahNomorTiang: PLS0001.C0215.B0071A` -> awalan `PLS0001`, segmen `['C0215','B0071']`, sisip `A`; `TB0397` -> `null`.
  - `hurufSisipBerikut: ['A','B']` -> `C`; `[]` -> `A`; 26 huruf terpakai -> `AA`.
  - `usulNomorTiang: tiang 3 m dari B0071 (belum ada sisip)` -> nomor `PLS0001.C0215.B0071A`, `jarakM < 5`; bila `B0071A` sudah ada -> `...B0071B`.
  - `usulNomorTiang: tiang 20 m dari tiang lain, kategori SISIP, ref_sebelum B0071` -> `...B0071A` dari referensi; tanpa referensi dan tanpa tetangga -> `nomor === null`, `peringatan` terisi.
  - `usulNomorTiang: tidak menghitung dirinya sendiri` dan `tanpa koordinat -> nomor null, tanpa galat`.
- [ ] **Step 2: Run** `... node --test tests/tiang-php.test.js` -> FAIL (fungsi belum ada).
- [ ] **Step 3: Implement** keempat fungsi. Tetangga = tiang `aktif` terdekat selain dirinya dengan koordinat lapangan, kalau kosong koordinat aset; dasar nomor = `nomor_tiang` tetangga, kalau kosong `nama` tetangga bila `pecahNomorTiang` berhasil (akhiran sisip dibuang, lalu huruf berikut dicari di semua `nomor_tiang` / `nama` dengan dasar yang sama).
- [ ] **Step 4: Run** -> PASS. Lapor.

### Task 3: Aksi petugas (data awal, tiang baru) dan izin peran

**Files:**
- Modify: `hosting/sisi-api/tiang_lib.php` (`izinkanAksi`)
- Modify: `hosting/sisi-api/tiang_aksi_tulis.php` (tambah `aksiKirimDataAwalTiang`, daftar aksi; bagi `aksiSimpanVerifikasiTiang` menjadi inti bersama)
- Modify: `hosting/sisi-api/tiang_aksi_baca.php` (tambah `aksiGetTiangDataAwal`)
- Test: `tests/tiang-php.test.js`

**Interfaces:**
- Consumes: kolom Task 1.
- Produces: aksi `kirimDataAwalTiang` (menu `OPS_TIANG_DATA_AWAL`, `'ubah' => true`, `'petugas' => true`) dengan data seperti `skemaTiangSimpan()` tanpa `nomorTiang` / `statusVerifikasi`, ditambah `kategoriTiang`, `kategoriLain`, `refSebelumId`, `refSesudahId` (wajib untuk tiang baru, `tiangId` kosong). Aksi `getTiangDataAwal` (menu sama, baca): `{ kode?, cari? }` -> `{ tiang: [{ tiangId, nama, nomorTiang, status, lat, lng, perluReview }] }`. `izinkanAksi` mengizinkan peran `PETUGAS` hanya bila `$def['petugas'] === true` dan menu ada di tiket.

- [ ] **Step 1: Failing tests:**
  - `petugas: kirimDataAwalTiang untuk tiang ITB -> status DATA_AWAL, data_awal_oleh = petugas, nomor_tiang tidak berubah`.
  - `petugas: tiang baru wajib kategori dan referensi; LAINNYA tanpa kategoriLain ditolak 422; hasilnya BARU-nnnn, perlu_review = 1`.
  - `petugas ditolak: TERVERIFIKASI -> 409 TIANG_SUDAH_TERVERIFIKASI; DATA_AWAL milik petugas lain -> 409 DATA_AWAL_MILIK_LAIN; kirim ulang petugas yang sama menimpa`.
  - `petugas ditolak untuk aksi admin (simpanVerifikasiTiang, getVerifikasiTiang) -> 403 AKSES_DITOLAK`; petugas tanpa menu baru di tiket -> 403.
  - `opId sama dua kali -> satu tiang saja` (Review Focus 4).
- [ ] **Step 2: Run** -> FAIL.
- [ ] **Step 3: Implement:** ubah `izinkanAksi` (peran `PETUGAS` + `petugas` flag); ekstrak inti simpan dari `aksiSimpanVerifikasiTiang` ke satu fungsi yang menerima status akhir dan `$petugas` (petugas: status dipaksa `DATA_AWAL`, `nomor_tiang` dan `status` kiriman diabaikan, guard di atas). `aksiGetTiangDataAwal` hanya mengembalikan baris `aktif`, tanpa sirkuit.
- [ ] **Step 4: Run** -> PASS. Lapor.

### Task 4: Aksi admin (antrean, usulan nomor, kunci, verifikasi dengan nomor)

**Files:**
- Modify: `hosting/sisi-api/tiang_aksi_tulis.php`, `hosting/sisi-api/tiang_aksi_baca.php`
- Test: `tests/tiang-php.test.js`

**Interfaces:**
- Consumes: `usulNomorTiang` (Task 2), inti simpan (Task 3).
- Produces: `getAntrianTiang` (menu `OPS_VERIFIKASI_TIANG`, baca) -> `{ tiang: [{ tiangId, nama, nomorUsulan, perluReview, kategoriTiang, dataAwalOleh, dataAwalPada }] }`; `getUsulNomorTiang { tiangId }` -> hasil `usulNomorTiang` + `kodeCabangBerikut`; `simpanVerifikasiTiang` menerima `nomorTiang` (string, pola `pecahNomorTiang` atau kosong untuk menyimpan tanpa nomor). `tiangKeApi` (baca) menambah `nomorTiang`, `kategoriTiang`, `perluReview`, `terkunci` (true bila `TERVERIFIKASI`).

- [ ] **Step 1: Failing tests:**
  - `admin: verifikasi DATA_AWAL dengan nomorTiang -> TERVERIFIKASI, nomor_tiang terisi, perlu_review 0, nama (ITB) tidak berubah, tiang muncul di getPetaTiang`.
  - `admin: nomorTiang yang sudah dipakai tiang lain -> 409 NOMOR_TIANG_SUDAH_ADA` dan `nomor tidak berpola -> 422`.
  - `admin: edit tiang TERVERIFIKASI tetap boleh, tercatat di tiang_audit dengan kolom yang berubah`.
  - `getAntrianTiang hanya DATA_AWAL / perlu_review, urut data_awal_pada`; `getTiangJalur / tiangKeApi memuat terkunci`.
  - `getUsulNomorTiang: awalan belum dipetakan -> nomor dari referensi + peringatan "awalan belum dipetakan"` (Review Focus 3).
- [ ] **Step 2: Run** -> FAIL.
- [ ] **Step 3: Implement** sesuai Interfaces; pemeriksaan bentrok nomor di dalam `denganOperasi` yang sama dengan simpan.
- [ ] **Step 4: Run** -> PASS. Lapor.

### Task 5: Apps Script (tiket, menu, akses, pemetaan awalan)

**Files:**
- Modify: `backend/src/modules/02_Sistem/0205_Mysql.js` (`MYSQL_MENU_TIANG_`)
- Modify: `docs/db_Menu.tsv`, `docs/db_Akses.tsv`
- Modify: `backend/src/modules/11_Aset/1102_Tiang_Master.js` (fungsi admin `ADMIN_isiAwalanTiang`)
- Test: `tests/tiangHostinger.test.js`

**Interfaces:**
- Produces: menu `OPS_TIANG_DATA_AWAL` (platform MOBILE, aksi UBAH untuk petugas inspeksi jaringan); `ADMIN_isiAwalanTiang(daftar: Array<{awalan: string, penyulang: string}>)` menulis `db_Tiang_Awalan` dan `tiang_awalan` (lewat jalur salin yang ada).

- [ ] **Step 1: Failing test:** `tiketMobileMysql_: petugas inspeksi jaringan menerima m = [OPS_TIANG_DATA_AWAL], t = [OPS_TIANG_DATA_AWAL]; admin tetap m berisi OPS_VERIFIKASI_TIANG`; `petugas tim lain tidak menerima menu itu`; `ADMIN_isiAwalanTiang menolak awalan bukan 3 huruf + 4 angka`.
- [ ] **Step 2: Run** `node --test tests/tiangHostinger.test.js` -> FAIL.
- [ ] **Step 3: Implement** tambah kode menu ke `MYSQL_MENU_TIANG_`; baris menu + akses (ikuti kolom `db_Menu.tsv` yang ada, versi mengikuti konvensi file); fungsi `ADMIN_isiAwalanTiang` dengan validasi pola `^[A-Z]{3}\d{4}$`.
- [ ] **Step 4: Run** `npm test` -> PASS (semua suite). Lapor.

### Task 6: HP petugas (menu, daftar tiang, form data awal, tiang baru)

**Files:**
- Modify: `mobile/lib/features/tiang/tiang_model.dart` (`KategoriTiang`, kolom model), `tiang_repository.dart`, `tiang_form_screen.dart` (mode petugas), `draf_tiang.dart` (menu draf per mode), `mobile/lib/features/operasi/katalog_operasi.dart`, `operasi_screen.dart`
- Create: `mobile/lib/features/tiang/tiang_data_awal_screen.dart`
- Test: `mobile/test/tiang_test.dart`

**Interfaces:**
- Produces: `enum KategoriTiang { sisip, doubleGardu, doubleKooi, lainnya }` dengan `kode` (`SISIP`, `DOUBLE_GARDU`, `DOUBLE_KOOI`, `LAINNYA`) dan `label`; `TiangFormScreen(modePetugas: bool)`; `TiangDataAwalScreen` (daftar `getTiangDataAwal`, cari, tombol "Tiang baru").

- [ ] **Step 1: Failing tests** di `mobile/test/tiang_test.dart`: `KategoriTiang.label dan kode`; `payload data awal tidak memuat nomorTiang maupun statusVerifikasi`; `tiang baru: LAINNYA tanpa kategoriLain tidak valid, referensi sebelum / sesudah wajib`; `nomor tiang tampil dan tidak bisa diubah di mode petugas`; `tiang TERVERIFIKASI tidak punya tombol kirim di mode petugas`.
- [ ] **Step 2: Run** `flutter test test/tiang_test.dart` -> FAIL.
- [ ] **Step 3: Implement** form yang sama (tanpa menulis ulang isian sirkuit) dengan `modePetugas`: kolom nomor read-only ("menunggu nomor dari admin" bila kosong), bagian kategori + referensi hanya untuk tiang baru, kirim lewat draf (`DrafTiang`) ke `kirimDataAwalTiang`. Menu masuk lewat katalog operasi dengan kode `OPS_TIANG_DATA_AWAL`.
- [ ] **Step 4: Run** `flutter test` dan `flutter analyze` -> PASS / bersih. Lapor.

### Task 7: HP admin (detail baca-saja, Edit, antrean, nomor usulan)

**Files:**
- Modify: `mobile/lib/features/tiang/tiang_form_screen.dart`, `verifikasi_tiang_screen.dart`, `jalur_tiang_screen.dart`, `tiang_repository.dart`, `tiang_model.dart`
- Test: `mobile/test/tiang_test.dart`

**Interfaces:**
- Consumes: `getAntrianTiang`, `getUsulNomorTiang`, `terkunci` (Task 4).
- Produces: `TiangFormScreen(bacaSaja: bool)`; tiang `terkunci` dibuka dengan `bacaSaja = true`, tombol Edit mengubahnya ke `false` (hanya bila menu `t` memuat `OPS_VERIFIKASI_TIANG`).

- [ ] **Step 1: Failing tests:** `tiang terkunci dibuka baca-saja, Edit membuka isian`; `nomor usulan terisi di kolom nomor, admin bisa mengubah`; `antrean memuat hanya DATA_AWAL`; `simpan tanpa nomor berpola ditolak di klien`.
- [ ] **Step 2: Run** `flutter test test/tiang_test.dart` -> FAIL.
- [ ] **Step 3: Implement** mode baca-saja (semua kolom disabled, tampilan detail), tab "Menunggu verifikasi" di `verifikasi_tiang_screen.dart`, pengambilan usulan saat form admin dibuka untuk `DATA_AWAL`.
- [ ] **Step 4: Run** `flutter test`, `flutter analyze` -> PASS. Lapor.

### Task 8: Web admin (antrean, detail, edit, foto, koordinat, nomor)

**Files:**
- Modify: `web/src/pages/VerifikasiTiang.jsx`, `web/src/tiang.js`, `web/src/pages/verifikasiTiang.css`
- Create: `web/src/pages/verifikasiTiang/DetailTiang.jsx`, `web/src/pages/verifikasiTiang/FormTiang.jsx`
- Test: `web/test/tiang.test.js`

**Interfaces:**
- Consumes: `getAntrianTiang`, `getTiangJalur`, `getUsulNomorTiang`, `simpanVerifikasiTiang`, `getFotoTiang`.
- Produces: `bentukPayloadVerifikasi(isian): object` dan `kecilkanFoto(file: File, maksSisi = 1600): Promise<Blob>` di `tiang.js`.

- [ ] **Step 1: Failing tests** di `web/test/tiang.test.js`: `bentukPayloadVerifikasi memuat nomorTiang dan koordinat tanpa dasar watermark`; `saringTiang: antrean DATA_AWAL`; `tiang terkunci: detail baca-saja, hanya tombol Edit membuka form` (logika murni `bolehEdit(tiang, aksi)`); `kecilkanFoto: sisi terpanjang <= 1600`.
- [ ] **Step 2: Run** `npm --prefix web test` -> FAIL.
- [ ] **Step 3: Implement** tab "Menunggu verifikasi" (antrean) di halaman, detail baca-saja + tombol Edit (hanya akses UBAH), form dengan nomor usulan yang bisa diubah, penggantian foto (`kecilkanFoto`, tanpa watermark) dan koordinat (input + pemilih peta yang sudah ada bila ada).
- [ ] **Step 4: Run** `npm --prefix web test` dan `npm --prefix web run build` -> PASS. Lapor.

### Task 9: Rilis staging (hanya bila diminta)

**Files:** tidak ada berkas baru; ikuti `docs/runbook-tiang-hostinger.md`.

- [ ] **Step 1:** Jalankan `npm test`, `npm --prefix web test`, `flutter test`, `flutter analyze` -> semua lulus.
- [ ] **Step 2:** Atas perintah Master Guswan: deploy backend staging (`npm run deploy:staging -- "<deskripsi>"`), unggah zip `hosting/sisi-api` ke `sisi-api-staging`, jalankan `ADMIN_isiAwalanTiang` dengan pemetaan awalan dari Master Guswan, build web staging dan unggah. APK baru hanya dibangun bila diminta.
- [ ] **Step 3:** Uji lapangan staging: petugas kirim data awal -> admin (HP lalu web) memberi nomor + verifikasi -> tiang muncul di peta -> tiang terkunci baca-saja, Edit hanya admin.
