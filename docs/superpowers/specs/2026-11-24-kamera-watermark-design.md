# Menu Kamera: foto bergaya Timemark dengan watermark SiSi

Tanggal: 24 Nov 2026. Permintaan Master Guswan. Status: rancangan, belum disetujui, belum ada kode.
Mockup: https://claude.ai/artifact/KrZNvJ876jdW5NjzfYut6P (potret, lanskap, rincian pekerjaan, hasil). Acuan format: `Downloads\Format Watermark.jpeg` (foto Timemark).

## Maksud dan alasan

Foto kerja di lapangan sekarang diambil lewat kamera SiSi yang menempelkan watermark, tetapi hanya di dalam alur modul (ROW, Hartek, Inspeksi,
P0, BA). Petugas belum punya cara memotret bebas dengan stempel yang sama, misalnya untuk bukti kehadiran atau dokumentasi di luar form. Dibuat
satu menu **Kamera**: dibuka langsung ke kamera, foto langsung berstempel waktu, lokasi, dan identitas petugas, seperti aplikasi Timemark.
Perkiraan pemakaian 1.000 foto per hari (Yantek 250, ROW 300, Inspeksi Jaringan 300, lain-lain 150; angka dari Master Guswan, sebagai patokan).

## Tujuan, bukan-tujuan, anti-tujuan

Tujuan (tahap ini, **foto saja**): menu Kamera yang langsung memuat kamera; stempel mengikuti format Timemark pada potret dan lanskap; hasil
tersimpan ke galeri HP; peta mini di dalam stempel.

Bukan-tujuan: video (tahap nanti); unggah foto ke server atau Drive; peta offline; alamat dari koordinat; mengubah watermark modul yang sudah ada.

Anti-tujuan: stempel yang bisa dimatikan atau diubah petugas selain baris rincian pekerjaan; foto tanpa stempel yang tersimpan seolah foto sah;
aplikasi diblokir OpenStreetMap karena melanggar kebijakan tile; peta yang gagal menggagalkan foto.

## Keputusan Master Guswan

1. **Menu bernama "Kamera"**; dibuka langsung memuat kamera. Mulai dari foto; video menyusul.
2. **Mengikuti Timemark** (`Format Watermark.jpeg`): peta mini kiri atas, blok gelap transparan kiri bawah (logo PLN, judul, garis limau dan deretan
   `>>>`, jam besar warna limau di samping hari dan tanggal, baris berpenanda kotak limau). Merek Timemark diganti logo SiSi di kanan atas.
3. **Potret dan lanskap** sama-sama didukung; stempel menyesuaikan orientasi (potret: stempel lebih kecil; lanskap: sekitar 38% lebar foto).
4. **Logo PLN dan logo SiSi** dari `mobile/assets/images/logo-pln.png` dan `logo-sisi.png`. Logo PLN hanya kotak kuning (tanpa tulisan PLN di bawahnya).
5. **Hanya satu baris yang boleh diubah petugas: baris di bawah "ULP Toboali" (rincian pekerjaan)**, maksimal 60 huruf, tetap dipakai sampai diganti.
   Semua yang lain terkunci dan tidak bisa dimatikan.
6. **Data yang ditampilkan: koordinat, akurasi GPS, dan nama petugas** (nama dari kolom `nama` di `db_Users`, sudah ada di sesi login), ditambah jam,
   tanggal, dan unit. Alamat dan baris penyulang **tidak** ditampilkan.
7. **Peta mini = OpenStreetMap, gratis**, penanda lokasi di **tengah** kotak, sebagai **pelengkap**: bila peta gagal atau offline, kotak tampil
   kosong dengan penanda dan foto tetap jadi.
8. Kontak untuk identitas aplikasi: `admin@ulptoboali.com`.

## Aturan peta (kebijakan tile OpenStreetMap, dibaca 24 Nov 2026)

Wajib: URL `https://tile.openstreetmap.org/{z}/{x}/{y}.png`; atribusi "© OpenStreetMap contributors" terlihat di kotak peta (ikut tercetak);
User-Agent yang jelas dan stabil, mis. `SiSi-ULP-Toboali/<versi> (contact: admin@ulptoboali.com)`, bukan bawaan pustaka; simpan kepingan di
cache sesuai header HTTP (minimal 7 hari bila tidak terbaca); tidak mengirim header no-cache. Dilarang: mengambil kepingan di muka, fitur unduh
area, peta offline. Disarankan: URL bisa diganti tanpa update aplikasi. OSM boleh memblokir tanpa pemberitahuan dan tanpa jaminan layanan.

Penerapan: kepingan hanya diambil saat foto diambil, hanya yang dipakai foto itu (2×2 kepingan, supaya penanda di tengah; terburuk sekitar
4.000 permintaan per hari bila tanpa cache, jauh lebih sedikit dengan cache; perkiraan, bukan ukuran); cache di HP; alamat sumber peta ikut
dari server (seperti alamat API tiang) supaya bisa pindah ke penyedia lain tanpa rilis; jumlah permintaan nyata dicatat di bulan pertama.

## Panggilan saya (belum Anda putuskan, koreksi bila salah)

- **Memakai alur kamera dan watermark yang sudah ada** (`ambilFotoRow` di `row/kamera_screen.dart`, `Watermark` di `row/watermark.dart`,
  `FotoLapangan`) dengan gaya stempel baru, bukan kamera baru dari nol. Watermark modul lama tidak berubah.
- **Hasil disimpan ke galeri HP** (paket `gal`) dan ke folder arsip aplikasi; tidak diunggah ke server. Siapa yang melihat menu diatur lewat
  `db_Menu` / `db_Akses` seperti menu lain; menu baru, mis. `OPS_KAMERA` (platform MOBILE).
- **Rincian pekerjaan** disimpan per akun di HP.
- **Kode verifikasi di tepi kanan foto** (ada di mockup) **belum diputuskan**; mencocokkannya butuh server (menyimpan sidik foto). Usul: tidak
  ada di tahap ini, ditambah bila diminta.
- **Jam foto**: memakai jam HP seperti watermark yang ada; apakah perlu dikoreksi dengan jam server diserahkan ke pembangun (lihat `core/wib.dart`).
- Aplikasi sudah memakai tile OSM di beberapa layar (Master Jaringan, peta tiang, WO) dengan `userAgentPackageName` berupa nama paket, tanpa
  kontak. Usul: identitas dan alamat sumber peta dirapikan sekali untuk semua layar. Itu perubahan terpisah, dikerjakan bila Anda setuju.

## Diserahkan ke pembangun

Tata letak piksel stempel (rujuk mockup dan gambar acuan; ukuran dihitung dari lebar foto), cara menggambar kepingan peta ke foto dan cache
kepingan, nama menu dan kode galat, deteksi orientasi, tes, dan urutan rilis (APK baru; backend hanya butuh baris menu dan akses). Produksi
hanya atas perintah Master Guswan.

## Tahap nanti (BELUM dibangun)

- **Video** dengan stempel yang menyatu di dalam file: harus diproses (di HP dengan FFmpeg, atau di server); memengaruhi ukuran aplikasi,
  kecepatan, dan ruang Hostinger. Diputuskan setelah foto berjalan.
- Kode verifikasi foto di server; alamat dari koordinat; unggah ke server atau Drive.
