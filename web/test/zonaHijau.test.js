import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Zona hijau kepala halaman (spec 2026-11-21-hijau-mengalir §4, §6): gradasi berpatokan konten, motif sudah pindah ke bilah.
const css = readFileSync(new URL('../src/pages/dashboard.css', import.meta.url), 'utf8');
const blok = (sel) => {
  const i = css.indexOf('\n' + sel + ' {');
  assert.ok(i >= 0, sel + ' tidak ada');
  return css.slice(i, css.indexOf('\n}', i));
};

test('zona hijau: gradasi OKLCH dengan fallback sRGB lebih dulu, tanpa motif latar dan tanpa overflow hidden', () => {
  const b = blok('.hlm-header');
  const srgb = b.indexOf('linear-gradient(to bottom,');
  const oklch = b.indexOf('linear-gradient(to bottom in oklch');
  assert.ok(srgb >= 0 && oklch > srgb, 'fallback sRGB harus ditulis sebelum oklch');
  assert.doesNotMatch(b, /data:image\/svg\+xml/);
  assert.doesNotMatch(b, /overflow:\s*hidden/);
});

test('zona hijau: judul Fraunces, kelas KPI dan label tersedia', () => {
  assert.match(blok('.hlm-judul h1'), /var\(--font-judul\)/);
  for (const k of ['.hlm-kpi', '.hlm-kpi-sel--bahaya', '.hlm-label']) assert.ok(css.includes(k + ' '), k);
});

test('zona hijau: Fraunces di-preload dari server sendiri', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<link rel="preload" href="[^"]*fonts\/fraunces-latin-opsz-normal\.woff2" as="font" type="font\/woff2" crossorigin/);
});

test('zona hijau: pola guilloché emas (artboard G) di bilah atas dan kepala halaman, memudar ke bawah', () => {
  const tokens = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');
  assert.match(tokens, /--pola-guilloche:\s*url\("data:image\/svg\+xml,[^"]*M0 14Q20 0 40 14T80 14[^"]*M0 14Q20 28 40 14T80 14/);
  const kepala = blok('.hlm-header::before');
  assert.match(kepala, /var\(--pola-guilloche\)/);
  assert.match(kepala, /mask-image:\s*linear-gradient\(to bottom/);
  assert.match(kepala, /opacity:\s*\.16/);
  const bilah = blok('.db-bar::before');
  assert.match(bilah, /var\(--pola-guilloche\)/);
  assert.match(bilah, /opacity:\s*\.16/);
});

test('zona hijau: tekstur grain artboard G (noise putih halus) di bilah atas dan kepala halaman, di atas warna hijau', () => {
  const tokens = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');
  assert.match(tokens, /--tekstur-grain:\s*url\("data:image\/svg\+xml,[^"]*feTurbulence type='fractalNoise' baseFrequency='\.85' numOctaves='2' stitchTiles='stitch'[^"]*0 0 0 \.05 0/);
  for (const sel of ['.db-bar', '.hlm-header']) {
    const latar = blok(sel).match(/[\s;]background:[^;]*;/g) ?? [];
    assert.ok(latar.length > 0, sel);
    for (const deklarasi of latar) assert.match(deklarasi, /background:\s*var\(--tekstur-grain\) 0 0 \/ 160px 160px,/, sel);
  }
});
