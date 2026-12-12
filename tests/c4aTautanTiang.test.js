const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const baca = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

// 9 Des 2026 (Ketua): T7 — temuan C4A boleh DITAUTKAN ke tiang + bagian checklist + fasa (mockup langkah 2-3).
const C4A = baca('backend', 'src', 'modules', '12_C4A', '1201_C4A.js');
const INSJAR = baca('backend', 'src', 'modules', '07_Inspeksi', '0703_InsJar.js');
const PHP = baca('hosting', 'sisi-api', 'internal_inspeksi.php');
const TIANG = baca('hosting', 'sisi-api', 'inspeksi_tiang.php');

test('Apps Script C4A meneruskan tiangId / itemId / fasa ke penyimpanan', () => {
  assert.match(C4A, /if \(d\.tiangId\) isi\.tiangId = d\.tiangId;/);
  assert.match(C4A, /if \(d\.itemId\) isi\.itemId = d\.itemId;/);
  assert.match(C4A, /if \(d\.fasa\) isi\.fasa = d\.fasa;/);
});

test('baris temuan mengisi kolom tiang_id / item_id / fasa (dua jalur: Sheet dan MySQL)', () => {
  assert.match(INSJAR, /tiang_id: d\.tiangId \? String\(d\.tiangId\) : '', item_id: d\.itemId \? String\(d\.itemId\) : '',/);
  assert.match(INSJAR, /fasa: d\.fasa \? String\(d\.fasa\)\.toUpperCase\(\) : ''/);
});

test('PHP internal_inspeksi menerima + menulis tiangId / itemId / fasa untuk temuan C4A', () => {
  assert.match(PHP, /'tiangId' => \['t' => 'teks', 'maks' => 40\], 'itemId' => \['t' => 'teks', 'maks' => 40\], 'fasa' => \['t' => 'pilihan', 'pilihan' => \['R', 'S', 'T'\]\]/);
  assert.match(PHP, /'tiang_id' => \$v\['tiangId'\] \?\? '', 'item_id' => \$v\['itemId'\] \?\? '', 'fasa' => \$v\['fasa'\] \?\? '',/);
});

test('master checklist boleh dibaca pemakai Laporan C4A (menu OPS_INPUT_TEMUAN)', () => {
  assert.match(TIANG, /'getMasterInspeksiTiang' => \['menu' => \['OPS_INSJAR_INPUT', 'OPS_INPUT_TEMUAN'\]/);
});
