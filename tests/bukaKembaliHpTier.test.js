const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const layar = fs.readFileSync(path.join(__dirname, '..', 'mobile', 'lib', 'features', 'inspeksi_tiang', 'inspeksi_tiang_screen.dart'), 'utf8');

test('9 Des 2026 (Ketua): laporan Tier yang sudah dibuka kembali admin tidak terkunci lagi di HP petugas', () => {
  // ada pemeriksaan ulang ke server sebelum menolak isian
  assert.match(layar, /Future<bool> _masihDitutup\(\) async \{/);
  const f = layar.slice(layar.indexOf('Future<bool> _masihDitutup()'), layar.indexOf('/// "Tiang tidak ada di daftar"'));
  assert.match(f, /await _api\.harian\(\)/, 'mengambil ringkasan hari ini yang terbaru dari server');
  assert.match(f, /setState\(\(\) => _harian = segar\)/, 'salinan HP ikut diperbarui');
  assert.match(f, /return segar\.tierDitutup\(widget\.tier\)/, 'kunci mengikuti jawaban server');
  assert.match(f, /catch \(_\) \{\s*return true;/, 'tanpa sinyal tetap terkunci (jangan mengizinkan isian yang ditolak server)');
  // pesan hanya muncul sesudah server juga menyebut ditutup
  const i = layar.indexOf('final tutup = await _masihDitutup();');
  assert.ok(i > 0, 'cek ulang dulu, baru memutuskan');
  const ketuk = layar.slice(i, i + 900);
  assert.match(ketuk, /sudah ditutup admin/, 'pesan menyebut admin yang menutup');
  // lembar isian memakai ringkasan yang sudah diperbarui
  assert.match(ketuk, /harian: _harian/, 'lembar tiang tidak memakai salinan lama');
});
