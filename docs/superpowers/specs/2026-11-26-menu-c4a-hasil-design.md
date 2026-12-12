# Menu C4A (Hasil C4A, cakupan aset, tindak lanjut temuan)

Status: mockup disetujui Master Guswan (26 Nov 2026, "terapkan di web staging"); mockup `docs/superpowers/specs/mockup/c4a-menu.html` (data contoh).

## Tujuan
Bahan paparan untuk manager: seberapa luas jaringan yang sudah diinspeksi (C4A pegawai + tim inspeksi), kapan terakhir, siapa, dan bagaimana tindak lanjut temuannya. Tampilan mengikuti tab Rincian Jenis Temuan / Rekap Temuan (tabel per penyulang buka-tutup, bar progres bergaris, filter, popup).

## Keputusan (dari Master)
1. Menu web baru `OPS_C4A` ("Hasil C4A"), dua tab: **Per penyulang** dan **Per pegawai & tim**.
2. Penyebut persentase = panjang **aset berdasarkan lapangan** (data aset ITB, `penyulang_lapangan`). Aset hanya tersedia per penyulang, jadi persentase per penyulang; baris section hanya menampilkan km.
3. Hasil inspeksi (km) = **C4A pegawai** (`jarak_km` laporan C4A) **+ tim inspeksi** (total tiang realisasi inspeksi jaringan x 0,05 km, sama dengan laporan GASPOL UP3). **Satu kolom gabungan**, satu bar satu warna; rincian per sumber di popup.
4. "Terakhir diinspeksi" ditampilkan **per bulan** ("Nov 2026", lencana hijau <= 1 bulan, kuning <= 4 bulan, merah lebih lama). **Klik bulan** = popup semua pekerjaan di bulan itu: tanggal, siapa (pegawai C4A / tim inspeksi), jenis, km, jumlah temuan.
5. Kolom Temuan + Tindak lanjut: jumlah temuan inspeksi Jaringan per penyulang / section dan bar progres (selesai = status WO SELESAI, on progress = TERKIRIM / DIKERJAKAN, belum = sisanya). Klik jumlah temuan = popup rincian temuan + teruskan WO yang sama dengan Rekap Temuan.
6. Tab Per pegawai & tim: satu baris per pegawai C4A dan per tim inspeksi (laporan, km, tiang, temuan, terakhir).
7. Periode: filter Tanggal (bawaan 1 Januari - hari ini).

## Keputusan pembangun (dapat dikoreksi Master)
- **Penyebut** = panjang segmen aset OPERATING kategori **SUTM**, tidak hilang, sudah terpetakan lapangan (aturan tab Lapangan `web/src/asetItb.js`). Alasan: tiang dan C4A menjelajahi jaringan udara. Bila Master ingin SUTM + SKTM, cukup ubah satu saringan.
- Persentase dibatasi 100%. C4A dan inspeksi tim pada jalur yang sama terjumlah dua kali (tidak ada deduplikasi jalur); dicatat di bawah tabel.
- "Siapa" C4A = nama pengguna pembuat laporan (`db_Users.nama`, cadangan `dibuat_oleh`); tim inspeksi = nama tim di header inspeksi.
- Endpoint `getHasilC4a { dari, sampai }` (admin, menu `OPS_C4A`, tanpa cache) dan pintu popup temuan `getRincianTemuanC4a` (fungsi sama dengan `getRincianTemuan`, menu `OPS_C4A`).
- Baris menu `OPS_C4A` ditambahkan ke `docs/db_Menu.tsv` dan sheet staging (admin sudah punya akses wildcard).

## Perubahan 26 Nov 2026 (setelah dicoba Master)
1. Tombol Buka semua / Tutup semua penyulang. 2. Nama penyulang tanpa kata "PENYULANG". 3. Urut penyulang menurut persentase terinspeksi terbesar (seri: hasil kms terbesar, lalu nama; tanpa aset di bawah). 4. Catatan kaki dihapus. 5. Kolom baru "Kali diinspeksi" (penyulang dan section): dihitung dari tanggal inspeksi tim inspeksi jaringan saja; tanggal pertama = 1, berikutnya +1 hanya bila lewat 6 bulan dari inspeksi yang terakhir terhitung. 7. Kartu ringkasan atas: persentase diganti **Hasil inspeksi (kms)**, tiap penyulang dibatasi panjang asetnya sendiri (tidak ada hitungan ganda; penyulang tanpa aset tidak ikut). 8. Satuan km -> **kms**. 9. Hanya satu tampilan (tab "Per pegawai & tim" dihapus tanpa penjelasan di layar).
