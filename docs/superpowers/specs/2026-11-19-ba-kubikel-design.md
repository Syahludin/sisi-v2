# Berita Acara: konstruksi Beton + kubikel (rancangan)

Tanggal 19 Nov 2026. Keputusan Master Guswan, sesi 19 Nov 2026. Belum dikerjakan, belum di-commit.

## Tujuan
Gardu berkonstruksi **Beton** tidak memakai PHB-TR, tetapi **kubikel** (incoming dan outgoing). BA gardu harus bisa mencatatnya,
termasuk saat Penggantian Trafo mengubah konstruksi, dan ada jenis BA baru **Pemeriksaan Kubikel**.

## Bukan tujuan
- Mengubah kolom PHB-TR yang ada (tetap untuk Portal / Cantol).
- Foto Box untuk kubikel (tidak dipakai).
- Pemeriksaan Kubikel mengubah Master Gardu (tidak; sama seperti Pemeriksaan Trafo).

## Keputusan
1. Konstruksi: Portal, Cantol, **Beton**. Kapasitas standar ditambah **1250** kVA (backend sudah menerima sampai 5000).
2. Kubikel = dua unit, **incoming** dan **outgoing**. Tiap unit: merk, nomor seri, tahun (isian nameplate sama dengan PHB-TR).
3. Kolom DISISIPKAN di samping padanannya (bukan di ujung). Struktur Rekap_BA / db_Gardu dikunci (`cekStrukturGardu_`), jadi kode dan
   sheet berubah bersamaan lewat migrasi `ADMIN_rombakRekapBa` (baru) dan `ADMIN_rombakDbGardu` (ada). Tidak ada pihak luar yang membaca
   dua sheet itu lewat huruf kolom (dikonfirmasi pengguna 19 Nov 2026; kode membaca lewat nama header).
4. Pemetaan Penggantian Trafo (master sesudah BA mengikuti konstruksi sesudah; keluarga yang tidak dipakai dikosongkan):

   | Sebelum -> sesudah | Sebelum | Sesudah | Master |
   |---|---|---|---|
   | Portal/Cantol -> Portal/Cantol | PHB-TR | PHB-TR (opsional diganti) | PHB-TR |
   | Beton -> Beton | Kubikel | Kubikel (opsional diganti) | Kubikel |
   | Portal/Cantol -> Beton | PHB-TR | Kubikel baru (wajib) | Kubikel; PHB-TR dikosongkan |
   | Beton -> Portal/Cantol | Kubikel | PHB-TR baru (wajib) | PHB-TR; kubikel dikosongkan |

5. Wajib / opsional: isian + foto sesudah **wajib** bila `Kubikel Diganti` = YA atau konstruksi berubah ke Beton; selain itu opsional.
   (PHB-TR sesudah tetap seperti sekarang: opsional.)
6. Pengoperasian Trafo, konstruksi Beton: slot foto = Nameplate Kubikel Incoming, Nameplate Kubikel Outgoing, Foto Kubikel Incoming,
   Foto Kubikel Outgoing, + Foto Nameplate Trafo, Foto Full Gardu seperti biasa. Nameplate PHB-TR dan Box PHB-TR tidak dipakai.
7. **Pemeriksaan Kubikel** = jenis BA baru (bukan bagian Pemeriksaan Trafo):
   - Judul BA "Pemeriksaan Kubikel"; objek = nomor gardu (Nama Peralatan = No Gardu), seperti BA trafo. Nomor BA memakai urutan GRD yang sama.
   - Hanya gardu berkonstruksi Beton (ditolak untuk selain Beton). Master Gardu tidak berubah.
   - Data kubikel diambil dari Master Gardu (bisa dikoreksi); foto nameplate incoming + outgoing, lampiran 1..6 (opsional), kesimpulan, catatan.
   - Memakai kolom yang sama: data Kubikel Sebelum, `Foto Nameplate Kubikel Incoming/Outgoing`, `Foto Pemeriksaan 1..6`.

## Kolom baru
**Rekap_BA (+22):** `Konstruksi Sesudah`; Kubikel sebelum (10): Merk / Nomor Seri / Tahun x {Incoming, Outgoing}, `Foto Nameplate Kubikel Incoming|Outgoing`,
`Foto Kubikel Incoming|Outgoing`; Kubikel sesudah (10) sama; `Kubikel Diganti`. Disisipkan: kubikel sebelum setelah `Tahun PHB-TR`, kubikel sesudah
setelah `Tahun PHB-TR Sesudah`, foto setelah `Foto Box PHB-TR` / `Foto Box PHB-TR Sesudah`, `Konstruksi Sesudah` setelah `Nama Peralatan Sesudah`, `Kubikel Diganti` setelah `Tahun PHB-TR Sesudah`.
**db_Gardu (+6):** Merk / Nomor Seri / Tahun Kubikel x {Incoming, Outgoing}, setelah `Tahun PHB-TR`.

## Yang disentuh
- Backend: `30_Gardu.js` (header), `40_BA_Gardu.js` (jenis, slot foto, validasi, pemetaan master), `41_BA_Pdf.js` (data PDF), `43_BA_Ubah.js` (koreksi),
  `31_Gardu_Master.js` (baca master), migrasi sheet, tes.
- PDF engine `engines/sisi-pdf-engine` (rute `/v2/ba/...` baru + bagian Kubikel + keterangan konstruksi berubah). Dideploy terpisah.
- Web: `baForm.js`, `beritaAcara.js`, `BaForm.jsx`, `BeritaAcara.jsx`; perbaiki pemetaan master -> form yang menjatuhkan Beton menjadi Portal.
- Mobile Flutter (`mobile/lib/features/gardu`, 3 layar BA): belum diputuskan, lihat pertanyaan terbuka.

## Urutan rilis
Kode + migrasi -> salin cadangan spreadsheet production -> uji staging -> deploy production -> jalankan migrasi (jeda singkat BA tidak bisa disimpan).

## Terbuka
- Cakupan: web + backend + PDF engine dulu, mobile Flutter menyusul? (usulan: ya)
