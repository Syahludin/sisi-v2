import assert from 'node:assert/strict';
import test from 'node:test';

import { daftarDariJawaban, dalamKotak, labelSaklarSwitching, lokasiSwitching, ringkasJenisSwitching, saringSwitchingPenyulang, titikPetaSwitching } from '../src/switchingPeta.js';

const S = [
  { switchingId: 'SWC-0001', jenis: 'PMT', nama: 'PMT Palas', penyulang: 'PALAS', section: 'Palas Hulu', lat: -2.55, lng: 105.77, statusVerifikasi: 'TERVERIFIKASI', aktif: true },
  { switchingId: 'SWC-0002', jenis: 'ACR', nama: 'ACR Palas', penyulang: 'PALAS', section: 'Palas Hilir', lat: -2.56, lng: 105.78, aktif: true },
  { switchingId: 'SWC-0003', jenis: 'FCO', nama: 'FCO Tanpa Titik', penyulang: 'PALAS', lat: null, lng: null, aktif: true },
  { switchingId: 'SWC-0004', jenis: 'LBS', nama: 'LBS Nonaktif', penyulang: 'PALAS', lat: -2.5, lng: 105.7, aktif: false },
  { switchingId: 'SWC-0005', jenis: 'DS', nama: 'DS Nol', penyulang: 'PALAS', lat: 0, lng: 0, aktif: true },
];

test('titikPetaSwitching: hanya yang berkoordinat + aktif, warna & kode dari jenis', () => {
  const t = titikPetaSwitching(S);
  assert.deepEqual(t.map((x) => x.switchingId), ['SWC-0001', 'SWC-0002']);
  assert.deepEqual([t[0].kode, t[0].warna, t[1].kode], ['PMT', '#7c3aed', 'ACR']);
  assert.deepEqual([t[0].lat, t[0].lng], [-2.55, 105.77]);
  assert.equal(t[0].statusVerifikasi, 'TERVERIFIKASI');
  assert.deepEqual(titikPetaSwitching(null), []);
});

test('ringkasJenisSwitching: jumlah per jenis, urut kode, warna ikut jenis', () => {
  const r = ringkasJenisSwitching(titikPetaSwitching([...S, { ...S[0], switchingId: 'SWC-0009', lat: -2.6, lng: 105.8 }]));
  assert.deepEqual(r.map((x) => [x.kode, x.jumlah]), [['ACR', 1], ['PMT', 2]]);
  assert.equal(r[1].warna, '#7c3aed');
  assert.equal(r[0].nama, 'Recloser (ACR)');
});

test('lokasiSwitching & labelSaklarSwitching', () => {
  assert.equal(lokasiSwitching({ penyulang: 'PALAS', section: 'Palas Hulu' }), 'Penyulang PALAS · Section Palas Hulu');
  assert.equal(lokasiSwitching({ penyulang: 'PALAS' }), 'Penyulang PALAS');
  assert.equal(lokasiSwitching({}), '-');
  assert.equal(labelSaklarSwitching(24), 'Switching 24');
  assert.equal(labelSaklarSwitching(0), 'Switching');
});

test('dalamKotak: titik di dalam / luar kotak layar', () => {
  const kotak = { latMin: -2.6, latMax: -2.5, lngMin: 105.7, lngMax: 105.8 };
  assert.equal(dalamKotak({ lat: -2.55, lng: 105.77 }, kotak), true);
  assert.equal(dalamKotak({ lat: -2.4, lng: 105.77 }, kotak), false);
  assert.equal(dalamKotak(null, kotak), false);
});

test('daftarDariJawaban: amplop api() { data: { switching } } dibaca benar (bug 9 Des: saklar nyala tapi kosong)', () => {
  assert.deepEqual(daftarDariJawaban({ ok: true, data: { switching: S } }), S);
  assert.deepEqual(daftarDariJawaban({ ok: true, data: {} }), []);
  assert.deepEqual(daftarDariJawaban(null), []);
  assert.deepEqual(daftarDariJawaban({ switching: S }), S, 'bentuk data mentah tetap diterima');
});

test('saringSwitchingPenyulang: ikut filter penyulang (banyak pilihan), kosong = semua', () => {
  const t = titikPetaSwitching(S);
  assert.equal(saringSwitchingPenyulang(t, []).length, 2, 'tanpa filter = semua');
  assert.deepEqual(saringSwitchingPenyulang(t, ['PALAS']).map((x) => x.switchingId), ['SWC-0001', 'SWC-0002']);
  assert.deepEqual(saringSwitchingPenyulang(t, ['palas', 'lain']).length, 2, 'nama penyulang tak beda huruf besar/kecil');
  assert.deepEqual(saringSwitchingPenyulang(t, ['PAYUNG']), []);
  assert.deepEqual(saringSwitchingPenyulang(null, ['PALAS']), []);
});
