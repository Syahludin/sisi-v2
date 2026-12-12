import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { bacaPetaAset, daftarPenyulang, ringkasPetaAset, saringPetaAset, teksWaktu, WARNA_ASET } from '../src/pages/dataAset/petaAset.js';

const akar = path.join(import.meta.dirname, '..', 'src');
const baca = (f) => fs.readFileSync(path.join(akar, f), 'utf8');

const DATA = {
  titik: [
    { tiangId: 'A1', nama: 'PLS0001.C0215.B0069', nomorTiang: 'PLS0001.C0215.B0069', kode: 'B0071', lat: -2.9829, lng: 106.4531, penyulang: ['Bikang'], jenisTiang: 'Besi', verifikasiTerakhir: '2026-12-09 10:15' },
    { tiangId: 'A2', nama: 'PLS0001.C0215.B0072', nomorTiang: 'PLS0001.C0215.B0072', kode: 'B0071', lat: -2.9811, lng: 106.4552, penyulang: ['Bikang', 'Bikang'], jenisTiang: 'Besi', verifikasiTerakhir: '2026-12-09 10:40' },
    { tiangId: 'A3', nama: 'PLS0002.C0301.B0010', nomorTiang: '', kode: 'B0080', lat: -2.9755, lng: 106.4611, penyulang: ['Toboali'], jenisTiang: 'Beton', verifikasiTerakhir: '' },
    { tiangId: 'A4', nama: 'tanpa koordinat', lat: null, lng: null, penyulang: ['Bikang'] },
    { tiangId: 'A5', nama: 'nol', lat: 0, lng: 0, penyulang: [] },
  ],
  garis: [{ tiangId: 'A2', indukTiangId: 'A1', penyulang: 'Bikang' }, { tiangId: 'A2', indukTiangId: 'ZZ', penyulang: 'Bikang' }],
  tanpaKoordinat: 4,
};

test('9 Des 2026 (Ketua): Peta Aset hanya memuat titik yang berkoordinat sah + garis induk yang kedua ujungnya ada', () => {
  const p = bacaPetaAset(DATA);
  assert.equal(p.titik.length, 3);
  assert.deepEqual(p.titik[1].penyulang, ['Bikang'], 'penyulang ganda dibuang');
  assert.equal(p.titik[2].nomor, 'PLS0002.C0301.B0010', 'nomor kosong memakai nama');
  assert.equal(p.garis.length, 1, 'garis dengan induk di luar daftar dibuang');
  assert.equal(p.garis[0].a.id, 'A2');
  assert.equal(p.garis[0].b.id, 'A1');
  assert.equal(p.tanpaKoordinat, 4);
});

test('9 Des 2026: saringan penyulang + kata kunci bekerja pada nomor, nama, jalur, dan penyulang', () => {
  const p = bacaPetaAset(DATA);
  assert.equal(saringPetaAset(p.titik, { penyulang: 'Toboali' }).length, 1);
  assert.equal(saringPetaAset(p.titik, { cari: 'b0072' }).length, 1);
  assert.equal(saringPetaAset(p.titik, { cari: 'toboali' }).length, 1, 'kata kunci ikut mencocokkan penyulang');
  assert.equal(saringPetaAset(p.titik, { cari: 'B0071', penyulang: 'Toboali' }).length, 0);
});

test('9 Des 2026: ringkasan Peta Aset + warna hijau + waktu verifikasi', () => {
  const p = bacaPetaAset(DATA);
  const r = ringkasPetaAset(p.titik, p.tanpaKoordinat);
  assert.deepEqual(r, { titik: 3, penyulang: 2, tanpaKoordinat: 4, tanpaNomor: 0 });
  assert.equal(WARNA_ASET, '#16a34a');
  assert.equal(daftarPenyulang(p.titik).join('|'), 'Bikang|Toboali');
  assert.match(teksWaktu('2026-12-09T10:15:00'), /9 Des 2026/);
  assert.equal(teksWaktu(''), '');
  assert.equal(teksWaktu('bukan tanggal'), 'bukan tanggal');
});

test('9 Des 2026 (Ketua): tab "Peta Aset" terpasang di menu Data Aset dan memakai data tiang TERVERIFIKASI', () => {
  const das = baca('pages/DataAset.jsx');
  assert.match(das, /\['peta', 'Peta Aset'\]/, 'tab Peta Aset ada di daftar tab');
  assert.match(das, /const TabPetaAset = lazy\(\(\) => import\('\.\/dataAset\/TabPetaAset\.jsx'\)\)/, 'leaflet hanya dimuat saat tab dibuka');
  assert.match(das, /q\.tab === 'peta'/, 'alamat ?tab=peta dikenali');
  const tab = baca('pages/dataAset/TabPetaAset.jsx');
  assert.match(tab, /api\('getPetaTiang'/, 'memakai aksi getPetaTiang');
  assert.match(tab, /fillColor: WARNA_ASET/, 'titik aset hijau');
  const php = fs.readFileSync(path.join(akar, '..', '..', 'hosting', 'sisi-api', 'tiang_aksi_baca.php'), 'utf8');
  assert.match(php, /status_verifikasi = 'TERVERIFIKASI'/, 'server hanya mengirim tiang terverifikasi');
  assert.match(php, /'getPetaTiang' => \['menu' => \[SWITCHING_MENU, 'OPS_DATA_ASET'\]/, 'menu Data Aset diizinkan');
});
