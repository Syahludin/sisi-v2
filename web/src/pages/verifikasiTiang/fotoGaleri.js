/** Aturan foto galeri di web admin — SENGAJA sama dengan versi HP (mobile Watermark.sisiMaks / perkecil / FotoRepository.maksByte),
 *  supaya hasil foto dari web dan HP tidak berbeda: sisi terpanjang 1600 px, JPEG kualitas 90, maksimum 2 MB.
 *  Bagian murni (tanpa DOM) supaya bisa diuji di web/test.
 */
export const SISI_MAKS_FOTO = 1600;
export const KUALITAS_FOTO = 90;
export const MAKS_BYTE_FOTO = 2 * 1024 * 1024;

/** Jenis berkas yang diterima (galeri HP mengirim image/*, kadang dengan tipe kosong). */
export function jenisFotoSah(tipe) {
  const t = String(tipe || '').toLowerCase();
  return t === '' || /^image\/(jpe?g|png|webp)$/.test(t);
}

/** Ukuran berkas untuk keterangan: 1,24 MB / 940 KB. */
export function ukuranFotoTeks(bytes) {
  const b = Number(bytes) || 0;
  if (b >= 1024 * 1024) return (b / 1024 / 1024).toFixed(2).replace('.', ',') + ' MB';
  return Math.max(1, Math.round(b / 1024)) + ' KB';
}

/** Sisi gambar sesudah diperkecil: tidak pernah diperbesar, sisi terpanjang = [sisi]. */
export function ukuranPerkecil(lebar, tinggi, sisi = SISI_MAKS_FOTO) {
  const l = Math.max(1, Math.round(Number(lebar) || 0)), t = Math.max(1, Math.round(Number(tinggi) || 0));
  const skala = Math.min(1, sisi / Math.max(l, t));
  return { lebar: Math.max(1, Math.round(l * skala)), tinggi: Math.max(1, Math.round(t * skala)), skala };
}

/** Pesan galat siap tampil untuk berkas yang tidak bisa dipakai. */
export const PESAN_FOTO = {
  jenis: 'Berkas harus foto JPEG, PNG, atau WEBP.',
  rusak: 'Foto tidak bisa dibaca. Pilih foto lain.',
  besar: 'Foto lebih dari 2 MB. Pilih foto lain.',
  kanvas: 'Foto gagal diperkecil di browser ini. Pilih foto lain.',
};

/** Paket foto untuk payload simpanVerifikasiTiang: { slot: {sha256, ukuranByte, data(base64 tanpa awalan)} }. */
export function paketFotoKirim(slot, sha256, bytes, base64) {
  return { [slot]: { sha256: String(sha256), ukuranByte: Number(bytes), data: String(base64) } };
}

/** Peta hasil editor menjadi payload `foto` (hanya kunci yang dikenal server; pratinjau/ukuran tampilan dibuang). */
export function paketSiapKirim(peta) {
  const hasil = {};
  Object.keys(peta || {}).forEach((slot) => {
    const p = peta[slot];
    if (p && p.sha256 && p.data) hasil[slot] = { sha256: p.sha256, ukuranByte: p.ukuranByte, data: p.data };
  });
  return hasil;
}

/** Nama berkas saat foto diunduh: Foto-<SLOT>-<tiangId>.jpg (hanya huruf/angka/_/- supaya aman di semua sistem berkas). */
export function namaUnduhanFoto(tiangId, slot) {
  const bersih = (v) => String(v ?? '').replace(/[^0-9A-Za-z_-]+/g, '_').replace(/^_+|_+$/g, '');
  return 'Foto-' + (bersih(slot) || 'TIANG') + '-' + (bersih(tiangId) || 'tiang') + '.jpg';
}
