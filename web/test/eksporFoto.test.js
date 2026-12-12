import test from 'node:test';
import assert from 'node:assert/strict';

import { bentukPermintaan, cekPermintaan, daftarBagian, namaDariHeader, ringkasUkuran } from '../src/eksporFoto.js';
import { bacaInspeksi, bolehInspeksi, unduhInspeksi } from '../src/apiBaca.js';

test('ekspor foto: permintaan membuang kolom kosong dan merapikan spasi', () => {
  assert.deepEqual(bentukPermintaan({ jenis: 'wo', dari: '2026-11-01', sampai: '', penyulang: ' P1 ', tim: undefined, kode: '' }), { jenis: 'wo', dari: '2026-11-01', penyulang: 'P1' });
  assert.deepEqual(bentukPermintaan({ jenis: 'hartek' }), { jenis: 'hartek' });
});

test('ekspor foto: cek isian (jenis wajib dikenal, tanggal akhir tidak sebelum awal)', () => {
  assert.deepEqual(cekPermintaan({ jenis: 'wo', dari: '2026-11-01', sampai: '2026-11-30' }), {});
  assert.equal(cekPermintaan({ jenis: '' }).jenis, 'Pilih jenis foto.');
  assert.equal(cekPermintaan({ jenis: 'asing' }).jenis, 'Pilih jenis foto.');
  assert.equal(cekPermintaan({ jenis: 'wo', dari: '2026-11-30', sampai: '2026-11-01' }).sampai, 'Tanggal akhir tidak boleh sebelum tanggal awal.');
});

test('ekspor foto: ukuran, daftar bagian, nama berkas dari header', () => {
  assert.deepEqual([ringkasUkuran(0), ringkasUkuran(1023), ringkasUkuran(1536), ringkasUkuran(5 * 1024 * 1024), ringkasUkuran(1.5 * 1024 ** 3)], ['0 B', '1023 B', '1,5 KB', '5,0 MB', '1,5 GB']);
  assert.deepEqual([daftarBagian(0), daftarBagian(3), daftarBagian(undefined)], [[], [1, 2, 3], []]);
  assert.equal(namaDariHeader('attachment; filename="foto-wo-bagian-1-dari-2.zip"'), 'foto-wo-bagian-1-dari-2.zip');
  assert.equal(namaDariHeader(null, 'x.zip'), 'x.zip');
});

test('unduhInspeksi: POST inspeksi.php, hasil { blob, nama } dari header; galat JSON diteruskan dengan kodenya', async () => {
  assert.equal(bolehInspeksi('getDaftarFoto'), true);
  const blob = new Blob(['zip']);
  let diminta;
  const f = async (url, o) => { diminta = { url, o }; return { ok: true, status: 200, headers: { get: (k) => (k.toLowerCase() === 'content-disposition' ? 'attachment; filename="a.zip"' : null) }, blob: async () => blob }; };
  const r = await unduhInspeksi('/sisi-api', 'unduhFotoZip', { jenis: 'wo', bagian: 1 }, 'tkt', {}, f);
  assert.deepEqual([r.nama, r.blob === blob, diminta.url, diminta.o.headers['X-SiSi-Tiket']], ['a.zip', true, '/sisi-api/inspeksi.php', 'tkt']);
  assert.deepEqual(JSON.parse(diminta.o.body), { action: 'unduhFotoZip', data: { jenis: 'wo', bagian: 1 } });
  const galat = async () => ({ ok: false, status: 404, headers: { get: () => 'application/json' }, json: async () => ({ ok: false, kode: 'DATA_TIDAK_DITEMUKAN' }) });
  await assert.rejects(unduhInspeksi('/x', 'unduhFotoZip', {}, 'tkt', {}, galat), { kode: 'DATA_TIDAK_DITEMUKAN' });
  await assert.rejects(unduhInspeksi('/x', 'unduhFotoZip', {}, 'tkt', {}, async () => { throw new Error('putus'); }), { kode: 'JARINGAN' });
  assert.equal(typeof bacaInspeksi, 'function');
});
