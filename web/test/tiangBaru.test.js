import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { bentukPayloadVerifikasi, cekIsianTiang, isianTiangBaru } from '../src/tiang.js';

const akar = path.join(import.meta.dirname, '..', 'src', 'pages');
const baca = (f) => fs.readFileSync(path.join(akar, f), 'utf8');

test('9 Des 2026 (Ketua): isian tiang baru = tanpa id, satu kartu penyulang, nama & nomor kosong', () => {
  const i = isianTiangBaru('B0071');
  assert.equal(i.baru, true);
  assert.equal(i.kode, 'B0071');
  assert.equal(i.tiang.tiangId, '');
  assert.equal(i.tiang.nama, '');
  assert.equal(i.nomorTiang, '');
  assert.equal(i.sirkuit.length, 1);
  assert.equal(i.statusVerifikasi, 'PERLU_PERBAIKAN');
});

test('9 Des 2026: payload tiang baru membawa nama + kode, tanpa tiangId/revision', () => {
  const i = { ...isianTiangBaru('B0071'), statusVerifikasi: 'PERLU_PERBAIKAN', nomorTiang: 'PLS0001.C0215.B0071A', koordinat: '-2.98, 106.45' };
  i.tiang = { ...i.tiang, nama: 'PLS0001.C0215.B0071A' };
  const p = bentukPayloadVerifikasi(i);
  assert.equal(p.nama, 'PLS0001.C0215.B0071A');
  assert.equal(p.kode, 'B0071');
  assert.equal(p.tiangId, undefined, 'tiang baru tidak mengirim tiangId');
  assert.equal(p.revision, undefined);
  assert.equal(p.statusVerifikasi, 'PERLU_PERBAIKAN');
});

test('9 Des 2026: cek isian mewajibkan nama & penyulang; nomor boleh kosong (server membuatnya dari penyulang)', () => {
  const kosong = cekIsianTiang(isianTiangBaru('B0071'));
  assert.match(kosong.nama, /wajib/);
  assert.match(kosong.sirkuit0, /penyulang/, 'penyulang wajib dipilih (server menolak sirkuit kosong)');
  assert.equal(kosong.nomorTiang, undefined, 'nomor kosong bukan galat: dibuat server');
  const isi = { ...isianTiangBaru('B0071'), nomorTiang: 'BIKANG.0071', koordinat: '-2.98, 106.45', statusVerifikasi: 'PERLU_PERBAIKAN' };
  isi.tiang = { ...isi.tiang, nama: 'X' };
  assert.equal(cekIsianTiang(isi).nama, undefined);
  assert.equal(cekIsianTiang(isi).nomorTiang, undefined, 'nomor pola baru sah');
  const salah = { ...isi, nomorTiang: 'BIKANG.0071-X.0021' };
  assert.match(cekIsianTiang(salah).nomorTiang, /pola/, 'nomor berpola salah tetap ditolak');
  assert.equal(cekIsianTiang({ ...isi, nomorTiang: 'PLS0001.C0215.B0071A' }).nomorTiang, undefined, 'pola lama masih diterima');
});

test('9 Des 2026: tombol Tambah tiang di atas tabel jalur, form baru, hasil otomatis', () => {
  const daftar = baca('VerifikasiTiang.jsx');
  assert.match(daftar, /const tambahTiang = useCallback\(\(kode\) => \{/, 'ada pembuka form tiang baru');
  assert.match(daftar, /bolehTambah=\{aksi === 'UBAH'\}/, 'hanya admin berhak ubah');
  assert.match(daftar, /<Ikon nama="tambah" ukuran=\{15\} \/>Tambah tiang/, 'tombol di kepala rincian jalur');
  assert.match(daftar, /baru=\{!!dibuka\.baru\}/, 'detail menerima mode baru');
  const detail = baca('verifikasiTiang/DetailTiang.jsx');
  assert.match(detail, /isianTiangBaru\(kode \|\| t\.kode \|\| ''\)/, 'isian awal kosong');
  assert.match(detail, /const hasilBaru = fotoLengkap \? \{ kode: 'TERVERIFIKASI'/, 'hasil otomatis menurut kelengkapan foto');
  assert.match(detail, /Simpan tiang baru/, 'label tombol simpan khusus tiang baru');
  assert.match(detail, /label="Nama \/ nomor ITB \*"/, 'nama tiang baru bisa diisi');
});
