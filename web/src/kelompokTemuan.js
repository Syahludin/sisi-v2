/**
 * Pengelompokan jenis temuan inspeksi ke kolom Rekap Temuan / Rincian Jenis Temuan (usulan Master Guswan 26 Nov 2026).
 * Dipakai oleh rekapPerPenyulang. Kelompok pertama yang cocok menang; yang terakhir menampung semua yang tidak cocok
 * (Jaringan: "Lainnya", Gardu: "Trafo & Busbar"). Urutan array = urutan kolom.
 */
export const KELOMPOK = {
  Jaringan: [
    ['Isolator', /^Isolator/],
    ['Tiang & Skur', /Tiang|Skur/],
    ['ROW', /Pangkas|Rabas|Akar/],
    ['Arrester', /Arrester/],
    ['Travers & Top Ties', /Travers|Top Ties/],
    ['Suhu & Joint', /Suhu|Joint/],
    ['Konduktor', /Kawat|Andongan|SUTM|Layang/],
    ['Lainnya', /.*/],
  ],
  Gardu: [
    ['Grounding & Arrester', /Arrester|Grounding/],
    ['Bangunan Gardu', /Dinding|Lantai|Pintu/],
    ['Trafo & Busbar', /.*/],
  ],
};

/** Nama kelompok untuk (objek, nama jenis). Objek tak dikenal diperlakukan sebagai Jaringan. */
export function kelompokJenis(objek, nama) {
  const daftar = KELOMPOK[objek] || KELOMPOK.Jaringan;
  const n = String(nama || '').trim();
  return (daftar.find(([, re]) => re.test(n)) || daftar[daftar.length - 1])[0];
}
