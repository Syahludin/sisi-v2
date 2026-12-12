const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const php = fs.readFileSync(path.join(root, 'hosting', 'sisi-api', 'inspeksi_temuan.php'), 'utf8');
const layar = fs.readFileSync(path.join(root, 'mobile', 'lib', 'features', 'insjar', 'buka_kembali_insjar_screen.dart'), 'utf8');
const tim = fs.readFileSync(path.join(root, 'mobile', 'lib', 'features', 'operasi', 'laporan_tim_screen.dart'), 'utf8');
const api = fs.readFileSync(path.join(root, 'mobile', 'lib', 'features', 'inspeksi', 'inspeksi_api.dart'), 'utf8');

test('9 Des 2026 (Ketua): admin membuka kembali laporan InsJar dari Operasi -> Laporan per Tim', () => {
  // server: aksi baca header hari itu untuk satu tim + registri khusus admin (menu InsJar ATAU verifikasi tiang)
  assert.match(php, /function aksiGetInsJarAdminHariIni\(array \$data, array \$tiket\): array/);
  assert.match(php, /'getInsJarAdminHariIni' => \['menu' => \['OPS_INSJAR_INPUT', 'OPS_VERIFIKASI_TIANG'\], 'ubah' => false/);
  assert.match(php, /'bukaKembaliHeaderInsJar' => \['menu' => \['OPS_INSJAR_INPUT', 'OPS_VERIFIKASI_TIANG'\], 'ubah' => true/);
  const f = php.slice(php.indexOf('function aksiGetInsJarAdminHariIni'), php.indexOf('function aksiBukaKembaliHeaderInsJar'));
  assert.match(f, /WHERE tim_id = \?/, 'difilter per tim');
  assert.match(f, /hartekTanggal\(\$pdo, \$h, INSJAR_HEADER\['tanggalAwalan'\]\) !== \$tanggal/, 'hanya tanggal yang diminta (default hari ini)');
  // HP: aksi didaftarkan, layar ada, dan Laporan per Tim membuka layar itu untuk tim Inspeksi Jaringan
  assert.match(api, /'getInsJarAdminHariIni'/);
  assert.match(layar, /class BukaKembaliInsJarScreen extends StatefulWidget/);
  assert.match(layar, /call\('getInsJarAdminHariIni', token: widget\.sesi\.token, data: \{'timId': _timId\}\)/);
  assert.match(layar, /'Buka Kembali Laporan'/, 'tombol per Tier');
  assert.match(layar, /call\('bukaKembaliHeaderInsJar', token: widget\.sesi\.token, data: \{'headerId'/);
  assert.match(tim, /jenis == 'INSPEKSI_JARINGAN' \|\| jenis == 'INSJAR'/);
  assert.match(tim, /BukaKembaliInsJarScreen\(deps: widget\.deps, sesi: widget\.sesi, tim: t\)/);
  assert.match(layar, /Hanya laporan hari ini/, 'batas waktu dijelaskan ke admin');
});
