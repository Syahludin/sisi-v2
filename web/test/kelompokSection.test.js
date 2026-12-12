import assert from 'node:assert/strict';
import test from 'node:test';

import { kelompokSectionJenis, volumeTemuan } from '../src/kelompokSection.js';

const T = (id, penyulang, section, jenisTemuan, tier = 'Tier 1', satuan = '') => ({ temuanId: id, penyulang, section, jenisTemuan, tier, satuan });

test('kelompokSectionJenis: per section (urut seperti tabel), lalu per jenis; jumlah item tetap', () => {
  const items = [T('1', 'Bikang', 'S2', 'Pangkas'), T('2', 'Bikang', 'S1', 'Tiang Miring'), T('3', 'Bikang', 'S2', 'Isolator Tarik Flash'), T('4', 'Bikang', 'S2', 'Pangkas'), T('5', 'Bikang', 'S9', 'Rabas')];
  const g = kelompokSectionJenis(items, { urutan: ['bikang|s1', 'bikang|s2'] });
  assert.deepEqual(g.map((x) => x.section), ['S1', 'S2', 'S9'], 'urutan tabel dulu, yang tak dikenal di akhir');
  assert.deepEqual(g[1].jenis.map((j) => [j.jenis, j.isi.length]), [['Isolator Tarik Flash', 1], ['Pangkas', 2]]);
  assert.equal(g.reduce((a, x) => a + x.jenis.reduce((b, j) => b + j.isi.length, 0), 0), 5);
  assert.deepEqual(g.map((x) => x.total), [1, 3, 1]);
});

test('kelompokSectionJenis: section bernama sama di dua penyulang tidak tergabung; saringan penyulang tanpa beda huruf', () => {
  const items = [T('1', 'Bikang', 'S1', 'A'), T('2', 'Tungkal', 'S1', 'A'), T('3', 'TUNGKAL', 'S1', 'B')];
  assert.equal(kelompokSectionJenis(items, {}).length, 2);
  const g = kelompokSectionJenis(items, { saringPenyulang: ['tungkal'] });
  assert.deepEqual(g.map((x) => [x.penyulang, x.total]), [['Tungkal', 2]]);
});

test('kelompokSectionJenis: masukan kosong aman; baru dan status dihitung per grup', () => {
  assert.deepEqual(kelompokSectionJenis([], {}), []);
  const items = [{ ...T('1', 'A', 'S', 'J'), wo: { status: '' } }, { ...T('2', 'A', 'S', 'J'), wo: { status: 'SELESAI' } }, { ...T('3', 'A', 'S', 'J'), wo: { status: 'DIKERJAKAN' } }];
  const g = kelompokSectionJenis(items, {})[0];
  assert.deepEqual([g.baru, g.onProgress, g.selesai], [1, 1, 1]);
});

test('volume temuan = kolom jumlah (kosong / salah / < 1 = 1): total = baris, volume = angka sel rekap', () => {
  assert.deepEqual([undefined, '', 'x', 0, -2, 1, 3, '4', 2.9].map((jumlah) => volumeTemuan({ jumlah })), [1, 1, 1, 1, 1, 1, 3, 4, 2]);
  const items = [{ ...T('1', 'Bikang', 'S1', 'Isolator Pecah'), jumlah: 3 }, T('2', 'Bikang', 'S1', 'Isolator Pecah'), { ...T('3', 'Bikang', 'S1', 'Rabas'), jumlah: 2 }];
  const [s1] = kelompokSectionJenis(items);
  assert.deepEqual([s1.total, s1.volume], [3, 6]);
  assert.deepEqual(s1.jenis.map((j) => [j.jenis, j.isi.length, j.volume]), [['Isolator Pecah', 2, 4], ['Rabas', 1, 2]]);
});
