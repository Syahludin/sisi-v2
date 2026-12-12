/** Isi awal master Inspeksi Tiang (0714): perencana murni + penerap + pembatalan ganda. */
const test = require('node:test');
const assert = require('node:assert');
const { duniaC4A } = require('./duniaC4A');
const { sheetPalsu, j: plain } = require('./gudangUji');

function dunia(jenisExtra = []) {
  const x = duniaC4A();
  x.h.pastikanPemilik_ = () => {};
  const buat = sheetPalsu([]);
  const H = x.h.INSJAR_MASTER_HEADER_;
  x.sheets.m.db_Checklist_Tiang = buat('db_Checklist_Tiang', [H.db_Checklist_Tiang.slice()]);
  x.sheets.m.db_Batas_Suhu = buat('db_Batas_Suhu', [H.db_Batas_Suhu.slice()]);
  x.sheets.m.db_Jenis_Sambungan = buat('db_Jenis_Sambungan', [H.db_Jenis_Sambungan.slice()]);
  const jt = H.db_Jenis_Temuan.slice();
  const baris = (nama, id, aktif = true) => jt.map((k) => ({ jenis_temuan: nama, objek_inspeksi: 'Jaringan', aktif, jenis_temuan_id: id, revision: 1 })[k] ?? '');
  const pasangHapus = (sh) => { sh.deleteRow = (r) => { sh.data.splice(r - 1, 1); }; return sh; };
  x.sheets.m.db_Jenis_Temuan = pasangHapus(buat('db_Jenis_Temuan', [jt, baris('Isolator Tumpu Miring', 'jt-iso'), baris('Andongan SUTM Kendur (Fasa R)', 'jt-and-r'), baris('1 Arrester Tidak Ada', 'jt-arr'), ...jenisExtra.map((a) => baris(...a))]));
  return x;
}
const tab = (x, n) => x.h.tabel_('MASTER_SHEET_ID', n);

test('isi master: uji hanya melapor, sungguhan mengisi 22 item + 5 batas + 7 sambungan + jenis temuan, ulang = tidak ada perubahan', () => {
  const x = dunia();
  const uji = x.h.ADMIN_isiMasterInspeksiTiang();
  assert.strictEqual(tab(x, 'db_Checklist_Tiang').rows.length, 0, 'tanpa argumen hanya melapor');
  assert.deepStrictEqual([uji.checklist, uji.batas, uji.sambungan], [22, 5, 7]);
  x.h.ADMIN_isiMasterInspeksiTiang(true);
  assert.deepStrictEqual(plain([tab(x, 'db_Checklist_Tiang').rows.length, tab(x, 'db_Batas_Suhu').rows.length, tab(x, 'db_Jenis_Sambungan').rows.length]), [22, 5, 7]);
  const ulang = x.h.ADMIN_isiMasterInspeksiTiang(true);
  assert.deepStrictEqual(plain([ulang.checklist, ulang.batas, ulang.sambungan, ulang.jenisBaru, ulang.jenisDiisi, ulang.jenisDinonaktifkan]), [0, 0, 0, 0, 0, 0]);
  assert.strictEqual(tab(x, 'db_Checklist_Tiang').rows.length, 22);
});

test('checklist: id unik 01-22 (teks), 3 kotak per kelompok berfasa, item bersama = ROW / Akar / Tiang, Switching tier 2, Arrester butuh peralatan', () => {
  const x = dunia();
  x.h.ADMIN_isiMasterInspeksiTiang(true);
  const r = tab(x, 'db_Checklist_Tiang').rows;
  assert.deepStrictEqual(plain(r.map((c) => String(c.item_id)).sort()), Array.from({ length: 22 }, (_, i) => String(i + 1).padStart(2, '0')));
  assert.strictEqual(new Set(r.map((c) => c.checklist_id)).size, 22);
  const per = (k) => r.filter((c) => c.kelompok === k).map((c) => c.item_id);
  assert.deepStrictEqual(plain([per('Isolator'), per('Andongan'), per('Konduktor')].map((a) => a.length)), [3, 3, 3]);
  assert.deepStrictEqual(plain(r.filter((c) => c.dipakai_bersama === 'YA').map((c) => c.item_id).sort()), ['07', '08', '16', '17']);
  assert.deepStrictEqual(plain(r.filter((c) => c.tier === '2').map((c) => c.item_id).sort()), ['15', '21', '22']);
  assert.deepStrictEqual(plain(r.filter((c) => c.perlu_peralatan === 'Arrester').map((c) => c.item_id).sort()), ['14', '19', '20']);
  assert.ok(r.every((c) => c.aktif === 'TRUE' && c.label && c.urutan));
});

test('jenis temuan: kolom baru terisi dari daftar; jenis belum ada ditambahkan; per fasa lama dinonaktifkan; nama alias tidak diganti; sel terisi tidak ditimpa', () => {
  const x = dunia();
  const l = x.h.ADMIN_isiMasterInspeksiTiang(true);
  assert.ok(l.jenisDinonaktifkan >= 1);
  const j = (n) => tab(x, 'db_Jenis_Temuan').rows.find((r) => r.jenis_temuan === n);
  assert.deepStrictEqual([j('Isolator Tumpu Miring').kelompok_checklist, j('Isolator Tumpu Miring').tier, j('Isolator Tumpu Miring').pakai_jumlah], ['Isolator', '1', 'YA']);
  assert.strictEqual(String(j('1 Arrester Tidak Ada').item_checklist), '14,19,20');
  assert.strictEqual(j('Arrester Tidak Ada'), undefined, 'nama master lama tidak diganti dan tidak diduplikasi');
  assert.strictEqual(j('Andongan SUTM Kendur (Fasa R)').aktif, 'FALSE');
  assert.strictEqual(j('Andongan SUTM Kendur').aktif, 'TRUE');
  assert.strictEqual(String(j('Travers Bengkok').item_checklist), '09');
  assert.strictEqual(j('Sambungan Belitan').pakai_jumlah, 'YA');
  assert.strictEqual(j('Joint Panas').tier, '2');
  // ubah manual lalu ulang: tidak ditimpa, dilaporkan
  const t = tab(x, 'db_Jenis_Temuan');
  t.sheet.getRange(j('Isolator Tumpu Miring')._baris, t.header.indexOf('kelompok_checklist') + 1).setValue('Perlengkapan');
  const lagi = x.h.ADMIN_isiMasterInspeksiTiang(true);
  assert.strictEqual(j('Isolator Tumpu Miring').kelompok_checklist, 'Perlengkapan');
  assert.strictEqual(lagi.jenisBeda.length, 1);
});

test('batas suhu menunjuk id jenis temuan (bukan nama); tiap jenis Tier 1 punya kelompok yang ada di checklist', () => {
  const x = dunia();
  x.h.ADMIN_isiMasterInspeksiTiang(true);
  const jenis = tab(x, 'db_Jenis_Temuan').rows;
  const byId = Object.fromEntries(jenis.map((r) => [r.jenis_temuan_id, r.jenis_temuan]));
  const b = tab(x, 'db_Batas_Suhu').rows;
  assert.deepStrictEqual(plain(b.map((r) => byId[r.jenis_temuan_id])), ['Suhu Isolator Tinggi', 'Suhu Arrester Tinggi', 'Suhu Switching Tinggi', 'Suhu Sambungan Tinggi', 'Joint Panas']);
  assert.ok(b.every((r) => r.dt_waspada_c === 10 && r.dt_kritis_c === 25));
  const kel = new Set(tab(x, 'db_Checklist_Tiang').rows.map((c) => c.kelompok));
  jenis.filter((r) => r.tier === '1').forEach((r) => assert.ok(kel.has(r.kelompok_checklist), r.jenis_temuan + ' kelompok ' + r.kelompok_checklist));
  const idItem = new Set(tab(x, 'db_Checklist_Tiang').rows.map((c) => String(c.item_id)));
  jenis.forEach((r) => String(r.item_checklist || '').split(',').filter(Boolean).forEach((i) => assert.ok(idItem.has(i), r.jenis_temuan + ' item ' + i)));
});

test('lengkapi master mengenali tiga tab baru (id kosong diisi, nomor)', () => {
  const x = dunia();
  x.h.ADMIN_isiMasterInspeksiTiang(true);
  const t = tab(x, 'db_Jenis_Sambungan');
  t.sheet.getRange(t.rows[0]._baris, t.header.indexOf('jenis_sambungan_id') + 1).setValue('');
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../backend/src/modules/02_Sistem/0201_AdminTools.js'), 'utf8');
  for (const n of ['db_Checklist_Tiang', 'db_Batas_Suhu', 'db_Jenis_Sambungan']) assert.ok(src.includes(n + ': '), n);
});

test('rapikan: jenis Jaringan di luar daftar (termasuk per fasa) hanya dinonaktifkan, tidak dihapus; Gardu dan objek campur / kosong tidak disentuh; tanpa argumen hanya lapor', () => {
  const x = dunia([['Lain Jaringan', 'jt-lain'], ['Trafo Rembes', 'jt-gardu'], ['Campur', 'jt-campur'], ['Kosong Objek', 'jt-kosong']]);
  const t = tab(x, 'db_Jenis_Temuan');
  const set = (id, k, v) => { const r = t.rows.find((z) => z.jenis_temuan_id === id); t.sheet.getRange(r._baris, t.header.indexOf(k) + 1).setValue(v); };
  set('jt-gardu', 'objek_inspeksi', 'Gardu'); set('jt-campur', 'objek_inspeksi', 'Jaringan;Gardu'); set('jt-kosong', 'objek_inspeksi', '');
  const baris = (n) => tab(x, 'db_Jenis_Temuan').rows.find((r) => r.jenis_temuan === n);
  const uji = x.h.ADMIN_isiMasterInspeksiTiang();
  assert.ok(uji.jenisDinonaktifkan >= 2);
  assert.strictEqual(baris('Lain Jaringan').aktif, true, 'tanpa argumen tidak menulis');
  const n0 = tab(x, 'db_Jenis_Temuan').rows.length;
  x.h.ADMIN_isiMasterInspeksiTiang(true);
  const rows = tab(x, 'db_Jenis_Temuan').rows;
  assert.ok(rows.length >= n0, 'tidak ada baris yang dihapus');
  for (const n of ['Lain Jaringan', 'Andongan SUTM Kendur (Fasa R)']) assert.strictEqual(baris(n).aktif, 'FALSE', n);
  for (const n of ['Trafo Rembes', 'Campur', 'Kosong Objek']) assert.strictEqual(baris(n).aktif, true, n);
  assert.strictEqual(baris('Andongan SUTM Kendur').aktif, 'TRUE');
  assert.strictEqual(x.h.ADMIN_isiMasterInspeksiTiang(true).jenisDinonaktifkan, 0, 'ulang = tidak ada perubahan');
});


test('7 Des 2026: jenis gabungan baru mewarisi kode UIW dari jenis per fasa lama; kolom UIW yang sudah terisi tidak ditimpa', () => {
  const x = dunia();
  const sh = x.sheets.m.db_Jenis_Temuan;
  const kol = (n) => sh.data[0].indexOf(n);
  const isi = (nama, o) => {
    const baris = sh.data.find((r, idx) => idx > 0 && String(r[kol('jenis_temuan')]) === nama);
    assert.ok(baris, 'baris ' + nama + ' harus ada');
    Object.keys(o).forEach((k) => { baris[kol(k)] = o[k]; });
  };
  isi('Isolator Tumpu Miring', { uiw_kode: 'A3', uiw_kategori: 'Komponen', uiw_temuan: 'Isolator Tumpu Miring' });
  isi('Andongan SUTM Kendur (Fasa R)', { uiw_kode: 'A1', uiw_kategori: 'Pohon', uiw_temuan: 'Andongan Kendur' });
  x.h.ADMIN_isiMasterInspeksiTiang(true);
  const baru = (n) => tab(x, 'db_Jenis_Temuan').rows.find((r) => r.jenis_temuan === n);
  assert.ok(baru('Isolator Tumpu Miring'), 'jenis lama masih ada');
  assert.strictEqual(baru('Isolator Tumpu Miring').uiw_kode, 'A3', 'jenis lama tetap A3');
  assert.ok(baru('Andongan SUTM Kendur'), 'jenis gabungan dibuat');
  assert.strictEqual(baru('Andongan SUTM Kendur').uiw_kode, 'A1', 'jenis gabungan mewarisi A1 dari fasa R');
  assert.strictEqual(baru('Andongan SUTM Kendur').uiw_kategori, 'Pohon');
  const ulang = x.h.ADMIN_isiMasterInspeksiTiang(true);
  assert.strictEqual(ulang.jenisDiisi, 0, 'putaran kedua tidak mengubah apa pun');
  assert.strictEqual(plain(ulang.jenisBeda).length, 0, 'kolom UIW sama, bukan beda: ' + JSON.stringify(plain(ulang.jenisBeda)));
  assert.strictEqual(baru('Andongan SUTM Kendur').uiw_kode, 'A1');
})

test('7 Des 2026: ADMIN_isiMasterInspeksiTiangTerapkan menulis sungguhan (tanpa argumen di editor)', () => {
  const y = dunia();
  y.h.ADMIN_isiMasterInspeksiTiangTerapkan();
  assert.strictEqual(tab(y, 'db_Checklist_Tiang').rows.length, 22);
  assert.strictEqual(tab(y, 'db_Batas_Suhu').rows.length, 5);
  assert.strictEqual(tab(y, 'db_Jenis_Sambungan').rows.length, 7);
});
