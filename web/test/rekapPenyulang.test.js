import assert from 'node:assert/strict';
import test from 'node:test';

import { KELOMPOK, kelompokJenis } from '../src/kelompokTemuan.js';
import { progres, rekapPerPenyulang } from '../src/rekapPenyulang.js';

const NAMA_JARINGAN = ['Isolator Tarik Flash', 'Isolator Tumpu Miring', 'Sarang Semut di Isolator', '1 Arrester Tidak Ada', 'Arrester Rusak', 'Travers Bengkok', 'Top Ties Lepas dari SUTM',
  'Joint Panas', 'Suhu LBS >40°', 'Kawat Rantas', 'Layang - Layang', 'SUTM Hampir Lepas', 'Andongan SUTM Kendur (Fasa R)', 'Pangkas', 'Rabas', 'Rabas / Tebang', 'Akar Merambat',
  'Sarang Burung di Jaringan', 'Skur GW Putus', 'Tiang Miring', 'Tiang Retak Mayor', 'Manset Tiang Pecah'];

test('kelompokJenis: Jaringan sesuai pengelompokan Master; Sarang Semut / Sarang Burung = Lainnya', () => {
  const k = (n) => kelompokJenis('Jaringan', n);
  assert.deepEqual(NAMA_JARINGAN.map(k), ['Isolator', 'Isolator', 'Lainnya', 'Arrester', 'Arrester', 'Travers & Top Ties', 'Travers & Top Ties',
    'Suhu & Joint', 'Suhu & Joint', 'Konduktor', 'Konduktor', 'Konduktor', 'Konduktor', 'ROW', 'ROW', 'ROW', 'ROW', 'Lainnya', 'Tiang & Skur', 'Tiang & Skur', 'Tiang & Skur', 'Tiang & Skur']);
  assert.equal(k('Jenis yang belum dikenal'), 'Lainnya');
});

test('kelompokJenis: Gardu 3 kelompok, tak dikenal = kelompok terakhir', () => {
  const k = (n) => kelompokJenis('Gardu', n);
  assert.deepEqual(['Arrester Jebol', 'Tidak Ada Grounding', 'Pintu Copot', 'Lantai Berlubang', 'Trafo Rembes', 'Busbar Korona', 'Apa saja'].map(k),
    ['Grounding & Arrester', 'Grounding & Arrester', 'Bangunan Gardu', 'Bangunan Gardu', 'Trafo & Busbar', 'Trafo & Busbar', 'Trafo & Busbar']);
  assert.deepEqual(KELOMPOK.Gardu.map((x) => x[0]), ['Grounding & Arrester', 'Bangunan Gardu', 'Trafo & Busbar']);
});

const B = (penyulang, section, urutan, jenisTemuan, jumlah, x = {}) => ({ objek: 'Jaringan', penyulang, section, urutan, jenisTemuan, tier: 'Tier 1', satuan: '', jumlah, selesai: 0, onProgress: 0, ...x });

test('rekapPerPenyulang: section urut nomor (2 sebelum 1 di masukan -> 1 lalu 2), tanpa nomor paling kanan, tidak tergabung antar penyulang', () => {
  const baris = [B('Bikang', 'S2', 2, 'Pangkas', 3), B('Bikang', 'S1', 1, 'Pangkas', 5), B('Bikang', 'Sx', 0, 'Pangkas', 1), B('Tungkal', 'S1', 1, 'Pangkas', 2)];
  const r = rekapPerPenyulang(baris, { objek: 'Jaringan' });
  assert.deepEqual(r.penyulang.map((p) => p.nama), ['Bikang', 'Tungkal']);
  assert.deepEqual(r.penyulang[0].section.map((s) => s.nama), ['S1', 'S2', 'Sx']);
  assert.deepEqual(r.penyulang[0].section.map((s) => s.nomor), [1, 2, 0]);
  assert.equal(r.penyulang[1].section[0].total, 2, 'S1 Tungkal terpisah dari S1 Bikang');
  assert.equal(r.total, 11);
});

test('rekapPerPenyulang: perKelompok, satuan (master dulu, lalu aturan nama), selesai / onProgress, jenis per section', () => {
  const baris = [B('Bikang', 'S1', 1, 'Pangkas', 3, { satuan: 'Gwg', selesai: 1, onProgress: 1 }), B('Bikang', 'S1', 1, 'Tiang Miring', 2),
    B('Bikang', 'S1', 1, 'Rabas / Tebang', 1), B('Bikang', 'S1', 1, 'Isolator Tarik Flash', 4, { satuan: 'Buah' })];
  const r = rekapPerPenyulang(baris, { objek: 'Jaringan' });
  const s = r.penyulang[0].section[0];
  assert.equal(s.perKelompok.ROW, 4);
  assert.equal(s.perKelompok['Tiang & Skur'], 2);
  assert.equal(s.perKelompok.Isolator, 4);
  assert.deepEqual([s.total, s.selesai, s.onProgress], [10, 1, 1]);
  const sat = Object.fromEntries(s.jenis.map((j) => [j.jenisTemuan, j.satuan]));
  assert.deepEqual(sat, { Pangkas: 'Gwg', 'Tiang Miring': 'Titik', 'Rabas / Tebang': 'Btg', 'Isolator Tarik Flash': 'Buah' });
  assert.equal(r.penyulang[0].selesai, 1);
  assert.deepEqual(r.kolom, KELOMPOK.Jaringan.map((x) => x[0]));
});

test('rekapPerPenyulang: filter objek, penyulang, jenis; hasil kosong = total 0 tanpa galat', () => {
  const baris = [B('Bikang', 'S1', 1, 'Pangkas', 3), B('Tungkal', 'S1', 1, 'Tiang Miring', 2), { ...B('Bikang', 'G1', 1, 'Trafo Rembes', 4), objek: 'Gardu' }];
  assert.equal(rekapPerPenyulang(baris, { objek: 'Jaringan' }).total, 5);
  assert.equal(rekapPerPenyulang(baris, { objek: 'Gardu' }).total, 4);
  assert.equal(rekapPerPenyulang(baris, { objek: 'Jaringan', penyulang: ['bikang'] }).total, 3);
  assert.equal(rekapPerPenyulang(baris, { objek: 'Jaringan', jenis: ['Tiang Miring'] }).total, 2);
  const kosong = rekapPerPenyulang(baris, { objek: 'Jaringan', jenis: ['Tidak ada'] });
  assert.deepEqual([kosong.total, kosong.penyulang.length, kosong.kolom.length > 0], [0, 0, true]);
  assert.equal(rekapPerPenyulang([], {}).total, 0);
});

test('progres: persen, belum, penuh; total 0 aman', () => {
  assert.deepEqual(progres(4, 2, 9), { persenSelesai: 44, persenOnProgress: 22, belum: 3, penuh: false });
  assert.deepEqual(progres(5, 0, 5), { persenSelesai: 100, persenOnProgress: 0, belum: 0, penuh: true });
  assert.deepEqual(progres(0, 0, 0), { persenSelesai: 0, persenOnProgress: 0, belum: 0, penuh: false });
});
