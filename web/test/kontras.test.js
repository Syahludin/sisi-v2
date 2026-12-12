import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { bacaToken, rasio, periksa } = require('../scripts/kontras.cjs');

test('kontras: rumus WCAG (hitam/putih 21:1, #777 di putih ~4,48:1)', () => {
  assert.equal(Math.round(rasio('#ffffff', '#000000')), 21);
  assert.equal(Math.round(rasio('#777777', '#ffffff') * 100) / 100, 4.48);
  assert.equal(rasio('#fff', '#000'), rasio('#000', '#fff'));
});

test('kontras: token gelap menimpa token terang, nilai bukan heksa diabaikan', () => {
  const css = ':root { --a: #111111; --b: #222; --g: linear-gradient(red, blue); } :root[data-tema="gelap"] { --a: #eeeeee; }';
  assert.deepEqual(bacaToken(css, 'terang'), { a: '#111111', b: '#222' });
  assert.deepEqual(bacaToken(css, 'gelap'), { a: '#eeeeee', b: '#222' });
});

test('kontras: semua pasangan teks-latar di tokens.css lulus (terang dan gelap)', () => {
  const css = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');
  const gagal = periksa(css).filter((x) => !x.lulus);
  assert.deepEqual(gagal, []);
});

const css = () => readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');

test('token Hijau Mengalir: nilai terang sesuai spec 21 Nov §3', () => {
  const t = bacaToken(css(), 'terang');
  assert.deepEqual(
    [t['zona-hijau'], t.gading, t['gading-terang'], t['garis-gading'], t['garis-gading-halus'], t.emas, t['emas-terang'], t['emas-gelap'], t['emas-teks']],
    ['#153f2c', '#f6f1e4', '#fffdf7', '#e6dcc2', '#efe7d2', '#c9a227', '#e8cf73', '#a8871f', '#7a5f0c']);
  assert.deepEqual([t['di-hijau-redup'], t['angka-bahaya-di-hijau'], t['status-terus-latar'], t['status-terus-teks']],
    ['#b9cfc1', '#f2a7a7', '#e6ecf3', '#2c4a6b']);
  // token lama yang digeser (§3.2, §3.3)
  assert.deepEqual([t.putih, t['neutral-50'], t['neutral-100'], t['neutral-150'], t['neutral-200'], t['brand-50']],
    ['#fffdf7', '#f6f1e4', '#efe7d2', '#e6dcc2', '#d8cdb0', '#eef5ef']);
  assert.deepEqual([t['accent-100'], t['accent-700'], t['success-100']], ['#f3e8c6', '#6b520a', '#e3efe5']);
  assert.equal(t.surface, '#f6f1e4');   // panel Login (satu-satunya pemakai) ikut gading
});

test('token Hijau Mengalir: permukaan dan teks ditimpa di tema gelap (§10)', () => {
  const g = bacaToken(css(), 'gelap');
  assert.deepEqual(
    [g['zona-hijau'], g.gading, g['gading-terang'], g['garis-gading'], g['garis-gading-halus'], g['emas-teks'], g['status-terus-latar'], g['status-terus-teks']],
    ['#0d2a1d', '#0f1a14', '#16231c', '#2a3b31', '#213128', '#d9b84a', '#1c2a3a', '#a9c4e3']);
});
