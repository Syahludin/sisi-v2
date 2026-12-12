/**
 * Master data pilihan jenis pekerjaan + jenis temuan dari halaman Pengaturan web (0207_Master_Pilihan.js).
 * Tes dulu: peran (ADMIN / SUPER, WEB saja), aturan per modul (ROW diameter, YANDAL bobot, HARTEK kolom opsional),
 * nama dobel, urutan, aktif, tanpa hapus, salinan Hostinger ikut, revisi master HP naik.
 */
const assert = require('node:assert');
const test = require('node:test');
const { buatKonteks } = require('./harness');
const { sheetPalsu, PROPS } = require('./gudangUji');

const j = (x) => JSON.parse(JSON.stringify(x));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function dunia() {
  const h = buatKonteks({ ...PROPS });
  const log = [];
  const buat = sheetPalsu(log);
  const sk = h.skemaHeader_().MASTER_SHEET_ID;
  const hdrP = sk.db_Jenis_Pekerjaan.slice();
  const p = (o) => hdrP.map((k) => (k in o ? o[k] : ''));
  const sheets = { m: {}, a: {} };
  sheets.m.db_Jenis_Pekerjaan = buat('db_Jenis_Pekerjaan', [hdrP,
    p({ jenis_id: 'r1', modul: 'ROW', nama: 'Rabas', satuan: 'Btg', diameter_min: 0, diameter_max: 25, urutan: 1, aktif: true }),
    p({ jenis_id: 'r2', modul: 'ROW', nama: 'Tebang Sedang', satuan: 'Btg', diameter_min: 25, diameter_max: 50, urutan: 2, aktif: true }),
    p({ jenis_id: 'h1', modul: 'HARTEK', nama: 'Ganti Isolator', satuan: 'Bh', jenis_pekerjaan: 'Rutin', kolom_gaspol: 'Isolator', urutan: 1, aktif: true }),
    p({ jenis_id: 'h2', modul: 'HARTEK', nama: 'Pasang Cross Arm', satuan: 'Bh', urutan: 2, aktif: true }),
    p({ jenis_id: 'y1', modul: 'YANDAL', nama: 'Perbaikan Kabel Putus', bobot: 3, urutan: 1, aktif: true }),
    p({ jenis_id: 'y2', modul: 'YANDAL', nama: 'Lain - Lain', bobot: '', urutan: 9, aktif: true })]);
  const hdrT = h.INSJAR_MASTER_HEADER_.db_Jenis_Temuan.slice();
  const t = (o) => hdrT.map((k) => (k in o ? o[k] : ''));
  sheets.m.db_Jenis_Temuan = buat('db_Jenis_Temuan', [hdrT,
    t({ nomor: 1, jenis_temuan: 'Isolator pecah', objek_inspeksi: 'Jaringan', tier_inspeksi: 'Tier 1;Tier 2', urutan: 1, aktif: true, jenis_temuan_id: 'jt-1', satuan: 'Bh' }),
    t({ nomor: 2, jenis_temuan: 'Pintu gardu rusak', objek_inspeksi: 'Gardu', tier_inspeksi: '', urutan: 2, aktif: true, jenis_temuan_id: 'jt-2', satuan: 'Bh' })]);
  sheets.a.log_Audit = buat('log_Audit', [['waktu', 'user_id', 'username', 'role', 'aksi', 'target', 'detail', 'platform', 'device_id']]);
  h.SpreadsheetApp = { openById: (id) => { const bag = sheets[id] || {}; return { getSheetByName: (n) => bag[n] || null }; } };
  const dorong = [];
  h.dorongMasterInspeksi_ = (tab) => { dorong.push(tab); };
  const admin = { userId: 'u1', username: '16130.admin', role: 'ADMIN', jenisTim: '', timId: '' };
  const baris = (nama) => { const d = sheets.m[nama].data; return d.slice(1).map((r) => Object.fromEntries(d[0].map((k, i) => [k, r[i]]))); };
  return { h, sheets, admin, dorong, baris, log };
}

test('peran: hanya ADMIN / SUPER dari WEB; petugas, ADMIN_ES, dan MOBILE ditolak di semua aksi', () => {
  const x = dunia();
  const aksi = [['getMasterPilihan_', { jenis: 'temuan' }], ['simpanMasterPilihan_', { jenis: 'temuan', nama: 'X', objek: 'Jaringan', satuan: 'Bh' }],
    ['aturUrutanMasterPilihan_', { jenis: 'temuan', kunci: 'jt-1', arah: 'turun' }], ['aktifMasterPilihan_', { jenis: 'temuan', kunci: 'jt-1', aktif: false }]];
  for (const [fn, d] of aksi) {
    for (const [sesi, pf] of [[{ ...x.admin, role: 'PETUGAS' }, 'WEB'], [{ ...x.admin, role: 'ADMIN_ES' }, 'WEB'], [x.admin, 'MOBILE']]) {
      assert.throws(() => x.h[fn](sesi, d, pf), (e) => e.kode === 'AKSES_DITOLAK', fn + ' ' + sesi.role + '/' + pf);
    }
    assert.doesNotThrow(() => x.h[fn]({ ...x.admin, role: 'SUPER' }, d, 'WEB'), fn + ' SUPER');
  }
});

test('getMasterPilihan_: pekerjaan semua modul + temuan, bentuk baris, jenis asing ditolak', () => {
  const x = dunia();
  const p = j(x.h.getMasterPilihan_(x.admin, { jenis: 'pekerjaan' }, 'WEB'));
  assert.strictEqual(p.baris.length, 6);
  assert.deepStrictEqual(p.baris.find((b) => b.kunci === 'r2'), { kunci: 'r2', modul: 'ROW', nama: 'Tebang Sedang', satuan: 'Btg', diameterMin: 25, diameterMax: 50, bobot: '', jenisPekerjaan: '', kolomGaspol: '', urutan: 2, aktif: true });
  const t = j(x.h.getMasterPilihan_(x.admin, { jenis: 'temuan' }, 'WEB'));
  assert.deepStrictEqual(t.baris[0].objek, ['Jaringan']);
  assert.deepStrictEqual(t.baris[0].tier, ['Tier 1', 'Tier 2']);
  assert.deepStrictEqual(t.baris[1].tier, [], 'kosong = semua tier');
  assert.throws(() => x.h.getMasterPilihan_(x.admin, { jenis: 'lain' }, 'WEB'), (e) => e.kode === 'PILIHAN_TIDAK_VALID');
});

test('simpan pekerjaan ROW: baris baru (UUID, aktif, urutan terakhir), diameter tumpang tindih / terbalik ditolak, salinan Hostinger + revisi master naik', () => {
  const x = dunia();
  const ok = j(x.h.simpanMasterPilihan_(x.admin, { jenis: 'pekerjaan', modul: 'ROW', nama: 'Tebang Besar', satuan: 'Btg', diameterMin: 50, diameterMax: 200 }, 'WEB'));
  assert.match(ok.kunci, UUID);
  const baru = x.baris('db_Jenis_Pekerjaan').find((r) => r.jenis_id === ok.kunci);
  assert.deepStrictEqual([baru.modul, baru.nama, baru.diameter_min, baru.diameter_max, baru.urutan, baru.aktif], ['ROW', 'Tebang Besar', 50, 200, 3, true]);
  assert.ok(x.dorong.includes('db_Jenis_Pekerjaan'), 'salinan Hostinger ikut (dorongMasterInspeksi_)');
  assert.ok(x.h.PropertiesService.getScriptProperties().getProperty('MASTER_REVISI'), 'HP mengunduh master baru');
  const salah = (d, kode) => assert.throws(() => x.h.simpanMasterPilihan_(x.admin, { jenis: 'pekerjaan', modul: 'ROW', satuan: 'Btg', ...d }, 'WEB'), (e) => e.kode === kode, JSON.stringify(d));
  salah({ nama: 'Tumpang', diameterMin: 10, diameterMax: 30 }, 'MASTER_DIAMETER_TUMPANG');
  salah({ nama: 'Terbalik', diameterMin: 300, diameterMax: 250 }, 'MASTER_DIAMETER_TIDAK_VALID');
  salah({ nama: 'Tanpa diameter' }, 'FIELD_WAJIB');
  salah({ nama: 'rabas', diameterMin: 300, diameterMax: 400 }, 'MASTER_NAMA_DOBEL');
});

test('simpan pekerjaan: YANDAL bobot wajib kecuali Lain - Lain; HARTEK kolom opsional; nama sama boleh di modul lain', () => {
  const x = dunia();
  assert.throws(() => x.h.simpanMasterPilihan_(x.admin, { jenis: 'pekerjaan', modul: 'YANDAL', nama: 'Ganti Fuse' }, 'WEB'), (e) => e.kode === 'MASTER_BOBOT_WAJIB');
  x.h.simpanMasterPilihan_(x.admin, { jenis: 'pekerjaan', modul: 'YANDAL', nama: 'Ganti Fuse', bobot: 2 }, 'WEB');
  x.h.simpanMasterPilihan_(x.admin, { jenis: 'pekerjaan', modul: 'YANDAL', nama: 'Lain  -  Lain 2', bobot: '' }, 'WEB').kunci;
  assert.throws(() => x.h.simpanMasterPilihan_(x.admin, { jenis: 'pekerjaan', modul: 'HARTEK', nama: 'Tarik Kabel' }, 'WEB'), (e) => e.kode === 'MASTER_SATUAN_WAJIB');
  const k = x.h.simpanMasterPilihan_(x.admin, { jenis: 'pekerjaan', modul: 'HARTEK', nama: 'Tarik Kabel', satuan: 'M' }, 'WEB').kunci;
  const r = x.baris('db_Jenis_Pekerjaan').find((b) => b.jenis_id === k);
  assert.deepStrictEqual([r.jenis_pekerjaan, r.kolom_gaspol], ['', '']);
  x.h.simpanMasterPilihan_(x.admin, { jenis: 'pekerjaan', modul: 'HARTEK', nama: 'Rabas', satuan: 'Btg' }, 'WEB');   // sama dengan nama ROW, beda modul
  assert.throws(() => x.h.simpanMasterPilihan_(x.admin, { jenis: 'pekerjaan', modul: 'GARDU', nama: 'X', satuan: 'Bh' }, 'WEB'), (e) => e.kode === 'PILIHAN_TIDAK_VALID');
});

test('ubah pekerjaan: modul tidak bisa dipindah, revision tidak merusak kolom lain, nama sendiri tidak dianggap dobel', () => {
  const x = dunia();
  x.h.simpanMasterPilihan_(x.admin, { jenis: 'pekerjaan', kunci: 'h1', modul: 'HARTEK', nama: 'Ganti Isolator', satuan: 'Bh', jenisPekerjaan: 'Perbaikan', kolomGaspol: 'Isolator' }, 'WEB');
  const r = x.baris('db_Jenis_Pekerjaan').find((b) => b.jenis_id === 'h1');
  assert.deepStrictEqual([r.jenis_pekerjaan, r.nama, r.urutan, r.aktif], ['Perbaikan', 'Ganti Isolator', 1, true]);
  assert.throws(() => x.h.simpanMasterPilihan_(x.admin, { jenis: 'pekerjaan', kunci: 'h1', modul: 'ROW', nama: 'Ganti Isolator', satuan: 'Bh', diameterMin: 300, diameterMax: 400 }, 'WEB'), (e) => e.kode === 'MASTER_MODUL_TETAP');
  assert.throws(() => x.h.simpanMasterPilihan_(x.admin, { jenis: 'pekerjaan', kunci: 'tidak-ada', modul: 'ROW', nama: 'Z', satuan: 'Bh', diameterMin: 300, diameterMax: 400 }, 'WEB'), (e) => e.kode === 'MASTER_TIDAK_ADA');
});

test('simpan temuan: objek wajib, satuan wajib, tier kosong = semua, ID UUID + nomor berikutnya, nama dobel ditolak', () => {
  const x = dunia();
  const d = { jenis: 'temuan', nama: 'Tiang miring', objek: 'Jaringan', tier: 'Tier 1', satuan: 'Tiang' };
  const k = x.h.simpanMasterPilihan_(x.admin, d, 'WEB').kunci;
  assert.match(k, UUID);
  const r = x.baris('db_Jenis_Temuan').find((b) => b.jenis_temuan_id === k);
  assert.deepStrictEqual([r.nomor, r.jenis_temuan, r.objek_inspeksi, r.tier_inspeksi, r.satuan, r.urutan, r.aktif], [3, 'Tiang miring', 'Jaringan', 'Tier 1', 'Tiang', 3, true]);
  assert.ok(x.dorong.includes('db_Jenis_Temuan'));
  const salah = (o, kode) => assert.throws(() => x.h.simpanMasterPilihan_(x.admin, { ...d, ...o }, 'WEB'), (e) => e.kode === kode, JSON.stringify(o));
  salah({ nama: 'ISOLATOR   pecah' }, 'MASTER_NAMA_DOBEL');
  salah({ nama: 'B', objek: '' }, 'MASTER_OBJEK_WAJIB');
  salah({ nama: 'B', objek: 'Menara' }, 'PILIHAN_TIDAK_VALID');
  salah({ nama: 'B', tier: 'Tier 9' }, 'PILIHAN_TIDAK_VALID');
  salah({ nama: 'B', satuan: '' }, 'MASTER_SATUAN_WAJIB');
  x.h.simpanMasterPilihan_(x.admin, { ...d, nama: 'Semua tier', objek: 'Jaringan,Gardu', tier: '' }, 'WEB');
  const s = x.baris('db_Jenis_Temuan').find((b) => b.jenis_temuan === 'Semua tier');
  assert.deepStrictEqual([s.objek_inspeksi, s.tier_inspeksi], ['Jaringan;Gardu', '']);
  const info = j(x.h.getMasterPilihan_(x.admin, { jenis: 'temuan' }, 'WEB')).baris.find((b) => b.nama === 'Semua tier');
  assert.deepStrictEqual(info.objek, ['Jaringan', 'Gardu']);
});

test('aktif: nonaktif tidak menghapus baris; aktifkan ROW yang tumpang tindih ditolak; baris temuan tampil di master HP hanya bila aktif', () => {
  const x = dunia();
  const n0 = x.baris('db_Jenis_Pekerjaan').length;
  x.h.aktifMasterPilihan_(x.admin, { jenis: 'pekerjaan', kunci: 'r1', aktif: false }, 'WEB');
  assert.strictEqual(x.baris('db_Jenis_Pekerjaan').length, n0);
  assert.strictEqual(x.baris('db_Jenis_Pekerjaan').find((b) => b.jenis_id === 'r1').aktif, false);
  x.h.simpanMasterPilihan_(x.admin, { jenis: 'pekerjaan', modul: 'ROW', nama: 'Rabas Baru', satuan: 'Btg', diameterMin: 0, diameterMax: 20 }, 'WEB');
  assert.throws(() => x.h.aktifMasterPilihan_(x.admin, { jenis: 'pekerjaan', kunci: 'r1', aktif: true }, 'WEB'), (e) => e.kode === 'MASTER_DIAMETER_TUMPANG');
  x.h.aktifMasterPilihan_(x.admin, { jenis: 'temuan', kunci: 'jt-1', aktif: false }, 'WEB');
  assert.ok(!j(x.h.jenisTemuanAktifInsJar_('Jaringan', '')).some((z) => z.jenisTemuanId === 'jt-1'));
});

test('urutan: naik / turun menukar dengan tetangga dalam grup yang sama (modul), batas ujung diam', () => {
  const x = dunia();
  const urut = (modul) => j(x.h.getMasterPilihan_(x.admin, { jenis: 'pekerjaan' }, 'WEB')).baris.filter((b) => b.modul === modul).sort((a, b) => a.urutan - b.urutan).map((b) => b.kunci);
  assert.deepStrictEqual(urut('HARTEK'), ['h1', 'h2']);
  x.h.aturUrutanMasterPilihan_(x.admin, { jenis: 'pekerjaan', kunci: 'h2', arah: 'naik' }, 'WEB');
  assert.deepStrictEqual(urut('HARTEK'), ['h2', 'h1']);
  x.h.aturUrutanMasterPilihan_(x.admin, { jenis: 'pekerjaan', kunci: 'h2', arah: 'naik' }, 'WEB');   // sudah paling atas
  assert.deepStrictEqual(urut('HARTEK'), ['h2', 'h1']);
  assert.deepStrictEqual(urut('ROW'), ['r1', 'r2'], 'grup lain tidak berubah');
  x.h.aturUrutanMasterPilihan_(x.admin, { jenis: 'temuan', kunci: 'jt-1', arah: 'turun' }, 'WEB');
  const t = j(x.h.getMasterPilihan_(x.admin, { jenis: 'temuan' }, 'WEB')).baris.sort((a, b) => a.urutan - b.urutan).map((b) => b.kunci);
  assert.deepStrictEqual(t, ['jt-2', 'jt-1']);
});

test('audit: simpan dan ubah aktif dicatat di log_Audit tanpa mencetak seluruh baris', () => {
  const x = dunia();
  x.h.simpanMasterPilihan_(x.admin, { jenis: 'temuan', nama: 'Uji audit', objek: 'Jaringan', satuan: 'Bh' }, 'WEB');
  x.h.aktifMasterPilihan_(x.admin, { jenis: 'temuan', kunci: 'jt-1', aktif: false }, 'WEB');
  const a = x.sheets.a.log_Audit.data.slice(1).map((r) => r[4]);
  assert.deepStrictEqual(a, ['simpanMasterPilihan', 'aktifMasterPilihan']);
});
