# BA Konstruksi Beton + Kubikel (Backend) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Backend (Apps Script) mendukung konstruksi Beton + kubikel incoming/outgoing di BA Pengoperasian dan Penggantian Trafo, jenis BA baru Pemeriksaan Kubikel, kapasitas 1250 kVA.

**Architecture:** Kolom baru disisipkan di `REKAP_BA_HEADER_` / `DB_GARDU_HEADER_DASAR_` (struktur dikunci, dimigrasi menurut nama). Aturan wajib foto/isian dan pemetaan master jadi fungsi murni di `40_BA_Gardu.js`, dipakai oleh simpan, ubah, dan `updateMasterGarduBa_`. Slot foto statis = gabungan semua slot (kubikel `wajib: false`); kewajiban dihitung dinamis oleh `wajibFotoBa_`.

**Tech Stack:** Google Apps Script (clasp), tes `node --test tests/backend.test.js` (stub sheet, pola tes BA v1.0.46 di `tests/backend.test.js:7503`).

**Spec:** `docs/superpowers/specs/2026-11-19-ba-kubikel-design.md`. Web, PDF engine, dan aplikasi HP = rencana terpisah sesudah backend lulus di staging.

## Global Constraints
- Konstruksi: `['Portal', 'Cantol', 'Beton']`. Kapasitas: backend sudah `max: 5000` (1250 hanya perlu di web).
- Struktur sheet dikunci; kolom baru DISISIPKAN, bukan di ujung. Jumlah: Rekap_BA 112 -> **134**, `DB_GARDU_HEADER_DASAR_` 89 -> **95**, `DB_GARDU_HEADER_` 228 -> **234**.
- Nama kolom Rekap_BA baru (urutan sisip):
  - setelah `Tahun PHB-TR`: `Merk Kubikel Incoming`, `Nomor Seri Kubikel Incoming`, `Tahun Kubikel Incoming`, `Merk Kubikel Outgoing`, `Nomor Seri Kubikel Outgoing`, `Tahun Kubikel Outgoing`.
  - setelah `Nama Peralatan Sesudah`: `Konstruksi Sesudah`.
  - setelah `Tahun PHB-TR Sesudah`: `Kubikel Diganti`, lalu enam kolom kubikel yang sama berakhiran ` Sesudah` (mis. `Merk Kubikel Incoming Sesudah`).
  - setelah `Foto Box PHB-TR`: `Foto Nameplate Kubikel Incoming`, `Foto Nameplate Kubikel Outgoing`, `Foto Kubikel Incoming`, `Foto Kubikel Outgoing`.
  - setelah `Foto Box PHB-TR Sesudah`: empat kolom foto yang sama berakhiran ` Sesudah`.
- db_Gardu: enam kolom data kubikel (tanpa foto, tanpa Sesudah) setelah `Tahun PHB-TR`.
- Slot foto (kunci): `NAMEPLATE_KUBIKEL_INCOMING|OUTGOING`, `FOTO_KUBIKEL_INCOMING|OUTGOING`, dan versi `_SESUDAH`.
- Kunci API (camelCase): `konstruksiSesudah`, `kubikelDiganti` (bool), `merk|seri|tahun` + `KubikelIncoming|KubikelOutgoing` (+ `Sesudah`), mis. `merkKubikelIncomingSesudah`.
- Jenis BA baru: `'Pemeriksaan Kubikel'` (Jenis Peralatan `TRAFO`, hanya gardu Beton, master tidak berubah). Jalur PDF `/v2/ba/pemeriksaan-kubikel`, awalan `BA-Pemeriksaan-Kubikel-`.
- Jangan commit / deploy production tanpa perintah pengguna. Staging boleh.

## Review Focus
1. Gardu lama Portal/Cantol: perilaku Pengoperasian/Penggantian/Pemeriksaan Trafo tidak berubah sama sekali (foto PHB tetap wajib, kolom kubikel kosong).
2. Beton -> Portal dan Portal -> Beton: kolom keluarga yang tidak dipakai di master dikosongkan, riwayat Rekap_BA tetap lengkap.
3. Gardu Beton tanpa data kubikel (gardu lama): Penggantian tanpa ganti kubikel tidak boleh gagal; sebelum diambil dari master (boleh kosong).
4. `Kubikel Diganti` = YA tanpa isian/foto sesudah ditolak; TIDAK dengan isian sesudah diabaikan.
5. Pemeriksaan Kubikel pada gardu non-Beton ditolak.
6. Migrasi: sheet yang sudah sesuai = tidak menulis; kolom asing / judul ganda = batal tanpa menulis.

---

### Task 1: Header + migrasi Rekap_BA

**Files:** Modify `backend/src/modules/30_Gardu.js` (header, `ADMIN_rombakRekapBa`), `tests/backend.test.js:3974-3985`.

**Interfaces:** Produces `REKAP_BA_HEADER_` (134), `DB_GARDU_HEADER_DASAR_` (95), `DB_GARDU_HEADER_` (234); `ADMIN_rombakRekapBa(): {status: 'OK'|'SUDAH'|'BATAL', baris?, tambah?}`; `susunUlangMenurutNama_(sh, header): {status, baris, tambah, asing, ganda}` (helper baru, dipakai `ADMIN_rombakRekapBa`; `ADMIN_rombakDbGardu` dibiarkan).

- [ ] **Step 1:** Perbarui tes struktur (`[134, 95, 234, 9]`) dan tambah assert posisi: `REKAP_BA_HEADER_[idx('Tahun PHB-TR')+1] === 'Merk Kubikel Incoming'`, `'Konstruksi Sesudah'` tepat setelah `'Nama Peralatan Sesudah'`, `'Kubikel Diganti'` tepat setelah `'Tahun PHB-TR Sesudah'`, db_Gardu `'Tahun Kubikel Outgoing'` mendahului `'Kepemilikan'`.
- [ ] **Step 2:** Tes `ADMIN_rombakRekapBa`: sheet berisi header lama + 2 baris -> setelah jalan, header = konstanta, isi tiap baris ikut kolomnya (assert nilai `'Merk PHB-TR'` tetap), kolom baru kosong; jalan kedua = `{status: 'SUDAH'}`; sheet dengan kolom asing `'Xyz'` = `{status: 'BATAL'}` dan sheet tidak berubah. Jalankan: `node --test tests/backend.test.js` -> FAIL.
- [ ] **Step 3:** Sisipkan kolom di literal header sesuai Global Constraints; implement `susunUlangMenurutNama_` (pola `ADMIN_rombakDbGardu` `30_Gardu.js:559`: tolak asing/ganda/judul kosong, petakan menurut nama, tulis `setValues`, bersihkan sisa kolom lama) dan `ADMIN_rombakRekapBa` (`pastikanPemilik_()`, `denganLock_`, tab `Rekap_BA`, tanpa dropdown).
- [ ] **Step 4:** `node --test tests/backend.test.js` -> semua lulus (header lain yang membandingkan jumlah kolom ikut diperbarui). Commit: `git commit -m "BA kubikel: sisip kolom Rekap_BA/db_Gardu + ADMIN_rombakRekapBa"` (hanya bila pengguna sudah minta commit).

### Task 2: Helper murni kubikel (validasi, wajib, pemetaan master)

**Files:** Modify `backend/src/modules/40_BA_Gardu.js`; Test `tests/backend.test.js`.

**Interfaces:** Produces:
- `BA_KONSTRUKSI_ = ['Portal','Cantol','Beton']`.
- `fieldKubikelBa_(tahunIni): object` — spesifikasi `validasi_` untuk 6 isian sebelum, 6 sesudah, `kubikelDiganti: bool`, `konstruksiSesudah: pilihan`.
- `wajibFotoBa_(jenis, ctx): string[]` — kunci slot wajib; `ctx = {konstruksi, konstruksiSesudah, phbDiganti, kubikelDiganti}`.
- `kubikelSesudahWajib_(ctx): boolean` — `konstruksiSesudah === 'Beton' && (konstruksi !== 'Beton' || kubikelDiganti)`.
- `masterDariBa_(ctx, sebelum, sesudah): {kolom: nilai}` — kolom db_Gardu untuk PHB (3) + kubikel (6) + `Konstruksi`; keluarga yang tidak dipakai = `''`.
- Slot statis `BA_SLOT_FOTO_` ditambah slot kubikel (`wajib: false`), `Pengoperasian Trafo` PHB juga `wajib: false` (kewajiban lewat `wajibFotoBa_`), `'Pemeriksaan Kubikel'` (2 nameplate + `LAMPIRAN_1..6` opsional).

- [ ] **Step 1: Tes** (nama: `'BA kubikel: wajibFotoBa_ dan masterDariBa_'`):
  - Pengoperasian Portal -> `['NAMEPLATE','FULL_GARDU','NAMEPLATE_PHB','BOX_PHB']`; Beton -> `['NAMEPLATE','FULL_GARDU','NAMEPLATE_KUBIKEL_INCOMING','NAMEPLATE_KUBIKEL_OUTGOING','FOTO_KUBIKEL_INCOMING','FOTO_KUBIKEL_OUTGOING']`.
  - Penggantian: Portal->Portal tanpa ganti = `['NAMEPLATE','NAMEPLATE_SESUDAH']`; Beton->Beton `kubikelDiganti` = tambah 4 `*_SESUDAH` kubikel; Portal->Beton = tambah 4 kubikel sesudah; Beton->Portal = tambah `NAMEPLATE_PHB_SESUDAH`,`BOX_PHB_SESUDAH`.
  - `masterDariBa_` Portal->Beton: PHB tiga kolom `''`, kubikel = isian sesudah, `Konstruksi: 'Beton'`; Beton->Portal sebaliknya; Beton->Beton tanpa ganti: kubikel = sebelum.
  Run -> FAIL.
- [ ] **Step 2:** Implement sesuai signature di atas. `slotFotoBa_` tidak berubah signature.
- [ ] **Step 3:** Run -> PASS; seluruh suite hijau.

### Task 3: Pengoperasian Trafo (simpan) mendukung Beton

**Files:** Modify `40_BA_Gardu.js` `simpanBaGardu_` (cabang Pengoperasian, `:590-700`); Test.

**Interfaces:** Consumes Task 2. Pengoperasian menerima 6 isian kubikel sebelum (nama `merkKubikelIncoming` ... `tahunKubikelOutgoing`); `kurang` dihitung dari `wajibFotoBa_('Pengoperasian Trafo', {konstruksi: d.konstruksi})`.

- [ ] **Step 1: Tes:** (a) Beton + 4 foto kubikel + data kubikel -> `OK`, baris Rekap_BA dan db_Gardu berisi kolom kubikel, `Merk PHB-TR` kosong; (b) Beton tanpa `FOTO_KUBIKEL_OUTGOING` -> `FOTO_BELUM_LENGKAP`; (c) Beton tanpa isian kubikel (satu dari enam) -> `FIELD_WAJIB`; (d) Portal: tes Pengoperasian yang ada tetap lulus tanpa diubah.
- [ ] **Step 2:** Implement: tambah `fieldKubikelBa_` ke `validasi_`, `kurang` dinamis, cek isian kubikel wajib saat Beton, `umum` menulis 6 kolom kubikel (PHB `''` bila Beton). Run -> PASS.

### Task 4: Penggantian Trafo (simpan) + master

**Files:** Modify `40_BA_Gardu.js` `simpanBaGarduPenggantian_` (`:310-460`).

**Interfaces:** Consumes Task 2. Menulis `Konstruksi Sesudah`, `Kubikel Diganti`, kolom kubikel sebelum + sesudah; master (`ug`) = `masterDariBa_(...)`. Konstruksi sebelum diambil dari master bila tidak dikirim (`konsSeb`).

- [ ] **Step 1: Tes** (empat kasus tabel spec): Portal->Portal (perilaku lama utuh), Beton->Beton tanpa ganti (sesudah kubikel = sebelum, tanpa foto sesudah), Beton->Beton `kubikelDiganti` tanpa foto sesudah -> `FOTO_BELUM_LENGKAP`, Portal->Beton (master: kubikel terisi, PHB kosong, `Konstruksi` Beton), Beton->Portal (master: PHB terisi, kubikel kosong). Assert baris Rekap_BA menyimpan sebelum dan sesudah dua-duanya.
- [ ] **Step 2:** Implement. Run -> PASS.

### Task 5: Jenis BA Pemeriksaan Kubikel

**Files:** Modify `40_BA_Gardu.js` (`BA_JENIS_SIAP_`, `simpanBaGardu_` dispatch, fungsi `simpanBaGarduPemeriksaanKubikel_`, `isiKubikelPemeriksaanBa_`), `30_Gardu.js:324` (`BA_JENIS_PEKERJAAN_.TRAFO`), `41_BA_Pdf.js` (`PDF_JENIS_`), `43_BA_Ubah.js` (`ubahBaGarduPemeriksaanKubikel_` + dispatch `ubahBaGardu_`).

**Interfaces:** `simpanBaGarduPemeriksaanKubikel_(sesi, data, tahunIni, platform)`: field = `fieldPemeriksaanBa_` + isian kubikel; data kubikel kosong = dari master; gardu bukan Beton -> `SisiError_('KONSTRUKSI_TIDAK_SESUAI', noGardu)`; foto wajib `NAMEPLATE_KUBIKEL_INCOMING|OUTGOING`; `Diterapkan ke Master` = `'TIDAK'`.

- [ ] **Step 1: Tes** (pola `tests/backend.test.js:7503`): simpan -> `OK`, `Jenis Pekerjaan` = `Pemeriksaan Kubikel`, master tidak berubah, kolom kubikel terisi dari master + koreksi; gardu Portal -> `KONSTRUKSI_TIDAK_SESUAI`; tanpa foto nameplate -> `FOTO_BELUM_LENGKAP`; lampiran 1..6 opsional; ubah (koreksi) menaikkan `Revisi BA`; `updateMasterGarduBa_` ditolak `JENIS_BA_BELUM_TERSEDIA`.
- [ ] **Step 2:** Implement, run -> PASS.

### Task 6: Koreksi BA, terapkan master, teks EAM

**Files:** Modify `43_BA_Ubah.js` (`ubahBaGarduPenggantian_`, ubah Pengoperasian umum), `45_BA_Ttd.js` (`BA_KE_MASTER_`, `updateMasterGarduBa_` `:314-370`, `teksEamBa_` `:211`).

**Interfaces:** `updateMasterGarduBa_` memakai `masterDariBa_` untuk Penggantian dan menyalin 6 kolom kubikel + PHB (Pengoperasian) dari BA; `teksEamBa_` untuk Beton mencetak "DATA KUBIKEL INCOMING / OUTGOING" menggantikan baris PHB-TR.

- [ ] **Step 1: Tes:** koreksi Penggantian mengubah `kubikelDiganti`/isian sesudah dan aturan wajib tetap berlaku; `updateMasterGarduBa_` Beton->Portal menghasilkan master sama dengan simpan; teks EAM Beton memuat `Kubikel Incoming` dan tidak memuat `Merk PHB-TR`; teks EAM Portal tidak berubah.
- [ ] **Step 2:** Implement, run -> PASS.

### Task 7: Bacaan master dan detail BA, data PDF

**Files:** Modify `31_Gardu_Master.js` `barisGarduHp_` (tambah kunci `kubikel: {incoming: {merk, seri, tahun}, outgoing: {...}}`), fungsi detail BA yang menyajikan PHB (cari `merkPhb` di `40_`-`44_`), `41_BA_Pdf.js` `dataPdfBa_` (kunci `kubikelIncoming`, `kubikelOutgoing`, `kubikelIncomingSesudah`, `kubikelOutgoingSesudah` masing-masing `{merk, seri, tahun}`; `konstruksiSesudah`; `kubikelDiganti`; `PDF_JENIS_['Pemeriksaan Kubikel']`), `foto_meta` slot baru ikut `fotoPdfBa_` dan `rapikanSesudahBa_` (otomatis lewat `slotFotoBa_`).

- [ ] **Step 1: Tes:** `barisGarduHp_` gardu Beton berisi kubikel; `dataPdfBa_` Penggantian Portal->Beton berisi `konstruksiSesudah: 'Beton'` dan kubikel sesudah; Portal lama tidak berubah (kunci kubikel kosong).
- [ ] **Step 2:** Implement, run `npm test` -> semua lulus.

### Task 8: Staging

- [ ] **Step 1:** Pengguna menyalin spreadsheet gardu staging (cadangan). Jalankan `npm test`.
- [ ] **Step 2:** `npm run deploy:staging -- "BA kubikel backend"`.
- [ ] **Step 3:** Di editor Apps Script staging jalankan `ADMIN_rombakRekapBa`, lalu `ADMIN_rombakDbGardu`; periksa `ADMIN_cekKonfigurasi` tanpa selisih struktur.
- [ ] **Step 4:** Uji manual lewat HP/web staging setelah rencana web selesai; sebelum itu cukup pemanggilan API: simpan BA Beton, Penggantian Portal->Beton, Pemeriksaan Kubikel.
- [ ] **Step 5:** Pengguna memutuskan lanjut production (deploy + migrasi + cadangan production) — di luar rencana ini.

## Self-review
- Spec: konstruksi+1250 (Task 2, 1250 = web), kolom (1), pemetaan (2, 4), wajib (2-4), Pemeriksaan Kubikel (5), PDF data (7); PDF engine, web, mobile = rencana terpisah.
- Asumsi saya: nameplate foto Pemeriksaan Kubikel wajib (lampiran opsional); koreksi (`ubah`) Pengoperasian ikut Task 6.
