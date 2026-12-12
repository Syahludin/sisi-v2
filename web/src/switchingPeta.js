/**
 * 9 Des 2026 (Ketua, mockup peta-temuan-switching.html): aset switching sebagai LAPISAN di Peta Temuan.
 * Fungsi murni di sini supaya bisa diuji tanpa peta: merapikan daftar titik dari server, ringkasan per jenis,
 * dan teks "batas penyulang" untuk popup.
 */
import { infoJenis, titikSwitching } from './masterSwitching.js';

const teks = (v) => (v === null || v === undefined ? '' : String(v)).trim();

/** Daftar switching dari jawaban api(): api() mengembalikan amplop { ok, data: { switching } } (bukan data langsung). */
export function daftarDariJawaban(jawaban) {
  const isi = jawaban && jawaban.data && Array.isArray(jawaban.data.switching) ? jawaban.data.switching : null;
  if (isi) return isi;
  return jawaban && Array.isArray(jawaban.switching) ? jawaban.switching : [];   // bentuk lama / data mentah
}

/** Titik switching yang layak digambar (koordinat valid, bukan 0,0), dengan warna + kode jenis. */
export function titikPetaSwitching(daftar) {
  return (Array.isArray(daftar) ? daftar : [])
    .filter((s) => s && s.aktif !== false)
    .map((s) => {
      const k = titikSwitching(s);
      if (!k) return null;
      const j = infoJenis(teks(s.jenis).toUpperCase());
      return {
        switchingId: teks(s.switchingId), jenis: teks(s.jenis).toUpperCase(), kode: j.label, warna: j.warna,
        nama: teks(s.nama), penyulang: teks(s.penyulang), section: teks(s.section),
        statusVerifikasi: teks(s.statusVerifikasi) || 'BELUM',
        lat: k[0], lng: k[1],
      };
    })
    .filter(Boolean);
}

/** Saring titik switching menurut pilihan filter penyulang (kosong = semua). Pencocokan nama penyulang tanpa beda besar/kecil. */
export function saringSwitchingPenyulang(titik, penyulang) {
  const pilih = (Array.isArray(penyulang) ? penyulang : [penyulang]).map((x) => teks(x).toUpperCase()).filter(Boolean);
  if (!pilih.length) return Array.isArray(titik) ? titik : [];
  return (Array.isArray(titik) ? titik : []).filter((t) => pilih.includes(teks(t.penyulang).toUpperCase()));
}

/** Jumlah titik per jenis untuk legenda + label saklar: [{ kode, nama, warna, jumlah }]. */
export function ringkasJenisSwitching(titik) {
  const peta = new Map();
  (Array.isArray(titik) ? titik : []).forEach((t) => {
    const k = t.kode || t.jenis || '-';
    if (!peta.has(k)) peta.set(k, { kode: k, nama: infoJenis(t.jenis || k).nama, warna: t.warna, jumlah: 0 });
    peta.get(k).jumlah += 1;
  });
  return [...peta.values()].sort((a, b) => a.kode.localeCompare(b.kode));
}

/** Teks lokasi switching untuk popup: "Penyulang PALAS · Section Palas Hulu". */
export function lokasiSwitching(t) {
  const bagian = [teks(t?.penyulang) && 'Penyulang ' + teks(t.penyulang), teks(t?.section) && 'Section ' + teks(t.section)].filter(Boolean);
  return bagian.length ? bagian.join(' · ') : '-';
}

/** true = koordinat switching masuk kotak layar peta (dipakai bila nanti perlu hitung "terlihat"). */
export function dalamKotak(t, kotak) {
  if (!t || !kotak) return false;
  return t.lat !== null && t.lat >= kotak.latMin && t.lat <= kotak.latMax && t.lng >= kotak.lngMin && t.lng <= kotak.lngMax;
}

/** Label saklar: "Switching 24" (tanpa jumlah bila kosong). */
export function labelSaklarSwitching(jumlah) {
  const n = Number(jumlah) || 0;
  return n > 0 ? 'Switching ' + n : 'Switching';
}
