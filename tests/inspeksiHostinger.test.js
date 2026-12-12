/**
 * Sisi Apps Script modul inspeksi / hartek / temuan / WO di Hostinger (docs/superpowers/plans/2026-11-25-inspeksi-hartek-hostinger.md).
 * Sisi PHP diuji di tests/inspeksi-php.test.js.
 */
const assert = require('node:assert');
const test = require('node:test');
const crypto = require('crypto');
const { buatKonteks } = require('./harness');
const { kodeError } = require('./gudangUji');
const { PROPS: PROPS_DUNIA } = require('./duniaTiang');

const RHS = 'r'.repeat(40);
const PROPS = { ...PROPS_DUNIA, MYSQL_API_URL: 'https://contoh.id/sisi-api-staging/', MYSQL_API_SECRET: RHS };
const bacaTiket = (t) => {
  const [p, tanda] = t.split('.');
  assert.strictEqual(tanda, crypto.createHmac('sha256', RHS).update('tiket.' + p).digest('hex'), 'tanda tangan tiket');
  return JSON.parse(Buffer.from(p.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
};

const j = (x) => JSON.parse(JSON.stringify(x));

test('ukur skala (Task 0): jumlah baris per tab dan jumlah foto per kolom file_id, hanya membaca', () => {
  const g = buatKonteks({ HARTEK_SHEET_ID: 'h', INSJAR_SHEET_ID: 'j', INSDU_SHEET_ID: 'd', TEMUAN_SHEET_ID: 't' });
  const isi = {
    db_Hartek_Header: [{ tanggal: '2026-11-01' }, { tanggal: '2026-11-02' }],
    db_Hartek_Grounding: [{ foto_sebelum_file_id: 'a', foto_sesudah_file_id: '' }, { foto_sebelum_file_id: 'b', foto_sesudah_file_id: 'c' }],
    db_temuan_inspeksi: [{ foto_temuan_file_id: 'x', foto_tiang_file_id: 'y' }],
    db_temuan_tindak_lanjut: [{ foto_sebelum_file_id: '', foto_pekerjaan_file_id: 'z' }],
  };
  g.tabel_ = (sid, nama) => {
    if (!(nama in isi) && nama !== 'insjar_header') throw Object.assign(new Error('x'), { kode: 'SHEET_TIDAK_ADA' });
    return { rows: isi[nama] || [] };
  };
  const r = j(g.ukurSkalaInspeksi_());
  assert.strictEqual(r.tabel.ins_hartek_header.baris, 2);
  assert.strictEqual(r.tabel.ins_jar_header.baris, 0, 'tab ada tetapi kosong');
  assert.strictEqual(r.tabel.ins_du_header.baris, null, 'tab belum ada = null, bukan galat');
  assert.deepStrictEqual(r.foto, { ins_hartek_grounding: 3, ins_temuan: 2, ins_tindak_lanjut: 1 });
  assert.strictEqual(r.totalFoto, 6);
});

const MENU_HARTEK = [{ kode: 'OPS_HARTEK_INPUT', aksi: 'UBAH' }, { kode: 'OPS_WO_TIM', aksi: 'UBAH' }, { kode: 'OPS_ABSENSI', aksi: 'UBAH' }];

test('tiket MOBILE inspeksi (Task 1): petugas tim boleh meminta; hanya menu tiang + inspeksi ikut; tim ikut tiket; role lain ditolak', () => {
  const g = buatKonteks(PROPS);
  g.menuUntuk_ = () => MENU_HARTEK;
  const sesi = { role: 'PETUGAS', userId: 'p1', timId: 'tim-7', jenisTim: 'HARTEK', timNama: 'Hartek 1', deviceId: 'dev-9' };
  const isi = bacaTiket(g.getTiketApi_(sesi, {}, 'MOBILE').tiket);
  assert.deepStrictEqual(Array.from(isi.m), ['OPS_HARTEK_INPUT', 'OPS_WO_TIM'], 'OPS_ABSENSI tidak ikut');
  assert.deepStrictEqual(Array.from(isi.t), ['OPS_HARTEK_INPUT', 'OPS_WO_TIM']);
  assert.deepStrictEqual([isi.u, isi.role, isi.tim, isi.jt, isi.tn], ['p1', 'PETUGAS', 'tim-7', 'HARTEK', 'Hartek 1']);
  assert.strictEqual(isi.dv, 'dev-9', 'id perangkat ikut tiket (gabung perangkat satu tim)');
  assert.strictEqual(kodeError(() => g.getTiketApi_({ role: 'YANDAL', userId: 'y1' }, {}, 'MOBILE')), 'AKSES_DITOLAK');
  g.menuUntuk_ = () => [{ kode: 'OPS_ABSENSI', aksi: 'UBAH' }];
  assert.strictEqual(kodeError(() => g.getTiketApi_(sesi, {}, 'MOBILE')), 'AKSES_DITOLAK', 'petugas tanpa menu inspeksi / tiang ditolak');
});

test('ping: versi.inspeksiApi dari INSPEKSI_API_URL (https saja, garis miring akhir dibuang); kosong / salah = jalur lama', () => {
  const g = buatKonteks({ ENV: 'staging' });
  const props = g.PropertiesService.getScriptProperties();
  assert.strictEqual(g.infoVersi_().inspeksiApi, '');
  props.setProperty('INSPEKSI_API_URL', 'https://contoh.id/sisi-api-staging/');
  assert.strictEqual(g.infoVersi_().inspeksiApi, 'https://contoh.id/sisi-api-staging');
  props.setProperty('INSPEKSI_API_URL', 'http://contoh.id/sisi-api');
  assert.strictEqual(g.infoVersi_().inspeksiApi, '', 'http ditolak');
});

function dunia(isi, extra = {}) {
  const g = buatKonteks({ ...PROPS, HARTEK_SHEET_ID: 'h', INSJAR_SHEET_ID: 'j', INSDU_SHEET_ID: 'd', TEMUAN_SHEET_ID: 't', MASTER_SHEET_ID: 'm', GARDU_SHEET_ID: 'g', KODE_ULP: '51302', ...extra });
  const kirim = [];
  g.tabel_ = (sid, nama) => {
    if (!(nama in isi)) throw Object.assign(new Error('x'), { kode: 'SHEET_TIDAK_ADA' });
    return { rows: isi[nama] };
  };
  g.kirimMysql_ = (konf, jalur, body) => {
    kirim.push({ jalur, body: j(body) });
    return { ditulis: body.baris.length, ditolak: [] };
  };
  return { g, kirim };
}
const banyak = (n, f) => Array.from({ length: n }, (_, i) => f(i));

test('impor (Task 2): potongan 300 baris berurutan induk dulu, urutAwal benar, tanggal jadi ISO, kunci internal dibuang; tab belum ada dilewati', () => {
  const { g, kirim } = dunia({
    db_Hartek_Header: banyak(650, (i) => ({ _baris: i + 2, nomor: i + 1, header_id: 'h' + i, tanggal: new Date('2026-11-25T00:00:00Z') })),
    db_Hartek_PenyulangGardu: [{ pg_id: 'p1', nomor: 1 }],
  });
  const h = j(g.imporInspeksiKeHostinger_({}));
  assert.strictEqual(h.selesai, true);
  assert.deepStrictEqual(kirim.filter((k) => !k.body.tabel.startsWith('master:')).map((k) => [k.jalur, k.body.tabel, k.body.baris.length, k.body.urutAwal]), [
    ['/impor_inspeksi.php', 'ins_hartek_header', 300, 1], ['/impor_inspeksi.php', 'ins_hartek_header', 300, 301], ['/impor_inspeksi.php', 'ins_hartek_header', 50, 601],
    ['/impor_inspeksi.php', 'ins_hartek_penyulanggardu', 1, 1]]);
  const pertama = kirim.find((k) => k.body.tabel === 'ins_hartek_header').body.baris[0];
  assert.strictEqual(pertama.tanggal, '2026-11-25T00:00:00.000Z');
  assert.ok(!('_baris' in pertama));
  assert.strictEqual(h.tabel.ins_du_header.total, 0, 'tab tidak ada = 0 baris, bukan galat');
});

test('impor (Task 2): berhenti sebelum batas waktu lalu melanjutkan dari kemajuan; satu tabel selalu dari awal; master ikut dikirim', () => {
  const isi = { db_Hartek_Header: banyak(700, (i) => ({ header_id: 'h' + i })), db_Tim: [{ tim_id: 't1', nama: 'A' }], db_Jenis_Temuan: [{ jenis_temuan_id: 'jt1' }] };
  const { g, kirim } = dunia(isi);
  let waktu = 0;
  g.Date = class extends Date { static now() { return waktu; } };
  {
    g.kirimMysql_ = (konf, jalur, body) => { kirim.push({ body: j(body) }); if (body.tabel !== 'master:_pengaturan') waktu += 100000; return { ditulis: body.baris.length, ditolak: [] }; };   // 100 dtk per potongan: berhenti sesudah 3
    const a = j(g.imporInspeksiKeHostinger_({}));
    assert.strictEqual(a.selesai, false);
    assert.strictEqual(a.berhenti, 'ins_hartek_header');
    const kirimA = kirim.length;
    waktu = 0;
    g.kirimMysql_ = (konf, jalur, body) => { kirim.push({ body: j(body) }); return { ditulis: body.baris.length, ditolak: [] }; };
    const b = j(g.imporInspeksiKeHostinger_({}));
    assert.strictEqual(b.selesai, true);
    const awalLanjut = kirim.slice(kirimA).find((k) => k.body.tabel === 'ins_hartek_header').body.urutAwal;
    assert.ok(awalLanjut > 1, 'melanjutkan, bukan dari awal: ' + awalLanjut);
    const tabel = kirim.map((k) => k.body.tabel);
    assert.ok(tabel.includes('master:db_Tim') && tabel.includes('master:db_Jenis_Temuan'), 'master ikut: ' + tabel.join(','));
    assert.strictEqual(kirim.find((k) => k.body.tabel === 'master:db_Tim').body.kunci, 'tim_id');
  }
});

test('bandingkan (Task 2): jumlah baris sheet vs MySQL per tabel, selisih 0 setelah impor; selisih terlapor', () => {
  const isi = { db_Hartek_Header: banyak(5, (i) => ({ header_id: 'h' + i })), db_temuan_inspeksi: [{ temuan_id: 'a', status: 'Selesai' }, { temuan_id: 'b', status: 'Selesai' }, { temuan_id: 'c', status: '' }] };
  const { g } = dunia(isi);
  g.kirimMysql_ = (konf, jalur, body) => (jalur === '/impor_inspeksi.php' ? { ditulis: 0, ditolak: [] } : { tabel: { ins_hartek_header: 5, ins_temuan: 2 } });
  const r = j(g.bandingkanInspeksi_());
  assert.strictEqual(r.tabel.ins_hartek_header.selisih, 0);
  assert.strictEqual(r.tabel.ins_temuan.selisih, 1, 'sheet 3, MySQL 2');
  assert.strictEqual(r.sama, false);
});

function sheetPalsu(header, terakhir = 1) {
  const tulis = [];
  const sh = {
    tulis, catatan: null, terakhir,
    getLastRow() { return this.terakhir; },
    getRange(b, k, n, m) {
      return {
        setValues: (v) => { tulis.push({ b, k, n, m, v }); if (b + v.length - 1 > sh.terakhir) sh.terakhir = b + v.length - 1; },
        setNote: (t) => { sh.catatan = t; },
      };
    },
  };
  return { sheet: sh, header, rows: [] };
}

test('tarik (Task 3): hanya tabel yang versinya berubah ditarik penuh; urutan kolom = header sheet; nomor dari baris; catatan SALINAN; tab belum ada dilewati', () => {
  const { g } = dunia({});
  const tab = { db_Hartek_Header: sheetPalsu(['nomor', 'header_id', 'tim', 'revision']), db_temuan_inspeksi: sheetPalsu(['nomor', 'temuan_id', 'status']) };
  g.tabel_ = (sid, nama) => { if (!tab[nama]) throw Object.assign(new Error('x'), { kode: 'SHEET_TIDAK_ADA' }); return tab[nama]; };
  const versi = { ins_hartek_header: '2|2026-11-25T03:00:00.000Z', ins_temuan: '1|2026-11-25T01:00:00.000Z' };
  const panggilan = [];
  g.kirimMysql_ = (konf, jalur, isi) => {
    panggilan.push(isi.jenis + ':' + (isi.tabel || ''));
    if (isi.jenis === 'hitung') return { tabel: { ins_hartek_header: 2, ins_temuan: 1 }, versi };
    if (isi.tabel === 'ins_hartek_header') return { baris: [{ nomor: 1, header_id: 'h1', tim: 'A', revision: 2 }, { nomor: 2, header_id: 'h2', tim: 'B', revision: 1 }], kursor: null };
    return { baris: [{ nomor: 1, temuan_id: 't1', status: 'Selesai' }], kursor: null };
  };
  g.arsipFotoInspeksi_ = () => ({ selesai: true, diarsip: 0, gagal: [] });
  const h = j(g.tarikInspeksi_({}));
  assert.deepStrictEqual(j(tab.db_Hartek_Header.sheet.tulis[0].v), [[1, 'h1', 'A', 2], [2, 'h2', 'B', 1]]);
  assert.strictEqual(tab.db_Hartek_Header.sheet.catatan.indexOf('SALINAN'), 0);
  assert.strictEqual(h.tabel.ins_hartek_header.baris, 2);
  assert.strictEqual(h.tabel.ins_du_header.dilewati, 'tab belum ada di Sheet');
  const sebelum = panggilan.length;
  const h2 = j(g.tarikInspeksi_({}));
  assert.strictEqual(h2.tabel.ins_hartek_header.dilewati, 'tidak berubah', 'versi sama = tidak ditarik lagi');
  assert.strictEqual(panggilan.slice(sebelum).filter((x) => x.indexOf('tabel:') === 0).length, 0);
  const h3 = j(g.tarikInspeksi_({ paksa: true }));
  assert.strictEqual(h3.tabel.ins_hartek_header.baris, 2, 'paksa = tarik lagi');
});

test('tarik (Task 3): server kosong tidak menghapus Sheet berisi kecuali paksa; berhenti sebelum batas waktu dan tabel sisa ditarik putaran berikut', () => {
  const { g } = dunia({});
  const tab = { db_Hartek_Header: sheetPalsu(['nomor', 'header_id'], 5), db_Hartek_PenyulangGardu: sheetPalsu(['nomor', 'pg_id']), db_Hartek_Pekerjaan: sheetPalsu(['nomor', 'pekerjaan_id']) };
  g.tabel_ = (sid, nama) => { if (!tab[nama]) throw Object.assign(new Error('x'), { kode: 'SHEET_TIDAK_ADA' }); return tab[nama]; };
  let waktu = 0, kosong = true;
  g.Date = class extends Date { static now() { return waktu; } };
  g.kirimMysql_ = (konf, jalur, isi) => {
    if (isi.jenis === 'hitung') return { tabel: {}, versi: { ins_hartek_header: kosong ? '0|' : '1|x', ins_hartek_penyulanggardu: '1|x', ins_hartek_pekerjaan: '1|x' } };
    waktu += 200000;
    return { baris: isi.tabel === 'ins_hartek_header' && kosong ? [] : [{ nomor: 1, pg_id: 'p', pekerjaan_id: 'k', header_id: 'h' }], kursor: null };
  };
  g.arsipFotoInspeksi_ = () => ({ selesai: true, diarsip: 0, gagal: [] });
  const a = j(g.tarikInspeksi_({}));
  assert.ok(/server kosong/.test(a.tabel.ins_hartek_header.dilewati), 'Sheet berisi 4 baris tidak dihapus');
  assert.strictEqual(a.selesai, false, 'melewati 5,5 menit');
  assert.strictEqual(a.berhenti, 'ins_hartek_pekerjaan');
  waktu = 0;
  const b = j(g.tarikInspeksi_({}));
  assert.strictEqual(b.tabel.ins_hartek_pekerjaan.baris, 1, 'tabel sisa ditarik di putaran berikut');
  assert.strictEqual(b.tabel.ins_hartek_penyulanggardu.dilewati, 'tidak berubah', 'yang sudah ditarik tidak diulang');
});

test('arsip foto (Task 3): foto belum diarsip diunduh, disimpan ke Drive (folder Arsip Hostinger, nama <kode>_<SLOT>.jpg), ditandai; yang gagal dilewati tanpa menghalangi', () => {
  const { g } = dunia({}, { FOTO_TEMUAN_FOLDER_ID: 'folder-akar' });
  const isi = Buffer.from('FOTO-1');
  const sha = crypto.createHash('sha256').update(isi).digest('hex');
  const simpan = [], tandai = [];
  g.Utilities = { base64Decode: (s) => Array.from(Buffer.from(s, 'base64')) };
  g.simpanFotoLapangan_ = (folder, bagian, kunci, nama, bytes) => { simpan.push({ folder, bagian: Array.from(bagian), nama, n: bytes.length }); return { fileId: 'DRV' + simpan.length, link: 'x' }; };
  g.kirimMysql_ = (konf, jalur, b) => {
    if (b.jenis === 'foto_belum_diarsip') return { foto: b.lewati ? [] : [{ pemilik: 'TEMUAN', id: 'a', slot: 'TEMUAN', kode: 'TMN-1', sha256: sha, bytes: 6 }, { pemilik: 'TEMUAN', id: 'b', slot: 'TIANG', kode: 'TMN-2', sha256: sha, bytes: 6 }] };
    if (b.jenis === 'foto_unduh') { if (b.id === 'b') throw new g.SisiError_('MYSQL_GAGAL', '404 FOTO_TIDAK_ADA'); return { data: isi.toString('base64'), bytes: 6, sha256: sha }; }
    if (b.jenis === 'foto_tandai') { tandai.push(b); return { ok: true }; }
    throw new Error('jenis ' + b.jenis);
  };
  const h = j(g.arsipFotoInspeksi_());
  assert.deepStrictEqual([h.selesai, h.diarsip, h.gagal.length], [true, 1, 1]);
  assert.deepStrictEqual(simpan.map((x) => [x.folder, x.bagian[0], x.nama, x.n]), [['folder-akar', 'Arsip Hostinger', 'TMN-1_TEMUAN.jpg', 6]]);
  assert.deepStrictEqual(tandai.map((x) => [x.pemilik, x.id, x.slot, x.drive_file_id]), [['TEMUAN', 'a', 'TEMUAN', 'DRV1']]);
});

test('arsip foto (Task 3): isi unduhan yang sidiknya tidak cocok ditolak (FOTO_RUSAK) dan tidak ditandai', () => {
  const { g } = dunia({}, { FOTO_TEMUAN_FOLDER_ID: 'folder-akar' });
  const tandai = [];
  g.Utilities = { base64Decode: (s) => Array.from(Buffer.from(s, 'base64')), computeDigest: undefined };
  g.simpanFotoLapangan_ = () => ({ fileId: 'DRV', link: 'x' });
  g.kirimMysql_ = (konf, jalur, b) => {
    if (b.jenis === 'foto_belum_diarsip') return { foto: b.lewati ? [] : [{ pemilik: 'TEMUAN', id: 'a', slot: 'TEMUAN', kode: 'TMN-1', sha256: 'f'.repeat(64), bytes: 6 }] };
    if (b.jenis === 'foto_unduh') return { data: Buffer.from('FOTO-1').toString('base64'), bytes: 7, sha256: 'f'.repeat(64) };   // ukuran tidak cocok
    if (b.jenis === 'foto_tandai') tandai.push(b);
    return {};
  };
  const h = j(g.arsipFotoInspeksi_());
  assert.deepStrictEqual([h.diarsip, h.gagal.length, tandai.length], [0, 1, 0]);
});

test('impor (Task 4): pengaturan ULP (KODE_ULP, ULP_NAMA) ikut sebagai master _pengaturan supaya PHP tidak perlu config tambahan', () => {
  const { g, kirim } = dunia({}, { ULP_NAMA: 'ULP Toboali' });
  g.imporInspeksiKeHostinger_({});
  const k = kirim.find((x) => x.body.tabel === 'master:_pengaturan');
  assert.ok(k, 'terkirim');
  const c = g.cfg_();
  assert.deepStrictEqual([k.body.kunci, j(k.body.baris)], ['kunci', [{ kunci: 'ulp', KODE_ULP: c.KODE_ULP, ULP_NAMA: c.ULP_NAMA }]]);
  assert.strictEqual(c.KODE_ULP, '51302');
});

test('impor (Task 4b): master tanpa kolom id tunggal diberi kunci _k (tim|material, id atau nama)', () => {
  const { g, kirim } = dunia({
    db_Material_Tim: [{ tim_id: 't1', material_id: 'm1', aktif: true }],
    db_Kepemilikan_Material: [{ kepemilikan: 'PLN', aktif: true }, { kepemilikan_id: 'k2', kepemilikan: 'Vendor' }],
    db_jenis_peralatan: [{ jenis_peralatan: 'Arrester' }],
  });
  g.imporInspeksiKeHostinger_({});
  const ambil = (tab) => kirim.find((k) => k.body.tabel === 'master:' + tab).body;
  assert.deepStrictEqual([ambil('db_Material_Tim').kunci, ambil('db_Material_Tim').baris[0]._k], ['_k', 't1|m1']);
  assert.deepStrictEqual(ambil('db_Kepemilikan_Material').baris.map((b) => b._k), ['PLN', 'k2']);
  assert.strictEqual(ambil('db_jenis_peralatan').baris[0]._k, 'Arrester');
});

test('tiket (Task 5c): nama pengguna ikut (nm) di tiket HP dan web supaya temuan admin mencatat nama, bukan hanya id', () => {
  const g = buatKonteks(PROPS);
  g.menuUntuk_ = () => [{ kode: 'OPS_INPUT_TEMUAN', aksi: 'UBAH' }];
  g.cfg_ = () => ({ ENV: 'staging' });
  const hp = bacaTiket(g.getTiketApi_({ role: 'ADMIN', userId: 'a1', nama: 'Admin Satu', username: 'admin1' }, {}, 'MOBILE').tiket);
  assert.strictEqual(hp.nm, 'Admin Satu');
  const tanpaNama = bacaTiket(g.getTiketApi_({ role: 'ADMIN', userId: 'a2', username: 'admin2' }, {}, 'MOBILE').tiket);
  assert.strictEqual(tanpaNama.nm, 'admin2', 'cadangan username');
  const web = bacaTiket(g.getTiketApi_({ role: 'ADMIN', userId: 'a1', nama: 'Admin Satu' }, {}, 'WEB').tiket);
  assert.strictEqual(web.nm, 'Admin Satu');
});

// ---------------------------------------------------------------------------------------------------------------------------
// Task 8: jembatan realisasi WO ROW / Yandal (penerima di Apps Script + pemicu ulang)
// ---------------------------------------------------------------------------------------------------------------------------

function reqJembatan(isi, o = {}) {
  const payload = typeof isi === 'string' ? isi : JSON.stringify(isi);
  const waktu = String(o.waktu ?? Math.floor(Date.now() / 1000));
  const tanda = o.tanda ?? crypto.createHmac('sha256', RHS).update(waktu + '.' + crypto.createHash('sha256').update(payload).digest('hex')).digest('hex');
  return { action: 'jembatanWo', waktu, tanda, payload };
}
const ISI_JEMBATAN = (modul) => ({ modul, kodeTemuan: 'PEG-1', sesi: { userId: 'u1', timId: 't1', timNama: 'ROW 1', nama: 'Petugas', username: 'Petugas', jenisTim: modul },
  temuan: { temuan_id: 'tm1', kode_temuan: 'PEG-1', lat: '' }, tls: [{ tl_id: 'a1', pekerjaan: 'X' }, { tl_id: 'a2', pekerjaan: 'Y' }] });

test('jembatanWoTerima_: tanda sah -> realisasi ROW / Yandal dipanggil dengan sesi + temuan + pekerjaan dari payload, hasil {tlId, kode}', () => {
  const g = buatKonteks(PROPS);
  const panggil = [];
  g.denganLock_ = (fn) => fn();
  g.catatRealisasiRowWo_ = (sesi, t, tls) => { panggil.push(['ROW', j(sesi), j(t), j(tls)]); return tls.map((x, i) => ({ tl: x, kode: 'EKS-' + (i + 1), id: x.tl_id })); };
  g.catatRealisasiYandalWo_ = (sesi, t, tls) => { panggil.push(['YANDAL', j(sesi), j(t), j(tls)]); return tls.map((x) => ({ tl: x, kode: 'P0-' + x.tl_id, id: x.tl_id })); };
  const r = j(g.jembatanWoTerima_(reqJembatan(ISI_JEMBATAN('ROW'))));
  assert.deepStrictEqual(r, { ok: true, data: { hasil: [{ tlId: 'a1', kode: 'EKS-1' }, { tlId: 'a2', kode: 'EKS-2' }] } });
  assert.deepStrictEqual(panggil[0].slice(0, 2), ['ROW', { userId: 'u1', timId: 't1', timNama: 'ROW 1', nama: 'Petugas', username: 'Petugas', jenisTim: 'ROW' }]);
  assert.deepStrictEqual([panggil[0][2].temuan_id, panggil[0][3].map((x) => x.tl_id)], ['tm1', ['a1', 'a2']]);
  assert.deepStrictEqual(j(g.jembatanWoTerima_(reqJembatan(ISI_JEMBATAN('YANDAL')))).data.hasil.map((x) => x.kode), ['P0-a1', 'P0-a2']);
  assert.strictEqual(panggil[1][0], 'YANDAL');
});

test('jembatanWoTerima_: tanda salah / payload diubah / kedaluwarsa / modul asing / rahasia belum diatur ditolak sebelum menyentuh data', () => {
  const g = buatKonteks(PROPS);
  let n = 0;
  g.denganLock_ = (fn) => fn();
  g.catatRealisasiRowWo_ = () => { n++; return []; };
  assert.strictEqual(kodeError(() => g.jembatanWoTerima_(reqJembatan(ISI_JEMBATAN('ROW'), { tanda: 'x'.repeat(64) }))), 'TANDA_TIDAK_VALID');
  const r = reqJembatan(ISI_JEMBATAN('ROW'));
  assert.strictEqual(kodeError(() => g.jembatanWoTerima_({ ...r, payload: r.payload.replace('PEG-1', 'PEG-2') })), 'TANDA_TIDAK_VALID');
  assert.strictEqual(kodeError(() => g.jembatanWoTerima_(reqJembatan(ISI_JEMBATAN('ROW'), { waktu: Math.floor(Date.now() / 1000) - 3600 }))), 'TANDA_KEDALUWARSA');
  assert.strictEqual(kodeError(() => g.jembatanWoTerima_(reqJembatan(ISI_JEMBATAN('HARTEK')))), 'DATA_TIDAK_VALID', 'Hartek tidak memakai jembatan');
  assert.strictEqual(kodeError(() => g.jembatanWoTerima_(reqJembatan('bukan json'))), 'DATA_TIDAK_VALID');
  assert.strictEqual(n, 0);
  const kosong = buatKonteks({ ...PROPS, MYSQL_API_URL: '', MYSQL_API_SECRET: '' });
  assert.strictEqual(kodeError(() => kosong.jembatanWoTerima_(reqJembatan(ISI_JEMBATAN('ROW')))), 'CONFIG_TIDAK_LENGKAP');
});

test('doPost: aksi jembatanWo lewat penerima bertanda (bukan sesi); galat dibungkus ok:false dengan kode; aksi lain tetap lewat router', () => {
  const g = buatKonteks(PROPS);
  g.denganLock_ = (fn) => fn();
  g.ContentService = { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ teks: s, setMimeType() { return this; } }) };
  g.catatRealisasiRowWo_ = (sesi, t, tls) => tls.map((x) => ({ tl: x, kode: 'EKS', id: x.tl_id }));
  const ok = JSON.parse(g.doPost({ postData: { contents: JSON.stringify(reqJembatan(ISI_JEMBATAN('ROW'))) } }).teks);
  assert.strictEqual(ok.ok, true);
  assert.strictEqual(ok.data.hasil.length, 2);
  const buruk = JSON.parse(g.doPost({ postData: { contents: JSON.stringify(reqJembatan(ISI_JEMBATAN('ROW'), { tanda: 'x'.repeat(64) })) } }).teks);
  assert.deepStrictEqual([buruk.ok, buruk.kode], [false, 'TANDA_TIDAK_VALID']);
  assert.strictEqual(JSON.parse(g.doPost({ postData: { contents: JSON.stringify({ action: 'ping' }) } }).teks).ok, true);
});

test('ADMIN_resetJembatan: pulihkan baris GAGAL lewat jembatan_reset lalu langsung kirim ulang', () => {
  const g = buatKonteks(PROPS);
  g.Session = { getActiveUser: () => ({ getEmail: () => PROPS.ADMIN_EMAIL }) };   // ADMIN_resetJembatan memanggil ADMIN_ulangiJembatan (cek pemilik sungguhan)
  g.pastikanPemilik_ = () => {};
  const aksi = [];
  g.kirimMysql_ = (konf, jalur, isi) => {
    aksi.push(isi.aksi);
    if (isi.aksi === 'jembatan_reset') return { direset: 3 };
    if (isi.aksi === 'jembatan_ambil') return { grup: [], sisa: 0 };
    return { terkirim: 0, gagal: 0, sisa: 0 };
  };
  assert.deepStrictEqual(j(g.ADMIN_resetJembatan()), { direset: 3, kirim: { diproses: 0, terkirim: 0, gagal: 0, sisa: 0, putaran: 1 } });
  assert.deepStrictEqual(aksi, ['jembatan_reset', 'jembatan_ambil'], 'pulihkan dulu, lalu antrean ditarik');
  const tanpa = buatKonteks({ ...PROPS, MYSQL_API_URL: '', MYSQL_API_SECRET: '' });
  tanpa.Session = { getActiveUser: () => ({ getEmail: () => PROPS.ADMIN_EMAIL }) };
  tanpa.kirimMysql_ = () => { throw new Error('tidak boleh'); };
  assert.strictEqual(tanpa.ADMIN_resetJembatan(), null);
});

test('ADMIN_ulangiJembatan + pemicu 10 menit: jalur TARIK (jembatan_ambil -> tulis sendiri -> jembatan_selesai); tanpa API PHP = dilewati', () => {
  const g = buatKonteks(PROPS);
  const keluar = [];
  g.pastikanPemilik_ = () => {};
  let dipanggil = 0;
  g.kirimMysql_ = (konf, jalur, isi) => {
    keluar.push([jalur, isi]);
    if (isi.aksi === 'jembatan_ambil') { dipanggil++; return dipanggil === 1 ? { grup: [{ temuan_id: 't1', modul: 'ROW', payload: { modul: 'ROW', sesi: {}, temuan: { temuan_id: 't1' }, tls: [{ tl_id: 'a' }, { tl_id: 'b' }] } }], sisa: 0 } : { grup: [], sisa: 0 }; }
    return { terkirim: 2, gagal: 0, sisa: 0 };
  };
  g.terapkanRealisasiWo_ = (p) => ({ hasil: [{ tlId: 'a', kode: 'EKS-1' }, { tlId: 'b', kode: 'EKS-2' }] });
  assert.deepStrictEqual(j(g.ulangiJembatanInspeksi_()), { diproses: 2, terkirim: 2, gagal: 0, sisa: 0 });
  assert.deepStrictEqual(keluar.map((k) => k[1].aksi), ['jembatan_ambil', 'jembatan_selesai'], 'tarik lalu lapor hasil');
  assert.deepStrictEqual(j(keluar[1][1]), { aksi: 'jembatan_selesai', grup: 't1', hasil: [{ tlId: 'a', kode: 'EKS-1' }, { tlId: 'b', kode: 'EKS-2' }], galat: '' });
  // SERVER_SIBUK: dicoba ulang, lalu dilaporkan gagal bila tetap sibuk
  let n = 0;
  g.kirimMysql_ = (konf, jalur, isi) => (isi.aksi === 'jembatan_ambil'
    ? (++n === 1 ? { grup: [{ temuan_id: 't2', modul: 'ROW', payload: { tls: [{ tl_id: 'c' }] } }], sisa: 0 } : { grup: [], sisa: 0 })
    : { terkirim: 0, gagal: 1, sisa: 0 });
  g.terapkanRealisasiWo_ = () => { throw { kode: 'SERVER_SIBUK' }; };
  g.Utilities.sleep = () => {};
  const sibuk = j(g.ulangiJembatanInspeksi_());
  assert.deepStrictEqual([sibuk.gagal, sibuk.terkirim], [1, 0], 'sibuk = dilaporkan gagal, percobaan dicatat PHP');
  const tanpa = buatKonteks({ ...PROPS, MYSQL_API_URL: '', MYSQL_API_SECRET: '' });
  tanpa.kirimMysql_ = () => { throw new Error('tidak boleh'); };
  assert.strictEqual(tanpa.ulangiJembatanInspeksi_(), null);
});

// ---------------------------------------------------------------------------------------------------------------------------
// Task 9: pembaca terpusat bacaInspeksi_ (Hostinger berhalaman, jatuh ke Sheet salinan) + pengalihan pembaca modul lain
// ---------------------------------------------------------------------------------------------------------------------------

const PROPS_BACA = { ...PROPS, INSPEKSI_API_URL: 'https://contoh.id/sisi-api-staging', HARTEK_SHEET_ID: 'h', INSJAR_SHEET_ID: 'j', INSDU_SHEET_ID: 'd', TEMUAN_SHEET_ID: 't', INSPEKSI_TARIK_TERAKHIR: JSON.stringify({ waktu: '2026-11-25T03:00:00.000Z', selesai: true }) };
const barisX = (n, o = {}) => Array.from({ length: n }, (_, i) => ({ nomor: i + 1, header_id: 'h' + i, status: 'AKTIF', tanggal: '2026-11-20', ...o }));

/** Server palsu: halaman 500 baris, kursor = indeks berikut. */
function pasangServer(g, semua, opsi = {}) {
  const panggilan = [];
  g.kirimMysql_ = (konf, jalur, isi) => {
    panggilan.push([jalur, j(isi)]);
    if (opsi.gagal) throw Object.assign(new Error('x'), { kode: 'MYSQL_GAGAL' });
    const dari = isi.kursor ? Number(isi.kursor) : 0, batas = isi.batas;
    const baris = semua.slice(dari, dari + batas);
    return { baris, kursor: dari + batas < semua.length ? String(dari + batas) : null };
  };
  return panggilan;
}

test('bacaInspeksi_: Hostinger berhalaman 500 baris, hasil {baris, sumber, per}; _baris diisi seperti baca tab; tanpa catatan salinan', () => {
  const g = buatKonteks(PROPS_BACA);
  const panggil = pasangServer(g, barisX(1200));
  const r = g.bacaInspeksi_('ins_hartek_header');
  assert.deepStrictEqual([r.baris.length, r.sumber, panggil.length], [1200, 'hostinger', 3]);
  assert.deepStrictEqual(j(panggil.map((p) => [p[0], p[1].jenis, p[1].tabel, p[1].batas, p[1].kursor || null])),
    [['/ekspor_inspeksi.php', 'tabel', 'ins_hartek_header', 500, null], ['/ekspor_inspeksi.php', 'tabel', 'ins_hartek_header', 500, '500'], ['/ekspor_inspeksi.php', 'tabel', 'ins_hartek_header', 500, '1000']]);
  assert.deepStrictEqual([r.baris[0].header_id, r.baris[0]._baris, r.baris[1199]._baris], ['h0', 2, 1201]);
  assert.match(r.per, /^\d{4}-\d{2}-\d{2}T/);
  assert.strictEqual(g.catatanDataInspeksi_(), '');
});

test('bacaInspeksi_: fixture 5000 baris = 10 panggilan (di bawah kuota UrlFetch); filter + kolom diterapkan sesudah baca', () => {
  const g = buatKonteks(PROPS_BACA);
  const semua = barisX(5000).map((x, i) => ({ ...x, tim_id: i % 2 ? 'a' : 'b', ekstra: 'x' }));
  const panggil = pasangServer(g, semua);
  assert.strictEqual(g.bacaInspeksi_('ins_hartek_header').baris.length, 5000);
  assert.strictEqual(panggil.length, 10);
  const f = g.bacaInspeksi_('ins_hartek_header', { filter: { tim_id: 'a' }, kolom: ['header_id', 'tim_id'] });
  assert.strictEqual(f.baris.length, 2500);
  assert.deepStrictEqual(j(f.baris[0]), { header_id: 'h1', tim_id: 'a', _baris: 3 });
});

test('bacaInspeksi_: Hostinger mati = baca tab Sheet salinan, sumber salinan, per = tarikan terakhir, catatan "data per ..."', () => {
  const g = buatKonteks(PROPS_BACA);
  pasangServer(g, [], { gagal: true });
  g.tabel_ = (sid, nama) => { assert.deepStrictEqual([sid, nama], ['HARTEK_SHEET_ID', 'db_Hartek_Header']); return { rows: [{ header_id: 'x1', _baris: 2 }] }; };
  const r = g.bacaInspeksi_('ins_hartek_header');
  assert.deepStrictEqual([r.baris.length, r.sumber, r.per], [1, 'salinan', '2026-11-25T03:00:00.000Z']);
  assert.match(g.catatanDataInspeksi_(), /2026-11-25T03:00:00\.000Z/);
});

test('bacaInspeksi_: INSPEKSI_API_URL kosong = jalur lama (pembaca tab asli, tanpa panggilan ke server, tanpa catatan)', () => {
  const g = buatKonteks({ ...PROPS_BACA, INSPEKSI_API_URL: '' });
  const panggil = pasangServer(g, barisX(3));
  g.tabelHartek_ = (nama) => ({ rows: [{ header_id: 'lama', _baris: 2, nama }] });
  const r = g.barisInspeksi_('db_Hartek_Header');
  assert.deepStrictEqual([j(r), panggil.length, g.catatanDataInspeksi_()], [[{ header_id: 'lama', _baris: 2, nama: 'db_Hartek_Header' }], 0, '']);
  assert.strictEqual(g.bacaInspeksi_('ins_hartek_header').sumber, 'salinan');
});

test('barisInspeksi_: nama tab Sheet -> tabel server; tab tak dikenal = DATA_TIDAK_VALID', () => {
  const g = buatKonteks(PROPS_BACA);
  const panggil = pasangServer(g, barisX(2));
  assert.strictEqual(g.barisInspeksi_('db_temuan_tindak_lanjut').length, 2);
  assert.strictEqual(panggil[0][1].tabel, 'ins_tindak_lanjut');
  assert.strictEqual(kodeError(() => g.barisInspeksi_('tab_asing')), 'DATA_TIDAK_VALID');
});

test('pembaca modul lain memakai bacaInspeksi_: keluaran sama dengan jalur tab (Workplan Hartek, riwayat ukur gardu, kalender WO tim)', () => {
  const hdr = [{ header_id: 'h1', status: 'AKTIF', tanggal: '2026-11-20', tim_id: 't1' }];
  const pk = [{ pekerjaan_id: 'p1', header_id: 'h1', tanggal: '2026-11-20', penyulang: 'P1', section: 'S1', pekerjaan: 'Ganti', satuan_pekerjaan: 'bh', jumlah_pekerjaan: 2 }];
  const ukur = [{ pengukuran_id: 'u1', kode_pengukuran: 'K1', gardu_id: 'g1', no_gardu: 'TB1', tanggal: '2026-11-19', lwbp_beban_r: 10, lwbp_beban_s: 11, lwbp_beban_t: 12, lwbp_tegangan_rn: 220 }];
  const tem = [{ temuan_id: 'tm1', kode_temuan: 'PEG-1', tim_tindak_lanjut_id: 't1', penyulang: 'P1', section: 'S1', jenis_temuan: 'Pohon', waktu_diteruskan: '2026-11-10T01:00:00.000Z', status_wo: 'DIKERJAKAN' }];
  const data = { ins_hartek_header: hdr, ins_hartek_pekerjaan: pk, ins_du_pengukuran: ukur, ins_temuan: tem };
  const lama = (g) => {
    g.tabelHartek_ = (n) => ({ rows: n === 'db_Hartek_Header' ? hdr : pk });
    g.tabelInsDu_ = () => ({ rows: ukur });
    g.tabelInsJar_ = () => ({ rows: tem });
  };
  const hasil = (g) => j({ wp: g.sumberWorkplan_('HARKONS', '2026-11-01', '2026-11-30'), ukur: g.ukurInsDuRg_('g1', 'TB1'), kal: g.woKalender_({ jenisTim: 'HARTEK', timId: 't1' }, '2026-11') });
  const a = buatKonteks({ ...PROPS_BACA, INSPEKSI_API_URL: '' });
  lama(a);
  const b = buatKonteks(PROPS_BACA);
  b.kirimMysql_ = (konf, jalur, isi) => ({ baris: (data[isi.tabel] || []).map((x, i) => ({ ...x, nomor: i + 1 })), kursor: null });
  b.tabelHartek_ = b.tabelInsDu_ = b.tabelInsJar_ = () => { throw new Error('jalur tab tidak boleh dipakai'); };
  const x = hasil(a), y = hasil(b);
  assert.ok(x.wp.length === 1 && x.ukur.length === 1 && x.kal.length === 1, 'fixture menghasilkan baris');
  assert.deepStrictEqual(y, x);
});

test('laporan memberi catatan bila data dari salinan: Workplan Hartek / Gaspol / Laporan UP3 membawa catatanData', () => {
  const g = buatKonteks(PROPS_BACA);
  pasangServer(g, [], { gagal: true });
  g.tabel_ = () => ({ rows: [] });
  g.sumberWorkplan_ = g.sumberWorkplan_;
  g.bacaInspeksi_('ins_hartek_header');
  const catatan = g.catatanDataInspeksi_();
  assert.match(catatan, /salinan|per /i);
  assert.strictEqual(g.sertakanCatatanInspeksi_({ a: 1 }).catatanData, catatan);
  assert.deepStrictEqual(j(buatKonteks(PROPS_BACA).sertakanCatatanInspeksi_({ a: 1 })), { a: 1 });
});

test('tiket web (Task 10): inspeksi = INSPEKSI_API_URL terisi; menu Koreksi Data ikut tiket admin', () => {
  const menu = [{ kode: 'OPS_KOREKSI_DATA', aksi: 'UBAH' }];
  const g = buatKonteks({ ...PROPS, INSPEKSI_API_URL: 'https://contoh.id/sisi-api-staging' });
  g.menuUntuk_ = () => menu;
  const r = g.getTiketApi_({ role: 'ADMIN', userId: 'a1', nama: 'Admin' }, {}, 'WEB');
  assert.strictEqual(r.inspeksi, true);
  const isi = bacaTiket(r.tiket);
  assert.deepStrictEqual([Array.from(isi.m), Array.from(isi.t), isi.role], [['OPS_KOREKSI_DATA'], ['OPS_KOREKSI_DATA'], 'ADMIN']);
  const h = buatKonteks(PROPS);
  h.menuUntuk_ = () => menu;
  assert.strictEqual(h.getTiketApi_({ role: 'ADMIN', userId: 'a1', nama: 'Admin' }, {}, 'WEB').inspeksi, false);
});

// ---------------------------------------------------------------------------------------------------------------------------
// Task 12: pembekuan tulis per modul, jalur mundur, hook master
// ---------------------------------------------------------------------------------------------------------------------------

const BEKU_PROPS = (beku, url = 'https://contoh.id/sisi-api-staging') => ({ ...PROPS, INSPEKSI_API_URL: url, INSPEKSI_TULIS_BEKU: beku });

test('cekBekuInspeksi_: tulis modul beku = PINDAH_HOSTINGER, baca dan modul lain tetap jalan; menu menentukan modul (hartek / insjar / insdu / wo)', () => {
  const g = buatKonteks(BEKU_PROPS('hartek, wo'));
  const tulis = (menu) => ({ menu, tulis: true });
  assert.strictEqual(kodeError(() => g.cekBekuInspeksi_(tulis('OPS_HARTEK_INPUT'))), 'PINDAH_HOSTINGER');
  for (const m of ['OPS_WO_TIM', 'OPS_PENERUSAN_WO', 'OPS_PINDAH_TIM_TO', 'OPS_WO_GANDA']) assert.strictEqual(kodeError(() => g.cekBekuInspeksi_(tulis(m))), 'PINDAH_HOSTINGER', m);
  for (const m of ['OPS_INSJAR_INPUT', 'OPS_INPUT_TEMUAN', 'OPS_INSDU_INPUT', 'OPS_ABSENSI']) assert.strictEqual(kodeError(() => g.cekBekuInspeksi_(tulis(m))), null, m + ' tidak beku');
  assert.strictEqual(kodeError(() => g.cekBekuInspeksi_({ menu: 'OPS_HARTEK_INPUT' })), null, 'baca (bukan tulis) tetap jalan');
  assert.strictEqual(kodeError(() => g.cekBekuInspeksi_(null)), null);
  const semua = buatKonteks(BEKU_PROPS('hartek,insjar,insdu,wo'));
  for (const m of ['OPS_INSJAR_INPUT', 'OPS_INPUT_TEMUAN', 'OPS_INSDU_INPUT']) assert.strictEqual(kodeError(() => semua.cekBekuInspeksi_(tulis(m))), 'PINDAH_HOSTINGER', m);
});

test('cekBekuInspeksi_: INSPEKSI_API_URL kosong = jalur lama (jalur mundur): pembekuan tidak berlaku walau daftar masih terisi; daftar kosong = tidak ada yang beku', () => {
  const mundur = buatKonteks(BEKU_PROPS('hartek,insjar,insdu,wo', ''));
  assert.strictEqual(kodeError(() => mundur.cekBekuInspeksi_({ menu: 'OPS_HARTEK_INPUT', tulis: true })), null);
  const kosong = buatKonteks(BEKU_PROPS(''));
  assert.strictEqual(kodeError(() => kosong.cekBekuInspeksi_({ menu: 'OPS_HARTEK_INPUT', tulis: true })), null);
});

test('proses_: setiap endpoint tulis modul inspeksi di router ditolak PINDAH_HOSTINGER saat modulnya beku (sebelum sesi / data disentuh), endpoint baca tetap dikenali', () => {
  const g = buatKonteks(BEKU_PROPS('hartek,insjar,insdu,wo'));
  const daftar = g.endpoints_();
  const MENU = ['OPS_HARTEK_INPUT', 'OPS_INSJAR_INPUT', 'OPS_INPUT_TEMUAN', 'OPS_INSDU_INPUT', 'OPS_WO_TIM', 'OPS_PENERUSAN_WO', 'OPS_PINDAH_TIM_TO', 'OPS_WO_GANDA'];
  const C4A = ['buatLaporanC4A', 'tutupLaporanC4A', 'ubahTemuanInspeksi'];   // laporan C4A tetap di Apps Script
  const tulis = Object.keys(daftar).filter((n) => daftar[n].tulis && MENU.includes(daftar[n].menu) && !C4A.includes(n));
  assert.ok(tulis.length >= 40, 'jumlah endpoint tulis inspeksi: ' + tulis.length);
  tulis.forEach((n) => assert.strictEqual(kodeError(() => g.proses_({ action: n, token: 'x', data: {} }, 'MOBILE')), 'PINDAH_HOSTINGER', n));
});

test('dorongMasterInspeksi_: tab master dikirim ke ins_salinan_master seketika (kunci id / _k), tab lain dan API belum diatur = tidak apa-apa, galat tidak keluar', () => {
  const g = buatKonteks(BEKU_PROPS(''));
  const kirim = [];
  g.kirimMysql_ = (konf, jalur, isi) => { kirim.push([jalur, j(isi)]); return { ditulis: isi.baris.length, ditolak: [] }; };
  g.tabel_ = (sid, nama) => ({ rows: nama === 'db_Material_Tim' ? [{ tim_id: 't1', material_id: 'm1', aktif: true, _baris: 2 }] : [{ tim_id: 't1', nama: 'Hartek 1', jenis: 'HARTEK', aktif: true, _baris: 2 }, { tim_id: 't2', nama: 'ROW', _baris: 3 }] });
  g.dorongMasterInspeksi_('db_Tim');
  assert.deepStrictEqual(kirim[0][0], '/impor_inspeksi.php');
  assert.deepStrictEqual([kirim[0][1].tabel, kirim[0][1].kunci, kirim[0][1].baris.map((b) => b.tim_id)], ['master:db_Tim', 'tim_id', ['t1', 't2']]);
  g.dorongMasterInspeksi_('db_Material_Tim');
  assert.deepStrictEqual([kirim[1][1].tabel, kirim[1][1].kunci, kirim[1][1].baris[0]._k], ['master:db_Material_Tim', '_k', 't1|m1']);
  g.dorongMasterInspeksi_('db_Lain');
  assert.strictEqual(kirim.length, 2, 'bukan master inspeksi');
  g.kirimMysql_ = () => { throw new Error('putus'); };
  g.dorongMasterInspeksi_('db_Tim');   // tidak melempar
  const tanpa = buatKonteks(BEKU_PROPS('', ''));
  tanpa.kirimMysql_ = () => { throw new Error('tidak boleh'); };
  tanpa.dorongMasterInspeksi_('db_Tim');
});

test('dorongMasterInspeksi_ dipanggil saat tab master diubah lewat helper tulis (catatTulisTabel_), tab inspeksi biasa tidak', () => {
  const g = buatKonteks(BEKU_PROPS(''));
  const panggil = [];
  g.dorongMasterInspeksi_ = (tab) => panggil.push(tab);
  g.catatTulisTabel_({ nama: 'db_Tim', revProp: 'X' });
  g.catatTulisTabel_({ nama: 'db_Jenis_Temuan' });
  g.catatTulisTabel_({ nama: 'db_Hartek_Header', revProp: 'Y' });
  g.catatTulisTabel_(null);
  assert.deepStrictEqual(panggil, ['db_Tim', 'db_Jenis_Temuan']);
});

test('dorongSemuaMasterInspeksi_ (pemicu 10 menit, penyusul gagal dorong): hanya master yang isinya berubah sejak dorongan terakhir', () => {
  const g = buatKonteks(BEKU_PROPS(''));
  const kirim = [];
  let isi = [{ tim_id: 't1', nama: 'A', _baris: 2 }];
  g.kirimMysql_ = (konf, jalur, x) => { kirim.push(x.tabel); return { ditulis: x.baris.length, ditolak: [] }; };
  g.tabel_ = (sid, nama) => ({ rows: nama === 'db_Tim' ? isi : [] });
  g.dorongSemuaMasterInspeksi_();
  const pertama = kirim.filter((x) => x === 'master:db_Tim').length;
  assert.strictEqual(pertama, 1);
  kirim.length = 0;
  g.dorongSemuaMasterInspeksi_();
  assert.deepStrictEqual(kirim, [], 'tidak berubah = tidak dikirim');
  isi = [{ tim_id: 't1', nama: 'B', _baris: 2 }];
  g.dorongSemuaMasterInspeksi_();
  assert.deepStrictEqual(kirim, ['master:db_Tim']);
});

test('ADMIN_mundurInspeksi: tarik penuh (paksa) dulu; siap = selesai, belum selesai = ulangi; tidak mengubah Script Property sendiri', () => {
  const g = buatKonteks(BEKU_PROPS('hartek'));
  g.pastikanPemilik_ = () => {};
  const opsi = [];
  g.tarikInspeksi_ = (o) => { opsi.push(o); return { selesai: opsi.length > 1, berhenti: 'ins_temuan', tabel: {} }; };
  assert.strictEqual(g.ADMIN_mundurInspeksi().siap, false);
  assert.strictEqual(g.ADMIN_mundurInspeksi().siap, true);
  assert.deepStrictEqual(j(opsi), [{ paksa: true }, { paksa: true }]);
  const p = g.PropertiesService.getScriptProperties();
  assert.deepStrictEqual([p.getProperty('INSPEKSI_API_URL'), p.getProperty('INSPEKSI_TULIS_BEKU')], ['https://contoh.id/sisi-api-staging', 'hartek']);
});

test('HP: kAksiInspeksi (mobile/lib/features/inspeksi/inspeksi_api.dart) = semua aksi registri PHP Hartek / Temuan / Tiang / Inspeksi Gardu / WO (tanpa Koreksi / ekspor foto, khusus web)', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const php = ['hartek', 'temuan', 'tiang', 'insdu', 'wo'].flatMap((f) => {
    const s = fs.readFileSync(path.join(__dirname, '..', 'hosting', 'sisi-api', `inspeksi_${f}.php`), 'utf8');
    return [...s.slice(s.lastIndexOf('return [')).matchAll(/^\s+'(\w+)' => \['menu'/gm)].map((m) => m[1]);
  });
  const dart = fs.readFileSync(path.join(__dirname, '..', 'mobile', 'lib', 'features', 'inspeksi', 'inspeksi_api.dart'), 'utf8');
  const blok = dart.slice(dart.indexOf('const Set<String> kAksiInspeksi'), dart.indexOf('};', dart.indexOf('const Set<String> kAksiInspeksi')));
  const hp = [...blok.matchAll(/'(\w+)'/g)].map((m) => m[1]).filter((x) => x !== 'kAksiInspeksi');
  // 9 Des 2026: cek/isi FK temuan PEG hanya dipakai website (admin) — HP tidak memanggilnya
  const webSaja = ['cekFkTemuanPeg', 'isiFkTemuanPeg'];
  assert.deepStrictEqual([...new Set(hp)].sort(), [...new Set(php.filter((a) => !webSaja.includes(a)))].sort());
  assert.strictEqual(hp.length, new Set(hp).size, 'tanpa duplikat');
});

// ---------------------------------------------------------------------------------------------------------------------------
// Penulisan balik Inspeksi Gardu ke db_Gardu lewat jembatan (penerima di Apps Script)
// ---------------------------------------------------------------------------------------------------------------------------

const SESI_GARDU = { userId: 'u1', timId: 't1', timNama: 'Gardu 1', nama: 'Petugas', username: 'Petugas', jenisTim: 'INSPEKSI_GARDU' };

test('jembatanWoTerima_ GARDU_UKUR: terapkanUkurInsDu_ dipanggil dengan baris pengukuran + periode + sesi; hasil YA / TIDAK; sheet lama menyusul', () => {
  const g = buatKonteks(PROPS);
  const panggil = [];
  let jadwal = 0;
  g.denganLock_ = (fn) => fn();
  g.jadwalSheetLamaInsDu_ = () => { jadwal++; };
  g.terapkanUkurInsDu_ = (p, periode, sesi, iso) => { panggil.push([j(p), periode, j(sesi), typeof iso]); return panggil.length === 1 ? 'YA' : 'TIDAK'; };
  const isi = (periode) => ({ modul: 'GARDU_UKUR', periode, sesi: SESI_GARDU, pengukuran: { pengukuran_id: 'pk1', gardu_id: 'g1', lwbp_beban_r: 100 } });
  assert.deepStrictEqual(j(g.jembatanWoTerima_(reqJembatan(isi('LWBP')))), { ok: true, data: { hasil: [{ tlId: 'pk1', kode: 'YA' }] } });
  assert.deepStrictEqual(panggil[0].slice(0, 2), [{ pengukuran_id: 'pk1', gardu_id: 'g1', lwbp_beban_r: 100 }, 'LWBP']);
  assert.deepStrictEqual([panggil[0][2].userId, panggil[0][2].nama, panggil[0][3]], ['u1', 'Petugas', 'string']);
  assert.strictEqual(g.jembatanWoTerima_(reqJembatan(isi('WBP'))).data.hasil[0].kode, 'TIDAK');
  assert.strictEqual(jadwal, 2);
  assert.strictEqual(kodeError(() => g.jembatanWoTerima_(reqJembatan({ ...isi('XXX') }))), 'DATA_TIDAK_VALID');
  assert.strictEqual(kodeError(() => g.jembatanWoTerima_(reqJembatan({ modul: 'GARDU_UKUR', periode: 'LWBP', sesi: SESI_GARDU, pengukuran: {} }))), 'DATA_TIDAK_VALID');
});

test('jembatanWoTerima_ GARDU_TRAFO: perbaruiTrafoMasterInsDu_(gardu, kapasitas, merk, sesi); kosong = tidak diubah; hasil YA bila master berubah', () => {
  const g = buatKonteks(PROPS);
  const panggil = [];
  g.denganLock_ = (fn) => fn();
  g.jadwalSheetLamaInsDu_ = () => {};
  g.perbaruiTrafoMasterInsDu_ = (id, kap, merk, sesi) => { panggil.push([id, kap, merk, sesi.userId]); return id === 'g1'; };
  const isi = (o) => ({ modul: 'GARDU_TRAFO', sesi: SESI_GARDU, garduId: 'g1', kapasitasKva: 160, merkTrafo: 'Baru', ...o });
  assert.deepStrictEqual(j(g.jembatanWoTerima_(reqJembatan(isi({})))), { ok: true, data: { hasil: [{ tlId: 'g1', kode: 'YA' }] } });
  g.jembatanWoTerima_(reqJembatan(isi({ kapasitasKva: null })));
  g.jembatanWoTerima_(reqJembatan(isi({ merkTrafo: null })));
  assert.deepStrictEqual(panggil, [['g1', 160, 'Baru', 'u1'], ['g1', undefined, 'Baru', 'u1'], ['g1', 160, undefined, 'u1']]);
  assert.strictEqual(g.jembatanWoTerima_(reqJembatan(isi({ garduId: 'g9' }))).data.hasil[0].kode, 'TIDAK');
  assert.strictEqual(kodeError(() => g.jembatanWoTerima_(reqJembatan(isi({ garduId: '' })))), 'DATA_TIDAK_VALID');
});

// ---------------------------------------------------------------------------------------------------------------------------
// Temuan Laporan C4A saat inspeksi di Hostinger: laporan tetap di Sheet (Apps Script), temuan disimpan lewat internal_inspeksi.php
// ---------------------------------------------------------------------------------------------------------------------------

const LAPORAN_C4A = { c4a_id: 'a1b2c3d4', user_id: 'adm-1', tanggal: '2026-11-25', penyulang: 'P1', section: 'S-a', section_id: 's2', _baris: 5, jumlah_temuan: 0, status: 'TERBUKA' };
const SESI_ADM = { role: 'ADMIN', userId: 'adm-1', nama: 'Admin Satu', username: 'adm1', timId: 'tim-adm' };

function duniaC4a(props = {}) {
  const g = buatKonteks({ ...PROPS, INSPEKSI_API_URL: 'https://contoh.id/sisi-api-staging', ...props });
  const dicatat = { kirim: [], sel: [], audit: [], sinkron: 0 };
  g.denganLock_ = (fn) => fn();
  g.wajibAdminTemuan_ = () => {};
  g.tabelLaporanC4A_ = () => ({ rows: [{ ...LAPORAN_C4A }], header: ['c4a_id', 'jumlah_temuan'], sheet: { getRange: (b, k) => ({ setValue: (v) => dicatat.sel.push([b, k, v]) }) } });
  g.auditLog_ = (...a) => dicatat.audit.push(a.slice(1, 4));
  g.jadwalkanSinkronUiw_ = () => { dicatat.sinkron++; };
  g.headerTabel_ = () => ({});
  g.kirimMysql_ = (konf, jalur, isi) => { dicatat.kirim.push([jalur, j(isi)]); return { temuanId: isi.idBaris, kodeTemuan: 'PEG-TBL251125001-PNY.001-TJR.001', tanggal: isi.tanggal, c4aId: isi.c4aId, uniqueid: isi.uniqueid, jumlahTemuan: 2 }; };
  return { g, dicatat };
}

test('simpanTemuanC4A_ (inspeksi aktif): laporan dibaca dari Sheet, temuan dikirim ke PHP dengan tanggal / penyulang / section laporan, jumlah_temuan laporan diperbarui, audit + sinkron UIW', () => {
  const { g, dicatat } = duniaC4a();
  const ID = '8c1f6c1e-0a55-4f0e-9b69-3a2a3d2f1e11';
  const d = { c4aId: 'a1b2c3d4', uniqueid: '11223344', idBaris: ID, jenisTemuanId: 'jt1', tierInspeksi: 'Tier 1', deskripsi: 'miring', nomorTiang: 'tb1', koordinat: { teks: '-2.9, 106.5', lat: -2.9, lng: 106.5 }, ketTindakLanjut: 'P0' };
  const r = j(g.simpanTemuanC4A_(SESI_ADM, d));
  assert.deepStrictEqual([r.temuanId, r.kodeTemuan, r.jumlahTemuan, r.c4aId, r.uniqueid], [ID, 'PEG-TBL251125001-PNY.001-TJR.001', 2, 'a1b2c3d4', '11223344']);
  const [jalur, isi] = dicatat.kirim[0];
  assert.strictEqual(jalur, '/internal_inspeksi.php');
  assert.deepStrictEqual(isi, { aksi: 'simpan_temuan_c4a', idBaris: ID, c4aId: 'a1b2c3d4', uniqueid: '11223344', tanggal: '2026-11-25', penyulang: 'P1', section: 'S-a', sectionId: 's2', tierInspeksi: 'Tier 1',
    jenisTemuanId: 'jt1', nomorTiang: 'tb1', deskripsi: 'miring', koordinat: '-2.9, 106.5', ketTindakLanjut: 'P0', timId: 'tim-adm', userId: 'adm-1', nama: 'Admin Satu' });
  assert.deepStrictEqual(dicatat.sel, [[5, 2, 2]], 'jumlah_temuan laporan = jawaban server (baris 5, kolom kedua)');
  assert.strictEqual(dicatat.sinkron, 1);
  assert.strictEqual(dicatat.audit.length, 1);
});

test('simpanTemuanC4A_ (inspeksi aktif): kiriman ulang (duplikat) tidak menulis laporan lagi; laporan bukan milik akun ditolak sebelum menyentuh server; galat domain PHP dipertahankan kodenya', () => {
  const { g, dicatat } = duniaC4a();
  const d = { c4aId: 'a1b2c3d4', uniqueid: '11223344', jenisTemuanId: 'jt1' };
  g.kirimMysql_ = () => ({ temuanId: 'x', kodeTemuan: 'K', duplikat: true });
  const r = j(g.simpanTemuanC4A_(SESI_ADM, d));
  assert.deepStrictEqual([r.duplikat, dicatat.sel.length, dicatat.sinkron], [true, 0, 0]);
  assert.strictEqual(kodeError(() => g.simpanTemuanC4A_({ ...SESI_ADM, userId: 'adm-9' }, d)), 'BUKAN_MILIK_ANDA');
  assert.strictEqual(kodeError(() => g.simpanTemuanC4A_(SESI_ADM, { ...d, c4aId: 'ffffffff' })), 'C4A_TIDAK_DITEMUKAN');
  assert.strictEqual(kodeError(() => g.simpanTemuanC4A_(SESI_ADM, { ...d, penyulang: 'P9' })), 'FIELD_TIDAK_DIKENAL');
  g.kirimMysql_ = () => { throw Object.assign(new Error('x'), { kode: 'MYSQL_GAGAL', detail: '409 UNIQUEID_BENTROK' }); };
  assert.strictEqual(kodeError(() => g.simpanTemuanC4A_(SESI_ADM, d)), 'UNIQUEID_BENTROK');
  g.kirimMysql_ = () => { throw Object.assign(new Error('x'), { kode: 'MYSQL_GAGAL', detail: '401 TANDA_TIDAK_VALID' }); };
  assert.strictEqual(kodeError(() => g.simpanTemuanC4A_(SESI_ADM, d)), 'MYSQL_GAGAL', 'galat sistem tetap MYSQL_GAGAL (HP mencoba lagi)');
});

test('ubahTemuanInspeksi_ (inspeksi aktif): isian dikirim ke PHP (aturan pembuat / SUPER / WO ada di sana), audit + sinkron UIW; galat domain PHP dipertahankan', () => {
  const { g, dicatat } = duniaC4a();
  const temuan = { temuanId: 't1', deskripsi: 'baru' };
  g.kirimMysql_ = (konf, jalur, isi) => { dicatat.kirim.push([jalur, j(isi)]); return { temuanId: 't1', kodeTemuan: 'K1', revision: 3, temuan }; };
  const d = { temuanId: '8c1f6c1e-0a55-4f0e-9b69-3a2a3d2f1e11', revision: 2, jenisTemuanId: 'jt1', deskripsi: 'baru', koordinat: '-2.9, 106.5', ketTindakLanjut: 'Perlu Padam' };
  const r = j(g.ubahTemuanInspeksi_(SESI_ADM, d));
  assert.deepStrictEqual([r.temuanId, r.kodeTemuan, r.revision, r.temuan], ['t1', 'K1', 3, temuan]);
  assert.deepStrictEqual(dicatat.kirim[0][1], { aksi: 'ubah_temuan_c4a', temuanId: d.temuanId, revision: 2, userId: 'adm-1', role: 'ADMIN', jenisTemuanId: 'jt1', deskripsi: 'baru', koordinat: '-2.900000, 106.500000', ketTindakLanjut: 'Perlu Padam' });
  assert.deepStrictEqual([dicatat.sinkron, dicatat.audit.length], [1, 1]);
  g.kirimMysql_ = () => { throw Object.assign(new Error('x'), { kode: 'MYSQL_GAGAL', detail: '403 BUKAN_MILIK_ANDA' }); };
  assert.strictEqual(kodeError(() => g.ubahTemuanInspeksi_(SESI_ADM, d)), 'BUKAN_MILIK_ANDA');
});

test('cekBekuInspeksi_: aksi Laporan C4A (buat / tutup), ubah temuan C4A, dan simpan temuan ber-c4aId tetap jalan di Apps Script walau modul insjar beku; simpan temuan biasa tetap beku', () => {
  const g = buatKonteks(BEKU_PROPS('hartek,insjar,insdu,wo'));
  const ep = { menu: 'OPS_INPUT_TEMUAN', tulis: true };
  for (const n of ['buatLaporanC4A', 'tutupLaporanC4A', 'ubahTemuanInspeksi']) assert.strictEqual(kodeError(() => g.cekBekuInspeksi_(ep, n, {})), null, n);
  assert.strictEqual(kodeError(() => g.cekBekuInspeksi_(ep, 'simpanTemuanInspeksi', { c4aId: 'a1b2c3d4' })), null);
  assert.strictEqual(kodeError(() => g.cekBekuInspeksi_(ep, 'simpanTemuanInspeksi', {})), 'PINDAH_HOSTINGER');
  assert.strictEqual(kodeError(() => g.cekBekuInspeksi_(ep, 'uploadFotoTemuanInspeksi', { c4aId: 'a1b2c3d4' })), 'PINDAH_HOSTINGER', 'foto lewat PHP, bukan Apps Script');
  assert.strictEqual(kodeError(() => g.cekBekuInspeksi_(ep)), 'PINDAH_HOSTINGER', 'tanpa nama aksi: perilaku lama');
});

test('pembaca di luar modul 07 tidak lagi membaca tab inspeksi langsung (tabelHartek_ / tabelInsJar_ / tabelInsDu_ ... .rows): semua lewat barisInspeksi_ agar mengikuti Hostinger', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const akar = path.join(__dirname, '..', 'backend', 'src', 'modules');
  const pola = /tabel(?:Hartek|InsJar|InsDu)_\((?:HARTEK_SHEET_|INSJAR_SHEET_|INSDU_SHEET_|WO_TL_SHEET_)[\w.]*\)\.rows/g;
  const sisa = [];
  for (const dir of fs.readdirSync(akar)) {
    if (dir === '07_Inspeksi') continue;
    for (const f of fs.readdirSync(path.join(akar, dir))) {
      const s = fs.readFileSync(path.join(akar, dir, f), 'utf8');
      for (const m of s.matchAll(pola)) sisa.push(dir + '/' + f + ': ' + m[0]);
    }
  }
  assert.deepStrictEqual(sisa, []);
});

test('CFG_JSON memuat pengaturan API Hostinger: alamat + saklar dibaca dari CFG_JSON, properti tersendiri menang, rahasia tidak diambil dari CFG_JSON', () => {
  const cfg = JSON.stringify({ TIANG_API_URL: 'https://contoh.id/sisi-api-staging', INSPEKSI_API_URL: 'https://contoh.id/sisi-api-staging', INSPEKSI_TULIS_BEKU: 'hartek', MYSQL_API_URL: 'https://contoh.id/sisi-api-staging', MYSQL_API_SECRET: 'x'.repeat(40), TIANG_TULIS_BEKU: 'YA' });
  const g = buatKonteks({ ...PROPS_DUNIA, CFG_JSON: cfg });
  const p = g.PropertiesService.getScriptProperties();
  ['MYSQL_API_URL', 'MYSQL_API_SECRET', 'TIANG_API_URL', 'INSPEKSI_API_URL'].forEach((k) => p.deleteProperty(k));
  p.setProperty('MYSQL_API_SECRET', RHS);
  const info = j(g.infoVersi_());
  assert.deepStrictEqual([info.tiangApi, info.inspeksiApi], ['https://contoh.id/sisi-api-staging', 'https://contoh.id/sisi-api-staging']);
  assert.deepStrictEqual(j(g.konfigMysql_()), { url: 'https://contoh.id/sisi-api-staging', rahasia: RHS }, 'rahasia hanya dari properti tersendiri');
  assert.strictEqual(kodeError(() => g.cekBekuInspeksi_({ menu: 'OPS_HARTEK_INPUT', tulis: true })), 'PINDAH_HOSTINGER');
  assert.strictEqual(kodeError(() => g.cekBekuTiang_({ bekuTiang: true })), 'PINDAH_HOSTINGER');
  p.setProperty('INSPEKSI_API_URL', '');   // properti tersendiri (kosong) tidak mengalahkan CFG_JSON yang berisi; hanya properti berisi yang menang
  p.setProperty('TIANG_API_URL', 'https://lain.id/api');
  assert.strictEqual(j(g.infoVersi_()).tiangApi, 'https://lain.id/api');
  assert.strictEqual(g.propApi_('MYSQL_API_SECRET'), RHS);
});

test('CFG_JSON rusak tidak mematikan ping / tulis tiang: pengaturan API jatuh ke properti tersendiri', () => {
  const g = buatKonteks({ ...PROPS_DUNIA, CFG_JSON: '{rusak', TIANG_API_URL: 'https://contoh.id/api', TIANG_TULIS_BEKU: 'YA', INSPEKSI_API_URL: 'https://contoh.id/api' });
  assert.strictEqual(j(g.infoVersi_()).tiangApi, 'https://contoh.id/api');
  assert.strictEqual(kodeError(() => g.cekBekuTiang_({ bekuTiang: true })), 'PINDAH_HOSTINGER');
  assert.strictEqual(g.propApi_('INSPEKSI_API_URL'), 'https://contoh.id/api');
  assert.strictEqual(kodeError(() => g.cfg_()), 'CONFIG_TIDAK_VALID', 'cfg_ (sheet ID) tetap tegas menolak CFG_JSON rusak');
});

test('ADMIN_gabungKonfigurasi menggabung ID + pengaturan API ke CFG_JSON (rahasia tidak); ADMIN_hapusKonfigTergabung hanya menghapus properti ID, bukan saklar API', () => {
  const g = buatKonteks({ ...PROPS_DUNIA });
  const semua = { GARDU_SHEET_ID: 'abc', TIANG_API_URL: 'https://contoh.id/api', INSPEKSI_TULIS_BEKU: 'wo', MYSQL_API_SECRET: 'rahasia', ENV: 'staging' };
  const r = j(g.rencanaGabungKonfig_(semua));
  assert.deepStrictEqual(r, { GARDU_SHEET_ID: 'abc', TIANG_API_URL: 'https://contoh.id/api', INSPEKSI_TULIS_BEKU: 'wo' });
});

test('CFG_JSON: enam ID gangguan / gudang / ITB / UIW (termasuk UIW_FILE_ID) bisa digabung dan dibaca cfg_ dari CFG_JSON', () => {
  const ID = { GANGGUAN_SHEET_ID: 'g1', GUDANG_FOTO_FOLDER_ID: 'g2', GUDANG_SHEET_ID: 'g3', SISI_ITB_SHEET_ID: 'g4', UIW_FILE_ID: 'g5', UIW_FOTO_FOLDER_ID: 'g6' };
  const g = buatKonteks({ ...PROPS_DUNIA });
  assert.deepStrictEqual(j(g.rencanaGabungKonfig_({ ...ID, ENV: 'staging', MYSQL_API_SECRET: 'rahasia' })), ID);
  const h = buatKonteks({ ...PROPS_DUNIA, CFG_JSON: JSON.stringify(ID) });
  const c = j(h.cfg_());
  Object.keys(ID).forEach((k) => assert.strictEqual(c[k], ID[k], k));
  const p = h.PropertiesService.getScriptProperties();
  p.setProperty('UIW_FILE_ID', 'darurat');
  assert.strictEqual(h.cfg_().UIW_FILE_ID, 'darurat', 'properti tersendiri menang');
});

test('impor: sel tanggal tidak valid (Invalid Date dari Sheets) tidak menghentikan impor: dikosongkan dan dilaporkan (tabel, baris, kolom), baris lain tetap terkirim', () => {
  const isi = {};
  const { g, kirim } = dunia(isi);
  const DateAs = require('node:vm').runInContext('Date', g);   // Date milik konteks Apps Script (instanceof sama seperti di Sheets)
  const rusak = new DateAs('bukan tanggal');
  isi.db_Hartek_Header = [{ _baris: 2, nomor: 1, header_id: 'h1', tanggal: new DateAs('2026-11-25T00:00:00Z') }, { _baris: 3, nomor: 2, header_id: 'h2', tanggal: rusak, timestamp: rusak }, { _baris: 4, nomor: 3, header_id: 'h3', tanggal: '2026-11-24' }];
  const h = j(g.imporInspeksiKeHostinger_({}));
  assert.strictEqual(h.selesai, true);
  const b = kirim.find((k) => k.body.tabel === 'ins_hartek_header').body.baris;
  assert.deepStrictEqual(b.map((x) => x.tanggal), ['2026-11-25T00:00:00.000Z', '', '2026-11-24']);
  assert.deepStrictEqual(h.peringatan, ['ins_hartek_header baris 3 kolom tanggal: tanggal tidak valid, dikosongkan', 'ins_hartek_header baris 3 kolom timestamp: tanggal tidak valid, dikosongkan']);
  assert.strictEqual(g.barisImporInspeksi_({ a: rusak }).a, '', 'pemanggil lain (dorong master) juga tidak melempar');
});
