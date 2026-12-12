import test from 'node:test';
import assert from 'node:assert/strict';

import { bentukPerubahan, cekKoreksi, isianDari, jumlahHalaman, labelKolom, namaTabel, payloadKoreksi, ringkasBaris, tampilNilai } from '../src/koreksiData.js';

const BARIS = { temuan_id: 't1', kode_temuan: 'PEG-1', penyulang: 'P1', section: 'S-a', no_gardu: '', status: 'Penugasan Tim', tanggal: '2026-11-20', koordinat: '-2.9, 106.5', jumlah: '3', tim: null };
const BOLEH = ['status', 'tanggal', 'penyulang', 'section', 'no_gardu', 'koordinat', 'jumlah', 'tim'];

test('koreksi: isian awal = teks tiap kolom boleh (null / kosong = "")', () => {
  assert.deepEqual(isianDari(BARIS, BOLEH), { status: 'Penugasan Tim', tanggal: '2026-11-20', penyulang: 'P1', section: 'S-a', no_gardu: '', koordinat: '-2.9, 106.5', jumlah: '3', tim: '' });
});

test('koreksi: payload simpanKoreksi hanya memuat kolom yang berubah (spasi pinggir dan angka setara tidak dihitung berubah)', () => {
  const isian = { ...isianDari(BARIS, BOLEH), penyulang: ' P9 ', section: 'S-a', jumlah: '3.0', tim: 'Tim A' };
  const p = bentukPerubahan(BARIS, isian, BOLEH);
  assert.deepEqual(p, { penyulang: 'P9', tim: 'Tim A' });
  assert.deepEqual(payloadKoreksi({ tabel: 'ins_temuan', kunci: 't1', revision: '4', perubahan: { ...p, jumlah: '5,5' }, alasan: '  Salah ketik  ' }),
    { tabel: 'ins_temuan', kunci: 't1', revision: 4, perubahan: { penyulang: 'P9', tim: 'Tim A', jumlah: 5.5 }, alasan: 'Salah ketik' });
  assert.deepEqual(bentukPerubahan(BARIS, isianDari(BARIS, BOLEH), BOLEH), {}, 'tanpa perubahan = kosong');
  assert.deepEqual(bentukPerubahan(BARIS, { penyulang: 'X', asing: 'y' }, BOLEH), { penyulang: 'X' }, 'kolom di luar daftar diabaikan');
});

test('koreksi: cek isian (tanggal, angka, koordinat, kolom wajib, alasan minimal 5, minimal satu perubahan)', () => {
  assert.deepEqual(cekKoreksi({ penyulang: 'P9' }, 'alasan ok'), {});
  assert.deepEqual(cekKoreksi({}, 'alasan ok'), { perubahan: 'Belum ada kolom yang diubah.' });
  assert.equal(cekKoreksi({ penyulang: 'P9' }, 'abc').alasan, 'Alasan wajib, minimal 5 karakter.');
  assert.equal(cekKoreksi({ penyulang: 'P9' }, '    ab  ').alasan, 'Alasan wajib, minimal 5 karakter.');
  assert.equal(cekKoreksi({ tanggal: '25/11/2026' }, 'alasan ok').tanggal, 'Format tanggal YYYY-MM-DD.');
  assert.equal(cekKoreksi({ tanggal: '' }, 'alasan ok').tanggal, 'Tidak boleh dikosongkan.');
  assert.equal(cekKoreksi({ status: ' ' }, 'alasan ok').status, 'Tidak boleh dikosongkan.');
  assert.equal(cekKoreksi({ section: '' }, 'alasan ok').section, undefined, 'kolom biasa boleh dikosongkan');
  assert.equal(cekKoreksi({ jumlah: '-1' }, 'alasan ok').jumlah, 'Isi angka 0 atau lebih.');
  assert.equal(cekKoreksi({ jumlah: '2,5' }, 'alasan ok').jumlah, undefined);
  assert.equal(cekKoreksi({ koordinat: 'bukan' }, 'alasan ok').koordinat, 'Format: lat, lng (mis. -2.9, 106.5).');
  assert.equal(cekKoreksi({ koordinat: '-2.9, 106.5' }, 'alasan ok').koordinat, undefined);
});

test('koreksi: judul kartu = kode pertama, keterangan = lokasi · tanggal · status; label ramah; halaman', () => {
  assert.deepEqual(ringkasBaris(BARIS, 'temuan_id'), { judul: 'PEG-1', sub: 'P1 · S-a · 2026-11-20 · Penugasan Tim' });
  assert.deepEqual(ringkasBaris({ x_id: 'abc', no_gardu: 'TB1' }, 'x_id'), { judul: 'abc', sub: 'Gardu TB1' });
  assert.equal(namaTabel('ins_temuan'), 'Temuan Inspeksi');
  assert.equal(namaTabel('ins_baru'), 'ins_baru');
  assert.equal(labelKolom('no_gardu'), 'No Gardu');
  assert.deepEqual([jumlahHalaman(0, 20), jumlahHalaman(20, 20), jumlahHalaman(21, 20), jumlahHalaman(45)], [1, 1, 2, 3]);
  assert.deepEqual([tampilNilai(''), tampilNilai(null), tampilNilai('P1')], ['(kosong)', '(kosong)', 'P1']);
});
