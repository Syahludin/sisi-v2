/**
 * Pengelompokan temuan untuk popup rincian bertingkat (26 Nov 2026): section dulu (urut seperti tabel), lalu jenis temuan.
 * items = item getRincianTemuan ({ temuanId, penyulang, section, jenisTemuan, tier, satuan, wo: { status } }).
 * opsi: { urutan: ['penyulang|section' huruf kecil, urut tampil di tabel], saringPenyulang: [nama] (kosong = semua) }.
 * -> [{ kunci, penyulang, section, total, volume, baru, onProgress, selesai, jenis: [{ jenis, tier, satuan, volume, isi: [item] }] }]
 * total = jumlah baris temuan; volume = jumlah kolom `jumlah` (kosong / salah = 1), sama dengan angka sel rekap (3 Des 2026).
 */
const kecil = (v) => String(v ?? '').trim().toLowerCase();

/** Volume satu baris temuan: bilangan bulat >= 1, selain itu 1 (data lama tanpa kolom jumlah). */
export const volumeTemuan = (t) => { const n = Math.floor(Number(t?.jumlah)); return n >= 1 ? n : 1; };

export function kelompokSectionJenis(items, { urutan = [], saringPenyulang = [] } = {}) {
  const pilih = new Set(saringPenyulang.map(kecil));
  const peta = new Map();
  (items || []).forEach((t) => {
    if (pilih.size && !pilih.has(kecil(t.penyulang))) return;
    const kunci = kecil(t.penyulang) + '|' + kecil(t.section);
    if (!peta.has(kunci)) peta.set(kunci, { kunci, penyulang: String(t.penyulang ?? '').trim(), section: String(t.section ?? '').trim(), total: 0, volume: 0, baru: 0, onProgress: 0, selesai: 0, perJenis: new Map() });
    const g = peta.get(kunci), s = String(t.wo?.status || '');
    g.total += 1;
    g.volume += volumeTemuan(t);
    if (!s) g.baru += 1; else if (s === 'SELESAI') g.selesai += 1; else g.onProgress += 1;
    const jk = String(t.jenisTemuan ?? '');
    if (!g.perJenis.has(jk)) g.perJenis.set(jk, { jenis: jk, tier: t.tier || t.tierInspeksi || '', satuan: t.satuan || '', volume: 0, isi: [] });
    g.perJenis.get(jk).isi.push(t);
    g.perJenis.get(jk).volume += volumeTemuan(t);
  });
  const urut = (g) => { const i = urutan.indexOf(g.kunci); return i < 0 ? 1e9 : i; };
  return [...peta.values()].sort((a, b) => urut(a) - urut(b) || a.penyulang.localeCompare(b.penyulang, 'id', { numeric: true }) || a.section.localeCompare(b.section, 'id', { numeric: true }))
    .map(({ perJenis, ...g }) => ({ ...g, jenis: [...perJenis.values()].sort((a, b) => a.jenis.localeCompare(b.jenis, 'id', { numeric: true })) }));
}
