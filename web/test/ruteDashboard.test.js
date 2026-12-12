import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Halaman di katalog yang siap dipakai harus ada di daftar HALAMAN Dashboard;
// kalau tidak, alamatnya dianggap tidak dikenal dan pengguna dilempar ke menu.
test('semua halaman katalog siap terdaftar di HALAMAN Dashboard', () => {
  const k = readFileSync(new URL('../src/katalog.js', import.meta.url), 'utf8');
  const d = readFileSync(new URL('../src/pages/Dashboard.jsx', import.meta.url), 'utf8');
  const daftar = new Set([...d.match(/const HALAMAN = \[(.*?)\];/s)[1].matchAll(/'([a-z0-9-]+)'/g)].map((x) => x[1]));
  const siap = [...k.matchAll(/halaman: '([a-z0-9-]+)'[^}]*siap: true/g)].map((x) => x[1]);
  assert.ok(siap.includes('rekap-petugas'));
  assert.deepStrictEqual(siap.filter((h) => !daftar.has(h)), []);
});
