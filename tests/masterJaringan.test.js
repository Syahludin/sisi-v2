const test = require('node:test');
const assert = require('node:assert');
const { buatKonteks } = require('./harness');
const { sheetPalsu, kodeError, j, barisJaringan } = require('./gudangUji');

const PROPS = { ENV: 'staging', MASTER_SHEET_ID: 'm', AUTH_SHEET_ID: 'a', KODE_ULP: '16130', ADMIN_EMAIL: 'x@y.z' };

function dunia() {
  const g = buatKonteks(PROPS);
  const buat = sheetPalsu([]);
  const sk = g.skemaHeader_();
  const sheets = {
    m: { db_Jaringan: buat('db_Jaringan', barisJaringan(sk.MASTER_SHEET_ID.db_Jaringan, [['s1', 'TOBOALI 1', 'PMT TOBOALI 1', '', 20, true, 1, '', ''], ['s2', 'TOBOALI 1', 'LBS AIR BARA', 's1', 40, true, 1, '', ''],
      ['s3', 'PAYUNG', 'PMT PAYUNG', '', 20, true, 1, '', '']])) },
    a: { log_Audit: buat('log_Audit', [['waktu', 'user_id', 'username', 'role', 'aksi', 'target', 'detail', 'platform', 'device_id']]) },
  };
  g.SpreadsheetApp = { openById: (id) => ({ getSheetByName: (n) => (sheets[id] || {})[n], insertSheet: (n) => { sheets[id][n] = buat(n, [[]]); return sheets[id][n]; } }) };
  const admin = { userId: 'u-admin', username: '16130.admin', role: 'ADMIN' };
  const H = sk.MASTER_SHEET_ID.db_Jaringan;
  const baris = () => sheets.m.db_Jaringan.data.slice(1).map((b) => Object.fromEntries(H.map((h, i) => [h, b[i]])));
  return { g, admin, baris, simpan: (o) => j(g.simpanSection_(admin, o, 'WEB')).section };
}

test('jaringan: hanya ADMIN / SUPER', () => {
  const x = dunia();
  for (const s of [{ userId: 'p', role: 'PETUGAS' }, { userId: 'e', role: 'ADMIN_ES' }, null]) {
    for (const f of ['getJaringan_', 'simpanSection_', 'setAktifPenyulang_']) assert.strictEqual(kodeError(() => x.g[f](s, {}, 'WEB')), 'AKSES_DITOLAK', f);
  }
});

test('jaringan: section baru (penyulang baru / lama), urutan otomatis, nama unik, induk tanpa putaran, ubah dengan revision, master diperbarui', () => {
  const x = dunia();
  const a = x.simpan({ penyulang: 'toboali 1', section: 'GH Payung' });
  assert.deepStrictEqual([a.penyulang, a.urutan, a.aktif, a.revision], ['TOBOALI 1', 60, true, 1], 'ejaan penyulang lama diikuti, urutan = terbesar + 20');
  assert.match(a.sectionId, /^[0-9a-f-]{36}$/i);
  const b = x.simpan({ penyulang: 'KEPOH', section: 'PMT KEPOH' });
  assert.deepStrictEqual([b.penyulang, b.urutan], ['KEPOH', 20], 'penyulang baru = section pertama');
  assert.strictEqual(kodeError(() => x.simpan({ penyulang: 'TOBOALI 1', section: 'lbs air bara' })), 'NAMA_GANDA');
  assert.strictEqual(kodeError(() => x.simpan({ penyulang: 'PAYUNG', section: 'X', parentSectionId: 's1' })), 'DATA_TIDAK_VALID');
  assert.strictEqual(kodeError(() => x.simpan({ penyulang: 'PAYUNG', section: 'X', parentSectionId: 'zzz' })), 'HULU_TIDAK_VALID');
  assert.strictEqual(kodeError(() => x.simpan({ sectionId: 's1', revision: 1, penyulang: 'TOBOALI 1', section: 'PMT TOBOALI 1', parentSectionId: 's2' })), 'HULU_TIDAK_VALID', 'putaran');
  assert.strictEqual(kodeError(() => x.simpan({ sectionId: 's1', penyulang: 'TOBOALI 1', section: 'X' })), 'FIELD_WAJIB');
  assert.strictEqual(kodeError(() => x.simpan({ sectionId: 's1', revision: 9, penyulang: 'TOBOALI 1', section: 'X' })), 'KONFLIK_REVISION');
  const c = x.simpan({ sectionId: 's2', revision: 1, penyulang: 'TOBOALI 1', section: 'LBS AIR BARA 2', parentSectionId: 's1', aktif: false });
  assert.deepStrictEqual([c.section, c.aktif, c.revision, c.urutan], ['LBS AIR BARA 2', false, 2, 40]);
  assert.ok(x.g.PropertiesService.getScriptProperties().getProperty('MASTER_REVISI'));
  const daftar = j(x.g.getJaringan_(x.admin, {}));
  assert.strictEqual(daftar.section.length, 5, 'nonaktif ikut tampil');
});

test('jaringan: aktif / nonaktif penyulang = semua section-nya sekaligus', () => {
  const x = dunia();
  assert.deepStrictEqual(j(x.g.setAktifPenyulang_(x.admin, { penyulang: 'TOBOALI 1', aktif: false }, 'WEB')), { penyulang: 'TOBOALI 1', aktif: false, jumlah: 2 });
  assert.deepStrictEqual(x.baris().map((r) => r.aktif), [false, false, true]);
  assert.strictEqual(j(x.g.setAktifPenyulang_(x.admin, { penyulang: 'TOBOALI 1', aktif: false }, 'WEB')).jumlah, 0, 'ulang = tidak ada perubahan');
  assert.strictEqual(j(x.g.setAktifPenyulang_(x.admin, { penyulang: 'TOBOALI 1', aktif: true }, 'WEB')).jumlah, 2);
  assert.strictEqual(kodeError(() => x.g.setAktifPenyulang_(x.admin, { penyulang: 'ASING', aktif: true }, 'WEB')), 'PENYULANG_TIDAK_DIKENAL');
});

test('jaringan: kolom GI / kode / pemutus (19 Nov 2026) = kapital, kode 2 digit, No otomatis, tidak dikirim = isi lama tetap', () => {
  const x = dunia();
  const H = x.g.DB_JARINGAN_HEADER_;
  assert.deepStrictEqual(j(H.slice(0, 9)), ['No', 'gi', 'kode_gi', 'penyulang', 'kode_penyulang', 'section', 'kode_section', 'jenis_pemutus', 'nama_pemutus']);
  const a = x.simpan({ penyulang: 'PAYUNG', section: 'LBS BARU', gi: 'toboali', jenisPemutus: 'lbs', namaPemutus: 'lbs baru 1', kodeGi: '7', kodePenyulang: '03', kodeSection: '1' });
  assert.deepStrictEqual([a.gi, a.jenisPemutus, a.namaPemutus, a.kodeGi, a.kodePenyulang, a.kodeSection, a.no], ['TOBOALI', 'LBS', 'LBS BARU 1', '07', '03', '01', 1]);
  const r = x.baris().find((b) => b.section === 'LBS BARU');
  assert.deepStrictEqual([r.No, r.gi, r.kode_gi, r.kode_section, r.jenis_pemutus, r.nama_pemutus], [1, 'TOBOALI', '07', '01', 'LBS', 'LBS BARU 1']);
  // koreksi tanpa mengirim kolom baru: isi lama tetap; kirim sebagian: hanya itu yang berubah
  x.simpan({ sectionId: a.sectionId, revision: 1, penyulang: 'PAYUNG', section: 'LBS BARU', urutan: 30 });
  assert.deepStrictEqual(x.baris().find((b) => b.section === 'LBS BARU').gi, 'TOBOALI');
  x.simpan({ sectionId: a.sectionId, revision: 2, penyulang: 'PAYUNG', section: 'LBS BARU', jenisPemutus: 'pmt' });
  const s = x.baris().find((b) => b.section === 'LBS BARU');
  assert.deepStrictEqual([s.jenis_pemutus, s.nama_pemutus, s.kode_gi], ['PMT', 'LBS BARU 1', '07']);
  assert.strictEqual(kodeError(() => x.simpan({ penyulang: 'PAYUNG', section: 'Y', kodeGi: '123' })), 'TERLALU_PANJANG');
  assert.strictEqual(kodeError(() => x.simpan({ penyulang: 'PAYUNG', section: 'Y', kodeSection: 'AB' })), 'FORMAT_SALAH');
});

test('jaringan: OwnerId + External Reference disusun dari kode db_Jaringan (kode ULP wajib, kode kosong tidak ditebak)', () => {
  const x = dunia();
  const baris = { kode_gi: '7', kode_penyulang: '03', kode_section: '12', jenis_pemutus: 'pmt', nama_pemutus: 'pmt tb 01' };
  x.g.OWNER_ID_ULP_ = '';
  assert.strictEqual(x.g.ownerIdDariBaris_(baris), null, 'kode ULP belum diisi = tidak disusun');
  x.g.OWNER_ID_ULP_ = '16130';
  assert.deepStrictEqual(j(x.g.ownerIdDariBaris_(baris)), { ownerId: '07161300312', externalReference: 'SECTION - PMT - PMT TB 01' });
  assert.deepStrictEqual(j(x.g.ownerIdDariBaris_({ ...baris, jenis_pemutus: '', nama_pemutus: '' })), { ownerId: '07161300312', externalReference: 'SECTION' });
  assert.strictEqual(x.g.ownerIdDariBaris_({ ...baris, kode_penyulang: '' }), null);
  // lewat pencari OwnerId gardu: kode db_Jaringan lebih dulu
  x.simpan({ sectionId: 's1', revision: 1, penyulang: 'TOBOALI 1', section: 'PMT TOBOALI 1', kodeGi: '7', kodePenyulang: '3', kodeSection: '12', jenisPemutus: 'pmt', namaPemutus: 'pmt tb 01' });
  assert.deepStrictEqual(j(x.g.ownerIdGardu_('TOBOALI 1', 'PMT TOBOALI 1', 's1')), { ditemukan: true, ownerId: '07161300312', externalReference: 'SECTION - PMT - PMT TB 01', pesan: 'OwnerId dari kode db_Jaringan.' });
});

test('jaringan: ADMIN_rombakDbJaringan menyisipkan kolom baru menurut nama, isi ikut kolomnya, No diisi, aman diulang, kolom asing = batal', () => {
  const x = dunia();
  const buat = sheetPalsu([]);
  const lama = x.g.skemaHeader_().MASTER_SHEET_ID.db_Jaringan.filter((h) => !['No', 'gi', 'kode_gi', 'kode_penyulang', 'kode_section', 'jenis_pemutus', 'nama_pemutus'].includes(h));
  assert.deepStrictEqual(j(lama), ['penyulang', 'section', 'section_id', 'parent_section_id', 'urutan', 'aktif', 'revision', 'diubah_pada', 'diubah_oleh']);
  const isi = (h) => 'v:' + h;
  const sheets = { m: { db_Jaringan: buat('db_Jaringan', [lama.slice(), lama.map(isi), lama.map(isi)]) } };
  x.g.SpreadsheetApp = { openById: (id) => ({ getSheetByName: (n) => (sheets[id] || {})[n] }) };
  x.g.pastikanPemilik_ = () => {};
  const H = x.g.DB_JARINGAN_HEADER_;
  const r = j(x.g.ADMIN_rombakDbJaringan());
  assert.deepStrictEqual([r.status, r.baris, r.nomorBaru], ['OK', 2, 2]);
  const d = sheets.m.db_Jaringan.data;
  assert.deepStrictEqual(j(d[0]), j(H));
  for (const h of lama) assert.strictEqual(d[1][H.indexOf(h)], isi(h), h);
  assert.deepStrictEqual([d[1][0], d[2][0]], [1, 2]);
  assert.strictEqual(d[1][H.indexOf('gi')], '');
  assert.strictEqual(j(x.g.ADMIN_rombakDbJaringan()).status, 'SUDAH');
  assert.deepStrictEqual([sheets.m.db_Jaringan.data[1][0], sheets.m.db_Jaringan.data[2][0]], [1, 2], 'nomor tidak berubah saat diulang');
  sheets.m.db_Jaringan = buat('db_Jaringan', [[...lama, 'Kolom Asing'], [...lama.map(isi), 'x']]);
  const sebelum = JSON.stringify(sheets.m.db_Jaringan.data);
  assert.strictEqual(j(x.g.ADMIN_rombakDbJaringan()).status, 'BATAL');
  assert.strictEqual(JSON.stringify(sheets.m.db_Jaringan.data), sebelum);
});
