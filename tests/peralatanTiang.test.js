/** Penanda peralatan di tiang: master db_jenis_peralatan (kolom dipakai), baca/tulis peralatan tiang. */
const test = require('node:test');
const assert = require('node:assert');
const { kodeError, j } = require('./gudangUji');
const { dunia } = require('./duniaTiang');

/** Dunia tiang + master jenis peralatan (Arrester/GSW/Grounding kosong = Hartek, Kubikel KEDUANYA, Rekoset INSJAR nonaktif). */
function duniaPeralatan() {
  const x = dunia();
  x.sheets.m.db_jenis_peralatan.data.push(
    [1, 'Arrester', true, '', 'pa-1', 1, '', ''],
    [2, 'GSW', true, '', 'pa-2', 1, '', ''],
    [3, 'Grounding', true, '', 'pa-3', 1, '', ''],
    [4, 'Kubikel', true, 'KEDUANYA', 'pa-4', 1, '', ''],
    [5, 'Rekoset', false, 'INSJAR', 'pa-5', 1, '', '']);
  return x;
}

test('master peralatan: header menyisipkan dipakai setelah aktif', () => {
  const x = duniaPeralatan();
  assert.deepStrictEqual(j(x.g.HARTEK_MASTER_HEADER_.db_jenis_peralatan).slice(0, 5),
    ['nomor', 'jenis_peralatan', 'aktif', 'dipakai', 'peralatan_id']);
});

test('master peralatan: kosong dibaca HARTEK; daftar tiang hanya INSJAR/KEDUANYA aktif', () => {
  const x = duniaPeralatan();
  assert.strictEqual(x.g.dipakaiPeralatan_(''), 'HARTEK');
  assert.strictEqual(x.g.dipakaiPeralatan_(null), 'HARTEK');
  assert.strictEqual(x.g.dipakaiPeralatan_('insjar'), 'INSJAR');
  assert.deepStrictEqual(j(x.g.peralatanAktifTiang_()).map((p) => p.nama), ['Kubikel']);
  assert.deepStrictEqual(j(x.g.jenisPeralatanAktifHartek_()).map((p) => p.nama), ['Arrester', 'GSW', 'Grounding', 'Kubikel'],
    'Hartek melihat baris kosong / HARTEK / KEDUANYA, bukan INSJAR');
});

test('master peralatan: ADMIN_tandaiPeralatan menandai baris, idempoten, mode uji tidak menulis', () => {
  const x = duniaPeralatan();
  const uji = j(x.g.ADMIN_tandaiPeralatan('INSJAR', ['Arrester', 'GSW', 'Tidak Ada'], { uji: true }));
  assert.deepStrictEqual([uji.diubah, uji.lewat], [2, ['Tidak Ada']], 'uji menghitung rencana perubahan, tidak menulis');
  assert.deepStrictEqual(x.sheets.m.db_jenis_peralatan.data.slice(1).map((r) => r[3]), ['', '', '', 'KEDUANYA', 'INSJAR'], 'uji tidak menulis');
  const h = j(x.g.ADMIN_tandaiPeralatan('INSJAR', ['Arrester', 'GSW']));
  assert.strictEqual(h.diubah, 2);
  assert.deepStrictEqual(x.sheets.m.db_jenis_peralatan.data.slice(1).map((r) => r[3]), ['INSJAR', 'INSJAR', '', 'KEDUANYA', 'INSJAR']);
  assert.strictEqual(j(x.g.ADMIN_tandaiPeralatan('INSJAR', ['Arrester', 'GSW'])).diubah, 0, 'dijalankan ulang tidak menulis');
  assert.strictEqual(kodeError(() => x.g.ADMIN_tandaiPeralatan('SALAH', ['Arrester'])), 'DATA_TIDAK_VALID');
});
