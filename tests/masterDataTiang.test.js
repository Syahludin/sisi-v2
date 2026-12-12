'use strict';
/**
 * 9 Des 2026 (Ketua): menu Pengaturan → Master data dropdown.
 * Tes ini menjaga kontrak PHP: daftar putih master, aksi terdaftar, audit, dan mode impor "tambah saja".
 * (Logika murni tiang_master.php diuji langsung dengan PHP CLI di skrip terpisah; di sini hanya teks sumber.)
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const akar = path.join(__dirname, '..');
const baca = (f) => fs.readFileSync(path.join(akar, 'hosting/sisi-api', f), 'utf8').replace(/\r\n/g, '\n');
const master = baca('tiang_master.php');
const aksiBaca = baca('tiang_aksi_baca.php');
const aksiTulis = baca('tiang_aksi_tulis.php');
const lib = baca('tiang_lib.php');
const impor = baca('impor.php');

test('daftar putih master: ukuran, konstruksi, jaringan, peralatan (bukan nama tabel bebas)', () => {
  assert.match(master, /const MASTER_TIANG = \[/);
  ['tiang_ukuran', 'tiang_konstruksi', 'tiang_jaringan', 'db_jenis_peralatan'].forEach((t) => {
    assert.ok(master.includes("'" + t + "'"), 'tabel ' + t + ' ada di daftar putih');
  });
  assert.match(master, /MASTER_TABEL_TIDAK_DIKENAL/);
});

test('kunci baru dibuat server dengan prefix + 4 digit', () => {
  assert.match(master, /function kunciMasterBaru/);
  assert.match(master, /STR_PAD_LEFT/);
  assert.match(master, /'prefix' => 'U'/);
  assert.match(master, /'prefix' => 'K'/);
});

test('nama dinormalisasi dan dobel (tanpa beda huruf) ditolak server', () => {
  assert.match(master, /function normalNamaMaster/);
  assert.match(master, /function namaMasterDobel/);
  assert.match(master, /mb_strtolower/);
  assert.match(aksiTulis, /MASTER_NAMA_DOBEL/);
  assert.match(aksiTulis, /MASTER_NAMA_KOSONG/);
});

test('aksi baca & tulis terdaftar dengan izin yang benar', () => {
  assert.match(aksiBaca, /'getMasterTiang' => \['menu' => TIANG_MENU, 'ubah' => false/);
  assert.match(aksiTulis, /'simpanMasterTiang' => \['menu' => TIANG_MENU, 'ubah' => true/);
  assert.match(aksiTulis, /'aturUrutanMasterTiang' => \['menu' => TIANG_MENU, 'ubah' => true/);
  assert.match(aksiTulis, /'aktifMasterTiang' => \['menu' => TIANG_MENU, 'ubah' => true/);
});

test('perubahan master dicatat di audit dan baris tidak dihapus', () => {
  assert.match(aksiTulis, /catatAuditTiang\(\$pdo, \$user, 'MASTER_UBAH'/);
  assert.match(aksiTulis, /SET aktif = \?/);
  assert.doesNotMatch(aksiTulis, /DELETE FROM tiang_ukuran|DELETE FROM tiang_konstruksi|DELETE FROM tiang_jaringan|DELETE FROM db_jenis_peralatan/);
});

test('impor punya mode tambah-saja supaya editan web tidak ditimpa', () => {
  assert.match(lib, /function isiBarisTiang\(PDO \$pdo, string \$tabel, array \$baris, int \$urutAwal = 1, bool \$timpa = true\)/);
  assert.match(lib, /ON DUPLICATE KEY UPDATE ' \. \$kunci\[0\]/);
  assert.match(impor, /\$timpa = strtolower\(\(string\)\(\$d\['mode'\] \?\? ''\)\) !== 'tambah'/);
  assert.match(impor, /isiBarisTiang\(\$pdo, \$tabel, \$terima, \$urutAwal, \$timpa\)/);
});

test('master memakai kolom aktif longgar (baris baru tanpa aktif tetap tampil)', () => {
  assert.match(lib, /function aktifAtauKosong/);
  assert.match(aksiBaca, /aktifAtauKosong\(\$r\['aktif'\] \?\? null\)/);
});

test('9 Des 2026: INSERT master memakai NAMA kolom kunci (konstruksi_id), bukan nilai kuncinya', () => {
  const tulis = fs.readFileSync(path.join(akar, 'hosting/sisi-api/tiang_aksi_tulis.php'), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(tulis.includes("$nilai = [$def['kunci'] => $kunci, $def['nama'] => $nama]"), 'kolom kunci = $def[kunci]');
  assert.ok(!tulis.includes('$nilai = [$kunci => $kunci'), 'tidak boleh memakai nilai kunci sebagai nama kolom (bug 1048 cannot be null)');
  assert.ok(tulis.includes('array_intersect(array_keys($nilai), $ada)'), 'hanya kolom yang punya nilai yang dikirim');
  assert.ok(tulis.includes("masterSkemaKolom($pdo, $def['tabel'])"), 'INSERT mengikuti skema tabel nyata');
});

test('9 Des 2026: konstruksiId menerima UUID impor maupun kunci master web (K0001)', () => {
  const tulis = fs.readFileSync(path.join(akar, 'hosting/sisi-api/tiang_aksi_tulis.php'), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(tulis.includes('const POLA_KONSTRUKSI_ID'), 'pola gabungan ada');
  assert.equal((tulis.match(/'konstruksiId' => \['t' => 'teks', 'maks' => 40, 'pola' => POLA_KONSTRUKSI_ID/g) || []).length, 2, 'schema sirkuit + schema tiang memakai pola');
  assert.ok(!tulis.includes("'konstruksiId' => ['t' => 'uuid'"), 'tidak lagi uuid ketat');
  const master = fs.readFileSync(path.join(akar, 'hosting/sisi-api/tiang_master.php'), 'utf8');
  assert.ok(master.includes('function uuidMaster'), 'ada pembuat UUID untuk master konstruksi');
  assert.ok(master.includes("'uuid' => true"), 'konstruksi memakai uuid');
});

test('9 Des 2026: sirkuit menerima statusVerifikasi (DATA_AWAL dari HP) supaya data awal tidak ditolak 422', () => {
  const tulis = fs.readFileSync(path.join(akar, 'hosting/sisi-api/tiang_aksi_tulis.php'), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(tulis.includes("'statusVerifikasi' => ['t' => 'pilihan', 'pilihan' => array_merge(TIANG_STATUS, [TIANG_STATUS_DATA_AWAL])]"), 'schema sirkuit menerima DATA_AWAL');
  // HP selalu mengirim kunci ini di tiap penyulang (mobile tiang_repository.dart)
  const hp = fs.readFileSync(path.join(akar, 'mobile/lib/features/tiang/tiang_repository.dart'), 'utf8');
  assert.ok(hp.includes("'statusVerifikasi': awal ? 'DATA_AWAL' : i.status"), 'HP mengirim statusVerifikasi per sirkuit');
});
