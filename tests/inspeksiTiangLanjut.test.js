// Inspeksi tiang lanjutan (3 Des 2026, Agent C): usulan perubahan data tiang, peralatan per penyulang, foto termal Tier 2,
// foto menyusul data (aturan offline H4). PHP tidak ada di mesin ini: yang diuji di sini struktur + aturan murni JS.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { duniaC4A } = require('./duniaC4A');

const API = path.join(__dirname, '..', 'hosting', 'sisi-api');
const bacaPhp = (n) => fs.readFileSync(path.join(API, n), 'utf8');

/** Buang komentar dan isi string PHP ('...' dan "..."), sisanya kode. Lebih ketat dari regex: kutip di dalam string lain tidak mengacaukan. */
function kodeSaja(php) {
  let o = '';
  for (let i = 0; i < php.length; i++) {
    const c = php[i];
    if (c === '/' && php[i + 1] === '*') { i = php.indexOf('*/', i + 2) + 1; continue; }
    if ((c === '/' && php[i + 1] === '/') || c === '#') { while (i < php.length && php[i] !== '\n') i++; continue; }
    if (c === "'" || c === '"') {
      i++;
      while (i < php.length && php[i] !== c) { if (php[i] === '\\') i++; i++; }
      o += c + c;
      continue;
    }
    o += c;
  }
  return o;
}

function kurungSeimbang(nama) {
  const tumpuk = [];
  const pasang = { ')': '(', ']': '[', '}': '{' };
  for (const c of kodeSaja(bacaPhp(nama))) {
    if ('([{'.includes(c)) tumpuk.push(c);
    else if (pasang[c]) assert.equal(tumpuk.pop(), pasang[c], nama + ': kurung tidak seimbang');
  }
  assert.equal(tumpuk.length, 0, nama + ': kurung tidak tertutup');
}

test('PHP yang disentuh: kurung seimbang (komentar dan string dibuang)', () => {
  for (const n of ['inspeksi_tiang.php', 'tiang_aksi_baca.php', 'tiang_aksi_tulis.php', 'tiang_lib.php', 'inspeksi_lib.php']) kurungSeimbang(n);
});

test('registri: unggahFotoInspeksiTiang (petugas), kirimUsulanTiang (petugas), putuskanUsulanTiang (admin), getTiangInspeksi (petugas)', () => {
  const ins = bacaPhp('inspeksi_tiang.php');
  assert.match(ins, /'unggahFotoInspeksiTiang' => \['menu' => 'OPS_INSJAR_INPUT', 'ubah' => true, 'petugas' => true, 'fn' => 'aksiUnggahFotoInspeksiTiang'\]/);
  assert.match(ins, /function aksiUnggahFotoInspeksiTiang\(array \$data, array \$tiket\): array/);
  const dart = fs.readFileSync(path.join(__dirname, '..', 'mobile', 'lib', 'features', 'inspeksi', 'inspeksi_api.dart'), 'utf8');
  assert.ok(dart.includes("'unggahFotoInspeksiTiang'"), 'kAksiInspeksi mengarahkan aksi foto ke PHP');

  const tulis = bacaPhp('tiang_aksi_tulis.php');
  assert.match(tulis, /'kirimUsulanTiang' => \['menu' => \[TIANG_DATA_AWAL_MENU, 'OPS_INSJAR_INPUT'\], 'ubah' => true, 'petugas' => true, 'fn' => 'aksiKirimUsulanTiang'\]/);
  assert.match(tulis, /'putuskanUsulanTiang' => \['menu' => TIANG_MENU, 'ubah' => true, 'fn' => 'aksiPutuskanUsulanTiang'\]/, 'keputusan usulan hanya admin');
  const baca = bacaPhp('tiang_aksi_baca.php');
  assert.match(baca, /'getTiangInspeksi' => \[[^\]]*\], 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetTiangInspeksi'\]/);
  assert.match(baca, /'getTiangJalur' => \['menu' => TIANG_MENU, 'ubah' => false, 'fn' => 'aksiGetTiangJalur'\]/, 'getTiangJalur tetap admin (tes PHP 403 petugas)');
});

test('regresi: closure simpanVerifikasiTiangInti membawa $alatKirim / $alatKetKirim (dulu null di dalam, peralatan tidak tersimpan)', () => {
  const tulis = bacaPhp('tiang_aksi_tulis.php');
  const inti = tulis.slice(tulis.indexOf('function simpanVerifikasiTiangInti'));
  const m = inti.match(/denganOperasi\(\$pdo, \$d\['opId'\], function \(\) use \(([^)]*)\)/);
  assert.ok(m, 'closure denganOperasi ditemukan');
  for (const v of ['$alatKirim', '$alatKetKirim', '$alatSirkuit', '$formBaru', '$usul', '$mode']) assert.ok(m[1].includes(v), v + ' ikut use');
});

test('kolom baru: tiang_tiang usulan_* + nama pengirim, tiang_sirkuit peralatan_sirkuit di ujung; sama dengan header Sheet (tanpa No); versi skema 9', () => {
  const lib = bacaPhp('tiang_lib.php');
  assert.match(lib, /const SKEMA_TIANG_VERSI = '11';/);
  const kolom = (tabel) => {
    const m = lib.match(new RegExp("'" + tabel + "' => \\[([\\s\\S]*?)\\],\\n"));
    return [...m[1].replace(/\/\/[^\n]*/g, '').matchAll(/'([a-z_0-9]+)'/g)].map((x) => x[1]);
  };
  const tiang = kolom('tiang_tiang');
  const sirkuit = kolom('tiang_sirkuit');
  assert.deepEqual(tiang.slice(-6), ['usulan_data', 'usulan_oleh', 'usulan_pada', 'usulan_alasan', 'data_awal_nama', 'usulan_oleh_nama']);
  assert.deepEqual(sirkuit.slice(-2), ['peralatan_sirkuit', 'peralatan_keterangan']);
  const { h } = duniaC4A();
  assert.deepEqual(tiang, [...h.TIANG_HEADER_.db_Tiang].slice(1), 'TIANG_KOLOM tiang_tiang = db_Tiang tanpa No');
  assert.deepEqual(sirkuit, [...h.TIANG_HEADER_.db_Tiang_Sirkuit].slice(1), 'TIANG_KOLOM tiang_sirkuit = db_Tiang_Sirkuit tanpa No');
  assert.match(lib, /const TIANG_TEKS_PANJANG = \[[^\]]*'usulan_data', 'usulan_alasan'\]/, 'isian usulan JSON bertipe TEXT');
});

test('tingkat peralatan (aturan v21-J): kolom tingkat menang, kosong = GSW / IGSW TIANG selain itu PENYULANG; ikut daftar tiang', () => {
  const { h } = duniaC4A();
  assert.equal(h.tingkatPeralatan_('', 'GSW'), 'TIANG');
  assert.equal(h.tingkatPeralatan_(null, 'IGSW 2 Sisi'), 'TIANG');
  assert.equal(h.tingkatPeralatan_('', 'Arrester'), 'PENYULANG');
  assert.equal(h.tingkatPeralatan_('', 'Gardu'), 'PENYULANG');
  assert.equal(h.tingkatPeralatan_('', 'Lightning Arrester GSW'), 'PENYULANG', 'hanya diawali GSW / IGSW');
  assert.equal(h.tingkatPeralatan_('tiang', 'Arrester'), 'TIANG', 'kolom master menang');
  assert.equal(h.tingkatPeralatan_('PENYULANG', 'GSW'), 'PENYULANG');
  assert.deepEqual([...h.HARTEK_MASTER_HEADER_.db_jenis_peralatan].slice(-2), ['diubah_oleh', 'tingkat'], 'kolom tingkat di ujung');
  const baca = bacaPhp('tiang_aksi_baca.php');
  assert.ok(baca.includes("preg_match('/^I?GSW\\b/i', trim($nama))"), 'cermin PHP memakai pola yang sama');
});

test('foto termal: pemilik SUHU (slot THERMAL -> foto_thermal_*) di PHP dan nama folder arsip di Apps Script', () => {
  assert.match(bacaPhp('inspeksi_lib.php'), /'SUHU' => \['tabel' => 'ins_tiang_suhu', 'kunci' => 'suhu_id', 'kode' => 'kode_suhu', 'slot' => \['THERMAL' => 'foto_thermal'\]\]/);
  const { h } = duniaC4A();
  assert.equal(h.INSPEKSI_ARSIP_JENIS_.SUHU, 'Thermal Tiang');
  const ins = bacaPhp('inspeksi_tiang.php');
  assert.ok(ins.includes("throw hartekGalat('FIELD_WAJIB', 'foto termal '"), 'WASPADA / KRITIS tanpa foto ditolak');
  assert.ok(ins.includes("empty($d['fotoMenyusul'])"), 'foto menyusul dikecualikan');
  assert.ok(h.INSJAR_HEADER_.insjar_tiang_suhu.includes('foto_thermal_file_id'));
});

test('getTiangInspeksi per penyulang (1.0.99, J1): daftar penyulang, filter penyulang, kode lama tetap', () => {
  const baca = bacaPhp('tiang_aksi_baca.php');
  const fungsi = (nama) => {
    const i = baca.indexOf('function ' + nama + '(');
    assert.ok(i >= 0, nama + ' ada');
    return baca.slice(i, baca.indexOf('\n}\n', i));
  };
  const inspeksi = fungsi('aksiGetTiangInspeksi');
  assert.ok(inspeksi.includes('aksiGetTiangJalur($d, $tiket)'), 'dengan kode tetap memanggil aksiGetTiangJalur');
  assert.ok(inspeksi.includes("'penyulang' => daftarPenyulangInspeksi()"), 'cabang tanpa kode memuat penyulang');
  assert.ok(inspeksi.includes("'jalur' => array_map"), 'jalur tetap ada');
  assert.ok(inspeksi.includes('aksiGetTiangPenyulang(trim($p))'), 'dengan penyulang memanggil aksiGetTiangPenyulang');
  assert.ok(inspeksi.includes("'Penyulang wajib diisi (maks 100 karakter).'"), 'validasi penyulang');
  assert.ok(inspeksi.includes('mb_strlen(trim($p)) > 100'), 'batas 100 karakter');

  const daftar = fungsi('daftarPenyulangInspeksi');
  assert.ok(daftar.includes('s.aktif = 1 AND t.aktif = 1'), 'sirkuit dan tiang aktif saja');
  assert.ok(daftar.includes('strtoupper($nama)'), 'huruf besar-kecil dianggap sama');
  assert.ok(daftar.includes('strnatcasecmp'), 'urut nama');

  const tiangPny = fungsi('aksiGetTiangPenyulang');
  assert.ok(tiangPny.includes('UPPER(TRIM(penyulang)) = UPPER(TRIM(?))'), 'cocok penyulang tanpa peka huruf');
  assert.ok(tiangPny.includes("'penyulang' => $penyulang, 'tiang' => $tiang"), 'jawaban penyulang + tiang');
  assert.ok(tiangPny.includes('sirkuitAktifPerTiang($pdo, "SELECT tiang_id FROM tiang_tiang WHERE $filter", $param)'), 'sirkuit semua penyulang per tiang');

  const tulis = bacaPhp('tiang_aksi_tulis.php');
  assert.ok(!tulis.includes('aksiGetTiangPenyulang'), 'tidak ada aksi penyulang di berkas tulis');
  assert.match(baca, /'getTiangInspeksi' => \[[^\]]*\], 'ubah' => false, 'petugas' => true, 'fn' => 'aksiGetTiangInspeksi'\]/, 'registrasi tidak berubah');
});

test('getTiangInspeksi semua (5 Des 2026, L1): semua tiang aktif, versi sidik, tidakBerubah; kode dan penyulang tetap', () => {
  const baca = bacaPhp('tiang_aksi_baca.php');
  const fungsi = (nama) => {
    const i = baca.indexOf('function ' + nama + '(');
    assert.ok(i >= 0, nama + ' ada');
    return baca.slice(i, baca.indexOf('\n}\n', i));
  };
  const inspeksi = fungsi('aksiGetTiangInspeksi');
  assert.ok(inspeksi.includes("($d['semua'] ?? false) === true"), 'cabang semua ada');
  assert.ok(inspeksi.indexOf("'semua'") < inspeksi.indexOf('aksiGetTiangPenyulang(trim($p))'), 'cabang semua sebelum penyulang');
  assert.ok(inspeksi.includes('aksiGetTiangJalur($d, $tiket)'), 'cabang kode tetap');
  assert.ok(inspeksi.includes("'penyulang' => daftarPenyulangInspeksi()"), 'cabang tanpa kode tetap');

  const semua = fungsi('aksiGetTiangSemua');
  assert.ok(semua.includes('LIMIT 30000'), 'batas 30000 tiang');
  assert.ok(semua.includes('ORDER BY urut, tiang_id'), 'urut urut lalu tiang_id');
  assert.ok(semua.includes('sirkuitAktifPerTiang'), 'sirkuit per tiang');
  assert.ok(semua.includes('tiangKeApi($r'), 'bentuk tiang sama dengan jalur lain');
  assert.ok(semua.includes("['semua' => true, 'versi' => $v, 'tiang' => $tiang]"), 'jawaban semua');
  assert.ok(semua.includes("'tidakBerubah' => true"), 'jawaban versi sama ringkas');

  const versi = fungsi('versiDataTiang');
  assert.ok(versi.includes('md5('), 'sidik md5');
  assert.ok(versi.includes('MAX(diubah_pada) FROM tiang_tiang'), 'waktu ubah tiang');
  assert.ok(versi.includes('MAX(diubah_pada) FROM tiang_sirkuit'), 'waktu ubah sirkuit');
  assert.ok(versi.includes('COUNT(*) FROM tiang_sirkuit WHERE aktif = 1'), 'jumlah sirkuit aktif');
});
