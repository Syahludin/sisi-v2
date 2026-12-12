/**
 * Ekspor Foto (menu OPS_EKSPOR_FOTO, admin): logika murni (diuji di test/eksporFoto.test.js).
 * Foto baru (di server Hostinger) diunduh sebagai ZIP per bagian; foto lama (hanya link Drive) sebagai CSV.
 */

export const MENU_EKSPOR_FOTO = 'OPS_EKSPOR_FOTO';
export const JENIS_FOTO = [['wo', 'Pekerjaan WO (sebelum / pekerjaan / sesudah)'], ['temuan', 'Temuan inspeksi (temuan / tiang)'], ['hartek', 'Hartek (grounding / pemerataan beban)']];

const teks = (v) => (v === null || v === undefined ? '' : String(v).trim());

/** Isian form -> isi permintaan: kolom kosong dibuang (server menolak teks kosong untuk tanggal). */
export function bentukPermintaan(isian) {
  const p = { jenis: teks(isian && isian.jenis) };
  ['dari', 'sampai', 'penyulang', 'tim', 'kode'].forEach((k) => { const v = teks(isian && isian[k]); if (v) p[k] = v; });
  return p;
}

/** Galat isian sebelum kirim (server memeriksa ulang). */
export function cekPermintaan(isian) {
  const g = {};
  if (!JENIS_FOTO.some(([k]) => k === teks(isian && isian.jenis))) g.jenis = 'Pilih jenis foto.';
  const dari = teks(isian && isian.dari), sampai = teks(isian && isian.sampai);
  if (dari && sampai && dari > sampai) g.sampai = 'Tanggal akhir tidak boleh sebelum tanggal awal.';
  return g;
}

/** Ukuran byte -> "1,5 MB" (desimal koma, satu angka di belakang koma dari KB ke atas). */
export function ringkasUkuran(byte) {
  const n = Number(byte) || 0;
  if (n < 1024) return n + ' B';
  const satuan = [['GB', 1024 ** 3], ['MB', 1024 ** 2], ['KB', 1024]].find(([, b]) => n >= b);
  return (n / satuan[1]).toFixed(1).replace('.', ',') + ' ' + satuan[0];
}

/** Nomor bagian 1..jumlah. */
export const daftarBagian = (jumlah) => Array.from({ length: Math.max(0, Number(jumlah) || 0) }, (_, i) => i + 1);

/** Nama berkas dari header Content-Disposition (filename="..."), atau cadangan. */
export function namaDariHeader(h, cadangan = 'unduhan') {
  const m = /filename="?([^";]+)"?/i.exec(String(h || ''));
  return m ? m[1] : cadangan;
}
