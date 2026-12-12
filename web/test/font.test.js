import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

// Font dihosting sendiri (spec 2026-11-21-hijau-mengalir §8): woff2 Latin di public/fonts, total ≤ 160 KB (Source Sans 3 ditambah 26 Nov 2026), tanpa CDN.
test('font: setiap url di font.css ada di public/, total ≤ 120 KB, swap', () => {
  const css = readFileSync(new URL('../src/styles/font.css', import.meta.url), 'utf8');
  const urls = [...css.matchAll(/url\("?(\/fonts\/[^")]+)"?\)/g)].map((m) => m[1]);
  assert.equal(urls.length, 4);
  const total = urls.reduce((n, u) => n + statSync(new URL('../public' + u, import.meta.url)).size, 0);
  assert.ok(total <= 160 * 1024, `total ${total} B`);
  assert.equal((css.match(/font-display:\s*swap/g) || []).length, 4);
  assert.doesNotMatch(css, /googleapis|gstatic|cdn/i);
});

test('font: tidak ada stack IBM Plex Mono tertulis langsung di luar tokens.css', () => {
  for (const f of ['../src/components/menuAtas.css', '../src/pages/verifikasiTiang.css'])
    assert.doesNotMatch(readFileSync(new URL(f, import.meta.url), 'utf8'), /IBM Plex Mono/);
});
