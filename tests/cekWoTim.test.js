/**
 * ADMIN_cekWoTim (0719_Cek_Wo_Tim.js): diagnosa hanya-baca "WO sudah diteruskan tetapi tidak masuk ke tim".
 * Membandingkan WO aktif di MySQL (ins_temuan) dengan db_Tim dan db_Users: tim_id dikenal + aktif + berjenis ROW / HARTEK / YANDAL,
 * ada petugas aktif, nama / jenis tim di temuan cocok. Nilai rahasia tidak dicetak.
 */
const assert = require('node:assert');
const test = require('node:test');
const { buatKonteks } = require('./harness');
const { PROPS } = require('./gudangUji');

const TIM = [
  { tim_id: 't-row', nama: 'ROW 01', jenis: 'ROW', aktif: true },
  { tim_id: 't-yan', nama: 'YANDAL 13', jenis: 'YANDAL', aktif: true },
  { tim_id: 't-mati', nama: 'HARTEK Lama', jenis: 'HARTEK', aktif: false },
  { tim_id: 't-ins', nama: 'INSPEKSI 01', jenis: 'INSPEKSI_JARINGAN', aktif: true },
  { tim_id: 't-sepi', nama: 'HARTEK 02', jenis: 'HARTEK', aktif: true },
];
const USERS = [
  { user_id: 'u1', username: '16130.row01', role: 'PETUGAS', tim_id: 't-row', aktif: true },
  { user_id: 'u2', username: '16130.y13', role: 'PETUGAS', tim_id: 't-yan', aktif: true },
  { user_id: 'u3', username: '16130.h02', role: 'PETUGAS', tim_id: 't-sepi', aktif: false },
];
const wo = (o) => ({ temuan_id: 'x', kode_temuan: 'PEG-1', status_wo: 'TERKIRIM', tim_tindak_lanjut_id: 't-row', tim_tindak_lanjut: 'ROW 01', jenis_tim_tindak_lanjut: 'ROW', waktu_diteruskan: '2026-12-11T08:00:00+07:00', ...o });

function jalan(rows) {
  const h = buatKonteks({ ...PROPS });
  return h.cekWoTim_({ temuan: () => rows, tim: () => TIM, users: () => USERS });
}

test('WO sehat: tim aktif berjenis ROW dengan petugas aktif = tanpa masalah', () => {
  const r = jalan([wo({ kode_temuan: 'A' }), wo({ kode_temuan: 'B', status_wo: 'DIKERJAKAN' })]);
  assert.strictEqual(r.masalah.length, 0, r.masalah.join(' | '));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(r.perTim.map((t) => [t.timId, t.terkirim, t.dikerjakan, t.petugasAktif]))), [['t-row', 1, 1, 1]]);
});

test('temuan terkirim ke tim yang bermasalah dilaporkan per kode: tim tak dikenal, nonaktif, jenis salah, tanpa petugas, id kosong', () => {
  const r = jalan([
    wo({ kode_temuan: 'K-HILANG', tim_tindak_lanjut_id: 't-gaib' }),
    wo({ kode_temuan: 'K-MATI', tim_tindak_lanjut_id: 't-mati', tim_tindak_lanjut: 'HARTEK Lama', jenis_tim_tindak_lanjut: 'HARTEK' }),
    wo({ kode_temuan: 'K-JENIS', tim_tindak_lanjut_id: 't-ins', tim_tindak_lanjut: 'INSPEKSI 01', jenis_tim_tindak_lanjut: 'INSPEKSI_JARINGAN' }),
    wo({ kode_temuan: 'K-SEPI', tim_tindak_lanjut_id: 't-sepi', tim_tindak_lanjut: 'HARTEK 02', jenis_tim_tindak_lanjut: 'HARTEK' }),
    wo({ kode_temuan: 'K-KOSONG', tim_tindak_lanjut_id: '' }),
    wo({ kode_temuan: 'K-NAMA', tim_tindak_lanjut_id: 't-row', tim_tindak_lanjut: 'ROW Lama' }),
  ]);
  const teks = r.masalah.join('\n');
  assert.match(teks, /K-HILANG.*tidak ada di db_Tim/);
  assert.match(teks, /K-MATI.*tidak aktif/);
  assert.match(teks, /K-JENIS.*bukan ROW \/ HARTEK \/ YANDAL/);
  assert.match(teks, /K-SEPI.*tanpa petugas aktif/);
  assert.match(teks, /K-KOSONG.*tim_tindak_lanjut_id kosong/);
  assert.match(teks, /K-NAMA.*nama tim di temuan beda/);
});

test('WO yang sudah selesai / tanpa status tidak diperiksa; 10 penugasan terbaru tampil urut waktu', () => {
  const banyak = Array.from({ length: 12 }, (_, i) => wo({ kode_temuan: 'W' + i, waktu_diteruskan: '2026-12-11T0' + (i % 10) + ':00:00+07:00' }));
  const r = jalan(banyak.concat([wo({ kode_temuan: 'SLS', status_wo: 'SELESAI', tim_tindak_lanjut_id: 't-gaib' }), wo({ kode_temuan: 'BARU', status_wo: '', tim_tindak_lanjut_id: '' })]));
  assert.strictEqual(r.masalah.length, 0);
  assert.strictEqual(r.terbaru.length, 10);
  assert.ok(r.terbaru[0].waktu >= r.terbaru[9].waktu);
});

test('catatan Yandal: WO tim YANDAL hanya tampil di HP saat shift (peringatan informatif, bukan masalah data)', () => {
  const r = jalan([wo({ kode_temuan: 'Y1', tim_tindak_lanjut_id: 't-yan', tim_tindak_lanjut: 'YANDAL 13', jenis_tim_tindak_lanjut: 'YANDAL' })]);
  assert.strictEqual(r.masalah.length, 0);
  assert.ok(r.catatan.some((c) => /YANDAL.*shift/.test(c)));
});

test('cekWoKode_: satu kode ditemukan lengkap dengan riwayat penugasan; kode tak ada dilaporkan; status kosong ditandai belum diteruskan', () => {
  const h = buatKonteks({ ...PROPS });
  const rows = [
    wo({ temuan_id: 'a', kode_temuan: 'IJR-A', status: 'Progress', revision: 3 }),
    wo({ temuan_id: 'b', kode_temuan: 'IJR-B', status_wo: '', tim_tindak_lanjut_id: '', tim_tindak_lanjut: '', status: 'Tugas' }),
  ];
  const riwayat = [{ temuan_id: 'a', aksi: 'TERUSKAN', tim: 'ROW 01', waktu: '2026-12-11T08:00:00Z', oleh: 'admin' }, { temuan_id: 'z', aksi: 'TARIK', tim: '', waktu: '', oleh: '' }];
  const r = JSON.parse(JSON.stringify(h.cekWoKode_(['IJR-A', 'IJR-B', 'IJR-X'], { temuan: () => rows, riwayat: () => riwayat, tim: () => TIM })));
  assert.strictEqual(r.length, 3);
  assert.deepStrictEqual([r[0].kode, r[0].statusWo, r[0].timId, r[0].timAda, r[0].riwayat.length], ['IJR-A', 'TERKIRIM', 't-row', true, 1]);
  assert.match(r[1].simpulan, /belum diteruskan/);
  assert.match(r[2].simpulan, /tidak ditemukan/);
});

test('cekSelisihWo_: WO yang beda antara Sheet (dibaca web) dan MySQL (dibaca HP) dilaporkan; sama / tanpa WO diabaikan', () => {
  const h = buatKonteks({ ...PROPS });
  const mysql = [
    wo({ temuan_id: '1', kode_temuan: 'SAMA' }),
    wo({ temuan_id: '2', kode_temuan: 'WEB-SAJA', status_wo: '', tim_tindak_lanjut_id: '', tim_tindak_lanjut: '' }),
    wo({ temuan_id: '3', kode_temuan: 'TIM-BEDA', tim_tindak_lanjut_id: 't-row', tim_tindak_lanjut: 'ROW 01' }),
    wo({ temuan_id: '4', kode_temuan: 'TANPA-WO', status_wo: '', tim_tindak_lanjut_id: '', tim_tindak_lanjut: '' }),
    wo({ temuan_id: '5', kode_temuan: 'TARIK-WEB', status_wo: 'TERKIRIM' }),
  ];
  const sheet = [
    wo({ temuan_id: '1', kode_temuan: 'SAMA' }),
    wo({ temuan_id: '2', kode_temuan: 'WEB-SAJA', tim_tindak_lanjut_id: 't-row', tim_tindak_lanjut: 'ROW 04' }),
    wo({ temuan_id: '3', kode_temuan: 'TIM-BEDA', tim_tindak_lanjut_id: 't-yan', tim_tindak_lanjut: 'YANDAL 13' }),
    wo({ temuan_id: '4', kode_temuan: 'TANPA-WO', status_wo: '', tim_tindak_lanjut_id: '', tim_tindak_lanjut: '' }),
    wo({ temuan_id: '5', kode_temuan: 'TARIK-WEB', status_wo: '', tim_tindak_lanjut_id: '', tim_tindak_lanjut: '' }),
    wo({ temuan_id: '9', kode_temuan: 'HANYA-SHEET', status_wo: 'TERKIRIM' }),
  ];
  const r = JSON.parse(JSON.stringify(h.cekSelisihWo_({ sheet: () => sheet, mysql: () => mysql })));
  assert.deepStrictEqual(r.selisih.map((x) => x.kode).sort(), ['HANYA-SHEET', 'TARIK-WEB', 'TIM-BEDA', 'WEB-SAJA']);
  const web = r.selisih.find((x) => x.kode === 'WEB-SAJA');
  assert.deepStrictEqual([web.sheet.statusWo, web.sheet.tim, web.mysql.statusWo, web.mysql.tim], ['TERKIRIM', 'ROW 04', '', '']);
  assert.match(web.arti, /hanya di Sheet/);
  assert.match(r.selisih.find((x) => x.kode === 'TARIK-WEB').arti, /MySQL masih/);
  assert.match(r.selisih.find((x) => x.kode === 'HANYA-SHEET').arti, /tidak ada di MySQL/);
  assert.strictEqual(r.sama, 1, 'hanya WO berstatus yang sama dihitung; temuan tanpa WO diabaikan');
});
