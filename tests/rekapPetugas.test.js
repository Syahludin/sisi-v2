// Rekap Laporan Petugas (0807): rentang tanggal, rekap ROW/Hartek/Inspeksi, rekap temuan per objek, dan detail temuan.
const test = require('node:test');
const assert = require('node:assert');
const { buatKonteks } = require('./harness');
const { sheetPalsu, kodeError, j } = require('./gudangUji');

const PROPS = {
  ENV: 'staging', MASTER_SHEET_ID: 'm', AUTH_SHEET_ID: 'a', KODE_ULP: '16130', ADMIN_EMAIL: 'x@y.z',
  ROW_SHEET_ID: 'rw', HARTEK_SHEET_ID: 'hk', INSJAR_SHEET_ID: 'ij', INSDU_SHEET_ID: 'idu', TEMUAN_SHEET_ID: 'tm',
};

function dunia(props = PROPS) {
  const g = buatKonteks(props);
  const log = [];
  const buat = sheetPalsu(log);
  const sk = g.skemaHeader_();
  const sheets = {};
  ['rw', 'hk', 'ij', 'idu', 'tm'].forEach((k) => { sheets[k] = {}; });

  // bikin tabel dari daftar kolom skema, lalu isi baris sesuai nama kolom
  const tabel = (gudang, nama, kolom) => {
    sheets[gudang][nama] = buat(nama, [kolom.slice()]);
  };
  const isi = (gudang, nama, kolom, baris) => {
    const arr = new Array(kolom.length).fill('');
    Object.keys(baris).forEach((k) => { const i = kolom.indexOf(k); if (i >= 0) arr[i] = baris[k]; });
    sheets[gudang][nama].data.push(arr);
  };

  const ROW_H = sk.ROW_SHEET_ID.row_Header, ROW_E = sk.ROW_SHEET_ID.row_Eksekusi;
  const HARTEK_H = g.HARTEK_HEADER_.db_Hartek_Header, HARTEK_PG = g.HARTEK_HEADER_.db_Hartek_PenyulangGardu;
  const HARTEK_K = g.HARTEK_HEADER_.db_Hartek_Pekerjaan, HARTEK_M = g.HARTEK_HEADER_.db_Hartek_Material;
  const IJ_H = g.INSJAR_HEADER_.insjar_header, IJ_R = g.INSJAR_HEADER_.insjar_realisasi;
  const IDS = g.headerInsDu_();
  const ID_H = IDS.db_insdu_header, ID_R = IDS.db_insdu_realisasi, ID_U = IDS.db_insdu_pengukuran;
  const T_T = g.TEMUAN_HEADER_.db_temuan_inspeksi, T_L = g.TEMUAN_HEADER_.db_temuan_tindak_lanjut;

  tabel('rw', 'row_Header', ROW_H); tabel('rw', 'row_Eksekusi', ROW_E);
  tabel('hk', 'db_Hartek_Header', HARTEK_H); tabel('hk', 'db_Hartek_PenyulangGardu', HARTEK_PG);
  tabel('hk', 'db_Hartek_Pekerjaan', HARTEK_K); tabel('hk', 'db_Hartek_Material', HARTEK_M);
  tabel('ij', 'insjar_header', IJ_H); tabel('ij', 'insjar_realisasi', IJ_R);
  tabel('idu', 'db_insdu_header', ID_H); tabel('idu', 'db_insdu_realisasi', ID_R); tabel('idu', 'db_insdu_pengukuran', ID_U);
  tabel('tm', 'db_temuan_inspeksi', T_T); tabel('tm', 'db_temuan_tindak_lanjut', T_L);

  g.SpreadsheetApp = { openById: (id) => ({ getSheetByName: (n) => (sheets[id] || {})[n], insertSheet: (n) => { sheets[id][n] = buat(n, [[]]); return sheets[id][n]; } }) };

  const tgl = '2026-12-09';
  // ROW: ROW 01 lengkap (km akhir), ROW 02 belum
  isi('rw', 'row_Header', ROW_H, { 'Kode Header': 'R-001', Tanggal: tgl, Tim: 'ROW 01', status: 'AKTIF', 'KM Awal': 10, 'KM Akhir': 40, 'TimeStamp Update': tgl + 'T10:00:00Z' });
  isi('rw', 'row_Header', ROW_H, { 'Kode Header': 'R-002', Tanggal: tgl, Tim: 'ROW 02', status: 'AKTIF', 'KM Awal': 0, 'TimeStamp Update': tgl + 'T11:00:00Z' });
  isi('rw', 'row_Eksekusi', ROW_E, { Tanggal: tgl, Tim: 'ROW 01', Penyulang: 'TOBOALI 1', Section: 'TJR', 'Kode Pekerjaan': 'RP-1', 'Kode Eksekusi': 'ROW-TJR.001', 'Jenis Pekerjaan': 'Tebang Sedang', Diameter: 38, 'Nomor Tiang': 'TJR.005', 'Input Oleh': 'Rahmat', Timestamp: tgl + 'T09:30:00Z', temuan_id: 'tm-1' });
  isi('rw', 'row_Eksekusi', ROW_E, { Tanggal: tgl, Tim: 'ROW 01', Penyulang: 'TOBOALI 1', Section: 'KRA', 'Kode Eksekusi': 'ROW-KRA.002', 'Jenis Pekerjaan': 'Rabas', 'Nomor Tiang': 'KRA.001', 'Input Oleh': 'Rahmat', Timestamp: tgl + 'T10:20:00Z' });

  // Hartek: 1 tim, 1 PG, 2 pekerjaan, 1 material
  isi('hk', 'db_Hartek_Header', HARTEK_H, { kode_header: 'HAR-001', tanggal: tgl, tim: 'Hartek 01', tim_id: 't-h', status: 'AKTIF', km_akhir: 20 });
  isi('hk', 'db_Hartek_PenyulangGardu', HARTEK_PG, { kode_header: 'HAR-001', kode_pg: 'PG-1', tanggal: tgl, tim: 'Hartek 01', jenis_pekerjaan: 'Gardu', penyulang: 'TOBOALI 1', section: 'TJR', no_gardu: 'TJR 012', pg_id: 'pg-1' });
  isi('hk', 'db_Hartek_Pekerjaan', HARTEK_K, { kode_header: 'HAR-001', kode_pg: 'PG-1', tanggal: tgl, tim: 'Hartek 01', jenis_pekerjaan: 'Gardu', penyulang: 'TOBOALI 1', section: 'TJR', no_gardu: 'TJR 012', pekerjaan: 'Ganti FCO', jumlah_pekerjaan: 3, satuan_pekerjaan: 'buah', pekerjaan_id: 'pk-1', pg_id: 'pg-1' });
  isi('hk', 'db_Hartek_Pekerjaan', HARTEK_K, { kode_header: 'HAR-001', kode_pg: 'PG-1', tanggal: tgl, tim: 'Hartek 01', jenis_pekerjaan: 'Gardu', penyulang: 'TOBOALI 1', section: 'TJR', no_gardu: 'TJR 012', pekerjaan: 'Bersihkan isolator', jumlah_pekerjaan: 6, satuan_pekerjaan: 'buah', pekerjaan_id: 'pk-2', pg_id: 'pg-1' });
  isi('hk', 'db_Hartek_Material', HARTEK_M, { kode_header: 'HAR-001', tanggal: tgl, tim: 'Hartek 01', material: 'FCO 200 A', jumlah: 3, satuan: 'buah', pekerjaan_id: 'pk-1' });

  // Inspeksi Jaringan: 2 realisasi (60 + 86 tiang)
  isi('ij', 'insjar_realisasi', IJ_R, { kode_realisasi: 'IJR-001', tanggal: tgl, tim: 'Inspeksi Jaringan 01', tim_id: 't-ij', penyulang: 'TOBOALI 1', tier: 'Tier 1', section: 'TJR', total_tiang: 60, jumlah_temuan: 7, panjang_km: 2.98, status_panjang: 'SELESAI', km_awal: 12, km_akhir: 47, ditutup_pada: tgl + 'T16:00:00Z', timestamp_update: tgl + 'T16:00:00Z' });
  isi('ij', 'insjar_realisasi', IJ_R, { kode_realisasi: 'IJR-002', tanggal: tgl, tim: 'Inspeksi Jaringan 01', tim_id: 't-ij', penyulang: 'TOBOALI 1', tier: 'Tier 2', section: 'KRA', total_tiang: 86, jumlah_temuan: 4, panjang_km: 5.93, status_panjang: 'SELESAI', ditutup_pada: tgl + 'T16:10:00Z', timestamp_update: tgl + 'T16:10:00Z' });

  // Inspeksi Gardu: 1 realisasi + pengukuran
  isi('idu', 'db_insdu_realisasi', ID_R, { kode_realisasi: 'IGD-001', tanggal: tgl, tim: 'Inspeksi Gardu 01', tim_id: 't-id', no_gardu: 'KRA 004', penyulang: 'TOBOALI 1', section: 'KRA', tier: 'Tier 1', status_ukur: 'LENGKAP', jumlah_temuan: 2, realisasi_id: 'rid-1', timestamp_update: tgl + 'T16:12:00Z' });
  isi('idu', 'db_insdu_pengukuran', ID_U, { kode_realisasi: 'IGD-001', tanggal: tgl, realisasi_id: 'rid-1', no_gardu: 'KRA 004', lwbp_beban_r: 130, lwbp_beban_s: 132, lwbp_beban_t: 128, wbp_beban_r: 118, wbp_beban_s: 110, wbp_beban_t: 112 });

  // Temuan: 2 Gardu + 2 Jaringan, status berbeda
  isi('tm', 'db_temuan_inspeksi', T_T, { kode_temuan: 'TGD.001', temuan_id: 'tm-1', tanggal: tgl, tim: 'Inspeksi Gardu 01', objek_inspeksi: 'Gardu', penyulang: 'TOBOALI 1', section: 'KRA', no_gardu: 'KRA 004', jenis_temuan: 'Kebocoran oli trafo', deskripsi: 'Oli menetes', status_wo: 'TERKIRIM', diteruskan_oleh: 'Siti Aminah', waktu_diteruskan: tgl + 'T16:40:00Z', tim_tindak_lanjut: 'Hartek 01', jenis_tim_tindak_lanjut: 'HARTEK', jumlah_pekerjaan: 2, foto_temuan_file_id: 'ID-TEMUAN', foto_tiang_file_id: 'ID-TAMBAHAN' });
  isi('tm', 'db_temuan_inspeksi', T_T, { kode_temuan: 'TGD.002', temuan_id: 'tm-2', tanggal: tgl, tim: 'Inspeksi Gardu 01', objek_inspeksi: 'Gardu', penyulang: 'TOBOALI 1', section: 'TJR', no_gardu: 'TJR 012', jenis_temuan: 'Arrester rusak', deskripsi: 'Indikator hitam', status_wo: '' });
  isi('tm', 'db_temuan_inspeksi', T_T, { kode_temuan: 'TJR.001', temuan_id: 'tm-3', tanggal: tgl, tim: 'Inspeksi Jaringan 01', objek_inspeksi: 'Jaringan', penyulang: 'TOBOALI 1', section: 'TJR', nomor_tiang: 'TJR.005', jenis_temuan: 'Pohon menutup jaringan', deskripsi: 'Dahan menyentuh konduktor', status_wo: 'SELESAI' });
  isi('tm', 'db_temuan_inspeksi', T_T, { kode_temuan: 'KRA.001', temuan_id: 'tm-4', tanggal: tgl, tim: 'Inspeksi Jaringan 01', objek_inspeksi: 'Jaringan', penyulang: 'AIR BARA', section: 'ABA', nomor_tiang: 'ABA.001', jenis_temuan: 'Isolator pecah', deskripsi: 'Retak', status_wo: 'DIKERJAKAN' });
  // Tindak lanjut (WO) untuk tm-1
  isi('tm', 'db_temuan_tindak_lanjut', T_L, { kode_temuan: 'TGD.001', temuan_id: 'tm-1', tl_id: 'tl-1', pekerjaan: 'Ganti FCO', jumlah: 3, satuan: 'buah', status: 'TERCATAT', foto_sebelum_file_id: 'ID-SEBELUM', foto_pekerjaan_file_id: 'ID-PEKERJAAN', foto_sesudah_file_id: 'ID-SESUDAH' });

  const admin = { userId: 'u-admin', username: 'admin', role: 'ADMIN' };
  return { g, sheets, admin, isi, ROW_H, T_T };
}

test('rekap petugas: hanya ADMIN / ADMIN_ES / SUPER', () => {
  const x = dunia();
  for (const s of [{ role: 'PETUGAS' }, null]) {
    assert.strictEqual(kodeError(() => x.g.getRekapLaporanPetugas_(s, { dari: '2026-12-09', sampai: '2026-12-09' })), 'AKSES_DITOLAK');
    assert.strictEqual(kodeError(() => x.g.getRekapTemuanPetugas_(s, { objek: 'Gardu' })), 'AKSES_DITOLAK');
  }
  assert.strictEqual(kodeError(() => x.g.getRekapLaporanPetugas_({ role: 'ADMIN_ES' }, { dari: '2026-12-01', sampai: '2026-12-09' })), null);
});

test('rentang: dibalik jadi urut, maksimal 31 hari, tglRekap_ dari Date & teks', () => {
  const x = dunia();
  const r = x.g.rentangRekap_({ dari: '2026-12-09', sampai: '2026-12-01' });
  assert.deepStrictEqual([r.dari, r.sampai, r.hari], ['2026-12-01', '2026-12-09', 9]);
  assert.strictEqual(kodeError(() => x.g.rentangRekap_({ dari: '2026-11-01', sampai: '2026-12-09' })), 'RENTANG_TERLALU_PANJANG');
  assert.strictEqual(x.g.tglRekap_('2026-12-09T10:00:00Z'), '2026-12-09');
});

test('rekap laporan: ROW per tim + rincian, Hartek PG/pekerjaan/material, Inspeksi Gardu & Jaringan', () => {
  const x = dunia();
  const h = j(x.g.getRekapLaporanPetugas_(x.admin, { dari: '2026-12-09', sampai: '2026-12-09' }));
  assert.deepStrictEqual([h.rentang.dari, h.rentang.sampai], ['2026-12-09', '2026-12-09']);
  const row01 = h.row.tim.find((t) => t.tim === 'ROW 01');
  const row02 = h.row.tim.find((t) => t.tim === 'ROW 02');
  assert.deepStrictEqual([row01.pekerjaan, row01.titik, row01.temuan, row01.status], [2, 2, 1, 'LENGKAP']);
  assert.strictEqual(row02.status, 'MENUNGGU', 'km akhir kosong = belum ditutup');
  assert.strictEqual(h.row.rincian.find((r) => r.tim === 'ROW 01').baris.length, 2);
  assert.deepStrictEqual(h.hartek.tim.map((t) => [t.tim, t.pg, t.pekerjaan, t.material]), [['Hartek 01', 1, 2, 1]]);
  assert.strictEqual(h.hartek.rincian[0].baris[0].pg, 'Gardu TJR 012');
  const ij = h.inspeksi.jaringan.tim[0];
  assert.deepStrictEqual([ij.tim, ij.realisasi, ij.tiang, ij.panjangKmS, ij.temuan], ['Inspeksi Jaringan 01', 2, 146, 8.91, 11]);
  const id = h.inspeksi.gardu.tim[0];
  assert.deepStrictEqual([id.tim, id.gardu, id.terukur, id.temuan], ['Inspeksi Gardu 01', 1, 1, 2]);
});

test('rekap laporan: kolom mockup 10 Des — panjang ROW dari odometer, kode pekerjaan, material per pekerjaan, beban LWBP/WBP', () => {
  const x = dunia();
  const h = j(x.g.getRekapLaporanPetugas_(x.admin, { dari: '2026-12-09', sampai: '2026-12-09' }));
  assert.strictEqual(h.row.tim.find((t) => t.tim === 'ROW 01').panjangKm, 30, 'KM Akhir 40 - KM Awal 10');
  assert.strictEqual(h.row.tim.find((t) => t.tim === 'ROW 02').panjangKm, null, 'km akhir kosong = tanpa panjang');
  assert.strictEqual(h.row.rincian.find((r) => r.tim === 'ROW 01').baris[0].kodePekerjaan, 'RP-1');
  assert.strictEqual(h.hartek.tim[0].materialJenis, 1);
  assert.strictEqual(h.hartek.rincian[0].baris[0].material, 'FCO 200 A ×3');
  assert.strictEqual(h.hartek.rincian[0].baris[1].material, '', 'pekerjaan tanpa material');
  const g = h.inspeksi.gardu.rincian[0].baris[0];
  assert.deepStrictEqual([g.lwbp, g.wbp], [132, 118], 'fasa tertinggi R/S/T dalam A');
});

test('rekap laporan: filter penyulang mempersempit ROW & Inspeksi', () => {
  const x = dunia();
  const h = j(x.g.getRekapLaporanPetugas_(x.admin, { dari: '2026-12-09', sampai: '2026-12-09', penyulang: 'air bara' }));
  assert.strictEqual(h.row.tim.length, 0, 'tidak ada eksekusi/header AIR BARA');
  const g2 = j(x.g.getRekapTemuanPetugas_(x.admin, { dari: '2026-12-09', sampai: '2026-12-09', objek: 'Jaringan', penyulang: 'AIR BARA' }));
  assert.deepStrictEqual(g2.baris.map((b) => b.kodeTemuan), ['KRA.001']);
});

test('rekap temuan: hanya objek yang dipilih, filter status/jenis, ringkasan status', () => {
  const x = dunia();
  const gardu = j(x.g.getRekapTemuanPetugas_(x.admin, { dari: '2026-12-09', sampai: '2026-12-09', objek: 'Gardu' }));
  assert.deepStrictEqual(gardu.baris.map((b) => b.kodeTemuan), ['TGD.001', 'TGD.002']);
  assert.deepStrictEqual(gardu.ringkas, { total: 2, belum: 1, terkirim: 1, dikerjakan: 0, selesai: 0 });
  assert.deepStrictEqual(gardu.jenisTersedia, ['Arrester rusak', 'Kebocoran oli trafo']);
  assert.deepStrictEqual(gardu.baris[0].statusLabel, 'WO terkirim');
  const selesai = j(x.g.getRekapTemuanPetugas_(x.admin, { dari: '2026-12-09', sampai: '2026-12-09', objek: 'Jaringan', status: 'SELESAI' }));
  assert.deepStrictEqual(selesai.baris.map((b) => b.kodeTemuan), ['TJR.001']);
  const jenis = j(x.g.getRekapTemuanPetugas_(x.admin, { dari: '2026-12-09', sampai: '2026-12-09', objek: 'Jaringan', jenisTemuan: 'Isolator pecah' }));
  assert.deepStrictEqual(jenis.baris.map((b) => b.kodeTemuan), ['KRA.001']);
});

test('detail temuan: hasil inspeksi + foto (ID) + penerusan WO + tim + rincian pekerjaan', () => {
  const x = dunia();
  const d = j(x.g.getRekapTemuanDetailPetugas_(x.admin, { temuanId: 'tm-1' }));
  assert.deepStrictEqual([d.temuan.kodeTemuan, d.temuan.objek, d.temuan.jenisTemuan, d.temuan.statusLabel], ['TGD.001', 'Gardu', 'Kebocoran oli trafo', 'WO terkirim']);
  assert.deepStrictEqual([d.wo.diteruskanOleh, d.wo.timTindakLanjut, d.wo.jenisTim, d.wo.jumlahPekerjaan], ['Siti Aminah', 'Hartek 01', 'HARTEK', 2]);
  assert.deepStrictEqual(d.wo.pekerjaan.map((p) => [p.pekerjaan, p.jumlah, p.satuan]), [['Ganti FCO', 3, 'buah']]);
  assert.deepStrictEqual(d.foto, { temuanId: 'ID-TEMUAN', temuanTambahanId: 'ID-TAMBAHAN', sebelumId: 'ID-SEBELUM', pekerjaanId: 'ID-PEKERJAAN', sesudahId: 'ID-SESUDAH' });
  assert.strictEqual(kodeError(() => x.g.getRekapTemuanDetailPetugas_(x.admin, { temuanId: 'tidak-ada' })), 'DATA_TIDAK_DITEMUKAN');
});

test('ADMIN_daftarkanMenuRekapPetugas: menambah db_Menu + 3 baris db_Akses, aman diulang', () => {
  const g = buatKonteks({ ...PROPS });
  const log = [];
  const buat = sheetPalsu(log);
  const MH = ['menu_kode', 'nama', 'platform', 'khusus_super', 'urutan', 'aktif'];
  const AH = ['role', 'jenis_tim', 'menu_kode', 'aksi'];
  const m = {
    db_Menu: buat('db_Menu', [MH.slice(), ['OPS_LAP_UIW', 'Laporan UIW', 'WEB', '', '20', 'YA']]),
    db_Akses: buat('db_Akses', [AH.slice(), ['ADMIN', '', 'OPS_LAP_UIW', 'LIHAT']]),
  };
  g.SpreadsheetApp = { openById: () => ({ getSheetByName: (n) => m[n], insertSheet: (n) => (m[n] = buat(n, [['']])) }) };
  g.pastikanPemilik_ = () => {};

  const r1 = g.ADMIN_daftarkanMenuRekapPetugas();
  assert.strictEqual(r1.menu, 'ditambahkan');
  const menuBaru = m.db_Menu.data.slice(1).filter((r) => r[0] === 'OPS_REKAP_PETUGAS');
  assert.strictEqual(menuBaru.length, 1);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(menuBaru[0])), ['OPS_REKAP_PETUGAS', 'Rekap Laporan Petugas', 'WEB', '', '21', 'YA']);
  const aksesBaru = m.db_Akses.data.slice(1).filter((r) => r[2] === 'OPS_REKAP_PETUGAS');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(aksesBaru.map((r) => [r[0], r[1], r[3]]))), [['ADMIN', '', 'LIHAT'], ['SUPER', '', 'LIHAT'], ['ADMIN_ES', '', 'LIHAT']]);

  const r2 = g.ADMIN_daftarkanMenuRekapPetugas();
  assert.strictEqual(r2.menu, 'sudah ada', 'dijalankan ulang tidak menggandakan');
  assert.strictEqual(m.db_Menu.data.filter((r) => r[0] === 'OPS_REKAP_PETUGAS').length, 1);
  assert.strictEqual(m.db_Akses.data.filter((r) => r[2] === 'OPS_REKAP_PETUGAS').length, 3);
});
