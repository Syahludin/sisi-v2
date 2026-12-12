/**
 * 9 Des 2026 (Ketua): aturan murni untuk menu "Master data pilihan" di halaman Pengaturan.
 * Daftar master mengikuti daftar putih server (hosting/sisi-api/tiang_master.php); di sini hanya label,
 * normalisasi nama, pemeriksaan isian, dan pengurutan supaya bisa diuji Node tanpa JSX.
 */

export const MASTER = [
  {
    id: 'ukuran',
    label: 'Ukuran tiang',
    namaLabel: 'Nama ukuran',
    contoh: '12 Meter 200 daN',
    ekstra: [{ k: 'keterangan', label: 'Keterangan' }],
  },
  {
    id: 'konstruksi',
    label: 'Konstruksi',
    namaLabel: 'Nama konstruksi',
    contoh: 'Beton bertulang',
    ekstra: [
      { k: 'kode', label: 'Kode konstruksi', bantu: 'Kode singkat dari data ITB, boleh kosong (dibuat dari nama bila kosong).' },
      { k: 'keterangan', label: 'Keterangan' },
      { k: 'susunan', label: 'Susunan penghantar', bantu: 'Contoh: segitiga / horizontal / vertikal.' },
      { k: 'gmd_m', label: 'GMD (m)', bantu: 'Jarak rata-rata geometris antar-penghantar (m). Belum dipakai perhitungan — boleh kosong.' },
    ],
  },
  {
    id: 'jaringan',
    label: 'Section / penyulang',
    namaLabel: 'Penyulang',
    contoh: 'BIKANG',
    ekstra: [
      { k: 'section', label: 'Section' },
      { k: 'parent_section_id', label: 'Section induk' },
    ],
  },
  {
    id: 'peralatan',
    label: 'Peralatan jaringan',
    namaLabel: 'Nama peralatan',
    contoh: 'Arrester',
    ekstra: [
      { k: 'tingkat', label: 'Tingkat', pilihan: ['TIANG', 'PENYULANG', 'GARDU'] },
      { k: 'dipakai', label: 'Dipakai', pilihan: ['INSJAR', 'HARTEK', 'KEDUANYA'] },
      { k: 'keterangan', label: 'Keterangan' },
    ],
  },
];

export function masterDef(id) {
  return MASTER.find((m) => m.id === id) || MASTER[0];
}

/** Samakan dengan server: trim + rapatkan spasi ganda. */
export function normalNamaMaster(v) {
  return String(v == null ? '' : v).trim().replace(/\s+/g, ' ');
}

/** Dua nama dianggap sama tanpa beda huruf besar/kecil (server menolak yang dobel). */
export function namaDobel(baris, nama, kunciAbaikan = '') {
  const cari = normalNamaMaster(nama).toLowerCase();
  return (baris || []).some((b) => b.kunci !== kunciAbaikan && normalNamaMaster(b.nama).toLowerCase() === cari);
}

/** Galat isian form master: {nama?, urutan?} kosong bila sah. */
export function cekMaster(master, isian, baris) {
  const g = {};
  const nama = normalNamaMaster(isian.nama);
  if (!nama) g.nama = 'Nama wajib diisi.';
  else if (nama.length > 80) g.nama = 'Nama paling panjang 80 huruf.';
  else if (namaDobel(baris, nama, isian.kunci || '')) g.nama = 'Nama itu sudah ada di daftar. Pakai baris yang sudah ada atau beri nama pembeda.';
  if (isian.urut !== undefined && isian.urut !== null && isian.urut !== '' && !/^\d{1,4}$/.test(String(isian.urut))) g.urut = 'Urutan harus angka 0–9999.';
  const def = masterDef(master);
  (def.ekstra || []).forEach((e) => {
    if (e.pilihan && isian[e.k] && e.pilihan.indexOf(isian[e.k]) === -1) g[e.k] = e.label + ' tidak dikenal.';
  });
  return g;
}

/** Urutkan seperti server: urutan naik, lalu nama tanpa beda huruf besar/kecil. */
export function urutBaris(list) {
  return (list || []).slice().sort((a, b) => {
    const ua = Number(a.urutan) || 0;
    const ub = Number(b.urutan) || 0;
    if (ua !== ub) return ua - ub;
    return String(a.nama || '').toLowerCase().localeCompare(String(b.nama || '').toLowerCase(), 'id');
  });
}

/** Saring tampilan: cari pada nama + kolom tambahan; baris nonaktif disembunyikan bila tidak diminta. */
export function saringBaris(list, cari, tampilNonaktif) {
  const q = normalNamaMaster(cari).toLowerCase();
  return urutBaris(list).filter((b) => {
    if (!tampilNonaktif && !b.aktif) return false;
    if (!q) return true;
    return [b.nama, b.kunci].concat((masterDef(b.master).ekstra || []).map((e) => b[e.k]))
      .some((v) => String(v == null ? '' : v).toLowerCase().includes(q));
  });
}

/** Isian awal untuk baris baru: urutan = terakhir + 1, aktif = ya. */
export function isianKosong(list) {
  const maks = urutBaris(list).reduce((n, b) => Math.max(n, Number(b.urutan) || 0), 0);
  return { kunci: '', nama: '', urut: maks + 1, aktif: true };
}

/** Ringkasan kolom tambahan untuk satu baris tabel (satu kalimat pendek). */
export function ringkasEkstra(master, baris) {
  const def = masterDef(master);
  const bagian = (def.ekstra || []).map((e) => String(baris[e.k] == null ? '' : baris[e.k]).trim()).filter(Boolean);
  return bagian.length ? bagian.join(' · ') : '—';
}
