'use strict';
/**
 * 9 Des 2026 (Ketua): dua baris master dengan kunci sama (mis. db_Ukuran_Tiang ukuran_id kembar
 * hasil salin-tempel) dulu saling menimpa tanpa laporan -> hanya satu ukuran yang muncul di form.
 * Sekarang impor.php menolak baris kedua dan melaporkannya di `ditolak`.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const akar = path.join(__dirname, '..');
const impor = fs.readFileSync(path.join(akar, 'hosting/sisi-api/impor.php'), 'utf8').replace(/\r\n/g, '\n');
const lib = fs.readFileSync(path.join(akar, 'hosting/sisi-api/tiang_lib.php'), 'utf8').replace(/\r\n/g, '\n');

test('impor menolak kunci kembar dalam satu kiriman dan melaporkannya', () => {
  assert.match(impor, /\$lihatKunci/, 'ada penanda kunci yang sudah terlihat');
  assert.match(impor, /kunci kembar/, 'alasan penolakan menyebut kunci kembar');
  assert.match(impor, /unset\(\$terima\[\$i\]\)/, 'baris kedua dibuang, bukan menimpa');
  assert.match(impor, /\$terima = array_values\(\$terima\)/, 'indeks dirapikan sebelum ditulis');
});

test('kunci tiap tabel master tetap satu kolom id (dasar pesan penolakan)', () => {
  const k = lib.match(/'tiang_ukuran' => \[([^\]]*)\]/);
  assert.ok(k, 'tiang_ukuran ada di daftar kunci');
  assert.match(k[1], /ukuran_id/, 'kunci tiang_ukuran = ukuran_id');
  assert.match(lib, /function aktif\(/, 'filter aktif tetap dipakai daftar pilihan');
  assert.match(lib, /=== 'TRUE'/, 'aktif hanya TRUE/1 (baris dengan aktif kosong tidak muncul)');
});

test('ukuran dengan kolom aktif kosong tetap tampil di pilihan (aktifAtauKosong)', () => {
  const baca = fs.readFileSync(path.join(akar, 'hosting/sisi-api/tiang_aksi_baca.php'), 'utf8').replace(/\r\n/g, '\n');
  const baris = baca.split('\n').find((l) => l.includes("'tiang_ukuran'") && l.includes('array_filter'));
  assert.ok(baris, 'daftarUkuranTiang ada');
  assert.match(baris, /aktifAtauKosong/, 'memakai aktifAtauKosong, bukan aktif ketat');
  assert.match(lib, /function aktifAtauKosong/, 'helper ada di tiang_lib.php');
});
