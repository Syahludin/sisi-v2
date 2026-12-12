/** Kolom satuan di master jenis temuan (permintaan Master Guswan 26 Nov 2026). Plan: docs/superpowers/plans/2026-11-26-checkpoint-workplan-tampilan.md Task 2. */
const test = require('node:test');
const assert = require('node:assert');
const { j } = require('./gudangUji');
const { duniaC4A } = require('./duniaC4A');

test('master jenis temuan: setiap jenis membawa satuan dari kolom master ("" bila kosong)', () => {
  const x = duniaC4A();
  const m = j(x.h.getMasterTemuanInspeksi_(x.admin).jenisTemuan);
  const p = (id) => m.find((z) => z.jenisTemuanId === id);
  assert.deepStrictEqual([p('jt-1').satuan, p('jt-2').satuan, p('jt-3').satuan], ['Titik', 'Gwg', '']);
});

test('ADMIN_isiSatuanJenisTemuan: uji = hanya lapor, sungguhan = isi hanya sel kosong dari tabel bawaan, sel terisi tidak ditimpa', () => {
  const x = duniaC4A();
  x.h.pastikanPemilik_ = () => {}; // hanya pemilik skrip yang boleh; di uji tidak ada Session
  const lembar = () => x.h.tabel_('MASTER_SHEET_ID', 'db_Jenis_Temuan').rows.map((r) => String(r.satuan || ''));
  assert.deepStrictEqual(j(lembar()), ['Titik', 'Gwg', '']);
  const uji = x.h.ADMIN_isiSatuanJenisTemuan(true);
  assert.strictEqual(uji.diisi, 0);
  assert.strictEqual(uji.kosong, 1);
  assert.deepStrictEqual(j(lembar()), ['Titik', 'Gwg', '']);
  const nyata = x.h.ADMIN_isiSatuanJenisTemuan(false);
  assert.strictEqual(nyata.kosong, 1);
  assert.strictEqual(nyata.tidakDikenal, 1, 'Bentang kendur tidak ada di tabel bawaan: dibiarkan kosong dan dilaporkan');
  assert.deepStrictEqual(j(lembar()), ['Titik', 'Gwg', '']);
  // nama dikenal + sel kosong -> terisi; sel terisi ('Titik' di jt-1) tidak ditimpa meski tabel bawaan lain
  const t = x.h.tabel_('MASTER_SHEET_ID', 'db_Jenis_Temuan');
  t.sheet.getRange(t.rows[2]._baris, t.header.indexOf('jenis_temuan') + 1).setValue('Rabas / Tebang');
  t.sheet.getRange(t.rows[0]._baris, t.header.indexOf('jenis_temuan') + 1).setValue('Pangkas');
  const kedua = x.h.ADMIN_isiSatuanJenisTemuan(false);
  assert.deepStrictEqual([kedua.diisi, kedua.kosong, kedua.tidakDikenal], [1, 1, 0]);
  assert.deepStrictEqual(j(lembar()), ['Titik', 'Gwg', 'Btg']);
});

test('tabel bawaan satuan memuat 54 jenis dan cocok dengan usulan Master (Pangkas/Rabas Gwg, Rabas / Tebang Btg, lainnya Titik)', () => {
  const x = duniaC4A();
  const t = x.h.SATUAN_JENIS_TEMUAN_;
  assert.strictEqual(Object.keys(t).length, 54);
  assert.deepStrictEqual([t['Pangkas'], t['Rabas'], t['Rabas / Tebang'], t['Tiang Miring'], t['Trafo Rembes']], ['Gwg', 'Gwg', 'Btg', 'Titik', 'Titik']);
});
