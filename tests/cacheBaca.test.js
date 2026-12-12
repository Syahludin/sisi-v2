/** Bersihkan cache baca dari web (halaman Pengaturan) — 1 Des 2026. */
const test = require('node:test');
const assert = require('node:assert');
const { kodeError, j } = require('./gudangUji');
const { duniaC4A } = require('./duniaC4A');

test('bersihkanCacheBaca web: hanya ADMIN / SUPER (petugas ditolak)', () => {
  const x = duniaC4A();
  assert.strictEqual(kodeError(() => x.h.bersihkanCacheBacaWeb_(x.petugas, {}, 'WEB')), 'AKSES_DITOLAK');
  assert.strictEqual(kodeError(() => x.h.bersihkanCacheBacaWeb_({ userId: 'u-x', role: 'PETUGAS' }, {}, 'WEB')), 'AKSES_DITOLAK');
  assert.doesNotThrow(() => x.h.bersihkanCacheBacaWeb_(x.admin, {}, 'WEB'));
  assert.doesNotThrow(() => x.h.bersihkanCacheBacaWeb_({ userId: 'u-es', username: 'es', role: 'ADMIN_ES' }, {}, 'WEB'), 'ADMIN_ES boleh (admin website)');
});

test('bersihkanCacheBaca web: revisi naik, audit tercatat, dibatasi 60 detik per akun', () => {
  const x = duniaC4A();
  const p = x.h.PropertiesService.getScriptProperties();
  p.setProperty('CACHE_BACA_REV', 'awal');
  const a = j(x.h.bersihkanCacheBacaWeb_(x.admin, {}, 'WEB'));
  assert.notStrictEqual(p.getProperty('CACHE_BACA_REV'), 'awal', 'CACHE_BACA_REV harus berubah');
  assert.strictEqual(a.revisi, p.getProperty('CACHE_BACA_REV'));
  assert.strictEqual(a.oleh, x.admin.username);
  const log = x.sheets.a.log_Audit.data;
  assert.strictEqual(log[log.length - 1][4], 'bersihkanCacheBaca', 'aksi tercatat di log_Audit');
  assert.strictEqual(kodeError(() => x.h.bersihkanCacheBacaWeb_(x.admin, {}, 'WEB')), 'TERLALU_SERING');
  assert.strictEqual(kodeError(() => x.h.bersihkanCacheBacaWeb_(x.admin2, {}, 'WEB')), null, 'rem per akun, admin lain tidak ikut');
});
