const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const src = fs.readFileSync(path.join(__dirname, '..', 'backend', 'src', 'modules', '01_Inti', '0110_Versi.js'), 'utf8');
const ambil = (nama) => eval(src.match(new RegExp('function ' + nama + '\\s*\\([\\s\\S]*?\\n\\}'))[0] + '; ' + nama);

const buildNamaApk_ = ambil('buildNamaApk_');
const versiNamaApk_ = ambil('versiNamaApk_');
eval(ambil('pecahVersi_').toString());
const bandingVersi_ = ambil('bandingVersi_');

/** Salinan aturan pemilihan apkTerbaru_ (versi tertinggi, lalu build tertinggi). */
const pilihApk = (daftar) => {
  let pilih = null;
  for (const n of daftar) {
    const v = versiNamaApk_(n), b = buildNamaApk_(n);
    if (!pilih || bandingVersi_(v, pilih.versi) > 0 || (bandingVersi_(v, pilih.versi) === 0 && b > pilih.build)) pilih = { versi: v, build: b, nama: n };
  }
  return pilih;
};

test('9 Des 2026: nomor build dibaca dari nama APK', () => {
  assert.strictEqual(buildNamaApk_('SiSi-1.1.5+291.apk'), 291);
  assert.strictEqual(buildNamaApk_('SiSi-1.1.5+287.apk'), 287);
  assert.strictEqual(buildNamaApk_('SiSi-1.1.5.apk'), 0);
  assert.strictEqual(versiNamaApk_('SiSi-1.1.5+291.apk'), '1.1.5');
});

test('9 Des 2026: folder berisi dua APK versi sama -> yang nomor build-nya lebih tinggi yang dipilih', () => {
  const p = pilihApk(['SiSi-1.1.5+287.apk', 'SiSi-1.1.5+291.apk', 'SiSi-1.0.91+267.apk']);
  assert.deepStrictEqual([p.versi, p.build, p.nama], ['1.1.5', 291, 'SiSi-1.1.5+291.apk']);
  // urutan berkas Drive tidak menentu: hasil harus sama walau 287 ditemukan lebih dulu / belakangan
  assert.strictEqual(pilihApk(['SiSi-1.1.5+291.apk', 'SiSi-1.1.5+287.apk']).build, 291);
  assert.match(src, /b2 > pilih\.build/, 'apkTerbaru_ memakai build sebagai pembeda versi yang sama');
});
