// Tahap A-B rencana inspeksi tiang + realisasi (3 Des 2026): struktur tab, kolom jumlah, panjang dari tiang.
const test = require('node:test');
const assert = require('node:assert/strict');
const { duniaC4A } = require('./duniaC4A');

const hurufKolom = (n) => { let s = ''; for (let i = n + 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };

test('A1/A2 struktur tab baru: huruf kolom akhir sama dengan spec, kolom nomor di A, kolom baru di belakang', () => {
  const { h } = duniaC4A();
  const akhir = (hdr, nama) => hurufKolom(hdr.length - 1) + ':' + hdr[hdr.length - 1] + '@' + nama;
  assert.equal(akhir(h.INSJAR_HEADER_.insjar_tiang, 't'), 'BE:segmen_id@t');
  assert.equal(akhir(h.INSJAR_HEADER_.insjar_tiang_item, 'i'), 'S:realisasi_id@i');
  assert.equal(akhir(h.INSJAR_HEADER_.insjar_tiang_suhu, 's'), 'AO:jenis_sambungan_id@s');
  assert.equal(akhir(h.INSJAR_MASTER_HEADER_.db_Checklist_Tiang, 'c'), 'R:checklist_id@c');
  assert.equal(akhir(h.INSJAR_MASTER_HEADER_.db_Batas_Suhu, 'b'), 'N:batas_id@b');
  assert.equal(akhir(h.INSJAR_MASTER_HEADER_.db_Jenis_Sambungan, 'j'), 'K:jenis_sambungan_id@j');
  for (const hdr of [h.INSJAR_HEADER_.insjar_tiang, h.INSJAR_HEADER_.insjar_tiang_item, h.INSJAR_HEADER_.insjar_tiang_suhu,
    h.INSJAR_MASTER_HEADER_.db_Checklist_Tiang, h.INSJAR_MASTER_HEADER_.db_Batas_Suhu, h.INSJAR_MASTER_HEADER_.db_Jenis_Sambungan]) {
    assert.equal(hdr[0], 'nomor');
    assert.equal(new Set(hdr).size, hdr.length, 'tanpa kolom kembar');
  }
  // kolom tertentu di huruf yang tertulis di spec
  const t = h.INSJAR_HEADER_.insjar_tiang;
  assert.equal(hurufKolom(t.indexOf('kode_tiang_realisasi')), 'D');
  assert.equal(hurufKolom(t.indexOf('hasil')), 'Q');
  assert.equal(hurufKolom(t.indexOf('alasan_tidak_ditemukan')), 'X');
  assert.equal(hurufKolom(t.indexOf('penghubung')), 'AG');
  assert.equal(hurufKolom(t.indexOf('revision')), 'AX');
  assert.equal(hurufKolom(t.indexOf('tiang_realisasi_id')), 'AY');
  const m = h.INSJAR_MASTER_HEADER_.db_Checklist_Tiang;
  assert.equal(hurufKolom(m.indexOf('tier')), 'I');
  assert.equal(hurufKolom(m.indexOf('dipakai_bersama')), 'J');
});

test('A1 db_Jenis_Temuan: kolom baru di UJUNG (kelompok_checklist, item_checklist, tier, pakai_jumlah)', () => {
  const { h } = duniaC4A();
  assert.deepEqual(Array.from(h.INSJAR_MASTER_HEADER_.db_Jenis_Temuan.slice(-5)), ['satuan', 'kelompok_checklist', 'item_checklist', 'tier', 'pakai_jumlah']);
});

test('A3/A4 db_temuan_inspeksi + insjar_realisasi: kolom baru di ujung', () => {
  const { h } = duniaC4A();
  const t = h.TEMUAN_HEADER_.db_temuan_inspeksi;
  assert.deepEqual(Array.from(t.slice(-10)), ['item_id', 'jumlah', 'tiang_id', 'tiang_realisasi_id', 'fasa', 'tingkat_suhu', 'suhu_id',
    'foto_tl_sebelum_path', 'foto_tl_pekerjaan_path', 'foto_tl_sesudah_path']);   // 10 Des 2026: foto tindak lanjut di ujung
  const r = h.INSJAR_HEADER_.insjar_realisasi;
  assert.deepEqual(Array.from(r.slice(-9)), ['panjang_km', 'metode_panjang', 'status_panjang', 'tiang_awal_id', 'tiang_akhir_id', 'km_awal', 'km_akhir', 'kendala', 'ditutup_pada']);
});

test('A2 ADMIN_siapkanSheetInsJar membuat 3 tab insjar_tiang* + 3 master baru, aman diulang', () => {
  const x = duniaC4A();
  x.h.Session = { getActiveUser: () => ({ getEmail: () => 'x@y.z' }) };
  for (const n of ['insjar_tiang', 'insjar_tiang_item', 'insjar_tiang_suhu']) delete x.sheets.i[n];
  assert.equal(x.h.ADMIN_siapkanSheetInsJar(), 0);
  for (const n of ['insjar_tiang', 'insjar_tiang_item', 'insjar_tiang_suhu']) {
    assert.equal(JSON.stringify(x.sheets.i[n].data[0]), JSON.stringify(x.h.INSJAR_HEADER_[n]), n);
  }
  for (const n of ['db_Checklist_Tiang', 'db_Batas_Suhu', 'db_Jenis_Sambungan']) {
    assert.equal(JSON.stringify(x.sheets.m[n].data[0]), JSON.stringify(x.h.INSJAR_MASTER_HEADER_[n]), n);
  }
  assert.equal(x.h.ADMIN_siapkanSheetInsJar(), 0);
});

test('A3 rekap jenis temuan menjumlahkan kolom jumlah (kosong / salah = 1), bukan menghitung baris', () => {
  const x = duniaC4A();
  const lama = { jenis_temuan: 'Isolator retak', objek_inspeksi: 'Jaringan', penyulang: 'PNY-A', section: 'ACR Palas - LBS Delas', tier: 'Tier 1', tanggal: x.HARI_INI };
  x.tambah('db_temuan_inspeksi', { ...lama, temuan_id: 'a' });                  // data lama: tanpa jumlah = 1
  x.tambah('db_temuan_inspeksi', { ...lama, temuan_id: 'b', jumlah: 3 });
  x.tambah('db_temuan_inspeksi', { ...lama, temuan_id: 'c', jumlah: 'x' });     // salah = 1
  x.tambah('db_temuan_inspeksi', { ...lama, temuan_id: 'd', jumlah: 0 });       // 0 / negatif = 1
  const r = x.h.getRekapJenisTemuan_(x.admin, { dari: x.HARI_INI, sampai: x.HARI_INI });
  assert.equal(r.baris.length, 1);
  assert.equal(r.baris[0].jumlah, 1 + 3 + 1 + 1);
  // popup rincian memakai sumber yang sama: tiap item membawa volumenya, jumlah item = jumlah baris
  x.sheets.m.db_Tim = require('./gudangUji').sheetPalsu([])('db_Tim', [['tim_id', 'kode', 'nama', 'jenis', 'aktif']]);
  const rc = x.h.getRincianTemuan_(x.admin, { dari: x.HARI_INI, sampai: x.HARI_INI });
  assert.equal(rc.items.length, 4);
  assert.equal(Array.from(rc.items, (i) => i.jumlah).reduce((a, b) => a + b, 0), r.baris[0].jumlah);
});

// ---------- Tahap B: panjang realisasi dari tiang ----------
const T = (id, lat, lng, o = {}) => ({ tiang_id: id, nomor_tiang: o.nomor || id.toUpperCase(), urutan_jalur: o.urutan || 0, hasil: o.hasil || 'BAIK', lat: lat === null ? '' : lat, lng: lng === null ? '' : lng });
const ids = (a) => Array.from(a, (z) => z.id);
const rantaiIds = (p) => JSON.parse(JSON.stringify(p.rantai.map(ids)));
const baru = () => duniaC4A().h;

test('B1 urut hulu -> hilir menurut induk, bukan urutan waktu input', () => {
  const h = baru();
  const p = h.rencanaPanjangTiang_({ baris: [T('t3', -3.03, 106.53), T('t1', -3.01, 106.51), T('t2', -3.02, 106.52)],
    tiang: {}, induk: { t2: 't1', t3: 't2' } });
  assert.equal(p.status, 'SIAP');
  assert.deepEqual(ids(p.titik), ['t1', 't2', 't3']);
  assert.deepEqual(rantaiIds(p), [['t1', 't2', 't3']]);
  assert.deepEqual([p.awalId, p.akhirId, p.jumlahTiang], ['t1', 't3', 3]);
});

test('B1 percabangan: ruas hulu tidak dihitung dua kali (cabang mulai dari tiang percabangan)', () => {
  const h = baru();
  const p = h.rencanaPanjangTiang_({ baris: [T('t1', -3.01, 106.51), T('t2', -3.02, 106.52), T('t3', -3.03, 106.53), T('t4', -3.025, 106.54)],
    tiang: {}, induk: { t2: 't1', t3: 't2', t4: 't2' } });
  assert.deepEqual(rantaiIds(p), [['t1', 't2', 't3'], ['t2', 't4']]);
  const ruas = p.rantai.reduce((s, r) => s + r.length - 1, 0);
  assert.equal(ruas, 3, 'jumlah ruas = jumlah tiang - 1, tidak ada ruas ganda');
});

test('B1 tiang di antaranya tidak diinspeksi: jarak langsung ke tiang diinspeksi terdekat di hulu', () => {
  const h = baru();
  const p = h.rencanaPanjangTiang_({ baris: [T('t1', -3.01, 106.51), T('t3', -3.03, 106.53)], tiang: {}, induk: { t2: 't1', t3: 't2' } });
  assert.deepEqual(rantaiIds(p), [['t1', 't3']]);
});

test('B1 tanpa data induk: urutan jalur dipakai sebagai rantai; satu tiang = tanpa ruas', () => {
  const h = baru();
  const p = h.rencanaPanjangTiang_({ baris: [T('b', -3.02, 106.52, { urutan: 2 }), T('a', -3.01, 106.51, { urutan: 1 })], tiang: {}, induk: {} });
  assert.deepEqual(rantaiIds(p), [['a', 'b']]);
  const satu = h.rencanaPanjangTiang_({ baris: [T('a', -3.01, 106.51)], tiang: {}, induk: {} });
  assert.deepEqual([satu.status, satu.rantai.length, satu.awalId, satu.akhirId], ['SIAP', 0, 'a', 'a']);
});

test('B2 tiang tanpa koordinat diganti tiang terverifikasi sebelumnya (ke arah hulu); tiang tidak ditemukan dilewati', () => {
  const h = baru();
  const tiang = { t1: { status_verifikasi: 'TERVERIFIKASI', lat: -3.01, lng: 106.51, nomor_tiang: 'T1' },
    t2: { status_verifikasi: 'DATA_AWAL', lat: '', lng: '' }, t3: { status_verifikasi: 'TERVERIFIKASI', lat: -3.03, lng: 106.53 } };
  const p = h.rencanaPanjangTiang_({ baris: [T('t2', null, null), T('t3', -3.03, 106.53), T('t9', null, null, { hasil: 'TIDAK_DITEMUKAN' })],
    tiang, induk: { t2: 't1', t3: 't2' } });
  assert.equal(p.status, 'SIAP');
  assert.deepEqual(ids(p.titik), ['t1', 't3']);
  assert.deepEqual(JSON.parse(JSON.stringify(p.pengganti)), [{ tiang: 'T2', pengganti: 'T1' }]);
});

test('B2 koordinat master dipakai bila baris kegiatan kosong; tanpa pengganti = BUTUH_DATA dengan nomor tiangnya', () => {
  const h = baru();
  const ada = h.rencanaPanjangTiang_({ baris: [T('t1', null, null)], tiang: { t1: { lat_gis: -3.5, lng_gis: 106.1 } }, induk: {} });
  assert.deepEqual([ada.status, ada.titik[0].lat], ['SIAP', -3.5]);
  const tolak = h.rencanaPanjangTiang_({ baris: [T('t1', -3.01, 106.51), T('t2', null, null, { nomor: 'PLS-002' })],
    tiang: { t1: { status_verifikasi: 'DATA_AWAL', lat: -3.01, lng: 106.51 } }, induk: { t2: 't1' } });
  assert.equal(tolak.status, 'BUTUH_DATA');
  assert.match(tolak.bantu, /PLS-002/);
});

test('B2 jarak rantai = jumlah jarak tiap pasangan tiang berurutan (garis lurus, 9 Des 2026)', () => {
  const h = baru();
  const r = Array.from({ length: 30 }, (_, i) => ({ id: 'p' + i, lat: -3 - i / 100, lng: 106 }));
  const pasangan = [];
  const meter = h.jarakRantaiInsJar_([r], (a, b) => { pasangan.push(a.id + '-' + b.id); return 100; });
  assert.equal(pasangan.length, 29, 'satu jarak per pasangan berurutan (tanpa potongan 25 titik lagi)');
  assert.equal(meter, 29 * 100);
  assert.equal(h.jarakRantaiInsJar_([[r[0], r[1]], [r[1], r[2]]], () => 500), 1000, 'dua rantai masing-masing satu ruas');
});

function duniaPanjang() {
  const x = duniaC4A({ props: { TIANG_SHEET_ID: 'tg' } });
  const buat = require('./gudangUji').sheetPalsu([]);
  x.sheets.tg = {
    db_Tiang: buat('db_Tiang', [['tiang_id', 'nomor_tiang', 'nama', 'lat', 'lng', 'lat_gis', 'lng_gis', 'lat_aset', 'lng_aset', 'status_verifikasi'],
      ['t1', 'T1', '', -3.01, 106.51, '', '', '', '', 'TERVERIFIKASI'], ['t2', 'T2', '', '', '', '', '', '', '', 'DATA_AWAL'], ['t3', 'T3', '', -3.03, 106.53, '', '', '', '', 'TERVERIFIKASI']]),
    db_Tiang_Sirkuit: buat('db_Tiang_Sirkuit', [['tiang_id', 'penyulang', 'induk_tiang_id', 'aktif'],
      ['t2', 'PNY-A', 't1', true], ['t3', 'PNY-A', 't2', true], ['t3', 'PNY-B', 'tx', true]]),
  };
  const isi = (nama, o) => x.sheets.i[nama].data.push(x.h.INSJAR_HEADER_[nama].map((k) => (k in o ? o[k] : '')));
  const real = (id, o = {}) => isi('insjar_realisasi', { kode_realisasi: 'R-' + id, realisasi_id: id, penyulang: 'PNY-A', tier: 'Tier 1', revision: 1,
    ditutup_pada: '2026-11-15T10:00:00Z', status_panjang: 'MENUNGGU', ...o });
  const tiang = (rid, id, lat, lng, o = {}) => isi('insjar_tiang', { realisasi_id: rid, tiang_id: id, nomor_tiang: id.toUpperCase(), hasil: 'BAIK', lat, lng, ...o });
  const baca = (id) => { const k = x.h.INSJAR_HEADER_.insjar_realisasi; const r = x.sheets.i.insjar_realisasi.data.find((d, i) => i && d[k.indexOf('realisasi_id')] === id);
    return Object.fromEntries(k.map((n, i) => [n, r[i]])); };
  x.h.Session = { getActiveUser: () => ({ getEmail: () => 'x@y.z' }) };
  // 9 Des 2026: pemrosesan massal sekali jalan sesudah rumus MST dipasang (Script Property PANJANG_VERSI).
  // Uji perilaku harian di bawah: penanda dianggap sudah terpasang.
  const propP = new Map([['PANJANG_VERSI', 'MST1']]);
  const asliPS = x.h.PropertiesService;
  x.h.PropertiesService = {
    getScriptProperties: () => {
      const asli = asliPS.getScriptProperties();
      const baca = asli.getProperty.bind(asli), tulis = asli.setProperty.bind(asli);
      return Object.assign({}, asli, { getProperty: (k) => (propP.has(k) ? propP.get(k) : baca(k)), setProperty: (k, v) => { propP.set(k, v); return tulis(k, v); } });
    },
  };
  x.propPanjang = propP;
  return { ...x, real, tiang, baca };
}

test('B3 prosesPanjangInsJar_: laporan terkirim dihitung, hasil ditulis ke realisasi; yang belum dikirim / sudah selesai dilewati', () => {
  const x = duniaPanjang();
  x.real('r1'); x.tiang('r1', 't3', -3.03, 106.53); x.tiang('r1', 't1', -3.01, 106.51); x.tiang('r2', 't1', -3.01, 106.51);
  x.real('r2', { ditutup_pada: '', status_panjang: 'MENUNGGU' });         // belum dikirim
  x.real('r3', { status_panjang: 'SELESAI', panjang_km: 9 });             // sudah dihitung
  const rute = () => 60;
  assert.equal(x.h.prosesPanjangInsJar_({ rute }), 1);
  const r1 = x.baca('r1');
  assert.deepEqual([r1.panjang_km, r1.metode_panjang, r1.status_panjang, r1.tiang_awal_id, r1.tiang_akhir_id], [0.06, 'JARAK_TIANG', 'SELESAI', 't1', 't3'], 'panjang jaringan dari koordinat');
  assert.equal(x.baca('r2').status_panjang, 'MENUNGGU');
  assert.equal(x.baca('r3').panjang_km, 9);
  assert.equal(x.h.prosesPanjangInsJar_({ rute }), 0, 'aman diulang');
});

test('B3 tiang tanpa koordinat memakai pengganti terverifikasi (PENGGANTI); sirkuit penyulang lain tidak ikut', () => {
  const x = duniaPanjang();
  x.real('r1'); x.tiang('r1', 't2', '', ''); x.tiang('r1', 't3', -3.03, 106.53);
  x.h.prosesPanjangInsJar_({ rute: () => 60 });
  const r = x.baca('r1');
  assert.deepEqual([r.panjang_km, r.status_panjang, r.tiang_awal_id, r.tiang_akhir_id], [0.06, 'PENGGANTI', 't1', 't3']);
});

test('B3 satu tiang = panjang 0 metode NOL; tanpa pengganti = BUTUH_DATA (tidak diulang otomatis)', () => {
  const x = duniaPanjang();
  x.real('r1'); x.tiang('r1', 't1', -3.01, 106.51);
  x.real('r2'); x.tiang('r2', 'tz', '', '');
  const rute = () => { throw new Error('tidak boleh dipanggil'); };
  x.h.prosesPanjangInsJar_({ rute });
  assert.deepEqual([x.baca('r1').panjang_km, x.baca('r1').metode_panjang, x.baca('r1').status_panjang], [0, 'NOL', 'SELESAI'], 'satu tiang = panjang 0');
  assert.deepEqual([x.baca('r2').panjang_km, x.baca('r2').status_panjang], ['', 'BUTUH_DATA']);
  assert.equal(x.h.prosesPanjangInsJar_({ rute }), 0);
});

test('B3 panjang = jarak koordinat tiang (MST); data tidak wajar -> patokan 0,05 km + paksa menghitung ulang', () => {
  const x = duniaPanjang();
  x.real('r1'); x.tiang('r1', 't1', -3.01, 106.51); x.tiang('r1', 't3', -3.03, 106.53);   // ±2,9 km untuk 2 tiang
  x.h.prosesPanjangInsJar_({ rute: () => 2900000 });
  assert.deepEqual([x.baca('r1').status_panjang, x.baca('r1').panjang_km, x.baca('r1').metode_panjang], ['STANDAR', 0.1, 'STANDAR'], 'data tidak wajar -> patokan 0,05 km/tiang + tanda');
  // paksa: realisasi yang sudah dihitung (mis. rumus rute jalan lama) dihitung ulang
  x.real('r2', { status_panjang: 'SELESAI', panjang_km: 68.97 }); x.tiang('r2', 't1', -3.01, 106.51);
  assert.equal(x.h.prosesPanjangInsJar_({ rute: () => 50, paksa: true }) >= 1, true, 'paksa memproses baris SELESAI');
  assert.equal(x.baca('r1').panjang_km, 0.05);
});

test('B3 ADMIN_hitungPanjangInsJar dan pemicu: bisa dijalankan tanpa argumen dari editor', () => {
  const x = duniaPanjang();
  assert.equal(x.h.ADMIN_hitungPanjangInsJar(), 0);
  x.h.ADMIN_pasangPemicuPanjangInsJar();
  x.h.ADMIN_pasangPemicuPanjangInsJar();
  assert.equal(x.pemicu.filter((p) => p.fn === 'ADMIN_hitungPanjangInsJar').length, 1);
});

// ---------- Tahap C: penyimpanan MySQL + API PHP (PHP tidak jalan di mesin ini: yang diuji di sini hanya sinkron kolom + registrasi) ----------
const fs = require('fs');
const path = require('path');
const API = path.join(__dirname, '..', 'hosting', 'sisi-api');
const bacaPhp = (n) => fs.readFileSync(path.join(API, n), 'utf8');

test('C1 inspeksi_kolom.php sama dengan header tab (ins_tiang, ins_tiang_item, ins_tiang_suhu, ins_jar_realisasi): jalankan ulang node backend/scripts/inspeksi-kolom.js bila beda', () => {
  const { h } = duniaC4A();
  const php = bacaPhp('inspeksi_kolom.php');
  const peta = { ins_tiang: h.INSJAR_HEADER_.insjar_tiang, ins_tiang_item: h.INSJAR_HEADER_.insjar_tiang_item, ins_tiang_suhu: h.INSJAR_HEADER_.insjar_tiang_suhu,
    ins_jar_realisasi: h.INSJAR_HEADER_.insjar_realisasi, ins_temuan: h.TEMUAN_HEADER_.db_temuan_inspeksi };
  for (const [tabel, hdr] of Object.entries(peta)) {
    const m = php.match(new RegExp("'" + tabel + "' => \\[([^\\]]*)\\],"));
    assert.ok(m, tabel + ' tidak ada di inspeksi_kolom.php');
    const kolom = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
    assert.deepEqual(kolom, Array.from(hdr).filter((k) => k !== 'nomor'), tabel);
  }
});

test('C1 tabel ins_tiang* terdaftar untuk impor Sheet -> MySQL dan tarikan, induk dulu; master baru ikut salinan', () => {
  const { h } = duniaC4A();
  const tabel = Array.from(h.INSPEKSI_TABEL_, (d) => d.tabel);
  assert.ok(tabel.indexOf('ins_tiang') > tabel.indexOf('ins_jar_realisasi'));
  assert.ok(tabel.indexOf('ins_tiang_item') > tabel.indexOf('ins_tiang') && tabel.indexOf('ins_tiang_suhu') > tabel.indexOf('ins_tiang'));
  const master = Array.from(h.INSPEKSI_MASTER_, (m) => m.tab);
  for (const n of ['db_Checklist_Tiang', 'db_Batas_Suhu', 'db_Jenis_Sambungan']) assert.ok(master.includes(n), n);
  assert.match(bacaPhp('inspeksi_lib.php'), /SKEMA_INSPEKSI_VERSI = '6'/);
});

test('S10/S11 inspeksi_tiang.php: simpan mengembalikan temuan + kode, getIsianInspeksiTiang membaca baris tim sendiri', () => {
  const php = bacaPhp('inspeksi_tiang.php');
  assert.match(php, /'temuan' => \$daftarTemuan,/);
  assert.match(php, /'kodeTemuan' => teks\(\$tm\['kode_temuan'\]\), 'itemId'/);
  const f = php.slice(php.indexOf('function aksiGetIsianInspeksiTiang'), php.indexOf('/* ===== registri ===== */'));
  assert.match(f, /tiangInsHeaderHariIni\(\$pdo, \$p, \$d\['tier'\]\)/);
  assert.match(f, /\$t\['tim_id'\] !== \$p\['timId'\]/);
  assert.match(f, /hasil <> .*TIDAK_DITEMUKAN/);
  assert.match(f, /'ada' => true/);
});

test('C2/C3 inspeksi_tiang.php mendaftarkan 5 aksi petugas Inspeksi Jaringan dan dimuat inspeksi_lib.php; kurung seimbang', () => {
  const php = bacaPhp('inspeksi_tiang.php');
  for (const a of ['getTemuanTerbukaTiang', 'getInspeksiTiangHarian', 'getIsianInspeksiTiang', 'simpanInspeksiTiang']) {
    assert.match(php, new RegExp("'" + a + "' => \\['menu' => 'OPS_INSJAR_INPUT', 'ubah' => (true|false), 'petugas' => true, 'fn' => 'aksi"), a);
  }
  // 9 Des 2026: master checklist juga dibaca pemakai Laporan C4A (OPS_INPUT_TEMUAN) -> menu berupa array
  assert.match(php, /'getMasterInspeksiTiang' => \['menu' => \['OPS_INSJAR_INPUT', 'OPS_INPUT_TEMUAN'\], 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetMasterInspeksiTiang'\]/);
  assert.match(bacaPhp('inspeksi_lib.php'), /'inspeksi_temuan\.php', 'inspeksi_tiang\.php'/);
  // abaikan isi string dan komentar, lalu cocokkan (), [], {}
  const kode = php.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/'(?:\\.|[^'\\])*'/g, "''");
  const tumpuk = [];
  const pasang = { ')': '(', ']': '[', '}': '{' };
  for (const c of kode) {
    if ('([{'.includes(c)) tumpuk.push(c);
    else if (pasang[c]) assert.equal(tumpuk.pop(), pasang[c], 'kurung tidak seimbang');
  }
  assert.equal(tumpuk.length, 0);
});

test('C2 kode galat baru dipetakan 409 di hartekGalat; tiang_tiang punya kolom perlu_cek_lapangan di PHP dan Sheet', () => {
  const umum = bacaPhp('inspeksi_umum.php');
  for (const k of ['LAPORAN_SUDAH_DIKIRIM', 'ITEM_PUNYA_TEMUAN_TERBUKA', 'TITIK_BELUM_DIJAWAB']) assert.ok(umum.includes("'" + k + "'"), k);
  assert.match(bacaPhp('tiang_lib.php'), /'perlu_cek_lapangan',/);
  const { h } = duniaC4A();
  assert.ok(Array.from(h.TIANG_HEADER_.db_Tiang).includes('perlu_cek_lapangan'));   // 3 Des: kolom usulan_* menyusul di ujung
});

test('ADMIN_cekPanjangHariIni & ADMIN_paksaHitungPanjang tersedia, tanpa argumen', () => {
  const x = duniaC4A();
  assert.equal(typeof x.h.ADMIN_cekPanjangHariIni, 'function');
  assert.equal(typeof x.h.ADMIN_paksaHitungPanjang, 'function');
  assert.equal(x.h.ADMIN_cekPanjangHariIni.length, 0, 'dipanggil tanpa argumen dari editor');
  assert.equal(x.h.tglTeksPanjang_('2026-12-09 14:00'), '2026-12-09');
});

test('migrasi sekali jalan: property PANJANG_VERSI kosong = semua realisasi tertutup dihitung ulang, lalu penanda dipasang', () => {
  const x = duniaPanjang();
  x.propPanjang.clear();
  const rute = () => 60;
  x.real('r1'); x.tiang('r1', 't1', -3.01, 106.51); x.tiang('r1', 't3', -3.03, 106.53);
  x.real('r2', { status_panjang: 'SELESAI', panjang_km: 45.68, metode_panjang: 'JARAK_TIANG' }); x.tiang('r2', 't1', -3.01, 106.51); x.tiang('r2', 't3', -3.03, 106.53);
  const n = x.h.prosesPanjangInsJar_({ rute });
  assert.deepEqual([n >= 2, x.baca('r2').panjang_km, x.baca('r2').status_panjang], [true, 0.06, 'SELESAI'], 'nilai lama basi ikut dihitung ulang');
  assert.equal(x.propPanjang.get('PANJANG_VERSI'), 'MST1');
  assert.equal(x.h.prosesPanjangInsJar_({ rute }), 0, 'putaran berikutnya tidak menghitung ulang lagi');
});

test('panjang dihitung seketika untuk satu header (laporan harian ditutup), tanpa pemicu', () => {
  const x = duniaPanjang();
  x.real('r1', { header_id: 'h1' }); x.tiang('r1', 't1', -3.01, 106.51); x.tiang('r1', 't3', -3.03, 106.53);
  x.real('r2', { header_id: 'h2' }); x.tiang('r2', 't1', -3.01, 106.51); x.tiang('r2', 't3', -3.03, 106.53);
  assert.equal(x.h.hitungPanjangHeader_('h1', { tutup: true, rute: () => 60 }), 1, 'hanya realisasi header itu');
  const r1 = x.baca('r1');
  assert.deepEqual([r1.panjang_km, r1.metode_panjang, r1.status_panjang, !!r1.ditutup_pada], [0.06, 'JARAK_TIANG', 'SELESAI', true]);
  assert.equal(x.baca('r2').panjang_km, '', 'header lain tidak tersentuh');
});
