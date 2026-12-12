import assert from 'node:assert/strict';
import test from 'node:test';

import {
  angkaIsian, isianPekerjaan, isianTemuan, pakaiRincian, payloadUbahPekerjaan, payloadUbahTemuan, pilihanJenisTemuan,
  pilihanSection, rincianKirim, ringkasRincian,
} from '../src/ubahWo.js';

const T = {
  temuanId: 't-1', kodeTemuan: 'PEG-1-PNY.001-TJR.005', revision: 4, jenisTemuanId: 'j-1', jenisTemuan: 'Pohon dekat jaringan',
  objekInspeksi: 'Jaringan', tierInspeksi: 'Tier 2', penyulang: 'PNY.001', section: 'TJR', nomorTiang: 'TJR.005',
  tanggal: '2026-12-09', koordinat: '-2.5561, 105.7781', deskripsi: 'Dahan menyentuh konduktor', noGardu: '',
};

const P = {
  tlId: 'tl-1', revision: 7, tanggal: '2026-12-09', catatan: 'selesai', pekerjaan: 'Rabas / Pangkas', pekerjaanLainnya: '',
  jenisId: 'jenis-row-1', jumlah: 1, satuan: 'Gawang', diameter: 0, rincian: null,
};

const PH = {
  tlId: 'tl-2', revision: 3, tanggal: '2026-12-09', catatan: '', pekerjaan: 'Ganti isolator', jumlah: 2, satuan: 'buah', diameter: null,
  rincian: {
    pekerjaan: [{ id: 'p1', jenisId: 'jh1', nama: 'Ganti isolator', jumlah: 2, satuan: 'buah',
      material: [{ id: 'm1', materialId: 'mat-1', nama: 'Isolator pin 20 kV', jumlah: 2, satuan: 'buah', kepemilikan: 'PLN' }] }],
    material: [],
  },
};

test('isianTemuan & payloadUbahTemuan: hanya isian yang berubah yang dikirim', () => {
  const awal = isianTemuan(T);
  assert.deepEqual(payloadUbahTemuan(T, awal), { temuanId: 't-1', revision: 4 });
  const p = payloadUbahTemuan(T, { ...awal, nomorTiang: 'TJR.009', deskripsi: 'Dahan dipangkas' });
  assert.deepEqual(p, { temuanId: 't-1', revision: 4, nomorTiang: 'TJR.009', deskripsi: 'Dahan dipangkas' });
  assert.ok(!('penyulang' in p), 'penyulang tidak ikut bila tidak berubah');
  const kosong = payloadUbahTemuan(T, { ...awal, deskripsi: '' });
  assert.ok(!('deskripsi' in kosong), 'deskripsi tidak boleh dikirim kosong');
});

test('isianTemuan: koordinat / tanggal kosong tetap aman, revision dipakai dari server', () => {
  const t = { ...T, koordinat: '', tanggal: '', revision: 9 };
  assert.equal(isianTemuan(t).koordinat, '');
  assert.equal(payloadUbahTemuan(t, isianTemuan(t)).revision, 9);
});

test('payloadUbahPekerjaan ROW: angka jadi number, kosong -> 0, catatan/tanggal ikut', () => {
  const awal = isianPekerjaan(P);
  assert.deepEqual(payloadUbahPekerjaan(P, awal), { tlId: 'tl-1', revision: 7 });
  const p = payloadUbahPekerjaan(P, { ...awal, jumlah: '3', diameter: '18', catatan: 'dipangkas 3 gawang' });
  assert.deepEqual(p, { tlId: 'tl-1', revision: 7, catatan: 'dipangkas 3 gawang', jumlah: 3, diameter: 18 });
  assert.equal(payloadUbahPekerjaan(P, { ...awal, diameter: '' }).diameter, 0);
});

test('payloadUbahPekerjaan rincian: baris kosong dibuang, angka dirapikan, JSON dikirim sebagai teks', () => {
  const awal = isianPekerjaan(PH);
  assert.equal(pakaiRincian(PH), true);
  assert.deepEqual(payloadUbahPekerjaan(PH, awal), { tlId: 'tl-2', revision: 3 });
  const ubah = {
    ...awal,
    rincian: [{ ...awal.rincian[0], jumlah: '3', material: [{ ...awal.rincian[0].material[0], jumlah: '3' }, { nama: '' }] }],
  };
  const p = payloadUbahPekerjaan(PH, ubah);
  const r = JSON.parse(p.rincian);
  assert.deepEqual([r[0].jumlah, r[0].material.length, r[0].material[0].jumlah, r[0].material[0].kepemilikan], [3, 1, 3, 'PLN']);
});

test('rincianKirim: kepemilikan huruf besar, jumlah tidak valid = 0, id dipakai ulang bila ada', () => {
  const r = rincianKirim([{ id: 'p1', nama: 'Ganti jumper', jumlah: 'abc', material: [{ nama: 'Kawat', jumlah: '2,5', kepemilikan: 'pelanggan' }] }]);
  assert.deepEqual(r[0].id, 'p1');
  assert.equal(r[0].jumlah, 0);
  assert.deepEqual([r[0].material[0].jumlah, r[0].material[0].kepemilikan], [2.5, 'PELANGGAN']);
});

test('angkaIsian: koma desimal diterima, teks kosong = null', () => {
  assert.equal(angkaIsian('18,5'), 18.5);
  assert.equal(angkaIsian(''), null);
  assert.equal(angkaIsian('abc'), null);
});

test('pilihan jenis temuan & section dari data yang dimuat', () => {
  const daftar = [
    { jenisTemuanId: 'j-2', jenisTemuan: 'Isolator retak', penyulang: 'PNY.001', section: 'TJR' },
    { jenisTemuanId: 'j-1', jenisTemuan: 'Pohon dekat jaringan', penyulang: 'PNY.001', section: 'KRA' },
    { jenisTemuanId: 'j-1', jenisTemuan: 'Pohon dekat jaringan', penyulang: 'PNY.002', section: 'PLS' },
  ];
  assert.deepEqual(pilihanJenisTemuan(daftar).map((x) => x.nama), ['Isolator retak', 'Pohon dekat jaringan']);
  assert.deepEqual(pilihanSection(daftar, 'PNY.001'), ['KRA', 'TJR']);
  assert.deepEqual(pilihanSection(daftar, 'PNY.009'), []);
});

test('ringkasRincian: pekerjaan + material ringkas', () => {
  assert.equal(ringkasRincian(PH), 'Ganti isolator 2 buah (Isolator pin 20 kV 2 buah PLN)');
  assert.equal(ringkasRincian(P), '');
});
