const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

// Uji teks sumber PHP (php tidak selalu terpasang lokal). Perilaku PHP diuji di tests/tiang-php.test.js.
const SUMBER = fs.readFileSync(path.join(__dirname, '..', 'hosting', 'sisi-api', 'tiang_nomor.php'), 'utf8');
const VEKTOR = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'nomorTiangBaru.json'), 'utf8'));

test('pola gabungan di PHP identik dengan pola vektor', () => {
  assert.ok(SUMBER.includes(VEKTOR.pola), 'pola gabungan tidak ditemukan di tiang_nomor.php');
});

test('pustaka PHP memuat kelima fungsi nomor baru dengan signature final', () => {
  assert.ok(SUMBER.includes('function tokenPenyulang(string $nama): string'));
  assert.ok(SUMBER.includes("function bentukNomorTiang(string $token, int $nomor, string $induk = '', string $arah = '', string $sisip = ''): string"));
  assert.ok(SUMBER.includes('function pecahNomorTiangBaru(string $nomor): ?array'));
  assert.ok(SUMBER.includes('function kunciNomorTiang(string $nomor): ?string'));
  assert.ok(SUMBER.includes("function usulNomorBaru(array $nomorSekitar, array $nomorDekat, string $token, string $induk = '', string $arah = ''): string"));
});

test('tokenPenyulang membuang spasi dan tanda baca dari nama', () => {
  assert.ok(SUMBER.includes("preg_replace('/[^A-Z0-9]/', '', strtoupper(trim($nama)))"));
});

test('usulNomorBaru melempar NOMOR_TIANG_PENUH dan tidak memotong nomor', () => {
  assert.ok(SUMBER.includes("throw new TiangGalat(422, 'NOMOR_TIANG_PENUH')"));
  assert.ok(!/substr\(\s*\$maks/.test(SUMBER));
});
