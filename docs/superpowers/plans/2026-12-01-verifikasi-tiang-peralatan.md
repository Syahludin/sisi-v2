# Penanda Peralatan di Tiang — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tiang bisa mencatat beberapa peralatan sekaligus (switching, arrester, GSW, IGSW, gardu, lainnya) yang dipilih dari master `db_jenis_peralatan`, tampil di web dan HP, dengan pemisah pemakaian HARTEK / INSJAR / KEDUANYA.

**Architecture:** Satu kolom teks `peralatan_tiang` (id dipisah `|`) + `peralatan_keterangan` di `db_Tiang`; master `db_jenis_peralatan` bertambah kolom `dipakai` (disisipkan antara `aktif` dan `peralatan_id`) yang menyaring pilihan untuk Hartek dan untuk tiang. Tidak ada tab baru, tidak ada halaman admin baru.

**Tech Stack:** Apps Script (ES5, `var`, tanpa modul) + PHP Hostinger (tidak tersentuh) + React/Vite (web) + Flutter (`flutter_map` sudah ada).

**Spec:** `docs/superpowers/specs/2026-12-01-verifikasi-tiang-peralatan-design.md`

## Global Constraints

- Gaya kode Apps Script: `var`, `function`, tanpa `let/const`, tanpa panah, komentar Bahasa Indonesia bertanggal.
- SEMUA endpoint tulis memakai `wajibAdminTiang_(sesi)` dan `denganLock_`; setiap tulisan menaikkan `revision` lewat `tulisBlok_`.
- Setiap `ADMIN_*` memanggil `pastikanPemilik_()` di badannya sendiri.
- `dipakai` kosong dibaca `HARTEK` (Hartek tidak boleh berubah perilakunya).
- Peralatan TIDAK wajib untuk status `TERVERIFIKASI` (angka progres tidak berubah).
- Maksimum 10 peralatan per tiang; id ganda ditolak; id harus ada di master aktif dan berstatus `INSJAR`/`KEDUANYA`.
- Teks UI Bahasa Indonesia; nama peralatan tampil dari master, bukan dari id.
- Uji: `npm run test` (root, daftar di `package.json`) dan `npm run test:web`; Flutter tidak dijalankan di CI.

## Review Focus

- Baris master lama tanpa `dipakai` harus tetap muncul di dropdown Hartek (kalau hilang, petugas Hartek kehilangan pilihan datum).
- `ADMIN_siapkanSheetHartek` harus MENYISIP kolom `dipakai` di tengah tanpa menggeser nilai baris (kolom di pindah/sisip utuh).
- Tiang tanpa peralatan (data lama) tidak boleh jadi "kurang lengkap" dan tidak boleh ditolak saat simpan.
- Daftar peralatan yang id-nya sudah dinonaktifkan/diubah pemakaiannya di master tetap terbaca saat dibuka (tampil "tidak dikenal", jangan sampai simpan gagal tanpa pesan jelas).
- Dua pengguna menyimpan tiang yang sama bersamaan: peralatan ikut aturan `revision`, bukan menimpa diam-diam.

---

### Task 1: Master `db_jenis_peralatan` — kolom `dipakai`, filter Hartek, alat penandaan

**Files:**
- Modify: `backend/src/modules/07_Inspeksi/0701_Hartek.js` (header baris 63, `jenisPeralatanAktifHartek_` baris 271, `ADMIN_*` baru di dekat `ADMIN_siapkanSheetHartek` baris 1323)
- Modify: `tests/duniaTiang.js` (buat tab `db_jenis_peralatan` di `sheets.m` dan kembalikan `buat` untuk uji)
- Test: `tests/peralatanTiang.test.js` (baru; tambahkan ke daftar `npm run test`)

**Interfaces:**
- Produces: `HARTEK_MASTER_HEADER_.db_jenis_peralatan = ['nomor','jenis_peralatan','aktif','dipakai','peralatan_id','revision','timestamp_update','diubah_oleh']`
- Produces: `dipakaiPeralatan_(nilai) -> 'HARTEK' | 'INSJAR' | 'KEDUANYA'` (kosong / tak dikenal → `'HARTEK'`)
- Produces: `peralatanAktifTiang_() -> [{ peralatanId, nama }]` (aktif + `INSJAR`/`KEDUANYA`, urut nama)
- Produces: `ADMIN_tandaiPeralatan(dipakai, daftarNama, opsi) -> { diubah, lewat, uji }`
- Produces: `ADMIN_pasangDropdownDipakaiPeralatan() -> { terpasang }`

- [ ] **Step 1: Write the failing test**

```js
// tests/peralatanTiang.test.js
const test = require('node:test');
const assert = require('node:assert');
const { kodeError, j } = require('./gudangUji');
const { dunia } = require('./duniaTiang');

function dungeonPeralatan() {
  const x = dunia();
  x.sheets.m.db_jenis_peralatan.data.push(
    [1, 'Arrester', true, '', 'pa-1', 1, '', ''],
    [2, 'GSW', true, '', 'pa-2', 1, '', ''],
    [3, 'Grounding', true, '', 'pa-3', 1, '', ''],
    [4, 'Kubikel', true, 'KEDUANYA', 'pa-4', 1, '', ''],
    [5, 'Rekoset', false, 'INSJAR', 'pa-5', 1, '', '']);
  return x;
}

test('master peralatan: header menyisipkan dipakai setelah aktif', () => {
  const x = dungeonPeralatan();
  assert.deepStrictEqual(x.g.HARTEK_MASTER_HEADER_.db_jenis_peralatan.slice(0, 5),
    ['nomor', 'jenis_peralatan', 'aktif', 'dipakai', 'peralatan_id']);
});

test('master peralatan: kosong dibaca HARTEK; daftar tiang hanya INSJAR/KEDUANYA aktif', () => {
  const x = dungeonPeralatan();
  assert.strictEqual(x.g.dipakaiPeralatan_(''), 'HARTEK');
  assert.strictEqual(x.g.dipakaiPeralatan_(null), 'HARTEK');
  assert.strictEqual(x.g.dipakaiPeralatan_('insjar'), 'INSJAR');
  assert.deepStrictEqual(j(x.g.peralatanAktifTiang_()).map((p) => p.nama), ['Kubikel']);
});

test('master peralatan: ADMIN_tandaiPeralatan menandai baris, idempoten, mode uji tidak menulis', () => {
  const x = dungeonPeralatan();
  const uji = j(x.g.ADMIN_tandaiPeralatan('INSJAR', ['Arrester', 'GSW', 'Tidak Ada'], { uji: true }));
  assert.deepStrictEqual([uji.diubah, uji.lewat], [0, ['Tidak Ada']]);
  const h = j(x.g.ADMIN_tandaiPeralatan('INSJAR', ['Arrester', 'GSW']));
  assert.strictEqual(h.diubah, 2);
  assert.deepStrictEqual(x.sheets.m.db_jenis_peralatan.data.slice(1).map((r) => r[3]), ['INSJAR', 'INSJAR', '', 'KEDUANYA', 'INSJAR']);
  assert.strictEqual(j(x.g.ADMIN_tandaiPeralatan('INSJAR', ['Arrester', 'GSW'])).diubah, 0, 'dijalankan ulang tidak menulis');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/peralatanTiang.test.js`
Expected: FAIL — `dipakaiPeralatan_ is not a function`, dan header belum memuat `dipakai`.

- [ ] **Step 3: Implement in `0701_Hartek.js`**

Header: sisipkan `'dipakai'` di antara `'aktif'` dan `'peralatan_id'`.
`dipakaiPeralatan_(v)`: normalisasi huruf besar + trim; nilai sah `HARTEK|INSJAR|KEDUANYA`; selain itu `HARTEK`.
`jenisPeralatanAktifHartek_()`: saring `isAktif_(r.aktif)` DAN `dipakaiPeralatan_(r.dipakai) !== 'INSJAR'`.
`peralatanAktifTiang_()`: kebalikannya — hanya `INSJAR`/`KEDUANYA`, map `{ peralatanId: String(r.peralatan_id), nama: String(r.jenis_peralatan) }`, urut nama (`localeCompare('id')`), buang baris tanpa id/nama.
`ADMIN_tandaiPeralatan(dipakai, daftarNama, opsi)`: `pastikanPemilik_()`, normalisasi nama (`trim().toLowerCase()`), baca `tabel_('MASTER_SHEET_ID','db_jenis_peralatan')`, tulis kolom `dipakai` untuk baris yang cocok lewat satu `getRange(...).setValues` di dalam `denganLock_` (pola `isiKosongHartek_` baris 1190), kembalikan `{ diubah, lewat, uji }`; `opsi.uji` hanya menghitung.
`ADMIN_pasangDropdownDipakaiPeralatan()`: `pastikanPemilik_()`, pasang `DataValidation` daftar `'HARTEK,INSJAR,KEDUANYA'` pada kolom `dipakai` baris 2..maks (pola `pasangDropdown_` di `0501_Gardu.js`), kembalikan `{ terpasang }`; idempoten.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/peralatanTiang.test.js`
Expected: PASS (3 tes).

- [ ] **Step 5: Commit**

```bash
git add backend/src/modules/07_Inspeksi/0701_Hartek.js tests/peralatanTiang.test.js tests/duniaTiang.js package.json
git commit -m "feat(master): kolom dipakai di db_jenis_peralatan + penandaan massal"
```

---

### Task 2: Data tiang — kolom, validasi, baca/tulis API

**Files:**
- Modify: `backend/src/modules/11_Aset/1102_Tiang_Master.js:26` (ujung `db_Tiang`), `:68` (`TIANG_KOLOM_TEKS_.db_Tiang`)
- Modify: `backend/src/modules/11_Aset/1106_Verifikasi_Tiang.js` (`tiangKeApi_` baris 88, `getVerifikasiTiang_` baris 129, `simpanVerifikasiTiang_` baris 279)
- Test: `tests/peralatanTiang.test.js` (lanjutan)

**Interfaces:**
- Consumes: `peralatanAktifTiang_()` (Task 1), `dipakaiPeralatan_` (Task 1)
- Produces: kolom `peralatan_tiang` (teks `id|id`), `peralatan_keterangan` (teks 120) di `db_Tiang`
- Produces: `getVerifikasiTiang_` mengembalikan `peralatan: [{ peralatanId, nama }]`
- Produces: `tiangKeApi_` mengembalikan `peralatan: [id]` dan `peralatanKeterangan`
- Produces: `simpanVerifikasiTiang_` menerima `peralatan: [id]` (maks 10) dan `peralatanKeterangan` (maks 120)
- Produces: `bacaPeralatanTiang_(teks) -> [id]` dan `teksPeralatanTiang_(daftar) -> 'id|id'`

- [ ] **Step 1: Write the failing test**

```js
test('tiang: peralatan disimpan sebagai id, tampil sebagai nama, tidak wajib Terverifikasi', () => {
  const x = dungeonPeralatan();
  x.sheets.m.db_jenis_peralatan.data.push([6, 'IGSW', true, 'INSJAR', 'pa-6', 1, '', '']);
  const t = x.jalur()[0];
  const h = x.verif({ tiangId: t.tiangId, revision: t.revision, statusVerifikasi: 'TERVERIFIKASI', koordinat: '-3, 106.5', ...x.fisik,
    peralatan: ['pa-4', 'pa-6'], peralatanKeterangan: 'arrester 2 unit',
    sirkuit: [{ sirkuitId: t.sirkuit[0].sirkuitId, ...x.lengkap(x.segmen().segmenId, { indukStatus: 'TITIK_AWAL', indukKeterangan: 'Tiang Awal SKTM' }) }] });
  assert.deepStrictEqual(h.tiang.peralatan, ['pa-4', 'pa-6']);
  assert.strictEqual(h.tiang.peralatanKeterangan, 'arrester 2 unit');
  const mentah = x.baris('db_Tiang').find((r) => r.tiang_id === t.tiangId);
  assert.strictEqual(mentah.peralatan_tiang, 'pa-4|pa-6');
  const jalur = j(x.g.getTiangJalur_(x.admin, { kode: 'PLS' }));
  assert.deepStrictEqual(jalur.find((z) => z.tiangId === t.tiangId).peralatanNama, ['Kubikel', 'IGSW']);
});

test('tiang: peralatan ganda / di luar master / lebih dari 10 ditolak', () => {
  const x = dungeonPeralatan();
  const t = x.jalur()[0];
  const dasar = { tiangId: t.tiangId, revision: t.revision, statusVerifikasi: 'PERLU_PERBAIKAN', koordinat: '-3, 106.5', ...x.fisik,
    sirkuit: [{ sirkuitId: t.sirkuit[0].sirkuitId, ...x.lengkap(x.segmen().segmenId) }] };
  assert.strictEqual(kodeError(() => x.verif({ ...dasar, peralatan: ['pa-4', 'pa-4'] })), 'DATA_TIDAK_VALID');
  assert.strictEqual(kodeError(() => x.verif({ ...dasar, peralatan: ['pa-3'] })), 'DATA_TIDAK_VALID');   // Grounding = HARTEK
  assert.strictEqual(kodeError(() => x.verif({ ...dasar, peralatan: Array.from({ length: 11 }, (_, i) => 'pa-' + i) })), 'TERLALU_BANYAK');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/peralatanTiang.test.js`
Expected: FAIL — `peralatan` tidak dikenal (`FIELD_TIDAK_DIKENAL`) / `peralatanNama` undefined.

- [ ] **Step 3: Implement**

`1102_Tiang_Master.js`: tambahkan `'peralatan_tiang', 'peralatan_keterangan'` di ujung `db_Tiang`; `peralatan_tiang` masuk `TIANG_KOLOM_TEKS_.db_Tiang`.
`1106`: 
- `bacaPeralatanTiang_(v)` = `String(v||'').split('|').map(trim).filter(Boolean)`; `teksPeralatanTiang_(a)` = `a.join('|')`.
- `tiangKeApi_`: `peralatan: bacaPeralatanTiang_(r.peralatan_tiang)`, `peralatanKeterangan: teksSwc_(r.peralatan_keterangan)`, dan `peralatanNama` = nama master (map dari `peralatanAktifTiang_()` sekali per panggilan; id tak dikenal → `'Tidak dikenal'`).
- `getVerifikasiTiang_`: tambahkan `peralatan: peralatanAktifTiang_()`.
- `simpanVerifikasiTiang_`: skema `peralatan: { tipe: 'daftar', maks: 10 }` tidak ada — validasi manual: harus array teks, ≤10, tanpa ganda, tiap id harus ada di peta `INSJAR`/`KEDUANYA`; `peralatanKeterangan` `{ tipe: 'teks', maks: 120 }`. Simpan di `u` (kolom tiang), bukan per sirkuit. `PERLU_PERBAIKAN`/`TIDAK_DITEMUKAN` ikut menyimpan bila dikirim.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/peralatanTiang.test.js`
Expected: PASS (5 tes).

- [ ] **Step 5: Commit**

```bash
git add backend/src/modules/11_Aset/1102_Tiang_Master.js backend/src/modules/11_Aset/1106_Verifikasi_Tiang.js tests/peralatanTiang.test.js
git commit -m "feat(tiang): kolom peralatan_tiang + validasi master + baca/tulis API"
```

---

### Task 3: Web Verifikasi Tiang — logika murni, form, kolom tabel

**Files:**
- Modify: `web/src/tiang.js` (`isianDariTiang` baris ~232, `bentukPayloadVerifikasi` baris ~257, tambah `cekPeralatan`)
- Modify: `web/src/pages/verifikasiTiang/DetailTiang.jsx` (bagian Data Tiang)
- Modify: `web/src/pages/VerifikasiTiang.jsx:227` (header tabel) dan `:229-246` (baris)
- Test: `web/test/tiang.test.js`

**Interfaces:**
- Consumes: API Task 2 (`peralatan`, `peralatanNama`, `peralatanKeterangan`), `getVerifikasiTiang` → `peralatan` master
- Produces: `isianDariTiang(t) -> { ..., peralatan: [], peralatanKeterangan: '' }`
- Produces: `cekPeralatan(isian, master) -> { peralatan?: string, keterangan?: string }`
- Produces: `bentukPayloadVerifikasi(i) -> { ..., peralatan, peralatanKeterangan }` (hanya bila ada)

- [ ] **Step 1: Write the failing test**

```js
test('peralatan tiang: isian membawa daftar id, payload mengirim, cek menolak id di luar master', () => {
  const master = [{ peralatanId: 'pa-4', nama: 'Kubikel' }, { peralatanId: 'pa-6', nama: 'IGSW' }];
  const t = { tiangId: 't1', peralatan: ['pa-4'], peralatanKeterangan: 'x', sirkuit: [] };
  assert.deepEqual(isianDariTiang(t).peralatan, ['pa-4']);
  assert.deepEqual(cekPeralatan(isianDariTiang(t), master), {});
  assert.equal(cekPeralatan({ peralatan: ['pa-9'], peralatanKeterangan: 'a'.repeat(121) }, master).peralatan, 'Peralatan tidak ada di master');
  assert.equal(cekPeralatan({ peralatan: ['pa-4'], peralatanKeterangan: 'a'.repeat(121) }, master).keterangan, 'Keterangan maksimal 120 huruf');
  const p = bentukPayloadVerifikasi({ ...isianDariTiang(t), peralatan: ['pa-4', 'pa-6'], peralatanKeterangan: 'ok' });
  assert.deepEqual([p.peralatan, p.peralatanKeterangan], [['pa-4', 'pa-6'], 'ok']);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm --prefix web test -- --test-name-pattern=peralatan` (atau `npm run test:web`)
Expected: FAIL — `cekPeralatan is not exported`.

- [ ] **Step 3: Implement**

`tiang.js`: tambah dua field di `isianDariTiang`, fungsi `cekPeralatan` (id di luar master, >10, ganda, keterangan >120), dan sertakan di `bentukPayloadVerifikasi` hanya bila tidak kosong.
`DetailTiang.jsx`: di bagian Data Tiang setelah "Sisi jalan", blok `vt-isian-grid` berisi label "Peralatan di tiang ini" + deretan tombol chip (kelas `.vt-chip` baru di `verifikasiTiang.css`) dari `pilihan.peralatan` + isian "Keterangan peralatan"; chip `aria-pressed`, klik menambah/menghapus id.
`VerifikasiTiang.jsx`: `<th>Peralatan</th>` setelah Tiang; sel berisi nama (`x.peralatanNama`) dipisah " · ", kosong → "—".

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test:web`
Expected: PASS (semua tes web, termasuk tes baru).

- [ ] **Step 5: Commit**

```bash
git add web/src/tiang.js web/src/pages/VerifikasiTiang.jsx web/src/pages/verifikasiTiang/DetailTiang.jsx web/src/pages/verifikasiTiang.css web/test/tiang.test.js
git commit -m "feat(web): peralatan di tiang pada Verifikasi Tiang"
```

---

### Task 4: HP — model, form data awal/verifikasi, daftar jalur

**Files:**
- Modify: `mobile/lib/features/tiang/tiang_model.dart` (`IsianTiang` baris ~380, `payload()` baris ~540)
- Modify: `mobile/lib/features/tiang/tiang_form_screen.dart` (setelah blok "Lokasi Sisi Tiang", sebelum "Jumlah Penyulang")
- Modify: `mobile/lib/features/tiang/jalur_tiang_screen.dart` (`_BarisTiang` baris 296-345)

**Interfaces:**
- Consumes: `getVerifikasiTiang` → `peralatan: [{peralatanId, nama}]`; tiang → `peralatan: [id]`, `peralatanNama: [nama]`, `peralatanKeterangan`
- Produces: `IsianTiang.peralatan` (`List<String>` id), `IsianTiang.peralatanKeterangan`, ikut di `payload()`

- [ ] **Step 1: Write the failing test (manual, tanpa runner)**

Catat di deskripsi PR: (a) buka form tiang → chip peralatan muncul dari master INSJAR/KEDUANYA, (b) pilih dua → simpan → buka ulang, dua chip tetap aktif + keterangan kembali, (c) daftar jalur menampilkan `Switching · Arrester`, (d) tiang tanpa peralatan menampilkan `—`.
(Repo ini tidak menjalankan `flutter test`; verifikasi lewat HP uji seperti biasa.)

- [ ] **Step 2: Implement model**

`IsianTiang`: field `final List<String> peralatan = []` dan `String peralatanKeterangan = ''`; isi dari `tiang` (`t.mentah('peralatan')` → `List<String>`); `payload()` menambah `'peralatan': peralatan` dan `if (peralatanKeterangan.trim().isNotEmpty) 'peralatanKeterangan': peralatanKeterangan.trim()`.

- [ ] **Step 3: Implement form**

Tambahkan blok setelah `KeyedSubtree(key: _k('sisi'))`:

```dart
const SizedBox(height: 16),
const _Judul('Peralatan di Tiang'),
Wrap(spacing: 8, runSpacing: 4, children: [
  for (final p in widget.pilihan.peralatan)
    FilterChip(
      label: Text(p.nama),
      selected: _i.peralatan.contains(p.peralatanId),
      onSelected: (on) => setState(() {
        if (on) { _i.peralatan.add(p.peralatanId); } else { _i.peralatan.remove(p.peralatanId); }
      }),
    ),
]),
const SizedBox(height: 12),
TextFormField(
  initialValue: _i.peralatanKeterangan,
  maxLength: 120,
  decoration: const InputDecoration(labelText: 'Keterangan peralatan (opsional)', border: OutlineInputBorder()),
  onChanged: (v) => _i.peralatanKeterangan = v,
),
```
`widget.pilihan` perlu field baru `peralatan` (`List<PeralatanTiang>` dengan `peralatanId`, `nama`) yang diisi dari `getVerifikasiTiang` di `tiang_repository.dart`.
Daftar jalur (`_BarisTiang`): tambah baris teks kecil di bawah subjudul: `t.peralatanNama.join(' · ')` (11 px, `AppColors.brand800`), kosong → tidak ditampilkan.

- [ ] **Step 4: Verifikasi di HP uji**

Run: `flutter analyze` di `mobile/` lalu pasang ke HP uji, ulangi langkah (a)-(d).
Expected: semua benar, tanpa galat analisis.

- [ ] **Step 5: Commit**

```bash
git add mobile/lib/features/tiang/tiang_model.dart mobile/lib/features/tiang/tiang_form_screen.dart mobile/lib/features/tiang/tiang_repository.dart mobile/lib/features/tiang/jalur_tiang_screen.dart
git commit -m "feat(hp): peralatan di tiang pada form + daftar jalur"
```

---

### Task 5: Pratinjau peta kecil (HP) + tombol peta (web)

**Files:**
- Modify: `mobile/lib/features/tiang/tiang_form_screen.dart` (di bawah `KolomKoordinat`)
- Modify: `web/src/pages/verifikasiTiang/DetailTiang.jsx` (di bawah isian koordinat)
- Reference pola: `mobile/lib/features/tiang/pilih_titik_peta.dart`, `web/src/pages/jaringan/TabPetaKoordinat.jsx`

**Interfaces:**
- Consumes: `PetaTile.alamat(PetaTile.diingat)` (HP), ubin OSM gratis
- Produces: widget pratinjau 150 px, ketuk → buka peta penuh; tanpa dependensi baru, tanpa kunci API

- [ ] **Step 1: Implement HP**

Di bawah `KolomKoordinat`: `SizedBox(height: 150, child: ClipRRect(borderRadius: BorderRadius.circular(10), child: FlutterMap(...)))` dengan `TileLayer(urlTemplate: PetaTile.alamat(PetaTile.diingat), userAgentPackageName: 'id.co.pln.toboali.sisi_row', tileProvider: PetaTile.penyediaApp, maxNativeZoom: 19)`, satu `MarkerLayer` pin hijau di koordinat isian, dan `GestureDetector` yang memanggil `_pilihDiPeta()`.

- [ ] **Step 2: Implement web**

Komponen `web/src/pages/verifikasiTiang/PetaKecil.jsx` (baru, Leaflet seperti `TabPetaKoordinat.jsx`): props `{ lat, lng, onKlik }`, tinggi 150 px, ubin `pilihan.petaTileUrl || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'`, satu marker; dipasang di bawah isian koordinat DetailTiang.

- [ ] **Step 3: Verifikasi**

Run: `npm run test:web && npm --prefix web run build`
Expected: PASS dan build sukses; di HP uji pratinjau tampil dan ketuk membuka peta penuh.

- [ ] **Step 4: Commit**

```bash
git add mobile/lib/features/tiang/tiang_form_screen.dart web/src/pages/verifikasiTiang/PetaKecil.jsx web/src/pages/verifikasiTiang/DetailTiang.jsx
git commit -m "feat(peta): pratinjau OSM di bawah isian koordinat"
```

---

### Task 6: Deploy dan penyiapan data

**Files:** tidak ada kode; langkah operasional (dijalankan pemilik script).

- [ ] **Step 1:** `npm run test && npm run test:web` — semua lulus.
- [ ] **Step 2:** push + deploy: `npm run deploy:production -- "v1.0.91 peralatan tiang"` (versi tidak dinaikkan).
- [ ] **Step 3:** di editor production: `ADMIN_cekSheetHartek()` → periksa baris "db_jenis_peralatan: AKAN DISESUAIKAN (1 langkah) kolom baru "dipakai" di D".
- [ ] **Step 4:** `ADMIN_siapkanSheetHartek()` → kolom `dipakai` tersisip antara `aktif` dan `peralatan_id`.
- [ ] **Step 5:** `ADMIN_pasangDropdownDipakaiPeralatan()` → dropdown HARTEK/INSJAR/KEDUANYA terpasang.
- [ ] **Step 6:** `ADMIN_tandaiPeralatan('INSJAR', ['Arrester','GSW','IGSW','Gardu'], { uji: true })` → periksa `diubah`; lalu jalankan tanpa `uji`.
- [ ] **Step 7:** `ADMIN_siapkanSheetTiang()` → kolom `peralatan_tiang` + `peralatan_keterangan` ditambahkan di ujung `db_Tiang`.
- [ ] **Step 8:** web: `npm --prefix web run zip:production` lalu unggah ke `public_html/sisi` (halaman Pengaturan > Bersihkan cache sesudahnya).
- [ ] **Step 9:** HP: rilis APK seperti biasa (perubahan HP tidak mengubah backend).
