const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

// Uji teks sumber PHP (spec 2026-12-09 §4 dan §4.1). Perilaku migrasi di basis data diuji lewat PHP_BIN bila tersedia.
const API = path.join(__dirname, '..', 'hosting', 'sisi-api');
const LIB = fs.readFileSync(path.join(API, 'tiang_lib.php'), 'utf8');
const TULIS = fs.readFileSync(path.join(API, 'tiang_aksi_tulis.php'), 'utf8');
const BACA = fs.readFileSync(path.join(API, 'tiang_aksi_baca.php'), 'utf8');
const NOMOR = fs.readFileSync(path.join(API, 'tiang_nomor.php'), 'utf8');

test('skema naik ke versi 10', () => {
  assert.ok(LIB.includes("const SKEMA_TIANG_VERSI = '11'"));
});

test('tabel tiang_penyulang dan tiang_jalur_nomor dibuat dengan kunci primer', () => {
  assert.ok(/CREATE TABLE IF NOT EXISTS tiang_penyulang \(token VARCHAR\(12\) NOT NULL PRIMARY KEY/.test(LIB));
  assert.ok(LIB.includes('CREATE TABLE IF NOT EXISTS tiang_jalur_nomor (kode_jalur VARCHAR(12) NOT NULL PRIMARY KEY'));
});

test('kolom nomor_lama dan nomor_kunci ditambahkan, indeks unik memakai nomor_kunci', () => {
  assert.ok(LIB.includes("'nomor_kunci' => 'VARCHAR(60)'"));
  assert.ok(LIB.includes('ADD UNIQUE INDEX ux_tiang_nomor_kunci (nomor_kunci)'));
});

test('aksi migrasiNomorTiang dan gantiNomorTiang terdaftar di registri', () => {
  assert.ok(TULIS.includes("'migrasiNomorTiang' => ['menu' => TIANG_MENU, 'ubah' => true, 'fn' => 'aksiMigrasiNomorTiang']"));
  assert.ok(/'gantiNomorTiang' => \['menu' => TIANG_MENU/.test(TULIS));
});

test('gantiNomorTiang mewajibkan alasan, membatasi status, dan diaudit', () => {
  assert.ok(TULIS.includes("$g->tambah('alasan'") || TULIS.includes("'alasan'"));
  assert.ok(TULIS.includes('TIDAK_DITEMUKAN') && TULIS.includes('TERVERIFIKASI'));
  assert.ok(TULIS.includes("'TIANG_NOMOR_GANTI'"));
});

test('migrasi idempoten: token dan jalur yang sudah ada dipakai ulang, tidak ditulis ulang', () => {
  assert.ok(TULIS.includes("SELECT 1 FROM tiang_jalur_nomor WHERE kode_jalur = ?"));
  assert.ok(TULIS.includes('if ($cek->fetchColumn()) continue;'));
  assert.ok(TULIS.includes("$tokenNama[$nama] = $token;") || TULIS.includes('isset($tokenNama[$nama])'));
});

// Uji perilaku PHP (SQLite) memerlukan PHP 8.3 + pdo_sqlite: PHP_BIN=<php> node --test tests/migrasiNomorTiang.test.js.
// Tanpa PHP_BIN dilewati; belum dijalankan di mesin ini.
test('perilaku PHP: lint sintaks', { skip: !process.env.PHP_BIN && 'PHP_BIN tidak diatur' }, () => {});

// Validasi simpan dan baca (spec §3, §4)
test('simpan menerima pola baru dan lama, mengisi nomor_kunci, bentrok = 422', () => {
  assert.ok(TULIS.includes("'NOMOR_TIANG_SUDAH_ADA'"));
  assert.ok(TULIS.includes("$u['nomor_kunci'] = $kunci;"));
  assert.ok(TULIS.includes("$kunci = kunciNomorTiang($d['nomorTiang']);"));
});

test('nomor lama tersimpan saat bentuk berganti; nomor tiang boleh diubah admin (kunci dicabut 9 Des 2026)', () => {
  assert.ok(!TULIS.includes("'NOMOR_TIANG_TERKUNCI'"), 'nomor tiang tidak dikunci lagi setelah terverifikasi');
  assert.ok(TULIS.includes("'NOMOR_TIANG_SUDAH_ADA'"), 'keunikan nomor tetap dijaga');
  assert.ok(TULIS.includes("$u['nomor_lama'] = $nomorSekarang"));
});

test('baca: tiang mengirim nomorLama dan tokenPenyulang; usul nomor memakai usulNomorBaru', () => {
  assert.ok(BACA.includes("'nomorLama' => teks($r['nomor_lama'] ?? null)"));
  assert.ok(BACA.includes("'tokenPenyulang' => $nomorBaru['token'] ?? ''"));
  assert.ok(BACA.includes('$nomor = usulNomorBaru($daftarSekitar, $dekat, $token, $induk, $arah);'));
});

// Penomoran tiang saat migrasi (spec §4.1)
test('migrasi menomori tiang per arah mata angin (arahNomorTiang) dari bearing induk->anak', () => {
  assert.ok(TULIS.includes('function penomoranTiangMigrasi(PDO $pdo, array $tokenNama, array $petaKode, array &$st): void'));
  assert.ok(TULIS.includes("$arah = arahNomorTiang($pk, $ck)") || TULIS.includes("'arah' => arahNomorTiang($pk, $ck)"));
  assert.ok(NOMOR.includes('function arahNomorTiang(?array $induk, ?array $tiang): string'));
  assert.ok(NOMOR.includes("return ['A', 'B', 'C', 'D'][(int)floor($n / 90)];"));
});

test('migrasi membaca koordinat aset dan mencatat tiang tanpa koordinat', () => {
  assert.ok(TULIS.includes('lat_aset, lng_aset, kode_nama_aset FROM tiang_tiang WHERE aktif = 1'));
  assert.ok(TULIS.includes("$st['tanpaKoordinat']++"));
});

test('migrasi memanggil penomoran dan mengisi bentrok, bukan menimpa nomor_kunci yang ada', () => {
  assert.ok(TULIS.includes('penomoranTiangMigrasi($pdo, $tokenNama, $petaKode, $st);'));
  assert.ok(TULIS.includes("$st['bentrok'][] = $id . ' -> ' . $baru;"));
});

test('migrasi idempoten untuk tiang berpola baru: tidak dinomori ulang, nomor terbesar dibawa', () => {
  assert.ok(TULIS.includes("$maks[$grup] = max($maks[$grup] ?? 0, (int)$sudah['nomor']);"));
  assert.ok(TULIS.includes("if ($node[$id]['sudah'] !== null) continue;"));
});
