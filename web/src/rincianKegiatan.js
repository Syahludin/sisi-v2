/**
 * Rincian kegiatan di balik angka Workplan UP3 / Har (26 Nov 2026), logika murni. item = { id, kode, tanggal, tim, penyulang, section, jenis,
 * nomorTiang, koordinat, jumlah, satuan, foto: [{ slot, fotoId }] } dari getRincianKegiatan.
 */
const ORDE_SLOT = { SEBELUM: 0, PEKERJAAN: 1, SESUDAH: 2 };
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** Kelompok item per tanggal (Map urut tanggal naik). */
export function itemsPerHari(items) {
  const m = new Map();
  [...(items || [])].sort((a, b) => (a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : 0)).forEach((x) => {
    if (!m.has(x.tanggal)) m.set(x.tanggal, []);
    m.get(x.tanggal).push(x);
  });
  return m;
}

/** Jumlah semua item (dibulatkan 2 desimal). */
export const jumlahItem = (items) => Math.round((items || []).reduce((a, x) => a + (Number(x.jumlah) || 0), 0) * 100) / 100;

const tglKet = (t) => { const [, m, d] = String(t).split('-'); return `${Number(d)} ${BULAN[Number(m) - 1] || ''}`; };

/** Daftar foto datar untuk penampil: urut item, lalu slot SEBELUM / PEKERJAAN / SESUDAH. ket = "3 Nov · Tim ROW 1 · Tiang T12". */
export function fotoDaftar(items) {
  const hasil = [];
  (items || []).forEach((x) => {
    const ket = [tglKet(x.tanggal), x.tim, x.nomorTiang && 'Tiang ' + x.nomorTiang].filter(Boolean).join(' · ');
    [...(x.foto || [])].sort((a, b) => (ORDE_SLOT[a.slot] ?? 9) - (ORDE_SLOT[b.slot] ?? 9)).forEach((f) => {
      hasil.push({ fotoId: f.fotoId, slot: f.slot, itemId: x.id, tanggal: x.tanggal, tim: x.tim || '', ket });
    });
  });
  return hasil;
}

/** Nama berkas aman untuk satu foto: 01_2026-11-03_Tim-ROW-1_SEBELUM.jpg (urutan 0-based dari daftar). */
export function namaBerkasFoto(f, i) {
  const tim = String(f.tim || 'tanpa-tim').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tanpa-tim';
  return `${String(i + 1).padStart(2, '0')}_${f.tanggal}_${tim}_${f.slot}.jpg`;
}

/**
 * Kriteria Har -> saringan getRincianKegiatan. ROW: jenis; Inspeksi: tidak ada rincian (null); selain itu Hartek lewat kolom GASPOL
 * (kunci kriteria Har sama dengan kolom GASPOL).
 */
export function kriteriaKeSaringan(kunci, grup) {
  if (grup === 'Inspeksi') return null;
  if (grup === 'ROW') return { sumber: 'ROW', jenis: { rowRabas: 'Rabas', rowSedang: 'Tebang Sedang', rowBesar: 'Tebang Besar' }[kunci] || '' };
  return { sumber: 'HARKONS', kolom: kunci };
}
