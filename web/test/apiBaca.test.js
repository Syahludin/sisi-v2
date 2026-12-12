import assert from 'node:assert/strict';
import test from 'node:test';

import { bacaInspeksi, bolehInspeksi, bolehWoTulis, bolehWoBaca, inspeksiDiHostinger, bacaMysql, bacaTiang, bolehBacaMysql, bolehBacaTiang, kanon, lupakanTiket, simpanTiket, tiangDiHostinger, tiketBaca, urlBaca, bolehTulisTiang } from '../src/apiBaca.js';
import { bacaConfig } from '../src/config.js';

const res = (status, isi) => ({ ok: status === 200, status, json: async () => isi });

test('config: apiBacaUrl hanya https / path domain sama, garis miring akhir dibuang', () => {
  const c = (apiBacaUrl) => bacaConfig({ SISI_CONFIG: { apiUrl: '', apiBacaUrl } }).apiBacaUrl;
  assert.equal(c('/sisi-api-staging/'), '/sisi-api-staging');
  assert.equal(c('https://sisi-ulp-toboali.com/sisi-api'), 'https://sisi-ulp-toboali.com/sisi-api');
  assert.equal(c('http://contoh.id/api'), '');
  assert.equal(c('javascript:alert(1)'), '');
  assert.equal(c(undefined), '');
});

test('url baca: file PHP aksi + query terurut, kosong tidak dikirim', () => {
  assert.equal(urlBaca('/sisi-api', 'getHistoriGangguan', { sampai: '2026-10-27', dari: '2026-01-01', x: '' }),
    '/sisi-api/gangguan.php?dari=2026-01-01&sampai=2026-10-27');
  assert.equal(urlBaca('/sisi-api', 'getHistoriGangguan', {}), '/sisi-api/gangguan.php');
});

test('jawaban jadi gardu: kunci kanonik sama dengan backend, hanya aksi gardu yang dibaca dari MySQL', () => {
  assert.equal(kanon({ noGardu: 'TB1', garduId: 'g1', x: { b: 1, a: 2 } }), '{"garduId":"g1","noGardu":"TB1","x":{"a":2,"b":1}}');
  assert.equal(urlBaca('/sisi-api', 'getRiwayatGardu', { noGardu: 'TB1', garduId: 'g1' }),
    '/sisi-api/jawaban.php?aksi=getRiwayatGardu&data=' + encodeURIComponent('{"garduId":"g1","noGardu":"TB1"}'));
  assert.equal(bolehBacaMysql('getMaster', { modul: ['gardu'] }), true);
  assert.equal(bolehBacaMysql('getMaster', { modul: ['jaringan'] }), true);
  assert.equal(bolehBacaMysql('getMaster', { modul: ['pejabatBa'] }), false);
  assert.equal(bolehBacaMysql('getHiGardu', { noGardu: 'TB1' }), true);
  assert.equal(bolehBacaMysql('updateHiGardu', {}), false, 'tulis tidak pernah lewat MySQL');
});

test('tiket: disimpan di memori per token, diperbarui bila sisa < 1 menit', async () => {
  lupakanTiket();
  let n = 0;
  const ambil = async () => { n += 1; return { tiket: 't' + n, sampai: new Date(Date.now() + 15 * 60000).toISOString() }; };
  assert.equal(await tiketBaca('A', ambil), 't1');
  assert.equal(await tiketBaca('A', ambil), 't1');
  assert.equal(await tiketBaca('B', ambil), 't2', 'token lain = tiket baru');
  assert.equal(await tiketBaca('B', ambil, Date.now() + 14.5 * 60000), 't3', 'hampir habis = diperbarui');
  await assert.rejects(tiketBaca('C', async () => ({ tiket: 'x' })), { kode: 'JAWABAN_TIDAK_VALID' });
});

test('tiket: baca bersamaan = satu getTiketApi; tiket dari cekSesi dipakai langsung', async () => {
  lupakanTiket();
  let n = 0;
  const ambil = async () => { n += 1; await new Promise((r) => setTimeout(r, 20)); return { tiket: 'b' + n, sampai: new Date(Date.now() + 9e5).toISOString() }; };
  const hasil = await Promise.all([tiketBaca('A', ambil), tiketBaca('A', ambil), tiketBaca('A', ambil)]);
  assert.deepEqual([hasil, n], [['b1', 'b1', 'b1'], 1]);
  lupakanTiket();
  assert.equal(simpanTiket('A', { tiket: 'dariCek', sampai: new Date(Date.now() + 9e5).toISOString() }), true);
  assert.equal(await tiketBaca('A', ambil), 'dariCek');
  assert.equal(n, 1, 'tanpa getTiketApi');
  assert.equal(simpanTiket('A', undefined), false, 'cekSesi tanpa tiket (API belum diatur) = diabaikan');
});

test('baca MySQL: header tiket, amplop ok, galat API / belum sinkron / jaringan = GalatApi (pemanggil kembali ke Apps Script)', async () => {
  let minta;
  const data = { dari: '2026-01-01', sinkron: { waktu: 'x' }, penyulang: [] };
  const j = await bacaMysql('/sisi-api', 'getHistoriGangguan', { dari: '2026-01-01' }, 'TK', {}, async (url, o) => { minta = { url, o }; return res(200, { ok: true, data }); });
  assert.deepEqual(j.data, data);
  assert.equal(minta.url, '/sisi-api/gangguan.php?dari=2026-01-01');
  assert.equal(minta.o.headers['X-SiSi-Tiket'], 'TK');
  await assert.rejects(bacaMysql('/a', 'getHistoriGangguan', {}, 'T', {}, async () => res(401, { ok: false, kode: 'TIKET_KEDALUWARSA' })), { kode: 'TIKET_KEDALUWARSA' });
  await assert.rejects(bacaMysql('/a', 'getHistoriGangguan', {}, 'T', {}, async () => res(200, { ok: true, data: { sinkron: null } })), { kode: 'MYSQL_BELUM_SINKRON' });
  await assert.rejects(bacaMysql('/a', 'getHistoriGangguan', {}, 'T', {}, async () => { throw new Error('putus'); }), { kode: 'JARINGAN' });
  await assert.rejects(bacaMysql('/a', 'getHistoriGangguan', {}, 'T', {}, async () => ({ ok: false, status: 502, json: async () => { throw new Error('html'); } })), { kode: 'JARINGAN' });
});

test('tiang Hostinger: hanya aksi baca tiang; tiket bertanda tiang menentukan; bacaTiang POST tiang.php dengan tiket + { action, data }', async () => {
  assert.deepEqual(['getVerifikasiTiang', 'getTiangJalur', 'getPetaTiang', 'getSegmen', 'getMasterSwitching', 'simpanSegmen', 'getWoAdmin'].map(bolehBacaTiang),
    [true, true, true, true, true, false, false]);
  lupakanTiket();
  simpanTiket('tk', { tiket: 'abc', sampai: new Date(Date.now() + 900000).toISOString() });
  assert.equal(tiangDiHostinger('tk'), false, 'tanpa tanda tiang = Apps Script');
  simpanTiket('tk', { tiket: 'abc', sampai: new Date(Date.now() + 900000).toISOString(), tiang: true });
  assert.equal(tiangDiHostinger('tk'), true);
  assert.equal(tiangDiHostinger('lain'), false, 'tiket sesi lain tidak dipakai');
  let minta;
  const f = async (url, o) => { minta = { url, ...o }; return res(200, { ok: true, data: { jalur: [] } }); };
  const j = await bacaTiang('/sisi-api-staging', 'getTiangJalur', { kode: 'PLS' }, 'abc', {}, f);
  assert.deepEqual(j.data, { jalur: [] });
  assert.equal(minta.url, '/sisi-api-staging/tiang.php');
  assert.equal(minta.method, 'POST');
  assert.equal(minta.headers['X-SiSi-Tiket'], 'abc');
  assert.deepEqual(JSON.parse(minta.body), { action: 'getTiangJalur', data: { kode: 'PLS' } });
  await assert.rejects(bacaTiang('/x', 'getTiangJalur', {}, 'abc', {}, async () => res(403, { ok: false, kode: 'AKSES_DITOLAK' })), { kode: 'AKSES_DITOLAK' });
  await assert.rejects(bacaTiang('/x', 'getTiangJalur', {}, 'abc', {}, async () => { throw new Error('putus'); }), { kode: 'JARINGAN' });
  lupakanTiket();
});

test('tiang tulis: hanya simpanVerifikasiTiang lewat Hostinger; 422 membawa semua galat isian (field + pesan)', async () => {
  assert.equal(bolehTulisTiang('simpanVerifikasiTiang'), true);
  assert.equal(bolehTulisTiang('getTiangJalur'), false);
  assert.equal(bolehBacaTiang('getAntrianTiang') && bolehBacaTiang('getUsulNomorTiang') && bolehBacaTiang('getFotoTiang'), true);
  const galat = [{ field: 'nomorTiang', pesan: 'Nomor salah' }, { field: 'koordinat', pesan: 'Koordinat wajib' }];
  const fetchFn = async () => ({ ok: false, json: async () => ({ ok: false, kode: 'DATA_TIDAK_VALID', galat }) });
  await assert.rejects(bacaTiang('https://x', 'simpanVerifikasiTiang', {}, 't', {}, fetchFn), (e) => e.kode === 'DATA_TIDAK_VALID' && e.kolom === 'nomorTiang' && e.galat.length === 2);
});

test('inspeksi Hostinger (Koreksi Data): hanya empat aksi koreksi; tiket bertanda inspeksi menentukan; bacaInspeksi POST inspeksi.php dengan tiket + { action, data }; 422 membawa daftar galat', async () => {
  assert.deepEqual(['getKoreksiTabel', 'cariKoreksi', 'getRiwayatKoreksi', 'simpanKoreksi'].map(bolehInspeksi), [true, true, true, true]);
  assert.equal(bolehInspeksi('getWoAdmin'), false);
  lupakanTiket();
  assert.equal(inspeksiDiHostinger('tok'), false);
  simpanTiket('tok', { tiket: 'x.y', sampai: new Date(Date.now() + 900000).toISOString(), inspeksi: true });
  assert.equal(inspeksiDiHostinger('tok'), true);
  assert.equal(inspeksiDiHostinger('lain'), false);
  simpanTiket('tok', { tiket: 'x.y', sampai: new Date(Date.now() + 900000).toISOString() });
  assert.equal(inspeksiDiHostinger('tok'), false, 'tanpa tanda = bukan inspeksi');
  const res = (status, j) => ({ ok: status < 400, status, json: async () => j });
  let diminta;
  const f = async (url, o) => { diminta = { url, o }; return res(200, { ok: true, data: { baris: [] } }); };
  const j = await bacaInspeksi('/sisi-api-staging', 'cariKoreksi', { tabel: 'ins_temuan' }, 'abc', {}, f);
  assert.deepEqual(j.data, { baris: [] });
  assert.equal(diminta.url, '/sisi-api-staging/inspeksi.php');
  assert.equal(diminta.o.method, 'POST');
  assert.equal(diminta.o.headers['X-SiSi-Tiket'], 'abc');
  assert.deepEqual(JSON.parse(diminta.o.body), { action: 'cariKoreksi', data: { tabel: 'ins_temuan' } });
  const e = await bacaInspeksi('/x', 'simpanKoreksi', {}, 'abc', {}, async () => res(422, { ok: false, kode: 'DATA_TIDAK_VALID', galat: [{ field: 'alasan', pesan: 'pendek' }] })).catch((x) => x);
  assert.deepEqual([e.kode, e.galat[0].field], ['DATA_TIDAK_VALID', 'alasan']);
  await assert.rejects(bacaInspeksi('/x', 'cariKoreksi', {}, 'abc', {}, async () => res(403, { ok: false, kode: 'AKSES_DITOLAK' })), { kode: 'AKSES_DITOLAK' });
});


test('11 Des 2026: aksi tulis WO admin hanya lewat Hostinger (satu aturan dengan HP), aksi baca daftar WO hanya untuk ADMIN / SUPER', () => {
  const tulis = ['teruskanWo', 'pindahWo', 'tarikWo', 'hapusWo', 'hapusPekerjaanWoAdmin', 'putuskanWoGanda'];
  assert.deepEqual(tulis.map(bolehWoTulis), tulis.map(() => true));
  // ubah temuan / pekerjaan WO belum punya padanan di Hostinger: tetap Apps Script
  assert.equal(bolehWoTulis('ubahTemuanWoAdmin'), false);
  assert.equal(bolehWoTulis('ubahPekerjaanWoAdmin'), false);
  assert.equal(bolehWoTulis('getWoAdmin'), false);
  const baca = ['getWoAdmin', 'getWoPindah', 'getWoGanda', 'getPetaTemuan'];
  assert.deepEqual(baca.map((a) => bolehWoBaca(a, 'ADMIN')), [true, true, true, true]);
  assert.deepEqual(baca.map((a) => bolehWoBaca(a, 'SUPER')), [true, true, true, true]);
  assert.deepEqual(baca.map((a) => bolehWoBaca(a, 'ADMIN_ES')), [false, false, false, false], 'Hostinger menolak ADMIN_ES: tetap Apps Script');
  assert.equal(bolehWoBaca('teruskanWo', 'ADMIN'), false);
  assert.equal(bolehInspeksi('teruskanWo'), false, 'jalur WO terpisah dari Koreksi Data (tulis tanpa jalur mundur, baca dengan jalur mundur)');
});
