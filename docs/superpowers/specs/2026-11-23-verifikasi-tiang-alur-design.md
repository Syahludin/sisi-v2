# Verifikasi Tiang: alur baru (data awal petugas, verifikasi admin, edit terkunci)

Tanggal: 23 Nov 2026. Permintaan Master Guswan. Status: rancangan, belum disetujui, belum ada kode.

## Maksud dan alasan

Sekarang hanya admin yang memverifikasi tiang (dari HP, berurutan sepanjang jalur). Petugas inspeksi jaringan yang setiap hari
ada di lapangan tidak ikut membantu, dan tiang terverifikasi bisa langsung diedit siapa pun yang punya menu. Tujuan perubahan:

1. Petugas inspeksi jaringan mengirim **data awal** tiang dari lapangan, admin yang **memverifikasi**. Pekerjaan lapangan terbagi,
   keputusan akhir tetap di admin.
2. Tiang yang sudah terverifikasi **terkunci**: dibuka hanya menampilkan detail, diedit hanya oleh admin lewat tombol Edit.
3. Admin bisa memverifikasi dari **HP atau web**.
4. Tiang terverifikasi muncul di peta (peta tiang sudah menyaring `status_verifikasi = 'TERVERIFIKASI'`).

## Tujuan, bukan-tujuan, anti-tujuan

Tujuan: empat butir di atas, memakai form dan data verifikasi yang sudah ada (format sama seperti sekarang).

Bukan-tujuan (tahap ini): alur inspeksi per tiang, riwayat kondisi tiang, perubahan input temuan. Lihat "Tahap nanti".

Anti-tujuan: petugas mengubah data tiang terverifikasi; kolom aset hasil migrasi ITB/GIS tertimpa; tiang yang belum diverifikasi
muncul di peta atau bisa dipilih untuk inspeksi.

## Alur (keputusan Master Guswan)

1. **Sumber data:** data tiang berasal dari ITB/GIS (sheet 1 = tabel tiang yang sudah ada). Kolom aset tidak pernah diubah.
2. **Data awal (petugas inspeksi jaringan saja, HP):** petugas memilih tiang yang sudah ada di data ITB/GIS lalu mengisi form dengan format
   yang sama seperti form verifikasi sekarang (GPS, jenis / ukuran, sisi jalan, penyulang 1-3 beserta posisi / konstruksi / section /
   segmen / induk / switching / kabel, 2 foto) dan mengirimnya. Tiang menunggu verifikasi.
3. **Tiang belum ada di GIS tapi ada di lapangan (Master Guswan 23 Nov 2026):** petugas menambah tiang baru lewat **form tiang yang sama
   seperti butir 2** (di aplikasi) ditambah **kategori tiang** dan **referensi tiang sebelum dan tiang sesudah**. Tiang itu **ditandai untuk
   direview admin**; **nomor tiang dibuat admin** saat verifikasi (sistem mengusulkan). Tiang sisip dan tiang berdekatan diberi **akhiran
   huruf** pada nomornya (aturan di bawah). Admin memeriksa lalu memverifikasi seperti butir 4.
4. **Verifikasi (admin, HP atau web):** admin memeriksa data awal. Kalau salah atau kurang, **admin memperbaikinya sendiri**, lalu memverifikasi
   (tidak ada pengembalian ke petugas). Sesudah TERVERIFIKASI tiang muncul di peta.
5. **Admin di web** boleh mengganti isian, **foto, dan koordinat**. Foto dari web **tanpa watermark** (watermark hanya di foto HP).
6. **Tiang terverifikasi terkunci:** membuka tiang menampilkan detail saja (baca saja). Tombol **Edit** membuka isian; hanya admin yang
   melihat dan bisa memakainya. Petugas hanya melihat.

## Format nomor tiang (keputusan Master Guswan 23 Nov 2026, berlaku ke depan)

- Nomor tiang ditulis dengan **titik sebagai pemisah jalur** supaya mudah dibaca. Contoh: `PLS0001.C0215.B0071A`.
- **Awalan jalur = 3 huruf + 4 angka** (contoh `PLS0001`), sama dengan pola nama aset sekarang. Diperlukan **kolom / tabel pemetaan awalan 3 huruf ke penyulang** supaya diketahui pola huruf itu milik
  penyulang yang mana (diisi admin; bentuknya diserahkan ke pembangun). Catatan: awalan di nama aset lama bukan patokan penyulang
  untuk jalur double / triple, jadi pemetaan ini hanya penanda awalan, sedangkan penyulang tiang tetap dari sirkuit tiang.
- **Selama masih di jalur yang sama**, nomor tetap memakai awalan jalur itu, ke arah mana pun tiang berikutnya bergerak.
  **Format baru dipakai hanya saat masuk percabangan.**
- **Tiang sisip** memakai **akhiran huruf** pada nomor tiang (contoh `...B0071A`), sehingga admin dan petugas langsung tahu itu tiang sisip.
- **Nomor tiang hanya dibuat / diubah oleh admin saat verifikasi** (termasuk penamaannya). Di form petugas kolom nomor tiang
  **tetap ditampilkan tetapi tidak bisa diisi**, supaya petugas tahu nomor tiangnya.
- **Sistem mengusulkan nomor** (dari referensi tiang sebelum dan sesudah, dan dari kategori tiang); **admin menyetujui atau mengubahnya**.
  Ini berlaku untuk tiang yang sudah ada di ITB/GIS (admin memberi nomor berformat baru saat memverifikasi) maupun tiang baru.
- **Nomor lama dari ITB/GIS tetap dipertahankan** (kolom `nama` aset tidak ditimpa) sebagai **referensi parent-child terhadap ITB/GIS**.
  Nomor berformat baru disimpan di kolom tersendiri (nama kolom diserahkan ke pembangun).
- Untuk tiang baru, petugas mengisi **referensi tiang sebelum dan sesudah** (bukan nomornya); dari referensi itu sistem tahu posisinya dan
  mengusulkan nomor.
- **Kategori tiang (kolom tambahan, hanya tiang baru):** `Tiang Sisip`, `Tiang Double (Gardu)`, `Tiang Double (Kooi)`, `Lain-lain`.
  Pilihan `Lain-lain` membuka kolom isian manual untuk nama kategorinya. Kategori Tiang Sisip memberi nomor akhiran huruf.
- **Aturan akhiran huruf (Master Guswan 23 Nov 2026):** tiang yang jaraknya **kurang dari 5 m** dari tiang lain dianggap **berdekatan**
  dan **diberi akhiran huruf** (berlaku untuk Sisip, Double (Gardu), Double (Kooi), dan Lain-lain). Saat mengusulkan nomor, sistem
  mencari tiang terdekat; bila kurang dari 5 m, usulan memakai nomor tiang itu + huruf berikutnya yang belum terpakai (mis. `B0071` ada,
  maka `B0071A`, lalu `B0071B`). Jarak dihitung dari koordinat tiang (lapangan, atau aset bila belum ada). Sisip tanpa tiang di
  bawah 5 m tetap memakai akhiran huruf dari tiang sebelumnya.
- Parser sekarang (`uraiNamaTiang_`, `1104_Tiang_Itb.js`) sudah mengenali pola ini (`PLS0908.C0215.B0071A`: 3 huruf + 4 angka, lalu
  `.C####`, `.B####`, akhiran sisip), jadi format baru memakai pola yang sama; pembangun cukup memakainya untuk membuat nomor usulan.

## Panggilan saya (belum Anda putuskan, koreksi bila salah)

- **Status baru** `DATA_AWAL` (di `tiang_tiang.status_verifikasi`, di samping TERVERIFIKASI / PERLU_PERBAIKAN / TIDAK_DITEMUKAN):
  data awal petugas disimpan di kolom verifikasi yang sama dengan status ini. Admin yang menyimpan verifikasi mengubahnya menjadi
  TERVERIFIKASI. Tanpa tabel baru.
- **Menu baru** untuk petugas inspeksi jaringan (mis. `OPS_TIANG_DATA_AWAL`), hanya form data awal dan daftar tiangnya. Menu
  `OPS_VERIFIKASI_TIANG` tetap khusus ADMIN / SUPER.
- Petugas **tidak boleh** mengirim data awal untuk tiang yang sudah TERVERIFIKASI atau yang sudah berstatus DATA_AWAL dari orang lain
  (hindari tindih); kirim ulang oleh petugas yang sama sebelum diverifikasi boleh (menimpa data awalnya sendiri).
- Perubahan admin sesudah terverifikasi dicatat di `tiang_audit` seperti sekarang (kolom yang berubah, siapa, kapan).
- ID tiang baru tetap dibuat sistem (pola `BARU-0001` yang ada). **Nomor tiang** (berformat baru) bukan isian petugas: sebelum admin
  memberinya, layar petugas menampilkan "menunggu nomor dari admin" (usulan sistem baru terlihat oleh admin).
- **Kode cabang** (`C####`) di percabangan: sistem mengusulkan kode berikutnya yang belum terpakai di jalur itu; admin menyetujui atau mengubahnya.
- Tiang baru dari petugas berstatus `DATA_AWAL` dengan tanda **perlu review** + (bila sisip) tanda sisip; belum tampil di peta sampai admin memverifikasi.
- Verifikasi web memakai API Hostinger yang sama dengan HP (satu aksi simpan), foto web dikecilkan sisi terpanjang 1600 px seperti
  aturan server sekarang.

## Diserahkan ke pembangun

Rincian form web (pemilih koordinat di peta, unggah foto), tata letak halaman detail baca-saja dan tombol Edit, penamaan kode galat,
cara HP menampilkan daftar tiang yang boleh dikirim petugas, tes, dan urutan rilis (backend Apps Script + PHP Hostinger + web + APK).
Produksi hanya atas perintah Master Guswan.

## Tahap nanti (rancangan arah, BELUM dibangun, mulai setelah tiang terverifikasi cukup banyak)

- Input temuan tetap manual seperti sekarang sampai tiang terverifikasi cukup banyak. Sesudah itu alur berubah: petugas **memilih tiang
  dulu**, baru mengisi data inspeksi.
- **Sheet 2 = riwayat kondisi tiang:** satu catatan per inspeksi (kondisi tiang, foto, catatan kerusakan, kondisi dalam gawang),
  dibuat walau tidak ada temuan, **1 foto utama wajib**. Inspeksi 1 kali per 3 bulan, sekitar 15.000 tiang TM.
- **Temuan tetap di `db_temuan_inspeksi`** dan menandai nomor tiang. Temuan di dalam gawang ditandai ke **tiang awal gawang**.
  Temuan dengan **tiang yang sama dan jenis temuan yang sama** yang belum selesai **tidak bisa diinput lagi**.
- **Penyimpanan:** foto riwayat dikecilkan (sisi terpanjang 1024 px), **diarsip ke Drive setelah 12 bulan** lalu dihapus dari Hostinger;
  catatan teks tetap di database. Perkiraan (belum diukur): tanpa pengecilan sekitar 24 GB per tahun, dengan pengecilan sekitar
  7 GB per tahun. Paket `hostinger_premium_v6`; kuota disk tidak bisa dibaca lewat API, cek di hPanel (dugaan 25 GB).
- **Fitur inspeksi nanti: foto konstruksi tiang lengkap ditampilkan di layar** saat petugas memilih tiang, supaya petugas bisa
  memastikan tiang di depannya benar tiang yang dimaksud untuk inspeksi (verifikasi identitas tiang sebelum mengisi data inspeksi).
