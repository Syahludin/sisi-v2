// 4 Des 2026 (rilis R1.1-R1.5, rencana 4A, keputusan final Ketua): header Inspeksi Jaringan SATU PER TIER per hari per tim.
// Bagian A: perilaku Apps Script yang NYATA dijalankan (harness). Bagian B: PHP hanya diperiksa lewat teks (PHP tidak ada di mesin ini);
// perilaku PHP sungguhan ada di tests/inspeksi-php.test.js (jalan bila PHP_BIN diatur) dan BELUM pernah dijalankan.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { duniaC4A } = require('./duniaC4A');
const { kodeError } = require('./gudangUji');

const API = path.join(__dirname, '..', 'hosting', 'sisi-api');
const bacaPhp = (n) => fs.readFileSync(path.join(API, n), 'utf8');
const badan = (php, nama) => {
  const i = php.indexOf('function ' + nama + '(');
  assert.ok(i >= 0, nama + ' tidak ada');
  const j = php.indexOf('\nfunction ', i + 1);
  return php.slice(i, j < 0 ? undefined : j);
};
const j = (v) => JSON.parse(JSON.stringify(v));
const ID1 = '0c0c0c0c-0000-4000-8000-0000000000a1';
const ID2 = '0c0c0c0c-0000-4000-8000-0000000000a2';
const ID3 = '0c0c0c0c-0000-4000-8000-0000000000a3';

function dunia() {
  const x = duniaC4A();
  x.sesi = { ...x.petugas, deviceId: 'dev1' };
  x.kolH = x.h.INSJAR_HEADER_.insjar_header;
  x.baris = () => x.sheets.i.insjar_header.data.slice(1).map((r) => Object.fromEntries(x.kolH.map((k, i) => [k, r[i]])));
  return x;
}

/**
 * Data warisan: header Tier kedua pada hari yang sama (dibuat sebelum aturan 6 Des 2026 "satu Tier per hari"). Aturan baru menolak pembuatannya
 * lewat buatHeaderInsJar_, tetapi pembaca (getInsJarHarian_, arsip, ubah) harus tetap membaca data lama; baris disisipkan langsung ke sheet.
 */
function sisipHeaderLama(x, headerId, tier, kmAwal, urut) {
  const k = (n) => x.kolH.indexOf(n);
  const asal = x.sheets.i.insjar_header.data[1].slice();
  asal[k('header_id')] = headerId;
  asal[k('kode_header')] = String(asal[k('kode_header')]).replace(/\d{3}$/, String(urut).padStart(3, '0'));
  asal[k('tier')] = tier;
  asal[k('km_awal')] = kmAwal;
  asal[k('km_akhir')] = '';
  asal[k('revision')] = 1;
  x.sheets.i.insjar_header.data.push(asal);
}

/* ===== A. Apps Script (jalan sungguhan) ===== */

test('R1.1 skema: kolom tier = W (indeks 22, ujung) di insjar_header; Gardu (db_insdu_header) TIDAK punya tier; Hartek tidak berubah', () => {
  const { h } = dunia();
  const hdr = Array.from(h.INSJAR_HEADER_.insjar_header);
  assert.equal(hdr.length, 23);
  assert.equal(hdr[22], 'tier', 'kolom W');
  assert.equal(hdr.slice(-2).join(), 'diubah_oleh,tier');
  assert.equal(new Set(hdr).size, hdr.length);
  const du = Array.from(h.headerInsDu_().db_insdu_header);
  assert.equal(du.length, 22);
  assert.ok(!du.includes('tier'));
  assert.deepEqual(du, hdr.slice(0, 22), 'Gardu = 22 kolom lama persis');
  assert.ok(!Array.from(h.HARTEK_HEADER_.db_Hartek_Header).includes('tier'));
});

test('R1.3 tiap Tier sekali per hari (6 Des 2026): tier sama dua kali ditolak; Tier 1 dan Tier 2 boleh di hari yang sama, setelah ditutup pun; id sama = duplikat', () => {
  const x = dunia();
  const a = x.h.buatHeaderInsJar_(x.sesi, { headerId: ID1, tier: 'Tier 1', kmAwal: 100 });
  assert.equal(a.kodeHeader, 'IJR-16130261115001');
  assert.equal(x.h.buatHeaderInsJar_(x.sesi, { headerId: ID1, tier: 'Tier 1', kmAwal: 100 }).duplikat, true, 'idempoten');
  assert.equal(kodeError(() => x.h.buatHeaderInsJar_(x.sesi, { headerId: ID2, tier: 'Tier 1', kmAwal: 100 })), 'LAPORAN_UTAMA_SUDAH_DIBUAT', 'Tier sama, id beda, perangkat sama');
  const b = x.h.buatHeaderInsJar_(x.sesi, { headerId: ID2, tier: 'Tier 2', kmAwal: 130 });
  assert.equal(b.kodeHeader, 'IJR-16130261115002', 'Tier 2 boleh di hari yang sama walau Tier 1 belum ditutup');
  x.h.ubahHeaderInsJar_(x.sesi, { headerId: ID1, revision: 1, kmAkhir: 128 });
  assert.equal(kodeError(() => x.h.buatHeaderInsJar_(x.sesi, { headerId: ID3, tier: 'Tier 2', kmAwal: 5 })), 'LAPORAN_UTAMA_SUDAH_DIBUAT', 'Tier 2 sekali per hari');
  assert.deepEqual(x.baris().map((r) => [r.kode_header, r.tier, r.km_awal]), [['IJR-16130261115001', 'Tier 1', 100], ['IJR-16130261115002', 'Tier 2', 130]]);
});

test('R1.3 Tier 2 saja boleh; Tier 1 sesudah Tier 2 boleh; perangkat lain tim sama = bergabung per Tier', () => {
  const x = dunia();
  assert.ok(x.h.buatHeaderInsJar_(x.sesi, { headerId: ID2, tier: 'Tier 2', kmAwal: 5 }).headerId);
  assert.ok(x.h.buatHeaderInsJar_(x.sesi, { headerId: ID1, tier: 'Tier 1', kmAwal: 9 }).headerId, 'Tier 1 sesudah Tier 2 boleh');
  // perangkat lain tim yang sama pada Tier 2 = digabung ke header Tier 2 yang ada
  const g = x.h.buatHeaderInsJar_({ ...x.sesi, deviceId: 'dev2' }, { headerId: '0c0c0c0c-0000-4000-8000-0000000000a4', tier: 'Tier 2', kmAwal: 7 });
  assert.deepEqual([g.digabung, g.headerId], [true, ID2]);
});

test('R1.3 header Tier BATAL tidak dihitung', () => {
  const x = dunia();
  x.h.buatHeaderInsJar_(x.sesi, { headerId: ID1, tier: 'Tier 1', kmAwal: 1 });
  const kolS = x.kolH.indexOf('status');
  x.sheets.i.insjar_header.data[1][kolS] = 'BATAL';
  assert.ok(x.h.buatHeaderInsJar_(x.sesi, { headerId: ID2, tier: 'Tier 2', kmAwal: 2 }).headerId, 'Tier 1 BATAL tidak dihitung');
});

test('migrasi: buatHeaderInsJar tanpa tier (APK lama) = kunci tier kosong, satu header per hari; header lama tetap terbaca; tidak ada UPDATE data lama', () => {
  const x = dunia();
  const a = x.h.buatHeaderInsJar_(x.sesi, { kmAwal: 10, koordinatAwal: '-3.01, 106.5' });
  assert.equal(x.baris()[0].tier, '', 'tier kosong');
  assert.equal(kodeError(() => x.h.buatHeaderInsJar_(x.sesi, {})), 'LAPORAN_UTAMA_SUDAH_DIBUAT', 'tanpa tier = kunci lama');
  assert.equal(x.h.buatHeaderInsJar_(x.sesi, { headerId: a.headerId }).duplikat, true);
  // header lama tier kosong bukan "Tier 1": Tier 2 tidak diblokir olehnya
  assert.ok(x.h.buatHeaderInsJar_(x.sesi, { headerId: ID2, tier: 'Tier 2', kmAwal: 3 }).headerId);
  // baris lama yang sudah ada di sheet (kolom tier belum ada nilainya) terbaca apa adanya
  const d = j(x.h.getInsJarHarian_(x.sesi, {}));
  assert.deepEqual(d.headers.map((hd) => hd.tier), ['', 'Tier 2']);
  // header lama masih bisa diubah (km akhir) berulang: tidak dikunci seperti header ber-Tier
  x.h.ubahHeaderInsJar_(x.sesi, { headerId: a.headerId, revision: 1, kmAkhir: 20 });
  assert.equal(x.h.ubahHeaderInsJar_(x.sesi, { headerId: a.headerId, revision: 2, kmAkhir: 25 }).revision, 3);
});

test('R1.3 K26: km akhir harus LEBIH BESAR dari km awal (InsJar); sama / lebih kecil = KM_AKHIR_KURANG; Gardu tetap boleh sama', () => {
  const x = dunia();
  assert.equal(kodeError(() => x.h.buatHeaderInsJar_(x.sesi, { tier: 'Tier 1', kmAwal: 10, kmAkhir: 10 })), 'KM_AKHIR_KURANG', 'buat: sama ditolak');
  const a = x.h.buatHeaderInsJar_(x.sesi, { headerId: ID1, tier: 'Tier 1', kmAwal: 10 });
  assert.equal(kodeError(() => x.h.ubahHeaderInsJar_(x.sesi, { headerId: a.headerId, revision: 1, kmAkhir: 10 })), 'KM_AKHIR_KURANG', 'ubah: sama ditolak (km awal tersimpan)');
  assert.equal(kodeError(() => x.h.ubahHeaderInsJar_(x.sesi, { headerId: a.headerId, revision: 1, kmAkhir: 9 })), 'KM_AKHIR_KURANG');
  assert.equal(x.h.ubahHeaderInsJar_(x.sesi, { headerId: a.headerId, revision: 1, kmAkhir: 10.5 }).revision, 2);
  // Gardu / Hartek memakai aturan lama (>=)
  assert.doesNotThrow(() => x.h.kmInsJar_(5, 5));
  assert.equal(kodeError(() => x.h.kmInsJar_(5, 4)), 'KM_AKHIR_KURANG');
  assert.equal(kodeError(() => x.h.kmInsJar_(5, 5, true)), 'KM_AKHIR_KURANG');
});

test('R1.3 header ber-Tier yang sudah ditutup: di STAGING (6 Des 2026) km akhir / km awal tetap bisa diubah; production tetap LAPORAN_SUDAH_DIKIRIM (penjaga ENV di sumber)', () => {
  const x = dunia();
  const a = x.h.buatHeaderInsJar_(x.sesi, { headerId: ID1, tier: 'Tier 1', kmAwal: 10 });
  x.h.ubahHeaderInsJar_(x.sesi, { headerId: a.headerId, revision: 1, kmAkhir: 40, kendala: 'hujan' });
  assert.equal(x.h.ubahHeaderInsJar_(x.sesi, { headerId: a.headerId, revision: 2, kmAkhir: 50 }).revision, 3, 'staging: km akhir diubah walau ditutup');
  assert.equal(x.h.ubahHeaderInsJar_(x.sesi, { headerId: a.headerId, revision: 3, kmAwal: 5 }).revision, 4, 'staging: km awal diubah walau ditutup');
  assert.deepEqual(x.baris().map((r) => [r.km_awal, r.km_akhir]), [[5, 50]]);
  const sumber = fs.readFileSync(path.join(__dirname, '..', 'backend', 'src', 'modules', '07_Inspeksi', '0703_InsJar.js'), 'utf8');
  assert.match(sumber, /cfg_\(\)\.ENV !== 'staging' && headerInsJarDitutup_\(h\)\) throw new SisiError_\('LAPORAN_SUDAH_DIKIRIM'/);
});

test('R1.3 realisasi: Tier lain ditolak pada header ber-Tier? (Apps Script tidak membatasi; pembatas hanya PHP) - jalur Sheet tetap menerima realisasi header lama', () => {
  const x = dunia();
  const a = x.h.buatHeaderInsJar_(x.sesi, {});   // header lama
  const r = x.h.simpanRealisasiInsJar_(x.sesi, { headerId: a.headerId, penyulang: 'PNY-A', tier: 'Tier 1', totalTiang: 3, section: 'ACR Palas - LBS Delas' });
  assert.equal(r.kodeRealisasi, a.kodeHeader + '-PNY.001');
});

test('R1.3 getInsJarHarian: headers[] (tiap header + tier + realisasinya), header + realisasi = header pertama; tanpa header = headers kosong', () => {
  const x = dunia();
  assert.deepEqual(j(x.h.getInsJarHarian_(x.sesi, {})), { tanggal: '2026-11-15', header: null, realisasi: [], headers: [] });
  const a = x.h.buatHeaderInsJar_(x.sesi, { headerId: ID1, tier: 'Tier 1', kmAwal: 10 });
  x.h.simpanRealisasiInsJar_(x.sesi, { headerId: a.headerId, penyulang: 'PNY-A', tier: 'Tier 1', totalTiang: 3, section: 'ACR Palas - LBS Delas' });
  x.h.ubahHeaderInsJar_(x.sesi, { headerId: a.headerId, revision: 1, kmAkhir: 20 });
  sisipHeaderLama(x, ID2, 'Tier 2', 21, 2);
  const b = { headerId: ID2 };
  x.h.simpanRealisasiInsJar_(x.sesi, { headerId: b.headerId, penyulang: 'PNY-B', tier: 'Tier 2', totalTiang: 2, section: 'GH Toboali' });
  const d = j(x.h.getInsJarHarian_(x.sesi, {}));
  assert.deepEqual(d.headers.map((hd) => [hd.kodeHeader, hd.tier, hd.kmAwal, hd.kmAkhir, hd.realisasi.map((r) => r.penyulang)]),
    [['IJR-16130261115001', 'Tier 1', 10, 20, ['PNY-A']], ['IJR-16130261115002', 'Tier 2', 21, '', ['PNY-B']]]);
  assert.equal(d.header.headerId, ID1, 'header = header pertama (APK <= 1.0.96)');
  assert.deepEqual(d.realisasi.map((r) => r.penyulang), ['PNY-A']);
  assert.equal(d.header.tier, 'Tier 1');
  assert.ok(!('realisasi' in d.header));
});

test('R1.3 arsip: dua header sehari = dua laporan (tanpa kode baru), masing-masing memuat tier', () => {
  const x = dunia();
  x.h.buatHeaderInsJar_(x.sesi, { headerId: ID1, tier: 'Tier 1', kmAwal: 10 });
  x.h.ubahHeaderInsJar_(x.sesi, { headerId: ID1, revision: 1, kmAkhir: 20 });
  sisipHeaderLama(x, ID2, 'Tier 2', 21, 2);
  x.jam.ms += 864e5;   // arsip hanya memuat hari sebelum hari ini
  const a = j(x.h.getArsipInsJar_(x.sesi, { dari: x.HARI_INI, sampai: x.HARI_INI }));
  assert.deepEqual(a.laporan.map((l) => l.header.tier).sort(), ['Tier 1', 'Tier 2']);
});

test('R1.3 kalender tim: judul laporan InsJar memuat Tier bila ada (Gardu tanpa)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'backend', 'src', 'modules', '09_Operasional', '0904_Kalender_Tim.js'), 'utf8');
  assert.match(src, /String\(h\.kode_header\) \+ \(!gardu && h\.tier \? ' · ' \+ String\(h\.tier\) : ''\)/);
});

test('R1.3 statusTimHeader_: InsJar SIAP hanya dengan km (tanpa koordinat); Hartek / Gardu (tanpa opsi) tetap butuh koordinat; dua header satu tim = satu tim', () => {
  const { h } = dunia();
  const tgl = (r) => String(r.tanggal);
  const H = (o) => ({ header_id: 'h1', tim_id: 't1', status: 'AKTIF', tanggal: '2026-11-15', km_awal: 1, km_akhir: 5, koordinat_awal: '', koordinat_akhir: '', ...o });
  const R = [{ header_id: 'h1' }];
  const st = (hs, rs, opsi) => j(h.statusTimHeader_(hs, rs, '2026-11-15', tgl, opsi));
  assert.deepEqual(st([H()], R), { status: 'LAPOR', timLapor: 1 }, 'tanpa opsi: koordinat kosong = belum SIAP (Hartek / Gardu tidak berubah)');
  assert.deepEqual(st([H()], R, { tanpaKoordinat: true }), { status: 'SIAP', timLapor: 1 });
  assert.deepEqual(st([H({ km_akhir: '' })], R, { tanpaKoordinat: true }), { status: 'LAPOR', timLapor: 1 }, 'km akhir tetap wajib');
  assert.deepEqual(st([H({ koordinat_awal: '-3,106', koordinat_akhir: '-3,107' })], R), { status: 'SIAP', timLapor: 1 }, 'Hartek / Gardu lengkap = SIAP');
  const dua = st([H(), H({ header_id: 'h2', km_akhir: '' })], [{ header_id: 'h1' }, { header_id: 'h2' }], { tanpaKoordinat: true });
  assert.deepEqual(dua, { status: 'SIAP', timLapor: 1 }, 'dua header satu tim_id = satu tim; SIAP bila salah satu lengkap');
});

test('R1.3 dataInspeksiHari_ (laporan UP3) memanggil statusTimHeader_ InsJar dengan tanpaKoordinat; Gardu (0704) tidak', () => {
  const root = path.join(__dirname, '..', 'backend', 'src', 'modules', '07_Inspeksi');
  assert.match(fs.readFileSync(path.join(root, '0703_InsJar.js'), 'utf8'), /statusTimHeader_\(H, R, tanggal, tglInsJar_, \{ tanpaKoordinat: true \}\)/);
  assert.match(fs.readFileSync(path.join(root, '0704_InsDu.js'), 'utf8'), /statusTimHeader_\(H, R, tanggal, tglInsJar_\)/);
});

/* ===== B. PHP (teks) ===== */

test('R1.1 PHP skema: SKEMA_INSPEKSI_VERSI = 6; ins_jar_header berakhir dengan tier = header tab; Hartek / Gardu tanpa tier', () => {
  const { h } = dunia();
  assert.match(bacaPhp('inspeksi_lib.php'), /SKEMA_INSPEKSI_VERSI = '6'/);
  const kolom = bacaPhp('inspeksi_kolom.php');
  const ambil = (t) => [...kolom.match(new RegExp("'" + t + "' => \\[([^\\]]*)\\],"))[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(ambil('ins_jar_header'), Array.from(h.INSJAR_HEADER_.insjar_header).filter((k) => k !== 'nomor'));
  assert.equal(ambil('ins_jar_header').at(-1), 'tier');
  assert.ok(!ambil('ins_hartek_header').includes('tier'));
  assert.ok(!ambil('ins_du_header').includes('tier'));
  assert.equal(ambil('ins_du_header').length, 21, 'Gardu: 22 kolom tab tanpa nomor');
  // tier = VARCHAR(120) (bukan id, bukan DOUBLE) lewat tipeKolomIns; ALTER hanya berjalan bila versi naik
  const lib = bacaPhp('inspeksi_lib.php');
  assert.ok(!/INSPEKSI_DOUBLE = \[[^\]]*'tier'/.test(lib));
  assert.match(lib, /if \(\$q->fetchColumn\(\) === SKEMA_INSPEKSI_VERSI\) return;/);
  assert.match(lib, /ALTER TABLE \$tabel ADD COLUMN/);
});

test('R1.2 PHP konfigurasi: perTier / kmAkhirLebihBesar / sesudahUbah HANYA di INSJAR_HEADER, tidak di HARTEK_HEADER dan INSDU_HEADER (pagar)', () => {
  const umum = bacaPhp('inspeksi_umum.php');
  const insjar = umum.slice(umum.indexOf('const INSJAR_HEADER ='), umum.indexOf('const INSJAR_TIER'));
  assert.match(insjar, /'perTier' => true, 'kmAkhirLebihBesar' => true, 'sesudahUbah' => 'tiangInsTutupHeader'/);
  for (const [berkas, nama] of [['inspeksi_hartek.php', 'HARTEK_HEADER'], ['inspeksi_insdu.php', 'INSDU_HEADER']]) {
    const php = bacaPhp(berkas);
    const i = php.indexOf('const ' + nama + ' =');
    const konfig = php.slice(i, php.indexOf('];', i));
    assert.ok(i >= 0, nama);
    for (const k of ['perTier', 'kmAkhirLebihBesar', 'sesudahUbah']) assert.ok(!konfig.includes(k), nama + ' tidak boleh memuat ' + k);
  }
  assert.equal([...umum.matchAll(/'perTier' => true/g)].length, 1);
  // satu-satunya pemanggil hartekIsianHeader memakai opsi hanya dari konfigurasi
  assert.equal([...umum.matchAll(/hartekIsianHeader\(/g)].length, 3, 'definisi + buat + ubah');
});

test('R1.2 PHP insHeaderBuat: kunci tim + tanggal + AKTIF + tier; tier hanya ditulis bila perTier; Q2 sesudah cek header yang ada (idempoten) dan sebelum tulis', () => {
  const b = badan(bacaPhp('inspeksi_umum.php'), 'insHeaderBuat');
  assert.match(b, /\$perTier = !empty\(\$k\['perTier'\]\);/);
  assert.match(b, /'tier' => \['t' => 'pilihan', 'pilihan' => INSJAR_TIER\]/);
  assert.match(b, /if \(!\$perTier \|\| teks\(\$h\['tier'\] \?\? null\) === \$tier\) \{ \$ada = \$h; break; \}/);
  assert.match(b, /\] \+ \(\$perTier \? \['tier' => \$tier\] : \[\]\), \$p, sekarangIsoTiang\(\)\)\);/);
  const iAda = b.indexOf('if ($ada !== null)'), iQ2 = b.indexOf('tiap Tier (1 dan 2) hanya SATU kali per hari'), iTulis = b.indexOf('hartekSimpan(');
  assert.ok(iAda > 0 && iQ2 > iAda && iTulis > iQ2, 'urutan: header ada (idempoten) -> Q2 -> tulis');
  assert.doesNotMatch(b, /TIER_LAIN_HARI_INI'\)?;/, 'aturan satu Tier per hari dicabut');
  assert.match(bacaPhp('inspeksi_umum.php'), /function insHeaderDitutup\(array \$h\): bool\r?\n\{\r?\n    return \(\$h\['km_akhir'\] \?\? null\) !== null && \$h\['km_akhir'\] !== '';/);
  // kode galat baru = 409
  const galat = badan(bacaPhp('inspeksi_umum.php'), 'hartekGalat');
  assert.match(galat, /'TIER1_BELUM_DITUTUP', 'TIER_LAIN_HARI_INI', 'TIER_BEDA_HEADER' => 409/);
});

test('R1.2 PHP hartekIsianHeader: K26 km akhir > awal hanya dengan $kmKetat; Hartek / Gardu tetap < ; ubah header memakai opsi yang sama', () => {
  const umum = bacaPhp('inspeksi_umum.php');
  const isian = badan(umum, 'hartekIsianHeader');
  assert.match(isian, /bool \$kmKetat = false/);
  assert.match(isian, /\(\$kmKetat \? \$d\['kmAkhir'\] <= \$d\['kmAwal'\] : \$d\['kmAkhir'\] < \$d\['kmAwal'\]\)/);
  const ubah = badan(umum, 'insHeaderUbah');
  assert.match(ubah, /!empty\(\$k\['kmAkhirLebihBesar'\]\)\);/);
  assert.match(ubah, /!empty\(\$k\['kmAkhirLebihBesar'\]\) \? \$akhir <= \$awal : \$akhir < \$awal/);
  // tutup: header ber-Tier terkunci sesudah ditutup, km awal wajib ada, kait dipanggil di dalam transaksi sebelum tulis header
  assert.match(ubah, /\$berTier && \(konfig\(\)\['env'\] \?\? ''\) !== 'staging' && insHeaderDitutup\(\$h\)\) throw hartekGalat\('LAPORAN_SUDAH_DIKIRIM'/);
  assert.match(ubah, /\$berTier && isset\(\$u\['km_akhir'\]\) && \$awal === null\) throw hartekGalat\('KM_AWAL_BELUM_ADA'/);
  assert.ok(ubah.indexOf("($k['sesudahUbah'])($pdo, $h, $u, $p)") > 0 && ubah.indexOf("($k['sesudahUbah'])") < ubah.indexOf('hartekUbah('));
  assert.match(ubah, /if \(!empty\(\$k\['sesudahUbah'\]\) && \(isset\(\$u\['km_akhir'\]\) \|\| isset\(\$u\['km_awal'\]\)\)\)/);
});

test('R1.2 PHP getInsJarHarian: headers[] + header pertama; simpanRealisasi / ubahRealisasi menolak Tier lain pada header ber-Tier (TIER_BEDA_HEADER)', () => {
  const t = bacaPhp('inspeksi_temuan.php');
  const harian = badan(t, 'insJarHarianDoc')  // 6 Des 2026: pembangun dokumen dipisah supaya segel Apps Script memakai data MySQL yang sama;
  assert.match(harian, /'tier' => teks\(\$h\['tier'\] \?\? null\), 'realisasi' => \$realisasi/);
  assert.match(harian, /'header' => \$pertama, 'realisasi' => \$headers\[0\]\['realisasi'\], 'headers' => \$headers/);
  assert.match(harian, /'header' => null, 'realisasi' => \[\], 'headers' => \[\]/);
  assert.match(badan(t, 'aksiSimpanRealisasiInsJar'), /TIER_BEDA_HEADER/);
  assert.match(badan(t, 'aksiUbahRealisasiInsJar'), /TIER_BEDA_HEADER/);
  assert.match(t, /teks\(\$hdr\['tier'\] \?\? null\) !== '' && \$d\['tier'\] !== teks\(\$hdr\['tier'\]\)/);
});

test('R1.4 PHP alur tiang: header Tier dicari saja (TIDAK dibuat), gerbang K21 sebelum realisasi, tertutup = LAPORAN_SUDAH_DIKIRIM, tanpa baca ins_jar_km', () => {
  const php = bacaPhp('inspeksi_tiang.php');
  assert.ok(!badan(php, 'tiangInsHeaderHariIni').includes('insHeaderBuat'), 'tiangInsHeaderHariIni tidak membuat header');
  assert.match(badan(php, 'tiangInsHeaderHariIni'), /teks\(\$h\['tier'\] \?\? null\) === \$tier\) return \$h;/);
  const b = badan(php, 'aksiSimpanInspeksiTiang');
  assert.ok(!b.includes('insHeaderBuat') && !b.includes('tiangInsHeaderHariIniLama') && !b.includes('tiangInsKmCari') && !b.includes('ins_jar_km'));
  assert.match(b, /\$hdr = tiangInsHeaderHariIni\(\$pdo, \$p, \$d\['tier'\]\);/);
  assert.match(b, /\$hdr === null \|\| !tiangInsAdaAngka\(\$hdr\['km_awal'\] \?\? null\)\) throw hartekGalat\('KM_AWAL_BELUM_ADA'/);
  assert.match(b, /insHeaderDitutup\(\$hdr\)\) throw hartekGalat\('LAPORAN_SUDAH_DIKIRIM'/);
  assert.ok(b.indexOf("hartekGalat('KM_AWAL_BELUM_ADA'") < b.indexOf('tiangInsRealisasi('), 'gerbang sebelum realisasi');
  assert.match(b, /tiangInsRealisasi\(\$pdo, \$hdr, \$p, \$penyulang, \$d\['section'\] \?\? '', \$d\['tier'\]\);/);
  const real = badan(php, 'tiangInsRealisasi');
  assert.ok(!real.includes('$km') && real.includes("'km_awal' => ($hdr['km_awal'] ?? '') === '' ? null : $hdr['km_awal']"), 'km awal realisasi disalin dari header');
  assert.match(php, /function tiangInsHeaderHariIni\(PDO \$pdo, array \$p, string \$tier\): \?array/);
  // H11 (rilis R1.12): simpanKmTier lama dan header TANPA Tier buatannya sudah dicabut
  assert.ok(!php.includes('aksiSimpanKmTier') && !php.includes('tiangInsHeaderHariIniLama') && !php.includes("'simpanKmTier'"));
});

test('R1.4 PHP Q1: tiang "Tidak ditemukan" ikut Tier kerja (tidak dipaksa Tier 1), tidak menjalankan Tier 2 suhu, menimpa hanya pada realisasi yang sama', () => {
  const b = badan(bacaPhp('inspeksi_tiang.php'), 'aksiSimpanInspeksiTiang');
  assert.ok(!b.includes("$d['tier'] = 'Tier 1'"), 'paksaan Tier 1 (v22-1) dicabut');
  assert.match(b, /Q1 \(Ketua 4 Des 2026, mengubah v22-1\)/);
  assert.match(b, /\} elseif \(\$d\['tier'\] === 'Tier 2' && !\$tidakDitemukan\) \{/);
  assert.match(b, /\$tierKolom = \$tidakDitemukan \? '' : tiangInsTierAngka\(\$d\['tier'\]\);/);
  assert.match(b, /\(\$tidakDitemukan \? ' AND realisasi_id = \?' : ''\)/);
});

test('R1.4 PHP getInspeksiTiangHarian: headers[] (tier, km, ditutup), laporan + tiang membawa headerId, tanpa km / kmTertunggak', () => {
  const b = badan(bacaPhp('inspeksi_tiang.php'), 'aksiGetInspeksiTiangHarian');
  assert.match(b, /'headers' => \[\], 'laporan' => \[\], 'tiang' => \[\]/);
  assert.match(b, /\$laporan\[\] = \['headerId' => \$headerId, 'realisasiId'/);
  assert.match(b, /\$tiang\[\] = \['headerId' => \$headerId, 'dihitung'/);
  assert.match(b, /'tier' => teks\(\$h\['tier'\] \?\? null\), 'kmAwal' => ns\(\$h\['km_awal'\]\)/);
  assert.match(b, /'ditutup' => insHeaderDitutup\(\$h\)/);
  assert.ok(!b.includes('kmTertunggak') && !b.includes("'km' =>") && !b.includes('ins_jar_km') && !b.includes('tiangInsKmHeader'));
  assert.ok(!bacaPhp('inspeksi_tiang.php').includes('function tiangInsKmHeader('));
});

test('R1.5 PHP tutup header: kait hanya INSJAR_HEADER; hanya realisasi ber-ins_tiang; status_panjang MENUNGGU; koordinat dari tiang pertama / terakhir; revision header tidak naik dua kali', () => {
  const php = bacaPhp('inspeksi_tiang.php');
  const tutup = badan(php, 'tiangInsTutupHeader');
  assert.match(tutup, /'status_panjang' => 'MENUNGGU', 'metode_panjang' => ''/);
  assert.match(tutup, /AND EXISTS \(SELECT 1 FROM ins_tiang t WHERE t\.realisasi_id = ins_jar_realisasi\.realisasi_id\)/);
  assert.match(tutup, /\$tutup \? ' AND EXISTS/);
  assert.match(tutup, /SELECT lat, lng FROM ins_tiang WHERE header_id = \? AND lat IS NOT NULL AND lng IS NOT NULL ORDER BY urut/);
  assert.match(tutup, /\$tambah\['koordinat_awal'\] = hartekTeksKoordinat\(\['lat' => \(float\)\$titik\[0\]\['lat'\]/);
  assert.match(tutup, /\$akhir = \$titik\[count\(\$titik\) - 1\];/);
  assert.match(tutup, /hartekAudit\(\$pdo, \$p, 'INSJAR_KM_TUTUP'/);
  assert.ok(!tutup.includes('hartekUbah(') && !tutup.includes('UPDATE ins_jar_header'), 'header ditulis sekali oleh insHeaderUbah (revision naik satu)');
  assert.ok(!tutup.includes('panjang_km'), 'panjang dihitung Apps Script (0713), bukan di sini');
  // koordinat saat simpan: awal hanya bila kosong, akhir tiap simpan, revision tidak naik
  const kor = badan(php, 'tiangInsKoordinatHeader');
  assert.match(kor, /if \(teks\(\$hdr\['koordinat_awal'\] \?\? null\) === ''\) \$u\['koordinat_awal'\] = \$teks;/);
  assert.match(kor, /\$u = \['koordinat_akhir' => \$teks, 'timestamp_update'/);
  assert.ok(!kor.includes('revision'), 'revision header milik HP, tidak dinaikkan server');
  assert.match(badan(php, 'aksiSimpanInspeksiTiang'), /if \(isset\(\$d\['koordinat'\]\)\) tiangInsKoordinatHeader\(\$pdo, \$hdr, \$d\['koordinat'\]\);/);
  // Hartek / Gardu tidak memicu kait
  for (const n of ['inspeksi_hartek.php', 'inspeksi_insdu.php']) assert.ok(!bacaPhp(n).includes('tiangInsTutupHeader') && !bacaPhp(n).includes('sesudahUbah'), n);
});

test('R1 PHP: kurung seimbang di berkas yang disentuh; php -l bila PHP_BIN ada', (t) => {
  for (const n of ['inspeksi_umum.php', 'inspeksi_temuan.php', 'inspeksi_tiang.php', 'inspeksi_lib.php', 'inspeksi_kolom.php']) {
    const kode = bacaPhp(n).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/'(?:\\.|[^'\\])*'/g, "''").replace(/"(?:\\.|[^"\\])*"/g, '""');
    const tumpuk = [];
    const pasang = { ')': '(', ']': '[', '}': '{' };
    for (const c of kode) {
      if ('([{'.includes(c)) tumpuk.push(c);
      else if (pasang[c]) assert.equal(tumpuk.pop(), pasang[c], n + ': kurung ' + c + ' tak berpasangan');
    }
    assert.equal(tumpuk.length, 0, n + ': kurung belum ditutup');
  }
  if (!process.env.PHP_BIN) return t.skip('PHP_BIN tidak diatur: php -l belum dijalankan');
  const { spawnSync } = require('child_process');
  for (const n of ['inspeksi_umum.php', 'inspeksi_temuan.php', 'inspeksi_tiang.php', 'inspeksi_lib.php', 'inspeksi_kolom.php']) {
    const r = spawnSync(process.env.PHP_BIN, ['-l', path.join(API, n)], { encoding: 'utf8' });
    assert.equal(r.status, 0, n + ': ' + r.stdout + r.stderr);
  }
});
