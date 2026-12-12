const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const SUMBER = fs.readFileSync(path.join(__dirname, '..', 'backend', 'src', 'modules', '02_Sistem', '0203_SinkronAtomik.js'), 'utf8');

test('9 Des 2026: ADMIN_cekSegelHartek ada, baca saja, menjawab sebab laporan Hartek tertahan', () => {
  assert.match(SUMBER, /function ADMIN_cekSegelHartek\(tanggal\)/);
  const badan = SUMBER.slice(SUMBER.indexOf('function ADMIN_cekSegelHartek'), SUMBER.indexOf('function ADMIN_siapkanSheetSinkron'));
  assert.ok(badan.length > 500, 'badan fungsi terbaca');
  assert.doesNotMatch(badan, /setValues|tambahBaris_|ubahBaris_|hapusBaris_/, 'tidak menulis apa pun (baca saja)');
  for (const panggilan of ['barisInspeksi_(HARTEK_SHEET_.HEADER)', 'tabelSegel_()', 'segelTerakhir_', 'ringkasHartekBaris_', 'ringkasSegel_'.replace('ringkasSegel_', 'ringkasHartekBaris_')]) {
    assert.ok(badan.includes(panggilan.split('(')[0]), 'memakai ' + panggilan.split('(')[0]);
  }
  for (const sebab of ['BELUM_DISEGEL', 'SEGEL_BEDA', 'TANPA_LOG_SINKRON', 'kepalaLengkap', 'petunjuk']) {
    assert.ok(badan.includes(sebab), 'melaporkan ' + sebab);
  }
});
