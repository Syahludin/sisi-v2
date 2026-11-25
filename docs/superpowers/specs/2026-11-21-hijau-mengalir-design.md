# Desain "Hijau Mengalir": 60 hijau, 30 gading, 10 emas untuk web dan HP SiSi

Tanggal: 21 Nov 2026. Pemilik: Master Guswan. Status: menunggu persetujuan.
Lanjutan dari `2026-11-11-desain-hijau-rimba-design.md` (disebut "spec 11 Nov"). Yang tidak disebut di sini tetap mengikuti spec 11 Nov: nama token, empat pola tata letak (§6), aturan merah dan kuning petir, tahapan rilis staging lalu production.
Acuan visual: kanvas https://claude.ai/artifact/MLmgNgaTqPkHybmZC3Gqpu, artboard **G · F1 dikembangkan** (web 1440 + HP 390 + lembar token).

## 1. Maksud

Tampilan Hijau Rimba (sudah di production web sejak 12 Nov) terasa datar: semua latar terang kehijauan, kartu putih, tanpa hierarki warna. Master Guswan memilih komposisi 60-30-10 dengan arah "mengalir":
- **60 hijau** sebagai zona atas (bilah busbar, judul, KPI).
- **30 gading** sebagai latar isi.
- **10 emas** untuk angka, garis, dan ornamen.

Peralihan hijau ke gading berupa gradasi singkat, tanpa kartu terpisah.

## 2. Tujuan, bukan tujuan, anti-tujuan

**Tujuan**
- Satu komponen **zona hijau** dipakai semua halaman. Zona ini menggantikan `.hlm-header`, isinya judul, subjudul, aksi, dan baris KPI opsional, lalu memudar ±50 px ke gading.
- Palet gading dan emas ditambahkan sebagai token. Nilai token lama digeser seperlunya supaya 25 halaman web ikut berubah tanpa disentuh satu per satu, sama seperti tahap 0 spec 11 Nov.
- Tipografi: Fraunces untuk judul dan angka KPI, IBM Plex Mono untuk label FEEDER. Keduanya dihosting sendiri.
- Bilah busbar tetap. Motif SUTM (gardu, tiang, trafo, pohon) dipindah dari kepala halaman ke ujung kanan bus.
- HP memakai palet, font, zona hijau, dan bilah bawah bergaya pemutus yang sama.

**Bukan tujuan**
- Mengubah alur, endpoint, atau data.
- Kaca (glass) atau neumorfisme di halaman kerja. (Grain hanya di zona hijau, lihat §4.1.)
- Mengubah logo.

**Anti-tujuan** (dianggap gagal walau selesai)
- Ada pita kosong di antara KPI dan isi halaman. Inilah masalah yang dibereskan di revisi G.
- Teks emas di atas gading memakai `#c9a227`. Kontrasnya cuma 2,38, jadi warna itu hanya untuk garis dan ornamen.
- Kontras teks di bawah WCAG AA, atau font membuat bundle web naik lebih dari 120 KB.

## 3. Palet

### 3.1 Token baru (web `tokens.css`, HP `AppColors`, nilainya sama)

| Token | Terang | Gelap | Pakai |
|---|---|---|---|
| `--zona-hijau` | `#153f2c` | `#0d2a1d` | latar bilah atas + zona hijau (satu warna, menyatu) |
| `--gading` | `#f6f1e4` | `#0f1a14` | latar isi halaman |
| `--gading-terang` | `#fffdf7` | `#16231c` | permukaan tabel/panel di atas gading |
| `--garis-gading` | `#e6dcc2` | `#2a3b31` | garis baris tabel |
| `--garis-gading-halus` | `#efe7d2` | `#213128` | garis pemisah halus, hover baris |
| `--emas` | `#c9a227` | `#c9a227` | angka KPI di hijau, label kecil di hijau, garis judul bagian, ornamen |
| `--emas-terang` | `#e8cf73` | `#e8cf73` | ujung terang gradasi logam |
| `--emas-gelap` | `#a8871f` | `#a8871f` | ujung gelap gradasi logam |
| `--emas-teks` | `#7a5f0c` | `#d9b84a` | **teks** emas di atas gading (tautan sekunder, label kategori) |
| `--di-hijau` | `#fff` | `#fff` | teks utama di zona hijau |
| `--di-hijau-redup` | `#b9cfc1` | `#b9cfc1` | label/subbaris di zona hijau |
| `--angka-bahaya-di-hijau` | `#f2a7a7` | `#f2a7a7` | angka KPI yang perlu perhatian (mis. menunggu regu) |
| `--emas-logam` | `linear-gradient(135deg, #e8cf73, #c9a227 55%, #a8871f)` | sama | hanya lencana kecil (inisial avatar, ikon unggulan), maksimal 1–2 per layar |

### 3.2 Token lama yang digeser (terang saja; gelap tetap)

| Token | Lama | Baru | Alasan |
|---|---|---|---|
| `--putih` | `#fff` | `#fffdf7` | permukaan kartu/tabel ikut gading (109 rujukan) |
| `--neutral-50` | `#f1f5f2` | `#f6f1e4` | latar halaman = gading (52 rujukan) |
| `--neutral-100` | `#e7eee9` | `#efe7d2` | hover / latar sekunder hangat |
| `--neutral-150` | `#dbe4de` | `#e6dcc2` | garis tabel (89 rujukan) |
| `--neutral-200` | `#ccd7d0` | `#d8cdb0` | bingkai tombol bergaris, input |
| `--brand-50` | `#eef5ef` | tetap | tint pilihan/hover hijau tetap hijau, supaya "terpilih" beda dari latar |

Netral teks (`--neutral-500` ke atas) tetap kehijauan karena lulus di gading. Contoh: `#5c6f65` / `#f6f1e4` = 4,75.

### 3.3 Status (lencana datar, selalu dengan teks; ikon menurut spec 11 Nov §4)

| Status | Latar | Teks | Kontras |
|---|---|---|---|
| Proses / draf | `#f3e8c6` | `#6b520a` | 6,05 |
| Diteruskan | `#e6ecf3` | `#2c4a6b` | 7,68 |
| Selesai | `#e3efe5` | `#1f6b45` | 5,46 |
| Menunggu / tolak | `#fae4e4` | `#a63a3a` | 5,26 |

Token `--accent-100`/`--accent-700` (draf) diganti nilainya ke baris Proses. Diteruskan menjadi `k-status--terus` baru. Biru ini dipakai **hanya** untuk status ini.

Kuning petir `#ffd21e` tetap hanya untuk menu aktif di bus, status bertegangan, dan perhatian. Teks di atasnya `--di-aksen` `#0d2a1d` (10,61).

### 3.4 Kontras yang sudah dihitung (rumus `web/scripts/kontras.cjs`)

| Pasangan | Rasio |
|---|---|
| `#fff` / hijau | 11,80 |
| `#b9cfc1` / hijau | 7,17 |
| emas / hijau | 4,88 |
| `#f2a7a7` / hijau | 6,10 |
| `#7a5f0c` / gading | 5,37 |
| `#7a5f0c` / gading-terang | 5,95 |
| `#1f6b45` / gading | 5,73 |
| `#d9b84a` / `#16231c` (gelap) | 8,45 |

Semua pasangan ini ditambahkan ke `PASANGAN` di `kontras.cjs` dan ke `test/kontras.test.js`.

## 4. Gradasi: berpatokan konten, bukan tinggi layar

- Hijau **berhenti tepat di bawah blok KPI**, atau di bawah judul kalau halaman tidak punya KPI.
- Peralihan ke gading: **52 px di web, 40 px di HP**. Isi pita peralihan hanya ornamen: dua garis emas memudar (`rgba(201,162,39,0)` → `.7` → `0`) dengan belah ketupat 10 px di tengah. Tidak boleh ada teks atau kontrol di pita ini.
- CSS, dengan fallback sRGB ditulis dulu:
  ```css
  .hlm-header::after {           /* pita peralihan, milik zona hijau */
    content: ""; display: block; height: 52px;
    background: linear-gradient(to bottom, var(--zona-hijau), var(--gading));
    background: linear-gradient(to bottom in oklch, var(--zona-hijau), var(--gading));
  }
  ```
  Ornamen dipasang sebagai elemen di dalam pita, bukan gambar latar.
- Isi halaman duduk di `--gading`. Jadi halaman pendek maupun panjang tidak pernah punya ruang kosong di tengah. Gradasi tidak dipasang di `body` atau `.hlm`.
- **HP (Flutter)** tidak punya interpolasi OKLCH. Pakai `LinearGradient` dengan 5 titik yang dihitung sekali dari OKLCH (dicatat di `app_colors.dart` sebagai `zonaPudar`), supaya tidak belang abu-abu di tengah.

### 4.1 Pola guilloché (ditambahkan 22 Nov, sempat terlewat dari artboard G)

- Garis gelombang emas `#c9a227` berjalin (stroke 0,8), berulang dari kiri ke kanan.
  - Web: ubin 80 × 28 berisi dua gelombang utama dan dua gelombang tipis (.55), token `--pola-guilloche`.
  - HP: ubin 64 × 24 berisi dua gelombang, `PolaGuilloche`.
- Kepekatan .16 di web dan .18 di HP. Paling tegas di bilah atas / app bar, lalu memudar di zona hijau (penuh di atas, .25 di tengah, 0 di ujung hijau). Tidak ada di pita peralihan maupun di gading.
- Fase ubin di kepala halaman web disambung dengan bilah atas (geser 21 px).
- **Tekstur grain** (ditambahkan 22 Nov atas permintaan Master Guswan): noise putih halus artboard G di bilah atas + zona hijau, rata (tidak memudar).
  - Web: token `--tekstur-grain`, SVG `feTurbulence` fractalNoise baseFrequency .85, 2 oktaf, alfa .05, ubin 160 px; lapisan latar paling atas di `.db-bar` dan `.hlm-header`.
  - HP: `TeksturGrain` (Flutter tidak punya feTurbulence): titik putih acak berbenih tetap, 55% x alfa .05, ubin 64 px, di-raster sekali (`RepaintBoundary`). Terang rata-rata hijau 63 → 68 sama dengan web.
  - Tidak dipasang di gading / kartu isi.

## 5. Bilah atas (web)

Struktur `MenuAtas.jsx` tetap:
- sumber + "Semua Menu";
- bus 4 px di `top: 22px`;
- isolator 26×8;
- pemutus 15 px dengan label FEEDER di bawah;
- aktif = kuning dengan cahaya, terbuka = `#8fbfa3` terisi, "+" = putus-putus.

Perubahannya:
1. Latar bilah = `--zona-hijau`, sama dengan kepala halaman. Bilah dan zona hijau dipisah hanya garis 1 px `rgba(201,162,39,.25)`.
2. **Motif pindah ke bilah**: di ujung kanan bus ada ikon gardu (kotak + petir), lalu kawat ke 3 tiang SUTM (navy `#0e1f4d`), trafo, dan 2 pohon. Akibatnya `.hlm-header` tidak lagi memuat `MotifJaringan`. SVG inline ≤ 3 KB, tanpa animasi.
3. **Aturan sempit**: menu lebih penting dari motif.
   - Motif hanya tampil kalau lebar bilah ≥ 1280 px **dan** menu terbuka ≤ 4.
   - Selain itu motif disembunyikan dan bus memanjang sampai blok pengguna.
   - Menu ke-5 dan seterusnya masuk "N lagi" (perilaku `ma-lagi` yang sudah ada).
4. Blok pengguna: avatar inisial berlatar `--emas-logam` dengan teks `#0d2a1d` (6,35), nama 12,5 px putih, peran 10,5 px `--bar-redup`.

## 6. Zona hijau (kepala halaman)

Komponen ini menggantikan isi `.hlm-header` di `dashboard.css` dan dipakai oleh 16 halaman. Perubahannya CSS dulu, lalu JSX per halaman hanya bila halaman itu punya KPI.

Susunan dari atas:
1. **Label kategori**: 11 px, huruf kapital, `letter-spacing .14em`, `--emas`. Contoh: "OPERASI DISTRIBUSI · FEEDER 02".
2. **Judul**: Fraunces 500, 34 px web / 26 px HP, `line-height 1.1`, `--di-hijau`.
3. **Subjudul**: satu kalimat 13 px, `--di-hijau-redup`.
4. **Aksi** di kanan: satu tombol utama (`k-tombol--terang` atau emas-logam) + tombol kaca.
5. **Baris KPI** (opsional, kelas `k-stat` di hijau):
   - tiap sel berisi label 12 px redup, angka Fraunces 500 38 px (HP 28 px) berwarna `--emas` (atau `--angka-bahaya-di-hijau` untuk angka perhatian), lalu subbaris 12 px redup;
   - pemisah antarsel garis tegak 1 px `rgba(201,162,39,.45)`;
   - maksimal 4 sel di web dan 3 di HP;
   - angka memakai `tabular-nums`.
6. **Pita peralihan** 52 / 40 px (§4).

Padding web `26px 32px 0`, HP `16px 16px 0`.

## 7. Isi di atas gading

- **Judul bagian**: Fraunces 600, 19 px web / 17 px HP, `--brand-900`. Di bawahnya garis 1 px `--emas` (padding bawah 8 px). Tautan "Lihat semua" di kanan, 12 px tebal, `--emas-teks`. Ini menggantikan judul bus-isolator `k-panel` dari spec 11 Nov §7.
- **Tabel**: tanpa kartu dan bayangan, langsung di gading atau `--gading-terang`.
  - Baris 36 px, garis bawah `--garis-gading`, hover `--garis-gading-halus`.
  - Kepala kolom 11 px kapital `--neutral-500`.
  - Status paling kiri (lencana §3.3).
  - Kaki tabel "Data · N dari M" 12 px `--neutral-500`.
- **Panel samping** (contoh: Regu lapangan, Padam terencana): kolom 320 px, dipisah garis tegak `--garis-gading`, tanpa latar sendiri.
- **Radius**: lencana 999 px, tombol 6 px, input 6 px, panel 8 px.

## 8. Tipografi dan font

| Peran | Font | Bobot | Ukuran |
|---|---|---|---|
| Judul halaman, judul bagian, angka KPI | Fraunces (`opsz` 9..144) | 500 / 600 | 34 / 19 / 38 px |
| Isi, tabel, tombol | `--font` lama (Segoe UI, Roboto, system-ui) | 400–700 | 12 / 13 / 15 px |
| Label FEEDER, kode WO, kode tiang | IBM Plex Mono | 500 / 600 | 9,5–15 px |

**Web**
- Self-host di `web/public/fonts/`, woff2 subset Latin: Fraunces variabel (wght 500–600, opsz) dan Plex Mono 500 + 600.
- `font-display: swap`, `<link rel="preload">` hanya untuk Fraunces.
- Anggaran ≤ 120 KB total. Plex Mono sekarang sudah dirujuk di `menuAtas.css`, tapi tidak pernah dimuat (jatuh ke Consolas). Ini ikut beres.
- Tanpa Google Fonts, supaya tidak ada permintaan ke pihak ketiga dan tetap jalan tanpa internet luar.
- Token baru: `--font-judul: Fraunces, Georgia, serif;` dan `--font-kode: "IBM Plex Mono", ui-monospace, Consolas, monospace;`.

**HP**
- Aset `mobile/assets/fonts/` (Fraunces 500 / 600 statis, Plex Mono 500), didaftarkan di `pubspec.yaml`.
- `AppTheme` memakai Fraunces hanya untuk `headlineSmall` / `titleLarge` / angka KPI. Tambahan APK ≤ 400 KB.

## 9. HP

1. `AppColors`: tambah konstanta §3.1 (`zonaHijau`, `gading`, `gadingTerang`, `garisGading`, `emas`, `emasTeks`, `diHijauRedup`, `angkaBahayaDiHijau`, `zonaPudar` [5 titik]) dan geser `surface` / `neutral50…200` seperti §3.2.
2. Widget `ZonaHijau` baru (`widgets/zona_hijau.dart`):
   - parameter `label`, `judul`, `sub`, `kpi` (≤ 3), `aksi`;
   - bus tipis di app bar seperti web;
   - pita pudar 40 px dengan ornamen.
3. **Bilah bawah bergaya pemutus**: kotak pemutus di atas ikon. Tab aktif berisi kuning dengan label `--di-aksen`, sisanya garis `#8fbfa3` di latar `--zona-hijau`. Melanjutkan yang sudah ada di 1.0.78.
4. Layar pertama yang memakai `ZonaHijau`: Beranda, WO saya (`wo_tim_screen`), Jalur tiang, Switching, daftar Gangguan. Layar lain ikut berubah warna lewat token.
5. Mode gelap HP tetap ditunda (spec 11 Nov §8).

## 10. Mode gelap web

- Zona hijau `#0d2a1d` memudar ke `--gading` gelap `#0f1a14`, dan permukaan memakai `#16231c`.
- Emas garis/angka tetap `#c9a227`. Teks emas di permukaan gelap memakai `--emas-teks` = `#d9b84a`.
- Lencana status gelap memakai pasangan gelap yang sudah ada (`--accent-100` `#3a3016`, `--red-100` `#3a1d1d`, `--success-100` `#1e3a2a`) ditambah Diteruskan `#1c2a3a` / `#a9c4e3`. Nilai pasti ditentukan pembangun lewat `npm run kontras`.

## 11. Tahapan (masing-masing bisa dirilis ke staging sendiri)

| Tahap | Isi | Bukti |
|---|---|---|
| 0 | Token §3 + font §8 (web) + pasangan kontras baru. Semua halaman jadi gading, belum ada tata letak berubah. | `npm run kontras`, `npm test`, tangkapan 3 halaman terang/gelap |
| 1 | Bilah atas §5 (motif pindah, aturan sempit) + zona hijau §6 lewat CSS `.hlm-header` (16 halaman sekaligus) + judul bagian & tabel §7. Percontohan penuh: **Penerusan WO** (KPI + tabel + panel samping seperti artboard G). | tangkapan Penerusan WO 1440 / 1280 / 390 px, banding dengan artboard G |
| 2 | Baris KPI untuk halaman yang punya angka (Dashboard, Verifikasi Tiang, Master Jaringan, Approval P0, Jadwal Padam); halaman lain cukup zona hijau tanpa KPI. | tangkapan per halaman |
| 3 | HP §9: `AppColors`, font, `ZonaHijau`, bilah bawah, 5 layar; APK staging. | `flutter analyze`, `flutter test`, tangkapan 5 layar |

Rilis: staging dulu (`sisi-web-staging`, APK staging), production atas perintah Master Guswan. Commit hanya bila diminta.

## 12. Risiko

- **Bilah atas penuh** pada 4 menu + motif. Diatasi aturan sempit §5.3. Diuji di 1280 px dengan 5 menu terbuka.
- **`--putih` jadi gading-terang**: elemen yang memang harus putih murni (lingkaran logo, latar QR / cetak BA) harus memakai `#fff` langsung. Pembangun mencari pemakaian `--putih` di `login.css`, `beritaAcara.css`, `baForm.css`, dan cetak PDF sebelum menggeser.
- **Fraunces** di layar Windows tanpa hinting bisa tampak tipis di ukuran kecil, jadi tidak dipakai di bawah 17 px.
- **Gradasi OKLCH** tidak didukung peramban lama. Fallback sRGB ditulis dulu (§4).

## 13. Diserahkan ke pembangun

- Bentuk persis ikon gardu di ujung bus, dalam gaya yang sama dengan motif tiang/trafo/pohon yang ada.
- Titik pecah web di bawah 1280 px: KPI menjadi 2×2, panel samping turun ke bawah tabel.
- Nilai gelap pasti untuk lencana Diteruskan dan `--garis-gading` gelap, setelah uji kontras.
