const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const php = fs.readFileSync(path.join(root, 'hosting', 'sisi-api', 'inspeksi_temuan.php'), 'utf8');
const api = fs.readFileSync(path.join(root, 'mobile', 'lib', 'features', 'inspeksi', 'inspeksi_api.dart'), 'utf8');
const layar = fs.readFileSync(path.join(root, 'mobile', 'lib', 'features', 'insjar', 'insjar_screen.dart'), 'utf8');
const lokal = fs.readFileSync(path.join(root, 'mobile', 'lib', 'features', 'insjar', 'insjar_lokal.dart'), 'utf8');
const store = fs.readFileSync(path.join(root, 'mobile', 'lib', 'features', 'insjar', 'insjar_store.dart'), 'utf8');

const badan = (nama, akhir) => php.slice(php.indexOf('function ' + nama), php.indexOf('function ' + akhir));

test('8 Des 2026 (Ketua): admin bisa membuka kembali laporan InsJar hari ini yang sudah diisi KM akhir', () => {
  const f = badan('aksiBukaKembaliHeaderInsJar', 'aksiBuatHeaderInsJar');
  assert.match(php, /'bukaKembaliHeaderInsJar' => \['menu' => \['OPS_INSJAR_INPUT', 'OPS_VERIFIKASI_TIANG'\], 'ubah' => true/,
    'registri tanpa flag petugas = hanya ADMIN / SUPER (9 Des 2026: menu admin verifikasi tiang ikut diterima)');
  assert.match(f, /insHeaderDitutup\(\$h\)/, 'menolak bila laporan belum ditutup');
  assert.match(f, /hartekTanggal\(\$pdo, \$h, INSJAR_HEADER\['tanggalAwalan'\]\) !== hartekHariIni\(\)/, 'hanya hari ini');
  assert.match(f, /SET km_akhir = NULL, kendala = NULL/, 'km akhir + kendala header dikosongkan, km awal tetap');
  assert.match(f, /SET ditutup_pada = NULL, status_panjang = '', metode_panjang = ''/, 'tanda tutup + status panjang realisasi dilepas');
  assert.match(f, /hartekAudit\(\$pdo, \$p, 'INSJAR_BUKA_KEMBALI'/, 'angka km lama masuk log audit');
  assert.doesNotMatch(f, /DELETE FROM/, 'tidak menghapus data inspeksi');
});

test('8 Des 2026: HP punya aksi buka kembali, tombol hanya untuk ADMIN/SUPER, dan salinan lokal ikut dikosongkan', () => {
  assert.match(api, /'bukaKembaliHeaderInsJar'/, 'aksi terdaftar di kAksiInspeksi (jalur inspeksi.php)');
  assert.match(layar, /_sesi\.role == 'ADMIN' \|\| _sesi\.role == 'SUPER'/, 'tombol dikunci untuk admin');
  assert.match(layar, /'Buka Kembali Laporan'/);
  assert.match(layar, /InsJarLokal\.angka\(h\['kmAkhir'\]\)/, 'konfirmasi menyebut km yang akan dikosongkan');
  assert.match(store, /'bukaKembaliHeaderInsJar'/, 'store memanggil aksi server');
  assert.match(store, /InsJarLokal\.bukaKembali\(d, headerId\)/, 'salinan HP ikut dibuka, bukan menunggu tarik');
  assert.match(lokal, /static int bukaKembali\(Map<String, dynamic> d, String headerId\)/);
  assert.match(store, /LAPORAN_BUKAN_HARI_INI/, 'pesan galat server diterjemahkan');
});
