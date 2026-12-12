const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const SUMBER = fs.readFileSync(path.join(__dirname, '..', 'backend', 'src', 'modules', '11_Aset', '1109_Tiang_Hostinger.js'), 'utf8');

test('9 Des 2026: ADMIN_migrasiNomorTiang memanggil aksi PHP migrasiNomorTiang dengan tiket SUPER', () => {
  assert.match(SUMBER, /function ADMIN_migrasiNomorTiang\(ulang\)/);
  const badan = SUMBER.slice(SUMBER.indexOf('function ADMIN_migrasiNomorTiang'), SUMBER.indexOf('/** Jalankan dari editor Apps Script: cabut tiket'));
  assert.match(badan, /pastikanPemilik_\(\)/, 'hanya pemilik yang boleh menjalankan');
  assert.match(badan, /'migrasiNomorTiang'/, 'aksi PHP benar');
  assert.match(badan, /'X-SiSi-Tiket': tiket/, 'memakai header tiket tiang');
  assert.match(badan, /role: 'SUPER'/, 'tiket SUPER');
  assert.match(badan, /OPS_VERIFIKASI_TIANG/, 'menu tiang');
  assert.match(badan, /ulang: ulang !== false/, 'meneruskan opsi ulang');
});
