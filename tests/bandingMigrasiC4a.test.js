/** Banding migrasi C4A: sasaran migrasi vs file wilayah (permintaan Master Guswan 29 Nov 2026). */
const test = require('node:test');
const assert = require('node:assert');
const { j } = require('./gudangUji');
const { duniaC4A } = require('./duniaC4A');

/** Sama dengan dunia uji migrasi: 1 header AKTIF + realisasi 100 tiang (5 km) PNY-A, beberapa temuan lama. */
function dunia(props) {
  const x = duniaC4A({ props });
  x.sheets.i.insjar_header.data.push(x.h.INSJAR_HEADER_.insjar_header.map((k) => ({ header_id: 'h1', status: 'AKTIF', tanggal: '2026-11-10' }[k] ?? '')));
  const real = (o) => x.sheets.i.insjar_realisasi.data.push(x.h.INSJAR_HEADER_.insjar_realisasi.map((k) => ({ header_id: 'h1', tanggal: '2026-11-10', penyulang: 'PNY-A', section: 'ACR Palas - LBS Delas', ...o }[k] ?? '')));
  real({ total_tiang: 60 });
  real({ total_tiang: 40 });
  const tem = (id, o) => x.tambah('db_temuan_inspeksi', { temuan_id: id, tanggal: '2026-11-10', tim: 'INSPEKSI 01', penyulang: 'PNY-A', section: 'ACR Palas - LBS Delas',
    jenis_temuan_id: 'jt-1', jenis_temuan: 'Isolator retak', dibuat_oleh: 'u-ins', ...o });
  tem('t1', {});
  tem('t2', { tim: 'Hendra', jenis_temuan_id: 'jt-2', jenis_temuan: 'Pohon dekat jaringan' });
  tem('t3', { uniqueid: 'abcd1234' });
  tem('t4', { tim: 'Inspeksi Gardu 01' });
  tem('t5', { c4a_id: 'aaaa0001', uniqueid: 'aaaa0002' });
  tem('t6', { jenis_temuan_id: 'jt-3', jenis_temuan: 'Bentang kendur' });
  tem('t7', { penyulang: 'PNY-B', section: 'GH Toboali' });
  tem('t8', { jenis_temuan_id: 'jt-9', jenis_temuan: 'Lain' });
  return x;
}
const pilih = (x, ids) => x.h.PropertiesService.getScriptProperties().setProperty('MIGRASI_C4A_JENIS', ids);

const peta = { 'jt-1': { kode: 'A3', kategori: 'Komponen', temuan: 'Isolator Tumpu' }, 'jt-2': { kode: 'C1', kategori: 'Pohon', temuan: 'Rabas' } };
const temuanUji = (o) => ({ temuan_id: 'x', kode_temuan: 'K', tanggal: '2026-11-10', tim: 'Tim A', penyulang: 'PNY-A', section: 'S', jenis_temuan_id: 'jt-1', jenis_temuan: 'Isolator retak', ...o });
const wilayahKosong = () => ({ temuan: {}, inspeksi: {}, kms: {} });

test('mode lokal: hitung sasaran dan kategori tanpa membaca file wilayah', () => {
  const x = dunia();
  pilih(x, 'jt-1,jt-2');
  const h = j(x.h.bandingkanMigrasiC4A_({ wilayah: false }));
  assert.deepStrictEqual([h.fileDibaca, h.wilayahDicek, h.sasaran], [false, false, 5], 't1, t2, t3, t5, t7 jadi sasaran');
  assert.deepStrictEqual([h.temuan.belumUniqueid, h.temuan.belumTertaut, h.temuan.tertaut], [3, 1, 1], 't5 sudah c4a_id');
  assert.deepStrictEqual(h.dilewati, { gardu: 1, batal: 0, dikecualikan: 0, jenisTidakDipilih: 2, belumDipetakan: 0 });
  assert.deepStrictEqual([h.kelompok.total, h.kelompok.laporanAda, h.kelompok.laporanTidakAda, h.kelompok.kmLokal], [1, 0, 1, 5]);
  assert.strictEqual(h.contoh.belumUniqueid.map((c) => c.temuanId).sort().join(','), 't1,t2,t7');
});

test('sesudah migrasi tahap 1 + 2 (mode lokal): semua punya uniqueid dan laporan migrasi ada', () => {
  const x = dunia();
  pilih(x, 'jt-1,jt-2');
  x.h.migrasiC4A_({ terapkan: true, tahap: 'uniqueid' });
  assert.strictEqual(j(x.h.bandingkanMigrasiC4A_({ wilayah: false })).temuan.belumUniqueid, 0);
  x.h.migrasiC4A_({ terapkan: true, tahap: 'kirim' });
  const h = j(x.h.bandingkanMigrasiC4A_({ wilayah: false }));
  assert.strictEqual(h.temuan.belumUniqueid, 0);
  assert.strictEqual(h.temuan.tertaut, 4, 't1, t2, t3, t5 bertaut; t7 tanpa realisasi tetap belum tertaut');
  assert.strictEqual(h.temuan.belumTertaut, 1);
  assert.deepStrictEqual([h.kelompok.laporanAda, h.kelompok.laporanTidakAda], [1, 0]);
});

test('banding dengan file wilayah: terkirim / beda induk / belum terkirim / hilang / tanpa tautan / belum uniqueid', () => {
  const x = dunia();
  const wilayah = { temuan: { aaaaaaaa: 'c0000001', bbbbbbbb: 'c-lain', cccccccc: 'c0000003', ffffffff: 'c-9' },
    inspeksi: { c0000001: true, 'c-lain': true, c0000003: true }, kms: {} };
  const h = j(x.h.bandingMigrasiC4A_({
    temuan: [
      temuanUji({ temuan_id: 'a', uniqueid: 'aaaaaaaa', c4a_id: 'c0000001' }),
      temuanUji({ temuan_id: 'b', uniqueid: 'bbbbbbbb', c4a_id: 'c0000002' }),
      temuanUji({ temuan_id: 'c', uniqueid: 'CCCCCCCC', c4a_id: "'c0000003'" }),   // huruf besar + kutip teks: tetap cocok
      temuanUji({ temuan_id: 'd', uniqueid: 'dddddddd', c4a_id: 'c0000004' }),
      temuanUji({ temuan_id: 'e', uniqueid: 'eeeeeeee', c4a_id: 'c0000005' }),
      temuanUji({ temuan_id: 'f', uniqueid: 'ffffffff' }),
      temuanUji({ temuan_id: 'g', c4a_id: 'c0000006' }),
      temuanUji({ temuan_id: 'h', uniqueid: 'abababab' })
    ],
    realisasi: [], laporan: [], peta, jenisIds: ['jt-1'], kecuali: [],
    antrean: [{ jenis: 'TEMUAN', kunci: 'dddddddd', status: 'TERKIRIM' }], wilayah
  }));
  assert.strictEqual(h.sasaran, 8);
  assert.deepStrictEqual([h.temuan.terkirim, h.temuan.bedaInduk, h.temuan.belumTerkirim, h.temuan.hilangDiWilayah,
    h.temuan.sudahDiWilayahTanpaTautan, h.temuan.belumUniqueid, h.temuan.belumTertaut], [2, 1, 1, 1, 1, 1, 1]);
  assert.strictEqual(h.contoh.bedaInduk[0].indukWilayah, 'c-lain');
  assert.strictEqual(h.contoh.terkirim.find((c) => c.temuanId === 'c').indukWilayah, 'c0000003');
});

test('kelompok: KMS sama / beda, Inspeksi belum ada, dan laporan migrasi belum ada', () => {
  const realisasi = [{ tanggal: '2026-11-10', penyulang: 'PNY-A', section: 'S', total_tiang: 60, tim: 'Tim A' },
    { tanggal: '2026-11-10', penyulang: 'PNY-A', section: 'S', total_tiang: 40, tim: 'Tim A' },
    { tanggal: '2026-11-10', penyulang: 'PNY-B', section: 'T', total_tiang: 20, tim: 'Tim A' }];
  const lap = { tanggal: '2026-11-10', penyulang: 'PNY-A', section: 'S', c4a_id: 'c0000001', jarak_km: 5, dibuat_oleh: 'MIGRASI' };
  const dasar = { temuan: [], realisasi, laporan: [lap], peta, jenisIds: ['jt-1'], kecuali: [] };
  const x = dunia();
  const cocok = j(x.h.bandingMigrasiC4A_({ ...dasar, wilayah: { temuan: {}, inspeksi: { c0000001: true }, kms: { c0000001: 5 } } }));
  assert.deepStrictEqual([cocok.kelompok.total, cocok.kelompok.laporanAda, cocok.kelompok.laporanTidakAda], [2, 1, 1], 'PNY-B belum punya laporan');
  assert.deepStrictEqual([cocok.kelompok.kmsSama, cocok.kelompok.kmsBeda, cocok.kelompok.kmsTidakAda, cocok.kelompok.inspeksiTidakAda], [1, 0, 0, 0]);
  assert.deepStrictEqual([cocok.kelompok.kmLokal, cocok.kelompok.kmWilayah], [6, 5], 'km lokal 3 + 1,5 + 1');
  assert.strictEqual(cocok.contohKelompok.length, 1);
  assert.match(cocok.contohKelompok[0].catatan, /laporan migrasi belum ada/);
  const beda = j(x.h.bandingMigrasiC4A_({ ...dasar, wilayah: { temuan: {}, inspeksi: {}, kms: { c0000001: 6 } } }));
  assert.deepStrictEqual([beda.kelompok.kmsBeda, beda.kelompok.inspeksiTidakAda], [1, 1]);
  const catatan = beda.contohKelompok.find((c) => c.c4aId === 'c0000001').catatan;
  assert.match(catatan, /KMS 6 != 5/);
  assert.match(catatan, /Inspeksi belum ada/);
});

test('I/O: file wilayah dibaca lewat bacaWilayahUiw_ (satu kali) bila UIW_FILE_ID ada; bisa dimatikan lewat opsi', () => {
  const x = dunia({ UIW_FILE_ID: 'F' });
  pilih(x, 'jt-1,jt-2');
  let dipanggil = 0;
  x.h.bacaWilayahUiw_ = () => { dipanggil++; return { temuan: { abcd1234: 'c0000001' }, inspeksi: {}, kms: {} }; };
  x.h.bacaIdTemuanUiw_ = () => ({});
  x.h.migrasiC4A_({ terapkan: true, tahap: 'uniqueid' });
  const h = j(x.h.bandingkanMigrasiC4A_({}));
  assert.deepStrictEqual([h.fileDibaca, h.wilayahDicek, dipanggil], [true, true, 1]);
  assert.strictEqual(h.temuan.sudahDiWilayahTanpaTautan, 1, 't3 uniqueid-nya sudah ada di wilayah, lokal belum tertaut');
  const lokal = j(x.h.bandingkanMigrasiC4A_({ wilayah: false }));
  assert.deepStrictEqual([lokal.fileDibaca, dipanggil], [false, 1], 'mode lokal tidak membaca file');
  assert.throws(() => dunia().h.bandingkanMigrasiC4A_({ wilayah: true }), /UIW_FILE_ID/, 'minta wilayah tanpa file = galat');
});

test('kelompok tanpa baris Inspeksi: alasan diambil dari status + kolom bantu antrean INSPEKSI, termasuk yang belum punya baris antrean', () => {
  const x = dunia();
  const realisasi = [{ tanggal: '2026-11-10', penyulang: 'PNY-A', section: 'S', total_tiang: 40, tim: 'Tim A' },
    { tanggal: '2026-11-10', penyulang: 'PNY-B', section: 'T', total_tiang: 20, tim: 'Tim A' }];
  const lap = (id) => ({ tanggal: '2026-11-10', penyulang: 'PNY-A', section: 'S', c4a_id: id, jarak_km: 2, dibuat_oleh: 'MIGRASI', user_id: 'u-x' });
  const lapB = { tanggal: '2026-11-10', penyulang: 'PNY-B', section: 'T', c4a_id: 'c0000002', jarak_km: 1, dibuat_oleh: 'MIGRASI', user_id: 'u-y' };
  const orang = { 'u-x': { nama: '', username: '16130.insjar09', tim: 'Inspeksi Jaringan', tim_id: 'tim-i1' }, 'u-y': { nama: 'Budi', username: 'budi', tim: '', tim_id: '' } };
  const h = j(x.h.bandingMigrasiC4A_({ temuan: [], realisasi, laporan: [lap('c0000001'), lapB], peta, jenisIds: ['jt-1'], kecuali: [], orang,
    antrean: [{ jenis: 'INSPEKSI', kunci: 'c0000001', status: 'PERLU_DATA', bantu: 'kolom Petugas kosong' },
      { jenis: 'KMS', kunci: 'c0000001', status: 'TERKIRIM', bantu: '' }],
    wilayah: { temuan: {}, inspeksi: {}, kms: { c0000001: 2, c0000002: 1 } } }));
  assert.strictEqual(h.kelompok.inspeksiTidakAda, 2);
  assert.strictEqual(h.kelompok.inspeksiTanpaAntrean, 1);
  assert.deepStrictEqual(h.antreanInspeksi, { 'PERLU_DATA · kolom Petugas kosong': 1, 'belum masuk antrean': 1 });
  assert.deepStrictEqual(h.petugasKosong.map((p) => [p.user_id, p.username, p.tim, p.kelompok]), [['u-x', '16130.insjar09', 'Inspeksi Jaringan', 1]], 'hanya user_id tanpa nama');
  const catatan = h.contohKelompok.find((c) => c.c4aId === 'c0000001').catatan;
  assert.match(catatan, /antrean PERLU_DATA · kolom Petugas kosong/);
  const baris = [];
  const asli = console.log; console.log = (m) => baris.push(String(m));
  try { x.h.logBandingMigrasiC4A_({ ...h, fileDibaca: true }); } finally { console.log = asli; }
  assert.match(baris.join('\n'), /Alasan baris Inspeksi belum ada/);
});

test('log ringkas: kategori, contoh, kelompok, dan alasan dilewati', () => {
  const x = dunia();
  pilih(x, 'jt-1,jt-2');
  const h = j(x.h.bandingkanMigrasiC4A_({ wilayah: false }));
  const baris = [];
  const asli = console.log; console.log = (m) => baris.push(String(m));
  try { x.h.logBandingMigrasiC4A_(h); } finally { console.log = asli; }
  const log = baris.join('\n');
  assert.match(log, /LOKAL saja/);
  assert.match(log, /belumUniqueid/);
  assert.match(log, /t1 \|/);
  assert.match(log, /Dilewati/);
});

test('petaOrangC4A_: user_id -> nama / username / tim; db_Tim tidak ada = tim kosong (tidak galat)', () => {
  const x = dunia();
  const p = j(x.h.petaOrangC4A_());
  assert.deepStrictEqual(p['u-adm'], { nama: 'Admin Utama', username: '16130.admin', tim_id: '', tim: '' });
});

test('ADMIN_bandingkanMigrasiC4A menjaga pemilik dulu', () => {
  const x = dunia();
  x.h.pastikanPemilik_ = () => { throw new Error('bukan pemilik'); };
  assert.throws(() => x.h.ADMIN_bandingkanMigrasiC4A(), /bukan pemilik/);
});
