'use strict';
/**
 * 9 Des 2026 (Ketua): panjang realisasi InsJar = JUMLAH JARAK TIANG (garis lurus antar tiang berurutan),
 * bukan rute jalan kendaraan. Kasus nyata: 71 tiang menghasilkan 68,97 kmS padahal seharusnya ± 3,5 kmS.
 * Tes ini menjalankan fungsi asli dari 0713_InsJar_Panjang.js (diekstrak apa adanya) supaya angkanya terbukti.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const akar = path.join(__dirname, '..');
const sumber = fs.readFileSync(path.join(akar, 'backend/src/modules/07_Inspeksi/0713_InsJar_Panjang.js'), 'utf8').replace(/\r\n/g, '\n');

/** Ambil satu fungsi utuh (dari 'function nama' sampai '}' penutup pada kolom 0). */
function ambil(nama) {
  const mulai = sumber.indexOf('function ' + nama + '(');
  assert.ok(mulai > -1, 'fungsi ' + nama + ' ada');
  const akhir = sumber.indexOf('\n}', mulai);
  return sumber.slice(mulai, akhir + 2);
}

// Jalankan kode asli: hanya fungsi murni, tanpa dependensi Apps Script.
const kode = ambil('jarakGarisM_') + '\n' + ambil('jarakRantaiInsJar_') + '\nreturn { jarakGarisM_: jarakGarisM_, jarakRantaiInsJar_: jarakRantaiInsJar_ };';
const { jarakGarisM_, jarakRantaiInsJar_ } = new Function(kode)();

const titik = (n, meter) => {
  // 1 derajat lintang ≈ 111.320 m
  const per = meter / 111320;
  return Array.from({ length: n }, (_, i) => ({ lat: -2.98 + i * per, lng: 106.45 }));
};

test('jarak garis lurus: dua titik 50 m terpisah = 50 m (±0,5 m)', () => {
  const [a, b] = titik(2, 50);
  const m = jarakGarisM_(a, b);
  assert.ok(Math.abs(m - 50) < 0.5, 'dapat ' + m);
});

test('71 tiang berjarak 50 m = ± 3,5 kmS (bukan 69 km)', () => {
  const rantai = [titik(71, 50)];   // satu rantai hulu -> hilir
  const meter = jarakRantaiInsJar_(rantai);
  const km = Math.round(meter) / 1000;
  assert.ok(km > 3.4 && km < 3.6, 'panjang ' + km + ' km di luar 3,4–3,6 km');
});

test('71 tiang berjarak 60 m = ± 4,2 kmS', () => {
  const km = Math.round(jarakRantaiInsJar_([titik(71, 60)])) / 1000;
  assert.ok(km > 4.1 && km < 4.3, 'panjang ' + km);
});

test('dua rantai dijumlahkan, tiap rantai tidak mengulang titik sambung', () => {
  const a = titik(3, 50), b = titik(3, 50);
  const m = jarakRantaiInsJar_([a, b]);
  assert.ok(Math.abs(m - 200) < 2, 'dapat ' + m);   // 2 ruas + 2 ruas
});

test('panjang = jarak koordinat tiang (MST); 0,05 km/tiang hanya cadangan bila data tidak wajar', () => {
  assert.ok(sumber.includes('function jarakGarisM_'), 'fungsi haversine ada');
  assert.ok(!sumber.includes('Maps.newDirectionFinder'), 'tidak lagi memanggil rute jalan');
  assert.ok(!sumber.includes("metode: 'RUTE_JALAN'"), 'tidak lagi menulis metode RUTE_JALAN');
  assert.ok(sumber.includes("String(r.metode_panjang || '') === 'RUTE_JALAN'"), 'hasil rumus lama dideteksi untuk dihitung ulang otomatis');
  assert.ok(sumber.includes("metode: 'JARAK_TIANG'"), 'metode JARAK_TIANG dipakai');
  assert.ok(sumber.includes('mstInsJar_(p.titik'), 'panjang dihitung MST dari koordinat tiang');
  assert.ok(sumber.includes('PANJANG_TIANG_STANDAR_KM_ = 0.05'), 'cadangan 0,05 km/tiang tetap ada');
  assert.ok(sumber.includes('rerata > 250'), 'cadangan hanya dipakai bila jarak tidak wajar');
  assert.ok(sumber.includes('opsi.paksa'), 'hitung ulang semua realisasi (paksa) tersedia');
});
