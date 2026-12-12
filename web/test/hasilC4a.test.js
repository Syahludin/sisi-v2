import assert from 'node:assert/strict';
import test from 'node:test';

import { menuTampil } from '../src/katalog.js';
import { kelasUmur, labelBulan, persenAset, ringkasHasil, saringHasil, umurBulan, urutkanHasil } from '../src/hasilC4a.js';

const P = (nama, asetKm, c4aKm, timKm, akhir, t = { baru: 0, onProgress: 0, selesai: 0 }) => ({ nama, asetKm, c4aKm, timKm, tiang: 0, akhir, temuan: t, section: [] });

test('persenAset: (C4A + tim) / aset, dibulatkan, dibatasi 100, tanpa aset = null', () => {
  assert.equal(persenAset(10, 5, 40), 38);
  assert.equal(persenAset(30, 20, 40), 100, 'dibatasi 100');
  assert.equal(persenAset(0, 0, 40), 0);
  assert.equal(persenAset(5, 5, 0), null, 'tanpa aset: tidak ada persen');
});

test('labelBulan / umurBulan / kelasUmur: bulan saja, umur dalam bulan kalender, warna lencana', () => {
  assert.equal(labelBulan('2026-11-22'), 'Nov 2026');
  assert.equal(labelBulan(''), '–');
  assert.equal(umurBulan('2026-11-22', '2026-11-26'), 0);
  assert.equal(umurBulan('2026-10-31', '2026-11-01'), 1);
  assert.equal(umurBulan('2025-12-05', '2026-11-26'), 11);
  assert.equal(umurBulan('', '2026-11-26'), null);
  assert.deepEqual([0, 1, 2, 4, 5, 11].map(kelasUmur), ['baru', 'baru', 'sdg', 'sdg', 'tua', 'tua']);
  assert.equal(kelasUmur(null), 'belum');
});

test('saringHasil: penyulang terpilih (tanpa beda huruf), kosong = semua', () => {
  const r = { penyulang: [P('Bikang', 40, 1, 1, ''), P('Tungkal', 10, 1, 1, '')], orang: [], asetKm: 50 };
  assert.deepEqual(saringHasil(r, []).penyulang.map((p) => p.nama), ['Bikang', 'Tungkal']);
  assert.deepEqual(saringHasil(r, ['bikang']).penyulang.map((p) => p.nama), ['Bikang']);
  assert.equal(saringHasil(r, ['bikang']).asetKm, 40, 'aset mengikuti penyulang terpilih');
});

test('ringkasHasil: hasil kms dibatasi aset tiap penyulang (tak ada hitungan ganda), penyulang tanpa aset tidak ikut, total temuan dan progres', () => {
  const r = { penyulang: [P('A', 40, 10, 5, '2026-11-01', { baru: 1, onProgress: 2, selesai: 3 }), P('B', 10, 8, 7, '2026-10-01', { baru: 0, onProgress: 0, selesai: 1 }), P('Kota', 0, 9, 9, '2026-11-01')], orang: [] };
  const s = ringkasHasil(r);
  assert.deepEqual([s.asetKm, s.hasilKm, s.persen], [50, 25, 50], 'A 15 (tidak melebihi), B 15 dibatasi 10, Kota tanpa aset diabaikan');
  assert.deepEqual([s.temuan, s.baru, s.onProgress, s.selesai], [7, 1, 2, 4]);
  assert.deepEqual(ringkasHasil({ penyulang: [], orang: [] }), { asetKm: 0, hasilKm: 0, persen: null, temuan: 0, baru: 0, onProgress: 0, selesai: 0 });
});

test('urutkanHasil: persentase terinspeksi terbesar dulu; seri = hasil kms terbesar, lalu nama; tanpa aset paling bawah; tidak mengubah masukan', () => {
  const daftar = [P('Zeta', 10, 2, 0, ''), P('Alfa', 10, 2, 0, ''), P('Kota', 0, 9, 9, ''), P('Besar', 100, 60, 0, ''), P('Penuh', 5, 9, 9, ''), P('Kecil', 20, 5, 0, '')];
  const urut = urutkanHasil(daftar).map((p) => p.nama);
  assert.deepEqual(urut, ['Penuh', 'Besar', 'Kecil', 'Alfa', 'Zeta', 'Kota']);
  assert.equal(daftar[0].nama, 'Zeta', 'masukan tidak diubah');
});

test('katalog: menu OPS_C4A memakai halaman hasil-c4a', () => {
  assert.deepEqual(menuTampil({ menu: [{ kode: 'OPS_C4A', aksi: 'LIHAT' }] }).map((m) => m.halaman), ['hasil-c4a']);
});
