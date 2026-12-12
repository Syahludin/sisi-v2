/**
 * Inspeksi / hartek / temuan / WO di Hostinger (docs/superpowers/plans/2026-11-25-inspeksi-hartek-hostinger.md): uji API PHP
 * hosting/sisi-api/inspeksi.php dengan server PHP bawaan + SQLite. Butuh PHP 8.3 + pdo_sqlite:
 * PHP_BIN=<path php> node --test tests/inspeksi-php.test.js (tanpa PHP_BIN = dilewati).
 */
const assert = require('assert');
const test = require('node:test');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { buatKonteks } = require('./harness');

const PHP = process.env.PHP_BIN;
const SKIP = !PHP && 'PHP_BIN tidak diatur';
const RHS = 'k'.repeat(48);
const PORT = 20000 + Math.floor(Math.random() * 1000);
const DASAR = 'http://127.0.0.1:' + PORT;
const API = path.join(__dirname, '..', 'hosting', 'sisi-api');

function tiket(isi, rahasia = RHS) {
  const b = Buffer.from(JSON.stringify(isi)).toString('base64url');
  return b + '.' + crypto.createHmac('sha256', rahasia).update('tiket.' + b).digest('hex');
}
const sekarang = () => Math.floor(Date.now() / 1000);
const isiTiket = (o = {}) => ({ u: 'u-1', role: 'ADMIN', m: ['OPS_HARTEK_INPUT'], t: ['OPS_HARTEK_INPUT'], env: 'staging', exp: sekarang() + 3600, ...o });

async function panggil(aksi, data, t, opsi = {}) {
  const h = { 'Content-Type': 'application/json' };
  if (t !== null) h['X-SiSi-Tiket'] = t === undefined ? tiket(isiTiket()) : t;
  const r = await fetch(DASAR + '/inspeksi.php', { method: opsi.metode || 'POST', headers: h, body: opsi.metode === 'GET' ? undefined : (opsi.mentah ?? JSON.stringify({ action: aksi, data: data || {} })) });
  const teks = await r.text();
  let j = null;
  try { j = JSON.parse(teks); } catch { /* bukan JSON */ }
  return { http: r.status, j, header: r.headers, teks };
}

function phpKode(kode, env) {
  return execFileSync(PHP, ['-r', kode], { env: { ...process.env, ...env }, encoding: 'utf8' });
}

let srv, dir, cfg, dbFile, fotoDir;

test.before(async () => {
  if (SKIP) return;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sisi-ins-'));
  cfg = path.join(dir, 'config.php');
  dbFile = path.join(dir, 'db.sqlite').split(path.sep).join('/');
  fotoDir = path.join(dir, 'foto');
  fs.writeFileSync(cfg, `<?php return ['env' => 'staging', 'rahasia' => '${RHS}', 'dsn' => 'sqlite:${dbFile}', 'foto_dir' => '${fotoDir.split(path.sep).join('/')}'];`);
  srv = spawn(PHP, ['-S', '127.0.0.1:' + PORT, '-t', API], { env: { ...process.env, SISI_API_CONFIG: cfg }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { await fetch(DASAR + '/status.php'); return; } catch { await new Promise((r) => setTimeout(r, 100)); } }
});
test.after(() => { if (srv) srv.kill(); });

test.beforeEach(() => {
  if (SKIP || !dbFile || !fs.existsSync(dbFile)) return;
  try { execFileSync(PHP, ['-r', `$p = new PDO('sqlite:${dbFile}'); try { $p->exec('DELETE FROM tiang_laju'); } catch (Throwable $e) {}`]); } catch { /* tabel belum ada */ }
});

test('inspeksi pintu: tanpa tiket 401, env salah / tanda salah / kedaluwarsa 401', { skip: SKIP }, async () => {
  assert.strictEqual((await panggil('inspeksiStatus', {}, null)).http, 401);
  assert.strictEqual((await panggil('inspeksiStatus', {}, tiket(isiTiket({ env: 'production' })))).j.kode, 'TIKET_TIDAK_VALID');
  assert.strictEqual((await panggil('inspeksiStatus', {}, tiket(isiTiket(), 'x'.repeat(48)))).j.kode, 'TIKET_TIDAK_VALID');
  assert.strictEqual((await panggil('inspeksiStatus', {}, tiket(isiTiket({ exp: sekarang() - 5 })))).j.kode, 'TIKET_KEDALUWARSA');
});

test('inspeksi pintu: menu tidak ada 403, action tak dikenal 400, GET 405, JSON rusak 400', { skip: SKIP }, async () => {
  assert.deepStrictEqual((({ http, j }) => [http, j.kode])(await panggil('inspeksiStatus', {}, tiket(isiTiket({ m: ['OPS_LAIN'] })))), [403, 'AKSES_DITOLAK']);
  assert.deepStrictEqual((({ http, j }) => [http, j.kode])(await panggil('tidakAda', {})), [400, 'AKSI_TIDAK_DIKENAL']);
  assert.strictEqual((await panggil('inspeksiStatus', {}, undefined, { metode: 'GET' })).http, 405);
  assert.deepStrictEqual((({ http, j }) => [http, j.kode])(await panggil('', {}, undefined, { mentah: '{rusak' })), [400, 'DATA_TIDAK_VALID']);
});

test('inspeksi pintu: no-store, tabel ins_* terbuat sekali, tiket user tercabut 401, rem laju 429 sesudah 120 per menit', { skip: SKIP }, async () => {
  const r = await panggil('inspeksiStatus', {});
  assert.strictEqual(r.http, 200);
  assert.match(r.header.get('cache-control'), /no-store/);
  const tabel = Object.keys(r.j.data.tabel);
  for (const t of ['ins_hartek_header', 'ins_hartek_grounding', 'ins_jar_realisasi', 'ins_du_pengukuran', 'ins_temuan', 'ins_tindak_lanjut', 'ins_wo_riwayat', 'ins_wo_ganda', 'ins_salinan_master']) {
    assert.ok(tabel.includes(t), t);
  }
  assert.ok(Object.entries(r.j.data.tabel).every(([, n]) => n === 0), 'semua kosong');
  phpKode(`$p = new PDO('sqlite:${dbFile}'); $p->exec("INSERT INTO tiang_cabut (user_id, sejak) VALUES ('u-cabut', '2026-11-25T00:00:00.000Z')");`);
  assert.deepStrictEqual((({ http, j }) => [http, j.kode])(await panggil('inspeksiStatus', {}, tiket(isiTiket({ u: 'u-cabut' })))), [401, 'TIKET_DICABUT']);
  phpKode(`$p = new PDO('sqlite:${dbFile}'); $p->exec("INSERT OR REPLACE INTO tiang_laju (user_id, menit, jumlah) VALUES ('u-ramai', " . intdiv(time(), 60) . ", 120)");`);
  assert.deepStrictEqual((({ http, j }) => [http, j.kode])(await panggil('inspeksiStatus', {}, tiket(isiTiket({ u: 'u-ramai' })))), [429, 'TERLALU_SERING']);
});

test('inspeksi skema: kolom tiap tabel = header tab Apps Script tanpa kolom nomor, ditambah urut; kunci utama = id baris', { skip: SKIP }, async () => {
  await panggil('inspeksiStatus', {});
  const g = buatKonteks({});
  const du = g.headerInsDu_();
  const harapan = {
    ins_hartek_header: g.HARTEK_HEADER_.db_Hartek_Header, ins_hartek_penyulanggardu: g.HARTEK_HEADER_.db_Hartek_PenyulangGardu,
    ins_hartek_pekerjaan: g.HARTEK_HEADER_.db_Hartek_Pekerjaan, ins_hartek_material: g.HARTEK_HEADER_.db_Hartek_Material,
    ins_hartek_grounding: g.HARTEK_HEADER_.db_Hartek_Grounding, ins_hartek_pemerataanbeban: g.HARTEK_HEADER_.db_Hartek_PemerataanBeban,
    ins_jar_header: g.INSJAR_HEADER_.insjar_header, ins_jar_realisasi: g.INSJAR_HEADER_.insjar_realisasi,
    ins_du_header: du.db_insdu_header, ins_du_realisasi: du.db_insdu_realisasi, ins_du_pengukuran: du.db_insdu_pengukuran,
    ins_temuan: g.TEMUAN_HEADER_.db_temuan_inspeksi, ins_tindak_lanjut: g.TEMUAN_HEADER_.db_temuan_tindak_lanjut,
    ins_wo_riwayat: g.TEMUAN_HEADER_.db_wo_riwayat, ins_wo_ganda: g.TEMUAN_HEADER_.db_wo_ganda,
  };
  const kunci = { ins_hartek_header: 'header_id', ins_hartek_penyulanggardu: 'pg_id', ins_hartek_pekerjaan: 'pekerjaan_id', ins_hartek_material: 'material_id',
    ins_hartek_grounding: 'grounding_id', ins_hartek_pemerataanbeban: 'pemerataan_id', ins_jar_header: 'header_id', ins_jar_realisasi: 'realisasi_id',
    ins_du_header: 'header_id', ins_du_realisasi: 'realisasi_id', ins_du_pengukuran: 'pengukuran_id', ins_temuan: 'temuan_id', ins_tindak_lanjut: 'tl_id',
    ins_wo_riwayat: 'riwayat_id', ins_wo_ganda: 'ganda_id' };
  const ada = JSON.parse(phpKode(`$p = new PDO('sqlite:${dbFile}'); $o = [];
    foreach (${JSON.stringify(Object.keys(harapan))} as $t) { $o[$t] = $p->query("PRAGMA table_info($t)")->fetchAll(PDO::FETCH_ASSOC); }
    echo json_encode($o);`));
  for (const [t, header] of Object.entries(harapan)) {
    const kolom = ada[t].map((c) => c.name);
    assert.deepStrictEqual(kolom, [...Array.from(header).filter((h) => h !== 'nomor'), 'urut'], t);
    assert.deepStrictEqual(ada[t].filter((c) => c.pk).map((c) => c.name), [kunci[t]], t + ' kunci utama');
  }
});

// ---------------------------------------------------------------------------------------------------------------------------
// Task 2: impor_inspeksi.php
// ---------------------------------------------------------------------------------------------------------------------------

async function kirimTanda(jalur, isi, opsi = {}) {
  const body = JSON.stringify(isi);
  const waktu = String(opsi.waktu ?? sekarang());
  const sha = crypto.createHash('sha256').update(body).digest('hex');
  const tanda = opsi.tanda ?? crypto.createHmac('sha256', RHS).update(waktu + '.' + sha).digest('hex');
  const r = await fetch(DASAR + '/' + jalur, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-SiSi-Waktu': waktu, 'X-SiSi-Tanda': tanda }, body });
  return { http: r.status, j: await r.json() };
}
const garisMiring = (x) => x.split(path.sep).join('/');
const sql = (q) => JSON.parse(phpKode(`$p = new PDO('sqlite:${garisMiring(dbFile)}'); echo json_encode($p->query(${JSON.stringify(q)})->fetchAll(PDO::FETCH_ASSOC));`));
const HDR = (id, o = {}) => ({ kode_header: 'HTK-' + id, tanggal: '2026-11-25T00:00:00.000Z', tim: 'Hartek 1', header_id: id, tim_id: 't1', status: 'AKTIF', revision: 1, ...o });

test('impor: tanpa tanda HMAC 401, tanda salah 401, tabel tak dikenal 400', { skip: SKIP }, async () => {
  const isi = { tabel: 'ins_hartek_header', baris: [HDR('h1')] };
  assert.strictEqual((await kirimTanda('impor_inspeksi.php', isi, { tanda: 'x'.repeat(64) })).http, 401);
  assert.strictEqual((await kirimTanda('impor_inspeksi.php', isi, { waktu: sekarang() - 9999 })).http, 401);
  assert.strictEqual((await kirimTanda('impor_inspeksi.php', { tabel: 'tiang_tiang', baris: [] })).http, 400);
});

test('impor: dua kali impor data sama -> jumlah baris tetap; urut mengikuti urutAwal; perubahan menimpa; angka jadi angka', { skip: SKIP }, async () => {
  const baris = [HDR('h1'), HDR('h2', { km_awal: 12.5, revision: 3 })];
  const a = await kirimTanda('impor_inspeksi.php', { tabel: 'ins_hartek_header', baris, urutAwal: 10 });
  assert.deepStrictEqual([a.http, a.j.data.ditulis, a.j.data.ditolak], [200, 2, []]);
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_hartek_header', baris, urutAwal: 10 });
  assert.strictEqual(sql('SELECT COUNT(*) AS n FROM ins_hartek_header')[0].n, 2);
  assert.deepStrictEqual(sql('SELECT header_id, urut, revision FROM ins_hartek_header ORDER BY urut').map((r) => [r.header_id, r.urut, r.revision]), [['h1', 10, 1], ['h2', 11, 3]]);
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_hartek_header', baris: [HDR('h1', { tim: 'Hartek 9' })] });
  assert.strictEqual(sql("SELECT tim FROM ins_hartek_header WHERE header_id = 'h1'")[0].tim, 'Hartek 9');
});

test('impor: id berbentuk notasi ilmiah / angka / kosong pada baris berisi ditolak dengan alasan; baris kosong total dilewati (Review Focus 6)', { skip: SKIP }, async () => {
  const r = await kirimTanda('impor_inspeksi.php', { tabel: 'ins_temuan', baris: [
    { temuan_id: '1.2E+15', kode_temuan: 'a' }, { temuan_id: 123456, kode_temuan: 'b' }, { temuan_id: '', kode_temuan: 'c' }, { temuan_id: '', kode_temuan: '' },
    { temuan_id: 'tmn-1', kode_temuan: 'ok', foto_temuan_link: 'https://drive.google.com/file/d/abc/view', foto_temuan_file_id: 'abc', lat: '-3.1', jumlah_pekerjaan: 2 },
  ] });
  assert.strictEqual(r.j.data.ditulis, 1);
  assert.deepStrictEqual(r.j.data.ditolak.map((x) => x.baris), [1, 2, 3]);
  assert.ok(r.j.data.ditolak.every((x) => /bukan teks utuh|kosong/.test(x.alasan)), JSON.stringify(r.j.data.ditolak));
  const t = sql("SELECT foto_temuan_link, foto_temuan_file_id, lat, jumlah_pekerjaan FROM ins_temuan WHERE temuan_id = 'tmn-1'")[0];
  assert.deepStrictEqual([t.foto_temuan_link, t.foto_temuan_file_id, Number(t.lat), Number(t.jumlah_pekerjaan)], ['https://drive.google.com/file/d/abc/view', 'abc', -3.1, 2], 'foto lama utuh');
});

test('impor: master masuk ke ins_salinan_master per kunci dan tertimpa saat diimpor ulang', { skip: SKIP }, async () => {
  const baris = [{ tim_id: 't1', nama: 'Hartek 1', aktif: true }, { tim_id: 't2', nama: 'Hartek 2', aktif: false }];
  const r = await kirimTanda('impor_inspeksi.php', { tabel: 'master:db_Tim', kunci: 'tim_id', baris });
  assert.deepStrictEqual([r.http, r.j.data.ditulis], [200, 2]);
  await kirimTanda('impor_inspeksi.php', { tabel: 'master:db_Tim', kunci: 'tim_id', baris: [{ tim_id: 't1', nama: 'Hartek Satu', aktif: true }] });
  const m = sql("SELECT kunci, data FROM ins_salinan_master WHERE tabel = 'db_Tim' ORDER BY kunci").map((x) => [x.kunci, JSON.parse(x.data).nama]);
  assert.deepStrictEqual(m, [['t1', 'Hartek Satu'], ['t2', 'Hartek 2']]);
});

// ---------------------------------------------------------------------------------------------------------------------------
// Task 3: ekspor_inspeksi.php (hitung, tabel berhalaman, arsip foto)
// ---------------------------------------------------------------------------------------------------------------------------

test('ekspor: tanpa tanda 401; hitung = jumlah baris + versi (maks timestamp_update) per tabel', { skip: SKIP }, async () => {
  assert.strictEqual((await kirimTanda('ekspor_inspeksi.php', { jenis: 'hitung' }, { tanda: 'x'.repeat(64) })).http, 401);
  phpKode(`$p = new PDO('sqlite:${garisMiring(dbFile)}'); foreach (['ins_jar_header','ins_jar_realisasi'] as $t) $p->exec("DELETE FROM $t");`);
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_jar_header', baris: [
    { header_id: 'j1', kode_header: 'A', timestamp_update: '2026-11-25T01:00:00.000Z' }, { header_id: 'j2', kode_header: 'B', timestamp_update: '2026-11-25T03:00:00.000Z' }] });
  const r = await kirimTanda('ekspor_inspeksi.php', { jenis: 'hitung' });
  assert.strictEqual(r.http, 200);
  assert.strictEqual(r.j.data.tabel.ins_jar_header, 2);
  assert.strictEqual(r.j.data.tabel.ins_jar_realisasi, 0);
  assert.strictEqual(r.j.data.versi.ins_jar_header, '2|2026-11-25T03:00:00.000Z');
  assert.strictEqual(r.j.data.versi.ins_jar_realisasi, '0|');
});

test('ekspor: tabel berhalaman keyset (urut, id): kolom = header sheet, nomor = urut, halaman habis kursor null', { skip: SKIP }, async () => {
  phpKode(`$p = new PDO('sqlite:${garisMiring(dbFile)}'); $p->exec("DELETE FROM ins_wo_ganda");`);
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_wo_ganda', baris: ['a', 'b', 'c', 'd', 'e'].map((x, i) => ({ nomor: i + 1, ganda_id: 'g' + x, kode_temuan: 'K' + x, tim: 'T' })) });
  const a = await kirimTanda('ekspor_inspeksi.php', { jenis: 'tabel', tabel: 'ins_wo_ganda', batas: 2 });
  assert.deepStrictEqual(a.j.data.baris.map((b) => [b.nomor, b.ganda_id]), [[1, 'ga'], [2, 'gb']]);
  assert.ok(a.j.data.kursor);
  const b = await kirimTanda('ekspor_inspeksi.php', { jenis: 'tabel', tabel: 'ins_wo_ganda', batas: 2, kursor: a.j.data.kursor });
  assert.deepStrictEqual(b.j.data.baris.map((x) => x.ganda_id), ['gc', 'gd']);
  const c = await kirimTanda('ekspor_inspeksi.php', { jenis: 'tabel', tabel: 'ins_wo_ganda', batas: 2, kursor: b.j.data.kursor });
  assert.deepStrictEqual([c.j.data.baris.map((x) => x.ganda_id), c.j.data.kursor], [['ge'], null]);
  assert.deepStrictEqual(Object.keys(a.j.data.baris[0]).slice(0, 3), ['nomor', 'kode_temuan', 'tim'], 'kolom = urutan header sheet, nomor di depan');
  assert.strictEqual((await kirimTanda('ekspor_inspeksi.php', { jenis: 'tabel', tabel: 'tiang_tiang' })).http, 400);
});

test('ekspor: tabel disaring rentang tanggal (dari + sampai), berpadu dengan kursor; tanpa rentang = seluruh tabel; tanggal salah = 400', { skip: SKIP }, async () => {
  phpKode(`$p = new PDO('sqlite:${garisMiring(dbFile)}'); $p->exec("DELETE FROM ins_temuan");`);
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_temuan', baris: [['a', '2026-12-08'], ['b', '2026-12-09'], ['c', '2026-12-09T10:00:00'], ['d', '2026-12-10'], ['e', '']].map(([x, tgl], i) => ({ nomor: i + 1, temuan_id: 'rt-' + x, kode_temuan: 'RT-' + x, tanggal: tgl, revision: 1 })) });
  const cari = (o) => kirimTanda('ekspor_inspeksi.php', { jenis: 'tabel', tabel: 'ins_temuan', ...o });
  const semua = await cari({});
  assert.strictEqual(semua.j.data.baris.length, 5, 'tanpa rentang = seluruh tabel (jalur tarikan 10 menit tidak berubah)');
  const r = await cari({ dari: '2026-12-09', sampai: '2026-12-09' });
  assert.deepStrictEqual(r.j.data.baris.map((b) => b.temuan_id), ['rt-b', 'rt-c'], 'tanggal berjam tetap masuk; kosong tidak');
  const h1 = await cari({ dari: '2026-12-08', sampai: '2026-12-10', batas: 2 });
  assert.deepStrictEqual(h1.j.data.baris.map((b) => b.temuan_id), ['rt-a', 'rt-b']);
  const h2 = await cari({ dari: '2026-12-08', sampai: '2026-12-10', batas: 2, kursor: h1.j.data.kursor });
  assert.deepStrictEqual([h2.j.data.baris.map((b) => b.temuan_id), h2.j.data.kursor], [['rt-c', 'rt-d'], null]);
  assert.strictEqual((await cari({ dari: '09-12-2026', sampai: '2026-12-09' })).http, 400);
  assert.strictEqual((await cari({ dari: '2026-12-09' })).http, 400, 'dari tanpa sampai ditolak');
  kosongkan('ins_temuan');
});

// 10 Des 2026: Rekap Laporan Petugas dari MySQL (inspeksi_rekap.php) — bentuk jawaban sama dengan 0807_Rekap_Petugas.js
const REK = (o = {}) => { const m = ['OPS_REKAP_PETUGAS']; return tiket(isiTiket({ role: 'ADMIN', u: 'adm-1', nm: 'Admin Satu', m, t: m, ...o })); };

test('rekap petugas (PHP): akses hanya ADMIN / ADMIN_ES / SUPER dengan menu OPS_REKAP_PETUGAS; rentang maks 31 hari', { skip: SKIP }, async () => {
  for (const aksi of ['getRekapLaporanInspeksi', 'getRekapTemuanInspeksi']) {
    assert.deepStrictEqual(galatKode(await panggil(aksi, {}, tiket(isiTiket({ role: 'PETUGAS', m: ['OPS_REKAP_PETUGAS'], t: [] })))), [403, 'AKSES_DITOLAK']);
    assert.deepStrictEqual(galatKode(await panggil(aksi, {}, KOR())), [403, 'AKSES_DITOLAK'], 'tanpa menu rekap');
    assert.strictEqual((await panggil(aksi, { dari: '2026-12-09', sampai: '2026-12-09' }, REK({ role: 'ADMIN_ES' }))).http, 200);
    assert.deepStrictEqual(galatKode(await panggil(aksi, { dari: '2026-10-01', sampai: '2026-12-09' }, REK())), [400, 'RENTANG_TERLALU_PANJANG']);
  }
});

test('rekap petugas (PHP): Hartek, Inspeksi Gardu & Jaringan per tim + rincian (sama dengan versi Apps Script), saringan penyulang', { skip: SKIP }, async () => {
  await siapWo();
  kosongkan('ins_hartek_header', 'ins_hartek_penyulanggardu', 'ins_hartek_pekerjaan', 'ins_hartek_material', 'ins_jar_realisasi', 'ins_du_realisasi', 'ins_du_pengukuran', 'ins_tiang', 'ins_temuan');
  const tgl = '2026-12-09';
  const imp = (tabel, baris) => kirimTanda('impor_inspeksi.php', { tabel, baris });
  await imp('ins_hartek_header', [{ header_id: 'hh1', kode_header: 'HAR-001', tanggal: tgl, tim: 'Hartek 01', tim_id: 't-h', km_akhir: 20, revision: 1 }]);
  await imp('ins_hartek_penyulanggardu', [{ pg_id: 'pg1', kode_header: 'HAR-001', kode_pg: 'PG-1', tanggal: tgl, tim: 'Hartek 01', jenis_pekerjaan: 'Gardu', penyulang: 'TOBOALI 1', section: 'TJR', no_gardu: 'TJR 012', revision: 1 }]);
  await imp('ins_hartek_pekerjaan', [
    { pekerjaan_id: 'pk-1', kode_header: 'HAR-001', kode_pg: 'PG-1', tanggal: tgl, jenis_pekerjaan: 'Gardu', penyulang: 'TOBOALI 1', section: 'TJR', no_gardu: 'TJR 012', pekerjaan: 'Ganti FCO', jumlah_pekerjaan: 3, satuan_pekerjaan: 'buah', revision: 1 },
    { pekerjaan_id: 'pk-2', kode_header: 'HAR-001', kode_pg: 'PG-1', tanggal: tgl, jenis_pekerjaan: 'Gardu', penyulang: 'TOBOALI 1', section: 'TJR', no_gardu: 'TJR 012', pekerjaan: 'Bersihkan isolator', jumlah_pekerjaan: 6, satuan_pekerjaan: 'buah', revision: 1 }]);
  await imp('ins_hartek_material', [{ material_id: 'mt-1', kode_header: 'HAR-001', tanggal: tgl, material: 'FCO 200 A', jumlah: 3, satuan: 'buah', pekerjaan_id: 'pk-1', revision: 1 }]);
  await imp('ins_jar_realisasi', [
    { realisasi_id: 'jr1', kode_realisasi: 'IJR-001', tanggal: tgl, tim: 'Inspeksi Jaringan 01', penyulang: 'TOBOALI 1', tier: 'Tier 1', section: 'TJR', total_tiang: 60, jumlah_temuan: 7, panjang_km: 2.98, status_panjang: 'SELESAI', km_awal: 12, km_akhir: 47, ditutup_pada: tgl + 'T16:00:00Z', revision: 1 },
    { realisasi_id: 'jr2', kode_realisasi: 'IJR-002', tanggal: tgl, tim: 'Inspeksi Jaringan 01', penyulang: 'PAYUNG', tier: 'Tier 2', section: 'KRA', total_tiang: 86, jumlah_temuan: 4, panjang_km: 5.93, status_panjang: 'SELESAI', ditutup_pada: tgl + 'T16:10:00Z', revision: 1 }]);
  await imp('ins_tiang', [{ tiang_realisasi_id: 'tr1', kode_realisasi: 'IJR-001', tanggal: tgl, segmen: 'S-04', penyulang: 'TOBOALI 1', revision: 1 }, { tiang_realisasi_id: 'tr2', kode_realisasi: 'IJR-001', tanggal: tgl, segmen: 'S-05', penyulang: 'TOBOALI 1', revision: 1 }]);
  await imp('ins_du_realisasi', [{ realisasi_id: 'rid-1', kode_realisasi: 'IGD-001', tanggal: tgl, tim: 'Inspeksi Gardu 01', no_gardu: 'KRA 004', penyulang: 'TOBOALI 1', section: 'KRA', tier: 'Tier 1', status_ukur: 'LENGKAP', jumlah_temuan: 2, revision: 1 }]);
  await imp('ins_du_pengukuran', [{ pengukuran_id: 'pu1', kode_realisasi: 'IGD-001', tanggal: tgl, realisasi_id: 'rid-1', lwbp_beban_r: 130, lwbp_beban_s: 132, lwbp_beban_t: 128, wbp_beban_r: 118, wbp_beban_s: 110, wbp_beban_t: 112, revision: 1 }]);
  await imp('ins_temuan', [{ temuan_id: 'ht1', kode_temuan: 'TGD.101', tanggal: tgl, penyulang: 'TOBOALI 1', tim_tindak_lanjut: 'Hartek 01', objek_inspeksi: 'Gardu', revision: 1 }]);
  const lap = (o = {}) => panggil('getRekapLaporanInspeksi', { dari: tgl, sampai: tgl, ...o }, REK());
  const h = (await lap()).j.data;
  assert.deepStrictEqual(h.rentang, { dari: tgl, sampai: tgl });
  assert.deepStrictEqual(h.hartek.tim.map((t) => [t.tim, t.pg, t.pekerjaan, t.material, t.materialJenis, t.temuan, t.status]), [['Hartek 01', 1, 2, 1, 1, 1, 'LENGKAP']]);
  const hb = h.hartek.rincian[0].baris;
  assert.deepStrictEqual([hb[0].pg, hb[0].pekerjaan, hb[0].jumlah, hb[0].material, hb[1].material], ['Gardu TJR 012', 'Ganti FCO', 3, 'FCO 200 A ×3', '']);
  const ij = h.inspeksi.jaringan.tim[0];
  assert.deepStrictEqual([ij.tim, ij.realisasi, ij.tiang, Math.round(ij.panjangKmS * 100) / 100, ij.temuan, ij.status], ['Inspeksi Jaringan 01', 2, 146, 8.91, 11, 'SELESAI']);
  assert.strictEqual(h.inspeksi.jaringan.rincian[0].baris.find((b) => b.kode === 'IJR-001').segmen, 'S-04, S-05');
  const gd = h.inspeksi.gardu;
  assert.deepStrictEqual([gd.tim[0].gardu, gd.tim[0].terukur, gd.tim[0].temuan], [1, 1, 2]);
  assert.deepStrictEqual([gd.rincian[0].baris[0].lwbp, gd.rincian[0].baris[0].wbp, gd.rincian[0].baris[0].lokasi], [132, 118, 'TOBOALI 1 · KRA']);
  const p = (await lap({ penyulang: 'payung' })).j.data;
  assert.deepStrictEqual([p.inspeksi.jaringan.tim[0].realisasi, p.inspeksi.gardu.tim.length, p.hartek.tim[0].pekerjaan], [1, 0, 0], 'saringan penyulang tanpa beda huruf (tim Hartek tetap tampil dari header, pekerjaannya tersaring — sama dengan versi Apps Script)');
  const lain = (await lap({ dari: '2026-12-01', sampai: '2026-12-05' })).j.data;
  assert.deepStrictEqual([lain.hartek.tim.length, lain.inspeksi.jaringan.tim.length], [0, 0], 'di luar rentang kosong');
  kosongkan('ins_hartek_header', 'ins_hartek_penyulanggardu', 'ins_hartek_pekerjaan', 'ins_hartek_material', 'ins_jar_realisasi', 'ins_du_realisasi', 'ins_du_pengukuran', 'ins_tiang', 'ins_temuan');
});

test('rekap temuan (PHP): saringan objek / penyulang / jenis / status, ringkasan, jenis tersedia, dan kolom penerusan + tindak lanjut (tim pengerjaan, kode WO, mulai, selesai, pekerjaan, foto) untuk unduhan', { skip: SKIP }, async () => {
  await siapWo();
  kosongkan('ins_temuan', 'ins_tindak_lanjut');
  const tgl = '2026-12-09';
  const imp = (tabel, baris) => kirimTanda('impor_inspeksi.php', { tabel, baris });
  await imp('ins_temuan', [
    { temuan_id: 'tm-1', kode_temuan: 'TGD.001', tanggal: tgl, tim: 'Inspeksi Gardu 01', objek_inspeksi: 'Gardu', no_gardu: 'KRA 004', penyulang: 'TOBOALI 1', section: 'KRA', jenis_temuan: 'FCO putus', deskripsi: 'Fasa S mati', koordinat: '-2.9, 106.5', dibuat_oleh: 'Hendra',
      foto_temuan_file_id: 'F-TMN', status_wo: 'SELESAI', diteruskan_oleh: 'Siti', waktu_diteruskan: tgl + 'T08:00:00Z', tim_tindak_lanjut: 'Hartek 1', jenis_tim_tindak_lanjut: 'HARTEK', dimulai_oleh: 'Iwan', waktu_mulai: tgl + 'T09:00:00Z', diselesaikan_oleh: 'Iwan', waktu_selesai: tgl + 'T11:30:00Z', keterangan_tindak_lanjut: 'Sudah diganti', foto_tl_sesudah_path: 'TL/x_SESUDAH.jpg', revision: 1 },
    { temuan_id: 'tm-2', kode_temuan: 'TGD.002', tanggal: tgl, tim: 'Inspeksi Gardu 01', objek_inspeksi: 'Gardu', penyulang: 'PAYUNG', section: 'PLS', jenis_temuan: 'Arrester rusak', status_wo: '', revision: 1 },
    { temuan_id: 'tm-3', kode_temuan: 'TJR.001', tanggal: tgl, tim: 'Inspeksi Jaringan 01', objek_inspeksi: 'Jaringan', nomor_tiang: 'PLS.0004', penyulang: 'PAYUNG', section: 'PLS', jenis_temuan: 'FCO putus', status_wo: 'TERKIRIM', revision: 1 }]);
  await imp('ins_tindak_lanjut', [
    { tl_id: 'tl-1', temuan_id: 'tm-1', kode_temuan: 'TGD.001', kode_tl: 'TL-TGD.001-1', pekerjaan: 'Ganti FCO', jumlah: 3, satuan: 'buah', status: 'SELESAI', foto_sebelum_file_id: 'F-SEB', foto_pekerjaan_file_id: 'F-KRJ', revision: 1 },
    { tl_id: 'tl-2', temuan_id: 'tm-1', kode_temuan: 'TGD.001', kode_tl: 'TL-TGD.001-2', pekerjaan: 'Kencangkan jumper', jumlah: 6, satuan: 'titik', status: 'TERCATAT', revision: 1 },
    { tl_id: 'tl-3', temuan_id: 'tm-1', kode_temuan: 'TGD.001', kode_tl: 'TL-X', pekerjaan: 'Dibatalkan', status: 'BATAL', revision: 1 }]);
  const cari = (o = {}) => panggil('getRekapTemuanInspeksi', { dari: tgl, sampai: tgl, objek: 'Gardu', ...o }, REK());
  const a = (await cari()).j.data;
  assert.deepStrictEqual(a.baris.map((b) => [b.kodeTemuan, b.statusLabel]), [['TGD.001', 'Selesai'], ['TGD.002', 'Belum diteruskan']]);
  assert.deepStrictEqual(a.ringkas, { total: 2, belum: 1, terkirim: 0, dikerjakan: 0, selesai: 1 });
  assert.deepStrictEqual(a.jenisTersedia, ['Arrester rusak', 'FCO putus']);
  const b = a.baris[0];
  assert.deepStrictEqual([b.timInspeksi, b.objekLokasi, b.koordinat, b.petugas, b.fotoTemuanId], ['Inspeksi Gardu 01', 'Gardu KRA 004', '-2.9, 106.5', 'Hendra', 'F-TMN']);
  assert.deepStrictEqual([b.diteruskanOleh, b.timPengerjaan, b.jenisTim, b.kodeWo, b.dimulaiOleh, b.diselesaikanOleh], ['Siti', 'Hartek 1', 'HARTEK', 'TL-TGD.001-1', 'Iwan', 'Iwan']);
  assert.deepStrictEqual([b.waktuMulai, b.waktuSelesai, b.catatanTl], [tgl + 'T09:00:00Z', tgl + 'T11:30:00Z', 'Sudah diganti']);
  assert.deepStrictEqual([b.pekerjaan, b.jumlahPekerjaan], ['Ganti FCO 3 buah; Kencangkan jumper 6 titik', 2], 'pekerjaan BATAL tidak ikut');
  assert.deepStrictEqual([b.fotoSebelum, b.fotoPekerjaan, b.fotoSesudah], ['F-SEB', 'F-KRJ', 'TL/x_SESUDAH.jpg'], 'id Drive bila ada, selain itu path berkas tindak lanjut');
  assert.deepStrictEqual((await cari({ objek: 'Jaringan' })).j.data.baris.map((x) => [x.kodeTemuan, x.objekLokasi]), [['TJR.001', 'PLS.0004']]);
  assert.deepStrictEqual((await cari({ penyulang: 'payung' })).j.data.baris.map((x) => x.kodeTemuan), ['TGD.002']);
  assert.deepStrictEqual((await cari({ jenisTemuan: 'FCO putus' })).j.data.baris.map((x) => x.kodeTemuan), ['TGD.001']);
  assert.deepStrictEqual((await cari({ status: 'SELESAI' })).j.data.baris.map((x) => x.kodeTemuan), ['TGD.001']);
  assert.deepStrictEqual(galatKode(await cari({ objek: 'Lain' })), [400, 'DATA_TIDAK_VALID']);
  kosongkan('ins_temuan', 'ins_tindak_lanjut');
});

test('arsip foto: daftar foto belum diarsip membawa kode; unduh = isi berkas; tandai mengisi file_id + link tanpa menaikkan revision (Review Focus 1)', { skip: SKIP }, async () => {
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_temuan', baris: [{ temuan_id: 'tmn-f', kode_temuan: 'TMN-9', revision: 4 }] });
  const dirAbs = garisMiring(fotoDir);
  phpKode(`@mkdir('${dirAbs}/TMN', 0755, true); file_put_contents('${dirAbs}/TMN/tmn-f_TEMUAN_ab12cd34.jpg', 'ISI-FOTO');
    $p = new PDO('sqlite:${garisMiring(dbFile)}'); $p->exec("INSERT INTO tiang_foto (pemilik, pemilik_id, slot, path, sha256, bytes, dibuat_pada) VALUES ('TEMUAN', 'tmn-f', 'TEMUAN', 'TMN/tmn-f_TEMUAN_ab12cd34.jpg', '" . hash('sha256', 'ISI-FOTO') . "', 8, '2026-11-25T00:00:00.000Z')");`);
  const d = await kirimTanda('ekspor_inspeksi.php', { jenis: 'foto_belum_diarsip', batas: 10 });
  assert.deepStrictEqual(d.j.data.foto.map((f) => [f.pemilik, f.id, f.slot, f.kode]), [['TEMUAN', 'tmn-f', 'TEMUAN', 'TMN-9']]);
  const u = await kirimTanda('ekspor_inspeksi.php', { jenis: 'foto_unduh', pemilik: 'TEMUAN', id: 'tmn-f', slot: 'TEMUAN' });
  assert.strictEqual(Buffer.from(u.j.data.data, 'base64').toString(), 'ISI-FOTO');
  const t = await kirimTanda('ekspor_inspeksi.php', { jenis: 'foto_tandai', pemilik: 'TEMUAN', id: 'tmn-f', slot: 'TEMUAN', drive_file_id: 'DRV1' });
  assert.strictEqual(t.http, 200);
  const baris = sql("SELECT foto_temuan_file_id, foto_temuan_link, revision FROM ins_temuan WHERE temuan_id = 'tmn-f'")[0];
  assert.deepStrictEqual([baris.foto_temuan_file_id, baris.foto_temuan_link, Number(baris.revision)], ['DRV1', 'https://drive.google.com/file/d/DRV1/view', 4]);
  assert.deepStrictEqual((await kirimTanda('ekspor_inspeksi.php', { jenis: 'foto_belum_diarsip', batas: 10 })).j.data.foto, []);
  assert.strictEqual((await kirimTanda('ekspor_inspeksi.php', { jenis: 'foto_unduh', pemilik: 'TEMUAN', id: 'tidak-ada', slot: 'TEMUAN' })).http, 404);
  assert.strictEqual((await kirimTanda('ekspor_inspeksi.php', { jenis: 'foto_tandai', pemilik: 'TEMUAN', id: 'tmn-f', slot: 'TEMUAN', drive_file_id: '../x' })).http, 400);
});

// ---------------------------------------------------------------------------------------------------------------------------
// Task 4: Hartek (aturan dipindah dari 0701_Hartek.js)
// ---------------------------------------------------------------------------------------------------------------------------

const HARI_INI = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
const YYMMDD = HARI_INI.slice(2, 4) + HARI_INI.slice(5, 7) + HARI_INI.slice(8, 10);
const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][new Date(new Date(HARI_INI + 'T00:00:00+07:00').getTime() + 7 * 3600e3).getUTCDay()];
const petugas = (o = {}) => tiket(isiTiket({ role: 'PETUGAS', u: 'p-1', jt: 'HARTEK', tim: 'tim-1', tn: 'Hartek 1', dv: 'dev-1', ...o }));
const uuid = () => crypto.randomUUID();
const kosongkan = (...t) => phpKode(`$p = new PDO('sqlite:${garisMiring(dbFile)}'); foreach (${JSON.stringify(t)} as $x) $p->exec("DELETE FROM $x");`);
const galatKode = (r) => [r.http, r.j.kode];

async function siapMasterHartek() {
  await kirimTanda('impor_inspeksi.php', { tabel: 'master:_pengaturan', kunci: 'kunci', baris: [{ kunci: 'ulp', KODE_ULP: 'TBL', ULP_NAMA: 'ULP Toboali' }] });
  await kirimTanda('impor_inspeksi.php', { tabel: 'master:db_Jaringan', kunci: 'section_id', baris: [
    { section_id: 's1', penyulang: 'P1', section: 'S-b', urutan: 2, aktif: true }, { section_id: 's2', penyulang: 'P1', section: 'S-a', urutan: 1, aktif: true },
    { section_id: 's3', penyulang: 'P2', section: 'S-c', urutan: '', aktif: 'TRUE' }, { section_id: 's4', penyulang: 'P3', section: 'S-x', aktif: false }] });
}

test('hartek akses: hanya petugas tim HARTEK; admin, petugas jenis lain, petugas tanpa tim ditolak 403', { skip: SKIP }, async () => {
  await siapMasterHartek();
  assert.deepStrictEqual(galatKode(await panggil('getJaringanHartek', {}, tiket(isiTiket()))), [403, 'AKSES_DITOLAK']);
  assert.deepStrictEqual(galatKode(await panggil('getJaringanHartek', {}, petugas({ jt: 'INSPEKSI_JARINGAN' }))), [403, 'AKSES_DITOLAK']);
  assert.deepStrictEqual(galatKode(await panggil('getJaringanHartek', {}, petugas({ tim: '' }))), [403, 'AKSES_DITOLAK']);
  assert.strictEqual((await panggil('getJaringanHartek', {}, petugas())).http, 200);
});

test('getJaringanHartek: penyulang urut nama, section urut kolom urutan (kosong di akhir) lalu nama; nonaktif tidak ikut', { skip: SKIP }, async () => {
  await siapMasterHartek();
  const r = await panggil('getJaringanHartek', {}, petugas());
  assert.deepStrictEqual(r.j.data.penyulang, [{ nama: 'P1', section: ['S-a', 'S-b'] }, { nama: 'P2', section: ['S-c'] }]);
});

test('buatHeaderHartek: kode HAR-<ULP><YYMMDD><NNN>, hari + ulp + tim terisi; kiriman ulang id sama = duplikat; perangkat sama = 409; perangkat lain tim sama = digabung', { skip: SKIP }, async () => {
  await siapMasterHartek();
  kosongkan('ins_hartek_header', 'tiang_audit');
  const id = uuid();
  const a = await panggil('buatHeaderHartek', { headerId: id, koordinatAwal: '-2.9, 106.5', kmAwal: 1, kmAkhir: 2.5, kendala: 'Hujan' }, petugas());
  assert.deepStrictEqual([a.http, a.j.data.headerId, a.j.data.kodeHeader, a.j.data.tanggal, a.j.data.duplikat], [200, id, 'HAR-TBL' + YYMMDD + '001', HARI_INI, false]);
  const b = sql(`SELECT * FROM ins_hartek_header WHERE header_id = '${id}'`)[0];
  assert.deepStrictEqual([b.hari, b.ulp, b.tim, b.koordinat_awal, b.status, Number(b.revision), b.tim_id, b.dibuat_oleh], [NAMA_HARI, 'ULP Toboali', 'Hartek 1', '-2.900000, 106.500000', 'AKTIF', 1, 'tim-1', 'p-1']);
  const ulang = await panggil('buatHeaderHartek', { headerId: id }, petugas());
  assert.deepStrictEqual([ulang.http, ulang.j.data.duplikat, ulang.j.data.headerId], [200, true, id]);
  assert.deepStrictEqual(galatKode(await panggil('buatHeaderHartek', { headerId: uuid() }, petugas())), [409, 'LAPORAN_UTAMA_SUDAH_DIBUAT']);
  const gabung = await panggil('buatHeaderHartek', { headerId: uuid() }, petugas({ dv: 'dev-2' }));
  assert.deepStrictEqual([gabung.http, gabung.j.data.digabung, gabung.j.data.kodeHeader], [200, true, 'HAR-TBL' + YYMMDD + '001']);
  assert.strictEqual(sql('SELECT COUNT(*) AS n FROM ins_hartek_header')[0].n, 1, 'tidak ada header baru');
  const lain = await panggil('buatHeaderHartek', { headerId: id }, petugas({ tim: 'tim-2', tn: 'Hartek 2' }));
  assert.deepStrictEqual(galatKode(lain), [409, 'ID_DIPAKAI']);
  const t2 = await panggil('buatHeaderHartek', { headerId: uuid() }, petugas({ tim: 'tim-2', tn: 'Hartek 2', u: 'p-2' }));
  assert.strictEqual(t2.j.data.kodeHeader, 'HAR-TBL' + YYMMDD + '002', 'nomor urut naik per kode berawalan sama');
});

test('buatHeaderHartek: validasi isian (km akhir < awal = KM_AKHIR_KURANG, koordinat di luar area / kendala > 500 = 422 daftar)', { skip: SKIP }, async () => {
  await siapMasterHartek();
  kosongkan('ins_hartek_header');
  assert.deepStrictEqual(galatKode(await panggil('buatHeaderHartek', { kmAwal: 5, kmAkhir: 2 }, petugas())), [400, 'KM_AKHIR_KURANG']);
  const r = await panggil('buatHeaderHartek', { koordinatAwal: '10, 10', kendala: 'x'.repeat(501), hantu: 1 }, petugas());
  assert.deepStrictEqual([r.http, r.j.kode], [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(r.j.galat.map((g) => g.field).sort(), ['hantu', 'kendala', 'koordinatAwal']);
  assert.strictEqual(sql('SELECT COUNT(*) AS n FROM ins_hartek_header')[0].n, 0, 'tidak ada yang tersimpan');
});

test('ubahHeaderHartek: revision wajib sama (409 KONFLIK_REVISION), revision naik, hanya header milik tim hari ini, tanpa isian = FIELD_WAJIB', { skip: SKIP }, async () => {
  await siapMasterHartek();
  kosongkan('ins_hartek_header');
  const id = uuid();
  await panggil('buatHeaderHartek', { headerId: id, kmAwal: 1 }, petugas());
  const ok = await panggil('ubahHeaderHartek', { headerId: id, revision: 1, kmAkhir: 9, kendala: 'Selesai' }, petugas());
  assert.deepStrictEqual([ok.http, ok.j.data.revision, ok.j.data.kodeHeader], [200, 2, 'HAR-TBL' + YYMMDD + '001']);
  const b = sql(`SELECT km_akhir, kendala, revision, diubah_oleh FROM ins_hartek_header WHERE header_id = '${id}'`)[0];
  assert.deepStrictEqual([Number(b.km_akhir), b.kendala, Number(b.revision), b.diubah_oleh], [9, 'Selesai', 2, 'p-1']);
  assert.deepStrictEqual(galatKode(await panggil('ubahHeaderHartek', { headerId: id, revision: 1, kmAkhir: 10 }, petugas())), [409, 'KONFLIK_REVISION']);
  assert.deepStrictEqual(galatKode(await panggil('ubahHeaderHartek', { headerId: id, revision: 2 }, petugas())), [400, 'FIELD_WAJIB']);
  assert.deepStrictEqual(galatKode(await panggil('ubahHeaderHartek', { headerId: id, revision: 2, kmAkhir: 3 }, petugas({ tim: 'tim-2' }))), [403, 'BUKAN_MILIK_TIM']);
  assert.deepStrictEqual(galatKode(await panggil('ubahHeaderHartek', { headerId: uuid(), revision: 1, kmAkhir: 3 }, petugas())), [404, 'DATA_TIDAK_DITEMUKAN']);
  const lama = uuid();
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_hartek_header', baris: [{ header_id: lama, kode_header: 'HAR-TBL250101001', tim_id: 'tim-1', status: 'AKTIF', revision: 1 }] });
  assert.deepStrictEqual(galatKode(await panggil('ubahHeaderHartek', { headerId: lama, revision: 1, kmAkhir: 3 }, petugas())), [403, 'TANGGAL_DI_LUAR_BATAS']);
});

// ---- Task 4b: PG, pekerjaan, ubah pekerjaan, master pekerjaan / material ----

async function siapMasterHartek2() {
  await siapMasterHartek();
  const imp = (tab, kunci, baris) => kirimTanda('impor_inspeksi.php', { tabel: 'master:' + tab, kunci, baris });
  await imp('db_Gardu', 'gardu_id', [
    { gardu_id: 'g1', 'No Gardu': 'TB0001', Penyulang: 'P1', Section: 'S-a', Alamat: 'Jl A', Lat: '-2,95', Long: '106,5' },
    { gardu_id: 'g2', 'No Gardu': 'TB0002', Penyulang: 'P2', Section: 'S-c', Alamat: 'Jl B', Lat: '', Long: '' }]);
  await imp('db_Jenis_Pekerjaan', 'jenis_id', [
    { jenis_id: 'j1', modul: 'HARTEK', nama: 'Ganti Isolator', satuan: 'bh', aktif: true, urutan: 2, jenis_pekerjaan: 'Jaringan', kolom_gaspol: 'HARKOMISOLATOR' },
    { jenis_id: 'j2', modul: 'HARTEK', nama: 'Perbaikan Grounding', satuan: '', aktif: true, urutan: 1, jenis_pekerjaan: '', kolom_gaspol: '' },
    { jenis_id: 'j3', modul: 'HARTEK', nama: 'Pasang Grounding', satuan: 'unit', aktif: true, urutan: 3, jenis_pekerjaan: '', kolom_gaspol: 'groundingTm' },
    { jenis_id: 'j4', modul: 'HARTEK', nama: 'Pemerataan Beban Gardu', satuan: 'gardu', aktif: true, urutan: 4, jenis_pekerjaan: 'Gardu', kolom_gaspol: 'penyeimbanganBeban' },
    { jenis_id: 'j5', modul: 'HARTEK', nama: 'Servis Trafo', satuan: 'bh', aktif: true, urutan: '', jenis_pekerjaan: 'Gardu', kolom_gaspol: '' },
    { jenis_id: 'j6', modul: 'HARTEK', nama: 'Aneh', satuan: '', aktif: true, urutan: 5, jenis_pekerjaan: 'Laut', kolom_gaspol: '' },
    { jenis_id: 'j7', modul: 'ROW', nama: 'Tebang', satuan: '', aktif: true }, { jenis_id: 'j8', modul: 'HARTEK', nama: 'Nonaktif', aktif: false }]);
  await imp('db_Material', 'material_id', [{ material_id: 'm1', nama_material: 'Kabel Twisted', satuan: 'm', aktif: true }, { material_id: 'm2', nama_material: 'Isolator', satuan: 'bh', aktif: true }]);
  await imp('db_Material_Tim', '_k', [{ _k: 'tim-1|m1', tim_id: 'tim-1', material_id: 'm1', aktif: true }, { _k: 'tim-2|m2', tim_id: 'tim-2', material_id: 'm2', aktif: true }]);
  await imp('db_Kepemilikan_Material', '_k', [{ _k: 'k1', kepemilikan_id: 'k1', kepemilikan: 'PLN', aktif: true }, { _k: 'k2', kepemilikan_id: 'k2', kepemilikan: 'Vendor', aktif: true }]);
  await imp('db_jenis_peralatan', '_k', [{ _k: 'a1', peralatan_id: 'a1', jenis_peralatan: 'Arrester', aktif: true }]);
}

async function headerHariIni(o = {}) {
  kosongkan('ins_hartek_header', 'ins_hartek_penyulanggardu', 'ins_hartek_pekerjaan', 'ins_hartek_material', 'ins_hartek_grounding', 'ins_hartek_pemerataanbeban', 'tiang_audit');
  const id = uuid();
  const r = await panggil('buatHeaderHartek', { headerId: id }, petugas(o));
  return { id, kode: r.j.data.kodeHeader };
}

test('getJenisPekerjaanHartek: hanya modul HARTEK aktif, urut urutan lalu nama, kolom GASPOL baku + label, jenis lokasi aneh disembunyikan', { skip: SKIP }, async () => {
  await siapMasterHartek2();
  const r = await panggil('getJenisPekerjaanHartek', {}, petugas());
  assert.deepStrictEqual(r.j.data.jenis.map((x) => x.nama), ['Perbaikan Grounding', 'Ganti Isolator', 'Pasang Grounding', 'Pemerataan Beban Gardu', 'Servis Trafo']);
  const iso = r.j.data.jenis[1];
  assert.deepStrictEqual([iso.jenisId, iso.satuan, iso.jenisPekerjaan, iso.kolomGaspol, iso.labelGaspol, iso.pemerataan], ['j1', 'bh', 'Jaringan', 'harkomIsolator', 'HARKOM · Isolator', false]);
  assert.strictEqual(r.j.data.jenis[3].pemerataan, true);
  assert.strictEqual(r.j.data.jenis[0].jenisPekerjaan, '', 'kosong = semua jenis');
});

test('getMaterialHartek: hanya material yang diizinkan untuk tim, urut nama; kepemilikan + jenis peralatan aktif', { skip: SKIP }, async () => {
  await siapMasterHartek2();
  const r = await panggil('getMaterialHartek', {}, petugas());
  assert.deepStrictEqual(r.j.data.material, [{ materialId: 'm1', nama: 'Kabel Twisted', satuan: 'm' }]);
  assert.deepStrictEqual(r.j.data.kepemilikan.map((x) => x.nama), ['PLN', 'Vendor']);
  assert.deepStrictEqual(r.j.data.jenisPeralatan, [{ peralatanId: 'a1', nama: 'Arrester' }]);
});

test('simpanPgHartek Jaringan: penyulang + section dari master (nama master dipakai), daerah + jumlahGawang wajib, kode <header>-PNY.001, kiriman ulang idBaris = duplikat', { skip: SKIP }, async () => {
  await siapMasterHartek2();
  const h = await headerHariIni();
  const ID = uuid();
  const dasar = { headerId: h.id, jenisPekerjaan: 'jaringan', penyulang: 'P1', section: 'S-a', daerah: 'Dusun 1', jumlahGawang: 4 };
  assert.deepStrictEqual(galatKode(await panggil('simpanPgHartek', { ...dasar, penyulang: 'PX' }, petugas())), [400, 'PENYULANG_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await panggil('simpanPgHartek', { ...dasar, section: 'ZZ' }, petugas())), [400, 'SECTION_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await panggil('simpanPgHartek', { ...dasar, daerah: undefined }, petugas())), [400, 'FIELD_WAJIB']);
  assert.deepStrictEqual(galatKode(await panggil('simpanPgHartek', { ...dasar, jumlahGawang: undefined }, petugas())), [400, 'FIELD_WAJIB']);
  assert.deepStrictEqual(galatKode(await panggil('simpanPgHartek', { ...dasar, jenisPekerjaan: 'Laut' }, petugas())), [400, 'PILIHAN_TIDAK_VALID']);
  const a = await panggil('simpanPgHartek', { ...dasar, idBaris: ID, koordinat: '-2.9, 106.5' }, petugas());
  assert.deepStrictEqual([a.http, a.j.data.pgId, a.j.data.kodePg], [200, ID, h.kode + '-PNY.001']);
  const b = sql(`SELECT * FROM ins_hartek_penyulanggardu WHERE pg_id = '${ID}'`)[0];
  assert.deepStrictEqual([b.jenis_pekerjaan, b.penyulang, b.section, b.daerah, Number(b.jumlah_gawang), b.koordinat, b.tim_id, b.kode_header], ['Jaringan', 'P1', 'S-a', 'Dusun 1', 4, '-2.900000, 106.500000', 'tim-1', h.kode]);
  assert.deepStrictEqual((({ http, j }) => [http, j.data.duplikat])(await panggil('simpanPgHartek', { ...dasar, idBaris: ID }, petugas())), [200, true]);
  assert.deepStrictEqual(galatKode(await panggil('simpanPgHartek', { ...dasar, idBaris: ID }, petugas({ tim: 'tim-2' }))), [409, 'ID_DIPAKAI']);
  assert.deepStrictEqual(galatKode(await panggil('simpanPgHartek', { ...dasar, headerId: uuid() }, petugas())), [404, 'DATA_TIDAK_DITEMUKAN']);
  assert.strictEqual((await panggil('simpanPgHartek', dasar, petugas())).j.data.kodePg, h.kode + '-PNY.002');
});

test('simpanPgHartek Gardu / Non-Teknik: data dari db_Gardu (nomor huruf besar), koordinat gardu bila tidak dikirim; GARDU_TIDAK_ADA; gardu sama hanya boleh GRD + NTK', { skip: SKIP }, async () => {
  await siapMasterHartek2();
  const h = await headerHariIni();
  assert.deepStrictEqual(galatKode(await panggil('simpanPgHartek', { headerId: h.id, jenisPekerjaan: 'Gardu' }, petugas())), [400, 'FIELD_WAJIB']);
  assert.deepStrictEqual(galatKode(await panggil('simpanPgHartek', { headerId: h.id, jenisPekerjaan: 'Gardu', noGardu: 'XX9' }, petugas())), [400, 'GARDU_TIDAK_ADA']);
  const g1 = await panggil('simpanPgHartek', { headerId: h.id, jenisPekerjaan: 'Gardu', noGardu: 'tb0001' }, petugas());
  assert.strictEqual(g1.j.data.kodePg, h.kode + '-GRD.001');
  const b = sql(`SELECT * FROM ins_hartek_penyulanggardu WHERE pg_id = '${g1.j.data.pgId}'`)[0];
  assert.deepStrictEqual([b.gardu_id, b.no_gardu, b.penyulang, b.section, b.daerah, b.koordinat, b.jumlah_gawang], ['g1', 'TB0001', 'P1', 'S-a', 'Jl A', '-2.950000, 106.500000', null]);
  assert.deepStrictEqual(galatKode(await panggil('simpanPgHartek', { headerId: h.id, jenisPekerjaan: 'Gardu', noGardu: 'TB0001' }, petugas())), [409, 'GARDU_GANDA']);
  const ntk = await panggil('simpanPgHartek', { headerId: h.id, jenisPekerjaan: 'Non - Teknik', noGardu: 'TB0001' }, petugas());
  assert.strictEqual(ntk.j.data.kodePg, h.kode + '-NTK.001', 'GRD + NTK boleh');
  assert.deepStrictEqual(galatKode(await panggil('simpanPgHartek', { headerId: h.id, jenisPekerjaan: 'Non-Teknik', noGardu: 'TB0001' }, petugas())), [409, 'GARDU_GANDA'], 'ketiga ditolak');
});

test('simpanPekerjaanHartek: jenis dari master (nama, satuan, kolom GASPOL), jumlah wajib, beda jenis lokasi ditolak, kode <PG>-PKJ.001, kiriman ulang = duplikat', { skip: SKIP }, async () => {
  await siapMasterHartek2();
  const h = await headerHariIni();
  const pg = (await panggil('simpanPgHartek', { headerId: h.id, jenisPekerjaan: 'Jaringan', penyulang: 'P1', section: 'S-a', daerah: 'D', jumlahGawang: 1 }, petugas())).j.data;
  const ID = uuid();
  assert.deepStrictEqual(galatKode(await panggil('simpanPekerjaanHartek', { pgId: pg.pgId }, petugas())), [400, 'FIELD_WAJIB']);
  assert.deepStrictEqual(galatKode(await panggil('simpanPekerjaanHartek', { pgId: pg.pgId, jenisId: 'j1' }, petugas())), [400, 'FIELD_WAJIB'], 'jumlah wajib');
  assert.deepStrictEqual(galatKode(await panggil('simpanPekerjaanHartek', { pgId: pg.pgId, jenisId: 'j5', jumlahPekerjaan: 1 }, petugas())), [400, 'PEKERJAAN_BEDA_JENIS']);
  assert.deepStrictEqual(galatKode(await panggil('simpanPekerjaanHartek', { pgId: pg.pgId, jenisId: 'jx', jumlahPekerjaan: 1 }, petugas())), [400, 'PEKERJAAN_TIDAK_DIKENAL']);
  const a = await panggil('simpanPekerjaanHartek', { pgId: pg.pgId, jenisId: 'j1', jumlahPekerjaan: 3, idBaris: ID }, petugas());
  assert.deepStrictEqual([a.http, a.j.data.kodePekerjaan, a.j.data.pekerjaan, a.j.data.jenisId, a.j.data.kolomGaspol], [200, pg.kodePg + '-PKJ.001', 'Ganti Isolator', 'j1', 'harkomIsolator']);
  const b = sql(`SELECT * FROM ins_hartek_pekerjaan WHERE pekerjaan_id = '${ID}'`)[0];
  assert.deepStrictEqual([b.satuan_pekerjaan, Number(b.jumlah_pekerjaan), b.penyulang, b.jenis_pekerjaan, Number(b.revision)], ['bh', 3, 'P1', 'Jaringan', 1]);
  assert.strictEqual((await panggil('simpanPekerjaanHartek', { pgId: pg.pgId, jenisId: 'j1', jumlahPekerjaan: 3, idBaris: ID }, petugas())).j.data.duplikat, true);
  const lewatNama = await panggil('simpanPekerjaanHartek', { pgId: pg.pgId, pekerjaan: '  perbaikan   grounding ', jumlahPekerjaan: 1, satuanPekerjaan: 'ttk' }, petugas());
  assert.deepStrictEqual([lewatNama.j.data.pekerjaan, sql(`SELECT satuan_pekerjaan FROM ins_hartek_pekerjaan WHERE pekerjaan_id = '${lewatNama.j.data.pekerjaanId}'`)[0].satuan_pekerjaan], ['Perbaikan Grounding', 'ttk'], 'satuan master kosong = isian HP');
});

test('ubahPekerjaanHartek: revision wajib sama, jumlah dan jenis berubah, naik revision; pekerjaan yang sudah tercatat dari WO terkunci', { skip: SKIP }, async () => {
  await siapMasterHartek2();
  const h = await headerHariIni();
  const pg = (await panggil('simpanPgHartek', { headerId: h.id, jenisPekerjaan: 'Jaringan', penyulang: 'P1', section: 'S-a', daerah: 'D', jumlahGawang: 1 }, petugas())).j.data;
  const pk = (await panggil('simpanPekerjaanHartek', { pgId: pg.pgId, jenisId: 'j1', jumlahPekerjaan: 3 }, petugas())).j.data;
  assert.deepStrictEqual(galatKode(await panggil('ubahPekerjaanHartek', { pekerjaanId: pk.pekerjaanId, revision: 5, jumlahPekerjaan: 9 }, petugas())), [409, 'KONFLIK_REVISION']);
  const ok = await panggil('ubahPekerjaanHartek', { pekerjaanId: pk.pekerjaanId, revision: 1, jumlahPekerjaan: 9, jenisId: 'j2', satuanPekerjaan: 'ttk' }, petugas());
  assert.deepStrictEqual([ok.http, ok.j.data.revision, ok.j.data.pekerjaan, ok.j.data.satuanPekerjaan], [200, 2, 'Perbaikan Grounding', 'ttk']);
  const b = sql(`SELECT jumlah_pekerjaan, pekerjaan, jenis_id, revision FROM ins_hartek_pekerjaan WHERE pekerjaan_id = '${pk.pekerjaanId}'`)[0];
  assert.deepStrictEqual([Number(b.jumlah_pekerjaan), b.pekerjaan, b.jenis_id, Number(b.revision)], [9, 'Perbaikan Grounding', 'j2', 2]);
  assert.deepStrictEqual(galatKode(await panggil('ubahPekerjaanHartek', { pekerjaanId: pk.pekerjaanId, revision: 2, jumlahPekerjaan: 1 }, petugas({ tim: 'tim-2' }))), [403, 'BUKAN_MILIK_TIM']);
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_tindak_lanjut', baris: [{ tl_id: 'tl-1', status: 'TERCATAT', rincian: JSON.stringify({ pekerjaan: [{ id: pk.pekerjaanId }], material: [] }) }] });
  assert.deepStrictEqual(galatKode(await panggil('ubahPekerjaanHartek', { pekerjaanId: pk.pekerjaanId, revision: 2, jumlahPekerjaan: 1 }, petugas())), [409, 'TERKUNCI_WO']);
});

// ---- Task 4c: material, grounding, pemerataan, getHartekHarian, foto dalam paket ----

const sha256Hex = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const fotoKirim = (buf) => ({ sha256: sha256Hex(buf), ukuranByte: buf.length, data: buf.toString('base64') });
function buatJpeg(lebar, tinggi) {
  const f = garisMiring(path.join(dir, 'j-' + Math.random().toString(36).slice(2) + '.jpg'));
  phpKode(`$im = imagecreatetruecolor(${lebar}, ${tinggi}); imagefilledrectangle($im, 0, 0, ${lebar}, ${tinggi}, imagecolorallocate($im, 200, 120, 40)); imagejpeg($im, '${f}', 85);`);
  return fs.readFileSync(f);
}

/** header + PG Jaringan (P1 / S-a) + PG Gardu (TB0001) di hari ini. */
async function pohonHartek() {
  await siapMasterHartek2();
  const h = await headerHariIni();
  const pgJ = (await panggil('simpanPgHartek', { headerId: h.id, jenisPekerjaan: 'Jaringan', penyulang: 'P1', section: 'S-a', daerah: 'D1', jumlahGawang: 2 }, petugas())).j.data;
  const pgG = (await panggil('simpanPgHartek', { headerId: h.id, jenisPekerjaan: 'Gardu', noGardu: 'TB0001' }, petugas())).j.data;
  const pk = async (pg, jenisId, jumlahPekerjaan = 1) => (await panggil('simpanPekerjaanHartek', { pgId: pg.pgId, jenisId, jumlahPekerjaan }, petugas())).j.data;
  return { h, pgJ, pgG, pk };
}

test('simpanMaterialHartek: material izin tim saja, kepemilikan wajib + nama master, satuan dari master, kode <PKJ>-MAT.001, kiriman ulang = duplikat', { skip: SKIP }, async () => {
  const { pgJ, pk } = await pohonHartek();
  const k = await pk(pgJ, 'j1', 2);
  const dasar = { pekerjaanId: k.pekerjaanId, materialId: 'm1', jumlah: 5, kepemilikan: 'pln' };
  assert.deepStrictEqual(galatKode(await panggil('simpanMaterialHartek', { ...dasar, materialId: 'm2' }, petugas())), [400, 'MATERIAL_TIDAK_VALID'], 'm2 hanya untuk tim-2');
  assert.deepStrictEqual(galatKode(await panggil('simpanMaterialHartek', { ...dasar, kepemilikan: 'Swasta' }, petugas())), [400, 'KEPEMILIKAN_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await panggil('simpanMaterialHartek', { ...dasar, kepemilikan: undefined }, petugas())), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await panggil('simpanMaterialHartek', { pekerjaanId: k.pekerjaanId, jumlah: 1, kepemilikan: 'PLN' }, petugas())), [400, 'FIELD_WAJIB']);
  const ID = uuid();
  const a = await panggil('simpanMaterialHartek', { ...dasar, idBaris: ID, satuan: 'xx' }, petugas());
  assert.deepStrictEqual([a.http, a.j.data.materialId, a.j.data.kodeMaterial], [200, ID, k.kodePekerjaan + '-MAT.001']);
  const b = sql(`SELECT material, master_material_id, satuan, kepemilikan, jumlah FROM ins_hartek_material WHERE material_id = '${ID}'`)[0];
  assert.deepStrictEqual([b.material, b.master_material_id, b.satuan, b.kepemilikan, Number(b.jumlah)], ['Kabel Twisted', 'm1', 'm', 'PLN', 5]);
  assert.strictEqual((await panggil('simpanMaterialHartek', { ...dasar, idBaris: ID }, petugas())).j.data.duplikat, true);
  const lewatNama = await panggil('simpanMaterialHartek', { pekerjaanId: k.pekerjaanId, material: 'KABEL twisted', jumlah: 1, kepemilikan: 'Vendor' }, petugas());
  assert.strictEqual(lewatNama.j.data.kodeMaterial, k.kodePekerjaan + '-MAT.002');
});

test('simpanGroundingHartek: hanya pekerjaan grounding; Pasang = hanya sesudah, lainnya sebelum + sesudah wajib; jenis peralatan dari master; nama peralatan dari lokasi', { skip: SKIP }, async () => {
  const { pgJ, pgG, pk } = await pohonHartek();
  const biasa = await pk(pgJ, 'j1');
  assert.deepStrictEqual(galatKode(await panggil('simpanGroundingHartek', { pekerjaanId: biasa.pekerjaanId, jenisPeralatan: 'Arrester', hasilSesudah: 3 }, petugas())), [400, 'PEKERJAAN_TIDAK_SESUAI']);
  const perbaikan = await pk(pgJ, 'j2');
  const dasar = { pekerjaanId: perbaikan.pekerjaanId, jenisPeralatan: 'arrester', hasilSebelum: 12.5, hasilSesudah: 3 };
  assert.deepStrictEqual(galatKode(await panggil('simpanGroundingHartek', { ...dasar, hasilSesudah: undefined }, petugas())), [400, 'FIELD_WAJIB']);
  assert.deepStrictEqual(galatKode(await panggil('simpanGroundingHartek', { ...dasar, hasilSebelum: undefined }, petugas())), [400, 'FIELD_WAJIB']);
  assert.deepStrictEqual(galatKode(await panggil('simpanGroundingHartek', { ...dasar, jenisPeralatan: 'Hantu' }, petugas())), [400, 'JENIS_PERALATAN_TIDAK_VALID']);
  const a = await panggil('simpanGroundingHartek', { ...dasar, kondisiTanah: 'Basah', namaPeralatan: 'abaikan' }, petugas());
  assert.strictEqual(a.j.data.kodeGrounding, perbaikan.kodePekerjaan + '-GND.001');
  const b = sql(`SELECT jenis_peralatan, nama_peralatan, kondisi_tanah, hasil_sebelum, hasil_sesudah FROM ins_hartek_grounding WHERE grounding_id = '${a.j.data.groundingId}'`)[0];
  assert.deepStrictEqual([b.jenis_peralatan, b.nama_peralatan, b.kondisi_tanah, Number(b.hasil_sebelum), Number(b.hasil_sesudah)], ['Arrester', 'S-a', 'Basah', 12.5, 3], 'Jaringan: nama switching dari section');
  const pasang = await pk(pgG, 'j3');
  const p = await panggil('simpanGroundingHartek', { pekerjaanId: pasang.pekerjaanId, jenisPeralatan: 'Arrester', hasilSebelum: 99, hasilSesudah: 2 }, petugas());
  const c = sql(`SELECT nama_peralatan, hasil_sebelum, hasil_sesudah FROM ins_hartek_grounding WHERE grounding_id = '${p.j.data.groundingId}'`)[0];
  assert.deepStrictEqual([c.nama_peralatan, c.hasil_sebelum, Number(c.hasil_sesudah)], ['TB0001', null, 2], 'Pasang: sebelum diabaikan, Gardu: nomor gardu');
});

test('simpanPemerataanHartek: hanya Pemerataan / Pembagian Beban Gardu; arus R/S/T sebelum + sesudah tersimpan', { skip: SKIP }, async () => {
  const { pgJ, pgG, pk } = await pohonHartek();
  const salah = await pk(pgJ, 'j1');
  assert.deepStrictEqual(galatKode(await panggil('simpanPemerataanHartek', { pekerjaanId: salah.pekerjaanId, sebR: 1 }, petugas())), [400, 'PEKERJAAN_TIDAK_SESUAI']);
  const k = await pk(pgG, 'j4');
  const a = await panggil('simpanPemerataanHartek', { pekerjaanId: k.pekerjaanId, alamat: 'Jl A', sebR: 10, sebS: 11, sebT: 12, sesR: 9, sesS: 9.5, sesT: 10 }, petugas());
  assert.strictEqual(a.j.data.kodePemerataan, k.kodePekerjaan + '-PMR.001');
  const b = sql(`SELECT * FROM ins_hartek_pemerataanbeban WHERE pemerataan_id = '${a.j.data.pemerataanId}'`)[0];
  assert.deepStrictEqual([b.no_gardu, b.alamat, Number(b.seb_r), Number(b.ses_s), b.penyulang, b.kode_pg], ['TB0001', 'Jl A', 10, 9.5, 'P1', k.kodePekerjaan.replace(/-PKJ\.\d+$/, '')]);
  assert.deepStrictEqual(galatKode(await panggil('simpanPemerataanHartek', { pekerjaanId: k.pekerjaanId, sebR: 100000 }, petugas())), [422, 'DATA_TIDAK_VALID']);
});

test('getHartekHarian: pohon header > PG > pekerjaan > material / grounding / pemerataan milik tim hari ini; tanpa header = objek kosong; tim lain tidak melihat', { skip: SKIP }, async () => {
  const { h, pgJ, pgG, pk } = await pohonHartek();
  const k1 = await pk(pgJ, 'j2', 2);
  const k2 = await pk(pgG, 'j4', 1);
  await panggil('simpanMaterialHartek', { pekerjaanId: k1.pekerjaanId, materialId: 'm1', jumlah: 3, kepemilikan: 'PLN' }, petugas());
  await panggil('simpanGroundingHartek', { pekerjaanId: k1.pekerjaanId, jenisPeralatan: 'Arrester', hasilSebelum: 5, hasilSesudah: 2 }, petugas());
  await panggil('simpanPemerataanHartek', { pekerjaanId: k2.pekerjaanId, sebR: 1, sebS: 2, sebT: 3, sesR: 1, sesS: 1, sesT: 1 }, petugas());
  const r = await panggil('getHartekHarian', {}, petugas());
  assert.deepStrictEqual([r.http, r.j.data.tanggal, r.j.data.header.headerId, r.j.data.header.kodeHeader, r.j.data.header.revision], [200, HARI_INI, h.id, h.kode, 1]);
  assert.deepStrictEqual(r.j.data.objek.map((o) => [o.kodePg, o.jenisPekerjaan, o.noGardu]), [[h.kode + '-PNY.001', 'Jaringan', ''], [h.kode + '-GRD.001', 'Gardu', 'TB0001']]);
  const pkj = r.j.data.objek[0].pekerjaan[0];
  assert.deepStrictEqual([pkj.pekerjaan, pkj.jumlahPekerjaan, pkj.kolomGaspol, pkj.material.length, pkj.grounding.length], ['Perbaikan Grounding', 2, '', 1, 1]);
  assert.deepStrictEqual([pkj.material[0].material, pkj.material[0].kepemilikan, pkj.grounding[0].jenisPeralatan, pkj.grounding[0].hasilSebelum], ['Kabel Twisted', 'PLN', 'Arrester', 5]);
  assert.strictEqual(r.j.data.objek[1].pekerjaan[0].pemerataan[0].sebS, 2);
  assert.deepStrictEqual((await panggil('getHartekHarian', {}, petugas({ tim: 'tim-2' }))).j.data, { tanggal: HARI_INI, header: null, objek: [] });
  assert.deepStrictEqual((await panggil('getHartekHarian', { tanggal: '2020-01-01' }, petugas())).j.data.header, null);
  assert.strictEqual((await panggil('getHartekHarian', { tanggal: 'kemarin' }, petugas())).http, 422);
});

test('foto dalam paket (grounding): tersimpan di server (atomik), sha256 / ukuran dicek, slot sah saja, Pasang tanpa slot SEBELUM, terlihat di getHartekHarian, foto tidak menaikkan revision', { skip: SKIP }, async () => {
  const { pgG, pk } = await pohonHartek();
  const k = await pk(pgG, 'j2');
  kosongkan('tiang_foto');
  const foto = buatJpeg(800, 600);
  const dasar = { pekerjaanId: k.pekerjaanId, jenisPeralatan: 'Arrester', hasilSebelum: 5, hasilSesudah: 2 };
  const rusak = { SESUDAH: { ...fotoKirim(foto), sha256: 'f'.repeat(64) } };
  const buruk = await panggil('simpanGroundingHartek', { ...dasar, foto: rusak }, petugas());
  assert.deepStrictEqual([buruk.http, buruk.j.kode], [422, 'DATA_TIDAK_VALID']);
  assert.strictEqual(sql('SELECT COUNT(*) AS n FROM ins_hartek_grounding')[0].n, 0, 'tidak ada baris');
  assert.strictEqual(sql("SELECT COUNT(*) AS n FROM tiang_foto WHERE pemilik = 'HGROUND'")[0].n, 0, 'tidak ada foto');
  const salahSlot = await panggil('simpanGroundingHartek', { ...dasar, foto: { TENGAH: fotoKirim(foto) } }, petugas());
  assert.strictEqual(salahSlot.http, 422);
  const ok = await panggil('simpanGroundingHartek', { ...dasar, foto: { SEBELUM: fotoKirim(foto), SESUDAH: fotoKirim(foto) } }, petugas());
  assert.strictEqual(ok.http, 200);
  assert.deepStrictEqual(Object.keys(ok.j.data.foto).sort(), ['SEBELUM', 'SESUDAH']);
  assert.strictEqual(ok.j.data.foto.SESUDAH.sha256.length, 64);
  const baris = sql("SELECT pemilik, pemilik_id, slot, path FROM tiang_foto WHERE pemilik = 'HGROUND' ORDER BY slot");
  assert.deepStrictEqual(baris.map((b) => [b.pemilik, b.pemilik_id, b.slot]), [['HGROUND', ok.j.data.groundingId, 'SEBELUM'], ['HGROUND', ok.j.data.groundingId, 'SESUDAH']]);
  assert.ok(fs.existsSync(path.join(fotoDir, baris[0].path)), 'berkas ada di folder foto');
  assert.strictEqual(Number(sql(`SELECT revision FROM ins_hartek_grounding WHERE grounding_id = '${ok.j.data.groundingId}'`)[0].revision), 1);
  const harian = await panggil('getHartekHarian', {}, petugas());
  assert.deepStrictEqual(harian.j.data.objek[1].pekerjaan[0].grounding[0].fotoServer.sort(), ['SEBELUM', 'SESUDAH']);
  const pasang = await pk(pgG, 'j3');
  const tolak = await panggil('simpanGroundingHartek', { pekerjaanId: pasang.pekerjaanId, jenisPeralatan: 'Arrester', hasilSesudah: 2, foto: { SEBELUM: fotoKirim(foto) } }, petugas());
  assert.deepStrictEqual(galatKode(tolak), [400, 'PEKERJAAN_TIDAK_SESUAI']);
});

// ---------------------------------------------------------------------------------------------------------------------------
// Task 5a: Inspeksi Jaringan (aturan dari 0703_InsJar.js): master, header, penyulang utama (realisasi), harian
// ---------------------------------------------------------------------------------------------------------------------------

const ijr = (o = {}) => tiket(isiTiket({ role: 'PETUGAS', u: 'ij-1', jt: 'INSPEKSI_JARINGAN', tim: 'tim-ij', tn: 'Inspeksi 1', dv: 'dev-ij', m: ['OPS_INSJAR_INPUT'], t: ['OPS_INSJAR_INPUT'], ...o }));

async function siapMasterInsJar() {
  await siapMasterHartek();
  await kirimTanda('impor_inspeksi.php', { tabel: 'master:db_Jenis_Temuan', kunci: 'jenis_temuan_id', baris: [
    { jenis_temuan_id: 'jt1', jenis_temuan: 'Pohon dekat jaringan', objek_inspeksi: '', tier_inspeksi: '', urutan: 2, aktif: true, uiw_kode: 'C1', uiw_kategori: 'Pohon', uiw_temuan: 'Pohon', satuan: 'Gwg' },
    { jenis_temuan_id: 'jt2', jenis_temuan: 'Isolator pecah', objek_inspeksi: 'Jaringan', tier_inspeksi: 'Tier 1', urutan: 1, aktif: true },
    { jenis_temuan_id: 'jt3', jenis_temuan: 'Trafo bocor', objek_inspeksi: 'Gardu', urutan: 3, aktif: true },
    { jenis_temuan_id: 'jt4', jenis_temuan: 'Nonaktif', objek_inspeksi: 'Jaringan', aktif: false }] });
}

async function headerInsJarHariIni(o = {}) {
  kosongkan('ins_jar_header', 'ins_jar_realisasi', 'ins_temuan', 'tiang_audit');
  const id = uuid();
  const r = await panggil('buatHeaderInsJar', { headerId: id }, ijr(o));
  return { id, kode: r.j.data.kodeHeader };
}

test('inspeksi jaringan akses: hanya petugas tim INSPEKSI_JARINGAN (petugas Hartek, inspeksi gardu, admin ditolak)', { skip: SKIP }, async () => {
  await siapMasterInsJar();
  assert.deepStrictEqual(galatKode(await panggil('getMasterInsJar', {}, petugas({ m: ['OPS_INSJAR_INPUT'], t: ['OPS_INSJAR_INPUT'] }))), [403, 'AKSES_DITOLAK']);
  assert.deepStrictEqual(galatKode(await panggil('getMasterInsJar', {}, ijr({ jt: 'INSPEKSI_GARDU' }))), [403, 'AKSES_DITOLAK']);
  assert.deepStrictEqual(galatKode(await panggil('getMasterInsJar', {}, tiket(isiTiket({ m: ['OPS_INSJAR_INPUT'] })))), [403, 'AKSES_DITOLAK']);
  assert.strictEqual((await panggil('getMasterInsJar', {}, ijr())).http, 200);
});

test('getMasterInsJar: penyulang + section, jenis temuan objek Jaringan (kosong = semua objek) urut urutan lalu nama, tier', { skip: SKIP }, async () => {
  await siapMasterInsJar();
  const r = (await panggil('getMasterInsJar', {}, ijr())).j.data;
  assert.deepStrictEqual(r.objekInspeksi, ['Jaringan']);
  assert.deepStrictEqual(r.penyulang.map((p) => p.nama), ['P1', 'P2']);
  assert.deepStrictEqual(r.jenisTemuan.map((x) => x.nama), ['Isolator pecah', 'Pohon dekat jaringan']);
  assert.deepStrictEqual([r.jenisTemuan[1].objekInspeksi, r.jenisTemuan[1].tierInspeksi, r.jenisTemuan[1].uiwKode], [['Jaringan', 'Gardu'], ['Tier 1', 'Tier 2'], 'C1']);
  assert.deepStrictEqual([r.jenisTemuan[0].satuan, r.jenisTemuan[1].satuan], ['', 'Gwg'], 'satuan master jenis ikut ke HP (kosong tetap kosong)');
  assert.deepStrictEqual(r.tier, ['Tier 1', 'Tier 2']);
});

test('header Inspeksi Jaringan: kode IJR-<ULP><YYMMDD><NNN>, gabung perangkat, ubah memakai aturan ketat (SUDAH_BATAL, KM gabungan lama + baru)', { skip: SKIP }, async () => {
  await siapMasterInsJar();
  const h = await headerInsJarHariIni();
  assert.strictEqual(h.kode, 'IJR-TBL' + YYMMDD + '001');
  assert.deepStrictEqual(galatKode(await panggil('buatHeaderInsJar', { headerId: uuid() }, ijr())), [409, 'LAPORAN_UTAMA_SUDAH_DIBUAT']);
  const gabung = await panggil('buatHeaderInsJar', { headerId: uuid() }, ijr({ dv: 'dev-lain' }));
  assert.deepStrictEqual([gabung.j.data.digabung, gabung.j.data.kodeHeader], [true, h.kode]);
  assert.deepStrictEqual(sql("SELECT aksi FROM tiang_audit WHERE objek = '" + h.kode + "' ORDER BY id").map((a) => a.aksi), ['INSJAR_HEADER_BUAT', 'INSJAR_HEADER_GABUNG']);
  await panggil('ubahHeaderInsJar', { headerId: h.id, revision: 1, kmAwal: 5 }, ijr());
  assert.deepStrictEqual(galatKode(await panggil('ubahHeaderInsJar', { headerId: h.id, revision: 2, kmAkhir: 2 }, ijr())), [400, 'KM_AKHIR_KURANG'], 'KM akhir dibanding KM awal yang sudah tersimpan');
  assert.strictEqual((await panggil('ubahHeaderInsJar', { headerId: h.id, revision: 2, kmAkhir: 8 }, ijr())).j.data.revision, 3);
  phpKode(`$p = new PDO('sqlite:${dbFile}'); $p->exec("UPDATE ins_jar_header SET status = 'BATAL'");`);
  assert.deepStrictEqual(galatKode(await panggil('ubahHeaderInsJar', { headerId: h.id, revision: 3, kmAkhir: 9 }, ijr())), [409, 'SUDAH_BATAL']);
});

// 4 Des 2026 (rilis R1.2-R1.5, rencana 4A): header per Tier. BELUM pernah dijalankan (PHP tidak ada di mesin penulis); jalankan dengan PHP_BIN.
const IDT = ['0c0c0c0c-0000-4000-8000-0000000000b1', '0c0c0c0c-0000-4000-8000-0000000000b2', '0c0c0c0c-0000-4000-8000-0000000000b3'];
const bodyTiang = (o = {}) => ({ idLokal: uuid(), tiangId: 'tg-1', penyulang: 'P1', tier: 'Tier 2', hasil: 'BAIK', koordinat: '-3.011000, 106.511000', ...o });

test('header per Tier (PHP): Tier 1 + Tier 2 = dua header (001, 002); Tier 2 ditolak bila Tier 1 terbuka, boleh bila Tier 1 tidak ada / sudah ditutup; satu header per tier; id sama = duplikat; km akhir > km awal', { skip: SKIP }, async () => {
  await siapMasterInsJar();
  kosongkan('ins_jar_header', 'ins_jar_realisasi', 'ins_temuan', 'tiang_audit');
  const t1 = await panggil('buatHeaderInsJar', { headerId: IDT[0], tier: 'Tier 1', kmAwal: 100 }, ijr());
  assert.strictEqual(t1.j.data.kodeHeader, 'IJR-TBL' + YYMMDD + '001');
  assert.strictEqual((await panggil('buatHeaderInsJar', { headerId: IDT[0], tier: 'Tier 1', kmAwal: 100 }, ijr())).j.data.duplikat, true);
  assert.deepStrictEqual(galatKode(await panggil('buatHeaderInsJar', { headerId: IDT[1], tier: 'Tier 1' }, ijr())), [409, 'LAPORAN_UTAMA_SUDAH_DIBUAT']);
  assert.deepStrictEqual(galatKode(await panggil('ubahHeaderInsJar', { headerId: IDT[0], revision: 1, kmAkhir: 100 }, ijr())), [400, 'KM_AKHIR_KURANG'], 'sama dengan km awal ditolak (K26)');
  assert.strictEqual((await panggil('ubahHeaderInsJar', { headerId: IDT[0], revision: 1, kmAkhir: 128 }, ijr())).j.data.revision, 2);
  assert.notDeepStrictEqual(galatKode(await panggil('ubahHeaderInsJar', { headerId: IDT[0], revision: 2, kmAkhir: 150 }, ijr())), [409, 'LAPORAN_SUDAH_DIKIRIM'], 'staging (6 Des 2026): header yang ditutup tetap bisa diubah; production terkunci');
  const t2 = await panggil('buatHeaderInsJar', { headerId: IDT[1], tier: 'Tier 2', kmAwal: 130 }, ijr());
  assert.strictEqual(t2.j.data.kodeHeader, 'IJR-TBL' + YYMMDD + '002');
  assert.deepStrictEqual(sql('SELECT tier, km_awal, km_akhir FROM ins_jar_header ORDER BY urut').map((r) => [r.tier, r.km_awal, r.km_akhir]), [['Tier 1', 100, 128], ['Tier 2', 130, null]]);
  const h = await panggil('getInsJarHarian', {}, ijr());
  assert.deepStrictEqual(h.j.data.headers.map((x) => [x.tier, x.kodeHeader]), [['Tier 1', 'IJR-TBL' + YYMMDD + '001'], ['Tier 2', 'IJR-TBL' + YYMMDD + '002']]);
  assert.strictEqual(h.j.data.header.headerId, IDT[0], 'header = header pertama (APK lama)');
  // tanpa Tier 1 sama sekali: Tier 2 boleh; header tanpa tier (APK lama) tetap satu per hari
  kosongkan('ins_jar_header');
  assert.strictEqual((await panggil('buatHeaderInsJar', { headerId: IDT[2], tier: 'Tier 2', kmAwal: 1 }, ijr())).http, 200);
  kosongkan('ins_jar_header');
  assert.strictEqual((await panggil('buatHeaderInsJar', { headerId: IDT[0] }, ijr())).http, 200);
  assert.deepStrictEqual(galatKode(await panggil('buatHeaderInsJar', { headerId: IDT[1] }, ijr())), [409, 'LAPORAN_UTAMA_SUDAH_DIBUAT']);
  assert.deepStrictEqual(sql('SELECT tier FROM ins_jar_header').map((r) => r.tier ?? ''), [''], 'tier kosong = header lama');
});

test('gerbang K21 (PHP): simpanInspeksiTiang tanpa header Tier ber-km awal = 409 KM_AWAL_BELUM_ADA (server tidak membuat header); header tertutup = LAPORAN_SUDAH_DIKIRIM; Hartek / Gardu tidak punya tier', { skip: SKIP }, async () => {
  await siapMasterInsJar();
  kosongkan('ins_jar_header', 'ins_jar_realisasi', 'ins_tiang', 'ins_temuan', 'tiang_audit');
  assert.deepStrictEqual(galatKode(await panggil('simpanInspeksiTiang', bodyTiang(), ijr())), [409, 'KM_AWAL_BELUM_ADA']);
  assert.strictEqual(sql('SELECT COUNT(*) AS n FROM ins_jar_header')[0].n, 0, 'tidak ada header otomatis');
  await panggil('buatHeaderInsJar', { headerId: IDT[0], tier: 'Tier 1', kmAwal: 10 }, ijr());
  assert.deepStrictEqual(galatKode(await panggil('simpanInspeksiTiang', bodyTiang({ tier: 'Tier 2' }), ijr())), [409, 'KM_AWAL_BELUM_ADA'], 'header Tier lain tidak membuka gerbang Tier ini');
  await panggil('ubahHeaderInsJar', { headerId: IDT[0], revision: 1, kmAkhir: 20 }, ijr());
  assert.notDeepStrictEqual(galatKode(await panggil('simpanInspeksiTiang', bodyTiang({ tier: 'Tier 1', item: [{ itemId: '01', status: 'BAIK' }] }), ijr())), [409, 'LAPORAN_SUDAH_DIKIRIM']);
  // 6 Des 2026: di STAGING (env konfigurasi uji) data tetap boleh disimpan walau header ditutup; production tetap LAPORAN_SUDAH_DIKIRIM
});

test('tutup header (PHP): km akhir menyalin km ke realisasi yang punya tiang, PANJANG dihitung seketika (tanpa pemicu); koordinat header dari tiang pertama / terakhir; revision naik satu', { skip: SKIP }, async () => {
  await siapMasterInsJar();
  kosongkan('ins_jar_header', 'ins_jar_realisasi', 'ins_tiang', 'tiang_audit');
  await panggil('buatHeaderInsJar', { headerId: IDT[0], tier: 'Tier 1', kmAwal: 10 }, ijr());
  const hdr = sql('SELECT kode_header FROM ins_jar_header')[0].kode_header;
  for (const [id, pen, sec] of [['0c0c0c0c-0000-4000-8000-0000000000c1', 'P1', 'S-a'], ['0c0c0c0c-0000-4000-8000-0000000000c2', 'P2', 'S-c']]) {
    const r = await panggil('simpanRealisasiInsJar', { headerId: IDT[0], penyulang: pen, tier: 'Tier 1', section: sec, totalTiang: 1, idBaris: id }, ijr());
    assert.strictEqual(r.http, 200, JSON.stringify(r.j));
  }
  phpKode(`$p = new PDO('sqlite:${garisMiring(dbFile)}'); foreach ([['t-1', 1, -3.01, 106.51], ['t-2', 2, -3.02, 106.52]] as [$i, $u, $la, $ln]) $p->prepare("INSERT INTO ins_tiang (tiang_realisasi_id, tiang_id, realisasi_id, header_id, lat, lng, urut) VALUES (?, ?, ?, ?, ?, ?, ?)")->execute([$i, $i, '0c0c0c0c-0000-4000-8000-0000000000c1', '${IDT[0]}', $la, $ln, $u]);`);
  const u = await panggil('ubahHeaderInsJar', { headerId: IDT[0], revision: 1, kmAkhir: 40, kendala: 'hujan' }, ijr());
  assert.strictEqual(u.j.data.revision, 2, 'revision header naik satu kali saja');
  const real = sql('SELECT penyulang, km_awal, km_akhir, ditutup_pada, status_panjang, kendala FROM ins_jar_realisasi ORDER BY urut');
  // 9 Des 2026 (Ketua): panjang dihitung saat laporan ditutup. Dua tiang berjarak ±1,5 km = 750 m/tiang (> 250) -> patokan 0,05 km/tiang.
  assert.deepStrictEqual([real[0].km_awal, real[0].km_akhir, real[0].status_panjang, real[0].kendala, real[0].ditutup_pada !== null && real[0].ditutup_pada !== ''], [10, 40, 'STANDAR', 'hujan', true]);
  const panjang = sql('SELECT panjang_km, metode_panjang, tiang_awal_id, tiang_akhir_id FROM ins_jar_realisasi ORDER BY urut');
  assert.deepStrictEqual([panjang[0].panjang_km, panjang[0].metode_panjang, panjang[0].tiang_awal_id, panjang[0].tiang_akhir_id], [0.1, 'STANDAR', 't-1', 't-2'], 'panjang terisi tanpa pemicu');
  assert.ok(panjang[1].panjang_km === null || panjang[1].panjang_km === '', 'realisasi tanpa tiang tidak dihitung');
  assert.ok(real[1].km_akhir === null && (real[1].status_panjang === null || real[1].status_panjang === ''), 'realisasi tanpa tiang tidak disentuh');
  const hh = sql('SELECT koordinat_awal, koordinat_akhir, km_akhir, revision FROM ins_jar_header')[0];
  assert.deepStrictEqual([hh.koordinat_awal, hh.koordinat_akhir, hh.km_akhir, hh.revision], ['-3.010000, 106.510000', '-3.020000, 106.520000', 40, 2]);
  assert.ok(sql("SELECT objek FROM tiang_audit WHERE aksi = 'INSJAR_KM_TUTUP'").some((a) => a.objek === hdr));
});

test('simpanRealisasiInsJar header ber-Tier: Tier lain = 409 TIER_BEDA_HEADER; header lama (tier kosong) tidak dibatasi', { skip: SKIP }, async () => {
  await siapMasterInsJar();
  kosongkan('ins_jar_header', 'ins_jar_realisasi', 'ins_temuan', 'tiang_audit');
  await panggil('buatHeaderInsJar', { headerId: IDT[0], tier: 'Tier 1', kmAwal: 10 }, ijr());
  assert.deepStrictEqual(galatKode(await panggil('simpanRealisasiInsJar', { headerId: IDT[0], penyulang: 'P1', tier: 'Tier 2', section: 'S-a', totalTiang: 1 }, ijr())), [409, 'TIER_BEDA_HEADER']);
  assert.strictEqual((await panggil('simpanRealisasiInsJar', { headerId: IDT[0], penyulang: 'P1', tier: 'Tier 1', section: 'S-a', totalTiang: 1 }, ijr())).http, 200);
  kosongkan('ins_jar_header', 'ins_jar_realisasi');
  await panggil('buatHeaderInsJar', { headerId: IDT[1] }, ijr());
  assert.strictEqual((await panggil('simpanRealisasiInsJar', { headerId: IDT[1], penyulang: 'P1', tier: 'Tier 2', section: 'S-a', totalTiang: 1 }, ijr())).http, 200);
});

test('simpanRealisasiInsJar: penyulang + section dari master, tier + section + totalTiang wajib, kode <header>-PNY.001, ganda ditolak, kiriman ulang = duplikat', { skip: SKIP }, async () => {
  await siapMasterInsJar();
  const h = await headerInsJarHariIni();
  const dasar = { headerId: h.id, penyulang: 'P1', tier: 'Tier 1', section: 'S-a', totalTiang: 40 };
  assert.deepStrictEqual(galatKode(await panggil('simpanRealisasiInsJar', { ...dasar, tier: undefined }, ijr())), [400, 'FIELD_WAJIB']);
  assert.deepStrictEqual(galatKode(await panggil('simpanRealisasiInsJar', { ...dasar, section: undefined }, ijr())), [400, 'FIELD_WAJIB']);
  assert.deepStrictEqual(galatKode(await panggil('simpanRealisasiInsJar', { ...dasar, totalTiang: undefined }, ijr())), [400, 'FIELD_WAJIB']);
  assert.deepStrictEqual(galatKode(await panggil('simpanRealisasiInsJar', { ...dasar, tier: 'Tier 9' }, ijr())), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await panggil('simpanRealisasiInsJar', { ...dasar, penyulang: 'PX' }, ijr())), [400, 'PENYULANG_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await panggil('simpanRealisasiInsJar', { ...dasar, section: 'S-c' }, ijr())), [400, 'SECTION_TIDAK_VALID'], 'S-c milik P2');
  const ID = uuid();
  const a = await panggil('simpanRealisasiInsJar', { ...dasar, idBaris: ID }, ijr());
  assert.deepStrictEqual([a.http, a.j.data.realisasiId, a.j.data.kodeRealisasi], [200, ID, h.kode + '-PNY.001']);
  const b = sql(`SELECT * FROM ins_jar_realisasi WHERE realisasi_id = '${ID}'`)[0];
  assert.deepStrictEqual([b.penyulang, b.tier, b.section, Number(b.total_tiang), Number(b.jumlah_temuan), b.kode_header, b.tim_id], ['P1', 'Tier 1', 'S-a', 40, 0, h.kode, 'tim-ij']);
  assert.strictEqual((await panggil('simpanRealisasiInsJar', { ...dasar, idBaris: ID }, ijr())).j.data.duplikat, true);
  assert.deepStrictEqual(galatKode(await panggil('simpanRealisasiInsJar', dasar, ijr())), [409, 'REALISASI_GANDA']);
  assert.strictEqual((await panggil('simpanRealisasiInsJar', { ...dasar, tier: 'Tier 2' }, ijr())).j.data.kodeRealisasi, h.kode + '-PNY.002');
});

test('ubahRealisasiInsJar: revision wajib sama, tier / total tiang berubah, section terkunci bila sudah ada temuan, ganda ditolak', { skip: SKIP }, async () => {
  await siapMasterInsJar();
  const h = await headerInsJarHariIni();
  const r1 = (await panggil('simpanRealisasiInsJar', { headerId: h.id, penyulang: 'P1', tier: 'Tier 1', section: 'S-a', totalTiang: 10 }, ijr())).j.data;
  const r2 = (await panggil('simpanRealisasiInsJar', { headerId: h.id, penyulang: 'P1', tier: 'Tier 2', section: 'S-a', totalTiang: 10 }, ijr())).j.data;
  assert.deepStrictEqual(galatKode(await panggil('ubahRealisasiInsJar', { realisasiId: r1.realisasiId, revision: 7, totalTiang: 5 }, ijr())), [409, 'KONFLIK_REVISION']);
  assert.deepStrictEqual(galatKode(await panggil('ubahRealisasiInsJar', { realisasiId: r1.realisasiId, revision: 1 }, ijr())), [400, 'FIELD_WAJIB']);
  assert.deepStrictEqual(galatKode(await panggil('ubahRealisasiInsJar', { realisasiId: r1.realisasiId, revision: 1, tier: 'Tier 2' }, ijr())), [409, 'REALISASI_GANDA']);
  const ok = await panggil('ubahRealisasiInsJar', { realisasiId: r1.realisasiId, revision: 1, totalTiang: 25, section: 'S-b' }, ijr());
  assert.deepStrictEqual([ok.http, ok.j.data.revision], [200, 2]);
  assert.deepStrictEqual(sql(`SELECT section, total_tiang FROM ins_jar_realisasi WHERE realisasi_id = '${r1.realisasiId}'`).map((x) => [x.section, Number(x.total_tiang)]), [['S-b', 25]]);
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_temuan', baris: [{ temuan_id: 'tm-1', realisasi_id: r2.realisasiId, header_id: h.id, tim_id: 'tim-ij', kode_temuan: 'X' }] });
  assert.deepStrictEqual(galatKode(await panggil('ubahRealisasiInsJar', { realisasiId: r2.realisasiId, revision: 1, section: 'S-b' }, ijr())), [409, 'SECTION_TERKUNCI']);
});

test('getInsJarHarian: header > penyulang utama > temuan milik tim hari ini; tanpa header kosong; tim lain tidak melihat', { skip: SKIP }, async () => {
  await siapMasterInsJar();
  const h = await headerInsJarHariIni();
  const real = (await panggil('simpanRealisasiInsJar', { headerId: h.id, penyulang: 'P1', tier: 'Tier 1', section: 'S-a', totalTiang: 10 }, ijr())).j.data;
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_temuan', baris: [{ temuan_id: 'tm-9', realisasi_id: real.realisasiId, header_id: h.id, tim_id: 'tim-ij', kode_temuan: h.kode + '-TMN.001', objek_inspeksi: 'Jaringan',
    penyulang: 'P1', section: 'S-a', jenis_temuan: 'Isolator pecah', jenis_temuan_id: 'jt2', deskripsi: 'Pecah', koordinat: '-2.900000, 106.500000', status: 'Penugasan Tim', sumber: 'PETUGAS',
    foto_temuan_link: 'https://drive.google.com/file/d/AB/view', status_wo: 'TERKIRIM', tim_tindak_lanjut: 'ROW 1', revision: 3, jumlah_pekerjaan: 2 }] });
  const r = await panggil('getInsJarHarian', {}, ijr());
  assert.deepStrictEqual([r.http, r.j.data.tanggal, r.j.data.header.headerId, r.j.data.header.kodeHeader], [200, HARI_INI, h.id, h.kode]);
  const rl = r.j.data.realisasi[0];
  assert.deepStrictEqual([rl.realisasiId, rl.kodeRealisasi, rl.penyulang, rl.tier, rl.section, rl.totalTiang], [real.realisasiId, real.kodeRealisasi, 'P1', 'Tier 1', 'S-a', 10]);
  const t = rl.temuan[0];
  assert.deepStrictEqual([t.temuanId, t.jenisTemuan, t.deskripsi, t.status, t.sumber, t.revision, t.wo.status, t.wo.tim, t.wo.jumlahPekerjaan], ['tm-9', 'Isolator pecah', 'Pecah', 'Penugasan Tim', 'PETUGAS', 3, 'TERKIRIM', 'ROW 1', 2]);
  assert.deepStrictEqual(Object.assign({}, t.foto), { TEMUAN: 'https://drive.google.com/file/d/AB/view' });
  assert.deepStrictEqual((await panggil('getInsJarHarian', {}, ijr({ tim: 'tim-lain' }))).j.data, { tanggal: HARI_INI, header: null, realisasi: [] });
});

// ---- Task 5b: temuan petugas Inspeksi Jaringan (simpan, ubah, foto dalam paket) ----

async function realisasiInsJar(o = {}) {
  await siapMasterInsJar();
  const h = await headerInsJarHariIni(o);
  const r = (await panggil('simpanRealisasiInsJar', { headerId: h.id, penyulang: 'P1', tier: 'Tier 1', section: 'S-a', totalTiang: 10 }, ijr(o))).j.data;
  return { h, r };
}

test('simpanTemuanInsJar: lokasi dari penyulang utama, jenis temuan objek Jaringan, kode <realisasi>-TJR.001, jumlah temuan naik TANPA menaikkan revision realisasi, kiriman ulang = duplikat', { skip: SKIP }, async () => {
  const { h, r } = await realisasiInsJar();
  const dasar = { realisasiId: r.realisasiId, jenisTemuanId: 'jt2', nomorTiang: 'tb 12', segmen: 'Seg A', deskripsi: 'Isolator pecah', koordinat: '-2.9, 106.5' };
  assert.deepStrictEqual(galatKode(await panggil('simpanTemuanInsJar', { ...dasar, jenisTemuanId: 'jt3' }, ijr())), [400, 'JENIS_TEMUAN_TIDAK_VALID'], 'jt3 untuk Gardu');
  assert.deepStrictEqual(galatKode(await panggil('simpanTemuanInsJar', { ...dasar, section: 'S-b' }, ijr())), [422, 'DATA_TIDAK_VALID'], 'petugas tidak memilih section');
  assert.deepStrictEqual(galatKode(await panggil('simpanTemuanInsJar', { ...dasar, realisasiId: uuid() }, ijr())), [404, 'DATA_TIDAK_DITEMUKAN']);
  assert.deepStrictEqual(galatKode(await panggil('simpanTemuanInsJar', dasar, ijr({ tim: 'tim-lain' }))), [403, 'BUKAN_MILIK_TIM']);
  const ID = uuid();
  const a = await panggil('simpanTemuanInsJar', { ...dasar, idBaris: ID }, ijr());
  assert.deepStrictEqual([a.http, a.j.data.temuanId, a.j.data.kodeTemuan, a.j.data.jumlahTemuan, a.j.data.revision], [200, ID, r.kodeRealisasi + '-TJR.001', 1, 1]);
  const b = sql(`SELECT * FROM ins_temuan WHERE temuan_id = '${ID}'`)[0];
  assert.deepStrictEqual([b.objek_inspeksi, b.tier_inspeksi, b.penyulang, b.tier, b.section, b.segmen, b.nomor_tiang, b.jenis_temuan, b.status, b.sumber, b.koordinat, Number(b.lat), b.tim_id, b.kode_header, b.jenis_temuan_id],
    ['Jaringan', 'Tier 1', 'P1', 'Tier 1', 'S-a', 'Seg A', 'TB 12', 'Isolator pecah', 'Penugasan Tim', 'INSPEKSI', '-2.900000, 106.500000', -2.9, 'tim-ij', h.kode, 'jt2']);
  const real = sql(`SELECT jumlah_temuan, revision FROM ins_jar_realisasi WHERE realisasi_id = '${r.realisasiId}'`)[0];
  assert.deepStrictEqual([Number(real.jumlah_temuan), Number(real.revision)], [1, 1], 'revision realisasi tidak naik');
  assert.deepStrictEqual((({ http, j }) => [http, j.data.duplikat])(await panggil('simpanTemuanInsJar', { ...dasar, idBaris: ID }, ijr())), [200, true]);
  const kedua = await panggil('simpanTemuanInsJar', { realisasiId: r.realisasiId, jenisTemuanId: 'jt1', tierInspeksi: 'Tier 2' }, ijr());
  assert.deepStrictEqual([kedua.j.data.kodeTemuan, kedua.j.data.jumlahTemuan], [r.kodeRealisasi + '-TJR.002', 2]);
  assert.strictEqual(sql(`SELECT tier_inspeksi FROM ins_temuan WHERE temuan_id = '${kedua.j.data.temuanId}'`)[0].tier_inspeksi, 'Tier 2');
});

test('ubahTemuanInsJar: isian lengkap menimpa (yang tidak dikirim dikosongkan), revision wajib sama, WO sudah diteruskan / dimulai = terkunci, hanya milik tim', { skip: SKIP }, async () => {
  const { r } = await realisasiInsJar();
  const t = (await panggil('simpanTemuanInsJar', { realisasiId: r.realisasiId, jenisTemuanId: 'jt2', nomorTiang: 'a1', deskripsi: 'Awal', koordinat: '-2.9, 106.5', segmen: 'S' }, ijr())).j.data;
  assert.deepStrictEqual(galatKode(await panggil('ubahTemuanInsJar', { temuanId: t.temuanId, revision: 9, jenisTemuanId: 'jt1' }, ijr())), [409, 'KONFLIK_REVISION']);
  const ok = await panggil('ubahTemuanInsJar', { temuanId: t.temuanId, revision: 1, jenisTemuanId: 'jt1', deskripsi: 'Baru' }, ijr());
  assert.deepStrictEqual([ok.http, ok.j.data.revision, ok.j.data.temuan.jenisTemuan, ok.j.data.temuan.deskripsi, ok.j.data.temuan.nomorTiang, ok.j.data.temuan.koordinat, ok.j.data.temuan.segmen], [200, 2, 'Pohon dekat jaringan', 'Baru', '', '', '']);
  assert.deepStrictEqual(galatKode(await panggil('ubahTemuanInsJar', { temuanId: t.temuanId, revision: 2, jenisTemuanId: 'jt1' }, ijr({ tim: 'tim-lain' }))), [403, 'BUKAN_MILIK_TIM']);
  phpKode(`$p = new PDO('sqlite:${dbFile}'); $p->exec("UPDATE ins_temuan SET status_wo = 'TERKIRIM' WHERE temuan_id = '${t.temuanId}'");`);
  assert.deepStrictEqual(galatKode(await panggil('ubahTemuanInsJar', { temuanId: t.temuanId, revision: 2, jenisTemuanId: 'jt1' }, ijr())), [409, 'WO_SUDAH_DITERUSKAN']);
  phpKode(`$p = new PDO('sqlite:${dbFile}'); $p->exec("UPDATE ins_temuan SET status_wo = 'DIKERJAKAN' WHERE temuan_id = '${t.temuanId}'");`);
  assert.deepStrictEqual(galatKode(await panggil('ubahTemuanInsJar', { temuanId: t.temuanId, revision: 2, jenisTemuanId: 'jt1' }, ijr())), [409, 'WO_SUDAH_DIMULAI']);
});

test('foto temuan dalam paket: slot TEMUAN / TIANG tersimpan atomik di server, sidik dicek, gagal = tidak ada baris maupun berkas, terlihat di getInsJarHarian', { skip: SKIP }, async () => {
  const { r } = await realisasiInsJar();
  kosongkan('tiang_foto');
  const foto = buatJpeg(640, 480);
  const dasar = { realisasiId: r.realisasiId, jenisTemuanId: 'jt2' };
  const buruk = await panggil('simpanTemuanInsJar', { ...dasar, foto: { TEMUAN: { ...fotoKirim(foto), sha256: 'a'.repeat(64) } } }, ijr());
  assert.deepStrictEqual([buruk.http, buruk.j.kode], [422, 'DATA_TIDAK_VALID']);
  assert.strictEqual(sql('SELECT COUNT(*) AS n FROM ins_temuan')[0].n, 0);
  assert.strictEqual((await panggil('simpanTemuanInsJar', { ...dasar, foto: { PETA: fotoKirim(foto) } }, ijr())).http, 422, 'slot tak dikenal');
  const ok = await panggil('simpanTemuanInsJar', { ...dasar, foto: { TEMUAN: fotoKirim(foto), TIANG: fotoKirim(foto) } }, ijr());
  assert.deepStrictEqual([ok.http, Object.keys(ok.j.data.foto).sort()], [200, ['TEMUAN', 'TIANG']]);
  const f = sql("SELECT pemilik, pemilik_id, slot, path FROM tiang_foto WHERE pemilik = 'TEMUAN' ORDER BY slot");
  assert.deepStrictEqual(f.map((x) => [x.pemilik, x.pemilik_id, x.slot]), [['TEMUAN', ok.j.data.temuanId, 'TEMUAN'], ['TEMUAN', ok.j.data.temuanId, 'TIANG']]);
  assert.ok(fs.existsSync(path.join(fotoDir, f[0].path)));
  const harian = (await panggil('getInsJarHarian', {}, ijr())).j.data;
  assert.deepStrictEqual(harian.realisasi[0].temuan[0].fotoServer.sort(), ['TEMUAN', 'TIANG']);
});

// ---- Task 5c: Input Temuan Inspeksi (admin): master, daftar, simpan, foto ----

const adm = (o = {}) => tiket(isiTiket({ role: 'ADMIN', u: 'adm-1', nm: 'Admin Satu', m: ['OPS_INPUT_TEMUAN'], t: ['OPS_INPUT_TEMUAN'], ...o }));
const tanggalGeser = (hari) => new Date(new Date(HARI_INI + 'T00:00:00Z').getTime() + hari * 864e5).toISOString().slice(0, 10);

async function siapMasterAdmin() {
  await siapMasterInsJar();
  await kirimTanda('impor_inspeksi.php', { tabel: 'master:db_Gardu', kunci: 'gardu_id', baris: [
    { gardu_id: 'g1', 'No Gardu': 'TB0001', 'Status Gardu': 'AKTIF', Penyulang: 'P1', Section: 'S-a', Alamat: 'Jl A', 'Kapasitas (kVA)': 100, Merk: 'Trafindo', 'Nomor Seri': 'N1', Tahun: 2015, Lat: '-2.95', Long: '106.5' },
    { gardu_id: 'g2', 'No Gardu': 'TB0002', 'Status Gardu': 'NONAKTIF', Penyulang: 'P2', Section: 'S-c' },
    { gardu_id: 'g3', 'No Gardu': 'TB0003', 'Status Gardu': 'AKTIF', Penyulang: 'P1', Section: 'Tak Ada', Lat: '', Long: '' }] });
}

test('akses admin temuan: petugas ditolak, admin / SUPER boleh', { skip: SKIP }, async () => {
  await siapMasterAdmin();
  assert.deepStrictEqual(galatKode(await panggil('getMasterTemuanInspeksi', {}, ijr({ m: ['OPS_INPUT_TEMUAN'] }))), [403, 'AKSES_DITOLAK']);
  assert.strictEqual((await panggil('getMasterTemuanInspeksi', {}, adm())).http, 200);
  assert.strictEqual((await panggil('getMasterTemuanInspeksi', {}, adm({ role: 'SUPER' }))).http, 200);
});

test('getMasterTemuanInspeksi: kedua objek, semua jenis temuan aktif, tier, gardu AKTIF saja dengan koordinat', { skip: SKIP }, async () => {
  await siapMasterAdmin();
  const r = (await panggil('getMasterTemuanInspeksi', {}, adm())).j.data;
  assert.deepStrictEqual(r.objekInspeksi, ['Jaringan', 'Gardu']);
  assert.deepStrictEqual(r.jenisTemuan.map((x) => x.nama), ['Isolator pecah', 'Pohon dekat jaringan', 'Trafo bocor']);
  assert.deepStrictEqual(r.gardu.map((g) => g.noGardu), ['TB0001', 'TB0003']);
  assert.deepStrictEqual([r.gardu[0].garduId, r.gardu[0].penyulang, r.gardu[0].kapasitasKva, r.gardu[0].koordinat, r.gardu[1].koordinat], ['g1', 'P1', 100, '-2.950000, 106.500000', '']);
});

test('simpanTemuanInspeksi Jaringan: penyulang + section wajib dari master, kode PEG-<ULP><tanggal>001-PNY.nnn-TJR.nnn (penyulang sama berbagi PNY), sumber ADMIN, tanggal dibatasi 31 hari', { skip: SKIP }, async () => {
  await siapMasterAdmin();
  kosongkan('ins_temuan', 'tiang_audit');
  const dasar = { jenisTemuanId: 'jt2', penyulang: 'P1', section: 'S-a', deskripsi: 'Pecah', ketTindakLanjut: 'P0' };
  assert.deepStrictEqual(galatKode(await panggil('simpanTemuanInspeksi', { ...dasar, penyulang: undefined }, adm())), [400, 'FIELD_WAJIB']);
  assert.deepStrictEqual(galatKode(await panggil('simpanTemuanInspeksi', { ...dasar, section: undefined }, adm())), [400, 'FIELD_WAJIB']);
  assert.deepStrictEqual(galatKode(await panggil('simpanTemuanInspeksi', { ...dasar, garduId: 'g1' }, adm())), [400, 'FIELD_TIDAK_DIKENAL']);
  assert.deepStrictEqual(galatKode(await panggil('simpanTemuanInspeksi', { ...dasar, tanggal: tanggalGeser(1) }, adm())), [403, 'TANGGAL_DI_LUAR_BATAS']);
  assert.deepStrictEqual(galatKode(await panggil('simpanTemuanInspeksi', { ...dasar, tanggal: tanggalGeser(-32) }, adm())), [403, 'TANGGAL_DI_LUAR_BATAS']);
  assert.deepStrictEqual(galatKode(await panggil('simpanTemuanInspeksi', { ...dasar, c4aId: 'a1b2c3d4' }, adm())), [501, 'C4A_DI_APPS_SCRIPT']);
  const ID = uuid();
  const a = await panggil('simpanTemuanInspeksi', { ...dasar, idBaris: ID, tanggal: tanggalGeser(-2) }, adm());
  const t2 = tanggalGeser(-2);
  const yymmdd = t2.slice(2, 4) + t2.slice(5, 7) + t2.slice(8, 10);
  assert.deepStrictEqual([a.http, a.j.data.temuanId, a.j.data.kodeTemuan, a.j.data.tanggal], [200, ID, 'PEG-TBL' + yymmdd + '001-PNY.001-TJR.001', t2]);
  const b = sql(`SELECT * FROM ins_temuan WHERE temuan_id = '${ID}'`)[0];
  assert.deepStrictEqual([b.sumber, b.kode_header, b.kode_realisasi, b.tim, b.header_id, b.realisasi_id, b.keterangan_tindak_lanjut, b.objek_inspeksi, b.dibuat_oleh, b.status], ['ADMIN', 'PEG-TBL' + yymmdd + '001', 'PEG-TBL' + yymmdd + '001-PNY.001', 'Admin Satu', null, null, 'P0', 'Jaringan', 'adm-1', 'Penugasan Tim']);
  assert.strictEqual((await panggil('simpanTemuanInspeksi', { ...dasar, idBaris: ID, tanggal: t2 }, adm())).j.data.duplikat, true);
  const c = await panggil('simpanTemuanInspeksi', { ...dasar, tanggal: t2 }, adm());
  assert.strictEqual(c.j.data.kodeTemuan, 'PEG-TBL' + yymmdd + '001-PNY.001-TJR.002', 'penyulang sama: PNY sama, TJR naik');
  const d2 = await panggil('simpanTemuanInspeksi', { ...dasar, penyulang: 'P2', section: 'S-c', tanggal: t2 }, adm());
  assert.strictEqual(d2.j.data.kodeTemuan, 'PEG-TBL' + yymmdd + '001-PNY.002-TJR.001', 'penyulang lain: PNY naik');
  assert.deepStrictEqual(galatKode(await panggil('simpanTemuanInspeksi', { ...dasar, ketTindakLanjut: 'Entah' }, adm())), [422, 'DATA_TIDAK_VALID']);
});

test('simpanTemuanInspeksi Gardu: gardu AKTIF dipilih (lokasi dari db_Gardu, section di luar master tetap ditulis), Gardu wajib; hari ini bila tanggal kosong', { skip: SKIP }, async () => {
  await siapMasterAdmin();
  kosongkan('ins_temuan');
  const dasar = { objekInspeksi: 'Gardu', jenisTemuanId: 'jt3', garduId: 'g1' };
  assert.deepStrictEqual(galatKode(await panggil('simpanTemuanInspeksi', { ...dasar, garduId: undefined }, adm())), [400, 'FIELD_WAJIB']);
  assert.deepStrictEqual(galatKode(await panggil('simpanTemuanInspeksi', { ...dasar, garduId: 'gx' }, adm())), [400, 'GARDU_TIDAK_DIKENAL']);
  assert.deepStrictEqual(galatKode(await panggil('simpanTemuanInspeksi', { ...dasar, garduId: 'g2' }, adm())), [400, 'GARDU_TIDAK_AKTIF']);
  assert.deepStrictEqual(galatKode(await panggil('simpanTemuanInspeksi', { ...dasar, penyulang: 'P1', jenisTemuanId: 'jt2' }, adm())), [400, 'JENIS_TEMUAN_TIDAK_VALID'], 'jt2 hanya Jaringan');
  const a = await panggil('simpanTemuanInspeksi', dasar, adm());
  assert.strictEqual(a.j.data.tanggal, HARI_INI);
  const b = sql(`SELECT objek_inspeksi, no_gardu, gardu_id, penyulang, section, section_id, segmen FROM ins_temuan WHERE temuan_id = '${a.j.data.temuanId}'`)[0];
  assert.deepStrictEqual([b.objek_inspeksi, b.no_gardu, b.gardu_id, b.penyulang, b.section, b.segmen], ['Gardu', 'TB0001', 'g1', 'P1', 'S-a', null]);
  const luar = await panggil('simpanTemuanInspeksi', { ...dasar, garduId: 'g3' }, adm());
  assert.deepStrictEqual(sql(`SELECT section, section_id FROM ins_temuan WHERE temuan_id = '${luar.j.data.temuanId}'`).map((x) => [x.section, x.section_id]), [['Tak Ada', null]], 'section di luar master tetap apa adanya');
});

test('getTemuanInspeksi: satu tanggal (urut kode, batal tidak ikut, filter penyulang) dan rentang maks 92 hari untuk daftar offline', { skip: SKIP }, async () => {
  await siapMasterAdmin();
  kosongkan('ins_temuan');
  const dasar = { jenisTemuanId: 'jt2', penyulang: 'P1', section: 'S-a' };
  const t1 = (await panggil('simpanTemuanInspeksi', dasar, adm())).j.data;
  const t2 = (await panggil('simpanTemuanInspeksi', { ...dasar, penyulang: 'P2', section: 'S-c' }, adm())).j.data;
  const lama = (await panggil('simpanTemuanInspeksi', { ...dasar, tanggal: tanggalGeser(-3) }, adm())).j.data;
  phpKode(`$p = new PDO('sqlite:${dbFile}'); $p->exec("UPDATE ins_temuan SET status_wo = 'BATAL' WHERE temuan_id = '${t2.temuanId}'");`);
  const hari = (await panggil('getTemuanInspeksi', {}, adm())).j.data;
  assert.deepStrictEqual([hari.tanggal, hari.temuan.map((x) => x.temuanId)], [HARI_INI, [t1.temuanId]]);
  assert.deepStrictEqual((await panggil('getTemuanInspeksi', { penyulang: 'P2' }, adm())).j.data.temuan, [], 'batal tidak ikut');
  const rentang = (await panggil('getTemuanInspeksi', { dari: tanggalGeser(-5), sampai: HARI_INI }, adm())).j.data;
  assert.deepStrictEqual(rentang.temuan.map((x) => x.temuanId), [t1.temuanId, lama.temuanId], 'tanggal terbaru dulu');
  assert.deepStrictEqual(rentang.urutanSection.map((x) => x.nama), ['P1', 'P2']);
  assert.ok(rentang.diambil);
  assert.deepStrictEqual(galatKode(await panggil('getTemuanInspeksi', { dari: HARI_INI }, adm())), [400, 'FIELD_WAJIB']);
  assert.deepStrictEqual(galatKode(await panggil('getTemuanInspeksi', { dari: HARI_INI, sampai: tanggalGeser(-1) }, adm())), [400, 'RENTANG_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await panggil('getTemuanInspeksi', { dari: tanggalGeser(-100), sampai: HARI_INI }, adm())), [400, 'RENTANG_TERLALU_PANJANG']);
});

test('foto temuan admin dalam paket + getFotoTemuanInspeksi / getFotoTemuanInsJar: berkas server (KECIL = thumbnail), foto lama hanya di Drive = sumber drive, tidak ada = 404, petugas hanya timnya', { skip: SKIP }, async () => {
  await siapMasterAdmin();
  kosongkan('ins_temuan', 'tiang_foto');
  const foto = buatJpeg(1200, 900);
  const t = (await panggil('simpanTemuanInspeksi', { jenisTemuanId: 'jt2', penyulang: 'P1', section: 'S-a', foto: { TEMUAN: fotoKirim(foto) } }, adm())).j.data;
  assert.deepStrictEqual(Object.keys(t.foto), ['TEMUAN']);
  const kecil = (await panggil('getFotoTemuanInspeksi', { temuanId: t.temuanId, slot: 'TEMUAN' }, adm())).j.data;
  const penuh = (await panggil('getFotoTemuanInspeksi', { temuanId: t.temuanId, slot: 'TEMUAN', ukuran: 'PENUH' }, adm())).j.data;
  assert.deepStrictEqual([kecil.slot, kecil.mime, kecil.kecil, penuh.kecil, kecil.temuanId], ['TEMUAN', 'image/jpeg', true, false, t.temuanId]);
  assert.ok(kecil.ukuranByte < penuh.ukuranByte && Buffer.from(penuh.data, 'base64').slice(0, 2).toString('hex') === 'ffd8');
  assert.deepStrictEqual(galatKode(await panggil('getFotoTemuanInspeksi', { temuanId: t.temuanId, slot: 'TIANG' }, adm())), [404, 'FOTO_TIDAK_ADA']);
  phpKode(`$p = new PDO('sqlite:${dbFile}'); $p->exec("UPDATE ins_temuan SET foto_tiang_file_id = 'DRV9', foto_tiang_link = 'https://drive.google.com/file/d/DRV9/view' WHERE temuan_id = '${t.temuanId}'");`);
  assert.deepStrictEqual((await panggil('getFotoTemuanInspeksi', { temuanId: t.temuanId, slot: 'TIANG' }, adm())).j.data, { temuanId: t.temuanId, slot: 'TIANG', sumber: 'drive', fileId: 'DRV9', link: 'https://drive.google.com/file/d/DRV9/view' });
  const { r } = await realisasiInsJar();
  const pt = (await panggil('simpanTemuanInsJar', { realisasiId: r.realisasiId, jenisTemuanId: 'jt2', foto: { TIANG: fotoKirim(foto) } }, ijr())).j.data;
  assert.strictEqual((await panggil('getFotoTemuanInsJar', { temuanId: pt.temuanId, slot: 'TIANG' }, ijr())).http, 200);
  assert.deepStrictEqual(galatKode(await panggil('getFotoTemuanInsJar', { temuanId: pt.temuanId, slot: 'TIANG' }, ijr({ tim: 'tim-lain' }))), [403, 'BUKAN_MILIK_TIM']);
  assert.deepStrictEqual(galatKode(await panggil('getFotoTemuanInsJar', { temuanId: uuid(), slot: 'TIANG' }, ijr())), [404, 'DATA_TIDAK_DITEMUKAN']);
});

test('internal_inspeksi tautan_c4a: tanpa HMAC 401; c4a_id + uniqueid terisi (idempoten); tertaut ke c4a lain = 409; id tak ada = 404; format salah = 422', { skip: SKIP }, async () => {
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_temuan', baris: [{ temuan_id: 'tm-c4a', kode_temuan: 'K1', revision: 2, c4a_id: '', uniqueid: '' }] });
  const isi = { aksi: 'tautan_c4a', temuanId: 'tm-c4a', c4aId: 'a1b2c3d4', uniqueid: 'deadbeef' };
  assert.strictEqual((await kirimTanda('internal_inspeksi.php', isi, { tanda: 'x'.repeat(64) })).http, 401);
  const a = await kirimTanda('internal_inspeksi.php', isi);
  assert.deepStrictEqual([a.http, a.j.data.sama], [200, false]);
  const b = sql("SELECT c4a_id, uniqueid, revision FROM ins_temuan WHERE temuan_id = 'tm-c4a'")[0];
  assert.deepStrictEqual([b.c4a_id, b.uniqueid, Number(b.revision)], ['a1b2c3d4', 'deadbeef', 3]);
  const ulang = await kirimTanda('internal_inspeksi.php', isi);
  assert.deepStrictEqual([ulang.http, ulang.j.data.sama], [200, true]);
  assert.strictEqual(Number(sql("SELECT revision FROM ins_temuan WHERE temuan_id = 'tm-c4a'")[0].revision), 3, 'ulang tidak menaikkan revision');
  const lain = await kirimTanda('internal_inspeksi.php', { ...isi, c4aId: '11112222' });
  assert.deepStrictEqual([lain.http, lain.j.kode], [409, 'C4A_SUDAH_TERTAUT']);
  assert.strictEqual((await kirimTanda('internal_inspeksi.php', { ...isi, temuanId: 'tidak-ada' })).http, 404);
  assert.strictEqual((await kirimTanda('internal_inspeksi.php', { ...isi, c4aId: 'XYZ' })).http, 422);
  assert.strictEqual((await kirimTanda('internal_inspeksi.php', { aksi: 'lain' })).http, 400);
});

test('internal_inspeksi isi_uniqueid: hanya uniqueid terisi (idempoten, c4a_id tetap kosong); uniqueid lain = 409 UNIQUEID_SUDAH_ADA; dipakai temuan lain = 409 UNIQUEID_BENTROK; id tak ada = 404; format salah = 422; tanpa HMAC 401', { skip: SKIP }, async () => {
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_temuan', baris: [{ temuan_id: 'tm-u1', kode_temuan: 'U1', revision: 1, c4a_id: '', uniqueid: '' }, { temuan_id: 'tm-u2', kode_temuan: 'U2', revision: 1, c4a_id: '', uniqueid: '' }] });
  const isi = { aksi: 'isi_uniqueid', temuanId: 'tm-u1', uniqueid: 'cafe0001' };
  assert.strictEqual((await kirimTanda('internal_inspeksi.php', isi, { tanda: 'x'.repeat(64) })).http, 401);
  const a = await kirimTanda('internal_inspeksi.php', isi);
  assert.deepStrictEqual([a.http, a.j.data.sama], [200, false]);
  const b = sql("SELECT c4a_id, uniqueid FROM ins_temuan WHERE temuan_id = 'tm-u1'")[0];
  assert.deepStrictEqual([b.c4a_id, b.uniqueid], ['', 'cafe0001']);
  const ulang = await kirimTanda('internal_inspeksi.php', isi);
  assert.deepStrictEqual([ulang.http, ulang.j.data.sama], [200, true]);
  const lain = await kirimTanda('internal_inspeksi.php', { ...isi, uniqueid: 'cafe0002' });
  assert.deepStrictEqual([lain.http, lain.j.kode], [409, 'UNIQUEID_SUDAH_ADA']);
  const bentrok = await kirimTanda('internal_inspeksi.php', { ...isi, temuanId: 'tm-u2' });
  assert.deepStrictEqual([bentrok.http, bentrok.j.kode], [409, 'UNIQUEID_BENTROK']);
  assert.strictEqual((await kirimTanda('internal_inspeksi.php', { ...isi, temuanId: 'tidak-ada' })).http, 404);
  assert.strictEqual((await kirimTanda('internal_inspeksi.php', { ...isi, uniqueid: 'XYZ' })).http, 422);
});

// ---------------------------------------------------------------------------------------------------------------------------
// Task 6a: Inspeksi Gardu (aturan dari 0704_InsDu.js): master, header + tunggakan WBP, gardu yang diinspeksi (realisasi), harian
// ---------------------------------------------------------------------------------------------------------------------------

const igd = (o = {}) => tiket(isiTiket({ role: 'PETUGAS', u: 'ig-1', jt: 'INSPEKSI_GARDU', tim: 'tim-ig', tn: 'Gardu 1', dv: 'dev-ig', m: ['OPS_INSDU_INPUT'], t: ['OPS_INSDU_INPUT'], ...o }));

async function siapMasterInsDu() {
  await siapMasterAdmin();
  await kirimTanda('impor_inspeksi.php', { tabel: 'master:db_Gardu', kunci: 'gardu_id', baris: [
    { gardu_id: 'g1', 'No Gardu': 'TB0001', 'Status Gardu': 'AKTIF', Penyulang: 'P1', Section: 'S-a', Alamat: 'Jl A', 'Kapasitas (kVA)': 100, Merk: 'Trafindo', section_id: 's2' },
    { gardu_id: 'g2', 'No Gardu': 'TB0002', 'Status Gardu': 'AKTIF', Penyulang: 'P2', Section: 'S-c', Alamat: 'Jl B', 'Kapasitas (kVA)': 50, Merk: 'Unindo' },
    { gardu_id: 'g3', 'No Gardu': 'TB0003', 'Status Gardu': 'NONAKTIF', Penyulang: 'P1', Section: 'Tak Ada' },
    { gardu_id: 'g9', 'No Gardu': 'TB0009', 'Status Gardu': 'NONAKTIF', Penyulang: 'P1', Section: 'S-a' }] });
}

async function headerInsDuHariIni(o = {}) {
  kosongkan('ins_du_header', 'ins_du_realisasi', 'ins_du_pengukuran', 'ins_temuan', 'tiang_audit');
  const id = uuid();
  const r = await panggil('buatHeaderInsDu', { headerId: id }, igd(o));
  return { id, kode: r.j.data.kodeHeader };
}

const kemarin = () => tanggalGeser(-1);
const yymmddDari = (t) => t.slice(2, 4) + t.slice(5, 7) + t.slice(8, 10);

test('inspeksi gardu akses + getMasterInsDu: hanya tim INSPEKSI_GARDU; gardu AKTIF, jenis temuan objek Gardu, tier, tier gardu, pilihan cover', { skip: SKIP }, async () => {
  await siapMasterInsDu();
  assert.deepStrictEqual(galatKode(await panggil('getMasterInsDu', {}, ijr({ m: ['OPS_INSDU_INPUT'] }))), [403, 'AKSES_DITOLAK']);
  assert.deepStrictEqual(galatKode(await panggil('getMasterInsDu', {}, adm({ m: ['OPS_INSDU_INPUT'] }))), [403, 'AKSES_DITOLAK']);
  const r = (await panggil('getMasterInsDu', {}, igd())).j.data;
  assert.deepStrictEqual(r.gardu.map((g) => g.noGardu), ['TB0001', 'TB0002']);
  assert.deepStrictEqual(r.jenisTemuan.map((x) => x.nama), ['Pohon dekat jaringan', 'Trafo bocor']);
  assert.deepStrictEqual([r.tier, r.tierGardu], [['Tier 1', 'Tier 2'], ['Tier 1', 'Tier 2', 'Tier 1 & Tier 2']]);
  assert.deepStrictEqual(r.cover.find((c) => c.kunci === 'jumperanAtas'), { kunci: 'jumperanAtas', pilihan: ['A3C', 'A3CS', 'Protective Sleeve'] });
  assert.strictEqual(r.cover.length, 7);
});

test('header Inspeksi Gardu: kode IGD-<ULP><YYMMDD><NNN>; header kemarin dengan gardu Tier 1 tanpa WBP memblokir header baru (PENGUKURAN_H1_BELUM_LENGKAP); Tier 2 / BATAL / MIGRASI / WBP ada tidak memblokir', { skip: SKIP }, async () => {
  await siapMasterInsDu();
  kosongkan('ins_du_header', 'ins_du_realisasi', 'ins_du_pengukuran', 'ins_temuan', 'tiang_audit');
  const k = kemarin();
  const kodeLalu = 'IGD-TBL' + yymmddDari(k) + '001';
  const seed = async (header, real, ukur) => {
    kosongkan('ins_du_header', 'ins_du_realisasi', 'ins_du_pengukuran');
    await kirimTanda('impor_inspeksi.php', { tabel: 'ins_du_header', baris: [{ header_id: 'h-lalu', kode_header: kodeLalu, tim_id: 'tim-ig', status: 'AKTIF', ...header }] });
    await kirimTanda('impor_inspeksi.php', { tabel: 'ins_du_realisasi', baris: [{ realisasi_id: 'r-lalu', header_id: 'h-lalu', kode_realisasi: kodeLalu + '-GDU.001', no_gardu: 'TB0001', tier: 'Tier 1', tim_id: 'tim-ig', revision: 1, ...real }] });
    if (ukur) await kirimTanda('impor_inspeksi.php', { tabel: 'ins_du_pengukuran', baris: [{ pengukuran_id: 'p-lalu', realisasi_id: 'r-lalu', header_id: 'h-lalu', ...ukur }] });
  };
  await seed({}, {});
  const blok = await panggil('buatHeaderInsDu', { headerId: uuid() }, igd());
  assert.deepStrictEqual([blok.http, blok.j.kode], [409, 'PENGUKURAN_H1_BELUM_LENGKAP']);
  assert.ok(/TB0001/.test(blok.j.galat[0].pesan) && blok.j.galat[0].pesan.includes(kodeLalu), blok.j.galat[0].pesan);
  await seed({}, { tier: 'Tier 2' });
  assert.strictEqual((await panggil('buatHeaderInsDu', { headerId: uuid() }, igd())).http, 200, 'Tier 2 saja tanpa ukur');
  await seed({}, { status_ukur: 'BATAL' });
  assert.strictEqual((await panggil('buatHeaderInsDu', { headerId: uuid() }, igd({ u: 'ig-2', tim: 'tim-ig' }))).http, 200, 'gardu dibatalkan tidak memblokir (header hari ini sudah ada: gabung / duplikat)');
  await seed({ dibuat_oleh: 'MIGRASI' }, {});
  kosongkan('tiang_audit');
  assert.strictEqual((await panggil('buatHeaderInsDu', { headerId: uuid() }, igd())).http, 200, 'header hasil migrasi diabaikan');
  await seed({}, {}, { lwbp_waktu: '2026-11-24T10:00:00.000Z', wbp_waktu: '2026-11-24T19:00:00.000Z' });
  assert.strictEqual((await panggil('buatHeaderInsDu', { headerId: uuid() }, igd({ tim: 'tim-ig' }))).http, 200, 'WBP sudah ada');
  await seed({}, {});
  const lain = await panggil('buatHeaderInsDu', { headerId: uuid() }, igd({ tim: 'tim-lain', u: 'ig-9' }));
  assert.strictEqual(lain.http, 200, 'tunggakan hanya milik tim sendiri');
  const h = await headerInsDuHariIni();
  assert.strictEqual(h.kode, 'IGD-TBL' + YYMMDD + '001');
});

test('simpanRealisasiInsDu: gardu AKTIF dari master, tier pilihan, GARDU_GANDA, kode <header>-GDU.001, status ukur awal, kapasitas / merk dari master atau isian petugas, kiriman ulang = duplikat', { skip: SKIP }, async () => {
  await siapMasterInsDu();
  const h = await headerInsDuHariIni();
  const dasar = { headerId: h.id, garduId: 'g1', tier: 'Tier 1' };
  assert.deepStrictEqual(galatKode(await panggil('simpanRealisasiInsDu', { ...dasar, tier: undefined }, igd())), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await panggil('simpanRealisasiInsDu', { ...dasar, tier: 'Tier 3' }, igd())), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await panggil('simpanRealisasiInsDu', { ...dasar, garduId: 'gx' }, igd())), [400, 'GARDU_TIDAK_DIKENAL']);
  assert.deepStrictEqual(galatKode(await panggil('simpanRealisasiInsDu', { ...dasar, garduId: 'g9' }, igd())), [400, 'GARDU_TIDAK_AKTIF']);
  const ID = uuid();
  const a = await panggil('simpanRealisasiInsDu', { ...dasar, idBaris: ID }, igd());
  assert.deepStrictEqual([a.http, a.j.data.realisasiId, a.j.data.kodeRealisasi, a.j.data.temuanLanjutan, a.j.data.temuanTertinggal], [200, ID, h.kode + '-GDU.001', [], []]);
  const b = sql(`SELECT * FROM ins_du_realisasi WHERE realisasi_id = '${ID}'`)[0];
  assert.deepStrictEqual([b.no_gardu, b.penyulang, b.section, b.alamat, Number(b.kapasitas_kva), b.merk_trafo, b.tier, b.status_ukur, Number(b.jumlah_temuan), b.gardu_id, b.section_id, b.tim_id],
    ['TB0001', 'P1', 'S-a', 'Jl A', 100, 'Trafindo', 'Tier 1', 'BELUM', 0, 'g1', 's2', 'tim-ig']);
  assert.strictEqual((await panggil('simpanRealisasiInsDu', { ...dasar, idBaris: ID }, igd())).j.data.duplikat, true);
  assert.deepStrictEqual(galatKode(await panggil('simpanRealisasiInsDu', dasar, igd())), [409, 'GARDU_GANDA']);
  const t2 = await panggil('simpanRealisasiInsDu', { headerId: h.id, garduId: 'g2', tier: 'Tier 2', kapasitasKva: 160, merkTrafo: 'Baru' }, igd());
  assert.strictEqual(t2.j.data.kodeRealisasi, h.kode + '-GDU.002');
  const c = sql(`SELECT kapasitas_kva, merk_trafo, status_ukur FROM ins_du_realisasi WHERE realisasi_id = '${t2.j.data.realisasiId}'`)[0];
  assert.deepStrictEqual([Number(c.kapasitas_kva), c.merk_trafo, c.status_ukur], [160, 'Baru', 'TANPA_UKUR']);
});

test('simpanRealisasiInsDu: temuan gardu yang belum Selesai dari inspeksi sebelumnya TIDAK disalin; baris terakhir rantai diberi belum_diperbaiki = YA dan dikembalikan sebagai temuanTertinggal', { skip: SKIP }, async () => {
  await siapMasterInsDu();
  const h = await headerInsDuHariIni();
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_temuan', baris: [
    { temuan_id: 'a1', kode_temuan: 'T1', objek_inspeksi: 'Gardu', gardu_id: 'g1', no_gardu: 'TB0001', tanggal: '2026-11-10', kode_header: 'IGD-TBL261110001', status: 'Penugasan Tim', revision: 1, nomor: 1 },
    { temuan_id: 'a2', kode_temuan: 'T2', objek_inspeksi: 'Gardu', gardu_id: 'g1', no_gardu: 'TB0001', temuan_asal_id: 'a1', tanggal: '2026-11-12', kode_header: 'IGD-TBL261112001', status: 'Penugasan Tim', revision: 1, nomor: 2 },
    { temuan_id: 'b1', kode_temuan: 'T3', objek_inspeksi: 'Gardu', gardu_id: 'g1', no_gardu: 'TB0001', tanggal: '2026-11-11', kode_header: 'IGD-TBL261111001', status: 'Selesai', revision: 1, nomor: 3 },
    { temuan_id: 'c1', kode_temuan: 'T4', objek_inspeksi: 'Gardu', gardu_id: 'g2', no_gardu: 'TB0002', tanggal: '2026-11-11', kode_header: 'IGD-TBL261111001', status: 'Penugasan Tim', revision: 1, nomor: 4 }] });
  const a = await panggil('simpanRealisasiInsDu', { headerId: h.id, garduId: 'g1', tier: 'Tier 1' }, igd());
  assert.deepStrictEqual(a.j.data.temuanTertinggal.map((t) => t.temuanId), ['a2'], 'rantai a1 -> a2: hanya yang terakhir; rantai b1 sudah Selesai');
  assert.deepStrictEqual(sql("SELECT temuan_id, belum_diperbaiki FROM ins_temuan ORDER BY temuan_id").map((x) => [x.temuan_id, x.belum_diperbaiki]), [['a1', null], ['a2', 'YA'], ['b1', null], ['c1', null]]);
  assert.strictEqual(Number(sql("SELECT jumlah_temuan FROM ins_du_realisasi")[0].jumlah_temuan), 0, 'tidak disalin');
});

test('getInsDuHarian: header + gardu (statusUkur, masukLaporan: Tier 1 baru masuk setelah LWBP, Tier 2 langsung) + tunggakan laporan sebelumnya; tanpa header = kosong + tunggakan; tim lain tidak melihat', { skip: SKIP }, async () => {
  await siapMasterInsDu();
  const h = await headerInsDuHariIni();
  const r1 = (await panggil('simpanRealisasiInsDu', { headerId: h.id, garduId: 'g1', tier: 'Tier 1' }, igd())).j.data;
  const r2 = (await panggil('simpanRealisasiInsDu', { headerId: h.id, garduId: 'g2', tier: 'Tier 2' }, igd())).j.data;
  const r = (await panggil('getInsDuHarian', {}, igd())).j.data;
  assert.deepStrictEqual([r.tanggal, r.header.headerId, r.header.kodeHeader, r.tunggakan], [HARI_INI, h.id, h.kode, null]);
  const g1 = r.realisasi.find((x) => x.realisasiId === r1.realisasiId);
  const g2 = r.realisasi.find((x) => x.realisasiId === r2.realisasiId);
  assert.deepStrictEqual([g1.noGardu, g1.statusUkur, g1.masukLaporan, g1.perluUkur, g1.pengukuran, g1.temuan, g1.kapasitasKva, g1.merkTrafo], ['TB0001', 'BELUM', false, true, null, [], 100, 'Trafindo']);
  assert.deepStrictEqual([g2.statusUkur, g2.masukLaporan, g2.perluUkur], ['TANPA_UKUR', true, false]);
  assert.deepStrictEqual((await panggil('getInsDuHarian', {}, igd({ tim: 'tim-lain', u: 'ig-9' }))).j.data, { tanggal: HARI_INI, header: null, realisasi: [], tunggakan: null });
  // tunggakan: header tim-lain kemarin tanpa WBP
  const k = kemarin();
  const kodeLalu = 'IGD-TBL' + yymmddDari(k) + '001';
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_du_header', baris: [{ header_id: 'h-lalu', kode_header: kodeLalu, tim_id: 'tim-lain', status: 'AKTIF' }] });
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_du_realisasi', baris: [{ realisasi_id: 'r-lalu', header_id: 'h-lalu', kode_realisasi: kodeLalu + '-GDU.001', no_gardu: 'TB0001', gardu_id: 'g1', tier: 'Tier 1', tim_id: 'tim-lain', revision: 1 }] });
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_du_pengukuran', baris: [{ pengukuran_id: 'p-lalu', realisasi_id: 'r-lalu', header_id: 'h-lalu', lwbp_waktu: '2026-11-24T10:00:00.000Z', lwbp_tegangan_rs: 380, lwbp_beban_r: 40, lwbp_persentase_beban: 55.5, lwbp_kategori_beban: 'Normal', cover_fco_atas: 'Lengkap', catatan: 'ok' }] });
  const t = (await panggil('getInsDuHarian', {}, igd({ tim: 'tim-lain', u: 'ig-9' }))).j.data;
  assert.deepStrictEqual([t.header, t.tunggakan.kodeHeader, t.tunggakan.tanggal, t.tunggakan.realisasi.map((x) => [x.noGardu, x.kurang])], [null, kodeLalu, k, [['TB0001', 'WBP']]]);
  const p = t.tunggakan.realisasi[0].pengukuran;
  assert.deepStrictEqual([p.pengukuranId, p.lwbp.waktu, p.lwbp.teganganRS, p.lwbp.bebanR, p.lwbp.persen, p.lwbp.kategori, p.wbp, p.cover.coverFcoAtas, p.catatan], ['p-lalu', '2026-11-24T10:00:00.000Z', 380, 40, 55.5, 'Normal', null, 'Lengkap', 'ok']);
});

// ---- Task 6b: ubah gardu, pengukuran LWBP / WBP + cover, hapus tunggakan, temuan gardu, foto ----

const NILAI_UKUR = { teganganRS: 400, teganganRT: 400, teganganST: 400, teganganRN: 230, teganganSN: 230, teganganTN: 230, bebanR: 100, bebanS: 100, bebanT: 100, bebanN: 5 };
const COVER_LENGKAP = { coverFcoAtas: 'Lengkap', coverFcoBawah: 'Lengkap', coverBushingTm: 'Belum Lengkap', coverBushingTr: 'Lengkap', coverArrester: 'Tidak Ada', jumperanAtas: 'A3C', jumperanBawah: 'A3CS' };

async function gardu1(tier = 'Tier 1', o = {}) {
  await siapMasterInsDu();
  const h = await headerInsDuHariIni(o);
  const r = (await panggil('simpanRealisasiInsDu', { headerId: h.id, garduId: 'g1', tier }, igd(o))).j.data;
  return { h, r };
}

test('simpanPengukuranInsDu: LWBP wajib 7 cover, WBP tanpa cover dan setelah LWBP; hasil dihitung server (kVA, persen, kategori, tidak seimbang); status BELUM > LWBP > LENGKAP; Tier 2 tanpa ukur', { skip: SKIP }, async () => {
  const { r } = await gardu1();
  const dasar = { realisasiId: r.realisasiId, periode: 'LWBP', ...NILAI_UKUR, ...COVER_LENGKAP };
  assert.deepStrictEqual(galatKode(await panggil('simpanPengukuranInsDu', { ...dasar, coverArrester: undefined }, igd())), [400, 'FIELD_WAJIB']);
  assert.deepStrictEqual(galatKode(await panggil('simpanPengukuranInsDu', { ...dasar, bebanR: undefined }, igd())), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await panggil('simpanPengukuranInsDu', { ...dasar, bebanR: 5000 }, igd())), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await panggil('simpanPengukuranInsDu', { ...dasar, periode: 'WBP' }, igd())), [400, 'FIELD_TIDAK_DIKENAL']);
  const { coverFcoAtas, coverFcoBawah, coverBushingTm, coverBushingTr, coverArrester, jumperanAtas, jumperanBawah, ...tanpaCover } = dasar;
  assert.deepStrictEqual(galatKode(await panggil('simpanPengukuranInsDu', { ...tanpaCover, periode: 'WBP' }, igd())), [409, 'URUTAN_PENGUKURAN']);
  const a = await panggil('simpanPengukuranInsDu', { ...dasar, catatan: 'Aman', waktu: '2026-11-25T03:00:00.000Z' }, igd());
  assert.deepStrictEqual([a.http, a.j.data.statusUkur, a.j.data.masukLaporan, a.j.data.diterapkan], [200, 'LWBP', true, 'TIDAK']);
  const l = a.j.data.pengukuran.lwbp;
  assert.deepStrictEqual([l.waktu, l.teganganRS, l.bebanR, l.kva, l.persen, l.kategori, l.tidakSeimbang, a.j.data.pengukuran.cover.coverArrester, a.j.data.pengukuran.catatan], ['2026-11-25T03:00:00.000Z', 400, 100, 69, 69, 'Cukup', 0, 'Tidak Ada', 'Aman']);
  assert.strictEqual(a.j.data.pengukuran.wbp, null);
  const b = await panggil('simpanPengukuranInsDu', { ...tanpaCover, periode: 'WBP', bebanR: 150, bebanS: 100, bebanT: 50 }, igd());
  assert.deepStrictEqual([b.j.data.statusUkur, b.j.data.pengukuran.wbp.tidakSeimbang, b.j.data.pengukuran.wbp.kva, b.j.data.pengukuran.revision], ['LENGKAP', 50, 69, 2]);
  assert.strictEqual(sql(`SELECT status_ukur FROM ins_du_realisasi WHERE realisasi_id = '${r.realisasiId}'`)[0].status_ukur, 'LENGKAP');
  assert.strictEqual(Number(sql(`SELECT revision FROM ins_du_realisasi WHERE realisasi_id = '${r.realisasiId}'`)[0].revision), 1, 'ringkasan realisasi tanpa menaikkan revision');
  assert.strictEqual(sql('SELECT kode_pengukuran FROM ins_du_pengukuran')[0].kode_pengukuran, a.j.data.pengukuran.kodePengukuran);
  const dua = await panggil('simpanPengukuranInsDu', { ...dasar, bebanR: 200, bebanS: 200, bebanT: 200 }, igd());
  assert.deepStrictEqual([dua.j.data.pengukuran.lwbp.persen, dua.j.data.pengukuran.lwbp.kategori, dua.j.data.pengukuran.revision], [138, 'Buruk', 3], 'simpan ulang periode sama menimpa');
  const t2 = (await panggil('simpanRealisasiInsDu', { headerId: (await panggil('getInsDuHarian', {}, igd())).j.data.header.headerId, garduId: 'g2', tier: 'Tier 2' }, igd())).j.data;
  assert.deepStrictEqual(galatKode(await panggil('simpanPengukuranInsDu', { ...dasar, realisasiId: t2.realisasiId }, igd())), [400, 'TIER_TANPA_PENGUKURAN']);
});

test('simpanPengukuranInsDu: gardu laporan lama hanya boleh disusuli bila tunggakan; milik tim lain / header batal ditolak', { skip: SKIP }, async () => {
  const RL = uuid(), RL2 = uuid();
  await siapMasterInsDu();
  kosongkan('ins_du_header', 'ins_du_realisasi', 'ins_du_pengukuran', 'ins_temuan');
  const kodeLalu = 'IGD-TBL' + yymmddDari(kemarin()) + '001';
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_du_header', baris: [{ header_id: 'h-lalu', kode_header: kodeLalu, tim_id: 'tim-ig', status: 'AKTIF' }] });
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_du_realisasi', baris: [
    { realisasi_id: RL, header_id: 'h-lalu', kode_realisasi: kodeLalu + '-GDU.001', kode_header: kodeLalu, no_gardu: 'TB0001', gardu_id: 'g1', tier: 'Tier 1', tim_id: 'tim-ig', kapasitas_kva: 100, revision: 1 },
    { realisasi_id: RL2, header_id: 'h-lalu', kode_realisasi: kodeLalu + '-GDU.002', kode_header: kodeLalu, no_gardu: 'TB0002', gardu_id: 'g2', tier: 'Tier 2', tim_id: 'tim-ig', revision: 1 }] });
  const dasar = { realisasiId: RL, periode: 'LWBP', ...NILAI_UKUR, ...COVER_LENGKAP };
  assert.deepStrictEqual(galatKode(await panggil('simpanPengukuranInsDu', { ...dasar, realisasiId: RL2 }, igd())), [400, 'TIER_TANPA_PENGUKURAN']);
  assert.deepStrictEqual(galatKode(await panggil('simpanPengukuranInsDu', dasar, igd({ tim: 'tim-lain' }))), [403, 'BUKAN_MILIK_TIM']);
  const susulan = await panggil('simpanPengukuranInsDu', dasar, igd());
  assert.deepStrictEqual([susulan.http, susulan.j.data.statusUkur], [200, 'LWBP'], 'LWBP susulan gardu tunggakan');
  const ia = await panggil('simpanPengukuranInsDu', { realisasiId: RL, periode: 'WBP', ...NILAI_UKUR }, igd());
  assert.deepStrictEqual([ia.http, ia.j.data.statusUkur], [200, 'LENGKAP'], 'WBP susulan');
  assert.deepStrictEqual(galatKode(await panggil('simpanPengukuranInsDu', { realisasiId: RL, periode: 'WBP', ...NILAI_UKUR }, igd())), [403, 'TANGGAL_DI_LUAR_BATAS'], 'sudah lengkap = bukan tunggakan lagi');
  assert.deepStrictEqual(galatKode(await panggil('simpanPengukuranInsDu', { ...dasar, realisasiId: uuid() }, igd())), [404, 'DATA_TIDAK_DITEMUKAN']);
});

test('hapusRealisasiInsDu: hanya gardu tunggakan laporan terakhir tanpa temuan; status BATAL (baris tetap); ulang = duplikat; revision wajib', { skip: SKIP }, async () => {
  const R1 = uuid(), R2 = uuid();
  await siapMasterInsDu();
  kosongkan('ins_du_header', 'ins_du_realisasi', 'ins_du_pengukuran', 'ins_temuan');
  const kodeLalu = 'IGD-TBL' + yymmddDari(kemarin()) + '001';
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_du_header', baris: [{ header_id: 'h-lalu', kode_header: kodeLalu, tim_id: 'tim-ig', status: 'AKTIF' }] });
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_du_realisasi', baris: [
    { realisasi_id: R1, header_id: 'h-lalu', kode_realisasi: kodeLalu + '-GDU.001', kode_header: kodeLalu, no_gardu: 'TB0001', gardu_id: 'g1', tier: 'Tier 1', tim_id: 'tim-ig', revision: 4 },
    { realisasi_id: R2, header_id: 'h-lalu', kode_realisasi: kodeLalu + '-GDU.002', kode_header: kodeLalu, no_gardu: 'TB0002', gardu_id: 'g2', tier: 'Tier 1', tim_id: 'tim-ig', revision: 1 }] });
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_temuan', baris: [{ temuan_id: 'tx', realisasi_id: R2, kode_temuan: 'X' }] });
  assert.deepStrictEqual(galatKode(await panggil('hapusRealisasiInsDu', { realisasiId: R2, revision: 1 }, igd())), [409, 'GARDU_PUNYA_TEMUAN']);
  assert.deepStrictEqual(galatKode(await panggil('hapusRealisasiInsDu', { realisasiId: R1, revision: 1 }, igd())), [409, 'KONFLIK_REVISION']);
  assert.deepStrictEqual(galatKode(await panggil('hapusRealisasiInsDu', { realisasiId: R1, revision: 4 }, igd({ tim: 'tim-lain' }))), [403, 'BUKAN_MILIK_TIM']);
  const ok = await panggil('hapusRealisasiInsDu', { realisasiId: R1, revision: 4 }, igd());
  assert.deepStrictEqual([ok.http, ok.j.data.revision], [200, 5]);
  assert.strictEqual(sql(`SELECT status_ukur FROM ins_du_realisasi WHERE realisasi_id = '${R1}'`)[0].status_ukur, 'BATAL');
  assert.strictEqual((await panggil('hapusRealisasiInsDu', { realisasiId: R1, revision: 5 }, igd())).j.data.duplikat, true);
  assert.deepStrictEqual(galatKode(await panggil('hapusRealisasiInsDu', { realisasiId: 'bukan-uuid', revision: 1 }, igd())), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await panggil('hapusRealisasiInsDu', { realisasiId: uuid(), revision: 1 }, igd())), [404, 'DATA_TIDAK_DITEMUKAN']);
});

test('ubahRealisasiInsDu: revision wajib, tier boleh diganti kecuali terkunci pengukuran / temuan; gardu boleh diganti hanya bila belum ada ukur + temuan (temuan tertinggal gardu baru ditandai); kapasitas berubah = hasil ukur dihitung ulang', { skip: SKIP }, async () => {
  const { h, r } = await gardu1();
  assert.deepStrictEqual(galatKode(await panggil('ubahRealisasiInsDu', { realisasiId: r.realisasiId, revision: 9, tier: 'Tier 1' }, igd())), [409, 'KONFLIK_REVISION']);
  const a = await panggil('ubahRealisasiInsDu', { realisasiId: r.realisasiId, revision: 1, tier: 'Tier 1 & Tier 2', merkTrafo: 'Baru' }, igd());
  assert.deepStrictEqual([a.http, a.j.data.revision, a.j.data.realisasi.tier, a.j.data.realisasi.merkTrafo, a.j.data.masterGardu], [200, 2, 'Tier 1 & Tier 2', 'Baru', false]);
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_temuan', baris: [{ temuan_id: 'tx', realisasi_id: 'tidak-ada', objek_inspeksi: 'Gardu', gardu_id: 'g2', no_gardu: 'TB0002', tanggal: '2026-11-01', kode_header: 'IGD-TBL261101001', status: 'Penugasan Tim', revision: 1 }] });
  const ganti = await panggil('ubahRealisasiInsDu', { realisasiId: r.realisasiId, revision: 2, tier: 'Tier 1 & Tier 2', garduId: 'g2' }, igd());
  assert.deepStrictEqual([ganti.http, ganti.j.data.realisasi.noGardu, ganti.j.data.realisasi.garduId, ganti.j.data.realisasi.temuanTertinggal.map((t) => t.temuanId)], [200, 'TB0002', 'g2', ['tx']]);
  assert.strictEqual(sql("SELECT belum_diperbaiki FROM ins_temuan WHERE temuan_id = 'tx'")[0].belum_diperbaiki, 'YA');
  const ukur = await panggil('simpanPengukuranInsDu', { realisasiId: r.realisasiId, periode: 'LWBP', ...NILAI_UKUR, ...COVER_LENGKAP }, igd());
  assert.strictEqual(ukur.j.data.pengukuran.lwbp.persen, 138, 'kapasitas gardu g2 = 50 kVA: 69/50');
  assert.deepStrictEqual(galatKode(await panggil('ubahRealisasiInsDu', { realisasiId: r.realisasiId, revision: 3, tier: 'Tier 2' }, igd())), [409, 'TIER_TERKUNCI'], 'ada pengukuran, tier baru tanpa Tier 1');
  assert.deepStrictEqual(galatKode(await panggil('ubahRealisasiInsDu', { realisasiId: r.realisasiId, revision: 3, tier: 'Tier 1', garduId: 'g1' }, igd())), [409, 'GARDU_TERKUNCI']);
  const kap = await panggil('ubahRealisasiInsDu', { realisasiId: r.realisasiId, revision: 3, tier: 'Tier 1', kapasitasKva: 100 }, igd());
  assert.strictEqual(kap.j.data.realisasi.pengukuran.lwbp.persen, 69, 'hasil ukur dihitung ulang dengan kapasitas baru');
  assert.deepStrictEqual(galatKode(await panggil('ubahRealisasiInsDu', { realisasiId: r.realisasiId, revision: 4, tier: 'Tier 1' }, igd({ tim: 'tim-lain' }))), [403, 'BUKAN_MILIK_TIM']);
});

test('temuan gardu: tier temuan dari tier gardu (dua tier wajib dipilih), koordinat wajib, kode <gardu>-TGD.001, jumlah temuan + lanjutan di realisasi tanpa menaikkan revision, foto dalam paket, ubah terkunci WO', { skip: SKIP }, async () => {
  const { r } = await gardu1('Tier 1 & Tier 2');
  const dasar = { realisasiId: r.realisasiId, jenisTemuanId: 'jt3', deskripsi: 'Bocor', koordinat: '-2.95, 106.5' };
  assert.deepStrictEqual(galatKode(await panggil('simpanTemuanInsDu', dasar, igd())), [400, 'FIELD_WAJIB'], 'dua tier: tierInspeksi wajib');
  assert.deepStrictEqual(galatKode(await panggil('simpanTemuanInsDu', { ...dasar, tierInspeksi: 'Tier 1', koordinat: undefined }, igd())), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await panggil('simpanTemuanInsDu', { ...dasar, tierInspeksi: 'Tier 1', jenisTemuanId: 'jt2' }, igd())), [400, 'JENIS_TEMUAN_TIDAK_VALID'], 'jt2 hanya Jaringan');
  const foto = buatJpeg(640, 480);
  const ID = uuid();
  const a = await panggil('simpanTemuanInsDu', { ...dasar, tierInspeksi: 'Tier 1', idBaris: ID, foto: { TEMUAN: fotoKirim(foto) } }, igd());
  assert.deepStrictEqual([a.http, a.j.data.temuanId, a.j.data.kodeTemuan, a.j.data.jumlahTemuan, a.j.data.revision, Object.keys(a.j.data.foto)], [200, ID, r.kodeRealisasi + '-TGD.001', 1, 1, ['TEMUAN']]);
  const b = sql(`SELECT objek_inspeksi, tier_inspeksi, tier, no_gardu, gardu_id, penyulang, section, sumber, jenis_temuan FROM ins_temuan WHERE temuan_id = '${ID}'`)[0];
  assert.deepStrictEqual(Object.values(b), ['Gardu', 'Tier 1', 'Tier 1', 'TB0001', 'g1', 'P1', 'S-a', 'INSPEKSI', 'Trafo bocor']);
  assert.deepStrictEqual((({ http, j }) => [http, j.data.duplikat])(await panggil('simpanTemuanInsDu', { ...dasar, tierInspeksi: 'Tier 1', idBaris: ID }, igd())), [200, true]);
  assert.deepStrictEqual(galatKode(await panggil('simpanTemuanInsDu', { ...dasar, tierInspeksi: 'Tier 1', section: 'x' }, igd())), [422, 'DATA_TIDAK_VALID'], 'nomorTiang / section tidak dikenal untuk gardu');
  const hit = sql(`SELECT jumlah_temuan, jumlah_temuan_lanjutan, revision FROM ins_du_realisasi WHERE realisasi_id = '${r.realisasiId}'`)[0];
  assert.deepStrictEqual([Number(hit.jumlah_temuan), Number(hit.jumlah_temuan_lanjutan), Number(hit.revision)], [1, 0, 1]);
  const ub = await panggil('ubahTemuanInsDu', { temuanId: ID, revision: 1, jenisTemuanId: 'jt1', tierInspeksi: 'Tier 2', deskripsi: 'Baru', koordinat: '-2.96, 106.51' }, igd());
  assert.deepStrictEqual([ub.http, ub.j.data.revision, ub.j.data.temuan.jenisTemuan, ub.j.data.temuan.tierInspeksi, ub.j.data.temuan.koordinat], [200, 2, 'Pohon dekat jaringan', 'Tier 2', '-2.960000, 106.510000']);
  assert.deepStrictEqual(galatKode(await panggil('ubahTemuanInsDu', { temuanId: ID, revision: 1, jenisTemuanId: 'jt1', koordinat: '-2.96, 106.51' }, igd())), [409, 'KONFLIK_REVISION']);
  const fotoGet = await panggil('getFotoTemuanInsDu', { temuanId: ID, slot: 'TEMUAN' }, igd());
  assert.deepStrictEqual([fotoGet.http, fotoGet.j.data.mime, fotoGet.j.data.kecil], [200, 'image/jpeg', true]);
  assert.deepStrictEqual(galatKode(await panggil('getFotoTemuanInsDu', { temuanId: ID, slot: 'TEMUAN' }, igd({ tim: 'tim-lain' }))), [403, 'BUKAN_MILIK_TIM']);
  phpKode(`$p = new PDO('sqlite:${dbFile}'); $p->exec("UPDATE ins_temuan SET status_wo = 'TERKIRIM' WHERE temuan_id = '${ID}'");`);
  assert.deepStrictEqual(galatKode(await panggil('ubahTemuanInsDu', { temuanId: ID, revision: 2, jenisTemuanId: 'jt1', koordinat: '-2.96, 106.51' }, igd())), [409, 'WO_SUDAH_DITERUSKAN']);
  const harian = (await panggil('getInsDuHarian', {}, igd())).j.data;
  assert.deepStrictEqual(harian.realisasi[0].temuan.map((t) => t.temuanId), [ID]);
});

// ---------------------------------------------------------------------------------------------------------------------------
// Task 7a: WO tindak lanjut sisi admin (aturan dari 0707_TindakLanjut.js): daftar, teruskan, pindah, tarik, foto
// ---------------------------------------------------------------------------------------------------------------------------

const admWo = (o = {}) => tiket(isiTiket({ role: 'ADMIN', u: 'adm-1', nm: 'Admin Satu', m: ['OPS_PENERUSAN_WO', 'OPS_PINDAH_TIM_TO'], t: ['OPS_PENERUSAN_WO', 'OPS_PINDAH_TIM_TO'], ...o }));

async function siapWo() {
  await siapMasterHartek();
  await kirimTanda('impor_inspeksi.php', { tabel: 'master:db_Tim', kunci: 'tim_id', baris: [
    { tim_id: 'row-1', jenis: 'ROW', nama: 'ROW 1', kode: 'R1', aktif: true }, { tim_id: 'hrt-1', jenis: 'hartek', nama: 'Hartek 1', kode: 'H1', aktif: 'TRUE' },
    { tim_id: 'yan-1', jenis: 'YANDAL', nama: 'Yandal 1', kode: 'Y1', aktif: true }, { tim_id: 'mati', jenis: 'ROW', nama: 'ROW Mati', aktif: false }, { tim_id: 'ins-1', jenis: 'INSPEKSI_JARINGAN', nama: 'Inspeksi 1', aktif: true }] });
  kosongkan('ins_temuan', 'ins_tindak_lanjut', 'ins_wo_riwayat', 'ins_wo_ganda', 'ins_jembatan', 'tiang_audit', 'tiang_foto');
}

/** Temuan siap WO. o menimpa kolom. */
async function temuanWo(o = {}) {
  const id = uuid();
  const k = 'PEG-TBL' + YYMMDD + '001-PNY.001-TJR.' + String(Math.floor(Math.random() * 900) + 100);
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_temuan', baris: [{ temuan_id: id, kode_temuan: k, kode_header: 'PEG-TBL' + YYMMDD + '001', objek_inspeksi: 'Jaringan', penyulang: 'P1', status: 'Penugasan Tim', sumber: 'ADMIN', revision: 1,
    timestamp_update: new Date().toISOString(), jenis_temuan: 'Pohon', ...o }] });
  return { id, kode: o.kode_temuan || k };
}

test('akses WO admin: petugas ditolak; admin boleh', { skip: SKIP }, async () => {
  await siapWo();
  assert.deepStrictEqual(galatKode(await panggil('getWoAdmin', {}, petugas({ m: ['OPS_PENERUSAN_WO'] }))), [403, 'AKSES_DITOLAK']);
  assert.strictEqual((await panggil('getWoAdmin', {}, admWo())).http, 200);
});

test('getWoAdmin: AKTIF (bukan SELESAI) default, BARU / TERKIRIM / DIKERJAKAN / SELESAI / SEMUA; BATAL tersembunyi; ringkasan menghitung semua; tim tujuan aktif ROW / HARTEK / YANDAL', { skip: SKIP }, async () => {
  await siapWo();
  const a = await temuanWo();
  const b = await temuanWo({ status_wo: 'TERKIRIM', tim_tindak_lanjut: 'ROW 1', tim_tindak_lanjut_id: 'row-1', jenis_tim_tindak_lanjut: 'ROW' });
  const c = await temuanWo({ status_wo: 'DIKERJAKAN' });
  const d = await temuanWo({ status_wo: 'SELESAI' });
  const e = await temuanWo({ status_wo: 'BATAL' });
  const ids = (r) => r.j.data.temuan.map((t) => t.temuanId).sort();
  const sama = (x, y) => assert.deepStrictEqual(x, y.sort());
  sama(ids(await panggil('getWoAdmin', {}, admWo())), [a.id, b.id, c.id]);
  sama(ids(await panggil('getWoAdmin', { status: 'BARU' }, admWo())), [a.id]);
  sama(ids(await panggil('getWoAdmin', { status: 'TERKIRIM' }, admWo())), [b.id]);
  sama(ids(await panggil('getWoAdmin', { status: 'DIKERJAKAN' }, admWo())), [c.id]);
  sama(ids(await panggil('getWoAdmin', { status: 'SELESAI' }, admWo())), [d.id]);
  sama(ids(await panggil('getWoAdmin', { status: 'SEMUA' }, admWo())), [a.id, b.id, c.id, d.id]);
  const r = (await panggil('getWoAdmin', {}, admWo())).j.data;
  assert.deepStrictEqual([r.ringkas.baru, r.ringkas.terkirim, r.ringkas.dikerjakan, r.ringkas.selesai, r.ringkas.ganda, r.selisih, r.status], [1, 1, 1, 1, 0, false, 'AKTIF'], 'BATAL punya status_wo BATAL: bukan "baru"');
  assert.deepStrictEqual(r.tim.map((x) => [x.timId, x.jenis]), [['hrt-1', 'HARTEK'], ['row-1', 'ROW'], ['yan-1', 'YANDAL']]);
  assert.ok(r.kursor);
  assert.deepStrictEqual(galatKode(await panggil('getWoAdmin', { status: 'AJAIB' }, admWo())), [422, 'DATA_TIDAK_VALID']);
});

test('getWoAdmin: rentang tanggal, ganda aktif ditandai, pekerjaan WO (tanpa BATAL, rincian Hartek), selisih sejak membawa yang berubah (termasuk BATAL)', { skip: SKIP }, async () => {
  await siapWo();
  const lama = await temuanWo({ kode_header: 'PEG-TBL250101001', timestamp_update: '2025-01-01T00:00:00.000Z' });
  const baru = await temuanWo({ timestamp_update: '2026-01-01T00:00:00.000Z', status_wo: 'DIKERJAKAN' });
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_tindak_lanjut', baris: [
    { tl_id: 'tl-a', temuan_id: baru.id, kode_tl: 'TL1', status: 'DRAFT', jenis_tim: 'HARTEK', pekerjaan: 'Ganti', jumlah: 2, satuan: 'bh', tim_id: 'hrt-1', foto_sebelum_link: 'https://drive.google.com/file/d/S1/view',
      rincian: JSON.stringify({ pekerjaan: [{ id: 'x', nama: 'Ganti', jumlah: 2, satuan: 'bh', material: [{ id: 'm1', nama: 'Kabel', jumlah: 1 }] }, { id: 'tl-b', nama: 'Rabas', jumlah: 1, satuan: 'gw' }], material: [] }), timestamp_update: '2026-11-25T00:00:00.000Z' },
    { tl_id: 'tl-batal', temuan_id: baru.id, kode_tl: 'TL2', status: 'BATAL', jenis_tim: 'HARTEK', tim_id: 'hrt-1' }] });
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_wo_ganda', baris: [{ ganda_id: 'g1', temuan_id: baru.id, tim_id: 'row-1', status: 'KLAIM' }] });
  const r = (await panggil('getWoAdmin', {}, admWo())).j.data;
  const t = r.temuan.find((x) => x.temuanId === baru.id);
  assert.deepStrictEqual([r.temuan.some((x) => x.temuanId === lama.id), t.wo.ganda, r.ringkas.ganda, t.pekerjaanWo.map((x) => x.tlId)], [true, true, 1, ['tl-a']]);
  assert.deepStrictEqual([t.pekerjaanWo[0].jumlah, t.pekerjaanWo[0].foto.SEBELUM, t.pekerjaanWo[0].rincian.pekerjaan.map((x) => x.id), t.pekerjaanWo[0].rincian.pekerjaan[0].material.length, t.pekerjaanWo[0].rincian.material.length],
    [2, 'https://drive.google.com/file/d/S1/view', ['tl-a', 'tl-b'], 1, 1]);
  const rentang = (await panggil('getWoAdmin', { status: 'SEMUA', dari: '2026-01-01' }, admWo())).j.data;
  assert.strictEqual(rentang.temuan.some((x) => x.temuanId === lama.id), false, 'tanggal lama di luar rentang');
  const selisih = (await panggil('getWoAdmin', { sejak: '2026-11-24T00:00:00.000Z' }, admWo())).j.data;
  assert.deepStrictEqual([selisih.selisih, selisih.temuan.map((x) => x.temuanId)], [true, [baru.id]], 'hanya yang berubah sesudah sejak (pekerjaan tl-a)');
  const batal = await temuanWo({ status_wo: 'BATAL', status: 'BATAL', timestamp_update: new Date().toISOString() });
  assert.ok((await panggil('getWoAdmin', { sejak: '2026-11-24T00:00:00.000Z' }, admWo())).j.data.temuan.some((x) => x.temuanId === batal.id), 'selisih membawa BATAL supaya klien membuangnya');
});

test('teruskanWo: baru -> TERKIRIM + "Progress Pekerjaan", tim + riwayat TERUSKAN + audit; revision wajib; tim tidak valid; WO dimulai / selesai / ganda ditolak; kiriman ulang sama = duplikat; pindah lewat menu teruskan ditolak', { skip: SKIP }, async () => {
  await siapWo();
  const t = await temuanWo();
  const dasar = { temuanId: t.id, timId: 'row-1', revision: 1, catatan: 'Segera' };
  assert.deepStrictEqual(galatKode(await panggil('teruskanWo', { ...dasar, timId: 'mati' }, admWo())), [400, 'TIM_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await panggil('teruskanWo', { ...dasar, timId: 'ins-1' }, admWo())), [400, 'TIM_TIDAK_VALID'], 'tim inspeksi bukan tujuan');
  assert.deepStrictEqual(galatKode(await panggil('teruskanWo', { ...dasar, revision: 5 }, admWo())), [409, 'KONFLIK_REVISION']);
  const a = await panggil('teruskanWo', dasar, admWo());
  assert.deepStrictEqual([a.http, a.j.data.revision, a.j.data.pindah, a.j.data.temuan.wo.status, a.j.data.temuan.wo.tim, a.j.data.temuan.wo.catatanAdmin, a.j.data.temuan.status, a.j.data.temuan.wo.diteruskanOleh],
    [200, 2, false, 'TERKIRIM', 'ROW 1', 'Segera', 'Progress Pekerjaan', 'Admin Satu']);
  assert.deepStrictEqual(sql(`SELECT aksi, tim_id, jenis_tim, oleh FROM ins_wo_riwayat WHERE temuan_id = '${t.id}'`), [{ aksi: 'TERUSKAN', tim_id: 'row-1', jenis_tim: 'ROW', oleh: 'Admin Satu' }]);
  assert.strictEqual(sql(`SELECT COUNT(*) AS n FROM tiang_audit WHERE aksi = 'WO_TERUSKAN' AND objek = '${t.kode}'`)[0].n, 1);
  const ulang = await panggil('teruskanWo', dasar, admWo());
  assert.deepStrictEqual([ulang.http, ulang.j.data.duplikat], [200, true], 'antrean HP mengirim ulang sesudah timeout');
  assert.deepStrictEqual(galatKode(await panggil('teruskanWo', { ...dasar, revision: 2, timId: 'hrt-1' }, admWo())), [409, 'WO_PINDAH_DI_MENU_PINDAH']);
  phpKode(`$p = new PDO('sqlite:${dbFile}'); $p->exec("UPDATE ins_temuan SET status_wo = 'DIKERJAKAN' WHERE temuan_id = '${t.id}'");`);
  assert.deepStrictEqual(galatKode(await panggil('teruskanWo', { ...dasar, revision: 2 }, admWo())), [409, 'WO_SUDAH_DIMULAI']);
  phpKode(`$p = new PDO('sqlite:${dbFile}'); $p->exec("UPDATE ins_temuan SET status_wo = 'SELESAI' WHERE temuan_id = '${t.id}'");`);
  assert.deepStrictEqual(galatKode(await panggil('teruskanWo', { ...dasar, revision: 2 }, admWo())), [409, 'WO_SUDAH_SELESAI']);
  const g = await temuanWo();
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_wo_ganda', baris: [{ ganda_id: 'g2', temuan_id: g.id, tim_id: 'row-1', status: 'SIAP' }] });
  assert.deepStrictEqual(galatKode(await panggil('teruskanWo', { temuanId: g.id, timId: 'row-1', revision: 1 }, admWo())), [409, 'WO_GANDA_MENUNGGU']);
});

test('pindahWo: hanya WO TERKIRIM (WO_BELUM_DITERUSKAN), pindah tim = riwayat PINDAH + audit "lama -> baru"; tarikWo: TERKIRIM -> baru + riwayat TARIK, revisi basi sesudah ditarik = duplikat, ganda menunggu ditolak', { skip: SKIP }, async () => {
  await siapWo();
  const t = await temuanWo();
  assert.deepStrictEqual(galatKode(await panggil('pindahWo', { temuanId: t.id, timId: 'row-1', revision: 1 }, admWo())), [409, 'WO_BELUM_DITERUSKAN']);
  assert.deepStrictEqual(galatKode(await panggil('tarikWo', { temuanId: t.id, revision: 1 }, admWo())), [409, 'WO_BELUM_DITERUSKAN']);
  await panggil('teruskanWo', { temuanId: t.id, timId: 'row-1', revision: 1 }, admWo());
  const p = await panggil('pindahWo', { temuanId: t.id, timId: 'hrt-1', revision: 2 }, admWo());
  assert.deepStrictEqual([p.http, p.j.data.pindah, p.j.data.revision, p.j.data.temuan.wo.tim, p.j.data.temuan.wo.jenisTim], [200, true, 3, 'Hartek 1', 'HARTEK']);
  assert.deepStrictEqual(sql(`SELECT aksi, tim_id FROM ins_wo_riwayat WHERE temuan_id = '${t.id}' ORDER BY urut`).map((x) => [x.aksi, x.tim_id]), [['TERUSKAN', 'row-1'], ['PINDAH', 'hrt-1']]);
  assert.strictEqual(sql("SELECT detail FROM tiang_audit WHERE aksi = 'WO_PINDAH'")[0].detail, 'ROW 1 -> Hartek 1');
  assert.deepStrictEqual(galatKode(await panggil('tarikWo', { temuanId: t.id, revision: 2 }, admWo())), [409, 'KONFLIK_REVISION']);
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_wo_ganda', baris: [{ ganda_id: 'g3', temuan_id: t.id, tim_id: 'row-1', status: 'KLAIM' }] });
  assert.deepStrictEqual(galatKode(await panggil('tarikWo', { temuanId: t.id, revision: 3 }, admWo())), [409, 'WO_GANDA_MENUNGGU']);
  kosongkan('ins_wo_ganda');
  const tarik = await panggil('tarikWo', { temuanId: t.id, revision: 3 }, admWo());
  assert.deepStrictEqual([tarik.http, tarik.j.data.revision, tarik.j.data.temuan.wo.status, tarik.j.data.temuan.status, tarik.j.data.temuan.wo.tim], [200, 4, '', 'Penugasan Tim', '']);
  assert.strictEqual(sql(`SELECT aksi FROM ins_wo_riwayat WHERE temuan_id = '${t.id}' ORDER BY urut DESC LIMIT 1`)[0].aksi, 'TARIK');
  const basi = await panggil('tarikWo', { temuanId: t.id, revision: 3 }, admWo());
  assert.deepStrictEqual([basi.http, basi.j.data.duplikat], [200, true]);
});

test('getWoPindah: hanya TERKIRIM (status lain dipaksa), SEMUA lolos untuk sinkron lokal; foto WO admin: temuan (TEMUAN / TIANG) dan pekerjaan (tlId) dari berkas server atau Drive', { skip: SKIP }, async () => {
  await siapWo();
  const a = await temuanWo();
  const b = await temuanWo({ status_wo: 'TERKIRIM', tim_tindak_lanjut_id: 'row-1', foto_temuan_file_id: 'DRVT', foto_temuan_link: 'https://drive.google.com/file/d/DRVT/view' });
  assert.deepStrictEqual((await panggil('getWoPindah', { status: 'SELESAI' }, admWo())).j.data.temuan.map((x) => x.temuanId), [b.id]);
  assert.strictEqual((await panggil('getWoPindah', { status: 'SEMUA' }, admWo())).j.data.temuan.length, 2);
  assert.deepStrictEqual((await panggil('getFotoWoPindah', { temuanId: b.id, slot: 'TEMUAN' }, admWo())).j.data, { temuanId: b.id, slot: 'TEMUAN', sumber: 'drive', fileId: 'DRVT', link: 'https://drive.google.com/file/d/DRVT/view' });
  const foto = buatJpeg(600, 400);
  const tlId = uuid();
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_tindak_lanjut', baris: [{ tl_id: tlId, temuan_id: b.id, kode_tl: 'TLX', status: 'DRAFT', tim_id: 'row-1', foto_sesudah_file_id: 'DRVS', foto_sesudah_link: 'https://drive.google.com/file/d/DRVS/view' }] });
  assert.deepStrictEqual(galatKode(await panggil('getFotoWoAdmin', { temuanId: b.id, slot: 'SEBELUM' }, admWo())), [400, 'FIELD_WAJIB']);
  assert.deepStrictEqual(galatKode(await panggil('getFotoWoAdmin', { temuanId: a.id, tlId, slot: 'SEBELUM' }, admWo())), [404, 'DATA_TIDAK_DITEMUKAN'], 'pekerjaan milik temuan lain');
  assert.strictEqual((await panggil('getFotoWoAdmin', { temuanId: b.id, tlId, slot: 'SESUDAH' }, admWo())).j.data.sumber, 'drive');
  assert.deepStrictEqual(galatKode(await panggil('getFotoWoAdmin', { temuanId: b.id, tlId, slot: 'SEBELUM' }, admWo())), [404, 'FOTO_TIDAK_ADA']);
  fs.mkdirSync(path.join(fotoDir, 'WO'), { recursive: true });
  fs.writeFileSync(path.join(fotoDir, 'WO', 'x.jpg'), foto);
  fs.writeFileSync(path.join(fotoDir, 'WO', 'x_k.jpg'), buatJpeg(100, 70));
  phpKode(`$p = new PDO('sqlite:${garisMiring(dbFile)}'); $p->exec("INSERT INTO tiang_foto (pemilik, pemilik_id, slot, path, sha256, bytes, dibuat_pada) VALUES ('TL', '${tlId}', 'SEBELUM', 'WO/x.jpg', 'aa', 1, '2026-11-25T00:00:00.000Z')");`);
  const kecil = (await panggil('getFotoWoAdmin', { temuanId: b.id, tlId, slot: 'SEBELUM' }, admWo())).j.data;
  const penuh = (await panggil('getFotoWoAdmin', { temuanId: b.id, tlId, slot: 'SEBELUM', ukuran: 'PENUH' }, admWo())).j.data;
  assert.deepStrictEqual([kecil.kecil, penuh.kecil, kecil.tlId, kecil.ukuranByte < penuh.ukuranByte, Buffer.from(penuh.data, 'base64').slice(0, 2).toString('hex')], [true, false, tlId, true, 'ffd8']);
});

// ---------------------------------------------------------------------------------------------------------------------------
// Task 7b: WO tindak lanjut sisi TIM Hartek (aturan dari 0708_TindakLanjut_Tim.js + realisasi Hartek di 0709_TindakLanjut_Selesai.js)
// ---------------------------------------------------------------------------------------------------------------------------

const hrt = (o = {}) => tiket(isiTiket({ role: 'PETUGAS', u: 'h-1', jt: 'HARTEK', tim: 'hrt-1', tn: 'Hartek 1', dv: 'dev-h', m: ['OPS_WO_TIM', 'OPS_HARTEK_INPUT'], t: ['OPS_WO_TIM', 'OPS_HARTEK_INPUT'], ...o }));
const ISO_SEKARANG = () => new Date().toISOString();

async function siapWoTim() {
  await siapMasterHartek2();
  await siapWo();
  await kirimTanda('impor_inspeksi.php', { tabel: 'master:db_Material_Tim', kunci: '_k', baris: [{ _k: 'hrt-1|m1', tim_id: 'hrt-1', material_id: 'm1', aktif: true }] });
  kosongkan('ins_hartek_header', 'ins_hartek_penyulanggardu', 'ins_hartek_pekerjaan', 'ins_hartek_material');
}

/** Temuan yang sudah dikirim ke tim hrt-1; status DIKERJAKAN bila mulai = true. */
async function woHartek(o = {}, mulai = true) {
  return temuanWo({ status_wo: mulai ? 'DIKERJAKAN' : 'TERKIRIM', tim_tindak_lanjut: 'Hartek 1', tim_tindak_lanjut_id: 'hrt-1', jenis_tim_tindak_lanjut: 'HARTEK', waktu_diteruskan: ISO_SEKARANG(),
    section: 'S-a', penyulang: 'P1', koordinat: '-2.900000, 106.500000', ...o });
}

const rincianHp = (...pk) => JSON.stringify({ pekerjaan: pk });

test('WO tim: hanya petugas ROW / Hartek / Yandal (jenis tim lain dan admin 403)', { skip: SKIP }, async () => {
  await siapWoTim();
  assert.strictEqual((await panggil('getWoTim', {}, hrt({ jt: 'ROW', tim: 'row-1' }))).http, 200);
  assert.strictEqual((await panggil('getWoTim', {}, hrt({ jt: 'YANDAL', tim: 'yan-1' }))).http, 200);
  assert.deepStrictEqual(galatKode(await panggil('getWoTim', {}, hrt({ jt: 'INSPEKSI_JARINGAN' }))), [403, 'AKSES_DITOLAK']);
  assert.deepStrictEqual(galatKode(await panggil('getWoTim', {}, adm({ m: ['OPS_WO_TIM'] }))), [403, 'AKSES_DITOLAK']);
  assert.strictEqual((await panggil('getWoTim', {}, hrt())).http, 200);
});

test('getWoTim: TERKIRIM + DIKERJAKAN + SELESAI 7 hari milik tim (urut DIKERJAKAN dulu), master pekerjaan / material izin tim / kepemilikan, slot wajib, laporan utama ada atau belum', { skip: SKIP }, async () => {
  await siapWoTim();
  const kerja = await woHartek();
  const kirim = await woHartek({}, false);
  const selesaiBaru = await woHartek({ status_wo: 'SELESAI', waktu_selesai: ISO_SEKARANG() });
  const selesaiLama = await woHartek({ status_wo: 'SELESAI', waktu_selesai: '2020-01-01T00:00:00.000Z' });
  const lain = await temuanWo({ status_wo: 'TERKIRIM', tim_tindak_lanjut_id: 'row-1' });
  const r = (await panggil('getWoTim', {}, hrt())).j.data;
  assert.deepStrictEqual([r.jenisTim, r.slotWajib], ['HARTEK', ['SEBELUM', 'SESUDAH']]);
  assert.deepStrictEqual(r.wo.map((x) => x.temuanId), [kerja.id, kirim.id, selesaiBaru.id]);
  assert.ok(![selesaiLama.id, lain.id].some((i) => r.wo.some((x) => x.temuanId === i)));
  assert.deepStrictEqual(r.master.jenis.map((x) => x.nama), ['Perbaikan Grounding', 'Ganti Isolator', 'Pasang Grounding', 'Pemerataan Beban Gardu', 'Servis Trafo']);
  assert.deepStrictEqual(r.master.material, [{ materialId: 'm1', nama: 'Kabel Twisted', satuan: 'm' }]);
  assert.deepStrictEqual(r.master.kepemilikan.map((x) => x.nama), ['PLN', 'Vendor']);
  assert.deepStrictEqual(r.master.jenisPeralatan.map((x) => x.nama), ['Arrester']);
  assert.strictEqual(r.laporanUtamaAda, false);
  await panggil('buatHeaderHartek', {}, hrt());
  assert.strictEqual((await panggil('getWoTim', {}, hrt())).j.data.laporanUtamaAda, true);
});

test('mulaiWo: TERKIRIM -> DIKERJAKAN (revision naik, audit), kiriman ulang = duplikat, selesai ditolak, revisi salah 409; tim lain: BUKAN_MILIK_TIM, tim lama: WO_DIPINDAH, paksa = klaim WO ganda', { skip: SKIP }, async () => {
  await siapWoTim();
  const t = await woHartek({}, false);
  assert.deepStrictEqual(galatKode(await panggil('mulaiWo', { temuanId: t.id, revision: 9 }, hrt())), [409, 'KONFLIK_REVISION']);
  assert.deepStrictEqual(galatKode(await panggil('mulaiWo', { temuanId: t.id, revision: 1 }, hrt({ tim: 'hrt-9' }))), [403, 'BUKAN_MILIK_TIM']);
  const a = await panggil('mulaiWo', { temuanId: t.id, revision: 1 }, hrt());
  assert.deepStrictEqual([a.http, a.j.data.revision, a.j.data.temuan.wo.status, a.j.data.temuan.wo.dimulaiOleh], [200, 2, 'DIKERJAKAN', 'h-1']);
  assert.strictEqual(sql(`SELECT COUNT(*) AS n FROM tiang_audit WHERE aksi = 'WO_MULAI' AND objek = '${t.kode}'`)[0].n, 1);
  assert.strictEqual((await panggil('mulaiWo', { temuanId: t.id, revision: 1 }, hrt())).j.data.duplikat, true);
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_wo_riwayat', baris: [{ riwayat_id: 'rw1', temuan_id: t.id, tim_id: 'hrt-lama', aksi: 'TERUSKAN' }] });
  assert.deepStrictEqual(galatKode(await panggil('mulaiWo', { temuanId: t.id, revision: 2 }, hrt({ tim: 'hrt-lama' }))), [409, 'WO_DIPINDAH']);
  const klaim = await panggil('mulaiWo', { temuanId: t.id, revision: 2, paksa: true }, hrt({ tim: 'hrt-lama', tn: 'Hartek Lama', u: 'h-9' }));
  assert.deepStrictEqual([klaim.http, klaim.j.data.ganda], [200, true]);
  assert.deepStrictEqual(sql(`SELECT tim_id, status, jenis_tim FROM ins_wo_ganda WHERE temuan_id = '${t.id}'`), [{ tim_id: 'hrt-lama', status: 'KLAIM', jenis_tim: 'HARTEK' }]);
  const ulang = await panggil('mulaiWo', { temuanId: t.id, revision: 2 }, hrt({ tim: 'hrt-lama' }));
  assert.deepStrictEqual([ulang.http, ulang.j.data.duplikat, ulang.j.data.ganda], [200, true, true]);
  phpKode(`$p = new PDO('sqlite:${dbFile}'); $p->exec("UPDATE ins_temuan SET status_wo = 'SELESAI' WHERE temuan_id = '${t.id}'");`);
  assert.deepStrictEqual(galatKode(await panggil('mulaiWo', { temuanId: t.id, revision: 2 }, hrt())), [409, 'WO_SUDAH_SELESAI']);
});

test('simpanPekerjaanWo (Hartek): WO harus DIKERJAKAN, koordinat wajib, jenis + jumlah atau rincian (banyak pekerjaan + material per pekerjaan), kode <temuan>-TL.001, kiriman ulang = duplikat', { skip: SKIP }, async () => {
  await siapWoTim();
  const belum = await woHartek({}, false);
  const t = await woHartek();
  const dasar = { temuanId: t.id, koordinat: '-2.9, 106.5', jenisId: 'j1', jumlah: 3 };
  assert.deepStrictEqual(galatKode(await panggil('simpanPekerjaanWo', { ...dasar, temuanId: belum.id }, hrt())), [409, 'WO_BELUM_DIMULAI']);
  assert.deepStrictEqual(galatKode(await panggil('simpanPekerjaanWo', { ...dasar, koordinat: undefined }, hrt())), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await panggil('simpanPekerjaanWo', { ...dasar, jenisId: undefined }, hrt())), [400, 'FIELD_WAJIB']);
  assert.deepStrictEqual(galatKode(await panggil('simpanPekerjaanWo', { ...dasar, jumlah: undefined }, hrt())), [400, 'FIELD_WAJIB']);
  assert.deepStrictEqual(galatKode(await panggil('simpanPekerjaanWo', { ...dasar, jenisId: 'jx' }, hrt())), [400, 'PEKERJAAN_TIDAK_DIKENAL']);
  const ID = uuid();
  const a = await panggil('simpanPekerjaanWo', { ...dasar, idBaris: ID, catatan: 'Isolator' }, hrt());
  assert.deepStrictEqual([a.http, a.j.data.tlId, a.j.data.kodeTl, a.j.data.revision, a.j.data.pekerjaan.pekerjaan, a.j.data.pekerjaan.jumlah, a.j.data.pekerjaan.satuan, a.j.data.pekerjaan.status], [200, ID, t.kode + '-TL.001', 1, 'Ganti Isolator', 3, 'bh', 'DRAFT']);
  const b = sql(`SELECT * FROM ins_tindak_lanjut WHERE tl_id = '${ID}'`)[0];
  assert.deepStrictEqual([b.jenis_tim, b.tim_id, b.penyulang, b.koordinat, b.catatan, b.kode_temuan, b.temuan_id, b.tanggal], ['HARTEK', 'hrt-1', 'P1', '-2.900000, 106.500000', 'Isolator', t.kode, t.id, HARI_INI]);
  assert.deepStrictEqual((({ http, j }) => [http, j.data.duplikat])(await panggil('simpanPekerjaanWo', { ...dasar, idBaris: ID }, hrt())), [200, true]);
  assert.deepStrictEqual(galatKode(await panggil('simpanPekerjaanWo', { ...dasar, idBaris: ID }, hrt({ tim: 'hrt-2' }))), [409, 'ID_DIPAKAI']);
  const id2 = uuid(), mat = uuid();
  const rinci = await panggil('simpanPekerjaanWo', { temuanId: t.id, koordinat: '-2.9, 106.5', rincian: rincianHp({ jenisId: 'j1', jumlah: 2, material: [{ id: mat, materialId: 'm1', jumlah: 4, kepemilikan: 'pln' }] }, { id: id2, jenisId: 'j2', jumlah: 1 }) }, hrt());
  assert.strictEqual(rinci.http, 200);
  const rp = rinci.j.data.pekerjaan.rincian;
  assert.deepStrictEqual([rp.pekerjaan.map((x) => [x.nama, x.jumlah, x.satuan]), rp.pekerjaan[0].material.map((m) => [m.nama, m.jumlah, m.satuan, m.kepemilikan]), rp.pekerjaan[0].id, rp.pekerjaan[1].id, rp.material.length],
    [[['Ganti Isolator', 2, 'bh'], ['Perbaikan Grounding', 1, '']], [['Kabel Twisted', 4, 'm', 'PLN']], rinci.j.data.tlId, id2, 1]);
  const buruk = (x) => panggil('simpanPekerjaanWo', { temuanId: t.id, koordinat: '-2.9, 106.5', rincian: x }, hrt());
  assert.deepStrictEqual(galatKode(await buruk('bukan json')), [400, 'FORMAT_SALAH']);
  assert.deepStrictEqual(galatKode(await buruk(rincianHp({ jenisId: 'j1', jumlah: 1, material: [{ id: uuid(), materialId: 'm2', jumlah: 1, kepemilikan: 'PLN' }] }))), [400, 'MATERIAL_TIDAK_VALID'], 'm2 bukan izin tim');
  assert.deepStrictEqual(galatKode(await buruk(rincianHp({ jenisId: 'j1', jumlah: 1, material: [{ id: uuid(), materialId: 'm1', jumlah: 1, kepemilikan: 'Swasta' }] }))), [400, 'KEPEMILIKAN_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await buruk(JSON.stringify({ pekerjaan: [] }))), [400, 'FIELD_WAJIB']);
});

test('uploadFotoWo + ubahPekerjaanWo: foto SEBELUM dulu; ubah pekerjaan hanya sesudah foto sebelum dan sebelum foto sesudah; foto sama = DUPLIKAT, beda = FOTO_SUDAH_ADA; metadata tersimpan; berkas di server', { skip: SKIP }, async () => {
  await siapWoTim();
  const t = await woHartek();
  const tl = (await panggil('simpanPekerjaanWo', { temuanId: t.id, koordinat: '-2.9, 106.5', jenisId: 'j1', jumlah: 3 }, hrt())).j.data;
  const ubah = (o = {}) => panggil('ubahPekerjaanWo', { temuanId: t.id, tlId: tl.tlId, revision: 2, koordinat: '-2.9, 106.5', jenisId: 'j2', jumlah: 5, ...o }, hrt());
  assert.deepStrictEqual(galatKode(await ubah()), [409, 'FOTO_SEBELUM_BELUM_ADA']);
  const foto = buatJpeg(800, 600);
  const kirim = (slot, buf = foto, o = {}) => panggil('uploadFotoWo', { tlId: tl.tlId, slot, ...fotoKirim(buf), sumber: 'KAMERA', lat: -2.9, lng: 106.5, akurasiM: 6, ...o }, hrt());
  assert.deepStrictEqual(galatKode(await kirim('SEBELUM', foto, { sha256: 'a'.repeat(64) })), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await kirim('SEBELUM', foto, { lat: undefined })), [400, 'FIELD_WAJIB']);
  const a = await kirim('SEBELUM');
  assert.deepStrictEqual([a.http, a.j.data.status, a.j.data.slot], [200, 'OK', 'SEBELUM']);
  const meta = JSON.parse(sql(`SELECT foto_meta FROM ins_tindak_lanjut WHERE tl_id = '${tl.tlId}'`)[0].foto_meta);
  assert.deepStrictEqual([meta.SEBELUM.sumber, meta.SEBELUM.lat, meta.SEBELUM.akurasi, meta.SEBELUM.sha256.length], ['KAMERA', -2.9, 6, 64]);
  const f = sql(`SELECT path FROM tiang_foto WHERE pemilik = 'TL' AND pemilik_id = '${tl.tlId}' AND slot = 'SEBELUM'`)[0];
  assert.ok(fs.existsSync(path.join(fotoDir, f.path)));
  assert.strictEqual((await kirim('SEBELUM')).j.data.status, 'DUPLIKAT');
  assert.deepStrictEqual(galatKode(await kirim('SEBELUM', buatJpeg(300, 200))), [409, 'FOTO_SUDAH_ADA']);
  const ok = await ubah();
  assert.deepStrictEqual([ok.http, ok.j.data.revision, ok.j.data.pekerjaan.pekerjaan, ok.j.data.pekerjaan.jumlah], [200, 3, 'Perbaikan Grounding', 5]);
  assert.deepStrictEqual(galatKode(await ubah({ revision: 1 })), [409, 'KONFLIK_REVISION']);
  await kirim('SESUDAH');
  assert.deepStrictEqual(galatKode(await ubah({ revision: 4 })), [409, 'FOTO_SESUDAH_SUDAH_ADA']);
  assert.deepStrictEqual(galatKode(await kirim('SEBELUM', foto, { tlId: uuid() })), [404, 'DATA_TIDAK_DITEMUKAN']);
  const kecil = (await panggil('getFotoWoTim', { temuanId: t.id, tlId: tl.tlId, slot: 'SEBELUM' }, hrt())).j.data;
  assert.deepStrictEqual([kecil.slot, kecil.mime, kecil.tlId, typeof kecil.data], ['SEBELUM', 'image/jpeg', tl.tlId, 'string']);
  assert.deepStrictEqual(galatKode(await panggil('getFotoWoTim', { temuanId: t.id, tlId: tl.tlId, slot: 'SEBELUM' }, hrt({ tim: 'hrt-9' }))), [403, 'BUKAN_MILIK_TIM']);
});

/** WO + satu pekerjaan Hartek DRAFT dengan foto SEBELUM + SESUDAH. */
async function woSiapSelesai(rincian) {
  const t = await woHartek();
  const tl = (await panggil('simpanPekerjaanWo', { temuanId: t.id, koordinat: '-2.9, 106.5', ...(rincian ? { rincian } : { jenisId: 'j1', jumlah: 3 }) }, hrt())).j.data;
  const foto = buatJpeg(400, 300);
  for (const slot of ['SEBELUM', 'SESUDAH']) await panggil('uploadFotoWo', { tlId: tl.tlId, slot, ...fotoKirim(foto), sumber: 'KAMERA' }, hrt());
  return { t, tl };
}

test('selesaiWo (Hartek): butuh pekerjaan + foto SEBELUM / SESUDAH + laporan utama; PG Jaringan baru wajib daerah + jumlahGawang; pekerjaan, material, PG masuk realisasi Hartek (id = tl_id), baris jadi TERCATAT, temuan Selesai', { skip: SKIP }, async () => {
  await siapWoTim();
  const kosong = await woHartek();
  assert.deepStrictEqual(galatKode(await panggil('selesaiWo', { temuanId: kosong.id, revision: 1 }, hrt())), [400, 'WO_TANPA_PEKERJAAN']);
  const tanpaFoto = await woHartek();
  await panggil('simpanPekerjaanWo', { temuanId: tanpaFoto.id, koordinat: '-2.9, 106.5', jenisId: 'j1', jumlah: 1 }, hrt());
  assert.deepStrictEqual(galatKode(await panggil('selesaiWo', { temuanId: tanpaFoto.id, revision: 1 }, hrt())), [400, 'FOTO_BELUM_LENGKAP']);
  const mat = uuid(), id2 = uuid();
  const { t, tl } = await woSiapSelesai(rincianHp({ jenisId: 'j1', jumlah: 2, material: [{ id: mat, materialId: 'm1', jumlah: 4, kepemilikan: 'PLN' }] }, { id: id2, jenisId: 'j2', jumlah: 1 }));
  assert.deepStrictEqual(galatKode(await panggil('selesaiWo', { temuanId: t.id, revision: 1 }, hrt())), [400, 'WO_BUTUH_LAPORAN_UTAMA']);
  const h = await panggil('buatHeaderHartek', {}, hrt());
  assert.deepStrictEqual(galatKode(await panggil('selesaiWo', { temuanId: t.id, revision: 1 }, hrt())), [400, 'FIELD_WAJIB'], 'PG Jaringan baru: daerah + jumlahGawang wajib');
  assert.deepStrictEqual(galatKode(await panggil('selesaiWo', { temuanId: t.id, revision: 9, daerah: 'Dusun', jumlahGawang: 3 }, hrt())), [409, 'KONFLIK_REVISION']);
  const ok = await panggil('selesaiWo', { temuanId: t.id, revision: 1, daerah: 'Dusun 1', jumlahGawang: 3 }, hrt());
  assert.strictEqual(ok.http, 200);
  assert.deepStrictEqual([ok.j.data.tindakLanjut, ok.j.data.temuan.status, ok.j.data.temuan.wo.status, ok.j.data.temuan.wo.jumlahPekerjaan, ok.j.data.realisasi.map((x) => x.tlId)], ['Ganti Isolator 2 bh, Perbaikan Grounding 1', 'Selesai', 'SELESAI', 1, [tl.tlId]]);
  const pg = sql('SELECT * FROM ins_hartek_penyulanggardu')[0];
  assert.deepStrictEqual([pg.kode_pg, pg.jenis_pekerjaan, pg.penyulang, pg.section, pg.daerah, Number(pg.jumlah_gawang), pg.header_id], [h.j.data.kodeHeader + '-PNY.001', 'Jaringan', 'P1', 'S-a', 'Dusun 1', 3, h.j.data.headerId]);
  const pk = sql('SELECT pekerjaan_id, kode_pekerjaan, pekerjaan, jumlah_pekerjaan, satuan_pekerjaan, pg_id FROM ins_hartek_pekerjaan ORDER BY kode_pekerjaan');
  assert.deepStrictEqual(pk.map((x) => [x.pekerjaan_id, x.kode_pekerjaan, x.pekerjaan, Number(x.jumlah_pekerjaan)]), [[tl.tlId, pg.kode_pg + '-PKJ.001', 'Ganti Isolator', 2], [id2, pg.kode_pg + '-PKJ.002', 'Perbaikan Grounding', 1]]);
  const mt = sql('SELECT material_id, kode_material, pekerjaan_id, material, jumlah, kepemilikan FROM ins_hartek_material');
  assert.deepStrictEqual(mt.map((x) => [x.material_id, x.kode_material, x.pekerjaan_id, x.material, Number(x.jumlah), x.kepemilikan]), [[mat, pk[0].kode_pekerjaan + '-MAT.001', tl.tlId, 'Kabel Twisted', 4, 'PLN']]);
  const tlBaru = sql(`SELECT status, kode_realisasi_modul, realisasi_modul_id FROM ins_tindak_lanjut WHERE tl_id = '${tl.tlId}'`)[0];
  assert.deepStrictEqual([tlBaru.status, tlBaru.kode_realisasi_modul, tlBaru.realisasi_modul_id], ['TERCATAT', pk[0].kode_pekerjaan + ', ' + pk[1].kode_pekerjaan, tl.tlId]);
  // 10 Des 2026 (Ketua): foto tindak lanjut dari realisasi (tiang_foto pemilik TL) ikut ditulis ke temuan
  const fTl = sql(`SELECT foto_tl_sebelum_path, foto_tl_pekerjaan_path, foto_tl_sesudah_path FROM ins_temuan WHERE temuan_id = '${t.id}'`)[0];
  const fAsal = sql(`SELECT slot, path FROM tiang_foto WHERE pemilik = 'TL' AND pemilik_id = '${tl.tlId}'`);
  const asal = Object.fromEntries(fAsal.map((x) => [x.slot, x.path]));
  assert.deepStrictEqual([fTl.foto_tl_sebelum_path || '', fTl.foto_tl_sesudah_path || ''], [asal.SEBELUM || '', asal.SESUDAH || ''], 'foto SEBELUM / SESUDAH tersalin ke temuan');
  assert.ok((fTl.foto_tl_sebelum_path || '') !== '', 'foto SEBELUM terisi');
  assert.deepStrictEqual((({ http, j }) => [http, j.data.duplikat])(await panggil('selesaiWo', { temuanId: t.id, revision: 1 }, hrt())), [200, true], 'kiriman ulang sesudah selesai');
  assert.deepStrictEqual(galatKode(await panggil('ubahPekerjaanHartek', { pekerjaanId: tl.tlId, revision: 1, jumlahPekerjaan: 9 }, hrt())), [409, 'TERKUNCI_WO'], 'pekerjaan hasil WO terkunci di modul Hartek');
});

test('selesaiWo (Hartek): lokasi Gardu memakai PG gardu hari ini (dibuat dari db_Gardu bila belum ada, tanpa daerah / gawang); PG Jaringan yang sudah ada dipakai ulang', { skip: SKIP }, async () => {
  await siapWoTim();
  const g = await woHartek({ objek_inspeksi: 'Gardu', gardu_id: 'g1', no_gardu: 'TB0001', section: 'S-a' });
  const tlG = (await panggil('simpanPekerjaanWo', { temuanId: g.id, koordinat: '-2.9, 106.5', jenisId: 'j4', jumlah: 1 }, hrt())).j.data;
  const foto = buatJpeg(300, 200);
  for (const slot of ['SEBELUM', 'SESUDAH']) await panggil('uploadFotoWo', { tlId: tlG.tlId, slot, ...fotoKirim(foto) }, hrt());
  const h = (await panggil('buatHeaderHartek', {}, hrt())).j.data;
  const ok = await panggil('selesaiWo', { temuanId: g.id, revision: 1 }, hrt());
  assert.strictEqual(ok.http, 200);
  const pg = sql('SELECT kode_pg, jenis_pekerjaan, no_gardu, gardu_id, daerah, koordinat FROM ins_hartek_penyulanggardu')[0];
  assert.deepStrictEqual([pg.kode_pg, pg.jenis_pekerjaan, pg.no_gardu, pg.gardu_id, pg.daerah, pg.koordinat], [h.kodeHeader + '-GRD.001', 'Gardu', 'TB0001', 'g1', 'Jl A', '-2.950000, 106.500000']);
  const j1 = await woSiapSelesai();
  const j2 = await woSiapSelesai();
  assert.strictEqual((await panggil('selesaiWo', { temuanId: j1.t.id, revision: 1, daerah: 'D', jumlahGawang: 1 }, hrt())).http, 200);
  assert.strictEqual((await panggil('selesaiWo', { temuanId: j2.t.id, revision: 1 }, hrt())).http, 200, 'PG Jaringan P1 / S-a sudah ada: tidak perlu daerah lagi');
  assert.strictEqual(sql("SELECT COUNT(*) AS n FROM ins_hartek_penyulanggardu WHERE jenis_pekerjaan = 'Jaringan'")[0].n, 1);
});

test('selesaiWo dengan WO ganda aktif atau tim klaim: Selesai DITAHAN (baris SIAP di WO ganda, isian daerah / gawang disimpan), tidak masuk realisasi, temuan belum Selesai', { skip: SKIP }, async () => {
  await siapWoTim();
  const { t, tl } = await woSiapSelesai();
  await panggil('buatHeaderHartek', {}, hrt());
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_wo_ganda', baris: [{ ganda_id: 'gx', temuan_id: t.id, tim_id: 'row-1', status: 'KLAIM' }] });
  const r = await panggil('selesaiWo', { temuanId: t.id, revision: 1, daerah: 'Dusun', jumlahGawang: 2 }, hrt());
  assert.deepStrictEqual([r.http, r.j.data.menungguVerifikasi], [200, true]);
  const g = sql(`SELECT tim_id, status, catatan FROM ins_wo_ganda WHERE temuan_id = '${t.id}' ORDER BY urut`);
  assert.deepStrictEqual(g.map((x) => [x.tim_id, x.status]), [['row-1', 'KLAIM'], ['hrt-1', 'SIAP']]);
  assert.deepStrictEqual(JSON.parse(g[1].catatan), { daerah: 'Dusun', jumlahGawang: 2 });
  assert.strictEqual(sql('SELECT COUNT(*) AS n FROM ins_hartek_pekerjaan')[0].n, 0);
  assert.strictEqual(sql(`SELECT status FROM ins_tindak_lanjut WHERE tl_id = '${tl.tlId}'`)[0].status, 'DRAFT');
  assert.strictEqual(sql(`SELECT status_wo FROM ins_temuan WHERE temuan_id = '${t.id}'`)[0].status_wo, 'DIKERJAKAN');
});

// ---------------------------------------------------------------------------------------------------------------------------
// Task 7c: WO ganda (verifikasi admin), hapus pekerjaan / WO, peta temuan + rekap jenis (aturan dari 0710, 0711, 0707)
// ---------------------------------------------------------------------------------------------------------------------------

const admG = (o = {}) => { const m = ['OPS_PENERUSAN_WO', 'OPS_PINDAH_TIM_TO', 'OPS_WO_GANDA', 'OPS_PETA_TEMUAN']; return tiket(isiTiket({ role: 'ADMIN', u: 'adm-1', nm: 'Admin Satu', m, t: m, ...o })); };
const impTl = (baris) => kirimTanda('impor_inspeksi.php', { tabel: 'ins_tindak_lanjut', baris });
const impGanda = (baris) => kirimTanda('impor_inspeksi.php', { tabel: 'ins_wo_ganda', baris });
const barisTl = (t, o) => ({ tl_id: uuid(), temuan_id: t.id, kode_temuan: t.kode, kode_tl: t.kode + '-TL.' + String(Math.floor(Math.random() * 900) + 100), status: 'DRAFT', jenis_tim: 'HARTEK', tim_id: 'hrt-1', tim: 'Hartek 1', pekerjaan: 'Ganti Isolator', jumlah: 1, satuan: 'bh', revision: 1, ...o });
const WO_HRT = { status_wo: 'DIKERJAKAN', tim_tindak_lanjut: 'Hartek 1', tim_tindak_lanjut_id: 'hrt-1', jenis_tim_tindak_lanjut: 'HARTEK' };

test('getWoGanda: hanya admin menu WO ganda; MENUNGGU = ada klaim aktif (pemilik dulu, tim klaim, pekerjaan tiap tim, keduanyaUnggah); SELESAI = diputuskan 30 hari terakhir', { skip: SKIP }, async () => {
  await siapWo();
  const t = await temuanWo(WO_HRT);
  const lama = await temuanWo({ status_wo: 'DIKERJAKAN', tim_tindak_lanjut_id: 'hrt-1' });
  const tua = await temuanWo({ status_wo: 'DIKERJAKAN', tim_tindak_lanjut_id: 'hrt-1' });
  await impTl([barisTl(t, {}), barisTl(t, { tim_id: 'row-1', tim: 'ROW 1', jenis_tim: 'ROW' }), barisTl(t, { status: 'BATAL' })]);
  await impGanda([{ ganda_id: 'g1', temuan_id: t.id, tim_id: 'row-1', tim: 'ROW 1', jenis_tim: 'ROW', status: 'KLAIM', waktu_klaim: '2026-11-25T01:00:00.000Z' },
    { ganda_id: 'g2', temuan_id: lama.id, tim_id: 'row-1', status: 'DIPILIH', waktu_putusan: new Date().toISOString() },
    { ganda_id: 'g3', temuan_id: tua.id, tim_id: 'row-1', status: 'DIPILIH', waktu_putusan: '2020-01-01T00:00:00.000Z' }]);
  assert.deepStrictEqual(galatKode(await panggil('getWoGanda', {}, admG({ m: ['OPS_PENERUSAN_WO'] }))), [403, 'AKSES_DITOLAK']);
  assert.deepStrictEqual(galatKode(await panggil('getWoGanda', {}, petugas({ m: ['OPS_WO_GANDA'] }))), [403, 'AKSES_DITOLAK']);
  const r = (await panggil('getWoGanda', {}, admG())).j.data;
  assert.deepStrictEqual([r.status, r.menunggu, r.ganda.map((x) => x.temuanId)], ['MENUNGGU', 1, [t.id]]);
  const g = r.ganda[0];
  assert.deepStrictEqual(g.tim.map((x) => [x.timId, x.pemilik, x.status, x.pekerjaan.length]), [['hrt-1', true, '', 1], ['row-1', false, 'KLAIM', 1]]);
  assert.strictEqual(g.keduanyaUnggah, true);
  const s = (await panggil('getWoGanda', { status: 'SELESAI' }, admG())).j.data;
  assert.deepStrictEqual(s.ganda.map((x) => x.temuanId), [lama.id], 'putusan lebih tua dari 30 hari tidak ikut');
  assert.deepStrictEqual(galatKode(await panggil('getWoGanda', { status: 'LAIN' }, admG())), [422, 'DATA_TIDAK_VALID']);
});

test('putuskanWoGanda: tim klaim dipilih = DIPILIH + pemilik lama DITOLAK, pekerjaan DRAFT tim lain BATAL, WO milik tim terpilih (DIKERJAKAN, riwayat VERIFIKASI); salah tim, sudah diputuskan, SELESAI ditolak', { skip: SKIP }, async () => {
  await siapWo();
  const t = await temuanWo({ ...WO_HRT, status: 'Progress Pekerjaan', dimulai_oleh: 'h-1', waktu_mulai: '2026-11-25T01:00:00.000Z' });
  const tl1 = barisTl(t, {}), tl2 = barisTl(t, { tim_id: 'row-1', tim: 'ROW 1', jenis_tim: 'ROW' }), tlSel = barisTl(t, { status: 'TERCATAT' });
  await impTl([tl1, tl2, tlSel]);
  await impGanda([{ ganda_id: 'g1', temuan_id: t.id, tim_id: 'row-1', tim: 'ROW 1', jenis_tim: 'ROW', status: 'KLAIM', waktu_klaim: '2026-11-25T02:00:00.000Z', diklaim_oleh: 'r-1' }]);
  const url = (o = {}) => panggil('putuskanWoGanda', { temuanId: t.id, timId: 'row-1', ...o }, admG());
  assert.deepStrictEqual(galatKode(await url({ timId: 'tim-asing' })), [400, 'TIM_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await panggil('putuskanWoGanda', { temuanId: t.id, timId: 'row-1' }, admG({ m: ['OPS_PENERUSAN_WO'], t: ['OPS_PENERUSAN_WO'] }))), [403, 'AKSES_DITOLAK']);
  const ok = await url({ catatan: 'ROW lebih dulu' });
  assert.deepStrictEqual([ok.http, ok.j.data.tim, ok.j.data.dibatalkan, ok.j.data.revision], [200, 'ROW 1', 1, 2]);
  const g = sql(`SELECT tim_id, status, diputuskan_oleh, catatan FROM ins_wo_ganda WHERE temuan_id = '${t.id}' ORDER BY urut`);
  assert.deepStrictEqual(g.map((x) => [x.tim_id, x.status]), [['row-1', 'DIPILIH'], ['hrt-1', 'DITOLAK']]);
  assert.deepStrictEqual([g[0].diputuskan_oleh, g[1].catatan], ['adm-1', 'ROW lebih dulu']);
  const tl = Object.fromEntries(sql(`SELECT tl_id, status FROM ins_tindak_lanjut WHERE temuan_id = '${t.id}'`).map((x) => [x.tl_id, x.status]));
  assert.deepStrictEqual([tl[tl1.tl_id], tl[tl2.tl_id], tl[tlSel.tl_id]], ['BATAL', 'DRAFT', 'TERCATAT'], 'hanya DRAFT tim lain dibatalkan');
  const b = sql(`SELECT status, status_wo, tim_tindak_lanjut, tim_tindak_lanjut_id, jenis_tim_tindak_lanjut, dimulai_oleh FROM ins_temuan WHERE temuan_id = '${t.id}'`)[0];
  assert.deepStrictEqual(Object.values(b), ['Progress Pekerjaan', 'DIKERJAKAN', 'ROW 1', 'row-1', 'ROW', 'r-1']);
  assert.deepStrictEqual(sql(`SELECT aksi, tim_id FROM ins_wo_riwayat WHERE temuan_id = '${t.id}'`), [{ aksi: 'VERIFIKASI', tim_id: 'row-1' }]);
  assert.strictEqual(sql(`SELECT COUNT(*) AS n FROM tiang_audit WHERE aksi = 'WO_GANDA_PUTUSKAN' AND objek = '${t.kode}'`)[0].n, 1);
  assert.deepStrictEqual(galatKode(await url()), [409, 'WO_GANDA_SUDAH_DIPUTUSKAN']);
  const sel = await temuanWo({ status_wo: 'SELESAI', tim_tindak_lanjut_id: 'hrt-1' });
  await impGanda([{ ganda_id: 'g9', temuan_id: sel.id, tim_id: 'row-1', status: 'SIAP' }]);
  assert.deepStrictEqual(galatKode(await panggil('putuskanWoGanda', { temuanId: sel.id, timId: 'row-1' }, admG())), [409, 'WO_SUDAH_SELESAI']);
});

test('putuskanWoGanda: pemilik dipilih tanpa baris sendiri = dibuatkan baris DIPILIH, klaim tim lain DITOLAK, waktu mulai pemilik dipertahankan, tanpa riwayat VERIFIKASI', { skip: SKIP }, async () => {
  await siapWo();
  const t = await temuanWo({ ...WO_HRT, dimulai_oleh: 'h-1', waktu_mulai: '2026-11-25T01:00:00.000Z' });
  await impGanda([{ ganda_id: 'g1', temuan_id: t.id, tim_id: 'row-1', tim: 'ROW 1', jenis_tim: 'ROW', status: 'KLAIM' }]);
  const r = await panggil('putuskanWoGanda', { temuanId: t.id, timId: 'hrt-1', catatan: 'tetap Hartek' }, admG());
  assert.strictEqual(r.http, 200);
  assert.deepStrictEqual(sql(`SELECT tim_id, status FROM ins_wo_ganda WHERE temuan_id = '${t.id}' ORDER BY urut`).map((x) => [x.tim_id, x.status]), [['row-1', 'DITOLAK'], ['hrt-1', 'DIPILIH']]);
  assert.deepStrictEqual(sql(`SELECT dimulai_oleh, waktu_mulai FROM ins_temuan WHERE temuan_id = '${t.id}'`)[0], { dimulai_oleh: 'h-1', waktu_mulai: '2026-11-25T01:00:00.000Z' });
  assert.strictEqual(sql(`SELECT COUNT(*) AS n FROM ins_wo_riwayat WHERE temuan_id = '${t.id}'`)[0].n, 0);
});

test('hapusPekerjaanWo (petugas Hartek): DRAFT -> BATAL (revision wajib, ulang = duplikat, tim lain BUKAN_MILIK_TIM); TERCATAT butuh alasan, realisasi Hartek (pekerjaan + material) dihapus, ringkasan WO dihitung ulang', { skip: SKIP }, async () => {
  await siapWoTim();
  const t = await woHartek();
  const a = barisTl(t, {});
  await impTl([a]);
  assert.deepStrictEqual(galatKode(await panggil('hapusPekerjaanWo', { tlId: a.tl_id, revision: 1 }, hrt({ tim: 'hrt-2' }))), [403, 'BUKAN_MILIK_TIM']);
  assert.deepStrictEqual(galatKode(await panggil('hapusPekerjaanWo', { tlId: a.tl_id, revision: 5 }, hrt())), [409, 'KONFLIK_REVISION']);
  const ok = await panggil('hapusPekerjaanWo', { tlId: a.tl_id, revision: 1 }, hrt());
  assert.deepStrictEqual([ok.http, ok.j.data.status, ok.j.data.revision], [200, 'BATAL', 2]);
  assert.strictEqual((await panggil('hapusPekerjaanWo', { tlId: a.tl_id, revision: 1 }, hrt())).j.data.duplikat, true);
  assert.deepStrictEqual(galatKode(await panggil('hapusPekerjaanWo', { tlId: uuid(), revision: 1 }, hrt())), [404, 'DATA_TIDAK_DITEMUKAN']);
  const mat = uuid(), id2 = uuid();
  const { t: t2, tl } = await woSiapSelesai(rincianHp({ jenisId: 'j1', jumlah: 2, material: [{ id: mat, materialId: 'm1', jumlah: 4, kepemilikan: 'PLN' }] }, { id: id2, jenisId: 'j2', jumlah: 1 }));
  await panggil('buatHeaderHartek', {}, hrt());
  assert.strictEqual((await panggil('selesaiWo', { temuanId: t2.id, revision: 1, daerah: 'D', jumlahGawang: 1 }, hrt())).http, 200);
  const rev = Number(sql(`SELECT revision FROM ins_tindak_lanjut WHERE tl_id = '${tl.tlId}'`)[0].revision);
  assert.deepStrictEqual(galatKode(await panggil('hapusPekerjaanWo', { tlId: tl.tlId, revision: rev }, hrt())), [400, 'FIELD_WAJIB']);
  assert.strictEqual(sql('SELECT COUNT(*) AS n FROM ins_hartek_pekerjaan')[0].n, 2, 'belum dihapus bila alasan kosong');
  const h = await panggil('hapusPekerjaanWo', { tlId: tl.tlId, revision: rev, alasan: 'Salah input' }, hrt());
  assert.deepStrictEqual([h.http, h.j.data.status], [200, 'BATAL']);
  assert.deepStrictEqual([sql('SELECT COUNT(*) AS n FROM ins_hartek_pekerjaan')[0].n, sql('SELECT COUNT(*) AS n FROM ins_hartek_material')[0].n], [0, 0]);
  const tm = sql(`SELECT status, tindak_lanjut, jumlah_pekerjaan FROM ins_temuan WHERE temuan_id = '${t2.id}'`)[0];
  assert.deepStrictEqual([tm.status, tm.tindak_lanjut, Number(tm.jumlah_pekerjaan)], ['Selesai', '', 0], 'header WO tetap Selesai, ringkasan kosong');
  assert.strictEqual(sql(`SELECT COUNT(*) AS n FROM tiang_audit WHERE aksi = 'WO_PEKERJAAN_HAPUS'`)[0].n, 2);
});

test('hapusPekerjaanWoAdmin: admin menghapus pekerjaan tim mana pun (menu Penerusan WO); TERCATAT ROW / Yandal menunggu jembatan Task 8 = 501', { skip: SKIP }, async () => {
  await siapWo();
  const t = await temuanWo({ status_wo: 'DIKERJAKAN', tim_tindak_lanjut_id: 'hrt-1' });
  const a = barisTl(t, { tim_id: 'row-1', jenis_tim: 'ROW' }), r = barisTl(t, { tim_id: 'row-1', jenis_tim: 'ROW', status: 'TERCATAT' }), y = barisTl(t, { tim_id: 'yan-1', jenis_tim: 'YANDAL', status: 'TERCATAT' });
  await impTl([a, r, y]);
  assert.deepStrictEqual(galatKode(await panggil('hapusPekerjaanWoAdmin', { tlId: a.tl_id, revision: 1 }, petugas({ m: ['OPS_PENERUSAN_WO'] }))), [403, 'AKSES_DITOLAK']);
  const ok = await panggil('hapusPekerjaanWoAdmin', { tlId: a.tl_id, revision: 1 }, admWo());
  assert.deepStrictEqual([ok.http, ok.j.data.status], [200, 'BATAL']);
  assert.deepStrictEqual(galatKode(await panggil('hapusPekerjaanWoAdmin', { tlId: r.tl_id, revision: 1, alasan: 'x' }, admWo())), [501, 'ROW_YANDAL_DI_APPS_SCRIPT']);
  assert.deepStrictEqual(galatKode(await panggil('hapusPekerjaanWoAdmin', { tlId: y.tl_id, revision: 1, alasan: 'x' }, admWo())), [501, 'ROW_YANDAL_DI_APPS_SCRIPT']);
  assert.deepStrictEqual(sql(`SELECT status FROM ins_tindak_lanjut WHERE tl_id = '${r.tl_id}'`), [{ status: 'TERCATAT' }]);
});

test('hapusWo: alasan + revision wajib; harus ada WO, semua pekerjaan BATAL, tanpa klaim ganda aktif; temuan + WO jadi BATAL dan hilang dari daftar; ulang = duplikat', { skip: SKIP }, async () => {
  await siapWo();
  const baru = await temuanWo();
  const t = await temuanWo({ status_wo: 'TERKIRIM', tim_tindak_lanjut_id: 'hrt-1' });
  const a = barisTl(t, {});
  await impTl([a]);
  const hapus = (id, o = {}) => panggil('hapusWo', { temuanId: id, revision: 1, alasan: 'Salah kirim', ...o }, admWo());
  assert.deepStrictEqual(galatKode(await panggil('hapusWo', { temuanId: t.id, revision: 1 }, admWo())), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await hapus(baru.id)), [400, 'WO_TIDAK_ADA']);
  assert.deepStrictEqual(galatKode(await hapus(t.id)), [409, 'WO_MASIH_ADA_PEKERJAAN']);
  await panggil('hapusPekerjaanWoAdmin', { tlId: a.tl_id, revision: 1 }, admWo());
  await impGanda([{ ganda_id: 'g1', temuan_id: t.id, tim_id: 'row-1', status: 'KLAIM' }]);
  assert.deepStrictEqual(galatKode(await hapus(t.id)), [409, 'WO_ADA_KLAIM']);
  await impGanda([{ ganda_id: 'g1', temuan_id: t.id, tim_id: 'row-1', status: 'DITOLAK' }]);
  assert.deepStrictEqual(galatKode(await hapus(t.id, { revision: 9 })), [409, 'KONFLIK_REVISION']);
  const ok = await hapus(t.id);
  assert.deepStrictEqual([ok.http, ok.j.data.status, ok.j.data.revision], [200, 'BATAL', 2]);
  assert.deepStrictEqual(sql(`SELECT status, status_wo, tindak_lanjut FROM ins_temuan WHERE temuan_id = '${t.id}'`), [{ status: 'BATAL', status_wo: 'BATAL', tindak_lanjut: '' }]);
  assert.strictEqual((await hapus(t.id)).j.data.duplikat, true);
  const daftar = (await panggil('getWoAdmin', { status: 'SEMUA' }, admWo())).j.data.temuan.map((x) => x.temuanId);
  assert.ok(!daftar.includes(t.id) && daftar.includes(baru.id));
});

test('peta temuan: getPetaTemuan (menu Peta Temuan) = daftar WO tanpa batas 500; getFotoWoGanda / getFotoPetaTemuan = foto WO untuk menu masing-masing', { skip: SKIP }, async () => {
  await siapWo();
  const t = await temuanWo({ status_wo: 'SELESAI' });
  assert.deepStrictEqual(galatKode(await panggil('getPetaTemuan', {}, admG({ m: ['OPS_PENERUSAN_WO'] }))), [403, 'AKSES_DITOLAK']);
  const r = await panggil('getPetaTemuan', { status: 'SEMUA' }, admG());
  assert.deepStrictEqual([r.http, r.j.data.temuan.map((x) => x.temuanId).includes(t.id)], [200, true]);
  for (const aksi of ['getFotoWoGanda', 'getFotoPetaTemuan']) {
    assert.deepStrictEqual(galatKode(await panggil(aksi, { temuanId: t.id, slot: 'TEMUAN' }, admG({ m: ['OPS_PENERUSAN_WO'] }))), [403, 'AKSES_DITOLAK']);
    assert.deepStrictEqual(galatKode(await panggil(aksi, { temuanId: t.id, slot: 'TEMUAN' }, admG())), [404, 'FOTO_TIDAK_ADA']);
  }
});

test('getRekapJenisTemuan: jumlah temuan per penyulang + section + jenis + tier, rentang tanggal, tanpa jenis / section / BATAL tidak dihitung, urutan section dari master (0 = tidak ada)', { skip: SKIP }, async () => {
  await siapWo();
  await temuanWo({ section: 'S-a', jenis_temuan: 'Pohon', tier: 'Tier 1' });
  await temuanWo({ section: 'S-a', jenis_temuan: 'Pohon', tier: 'Tier 1', status_wo: 'SELESAI' });
  await temuanWo({ section: 'S-b', jenis_temuan: 'Pohon', tier: 'Tier 2' });
  await temuanWo({ section: 'S-zz', jenis_temuan: 'Isolator', tier: 'Tier 1' });
  await temuanWo({ section: '', jenis_temuan: 'Pohon' });
  await temuanWo({ section: 'S-a', jenis_temuan: '' });
  await temuanWo({ section: 'S-a', jenis_temuan: 'Pohon', status: 'BATAL' });
  await temuanWo({ section: 'S-a', jenis_temuan: 'Pohon', tier: 'Tier 1', status_wo: 'BATAL' });
  assert.deepStrictEqual(galatKode(await panggil('getRekapJenisTemuan', {}, admG({ m: ['OPS_PENERUSAN_WO'] }))), [403, 'AKSES_DITOLAK']);
  const r = (await panggil('getRekapJenisTemuan', {}, admG())).j.data;
  assert.deepStrictEqual([r.dari, r.sampai], ['', '']);
  assert.deepStrictEqual(r.baris, [
    { penyulang: 'P1', section: 'S-a', urutan: 1, jenisTemuan: 'Pohon', tier: 'Tier 1', jumlah: 2 },
    { penyulang: 'P1', section: 'S-b', urutan: 2, jenisTemuan: 'Pohon', tier: 'Tier 2', jumlah: 1 },
    { penyulang: 'P1', section: 'S-zz', urutan: 0, jenisTemuan: 'Isolator', tier: 'Tier 1', jumlah: 1 }]);
  assert.deepStrictEqual((await panggil('getRekapJenisTemuan', { dari: tanggalGeser(1) }, admG())).j.data.baris, []);
  assert.strictEqual((await panggil('getRekapJenisTemuan', { dari: HARI_INI, sampai: HARI_INI }, admG())).j.data.baris.length, 3);
});

// ---------------------------------------------------------------------------------------------------------------------------
// Task 8: jembatan realisasi WO ROW / Yandal (PHP -> Apps Script terapkanRealisasiWo_), idempoten + coba ulang
// ---------------------------------------------------------------------------------------------------------------------------

const nodeHttp = require('node:http');
const ROWT = (o = {}) => { const m = ['OPS_WO_TIM']; return tiket(isiTiket({ role: 'PETUGAS', u: 'r-1', jt: 'ROW', tim: 'row-1', tn: 'ROW 1', dv: 'dev-r', nm: 'Petugas ROW', m, t: m, ...o })); };

/** Apps Script palsu: mencatat tiap panggilan (tanda dicek), menjawab menurut [jawab]. */
async function stubJembatan(jawab) {
  const panggilan = [];
  const s = nodeHttp.createServer((req, res) => {
    let b = '';
    req.on('data', (c) => { b += c; });
    req.on('end', () => {
      const x = JSON.parse(b);
      const sah = x.tanda === crypto.createHmac('sha256', RHS).update(x.waktu + '.' + crypto.createHash('sha256').update(x.payload).digest('hex')).digest('hex');
      panggilan.push({ aksi: x.action, sah, waktu: x.waktu, payload: JSON.parse(x.payload) });
      const j = jawab(panggilan[panggilan.length - 1], panggilan.length);
      if (j === null) { req.socket.destroy(); return; }
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(j));
    });
  });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + s.address().port + '/exec';
  fs.writeFileSync(cfg, `<?php return ['env' => 'staging', 'rahasia' => '${RHS}', 'dsn' => 'sqlite:${dbFile}', 'foto_dir' => '${garisMiring(fotoDir)}', 'jembatan_url' => '${url}'];`);
  return { panggilan, url, tutup: () => { s.close(); fs.writeFileSync(cfg, `<?php return ['env' => 'staging', 'rahasia' => '${RHS}', 'dsn' => 'sqlite:${dbFile}', 'foto_dir' => '${garisMiring(fotoDir)}'];`); } };
}

async function woRowSiap(modul = 'ROW') {
  const t = await temuanWo({ status_wo: 'DIKERJAKAN', tim_tindak_lanjut: 'ROW 1', tim_tindak_lanjut_id: 'row-1', jenis_tim_tindak_lanjut: modul });
  const link = { foto_sebelum_link: 'https://d/1', foto_pekerjaan_link: 'https://d/2', foto_sesudah_link: 'https://d/3' };
  const a = barisTl(t, { tim_id: 'row-1', tim: 'ROW 1', jenis_tim: modul, diameter: 12, section_id: 's2', nomor_tiang: 'T1', ...link });
  const b = barisTl(t, { tim_id: 'row-1', tim: 'ROW 1', jenis_tim: modul, diameter: 30, section_id: 's2', ...link });
  await impTl([a, b]);
  return { t, a, b };
}
const jawabOk = (p) => ({ ok: true, data: { hasil: p.payload.tls.map((x, i) => ({ tlId: x.tl_id, kode: 'EKS-' + (i + 1) })) } });

test('jembatan: selesaiWo ROW = WO SELESAI + baris jembatan; Apps Script dipanggil sekali dengan tanda sah dan isi lengkap; jembatan TERKIRIM, pekerjaan TERCATAT dengan kode realisasi', { skip: SKIP }, async () => {
  await siapWo();
  const st = await stubJembatan(jawabOk);
  try {
    const { t, a, b } = await woRowSiap();
    const r = await panggil('selesaiWo', { temuanId: t.id, revision: 1 }, ROWT());
    assert.deepStrictEqual([r.http, r.j.data.jembatan, r.j.data.temuan.wo.status], [200, 'TERKIRIM', 'SELESAI']);
    assert.strictEqual(st.panggilan.length, 1);
    const p = st.panggilan[0];
    assert.deepStrictEqual([p.aksi, p.sah, Math.abs(Number(p.waktu) - sekarang()) < 60], ['jembatanWo', true, true]);
    assert.deepStrictEqual([p.payload.modul, p.payload.kodeTemuan, p.payload.sesi.timId, p.payload.sesi.userId, p.payload.sesi.nama, p.payload.sesi.jenisTim], ['ROW', t.kode, 'row-1', 'r-1', 'Petugas ROW', 'ROW']);
    assert.strictEqual(p.payload.temuan.temuan_id, t.id);
    assert.deepStrictEqual(p.payload.tls.map((x) => x.tl_id).sort(), [a.tl_id, b.tl_id].sort());
    assert.strictEqual(p.payload.tls[0].lat, '', 'kosong dikirim sebagai teks kosong (semantik Sheet)');
    const j = sql(`SELECT modul, status, percobaan FROM ins_jembatan WHERE temuan_id = '${t.id}' ORDER BY tl_id`);
    assert.deepStrictEqual(j.map((x) => [x.modul, x.status, Number(x.percobaan)]), [['ROW', 'TERKIRIM', 1], ['ROW', 'TERKIRIM', 1]]);
    const tl = sql(`SELECT status, kode_realisasi_modul FROM ins_tindak_lanjut WHERE tl_id = '${a.tl_id}'`)[0];
    assert.strictEqual(tl.status, 'TERCATAT');
    assert.match(tl.kode_realisasi_modul, /^EKS-\d$/);
    assert.deepStrictEqual(sql(`SELECT status, status_wo FROM ins_temuan WHERE temuan_id = '${t.id}'`), [{ status: 'Selesai', status_wo: 'SELESAI' }]);
  } finally { st.tutup(); }
});

test('jembatan: Apps Script mati = WO tetap SELESAI di MySQL, jembatan MENUNGGU (percobaan 1, galat, jeda); kiriman ulang selesaiWo tidak memanggil lagi', { skip: SKIP }, async () => {
  await siapWo();
  const st = await stubJembatan(() => null);
  try {
    const { t } = await woRowSiap();
    const r = await panggil('selesaiWo', { temuanId: t.id, revision: 1 }, ROWT());
    assert.deepStrictEqual([r.http, r.j.data.jembatan, r.j.data.temuan.wo.status], [200, 'MENUNGGU', 'SELESAI']);
    const j = sql(`SELECT status, percobaan, galat, coba_lagi_setelah FROM ins_jembatan WHERE temuan_id = '${t.id}'`);
    assert.strictEqual(j.length, 2);
    assert.deepStrictEqual([j[0].status, Number(j[0].percobaan)], ['MENUNGGU', 1]);
    assert.ok(j[0].galat && j[0].coba_lagi_setelah, 'galat dan jeda tercatat');
    const n = st.panggilan.length;
    assert.strictEqual((await panggil('selesaiWo', { temuanId: t.id, revision: 1 }, ROWT())).j.data.duplikat, true);
    assert.strictEqual(st.panggilan.length, n);
  } finally { st.tutup(); }
});

test('jembatan: URL belum diatur = MENUNGGU (galat JEMBATAN_URL_KOSONG), WO tetap selesai; jawaban ok:false dari Apps Script = MENUNGGU dengan kodenya', { skip: SKIP }, async () => {
  // 10 Des 2026: jembatan_url.php ADA di repo (alamat production). Uji jalur "URL kosong" dengan menyembunyikannya sementara.
  const berkasUrl = path.join(__dirname, '..', 'hosting', 'sisi-api', 'jembatan_url.php');
  const ada = fs.existsSync(berkasUrl);
  if (ada) fs.renameSync(berkasUrl, berkasUrl + '.uji');
  try {
    await siapWo();
    const a = await woRowSiap();
    assert.strictEqual((await panggil('selesaiWo', { temuanId: a.t.id, revision: 1 }, ROWT())).j.data.jembatan, 'MENUNGGU');
    assert.match(sql(`SELECT galat FROM ins_jembatan WHERE temuan_id = '${a.t.id}'`)[0].galat, /JEMBATAN_URL_KOSONG/);
  } finally {
    if (ada) fs.renameSync(berkasUrl + '.uji', berkasUrl);
  }
  const st = await stubJembatan(() => ({ ok: false, kode: 'WO_BUTUH_LAPORAN_UTAMA' }));
  try {
    const b = await woRowSiap();
    assert.strictEqual((await panggil('selesaiWo', { temuanId: b.t.id, revision: 1 }, ROWT())).j.data.jembatan, 'MENUNGGU');
    assert.match(sql(`SELECT galat FROM ins_jembatan WHERE temuan_id = '${b.t.id}'`)[0].galat, /WO_BUTUH_LAPORAN_UTAMA/);
  } finally { st.tutup(); }
});

test('jembatan_ulangi (internal, bertanda): baris MENUNGGU yang jedanya lewat dikirim ulang; tidak dikirim dobel bila sudah TERKIRIM; berhenti di 5 percobaan = GAGAL', { skip: SKIP }, async () => {
  await siapWo();
  let hidup = false;
  const st = await stubJembatan((p) => (hidup ? jawabOk(p) : null));
  try {
    const { t } = await woRowSiap('YANDAL');
    await panggil('selesaiWo', { temuanId: t.id, revision: 1 }, ROWT({ jt: 'YANDAL', tim: 'row-1' }));
    assert.strictEqual(st.panggilan[0].payload.modul, 'YANDAL');
    const lewat = () => phpKode(`$p = new PDO('sqlite:${garisMiring(dbFile)}'); $p->exec("UPDATE ins_jembatan SET coba_lagi_setelah = '2000-01-01T00:00:00Z' WHERE status = 'MENUNGGU'");`);
    // belum jatuh tempo: tidak dikirim
    let n = st.panggilan.length;
    assert.deepStrictEqual((await kirimTanda('internal_inspeksi.php', { aksi: 'jembatan_ulangi' })).j.data, { diproses: 0, terkirim: 0, gagal: 0, sisa: 0 });
    assert.strictEqual(st.panggilan.length, n);
    // tiga percobaan lagi gagal (total 4), lalu berhasil
    for (let i = 0; i < 3; i++) { lewat(); await kirimTanda('internal_inspeksi.php', { aksi: 'jembatan_ulangi' }); }
    assert.strictEqual(Number(sql(`SELECT percobaan FROM ins_jembatan WHERE temuan_id = '${t.id}'`)[0].percobaan), 4);
    hidup = true;
    lewat();
    const ok = (await kirimTanda('internal_inspeksi.php', { aksi: 'jembatan_ulangi' })).j.data;
    assert.deepStrictEqual([ok.diproses, ok.terkirim], [2, 2], 'dua baris (satu per pekerjaan) dikirim dalam satu panggilan per temuan');
    assert.deepStrictEqual(sql(`SELECT status FROM ins_jembatan WHERE temuan_id = '${t.id}'`).map((x) => x.status), ['TERKIRIM', 'TERKIRIM']);
    n = st.panggilan.length;
    lewat();
    assert.strictEqual((await kirimTanda('internal_inspeksi.php', { aksi: 'jembatan_ulangi' })).j.data.diproses, 0);
    assert.strictEqual(st.panggilan.length, n, 'TERKIRIM tidak dikirim lagi (idempoten)');
  } finally { st.tutup(); }
});

test('jembatan: gagal terus sampai 5 percobaan = GAGAL dan tidak dicoba lagi; tanpa tanda HMAC 401', { skip: SKIP }, async () => {
  await siapWo();
  const st = await stubJembatan(() => null);
  try {
    const { t } = await woRowSiap();
    await panggil('selesaiWo', { temuanId: t.id, revision: 1 }, ROWT());
    for (let i = 0; i < 6; i++) {
      phpKode(`$p = new PDO('sqlite:${garisMiring(dbFile)}'); $p->exec("UPDATE ins_jembatan SET coba_lagi_setelah = '2000-01-01T00:00:00Z' WHERE status = 'MENUNGGU'");`);
      await kirimTanda('internal_inspeksi.php', { aksi: 'jembatan_ulangi' });
    }
    const j = sql(`SELECT status, percobaan FROM ins_jembatan WHERE temuan_id = '${t.id}'`);
    assert.deepStrictEqual(j.map((x) => [x.status, Number(x.percobaan)]), [['GAGAL', 5], ['GAGAL', 5]]);
    assert.strictEqual(st.panggilan.length, 5, 'tepat 5 panggilan: 1 saat selesai + 4 ulangan');
    assert.strictEqual((await kirimTanda('internal_inspeksi.php', { aksi: 'jembatan_ulangi' }, { tanda: 'x'.repeat(64) })).http, 401);
    assert.strictEqual((await kirimTanda('internal_inspeksi.php', { aksi: 'jembatan_ulangi' }, { waktu: sekarang() - 3600 })).http, 401);
  } finally { st.tutup(); }
});

test('selesaiWo ROW: foto wajib tiga slot (SEBELUM, PEKERJAAN, SESUDAH), laporan utama ROW dicek Apps Script', { skip: SKIP }, async () => {
  await siapWo();
  const t = await temuanWo({ status_wo: 'DIKERJAKAN', tim_tindak_lanjut_id: 'row-1', jenis_tim_tindak_lanjut: 'ROW' });
  await impTl([barisTl(t, { tim_id: 'row-1', jenis_tim: 'ROW', foto_sebelum_link: 'https://d/1', foto_sesudah_link: 'https://d/3' })]);
  assert.deepStrictEqual(galatKode(await panggil('selesaiWo', { temuanId: t.id, revision: 1 }, ROWT())), [400, 'FOTO_BELUM_LENGKAP']);
});

// ---------------------------------------------------------------------------------------------------------------------------
// Task 8b: sisi tim ROW / Yandal di PHP (aturan dari 0708_TindakLanjut_Tim.js: isiPekerjaanWo_ ROW diameter -> jenis, Yandal jenis P0)
// ---------------------------------------------------------------------------------------------------------------------------

const YANT = (o = {}) => ROWT({ u: 'y-1', jt: 'YANDAL', tim: 'yan-1', tn: 'Yandal 1', nm: 'Petugas Yandal', ...o });

async function siapWoRowYandal() {
  await siapWo();
  const imp = (tab, kunci, baris) => kirimTanda('impor_inspeksi.php', { tabel: 'master:' + tab, kunci, baris });
  await imp('db_Jaringan', 'section_id', [
    { section_id: 's1', penyulang: 'P1', section: 'S-b', urutan: 2, aktif: true }, { section_id: 's2', penyulang: 'P1', section: 'S-a', urutan: 1, aktif: true },
    { section_id: 's3', penyulang: 'P2', section: 'S-c', urutan: 3, aktif: 'TRUE' }, { section_id: 's4', penyulang: 'P1', section: 'S-x', urutan: 4, aktif: false }]);
  await imp('db_Jenis_Pekerjaan', 'jenis_id', [
    { jenis_id: 'r1', modul: 'ROW', nama: 'Tebang Kecil', satuan: 'Batang', aktif: true, diameter_min: 0, diameter_max: 10 },
    { jenis_id: 'r2', modul: 'ROW', nama: 'Tebang Sedang', satuan: 'Batang', aktif: true, diameter_min: 11, diameter_max: 20 },
    { jenis_id: 'r3', modul: 'ROW', nama: 'Tebang Besar', satuan: 'Batang', aktif: true, diameter_min: 21, diameter_max: '' },
    { jenis_id: 'r4', modul: 'ROW', nama: 'Rabas / Pangkas', satuan: 'Gawang', aktif: true, diameter_min: '', diameter_max: '' },
    { jenis_id: 'r5', modul: 'ROW', nama: 'Lama', satuan: '', aktif: false, diameter_min: 0, diameter_max: 1000 },
    { jenis_id: 'y1', modul: 'YANDAL', nama: 'Pembersihan Jaringan', aktif: true }, { jenis_id: 'y2', modul: 'YANDAL', nama: 'Lain - Lain', aktif: true },
    { jenis_id: 'y3', modul: 'YANDAL', nama: 'Pengecekan Switching', aktif: true }, { jenis_id: 'y4', modul: 'YANDAL', nama: 'Pengecekan Gardu', aktif: true },
    { jenis_id: 'y5', modul: 'YANDAL', nama: 'Nonaktif', aktif: false }]);
}
const woRow = (o = {}, modul = 'ROW', timId = 'row-1') => temuanWo({ status_wo: 'DIKERJAKAN', tim_tindak_lanjut: modul + ' 1', tim_tindak_lanjut_id: timId, jenis_tim_tindak_lanjut: modul, section_id: 's2', section: 'S-a', ...o });
const GPS = '-2.9, 106.5';

test('getWoTim ROW: slot wajib tiga, master jenis ROW aktif + batas diameter, section aktif milik penyulang WO tim (urut penyulang lalu urutan), laporan utama tidak diketahui PHP = null', { skip: SKIP }, async () => {
  await siapWoRowYandal();
  await woRow({ status_wo: 'TERKIRIM' });
  await woRow({ penyulang: 'P2', section_id: 's3', section: 'S-c' });
  const r = (await panggil('getWoTim', {}, ROWT())).j.data;
  assert.deepStrictEqual([r.jenisTim, r.slotWajib, r.laporanUtamaAda, r.wo.length], ['ROW', ['SEBELUM', 'PEKERJAAN', 'SESUDAH'], null, 2]);
  assert.deepStrictEqual(r.master.jenis.filter((x) => /^r\d/.test(x.jenisId)).map((x) => [x.jenisId, x.nama, x.satuan, x.diameterMin, x.diameterMax]),
    [['r1', 'Tebang Kecil', 'Batang', 0, 10], ['r2', 'Tebang Sedang', 'Batang', 11, 20], ['r3', 'Tebang Besar', 'Batang', 21, null], ['r4', 'Rabas / Pangkas', 'Gawang', null, null]]);
  assert.deepStrictEqual(r.master.section.map((x) => [x.sectionId, x.penyulang, x.section, x.urutan]), [['s2', 'P1', 'S-a', 1], ['s1', 'P1', 'S-b', 2], ['s3', 'P2', 'S-c', 3]]);
  const y = (await panggil('getWoTim', {}, YANT())).j.data;
  assert.deepStrictEqual([y.jenisTim, y.slotWajib, y.laporanUtamaAda], ['YANDAL', ['SEBELUM', 'PEKERJAAN', 'SESUDAH'], null]);
  assert.deepStrictEqual(y.master.jenis, [{ jenisId: 'y1', nama: 'Pembersihan Jaringan' }, { jenisId: 'y2', nama: 'Lain - Lain' }], 'switching, gardu, nonaktif tidak ikut');
  assert.deepStrictEqual(galatKode(await panggil('getWoTim', {}, ROWT({ jt: 'INSPEKSI_JARINGAN' }))), [403, 'AKSES_DITOLAK']);
});

test('simpanPekerjaanWo ROW: diameter -> jenis (master), section dari temuan / pilihan petugas, section + nomor tiang temuan terkunci, nomor tiang huruf besar, kode <temuan>-TL.001', { skip: SKIP }, async () => {
  await siapWoRowYandal();
  const t = await woRow();
  const dasar = { temuanId: t.id, koordinat: GPS, diameter: 15 };
  const simpan = (o = {}, tiket = ROWT()) => panggil('simpanPekerjaanWo', { ...dasar, ...o }, tiket);
  assert.deepStrictEqual(galatKode(await simpan({ diameter: undefined })), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await simpan({ diameter: 15.5 })), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await simpan({ sectionId: 's3' })), [400, 'SECTION_TIDAK_COCOK'], 'section penyulang lain');
  assert.deepStrictEqual(galatKode(await simpan({ sectionId: 's1' })), [409, 'SECTION_TERKUNCI'], 'temuan sudah punya section s2');
  const a = await simpan({ nomorTiang: 'tx1' });
  assert.strictEqual(a.http, 200);
  const p = a.j.data.pekerjaan;
  assert.deepStrictEqual([a.j.data.kodeTl, p.pekerjaan, p.satuan, p.diameter, p.section, p.sectionId, p.nomorTiang, p.jumlah, p.status], [t.kode + '-TL.001', 'Tebang Sedang', 'Batang', 15, 'S-a', 's2', 'TX1', 1, 'DRAFT']);
  assert.strictEqual(sql(`SELECT jenis_id FROM ins_tindak_lanjut WHERE tl_id = '${a.j.data.tlId}'`)[0].jenis_id, 'r2');
  assert.strictEqual((await simpan({ diameter: 5 })).j.data.pekerjaan.pekerjaan, 'Tebang Kecil');
  assert.strictEqual((await simpan({ diameter: 500 })).j.data.pekerjaan.pekerjaan, 'Tebang Besar');
  const bebas = await woRow({ section_id: '', section: '' });
  assert.deepStrictEqual(galatKode(await simpan({ temuanId: bebas.id })), [400, 'FIELD_WAJIB']);
  assert.deepStrictEqual(galatKode(await simpan({ temuanId: bebas.id, sectionId: 's4' })), [400, 'SECTION_TIDAK_COCOK'], 'section nonaktif');
  assert.strictEqual((await simpan({ temuanId: bebas.id, sectionId: 's1' })).j.data.pekerjaan.section, 'S-b');
  const tiang = await woRow({ nomor_tiang: 'a12' });
  assert.deepStrictEqual(galatKode(await simpan({ temuanId: tiang.id, nomorTiang: 'B1' })), [409, 'TIANG_TERKUNCI']);
  assert.strictEqual((await simpan({ temuanId: tiang.id })).j.data.pekerjaan.nomorTiang, 'A12', 'tanpa isian = nomor tiang temuan');
});

test('simpanPekerjaanWo ROW: master jenis ambigu / kosong ditolak dengan kode Apps Script', { skip: SKIP }, async () => {
  await siapWoRowYandal();
  await kirimTanda('impor_inspeksi.php', { tabel: 'master:db_Jenis_Pekerjaan', kunci: 'jenis_id', baris: [
    { jenis_id: 'r1', modul: 'ROW', nama: 'A', aktif: true, diameter_min: 0, diameter_max: 20 }, { jenis_id: 'r2', modul: 'ROW', nama: 'B', aktif: true, diameter_min: 10, diameter_max: 30 },
    { jenis_id: 'r3', modul: 'ROW', nama: 'C', aktif: true, diameter_min: 50, diameter_max: 60 }] });
  const t = await woRow();
  const simpan = (diameter) => panggil('simpanPekerjaanWo', { temuanId: t.id, koordinat: GPS, diameter }, ROWT());
  assert.deepStrictEqual(galatKode(await simpan(15)), [400, 'JENIS_AMBIGU']);
  assert.deepStrictEqual(galatKode(await simpan(40)), [400, 'DIAMETER_DI_LUAR_KATEGORI']);
});

test('ubahPekerjaanWo ROW: diameter baru -> jenis baru, hanya sesudah foto sebelum dan sebelum foto sesudah', { skip: SKIP }, async () => {
  await siapWoRowYandal();
  const t = await woRow();
  const tl = (await panggil('simpanPekerjaanWo', { temuanId: t.id, koordinat: GPS, diameter: 5 }, ROWT())).j.data;
  const ubah = (o = {}) => panggil('ubahPekerjaanWo', { temuanId: t.id, tlId: tl.tlId, revision: 2, koordinat: GPS, diameter: 25, ...o }, ROWT());
  assert.deepStrictEqual(galatKode(await ubah()), [409, 'FOTO_SEBELUM_BELUM_ADA']);
  assert.strictEqual((await panggil('uploadFotoWo', { tlId: tl.tlId, slot: 'SEBELUM', ...fotoKirim(buatJpeg(300, 200)), sumber: 'KAMERA' }, ROWT())).http, 200);
  const ok = await ubah();
  assert.deepStrictEqual([ok.http, ok.j.data.pekerjaan.pekerjaan, ok.j.data.pekerjaan.diameter], [200, 'Tebang Besar', 25]);
});

test('simpanPekerjaanWo + uploadFotoWo Yandal: jenis P0 dari master (tanpa beda huruf / spasi), Lain - Lain wajib keterangan, Switching / Gardu tidak didukung, foto hanya dari kamera', { skip: SKIP }, async () => {
  await siapWoRowYandal();
  const t = await woRow({}, 'YANDAL', 'yan-1');
  const simpan = (o = {}) => panggil('simpanPekerjaanWo', { temuanId: t.id, koordinat: GPS, namaPekerjaan: 'Pembersihan Jaringan', ...o }, YANT());
  assert.deepStrictEqual(galatKode(await simpan({ namaPekerjaan: undefined })), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await simpan({ namaPekerjaan: 'Asing' })), [400, 'PEKERJAAN_TIDAK_DIKENAL']);
  assert.deepStrictEqual(galatKode(await simpan({ namaPekerjaan: 'Nonaktif' })), [400, 'PEKERJAAN_TIDAK_DIKENAL']);
  assert.deepStrictEqual(galatKode(await simpan({ namaPekerjaan: 'Pengecekan Switching' })), [400, 'PEKERJAAN_TIDAK_DIDUKUNG']);
  assert.deepStrictEqual(galatKode(await simpan({ namaPekerjaan: 'Pengecekan Gardu' })), [400, 'PEKERJAAN_TIDAK_DIDUKUNG']);
  assert.deepStrictEqual(galatKode(await simpan({ namaPekerjaan: 'Lain - Lain' })), [400, 'FIELD_WAJIB']);
  const a = await simpan({ namaPekerjaan: '  pembersihan   JARINGAN ' });
  assert.deepStrictEqual([a.http, a.j.data.pekerjaan.pekerjaan, a.j.data.pekerjaan.jumlah], [200, 'Pembersihan Jaringan', 1]);
  assert.strictEqual(sql(`SELECT jenis_id FROM ins_tindak_lanjut WHERE tl_id = '${a.j.data.tlId}'`)[0].jenis_id, 'y1');
  const l = await simpan({ namaPekerjaan: 'lain - lain', pekerjaanLainnya: 'Cabut paku' });
  assert.deepStrictEqual([l.j.data.pekerjaan.pekerjaan, l.j.data.pekerjaan.pekerjaanLainnya], ['Lain - Lain', 'Cabut paku']);
  const foto = fotoKirim(buatJpeg(300, 200));
  assert.deepStrictEqual(galatKode(await panggil('uploadFotoWo', { tlId: a.j.data.tlId, slot: 'SEBELUM', ...foto, sumber: 'GALERI' }, YANT())), [400, 'FOTO_HARUS_KAMERA']);
  assert.strictEqual((await panggil('uploadFotoWo', { tlId: a.j.data.tlId, slot: 'SEBELUM', ...foto, sumber: 'KAMERA' }, YANT())).http, 200);
  const r = await woRow({}, 'ROW', 'row-1');
  const tlRow = (await panggil('simpanPekerjaanWo', { temuanId: r.id, koordinat: GPS, diameter: 5 }, ROWT())).j.data;
  assert.strictEqual((await panggil('uploadFotoWo', { tlId: tlRow.tlId, slot: 'SEBELUM', ...foto, sumber: 'GALERI' }, ROWT())).http, 200, 'ROW boleh dari galeri');
});

test('mulaiWo ROW / Yandal: TERKIRIM -> DIKERJAKAN sama seperti Hartek', { skip: SKIP }, async () => {
  await siapWoRowYandal();
  const t = await woRow({ status_wo: 'TERKIRIM' });
  const r = await panggil('mulaiWo', { temuanId: t.id, revision: 1 }, ROWT());
  assert.deepStrictEqual([r.http, r.j.data.temuan.wo.status], [200, 'DIKERJAKAN']);
});

test('alur lengkap WO ROW lewat jembatan: simpan -> tiga foto -> Selesai -> Apps Script menerima pekerjaan (diameter, jenis, section, foto_meta) dan kode realisasi tersimpan', { skip: SKIP }, async () => {
  await siapWoRowYandal();
  const st = await stubJembatan(jawabOk);
  try {
    const t = await woRow({ status_wo: 'TERKIRIM' });
    assert.strictEqual((await panggil('mulaiWo', { temuanId: t.id, revision: 1 }, ROWT())).http, 200);
    const tl = (await panggil('simpanPekerjaanWo', { temuanId: t.id, koordinat: GPS, diameter: 15, nomorTiang: 'tx1' }, ROWT())).j.data;
    for (const slot of ['SEBELUM', 'PEKERJAAN', 'SESUDAH']) {
      assert.strictEqual((await panggil('uploadFotoWo', { tlId: tl.tlId, slot, ...fotoKirim(buatJpeg(300, 200)), sumber: 'KAMERA', lat: -2.9, lng: 106.5 }, ROWT())).http, 200);
    }
    const r = await panggil('selesaiWo', { temuanId: t.id, revision: 2 }, ROWT());
    assert.deepStrictEqual([r.http, r.j.data.jembatan, r.j.data.tindakLanjut], [200, 'TERKIRIM', 'Tebang Sedang 1 Batang']);
    const x = st.panggilan[0].payload.tls[0];
    assert.deepStrictEqual([x.tl_id, x.diameter, x.pekerjaan, x.section_id, x.nomor_tiang, x.jenis_id], [tl.tlId, '15', 'Tebang Sedang', 's2', 'TX1', 'r2']);
    assert.deepStrictEqual(Object.keys(JSON.parse(x.foto_meta)).sort(), ['PEKERJAAN', 'SEBELUM', 'SESUDAH']);
    assert.strictEqual(JSON.parse(x.foto_meta).SEBELUM.lat, -2.9);
  } finally { st.tutup(); }
});

// ---------------------------------------------------------------------------------------------------------------------------
// Task 10: Koreksi Data (admin mengoreksi baris ins_* lewat PHP, tercatat di audit dengan nilai lama dan baru)
// ---------------------------------------------------------------------------------------------------------------------------

const KOR = (o = {}) => { const m = ['OPS_KOREKSI_DATA']; return tiket(isiTiket({ role: 'ADMIN', u: 'adm-1', nm: 'Admin Satu', m, t: m, ...o })); };

test('Koreksi Data akses: hanya admin dengan menu OPS_KOREKSI_DATA (petugas dan admin tanpa menu 403)', { skip: SKIP }, async () => {
  await siapWo();
  for (const aksi of ['getKoreksiTabel', 'cariKoreksi', 'getRiwayatKoreksi', 'simpanKoreksi']) {
    assert.deepStrictEqual(galatKode(await panggil(aksi, {}, petugas({ m: ['OPS_KOREKSI_DATA'], t: ['OPS_KOREKSI_DATA'] }))), [403, 'AKSES_DITOLAK'], aksi + ' petugas');
    assert.deepStrictEqual(galatKode(await panggil(aksi, {}, KOR({ m: ['OPS_PENERUSAN_WO'], t: ['OPS_PENERUSAN_WO'] }))), [403, 'AKSES_DITOLAK'], aksi + ' tanpa menu');
  }
  assert.strictEqual((await panggil('getKoreksiTabel', {}, KOR())).http, 200);
  assert.deepStrictEqual(galatKode(await panggil('simpanKoreksi', {}, KOR({ t: [] }))), [403, 'AKSES_DITOLAK'], 'LIHAT saja tidak boleh menyimpan');
});

test('getKoreksiTabel: 18 tabel ins_*, kolomBoleh = daftar aman yang ada di tabel itu; foto, id (termasuk tim_id), revision, waktu tidak pernah boleh', { skip: SKIP }, async () => {
  await siapWo();
  const r = (await panggil('getKoreksiTabel', {}, KOR())).j.data.tabel;
  assert.strictEqual(r.length, 18);   // 3 Des 2026: + ins_tiang, ins_tiang_item, ins_tiang_suhu
  const per = Object.fromEntries(r.map((x) => [x.nama, x.kolomBoleh]));
  assert.deepStrictEqual(per.ins_temuan, ['status', 'tanggal', 'penyulang', 'section', 'no_gardu', 'jumlah', 'koordinat', 'deskripsi', 'tim']);   // 3 Des 2026: jumlah temuan bisa dikoreksi; 10 Des 2026: tim_id otomatis dari nama tim
  assert.ok(per.ins_hartek_pekerjaan.includes('jumlah_pekerjaan') && !per.ins_hartek_pekerjaan.includes('jumlah'));
  assert.ok(per.ins_tindak_lanjut.includes('jumlah'));
  for (const [nama, kolom] of Object.entries(per)) {
    for (const k of kolom) assert.ok(!/foto|revision|timestamp|urut|waktu/.test(k) && !/_id$/.test(k), nama + '.' + k);
  }
  assert.ok(r.every((x) => typeof x.kunci === 'string' && x.kunci.endsWith('_id')));
});

test('cariKoreksi: cari teks (kode / penyulang / gardu / deskripsi), saring status dan tanggal, 20 baris per halaman, terbaru dulu, kosong = ""', { skip: SKIP }, async () => {
  await siapWo();
  const a = await temuanWo({ penyulang: 'PXYZ', deskripsi: 'tiang miring', status: 'Penugasan Tim' });
  await temuanWo({ penyulang: 'P1', status: 'Selesai' });
  for (let i = 0; i < 24; i++) await temuanWo({ penyulang: 'PBANYAK' });
  const cari = (o) => panggil('cariKoreksi', { tabel: 'ins_temuan', ...o }, KOR());
  assert.deepStrictEqual(galatKode(await panggil('cariKoreksi', { tabel: 'ins_asing' }, KOR())), [400, 'DATA_TIDAK_VALID']);
  const x = (await cari({ cari: 'pxyz' })).j.data;
  assert.deepStrictEqual([x.total, x.baris.map((b) => b.temuan_id), x.kunci], [1, [a.id], 'temuan_id']);
  assert.strictEqual(x.baris[0].lat === null || x.baris[0].lat === '', true, 'NULL dikirim sebagai teks kosong');
  assert.deepStrictEqual([(await cari({ cari: 'miring' })).j.data.total, (await cari({ cari: a.kode })).j.data.total], [1, 1]);
  assert.strictEqual((await cari({ status: 'Selesai' })).j.data.total, 1);
  assert.strictEqual((await cari({ tanggal: '2001-01-01' })).j.data.total, 0);
  const p1 = (await cari({ cari: 'PBANYAK' })).j.data, p2 = (await cari({ cari: 'PBANYAK', halaman: 2 })).j.data;
  assert.deepStrictEqual([p1.total, p1.baris.length, p2.baris.length, p1.halaman, p2.halaman], [24, 20, 4, 1, 2]);
  const o1 = uuid(), o2 = uuid();
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_temuan', baris: [{ temuan_id: o1, kode_temuan: 'PEG-ORD1', penyulang: 'PORDER', revision: 1 }, { temuan_id: o2, kode_temuan: 'PEG-ORD2', penyulang: 'PORDER', revision: 1 }] });
  assert.deepStrictEqual((await cari({ cari: 'PORDER' })).j.data.baris.map((b) => b.temuan_id), [o2, o1], 'terbaru dulu (urut menurun)');
});

test('simpanKoreksi: hanya kolom boleh, alasan >= 5, revision harus cocok; revision naik, timestamp_update berubah, audit KOREKSI memuat alasan + nilai lama dan baru', { skip: SKIP }, async () => {
  await siapWo();
  const t = await temuanWo({ penyulang: 'P1', deskripsi: 'lama', status: 'Penugasan Tim' });
  const simpan = (o = {}) => panggil('simpanKoreksi', { tabel: 'ins_temuan', kunci: t.id, revision: 1, perubahan: { penyulang: 'P9', deskripsi: 'baru' }, alasan: 'Salah ketik penyulang', ...o }, KOR());
  assert.deepStrictEqual(galatKode(await simpan({ perubahan: { status_wo: 'SELESAI' } })), [400, 'KOLOM_TIDAK_BOLEH']);
  assert.deepStrictEqual(galatKode(await simpan({ perubahan: { temuan_id: uuid() } })), [400, 'KOLOM_TIDAK_BOLEH']);
  assert.deepStrictEqual(galatKode(await simpan({ perubahan: { foto_temuan_link: 'x' } })), [400, 'KOLOM_TIDAK_BOLEH']);
  assert.deepStrictEqual(galatKode(await simpan({ perubahan: { revision: 9 } })), [400, 'KOLOM_TIDAK_BOLEH']);
  assert.deepStrictEqual(galatKode(await simpan({ alasan: 'abc' })), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await simpan({ alasan: undefined })), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await simpan({ perubahan: {} })), [400, 'FIELD_WAJIB']);
  assert.deepStrictEqual(galatKode(await simpan({ perubahan: { penyulang: 'P1' } })), [400, 'TIDAK_ADA_PERUBAHAN']);
  assert.deepStrictEqual(galatKode(await simpan({ tabel: 'ins_asing' })), [400, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await simpan({ kunci: uuid() })), [404, 'DATA_TIDAK_DITEMUKAN']);
  assert.deepStrictEqual(galatKode(await simpan({ revision: 7 })), [409, 'KONFLIK_REVISION']);
  const sebelum = sql(`SELECT timestamp_update FROM ins_temuan WHERE temuan_id = '${t.id}'`)[0].timestamp_update;
  await new Promise((r) => setTimeout(r, 1100));
  const ok = await simpan();
  assert.deepStrictEqual([ok.http, ok.j.data.baris.penyulang, ok.j.data.baris.deskripsi, Number(ok.j.data.baris.revision)], [200, 'P9', 'baru', 2]);
  const b = sql(`SELECT penyulang, deskripsi, revision, timestamp_update, diubah_oleh FROM ins_temuan WHERE temuan_id = '${t.id}'`)[0];
  assert.deepStrictEqual([b.penyulang, b.deskripsi, Number(b.revision), b.diubah_oleh], ['P9', 'baru', 2, 'adm-1']);
  assert.notStrictEqual(b.timestamp_update, sebelum, 'tarikan 10 menit membawa baris yang dikoreksi');
  const a = sql(`SELECT user_id, objek, detail FROM tiang_audit WHERE aksi = 'KOREKSI'`);
  assert.strictEqual(a.length, 1);
  const d = JSON.parse(a[0].detail);
  assert.deepStrictEqual([a[0].user_id, a[0].objek, d.alasan, d.perubahan], ['adm-1', 'ins_temuan:' + t.id, 'Salah ketik penyulang', { penyulang: { lama: 'P1', baru: 'P9' }, deskripsi: { lama: 'lama', baru: 'baru' } }]);
  assert.deepStrictEqual(galatKode(await simpan()), [409, 'KONFLIK_REVISION'], 'revision lama sesudah koreksi');
});

test('simpanKoreksi: tim_id bukan kolom koreksi; mengubah nama tim membuat tim_id mengikuti master db_Tim (nama tak dikenal ditolak, tercatat di audit)', { skip: SKIP }, async () => {
  await siapWo();
  const t = await temuanWo({ tim: 'ROW 1', tim_id: 'row-1' });
  const simpan = (perubahan, revision = 1) => panggil('simpanKoreksi', { tabel: 'ins_temuan', kunci: t.id, revision, perubahan, alasan: 'Salah pilih tim' }, KOR());
  assert.deepStrictEqual(galatKode(await simpan({ tim_id: 'hrt-1' })), [400, 'KOLOM_TIDAK_BOLEH']);
  assert.deepStrictEqual(galatKode(await simpan({ tim: 'Tim Karangan' })), [422, 'TIM_TIDAK_DIKENAL']);
  assert.deepStrictEqual(galatKode(await simpan({ tim: '' })), [422, 'DATA_TIDAK_VALID'], 'tim wajib terisi');
  const ok = await simpan({ tim: '  hartek   1 ' });
  assert.deepStrictEqual([ok.http, ok.j.data.baris.tim_id], [200, 'hrt-1']);
  const b = sql(`SELECT tim, tim_id FROM ins_temuan WHERE temuan_id = '${t.id}'`)[0];
  assert.deepStrictEqual([b.tim, b.tim_id], ['Hartek 1', 'hrt-1'], 'nama ditulis persis seperti master');
  const d = JSON.parse(sql(`SELECT detail FROM tiang_audit WHERE aksi = 'KOREKSI'`)[0].detail);
  assert.deepStrictEqual(d.perubahan.tim_id, { lama: 'row-1', baru: 'hrt-1' });
});

test('simpanKoreksi: baris dari Sheet tanpa revision (NULL) dan tanpa kolom id lain tetap bisa dikoreksi (revision 0 -> 1)', { skip: SKIP }, async () => {
  await siapWo();
  const t = await temuanWo({ tim: 'ROW 1', tim_id: '' });
  phpKode(`$p = new PDO('sqlite:${garisMiring(dbFile)}'); $p->exec("UPDATE ins_temuan SET revision = NULL, tim_id = NULL, tim = NULL WHERE temuan_id = '${t.id}'");`);
  const r = await panggil('simpanKoreksi', { tabel: 'ins_temuan', kunci: t.id, revision: 0, perubahan: { deskripsi: 'Diperbaiki' }, alasan: 'Lengkapi data' }, KOR());
  assert.strictEqual(r.http, 200, JSON.stringify(r.j));
  assert.deepStrictEqual([r.j.data.baris.deskripsi, r.j.data.baris.revision], ['Diperbaiki', 1]);
});

test('simpanKoreksi: tipe nilai (tanggal YYYY-MM-DD, jumlah angka, koordinat mengisi lat + lng, status / tanggal tidak boleh dikosongkan, kolom lain boleh dikosongkan)', { skip: SKIP }, async () => {
  await siapWo();
  const t = await temuanWo({ no_gardu: 'TB1', section: 'S-a' });
  let rev = 1;
  const simpan = async (perubahan) => { const r = await panggil('simpanKoreksi', { tabel: 'ins_temuan', kunci: t.id, revision: rev, perubahan, alasan: 'koreksi uji' }, KOR()); if (r.http === 200) rev = Number(r.j.data.baris.revision); return r; };
  assert.deepStrictEqual(galatKode(await simpan({ tanggal: '25-11-2026' })), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await simpan({ koordinat: 'bukan' })), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await simpan({ status: '' })), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await simpan({ tanggal: '' })), [422, 'DATA_TIDAK_VALID']);
  assert.strictEqual((await simpan({ tanggal: '2026-11-20' })).http, 200);
  const k = await simpan({ koordinat: '-2.9, 106.5' });
  assert.deepStrictEqual([k.j.data.baris.koordinat, Number(k.j.data.baris.lat), Number(k.j.data.baris.lng)], ['-2.900000, 106.500000', -2.9, 106.5]);
  const kosong = await simpan({ no_gardu: '', section: '' });
  assert.deepStrictEqual([kosong.http, kosong.j.data.baris.no_gardu, kosong.j.data.baris.section], [200, '', '']);
  const pk = uuid();
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_hartek_pekerjaan', baris: [{ pekerjaan_id: pk, kode_pekerjaan: 'X-PKJ.001', jumlah_pekerjaan: 3, revision: 1 }] });
  const kor = (perubahan) => panggil('simpanKoreksi', { tabel: 'ins_hartek_pekerjaan', kunci: pk, revision: 1, perubahan, alasan: 'koreksi jumlah' }, KOR());
  assert.deepStrictEqual(galatKode(await kor({ jumlah_pekerjaan: 'abc' })), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await kor({ jumlah_pekerjaan: -1 })), [422, 'DATA_TIDAK_VALID']);
  const ok = await kor({ jumlah_pekerjaan: 5.5 });
  assert.deepStrictEqual([ok.http, Number(ok.j.data.baris.jumlah_pekerjaan)], [200, 5.5]);
});

test('getRiwayatKoreksi: koreksi baris itu, terbaru dulu, dengan waktu, pelaku, alasan, dan nilai lama / baru; baris lain tidak ikut', { skip: SKIP }, async () => {
  await siapWo();
  const a = await temuanWo({ penyulang: 'P1' }), b = await temuanWo({ penyulang: 'P1' });
  const k = (id, rev, p, alasan) => panggil('simpanKoreksi', { tabel: 'ins_temuan', kunci: id, revision: rev, perubahan: { penyulang: p }, alasan }, KOR());
  await k(a.id, 1, 'P2', 'alasan pertama');
  await k(a.id, 2, 'P3', 'alasan kedua');
  await k(b.id, 1, 'P8', 'baris lain');
  const r = (await panggil('getRiwayatKoreksi', { tabel: 'ins_temuan', kunci: a.id }, KOR())).j.data.riwayat;
  assert.deepStrictEqual(r.map((x) => [x.alasan, x.oleh, x.perubahan.penyulang]), [['alasan kedua', 'adm-1', { lama: 'P2', baru: 'P3' }], ['alasan pertama', 'adm-1', { lama: 'P1', baru: 'P2' }]]);
  assert.match(r[0].waktu, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepStrictEqual((await panggil('getRiwayatKoreksi', { tabel: 'ins_temuan', kunci: uuid() }, KOR())).j.data.riwayat, []);
});

// ---------------------------------------------------------------------------------------------------------------------------
// Task 11: ekspor foto (ZIP foto baru dari server + CSV link Drive foto lama)
// ---------------------------------------------------------------------------------------------------------------------------

const FOT = (o = {}) => { const m = ['OPS_EKSPOR_FOTO']; return tiket(isiTiket({ role: 'ADMIN', u: 'adm-1', nm: 'Admin Satu', m, t: m, ...o })); };

/** Foto baru di server: berkas + baris tiang_foto (pemilik TL / TEMUAN / HGROUND / HPEMERATA). */
function fotoServer(pemilik, id, slot, isi) {
  const rel = 'uji/' + id + '_' + slot + '.jpg';
  fs.mkdirSync(path.dirname(path.join(fotoDir, rel)), { recursive: true });
  fs.writeFileSync(path.join(fotoDir, rel), isi);
  phpKode(`$p = new PDO('sqlite:${garisMiring(dbFile)}'); $p->prepare("DELETE FROM tiang_foto WHERE pemilik = ? AND pemilik_id = ? AND slot = ?")->execute(${JSON.stringify([pemilik, id, slot])});`
    + ` $p->prepare("INSERT INTO tiang_foto (pemilik, pemilik_id, slot, path, sha256, bytes, dibuat_pada) VALUES (?, ?, ?, ?, ?, ?, ?)")->execute(${JSON.stringify([pemilik, id, slot, rel, 'x'.repeat(64), isi.length, '2026-11-25T00:00:00Z'])});`);
}

async function mentah(aksi, data, t = FOT()) {
  const r = await fetch(DASAR + '/inspeksi.php', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-SiSi-Tiket': t }, body: JSON.stringify({ action: aksi, data }) });
  return { http: r.status, tipe: r.headers.get('content-type'), disposisi: r.headers.get('content-disposition'), isi: Buffer.from(await r.arrayBuffer()) };
}

/** Isi ZIP "stored" -> { nama: Buffer } (dari direktori pusat; cocokkan jumlah entri EOCD). */
function bacaZip(b) {
  const eocd = b.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.ok(eocd >= 0, 'EOCD ada');
  const n = b.readUInt16LE(eocd + 10), mulai = b.readUInt32LE(eocd + 16), hasil = {};
  let p = mulai;
  for (let i = 0; i < n; i++) {
    assert.strictEqual(b.readUInt32LE(p), 0x02014b50);
    const metode = b.readUInt16LE(p + 10), crc = b.readUInt32LE(p + 16), ukuran = b.readUInt32LE(p + 24), nm = b.readUInt16LE(p + 28), ex = b.readUInt16LE(p + 30), kom = b.readUInt16LE(p + 32), lokal = b.readUInt32LE(p + 42);
    const nama = b.subarray(p + 46, p + 46 + nm).toString('utf8');
    assert.strictEqual(metode, 0);
    const ln = b.readUInt16LE(lokal + 26), lex = b.readUInt16LE(lokal + 28), data = b.subarray(lokal + 30 + ln + lex, lokal + 30 + ln + lex + ukuran);
    assert.strictEqual(require('zlib').crc32 ? require('zlib').crc32(data) : crc, crc, 'crc ' + nama);
    hasil[nama] = Buffer.from(data);
    p += 46 + nm + ex + kom;
  }
  return hasil;
}

async function siapFoto() {
  await siapWo();
  kosongkan('tiang_foto');
  const t = await temuanWo({ penyulang: 'P1', status_wo: 'DIKERJAKAN', tim_tindak_lanjut_id: 'hrt-1' });
  const fA = Buffer.from('foto-A-sebelum'), fB = Buffer.from('foto-B-sesudah-lebih-panjang'), fC = Buffer.from('foto-C-arsip');
  const a = barisTl(t, { tanggal: HARI_INI, tim: 'Hartek 1', penyulang: 'P1', foto_pekerjaan_link: 'https://drive.google.com/file/d/lama1/view', foto_pekerjaan_file_id: 'lama1' });
  const b = barisTl(t, { tanggal: HARI_INI, tim: 'Hartek 1', penyulang: 'P1', foto_sebelum_link: 'https://drive.google.com/file/d/arsip/view', foto_sebelum_file_id: 'arsip' });
  const tua = barisTl(t, { tanggal: '2020-01-01', tim: 'Hartek 1', penyulang: 'P1', foto_sesudah_link: 'https://drive.google.com/file/d/tua/view' });
  await impTl([a, b, tua]);
  fotoServer('TL', a.tl_id, 'SEBELUM', fA);
  fotoServer('TL', a.tl_id, 'SESUDAH', fB);
  fotoServer('TL', b.tl_id, 'SEBELUM', fC);   // sudah diarsip ke Drive: tetap foto baru (ada di server)
  fotoServer('TL', tua.tl_id, 'SEBELUM', Buffer.from('tua'));
  return { t, a, b, tua, fA, fB, fC };
}

test('ekspor foto akses: hanya admin dengan menu OPS_EKSPOR_FOTO; jenis wajib dikenal', { skip: SKIP }, async () => {
  await siapWo();
  for (const aksi of ['getDaftarFoto', 'unduhFotoZip', 'unduhDaftarFotoLama']) {
    assert.deepStrictEqual(galatKode(await panggil(aksi, { jenis: 'wo' }, petugas({ m: ['OPS_EKSPOR_FOTO'], t: ['OPS_EKSPOR_FOTO'] }))), [403, 'AKSES_DITOLAK'], aksi);
    assert.deepStrictEqual(galatKode(await panggil(aksi, { jenis: 'wo' }, FOT({ m: ['OPS_PENERUSAN_WO'], t: ['OPS_PENERUSAN_WO'] }))), [403, 'AKSES_DITOLAK'], aksi);
  }
  assert.deepStrictEqual(galatKode(await panggil('getDaftarFoto', { jenis: 'asing' }, FOT())), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await panggil('getDaftarFoto', {}, FOT())), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await panggil('getDaftarFoto', { jenis: 'wo', dari: '25-11-2026' }, FOT())), [422, 'DATA_TIDAK_VALID']);
});

test('getDaftarFoto (wo): foto baru (di server, termasuk yang sudah diarsip) dan foto lama (hanya link Drive) dalam rentang tanggal, total ukuran, jumlah bagian', { skip: SKIP }, async () => {
  const s = await siapFoto();
  const r = (await panggil('getDaftarFoto', { jenis: 'wo', dari: tanggalGeser(-1), sampai: tanggalGeser(1) }, FOT())).j.data;
  assert.deepStrictEqual([r.baru, r.lama, r.ukuranByte, r.bagian], [3, 1, s.fA.length + s.fB.length + s.fC.length, 1]);
  const semua = (await panggil('getDaftarFoto', { jenis: 'wo' }, FOT())).j.data;
  assert.deepStrictEqual([semua.baru, semua.lama], [4, 2], 'tanpa rentang = semua');
  assert.deepStrictEqual((await panggil('getDaftarFoto', { jenis: 'wo', dari: tanggalGeser(-1), sampai: tanggalGeser(1) }, FOT({ u: 'adm-2' }))).j.data.baru, 3);
});

test('unduhFotoZip: ZIP valid hanya berisi foto baru dalam rentang, nama <kode>_<SLOT>.jpg, isi sama dengan berkas; foto lama tidak ikut', { skip: SKIP }, async () => {
  const s = await siapFoto();
  const r = await mentah('unduhFotoZip', { jenis: 'wo', dari: tanggalGeser(-1), sampai: tanggalGeser(1), bagian: 1 });
  assert.deepStrictEqual([r.http, r.tipe, /\.zip"?$/.test(r.disposisi || '')], [200, 'application/zip', true]);
  const z = bacaZip(r.isi);
  assert.deepStrictEqual(Object.keys(z).sort(), [`${s.a.kode_tl}_SEBELUM.jpg`, `${s.a.kode_tl}_SESUDAH.jpg`, `${s.b.kode_tl}_SEBELUM.jpg`].sort());
  assert.deepStrictEqual([z[`${s.a.kode_tl}_SEBELUM.jpg`], z[`${s.a.kode_tl}_SESUDAH.jpg`], z[`${s.b.kode_tl}_SEBELUM.jpg`]], [s.fA, s.fB, s.fC]);
  assert.strictEqual((await mentah('unduhFotoZip', { jenis: 'wo', dari: tanggalGeser(-1), sampai: tanggalGeser(1), bagian: 2 })).http, 404, 'bagian di luar jumlah');
});

test('unduhDaftarFotoLama: CSV kode,slot,link_drive hanya foto yang tidak ada di server (rentang berlaku)', { skip: SKIP }, async () => {
  const s = await siapFoto();
  const r = await mentah('unduhDaftarFotoLama', { jenis: 'wo', dari: tanggalGeser(-1), sampai: tanggalGeser(1) });
  assert.deepStrictEqual([r.http, /^text\/csv/.test(r.tipe), /\.csv"?$/.test(r.disposisi || '')], [200, true, true]);
  assert.deepStrictEqual(r.isi.toString('utf8').replace(/^﻿/, '').trim().split(/\r?\n/), ['kode,slot,link_drive', `${s.a.kode_tl},PEKERJAAN,https://drive.google.com/file/d/lama1/view`]);
  const semua = (await mentah('unduhDaftarFotoLama', { jenis: 'wo' })).isi.toString('utf8').trim().split(/\r?\n/);
  assert.strictEqual(semua.length, 3, 'header + 2 foto lama');
});

test('ekspor foto: saringan tim / penyulang / kode mempersempit; bagian dipecah per 300 foto; temuan dan hartek memakai tabel masing-masing', { skip: SKIP }, async () => {
  const s = await siapFoto();
  const hitung = async (o) => (await panggil('getDaftarFoto', { jenis: 'wo', ...o }, FOT())).j.data;
  assert.strictEqual((await hitung({ tim: 'Hartek 1' })).baru, 4);
  assert.strictEqual((await hitung({ tim: 'Tim Lain' })).baru, 0);
  assert.strictEqual((await hitung({ penyulang: 'P1' })).baru, 4);
  assert.strictEqual((await hitung({ penyulang: 'PX' })).baru, 0);
  assert.strictEqual((await hitung({ kode: s.a.kode_tl })).baru, 2);
  assert.strictEqual((await hitung({ kode: 'tidak-ada' })).baru, 0);
  // 305 foto kecil -> 2 bagian (300 + 5)
  kosongkan('tiang_foto', 'ins_tindak_lanjut');
  const t = await temuanWo({ penyulang: 'P1' });
  const baris = Array.from({ length: 305 }, (_, i) => barisTl(t, { tanggal: HARI_INI, kode_tl: t.kode + '-TL.' + String(i + 1).padStart(3, '0') }));
  await impTl(baris);
  baris.forEach((x) => fotoServer('TL', x.tl_id, 'SEBELUM', Buffer.from('f')));
  const d = await hitung({});
  assert.deepStrictEqual([d.baru, d.bagian], [305, 2]);
  assert.strictEqual(Object.keys(bacaZip((await mentah('unduhFotoZip', { jenis: 'wo', bagian: 1 })).isi)).length, 300);
  assert.strictEqual(Object.keys(bacaZip((await mentah('unduhFotoZip', { jenis: 'wo', bagian: 2 })).isi)).length, 5);
  // temuan (TEMUAN / TIANG) dan hartek (grounding)
  kosongkan('tiang_foto');
  fotoServer('TEMUAN', t.id, 'TEMUAN', Buffer.from('ft'));
  fotoServer('TEMUAN', t.id, 'TIANG', Buffer.from('fx'));
  const tm = (await panggil('getDaftarFoto', { jenis: 'temuan' }, FOT())).j.data;
  assert.deepStrictEqual([tm.baru, tm.bagian], [2, 1]);
  assert.deepStrictEqual(Object.keys(bacaZip((await mentah('unduhFotoZip', { jenis: 'temuan', bagian: 1 })).isi)).sort(), [`${t.kode}_TEMUAN.jpg`, `${t.kode}_TIANG.jpg`]);
  const gr = uuid();
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_hartek_grounding', baris: [{ grounding_id: gr, kode_grounding: 'HAR-X-GRD.001', tanggal: HARI_INI, revision: 1 }] });
  fotoServer('HGROUND', gr, 'SEBELUM', Buffer.from('fg'));
  const ha = (await panggil('getDaftarFoto', { jenis: 'hartek' }, FOT())).j.data;
  assert.strictEqual(ha.baru, 1);
  assert.deepStrictEqual(Object.keys(bacaZip((await mentah('unduhFotoZip', { jenis: 'hartek', bagian: 1 })).isi)), ['HAR-X-GRD.001_SEBELUM.jpg']);
});

// ---------------------------------------------------------------------------------------------------------------------------
// Task 13 (sisi server): foto temuan satu per satu untuk antrean HP (uploadFotoInsJar / InsDu / TemuanInspeksi) + sha256 di jawaban foto
// ---------------------------------------------------------------------------------------------------------------------------

const IJT = (o = {}) => ijr({ tim: 'tim-ij', m: ['OPS_INSJAR_INPUT'], t: ['OPS_INSJAR_INPUT'], ...o });
const IGT = (o = {}) => igd({ tim: 'tim-ig', ...o });
const kodeTemuanTgl = (yymmdd, n = 1) => 'PEG-TBL' + yymmdd + '001-PNY.001-TJR.' + String(n).padStart(3, '0');
const fotoUji = (b = buatJpeg(300, 200)) => ({ buf: b, ...fotoKirim(b) });

test('uploadFotoInsJar: foto temuan milik tim hari ini disimpan di server (jawaban membawa sha256 + revision baru); kirim ulang = DUPLIKAT dengan sha256 tersimpan; tim lain, hari lain, slot / sha salah ditolak', { skip: SKIP }, async () => {
  await siapWo();
  kosongkan('tiang_foto');
  const t = await temuanWo({ tim_id: 'tim-ij', objek_inspeksi: 'Jaringan' });
  const f = fotoUji();
  const kirim = (o = {}, tiket = IJT()) => panggil('uploadFotoInsJar', { temuanId: t.id, slot: 'TEMUAN', ...f, buf: undefined, ...o }, tiket);
  const a = await kirim();
  assert.deepStrictEqual([a.http, a.j.data.status, a.j.data.slot, a.j.data.sha256, a.j.data.revision, a.j.data.temuanId], [200, 'OK', 'TEMUAN', f.sha256, 2, t.id]);
  const baris = sql(`SELECT path, sha256 FROM tiang_foto WHERE pemilik = 'TEMUAN' AND pemilik_id = '${t.id}' AND slot = 'TEMUAN'`);
  assert.strictEqual(baris.length, 1);
  assert.ok(fs.existsSync(path.join(fotoDir, baris[0].path)));
  assert.strictEqual(Number(sql(`SELECT revision FROM ins_temuan WHERE temuan_id = '${t.id}'`)[0].revision), 2);
  const ulang = await kirim();
  assert.deepStrictEqual([ulang.http, ulang.j.data.status, ulang.j.data.sha256, ulang.j.data.revision], [200, 'DUPLIKAT', f.sha256, 2]);
  const lain = fotoUji(buatJpeg(320, 240));
  const beda = await kirim({ sha256: lain.sha256, ukuranByte: lain.ukuranByte, data: lain.data });
  assert.deepStrictEqual([beda.http, beda.j.data.status, beda.j.data.sha256], [200, 'DUPLIKAT', f.sha256], 'jawaban memuat sha256 yang TERSIMPAN: HP membandingkan dengan kirimannya');
  assert.strictEqual((await kirim({ slot: 'TIANG' })).j.data.status, 'OK');
  assert.deepStrictEqual(galatKode(await kirim({}, IJT({ tim: 'tim-lain' }))), [403, 'BUKAN_MILIK_TIM']);
  assert.deepStrictEqual(galatKode(await kirim({ slot: 'LAIN' })), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await kirim({ sha256: 'a'.repeat(64) })), [422, 'DATA_TIDAK_VALID']);
  assert.deepStrictEqual(galatKode(await kirim({ temuanId: uuid() })), [404, 'DATA_TIDAK_DITEMUKAN']);
  const kemarin2 = await temuanWo({ tim_id: 'tim-ij', objek_inspeksi: 'Jaringan', kode_temuan: kodeTemuanTgl(yymmddDari(kemarin())), kode_header: 'PEG-TBL' + yymmddDari(kemarin()) + '001' });
  assert.deepStrictEqual(galatKode(await kirim({ temuanId: kemarin2.id })), [403, 'TANGGAL_DI_LUAR_BATAS']);
  assert.deepStrictEqual(galatKode(await panggil('uploadFotoInsJar', { temuanId: t.id, slot: 'TEMUAN', ...f, buf: undefined }, adm({ m: ['OPS_INSJAR_INPUT'], t: ['OPS_INSJAR_INPUT'] }))), [403, 'AKSES_DITOLAK']);
});

test('uploadFotoInsDu: sama, hanya untuk temuan objek Gardu milik tim Inspeksi Gardu', { skip: SKIP }, async () => {
  await siapWo();
  kosongkan('tiang_foto');
  const g = await temuanWo({ tim_id: 'tim-ig', objek_inspeksi: 'Gardu', no_gardu: 'TB0001' });
  const j2 = await temuanWo({ tim_id: 'tim-ig', objek_inspeksi: 'Jaringan' });
  const f = fotoUji();
  const kirim = (id, tiket = IGT()) => panggil('uploadFotoInsDu', { temuanId: id, slot: 'TIANG', sha256: f.sha256, ukuranByte: f.ukuranByte, data: f.data }, tiket);
  const a = await kirim(g.id);
  assert.deepStrictEqual([a.http, a.j.data.status, a.j.data.sha256, a.j.data.revision], [200, 'OK', f.sha256, 2]);
  assert.strictEqual((await kirim(g.id)).j.data.status, 'DUPLIKAT');
  assert.deepStrictEqual(galatKode(await kirim(j2.id)), [403, 'BUKAN_MILIK_TIM'], 'temuan jaringan bukan milik modul Inspeksi Gardu');
  assert.deepStrictEqual(galatKode(await kirim(g.id, IGT({ tim: 'tim-x' }))), [403, 'BUKAN_MILIK_TIM']);
  assert.deepStrictEqual(galatKode(await kirim(g.id, IJT())), [403, 'AKSES_DITOLAK'], 'petugas jenis lain');
});

test('uploadFotoTemuanInspeksi (admin): hanya temuan sumber ADMIN, tanggal maks 31 hari ke belakang; menu Input Temuan', { skip: SKIP }, async () => {
  await siapWo();
  kosongkan('tiang_foto');
  const a = await temuanWo({ sumber: 'ADMIN' });
  const p = await temuanWo({ sumber: 'PETUGAS' });
  const tua = await temuanWo({ sumber: 'ADMIN', kode_temuan: kodeTemuanTgl('250101'), kode_header: 'PEG-TBL250101001' });
  const f = fotoUji();
  const kirim = (id, tiket = adm()) => panggil('uploadFotoTemuanInspeksi', { temuanId: id, slot: 'TEMUAN', sha256: f.sha256, ukuranByte: f.ukuranByte, data: f.data }, tiket);
  const ok = await kirim(a.id);
  assert.deepStrictEqual([ok.http, ok.j.data.status, ok.j.data.sha256, ok.j.data.revision], [200, 'OK', f.sha256, 2]);
  assert.strictEqual((await kirim(a.id)).j.data.status, 'DUPLIKAT');
  assert.deepStrictEqual(galatKode(await kirim(p.id)), [403, 'BUKAN_MILIK_TIM']);
  assert.deepStrictEqual(galatKode(await kirim(tua.id)), [403, 'TANGGAL_DI_LUAR_BATAS']);
  assert.deepStrictEqual(galatKode(await kirim(a.id, petugas({ m: ['OPS_INPUT_TEMUAN'], t: ['OPS_INPUT_TEMUAN'] }))), [403, 'AKSES_DITOLAK']);
});

test('uploadFotoWo: jawaban memuat sha256 foto yang tersimpan (HP menghapus foto lokal hanya bila sama)', { skip: SKIP }, async () => {
  await siapWoTim();
  const t = await woHartek();
  const tl = (await panggil('simpanPekerjaanWo', { temuanId: t.id, koordinat: '-2.9, 106.5', jenisId: 'j1', jumlah: 1 }, hrt())).j.data;
  const f = fotoUji();
  const a = await panggil('uploadFotoWo', { tlId: tl.tlId, slot: 'SEBELUM', sha256: f.sha256, ukuranByte: f.ukuranByte, data: f.data, sumber: 'KAMERA' }, hrt());
  assert.deepStrictEqual([a.j.data.status, a.j.data.sha256], ['OK', f.sha256]);
  const b = await panggil('uploadFotoWo', { tlId: tl.tlId, slot: 'SEBELUM', sha256: f.sha256, ukuranByte: f.ukuranByte, data: f.data, sumber: 'KAMERA' }, hrt());
  assert.deepStrictEqual([b.j.data.status, b.j.data.sha256], ['DUPLIKAT', f.sha256]);
});

// ---------------------------------------------------------------------------------------------------------------------------
// Kesesuaian skema isian: SEMUA kunci yang diterima Apps Script untuk aksi inspeksi juga diterima PHP (HP dan antrean lama tidak kena 422)
// ---------------------------------------------------------------------------------------------------------------------------

/** { aksi: [kunci skema Apps Script] } dari validasi_ pertama tiap endpoint (dijalankan dengan sesi tiap peran sampai validasi tercapai). */
function skemaAppsScript() {
  const { buatKonteks } = require('./harness');
  const { PROPS: PROPS_DUNIA } = require('./duniaTiang');
  const g = buatKonteks({ ...PROPS_DUNIA });
  const daftar = g.endpoints_();
  const dart = fs.readFileSync(path.join(__dirname, '..', 'mobile', 'lib', 'features', 'inspeksi', 'inspeksi_api.dart'), 'utf8');
  const mulai = dart.indexOf('const Set<String> kAksiInspeksi');
  const aksi = [...dart.slice(mulai, dart.indexOf('};', mulai)).matchAll(/'(\w+)'/g)].map((m) => m[1]).filter((x) => x !== 'kAksiInspeksi');
  const peran = ['HARTEK', 'INSPEKSI_JARINGAN', 'INSPEKSI_GARDU', 'ROW', 'YANDAL'].map((jenisTim) => ({ role: 'PETUGAS', jenisTim, timId: 't1', userId: 'u1', timNama: 'T', nama: 'N', deviceId: 'd' }))
    .concat([{ role: 'ADMIN', userId: 'a1', nama: 'A', username: 'a' }, { role: 'SUPER', userId: 'a1', nama: 'A', username: 'a' }]);
  const asli = g.validasi_, STOP = { stop: true }, hasil = {};
  for (const a of aksi) {
    let kunci = null;
    g.validasi_ = (data, skema) => { if (!kunci) { kunci = Object.keys(skema); throw STOP; } return asli(data, skema); };
    for (const s of peran) {
      kunci = null;
      try { daftar[a].fn(s, {}, 'MOBILE'); } catch { /* sampai validasi, atau ditolak peran */ }
      if (kunci) { hasil[a] = kunci; break; }
    }
  }
  g.validasi_ = asli;
  return { hasil, aksi };
}

test('skema isian PHP menerima semua kunci skema Apps Script untuk tiap aksi inspeksi (kunci tak dikenal = 422 di HP / antrean lama)', { skip: SKIP }, async () => {
  await siapWo();
  const { hasil, aksi } = skemaAppsScript();
  assert.ok(Object.keys(hasil).length >= 55, 'aksi berisian yang tertangkap: ' + Object.keys(hasil).length + ' dari ' + aksi.length);
  const semuaMenu = ['OPS_HARTEK_INPUT', 'OPS_INSJAR_INPUT', 'OPS_INSDU_INPUT', 'OPS_INPUT_TEMUAN', 'OPS_PENERUSAN_WO', 'OPS_PINDAH_TIM_TO', 'OPS_WO_TIM', 'OPS_WO_GANDA', 'OPS_PETA_TEMUAN'];
  const dasar = (o) => ({ m: semuaMenu, t: semuaMenu, ...o });
  const tiketPeran = (n) => [
    ...['HARTEK', 'INSPEKSI_JARINGAN', 'INSPEKSI_GARDU', 'ROW', 'YANDAL'].map((jt) => tiket(isiTiket(dasar({ role: 'PETUGAS', u: 'pr-' + n + jt, jt, tim: 'tim-pr', tn: 'T', dv: 'd' })))),
    tiket(isiTiket(dasar({ role: 'ADMIN', u: 'pr-' + n + 'adm', nm: 'A' }))),
  ];
  // kenari: kunci asing HARUS terdeteksi (membuktikan pemeriksaan di bawah efektif, bukan lolos karena respons lain)
  const kenari = await panggil('buatHeaderHartek', { kunciAsingUji: 'x' }, tiket(isiTiket(dasar({ role: 'PETUGAS', u: 'pr-kenari', jt: 'HARTEK', tim: 'tim-pr', tn: 'T', dv: 'd' }))));
  assert.deepStrictEqual([kenari.http, (kenari.j.galat || []).some((x) => /tidak dikenal/.test(x.pesan))], [422, true]);
  const pelanggaran = [], tak = [];
  let n = 0;
  for (const [a, kunci] of Object.entries(hasil)) {
    const data = Object.fromEntries(kunci.map((k) => [k, 'x']));
    let sampai = false;
    for (const t of tiketPeran(n++)) {
      const r = await panggil(a, data, t);
      if (r.http === 403 && r.j && r.j.kode === 'AKSES_DITOLAK') continue;
      sampai = true;
      const asing = ((r.j && r.j.galat) || []).filter((x) => /tidak dikenal/.test(x.pesan)).map((x) => x.pesan);
      if (asing.length) pelanggaran.push(a + ': ' + asing.join('; '));
      break;
    }
    if (!sampai) tak.push(a);
  }
  assert.deepStrictEqual(tak, [], 'aksi yang tidak bisa dijangkau tiket uji');
  assert.deepStrictEqual(pelanggaran, []);
});

// ---------------------------------------------------------------------------------------------------------------------------
// Penulisan balik Inspeksi Gardu ke db_Gardu (Master Gardu, di Sheet) lewat jembatan: pengukuran terakhir + merk / kapasitas trafo
// ---------------------------------------------------------------------------------------------------------------------------

const jawabGardu = (p) => (p.payload.modul === 'GARDU_UKUR'
  ? { ok: true, data: { hasil: [{ tlId: p.payload.pengukuran.pengukuran_id, kode: p.payload.periode === 'LWBP' ? 'YA' : 'TIDAK' }] } }
  : { ok: true, data: { hasil: [{ tlId: p.payload.garduId, kode: 'YA' }] } });

test('simpanPengukuranInsDu -> jembatan GARDU_UKUR: Apps Script menerapkan ke db_Gardu, diterapkan mengikuti jawaban (YA / TIDAK); simpan ulang mengirim nilai terbaru', { skip: SKIP }, async () => {
  const st = await stubJembatan(jawabGardu);
  try {
    const { r } = await gardu1();
    kosongkan('ins_jembatan');
    const kirim = (o = {}) => panggil('simpanPengukuranInsDu', { realisasiId: r.realisasiId, periode: 'LWBP', ...NILAI_UKUR, ...COVER_LENGKAP, ...o }, igd());
    const a = await kirim();
    assert.deepStrictEqual([a.http, a.j.data.diterapkan, st.panggilan.length], [200, 'YA', 1]);
    const p = st.panggilan[0];
    assert.deepStrictEqual([p.sah, p.payload.modul, p.payload.periode, p.payload.sesi.userId, p.payload.sesi.nama, p.payload.pengukuran.no_gardu, p.payload.pengukuran.gardu_id, Number(p.payload.pengukuran.lwbp_beban_r)],
      [true, 'GARDU_UKUR', 'LWBP', 'ig-1', 'ig-1', 'TB0001', 'g1', 100]);
    assert.deepStrictEqual(sql('SELECT modul, status, percobaan FROM ins_jembatan').map((x) => [x.modul, x.status, Number(x.percobaan)]), [['UKUR_L', 'TERKIRIM', 1]]);
    const b = await kirim({ bebanR: 150 });
    assert.deepStrictEqual([b.j.data.diterapkan, st.panggilan.length, Number(st.panggilan[1].payload.pengukuran.lwbp_beban_r)], ['YA', 2, 150], 'nilai terbaru dikirim, bukan yang lama');
    assert.deepStrictEqual(sql('SELECT modul, status, percobaan FROM ins_jembatan').map((x) => [x.modul, x.status, Number(x.percobaan)]), [['UKUR_L', 'TERKIRIM', 1]], 'satu baris per pengukuran + periode');
    const w = await kirim({ periode: 'WBP', coverFcoAtas: undefined, coverFcoBawah: undefined, coverBushingTm: undefined, coverBushingTr: undefined, coverArrester: undefined, jumperanAtas: undefined, jumperanBawah: undefined });
    assert.deepStrictEqual([w.http, w.j.data.diterapkan, st.panggilan[2].payload.periode], [200, 'TIDAK', 'WBP'], 'Apps Script menolak (master lebih baru) = TIDAK');
    assert.deepStrictEqual(sql('SELECT modul FROM ins_jembatan ORDER BY modul').map((x) => x.modul), ['UKUR_L', 'UKUR_W']);
  } finally { st.tutup(); }
});

test('simpanPengukuranInsDu: Apps Script mati = pengukuran tetap tersimpan di server, diterapkan TIDAK, jembatan MENUNGGU lalu menyusul lewat jembatan_ulangi', { skip: SKIP }, async () => {
  let hidup = false;
  const st = await stubJembatan((p) => (hidup ? jawabGardu(p) : null));
  try {
    const { r } = await gardu1();
    kosongkan('ins_jembatan');
    const a = await panggil('simpanPengukuranInsDu', { realisasiId: r.realisasiId, periode: 'LWBP', ...NILAI_UKUR, ...COVER_LENGKAP }, igd());
    assert.deepStrictEqual([a.http, a.j.data.diterapkan, a.j.data.statusUkur], [200, 'TIDAK', 'LWBP']);
    assert.strictEqual(sql(`SELECT COUNT(*) AS n FROM ins_du_pengukuran WHERE realisasi_id = '${r.realisasiId}'`)[0].n, 1);
    assert.deepStrictEqual(sql('SELECT modul, status, percobaan FROM ins_jembatan').map((x) => [x.modul, x.status, Number(x.percobaan)]), [['UKUR_L', 'MENUNGGU', 1]]);
    hidup = true;
    phpKode(`$p = new PDO('sqlite:${garisMiring(dbFile)}'); $p->exec("UPDATE ins_jembatan SET coba_lagi_setelah = '2000-01-01T00:00:00Z'");`);
    const u = (await kirimTanda('internal_inspeksi.php', { aksi: 'jembatan_ulangi' })).j.data;
    assert.deepStrictEqual([u.diproses, u.terkirim], [1, 1]);
    assert.strictEqual(sql('SELECT status FROM ins_jembatan')[0].status, 'TERKIRIM');
    assert.strictEqual(st.panggilan[st.panggilan.length - 1].payload.modul, 'GARDU_UKUR');
  } finally { st.tutup(); }
});

test('merk / kapasitas dari petugas ikut ke Master Gardu: simpanRealisasiInsDu dan ubahRealisasiInsDu mengirim GARDU_TRAFO (masterGardu mengikuti jawaban), kapasitas berubah mengirim ulang hasil ukur tiap periode; tanpa isian tidak ada panggilan', { skip: SKIP }, async () => {
  const st = await stubJembatan(jawabGardu);
  try {
    await siapMasterInsDu();
    const h = await headerInsDuHariIni();
    kosongkan('ins_jembatan');
    const polos = await panggil('simpanRealisasiInsDu', { headerId: h.id, garduId: 'g2', tier: 'Tier 1' }, igd());
    assert.deepStrictEqual([polos.http, polos.j.data.masterGardu, st.panggilan.length], [200, false, 0], 'tanpa merk / kapasitas dari petugas tidak ada yang dikirim');
    const a = await panggil('simpanRealisasiInsDu', { headerId: h.id, garduId: 'g1', tier: 'Tier 1', kapasitasKva: 160, merkTrafo: 'Baru' }, igd());
    assert.deepStrictEqual([a.http, a.j.data.masterGardu, st.panggilan.length], [200, true, 1]);
    const t = st.panggilan[0].payload;
    assert.deepStrictEqual([t.modul, t.garduId, Number(t.kapasitasKva), t.merkTrafo, t.sesi.userId], ['GARDU_TRAFO', 'g1', 160, 'Baru', 'ig-1']);
    const rid = a.j.data.realisasiId;
    const u = await panggil('simpanPengukuranInsDu', { realisasiId: rid, periode: 'LWBP', ...NILAI_UKUR, ...COVER_LENGKAP }, igd());
    assert.strictEqual(u.j.data.diterapkan, 'YA');
    const n = st.panggilan.length;
    const rev = Number(sql(`SELECT revision FROM ins_du_realisasi WHERE realisasi_id = '${rid}'`)[0].revision);
    const ubah = await panggil('ubahRealisasiInsDu', { realisasiId: rid, revision: rev, tier: 'Tier 1', kapasitasKva: 200 }, igd());
    assert.deepStrictEqual([ubah.http, ubah.j.data.masterGardu], [200, true]);
    const baru = st.panggilan.slice(n).map((x) => x.payload.modul);
    assert.deepStrictEqual(baru, ['GARDU_TRAFO', 'GARDU_UKUR'], 'kapasitas master dulu, lalu hasil ukur periode yang ada dihitung ulang');
    assert.strictEqual(Number(st.panggilan[n].payload.kapasitasKva), 200);
    assert.strictEqual(Number(st.panggilan[n + 1].payload.pengukuran.kapasitas_kva), 200);
  } finally { st.tutup(); }
});

// ---------------------------------------------------------------------------------------------------------------------------
// Temuan Laporan C4A di MySQL: Apps Script (laporan C4A tetap di Sheet) menyimpan / mengubah temuan lewat internal_inspeksi.php
// ---------------------------------------------------------------------------------------------------------------------------

const C4A_ISI = (o = {}) => ({ aksi: 'simpan_temuan_c4a', idBaris: uuid(), c4aId: 'a1b2c3d4', uniqueid: '11223344', tanggal: HARI_INI, penyulang: 'P1', section: 'S-a', sectionId: 's2',
  tierInspeksi: 'Tier 1', jenisTemuanId: 'jt1', deskripsi: 'tiang miring', koordinat: '-2.9, 106.5', ketTindakLanjut: 'P0', timId: 'tim-adm', userId: 'adm-1', nama: 'Admin Satu', ...o });

async function siapC4a() {
  await siapMasterAdmin();
  kosongkan('ins_temuan', 'tiang_audit');
}

test('simpan_temuan_c4a (internal, bertanda): temuan admin C4A masuk MySQL dengan tanggal / penyulang / section dari laporan, kode PEG, c4a_id + uniqueid; jumlahTemuan = temuan laporan itu', { skip: SKIP }, async () => {
  await siapC4a();
  const a = C4A_ISI();
  const r = await kirimTanda('internal_inspeksi.php', a);
  assert.strictEqual(r.http, 200);
  const k = 'PEG-TBL' + YYMMDD + '001-PNY.001-TJR.001';
  assert.deepStrictEqual([r.j.data.temuanId, r.j.data.kodeTemuan, r.j.data.tanggal, r.j.data.c4aId, r.j.data.uniqueid, r.j.data.jumlahTemuan], [a.idBaris, k, HARI_INI, 'a1b2c3d4', '11223344', 1]);
  const b = sql(`SELECT * FROM ins_temuan WHERE temuan_id = '${a.idBaris}'`)[0];
  assert.deepStrictEqual([b.kode_temuan, b.sumber, b.c4a_id, b.uniqueid, b.penyulang, b.section, b.section_id, b.objek_inspeksi, b.tier_inspeksi, b.tim, b.tim_id, b.dibuat_oleh, b.status, b.keterangan_tindak_lanjut, b.koordinat, b.jenis_temuan_id],
    [k, 'ADMIN', 'a1b2c3d4', '11223344', 'P1', 'S-a', 's2', 'Jaringan', 'Tier 1', 'Admin Satu', 'tim-adm', 'adm-1', 'Penugasan Tim', 'P0', '-2.900000, 106.500000', 'jt1']);
  const dua = await kirimTanda('internal_inspeksi.php', C4A_ISI({ uniqueid: '55667788' }));
  assert.deepStrictEqual([dua.j.data.jumlahTemuan, dua.j.data.kodeTemuan], [2, 'PEG-TBL' + YYMMDD + '001-PNY.001-TJR.002']);
  const lain = await kirimTanda('internal_inspeksi.php', C4A_ISI({ c4aId: 'ffeeddcc', uniqueid: '99aabbcc' }));
  assert.strictEqual(lain.j.data.jumlahTemuan, 1, 'jumlah per laporan');
  assert.strictEqual(sql(`SELECT COUNT(*) AS n FROM tiang_audit WHERE aksi = 'C4A_TEMUAN'`)[0].n, 3);
});

test('simpan_temuan_c4a: kiriman ulang (idBaris sama) = duplikat tanpa baris ganda; uniqueid milik temuan lain = 409 UNIQUEID_BENTROK; jenis salah / isian aneh = galat; tanpa HMAC 401', { skip: SKIP }, async () => {
  await siapC4a();
  const a = C4A_ISI();
  await kirimTanda('internal_inspeksi.php', a);
  const ulang = await kirimTanda('internal_inspeksi.php', a);
  assert.deepStrictEqual([ulang.http, ulang.j.data.duplikat, ulang.j.data.temuanId], [200, true, a.idBaris]);
  assert.strictEqual(sql('SELECT COUNT(*) AS n FROM ins_temuan')[0].n, 1);
  const bentrok = await kirimTanda('internal_inspeksi.php', C4A_ISI({ uniqueid: a.uniqueid }));
  assert.deepStrictEqual([bentrok.http, bentrok.j.kode], [409, 'UNIQUEID_BENTROK']);
  assert.deepStrictEqual((({ http, j }) => [http, j.kode])(await kirimTanda('internal_inspeksi.php', C4A_ISI({ jenisTemuanId: 'tidak-ada', uniqueid: '0a0b0c0d' }))), [400, 'JENIS_TEMUAN_TIDAK_VALID']);
  assert.strictEqual((await kirimTanda('internal_inspeksi.php', C4A_ISI({ tanggal: '25/11/2026' }))).http, 422);
  assert.strictEqual((await kirimTanda('internal_inspeksi.php', C4A_ISI({ c4aId: 'zzz' }))).http, 422);
  assert.strictEqual((await kirimTanda('internal_inspeksi.php', C4A_ISI(), { tanda: 'x'.repeat(64) })).http, 401);
  assert.strictEqual(sql('SELECT COUNT(*) AS n FROM ins_temuan')[0].n, 1);
});

test('ubah_temuan_c4a (internal): hanya temuan admin C4A, pembuat atau SUPER, revision cocok, belum diteruskan ke tim; kolom ubah + keterangan tindak lanjut; revision naik', { skip: SKIP }, async () => {
  await siapC4a();
  const a = C4A_ISI();
  await kirimTanda('internal_inspeksi.php', a);
  const ubah = (o = {}) => kirimTanda('internal_inspeksi.php', { aksi: 'ubah_temuan_c4a', temuanId: a.idBaris, revision: 1, userId: 'adm-1', role: 'ADMIN', jenisTemuanId: 'jt1', nomorTiang: 'tb-9', deskripsi: 'sudah dicek',
    koordinat: '-2.91, 106.51', ketTindakLanjut: 'Perlu Padam', ...o });
  const ok = await ubah();
  assert.deepStrictEqual([ok.http, ok.j.data.revision, ok.j.data.kodeTemuan, ok.j.data.temuan.deskripsi, ok.j.data.temuan.nomorTiang, ok.j.data.temuan.ketTindakLanjut], [200, 2, 'PEG-TBL' + YYMMDD + '001-PNY.001-TJR.001', 'sudah dicek', 'TB-9', 'Perlu Padam']);
  assert.deepStrictEqual(sql(`SELECT deskripsi, nomor_tiang, koordinat, keterangan_tindak_lanjut, diubah_oleh, revision FROM ins_temuan WHERE temuan_id = '${a.idBaris}'`).map((x) => [x.deskripsi, x.nomor_tiang, x.koordinat, x.keterangan_tindak_lanjut, x.diubah_oleh, Number(x.revision)]),
    [['sudah dicek', 'TB-9', '-2.910000, 106.510000', 'Perlu Padam', 'adm-1', 2]]);
  assert.deepStrictEqual((({ http, j }) => [http, j.kode])(await ubah({ revision: 1 })), [409, 'KONFLIK_REVISION']);
  assert.deepStrictEqual((({ http, j }) => [http, j.kode])(await ubah({ revision: 2, userId: 'adm-2' })), [403, 'BUKAN_MILIK_ANDA']);
  assert.strictEqual((await ubah({ revision: 2, userId: 'adm-2', role: 'SUPER' })).http, 200);
  assert.deepStrictEqual((({ http, j }) => [http, j.kode])(await ubah({ temuanId: uuid() })), [404, 'DATA_TIDAK_DITEMUKAN']);
  const biasa = await temuanWo({ sumber: 'ADMIN' });
  assert.deepStrictEqual((({ http, j }) => [http, j.kode])(await ubah({ temuanId: biasa.id })), [403, 'AKSES_DITOLAK'], 'bukan temuan C4A');
  phpKode(`$p = new PDO('sqlite:${garisMiring(dbFile)}'); $p->exec("UPDATE ins_temuan SET status_wo = 'TERKIRIM' WHERE temuan_id = '${a.idBaris}'");`);
  assert.deepStrictEqual((({ http, j }) => [http, j.kode])(await ubah({ revision: 3 })), [409, 'WO_SUDAH_DITERUSKAN']);
});

test('jembatan: alamat boleh dari berkas jembatan_url.php di folder API bila config.php tidak memuatnya (config berisi sandi tidak perlu disentuh)', { skip: SKIP }, async () => {
  const berkas = path.join(API, 'jembatan_url.php');
  const ada = fs.existsSync(berkas);
  const asli = ada ? fs.readFileSync(berkas) : null;
  await siapWo();
  const st = await stubJembatan(jawabOk);
  try {
    // config tanpa jembatan_url (stubJembatan menulisnya): ganti ke config polos, alamat dari berkas
    fs.writeFileSync(cfg, `<?php return ['env' => 'staging', 'rahasia' => '${RHS}', 'dsn' => 'sqlite:${dbFile}', 'foto_dir' => '${garisMiring(fotoDir)}'];`);
    fs.writeFileSync(berkas, `<?php return '${st.url}';`);
    const { t } = await woRowSiap();
    const r = await panggil('selesaiWo', { temuanId: t.id, revision: 1 }, ROWT());
    assert.deepStrictEqual([r.http, r.j.data.jembatan, st.panggilan.length], [200, 'TERKIRIM', 1]);
  } finally {
    if (asli) fs.writeFileSync(berkas, asli); else fs.rmSync(berkas, { force: true });
    st.tutup();
  }
});

// ---- 9 Des 2026: lengkapi FK temuan lama berkode PEG (tim_id / realisasi_id / header_id) ----

test('cekFkTemuanPeg + isiFkTemuanPeg: usul dari tim tindak lanjut & realisasi berkode sama, hanya mengisi yang kosong, aman diulang', { skip: SKIP }, async () => {
  const { h, r } = await realisasiInsJar();
  await kirimTanda('impor_inspeksi.php', { tabel: 'ins_temuan', baris: [
    // (a) PEG tanpa realisasi v2, tim diketahui dari WO
    { temuan_id: 'peg-a', kode_temuan: 'PEG-16130261117001-PNY.001-TJR.001', kode_realisasi: 'PEG-16130261117001-PNY.001', tanggal: HARI_INI,
      objek_inspeksi: 'Jaringan', penyulang: 'P1', section: 'S-a', jenis_temuan: 'Isolator pecah', status: 'Penugasan Tim', sumber: 'ADMIN',
      tim_tindak_lanjut: 'ROW 1', tim_tindak_lanjut_id: 'tim-row', status_wo: 'TERKIRIM', revision: 1 },
    // (b) PEG yang kode realisasinya ternyata ada di v2, tim belum tercatat
    { temuan_id: 'peg-b', kode_temuan: 'PEG-16130261208001-PNY.001-TJR.005', kode_realisasi: r.kodeRealisasi, tanggal: HARI_INI,
      objek_inspeksi: 'Jaringan', penyulang: 'P1', section: 'S-a', jenis_temuan: 'Isolator pecah', status: 'Penugasan Tim', sumber: 'ADMIN', revision: 1 },
  ] });

  const cek = await panggil('cekFkTemuanPeg', {}, adm());
  assert.strictEqual(cek.http, 200, cek.teks);
  const a = cek.j.data.baris.find((b) => b.temuanId === 'peg-a');
  const b = cek.j.data.baris.find((x) => x.temuanId === 'peg-b');
  assert.deepStrictEqual([a.timId, a.realisasiId, a.headerId], ['tim-row', '', ''], 'tanpa realisasi v2: hanya tim yang diusulkan');
  assert.deepStrictEqual([b.timId, b.realisasiId, b.headerId], ['', r.realisasiId, h.id], 'realisasi v2 cocok: FK diusulkan');
  assert.ok(a.asal.includes('tim tindak lanjut'));

  const isi = await panggil('isiFkTemuanPeg', {}, adm());
  assert.strictEqual(isi.http, 200, isi.teks);
  assert.ok(isi.j.data.diubah >= 2, 'dua baris terisi');
  const ra = sql("SELECT tim_id, realisasi_id, header_id FROM ins_temuan WHERE temuan_id = 'peg-a'")[0];
  assert.deepStrictEqual([ra.tim_id, ra.realisasi_id ?? '', ra.header_id ?? ''], ['tim-row', '', '']);
  const rb = sql("SELECT realisasi_id, header_id FROM ins_temuan WHERE temuan_id = 'peg-b'")[0];
  assert.deepStrictEqual([rb.realisasi_id, rb.header_id], [r.realisasiId, h.id]);

  const ulang = await panggil('isiFkTemuanPeg', {}, adm());
  assert.deepStrictEqual([ulang.j.data.diubah, ulang.j.data.dilewati >= 0], [0, true], 'dijalankan ulang tidak menulis lagi');
  assert.deepStrictEqual(galatKode(await panggil('cekFkTemuanPeg', {}, tiket(isiTiket({ role: 'ADMIN', m: ['OPS_INSJAR_INPUT'], t: ['OPS_INSJAR_INPUT'] })))), [403, 'AKSES_DITOLAK']);
});

test('jembatan_ambil + jembatan_selesai (jalur TARIK): ambil tidak mengubah status; lapor galat = percobaan naik; lapor hasil = TERKIRIM + kode_realisasi_modul + sisa', { skip: SKIP }, async () => {
  await siapWo();
  const { t } = await woRowSiap('YANDAL');
  // selesaiWo mendorong ke Apps Script (URL kosong = MENUNGGU), baris masuk antrean
  await panggil('selesaiWo', { temuanId: t.id, revision: 1 }, ROWT({ jt: 'YANDAL', tim: 'row-1' }));
  const jatuh = () => phpKode(`$p = new PDO('sqlite:${garisMiring(dbFile)}'); $p->exec("UPDATE ins_jembatan SET coba_lagi_setelah = '2000-01-01T00:00:00Z' WHERE status = 'MENUNGGU'");`);
  jatuh();
  const ambil = (await kirimTanda('internal_inspeksi.php', { aksi: 'jembatan_ambil', maks: 1 })).j.data;
  assert.strictEqual(ambil.grup.length, 1, 'satu kelompok = satu temuan');
  assert.deepStrictEqual([ambil.grup[0].temuan_id, ambil.grup[0].modul], [t.id, 'YANDAL']);
  assert.strictEqual(ambil.grup[0].payload.tls.length, 2, 'dua pekerjaan ikut dalam satu kelompok');
  assert.deepStrictEqual(sql(`SELECT status FROM ins_jembatan WHERE temuan_id = '${t.id}'`).map((x) => x.status), ['MENUNGGU', 'MENUNGGU'], 'ambil hanya membaca');
  // lapor gagal: percobaan naik, antrean tetap
  const ki = await kirimTanda('internal_inspeksi.php', { aksi: 'jembatan_selesai', grup: t.id, hasil: [], galat: 'SERVER_SIBUK' });
  assert.strictEqual(ki.http, 200, JSON.stringify(ki.j));
  const gagal = ki.j.data;
  assert.deepStrictEqual([gagal.terkirim, gagal.gagal], [0, 2]);
  assert.deepStrictEqual(sql(`SELECT percobaan, galat, status FROM ins_jembatan WHERE temuan_id = '${t.id}'`).map((x) => [x.percobaan, x.galat, x.status]),
    [[2, 'SERVER_SIBUK', 'MENUNGGU'], [2, 'SERVER_SIBUK', 'MENUNGGU']]);   // 1 = percobaan dorong saat Selesai, 2 = laporan gagal ini
  // lapor berhasil: TERKIRIM + kode ditulis ke tindak lanjut + antrean kosong
  jatuh();
  const tlIds = ambil.grup[0].payload.tls.map((x) => x.tl_id);
  const ok = (await kirimTanda('internal_inspeksi.php', { aksi: 'jembatan_selesai', grup: t.id, hasil: tlIds.map((id, i) => ({ tlId: id, kode: 'EKS-90' + i })), galat: '' })).j.data;
  assert.deepStrictEqual([ok.terkirim, ok.gagal, ok.sisa], [2, 0, 0]);
  assert.deepStrictEqual(sql(`SELECT status FROM ins_jembatan WHERE temuan_id = '${t.id}'`).map((x) => x.status), ['TERKIRIM', 'TERKIRIM']);
  assert.deepStrictEqual(sql(`SELECT kode_realisasi_modul FROM ins_tindak_lanjut WHERE temuan_id = '${t.id}'`).map((x) => x.kode_realisasi_modul).sort(), ['EKS-900', 'EKS-901']);
  // dilaporkan ulang = tidak mengubah apa pun (idempoten)
  const ulang = (await kirimTanda('internal_inspeksi.php', { aksi: 'jembatan_selesai', grup: t.id, hasil: [], galat: 'X' })).j.data;
  assert.deepStrictEqual([ulang.terkirim, ulang.gagal], [0, 0], 'tidak ada baris MENUNGGU lagi');
  // jembatan_reset: baris GAGAL dipulihkan (percobaan 0, galat kosong), yang TERKIRIM tidak disentuh
  phpKode(`$p = new PDO('sqlite:${garisMiring(dbFile)}'); $p->exec("UPDATE ins_jembatan SET status = 'GAGAL', percobaan = 5, galat = 'JEMBATAN_URL_KOSONG' WHERE tl_id IN (SELECT tl_id FROM ins_jembatan LIMIT 1)");`);
  const reset = (await kirimTanda('internal_inspeksi.php', { aksi: 'jembatan_reset' })).j.data;
  assert.strictEqual(reset.direset, 1);
  const sesudah = sql(`SELECT status, percobaan, galat FROM ins_jembatan WHERE temuan_id = '${t.id}'`);
  assert.deepStrictEqual(sesudah.filter((x) => x.status === 'MENUNGGU').map((x) => [x.percobaan, x.galat]), [[0, '']]);
  assert.strictEqual(sesudah.filter((x) => x.status === 'TERKIRIM').length, 1, 'yang sudah terkirim dibiarkan');
  assert.strictEqual((await kirimTanda('internal_inspeksi.php', { aksi: 'jembatan_reset' })).j.data.direset, 0, 'tanpa GAGAL = 0');
});

// ---------------------------------------------------------------------------------------------------------------------------
// Impor foto lama inspeksi (Drive -> Hostinger): impor_inspeksi.php jenis foto_ada / foto, khusus Apps Script (HMAC)
// ---------------------------------------------------------------------------------------------------------------------------

async function siapTemuanTl() {
  await panggil('inspeksiStatus', {});
  kosongkan('ins_temuan', 'ins_tindak_lanjut', 'tiang_foto');
  const t = await kirimTanda('impor_inspeksi.php', { tabel: 'ins_temuan', baris: [{ temuan_id: 'tmn-i1', kode_header: 'IJR-20261101-A', kode_temuan: 'TMN-1', revision: 4,
    foto_temuan_file_id: 'drv-t', foto_temuan_link: 'https://drive.google.com/file/d/drv-t/view', foto_tiang_file_id: 'drv-ti' }] });
  const l = await kirimTanda('impor_inspeksi.php', { tabel: 'ins_tindak_lanjut', baris: [{ tl_id: 'tl-i1', temuan_id: 'tmn-i1', kode_temuan: 'TMN-1', revision: 7,
    foto_sebelum_file_id: 'drv-s', foto_pekerjaan_file_id: 'drv-p', foto_sesudah_file_id: 'drv-e' }] });
  assert.deepStrictEqual([t.j.data.ditulis, l.j.data.ditulis], [1, 1]);
}

test('impor foto inspeksi: tanpa tanda HMAC 401, pemilik tak dikenal / slot salah / id buruk 400, baris induk tak ada 404', { skip: SKIP }, async () => {
  await siapTemuanTl();
  const foto = buatJpeg(320, 240);
  const isi = { jenis: 'foto', pemilik: 'TEMUAN', id: 'tmn-i1', slot: 'TEMUAN', ...fotoKirim(foto) };
  assert.strictEqual((await kirimTanda('impor_inspeksi.php', isi, { tanda: 'x'.repeat(64) })).http, 401);
  assert.strictEqual((await kirimTanda('impor_inspeksi.php', { ...isi, pemilik: 'TIDAKADA' })).http, 400);
  assert.strictEqual((await kirimTanda('impor_inspeksi.php', { ...isi, pemilik: 'TIANG' })).http, 400, 'pemilik tiang bukan urusan endpoint ini');
  assert.strictEqual((await kirimTanda('impor_inspeksi.php', { ...isi, slot: 'SESUDAH' })).http, 400, 'slot TL bukan slot TEMUAN');
  assert.strictEqual((await kirimTanda('impor_inspeksi.php', { ...isi, id: '../x' })).http, 400);
  assert.strictEqual((await kirimTanda('impor_inspeksi.php', { ...isi, id: 'tmn-tidak-ada' })).http, 404);
  assert.strictEqual((await kirimTanda('impor_inspeksi.php', { jenis: 'foto_ada', pemilik: 'TIDAKADA' })).http, 400);
  assert.strictEqual(sql('SELECT COUNT(*) AS n FROM tiang_foto')[0].n, 0, 'tidak ada yang tersimpan');
});

test('impor foto inspeksi: TEMUAN (TEMUAN + TIANG) tersimpan, ditandai diarsip, file_id Drive tetap, revision tidak naik, thumbnail ada, idempoten', { skip: SKIP }, async () => {
  await siapTemuanTl();
  const foto = buatJpeg(640, 480);
  const isi = { jenis: 'foto', pemilik: 'TEMUAN', id: 'tmn-i1', slot: 'TEMUAN', ...fotoKirim(foto) };
  const a = await kirimTanda('impor_inspeksi.php', isi);
  assert.deepStrictEqual([a.http, a.j.data.sudah, a.j.data.sha256], [200, false, sha256Hex(foto)]);
  assert.match(a.j.data.path, /^IJR-20261101-A\/tmn-i1_TEMUAN_[0-9a-f]{8}\.jpg$/);
  assert.ok(fs.existsSync(path.join(fotoDir, a.j.data.path)), 'berkas');
  assert.ok(fs.existsSync(path.join(fotoDir, a.j.data.path.replace(/\.jpg$/, '_k.jpg'))), 'thumbnail');
  const b = await kirimTanda('impor_inspeksi.php', isi);
  assert.deepStrictEqual([b.http, b.j.data.sudah, b.j.data.path], [200, true, a.j.data.path]);
  const foto2 = buatJpeg(500, 400);
  assert.strictEqual((await kirimTanda('impor_inspeksi.php', { ...isi, slot: 'TIANG', ...fotoKirim(foto2) })).http, 200);
  const f = sql("SELECT slot, diarsip_pada, drive_file_id FROM tiang_foto WHERE pemilik = 'TEMUAN' ORDER BY slot");
  assert.deepStrictEqual(f.map((x) => [x.slot, x.drive_file_id, !!x.diarsip_pada]), [['TEMUAN', 'drv-t', true], ['TIANG', 'drv-ti', true]]);
  const t = sql("SELECT revision, foto_temuan_file_id, foto_temuan_link, foto_tiang_file_id FROM ins_temuan WHERE temuan_id = 'tmn-i1'")[0];
  assert.deepStrictEqual([t.revision, t.foto_temuan_file_id, t.foto_temuan_link, t.foto_tiang_file_id], [4, 'drv-t', 'https://drive.google.com/file/d/drv-t/view', 'drv-ti']);
  const ada = await kirimTanda('impor_inspeksi.php', { jenis: 'foto_ada', pemilik: 'TEMUAN' });
  assert.deepStrictEqual(ada.j.data.ada.sort(), ['tmn-i1|TEMUAN', 'tmn-i1|TIANG']);
  assert.deepStrictEqual((await kirimTanda('impor_inspeksi.php', { jenis: 'foto_ada', pemilik: 'TL' })).j.data.ada, []);
  // tidak tampil sebagai belum diarsip: arsipFotoInspeksi_ tidak mengunduhnya lagi ke Drive
  const belum = await kirimTanda('ekspor_inspeksi.php', { jenis: 'foto_belum_diarsip', batas: 20 });
  assert.deepStrictEqual(belum.j.data.foto, []);
});

test('impor foto inspeksi: TL (SEBELUM / PEKERJAAN / SESUDAH) di folder WO_<kode temuan>, revision TL tetap; slot yang sudah terisi (foto HP) tidak ditimpa', { skip: SKIP }, async () => {
  await siapTemuanTl();
  const fotos = { SEBELUM: buatJpeg(300, 200), PEKERJAAN: buatJpeg(310, 200), SESUDAH: buatJpeg(320, 200) };
  for (const [slot, buf] of Object.entries(fotos)) {
    const r = await kirimTanda('impor_inspeksi.php', { jenis: 'foto', pemilik: 'TL', id: 'tl-i1', slot, ...fotoKirim(buf) });
    assert.deepStrictEqual([r.http, r.j.data.sudah], [200, false], slot);
    assert.match(r.j.data.path, new RegExp('^WO_TMN-1/tl-i1_' + slot + '_'));
  }
  const f = sql("SELECT slot, drive_file_id, diarsip_pada FROM tiang_foto WHERE pemilik = 'TL' ORDER BY slot");
  assert.deepStrictEqual(f.map((x) => [x.slot, x.drive_file_id, !!x.diarsip_pada]), [['PEKERJAAN', 'drv-p', true], ['SEBELUM', 'drv-s', true], ['SESUDAH', 'drv-e', true]]);
  const l = sql("SELECT revision, foto_sebelum_file_id, foto_pekerjaan_file_id, foto_sesudah_file_id FROM ins_tindak_lanjut WHERE tl_id = 'tl-i1'")[0];
  assert.deepStrictEqual([l.revision, l.foto_sebelum_file_id, l.foto_pekerjaan_file_id, l.foto_sesudah_file_id], [7, 'drv-s', 'drv-p', 'drv-e']);
  assert.strictEqual(sql("SELECT revision FROM ins_temuan WHERE temuan_id = 'tmn-i1'")[0].revision, 4, 'temuan induk tidak disentuh');
  assert.deepStrictEqual((await kirimTanda('impor_inspeksi.php', { jenis: 'foto_ada', pemilik: 'TL' })).j.data.ada.sort(), ['tl-i1|PEKERJAAN', 'tl-i1|SEBELUM', 'tl-i1|SESUDAH']);
  // foto dari HP (belum diarsip) pada slot yang sama tidak ditimpa oleh impor Drive
  phpKode(`$p = new PDO('sqlite:${garisMiring(dbFile)}'); $p->exec("UPDATE tiang_foto SET diarsip_pada = NULL, drive_file_id = NULL WHERE pemilik = 'TL' AND slot = 'SEBELUM'");`);
  const lain = await kirimTanda('impor_inspeksi.php', { jenis: 'foto', pemilik: 'TL', id: 'tl-i1', slot: 'SEBELUM', ...fotoKirim(buatJpeg(333, 222)) });
  assert.deepStrictEqual([lain.http, lain.j.data.sudah], [200, true]);
  assert.strictEqual(sql("SELECT diarsip_pada FROM tiang_foto WHERE pemilik = 'TL' AND slot = 'SEBELUM'")[0].diarsip_pada, null, 'foto baru HP tidak diubah');
});
