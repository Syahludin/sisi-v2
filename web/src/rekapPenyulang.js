import { KELOMPOK, kelompokJenis } from './kelompokTemuan.js';
import { satuanTemuan } from './petaTemuan.js';

const teks = (v) => String(v ?? '').trim();

/** Persen bulat selesai / on progress, sisa belum, penuh bila semua selesai. total 0 = semua nol. */
export function progres(selesai, onProgress, total) {
  const n = Number(total) || 0;
  if (!n) return { persenSelesai: 0, persenOnProgress: 0, belum: 0, penuh: false };
  const s = Number(selesai) || 0, o = Number(onProgress) || 0;
  return { persenSelesai: Math.round((s / n) * 100), persenOnProgress: Math.round((o / n) * 100), belum: Math.max(0, n - s - o), penuh: s >= n };
}

const kosong = () => ({ perKelompok: {}, total: 0, selesai: 0, onProgress: 0 });
const tambah = (a, k, b) => {
  a.perKelompok[k] = (a.perKelompok[k] || 0) + b.jumlah;
  a.total += b.jumlah; a.selesai += b.selesai; a.onProgress += b.onProgress;
};

/**
 * Rekap Temuan per penyulang (Checkpoint "Temuan" + tab Rincian Jenis Temuan). baris = getRekapJenisTemuan.baris
 * [{ objek, penyulang, section, urutan, jenisTemuan, tier, satuan, jumlah, selesai, onProgress }].
 * opsi: { objek = 'Jaringan', penyulang = [] (kosong = semua, tanpa beda huruf), jenis = [] (kosong = semua) }.
 * -> { kolom: [kelompok], penyulang: [{ nama, section: [{ nama, nomor, perKelompok, total, selesai, onProgress,
 *      jenis: [{ jenisTemuan, tier, satuan, kelompok, jumlah, selesai, onProgress }] }], perKelompok, total, selesai, onProgress }], total, selesai, onProgress }.
 * Penyulang urut abjad; section urut nomor (urutan db_Jaringan) kecil ke besar, tanpa nomor paling kanan lalu nama. Satuan = master, lalu aturan nama.
 */
export function rekapPerPenyulang(baris, { objek = 'Jaringan', penyulang = [], jenis = [] } = {}) {
  const peny = new Set(penyulang.map((p) => teks(p).toLowerCase())), jen = new Set(jenis.map(teks));
  const grup = new Map(), jumlah = kosong();
  (baris || []).forEach((b) => {
    if ((teks(b.objek) || 'Jaringan') !== objek) return;
    if ((peny.size && !peny.has(teks(b.penyulang).toLowerCase())) || (jen.size && !jen.has(teks(b.jenisTemuan)))) return;
    const n = { jumlah: Number(b.jumlah) || 0, selesai: Number(b.selesai) || 0, onProgress: Number(b.onProgress) || 0 };
    const kel = kelompokJenis(objek, b.jenisTemuan), pn = teks(b.penyulang), pk = pn.toLowerCase();
    if (!grup.has(pk)) grup.set(pk, { nama: pn, ...kosong(), seksi: new Map() });
    const g = grup.get(pk);
    const sk = teks(b.section).toLowerCase();
    if (!g.seksi.has(sk)) g.seksi.set(sk, { nama: teks(b.section), nomor: Number(b.urutan) || 0, ...kosong(), jenisMap: new Map() });
    const s = g.seksi.get(sk);
    [jumlah, g, s].forEach((a) => tambah(a, kel, n));
    const jn = teks(b.jenisTemuan);
    if (!s.jenisMap.has(jn)) s.jenisMap.set(jn, { jenisTemuan: jn, tier: teks(b.tier), satuan: teks(b.satuan) || satuanTemuan(jn), kelompok: kel, jumlah: 0, selesai: 0, onProgress: 0 });
    const j = s.jenisMap.get(jn);
    j.jumlah += n.jumlah; j.selesai += n.selesai; j.onProgress += n.onProgress;
  });
  const urutKel = (KELOMPOK[objek] || KELOMPOK.Jaringan).map(([k]) => k);
  const nomorUrut = (s) => (s.nomor > 0 ? s.nomor : Infinity);
  const hasil = [...grup.values()].sort((a, b) => a.nama.localeCompare(b.nama, 'id', { numeric: true })).map((g) => ({
    nama: g.nama, perKelompok: g.perKelompok, total: g.total, selesai: g.selesai, onProgress: g.onProgress,
    section: [...g.seksi.values()].sort((a, b) => (nomorUrut(a) === nomorUrut(b) ? 0 : nomorUrut(a) < nomorUrut(b) ? -1 : 1) || a.nama.localeCompare(b.nama, 'id', { numeric: true }))
      .map(({ jenisMap, ...s }) => ({ ...s, jenis: [...jenisMap.values()].sort((a, b) => urutKel.indexOf(a.kelompok) - urutKel.indexOf(b.kelompok) || a.jenisTemuan.localeCompare(b.jenisTemuan, 'id', { numeric: true })) })),
  }));
  return { kolom: urutKel, penyulang: hasil, total: jumlah.total, selesai: jumlah.selesai, onProgress: jumlah.onProgress };
}
