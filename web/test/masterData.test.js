import test from 'node:test';
import assert from 'node:assert';

import { MASTER, cekMaster, isianKosong, masterDef, namaDobel, normalNamaMaster, ringkasEkstra, saringBaris, urutBaris } from '../src/pages/pengaturan/masterData.js';
import { bolehBacaTiang, bolehTulisTiang } from '../src/apiBaca.js';

test('9 Des 2026 (Ketua): empat master fase 1 dengan label kolom', () => {
  assert.deepEqual(MASTER.map((m) => m.id), ['ukuran', 'konstruksi', 'jaringan', 'peralatan']);
  assert.equal(masterDef('ukuran').namaLabel, 'Nama ukuran');
  assert.equal(masterDef('peralatan').ekstra.find((e) => e.k === 'tingkat').pilihan.length, 3);
  assert.equal(masterDef('peralatan').ekstra.find((e) => e.k === 'dipakai').pilihan.join(','), 'INSJAR,HARTEK,KEDUANYA');
});

test('normalisasi nama sama dengan server (trim + rapat spasi)', () => {
  assert.equal(normalNamaMaster('  12   Meter  200  daN '), '12 Meter 200 daN');
  assert.equal(normalNamaMaster(null), '');
});

test('nama dobel ditolak tanpa beda huruf besar/kecil, baris yang diubah dikecualikan', () => {
  const baris = [{ kunci: 'U1', nama: '12 Meter 200 daN' }, { kunci: 'U2', nama: '12 Meter 350 daN' }];
  const g = cekMaster('ukuran', { nama: '12 meter 200 DAN' }, baris);
  assert.match(g.nama, /sudah ada/);
  assert.deepEqual(cekMaster('ukuran', { nama: '12 Meter 200 daN', kunci: 'U1' }, baris), {});
  assert.match(cekMaster('ukuran', { nama: '   ' }, baris).nama, /wajib/);
  assert.match(cekMaster('ukuran', { nama: 'x'.repeat(81) }, baris).nama, /80/);
  assert.ok(namaDobel(baris, '12 Meter 350 dan'));
});

test('urutan angka sahaja; nilai pilihan peralatan divalidasi', () => {
  assert.ok(cekMaster('ukuran', { nama: 'Baru', urut: 'abc' }, []).urut);
  assert.deepEqual(cekMaster('ukuran', { nama: 'Baru', urut: '12' }, []), {});
  assert.ok(cekMaster('peralatan', { nama: 'Arrester', tingkat: 'ATAP' }, []).tingkat);
  assert.deepEqual(cekMaster('peralatan', { nama: 'Arrester', tingkat: 'TIANG', dipakai: 'INSJAR' }, []), {});
});

test('isian baru: urutan terakhir + 1 dan aktif', () => {
  assert.deepEqual(isianKosong([{ urutan: 3 }, { urutan: 7 }]), { kunci: '', nama: '', urut: 8, aktif: true });
  assert.equal(isianKosong([]).urut, 1);
});

test('pengurutan: urutan naik lalu nama; saringan menyembunyikan nonaktif', () => {
  const baris = [
    { kunci: 'U2', nama: 'b', urutan: 2, aktif: true, master: 'ukuran' },
    { kunci: 'U1', nama: 'a', urutan: 1, aktif: false, master: 'ukuran' },
    { kunci: 'U3', nama: 'C', urutan: 2, aktif: true, master: 'ukuran' },
  ];
  assert.deepEqual(urutBaris(baris).map((b) => b.kunci), ['U1', 'U2', 'U3']);
  assert.deepEqual(saringBaris(baris, '', false).map((b) => b.kunci), ['U2', 'U3']);
  assert.deepEqual(saringBaris(baris, 'c', true).map((b) => b.kunci), ['U3']);
  assert.equal(saringBaris(baris, '', true).length, 3);
});

test('ringkasan kolom tambahan untuk tabel', () => {
  assert.equal(ringkasEkstra('ukuran', { keterangan: '' }), '—');
  assert.equal(ringkasEkstra('peralatan', { tingkat: 'TIANG', dipakai: 'KEDUANYA', keterangan: '' }), 'TIANG · KEDUANYA');
});

test('9 Des 2026: aksi master diarahkan ke Hostinger (bukan Apps Script) supaya tidak AKSI_TIDAK_DIKENAL', () => {
  assert.ok(bolehBacaTiang('getMasterTiang'), 'getMasterTiang lewat tiang.php');
  ['simpanMasterTiang', 'aturUrutanMasterTiang', 'aktifMasterTiang'].forEach((a) => {
    assert.ok(bolehTulisTiang(a), a + ' lewat tiang.php');
  });
});

test('9 Des 2026: medan Urutan di form mengikat state `urut` (bukan `urutan`) dan galat baru tampil setelah disentuh', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const src = fs.readFileSync(path.join(process.cwd(), 'src/pages/pengaturan/MasterData.jsx'), 'utf8');
  assert.match(src, /value=\{isian\.urut \?\? ''\}/, 'nilai terikat ke isian.urut');
  assert.match(src, /setIsian\(\{ \.\.\.isian, urut: e\.target\.value \}\)/, 'onChange menulis urut');
  assert.doesNotMatch(src, /urutan: e\.target\.value/, 'tidak ada tulisan ke kunci urutan (salah ketik lama)');
  assert.match(src, /const galatIsian = sentuh \? galatSemua : \{\}/, 'galat ditahan sampai disentuh');
});
