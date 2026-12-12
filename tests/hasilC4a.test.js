/** Menu C4A: hasil C4A + tim inspeksi, cakupan aset, tindak lanjut (spec 2026-11-26-menu-c4a-hasil-design.md). */
const test = require('node:test');
const assert = require('node:assert');
const { kodeError, j } = require('./gudangUji');
const { duniaC4A } = require('./duniaC4A');

const SRC = () => ({
  aset: [{ penyulang: 'Bikang', km: 40 }, { penyulang: 'TUNGKAL', km: 10 }, { penyulang: 'Mawar', km: 20 }],
  c4a: [
    { penyulang: 'BIKANG', section: 'S2', tanggal: '2026-11-22', siapa: 'Hendra', km: 6, temuan: 3 },
    { penyulang: 'bikang ', section: 'S2', tanggal: '2026-11-10', siapa: 'Rudi', km: 2, temuan: 1 },
    { penyulang: 'Bikang', section: 'S1', tanggal: '2026-10-09', siapa: 'Hendra', km: 3, temuan: 0 },
  ],
  insjar: [
    { penyulang: 'Bikang', section: 'S2', tanggal: '2026-11-22', siapa: 'INSPEKSI 01', tiang: 100, temuan: 4 },
    { penyulang: 'Tungkal', section: 'S1', tanggal: '2026-08-30', siapa: 'INSPEKSI 02', tiang: 40, temuan: 1 },
  ],
  temuan: [
    { penyulang: 'Bikang', section: 'S2', status: '' }, { penyulang: 'Bikang', section: 'S2', status: 'DIKERJAKAN' },
    { penyulang: 'Bikang', section: 'S2', status: 'SELESAI' }, { penyulang: 'Bikang', section: 'S1', status: 'TERKIRIM' },
    { penyulang: 'Kota', section: 'X', status: '' },
  ],
  urutan: { 'bikang|s1': 1, 'bikang|s2': 2 },
  master: [
    { penyulang: 'Bikang', section: 'S1' }, { penyulang: 'Bikang', section: 'S2' }, { penyulang: 'Tungkal', section: 'S1' },
    { penyulang: 'Mawar', section: 'S1' }, { penyulang: 'Kota', section: 'X' },
  ],
});

test('susunHasilC4a_: km gabungan C4A + tiang x 0,05, persen dari aset, section urut nomor, penyulang tanpa aktivitas tetap tampil', () => {
  const r = j(duniaC4A().h.susunHasilC4a_(SRC()));
  assert.deepStrictEqual(r.penyulang.map((p) => p.nama), ['Bikang', 'Kota', 'Mawar', 'Tungkal']);
  const b = r.penyulang[0];
  assert.deepStrictEqual([b.asetKm, b.c4aKm, b.timKm, b.tiang], [40, 11, 5, 100]);
  assert.deepStrictEqual(b.section.map((s) => [s.nama, s.nomor]), [['S1', 1], ['S2', 2]]);
  const mawar = r.penyulang.find((p) => p.nama === 'Mawar');
  assert.deepStrictEqual([mawar.c4aKm, mawar.timKm, mawar.akhir, mawar.section.map((x) => x.nama)], [0, 0, '', ['S1']]);
  assert.strictEqual(r.penyulang.find((p) => p.nama === 'Kota').asetKm, 0, 'penyulang hanya dari temuan: tanpa aset');
  assert.strictEqual(r.asetKm, 70);
});

test('susunHasilC4a_: tanggal terakhir + pekerjaan bulan terakhir (tanggal, siapa, jenis, km), terbaru dulu', () => {
  const r = j(duniaC4A().h.susunHasilC4a_(SRC()));
  const b = r.penyulang[0], s2 = b.section[1], s1 = b.section[0];
  assert.deepStrictEqual([b.akhir, s2.akhir, s1.akhir], ['2026-11-22', '2026-11-22', ''], 'terakhir diinspeksi hanya dari tim inspeksi (laporan C4A tidak dihitung)');
  assert.deepStrictEqual(s2.aktivitas.map((a) => [a.tanggal, a.siapa, a.jenis, a.km]),
    [['2026-11-22', 'INSPEKSI 01', 'Tim Inspeksi', 5]]);
  assert.deepStrictEqual(s1.aktivitas.map((a) => a.tanggal), [], 'aktivitas C4A tidak masuk daftar bulan terakhir');
});

test('susunHasilC4a_: temuan per status (baru / on progress / selesai) per section dan penyulang', () => {
  const r = j(duniaC4A().h.susunHasilC4a_(SRC()));
  const b = r.penyulang[0];
  assert.deepStrictEqual([b.temuan.baru, b.temuan.onProgress, b.temuan.selesai], [1, 2, 1]);
  assert.deepStrictEqual(b.section[1].temuan, { baru: 1, onProgress: 1, selesai: 1 });
  assert.deepStrictEqual(r.penyulang.find((p) => p.nama === 'Kota').temuan, { baru: 1, onProgress: 0, selesai: 0 });
});

test('susunHasilC4a_: ringkasan per pegawai dan tim (laporan, km, tiang, temuan, terakhir) urut km terbesar; rincian per section', () => {
  const r = j(duniaC4A().h.susunHasilC4a_(SRC()));
  assert.deepStrictEqual(r.orang.map((o) => [o.siapa, o.jenis, o.laporan, o.km, o.tiang, o.temuan, o.terakhir]),
    [['Hendra', 'C4A', 2, 9, 0, 3, '2026-11-22'], ['INSPEKSI 01', 'Tim Inspeksi', 1, 5, 100, 4, '2026-11-22'], ['Rudi', 'C4A', 1, 2, 0, 1, '2026-11-10'], ['INSPEKSI 02', 'Tim Inspeksi', 1, 2, 40, 1, '2026-08-30']]);
  assert.deepStrictEqual(r.penyulang[0].section[1].orang.map((o) => [o.siapa, o.laporan, o.km]), [['Hendra', 1, 6], ['INSPEKSI 01', 1, 5], ['Rudi', 1, 2]]);
});

test('susunHasilC4a_: masukan kosong aman', () => {
  const r = j(duniaC4A().h.susunHasilC4a_({ aset: [], c4a: [], insjar: [], temuan: [], urutan: {} }));
  assert.deepStrictEqual([r.penyulang.length, r.orang.length, r.asetKm], [0, 0, 0]);
});

test('getHasilC4a_: admin saja, rentang sah; membaca laporan C4A nyata (jarak, pegawai dari db_Users) dari sheet', () => {
  const x = duniaC4A();
  assert.strictEqual(kodeError(() => x.h.getHasilC4a_(x.petugas, { dari: '2026-11-01', sampai: '2026-11-15' })), 'AKSES_DITOLAK');
  assert.strictEqual(kodeError(() => x.h.getHasilC4a_(x.admin, { dari: '2026-11-15', sampai: '2026-11-01' })), 'TANGGAL_DI_LUAR_BATAS');
  x.h.cfg_ = ((asli) => () => ({ ...asli(), SISI_ITB_SHEET_ID: '' }))(x.h.cfg_);
  const c = x.buka();
  x.tutup(c.c4aId);
  x.ubah('c4a_laporan', 0, { jarak_km: 4.2 });
  x.temuan(c.c4aId, { jenisTemuanId: 'jt-1' });
  const r = j(x.h.getHasilC4a_(x.admin, { dari: '2026-11-01', sampai: '2026-11-30' }));
  const p = r.penyulang.find((q) => q.nama === 'Pny-A');
  assert.deepStrictEqual([p.c4aKm, p.section[0].aktivitas.length], [4.2, 0], 'laporan C4A tidak masuk daftar aktivitas inspeksi');
  assert.strictEqual(r.orang[0].siapa, 'Admin Utama');
});

test('hcKaliInspeksi_: tanggal pertama = 1; berikutnya +1 hanya bila lewat 6 bulan dari inspeksi yang terhitung; urutan masukan bebas, tanggal ganda satu', () => {
  const h = duniaC4A().h;
  const k = (...t) => h.hcKaliInspeksi_(t);
  assert.strictEqual(k(), 0);
  assert.strictEqual(k('2026-03-01'), 1);
  assert.strictEqual(k('2026-01-10', '2026-03-01', '2026-07-10'), 1, '6 bulan tepat belum melewati');
  assert.strictEqual(k('2026-07-11', '2026-01-10', '2026-03-01', '2026-07-10', '2026-07-11'), 2);
  assert.strictEqual(k('2026-01-10', '2026-07-11', '2027-02-01'), 3, 'batas dihitung dari inspeksi yang terhitung, bukan dari yang terakhir');
  assert.strictEqual(k('2026-08-31', '2027-02-28'), 1, 'akhir bulan: 31 Agu + 6 bulan = 28 Feb, belum melewati');
  assert.strictEqual(k('2026-08-31', '2027-03-01'), 2);
});

test('susunHasilC4a_: kali inspeksi dihitung dari tanggal tim inspeksi jaringan saja (bukan C4A), per section dan per penyulang', () => {
  const src = SRC();
  src.insjar.push({ penyulang: 'Bikang', section: 'S1', tanggal: '2026-02-03', siapa: 'INSPEKSI 01', tiang: 10, temuan: 0 }, { penyulang: 'Bikang', section: 'S2', tanggal: '2026-06-01', siapa: 'INSPEKSI 01', tiang: 5, temuan: 0 });
  const r = j(duniaC4A().h.susunHasilC4a_(src));
  const b = r.penyulang.find((p) => p.nama === 'Bikang');
  assert.strictEqual(b.kali, 1, 'penyulang: realisasi 0,5 + 0,25 + 5 km = 5,75 belum melebihi aset 40 km = 1 putaran');
  assert.deepStrictEqual(b.section.map((s) => [s.nama, s.kali]), [['S1', 1], ['S2', 1]]);
  assert.strictEqual(r.penyulang.find((p) => p.nama === 'Mawar').kali, 0);
  assert.strictEqual(r.penyulang.find((p) => p.nama === 'Kota').kali, 0, 'C4A saja tidak menambah kali inspeksi');
});

test('susunHasilC4a_: section hanya dari db_Jaringan; realisasi inspeksi yang section-nya tidak ada di master dibuang, nama dicocokkan tanpa beda huruf/spasi', () => {
  const src = SRC();
  src.insjar.push({ penyulang: ' bikang', section: 's2 ', tanggal: '2026-11-23', siapa: 'INSPEKSI 03', tiang: 10, temuan: 0 });
  src.insjar.push({ penyulang: 'Bikang', section: 'SECTION BARU', tanggal: '2026-11-23', siapa: 'INSPEKSI 03', tiang: 77, temuan: 0 });
  const r = j(duniaC4A().h.susunHasilC4a_(src));
  const b = r.penyulang.find((p) => p.nama === 'Bikang');
  assert.deepStrictEqual(b.section.map((s) => s.nama), ['S1', 'S2']);
  assert.strictEqual(b.section.find((s) => s.nama === 'S2').tiang, 110);
  assert.ok(!r.penyulang.some((p) => p.section.some((s) => s.nama === 'SECTION BARU')));
});

test('hcKaliPutaran_ (v1.0.95): x diinspeksi per penyulang = putaran; tiap kali realisasi kumulatif melebihi aset masuk putaran berikutnya', () => {
  const h = duniaC4A().h;
  assert.strictEqual(h.hcKaliPutaran_([], 40), 0);
  assert.strictEqual(h.hcKaliPutaran_([{ tanggal: '2026-01-01', km: 10 }], 40), 1);
  assert.strictEqual(h.hcKaliPutaran_([{ tanggal: '2026-01-01', km: 30 }, { tanggal: '2026-02-01', km: 15 }], 40), 2, 'melebihi 40 km = putaran 2, sisa 5 dibawa');
  assert.strictEqual(h.hcKaliPutaran_([{ tanggal: '2026-02-01', km: 15 }, { tanggal: '2026-01-01', km: 30 }], 40), 2, 'urut tanggal, bukan urut masukan');
  assert.strictEqual(h.hcKaliPutaran_([{ tanggal: '2026-01-01', km: 100 }], 40), 3, 'lompatan lebih dari satu putaran');
  assert.strictEqual(h.hcKaliPutaran_([{ tanggal: '2026-01-01', km: 10 }], 0), 1, 'tanpa aset = 1 putaran');
});

test('susunHasilC4a_: pekerjaan pegawai pada bulan terakhir (laporan C4A) tersedia untuk popup, terpisah dari tim inspeksi', () => {
  const r = j(duniaC4A().h.susunHasilC4a_(SRC()));
  const b = r.penyulang.find((p) => p.nama === 'Bikang');
  const s2 = b.section.find((x) => x.nama === 'S2');
  assert.deepStrictEqual(s2.aktivitasPegawai.map((a) => [a.tanggal, a.siapa]), [['2026-11-22', 'Hendra'], ['2026-11-10', 'Rudi']].filter((x) => x[0].slice(0, 7) === '2026-11'));
  assert.deepStrictEqual(b.aktivitasPegawai.map((a) => a.siapa), ['Hendra', 'Rudi'], 'penyulang: bulan terakhir pegawai dari semua section');
});
