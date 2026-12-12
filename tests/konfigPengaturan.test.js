/**
 * Pengaturan non-rahasia (versi app, batas pemakaian, target harian, dst.) ikut digabung di CFG_JSON
 * supaya Script Properties tidak penuh. Properti tersendiri tetap menang; rahasia dan properti yang ditulis kode tidak ikut.
 */
const assert = require('node:assert');
const test = require('node:test');
const { buatKonteks } = require('./harness');
const { PROPS } = require('./duniaTiang');

const j = (x) => JSON.parse(JSON.stringify(x));
const PENGATURAN = {
  VERSI_APP_MINIMUM: '1.0.0', WAJIB_VERSI_APP: 'YA', CATATAN_UPDATE_APP: 'catatan', NOTIFIKASI_UPDATE_APP: 'TIDAK',
  LINK_UPDATE_APP: 'https://contoh.id/app.apk', PAKET_GOOGLE: 'WORKSPACE', CLOUD_RUN_PROJECT: 'proyek-x', CLOUD_RUN_LAYANAN: 'a,b',
  BATAS_PDF_REQUEST_BULAN: '123', PENGINGAT_ADMIN_MENIT: '45', TIANG_FOTO_BATAS_MB: '30000', EAM_EMAIL: 'a@b.c',
  TARGET_RABAS_HARIAN: '33', TARGET_TEBANG_HARIAN: '7',
  PETA_TILE_URL: 'https://tile.contoh.id/{z}/{x}/{y}.png', PETA_OFFLINE_URL: 'https://contoh.id/peta.json'
};

test('rencanaGabungKonfig_: pengaturan ikut ke CFG_JSON, rahasia / ENV / properti tulis-kode tidak', () => {
  const g = buatKonteks({ ...PROPS });
  const r = j(g.rencanaGabungKonfig_({ ...PENGATURAN, MYSQL_API_SECRET: 'rahasia', PDF_ENGINE_SECRET: 'rahasia2', ENV: 'staging', ADMIN_EMAIL: 'x@y.z', ATURAN_GARDU_UKUR_2_HARI: 'YA', SESI_EPOCH: '5' }));
  assert.deepStrictEqual(r, PENGATURAN);
});

test('pembaca pengaturan: nilai dari CFG_JSON terbaca; properti tersendiri menang', () => {
  const g = buatKonteks({ ...PROPS, CFG_JSON: JSON.stringify(PENGATURAN) });
  const info = j(g.infoVersi_());
  assert.strictEqual(info.minimum, '1.0.0');
  assert.strictEqual(info.linkUnduh, 'https://contoh.id/app.apk');
  assert.strictEqual(info.catatan, 'catatan');
  assert.strictEqual(info.notifikasi, false);
  assert.strictEqual(info.petaTileUrl, PENGATURAN.PETA_TILE_URL);
  assert.strictEqual(info.petaOfflineUrl, PENGATURAN.PETA_OFFLINE_URL);
  assert.strictEqual(g.batasPemakaian_().paket, 'WORKSPACE');
  assert.deepStrictEqual(j(g.targetRowHarian_()), { rabas: 33, tebang: 7 });
  assert.strictEqual(g.menitAdminPengingat_(), 45);
  const h = buatKonteks({ ...PROPS, CFG_JSON: JSON.stringify(PENGATURAN), PAKET_GOOGLE: 'GMAIL', TARGET_RABAS_HARIAN: '9' });
  assert.strictEqual(h.batasPemakaian_().paket, 'GMAIL');
  assert.strictEqual(h.targetRowHarian_().rabas, 9);
});

test('WAJIB_VERSI_APP = YA dari CFG_JSON tetap menolak HP lama; CFG_JSON rusak tidak mematikan ping', () => {
  const g = buatKonteks({ ...PROPS, CFG_JSON: JSON.stringify({ ...PENGATURAN, VERSI_APP_MINIMUM: '1.2.2' }) });
  assert.throws(() => g.cekVersiHp_({ versiApp: '1.0.0' }, 'MOBILE', 'x'), /UPDATE_APLIKASI_DULU/);
  g.cekVersiHp_({ versiApp: '1.2.2' }, 'MOBILE', 'x');
  const rusak = buatKonteks({ ...PROPS, CFG_JSON: '{rusak', VERSI_APP_MINIMUM: '1.0.0' });
  assert.doesNotThrow(() => rusak.infoVersi_());
  assert.doesNotThrow(() => rusak.cekVersiHp_({ versiApp: '1.0.0' }, 'MOBILE', 'x'));
});

test('batas ruang foto tiang dibaca dari CFG_JSON', () => {
  const g = buatKonteks({ ...PROPS, CFG_JSON: JSON.stringify({ TIANG_FOTO_BATAS_MB: '30000' }) });
  assert.strictEqual(g.batasRuangFotoMb_(), 30000);
  assert.strictEqual(buatKonteks({ ...PROPS }).batasRuangFotoMb_(), 12000);
});

test('ADMIN_hapusKonfigTergabung: pengaturan yang sama persis dihapus, saklar API dan rahasia dibiarkan', () => {
  const g = buatKonteks({ ...PROPS, ...PENGATURAN, TIANG_TULIS_BEKU: 'wo', MYSQL_API_SECRET: 'rahasia', ATURAN_GARDU_UKUR_2_HARI: 'YA' });
  g.Session = { getActiveUser: () => ({ getEmail: () => 'x@y.z' }) };
  const p = g.PropertiesService.getScriptProperties();
  g.ADMIN_gabungKonfigurasi();
  p.setProperty('TARGET_RABAS_HARIAN', '99');   // diubah sesudah gabung: dibiarkan
  g.ADMIN_hapusKonfigTergabung();
  assert.strictEqual(p.getProperty('PAKET_GOOGLE'), null);
  assert.strictEqual(p.getProperty('LINK_UPDATE_APP'), null);
  assert.strictEqual(p.getProperty('TARGET_RABAS_HARIAN'), '99');
  assert.strictEqual(p.getProperty('TIANG_TULIS_BEKU'), 'wo');
  assert.strictEqual(p.getProperty('MYSQL_API_SECRET'), 'rahasia');
  assert.strictEqual(p.getProperty('ATURAN_GARDU_UKUR_2_HARI'), 'YA');
  assert.strictEqual(g.infoVersi_().linkUnduh, 'https://contoh.id/app.apk');
  assert.strictEqual(g.batasPemakaian_().paket, 'WORKSPACE');
});
