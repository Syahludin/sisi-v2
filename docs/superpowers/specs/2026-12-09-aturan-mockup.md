# Aturan pembuatan mockup (berlaku untuk web admin, HP, dan gabungan)

Ditetapkan Ketua, 9 Desember 2026.

## 1. Satu mockup interaktif, bukan banyak bingkai

Mockup dibuat sebagai **satu layar** yang keadaannya bisa diganti di tempat: tab/segmen/keadaan dipilih dengan klik, isi berganti, ada animasi singkat. Bukan berkas berisi tumpukan "BINGKAI 1..n" yang menyalin header dan saringan berkali-kali.

Alasan:
- Setiap koreksi dari Ketua hanya diubah di satu tempat, tidak diulang di semua bingkai (sumber kesalahan paling sering: bingkai 1 sudah diperbaiki, bingkai 3 masih versi lama).
- Ketua dapat mencoba alurnya sendiri (klik tab, klik baris, buka rincian) tanpa meminta tangkapan layar tambahan.
- Bentuknya sama dengan kode jadi nanti, sehingga mockup bisa langsung dijadikan dasar komponen React/Flutter tanpa menggambar ulang.

Banyak bingkai hanya dipakai bila memang membandingkan **dua varian bentuk** yang benar-benar berbeda (mis. chip centang vs dropdown), bukan untuk menampilkan tab.

## 2. Turunkan dari tampilan yang sudah berjalan

- Web admin: header memakai komponen asli (`MenuAtas` + kelas `db-bar` / `hlm-header`), ukuran komponen mengikuti CSS nyata (`tokens.css`, `dashboard.css`, `komponen.css`). Jangan menggambar header tiruan.
- HP: turunkan dari layar Flutter yang sudah ada (widget, urutan isian, ukuran tombol), bukan gaya karangan.
- CSS mockup memakai token yang benar-benar ada di `tokens.css`; token karangan tidak menggagalkan render, hanya membuat warna jatuh ke warisan (mis. teks putih di atas putih).

## 3. Bentuk berkas yang diserahkan

- Satu berkas HTML mandiri di `docs/superpowers/specs/mockup/<topik>.html`, dibuka langsung lewat `file://` (CSS disisipkan, tanpa server).
- Interaksi tetap hidup di berkas itu dengan JavaScript kecil di dalamnya (tab, sub-tab, rincian), plus animasi 160–200 ms.
- Keadaan wajib ada: tab terpilih terlihat jelas, baris terpilih tersorot, keadaan kosong (tanpa data) ikut ditampilkan.
- Untuk iterasi cepat boleh memakai pratinjau Vite (`web/pratinjau-<topik>.html` + `web/src/pratinjau<Topik>.jsx`) yang merender komponen asli; sesudah tampilannya disetujui, hasil render diekspor menjadi satu berkas statis di atas.

## 4. Bukti sebelum diserahkan

- Buka berkas `file://` di browser, klik **setiap** tab dan sub-tab, lalu screenshot per keadaan.
- Periksa tidak ada tumpahan horizontal (`document.documentElement.scrollWidth > window.innerWidth`) pada lebar desktop (1440 px).
- Pastikan judul memakai font aplikasi (Fraunces) dan header benar-benar kelas `.db-bar` / `.hlm-header`.
- Sebutkan di laporan: path berkas, tab yang ada, dan keputusan yang masih terbuka.
