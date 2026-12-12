/**
 * Pemeriksaan pemicu + properti foto (backend/src/modules/07_Inspeksi/0718_Cek_Pemicu_Foto.js): hanya membaca, tanpa mencetak nilai properti.
 */
const assert = require('node:assert');
const test = require('node:test');
const { buatKonteks } = require('./harness');
const { PROPS } = require('./duniaTiang');

const pemicu = (...fungsi) => () => fungsi.map((f) => ({ getHandlerFunction: () => f }));
const prop = (isi) => () => ({ getProperty: (k) => (k in isi ? isi[k] : null) });
const SEMUA = ['ADMIN_pemicuInspeksi', 'ADMIN_pemicuTiangJam', 'ADMIN_pemicuTiangMalam'];
const LENGKAP = { INSPEKSI_API_URL: 'x', TIANG_API_URL: 'x', MYSQL_API_URL: 'x', MYSQL_API_SECRET: 'x', FOTO_TEMUAN_FOLDER_ID: 'x', TIANG_FOTO_FOLDER_ID: 'x', TIANG_FOTO_BATAS_MB: '30000' };

test('cek pemicu foto: semua terpasang + properti terisi = tanpa peringatan, nilai tidak ikut hasil', () => {
  const g = buatKonteks(PROPS);
  const h = g.cekPemicuFoto_({ triggers: pemicu(...SEMUA), props: prop(LENGKAP), ruang: () => ({ foto_bytes: 5 * 1048576, melewati: false, cadanganTerlambat: false }), sheetTiang: () => {} });
  assert.strictEqual(h.peringatan.length, 0, h.peringatan.join(' | '));
  assert.strictEqual(h.ruang.fotoMb, 5);
  assert.ok(h.properti.every((p) => p.terisi));
  assert.ok(!JSON.stringify(h).includes('30000'), 'nilai properti tidak boleh ikut hasil');
});

test('cek pemicu foto: pemicu hilang, ganda, properti kosong, batas bawaan, ruang tak terbaca', () => {
  const g = buatKonteks(PROPS);
  const h = g.cekPemicuFoto_({
    triggers: pemicu('ADMIN_pemicuInspeksi', 'ADMIN_pemicuInspeksi', 'ADMIN_pemicuTiangMalam'),
    props: prop({ INSPEKSI_API_URL: 'x' }),
    ruang: () => { throw new Error('mati'); },
    sheetTiang: () => { throw new Error('CONFIG_TIDAK_VALID: Spreadsheet tidak bisa dibuka'); }
  });
  const teks = h.peringatan.join(' | ');
  assert.match(teks, /Pemicu belum terpasang: ADMIN_pemicuTiangJam/);
  assert.match(teks, /Pemicu ganda \(2\): ADMIN_pemicuInspeksi/);
  assert.match(teks, /Properti kosong: TIANG_FOTO_FOLDER_ID/);
  assert.match(teks, /TIANG_FOTO_BATAS_MB masih bawaan/);
  assert.match(teks, /Ruang foto tidak terbaca/);
  assert.match(teks, /Sheet tiang .*Spreadsheet tidak bisa dibuka/);
  assert.strictEqual(h.sheetTiang, 'GAGAL');
  const impor = h.pemicu.find((p) => p.fungsi === 'ADMIN_pemicuImporFotoInspeksi');
  assert.strictEqual(impor.wajib, false);
  assert.ok(!teks.includes('ADMIN_pemicuImporFotoInspeksi'), 'pemicu impor bersifat opsional');
});
