import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { cekIsianTiang, nomorLamaTeks, nomorTampil, nomorTiangSah, POLA_NOMOR_BARU, uraiNomorTiangBaru } from '../src/tiang.js';

// Vektor bersama dengan PHP (tiang_nomor.php) dan Apps Script: satu sumber kebenaran pola.
const VEKTOR = JSON.parse(readFileSync(new URL('../../tests/fixtures/nomorTiangBaru.json', import.meta.url), 'utf8'));

test('pola baru web sama dengan berkas vektor', () => {
  assert.equal(POLA_NOMOR_BARU.source, VEKTOR.pola);
});

test('setiap nomor baru di vektor diterima, setiap teks tolak ditolak', () => {
  for (const v of VEKTOR.vektor.filter((x) => x.baru !== null)) {
    assert.ok(nomorTiangSah(v.baru), `${v.baru} seharusnya sah`);
  }
  for (const t of VEKTOR.tolak) {
    assert.ok(!POLA_NOMOR_BARU.test(t), `${t} seharusnya ditolak pola baru`);
  }
});

test('uraiNomorTiangBaru memecah utama dan cabang sesuai vektor', () => {
  for (const v of VEKTOR.vektor.filter((x) => x.baru !== null)) {
    const p = uraiNomorTiangBaru(v.baru);
    assert.equal(p.token, v.token, v.baru);
    assert.equal(p.nomor, String(v.nomor).padStart(4, '0'), v.baru);
    assert.equal(p.sisip, v.sisip, v.baru);
    assert.equal(p.utama, v.induk === '', v.baru);
    if (v.induk !== '') {
      assert.equal(p.induk, v.induk, v.baru);
      assert.equal(p.arah, v.arah, v.baru);
    }
  }
  assert.equal(uraiNomorTiangBaru('PLS0001.C0215.B0071'), null);
});

test('nomorTampil memilih nomor baru, lalu nomor lama; nomorLamaTeks hanya bila berbeda', () => {
  assert.equal(nomorTampil({ nomorTiang: 'BIKANG.0071', nomorLama: 'PLS0001.C0215.B0071' }), 'BIKANG.0071');
  assert.equal(nomorTampil({ nomorTiang: '', nomorLama: 'PLS0001.C0215.B0071' }), 'PLS0001.C0215.B0071');
  assert.equal(nomorLamaTeks({ nomorTiang: 'BIKANG.0071', nomorLama: 'PLS0001.C0215.B0071' }), 'Nomor lama: PLS0001.C0215.B0071');
  assert.equal(nomorLamaTeks({ nomorTiang: 'BIKANG.0071', nomorLama: 'BIKANG.0071' }), '');
});

test('cekIsianTiang menolak nomor baru yang salah dan menerima nomor cabang yang benar', () => {
  const dasar = { statusVerifikasi: 'PERLU_PERBAIKAN', koordinat: '-2.98, 106.45', tiang: {} };
  assert.ok(cekIsianTiang({ ...dasar, nomorTiang: 'BIKANG.0071-E.0001' }).nomorTiang);
  assert.equal(cekIsianTiang({ ...dasar, nomorTiang: 'BIKANG.0071-B.0021' }).nomorTiang, undefined);
});
