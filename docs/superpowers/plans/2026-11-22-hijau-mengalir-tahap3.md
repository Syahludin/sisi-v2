# Hijau Mengalir, Tahap 3 (HP) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Master Guswan: kerja langsung). Steps use checkbox (`- [ ]`) syntax.

**Goal:** Aplikasi HP memakai palet dan tipografi 60-30-10 yang sama dengan web: latar gading, zona hijau menyatu dengan bagian atas lalu memudar 40 px, angka Fraunces emas, dan bilah bawah bergaya pemutus.

**Architecture:**
- **Warna:** nilai warna ada di `AppColors` (nama lama tetap, beberapa nilai digeser, konstanta baru ditambah). Tes Dart membaca `web/src/styles/tokens.css`, jadi nilai web dan HP tidak bisa berbeda diam-diam.
- **Zona hijau:** satu widget `ZonaHijau` (`widgets/zona_hijau.dart`). Header bersama `HeaderInsJar` / `HalamanHeaderTetap` (`features/insjar/insjar_header.dart`) mendelegasikan ke widget ini, sehingga 13 layar modul berubah sekaligus. Ini setara `.hlm-header` di web.
- **Font:** Fraunces 500 / 600 (instans statis subset Latin, dibuat dengan fonttools dari font variabel OFL) dan IBM Plex Mono 500, disimpan sebagai aset.

**Tech Stack:** Flutter 3.47 / Material 3, `flutter_test`, fonttools (alat bantu di scratchpad, bukan dependensi).

**Spec:** `docs/superpowers/specs/2026-11-21-hijau-mengalir-design.md` §3 (palet), §4 (pita HP 40 px, gradasi 5 titik dihitung dari OKLCH), §8 (font HP ≤ 400 KB), §9 (HP), §11 tahap 3. Nilai web sudah ada di tahap 0–2.

## Global Constraints

- Nama konstanta `AppColors` yang sudah ada **tidak** diganti, karena ±2.500 rujukan memakainya.
- Nilai yang digeser sama dengan web:
  - `surface` → `#FFFDF7`
  - `neutral50` / `100` / `150` / `200` → `#F6F1E4` / `#EFE7D2` / `#E6DCC2` / `#D8CDB0`
  - `accent100` / `accent700` → `#F3E8C6` / `#6B520A`
  - `success100` → `#E3EFE5`
- Kuning petir hanya untuk aktif / bertegangan. Teks di atasnya `brand950`.
- Fraunces tidak dipakai di bawah 17 px.
- Tambahan ukuran APK karena font ≤ 400 KB.
- Mode gelap HP tetap ditunda (spec 11 Nov §8).
- Teks antarmuka bahasa Indonesia. `flutter analyze` harus bersih. Commit hanya bila diminta.

## Review Focus

1. **Status bar di atas zona hijau** pada layar tanpa AppBar (WO tim, Hartek, InsDU, InsJar, Arsip). Diharapkan: area status bar ikut hijau, bukan gading, dan ikon status bar terang.
2. **Header di dalam daftar berpadding** (Gangguan, Jadwal Padam HP, dll.). Diharapkan: tampil sebagai kartu zona (sudut membulat, tanpa pita), bukan zona yang terpotong padding.
3. **Judul panjang / layar 360 px.** Diharapkan: judul Fraunces tetap 1–2 baris dan KPI 3 sel tidak meluap.
4. **Bilah bawah:** tab yang mengikuti role (3–5 item) dan tab aktif berpindah. Diharapkan: pemutus kuning hanya di tab aktif, label terbaca, dan area gesture sistem ikut hijau.
5. **Layar lama yang memakai `AppColors.surface` sebagai "putih murni"** (foto, QR, tanda tangan). Diharapkan: tidak ada yang rusak, karena gading-terang `#FFFDF7` nyaris putih. Dicari dengan grep di Task 1.

---

### Task 1: `AppColors` + tes sinkron dengan web

**Files:** Modify `mobile/lib/theme/app_colors.dart`; Create `mobile/test/warna_sinkron_test.dart`.

**Interfaces** (Produces), konstanta baru:
- `zonaHijau` `#153F2C`, `gading` `#F6F1E4`, `gadingTerang` `#FFFDF7`, `garisGading` `#E6DCC2`, `garisGadingHalus` `#EFE7D2`;
- `emas` `#C9A227`, `emasTerang` `#E8CF73`, `emasGelap` `#A8871F`, `emasTeks` `#7A5F0C`;
- `diHijauRedup` `#B9CFC1`, `angkaBahayaDiHijau` `#F2A7A7`;
- `statusTerusLatar` `#E6ECF3`, `statusTerusTeks` `#2C4A6B`;
- `emasLogam` (`LinearGradient` 135°: `#E8CF73`, `#C9A227` 55%, `#A8871F`);
- `zonaPudar` (`List<Color>` 5 titik `#153F2C` → `#F6F1E4` hasil interpolasi OKLCH, dihitung sekali di scratchpad, nilainya ditulis di komentar).

- [ ] **Step 1: Tes yang gagal**

Baca `../web/src/styles/tokens.css` blok `:root`. Untuk setiap pasangan `[nama web, Color HP]`, nilai heksa harus sama. Pasangan yang dicek:
- `zona-hijau`↔`zonaHijau`, `gading`↔`gading`, `gading-terang`↔`gadingTerang`, `garis-gading`↔`garisGading`, `garis-gading-halus`↔`garisGadingHalus`;
- `emas`, `emas-terang`, `emas-gelap`, `emas-teks`, `di-hijau-redup`, `angka-bahaya-di-hijau`, `status-terus-latar`, `status-terus-teks`;
- `putih`↔`surface`, `neutral-50`/`100`/`150`/`200`, `accent-100`, `accent-700`, `success-100`;
- semua `brand-*`, `red-*`, `neutral-300`…`950`.

Selain itu, `zonaPudar.first == zonaHijau` dan `zonaPudar.last == gading`.
- [ ] **Step 2:** `flutter test test/warna_sinkron_test.dart` → FAIL.
- [ ] **Step 3:** Isi `app_colors.dart`. Lalu grep `AppColors.surface` di berkas foto / QR / tanda tangan, dan ganti ke `Colors.white` hanya bila memang wajib putih. Catat hasilnya di ledger.
- [ ] **Step 4:** Tes → PASS.

### Task 2: Font + tema

**Files:**
- Create: `mobile/assets/fonts/Fraunces-Medium.ttf`, `Fraunces-SemiBold.ttf`, `IBMPlexMono-Medium.ttf`, `LISENSI-FONT.txt`
- Modify: `mobile/pubspec.yaml` (`fonts:`), `mobile/lib/theme/app_theme.dart`, `mobile/lib/widgets/sisi_widgets.dart` (`sisiAppBar`), `mobile/lib/features/shell/dashboard_shell.dart` (latar kerangka)
- Test: `mobile/test/tema_test.dart` (baru)

**Interfaces:** Produces `AppTheme.fontJudul = 'Fraunces'` dan `AppTheme.fontKode = 'IBMPlexMono'`.

- [ ] **Step 1: Siapkan font**
  - Unduh `Fraunces[SOFT,WONK,opsz,wght].ttf` dan `IBMPlexMono-Medium.ttf` dari repo `google/fonts` (OFL) ke scratchpad.
  - Buat instans dengan `fonttools varLib.instancer` pada `wght=500` / `600`, `opsz=48`, `SOFT=0`, `WONK=0`.
  - Subset dengan `pyftsubset` ke unicode Latin yang sama dengan web, `--layout-features='*'`.
  - Total ketiga berkas harus ≤ 400 KB.
- [ ] **Step 2: Tes yang gagal di `tema_test.dart`**
  - `AppTheme.light.scaffoldBackgroundColor == AppColors.gading`;
  - `appBarTheme.backgroundColor == AppColors.zonaHijau`;
  - `appBarTheme.shape` berupa `Border` dengan sisi bawah lebar 1 dan warna `emas` alpha .25;
  - `pubspec.yaml` memuat family `Fraunces` dan `IBMPlexMono`;
  - total ukuran `assets/fonts/*.ttf` ≤ 400 × 1024.
- [ ] **Step 3: Implementasi**
  - `pubspec.yaml`: `fonts:` Fraunces (500, 600) dan IBMPlexMono (500).
  - `AppTheme`:
    - `scaffoldBackgroundColor: gading`;
    - AppBar `zonaHijau`, garis bawah 1 px emas .25 (menggantikan kuning 3 px);
    - `cardTheme` garis `garisGading`;
    - `headlineSmall` / `headlineMedium` / `displaySmall` memakai `fontJudul` w500.
  - `sisiAppBar`: latar `zonaHijau` polos (gradien + pola dihapus supaya menyatu dengan zona).
  - Latar kerangka (`dashboard_shell.dart`): `AppColors.gading` tanpa `bg-sisi.png`.
- [ ] **Step 4:** `flutter test test/tema_test.dart` → PASS.

### Task 3: Widget `ZonaHijau` + header bersama

**Files:**
- Create: `mobile/lib/widgets/zona_hijau.dart`, `mobile/test/zona_hijau_test.dart`
- Modify: `mobile/lib/features/insjar/insjar_header.dart` (`HeaderInsJar` → `ZonaHijau`, `HalamanHeaderTetap` menempel), 5 pemakai `HalamanHeaderTetap` (`SafeArea(top: false)`)

**Interfaces:**
- `class SelKpi { const SelKpi(this.label, this.nilai, {this.sub = '', this.bahaya = false}); final String label, nilai, sub; final bool bahaya; }`
- `class ZonaHijau extends StatelessWidget`, parameter:
  - `label`, `judul`, `sub = ''`, `aksi = const <Widget>[]`, `kpi = const <SelKpi>[]` (maks 3), `menempel = true`, `atasAman = 0`, `lonceng = false`.
  - `menempel`: selebar layar tanpa sudut, pita pudar 40 px `zonaPudar` dengan ornamen emas (garis + belah ketupat).
  - `!menempel`: kartu bersudut 20 tanpa pita.
  - `atasAman`: tinggi status bar yang ikut diwarnai hijau.
- `HeaderInsJar` dapat parameter baru `kpi` dan `menempel` (bawaan `false` = kartu), lalu mendelegasikan ke `ZonaHijau`. `ikon` tetap diterima demi kompatibilitas tapi tidak digambar. Kicker menjadi `label`.
- `HalamanHeaderTetap`: header dirender menempel (padding 0) dengan `atasAman = MediaQuery.paddingOf(context).top`. Pemakainya mengganti `SafeArea(bottom: false, …)` menjadi `SafeArea(top: false, bottom: false, …)`.

- [ ] **Step 1: Tes widget yang gagal**
  - Render `ZonaHijau(label: 'Temuan & Penerusan', judul: 'WO tim', kpi: [SelKpi('Baru', '3', bahaya: true), SelKpi('Dikerjakan', '1'), SelKpi('Selesai', '7')])`. Hasil: teks `'TEMUAN & PENERUSAN'`, `'WO tim'`, `'3'`, `'7'` ditemukan; gaya `'3'` berwarna `angkaBahayaDiHijau` dengan `fontFamily == 'Fraunces'`; gaya `'7'` berwarna `emas`; ada widget pita setinggi 40 (Key `ValueKey('pita-zona')`).
  - `menempel: false`: tidak ada pita, dan `DecoratedBox` punya `borderRadius`.
  - `atasAman: 24`: tinggi area hijau di atas label ≥ 24.
- [ ] **Step 2:** `flutter test test/zona_hijau_test.dart` → FAIL.
- [ ] **Step 3:** Implementasikan `ZonaHijau`, `HeaderInsJar`, `HalamanHeaderTetap`, dan 5 pemakai.
- [ ] **Step 4:** `flutter test test/zona_hijau_test.dart` → PASS. Jalankan juga tes yang ada yang merender layar-layar itu (mis. `c4a_ui_test`, `hartek_ui_test`) → PASS.

### Task 4: Bilah bawah bergaya pemutus

**Files:** Modify `mobile/lib/features/shell/dashboard_shell.dart` (`_SisiBottomBar`, `_LatarBar`); Test `mobile/test/bilah_bawah_test.dart` (baru, merender `DashboardShell` atau widget bar lewat tes yang sudah ada). Lihat cara tes shell yang ada sebelum memilih.

**Desain:**
- Latar `zonaHijau` setinggi 72 (+ area gesture hijau).
- Bus 3 px `#8FBFA3` di y 10.
- Setiap tab punya batang 2 px dari bus ke kotak pemutus 16 px (y 16–32):
  - aktif: isi `accent600` + cahaya, ikon dan label `accent600`, label w800;
  - lainnya: bingkai `#8FBFA3` 2.5 px kosong, ikon `#B8D9C4`, label 11 px `#B8D9C4`.
- Ikon 20 px di y 36, label di bawahnya.
- Gelembung dan lekukan lama dihapus.

- [ ] **Step 1: Tes yang gagal**
  - Bar dengan 4 item, indeks 1 aktif: tepat satu `Container` pemutus berwarna `accent600` (Key `ValueKey('pemutus-aktif')`);
  - label `Beranda` ada;
  - ketuk label `Pengaturan` memanggil `onPilih(3)`.
- [ ] **Step 2:** Tes → FAIL.
- [ ] **Step 3:** Implementasi. `_SisiBottomBar` dibuat dapat diuji (tetap privat; tes melalui `DashboardShell` bila sudah ada pola tesnya, bila tidak bar diekspor sebagai `SisiBottomBar` dengan anotasi `@visibleForTesting`). Keputusan dicatat di ledger.
- [ ] **Step 4:** Tes → PASS.

### Task 5: Beranda + WO tim

**Files:** Modify `mobile/lib/features/home/beranda_screen.dart` (`_Hero` → `ZonaHijau` menempel di bawah AppBar), `mobile/lib/features/wo/wo_tim_screen.dart` (KPI header); Test `mobile/test/wo_kpi_test.dart` bila logika KPI dipisah.

**Interfaces:** `List<SelKpi> kpiWoTim(int baru, int dikerjakan, int selesai)` di `wo/wo_bantu.dart`:
- `SelKpi('Baru', '$baru', sub: 'belum dimulai', bahaya: baru > 0)`;
- `SelKpi('Dikerjakan', '$dikerjakan', sub: 'di lapangan')`;
- `SelKpi('Selesai', '$selesai', sub: 'sudah dilaporkan')`.

- [ ] **Step 1: Tes yang gagal**

`kpiWoTim(2, 1, 5)`: label `['Baru','Dikerjakan','Selesai']`, nilai `['2','1','5']`, `[0].bahaya` true; `kpiWoTim(0, 0, 0)[0].bahaya` false.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3: Implementasi**
  - **Beranda:**
    - Zona menempel tepat di bawah AppBar.
    - Label = tanggal (huruf kapital), judul `Halo, <nama>` (Fraunces), isi yel-yel K3 dan chip role / tim / ULP dipertahankan sebagai `child` tambahan `ZonaHijau` (parameter `child` opsional).
    - Padding horizontal ListView dipindah ke anak-anak selain zona.
  - **WO tim:** `HeaderInsJar(..., kpi: kpiWoTim(n.baru, n.dikerjakan, n.selesai))`, dan baris `sub` angka diganti kalimat "WO tim dari admin; mulai, foto, dan selesai di sini."
- [ ] **Step 4:** Tes → PASS.

### Task 6: Bukti + catatan

- [ ] `flutter analyze` → `No issues found!`
- [ ] `flutter test` → semua lulus (catat jumlahnya).
- [ ] Tangkapan 390 × 844 lewat tes render sementara (pola lama: `RepaintBoundary` → PNG di scratchpad, lalu berkas tes dihapus). Layar: Beranda, WO tim (dengan KPI), satu layar header kartu (Gangguan), dan bilah bawah. Periksa Review Focus 1–4.
- [ ] Catat di `docs/pratinjau-mingguan/2026-11-22.md` bagian 6. APK staging **tidak** dibangun di tahap ini (butuh naik versi dan rilis, atas perintah Master Guswan).

## Tidak dikerjakan di tahap ini (dicatat di ledger)

- KPI untuk Jalur Tiang, Switching (angka berupa tombol saring yang dilipat di atas peta, sama dengan keputusan Master Jaringan web), dan Gangguan. Layar-layar ini sudah ikut warna, AppBar, dan header kartu baru.
- Mode gelap HP.
