/**
 * 11 Des 2026 (Ketua): aturan murni master data pilihan JENIS PEKERJAAN dan JENIS TEMUAN di halaman Pengaturan.
 * Mengikuti server (backend/src/modules/02_Sistem/0207_Master_Pilihan.js): kolom menyesuaikan modul, ROW = diameter tidak tumpang
 * tindih antar baris aktif, YANDAL = bobot (kosong hanya "Lain - Lain"), HARTEK = satuan wajib. Server tetap memeriksa ulang.
 */
export const OBJEK_TEMUAN = ['Jaringan', 'Gardu'];
export const TIER_TEMUAN = ['Tier 1', 'Tier 2'];
export const SATUAN_TEMUAN = ['Bh', 'Btg', 'Titik', 'Tiang', 'Gwg', 'M'];

const KOLOM = {
  nama: { k: 'nama', label: 'Nama pekerjaan', contoh: 'Ganti isolator' },
  satuan: { k: 'satuan', label: 'Satuan', bantu: 'Contoh: Btg, Bh, M.' },
  diameterMin: { k: 'diameterMin', label: 'Diameter min (cm)', tipe: 'number', bantu: 'Batas bawah, termasuk.' },
  diameterMax: { k: 'diameterMax', label: 'Diameter maks (cm)', tipe: 'number', bantu: 'Batas atas, tidak termasuk. Harus lebih besar dari min.' },
  jenisPekerjaan: { k: 'jenisPekerjaan', label: 'Kelompok pekerjaan', bantu: 'Contoh: Perbaikan. Boleh kosong.' },
  kolomGaspol: { k: 'kolomGaspol', label: 'Kolom GASPOL', bantu: 'Kolom laporan GASPOL tempat jumlah masuk. Boleh kosong.' },
  bobot: { k: 'bobot', label: 'Bobot', tipe: 'number', bantu: 'Dipakai menghitung point P0. Kosongkan hanya untuk "Lain - Lain".' },
  urut: { k: 'urut', label: 'Urutan', tipe: 'number', bantu: 'Kosong = paling akhir.' },
};

export const MODUL_PEKERJAAN = [
  { id: 'ROW', label: 'ROW (rabas / tebang)', bantu: 'Diameter menentukan jenis otomatis di HP. Rentang tidak boleh tumpang tindih antar baris aktif.', kolom: ['nama', 'satuan', 'diameterMin', 'diameterMax', 'urut'] },
  { id: 'HARTEK', label: 'HARTEK (pemeliharaan)', bantu: 'Kolom GASPOL menentukan ke kolom mana jumlah pekerjaan masuk di laporan GASPOL.', kolom: ['nama', 'satuan', 'jenisPekerjaan', 'kolomGaspol', 'urut'] },
  { id: 'YANDAL', label: 'YANDAL (pengaduan)', bantu: 'Bobot dipakai menghitung point P0. Kosongkan bobot hanya untuk baris "Lain - Lain" (diisi admin saat approval).', kolom: ['nama', 'bobot', 'urut'] },
];

export function modulDef(id) { return MODUL_PEKERJAAN.find((m) => m.id === id) || MODUL_PEKERJAAN[0]; }
export function kolomPekerjaan(modul) { return modulDef(modul).kolom.map((k) => KOLOM[k]); }

/** Samakan dengan server: trim + rapatkan spasi ganda. */
export function rapat(v) { return String(v == null ? '' : v).trim().replace(/\s+/g, ' '); }
const sama = (a, b) => rapat(a).toLowerCase() === rapat(b).toLowerCase();
const lainLain = (nama) => /^lain-lain/.test(rapat(nama).toLowerCase().replace(/\s+/g, ''));
const angka = (v) => { const s = String(v == null ? '' : v).trim().replace(',', '.'); return s !== '' && /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN; };
const kosong = (v) => String(v == null ? '' : v).trim() === '';

function maksUrutan(list) { return (list || []).reduce((n, b) => Math.max(n, Number(b.urutan) || 0), 0); }

export function isianPekerjaanKosong(modul, baris) {
  return { kunci: '', modul, nama: '', satuan: '', diameterMin: '', diameterMax: '', jenisPekerjaan: '', kolomGaspol: '', bobot: '',
    urut: maksUrutan((baris || []).filter((b) => b.modul === modul)) + 1, aktif: true };
}

export function isianTemuanKosong(baris) {
  return { kunci: '', nama: '', objek: ['Jaringan'], tier: [], satuan: '', urut: maksUrutan(baris) + 1, aktif: true, uiwKode: '', uiwKategori: '', uiwTemuan: '' };
}

const teks = (v) => (v === null || v === undefined ? '' : String(v));

/** Baris dari server -> isian form. master = 'ROW' | 'HARTEK' | 'YANDAL' | 'temuan'. */
export function ubahKeIsian(master, b) {
  if (master === 'temuan') {
    return { kunci: b.kunci, nama: b.nama, objek: (b.objek || []).slice(), tier: (b.tier || []).slice(), satuan: teks(b.satuan), urut: teks(b.urutan), aktif: !!b.aktif,
      uiwKode: teks(b.uiwKode), uiwKategori: teks(b.uiwKategori), uiwTemuan: teks(b.uiwTemuan) };
  }
  return { kunci: b.kunci, modul: master, nama: b.nama, satuan: teks(b.satuan), diameterMin: teks(b.diameterMin), diameterMax: teks(b.diameterMax),
    jenisPekerjaan: teks(b.jenisPekerjaan), kolomGaspol: teks(b.kolomGaspol), bobot: teks(b.bobot), urut: teks(b.urutan), aktif: !!b.aktif };
}

function cekNamaUrut(g, isian, daftar) {
  const nama = rapat(isian.nama);
  if (!nama) g.nama = 'Nama wajib diisi.';
  else if (nama.length > 80) g.nama = 'Nama paling banyak 80 huruf.';
  else if ((daftar || []).some((b) => b.kunci !== (isian.kunci || '') && sama(b.nama, nama))) g.nama = 'Nama itu sudah ada di daftar. Pakai baris yang sudah ada atau beri nama pembeda.';
  if (!kosong(isian.urut) && !/^\d{1,4}$/.test(String(isian.urut).trim())) g.urut = 'Urutan harus angka 0 sampai 9999.';
}

export function cekPekerjaan(modul, isian, baris) {
  const g = {};
  const daftar = (baris || []).filter((b) => b.modul === modul);
  cekNamaUrut(g, isian, daftar);
  if (modul === 'ROW' || modul === 'HARTEK') { if (kosong(isian.satuan)) g.satuan = 'Satuan wajib diisi.'; }
  if (modul === 'ROW') {
    const a = angka(isian.diameterMin);
    const b = angka(isian.diameterMax);
    if (kosong(isian.diameterMin) || Number.isNaN(a)) g.diameterMin = 'Diameter min wajib diisi (angka).';
    if (kosong(isian.diameterMax) || Number.isNaN(b)) g.diameterMax = 'Diameter maks wajib diisi (angka).';
    if (!g.diameterMin && !g.diameterMax) {
      if (!(b > a)) g.diameterMax = 'Diameter maks harus lebih besar dari min.';
      else if (daftar.some((r) => r.aktif && r.kunci !== (isian.kunci || '') && a < Number(r.diameterMax) && b > Number(r.diameterMin))) {
        g.diameterMin = 'Rentang diameter tumpang tindih dengan jenis ROW aktif lain.';
      }
    }
  }
  if (modul === 'YANDAL') {
    if (kosong(isian.bobot)) { if (!lainLain(isian.nama)) g.bobot = 'Bobot wajib diisi (kosong hanya untuk "Lain - Lain").'; }
    else if (Number.isNaN(angka(isian.bobot))) g.bobot = 'Bobot harus angka.';
  }
  return g;
}

/** Muatan kirim ke server (hanya kolom milik modul itu, angka jadi angka). */
export function kirimPekerjaan(modul, isian) {
  const o = { jenis: 'pekerjaan', modul };
  if (isian.kunci) o.kunci = isian.kunci;
  o.nama = rapat(isian.nama);
  modulDef(modul).kolom.forEach((k) => {
    if (k === 'nama') return;
    const v = isian[k];
    if (k === 'urut') { if (!kosong(v)) o.urut = Number(v); return; }
    if (k === 'diameterMin' || k === 'diameterMax' || k === 'bobot') { if (!kosong(v)) o[k] = angka(v); return; }
    o[k] = rapat(v);
  });
  return o;
}

export function cekTemuan(isian, baris) {
  const g = {};
  cekNamaUrut(g, isian, baris);
  if (!(isian.objek || []).length) g.objek = 'Pilih minimal satu objek.';
  else if ((isian.objek || []).some((o) => OBJEK_TEMUAN.indexOf(o) === -1)) g.objek = 'Objek tidak dikenal.';
  if ((isian.tier || []).some((t) => TIER_TEMUAN.indexOf(t) === -1)) g.tier = 'Tier tidak dikenal.';
  if (kosong(isian.satuan)) g.satuan = 'Satuan wajib diisi.';
  return g;
}

export function kirimTemuan(isian) {
  const o = { jenis: 'temuan' };
  if (isian.kunci) o.kunci = isian.kunci;
  o.nama = rapat(isian.nama);
  o.objek = (isian.objek || []).join(',');
  o.tier = (isian.tier || []).join(',');
  o.satuan = rapat(isian.satuan);
  if (!kosong(isian.urut)) o.urut = Number(isian.urut);
  ['uiwKode', 'uiwKategori', 'uiwTemuan'].forEach((k) => { if (!kosong(isian[k])) o[k] = rapat(isian[k]); });
  return o;
}

/** Tampilan tabel: urutan naik lalu nama, cari pada nama + satuan, nonaktif disembunyikan bila tidak diminta. */
export function saringMaster(list, cari, tampilNonaktif) {
  const q = rapat(cari).toLowerCase();
  return (list || []).slice().sort((a, b) => {
    const ua = Number(a.urutan) || 1e9;
    const ub = Number(b.urutan) || 1e9;
    return ua !== ub ? ua - ub : String(a.nama || '').toLowerCase().localeCompare(String(b.nama || '').toLowerCase(), 'id');
  }).filter((b) => {
    if (!tampilNonaktif && !b.aktif) return false;
    return !q || [b.nama, b.satuan, b.jenisPekerjaan, b.kolomGaspol].some((v) => String(v == null ? '' : v).toLowerCase().includes(q));
  });
}
