# Peta Offline Pulau Bangka + Navigasi WO tanpa sinyal — rancangan

Tanggal: 10 Des 2026 · Pemohon: Ketua (Guswan) · Status: RANCANGAN, menunggu persetujuan · Uji: STAGING dulu
Mockup: `docs/superpowers/specs/mockup/peta-offline-wo.html` (disetujui, keputusan di bawah)

## 1. Tujuan
Petugas tindak lanjut WO bisa sampai ke titik temuan di lokasi tanpa sinyal: peta tetap tampil dari HP, posisi
petugas diperbarui berkala, ada panah + jarak ke titik — tanpa Google Maps.

## 2. Keputusan Ketua
| # | Keputusan |
|---|---|
| K1 | Wilayah: Pulau Bangka + kepulauan sekitar (Lepar, Pongok, Celagen, Ketawai, pulau pesisir). Belitung tidak. Kotak ±105,05–107,25 BT, 1,45–3,30 LS. |
| K2 | Peta jalan OSM (gambar sendiri dari data OSM, ODbL) zoom 10–16 = peta utama. |
| K3 | Satelit Sentinel-2 cloudless 2016 (EOX, CC BY 4.0) disimpan zoom 10–14, ditampilkan sampai 16 (overzoom). Esri/Google tidak boleh untuk offline. |
| K4 | Laut diwarnai hanya pada pita dekat pantai (±2 km) supaya pulau tampak utuh; tile laut lepas tidak disimpan. |
| K5 | Unduh otomatis sesudah login (di latar, tidak menahan login, Wi-Fi saja kecuali dipilih "pakai data") + menu Pengaturan › Peta Offline. Terputus = lanjut dari byte terakhir. |
| K6 | Posisi petugas diperbarui tiap 3 detik selama layar peta WO terbuka. |
| K7 | Getar saat jarak < 20 m. |
| K8 | Tombol Navigasi (Google Maps) disembunyikan saat offline. |
| K9 | Saat ada sinyal semua peta tetap seperti sekarang (tile online, satelit Esri). Paket offline dipakai bila tile online gagal. |

## 3. Hasil uji T1 (area Toboali ±13×13 km, laptop)
OSM z10–16: 725 tile, 2,4 MB · Sentinel z10–14: 52 tile, 0,5 MB.
Perkiraan Bangka + kepulauan: OSM 100–150 MB + satelit 25–35 MB ≈ **130–185 MB** (pasti sesudah T5).
Catatan: Sentinel 10 m hanya orientasi (kebun/hutan/air); jalan kebun di OSM tipis (62 `track` di area uji).

## 4. Bentuk teknis
### 4.1 Paket (server, statis, tanpa PHP baru)
```
public_html/peta-staging/bangka/manifest.json
public_html/peta-staging/bangka/osm-2026.12.mbtiles
public_html/peta-staging/bangka/satelit-2016.1.mbtiles
```
manifest.json:
```json
{"wilayah":"Pulau Bangka","versi":"2026.12","bounds":[105.05,-3.30,107.25,-1.45],
 "lapisan":[
  {"id":"osm","nama":"Peta jalan (OSM)","versi":"2026.12","berkas":"osm-2026.12.mbtiles","ukuran":0,"sha256":"…","zoomMin":10,"zoomMaks":16,"atribusi":"© OpenStreetMap contributors"},
  {"id":"satelit","nama":"Satelit (Sentinel-2 2016)","versi":"2016.1","berkas":"satelit-2016.1.mbtiles","ukuran":0,"sha256":"…","zoomMin":10,"zoomMaks":14,"zoomTampil":16,"atribusi":"Sentinel-2 cloudless 2016 © EOX (CC BY 4.0)"}]}
```
Alamat manifest dikirim lewat `ping` → `versi.petaOfflineUrl` (Script Property `PETA_OFFLINE_URL`, sama polanya
dengan `PETA_TILE_URL`). Kosong = fitur unduh tidak muncul. Staging diisi dulu; production tidak disentuh.

### 4.2 Pembuat paket (laptop, `scripts/peta/buat_paket.py`)
- OSM: data dari Overpass dipotong per petak (atau ekstrak Geofabrik), digambar Python+Pillow (gaya hasil T1 +
  label jalan utama), PNG 64 warna.
- Laut: poligon daratan dari garis pantai OSM (`shapely`, dipasang di laptop); petak ≤2 km dari daratan diwarnai
  laut, sisanya tidak disimpan (K4).
- Satelit: tile EOX `s2cloudless_3857` z10–14 untuk petak yang memuat daratan/pita pantai, jeda antar permintaan.
- Keluaran: dua MBTiles + manifest (ukuran + sha256 dihitung otomatis).

### 4.3 HP (Flutter, tanpa paket baru: sqflite, http, crypto, geolocator, sensors_plus sudah ada)
- `lib/core/peta_offline.dart` — model manifest, status lapisan, pembaca MBTiles (sqflite read-only, baris TMS),
  `TileProvider` gabungan: online dulu; gagal → tile lokal; sesudah gagal, mode offline 60 dtk (tidak menunggu
  jaringan tiap tile). Satelit di atas zoom 14 diambil dari tile z14 (overzoom). Dipasang di `PetaTile` sehingga
  SEMUA layar peta (WO, tiang, switching) ikut.
- `lib/core/unduh_peta.dart` — unduh `<berkas>.part` dengan header `Range: bytes=N-`, simpan posisi, cek ukuran +
  sha256, baru diganti nama menjadi berkas aktif (peta setengah jadi tidak pernah dipakai). Wi-Fi saja kecuali izin
  data seluler. Versi lapisan beda = unduh ulang lapisan itu saja.
- `features/settings/peta_offline_screen.dart` — layar 1 mockup; tautan dari `pengaturan_screen.dart`.
- Sesudah login: cek manifest → bila perlu unduh di latar + bilah kemajuan kecil (layar 2 mockup); tanpa Wi-Fi =
  pesan sekali [Nanti] [Pakai data].
- `features/wo/wo_peta_tim.dart` — `getPositionStream` (interval 3 dtk, hanya saat layar terbuka, berhenti di
  `dispose`), panel navigasi: panah (arah tujuan − arah HP dari magnetometer+akselerometer `sensors_plus`), jarak
  garis lurus (Haversine), akurasi, "diperbarui N dtk lalu", getar `HapticFeedback` sekali saat < 20 m, chip
  "OFFLINE · peta dari HP", tombol Navigasi Google Maps disembunyikan saat offline (K8).

### 4.4 Backend
`0110_Versi.js`: `ping` membawa `petaOfflineUrl` dari Script Property `PETA_OFFLINE_URL` (https saja). Tes di
`tests/backend.test.js`. `VERSI_BACKEND_` tidak diubah.

## 5. Di luar cakupan
Jejak GPS jalan kebun buatan petugas, foto drone, peta Belitung, rute jalan (hanya garis lurus).

## 6. Risiko
- Ukuran nyata bisa beda dari perkiraan → diukur di T5 sebelum unggah.
- Kompas HP murah kurang akurat dekat besi/tiang → panah disertai arah mata angin + jarak yang tetap benar.
- GPS dingin tanpa internet 30 dtk – beberapa menit → teks "mencari GPS…" + saran buka layar sebelum masuk area.
- Mode online gagal lambat → batas waktu tile + mode offline 60 dtk.
