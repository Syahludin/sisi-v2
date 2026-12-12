'use strict';
/** 6 Des 2026: temuan Inspeksi Tiang wajib dua foto (foto temuan + foto tiang), tujuan db_temuan_inspeksi (slot TEMUAN / TIANG pemilik TEMUAN). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const php = fs.readFileSync(path.join(__dirname, '..', 'hosting', 'sisi-api', 'inspeksi_tiang.php'), 'utf8');
const lib = fs.readFileSync(path.join(__dirname, '..', 'hosting', 'sisi-api', 'inspeksi_lib.php'), 'utf8');

test('slot foto pemilik TEMUAN = foto_temuan + foto_tiang (kolom db_temuan_inspeksi)', () => {
  assert.match(lib, /'TEMUAN' => \['tabel' => 'ins_temuan'[^\]]*'slot' => \['TEMUAN' => 'foto_temuan', 'TIANG' => 'foto_tiang'\]/);
});

test('simpanInspeksiTiang: temuan baru tanpa fotoMenyusul wajib foto temuan SAJA; foto tiang disalin server dari data verifikasi tiang (6 Des 2026)', () => {
  assert.match(php, /empty\(\$fotoSiap\['TEMUAN'\]\)\) throw hartekGalat\('FIELD_WAJIB', 'foto temuan '/);
  assert.doesNotMatch(php, /empty\(\$fotoSiap\['TIANG'\]\)\) throw/);
  assert.match(php, /insSalinFotoTiang\(\$pdo, teks\(\$d\['tiangId'\] \?\? null\), \$tid\);/);
  const umum = fs.readFileSync(path.join(__dirname, '..', 'hosting', 'sisi-api', 'inspeksi_umum.php'), 'utf8');
  assert.match(umum, /function insSalinFotoTiang\(PDO \$pdo, string \$tiangId, string \$temuanId\): void/);
  assert.match(umum, /\['TIANG', \$tiangId, 'TIANG'\]/);
  assert.match(umum, /\['TEMUAN', \$temuanId, 'TIANG', \$f\['path'\]/);
});

test('unggahFotoInspeksiTiang: slot TEMUAN / TIANG dipilih pemanggil, disimpan ke pemilik TEMUAN', () => {
  assert.match(php, /'slot' => \['t' => 'pilihan', 'pilihan' => \['TEMUAN', 'TIANG'\]\]/);
  assert.match(php, /hartekBacaFoto\(\[\$slot => \$foto\], 'TEMUAN'\)/);
});

test('simpanInspeksiTiang: header ditutup tetap menolak (LAPORAN_SUDAH_DIKIRIM) kecuali env staging (6 Des 2026)', () => {
  assert.match(php, /\$bolehUbahTutup = \(konfig\(\)\['env'\] \?\? ''\) === 'staging';/);
  assert.match(php, /!\$bolehUbahTutup && insHeaderDitutup\(\$hdr\)\) throw hartekGalat\('LAPORAN_SUDAH_DIKIRIM'/);
  assert.match(php, /!\$bolehUbahTutup && teks\(\$real\['ditutup_pada'\] \?\? null\) !== ''\) throw hartekGalat\('LAPORAN_SUDAH_DIKIRIM'/);
});

test('getIsianInspeksiTiang: tiap temuan membawa slot foto yang SUDAH di server (HP menampilkan lagi, tidak minta foto ulang)', () => {
  assert.match(php, /\$fb = hartekFotoBaris\(\$pdo, 'TEMUAN', \(string\)\$tm\['temuan_id'\], \$tm\);/);
  assert.match(php, /'statusWo' => teks\(\$tm\['status_wo'\]\), 'fotoServer' => \$fotoAda\]/);
});

const baca = fs.readFileSync(path.join(__dirname, '..', 'hosting', 'sisi-api', 'tiang_aksi_baca.php'), 'utf8');
test('peralatan tiang (6 Des 2026): master dibaca dari ins_salinan_master (tempat Apps Script menyalinnya), bukan tabel db_jenis_peralatan yang tidak ada', () => {
  assert.match(baca, /function barisMasterPeralatan\(PDO \$pdo\): array/);
  assert.match(baca, /SELECT data FROM ins_salinan_master WHERE tabel = \?/);
  assert.match(baca, /\$q->execute\(\['db_jenis_peralatan'\]\)/);
  // daftar pilihan dan peta nama sama-sama memakai pembaca itu
  assert.match(baca, /\$rows = barisMasterPeralatan\(\$pdo\);/);
  assert.match(baca, /foreach \(barisMasterPeralatan\(db\(\)\) as \$r\)/);
  const tanpaPembaca = baca.replace(/function barisMasterPeralatan[\s\S]*?\r?\n\}\r?\n/, '');
  assert.doesNotMatch(tanpaPembaca, /SELECT \* FROM db_jenis_peralatan/);
});

const ekspor = fs.readFileSync(path.join(__dirname, '..', 'hosting', 'sisi-api', 'ekspor_inspeksi.php'), 'utf8');
const segel = fs.readFileSync(path.join(__dirname, '..', 'backend', 'src', 'modules', '02_Sistem', '0203_SinkronAtomik.js'), 'utf8');
test('segel sinkron Inspeksi Jaringan (6 Des 2026): server menyusun ringkasan dari MySQL (ekspor_inspeksi insjar_harian), bukan Sheet salinan 10 menit', () => {
  assert.match(php.length ? fs.readFileSync(path.join(__dirname, '..', 'hosting', 'sisi-api', 'inspeksi_temuan.php'), 'utf8') : '', /function insJarHarianDoc\(PDO \$pdo, string \$timId, string \$tanggal\): array/);
  assert.match(ekspor, /'insjar_harian' => eksporInsJarHarianIns\(\$pdo, \$d\)/);
  assert.match(ekspor, /return insJarHarianDoc\(\$pdo, \$tim, \$tgl\);/);
  assert.match(segel, /jenis: 'insjar_harian', tim_id: String\(sesi\.timId\), tanggal: tanggalHariIniHartek_\(\)/);
  assert.match(segel, /if \(konf && infoVersi_\(\)\.inspeksiApi\)/);
});


const temuanPhp = fs.readFileSync(path.join(__dirname, '..', 'hosting', 'sisi-api', 'inspeksi_temuan.php'), 'utf8');
const tiangPhp = fs.readFileSync(path.join(__dirname, '..', 'hosting', 'sisi-api', 'inspeksi_tiang.php'), 'utf8');
test('WA per segmen (6 Des 2026): getInsJarHarian mengirim segmenRinci (tiang + km per segmen) dan panjang realisasi per realisasi', () => {
  assert.match(temuanPhp, /function insRincianSegmen\(array \$baris, \?PDO \$pdo = null\): array/);
  assert.match(temuanPhp, /function insJarakKm\(float \$lat1, float \$lng1, float \$lat2, float \$lng2\): float/);
  assert.match(temuanPhp, /'segmenRinci' => insRincianSegmen\(/);
  assert.match(temuanPhp, /'panjangKm' => ns\(\$r\['panjang_km'\]\), 'statusPanjang' => teks\(\$r\['status_panjang'\]\)/);
  // tiang tidak ditemukan tidak dihitung; jarak hanya antar tiang berurutan di segmen yang sama
  const rincian = temuanPhp.slice(temuanPhp.indexOf('function insUrutTiangPeriksa'), temuanPhp.indexOf('function aksiBuatHeaderInsJar'));   // 8 Des 2026: urutan+filter dipindah ke insUrutTiangPeriksa
  assert.match(rincian, /TIDAK_DITEMUKAN/);
  assert.match(rincian, /\$akhir\[\$sg\]/);
});
test('segmen + nomor tiang ikut tersimpan ke ins_temuan (db_temuan_inspeksi) dan ins_tiang dari alur Inspeksi Tiang', () => {
  assert.match(tiangPhp, /'segmen' => \$d\['segmen'\] \?\? '', 'nomor_tiang' => insNomorTiang\(\$d\['nomorTiang'\] \?\? null\)/);
  const tulis = tiangPhp.slice(tiangPhp.indexOf('function tiangInsTulisTemuan'), tiangPhp.indexOf('/* ----- Tier 2: suhu'));
  assert.match(tulis, /'segmen' => \$d\['segmen'\] \?\? ''/);
  assert.match(tulis, /'nomor_tiang' => insNomorTiang\(\$d\['nomorTiang'\] \?\? null\)/);
});


const umumPhp = fs.readFileSync(path.join(__dirname, '..', 'hosting', 'sisi-api', 'inspeksi_umum.php'), 'utf8');
test('segmen WA (6 Des 2026): server mengisi segmen dari master (tiang_sirkuit.segmen_id -> tiang_segmen.nama), saat simpan dan saat baca data lama', () => {
  assert.match(umumPhp, /function insSegmenTiang\(PDO \$pdo, string \$tiangId, string \$penyulang\): string/);
  assert.match(umumPhp, /FROM tiang_sirkuit k JOIN tiang_segmen s ON s\.segmen_id = k\.segmen_id WHERE k\.tiang_id = \? AND k\.penyulang = \?/);
  // simpan: HP tidak mengirim segmen -> server isi sebelum menulis ins_tiang / ins_temuan / ins_tiang_suhu
  assert.match(tiangPhp, /insSegmenTiang\(\$pdo, teks\(\$d\['tiangId'\] \?\? null\), \$penyulang\)/);
  assert.match(tiangPhp, /\$d\['segmen'\] = \$sgMaster/);
  // baca: baris lama tanpa segmen (rincian tiang dan temuan) memakai master
  assert.match(temuanPhp, /insRincianSegmen\(array \$baris, \?PDO \$pdo = null\): array/);
  assert.match(temuanPhp, /insSegmenTiang\(\$pdo, teks\(\$b\['tiang_id'\] \?\? null\), teks\(\$b\['penyulang'\] \?\? null\)\)/);
  assert.match(temuanPhp, /insSegmenTiang\(\$pdo, teks\(\$t\['tiang_id'\] \?\? null\), teks\(\$t\['penyulang'\] \?\? null\)\)/);
});

test('rincian tiang (6 Des 2026): getIsianInspeksiTiang mengirim identitas (nomor, penyulang, section, segmen, sisi jalan dari data verifikasi, Tier, jam) untuk Tier 1 dan Tier 2', () => {
  assert.match(tiangPhp, /function tiangInsIdentitas\(PDO \$pdo, array \$t\): array/);
  assert.match(tiangPhp, /SELECT sisi_jalan FROM tiang_tiang WHERE tiang_id = \?/);
  assert.equal((tiangPhp.match(/'identitas' => tiangInsIdentitas\(\$pdo, \$t\)/g) || []).length, 2, 'dikirim di jawaban Tier 1 dan Tier 2');
});

test('8 Des 2026: kms penyulang = total jarak antar tiang hari itu (insJarakRantaiTiang), dikirim sebagai kmTiang per realisasi', () => {
  const t = fs.readFileSync(path.join(__dirname, '..', 'hosting', 'sisi-api', 'inspeksi_temuan.php'), 'utf8');
  assert.match(t, /function insJarakRantaiTiang\(array \$baris\): float/);
  assert.match(t, /function insUrutTiangPeriksa\(array \$baris\): array/);
  assert.match(t, /'kmTiang' => insJarakRantaiTiang\(/);
  const f = t.slice(t.indexOf('function insJarakRantaiTiang'), t.indexOf('function insRincianSegmen'));
  assert.match(f, /TIDAK_DITEMUKAN/, 'tiang tidak ditemukan dilewati');
  assert.match(f, /round\(\$km, 3\)/);
  // segmen dan total memakai urutan yang sama
  assert.match(t.slice(t.indexOf('function insRincianSegmen'), t.indexOf('function aksiBuatHeaderInsJar')), /insUrutTiangPeriksa\(\$baris\)/);
});

