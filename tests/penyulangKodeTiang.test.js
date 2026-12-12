const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const PHP = fs.readFileSync(path.join(__dirname, '..', 'hosting', 'sisi-api', 'tiang_aksi_tulis.php'), 'utf8');
const JS = fs.readFileSync(path.join(__dirname, '..', 'backend', 'src', 'modules', '11_Aset', '1109_Tiang_Hostinger.js'), 'utf8');

test('9 Des 2026: peta kode penyulang bisa diisi admin dan dipakai migrasi', () => {
  assert.match(PHP, /function aksiSimpanPenyulangKode\(array \$data, array \$tiket\): array/);
  assert.match(PHP, /'simpanPenyulangKode' => \['menu' => TIANG_MENU, 'ubah' => true/);
  assert.match(PHP, /INSERT INTO tiang_awalan \(awalan, penyulang, aktif, revision/, 'menulis tiang_awalan');
  const m = PHP.slice(PHP.indexOf('function aksiMigrasiNomorTiang'), PHP.indexOf('function aksiGantiNomorTiang'));
  assert.match(m, /\$petaKode\[trim\(\(string\)\(\$r\['kode_nama_aset'\]/, 'migrasi memakai kode_nama_aset bila sirkuit kosong');
  assert.match(JS, /function ADMIN_isiPenyulangTiang\(peta\)/, 'pemicu Apps Script ada');
  assert.match(JS, /action: 'simpanPenyulangKode'/, 'memanggil aksi PHP yang benar');
});
