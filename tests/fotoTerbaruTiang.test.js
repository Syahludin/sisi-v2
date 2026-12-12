/**
 * 11 Des 2026 (Ketua): alur Tier 1 tiang terverifikasi = History Tiang + foto terbaru wajib + cek Sama / Tidak sama.
 * Server: (1) kirimFotoTiangPetugas pada tiang TERVERIFIKASI tidak menimpa titik (koordinat opsional); (2) simpanInspeksiTiang menerima
 * wajibFotoTerbaru dan menolak FOTO_TERBARU_BELUM_ADA bila foto tiang / konstruksi belum diganti HARI INI; (3) tiangKeApi membawa fotoTiangPada.
 * Pemeriksaan statis selalu jalan; uji fungsi memakai PHP: PHP_BIN=<path php> node --test tests/fotoTerbaruTiang.test.js
 */
const assert = require('assert');
const test = require('node:test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const API = path.join(__dirname, '..', 'hosting', 'sisi-api');
const baca = (f) => fs.readFileSync(path.join(API, f), 'utf8');
const PHP = process.env.PHP_BIN;

test('statis: kirimFotoTiangPetugas - koordinat opsional, tiang TERVERIFIKASI tidak menimpa titik, belum terverifikasi tetap wajib koordinat', () => {
  const s = baca('tiang_aksi_tulis.php');
  const fn = s.slice(s.indexOf('function aksiKirimFotoTiangPetugas'), s.indexOf('function aksiPutuskanUsulanTiang'));
  assert.doesNotMatch(fn, /'koordinat' => \['t' => 'koordinat', 'wajib' => true/, 'koordinat tidak lagi wajib di skema (dicek menurut status)');
  assert.match(fn, /\$terverifikasi = teks\(\$lama\['status_verifikasi'\]\) === 'TERVERIFIKASI'/);
  assert.match(fn, /if \(!\$terverifikasi && \$koor === null\) throw new TiangGalat\(422, 'DATA_TIDAK_VALID'/);
  assert.match(fn, /\$ubah = \$terverifikasi \? \[\] : \[/, 'titik hanya ditulis untuk tiang belum terverifikasi');
  assert.match(fn, /foto_tiang_pada/, 'penanda waktu foto tetap ditulis');
  assert.match(fn, /unset\(\$isianSaja\['foto'\]\)/, 'kunci foto dibuang sebelum validasiTiang (kalau tidak: "foto tidak dikenal" 422)');
});

test('statis: simpanInspeksiTiang punya gerbang wajibFotoTerbaru khusus Tier 1, kode FOTO_TERBARU_BELUM_ADA = 409', () => {
  const s = baca('inspeksi_tiang.php');
  assert.match(s, /'wajibFotoTerbaru' => \['t' => 'bool'\]/);
  assert.match(s, /!empty\(\$d\['wajibFotoTerbaru'\]\) && \$d\['tier'\] === 'Tier 1' && !\$tidakDitemukan && !tiangFotoTerbaruHariIni/);
  assert.ok(s.indexOf("'FOTO_TERBARU_BELUM_ADA'") < s.indexOf("hartekGalat('KM_AWAL_BELUM_ADA'"), 'gerbang foto dicek sebelum header Tier');
  assert.match(baca('inspeksi_umum.php'), /'FOTO_TERBARU_BELUM_ADA'/, 'dipetakan ke 409 di hartekGalat');
});

test('statis: tiangKeApi membawa penanda waktu + nama pengganti foto untuk History Tiang HP', () => {
  const s = baca('tiang_aksi_baca.php');
  for (const k of ['fotoTiangPada', 'fotoTiangOleh', 'fotoKepalaPada', 'fotoKepalaOleh']) assert.match(s, new RegExp(`'${k}' => teks`), k);
});

test('fungsi: tiangFotoTerbaruHariIni = true hanya bila KEDUA foto diganti hari ini (WIB); kosong / kemarin / tiang tak ada = false', { skip: !PHP && 'PHP_BIN tidak diatur' }, () => {
  const src = baca('inspeksi_tiang.php');
  const a = src.indexOf('function tiangFotoTerbaruHariIni');
  const fn = src.slice(a, src.indexOf('\n}\n', a) + 3);
  assert.ok(fn.length > 100);
  const kode = `<?php
function teks($v): string { return trim((string)($v ?? '')); }
function hartekHariIni(): string { return (new DateTimeImmutable('now', new DateTimeZone('Asia/Jakarta')))->format('Y-m-d'); }
${fn}
$pdo = new PDO('sqlite::memory:');
$pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
$pdo->exec('CREATE TABLE tiang_tiang (tiang_id TEXT, aktif INT, foto_tiang_pada TEXT, foto_kepala_pada TEXT)');
$kini = gmdate('Y-m-d\\\\TH:i:s') . '.000Z';
$kemarin = gmdate('Y-m-d\\\\TH:i:s', time() - 2 * 86400) . '.000Z';
$i = $pdo->prepare('INSERT INTO tiang_tiang VALUES (?, 1, ?, ?)');
$i->execute(['ok', $kini, $kini]); $i->execute(['satu', $kini, '']); $i->execute(['lama', $kemarin, $kini]); $i->execute(['kosong', '', '']);
echo json_encode(array_map(fn ($id) => tiangFotoTerbaruHariIni($pdo, $id), ['ok', 'satu', 'lama', 'kosong', 'tidakada']));`;
  const f = path.join(process.env.TMPDIR || os.tmpdir(), 'ftb-' + Date.now() + '.php');
  fs.writeFileSync(f, kode);
  try {
    const out = execFileSync(PHP, [f], { encoding: 'utf8' });
    assert.deepStrictEqual(JSON.parse(out), [true, false, false, false, false]);
  } finally { fs.rmSync(f, { force: true }); }
});
