# Hijau Mengalir, Tahap 2 (baris KPI halaman berangka) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Master Guswan: kerja langsung). Steps use checkbox (`- [ ]`) syntax.

**Goal:** Halaman yang punya ringkasan angka menampilkannya sebagai baris KPI di zona hijau, sama seperti percontohan Penerusan WO. Kartu ringkasan lama yang jadi ganda dihapus.

**Architecture:**
- Satu komponen `components/BarisKpi.jsx` merender `.hlm-kpi` dari daftar sel `{ kunci, label, nilai, sub, bahaya }`. Penerusan WO ikut memakai komponen ini.
- Isi sel dihitung oleh fungsi murni di modul logika masing-masing halaman (`tiang.js`, `approvalP0.js`, `jadwalPadam.js`), lalu diuji.
- Label kategori di setiap halaman memakai nama grup menunya di `katalog.js`.

**Tech Stack:** React, CSS, `node:test`, playwright-cli.

**Spec:** `docs/superpowers/specs/2026-11-21-hijau-mengalir-design.md` §6 (KPI maksimal 4 sel di web, angka Fraunces emas, angka perhatian `--angka-bahaya-di-hijau`) dan §11 tahap 2. Lanjutan `2026-11-22-hijau-mengalir-tahap1.md` (kelas `.hlm-kpi`, `.hlm-kpi-sel(--bahaya)`, `.hlm-label` sudah ada).

## Global Constraints

- Maksimal 4 sel KPI. Angka yang tidak muat dipindah ke subbaris sel terdekat, tidak ada yang dibuang.
- Angka hanya diambil dari data yang sudah dimuat halaman. Tidak ada endpoint baru.
- KPI tampil hanya setelah data termuat. Selama memuat, zona hijau tetap ada tanpa KPI.
- Label kategori diambil dari grup menu: "Temuan & Penerusan", "Jaringan & Gardu", "Jadwal & Material".
- Commit hanya bila diminta.

## Ruang lingkup

Ada dua halaman di daftar spec §11 yang **tidak** dikerjakan di tahap ini. Keputusannya dicatat di ledger:
- **Dashboard:** tidak ada halaman berangka dengan nama itu. Beranda tidak punya angka, dan menambahkannya butuh data baru.
- **Master Jaringan:** angkanya berupa tombol saring milik tab Switching (`PanelSwitching`), sementara kepala halaman milik induk yang punya 4 tab. Memindahkannya berarti mengangkat state saring ke induk, dan KPI hanya bermakna untuk 1 dari 4 tab. Kartu ini tetap di tempatnya, ikut dirapikan bersama kartu lama lain nanti.

## Review Focus

1. **Data belum termuat.** Diharapkan: tidak ada KPI berisi 0 palsu. Diuji lewat render bersyarat dan dicek di tangkapan.
2. **Saringan Jadwal Padam.** Diharapkan: KPI tetap mengikuti saringan (penyulang / status), sama seperti kartu Ringkasan lama.
3. **Angka besar** (ENS rupiah, pelanggan ribuan). Diharapkan: sel tidak meluap di 1280 px, dan di 390 px tampil 2 kolom.
4. **Tema gelap.** Diharapkan: KPI terbaca.
5. **Penerusan WO** tidak berubah tampilannya setelah memakai `BarisKpi`.

---

### Task 1: Fungsi KPI + komponen `BarisKpi`

**Files:**
- Modify: `web/src/tiang.js`, `web/src/approvalP0.js`, `web/src/jadwalPadam.js`
- Create: `web/src/components/BarisKpi.jsx`
- Test: `web/test/tiang.test.js`, `web/test/approvalP0.test.js`, `web/test/jadwalPadam.test.js`

**Interfaces** (setiap sel bentuknya `{ kunci, label, nilai: number|string, sub: string, bahaya: boolean }`, sama dengan `kpiPenerusan`):
- `kpiTiang(t, jumlahJalur)`:
  - `progres`: "Progres verifikasi", nilai `persenJalur(t) + '%'`, sub `'<selesai> dari <jumlah> tiang · <n> jalur'`;
  - `terverifikasi`: sub `'+ <tidakDitemukan> tidak ditemukan'`;
  - `dilengkapi`: "Perlu dilengkapi", sub `'foto / isian kurang'`;
  - `perbaikan`: "Perlu perbaikan", `bahaya = n > 0`, sub `'<bertanda> bertanda cek'`.
- `kpiP0(j)` dari `hitungJumlah`:
  - `menunggu`: "Menunggu keputusan", `bahaya > 0`, sub `'perlu disetujui / ditolak'`;
  - `disetujui` dan `ditolak`, sub `'pada tanggal ini'`;
  - `total`: "Total P0", sub `'pada tanggal ini'`.
- `kpiJadwal(r)` dari `ringkasJadwal`:
  - `jadwal`: "Jadwal bulan ini", sub `'<terjadwal> terjadwal · <terealisasi> terealisasi · <batal> batal'`;
  - `padam`: "Pemadaman", sub `'tanpa yang batal'`;
  - `pelanggan`: "Pelanggan terdampak", nilai `angkaId(pelanggan)`, sub `'dari Master Daerah Padam'`;
  - `ens`: "ENS", nilai `rupiah(ens)`, sub `'energi tak tersalurkan'`.
- `BarisKpi({ sel })` → `<div className="hlm-kpi">` dengan satu `.hlm-kpi-sel(--bahaya)` per sel berisi `<span>label</span><b>nilai</b><small>sub</small>`.

- [ ] **Step 1: Tulis tes yang gagal**

Setiap fungsi diuji untuk kunci berurutan, nilai, sub dengan angka nyata, dan `bahaya` (true / false). Contoh nilai:
- `kpiTiang({ jumlah: 10, terverifikasi: 6, tidakDitemukan: 1, perluDilengkapi: 2, perluPerbaikan: 1, bertanda: 3 }, 4)` → nilai `['70%', 6, 2, 1]`.
- `kpiP0({ Menunggu: 0, Approved: 5, Rejected: 1 })` → total 6, `bahaya` false.
- `kpiJadwal({ total: 4, terjadwal: 2, terealisasi: 1, batal: 1, padam: 2, pelanggan: 1200, ens: 10000 })` → nilai pelanggan `'1.200'`, ENS `'Rp 10.000'`.

- [ ] **Step 2:** Jalankan ketiga tes → FAIL (fungsi belum diekspor).
- [ ] **Step 3:** Implementasikan ketiga fungsi dan `BarisKpi`. Penerusan WO diganti memakai `<BarisKpi sel={kpiPenerusan(r)} />`.
- [ ] **Step 4:** `npm test` → PASS.

### Task 2: Pasang di halaman + hapus ringkasan ganda

**Files:**
- Modify: `web/src/pages/VerifikasiTiang.jsx` (header, hapus `Ringkasan`), `web/src/pages/verifikasiTiang.css` (hapus `.vt-ringkas`, `.vt-total`, `.vt-bar`, `.vt-stat*` yang tidak dipakai lagi)
- Modify: `web/src/pages/ApprovalP0.jsx` (header)
- Modify: `web/src/pages/JadwalPadam.jsx` (header, hapus `Ringkasan` dari aside), `web/src/pages/jadwalPadam.css` (hapus `.jp-ringkas`, `.jp-angka*`, `.jp-dampak-ringkas`)
- Modify: `web/src/pages/PenerusanWo.jsx` (label "Temuan & Penerusan")

**Interfaces:** Consumes `BarisKpi`, `kpiTiang`, `kpiP0`, `kpiJadwal` (Task 1).

- [ ] **Step 1: Verifikasi Tiang**
  - Label "Jaringan & Gardu".
  - Kalimat target dipindah ke subjudul: "Progres verifikasi tiang TM per jalur. Target 90% sebelum temuan per tiang dimulai; hanya tiang lengkap dengan foto lapangan yang dihitung."
  - `{jalur && <BarisKpi sel={kpiTiang(t, jalur.length)} />}` dipasang di header.
- [ ] **Step 2: Approval P0**
  - Label "Temuan & Penerusan".
  - `{list && <BarisKpi sel={kpiP0(jumlah)} />}`.
  - Tab berangka tetap ada karena dipakai sebagai saringan.
- [ ] **Step 3: Jadwal Padam**
  - Label "Jadwal & Material".
  - `{jadwal && <BarisKpi sel={kpiJadwal(ringkas)} />}`.
  - Aside kiri tinggal kalender.
- [ ] **Step 4:** Cari sisa kelas CSS yang sudah tidak dirujuk JSX (grep nama kelas), lalu hapus.
- [ ] **Step 5:** `npm test && npm run kontras` → lulus.
- [ ] **Step 6: Tangkapan dengan data tiruan**

Halaman: Verifikasi Tiang, Approval P0, dan Jadwal Padam di 1280 terang, plus satu halaman gelap dan satu di 390 px. Penerusan WO juga diambil di 1440 untuk dibandingkan dengan tahap 1. Hasil yang diharapkan: Review Focus 1–5 terpenuhi.

### Task 3: Zip staging + catatan

- [ ] `npm test && npm run kontras && npm run zip:staging` → lulus.
- [ ] Catat tahap 2 di `docs/pratinjau-mingguan/2026-11-22.md` bagian 6.
