import assert from 'node:assert/strict';
import test from 'node:test';

import { menuTampil } from '../src/katalog.js';
import { angkaWorkplan, opsiWorkplan, potongBulan, saringWorkplan, susunMingguan, tglPendek, tsvWorkplan } from '../src/workplan.js';

const b = (penyulang, jenis, realisasi, total) => ({ penyulang, section: 'S1', jenis, satuan: 'titik', realisasi, total });

test('Workplan UP3: opsi dropdown dari master jaringan (penyulang unik, section milik penyulang terpilih), cadangan dari baris', () => {
  const master = [
    { penyulang: 'BIKANG', section: 'PMT BIKANG' }, { penyulang: 'bikang', section: 'LBS A - LBS B' },
    { penyulang: 'KOTA', section: 'PMT KOTA' }, { penyulang: 'Kota', section: 'PMT KOTA' },
  ];
  assert.deepEqual(opsiWorkplan(master, '').penyulang, ['Bikang', 'Kota']);
  assert.deepEqual(opsiWorkplan(master, '').section, []);
  assert.deepEqual(opsiWorkplan(master, 'Bikang').section, ['LBS A - LBS B', 'PMT BIKANG']);
  assert.deepEqual(opsiWorkplan([], 'KOTA', [b('KOTA', 'Tebang', [], 0)]).section, ['S1']);
  assert.deepEqual(opsiWorkplan(null, '', [b('KOTA', 'Tebang', [], 0)]).penyulang, ['Kota']);
});

test('Workplan UP3: saring penyulang sama persis tanpa beda huruf, section utuh atau salah satu bagian "A / B"', () => {
  const semua = [{ ...b('BIKANG', 'Pangkas', [], 0), section: 'LBS A - LBS B / FCO X' }, b('KOTA', 'Tebang', [], 0), b('BIKANGAN', 'Tebang', [], 0)];
  assert.equal(saringWorkplan(semua, {}).length, 3);
  assert.deepEqual(saringWorkplan(semua, { penyulang: 'bikang' }).map((x) => x.penyulang), ['BIKANG']);
  assert.equal(saringWorkplan(semua, { penyulang: 'Bikang', section: 'fco x' }).length, 1);
  assert.equal(saringWorkplan(semua, { penyulang: 'Bikang', section: 'LBS A - LBS B' }).length, 1);
  assert.equal(saringWorkplan(semua, { penyulang: 'Bikang', section: 'Lain' }).length, 0);
});

test('Workplan UP3: teks salin = judul + satu baris per kegiatan, koma desimal, nol = sel kosong', () => {
  const tsv = tsvWorkplan([b('BIKANG', 'Pangkas', [0, 2.5], 2.5)], ['2026-11-05', '2026-11-06']);
  assert.equal(tsv, 'No\tPenyulang\tSection\tJenis Kegiatan\tSatuan\t05/11\t06/11\tTotal\n1\tBIKANG\tS1\tPangkas\ttitik\t\t2,5\t2,5');
});

test('Workplan UP3: format tampil dan menu sendiri OPS_WORKPLAN_UP3', () => {
  assert.equal(tglPendek('2026-11-05'), '05/11');
  assert.equal(angkaWorkplan(0), '-');
  assert.equal(angkaWorkplan(2.5), '2,5');
  assert.equal(angkaWorkplan(''), '');
  assert.deepEqual(menuTampil({ menu: [{ kode: 'OPS_WORKPLAN_UP3', aksi: 'LIHAT' }] }).map((m) => m.halaman), ['workplan-up3']);
});

import { gabungWorkplan, hariWorkplan, ringkasWorkplan, totalWorkplan } from '../src/workplan.js';

test('Workplan UP3 (review 8 Nov 2026): sel Penyulang / Section bergabung per kelompok berurutan', () => {
  const baris = [
    { penyulang: 'Bikang', section: 'A', jenis: 'Pangkas' }, { penyulang: 'Bikang', section: 'A', jenis: 'Tebang' },
    { penyulang: 'bikang', section: 'B', jenis: 'Pangkas' },
    { penyulang: 'Kota', section: 'B', jenis: 'Pangkas' }, { penyulang: 'Kota', section: 'b', jenis: 'Tebang' },
  ];
  assert.deepEqual(gabungWorkplan(baris), [
    { penyulang: 3, section: 2, grup: 0 }, { penyulang: 0, section: 0, grup: 0 }, { penyulang: 0, section: 1, grup: 0 },
    { penyulang: 2, section: 2, grup: 1 }, { penyulang: 0, section: 0, grup: 1 },
  ]);
  assert.deepEqual(gabungWorkplan([]), []);
});

test('Workplan UP3 (review 8 Nov 2026): total per tanggal, ringkasan per jenis, hari + akhir pekan', () => {
  const baris = [
    { penyulang: 'Bikang', section: 'A', jenis: 'Pangkas', satuan: 'titik', realisasi: [1, 0, 2.5], total: 3.5 },
    { penyulang: 'Bikang', section: 'A', jenis: 'Tebang', satuan: 'titik', realisasi: [0, 4, 0], total: 4 },
    { penyulang: 'Kota', section: 'B', jenis: 'Pangkas', satuan: 'titik', realisasi: [0.1, 0.2, 0], total: 0.3 },
  ];
  assert.deepEqual(totalWorkplan(baris, 3), { kolom: [1.1, 4.2, 2.5], semua: 7.8 });
  assert.deepEqual(ringkasWorkplan(baris), { jenis: [{ jenis: 'Tebang', satuan: 'titik', total: 4 }, { jenis: 'Pangkas', satuan: 'titik', total: 3.8 }], penyulang: 2, section: 2 });
  assert.deepEqual(hariWorkplan('2026-11-07'), { hari: 'Sab', libur: true });
  assert.deepEqual(hariWorkplan('2026-11-08'), { hari: 'Min', libur: true });
  assert.deepEqual(hariWorkplan('2026-11-09'), { hari: 'Sen', libur: false });
  assert.deepEqual(hariWorkplan('x'), { hari: '', libur: false });
});

test('susunMingguan: M1..M5 per pekerjaan, section urut nomor master (nomor 2 sebelum 1 di masukan), jumlah = total baris, hari tercantum', () => {
  const tanggal = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`);
  const nilai = (peta) => tanggal.map((t, i) => peta[i + 1] || 0);
  const baris = [
    { penyulang: 'BIKANG', section: 'S2', jenis: 'Pangkas', satuan: 'titik', realisasi: nilai({ 3: 4, 9: 6 }), total: 10 },
    { penyulang: 'BIKANG', section: 'S1', jenis: 'Pangkas', satuan: 'titik', realisasi: nilai({ 29: 2 }), total: 2 },
    { penyulang: 'BIKANG', section: 'S1', jenis: 'Tebang', satuan: 'titik', realisasi: nilai({ 15: 1, 30: 3 }), total: 4 },
  ];
  const master = [{ penyulang: 'Bikang', section: 'S1', urutan: 1 }, { penyulang: 'Bikang', section: 'S2', urutan: 2 }];
  const r = susunMingguan(baris, tanggal, master);
  assert.equal(r.length, 1);
  assert.deepEqual(r[0].section.map((x) => [x.nama, x.nomor]), [['S1', 1], ['S2', 2]]);
  const s1 = r[0].section[0];
  assert.deepEqual(s1.pekerjaan.map((x) => x.jenis), ['Pangkas', 'Tebang']);
  assert.deepEqual(s1.pekerjaan[0].perMinggu, [0, 0, 0, 0, 2]);
  assert.deepEqual(s1.pekerjaan[1].perMinggu, [0, 0, 1, 0, 3]);
  assert.deepEqual(r[0].section[1].pekerjaan[0].perMinggu, [4, 6, 0, 0, 0]);
  assert.equal(r[0].total, 16);
  r[0].section.forEach((x) => x.pekerjaan.forEach((p) => assert.equal(p.perMinggu.reduce((a, b) => a + b, 0), p.total)));
  assert.deepEqual(s1.pekerjaan[1].harian.filter((h) => h.nilai).map((h) => [h.tanggal, h.nilai]), [['2026-11-15', 1], ['2026-11-30', 3]]);
  assert.deepEqual(susunMingguan([], tanggal, master), []);
});

test('susunMingguan: tanpa master nomor 0 (paling kanan); section sama nama di dua penyulang tidak tergabung', () => {
  const tanggal = ['2026-11-01', '2026-11-02'];
  const baris = [
    { penyulang: 'A', section: 'S1', jenis: 'Pangkas', satuan: 'titik', realisasi: [1, 0], total: 1 },
    { penyulang: 'B', section: 'S1', jenis: 'Pangkas', satuan: 'titik', realisasi: [0, 2], total: 2 },
    { penyulang: 'A', section: 'S0', jenis: 'Pangkas', satuan: 'titik', realisasi: [1, 0], total: 1 },
  ];
  const r = susunMingguan(baris, tanggal, []);
  assert.deepEqual(r.map((p) => [p.penyulang, p.total]), [['A', 2], ['B', 2]]);
  assert.deepEqual(r[0].section.map((x) => [x.nama, x.nomor]), [['S0', 0], ['S1', 0]]);
});

test('potongBulan: hanya tanggal bulan itu, total dihitung ulang, baris kosong di bulan itu dibuang', () => {
  const tanggal = ['2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02'];
  const baris = [
    { penyulang: 'A', section: 'S1', jenis: 'Pangkas', satuan: 'titik', realisasi: [1, 2, 3, 4], total: 10 },
    { penyulang: 'A', section: 'S1', jenis: 'Tebang', satuan: 'titik', realisasi: [5, 0, 0, 0], total: 5 },
  ];
  const r = potongBulan(baris, tanggal, '2026-11');
  assert.deepEqual(r.tanggal, ['2026-11-01', '2026-11-02']);
  assert.equal(r.baris.length, 1);
  assert.deepEqual([r.baris[0].realisasi, r.baris[0].total], [[3, 4], 7]);
  assert.deepEqual(potongBulan(baris, tanggal, '2026-12'), { baris: [], tanggal: [] });
});
