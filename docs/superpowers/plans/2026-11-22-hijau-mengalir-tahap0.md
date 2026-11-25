# Hijau Mengalir, Tahap 0 (token gading/emas + font) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Semua halaman web berpindah ke latar gading + permukaan gading-terang, token emas/zona hijau/status tersedia, dan Fraunces + IBM Plex Mono dimuat dari server sendiri. Tata letak belum berubah.

**Architecture:**
- Token baru ditambahkan dan nilai lama digeser di `web/src/styles/tokens.css`, terang maupun gelap. Nama lama tetap, jadi semua halaman ikut berubah sekaligus.
- `kontras.cjs` memeriksa pasangan baru.
- Font woff2 ditaruh di `web/public/fonts/` dan dideklarasikan di `styles/font.css` dengan URL absolut `/fonts/…`. Vite menambahkan base (`/sisi/` atau `/sisi-web-staging/`) saat build.

**Tech Stack:** Vite + React, CSS custom properties, Node `node:test`.

**Spec:** `docs/superpowers/specs/2026-11-21-hijau-mengalir-design.md` (§3 palet, §8 font, §10 gelap, §11 tahap 0, §12 risiko).

## Global Constraints

- Nama token lama tidak berubah. Yang berubah hanya nilainya.
- `#c9a227` tidak boleh menjadi warna teks di atas gading. Teks emas di atas terang memakai `--emas-teks` (`#7a5f0c` terang, `#d9b84a` gelap).
- Kuning petir `#ffd21e` hanya untuk aktif / bertegangan / perhatian. Teks di atasnya memakai `--di-aksen`.
- Kontras teks ≥ 4,5:1 di terang dan gelap (`npm run kontras` keluar 0).
- Font: hanya woff2 subset Latin, total ≤ 120 KB, `font-display: swap`, tanpa Google Fonts atau CDN.
- Tidak ada perubahan JSX atau tata letak. `theme-color` tetap `#153f2c` / `#0b1510`.
- Teks antarmuka dan komentar memakai bahasa Indonesia.
- Commit hanya bila Master Guswan meminta. Langkah "Commit" diganti titik periksa: `git status` + `git diff --stat`.

## Review Focus

1. **Font 404 di bawah base.** Kalau URL font tidak ikut base `/sisi-web-staging/` atau `/sisi/`, peramban diam-diam jatuh ke Consolas/Georgia. Diharapkan: CSS hasil build memuat `url(/sisi-web-staging/fonts/…)`, dan berkasnya ada di `dist/fonts/`. Diuji di Task 2, Step 6.
2. **Token baru bocor ke mode gelap.** Token yang hanya ditulis di `:root` membuat gading terang muncul di tema gelap. Diharapkan: setiap token permukaan/teks baru punya nilai di blok `[data-tema="gelap"]`. Diuji di Task 1 (`token gelap ditimpa`).
3. **Chip draf menyatu dengan latar.** `--accent-100` baru `#f3e8c6` hampir sama dengan latar gading `#f6f1e4`. Diharapkan: chip tetap terbaca karena ikon ● dan warna teks. Dicek visual di Task 3.
4. **Hover tak terlihat.** `--neutral-100` (hover) sekarang `#efe7d2`, sedangkan latar halaman `#f6f1e4`. Diharapkan: baris tabel yang di-hover dan tombol bergaris masih tampak berubah. Dicek visual di Task 3.
5. **Elemen yang harus putih murni.** Lingkaran logo dan latar QR tidak boleh ikut gading. Diharapkan: semuanya memakai `#fff` langsung, bukan `var(--putih)`. Diaudit di Task 3, Step 1.

---

### Task 1: Token gading / emas / status + pasangan kontras

**Files:**
- Modify: `web/src/styles/tokens.css` (blok `:root` dan `:root[data-tema="gelap"]`)
- Modify: `web/scripts/kontras.cjs` (`PASANGAN`)
- Modify: `web/src/styles/komponen.css:209-218` (tambah `k-status--terus`)
- Test: `web/test/kontras.test.js`

**Interfaces:**
- Produces (dipakai tahap 1 dan seterusnya), token CSS:
  - `--zona-hijau`, `--gading`, `--gading-terang`, `--garis-gading`, `--garis-gading-halus`
  - `--emas`, `--emas-terang`, `--emas-gelap`, `--emas-teks`, `--emas-logam`
  - `--di-hijau`, `--di-hijau-redup`, `--angka-bahaya-di-hijau`
  - `--status-terus-latar`, `--status-terus-teks`
  - kelas `.k-status--terus`
- Consumes: `bacaToken`, `periksa` dari `kontras.cjs` (sudah ada).

- [ ] **Step 1: Tulis tes yang gagal di `web/test/kontras.test.js`**

```js
const css = () => readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');

test('token Hijau Mengalir: nilai terang sesuai spec 21 Nov §3', () => {
  const t = bacaToken(css(), 'terang');
  assert.deepEqual(
    [t['zona-hijau'], t.gading, t['gading-terang'], t['garis-gading'], t['garis-gading-halus'], t.emas, t['emas-terang'], t['emas-gelap'], t['emas-teks']],
    ['#153f2c', '#f6f1e4', '#fffdf7', '#e6dcc2', '#efe7d2', '#c9a227', '#e8cf73', '#a8871f', '#7a5f0c']);
  assert.deepEqual([t['di-hijau-redup'], t['angka-bahaya-di-hijau'], t['status-terus-latar'], t['status-terus-teks']],
    ['#b9cfc1', '#f2a7a7', '#e6ecf3', '#2c4a6b']);
  // token lama yang digeser (§3.2, §3.3)
  assert.deepEqual([t.putih, t['neutral-50'], t['neutral-100'], t['neutral-150'], t['neutral-200'], t['brand-50']],
    ['#fffdf7', '#f6f1e4', '#efe7d2', '#e6dcc2', '#d8cdb0', '#eef5ef']);
  assert.deepEqual([t['accent-100'], t['accent-700'], t['success-100']], ['#f3e8c6', '#6b520a', '#e3efe5']);
});

test('token Hijau Mengalir: permukaan dan teks ditimpa di tema gelap (§10)', () => {
  const g = bacaToken(css(), 'gelap');
  assert.deepEqual(
    [g['zona-hijau'], g.gading, g['gading-terang'], g['garis-gading'], g['garis-gading-halus'], g['emas-teks'], g['status-terus-latar'], g['status-terus-teks']],
    ['#0d2a1d', '#0f1a14', '#16231c', '#2a3b31', '#213128', '#d9b84a', '#1c2a3a', '#a9c4e3']);
});
```

- [ ] **Step 2: Tambahkan pasangan ke `PASANGAN` di `kontras.cjs`**

Pasangan baru dicek di kedua tema:
```
['di-hijau', 'zona-hijau', 4.5], ['di-hijau-redup', 'zona-hijau', 4.5], ['emas', 'zona-hijau', 4.5],
['angka-bahaya-di-hijau', 'zona-hijau', 4.5], ['emas-teks', 'gading', 4.5], ['emas-teks', 'gading-terang', 4.5],
['neutral-900', 'gading-terang', 4.5], ['neutral-500', 'gading', 4.5], ['brand-700', 'gading', 4.5],
['status-terus-teks', 'status-terus-latar', 4.5], ['di-aksen', 'emas', 4.5],
```

- [ ] **Step 3: Jalankan tes, pastikan gagal**

Run: `cd web && node --test test/kontras.test.js`
Hasil yang diharapkan: 3 tes FAIL. Dua tes token baru gagal karena nilainya `undefined`. Tes "semua pasangan lulus" gagal karena token `zona-hijau` dan lainnya belum ada (rasio 0).

- [ ] **Step 4: Isi token di `tokens.css`**

Di `:root`:
- Geser nilai lama sesuai Step 1.
- Tambah token baru di bawah blok `--bar-*` dengan komentar satu baris: "60-30-10 Hijau Mengalir (spec 2026-11-21)".
- `--di-hijau: #fff;`
- `--emas-logam: linear-gradient(135deg, #e8cf73, #c9a227 55%, #a8871f);`

Di `[data-tema="gelap"]`:
- Nilai gelap sesuai Step 1.
- `emas`, `emas-terang`, `emas-gelap`, `di-hijau-redup`, `angka-bahaya-di-hijau` tidak ditimpa, karena nilainya sama dengan terang.
- `accent-*`, `success-*`, dan `putih` gelap tetap seperti sekarang.

Perbarui komentar kepala berkas supaya merujuk juga ke spec 2026-11-21.

- [ ] **Step 5: Tambah `.k-status--terus` di `komponen.css` sesudah `.k-status--tolak`**

`background: var(--status-terus-latar); color: var(--status-terus-teks);` dengan `::before { content: "→"; }`.

- [ ] **Step 6: Jalankan tes dan pemeriksa kontras**

Run: `cd web && node --test test/kontras.test.js && npm run kontras`
Hasil yang diharapkan: semua tes PASS, dan setiap baris output kontras diawali `ok` (tidak ada `GAGAL`), keluar 0.

- [ ] **Step 7: Titik periksa**

Run: `git status --short web && git diff --stat web`
Hasil yang diharapkan: hanya `tokens.css`, `komponen.css`, `kontras.cjs`, dan `kontras.test.js` yang berubah.

---

### Task 2: Font self-host (Fraunces + IBM Plex Mono)

**Files:**
- Create: `web/public/fonts/fraunces-latin-opsz-normal.woff2` (67.304 B)
- Create: `web/public/fonts/ibm-plex-mono-latin-500-normal.woff2` (14.888 B)
- Create: `web/public/fonts/ibm-plex-mono-latin-600-normal.woff2` (15.620 B)
- Create: `web/public/fonts/LISENSI-FONT.txt` (OFL, gabungan LICENSE kedua paket)
- Create: `web/src/styles/font.css`
- Modify: `web/src/main.jsx:5` (impor `./styles/font.css` sebelum `tokens.css`)
- Modify: `web/src/styles/tokens.css` (tambah `--font-judul`, `--font-kode` di `:root`)
- Modify: `web/src/components/menuAtas.css:22,49,111,116`, `web/src/pages/verifikasiTiang.css:56` (stack `'IBM Plex Mono', …` diganti `var(--font-kode)`)
- Create: `web/test/font.test.js`; Modify: `web/package.json` (tambah `test/font.test.js` ke skrip `test`)

**Interfaces:**
- Produces: `--font-judul: Fraunces, Georgia, serif;` dan `--font-kode: "IBM Plex Mono", ui-monospace, Consolas, monospace;`. Keluarga `Fraunces` punya rentang `font-weight: 100 900` dengan sumbu `opsz`. Keluarga `IBM Plex Mono` punya bobot 500 dan 600.
- Consumes: tidak ada.

- [ ] **Step 1: Ambil berkas font**

Sumber: paket npm `@fontsource-variable/fraunces@5.3.0` dan `@fontsource/ibm-plex-mono@5.3.0`. Paket ini **tidak** dipasang sebagai dependensi.

```bash
cd "$SCRATCH" && npm pack @fontsource-variable/fraunces@5.3.0 @fontsource/ibm-plex-mono@5.3.0
```

Ekstrak, lalu salin tiga berkas `package/files/…woff2` di atas ke `web/public/fonts/`. Isi `LISENSI-FONT.txt` dengan kedua `package/LICENSE`, masing-masing diberi judul nama font. `$SCRATCH` = direktori scratchpad sesi; salinan dari 21 Nov sudah ada di `…/scratchpad/fonts/`.

- [ ] **Step 2: Tulis tes yang gagal di `web/test/font.test.js`**

```js
test('font: setiap url di font.css ada di public/, total ≤ 120 KB, swap', () => {
  const css = readFileSync(new URL('../src/styles/font.css', import.meta.url), 'utf8');
  const urls = [...css.matchAll(/url\("?(\/fonts\/[^")]+)"?\)/g)].map((m) => m[1]);
  assert.equal(urls.length, 3);
  const total = urls.reduce((n, u) => n + statSync(new URL('../public' + u, import.meta.url)).size, 0);
  assert.ok(total <= 120 * 1024, `total ${total} B`);
  assert.equal((css.match(/font-display:\s*swap/g) || []).length, 3);
  assert.doesNotMatch(css, /googleapis|gstatic|cdn/i);
});

test('font: tidak ada stack IBM Plex Mono tertulis langsung di luar tokens.css', () => {
  for (const f of ['../src/components/menuAtas.css', '../src/pages/verifikasiTiang.css'])
    assert.doesNotMatch(readFileSync(new URL(f, import.meta.url), 'utf8'), /IBM Plex Mono/);
});
```

- [ ] **Step 3: Jalankan tes, pastikan gagal**

Run: `cd web && node --test test/font.test.js`
Hasil yang diharapkan: FAIL. `font.css` belum ada (ENOENT), dan `menuAtas.css` masih memuat "IBM Plex Mono".

- [ ] **Step 4: Tulis `font.css`, token font, impor, dan ganti stack**

Tiga `@font-face`:
- Fraunces: `src: url("/fonts/fraunces-latin-opsz-normal.woff2") format("woff2"); font-weight: 100 900; font-style: normal;`
- Plex Mono 500 dan Plex Mono 600.
- Semuanya `font-display: swap` dan `unicode-range` Latin dari CSS fontsource (`U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD`).

Lima deklarasi `font: … 'IBM Plex Mono', ui-monospace, Consolas, monospace` diganti `font: … var(--font-kode)`. Ukuran dan bobot tetap.

Preload Fraunces **tidak** dipasang di tahap ini, karena belum ada elemen yang memakai Fraunces dan peramban tidak akan mengunduhnya. Preload ditambahkan di tahap 1 bersama zona hijau.

- [ ] **Step 5: Jalankan seluruh tes**

Run: `cd web && npm test && npm run kontras`
Hasil yang diharapkan: semua PASS, kontras keluar 0.

- [ ] **Step 6: Bukti base path di hasil build**

Run (PowerShell, karena Git Bash mengubah path): `cd web; $env:SISI_BASE='/sisi-web-staging/'; npx vite build; Select-String -Path dist/assets/*.css -Pattern '/sisi-web-staging/fonts/' | Measure-Object | % Count; Get-ChildItem dist/fonts`

Hasil yang diharapkan:
- jumlah ≥ 1 (URL font ikut base);
- `dist/fonts/` berisi tiga woff2 dan `LISENSI-FONT.txt`.

Kalau URL tidak ikut base, jangan pakai jalur relatif ke `public/`. Pindahkan berkas ke `src/assets/fonts/` dan ganti URL menjadi relatif `../assets/fonts/…`, supaya Vite yang meng-hash dan menambahkan base. Sesuaikan tes Step 2.

- [ ] **Step 7: Titik periksa**

Run: `git status --short web`
Hasil yang diharapkan: berkas baru di `public/fonts/`, `styles/font.css`, `test/font.test.js`, ditambah perubahan di `main.jsx`, `tokens.css`, `menuAtas.css`, `verifikasiTiang.css`, dan `package.json`. `dist/` dan zip tidak ikut, karena sudah di-.gitignore.

---

### Task 3: Audit putih murni + periksa visual + staging

**Files:**
- Modify (bila temuan Step 1): CSS yang memakai `var(--putih)` untuk elemen yang wajib putih murni
- Modify: `docs/pratinjau-mingguan/<minggu berjalan>.md` (catatan kerja)

**Interfaces:**
- Consumes: token Task 1 dan font Task 2.
- Produces: tidak ada untuk tahap berikutnya.

- [ ] **Step 1: Audit `var(--putih)`**

Run: `cd web && grep -rn -- "var(--putih)" src | grep -iE "logo|qr|ttd|tanda|cetak|print|barcode"`

Yang sudah diketahui:
- `.db-logo` sudah `#fff` langsung, jadi aman.
- Kartu login (`login.css:184`), kenop `baf-toggle`, dan garis pie `Grafik.jsx:307` boleh ikut gading.

Setiap temuan lain yang memang harus putih murni diganti `#fff`, dengan komentar singkat "putih murni: <alasan>". Hasil yang diharapkan: daftar temuan beserta keputusannya dicatat di pratinjau mingguan.

- [ ] **Step 2: Tangkapan layar terang + gelap**

Jalankan `npm run dev`, lalu pakai `playwright-cli` (skill) untuk 3 halaman: **Penerusan WO**, **Verifikasi Tiang**, **Login**. Ambil di 1440 px, tema terang dan gelap, simpan ke scratchpad.

Hasil yang diharapkan:
- latar halaman gading, kartu gading-terang;
- bilah atas tetap hijau;
- label FEEDER tampil dengan Plex Mono (huruf `0` bergaris miring khas Plex, bukan Consolas);
- tema gelap tanpa petak gading terang.

- [ ] **Step 3: Periksa Review Focus 3 dan 4 di tangkapan Penerusan WO**

Yang dicek:
- chip draf (`k-status--draf`) tetap terbaca di atas gading;
- hover baris tabel dan hover tombol bergaris tetap terlihat berubah.

Kalau ada yang tidak terlihat, laporkan ke Master Guswan dengan tangkapannya. Jangan menggeser token sendiri di luar spec.

- [ ] **Step 4: Bangun zip staging**

Run: `cd web && npm run zip:staging`
Hasil yang diharapkan: `sisi-web-staging.zip` terbentuk tanpa galat "index.html tidak memakai base". Unggah ke Hostinger **hanya** atas perintah Master Guswan.

- [ ] **Step 5: Catat di pratinjau mingguan**

Tambahkan ke berkas minggu berjalan di `docs/pratinjau-mingguan/`:
- isi tahap 0;
- hasil `npm test` dan `npm run kontras`;
- ukuran font total;
- hasil audit putih;
- jalur tangkapan layar;
- status: belum commit, belum deploy.

- [ ] **Step 6: Titik periksa akhir**

Run: `cd web && npm test && npm run kontras && git status --short`
Hasil yang diharapkan: semua PASS, kontras keluar 0, perubahan sesuai Task 1–3, tanpa commit.
