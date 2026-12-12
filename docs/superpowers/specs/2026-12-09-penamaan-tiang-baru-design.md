# Penamaan Tiang Baru — Desain

**Tanggal:** 9 Des 2026 · **Peminta:** Ketua (Master Guswan) · **Status:** menunggu persetujuan
**Format yang diminta Ketua:** `<Penyulang>.NNNN-<A/B/C/D>.NNNN`
**Keputusan Ketua (9 Des 2026):**
1. Token penyulang = **nama penyulang apa adanya** (BIKANG, TOBOALI), bukan kode buatan.
2. `A/B/C/D` = **arah mata angin cabang**: `A` = Utara, `B` = Timur, `C` = Selatan, `D` = Barat (ditegaskan Ketua 9 Des 2026).
4. **Jalur utama memakai prefix `<Penyulang>.NNNN` tanpa huruf arah**; huruf arah hanya dipakai tiang percabangan (keputusan Ketua 9 Des 2026).
3. Nomor lama **disimpan**, tetapi yang **ditampilkan nomor baru**.

## 1. Bentuk nomor

```
<TOKEN>.<NNNN>                    tiang jalur utama: penyulang + 4 digit urut tiang
<TOKEN>.<NNNN>-<ARAH>.<NNNN>      tiang cabang: induk di jalur utama + arah + urut cabang

BIKANG.0001                       tiang ke-1 jalur utama penyulang BIKANG
BIKANG.0071                       tiang ke-71 jalur utama
BIKANG.0001-B.0021                cabang arah TIMUR yang mulai di tiang BIKANG.0001, tiang ke-21 cabang itu
BIKANG.0071-A.0003C               tiang sisip ke-3 pada cabang utara di tiang 0071 (huruf sisip tetap di akhiran)
TOBOALI.0031-C.0004               cabang arah SELATAN
```

| Bagian | Aturan |
|---|---|
| TOKEN | Nama penyulang, HURUF BESAR, hanya `A-Z0-9`, spasi/tanda baca dibuang, 3–12 karakter (`PUDING BESAR` → `PUDINGBESAR`). |
| NNNN (jalur utama) | 4 digit urut tiang di jalur utama, `0001`…`9999`. |
| NNNN (induk cabang) | nomor tiang jalur utama tempat cabang mulai. |
| ARAH | satu huruf `A`–`D` = arah mata angin segmen cabang, dihitung dari tiang induk ke tiang pertama cabang: `A` Utara (315°–45°), `B` Timur (45°–135°), `C` Selatan (135°–225°), `D` Barat (225°–315°). |
| NNNN (cabang) | 4 digit urut tiang di dalam cabang itu, `0001`…`9999`. |
| SISIP | 0–2 huruf besar di akhiran (tiang sisip / berdekatan). Bukan bagian kunci keunikan. |

Pola:
- jalur utama: `^[A-Z][A-Z0-9]{2,11}\.\d{4}(?:[A-Z]{1,2})?$`
- cabang: `^[A-Z][A-Z0-9]{2,11}\.\d{4}-[A-D]\.\d{4}(?:[A-Z]{1,2})?$`
- gabungan (dipakai validasi): `^[A-Z][A-Z0-9]{2,11}\.\d{4}(?:-[A-D]\.\d{4})?(?:[A-Z]{1,2})?$`

SISIP opsional; `[A-Z]{1,2}?` (lazy) SALAH karena mewajibkan minimal satu huruf — pakai `(?:[A-Z]{1,2})?`.

**Nomor lama disimpan apa adanya.** Pemetaan ke format baru hanya bila teks lama cocok pola lama **lengkap** (`PLS0001.C0215.B0071A`). Teks lain (`B0071A`, `tanpa penyulang`) dianggap tidak berpola: `nomor_lama` tetap disimpan, `nomor_tiang` baru kosong dan diusulkan saat verifikasi berikutnya.

## 2. Prinsip yang mengikat

1. **Token penyulang dibekukan.** Ketua memilih nama apa adanya, dan itu rapuh kalau penyulang berganti nama. Mitigasi: token disimpan di tabel `tiang_penyulang (token PK, nama, dibuat_pada)`, diisi sekali. Ganti nama penyulang mengubah `nama`, **tidak** mengubah `token`, sehingga nomor tiang tidak pernah berubah. Nomor yang sudah ada selalu memakai token beku.
2. **Nomor jalur juga dibekukan.** Tabel `tiang_jalur_nomor (kode_jalur PK, token_penyulang, nomor 4 digit)`. Migrasi mengisi sekali: per penyulang, kode jalur diurutkan A–Z lalu diberi `0001`, `0002`, … Penambahan jalur baru = nomor berikutnya, bukan penomoran ulang.
3. **Nomor baru tidak mengubah nomor lama.** `nomor_lama` (teks dari ITB / HP / input web) disimpan apa adanya; UI menampilkan nomor baru bila ada, rincian menampilkan "Nomor lama: …". Tidak ada riwayat yang hilang.
4. **Nomor terkunci setelah TERVERIFIKASI.** Salah nomor = aksi admin baru `gantiNomorTiang` (alasan wajib, masuk audit), bukan edit biasa.
5. **Keunikan ditegakkan server**, bukan hanya web/HP: indeks unik pada `nomor_kunci` — jalur utama `TOKEN|NNNN`, cabang `TOKEN|NNNN|ARAH|NNNN` (huruf besar, tanpa sisip). Bentrok -> `422 NOMOR_TIANG_SUDAH_ADA`.
6. **Petugas tidak mengetik nomor.** Server tetap mengusulkan nomor (`getUsulNomorTiang`): cari nomor terakhir pada jalur+jurusan yang sama, tambah 1; kalau posisi tiang berdekatan (<5 m) dengan tiang yang sudah ada, usulkan huruf sisip berikutnya, bukan nomor baru.

### 2.1 Usul nomor (satu fungsi, dipakai semua lapisan)

```php
/**
 * @param string[] $nomorSekitar nomor yang sudah ada pada grup yang sama (token + induk + arah)
 * @param string[] $nomorDekat  nomor tiang berjarak < TIANG_JARAK_DEKAT_M (5 m) dari titik calon
 * @param string   $induk       nomor tiang jalur utama tempat cabang mulai ('' = jalur utama)
 * @param string   $arah        'A'..'D' bila cabang ('' bila jalur utama)
 * @return string nomor lengkap, mis. BIKANG.0072 atau BIKANG.0071-B.0021C
 * @throws TiangGalat(422, NOMOR_TIANG_PENUH) bila nomor pada grup itu sudah 9999
 */
function usulNomorBaru(array $nomorSekitar, array $nomorDekat, string $token, string $induk = '', string $arah = ''): string
```

Aturan: (1) saring `$nomorSekitar` yang cocok token+induk+arah, ambil nomor terbesar; (2) bila `$nomorDekat` memuat nomor berpola pada grup yang sama, hasilnya dasar itu + `hurufSisipBerikut()` dari semua sisip yang sudah dipakai; (3) selain itu nomor = terbesar + 1 (1 bila belum ada); (4) lebih dari 9999 = galat, tidak dipotong. Fungsi tidak menyentuh database.

Kunci unik `kunciNomorTiang`: `TOKEN|NNNN` (jalur utama) atau `TOKEN|NNNN|ARAH|NNNN` (cabang), **ditambah `|SISIP` bila ada** — tanpa sisip, tiang sisip akan bentrok dengan tiang dasarnya.

## 3. Dampak per lapisan

| Lapisan | Berkas | Perubahan |
|---|---|---|
| PHP (runtime Hostinger, sumber kebenaran) | `hosting/sisi-api/tiang_nomor.php` | `pecahNomorTiangBaru`, `bentukNomorTiang`, `kunciNomorTiang`, `usulNomorBaru`, `tokenPenyulang`; `pecahNomorTiang` lama tetap ada untuk membaca data lama. |
| PHP validasi simpan | `tiang_aksi_tulis.php` | `nomorTiang` divalidasi pola baru **atau** pola lama (masa transisi); simpan `nomor_lama` saat mengubah bentuk; aksi baru `gantiNomorTiang`. |
| PHP baca | `tiang_aksi_baca.php` | kirim `nomorTiang` (baru), `nomorLama`, `tokenPenyulang`; `getUsulNomorTiang` memakai usul format baru. |
| Apps Script | `backend/src/modules/11_Aset/1104_Tiang_Itb.js` | `uraiNamaTiang_` belajar pola baru (tetap menerima pola lama), fungsi usul nomor baru, parity dengan PHP. |
| Web admin | `web/src/tiang.js`, `pages/verifikasiTiang/DetailTiang.jsx`, `pages/verifikasiTiang/…` | pola validasi baru + tampilan "Nomor lama", usul nomor baru di form tambah tiang. |
| Mobile | `mobile/lib/features/tiang/tiang_model.dart`, `tiang_form_screen.dart` | validasi pola, tampil nomor baru + nomor lama, usul nomor tidak berubah alur. |
| Data | migrasi PHP/Apps Script `ADMIN_migrasiNomorTiang()` | isi `tiang_penyulang`, `tiang_jalur_nomor`, `nomor_lama`, `nomor_tiang` baru untuk tiang yang penyulang + jalurnya jelas. |

## 4. Migrasi data (sekali jalan, bisa diulang)

1. Bentuk tabel `tiang_penyulang` dan `tiang_jalur_nomor` (skema versi naik).
2. Isi token dari penyulang yang benar-benar dipakai sirkuit aktif; urutkan, deteksi bentrok token (`SUKA BARU` vs `SUKABARU` -> yang kedua `SUKABARU2`, dicatat di log).
3. Isi nomor jalur per penyulang (urut kode jalur A–Z).
4. `nomor_lama` = `nomor_tiang` atau `nama` lama; hitung `nomor_tiang` baru hanya untuk tiang yang punya penyulang aktif + jalur + nomor urut yang bisa diturunkan (dari nomor lama bila berpola, kalau tidak urut posisi/induk).
5. Tiang tanpa penyulang/jalur jelas: **tidak dipaksa** — `nomor_tiang` dibiarkan kosong, nomor lama tetap ditampilkan, dan nomor baru dibuat saat verifikasi berikutnya (server mengusulkan).
6. Jalankan di staging, bandingkan hasil (`ADMIN_bandingkanNomorTiang`) sebelum production.

### 4.1 Aturan penomoran saat migrasi (diputuskan Ketua + Agent P, 9 Des 2026)

Sumber hubungan: `tiang_sirkuit.induk_tiang_id` (aktif) dan koordinat tiang. Satu jalur (kode jalur) = satu pohon.

1. **Jalur utama**: mulai dari tiang tanpa induk aktif (akar). Bila akar punya lebih dari satu anak, rantai anak dengan **turunan terbanyak** jadi jalur utama (seri: nomor lama, lalu `tiang_id`). Nomori sepanjang rantai `0001`…`9999`.
2. **Cabang**: setiap anak lain dari tiang jalur utama = awal cabang. Arah = kuadran bearing induk→anak (`A` Utara, `B` Timur, `C` Selatan, `D` Barat, batas 45°). Semua turunan cabang itu ikut cabang yang sama, nomor `0001`… per (token, nomor induk, arah).
3. **Cabang bercabang lagi**: tetap memakai grup (token, nomor induk, arah) yang sama; bila arahnya berbeda dan grup itu belum ada, dibuat grup baru dengan induk = nomor tiang jalur utama asal cabang. Tidak ada kedalaman tambahan di format.
4. **Tiang tanpa koordinat** (salah satu ujung tidak ada): arah jatuh ke `A` + dicatat di laporan migrasi; bukan galat.
5. `nomor_lama` diisi dari `nomor_tiang` lama, atau `nama` bila kosong. `nomor_kunci` diisi (`TOKEN|NNNN` atau `TOKEN|NNNN|ARAH|NNNN`); bentrok = galat migrasi (tidak menimpa).
6. **Tiang tanpa penyulang aktif** → tidak dinomori (`dilewati`), nomor lama tetap tampil.
7. Tiang dalam siklus induk (data rusak) → `dilewati` + dicatat, supaya migrasi tidak berhenti.

Contoh: `BIKANG.0071` = tiang ke-71 jalur utama BIKANG; `BIKANG.0071-B.0021` = tiang ke-21 cabang timur yang mulai di tiang 0071.

## 5. Risiko & mitigasi

| Risiko | Mitigasi |
|---|---|
| Nama penyulang berubah / ejaan beda | token beku + tabel token; nomor lama tidak berubah |
| Dua penyulang mirip menghasilkan token sama | token unik wajib, sufiks angka otomatis, dilaporkan |
| Nomor lama tidak bisa dipetakan (tanpa penyulang) | nomor baru kosong, dibuat saat verifikasi; tidak ada data hilang |
| Petugas salah ketik nomor panjang | usul nomor otomatis, pilih dari daftar, validasi server |
| Nomor berubah setelah terverifikasi | nomor terkunci; koreksi lewat `gantiNomorTiang` + alasan + audit |
| Parser ganda (PHP, Apps Script, web, HP) tidak sinkron | satu daftar contoh nomor uji dipakai di **keempat** tempat (tes parity) |

## 6. Yang TIDAK diubah

- Arti `A/B/C/D` tidak dipakai untuk sisi jalan atau fasa.
- Format lama tidak dimatikan: tetap dibaca, tetap tampil untuk tiang yang belum dinomori ulang.
- Alur verifikasi (HP/web) tidak berubah urutan langkahnya; hanya isi dan validasi nomor.
