# Runbook: pindah DB Inspeksi production (Sheet -> Hostinger MySQL)

Dibuat Agent P (Hermes), 7 Des 2026. Status: SETUP (belum ada deploy / migrasi).
Acuan: `docs/superpowers/plans/2026-11-25-inspeksi-hartek-hostinger.md` (alur yang sama dipakai di staging) dan `docs/runbook-tiang-hostinger.md` (pola migrasi tiang).

## Fakta terukur (7 Des 2026)
- API production hidup: `GET https://sisi-ulp-toboali.com/sisi-api/status.php` -> `{"env":"production"}`, DB MySQL jalan (tabel `sinkron_info` terisi).
- Config production ada di luar `public_html`: `<folder domain>/sisi-api-config.php` (tidak bisa saya baca dari sini). Modul tiang production memakainya, jadi DSN/user/sandi sudah benar.
- Folder `public_html/sisi-api` sebelum hari ini hanya berisi modul tiang (16 berkas). **15 berkas modul inspeksi sudah saya unggah** (7 Des 2026): inspeksi.php, inspeksi_lib.php, inspeksi_kolom.php, inspeksi_umum.php, inspeksi_temuan.php, inspeksi_tiang.php, inspeksi_hartek.php, inspeksi_insdu.php, inspeksi_jembatan.php, inspeksi_wo.php, inspeksi_foto_zip.php, inspeksi_koreksi.php, ekspor_inspeksi.php, internal_inspeksi.php, impor_inspeksi.php. Ukuran cocok; endpoint menjawab 401 (bukan 500).
- Tabel `ins_*` belum tentu ada di MySQL production. Tabel dibuat otomatis oleh `skemaInspeksi()` (`inspeksi_lib.php`) pada panggilan endpoint inspeksi pertama yang melewati `db()`; dalam praktiknya saat `ADMIN_imporInspeksiKeHostinger` memanggil `impor_inspeksi.php`.
- Kode Apps Script production sudah di-push (termasuk 1.1.5) tetapi **belum di-deploy**: ping production masih `server 1.0.91`, `minimum 1.0.91`, `inspeksiApi` kosong.

## Script Properties yang harus ada di proyek production (Ketua)
| Property | Nilai | Catatan |
|---|---|---|
| `TIANG_API_URL` | `https://sisi-ulp-toboali.com/sisi-api` | sudah ada (dipakai tiang) |
| `MYSQL_API_URL` | `https://sisi-ulp-toboali.com/sisi-api` | wajib untuk migrasi |
| `MYSQL_API_SECRET` | >= 32 karakter | HARUS sama dengan `rahasia` di `sisi-api-config.php` production |
| `INSPEKSI_API_URL` | **kosong dulu** | diisi hanya saat cutover (langkah 7) |
| `jembatan_url` (config PHP) atau `jembatan_url.php` | URL web app production `/exec` | perlu untuk modul WO/jembatan; bisa menyusul |

Spreadsheet sumber (Inspeksi) production harus sudah tertunjuk oleh Script Property yang dipakai modul: `MASTER_SHEET_ID`, `INSJAR_SHEET_ID`, `TEMUAN_SHEET_ID`, `HARTEK_SHEET_ID`, `INSPEKSI_*_SHEET_ID`, `AUTH_SHEET_ID`. Selama `INSPEKSI_API_URL` kosong, HP tetap menulis ke Sheet, jadi Sheet tetap sumber kebenaran.

## Fungsi satu-klik di editor (berkas `backend/src/modules/07_Inspeksi/0715_Inspeksi_Produksi_Langkah.js`)
Semua hanya pembungkus; cukup pilih nama fungsi di editor lalu Run.

| Fungsi | Yang dijalankan |
|---|---|
| `ADMIN_insProduksiStatus()` | ringkasan: versi, INSPEKSI_API_URL, MySQL, pemicu, selisih Sheet vs MySQL |
| `ADMIN_insProduksi1IsiMasterTiang()` | tulis master Inspeksi Tiang (22 checklist, 5 batas suhu, 7 jenis sambungan, jenis temuan + UIW) |
| `ADMIN_insProduksi2ImporKeHostinger()` | Sheet -> MySQL (melanjutkan kemajuan) |
| `ADMIN_insProduksi3ImporUlangMaster()` | impor ulang penuh (upsert) supaya master masuk `ins_salinan_master` |
| `ADMIN_insProduksi4Bandingkan()` | selisih Sheet vs MySQL per tabel |
| `ADMIN_insProduksi5TarikPaksa()` | MySQL -> Sheet sekarang |
| `ADMIN_insProduksi6PasangPemicu()` | pemicu 10 menit |
| `ADMIN_insProduksi7ArsipFoto()` | arsip foto ke Drive (maks 8 putaran per eksekusi) |
| `ADMIN_insProduksi8HapusPemicu()` | hentikan pemicu |

## Urutan kerja
0. (Ketua) Pastikan `MYSQL_API_URL` + `MYSQL_API_SECRET` production terisi dan rahasianya sama dengan config PHP.
1. (Ketua) Deploy Apps Script production dari kode yang sudah di-push. **Perhatian:** `infoVersi_()` menetapkan `minimum = VERSI_BACKEND_` bila property minimum lebih rendah, jadi deploy ini langsung memaksa semua HP naik ke APK 1.1.5.
2. (Ketua, editor) `ADMIN_ukurSkalaInspeksi()` - baca jumlah baris tiap tab + jumlah foto. Hasil di log.
3. (Ketua, editor) `ADMIN_imporInspeksiKeHostinger()` - buat tabel `ins_*` + impor Sheet -> MySQL. Dapat diulang; tiap putaran melanjutkan dari kemajuan yang tersimpan. Jalankan sampai log menyebut `(SELESAI)`.
4. (Ketua) `ADMIN_bandingkanInspeksi()` - selisih Sheet vs MySQL per tabel harus 0.
5. (Ketua) `ADMIN_tarikInspeksi({paksa:true})`, lalu **baru** `ADMIN_pasangPemicuInspeksi()`.
   **PERINGATAN:** `tarikInspeksi_()` menulis ke tab SUMBER yang sama (`tabel_(def.sid, def.sheet)`, mis. `db_temuan_inspeksi`, `insjar_tiang`), bukan tab terpisah. Jadi jangan pasang pemicu sebelum langkah 4 hijau (selisih 0). Kalau impor belum lengkap, tarikan akan menimpa Sheet production dengan isi MySQL yang kurang. Simpan salinan spreadsheet production sebelum langkah 3.
6. (Ketua) `ADMIN_arsipFotoInspeksi()` sampai `selesai: true` - foto baru diarsip ke Drive (kolom `*_file_id` / `*_link`).
7. **Cutover:** isi `INSPEKSI_API_URL = https://sisi-ulp-toboali.com/sisi-api`, lalu uji satu tiang + satu temuan + satu WA report di HP.
8. **Mundur (bila perlu):** kosongkan `INSPEKSI_API_URL` setelah `ADMIN_tarikInspeksi({paksa:true})`, lalu `ADMIN_mundurInspeksi()` bila data MySQL harus dikembalikan ke Sheet.

## Yang saya kerjakan setelah Ketua menjalankan langkah 1-2
- Verifikasi tabel `ins_*` benar-benar ada (lewat `aksiInspeksiStatus`, butuh tiket) atau lewat `ekspor_inspeksi.php` hitung.
- Bandingkan hasil `ADMIN_bandingkanInspeksi` dengan jumlah baris yang saya hitung sendiri dari Sheet (bila Sheet bisa dibaca).
- Menyiapkan config `jembatan_url` production (unggah `jembatan_url.php` seperti staging).

## Belum terbukti
- Isi `sisi-api-config.php` production (rahasia, key, foto_dir) - tidak bisa dibaca dari mesin ini.
- Tabel `ins_*` production belum dibuat; belum ada satu pun panggilan yang melewati `db()` modul inspeksi.
- Kecocokan skema MySQL production dengan `INSPEKSI_KOLOM` (skema versi 5) belum diuji; akan terbukti saat impor langkah 3.
