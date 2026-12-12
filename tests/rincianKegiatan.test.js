/** Rincian kegiatan Workplan UP3 / Har + foto ROW (permintaan Master Guswan 26 Nov 2026, plan Task 10). */
const test = require('node:test');
const assert = require('node:assert');
const { kodeError, j } = require('./gudangUji');
const { duniaC4A } = require('./duniaC4A');

const ADMIN = { role: 'ADMIN', userId: 'u-adm' };

/** Dunia ROW + Hartek palsu: tabel_ / barisInspeksi_ / masterRow_ / cfg_ ditimpa (pola tes Workplan di backend.test.js). */
function dunia() {
  const x = duniaC4A();
  const g = x.h;
  g.cfg_ = () => ({ ROW_SHEET_ID: 'r', HARTEK_SHEET_ID: 'h', ENV: 'staging' });
  g.tanggalDariKode_ = (k) => String(k).slice(0, 10);
  g.masterRow_ = () => ({ jaringan: { s1: { section: 'A - B' }, s2: { section: 'C - D' } }, jenis: [{ jenis_id: 'j1', nama: 'Rabas' }, { jenis_id: 'j2', nama: 'Tebang Sedang' }, { jenis_id: 'j3', nama: 'Tebang Besar' }] });
  const T = {
    row_Realisasi: [
      { realisasi_id: 'r1', 'Kode Pekerjaan': '2026-11-03/a', status: 'AKTIF', Penyulang: 'Bikang', Tim: 'Tim ROW 1' },
      { realisasi_id: 'r2', 'Kode Pekerjaan': '2026-11-10/b', status: 'AKTIF', Penyulang: 'Bikang', Tim: 'Tim ROW 2' },
      { realisasi_id: 'r3', 'Kode Pekerjaan': '2026-11-03/c', status: 'BATAL', Penyulang: 'Bikang', Tim: 'Tim ROW 3' },
    ],
    row_Eksekusi: [
      { eksekusi_id: 'e1', realisasi_id: 'r1', section_id: 's1', jenis_id: 'j1', status: 'AKTIF', foto_lengkap: true, 'Kode Eksekusi': 'EKS1', 'Jenis Pekerjaan': 'Rabas', 'Nomor Tiang': 'T12', 'Koordinat Pekerjaan': '-3.0, 106.5', Diameter: 10 },
      { eksekusi_id: 'e2', realisasi_id: 'r1', section_id: 's1', jenis_id: 'j2', status: 'AKTIF', foto_lengkap: true, 'Kode Eksekusi': 'EKS2', 'Jenis Pekerjaan': 'Tebang Sedang', 'Nomor Tiang': '' },
      { eksekusi_id: 'e3', realisasi_id: 'r2', section_id: 's1', jenis_id: 'j3', status: 'AKTIF', foto_lengkap: true, 'Kode Eksekusi': 'EKS3', 'Jenis Pekerjaan': 'Tebang Besar' },
      { eksekusi_id: 'e4', realisasi_id: 'r1', section_id: 's1', jenis_id: 'j1', status: 'AKTIF', foto_lengkap: false, 'Kode Eksekusi': 'EKS4' },
      { eksekusi_id: 'e5', realisasi_id: 'r3', section_id: 's2', jenis_id: 'j1', status: 'AKTIF', foto_lengkap: true, 'Kode Eksekusi': 'EKS5' },
      { eksekusi_id: 'e6', realisasi_id: 'r1', section_id: 's2', jenis_id: 'j1', status: 'AKTIF', foto_lengkap: true, 'Kode Eksekusi': 'EKS6', 'Jenis Pekerjaan': 'Rabas' },
    ],
    row_Foto: [
      { foto_id: 'f1', eksekusi_id: 'e1', slot: 'SEBELUM', status: 'AKTIF', drive_file_id: 'd1', sha256: 'aa' },
      { foto_id: 'f2', eksekusi_id: 'e1', slot: 'SESUDAH', status: 'AKTIF', drive_file_id: 'd2', sha256: 'bb' },
      { foto_id: 'f3', eksekusi_id: 'e1', slot: 'SEBELUM', status: 'AKTIF', drive_file_id: 'd3', sha256: 'cc' },   // ganti foto: terbaru menang
      { foto_id: 'f4', eksekusi_id: 'e1', slot: 'PEKERJAAN', status: 'HAPUS', drive_file_id: 'd4', sha256: 'dd' },
    ],
  };
  g.tabel_ = (_i, nama) => ({ rows: T[nama] || [] });
  const HDR = [{ header_id: 'h1', tim: 'Hartek 1', status: 'AKTIF' }, { header_id: 'h2', tim: 'Hartek 2', status: 'BATAL' }];
  const PK = [
    { pekerjaan_id: 'p1', kode_pekerjaan: 'PK1', header_id: 'h1', tanggal: '2026-11-04', penyulang: 'Tungkal', section: 'S1', pekerjaan: 'Penggantian Isolator Tumpu', jumlah_pekerjaan: 2, satuan_pekerjaan: 'Buah', kolom_gaspol: 'harkomIsolator' },
    { pekerjaan_id: 'p2', kode_pekerjaan: 'PK2', header_id: 'h1', tanggal: '2026-11-05', penyulang: 'Tungkal', section: 'S1', pekerjaan: 'Penggantian Isolator Tumpu', jumlah_pekerjaan: 1, satuan_pekerjaan: 'Buah', kolom_gaspol: 'harkomIsolator' },
    { pekerjaan_id: 'p3', kode_pekerjaan: 'PK3', header_id: 'h2', tanggal: '2026-11-05', penyulang: 'Tungkal', section: 'S1', pekerjaan: 'Penggantian Isolator Tumpu', jumlah_pekerjaan: 9, satuan_pekerjaan: 'Buah', kolom_gaspol: 'harkomIsolator' },
  ];
  g.barisInspeksi_ = (tab) => (tab === g.HARTEK_SHEET_.HEADER ? HDR : tab === g.HARTEK_SHEET_.PEKERJAAN ? PK : []);
  g.tglHartek_ = (r) => r.tanggal;
  return x;
}

const Q = (o) => ({ sumber: 'ROW', dari: '2026-11-01', sampai: '2026-11-30', ...o });

test('ROW: item = eksekusi bertanda AKTIF + foto lengkap, tim dari realisasi, section dari master; Pangkas = Rabas, Tebang = Sedang + Besar', () => {
  const x = dunia();
  const pangkas = j(x.h.getRincianKegiatan_(ADMIN, Q({ penyulang: 'Bikang', section: 'A - B', jenis: 'Pangkas' })));
  assert.deepStrictEqual(pangkas.items.map((i) => [i.id, i.tanggal, i.tim, i.jenis, i.nomorTiang]), [['e1', '2026-11-03', 'Tim ROW 1', 'Rabas', 'T12']]);
  const tebang = j(x.h.getRincianKegiatan_(ADMIN, Q({ penyulang: 'bikang ', section: 'a - b', jenis: 'Tebang' })));
  assert.deepStrictEqual(tebang.items.map((i) => [i.id, i.tim]), [['e2', 'Tim ROW 1'], ['e3', 'Tim ROW 2']]);
  assert.deepStrictEqual(j(x.h.getRincianKegiatan_(ADMIN, Q({ jenis: 'Tebang Besar' }))).items.map((i) => i.id), ['e3']);
  assert.strictEqual(pangkas.total, 1);
});

test('ROW: jumlah item sama dengan angka Workplan (getWorkplanUp3_) untuk penyulang + section + pekerjaan yang sama', () => {
  const x = dunia();
  const wp = j(x.h.getWorkplanUp3_(ADMIN, { tab: 'ROW', dari: '2026-11-01', sampai: '2026-11-30' }));
  for (const b of wp.baris) {
    const r = j(x.h.getRincianKegiatan_(ADMIN, Q({ penyulang: b.penyulang, section: b.section, jenis: b.jenis })));
    assert.strictEqual(r.items.length, b.total, `${b.penyulang} | ${b.section} | ${b.jenis}`);
  }
});

test('ROW: foto per eksekusi = foto AKTIF terbaru tiap slot, hanya yang punya file Drive', () => {
  const x = dunia();
  const e1 = j(x.h.getRincianKegiatan_(ADMIN, Q({ jenis: 'Rabas', section: 'A - B' }))).items[0];
  assert.deepStrictEqual(e1.foto.map((f) => [f.slot, f.fotoId]).sort(), [['SEBELUM', 'f3'], ['SESUDAH', 'f2']]);
});

test('HARKONS: item per pekerjaan, tim dari header AKTIF, filter nama pekerjaan atau kolom GASPOL; header BATAL tidak ikut', () => {
  const x = dunia();
  const per = j(x.h.getRincianKegiatan_(ADMIN, Q({ sumber: 'HARKONS', jenis: 'penggantian isolator tumpu' })));
  assert.deepStrictEqual(per.items.map((i) => [i.id, i.tim, i.jumlah, i.satuan, i.foto.length]), [['p1', 'Hartek 1', 2, 'Buah', 0], ['p2', 'Hartek 1', 1, 'Buah', 0]]);
  const kol = j(x.h.getRincianKegiatan_(ADMIN, Q({ sumber: 'HARKONS', kolom: 'harkomIsolator' })));
  assert.deepStrictEqual(kol.items.map((i) => i.id), ['p1', 'p2']);
  const wp = j(x.h.getWorkplanUp3_(ADMIN, { tab: 'HARKONS', dari: '2026-11-01', sampai: '2026-11-30' }));
  assert.strictEqual(wp.baris[0].total, per.items.reduce((a, i) => a + i.jumlah, 0), 'jumlah rincian = angka Workplan HARKONS');
});

test('rincian kegiatan: PETUGAS ditolak, sumber / rentang tidak sah ditolak, terpotong bila lebih dari batas', () => {
  const x = dunia();
  assert.strictEqual(kodeError(() => x.h.getRincianKegiatan_({ role: 'PETUGAS' }, Q({}))), 'AKSES_DITOLAK');
  assert.strictEqual(kodeError(() => x.h.getRincianKegiatan_(ADMIN, Q({ sumber: 'XX' }))), 'FORMAT_SALAH');
  assert.strictEqual(kodeError(() => x.h.getRincianKegiatan_(ADMIN, Q({ dari: '2026-11-30', sampai: '2026-11-01' }))), 'TANGGAL_DI_LUAR_BATAS');
  assert.strictEqual(kodeError(() => x.h.getRincianKegiatan_(ADMIN, Q({ dari: '2026-01-01', sampai: '2026-12-31' }))), 'TANGGAL_DI_LUAR_BATAS');
  x.h.RINCIAN_KEGIATAN_MAKS_ = 1;
  const p = j(x.h.getRincianKegiatan_(ADMIN, Q({})));
  assert.deepStrictEqual([p.items.length, p.total, p.terpotong], [1, 4, true]);
});

test('getFotoKegiatan_: foto AKTIF dibaca terverifikasi sha256 lewat Drive; id tidak dikenal / dihapus = FOTO_TIDAK_ADA; PETUGAS ditolak', () => {
  const x = dunia();
  const dipanggil = [];
  x.h.bytesFotoTerverifikasi_ = (fileId, sha) => { dipanggil.push([fileId, sha]); return { bytes: [1, 2, 3], sha256: sha }; };
  x.h.Utilities = { base64Encode: () => 'AQID' };
  const UUID = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  x.h.tabel_ = ((asli) => (i, nama) => (nama === 'row_Foto'
    ? { rows: [{ foto_id: UUID(1), eksekusi_id: 'e1', slot: 'SESUDAH', status: 'AKTIF', drive_file_id: 'd9', sha256: 'zz' }, { foto_id: UUID(2), eksekusi_id: 'e1', slot: 'SEBELUM', status: 'HAPUS', drive_file_id: 'd8', sha256: 'yy' }] }
    : asli(i, nama)))(x.h.tabel_);
  const r = j(x.h.getFotoKegiatan_(ADMIN, { fotoId: UUID(1) }));
  assert.deepStrictEqual([r.fotoId, r.slot, r.mime, r.data, r.ukuranByte], [UUID(1), 'SESUDAH', 'image/jpeg', 'AQID', 3]);
  assert.deepStrictEqual(dipanggil, [['d9', 'zz']]);
  assert.strictEqual(kodeError(() => x.h.getFotoKegiatan_(ADMIN, { fotoId: UUID(2) })), 'FOTO_TIDAK_ADA');
  assert.strictEqual(kodeError(() => x.h.getFotoKegiatan_(ADMIN, { fotoId: UUID(3) })), 'FOTO_TIDAK_ADA');
  assert.strictEqual(kodeError(() => x.h.getFotoKegiatan_({ role: 'PETUGAS' }, { fotoId: UUID(1) })), 'AKSES_DITOLAK');
});
