import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

import { tentukanTema } from '../src/tema.js';

test('tema: pilihan pengguna menang atas sistem, kosong = ikut sistem', () => {
  assert.equal(tentukanTema('gelap', false), 'gelap');
  assert.equal(tentukanTema('terang', true), 'terang');
  assert.equal(tentukanTema('', true), 'gelap');
  assert.equal(tentukanTema(null, false), 'terang');
  assert.equal(tentukanTema('apa-saja', true), 'gelap');
});

// CSP .htaccess = script-src 'self': index.html tidak boleh punya skrip inline; tema awal dipasang public/tema-awal.js
test('tema awal: index.html tanpa skrip inline, tema-awal.js dimuat sebelum aplikasi', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const skrip = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
  for (const [, atribut, isi] of skrip) {
    assert.match(atribut, /\bsrc=/, 'skrip inline: ' + isi.slice(0, 40));
    assert.equal(isi.trim(), '');
  }
  assert.ok(html.indexOf('src="tema-awal.js"') >= 0 && html.indexOf('src="tema-awal.js"') < html.indexOf('/src/main.jsx'));
});

test('tema awal: tema-awal.js memasang tema yang sama dengan tentukanTema (pilihan, sistem, localStorage diblokir)', () => {
  const kode = readFileSync(new URL('../public/tema-awal.js', import.meta.url), 'utf8');
  const jalankan = (pilihan, gelap, { blokir = false } = {}) => {
    const atribut = {};
    const meta = { content: '' };
    const konteks = {
      localStorage: { getItem: () => { if (blokir) throw new Error('diblokir'); return pilihan; } },
      matchMedia: () => ({ matches: gelap }),
      document: { documentElement: { setAttribute: (k, v) => { atribut[k] = v; } }, querySelector: () => meta },
    };
    runInNewContext(kode, konteks);
    return { tema: atribut['data-tema'], warna: meta.content };
  };
  for (const pilihan of ['terang', 'gelap', '', null, 'apa-saja'])
    for (const gelap of [true, false]) assert.equal(jalankan(pilihan, gelap).tema, tentukanTema(pilihan, gelap));
  assert.deepEqual(jalankan('gelap', false), { tema: 'gelap', warna: '#0b1510' });
  assert.deepEqual(jalankan('', false, { blokir: true }), { tema: 'terang', warna: '#153f2c' });
});
