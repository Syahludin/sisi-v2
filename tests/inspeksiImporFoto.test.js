/**
 * Impor foto lama inspeksi (Drive -> Hostinger), sisi Apps Script: backend/src/modules/07_Inspeksi/0717_Inspeksi_Impor_Foto.js.
 * Sisi PHP (impor_inspeksi.php jenis foto / foto_ada) diuji di tests/inspeksi-php.test.js.
 */
const assert = require('node:assert');
const test = require('node:test');
const crypto = require('crypto');
const { buatKonteks } = require('./harness');
const { kodeError } = require('./gudangUji');
const { PROPS: PROPS_DUNIA } = require('./duniaTiang');

const RHS = 'r'.repeat(40);
const PROPS = { ...PROPS_DUNIA, MYSQL_API_URL: 'https://contoh.id/sisi-api-staging/', MYSQL_API_SECRET: RHS };
const j = (x) => JSON.parse(JSON.stringify(x));
const JPEG = Buffer.from([0xff, 0xd8, 1, 2, 3, 4, 5]);
const keSigned = (buf) => Array.from(buf, (b) => (b > 127 ? b - 256 : b));

/** Konteks dengan data inspeksi palsu, Drive palsu, dan server palsu (ada = daftar 'id|slot' per pemilik). */
function dunia({ temuan = [], tl = [], ada = {}, drive = {} } = {}) {
  const g = buatKonteks(PROPS);
  const kirim = [];
  g.bacaInspeksi_ = (tabel) => ({ baris: tabel === 'ins_temuan' ? temuan : tl, sumber: 'hostinger', per: '' });
  g.kirimMysql_ = (konf, jalur, isi) => {
    kirim.push(j(isi));
    if (jalur !== '/impor_inspeksi.php') throw new Error('jalur tak terduga ' + jalur);
    if (isi.jenis === 'foto_ada') return { ada: ada[isi.pemilik] || [] };
    return { path: 'x', sha256: isi.sha256, bytes: isi.ukuranByte, sudah: false };
  };
  const diunduh = [];
  g.DriveApp = { getFileById: (id) => {
    if (drive[id] === 'hilang') throw new Error('File tidak ditemukan');
    const besar = drive[id] === 'besar';
    return { getSize: () => (besar ? 3 * 1024 * 1024 : JPEG.length), getBlob: () => ({ getBytes: () => { diunduh.push(id); return keSigned(JPEG); } }) };
  } };
  return { g, kirim, diunduh, foto: () => kirim.filter((k) => k.jenis === 'foto') };
}

const TMN = (id, o = {}) => ({ temuan_id: id, tanggal: '2026-11-10', status_wo: '', foto_temuan_file_id: '', foto_tiang_file_id: '', ...o });
const TL = (id, tmn, o = {}) => ({ tl_id: id, temuan_id: tmn, tanggal: '2026-11-10', foto_sebelum_file_id: '', foto_pekerjaan_file_id: '', foto_sesudah_file_id: '', ...o });

test('imporFotoInspeksi_: yang sudah ada di Hostinger dilewati, kolom kosong diabaikan, sisanya dikirim dengan sidik dan ukuran benar', () => {
  const d = dunia({
    temuan: [TMN('t1', { foto_temuan_file_id: 'dA', foto_tiang_file_id: 'dB' }), TMN('t2', { foto_temuan_file_id: 'dC' }), TMN('t3')],
    tl: [TL('l1', 't1', { foto_sebelum_file_id: 'dD', foto_pekerjaan_file_id: 'dE', foto_sesudah_file_id: 'dF' })],
    ada: { TEMUAN: ['t1|TEMUAN'], TL: ['l1|PEKERJAAN'] },
  });
  const h = j(d.g.imporFotoInspeksi_());
  assert.deepStrictEqual([h.selesai, h.terkirim, h.dilewati, h.gagal], [true, 4, 2, []]);
  assert.deepStrictEqual(d.foto().map((k) => [k.pemilik, k.id, k.slot].join('|')).sort(), ['TEMUAN|t1|TIANG', 'TEMUAN|t2|TEMUAN', 'TL|l1|SEBELUM', 'TL|l1|SESUDAH']);
  assert.ok(!d.diunduh.includes('dA') && !d.diunduh.includes('dE'), 'yang sudah ada tidak diunduh dari Drive');
  const f = d.foto()[0];
  assert.strictEqual(f.sha256, crypto.createHash('sha256').update(JPEG).digest('hex'));
  assert.strictEqual(f.ukuranByte, JPEG.length);
  assert.ok(Buffer.from(f.data, 'base64').equals(JPEG));
  // diulang sesudah semua ada: tidak ada kiriman foto lagi
  const ada = { TEMUAN: ['t1|TEMUAN', 't1|TIANG', 't2|TEMUAN'], TL: ['l1|PEKERJAAN', 'l1|SEBELUM', 'l1|SESUDAH'] };
  const e = dunia({ temuan: [TMN('t1', { foto_temuan_file_id: 'dA', foto_tiang_file_id: 'dB' })], tl: [TL('l1', 't1', { foto_sebelum_file_id: 'dD' })], ada });
  const h2 = j(e.g.imporFotoInspeksi_());
  assert.deepStrictEqual([h2.selesai, h2.terkirim, h2.dilewati, e.foto().length], [true, 0, 3, 0]);
});

test('imporFotoInspeksi_: urutan prioritas WO aktif (TERKIRIM / DIKERJAKAN, termasuk foto TL-nya) lebih dulu, lalu terbaru ke lama', () => {
  const d = dunia({
    temuan: [
      TMN('lama', { tanggal: '2026-10-01', foto_temuan_file_id: 'd1' }),
      TMN('baru', { tanggal: '2026-11-20', foto_temuan_file_id: 'd2' }),
      TMN('wo-lama', { tanggal: '2026-09-01', status_wo: 'DIKERJAKAN', foto_temuan_file_id: 'd3' }),
      TMN('selesai', { tanggal: '2026-11-25', status_wo: 'SELESAI', foto_temuan_file_id: 'd4' }),
      TMN('wo-terkirim', { tanggal: '2026-09-15', status_wo: 'TERKIRIM', foto_temuan_file_id: 'd5' }),
    ],
    tl: [TL('tl-aktif', 'wo-lama', { tanggal: '2026-09-05', foto_sebelum_file_id: 'd6' }), TL('tl-selesai', 'selesai', { tanggal: '2026-11-26', foto_sebelum_file_id: 'd7' })],
  });
  d.g.imporFotoInspeksi_();
  assert.deepStrictEqual(d.foto().map((k) => k.id), ['wo-terkirim', 'tl-aktif', 'wo-lama', 'tl-selesai', 'selesai', 'baru', 'lama']);
});

test('imporFotoInspeksi_: berhenti sebelum batas waktu (selesai false, sisanya dikerjakan putaran berikut), bisa dilanjutkan', () => {
  const d = dunia({ temuan: [TMN('t1', { foto_temuan_file_id: 'a' }), TMN('t2', { foto_temuan_file_id: 'b' }), TMN('t3', { foto_temuan_file_id: 'c' })] });
  d.g.INSPEKSI_IMPOR_FOTO_MS_ = 30;
  const asli = d.g.DriveApp.getFileById;
  d.g.DriveApp.getFileById = (id) => { const t = Date.now(); while (Date.now() - t < 40) { /* tunggu: satu foto melewati batas */ } return asli(id); };
  const h = j(d.g.imporFotoInspeksi_());
  assert.deepStrictEqual([h.selesai, h.terkirim], [false, 1]);
  assert.strictEqual(d.foto().length, 1);
  // putaran berikut: yang sudah masuk dilewati
  const e = dunia({ temuan: [TMN('t1', { foto_temuan_file_id: 'a' }), TMN('t2', { foto_temuan_file_id: 'b' }), TMN('t3', { foto_temuan_file_id: 'c' })], ada: { TEMUAN: ['t1|TEMUAN'] } });
  const h2 = j(e.g.imporFotoInspeksi_());
  assert.deepStrictEqual([h2.selesai, h2.terkirim, h2.dilewati], [true, 2, 1]);
});

test('imporFotoInspeksi_: foto lebih dari FOTO_MAKS_BYTE_ dilewati + dicatat (tanpa diunduh), hilang di Drive dicatat, tidak menghentikan yang lain', () => {
  const d = dunia({
    temuan: [TMN('t1', { foto_temuan_file_id: 'besar1' }), TMN('t2', { foto_temuan_file_id: 'hilang1' }), TMN('t3', { foto_temuan_file_id: 'ok1' })],
    drive: { besar1: 'besar', hilang1: 'hilang' },
  });
  const h = j(d.g.imporFotoInspeksi_());
  assert.deepStrictEqual([h.selesai, h.terkirim], [true, 1]);
  assert.strictEqual(h.gagal.length, 2);
  assert.match(h.gagal[0], /TEMUAN t1 TEMUAN: FOTO_TERLALU_BESAR/);
  assert.match(h.gagal[1], /TEMUAN t2 TEMUAN: File tidak ditemukan/);
  assert.strictEqual(h.terlaluBesar, 1);
  assert.ok(!d.diunduh.includes('besar1'), 'ukuran dicek dulu, foto besar tidak diunduh');
  assert.deepStrictEqual(d.foto().map((k) => k.id), ['t3']);
});

test('imporFotoInspeksi_: bila ukuran Drive baru diketahui sesudah unduh (tanpa getSize), foto besar tetap ditolak', () => {
  const d = dunia({ temuan: [TMN('t1', { foto_temuan_file_id: 'x1' })] });
  const besar = Array.from({ length: 2 * 1024 * 1024 + 1 }, () => 1);
  d.g.DriveApp = { getFileById: () => ({ getBlob: () => ({ getBytes: () => besar }) }) };
  const h = j(d.g.imporFotoInspeksi_());
  assert.deepStrictEqual([h.terkirim, h.gagal.length, d.foto().length], [0, 1, 0]);
  assert.match(h.gagal[0], /FOTO_TERLALU_BESAR/);
});

test('imporFotoInspeksi_: API Hostinger belum diatur = CONFIG_TIDAK_LENGKAP', () => {
  assert.strictEqual(kodeError(() => buatKonteks(PROPS_DUNIA).imporFotoInspeksi_()), 'CONFIG_TIDAK_LENGKAP');
});

test('ADMIN_cekImporFotoInspeksi: hanya menghitung kandidat per pemilik / slot + perkiraan MB, tidak mengirim foto dan tidak membuka Drive', () => {
  const d = dunia({
    temuan: [TMN('t1', { foto_temuan_file_id: 'dA', foto_tiang_file_id: 'dB' }), TMN('t2', { foto_temuan_file_id: 'dC' })],
    tl: [TL('l1', 't1', { foto_sebelum_file_id: 'dD', foto_sesudah_file_id: 'dF' })],
    ada: { TEMUAN: ['t1|TEMUAN'] },
  });
  d.g.pastikanPemilik_ = () => {};
  d.g.DriveApp = { getFileById: () => { throw new Error('tidak boleh membuka Drive'); } };
  const h = j(d.g.ADMIN_cekImporFotoInspeksi());
  assert.deepStrictEqual([h.total, h.sudah, h.kandidat], [5, 1, 4]);
  assert.deepStrictEqual(h.perSlot, { 'TEMUAN/TEMUAN': { total: 2, sudah: 1, kandidat: 1 }, 'TEMUAN/TIANG': { total: 1, sudah: 0, kandidat: 1 }, 'TL/SEBELUM': { total: 1, sudah: 0, kandidat: 1 }, 'TL/SESUDAH': { total: 1, sudah: 0, kandidat: 1 } });
  assert.ok(h.perkiraanMb > 0);
  assert.strictEqual(d.kirim.filter((k) => k.jenis === 'foto').length, 0);
});

test('ADMIN_imporFotoInspeksi: ringkasan di log dan hasil dikembalikan; ADMIN_* menolak non-pemilik', () => {
  const d = dunia({ temuan: [TMN('t1', { foto_temuan_file_id: 'dA' })] });
  assert.ok(kodeError(() => buatKonteks(PROPS).ADMIN_imporFotoInspeksi()) !== null, 'tanpa pemilik ditolak');
  d.g.pastikanPemilik_ = () => {};
  const h = j(d.g.ADMIN_imporFotoInspeksi());
  assert.deepStrictEqual([h.selesai, h.terkirim], [true, 1]);
});

test('pemicu impor foto inspeksi: dipasang tiap 10 menit (pemicu lama diganti), mati sendiri begitu selesai, tetap hidup bila belum', () => {
  const d = dunia({ temuan: [TMN('t1', { foto_temuan_file_id: 'dA' })] });
  const g = d.g;
  g.pastikanPemilik_ = () => {};
  let pemicu = [];
  const hapus = [];
  g.ScriptApp = {
    getProjectTriggers: () => pemicu.slice(),
    deleteTrigger: (t) => { hapus.push(t.getHandlerFunction()); pemicu = pemicu.filter((x) => x !== t); },
    newTrigger: (fn) => ({ timeBased: () => ({ everyMinutes: (n) => ({ create: () => { pemicu.push({ getHandlerFunction: () => fn, menit: n }); } }) }) }),
  };
  g.ADMIN_pasangPemicuImporFotoInspeksi();
  g.ADMIN_pasangPemicuImporFotoInspeksi();
  assert.deepStrictEqual(pemicu.map((x) => [x.getHandlerFunction(), x.menit]), [['ADMIN_pemicuImporFotoInspeksi', 10]]);
  g.imporFotoInspeksi_ = () => ({ selesai: false, terkirim: 1, dilewati: 0, gagal: [] });
  g.ADMIN_pemicuImporFotoInspeksi();
  assert.strictEqual(pemicu.length, 1, 'belum selesai: pemicu tetap');
  g.imporFotoInspeksi_ = () => ({ selesai: true, terkirim: 1, dilewati: 0, gagal: [] });
  g.ADMIN_pemicuImporFotoInspeksi();
  assert.strictEqual(pemicu.length, 0, 'selesai: pemicu dihapus sendiri');
  g.ADMIN_pasangPemicuImporFotoInspeksi();
  g.ADMIN_hapusPemicuImporFotoInspeksi();
  assert.strictEqual(pemicu.length, 0);
  g.imporFotoInspeksi_ = () => { throw new Error('putus'); };
  g.ADMIN_pasangPemicuImporFotoInspeksi();
  g.ADMIN_pemicuImporFotoInspeksi();   // galat dicatat, tidak keluar; pemicu berikutnya mencoba lagi
  assert.strictEqual(pemicu.length, 1);
});
