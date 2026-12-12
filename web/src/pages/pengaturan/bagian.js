/**
 * 11 Des 2026 (Ketua): menu kiri halaman Pengaturan, dikelompokkan. jenis: 'pilihan' = master Sheet (Jenis pekerjaan / temuan, MasterPilihan.jsx),
 * 'tiang' = master tiang di MySQL (MasterData.jsx, id = id master), 'cache' = bersihkan cache.
 */
export const BAGIAN_PENGATURAN = [
  {
    judul: 'Master data pilihan',
    isi: [
      { id: 'pekerjaan', label: 'Jenis pekerjaan', jenis: 'pilihan', baru: true },
      { id: 'temuan', label: 'Jenis temuan', jenis: 'pilihan', baru: true },
      { id: 'ukuran', label: 'Ukuran tiang', jenis: 'tiang' },
      { id: 'konstruksi', label: 'Konstruksi', jenis: 'tiang' },
      { id: 'jaringan', label: 'Section / penyulang', jenis: 'tiang' },
      { id: 'peralatan', label: 'Peralatan jaringan', jenis: 'tiang' },
    ],
  },
  {
    judul: 'Pemeliharaan',
    isi: [{ id: 'cache', label: 'Bersihkan cache data', jenis: 'cache' }],
  },
];

export function bagianDef(id) {
  const semua = BAGIAN_PENGATURAN.reduce((a, g) => a.concat(g.isi), []);
  return semua.find((b) => b.id === id) || semua[0];
}
