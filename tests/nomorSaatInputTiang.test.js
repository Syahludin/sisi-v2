const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const PHP = fs.readFileSync(path.join(__dirname, '..', 'hosting', 'sisi-api', 'tiang_aksi_tulis.php'), 'utf8');
const NOMOR = fs.readFileSync(path.join(__dirname, '..', 'hosting', 'sisi-api', 'tiang_nomor.php'), 'utf8');

test('9 Des 2026 (Ketua): nomor tiang dibuat saat input dari penyulang yang dipilih', () => {
  assert.match(PHP, /function nomorOtomatisTiang\(PDO \$pdo, string \$penyulang, string \$indukId, \?array \$koor\): \?string/);
  assert.match(PHP, /nomorOtomatisTiang\(\$pdo, \$pnyPilih, \$indukNomor, \$koorBaru\)/, 'dipanggil saat simpan');
  assert.match(PHP, /INSERT INTO tiang_penyulang \(token, nama, dibuat_pada\)/, 'token penyulang dibuat otomatis');
  assert.match(PHP, /usulNomorBaru\(\$lama, \$dekat, \$token, \$induk, \$arah\)/, 'memakai usul nomor yang sama');
  assert.match(PHP, /tiang_sirkuit WHERE tiang_id = \? AND aktif = 1 AND TRIM\(COALESCE\(induk_tiang_id/, 'induk diambil dari sirkuit bila tidak dikirim');
});

// 8 Des 2026: bug produksi "Duplicate entry 'PALAS|0001' for key 'ux_tiang_nomor_kunci'" — data awal petugas tidak pernah masuk.
// Pencarian nomor terpakai memakai pemisah '|' padahal kolom nomor_tiang berformat titik (PALAS.0001), jadi hasilnya selalu kosong
// dan setiap tiang baru diusulkan nomor 0001 lagi sampai ditolak indeks unik.
test('nomor otomatis mencari nomor terpakai dengan format TITIK (bukan pemisah kunci)', () => {
  assert.doesNotMatch(PHP, /\$grup = \$induk === ''/, 'variabel grup ber-pemisah | harus sudah dibuang');
  assert.match(PHP, /SELECT nomor_tiang FROM tiang_tiang WHERE nomor_tiang LIKE \?/, 'pencarian grup memakai nomor_tiang');
  assert.match(PHP, /\$lq->execute\(\[\$token \. '\.%'\]\)/, 'pola grup = TOKEN. bukan TOKEN|');
  assert.match(PHP, /\$dq->execute\(\[\$token \. '\.%'\]\)/, 'pencarian tiang dekat juga memakai titik');
});

test('nomor dari server dijamin bebas sebelum dipakai (cek nomor_kunci + naik nomor)', () => {
  assert.match(NOMOR, /function nomorKunciTerpakai\(PDO \$pdo, \?string \$kunci\): bool/);
  assert.match(NOMOR, /SELECT 1 FROM tiang_tiang WHERE nomor_kunci = \? LIMIT 1/, 'nomor_kunci juga berlaku untuk baris nonaktif');
  assert.match(NOMOR, /function nomorBerikutTiang\(string \$nomor\): string/);
  assert.match(PHP, /if \(!nomorKunciTerpakai\(\$pdo, kunciNomorTiang\(\$otomatis\)\)\) break;/, 'loop menaikkan nomor sampai bebas');
  assert.match(PHP, /nomorBerikutTiang\(\$otomatis\)/);
});

test('bentrok indeks unik nomor tiang dijawab galat domain, bukan 500', () => {
  assert.match(PHP, /throw new TiangGalat\(409, 'NOMOR_TIANG_SUDAH_ADA'\);/, 'galat domain untuk nomor bentrok');
  assert.match(PHP, /str_contains\(\$pesanDb, 'ux_tiang_nomor_kunci'\)/);
});
