import assert from 'node:assert/strict';
import test from 'node:test';

import { jaringanDariJawaban, opsiPenyulang, opsiSection, sertakanNilai, susunJaringan } from '../src/jaringanPilihan.js';

const ISI = [
  { id: 's3', penyulang: 'PAYUNG', section: 'PLS', urutan: 10, aktif: true },
  { id: 's1', penyulang: 'TOBOALI 1', section: 'TJR', urutan: 40, aktif: true },
  { id: 's2', penyulang: 'TOBOALI 1', section: 'KRA', urutan: 20, aktif: true },
  { id: 's4', penyulang: 'TOBOALI 1', section: 'LAMA', urutan: 5, aktif: false },
  { id: 's5', penyulang: 'AIR BARA', section: 'ABA', urutan: 60, aktif: true },
];

test('susunJaringan: urutan kecil ke besar, baris nonaktif & kosong dilewati', () => {
  const j = susunJaringan(ISI);
  assert.deepEqual(j.section.map((r) => r.section), ['PLS', 'KRA', 'TJR', 'ABA']);
  assert.deepEqual(j.penyulang, ['PAYUNG', 'TOBOALI 1', 'AIR BARA'], 'penyulang urut urutan terkecil anggotanya');
});

test('opsiPenyulang & opsiSection: ikut urutan db_Jaringan, bukan abjad', () => {
  const j = susunJaringan(ISI);
  assert.deepEqual(opsiPenyulang(j).map((o) => o.nilai), ['PAYUNG', 'TOBOALI 1', 'AIR BARA']);
  assert.deepEqual(opsiSection(j, 'TOBOALI 1').map((o) => o.nilai), ['KRA', 'TJR']);
  assert.deepEqual(opsiSection(j, 'PAYUNG').map((o) => o.nilai), ['PLS']);
  assert.deepEqual(opsiSection(j, 'TIDAK ADA'), []);
});

test('urutan sama / kosong: diurutkan abjad', () => {
  const j = susunJaringan([
    { id: 'a', penyulang: 'P', section: 'B', urutan: 0 },
    { id: 'b', penyulang: 'P', section: 'A', urutan: 0 },
  ]);
  assert.deepEqual(j.section.map((r) => r.section), ['A', 'B']);
});

test('jaringanDariJawaban: amplop api() getMaster { data: { modul: { jaringan: { isi } } } }', () => {
  const j = jaringanDariJawaban({ ok: true, data: { modul: { jaringan: { berubah: true, isi: ISI } } } });
  assert.equal(j.section.length, 4);
  assert.deepEqual(jaringanDariJawaban(null).penyulang, []);
});

test('sertakanNilai: nilai lama yang tidak ada di master tetap bisa dipilih', () => {
  const opsi = opsiPenyulang(susunJaringan(ISI));
  assert.equal(sertakanNilai(opsi, 'PAYUNG').length, 3);
  const tambah = sertakanNilai(opsi, 'PENYULANG LAMA');
  assert.deepEqual([tambah.length, tambah[0].nilai, tambah[0].label], [4, 'PENYULANG LAMA', 'PENYULANG LAMA (tidak ada di db_Jaringan)']);
});
