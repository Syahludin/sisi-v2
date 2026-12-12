# Desain: alur inspeksi jaringan — petugas cukup foto + titik, data tiang diisi admin saat verifikasi

Tanggal: 9 Des 2026 · Permintaan: Master Guswan · Status: **RANCANGAN (belum ada kode diubah)**

## 1. Masalah sekarang

Petugas Inspeksi Jaringan yang membuka tiang **belum terverifikasi** harus mengisi form Data Awal yang panjang
(jenis/ukuran tiang, sisi jalan, jumlah penyulang, section/segmen/konstruksi/kabel/mm², peralatan, dst) sebelum bisa
melanjutkan inspeksi. Akibatnya:

- pekerjaan lapangan tertahan oleh isian master yang bukan tugasnya;
- data yang diisi petugas sering harus dikoreksi admin saat verifikasi (dobel kerja);
- foto tiang/konstruksi yang lama tetap dipakai walau kondisi tiang sudah berubah.

## 2. Alur baru (yang diminta)

| | Sekarang | Sesudah |
|---|---|---|
| Petugas di tiang belum terverifikasi | isi form Data Awal lengkap → kirim → inspeksi | **foto tiang + foto konstruksi + titik tiang** → langsung lanjut inspeksi |
| Data penyulang/section/kabel/fisik tiang | diisi petugas (data awal) | **diisi admin saat verifikasi** (petugas tidak lagi diminta) |
| Foto tiang & konstruksi | boleh kosong / tetap foto lama | **wajib 2 foto**, dan **menggantikan foto lama** di data tiang (selalu baru) |
| Status tiang | DATA_AWAL oleh petugas, lalu TERVERIFIKASI admin | tetap DATA_AWAL (foto+titik dari petugas) → TERVERIFIKASI admin |

Inti: petugas hanya menghasilkan **bukti lapangan** (2 foto + koordinat). Semua atribut aset/teknis menjadi kerja admin.

## 3. Pengguna & izin

- **Petugas Inspeksi Jaringan** (HP, menu Inspeksi Jaringan): unggah 2 foto + titik, lanjut inspeksi tiang.
- **Admin Verifikasi Tiang** (web `Verifikasi Tiang`, HP admin): melihat foto petugas sebagai acuan, mengisi seluruh data
  tiang & penyulang, boleh mengganti foto bila hasil foto petugas tidak layak, lalu menetapkan TERVERIFIKASI.
- Tidak ada menu baru; yang berubah perilaku `kirimDataAwalTiang` (HP) dan pemeriksaan kelengkapan saat inspeksi.

## 4. Alur layar HP petugas

1. Pilih jalur → daftar tiang (tetap `jalur_tiang_screen`).
2. Ketuk tiang yang belum terverifikasi → layar **Data Lapangan Tiang** (pengganti form Data Awal panjang), isinya hanya:
   - Foto Tiang (wajib, kamera, 4:3, kompres 1600 px / kualitas 90 seperti foto temuan)
   - Foto Konstruksi (wajib, kamera)
   - Titik Tiang (wajib: koordinat GPS atau pilih di peta + akurasi)
   - Catatan lapangan (opsional, 120 huruf)
   - Tombol `Simpan & Lanjut Inspeksi` (52 px)
3. Server menyimpan foto + titik, menandai tiang `DATA_AWAL` dengan `data_awal_oleh/nama/pada`, lalu HP langsung membuka
   layar **Inspeksi Tiang** untuk tiang itu (tidak kembali ke daftar, tidak menunggu verifikasi).
4. Tiang yang **sudah TERVERIFIKASI**: tetap memakai layar Data Lapangan yang sama (foto + titik) — kalau foto/titik
   berbeda dari yang tersimpan, HP menawarkan `Kirim Usulan Perubahan` seperti sekarang, bukan menimpa langsung.
   **DIGANTI 11 Des 2026** (docs/superpowers/specs/2026-12-11-inspeksi-tiang-terverifikasi-history-foto.md): tiang terverifikasi memakai kartu History Tiang;
   foto terbaru menimpa acuan foto di db langsung (berkas lama tidak dihapus); perubahan data tetap lewat usulan + verifikasi admin.
5. Tiang tidak ditemukan / tiang baru: tetap lewat jalur usulan yang ada (tidak diubah pada tahap ini).

## 5. Aturan server

### 5.1 Kirim data lapangan (petugas)

`kirimDataAwalTiang` dipertahankan namanya (HP lama tetap jalan), tetapi menerima **mode ringkas**:

- wajib: `fotoTIANG`, `fotoKEPALA`, `koordinat` (lat/lng + akurasi); `nama`/`nomorTiang` tetap dibuang server (milik admin).
- opsional: `catatanLapangan`.
- field master lain yang TIDAK dikirim: **tidak dikosongkan** (server hanya menulis kolom yang dikirim). Isian lama
  (dari verifikasi sebelumnya) tidak boleh terhapus oleh kiriman foto.
- hasil: `status_verifikasi = DATA_AWAL`, `data_awal_oleh/nama/pada` terisi, `sumber_koordinat = GPS|PETA`, `akurasi_m` disimpan.
- tolak `FOTO_BELUM_LENGKAP` bila salah satu dari 2 foto tidak ada (diperiksa sebelum menulis).
- kelengkapan TERVERIFIKASI (`kurangLengkapTiang_`) **tidak diubah** — hanya admin yang bisa memenuhi.

### 5.2 Foto menggantikan foto lama

- Foto disimpan di penyimpanan foto tiang yang sekarang (`tiang_foto`, slot `TIANG` dan `KEPALA`; berkas di disk server).
- Saat petugas mengirim foto baru: kolom acuan `db_Tiang.foto_tiang_id` / `foto_kepala_id` **diganti ke foto baru**,
  berkas foto lama **TIDAK dihapus** (keputusan Ketua 9 Des 2026: "ganti nilai yang baru tanpa menghapus fotonya").
  Baris `tiang_foto` lama dipertahankan sebagai riwayat; pembaca memakai foto TERBARU (`dibuat_pada` terbesar), yang lama
  tetap bisa diambil lewat riwayat/audit.
- Ditambahkan 2 kolom di ujung `db_Tiang` (dan `TIANG_KOLOM` PHP, `SKEMA_TIANG_VERSI` naik):
  `foto_tiang_pada`, `foto_kepala_pada` (waktu foto diambil, ISO) — supaya admin tahu foto itu baru atau lama.
- Jejak audit: `tiang_audit` mencatat `FOTO_TIANG_GANTI` / `FOTO_KEPALA_GANTI` (siapa, kapan, file lama → baru).
  Berkas lama tetap tersimpan sehingga foto sebelumnya masih bisa dibuka lewat riwayat.

### 5.3 Pemeriksaan saat inspeksi (gate baru)

- Inspeksi tiang boleh dimulai bila tiang punya: 2 foto (TIANG + KEPALA) dan koordinat. Status verifikasi TIDAK lagi
  menjadi syarat. Pesan bila kurang: `FOTO_TIANG_BELUM_LENGKAP` / `KOORDINAT_TIANG_BELUM_ADA`, dengan tombol langsung ke
  layar Data Lapangan.
- Tiang tanpa foto (data lama hasil migrasi ITB) tetap harus difoto sekali oleh petugas saat pertama diinspeksi.

### 5.4 Admin verifikasi

- Layar verifikasi menampilkan 2 foto petugas + waktu ambil (`foto_*_pada`), koordinat, catatan lapangan.
- Admin mengisi seluruh data tiang & penyulang seperti sekarang; boleh mengganti foto lewat tombol `Ganti foto`
  (jalur `simpanVerifikasiTiang` yang sudah ada). Foto admin juga menggantikan foto lama.
- Status TERVERIFIKASI tetap mensyaratkan `kurangLengkapTiang_` kosong (tidak dilonggarkan).

## 6. Perubahan kode yang diperkirakan

| Lapisan | Berkas | Perubahan |
|---|---|---|
| HP | `mobile/lib/features/tiang/tiang_data_awal_screen.dart` (baru) | layar ringkas 2 foto + titik + catatan |
| HP | `jalur_tiang_screen.dart`, `inspeksi_tiang/inspeksi_tiang_screen.dart` | tombol/gate: foto+titik → lanjut inspeksi; tampilkan badge "foto baru" |
| HP | `tiang_model.dart`, `tiang_repository.dart`, `tiang_api.dart` | payload ringkas (`fotoTIANG`,`fotoKEPALA`,`koordinat`,`catatanLapangan`) |
| PHP | `tiang_aksi_tulis.php` (`simpanVerifikasiTiangInti`, mode `$petugas`) | terima mode ringkas, wajib 2 foto, jangan kosongkan kolom master, audit ganti foto |
| PHP | `tiang_lib.php` | 2 kolom baru `foto_*_pada`, versi skema naik |
| Apps Script | `1102_Tiang_Master.js` (TIANG_HEADER_ ujung), `1106_Verifikasi_Tiang.js` | kolom baru + pembaca kirim `fotoPada` |
| Web | `pages/verifikasiTiang/DetailTiang.jsx` | kartu "Foto lapangan petugas" + waktu + tombol Ganti foto; penanda data kosong yang wajib admin isi |

Tidak ada perubahan pada: nomor tiang otomatis, usulan perubahan, peta, laporan harian, WO.

## 7. Dampak & risiko

- **Residu data lama**: tiang yang sudah terlanjur DATA_AWAL dengan isian master panjang tetap seperti sekarang.
- **Foto hilang tanpa arsip** (bila tidak pakai tabel arsip): foto lama tidak bisa dikembalikan. Default desain: hapus,
  karena Ketua minta "selalu baru"; keputusan terbuka §9.
- Progres jalur dihitung dari kelengkapan TERVERIFIKASI — tidak berubah, jadi angka "Selesai" tidak melonjak.
- HP versi lama masih mengirim form panjang; server harus tetap menerima (kompatibel dua arah).

## 8. Rencana tugas (dikerjakan setelah disetujui)

- **T1** Skema: 2 kolom `foto_tiang_pada`, `foto_kepala_pada` di `TIANG_HEADER_` (ujung) + `TIANG_KOLOM` PHP +
  `SKEMA_TIANG_VERSI` naik; tes pin `slice(-N)` diperbarui.
- **T2** Server PHP: mode ringkas `kirimDataAwalTiang` (wajib 2 foto + titik, kolom master tidak dikosongkan, audit ganti
  foto, hapus berkas lama). Tes: kiriman tanpa foto ditolak; isian master lama tidak hilang; kiriman ulang idempoten.
- **T3** Gate inspeksi: izin mulai inspeksi berdasarkan foto+titik, pesan galat baru; tes PHP.
- **T4** HP: layar Data Lapangan ringkas + tombol Simpan & Lanjut Inspeksi; sambungkan ke inspeksi tiang; tes widget/model.
- **T5** Web: kartu foto lapangan + waktu + Ganti foto di dialog verifikasi; tes komponen/logika murni.
- **T6** Mockup HTML mandiri (HP 2 layar: Data Lapangan + lanjut Inspeksi; web: dialog verifikasi dengan kartu foto petugas)
  untuk diperiksa Ketua sebelum T4/T5 dieksekusi.
- **T7** Tes menyeluruh + catatan pratinjau; rilis staging (push + deploy + unggah PHP/web) setelah T1–T5 hijau.

## 9. Keputusan Ketua (9 Des 2026) — sudah final

1. Foto lama: **nilai acuan diganti ke foto baru, berkas lama TIDAK dihapus** (riwayat tetap ada).
2. Foto tiang & konstruksi: **kamera saja** (tidak boleh galeri).
3. Admin **tetap boleh** mengganti foto saat verifikasi.
4. Petugas **boleh mengirim ulang** foto pada tiang yang sama di hari yang sama; foto terbaru yang dipakai, dicatat audit.
5. Catatan lapangan **tidak** tampil di laporan harian; hanya di layar verifikasi.

Konsekuensi teknis:
- `tiang_foto` tidak lagi "hapus lalu sisip" untuk slot TIANG/KEPALA: **sisip baris baru** (sejarah), pembaca mengambil
  baris terbaru; `db_Tiang.foto_*_id` selalu diarahkan ke berkas terbaru.
- Karena berkas lama disimpan, tidak ada pembersihan otomatis: ruang disk bertambah ±0,4 MB per penggantian foto.
- Tombol kamera di HP memakai jalur kamera SiSi yang sudah ada (sama seperti foto WO Yandal), galeri tidak ditawarkan.

## 10. Bukti yang akan disiapkan saat eksekusi

- Tes PHP: 2 foto wajib, kolom master tidak tersentuh, foto lama terganti + audit, gate inspeksi.
- Tes HP (`flutter test`): payload ringkas, tampilan layar, alur lanjut inspeksi.
- Tes web (`npm run test:web`): dialog verifikasi menampilkan foto+waktu, tombol Ganti foto.
- Mockup HTML satu berkas interaktif untuk penilaian tampilan sebelum koding UI.
