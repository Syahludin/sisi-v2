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

test('tiang: peralatan disimpan sebagai id, tampil sebagai nama, ikut terkirim tanpa wajib Terverifikasi', () => {
  const x = duniaPeralatan();
  x.sheets.m.db_jenis_peralatan.data.push([6, 'IGSW', true, 'INSJAR', 'pa-6', 1, '', '']);
  const t = x.jalur()[0];
  const sg = x.segmen();
  const h = x.verif({ tiangId: t.tiangId, revision: t.revision, statusVerifikasi: 'PERLU_PERBAIKAN', koordinat: '-3, 106.5', ...x.fisik,
    peralatan: ['pa-4', 'pa-6'], peralatanKeterangan: 'arrester 2 unit',
    sirkuit: [{ sirkuitId: t.sirkuit[0].sirkuitId, ...x.lengkap(sg.segmenId) }] });
  assert.deepStrictEqual(j(h.tiang.peralatan), ['pa-4', 'pa-6']);
  assert.strictEqual(h.tiang.peralatanKeterangan, 'arrester 2 unit');
  assert.deepStrictEqual(j(h.tiang.peralatanNama), ['Kubikel', 'IGSW']);
  const mentah = x.baris('db_Tiang').find((r) => r.tiang_id === t.tiangId);
  assert.strictEqual(mentah.peralatan_tiang, 'pa-4|pa-6');
  assert.strictEqual(mentah.peralatan_keterangan, 'arrester 2 unit');
});

test('tiang: peralatan ganda / di luar master inspeksi / lebih dari 10 ditolak; tidak dikirim = tidak berubah', () => {
  const x = duniaPeralatan();
  const t = x.jalur()[0];
  const sg = x.segmen();
  const dasar = { tiangId: t.tiangId, revision: t.revision, statusVerifikasi: 'PERLU_PERBAIKAN', koordinat: '-3, 106.5', ...x.fisik,
    sirkuit: [{ sirkuitId: t.sirkuit[0].sirkuitId, ...x.lengkap(sg.segmenId) }] };
  assert.strictEqual(kodeError(() => x.verif({ ...dasar, peralatan: ['pa-4', 'pa-4'] })), 'DATA_TIDAK_VALID');
  assert.strictEqual(kodeError(() => x.verif({ ...dasar, peralatan: ['pa-3'] })), 'DATA_TIDAK_VALID', 'Grounding masih HARTEK');
  assert.strictEqual(kodeError(() => x.verif({ ...dasar, peralatan: Array.from({ length: 11 }, (_, i) => 'pa-' + i) })), 'TERLALU_BANYAK');
  assert.strictEqual(kodeError(() => x.verif({ ...dasar, peralatanKeterangan: 'a'.repeat(121) })), 'TERLALU_PANJANG');
  const tanpa = x.verif(dasar);
  assert.strictEqual(tanpa.tiang.peralatan.length, 0, 'tidak dikirim = tetap kosong');
});

test('tiang: daftar peralatan master ikut di getVerifikasiTiang dan jalur', () => {
  const x = duniaPeralatan();
  assert.deepStrictEqual(j(x.g.getVerifikasiTiang_(x.admin, {})).peralatan.map((p) => p.nama), ['Kubikel']);
  const t = x.jalur()[0];
  assert.deepStrictEqual(j(t.peralatanNama), [], 'tiang lama tanpa peralatan = daftar kosong');
});

test('tiang: peralatan yang sudah tercatat tetap boleh disimpan walau master berubah pemakaian', () => {
  const x = duniaPeralatan();
  const t = x.jalur()[0];
  const sg = x.segmen();
  const dasar = { tiangId: t.tiangId, koordinat: '-3, 106.5', ...x.fisik,
    sirkuit: [{ sirkuitId: t.sirkuit[0].sirkuitId, ...x.lengkap(sg.segmenId) }] };
  const a = x.verif({ ...dasar, revision: t.revision, statusVerifikasi: 'PERLU_PERBAIKAN', peralatan: ['pa-4'] });
  x.sheets.m.db_jenis_peralatan.data[4][3] = 'HARTEK';   // Kubikel (pa-4) pindah ke Hartek sesudah dipakai
  const b = x.verif({ ...dasar, revision: a.tiang.revision, statusVerifikasi: 'PERLU_PERBAIKAN', peralatan: ['pa-4'] });
  assert.deepStrictEqual(j(b.tiang.peralatan), ['pa-4'], 'id lama tetap diterima');
  assert.strictEqual(kodeError(() => x.verif({ ...dasar, revision: b.tiang.revision, statusVerifikasi: 'PERLU_PERBAIKAN', peralatan: ['pa-3'] })), 'DATA_TIDAK_VALID', 'id baru di luar master inspeksi tetap ditolak');
});
