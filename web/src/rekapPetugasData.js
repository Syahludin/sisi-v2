/**
 * Aturan data Rekap Laporan Petugas (9 Des 2026): satu berkas ZIP foto maksimal 60 berkas
 * (12 temuan × 5 foto). Bila satu hari lebih, foto dipecah otomatis per bagian.
 */
export const MAKS_FOTO_BAGIAN = 60;

export function bagiFoto(foto, maks = MAKS_FOTO_BAGIAN) {
  const bagian = [];
  for (let i = 0; i < foto.length; i += maks) bagian.push(foto.slice(i, i + maks));
  return bagian;
}
