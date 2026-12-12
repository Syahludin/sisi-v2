// Laporan diagnosis HP (25 Nov 2026): backend/src/modules/01_Inti/0111_Diagnosis.js
const test = require('node:test');
const assert = require('node:assert');
const { buatKonteks } = require('./harness');

const PROPS = { ENV: 'staging', MASTER_SHEET_ID: 'm', AUTH_SHEET_ID: 'a', KODE_ULP: '16130', ADMIN_EMAIL: 'x@y.z' };

function siapkan() {
  const g = buatKonteks(PROPS);
  const isi = new Map();
  g.CacheService = {
    getScriptCache: () => ({
      get: (k) => (isi.has(k) ? isi.get(k) : null),
      put: (k, v) => { isi.set(k, v); },
      remove: (k) => isi.delete(k),
      removeAll: (ks) => ks.forEach((k) => isi.delete(k)),
    }),
  };
  const sheets = {};
  const lembar = () => {
    const data = [];
    return {
      data,
      getLastRow: () => data.length,
      getLastColumn: () => (data[0] ? data[0].length : 0),
      getRange: (r, c, nr, nc) => ({
        getValues: () => data.slice(r - 1, r - 1 + nr).map((b) => b.slice(c - 1, c - 1 + nc)),
        setValues: (v) => v.forEach((b, i) => { data[r - 1 + i] = b.slice(); }),
      }),
    };
  };
  const ss = { getSheetByName: (n) => sheets[n] || null, insertSheet: (n) => (sheets[n] = lembar()) };
  g.SpreadsheetApp = { openById: () => ss };
  return { g, sheets };
}

const sesi = { userId: 'u1', role: 'PETUGAS', timId: 't1' };
const lapor = (g, kunci, extra = {}) => g.laporDiagnosis_(sesi, { kunci, model: 'SM-S918B', android: '14', versiApp: '1.0.85', alasan: 'EXIT_SELF', jejak: 'login\nberanda', ...extra }, 'MOBILE');

test('diagnosis: laporan ditulis satu baris ke log_Diagnosis tanpa user id', () => {
  const { g, sheets } = siapkan();
  assert.deepStrictEqual(JSON.parse(JSON.stringify(lapor(g, 'k1'))), { diterima: true });
  const d = sheets.log_Diagnosis.data;
  assert.strictEqual(d.length, 2);
  const o = Object.fromEntries(d[0].map((h, i) => [h, d[1][i]]));
  assert.strictEqual(o.Model, 'SM-S918B');
  assert.strictEqual(o.Peran, 'PETUGAS');
  assert.strictEqual(o.Platform, 'MOBILE');
  assert.strictEqual(o.Jejak, 'login\nberanda');
  assert.ok(!d[1].includes('u1'), 'user id tidak ikut tertulis');
});

test('diagnosis: kunci yang sama hanya sekali (kirim ulang tidak menggandakan)', () => {
  const { g, sheets } = siapkan();
  lapor(g, 'k1');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(lapor(g, 'k1'))), { diterima: false, alasan: 'duplikat' });
  assert.strictEqual(sheets.log_Diagnosis.data.length, 2);
});

test('diagnosis: maks 10 laporan per akun per jam', () => {
  const { g, sheets } = siapkan();
  for (let i = 0; i < 10; i++) assert.strictEqual(lapor(g, 'k' + i).diterima, true);
  assert.strictEqual(lapor(g, 'k99').alasan, 'terlalu_sering');
  assert.strictEqual(sheets.log_Diagnosis.data.length, 11);
});

test('diagnosis: field asing, kunci kosong, dan tanpa sesi ditolak; rumus di jejak dinetralkan', () => {
  const { g, sheets } = siapkan();
  assert.throws(() => g.laporDiagnosis_(sesi, { kunci: 'k', nama: 'x' }, 'MOBILE'), /FIELD_TIDAK_DIKENAL/);
  assert.throws(() => g.laporDiagnosis_(sesi, {}, 'MOBILE'), /FIELD_WAJIB/);
  assert.throws(() => g.laporDiagnosis_(null, { kunci: 'k' }, 'MOBILE'), /AKSES_DITOLAK/);
  lapor(g, 'k2', { jejak: '=HYPERLINK("x")' });
  assert.ok(!String(sheets.log_Diagnosis.data[1][8]).startsWith('='));
});

test('diagnosis: header diubah orang = STRUKTUR_BERUBAH, tidak menulis ke kolom salah', () => {
  const { g, sheets } = siapkan();
  lapor(g, 'k1');
  sheets.log_Diagnosis.data[0][4] = 'Model Lain';
  assert.throws(() => lapor(g, 'k2'), /STRUKTUR_BERUBAH/);
});
