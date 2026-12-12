/** Migrasi temuan inspeksi lama ke C4A wilayah (spec 2026-11-27-migrasi-c4a-wilayah-design.md). */
const test = require('node:test');
const assert = require('node:assert');
const { j } = require('./gudangUji');
const { duniaC4A } = require('./duniaC4A');

/** Dunia dengan 1 header AKTIF + realisasi 100 tiang (5 km) PNY-A / ACR Palas - LBS Delas, tanggal 2026-11-10, dan beberapa temuan lama. */
function dunia(props) {
  const x = duniaC4A({ props });
  const tglI = (o) => ({ tanggal: '2026-11-10', ...o });
  x.sheets.i.insjar_header.data.push(x.h.INSJAR_HEADER_.insjar_header.map((k) => ({ header_id: 'h1', status: 'AKTIF', tanggal: '2026-11-10' }[k] ?? '')));
  x.sheets.i.insjar_header.data.push(x.h.INSJAR_HEADER_.insjar_header.map((k) => ({ header_id: 'h2', status: 'BATAL', tanggal: '2026-11-10' }[k] ?? '')));
  const real = (o) => x.sheets.i.insjar_realisasi.data.push(x.h.INSJAR_HEADER_.insjar_realisasi.map((k) => (tglI(o)[k] ?? '')));
  real({ header_id: 'h1', penyulang: 'PNY-A', section: 'ACR Palas - LBS Delas', total_tiang: 60 });
  real({ header_id: 'h1', penyulang: 'PNY-A', section: 'ACR Palas - LBS Delas', total_tiang: 40 });
  real({ header_id: 'h2', penyulang: 'PNY-B', section: 'GH Toboali', total_tiang: 999 });   // header tidak AKTIF: tidak dihitung
  const tem = (id, o) => x.tambah('db_temuan_inspeksi', { temuan_id: id, tanggal: '2026-11-10', tim: 'INSPEKSI 01', penyulang: 'PNY-A', section: 'ACR Palas - LBS Delas',
    jenis_temuan_id: 'jt-1', jenis_temuan: 'Isolator retak', dibuat_oleh: 'u-ins', ...o });
  tem('t1', {});
  tem('t2', { tim: 'Hendra', jenis_temuan_id: 'jt-2', jenis_temuan: 'Pohon dekat jaringan' });
  tem('t3', { uniqueid: 'abcd1234' });                                         // sudah punya uniqueid, belum bertaut
  tem('t4', { tim: 'Inspeksi Gardu 01' });                                      // tim gardu: dilewati
  tem('t5', { c4a_id: 'aaaa0001', uniqueid: 'aaaa0002' });                      // sudah bertaut: dilewati
  tem('t6', { jenis_temuan_id: 'jt-3', jenis_temuan: 'Bentang kendur' });       // belum dipetakan UIW
  tem('t7', { penyulang: 'PNY-B', section: 'GH Toboali' });                     // tanpa realisasi AKTIF
  tem('t8', { jenis_temuan_id: 'jt-9', jenis_temuan: 'Lain' });                 // jenis tidak dipilih
  return x;
}
const pilih = (x, ids) => { x.h.PropertiesService.getScriptProperties().setProperty('MIGRASI_C4A_JENIS', ids); };
const tabelTem = (x) => Object.fromEntries(x.baris('db_temuan_inspeksi').map((t) => [t.temuan_id, t]));

test('dry-run tanpa pilihan jenis: daftar jenis + tim, tidak menulis apa pun', () => {
  const x = dunia();
  const hasil = j(x.h.migrasiC4A_({ terapkan: false }));
  assert.deepStrictEqual([hasil.kelompok, hasil.kelompokTanpaTemuan, hasil.temuan], [1, 1, 0], 'tanpa jenis cocok: hanya kelompok realisasi tanpa temuan');
  assert.deepStrictEqual(hasil.jenis.find((s) => s.id === 'jt-1'), { id: 'jt-1', nama: 'Isolator retak', jumlah: 3, dipetakan: true });
  assert.strictEqual(hasil.jenis.find((s) => s.id === 'jt-3').dipetakan, false);
  assert.strictEqual(hasil.tim['Inspeksi Gardu 01'], undefined, 'tim gardu tidak masuk daftar');
  assert.strictEqual(hasil.dilewati.gardu, 1);
  assert.strictEqual(hasil.dilewati.sudahTertaut, 1);
  assert.strictEqual(x.baris('c4a_laporan').length, 0);
  assert.ok(x.baris('db_temuan_inspeksi').every((t) => !t.c4a_id || t.temuan_id === 't5'));
});

test('dry-run dengan pilihan jenis: kelompok, km dari realisasi AKTIF x 0,05, alasan dilewati; tetap tidak menulis', () => {
  const x = dunia();
  pilih(x, 'jt-1, jt-2, jt-3');
  const hasil = j(x.h.migrasiC4A_({ terapkan: false }));
  assert.strictEqual(hasil.kelompok, 1);
  assert.strictEqual(hasil.temuan, 3);               // t1, t2, t3
  assert.strictEqual(hasil.km, 5);                   // (60 + 40) x 0,05; header BATAL tidak dihitung
  assert.strictEqual(hasil.uniqueidBaru, 2);         // t3 sudah punya uniqueid
  assert.deepStrictEqual([hasil.dilewati.belumDipetakan, hasil.dilewati.tanpaRealisasi, hasil.dilewati.jenisTidakDipilih], [1, 1, 1]);
  assert.strictEqual(x.baris('c4a_laporan').length, 0);
});

test('terapkan: laporan REALISASI SELESAI + c4a_id dan uniqueid pada temuan terpilih, uniqueid lama dipertahankan, antrean dijadwalkan', () => {
  const x = dunia();
  pilih(x, 'jt-1,jt-2');
  const hasil = j(x.h.migrasiC4A_({ terapkan: true }));
  assert.deepStrictEqual([hasil.selesaiKelompok, hasil.sisa], [1, 0]);
  const lap = x.baris('c4a_laporan');
  assert.strictEqual(lap.length, 1);
  assert.deepStrictEqual([lap[0].status, lap[0].status_jarak, lap[0].metode_jarak, lap[0].jarak_km, lap[0].jumlah_temuan, lap[0].dibuat_oleh, lap[0].user_id],
    ['SELESAI', 'SELESAI', 'REALISASI', 5, 3, 'MIGRASI', 'u-ins']);
  assert.match(lap[0].kode_c4a, /^C4A-16130261110001$|^C4A-16130261110\d{3}$/);
  assert.match(String(lap[0].c4a_id), /^[0-9a-f]{8}$/);
  const t = tabelTem(x);
  ['t1', 't2', 't3'].forEach((id) => { assert.strictEqual(t[id].c4a_id, lap[0].c4a_id); assert.match(String(t[id].uniqueid), /^[0-9a-f]{8}$/); });
  assert.strictEqual(t.t3.uniqueid, 'abcd1234');
  const ids = ['t1', 't2', 't3'].map((id) => t[id].uniqueid);
  assert.strictEqual(new Set(ids).size, 3);
  ['t4', 't6', 't7', 't8'].forEach((id) => assert.ok(!t[id].c4a_id, id + ' tidak boleh bertaut'));
  assert.ok(x.pemicu.some((p) => p.fn === 'sinkronUiwPemicu_' || /uiw/i.test(p.fn)), 'sinkron UIW dijadwalkan');
});

test('terapkan dua kali: tidak ada laporan atau uniqueid ganda', () => {
  const x = dunia();
  pilih(x, 'jt-1,jt-2');
  x.h.migrasiC4A_({ terapkan: true });
  const sebelum = JSON.stringify(tabelTem(x));
  const hasil = j(x.h.migrasiC4A_({ terapkan: true }));
  assert.strictEqual(hasil.kelompok, 0);
  assert.strictEqual(x.baris('c4a_laporan').length, 1);
  assert.strictEqual(JSON.stringify(tabelTem(x)), sebelum);
});

test('Hasil C4A tidak menjumlah lagi km laporan REALISASI (km tim sudah dari realisasi yang sama)', () => {
  const x = dunia();
  pilih(x, 'jt-1,jt-2');
  x.h.migrasiC4A_({ terapkan: true });
  const src = x.h.bacaSumberHasilC4a_('2026-11-01', '2026-11-30');
  assert.strictEqual(src.c4a.length, 0, 'laporan sintetis tidak muncul sebagai aktivitas pegawai C4A');
  assert.strictEqual(src.insjar.length, 2, 'realisasi tim tetap terhitung sebagai Tim Inspeksi');
});

test('pilihan menurut nama jenis temuan (huruf besar / spasi bebas); nama yang tidak cocok dilaporkan', () => {
  const x = dunia();
  pilih(x, 'ISOLATOR  retak, pohon dekat jaringan, Tidak Ada Nama');
  const hasil = j(x.h.migrasiC4A_({ terapkan: false }));
  assert.deepStrictEqual([hasil.kelompok, hasil.temuan], [1, 3]);
  assert.deepStrictEqual(hasil.jenisTakCocok, ['Tidak Ada Nama']);
});

test('tanpa Script Property: daftar bawaan Master Guswan dipakai (19 nama jenis)', () => {
  const x = dunia();
  assert.strictEqual(x.h.MIGRASI_C4A_JENIS_BAWAAN_.length, 19);
  const hasil = j(x.h.migrasiC4A_({ terapkan: false }));
  assert.deepStrictEqual([hasil.kelompok, hasil.temuan], [1, 0], 'fixture memakai jenis lain: tidak ada temuan yang cocok, kelompok hanya dari realisasi');
  assert.strictEqual(hasil.jenisTakCocok.length, 19);
});

test('jenis dikecualikan menang atas pilihan; log hanya memuat jenis dan tim yang dimigrasikan', () => {
  const x = dunia();
  x.tambah('db_temuan_inspeksi', { temuan_id: 't9', tanggal: '2026-11-10', tim: 'Budi', penyulang: 'PNY-A', section: 'ACR Palas - LBS Delas', jenis_temuan_id: 'jt-7', jenis_temuan: 'Akar Merambat', dibuat_oleh: 'u-ins' });
  x.tambah('db_temuan_inspeksi', { temuan_id: 't10', tanggal: '2026-11-10', tim: 'Budi', penyulang: 'PNY-A', section: 'ACR Palas - LBS Delas', jenis_temuan_id: 'jt-8', jenis_temuan: '1 Arrester Tidak Ada', dibuat_oleh: 'u-ins' });
  pilih(x, 'jt-1, jt-2, akar merambat, jt-8');
  const hasil = j(x.h.migrasiC4A_({ terapkan: false }));
  assert.strictEqual(hasil.temuan, 3);
  assert.strictEqual(hasil.dilewati.dikecualikan, 2);
  assert.deepStrictEqual(hasil.jenisMigrasi.map((s) => s.nama).sort(), ['Isolator retak', 'Pohon dekat jaringan']);
  assert.deepStrictEqual(hasil.timMigrasi, { 'INSPEKSI 01': 2, Hendra: 1 }, 'tim Budi hanya punya jenis yang dikecualikan');
  x.h.migrasiC4A_({ terapkan: true });
  const t = tabelTem(x);
  assert.ok(!t.t9.c4a_id && !t.t9.uniqueid && !t.t10.c4a_id && !t.t10.uniqueid, 'jenis dikecualikan tidak ditulis');
  const baris = [];
  const asli = console.log; console.log = (m) => baris.push(String(m));
  try { x.h.logMigrasiC4A_(hasil); } finally { console.log = asli; }
  const log = baris.join('\n');
  assert.match(log, /yang dimigrasikan/);
  assert.ok(!/Akar Merambat|Arrester/.test(log), 'jenis dikecualikan tidak muncul di log');
});

test('daftar bawaan: 19 jenis dipilih, 2 jenis dikecualikan', () => {
  const x = dunia();
  assert.deepStrictEqual(j(x.h.MIGRASI_C4A_KECUALI_BAWAAN_), ['Akar Merambat', '1 Arrester Tidak Ada']);
  assert.ok(!x.h.MIGRASI_C4A_JENIS_BAWAAN_.some((n) => /akar merambat|arrester/i.test(n)));
});

test('tahap 1: hanya uniqueid ditulis (tanpa c4a_id, tanpa laporan); uniqueid lama dipertahankan; jenis lain / gardu / tertaut tidak disentuh; aman diulang', () => {
  const x = dunia();
  pilih(x, 'jt-1,jt-2');
  const dry = j(x.h.migrasiC4A_({ terapkan: false, tahap: 'uniqueid' }));
  assert.strictEqual(dry.perluUniqueid, 3, 't1, t2, t7 (tanpa realisasi tetap dapat uniqueid); t3 sudah punya, jt-3 tidak dipilih');
  assert.ok(x.baris('db_temuan_inspeksi').every((t) => t.temuan_id === 't3' || t.temuan_id === 't5' || !t.uniqueid), 'dry-run tidak menulis');
  const h = j(x.h.migrasiC4A_({ terapkan: true, tahap: 'uniqueid' }));
  assert.deepStrictEqual([h.uniqueidDitulis, h.sisa], [3, 0]);
  const t = tabelTem(x);
  ['t1', 't2', 't7'].forEach((id) => { assert.match(String(t[id].uniqueid), /^[0-9a-f]{8}$/); assert.ok(!t[id].c4a_id, id + ' belum bertaut'); });
  assert.strictEqual(t.t3.uniqueid, 'abcd1234');
  ['t4', 't6', 't8'].forEach((id) => assert.ok(!t[id].uniqueid, id + ' tidak disentuh'));
  assert.strictEqual(t.t5.uniqueid, 'aaaa0002');
  assert.strictEqual(x.baris('c4a_laporan').length, 0);
  assert.strictEqual(new Set(['t1', 't2', 't3', 't7'].map((id) => t[id].uniqueid)).size, 4);
  const ulang = j(x.h.migrasiC4A_({ terapkan: true, tahap: 'uniqueid' }));
  assert.strictEqual(ulang.uniqueidDitulis, 0);
  assert.strictEqual(JSON.stringify(tabelTem(x)), JSON.stringify(t));
});

test('tahap 1 tidak membuat temuan masuk antrean wilayah (butuh c4a_id); tahap 2 yang membuatnya', () => {
  const x = dunia();
  pilih(x, 'jt-1,jt-2');
  x.h.migrasiC4A_({ terapkan: true, tahap: 'uniqueid' });
  const dasar = x.h.rencanaMigrasiC4A_({ temuan: x.baris('db_temuan_inspeksi'), realisasi: [], laporan: [], peta: {}, jenisIds: [], kecuali: [] });
  assert.strictEqual(dasar.grup.length, 0);
  const sebelum = x.baris('uiw_antrean').length;
  x.h.migrasiC4A_({ terapkan: true, tahap: 'kirim' });
  const t = tabelTem(x);
  assert.ok(t.t1.c4a_id && t.t2.c4a_id && t.t3.c4a_id);
  assert.strictEqual(x.baris('c4a_laporan').length, 1);
  assert.ok(x.baris('uiw_antrean').length >= sebelum);
});

test('tahap 2: temuan yang uniqueid-nya sudah ada di sheet Temuan wilayah dilewati (tidak ditautkan); kelompok yang kmnya sudah sama tidak diulang', () => {
  const x = dunia({ UIW_FILE_ID: 'F' });
  pilih(x, 'jt-1,jt-2');
  x.h.migrasiC4A_({ terapkan: true, tahap: 'uniqueid' });
  const id = (n) => tabelTem(x)[n].uniqueid;
  x.h.bacaIdTemuanUiw_ = () => ({ [id('t1')]: true, abcd1234: true });
  const dry = j(x.h.migrasiC4A_({ terapkan: false }));
  assert.strictEqual(dry.cekWilayah, true);
  assert.strictEqual(dry.dilewati.sudahDiWilayah, 2);
  assert.deepStrictEqual([dry.kelompok, dry.temuan], [1, 1], 'hanya t2 yang masih perlu disalin');
  x.h.migrasiC4A_({ terapkan: true, tahap: 'kirim' });
  const t = tabelTem(x);
  assert.ok(!t.t1.c4a_id && !t.t3.c4a_id, 'yang sudah di wilayah tidak ditautkan');
  assert.ok(t.t2.c4a_id);
  const lap = x.baris('c4a_laporan');
  assert.deepStrictEqual([lap.length, lap[0].jumlah_temuan, lap[0].jarak_km], [1, 1, 5]);
  x.h.bacaIdTemuanUiw_ = () => ({ [id('t1')]: true, abcd1234: true, [id('t2')]: true });
  const semua = j(x.h.migrasiC4A_({ terapkan: false }));
  assert.deepStrictEqual([semua.kelompok, semua.temuan], [0, 0]);
});

test('tahap 2 berhenti bila file wilayah tidak bisa dibaca (tidak menebak)', () => {
  const x = dunia({ UIW_FILE_ID: 'F' });
  pilih(x, 'jt-1,jt-2');
  x.h.bacaIdTemuanUiw_ = () => { throw new Error('akses file UIW'); };
  assert.throws(() => x.h.migrasiC4A_({ terapkan: true, tahap: 'kirim' }), /akses file UIW/);
  assert.strictEqual(x.baris('c4a_laporan').length, 0);
  assert.ok(!tabelTem(x).t1.c4a_id);
});

/** Tambah satu baris realisasi AKTIF ke dunia (h1). */
const tambahReal = (x, o) => x.sheets.i.insjar_realisasi.data.push(x.h.INSJAR_HEADER_.insjar_realisasi.map((k) => ({ header_id: 'h1', tanggal: '2026-11-11', ulp: 'ULP X', dibuat_oleh: 'u-ins', tim: 'INSPEKSI 01', ...o }[k] ?? '')));

test('semua realisasi masuk, juga yang tanpa temuan: laporan REALISASI per tanggal + penyulang + section, petugas dari dibuat_oleh', () => {
  const x = dunia();
  pilih(x, 'jt-1,jt-2');
  tambahReal(x, { penyulang: 'PNY-C', section: 'Sec C1', total_tiang: 20 });
  tambahReal(x, { penyulang: 'PNY-C', section: 'Sec C1', total_tiang: 10 });
  tambahReal(x, { penyulang: 'PNY-C', section: 'Sec C2', total_tiang: 40, dibuat_oleh: 'u-lain' });
  const dry = j(x.h.migrasiC4A_({ terapkan: false }));
  assert.deepStrictEqual([dry.kelompok, dry.kelompokTanpaTemuan, dry.temuan], [3, 2, 3]);
  assert.strictEqual(dry.km, 5 + 1.5 + 2);
  assert.strictEqual(x.baris('c4a_laporan').length, 0, 'dry-run tidak menulis');
  const h = j(x.h.migrasiC4A_({ terapkan: true }));
  assert.deepStrictEqual([h.selesaiKelompok, h.sisa], [3, 0]);
  const lap = Object.fromEntries(x.baris('c4a_laporan').map((l) => [l.penyulang + '|' + l.section, l]));
  assert.deepStrictEqual([lap['PNY-C|Sec C1'].jarak_km, lap['PNY-C|Sec C1'].jumlah_temuan, lap['PNY-C|Sec C1'].user_id, lap['PNY-C|Sec C1'].metode_jarak], [1.5, 0, 'u-ins', 'REALISASI']);
  assert.deepStrictEqual([lap['PNY-C|Sec C2'].jarak_km, lap['PNY-C|Sec C2'].user_id, lap['PNY-C|Sec C2'].status_jarak], [2, 'u-lain', 'SELESAI']);
  assert.strictEqual(lap['PNY-A|ACR Palas - LBS Delas'].jumlah_temuan, 3);
  assert.ok(x.baris('c4a_laporan').every((l) => /^[0-9a-f]{8}$/.test(String(l.c4a_id))));
  assert.strictEqual(new Set(x.baris('c4a_laporan').map((l) => l.c4a_id)).size, 3);
});

test('realisasi: baris tim Inspeksi Gardu, penyulang / section kosong, dan header tidak AKTIF dilewati', () => {
  const x = dunia();
  pilih(x, 'jt-1,jt-2');
  tambahReal(x, { penyulang: 'PNY-C', section: 'Sec C1', total_tiang: 20, tim: 'Inspeksi Gardu 02' });
  tambahReal(x, { penyulang: 'PNY-C', section: '', total_tiang: 20 });
  tambahReal(x, { penyulang: '', section: 'Sec C1', total_tiang: 20 });
  const dry = j(x.h.migrasiC4A_({ terapkan: false }));
  assert.strictEqual(dry.kelompok, 1, 'hanya PNY-A (header BATAL PNY-B juga tidak dihitung)');
  assert.strictEqual(dry.dilewati.realisasiTidakLengkap, 3);
});

test('realisasi bertambah sesudah laporan dibuat: km laporan diperbarui, tidak ada laporan ganda; km sama = tidak ada pekerjaan', () => {
  const x = dunia();
  pilih(x, 'jt-1,jt-2');
  x.h.migrasiC4A_({ terapkan: true });
  assert.strictEqual(j(x.h.migrasiC4A_({ terapkan: false })).kelompok, 0, 'km sama: tidak ada pekerjaan');
  tambahReal(x, { tanggal: '2026-11-10', penyulang: 'PNY-A', section: 'ACR Palas - LBS Delas', total_tiang: 20 });
  const dry = j(x.h.migrasiC4A_({ terapkan: false }));
  assert.deepStrictEqual([dry.kelompok, dry.kelompokUbahKm, dry.km], [1, 1, 0]);
  x.h.migrasiC4A_({ terapkan: true });
  const lap = x.baris('c4a_laporan');
  assert.strictEqual(lap.length, 1);
  assert.deepStrictEqual([lap[0].jarak_km, lap[0].jumlah_temuan], [6, 3], 'km = 120 tiang x 0,05; jumlah temuan tidak berlipat');
  assert.strictEqual(j(x.h.migrasiC4A_({ terapkan: false })).kelompok, 0);
});
