import { test } from 'node:test';
import assert from 'node:assert';
import { buatXlsx } from '../src/xlsxSederhana.js';
import { bagiFoto } from '../src/rekapPetugasData.js';

const teksLatin = (b) => Array.from(b, (x) => String.fromCharCode(x)).join('');

test('xlsx sederhana: berkas ZIP valid dengan lembar per tab', () => {
  const isi = buatXlsx([
    { nama: 'Rekap ROW', baris: [['REKAP ROW'], [], ['Tim', 'Pekerjaan', 'Titik'], ['ROW 01', 2, 2]] },
    { nama: 'Rincian', baris: [['Jam', 'Penyulang'], ['09:30', 'TOBOALI 1']] },
  ]);
  const t = teksLatin(isi);
  assert.strictEqual(t.slice(0, 2), 'PK', 'berkas .xlsx diawali tanda ZIP');
  ['[Content_Types].xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml'].forEach((n) => {
    assert.ok(t.includes(n), 'harus memuat ' + n);
  });
  assert.ok(t.includes('Rekap ROW'), 'nama lembar ikut tertulis');
  assert.ok(t.includes('inlineStr'), 'teks disimpan inlineStr');
});

test('xlsx: nama lembar dirapikan (maks 31 huruf, tanpa karakter terlarang)', () => {
  const isi = buatXlsx([{ nama: 'Rekap/Temuan: Gardu [09-12] lebih dari tiga puluh satu huruf', baris: [['a']] }]);
  const t = teksLatin(isi);
  const m = /name="([^"]+)"/.exec(t);
  assert.ok(m, 'ada nama lembar');
  assert.ok(m[1].length <= 31, 'nama lembar maks 31: ' + m[1]);
  assert.ok(!/[\\/?*[\]:]/.test(m[1]), 'tanpa karakter terlarang: ' + m[1]);
});

test('bagiFoto: maksimal 60 berkas per bagian, sisa masuk bagian terakhir', () => {
  const foto = Array.from({ length: 132 }, (_, i) => ({ nama: 'f' + i }));
  const bagian = bagiFoto(foto);
  assert.deepStrictEqual(bagian.map((b) => b.length), [60, 60, 12]);
  assert.deepStrictEqual(bagiFoto(foto.slice(0, 21)).map((b) => b.length), [21]);
  assert.deepStrictEqual(bagiFoto([], 60), []);
});
