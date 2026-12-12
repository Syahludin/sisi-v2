import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { bentukPayloadVerifikasi, isianDariTiang } from '../src/tiang.js';

// 9 Des 2026 (Ketua): yang HARUS bisa diubah = NOMOR TIANG (format baru), termasuk pada tiang terverifikasi.
// NAMA / nomor ITB TIDAK boleh diganti (referensi data aset).
const TIANG = {
  tiangId: 'T1', nama: 'PLS0001.C0215.B0071', nomorTiang: 'PALAS.0001', revision: 3, statusVerifikasi: 'TERVERIFIKASI',
  lat: -3.01, lng: 106.5, sirkuit: [{ sirkuitId: 's1', penyulang: 'PALAS', sectionId: 's1', posisi: 'ATAS' }], foto: {}, peralatan: [],
};

test('nomor tiang bisa diubah dan ikut dikirim; nama / nomor ITB tidak pernah dikirim untuk tiang yang sudah ada', () => {
  const i = { ...isianDariTiang(TIANG), opId: 'w1', statusVerifikasi: 'TERVERIFIKASI' };
  const ubah = bentukPayloadVerifikasi({ ...i, nomorTiang: 'PALAS.0099' });
  assert.equal(ubah.nomorTiang, 'PALAS.0099', 'nomor baru dikirim');
  assert.equal(ubah.nama, undefined, 'nama / nomor ITB tidak ikut dikirim');
  // walaupun layar mengubah nilai nama (tidak seharusnya), payload tetap tidak membawanya
  assert.equal(bentukPayloadVerifikasi({ ...i, nama: 'NAMA-LAIN' }).nama, undefined);
});

test('layar detail: kolom nomor aktif, Nama / nomor ITB baca-saja untuk tiang yang sudah ada', () => {
  const detail = fs.readFileSync(path.join(import.meta.dirname, '..', 'src', 'pages', 'verifikasiTiang', 'DetailTiang.jsx'), 'utf8');
  assert.match(detail, /value=\{i\.nomorTiang\} onChange=\{\(e\) => ubah\('nomorTiang'/, 'nomor bisa diketik');
  assert.doesNotMatch(detail, /disabled=\{mati \|\| terkunciTiang\(t\)\}/, 'nomor tidak dikunci lagi untuk tiang terverifikasi');
  assert.match(detail, /Boleh diubah admin, termasuk tiang terverifikasi/, 'keterangan menjelaskan nomor boleh diubah');
  assert.match(detail, /label="Nama \/ nomor ITB" bantu="Referensi dari data aset, tidak diubah" lebar anak=\{<input className="k-input vt-kode" value=\{t\.nama \|\| ''\} disabled readOnly \/>\}/,
    'nama / nomor ITB kembali baca-saja');
});

test('server: kunci nomor sesudah terverifikasi dicabut, keunikan + jejak nomor lama tetap dijaga', () => {
  const php = fs.readFileSync(path.join(import.meta.dirname, '..', '..', 'hosting', 'sisi-api', 'tiang_aksi_tulis.php'), 'utf8');
  assert.doesNotMatch(php, /throw new TiangGalat\(409, 'NOMOR_TIANG_TERKUNCI'/, 'tidak menolak perubahan nomor lagi');
  assert.match(php, /throw new TiangGalat\(422, 'NOMOR_TIANG_SUDAH_ADA'/, 'nomor tetap harus unik');
  assert.match(php, /\$u\['nomor_lama'\] = \$nomorSekarang !== '' \? \$nomorSekarang/, 'nomor lama disimpan sebagai jejak');
  // nama hanya ditulis untuk tiang baru (tidak ada penulisan nama untuk tiang yang sudah ada)
  assert.doesNotMatch(php, /\$u\['nama'\] = \$namaBaru;/, 'nama tiang lama tidak ditulis');
});
