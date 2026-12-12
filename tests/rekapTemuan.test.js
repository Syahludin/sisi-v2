/** Rekap + rincian temuan inspeksi (plan 2026-11-26-checkpoint-workplan-tampilan Task 3). */
const test = require('node:test');
const assert = require('node:assert');
const { kodeError, j, sheetPalsu } = require('./gudangUji');
const { duniaC4A, HARI_INI } = require('./duniaC4A');

/** Tiga temuan: dua jt-1 (Isolator retak, satuan Titik) dan satu jt-2 (Pohon dekat jaringan, satuan Gwg), semua di PNY-A / ACR Palas - LBS Delas. */
function dunia() {
  const x = duniaC4A();
  x.h.timTujuanWo_ = () => [{ timId: 'tim-r1', nama: 'ROW 1', kode: 'R1', jenis: 'ROW' }];   // fixture tak punya db_Tim
  const c = x.buka();
  x.temuan(c.c4aId, { jenisTemuanId: 'jt-1' });
  x.temuan(c.c4aId, { jenisTemuanId: 'jt-1' });
  x.temuan(c.c4aId, { jenisTemuanId: 'jt-2' });
  return x;
}

test('rekap: baris membawa objek, satuan master, selesai / onProgress (status WO), jumlah tetap', () => {
  const x = dunia();
  const t = x.baris('db_temuan_inspeksi');
  const iJt1 = t.map((r, i) => (r.jenis_temuan_id === 'jt-1' ? i : -1)).filter((i) => i >= 0);
  x.ubah('db_temuan_inspeksi', iJt1[0], { status_wo: 'SELESAI' });
  x.ubah('db_temuan_inspeksi', iJt1[1], { status_wo: 'DIKERJAKAN' });
  const r = j(x.h.getRekapJenisTemuan_(x.admin, {}));
  const b1 = r.baris.find((b) => b.jenisTemuan === 'Isolator retak');
  const b2 = r.baris.find((b) => b.jenisTemuan === 'Pohon dekat jaringan');
  assert.deepStrictEqual([b1.jumlah, b1.selesai, b1.onProgress, b1.satuan, b1.objek], [2, 1, 1, 'Titik', 'Jaringan']);
  assert.deepStrictEqual([b2.jumlah, b2.selesai, b2.onProgress, b2.satuan], [1, 0, 0, 'Gwg']);
});

test('rekap: satuan kosong di master -> "" (web memakai aturan cadangan); WO BATAL tidak dihitung', () => {
  const x = duniaC4A();
  const c = x.buka();
  x.temuan(c.c4aId, { jenisTemuanId: 'jt-3' });
  x.ubah('db_temuan_inspeksi', 0, { status_wo: 'BATAL' });
  x.temuan(c.c4aId, { jenisTemuanId: 'jt-3' });
  const r = j(x.h.getRekapJenisTemuan_(x.admin, {}));
  assert.strictEqual(r.baris.length, 1);
  assert.deepStrictEqual([r.baris[0].jumlah, r.baris[0].satuan], [1, '']);
});

test('rincian: menyaring penyulang / section / jenis, jumlah item = jumlah rekap, membawa wo.status + satuan', () => {
  const x = dunia();
  x.ubah('db_temuan_inspeksi', 0, { status_wo: 'SELESAI' });
  const semua = j(x.h.getRincianTemuan_(x.admin, {}));
  assert.strictEqual(semua.total, 3);
  assert.strictEqual(semua.terpotong, false);
  assert.strictEqual(j(semua.tim).length, 1, 'daftar tim tujuan ikut dibawa (popup teruskan tidak perlu memuat getWoAdmin)');
  const rekap = j(x.h.getRekapJenisTemuan_(x.admin, {}));
  assert.strictEqual(semua.items.length, rekap.baris.reduce((a, b) => a + b.jumlah, 0));
  const iso = j(x.h.getRincianTemuan_(x.admin, { jenisTemuan: 'Isolator retak', penyulang: 'PNY-A', section: 'ACR Palas - LBS Delas' }));
  assert.strictEqual(iso.items.length, 2);
  assert.ok(iso.items.every((i) => i.jenisTemuan === 'Isolator retak' && i.satuan === 'Titik'));
  assert.ok(iso.items.some((i) => i.wo.status === 'SELESAI'));
  const dua = j(x.h.getRincianTemuan_(x.admin, { jenisTemuan: 'Isolator retak|Pohon dekat jaringan' }));
  assert.strictEqual(dua.items.length, 3);
  assert.strictEqual(j(x.h.getRincianTemuan_(x.admin, { penyulang: 'PNY-B' })).items.length, 0);
});

test('rincian: rentang tanggal menyaring; non-admin ditolak; terpotong bila lebih dari batas', () => {
  const x = dunia();
  assert.strictEqual(j(x.h.getRincianTemuan_(x.admin, { dari: '2030-01-01', sampai: '2030-01-02' })).items.length, 0);
  assert.strictEqual(j(x.h.getRincianTemuan_(x.admin, { dari: HARI_INI, sampai: HARI_INI })).items.length, 3);
  assert.strictEqual(kodeError(() => x.h.getRincianTemuan_(x.petugas, {})), 'AKSES_DITOLAK');
  x.h.RINCIAN_TEMUAN_MAKS_ = 2;
  const p = j(x.h.getRincianTemuan_(x.admin, {}));
  assert.deepStrictEqual([p.items.length, p.total, p.terpotong], [2, 3, true]);
});

test('rekap: penyulang + section_id jadi kunci; variasi spasi tidak memisahkan, section di luar master tetap sendiri', () => {
  const x = duniaC4A();
  x.h.timTujuanWo_ = () => [];
  const c = x.buka();
  x.temuan(c.c4aId, { jenisTemuanId: 'jt-1' });
  x.temuan(c.c4aId, { jenisTemuanId: 'jt-1' });
  x.ubah('db_temuan_inspeksi', 1, { section: 'ACR  Palas - LBS Delas' });   // dua spasi, section_id tetap j1
  let r = j(x.h.getRekapJenisTemuan_(x.admin, {}));
  assert.strictEqual(r.baris.length, 1, 'section_id sama = satu baris rekap');
  assert.deepStrictEqual([r.baris[0].section, r.baris[0].sectionId, r.baris[0].jumlah, r.baris[0].urutan], ['ACR Palas - LBS Delas', 'j1', 2, 1]);
  // nama di luar master + section_id kosong -> baris sendiri, teks apa adanya, urutan 0
  x.ubah('db_temuan_inspeksi', 1, { section: 'SECTION LUAR MASTER', section_id: '' });
  r = j(x.h.getRekapJenisTemuan_(x.admin, {}));
  const luar = r.baris.find((b) => b.section === 'SECTION LUAR MASTER');
  assert.deepStrictEqual([luar.sectionId, luar.jumlah, luar.urutan], ['', 1, 0]);
  for (const b of r.baris) {
    const p = j(x.h.getRincianTemuan_(x.admin, { penyulang: b.penyulang.toLowerCase(), section: b.section, objek: b.objek }));
    assert.strictEqual(p.items.length, b.jumlah, 'jumlah popup = angka sel untuk ' + b.section);
  }
});

test('rekap: section_id lama kalah bila nama section di baris sudah dikoreksi ke section master lain', () => {
  const x = dunia();
  x.baris('db_temuan_inspeksi').forEach((_, i) => x.ubah('db_temuan_inspeksi', i, { section: 'LBS Delas - Ujung', section_id: 'j1' }));
  const r = j(x.h.getRekapJenisTemuan_(x.admin, {}));
  assert.ok(r.baris.every((b) => b.section === 'LBS Delas - Ujung' && b.sectionId === 'j2' && b.urutan === 2), 'teks hasil koreksi menang atas section_id lama');
});

test('ADMIN_isiSectionIdTemuan: isi yang kosong, betulkan yang salah, lewati yang tidak ada di master', () => {
  const x = dunia();
  x.ubah('db_temuan_inspeksi', 0, { section_id: '' });            // kosong -> diisi j1
  x.ubah('db_temuan_inspeksi', 1, { section_id: 'j3' });          // salah (j3 = penyulang lain) -> j1
  x.ubah('db_temuan_inspeksi', 2, { section: 'SECTION LUAR MASTER', section_id: '' });   // tak ada di master -> dilewati
  const uji = j(x.h.isiSectionIdTemuan_({ uji: true }));
  assert.deepStrictEqual([uji.total, uji.terisi, uji.diperbaiki, uji.tanpaMaster, uji.jumlahUbah, uji.diubah], [3, 1, 1, 1, 2, false]);
  const h = j(x.h.isiSectionIdTemuan_());
  assert.strictEqual(h.diubah, true);
  const rows = x.baris('db_temuan_inspeksi');
  assert.deepStrictEqual(rows.map((r) => r.section_id), ['j1', 'j1', '']);
  assert.ok(h.contoh.some((c) => c.includes('SECTION LUAR MASTER')), 'baris di luar master dilaporkan');
  const ulang = j(x.h.isiSectionIdTemuan_());
  assert.deepStrictEqual([ulang.cocok, ulang.jumlahUbah, ulang.diubah], [2, 0, false], 'diulang tidak menulis lagi');
});

test('perbaikiSectionTemuan: peta eksplisit menulis nama + section_id master, idempoten', () => {
  const x = dunia();
  x.baris('db_temuan_inspeksi').forEach((_, i) => x.ubah('db_temuan_inspeksi', i, { section: 'PMT Palas - LBS Delas', section_id: '' }));
  const peta = [{ penyulang: 'PNY-A', lama: 'PMT Palas - LBS Delas', baru: 'ACR Palas - LBS Delas' }];
  const uji = j(x.h.perbaikiSectionTemuan_({ uji: true, peta }));
  assert.deepStrictEqual([uji.ubah, uji.diubah], [3, false]);
  assert.strictEqual(x.baris('db_temuan_inspeksi')[0].section, 'PMT Palas - LBS Delas', 'uji tidak menulis');
  const h = j(x.h.perbaikiSectionTemuan_({ peta }));
  assert.strictEqual(h.diubah, true);
  assert.deepStrictEqual(x.baris('db_temuan_inspeksi').map((r) => [r.section, r.section_id]),
    Array(3).fill(['ACR Palas - LBS Delas', 'j1']));
  const ulang = j(x.h.perbaikiSectionTemuan_({ peta }));
  assert.deepStrictEqual([ulang.ubah, ulang.diubah], [0, false], 'jalan kedua tidak mengubah apa pun');
});

test('perbaikiSectionTemuan: tujuan tidak ada di master -> dilaporkan, tidak menulis', () => {
  const x = dunia();
  const h = j(x.h.perbaikiSectionTemuan_({ peta: [{ penyulang: 'PNY-A', lama: 'ACR Palas - LBS Delas', baru: 'TIDAK ADA DI MASTER' }] }));
  assert.deepStrictEqual([h.ubah, h.diubah, h.lewat.length], [0, false, 1]);
  assert.match(h.lewat[0].alasan, /tidak ada di db_Jaringan/);
});

test('perbaikiSectionTemuan: tanpa argumen memakai PETA_SECTION_LAMA_ di source', () => {
  const x = duniaC4A();
  x.h.timTujuanWo_ = () => [];
  x.sheets.m.db_Jaringan.data.push(['j9', 'Palas', 'PMT Palas - ACR Palas', '', 3, true, 1, '', '']);   // tujuan pemetaan bawaan (penyulang Palas)
  const c = x.buka();
  x.temuan(c.c4aId, { jenisTemuanId: 'jt-1' });
  x.ubah('db_temuan_inspeksi', 0, { penyulang: 'Palas', section: 'PMT Palas - LBS Delas', section_id: '' });
  const h = j(x.h.perbaikiSectionTemuan_({}));
  assert.deepStrictEqual([h.ubah, h.diubah], [1, true], 'peta bawaan dipakai tanpa argumen');
  const r = x.baris('db_temuan_inspeksi')[0];
  assert.deepStrictEqual([r.section, r.section_id], ['PMT Palas - ACR Palas', 'j9']);
});

test('ADMIN_perbaikiSectionTemuan tanpa argumen tidak galat (opsi default + peta bawaan)', () => {
  const x = dunia();
  x.h.Session = { getActiveUser: () => ({ getEmail: () => 'x@y.z' }) };
  const h = j(x.h.ADMIN_perbaikiSectionTemuan());
  assert.strictEqual(h.total, 3);
  assert.strictEqual(h.ubah, 0, 'tidak ada section lama di fixture PNY-A');
});

test('ADMIN_cekLinkTemuan / ADMIN_isiLinkTemuan: header_id, realisasi_id, tim_id temuan kosong diisi dari kode_header / kode_realisasi / nama tim; nilai terisi tidak ditimpa', () => {
  const x = duniaC4A();
  const h = x.h;
  h.Session = { getActiveUser: () => ({ getEmail: () => 'x@y.z' }) };
  h.timTujuanWo_ = () => [];
  x.sheets.m.db_Tim = sheetPalsu([])('db_Tim', [['tim_id', 'kode', 'nama', 'jenis', 'aktif'], ['tim-i1', '01', 'INSPEKSI 01', 'INSPEKSI_JARINGAN', true]]);
  const c = x.buka();
  x.temuan(c.c4aId, { jenisTemuanId: 'jt-1' });
  x.temuan(c.c4aId, { jenisTemuanId: 'jt-1' });
  const baris = x.baris('db_temuan_inspeksi');
  const kodeHeader = baris[0].kode_header, kodeReal = baris[0].kode_realisasi;
  h.INSJAR_HEADER_.insjar_header && x.sheets.i.insjar_header.data.push(h.INSJAR_HEADER_.insjar_header.map((k) =>
    k === 'kode_header' ? kodeHeader : k === 'header_id' ? 'hdr-1' : k === 'tim_id' ? 'tim-i1' : ''));
  x.sheets.i.insjar_realisasi.data.push(h.INSJAR_HEADER_.insjar_realisasi.map((k) =>
    k === 'kode_header' ? kodeHeader : k === 'kode_realisasi' ? kodeReal : k === 'realisasi_id' ? 'rel-1' : ''));
  // baris 1: semua id kosong, nama tim sah. baris 2: tim tidak ada di master. kolom lain dibiarkan terisi
  x.ubah('db_temuan_inspeksi', 0, { header_id: '', realisasi_id: '', tim_id: '', tim: 'Inspeksi   01' });
  x.ubah('db_temuan_inspeksi', 1, { header_id: '', realisasi_id: '', tim_id: '', tim: 'TIM HANTU' });
  const uji = j(x.h.ADMIN_cekLinkTemuan());
  assert.deepStrictEqual([uji.headerKosong, uji.headerIsi, uji.realisasiKosong, uji.realisasiIsi, uji.timKosong, uji.timIsi, uji.timTakAda, uji.jumlahUbah, uji.diubah],
    [2, 2, 2, 2, 2, 1, 1, 5, false]);
  assert.strictEqual(x.baris('db_temuan_inspeksi')[0].header_id, '', 'uji tidak menulis');
  const isi = j(x.h.ADMIN_isiLinkTemuan());
  assert.strictEqual(isi.diubah, true);
  const sesudah = x.baris('db_temuan_inspeksi');
  assert.deepStrictEqual([sesudah[0].header_id, sesudah[0].realisasi_id, sesudah[0].tim_id], ['hdr-1', 'rel-1', 'tim-i1'], 'nama tim beda spasi tetap cocok');
  assert.deepStrictEqual([sesudah[1].header_id, sesudah[1].realisasi_id, sesudah[1].tim_id], ['hdr-1', 'rel-1', ''], 'tim tak dikenal dibiarkan');
  x.ubah('db_temuan_inspeksi', 0, { header_id: 'hdr-lain' });
  const ulang = j(x.h.ADMIN_isiLinkTemuan());
  assert.deepStrictEqual([ulang.jumlahUbah, ulang.diubah], [0, false], 'idempoten, nilai yang sudah terisi tidak ditimpa');
  assert.strictEqual(x.baris('db_temuan_inspeksi')[0].header_id, 'hdr-lain', 'header_id yang sudah ada tidak ditimpa');
});

