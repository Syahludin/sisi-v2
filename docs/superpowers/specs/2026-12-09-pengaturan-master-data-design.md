# Pengaturan → Master data dropdown (desain)

Tanggal: 9 Des 2026 · Peminta: Ketua (Guswan) · Status: **desain, belum ada kode aplikasi yang diubah**

## 1. Masalah

Daftar pilihan (dropdown / chip) di form Verifikasi Tiang — ukuran tiang, konstruksi, peralatan jaringan, section/penyulang — berasal dari tabel master yang hari ini hanya bisa diubah lewat spreadsheet (`db_Ukuran_Tiang`, `db_Konstruksi`, `db_jenis_peralatan`, `db_Jaringan`). Akibatnya:

- admin harus membuka Google Sheet lalu menjalankan impor ke MySQL; lupa impor = data tidak muncul;
- kesalahan salin-tempel (mis. `ukuran_id` kembar) tidak terlihat dan menimpa baris lain;
- tidak ada riwayat siapa mengubah master.

Ketua meminta satu menu di halaman **Pengaturan** untuk mengolah database master tersebut tanpa membuka spreadsheet.

## 2. Pengguna dan hak

| Peran | Boleh | Catatan |
|---|---|---|
| SUPER, ADMIN, ADMIN_ES | lihat, tambah, ubah, nonaktifkan, atur urutan | sama seperti tombol Bersihkan cache |
| peran lain | lihat daftar (baca-saja) atau tidak sama sekali | tombol dinonaktifkan + penjelasan, pola kartu cache |

Setiap simpan dicatat di `tiang_audit` dengan aksi `MASTER_UBAH`, isi `{tabel, kunci, sebelum, sesudah}` dan nama pengguna dari tiket.

## 3. Cakupan fase 1 (usul)

| Master | Tabel | Kolom yang diedit | Dipakai di |
|---|---|---|---|
| Ukuran tiang | `tiang_ukuran` | nama, keterangan, urutan, aktif | medan "Ukuran tiang" |
| Konstruksi | `tiang_konstruksi` | kode, nama, keterangan, susunan, gmd_m, urutan, aktif | medan "Konstruksi" |
| Peralatan jaringan | `db_jenis_peralatan` | jenis_peralatan (nama), tingkat, dipakai, aktif | chip peralatan tiang & sirkuit |
| Section / penyulang | `tiang_jaringan` | penyulang, section, parent_section_id, urutan, aktif | pilihan penyulang/section |

Fase 2 (belum dikerjakan, menunggu keputusan): segmen, switching (keduanya data aset, bukan master dropdown), pemetaan kolom ITB, awalan penyulang, serta "Jenis kabel" dan "Ukuran mm²" yang saat ini masih konstanta di aplikasi.

## 4. Sumber kebenaran (keputusan terbuka — saran: MySQL)

Hari ini: **Sheet → impor → MySQL → dibaca PHP → web/HP**. Kalau web menulis ke MySQL saja, impor berikutnya bisa menimpa editan web.

- **Pilihan A (saran)**: MySQL menjadi sumber untuk master dropdown. Impor spreadsheet diubah: untuk empat tabel master di atas, `ON DUPLICATE KEY UPDATE` diganti **INSERT IGNORE** (hanya menambah baris yang belum ada). Tombol "Sinkron dari spreadsheet" di Pengaturan memanggil endpoint baru yang menjalankan impor mode tambah-saja.
- **Pilihan B**: web menulis ke spreadsheet lewat Apps Script. Satu sumber, tetapi butuh deploy Apps Script (`clasp login` masih gagal `invalid_grant`) dan setiap simpan lebih lambat (1–3 detik).

## 5. Alur pakai (UI)

Halaman `pengaturan` (rute yang sudah ada, dibuka dari menu akun — **bukan** menu katalog baru):

1. Kartu baru **"Master data pilihan (dropdown)"** di bawah kartu cache.
2. Kolom kiri: daftar jenis master + jumlah baris aktif. Kolom kanan: tabel baris master terpilih.
3. Alat: kotak cari (nama/kode), saklar "tampilkan yang nonaktif", tombol Muat ulang, tombol **+ Tambah**.
4. Tabel: Urutan (naik/turun), Nama (+Kode bila ada), Keterangan, Status (pil Aktif/Nonaktif), Aksi (Ubah / Nonaktifkan / Aktifkan).
5. Form tambah/ubah tampil sebaris di bawah tabel (bukan modal): Nama (wajib, unik per tabel), Keterangan, Urutan (default = terakhir+1), Aktif.
6. Peralatan jaringan menambah kolom **Tingkat** (GARDU / PENYULANG / TIANG) dan **Dipakai** (INSJAR / HARTEK / KEDUANYA).
7. Setelah simpan: tabel dimuat ulang dari server, baris baru disorot, pesan "Tersimpan pada <jam server>".
8. Baris tidak pernah dihapus permanen; "Nonaktifkan" menyetel `aktif = 0`. Baris nonaktif tetap terbaca form (untuk tiang lama) tetapi tidak muncul di pilihan baru.

Mockup: `docs/superpowers/specs/mockup/pengaturan-master-data.html` (diperiksa render 1200 px dua kolom dan 762 px satu kolom).

## 6. Kontrak server (PHP, `tiang.php`)

| Aksi | Isi | Aturan |
|---|---|---|
| `getMasterTiang` | `{tabel}` opsional; tanpa tabel = daftar tabel + jumlah | peran ADMIN/ADMIN_ES/SUPER, baca |
| `simpanMasterTiang` | `{tabel, kunci?, nama/…, urutan, aktif, …}` | tambah bila `kunci` kosong; ubah bila ada |
| `aturUrutanMasterTiang` | `{tabel, kunci, arah: 'naik'\|'turun'}` | tukar nilai `urutan` dengan tetangganya |
| `aktifMasterTiang` | `{tabel, kunci, aktif: true\|false}` | tidak menghapus baris |

Aturan validasi:

- `tabel` harus salah satu dari daftar putih (bukan nama tabel bebas).
- `nama`/`jenis_peralatan` wajib, ≤ 80 karakter, unik setelah `trim` + rapatkan spasi (bandingkan tanpa beda huruf besar/kecil).
- `urutan` bilangan ≥ 0; kosong = terakhir + 1.
- Kunci dibuat server bila kosong: prefix per tabel (`U` ukuran, `K` konstruksi, `S` section, `P` peralatan) + 4 digit nomor berikut, dijamin unik.
- Galat: `422 MASTER_NAMA_KOSONG`, `422 MASTER_NAMA_DOBEL`, `422 MASTER_TABEL_TIDAK_DIKENAL`, `409 MASTER_TERPAKAI` (nonaktifkan tetap boleh; hanya hapus yang ditolak — dan hapus tidak disediakan).
- Semua aksi mencatat `revision`, `diubah_pada`, `diubah_oleh`.

## 7. Dampak ke bagian lain

- `getPilihanTiang` / `daftarUkuranTiang` / `daftarKonstruksi` / `daftarPeralatanTiang`: tetap membaca tabel MySQL yang sama → tidak ada perubahan kontrak untuk web & HP.
- Peralatan: `daftarPeralatanTiang` membaca `ins_salinan_master` lebih dulu, baru `db_jenis_peralatan`. Menulis harus ke tabel yang **dibaca**; perlu dipastikan di staging tabel mana yang ada. Bila hanya salinan: tulis ke `db_jenis_peralatan` (buat tabel bila belum ada) dan ubah urutan baca → `db_jenis_peralatan` dulu, salinan sebagai cadangan.
- Impor: mode "tambah saja" untuk empat tabel master (Pilihan A).
- Apps Script (`1106_Verifikasi_Tiang.js`, `1109_Tiang_Hostinger.js`) mendapat paritas kode; deploy tertahan sampai `clasp login` diperbaiki Ketua — tidak menghalangi karena web & HP memakai PHP.

## 8. Bukti yang harus ada sebelum disebut selesai

- Tes Node baru: daftar putih tabel, normalisasi nama (dobel ditolak), pembuatan kunci, aturan aktif/nonaktif, larangan hapus, audit terbentuk.
- `npm run test`, `npm run test:web`, `npm run build:web` hijau; angka lulus dilaporkan.
- Uji di harness dev sebelum unggah: daftar master tampil, tambah baris (nama dobel → galat), ubah nama, nonaktifkan, urutan naik/turun, cari.
- Uji nyata di staging dengan satu baris percobaan (tambah "12 Meter 200 daN"), lalu form verifikasi memuat baris itu → baru production.
- Unggah: PHP (`tiang.php`, `tiang_aksi_baca.php`, `tiang_aksi_tulis.php`, `tiang_lib.php`) ke `sisi-api` dan `sisi-api-staging`; web zip ke `/sisi/`; diff seluruh `dist` nol berbeda + `index.html` identik.

## 9. Risiko

- **Menulis ke MySQL sementara sheet masih dianggap sumber** → editan hilang saat impor. Ditangani Pilihan A atau B (harus dipilih Ketua).
- **Baris master dipakai tiang lama**: penonaktifan aman, tetapi penggantian nama mengubah label historis. Dicatat di audit.
- **Peralatan berada di database inspeksi** (bukan tabel `tiang_*`), jadi hak tulis berbeda; perlu dicek di staging.
- **Hak akses**: endpoint baru harus memakai daftar menu yang sama dengan aksi tiang (`TIANG_MENU`) + cek peran admin, bukan hanya tiket valid.
