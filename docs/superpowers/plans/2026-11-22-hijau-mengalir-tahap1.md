# Hijau Mengalir, Tahap 1 (bilah atas + zona hijau + percontohan Penerusan WO) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (dipilih Master Guswan: kerja langsung). Steps use checkbox (`- [ ]`) syntax.

**Goal:** Bilah atas dan kepala halaman menjadi satu zona hijau yang memudar ±52 px ke gading di 16 halaman sekaligus. Motif SUTM pindah ke ujung bus. Penerusan WO menjadi percontohan penuh: label, judul Fraunces, baris KPI, dan isi tanpa kartu.

**Architecture:**
- **Aturan motif:** keputusan "motif bilah muat atau tidak" adalah fungsi murni `motifBilahMuat` di `katalog.js`, berdampingan dengan `sembunyiRel`. `MenuAtas.jsx` memakainya dengan ukuran yang sudah diukur ResizeObserver.
- **Zona hijau:** seluruhnya lewat CSS `.hlm-header` di `dashboard.css`. Kepala halaman dibuat selebar area isi dengan margin negatif sebesar padding `.db-isi`, lewat variabel `--isi-x` / `--isi-y`. Gradasi OKLCH punya fallback sRGB. Ornamen dipasang di `::after`, tanpa JSX baru di 15 halaman lain.
- **KPI:** kelas `.hlm-kpi` / `.hlm-kpi-sel` dipakai Penerusan WO lewat fungsi murni `kpiPenerusan(ringkas)` di `penerusanWo.js`.

**Tech Stack:** Vite + React, CSS, Node `node:test`, playwright-cli untuk tangkapan.

**Spec:** `docs/superpowers/specs/2026-11-21-hijau-mengalir-design.md` (§4 gradasi, §5 bilah atas, §6 zona hijau, §7 isi di gading, §8 preload Fraunces, §11 tahap 1). Lanjut dari `2026-11-22-hijau-mengalir-tahap0.md` (token dan font sudah ada).

## Global Constraints

- Token dari tahap 0 dipakai apa adanya: `--zona-hijau`, `--gading`, `--gading-terang`, `--garis-gading(-halus)`, `--emas`, `--emas-teks`, `--emas-logam`, `--di-hijau(-redup)`, `--angka-bahaya-di-hijau`, `--font-judul`, `--font-kode`.
- Pita peralihan 52 px di web (≤ 640 px: 40 px). Tidak boleh ada teks atau kontrol di pita ini.
- Fraunces tidak dipakai di bawah 17 px.
- Kuning petir hanya untuk aktif / bertegangan. Tombol utama di zona hijau memakai `--emas-logam` dengan teks `--di-aksen` (4,50–6,35:1). Tombol kuning tidak dipakai lagi.
- Motif bilah tampil hanya bila lebar bilah ≥ 1280 px **dan** rel ≤ 4 menu **dan** sisa ruang rel ≥ lebar motif. Menu lebih penting dari motif.
- Tidak ada perubahan endpoint atau data. Angka KPI hanya dari `data.ringkas` yang sudah ada.
- Teks antarmuka dan komentar memakai bahasa Indonesia. Commit hanya bila Master Guswan meminta (titik periksa = `git status`).

## Review Focus

1. **Halaman tanpa `.hlm-header` di awal** (Beranda, BaForm di dalam BeritaAcara). Diharapkan: Beranda tidak berubah, BaForm mendapat zona hijau selebar isi tanpa celah. Dicek visual di Task 3.
2. **Menu turun dari tombol di kepala halaman** (contoh "Buat BA"). Diharapkan: tetap bisa keluar dari zona hijau, tidak terpotong. Karena itu `.hlm-header` tidak boleh memakai `overflow: hidden`. Dicek di Task 3.
3. **Layar sempit ≤ 640 px.** Diharapkan: margin negatif mengikuti padding `.db-isi` 12 px, KPI menjadi 2 kolom, pita 40 px. Dicek dengan tangkapan 390 px di Task 4.
4. **Bilah dengan 5 menu di 1280 px.** Diharapkan: motif hilang dan "N lagi" tetap berfungsi. Diuji oleh fungsi di Task 1 dan tangkapan di Task 2.
5. **Tema gelap.** Diharapkan: zona `#0d2a1d` memudar ke `#0f1a14` tanpa garis terang, ornamen emas tetap redup. Dicek dengan tangkapan di Task 3.

---

### Task 1: Aturan motif bilah (fungsi murni)

**Files:** Modify `web/src/katalog.js` (sesudah `sembunyiRel`); Test `web/test/katalog.test.js`.

**Interfaces:**
- Produces: `export const LEBAR_MOTIF_BILAH = 236;` dan `export function motifBilahMuat(tampil: string[], lebar: Record<string,number>, ruang: number, lebarBilah: number, { motif = LEBAR_MOTIF_BILAH, tambah = 76, lagi = 104, adaLagi = false, maks = 4, minBilah = 1280 } = {}): boolean`.
- `tampil` adalah kode rel yang tampil (rel dikurangi `sembunyi`). Hasilnya `true` hanya bila `lebarBilah >= minBilah`, `tampil.length <= maks`, tidak `adaLagi`, dan `ruang - (Σ lebar tampil + tambah) >= motif`.

- [ ] **Step 1: Tulis tes yang gagal**

`motifBilahMuat`:
- `(['A','B','C'], {A:150,B:150,C:150}, 900, 1440)` → `true` (sisa 900−526 = 374 ≥ 236);
- lebar bilah 1279 → `false`;
- 5 menu kecil `{A..E: 60}` dengan ruang 900 → `false` (lebih dari 4);
- ruang 700 dengan 3×150 → `false` (sisa 174 < 236);
- `adaLagi: true` → `false`;
- rel kosong, ruang 400, bilah 1440 → `true`.

- [ ] **Step 2:** `cd web && node --test test/katalog.test.js` → FAIL (`motifBilahMuat` bukan fungsi).
- [ ] **Step 3:** Implementasikan di `katalog.js` dengan komentar satu kalimat (spec §5.3).
- [ ] **Step 4:** Tes yang sama → PASS.

### Task 2: Bilah atas (motif di ujung bus, garis emas, avatar emas)

**Files:** Modify `web/src/components/MenuAtas.jsx`, `web/src/components/menuAtas.css`, `web/src/pages/dashboard.css` (`.db-bar`, `.db-avatar`).

**Interfaces:**
- Consumes: `motifBilahMuat`, `LEBAR_MOTIF_BILAH` (Task 1).
- Produces: komponen lokal `MotifBilah` (SVG `viewBox="0 0 236 73"`) dan kelas `.ma-motif`.

- [ ] **Step 1: `MenuAtas.jsx`**
  - Ukur `lebarBilah` dari `relEl.current.parentElement` (bilah) di ResizeObserver yang sudah ada.
  - Hitung `tampilMotif = ruang > 0 && motifBilahMuat(rel.filter(k => !sembunyi.includes(k)), lebar, ruang, lebarBilah, { adaLagi: sembunyi.length > 0 })`.
  - Render `<MotifBilah />` di ujung `.ma-rel` bila `tampilMotif`.
- [ ] **Step 2: Isi SVG `MotifBilah`** (`aria-hidden`, tanpa animasi, ≤ 3 KB):
  - gardu: kotak 22×24 di bus (y 12–36), garis `--bar-garis`, isi `--bar-latar`, petir `--accent-600`;
  - kawat dua lendutan dari gardu ke 3 tiang (x ≈ 70 / 130 / 190, palang di y ≈ 18);
  - trafo kecil di tiang kedua;
  - 2 pohon (lingkaran `rgba(143,214,173,.32)`).
  - **Warna tiang:** memakai `--bar-garis`, **bukan** navy `#0e1f4d`, karena navy di atas hijau hanya ±1,2:1 sehingga tak terlihat. Keputusan ini dicatat di ledger.
- [ ] **Step 3: CSS**
  - `.ma-rel { position: relative; }`
  - `.ma-motif { position: absolute; right: 0; top: 0; width: 236px; height: 73px; background: var(--bar-latar); pointer-events: none; }`, supaya bus tampak berhenti di gardu.
  - `.db-bar`: `border-bottom: 1px solid rgba(201, 162, 39, .25)` (ganti garis kuning 3 px) dan `background: var(--zona-hijau)`.
  - `.db-avatar`: `background: var(--emas-logam); color: var(--di-aksen)`.
- [ ] **Step 4:** `cd web && npm test` → semua PASS.

### Task 3: Zona hijau `.hlm-header` + preload Fraunces

**Files:**
- Modify: `web/src/pages/dashboard.css` (`.db-isi`, `.hlm-header`, `.hlm-judul`, `.hlm-aksi`, aturan ≤ 900 / ≤ 640), `web/index.html` (preload)
- Create: `web/test/zonaHijau.test.js`
- Modify: `web/package.json` (daftar tes)

**Interfaces:**
- Produces kelas CSS untuk Task 4:
  - `.hlm-label` (label kategori);
  - `.hlm-kpi` (baris KPI, grid);
  - `.hlm-kpi-sel` dengan `> span` (label), `> b` (angka), `> small` (subbaris);
  - `.hlm-kpi-sel--bahaya` (angka `--angka-bahaya-di-hijau`).

- [ ] **Step 1: Tulis tes string yang gagal di `test/zonaHijau.test.js`**
  - `dashboard.css` blok `.hlm-header` memuat `linear-gradient(to bottom in oklch`, dan deklarasi `linear-gradient(to bottom,` (sRGB) muncul **sebelum** versi oklch di blok yang sama.
  - Blok `.hlm-header` tidak memuat `data:image/svg+xml` (motif sudah pindah ke bilah) dan tidak memuat `overflow: hidden`.
  - `.hlm-judul h1` memakai `var(--font-judul)`.
  - Ada `.hlm-kpi`, `.hlm-kpi-sel--bahaya`, dan `.hlm-label`.
  - `index.html` memuat `rel="preload"` + `fonts/fraunces-latin-opsz-normal.woff2` + `crossorigin`.
- [ ] **Step 2:** `node --test test/zonaHijau.test.js` → FAIL.
- [ ] **Step 3: Implementasi**
  - `.db-isi { --isi-y: 20px; --isi-x: 24px; padding: var(--isi-y) var(--isi-x); }`. Di ≤ 900 px nilainya 16 / 16, di ≤ 640 px 12 / 12, menggantikan aturan padding lama.
  - `.hlm-header`:
    - `margin: calc(-1 * var(--isi-y)) calc(-1 * var(--isi-x)) 0;`
    - `padding: 26px calc(var(--isi-x) + 8px) 52px;`
    - `border-radius: 0; box-shadow: none; border-bottom: 0;`
    - `background: linear-gradient(to bottom, var(--zona-hijau) 0, var(--zona-hijau) calc(100% - 52px), var(--gading) 100%);` lalu deklarasi yang sama dengan `in oklch`.
    - `::after` ornamen: `position: absolute; left: calc(var(--isi-x) + 8px); right: calc(var(--isi-x) + 8px); bottom: 21px; height: 10px; pointer-events: none;`, berisi dua garis 1 px emas memudar (`rgba(201,162,39,0)` → `.7`) dan belah ketupat 10 px emas di tengah (SVG data URI `M5 0l5 5-5 5-5-5z` fill `%23c9a227`).
    - Keturunan ditambah `margin-bottom: 4px` ke isi berikutnya; tidak ada celah di bawah pita.
  - `.hlm-judul h1`: `font: 500 34px/1.1 var(--font-judul); color: var(--di-hijau)`.
  - `.hlm-judul p`: `color: var(--di-hijau-redup)`.
  - `.hlm-label`: `font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: var(--emas); font-weight: 700`.
  - Tombol di zona hijau:
    - `.hlm-header .k-tombol--utama`: `background: var(--emas-logam); color: var(--di-aksen)`, hover `filter: brightness(1.06)`;
    - `.k-tombol--garis` di zona hijau memakai gaya kaca (`rgba(255,255,255,.08)`, garis `rgba(255,255,255,.28)`, teks putih).
  - `.hlm-kpi`:
    - `flex-basis: 100%; display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, max-content)); margin-top: 10px;`
    - setiap sel dipisah `border-left: 1px solid rgba(201,162,39,.45)`, kecuali sel pertama;
    - `padding: 0 24px` (sel pertama `padding-left: 0`);
    - label dan subbaris 12 px `--di-hijau-redup`;
    - angka `font: 500 38px/1.15 var(--font-judul); color: var(--emas); font-variant-numeric: tabular-nums`.
  - ≤ 640 px:
    - pita 40 px (`padding-bottom: 40px`, gradasi `calc(100% - 40px)`, ornamen `bottom: 15px`);
    - h1 26 px;
    - KPI `grid-template-columns: 1fr 1fr`, angka 28 px, dan sel ganjil tanpa garis kiri.
  - Aturan lama `.hlm-header { … background: var(--gradien-sisi) }` di ≤ 640 px dihapus.
  - `index.html`: `<link rel="preload" href="/fonts/fraunces-latin-opsz-normal.woff2" as="font" type="font/woff2" crossorigin />` sesudah `<base>`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Bukti preload ikut base**

Build staging, lalu `dist/index.html` harus memuat `href="/sisi-web-staging/fonts/fraunces-latin-opsz-normal.woff2"`. Kalau tidak, pakai href relatif `fonts/…` (dihitung dari `<base>`), lalu sesuaikan tes.
- [ ] **Step 6: Tangkapan 1440 px, terang + gelap**

Halaman: Verifikasi Tiang, Penerusan WO, Berita Acara (+ form Buat BA), Beranda. Periksa Review Focus 1, 2, dan 5.

### Task 4: Percontohan Penerusan WO (KPI + isi tanpa kartu)

**Files:** Modify `web/src/penerusanWo.js`, `web/src/pages/PenerusanWo.jsx:104-114`, `web/src/pages/penerusanWo.css`; Test `web/test/penerusanWo.test.js`.

**Interfaces:**
- Consumes: kelas Task 3.
- Produces: `export function kpiPenerusan(r = {}): { kunci: string, label: string, nilai: number, sub: string, bahaya: boolean }[]` dengan 4 sel:
  - `baru` "Belum diteruskan": `bahaya = nilai > 0`, `sub` = `'N WO ganda'` bila `r.ganda > 0`, selain itu `'perlu diteruskan ke tim'`;
  - `terkirim` "Terkirim ke tim": `sub` `'menunggu dikerjakan'`;
  - `dikerjakan` "Dikerjakan": `sub` `'sedang di lapangan'`;
  - `selesai` "Selesai": `sub` `'foto sesudah lengkap'`.
  - Nilai yang hilang dihitung 0.

- [ ] **Step 1: Tulis tes yang gagal**
  - `kpiPenerusan({ baru: 3, terkirim: 2, dikerjakan: 1, selesai: 7, ganda: 2 })`: kunci berurutan `['baru','terkirim','dikerjakan','selesai']`, nilai `[3,2,1,7]`, `[0].bahaya === true`, `[0].sub === '2 WO ganda'`.
  - `kpiPenerusan({})`: semua nilai 0, `[0].bahaya === false`, `[0].sub === 'perlu diteruskan ke tim'`.
- [ ] **Step 2:** `node --test test/penerusanWo.test.js` → FAIL.
- [ ] **Step 3: Implementasi**
  - `kpiPenerusan` di `penerusanWo.js`.
  - Kepala Penerusan WO berisi:
    - `<span className="hlm-label">Operasi distribusi</span>`;
    - h1 "Penerusan Tim Temuan Inspeksi";
    - `<p>` "Teruskan temuan inspeksi ke tim lapangan dan pantau sampai selesai.";
    - `<div className="hlm-kpi">` dengan sel `kpiPenerusan(r)`.
  - Baris ringkas lama `x baru · y terkirim …` dihapus, karena kini ada di KPI.
  - `penerusanWo.css` (hanya di `.pw`):
    - `.pw-filter`: tanpa kartu (`background: transparent; border: 0; border-bottom: 1px solid var(--garis-gading); border-radius: 0; padding: 0 0 12px`);
    - `.pw-item` menjadi baris: `border: 0; border-bottom: 1px solid var(--garis-gading); border-left: 4px solid var(--pw-w); border-radius: 0; background: var(--gading-terang)`, hover `background: var(--garis-gading-halus)`, terpilih tetap `--brand-100` + garis bawah emas (`inset 0 -2px 0 var(--emas)`, menggantikan kuning);
    - `.pw-detail` (kartu rincian): `border: 0; border-left: 1px solid var(--garis-gading); border-radius: 0; background: transparent; padding: 0 0 0 20px`;
    - `.pw-kosong`: `background: var(--gading-terang); border: 0; border-top: 1px solid var(--emas)`.
    - Di ≤ 1000 px (dua langkah) `.pw-detail` tanpa garis kiri dan tanpa padding kiri.
- [ ] **Step 4:** `npm test` → PASS, `npm run kontras` → keluar 0.
- [ ] **Step 5: Tangkapan Penerusan WO dengan data tiruan berisi**

Siapkan ringkas `{baru:3, terkirim:2, dikerjakan:1, selesai:7, ganda:1}` dan 4 temuan. Ambil di 1440, 1280 (5 menu di rel), dan 390 px, terang + gelap. Bandingkan dengan artboard G. Hasil yang diharapkan:
- KPI emas di hijau, Belum diteruskan merah muda;
- pita pudar tanpa celah;
- daftar berupa baris di gading;
- di 1280 dengan 5 menu, motif hilang.

### Task 5: Zip staging + catatan

- [ ] `cd web && npm test && npm run kontras && npm run zip:staging` → semua lulus, zip terbentuk.
- [ ] Catat di `docs/pratinjau-mingguan/2026-11-22.md`, bagian 6 (lanjutan "tahap 1"): isi, bukti, keputusan, jalur tangkapan, status belum unggah / commit.
