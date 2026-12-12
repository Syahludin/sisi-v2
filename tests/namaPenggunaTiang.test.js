const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const baca = fs.readFileSync(path.join(root, 'hosting', 'sisi-api', 'tiang_aksi_baca.php'), 'utf8');
const tulis = fs.readFileSync(path.join(root, 'hosting', 'sisi-api', 'tiang_aksi_tulis.php'), 'utf8');
const lib = fs.readFileSync(path.join(root, 'hosting', 'sisi-api', 'tiang_lib.php'), 'utf8');
const masuk = fs.readFileSync(path.join(root, 'hosting', 'sisi-api', 'tiang.php'), 'utf8');
const web = fs.readFileSync(path.join(root, 'web', 'src', 'pages', 'VerifikasiTiang.jsx'), 'utf8');
const hp = fs.readFileSync(path.join(root, 'mobile', 'lib', 'features', 'tiang', 'verifikasi_tiang_screen.dart'), 'utf8');

test('8 Des 2026 (Ketua): antrean verifikasi menampilkan NAMA pengirim, bukan id hash', () => {
  // peta id hash -> nama, diisi dari tiket dan dipakai saat membaca
  assert.match(lib, /'tiang_pengguna' => \['user_id', 'nama', 'tim_id', 'tim_nama', 'diperbarui'\]/);
  assert.match(lib, /function catatPenggunaTiang\(PDO \$pdo, array \$tiket\): void/);
  assert.match(lib, /function namaPenggunaTiang\(PDO \$pdo, array \$ids\): array/);
  assert.match(masuk, /catatPenggunaTiang\(\$pdo, \$tiket\)/, 'tiang.php mencatat nama tiap permintaan bertiket');
  // nama ikut disimpan saat petugas mengirim, jadi tetap ada walau pengguna belum pernah membuka lagi
  assert.match(tulis, /\$u\['data_awal_nama'\] = \$namaUser;/);
  assert.match(tulis, /usulan_oleh_nama = \?/);
  assert.match(baca, /'dataAwalNama' => teks\(\$r\['data_awal_nama'\] \?\? null\) \?: \(\$petaNama\[/);
  assert.match(baca, /'olehNama' => teks\(\$r\['usulan_oleh_nama'\] \?\? null\) \?: \(\$nama\[\$oleh\] \?\? ''\)/);
  // tampilan web + HP memakai nama, id hanya cadangan
  assert.match(web, /a\.dataAwalNama \|\| a\.dataAwalOleh/);
  assert.match(hp, /a\.teks\('dataAwalNama'\)/);
});

test('8 Des 2026: skema tiang naik supaya tabel tiang_pengguna dibuat otomatis', () => {
  assert.match(lib, /const SKEMA_TIANG_VERSI = '11';/);
  assert.match(lib, /'tiang_pengguna' => \['user_id'\],/);
});
