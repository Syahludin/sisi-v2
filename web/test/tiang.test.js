import test from 'node:test';
import assert from 'node:assert/strict';

import { cekPeralatan, isianTiangBaru, isianSirkuit, kandidatHulu, kunciKosongSirkuit, namaTiang, pilihHulu, huluBenar, titikAwal, pilihSwitching, segmenDari, sectionDari, bentukPayloadVerifikasi, bolehEdit, bungkusFoto, cekIsianTiang, isianDariTiang, labelBukaIsian, nomorTiangSah, statusTiang, terkunciTiang, ukuranKecil, cekSegmen, saringTiang, kpiTiang, isianSegmenBaru, isianSegmenDari, kabelTanah, payloadSegmen, persenJalur, saringSegmen, totalJalur } from '../src/tiang.js';

const JAR = [{ sectionId: 's1', penyulang: 'TOBOALI 1', section: 'PMT TOBOALI 1' }, { sectionId: 's3', penyulang: 'PAYUNG', section: 'PMT PAYUNG' }];

test('tiang: progres jalur = (terverifikasi + tidak ditemukan) / jumlah, total semua jalur', () => {
  const j = [{ kode: 'PLS', jumlah: 10, terverifikasi: 6, tidakDitemukan: 1, perluPerbaikan: 1, bertanda: 2 }, { kode: 'BIK', jumlah: 10, terverifikasi: 0 }];
  assert.equal(persenJalur(j[0]), 70);
  assert.equal(persenJalur({ jumlah: 0 }), 0);
  assert.deepEqual(totalJalur(j), { jumlah: 20, terverifikasi: 6, perluDilengkapi: 0, perluPerbaikan: 1, tidakDitemukan: 1, bertanda: 2 });
});

test('segmen: saring penyulang / nonaktif, urut penyulang lalu urutan', () => {
  const s = [{ segmenId: 'SGM-0002', nama: 'B', penyulang: 'TOBOALI 1', urutan: 20, aktif: true }, { segmenId: 'SGM-0001', nama: 'A', penyulang: 'TOBOALI 1', urutan: 10, aktif: true },
    { segmenId: 'SGM-0003', nama: 'C', penyulang: 'PAYUNG', urutan: 10, aktif: false }];
  assert.deepEqual(saringSegmen(s).map((x) => x.segmenId), ['SGM-0001', 'SGM-0002']);
  assert.deepEqual(saringSegmen(s, { nonaktif: true }).map((x) => x.segmenId), ['SGM-0003', 'SGM-0001', 'SGM-0002']);
  assert.deepEqual(saringSegmen(s, { penyulang: 'PAYUNG', nonaktif: true }).map((x) => x.segmenId), ['SGM-0003']);
});

test('segmen: cek isian + payload (switching batas hanya bila jenis SWITCHING)', () => {
  assert.deepEqual(Object.keys(cekSegmen(isianSegmenBaru(), JAR)).sort(), ['akhirNama', 'awalNama', 'nama', 'penyulang', 'sectionId']);
  const i = { ...isianSegmenBaru(), nama: ' A - B ', penyulang: 'TOBOALI 1', sectionId: 's3', awalNama: 'LBS A', awalSwitchingId: 'SWC-0001', akhirNama: 'TB01', akhirSwitchingId: 'SWC-0002', urutan: '30' };
  assert.deepEqual(Object.keys(cekSegmen(i, JAR)), ['sectionId'], 'section harus milik penyulang');
  const ok = { ...i, sectionId: 's1' };
  assert.deepEqual(cekSegmen(ok, JAR), {});
  assert.deepEqual(payloadSegmen(ok), { nama: 'A - B', penyulang: 'TOBOALI 1', sectionId: 's1', awalJenis: 'SWITCHING', awalNama: 'LBS A', akhirJenis: 'GARDU', akhirNama: 'TB01',
    awalSwitchingId: 'SWC-0001', urutan: 30, jenisSegmen: 'UDARA' });
  const ubah = payloadSegmen({ ...isianSegmenDari({ segmenId: 'SGM-0001', revision: 2, nama: 'X', urutan: 10, aktif: true }), aktif: false });
  assert.deepEqual([ubah.segmenId, ubah.revision, ubah.aktif, ubah.urutan], ['SGM-0001', 2, false, 10]);
});

test('segmen kabel tanah: data kabel hanya dikirim bila KABEL_TANAH, angka dicek, koma desimal diterima', () => {
  const dasar = { ...isianSegmenBaru(), nama: 'PMT A - SKTM A', penyulang: 'TOBOALI 1', sectionId: 's1', awalNama: 'PMT A', akhirJenis: 'UJUNG_KABEL', akhirNama: 'SKTM A' };
  const udara = { ...dasar, jenisKabel: 'N2XSEBY - 1 CORE', ukuranMm2: '240', panjangKabelM: '212,5' };
  assert.equal(kabelTanah(udara), false);
  assert.deepEqual(Object.keys(payloadSegmen(udara)).filter((k) => /kabel|ukuran|penghantar/i.test(k)), [], 'segmen udara tidak mengirim data kabel');
  const kabel = { ...udara, jenisSegmen: 'KABEL_TANAH', penghantarId: 'PH-240' };
  assert.deepEqual(cekSegmen(kabel, JAR), {});
  const p = payloadSegmen(kabel);
  assert.deepEqual([p.jenisSegmen, p.jenisKabel, p.ukuranMm2, p.panjangKabelM, p.penghantarId, p.akhirJenis], ['KABEL_TANAH', 'N2XSEBY - 1 CORE', 240, 212.5, 'PH-240', 'UJUNG_KABEL']);
  assert.deepEqual(Object.keys(cekSegmen({ ...kabel, ukuranMm2: 'x', panjangKabelM: '0' }, JAR)).sort(), ['panjangKabelM', 'ukuranMm2']);
  assert.deepEqual(cekSegmen({ ...kabel, jenisKabel: '', ukuranMm2: '', panjangKabelM: '' }, JAR), {}, 'data kabel belum lengkap tetap boleh disimpan');
  assert.equal(isianSegmenDari({ segmenId: 'SGM-0002', jenisSegmen: '', ukuranMm2: 240 }).jenisSegmen, 'UDARA');
  assert.equal(isianSegmenDari({ segmenId: 'SGM-0002', ukuranMm2: 240 }).ukuranMm2, '240');
});

test('tiang: status tampil web = warna + label + kelas lencana; terverifikasi tetapi kurang lengkap = Perlu Dilengkapi', async () => {
  const { statusTiang, saringTiang, hitungStatusTiang } = await import('../src/tiang.js');
  assert.deepEqual(statusTiang({ statusVerifikasi: 'TERVERIFIKASI', kurang: [] }), { kunci: 'TERVERIFIKASI', label: 'Terverifikasi', kelas: 'ok' });
  assert.deepEqual(statusTiang({ statusVerifikasi: 'TERVERIFIKASI', kurang: ['Foto Kepala'] }), { kunci: 'DILENGKAPI', label: 'Perlu Dilengkapi', kelas: 'draf' });
  assert.deepEqual(statusTiang({ statusVerifikasi: 'PERLU_PERBAIKAN' }), { kunci: 'PERLU_PERBAIKAN', label: 'Perlu Perbaikan', kelas: 'tolak' });
  assert.deepEqual(statusTiang({ statusVerifikasi: 'TIDAK_DITEMUKAN' }), { kunci: 'TIDAK_DITEMUKAN', label: 'Tidak Ditemukan', kelas: 'belum' });
  assert.deepEqual(statusTiang({}), { kunci: 'BELUM', label: 'Belum Diverifikasi', kelas: 'belum' });
  const daftar = [
    { tiangId: '2', nama: 'PLS0002', statusVerifikasi: 'BELUM' },
    { tiangId: '1', nama: 'PLS0001', statusVerifikasi: 'TERVERIFIKASI', kurang: [] },
    { tiangId: '3', nama: 'PLS0003', statusVerifikasi: 'PERLU_PERBAIKAN', tandaCek: 'x' },
  ];
  assert.deepEqual(saringTiang(daftar, { status: '' }).map((t) => t.nama), ['PLS0001', 'PLS0002', 'PLS0003'], 'urut nama');
  assert.deepEqual(saringTiang(daftar, { status: 'PERLU_PERBAIKAN' }).map((t) => t.tiangId), ['3']);
  assert.deepEqual(saringTiang(daftar, { status: 'CEK' }).map((t) => t.tiangId), ['3'], 'bertanda cek');
  assert.deepEqual(saringTiang(daftar, { cari: 'pls0002' }).map((t) => t.tiangId), ['2']);
  assert.deepEqual(hitungStatusTiang(daftar), { '': 3, BELUM: 1, DATA_AWAL: 0, TERVERIFIKASI: 1, DILENGKAPI: 0, PERLU_PERBAIKAN: 1, TIDAK_DITEMUKAN: 0, CEK: 1 });
});

test('kpiTiang: 4 sel zona hijau, tidak ditemukan dan bertanda cek di subbaris, perbaikan > 0 = perhatian', () => {
  const k = kpiTiang({ jumlah: 10, terverifikasi: 6, tidakDitemukan: 1, perluDilengkapi: 2, perluPerbaikan: 1, bertanda: 3 }, 4);
  assert.deepEqual(k.map((x) => x.kunci), ['progres', 'terverifikasi', 'dilengkapi', 'perbaikan']);
  assert.deepEqual(k.map((x) => x.nilai), ['70%', 6, 2, 1]);
  assert.deepEqual(k.map((x) => x.sub), ['7 dari 10 tiang · 4 jalur', '+ 1 tidak ditemukan', 'foto / isian kurang', '3 bertanda cek']);
  assert.deepEqual(k.map((x) => x.bahaya), [false, false, false, true]);
  assert.equal(kpiTiang({ jumlah: 0 }, 0)[3].bahaya, false);
  assert.deepEqual(kpiTiang({ jumlah: 0 }, 0).map((x) => x.nilai), ['0%', 0, 0, 0]);
});

const TIANG_API = { tiangId: 'T1', nama: 'PLS0001.C0215.B0071', revision: 4, statusVerifikasi: 'DATA_AWAL', lat: -3.0001, lng: 106.5005, latAset: -3.0001, lngAset: 106.5005,
  sumberKoordinat: 'lapangan', akurasiM: 6.5, jenisTiang: 'BETON', ukuranTiang: '12 Meter 200 daN', sisiJalan: 'KIRI',
  sirkuit: [{ sirkuitId: 's1', penyulang: 'TOBOALI 1', posisi: 'ATAS', sectionId: 's1', segmenId: '', indukTiangId: 'T0', gawangM: 40, tandaCekGawang: 'x' }] };

test('bentukPayloadVerifikasi: nomor + koordinat, tanpa dasar watermark; koordinat tak berubah mempertahankan akurasi, sirkuit dikirim bersih', () => {
  const i = { ...isianDariTiang(TIANG_API, 'PLS0001.C0215.B0071A'), opId: 'web-1' };
  assert.equal(i.statusVerifikasi, '', 'hasil verifikasi kosong: admin memilihnya sendiri di langkah terakhir');
  i.statusVerifikasi = 'TERVERIFIKASI';
  const p = bentukPayloadVerifikasi(i);
  assert.deepEqual(Object.keys(p).sort(), ['akurasiM', 'jenisTiang', 'koordinat', 'nomorTiang', 'opId', 'revision', 'sirkuit', 'sisiJalan', 'statusVerifikasi', 'tiangId', 'ukuranTiang']);
  assert.equal(p.nomorTiang, 'PLS0001.C0215.B0071A');
  assert.equal(p.koordinat, '-3.0001, 106.5005');
  assert.deepEqual(p.sirkuit, [{ sirkuitId: 's1', penyulang: 'TOBOALI 1', posisi: 'ATAS', sectionId: 's1', indukTiangId: 'T0', switchingKeterangan: 'Tidak ada switching' }], 'kolom kosong dan turunan server dibuang; tanpa switching = keterangan bawaan (sama dengan HP)');
  const geser = bentukPayloadVerifikasi({ ...i, koordinat: '-3.0002, 106.5005', dasarKoordinat: 'LAPANGAN' });
  assert.deepEqual([geser.sumberKoordinat, geser.dasarKoordinat, 'akurasiM' in geser], ['PETA', 'LAPANGAN', false]);
  const hilang = bentukPayloadVerifikasi({ ...i, statusVerifikasi: 'TIDAK_DITEMUKAN' });
  assert.deepEqual(Object.keys(hilang).sort(), ['nomorTiang', 'opId', 'revision', 'statusVerifikasi', 'tiangId']);
  assert.equal(bentukPayloadVerifikasi({ ...i, nomorTiang: '' }).nomorTiang, undefined);
});

test('cekIsianTiang: nomor wajib berpola (kosong boleh), koordinat wajib, selisih > 10 m wajib memilih dasar', () => {
  const i = { ...isianDariTiang(TIANG_API), statusVerifikasi: 'PERLU_PERBAIKAN' };
  assert.deepEqual(cekIsianTiang(i), {});
  assert.ok(cekIsianTiang({ ...i, statusVerifikasi: '' }).statusVerifikasi, 'hasil verifikasi wajib dipilih');
  assert.ok(nomorTiangSah('') && nomorTiangSah('pls0001.c0215.b0071a') && !nomorTiangSah('TB 397') && !nomorTiangSah('PLS001'));
  assert.ok(cekIsianTiang({ ...i, nomorTiang: 'TB 397' }).nomorTiang);
  assert.ok(cekIsianTiang({ ...i, koordinat: 'abc' }).koordinat);
  const jauh = cekIsianTiang({ ...i, koordinat: '-3.0002, 106.5005' });
  assert.ok(jauh.dasarKoordinat, '11 m dari koordinat terdaftar');
  assert.deepEqual(cekIsianTiang({ ...i, koordinat: '-3.0002, 106.5005', dasarKoordinat: 'LAPANGAN' }), {});
  assert.deepEqual(cekIsianTiang({ ...i, statusVerifikasi: 'TIDAK_DITEMUKAN', koordinat: '' }), {});
});

// 9 Des 2026 (Ketua): tiang baru — "Nama / nomor ITB" sudah diisi tetapi tetap ditolak "wajib diisi"
test('cekIsianTiang tiang baru: nama dibaca dari isian `nama` (yang diketik di layar), bukan dari objek tiang lama', () => {
  const baru = { ...isianTiangBaru('PLS'), statusVerifikasi: 'PERLU_PERBAIKAN' };
  baru.sirkuit = [{ ...baru.sirkuit[0], penyulang: 'TOBOALI 1', sectionId: 's1' }];
  assert.ok(cekIsianTiang(baru).nama, 'nama kosong memang wajib');
  assert.equal(cekIsianTiang({ ...baru, nama: 'PLS0009.C0301.B0001' }).nama, undefined, 'nama yang diketik lolos');
  assert.equal(bentukPayloadVerifikasi({ ...baru, nama: 'PLS0009.C0301.B0001' }).nama, 'PLS0009.C0301.B0001', 'nama ikut dikirim untuk tiang baru');
});

test('tiang terkunci: detail baca-saja, hanya akses UBAH melihat tombol Edit; DATA_AWAL berlabel Verifikasi', () => {
  const kunci = { ...TIANG_API, statusVerifikasi: 'TERVERIFIKASI' };
  assert.ok(terkunciTiang(kunci) && terkunciTiang({ terkunci: true }) && !terkunciTiang(TIANG_API));
  assert.ok(bolehEdit(kunci, 'UBAH') && !bolehEdit(kunci, 'LIHAT') && !bolehEdit(kunci, undefined) && !bolehEdit(null, 'UBAH'));
  assert.deepEqual([labelBukaIsian(TIANG_API), labelBukaIsian(kunci)], ['Verifikasi', 'Edit']);
  assert.deepEqual([statusTiang(TIANG_API).kunci, statusTiang(TIANG_API).label], ['DATA_AWAL', 'Menunggu Verifikasi']);
  assert.deepEqual(saringTiang([TIANG_API, kunci], { status: 'DATA_AWAL' }).map((t) => t.statusVerifikasi), ['DATA_AWAL'], 'antrean = data awal');
});

test('foto web: sisi terpanjang <= 1600 px (tidak diperbesar, perbandingan tetap); paket = sha256 + ukuran + base64', async () => {
  assert.deepEqual(ukuranKecil(4000, 3000), { lebar: 1600, tinggi: 1200 });
  assert.deepEqual(ukuranKecil(3000, 4000), { lebar: 1200, tinggi: 1600 });
  assert.deepEqual(ukuranKecil(800, 600), { lebar: 800, tinggi: 600 });
  const paket = await bungkusFoto(new Blob([new Uint8Array([1, 2, 3, 4])]));
  assert.deepEqual([paket.ukuranByte, paket.data, paket.sha256.length], [4, 'AQIDBA==', 64]);
  assert.deepEqual(Object.keys(paket).sort(), ['data', 'sha256', 'ukuranByte'], 'tanpa watermark / metadata');
});

const SIRKUIT_LENGKAP = { sirkuitId: 'a', penyulang: 'TOBOALI 1', sectionId: 's1', segmenId: 'g1', konstruksiId: 'k1', peranTitik: 'biasa', jenisKabel: 'AAAC', ukuranMm2: 150,
  indukTiangId: 'T0', indukStatus: 'BENAR', switchingKeterangan: 'Tidak ada switching' };

test('penyulang: isian dari API (teks, posisi tak dikenal dikosongkan, ukuran angka, switching kosong = keterangan bawaan HP)', () => {
  const i = isianSirkuit({ sirkuitId: 'a', penyulang: 'TOBOALI 1', posisi: 'Kiri', ukuranMm2: '150', indukTiangId: 'T0' });
  assert.deepEqual([i.posisi, i.ukuranMm2, i.indukAsli, i.switchingKeterangan], ['', 150, 'T0', 'Tidak ada switching']);
  assert.equal(isianSirkuit({}).ukuranMm2, '');
});

test('penyulang: hulu = usulan belum dikonfirmasi, beda = Diganti, Tiang Awal tanpa hulu + keterangan bawaan; switching mengosongkan keterangan', () => {
  const s = isianSirkuit({ indukTiangId: 'T0' });
  assert.equal(pilihHulu(s, 'T0').indukStatus, '');
  assert.deepEqual([pilihHulu(s, 'T9').indukStatus, pilihHulu(s, 'T9').indukTiangId], ['DIGANTI', 'T9']);
  assert.equal(huluBenar(s).indukStatus, 'BENAR');
  const awal = titikAwal(s);
  assert.deepEqual([awal.indukTiangId, awal.indukStatus, awal.indukKeterangan], ['', 'TITIK_AWAL', 'Tiang Awal SKTM']);
  assert.equal(pilihSwitching(s, 'w1').switchingKeterangan, '');
  assert.equal(pilihSwitching(pilihSwitching(s, 'w1'), '').switchingKeterangan, 'Tidak ada switching');
});

test('penyulang: kunciKosongSirkuit mencerminkan HP (posisi hanya bila ganda, hulu wajib dikonfirmasi, switching atau keterangan)', () => {
  assert.equal(kunciKosongSirkuit(SIRKUIT_LENGKAP, false).size, 0);
  const k = kunciKosongSirkuit({ ...SIRKUIT_LENGKAP, indukStatus: '', jenisKabel: '', ukuranMm2: '', switchingKeterangan: '' }, true);
  assert.deepEqual([...k].sort(), ['induk', 'jenisKabel', 'posisi', 'switching', 'ukuranMm2']);
  assert.ok(kunciKosongSirkuit({ ...SIRKUIT_LENGKAP, indukStatus: 'TITIK_AWAL', indukKeterangan: '' }, false).has('indukKeterangan'));
});

test('cekIsianTiang: terverifikasi wajib penyulang lengkap dan posisi tidak kembar; hasil lain boleh belum lengkap', () => {
  const dasar = { ...isianDariTiang(TIANG_API), koordinat: '-3.0001, 106.5005', statusVerifikasi: 'TERVERIFIKASI' };
  const lengkap = { ...SIRKUIT_LENGKAP, posisi: 'ATAS' };
  assert.deepEqual(cekIsianTiang({ ...dasar, sirkuit: [lengkap] }), {});
  assert.ok(cekIsianTiang({ ...dasar, sirkuit: [{ ...lengkap, jenisKabel: '' }] }).sirkuit0);
  assert.deepEqual(cekIsianTiang({ ...dasar, statusVerifikasi: 'PERLU_PERBAIKAN', sirkuit: [{ ...lengkap, jenisKabel: '' }] }), {});
  assert.ok(cekIsianTiang({ ...dasar, sirkuit: [lengkap, { ...lengkap, sirkuitId: 'b' }] }).posisi, 'dua penyulang posisi sama');
  assert.deepEqual(cekIsianTiang({ ...dasar, sirkuit: [lengkap, { ...lengkap, sirkuitId: 'b', posisi: 'TENGAH' }] }), {});
});

test('payload: penyulang dikirim dari isian form (dua penyulang, ukuran angka, kosong dibuang, indukAsli tidak ikut); satu penyulang = Atas', () => {
  const dasar = { ...isianDariTiang(TIANG_API), opId: 'w', koordinat: '-3.0001, 106.5005', statusVerifikasi: 'TERVERIFIKASI' };
  const dua = bentukPayloadVerifikasi({ ...dasar, sirkuit: [{ ...SIRKUIT_LENGKAP, posisi: 'ATAS' }, { ...SIRKUIT_LENGKAP, sirkuitId: '', posisi: 'TENGAH', penyulang: 'PAYUNG' }] });
  assert.equal(dua.sirkuit.length, 2);
  assert.equal(dua.sirkuit[1].penyulang, 'PAYUNG');
  assert.ok(!('sirkuitId' in dua.sirkuit[1]) && !('indukAsli' in dua.sirkuit[0]) && dua.sirkuit[0].ukuranMm2 === 150);
  const satu = bentukPayloadVerifikasi({ ...dasar, sirkuit: [{ ...SIRKUIT_LENGKAP, posisi: '' }] });
  assert.equal(satu.sirkuit[0].posisi, 'ATAS');
});

test('tampilan penyulang: hulu hanya tiang terverifikasi selain diri; nama = nomor tiang terverifikasi lalu nomor ITB; section / segmen menurut penyulang', () => {
  const daftar = [{ tiangId: 'a', nomorTiang: 'PLS0002', nama: 'TB 2', statusVerifikasi: 'TERVERIFIKASI' }, { tiangId: 'b', nomorTiang: '', nama: 'TB 1', statusVerifikasi: 'DATA_AWAL' },
    { tiangId: 'c', nomorTiang: 'PLS0001', nama: 'TB 3', statusVerifikasi: 'TERVERIFIKASI' }, { tiangId: 'd', nomorTiang: 'PLS0003', nama: 'x', statusVerifikasi: 'TERVERIFIKASI' }];
  assert.deepEqual(kandidatHulu(daftar, 'd').map((x) => x.tiangId), ['c', 'a']);
  assert.deepEqual([namaTiang(daftar[0]), namaTiang(daftar[1]), namaTiang({ tiangId: 'z' })], ['PLS0002', 'TB 1', 'z']);
  const pilihan = { jaringan: [{ sectionId: 's1', penyulang: 'P1', section: 'PMT 1' }, { sectionId: 's2', penyulang: 'P2', section: 'PMT 2' }],
    segmen: [{ segmenId: 'g1', penyulang: 'P1', sectionId: 's1', nama: 'A' }, { segmenId: 'g2', penyulang: 'P2', sectionId: 's2', nama: 'B' }] };
  assert.deepEqual(sectionDari(pilihan, 'P1').map((x) => x.sectionId), ['s1']);
  assert.deepEqual(segmenDari(pilihan, 'P2', 's2').map((x) => x.segmenId), ['g2']);
  assert.deepEqual(segmenDari(pilihan, 'P1', 's2'), []);
});

test('peralatan tiang: isian membawa daftar id, payload mengirim, cek menolak id di luar master', () => {
  const master = [{ peralatanId: 'pa-4', nama: 'Kubikel' }, { peralatanId: 'pa-6', nama: 'IGSW' }];
  const t = { tiangId: 't1', peralatan: ['pa-4'], peralatanKeterangan: 'x', sirkuit: [] };
  assert.deepEqual(isianDariTiang(t).peralatan, ['pa-4']);
  assert.deepEqual(cekPeralatan(isianDariTiang(t), master), {});
  assert.equal(cekPeralatan({ peralatan: ['pa-9'], peralatanKeterangan: '' }, master).peralatan, 'Peralatan tidak ada di master');
  assert.equal(cekPeralatan({ peralatan: ['pa-4', 'pa-4'] }, master).peralatan, 'Peralatan tidak boleh ganda.');
  assert.equal(cekPeralatan({ peralatan: ['pa-4'], peralatanKeterangan: 'a'.repeat(121) }, master).keterangan, 'Keterangan maksimal 120 huruf');
  const p = bentukPayloadVerifikasi({ ...isianDariTiang(t), statusVerifikasi: 'TERVERIFIKASI', koordinat: '-3, 106.5', peralatan: ['pa-4', 'pa-6'], peralatanKeterangan: 'ok' });
  assert.deepEqual([p.peralatan, p.peralatanKeterangan], [['pa-4', 'pa-6'], 'ok']);
  assert.deepEqual(bentukPayloadVerifikasi({ ...isianDariTiang(t), statusVerifikasi: 'TIDAK_DITEMUKAN' }).peralatan, undefined, 'tidak ditemukan: peralatan tidak dikirim');
});
