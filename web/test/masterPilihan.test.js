import test from 'node:test';
import assert from 'node:assert';

import {
  MODUL_PEKERJAAN, OBJEK_TEMUAN, TIER_TEMUAN, SATUAN_TEMUAN, kolomPekerjaan, isianPekerjaanKosong, cekPekerjaan, kirimPekerjaan,
  isianTemuanKosong, cekTemuan, kirimTemuan, saringMaster, ubahKeIsian,
} from '../src/pages/pengaturan/masterPilihan.js';
import { BAGIAN_PENGATURAN, bagianDef } from '../src/pages/pengaturan/bagian.js';

const ROW = [
  { kunci: 'r1', modul: 'ROW', nama: 'Rabas', diameterMin: 0, diameterMax: 25, urutan: 1, aktif: true },
  { kunci: 'r2', modul: 'ROW', nama: 'Tebang Sedang', diameterMin: 25, diameterMax: 50, urutan: 2, aktif: true },
  { kunci: 'r3', modul: 'ROW', nama: 'Lama', diameterMin: 100, diameterMax: 200, urutan: 3, aktif: false },
];

test('11 Des 2026: tiga modul pekerjaan, kolom menyesuaikan modul', () => {
  assert.deepEqual(MODUL_PEKERJAAN.map((m) => m.id), ['ROW', 'HARTEK', 'YANDAL']);
  assert.deepEqual(kolomPekerjaan('ROW').map((k) => k.k), ['nama', 'satuan', 'diameterMin', 'diameterMax', 'urut']);
  assert.deepEqual(kolomPekerjaan('HARTEK').map((k) => k.k), ['nama', 'satuan', 'jenisPekerjaan', 'kolomGaspol', 'urut']);
  assert.deepEqual(kolomPekerjaan('YANDAL').map((k) => k.k), ['nama', 'bobot', 'urut']);
});

test('isian awal: urutan = terakhir + 1 dalam modul itu, aktif', () => {
  const x = isianPekerjaanKosong('ROW', ROW.concat([{ kunci: 'h1', modul: 'HARTEK', urutan: 9, nama: 'X' }]));
  assert.equal(x.urut, 4);
  assert.equal(x.kunci, '');
  assert.equal(isianPekerjaanKosong('HARTEK', []).urut, 1);
});

test('ROW: diameter wajib, maks > min, tidak tumpang tindih dengan baris aktif lain; baris nonaktif diabaikan; ubah baris sendiri boleh', () => {
  const dasar = { nama: 'Tebang Besar', satuan: 'Btg', diameterMin: '50', diameterMax: '200' };
  assert.deepEqual(cekPekerjaan('ROW', dasar, ROW), {});
  assert.match(cekPekerjaan('ROW', { ...dasar, diameterMin: '', diameterMax: '' }, ROW).diameterMin, /wajib/);
  assert.match(cekPekerjaan('ROW', { ...dasar, diameterMin: '60', diameterMax: '50' }, ROW).diameterMax, /lebih besar/);
  assert.match(cekPekerjaan('ROW', { ...dasar, diameterMin: '10', diameterMax: '30' }, ROW).diameterMin, /tumpang/i);
  assert.deepEqual(cekPekerjaan('ROW', { ...dasar, nama: 'Baru', diameterMin: '100', diameterMax: '150' }, ROW), {}, 'baris nonaktif tidak dihitung');
  assert.deepEqual(cekPekerjaan('ROW', { ...dasar, kunci: 'r2', nama: 'Tebang Sedang', diameterMin: '25', diameterMax: '60' }, ROW.filter((b) => b.kunci !== 'r3')).diameterMin, undefined);
  assert.match(cekPekerjaan('ROW', { ...dasar, satuan: '' }, ROW).satuan, /wajib/);
});

test('nama: wajib, 80 huruf, dobel tanpa beda besar-kecil hanya dalam modul yang sama', () => {
  const d = { nama: '  rabas  ', satuan: 'Btg', diameterMin: '300', diameterMax: '400' };
  assert.match(cekPekerjaan('ROW', d, ROW).nama, /sudah ada/);
  assert.deepEqual(cekPekerjaan('HARTEK', { nama: 'rabas', satuan: 'Btg' }, ROW), {}, 'modul lain boleh sama');
  assert.match(cekPekerjaan('ROW', { ...d, nama: '' }, ROW).nama, /wajib/);
  assert.match(cekPekerjaan('ROW', { ...d, nama: 'x'.repeat(81) }, ROW).nama, /80/);
});

test('YANDAL: bobot wajib kecuali Lain - Lain; HARTEK: satuan wajib, kelompok + kolom GASPOL boleh kosong', () => {
  assert.match(cekPekerjaan('YANDAL', { nama: 'Ganti Fuse', bobot: '' }, []).bobot, /wajib/);
  assert.deepEqual(cekPekerjaan('YANDAL', { nama: 'Ganti Fuse', bobot: '2.5' }, []), {});
  assert.deepEqual(cekPekerjaan('YANDAL', { nama: 'Lain  -  Lain 2', bobot: '' }, []), {});
  assert.ok(cekPekerjaan('YANDAL', { nama: 'X', bobot: 'abc' }, []).bobot);
  assert.match(cekPekerjaan('HARTEK', { nama: 'Pasang', satuan: '' }, []).satuan, /wajib/);
  assert.deepEqual(cekPekerjaan('HARTEK', { nama: 'Pasang', satuan: 'Bh', jenisPekerjaan: '', kolomGaspol: '' }, []), {});
  assert.ok(cekPekerjaan('ROW', { nama: 'A', satuan: 'Btg', diameterMin: '1', diameterMax: '2', urut: 'abc' }, []).urut);
});

test('kirimPekerjaan: hanya kolom modul itu, angka jadi angka, nama dirapatkan, kunci ikut bila ubah', () => {
  assert.deepEqual(kirimPekerjaan('ROW', { kunci: '', nama: ' Tebang   Besar ', satuan: 'Btg', diameterMin: '50', diameterMax: '200', urut: '3', bobot: '9' }),
    { jenis: 'pekerjaan', modul: 'ROW', nama: 'Tebang Besar', satuan: 'Btg', diameterMin: 50, diameterMax: 200, urut: 3 });
  assert.deepEqual(kirimPekerjaan('YANDAL', { kunci: 'y1', nama: 'Ganti Fuse', bobot: '2', urut: '' }),
    { jenis: 'pekerjaan', modul: 'YANDAL', kunci: 'y1', nama: 'Ganti Fuse', bobot: 2 });
  assert.deepEqual(kirimPekerjaan('HARTEK', { kunci: '', nama: 'Pasang', satuan: 'Bh', jenisPekerjaan: 'Perbaikan', kolomGaspol: '' }),
    { jenis: 'pekerjaan', modul: 'HARTEK', nama: 'Pasang', satuan: 'Bh', jenisPekerjaan: 'Perbaikan', kolomGaspol: '' });
});

test('temuan: objek + satuan wajib, objek / tier hanya yang dikenal, nama dobel, kirim sebagai teks koma', () => {
  assert.deepEqual(OBJEK_TEMUAN, ['Jaringan', 'Gardu']);
  assert.deepEqual(TIER_TEMUAN, ['Tier 1', 'Tier 2']);
  assert.ok(SATUAN_TEMUAN.includes('Titik') && SATUAN_TEMUAN.includes('Btg'));
  const baris = [{ kunci: 'jt-1', nama: 'Isolator pecah', urutan: 1, aktif: true }];
  const d = { nama: 'Tiang miring', objek: ['Jaringan'], tier: [], satuan: 'Tiang' };
  assert.deepEqual(cekTemuan(d, baris), {});
  assert.match(cekTemuan({ ...d, nama: 'ISOLATOR  pecah' }, baris).nama, /sudah ada/);
  assert.deepEqual(cekTemuan({ ...d, nama: 'ISOLATOR pecah', kunci: 'jt-1' }, baris), {}, 'baris sendiri bukan dobel');
  assert.match(cekTemuan({ ...d, objek: [] }, baris).objek, /minimal/);
  assert.match(cekTemuan({ ...d, satuan: '' }, baris).satuan, /wajib/);
  assert.ok(cekTemuan({ ...d, tier: ['Tier 9'] }, baris).tier);
  assert.deepEqual(kirimTemuan({ ...d, objek: ['Jaringan', 'Gardu'], tier: ['Tier 1', 'Tier 2'], urut: '' }),
    { jenis: 'temuan', nama: 'Tiang miring', objek: 'Jaringan,Gardu', tier: 'Tier 1,Tier 2', satuan: 'Tiang' });
  assert.equal(isianTemuanKosong([{ urutan: 7 }]).urut, 8);
  assert.deepEqual(isianTemuanKosong([]).objek, ['Jaringan']);
});

test('ubahKeIsian: baris server jadi isian form (angka jadi teks), saringMaster: cari + nonaktif + urut', () => {
  const i = ubahKeIsian('ROW', ROW[1]);
  assert.deepEqual([i.kunci, i.nama, i.diameterMin, i.diameterMax, i.urut], ['r2', 'Tebang Sedang', '25', '50', '2']);
  const t = ubahKeIsian('temuan', { kunci: 'jt-1', nama: 'A', objek: ['Jaringan'], tier: ['Tier 1'], satuan: 'Bh', urutan: 1, aktif: true });
  assert.deepEqual(t.objek, ['Jaringan']);
  assert.deepEqual(saringMaster(ROW, '', false).map((b) => b.kunci), ['r1', 'r2']);
  assert.deepEqual(saringMaster(ROW, '', true).map((b) => b.kunci), ['r1', 'r2', 'r3']);
  assert.deepEqual(saringMaster(ROW, 'tebang', true).map((b) => b.kunci), ['r2']);
});

test('menu Pengaturan: dua kelompok, dua master baru di atas, id tidak ganda, id asing jatuh ke bagian pertama', () => {
  assert.deepEqual(BAGIAN_PENGATURAN.map((g) => g.judul), ['Master data pilihan', 'Pemeliharaan']);
  const id = BAGIAN_PENGATURAN.flatMap((g) => g.isi.map((b) => b.id));
  assert.equal(new Set(id).size, id.length);
  assert.deepEqual(id.slice(0, 2), ['pekerjaan', 'temuan']);
  assert.deepEqual(id.slice(2, 6), ['ukuran', 'konstruksi', 'jaringan', 'peralatan']);
  assert.equal(bagianDef('cache').jenis, 'cache');
  assert.equal(bagianDef('xxx').id, 'pekerjaan');
});
