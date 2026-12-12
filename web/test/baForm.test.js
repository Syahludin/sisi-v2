import test from 'node:test';
import assert from 'node:assert/strict';

import {
  angkaIsian, cekAngka, cekKoordinat, dataSimpanBa, dataUbahBa, galatFileFoto, galatIsianBa, isianAwalBa, isianDariDetail, isianDariGardu, jenisGambarBytes, konstruksiSesudahBa, fotoKartuBa, kartuFotoBa, konstruksiMenurutKva, lewatBatasBeton,
  lokasiJaringanBa, pilihanKvaBa, skalaFoto, slotDetailBa, slotFormBa,
} from '../src/baForm.js';

test('penyulang / section gardu dicocokkan ke master jaringan: dropdown tidak menampilkan ID section mentah', () => {
  const jar = [{ id: 's-1', penyulang: 'BIKANG', section: 'LBS Bikang' }, { id: 's-2', penyulang: 'Toboali', section: 'Rec Toboali' }];
  assert.deepEqual(lokasiJaringanBa(jar, 'Bikang', 's-1'), { penyulang: 'BIKANG', sectionId: 's-1' }, 'penyulang ikut baris section');
  assert.deepEqual(lokasiJaringanBa(jar, 'Toboali', 'hilang'), { penyulang: 'Toboali', sectionId: '' }, 'section tidak ada = pilih ulang');
  assert.deepEqual(lokasiJaringanBa(jar, 'Lama', ''), { penyulang: '', sectionId: '' });
});

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]);
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0, 0, 0, 0, 0, 0, 0, 0]);
const EXE = new Uint8Array([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0, 4, 0, 0, 0, 0xff, 0xff, 0, 0]);
const GARDU = { id: 'g-1', no: 'TB0012', penyulang: 'Bikang', sectionId: 's-1', alamat: 'Jl. Raya', lat: -3.01, lng: 106.5, konstruksi: 'cantol',
  kva: 100, merk: 'Trafindo', seri: 'SN-1', tahun: 2015, jurusan: '2', merkPhb: 'MZM', seriPhb: '195', tahunPhb: 2016, kepemilikan: 'PLN' };

test('v1.0.47 guard foto: hanya JPG / PNG / WebP (tipe, ekstensi, dan isi file), ukuran dibatasi', () => {
  assert.equal(galatFileFoto('a.jpg', 'image/jpeg', 1000, JPEG), '');
  assert.equal(galatFileFoto('a.PNG', 'image/png', 1000, PNG), '');
  assert.equal(galatFileFoto('a.webp', 'image/webp', 1000, WEBP), '');
  assert.match(galatFileFoto('a.pdf', 'application/pdf', 1000, PDF), /Hanya file foto/);
  assert.match(galatFileFoto('a.heic', 'image/heic', 1000, JPEG), /Hanya file foto/, 'HEIC tidak bisa dibaca semua browser');
  assert.match(galatFileFoto('virus.jpg', 'image/jpeg', 1000, EXE), /Isi file bukan foto/, 'ekstensi dipalsukan');
  assert.match(galatFileFoto('a.jpg', 'image/jpeg', 0, JPEG), /kosong/);
  assert.match(galatFileFoto('a.jpg', 'image/jpeg', 26 * 1024 * 1024, JPEG), /terlalu besar/);
  assert.deepEqual([JPEG, PNG, WEBP, PDF, new Uint8Array(3)].map(jenisGambarBytes), ['JPEG', 'PNG', 'WEBP', null, null]);
  assert.deepEqual(skalaFoto(4000, 3000), { lebar: 2048, tinggi: 1536 });
  assert.deepEqual(skalaFoto(800, 600), { lebar: 800, tinggi: 600 });
});

test('v1.0.47 angka / koordinat sama aturan server', () => {
  assert.deepEqual([angkaIsian('12,5'), angkaIsian(''), angkaIsian('-'), Number.isNaN(angkaIsian('abc'))], [12.5, null, null, true]);
  assert.equal(cekAngka('2', { min: 1, max: 12, bulat: true }), '');
  assert.equal(cekAngka('2,5', { min: 1, max: 12, bulat: true }), 'Harus angka bulat');
  assert.equal(cekAngka('', { min: 1, max: 12, wajib: false }), '');
  assert.equal(cekKoordinat('-3.012345, 106.456789'), '');
  assert.match(cekKoordinat('abc'), /Format/);
  assert.equal(cekKoordinat('', false), '');
  assert.deepEqual(pilihanKvaBa([100, 75, 2.5, 9999]).slice(0, 4), [25, 50, 75, 100]);
});

test('v1.0.47 slot foto per jenis: wajib sama HP, foto PHB-TR sesudah hanya kalau PHB-TR diganti', () => {
  assert.deepEqual(slotFormBa('Pengoperasian Trafo').map((s) => s.wajib), [true, true, true, true]);
  assert.deepEqual(slotFormBa('Penggantian Trafo').map((s) => s.slot), ['NAMEPLATE', 'NAMEPLATE_SESUDAH', 'FULL_GARDU', 'FULL_GARDU_SESUDAH']);
  assert.equal(slotFormBa('Penggantian Trafo', { phbDiganti: true }).length, 6);
  assert.deepEqual(slotFormBa('Pemeriksaan Trafo').map((s) => [s.slot, s.wajib]).slice(0, 2), [['NAMEPLATE', true], ['LAMPIRAN_1', false]]);
  assert.equal(slotFormBa('Pemeriksaan Trafo').length, 7, 'nameplate + lampiran 1..6');
  assert.deepEqual(fotoKartuBa(slotFormBa('Pemeriksaan Trafo'), 'TRAFO').map((s) => s.slot), ['NAMEPLATE']);
});

test('v1.0.47 Pengoperasian: cek isian urut form + data simpan / ubah', () => {
  const isi = { ...isianAwalBa('2026-10-29'), prefix: 'TB', penyulang: 'Bikang', sectionId: 's-1', alamat: 'Jl. Raya', koordinat: '-3.01,106.5',
    kva: '100', merk: 'Trafindo', seri: 'SN', tahun: '2024', jurusan: '4', merkPhb: 'MZM', seriPhb: '195', tahunPhb: '2024', perluasanSutm: '0,5', petugas1Id: 'p1' };
  const semua = new Set(['NAMEPLATE', 'FULL_GARDU', 'NAMEPLATE_PHB', 'BOX_PHB']);
  assert.equal(galatIsianBa('Pengoperasian Trafo', { ...isi, prefix: '' }, semua).kolom, 'prefix');
  assert.equal(galatIsianBa('Pengoperasian Trafo', { ...isi, kva: '0' }, semua).kolom, 'kva');
  assert.match(galatIsianBa('Pengoperasian Trafo', isi, new Set(['NAMEPLATE'])).pesan, /Foto Full Gardu, Nameplate PHB-TR, Box PHB-TR/);
  assert.equal(galatIsianBa('Pengoperasian Trafo', { ...isi, merkPhb: '' }, semua).kolom, 'merkPhb', 'PHB-TR wajib');
  assert.equal(galatIsianBa('Pengoperasian Trafo', { ...isi, tahunPhb: '' }, semua).kolom, 'tahunPhb');
  assert.equal(galatIsianBa('Pengoperasian Trafo', { ...isi, petugas2Id: 'p1' }, semua).kolom, 'petugas2Id');
  assert.equal(galatIsianBa('Pengoperasian Trafo', isi, semua), null);
  const d = dataSimpanBa('Pengoperasian Trafo', 'ba-1', isi);
  assert.deepEqual([d.prefix, d.sectionId, d.koordinat, d.kva, d.tahun, d.perluasanSutm, d.kepemilikan, 'garduId' in d, 'petugas2Id' in d],
    ['TB', 's-1', '-3.01, 106.5', 100, 2024, 0.5, 'PLN', false, false]);
  const u = dataUbahBa('Pengoperasian Trafo', 'ba-1', isi, 3);
  assert.deepEqual([u.baId, u.revision, 'jenis' in u, 'prefix' in u, 'tanggalBa' in u, u.sectionId], ['ba-1', 3, false, false, false, 's-1']);
  // edit: nomor gardu tetap = prefix tidak dicek
  assert.equal(galatIsianBa('Pengoperasian Trafo', { ...isi, prefix: '' }, semua, { edit: true }), null);
});

test('v1.0.47 Penggantian / Pemeriksaan: data trafo dari Master Gardu, data kirim sama HP', () => {
  const awal = { ...isianAwalBa('2026-10-29'), ...isianDariGardu(GARDU), petugas1Id: 'p1' };
  assert.deepEqual([awal.konstruksi, awal.koordinat, awal.kva, awal.merkPhbSesudah], ['Cantol', '-3.01, 106.5', '100', 'MZM']);
  // Penggantian: trafo sesudah wajib, foto 2 nameplate wajib
  assert.equal(galatIsianBa('Penggantian Trafo', awal, new Set(['NAMEPLATE', 'NAMEPLATE_SESUDAH'])).kolom, 'kvaSesudah');
  const ganti = { ...awal, kvaSesudah: '50', merkSesudah: 'Sintra', seriSesudah: 'X1', tahunSesudah: '2016' };
  assert.equal(galatIsianBa('Penggantian Trafo', ganti, new Set(['NAMEPLATE', 'NAMEPLATE_SESUDAH'])).kolom, 'konstruksiSesudah', 'konstruksi sesudah tidak terisi otomatis dari sebelum');
  const pilih = { ...ganti, konstruksiSesudah: 'Cantol' };
  assert.equal(galatIsianBa('Penggantian Trafo', pilih, new Set(['NAMEPLATE'])).kolom, 'foto');
  assert.equal(galatIsianBa('Penggantian Trafo', pilih, new Set(['NAMEPLATE', 'NAMEPLATE_SESUDAH'])), null);
  // 21 Nov 2026: penyulang / section SESUDAH di kartu sesudah, wajib; terisi dari gardu, dikirim sectionIdSesudah (bukan sectionId)
  assert.deepEqual([ganti.penyulangSesudah, ganti.sectionIdSesudah], ['Bikang', 's-1']);
  assert.equal(galatIsianBa('Penggantian Trafo', { ...pilih, sectionIdSesudah: '' }, new Set(['NAMEPLATE', 'NAMEPLATE_SESUDAH'])).kolom, 'sectionIdSesudah');
  const dSes = dataSimpanBa('Penggantian Trafo', 'ba-2', { ...pilih, sectionIdSesudah: 's-2' });
  // penyulang / section SEBELUM juga bisa dikoreksi: wajib, dikirim sebagai sectionId (server: baris BA saja)
  assert.deepEqual([dSes.sectionIdSesudah, dSes.sectionId], ['s-2', 's-1']);
  assert.equal(galatIsianBa('Penggantian Trafo', { ...pilih, sectionId: '' }, new Set(['NAMEPLATE', 'NAMEPLATE_SESUDAH'])).kolom, 'sectionId');
  assert.equal(dataSimpanBa('Penggantian Trafo', 'ba-2', { ...pilih, sectionId: 's-9' }).sectionId, 's-9');
  // Pengoperasian gardu Beton: Kepemilikan otomatis Non-PLN
  const op = { ...isianAwalBa('2026-10-29'), kva: '400', konstruksi: 'Beton', kepemilikan: 'PLN' };
  assert.equal(dataSimpanBa('Pengoperasian Trafo', 'ba-9', op).kepemilikan, 'Non-PLN');
  assert.equal(dataSimpanBa('Pengoperasian Trafo', 'ba-9', { ...op, konstruksi: 'Cantol' }).kepemilikan, 'PLN');
  // 23 Nov 2026: konstruksi sesudah Beton (> 250 kVA): Asal Trafo tidak diisi / tidak dikirim, Kepemilikan otomatis Non-PLN
  const betonSes = { ...pilih, kvaSesudah: '400', asalTrafo: '', kepemilikan: 'PLN' };
  assert.equal(galatIsianBa('Penggantian Trafo', betonSes, new Set(['NAMEPLATE', 'NAMEPLATE_SESUDAH'])).kolom !== 'asalTrafo', true);
  const dBeton = dataSimpanBa('Penggantian Trafo', 'ba-2', betonSes);
  assert.deepEqual([dBeton.kepemilikan, 'asalTrafo' in dBeton], ['Non-PLN', false]);
  assert.equal(galatIsianBa('Penggantian Trafo', { ...pilih, asalTrafo: '' }, new Set(['NAMEPLATE', 'NAMEPLATE_SESUDAH'])).kolom, 'asalTrafo');
  let d = dataSimpanBa('Penggantian Trafo', 'ba-2', ganti);
  assert.deepEqual([d.garduId, d.kvaSesudah, d.phbDiganti, d.merkPhbSesudah, d.jurusanSesudah, d.asalTrafo], ['g-1', 50, false, 'MZM', 2, 'Gudang UP3 (Rekondisi)']);
  d = dataSimpanBa('Penggantian Trafo', 'ba-2', { ...ganti, phbDiganti: true, merkPhbSesudah: 'Baru', jurusanSesudah: '4' });
  assert.deepEqual([d.merkPhbSesudah, d.seriPhbSesudah, d.jurusanSesudah], ['Baru', '195', 4]);
  // Pemeriksaan: nameplate wajib, lampiran opsional, kesimpulan / catatan ikut, tanpa kepemilikan / vendor (ditolak server)
  assert.equal(galatIsianBa('Pemeriksaan Trafo', { ...awal, garduId: '' }, new Set()).kolom, 'garduId');
  assert.deepEqual(galatIsianBa('Pemeriksaan Trafo', awal, new Set()), { kolom: 'foto', pesan: 'Foto: Belum lengkap: Nameplate Trafo' });
  assert.equal(galatIsianBa('Pemeriksaan Trafo', awal, new Set(['NAMEPLATE'])), null);
  d = dataSimpanBa('Pemeriksaan Trafo', 'ba-3', { ...awal, kesimpulan: 'Baik' });
  assert.deepEqual([d.jenis, d.kesimpulan, d.catatan, 'kepemilikan' in d, 'vendor' in d, d.tahunPhb], ['Pemeriksaan Trafo', 'Baik', '', false, false, 2016]);
  const u = dataUbahBa('Pemeriksaan Trafo', 'ba-3', awal, 1);
  assert.deepEqual(['garduId' in u, 'jenis' in u, u.revision], [false, false, 1]);
});

test('v1.0.49 BA Switching: foto wajib Konstruksi + SLD (+ Konstruksi Sesudah Penggantian / Relokasi), data kirim tanpa OwnerId', () => {
  assert.deepEqual(slotFormBa('Pengoperasian Switching').map((s) => [s.slot, s.wajib]),
    [['NAMEPLATE', false], ['KONSTRUKSI', true], ['SLD_SEBELUM', true], ['SLD_SESUDAH', true]]);
  assert.deepEqual(slotFormBa('Relokasi Switching').filter((s) => s.wajib).map((s) => s.slot), ['KONSTRUKSI', 'KONSTRUKSI_SESUDAH', 'SLD_SEBELUM', 'SLD_SESUDAH']);
  const isi = { ...isianAwalBa('2026-10-30'), jenisSwitching: 'Recloser', namaSwitching: 'REC Bukit', penyulang: 'Bikang', sectionId: 's-1',
    tipe: 'OSM', koordinat: '-3.01,106.5', petugas1Id: 'p1' };
  const foto = new Set(['KONSTRUKSI', 'SLD_SEBELUM', 'SLD_SESUDAH']);
  assert.equal(galatIsianBa('Pengoperasian Switching', { ...isi, namaSwitching: ' ' }, foto).kolom, 'namaSwitching');
  assert.equal(galatIsianBa('Pengoperasian Switching', isi, new Set(['KONSTRUKSI'])).kolom, 'foto');
  assert.equal(galatIsianBa('Pengoperasian Switching', isi, foto), null);
  assert.equal(galatIsianBa('Penggantian Switching', isi, foto).kolom, 'jenisSwitchingSesudah');
  const d = dataSimpanBa('Pengoperasian Switching', 'ba-1', isi);
  assert.deepEqual([d.jenisSwitching, d.namaSwitching, d.sectionId, d.tipe, d.koordinat, 'ownerId' in d, 'garduId' in d, 'kerusakan' in d, 'namaSwitchingSesudah' in d],
    ['Recloser', 'REC Bukit', 's-1', 'OSM', '-3.01, 106.5', false, false, false, false]);
  assert.equal(dataSimpanBa('Kerusakan Switching', 'ba-1', { ...isi, kerusakan: 'Kontak aus' }).kerusakan, 'Kontak aus');
  const g = dataSimpanBa('Penggantian Switching', 'ba-2', { ...isi, jenisSwitchingSesudah: 'LBS Motorized', namaSwitchingSesudah: 'LBS Baru', sectionIdSesudah: 's-2' });
  assert.deepEqual([g.jenisSwitchingSesudah, g.namaSwitchingSesudah, g.sectionIdSesudah], ['LBS Motorized', 'LBS Baru', 's-2']);
  const u = dataUbahBa('Penggantian Switching', 'ba-2', isi, 4);
  assert.deepEqual(['jenis' in u, 'tanggalBa' in u, u.revision], [false, false, 4]);
});

const BETON = { id: 'g-9', no: 'TB0090', penyulang: 'Bikang', sectionId: 's-1', alamat: 'Jl. Beton', lat: -3.02, lng: 106.6, konstruksi: 'Beton',
  kva: 630, merk: 'Trafindo', seri: 'SN-9', tahun: 2020, jurusan: '3', kepemilikan: 'PLN',
  kubikel: { incoming: { merk: 'ABB', seri: 'KI-1', tahun: 2020 }, outgoing: { merk: 'Schneider', seri: 'KO-1', tahun: 2021 } } };
const FOTO_KUB = ['NAMEPLATE_KUBIKEL_INCOMING', 'NAMEPLATE_KUBIKEL_OUTGOING', 'FOTO_KUBIKEL_INCOMING', 'FOTO_KUBIKEL_OUTGOING'];

test('BA kubikel: slot foto Pengoperasian Beton = kubikel menggantikan PHB-TR, wajib mengikuti konstruksi', () => {
  const s = slotFormBa('Pengoperasian Trafo', { konstruksi: 'Beton' });
  assert.deepEqual(s.map((x) => x.slot), ['NAMEPLATE', 'FULL_GARDU', ...FOTO_KUB]);
  assert.ok(s.every((x) => x.wajib));
  assert.deepEqual(slotFormBa('Pengoperasian Trafo', { konstruksi: 'Portal' }).map((x) => x.slot), ['NAMEPLATE', 'FULL_GARDU', 'NAMEPLATE_PHB', 'BOX_PHB']);
  // Pemeriksaan Kubikel: nameplate trafo + dua nameplate kubikel wajib, lampiran 1..6 opsional
  const k = slotFormBa('Pemeriksaan Kubikel');
  assert.deepEqual(k.map((x) => x.wajib), [true, true, true, false, false, false, false, false, false]);
  assert.deepEqual(k.slice(0, 3).map((x) => x.slot), ['NAMEPLATE', ...FOTO_KUB.slice(0, 2)]);
});

test('BA kubikel: Penggantian mengikuti pemetaan konstruksi (kubikel sesudah / PHB-TR sesudah wajib)', () => {
  const slot = (isi) => slotFormBa('Penggantian Trafo', isi).filter((x) => x.wajib).map((x) => x.slot);
  assert.deepEqual(slot({ konstruksi: 'Beton' }), ['NAMEPLATE', 'NAMEPLATE_SESUDAH']);
  assert.equal(slotFormBa('Penggantian Trafo', { konstruksi: 'Beton' }).length, 4, 'Beton -> Beton tanpa ganti kubikel: tidak ada foto kubikel');
  assert.deepEqual(slot({ konstruksi: 'Beton', kubikelDiganti: true }), ['NAMEPLATE', 'NAMEPLATE_SESUDAH', ...FOTO_KUB.map((k) => k + '_SESUDAH')]);
  assert.deepEqual(slot({ konstruksi: 'Portal', konstruksiSesudah: 'Beton' }), ['NAMEPLATE', 'NAMEPLATE_SESUDAH', ...FOTO_KUB.map((k) => k + '_SESUDAH')]);
  assert.deepEqual(slot({ konstruksi: 'Beton', konstruksiSesudah: 'Cantol' }), ['NAMEPLATE', 'NAMEPLATE_SESUDAH', 'NAMEPLATE_PHB_SESUDAH', 'BOX_PHB_SESUDAH']);
  assert.deepEqual(slot({ konstruksi: 'Portal', phbDiganti: true }), ['NAMEPLATE', 'NAMEPLATE_SESUDAH']);
  assert.equal(slotFormBa('Penggantian Trafo', { konstruksi: 'Portal', phbDiganti: true }).length, 6);
});

test('BA kubikel: isian dari master, cek isian + data kirim (Pengoperasian Beton, Penggantian, Pemeriksaan Kubikel)', () => {
  const awal = { ...isianAwalBa('2026-11-19'), ...isianDariGardu(BETON), petugas1Id: 'p1' };
  assert.deepEqual([awal.konstruksi, awal.merkKubikelIncoming, awal.tahunKubikelOutgoing, awal.seriKubikelIncomingSesudah], ['Beton', 'ABB', '2021', 'KI-1']);
  // Pengoperasian Beton: kubikel wajib, PHB-TR tidak dikirim
  const op = { ...awal, prefix: 'TB', alamat: 'Jl.', koordinat: '-3.02, 106.6', perluasanSutm: '', garduId: '' };
  const semua = new Set(['NAMEPLATE', 'FULL_GARDU', ...FOTO_KUB]);
  assert.equal(galatIsianBa('Pengoperasian Trafo', { ...op, merkKubikelOutgoing: '' }, semua).kolom, 'merkKubikelOutgoing');
  assert.equal(galatIsianBa('Pengoperasian Trafo', { ...op, tahunKubikelIncoming: '1900' }, semua).kolom, 'tahunKubikelIncoming');
  assert.match(galatIsianBa('Pengoperasian Trafo', op, new Set(['NAMEPLATE', 'FULL_GARDU'])).pesan, /Nameplate Kubikel Incoming, Nameplate Kubikel Outgoing, Foto Kubikel Incoming, Foto Kubikel Outgoing/);
  assert.equal(galatIsianBa('Pengoperasian Trafo', op, semua), null);
  let d = dataSimpanBa('Pengoperasian Trafo', 'ba-b', op);
  assert.deepEqual([d.merkKubikelIncoming, d.tahunKubikelOutgoing, 'merkPhb' in d, 'tahunPhb' in d, 'merkKubikelIncomingSesudah' in d], ['ABB', 2021, false, false, false]);
  // Penggantian Beton -> Beton, kubikel diganti: kubikel sesudah wajib + dikirim
  const ganti = { ...awal, kvaSesudah: '800', merkSesudah: 'Sintra', seriSesudah: 'X', tahunSesudah: '2026', kubikelDiganti: true };
  const fotoG = new Set(['NAMEPLATE', 'NAMEPLATE_SESUDAH']);
  assert.equal(galatIsianBa('Penggantian Trafo', { ...ganti, merkKubikelIncomingSesudah: '' }, fotoG).kolom, 'merkKubikelIncomingSesudah');
  assert.equal(galatIsianBa('Penggantian Trafo', ganti, fotoG).kolom, 'foto');
  assert.equal(galatIsianBa('Penggantian Trafo', ganti, new Set([...fotoG, ...FOTO_KUB.map((k) => k + '_SESUDAH')])), null);
  d = dataSimpanBa('Penggantian Trafo', 'ba-g', ganti);
  assert.deepEqual([d.konstruksiSesudah, d.kubikelDiganti, d.merkKubikelIncoming, d.merkKubikelIncomingSesudah, d.phbDiganti], ['Beton', true, 'ABB', 'ABB', false]);
  // Beton -> Beton tanpa ganti: tanpa kunci sesudah
  d = dataSimpanBa('Penggantian Trafo', 'ba-g', { ...ganti, kubikelDiganti: false });
  assert.deepEqual([d.kubikelDiganti, 'merkKubikelIncomingSesudah' in d], [false, false]);
  // Beton -> Portal: PHB-TR baru wajib
  const keportal = { ...ganti, kvaSesudah: '200', kubikelDiganti: false, konstruksiSesudah: 'Portal', merkPhbSesudah: '', seriPhbSesudah: '', tahunPhbSesudah: '', jurusanSesudah: '3' };
  assert.equal(galatIsianBa('Penggantian Trafo', keportal, fotoG).kolom, 'merkPhbSesudah');
  d = dataSimpanBa('Penggantian Trafo', 'ba-g', { ...keportal, merkPhbSesudah: 'MZM', seriPhbSesudah: '1', tahunPhbSesudah: '2026' });
  assert.deepEqual([d.phbDiganti, d.merkPhbSesudah, d.konstruksiSesudah, 'merkKubikelIncomingSesudah' in d], [true, 'MZM', 'Portal', false]);
  // Portal -> Beton: kubikel sesudah kosong = wajib
  const kebeton = { ...awal, ...isianDariGardu(GARDU), kvaSesudah: '800', merkSesudah: 'Sintra', seriSesudah: 'X', tahunSesudah: '2026', konstruksiSesudah: 'Beton',
    merkKubikelIncomingSesudah: '', seriKubikelIncomingSesudah: '', tahunKubikelIncomingSesudah: '', merkKubikelOutgoingSesudah: '', seriKubikelOutgoingSesudah: '', tahunKubikelOutgoingSesudah: '' };
  assert.equal(galatIsianBa('Penggantian Trafo', kebeton, fotoG).kolom, 'merkKubikelIncomingSesudah');
  // Pemeriksaan Kubikel: hanya Beton, tanpa kunci PHB-TR, kubikel dari master
  assert.equal(galatIsianBa('Pemeriksaan Kubikel', { ...awal, konstruksi: 'Portal' }, new Set(FOTO_KUB)).kolom, 'konstruksi');
  assert.equal(galatIsianBa('Pemeriksaan Kubikel', awal, new Set(FOTO_KUB.slice(0, 2))).kolom, 'foto', 'nameplate trafo wajib');
  assert.equal(galatIsianBa('Pemeriksaan Kubikel', awal, new Set(['NAMEPLATE', ...FOTO_KUB.slice(0, 2)])), null);
  assert.equal(galatIsianBa('Pemeriksaan Kubikel', awal, new Set()).kolom, 'foto');
  d = dataSimpanBa('Pemeriksaan Kubikel', 'ba-k', { ...awal, kesimpulan: 'Baik' });
  assert.deepEqual([d.jenis, d.garduId, d.merkKubikelOutgoing, 'merkPhb' in d, 'tahunPhb' in d, d.kesimpulan], ['Pemeriksaan Kubikel', 'g-9', 'Schneider', false, false, 'Baik']);
  const u = dataUbahBa('Pemeriksaan Kubikel', 'ba-k', awal, 2);
  assert.deepEqual([u.revision, 'jenis' in u], [2, false]);
});

test('BA kubikel: isian mode ubah dari getBaGardu (konstruksi sesudah, kubikel diganti, 12 isian)', () => {
  const d = { konstruksi: 'Beton', tanggalBa: '2026-11-19', kubikel: { konstruksiSesudah: 'Beton', kubikelDiganti: true, merkKubikelIncoming: 'ABB', tahunKubikelIncoming: 2020,
    merkKubikelIncomingSesudah: 'Siemens', tahunKubikelIncomingSesudah: 2026, seriKubikelOutgoing: '' } };
  const i = isianDariDetail(d, '2026-11-19');
  assert.deepEqual([i.konstruksiSesudah, i.kubikelDiganti, i.merkKubikelIncoming, i.tahunKubikelIncoming, i.merkKubikelIncomingSesudah, i.tahunKubikelIncomingSesudah, i.seriKubikelOutgoing],
    ['Beton', true, 'ABB', '2020', 'Siemens', '2026', '']);
  assert.equal(isianDariDetail({ konstruksi: 'Portal', kubikel: { konstruksiSesudah: 'Beton' } }, '2026-11-19').konstruksiSesudah, 'Beton');
  assert.equal(isianDariDetail({ konstruksi: 'Portal' }, '2026-11-19').kubikelDiganti, false, 'BA lama tanpa kubikel');
});

test('Penggantian: konstruksi sesudah mengikuti kapasitas sesudah (> 250 kVA Beton, <= 250 Portal / Cantol)', () => {
  const k = (kvaSesudah, konstruksi, konstruksiSesudah = '') => konstruksiSesudahBa({ kvaSesudah, konstruksi, konstruksiSesudah });
  assert.equal(k('315', 'Portal'), 'Beton');
  assert.equal(k('1250', 'Cantol', 'Cantol'), 'Beton', 'pilihan lama diabaikan di atas 250');
  assert.equal(k('250', 'Portal'), '', '250 kVA masih Portal / Cantol: wajib dipilih');
  assert.equal(k('250', 'Portal', 'Portal'), 'Portal');
  assert.equal(k('160', 'Cantol'), '', 'tanpa bawaan dari konstruksi sebelum: wajib dipilih');
  assert.equal(lewatBatasBeton('160', '300'), true);
  assert.equal(lewatBatasBeton('300', '160'), true);
  assert.equal(lewatBatasBeton('100', '160'), false);
  assert.equal(lewatBatasBeton('', '160'), false);
  assert.equal(k('160', 'Cantol', 'Portal'), 'Portal', 'boleh pindah Portal <-> Cantol');
  assert.equal(k('100', 'Beton'), '', 'dari Beton turun ke <= 250: wajib dipilih');
  assert.equal(k('100', 'Beton', 'Cantol'), 'Cantol');
  assert.equal(k('', 'Portal'), 'Portal', 'kapasitas belum diisi: sama dengan sebelum');
  assert.equal(k('', 'Beton'), 'Beton');
  const isi = { ...isianAwalBa('2026-11-20'), ...isianDariGardu(BETON), petugas1Id: 'p1', kvaSesudah: '100', merkSesudah: 'Sintra', seriSesudah: 'X', tahunSesudah: '2026' };
  const f = new Set(['NAMEPLATE', 'NAMEPLATE_SESUDAH']);
  assert.equal(galatIsianBa('Penggantian Trafo', isi, f).kolom, 'konstruksiSesudah');
  assert.equal(galatIsianBa('Penggantian Trafo', { ...isi, konstruksiSesudah: 'Portal' }, f).kolom, 'merkPhbSesudah');
  assert.equal(dataSimpanBa('Penggantian Trafo', 'b', { ...isi, konstruksiSesudah: 'Cantol', merkPhbSesudah: 'M', seriPhbSesudah: '1', tahunPhbSesudah: '2026', jurusanSesudah: '3' }).konstruksiSesudah, 'Cantol');
  assert.equal(dataSimpanBa('Penggantian Trafo', 'b', { ...isianAwalBa('2026-11-20'), ...isianDariGardu(GARDU), kvaSesudah: '400' }).konstruksiSesudah, 'Beton');
});

test('foto tampil di kartu datanya: trafo, PHB-TR, kubikel per arah; sisanya di kartu Foto Lampiran', () => {
  const s = slotFormBa('Pengoperasian Trafo', { konstruksi: 'Beton' });
  const di = (slots, k) => fotoKartuBa(slots, k).map((x) => x.slot);
  assert.deepEqual(di(s, 'INCOMING'), ['NAMEPLATE_KUBIKEL_INCOMING', 'FOTO_KUBIKEL_INCOMING']);
  assert.deepEqual(di(s, 'OUTGOING'), ['NAMEPLATE_KUBIKEL_OUTGOING', 'FOTO_KUBIKEL_OUTGOING']);
  assert.deepEqual(di(s, 'TRAFO'), ['NAMEPLATE', 'FULL_GARDU']);
  assert.deepEqual(s.filter((x) => !kartuFotoBa(x.slot)).map((x) => x.slot), []);
  assert.deepEqual(di(slotFormBa('Pengoperasian Trafo', { konstruksi: 'Portal' }), 'PHB'), ['NAMEPLATE_PHB', 'BOX_PHB']);
  const g = slotFormBa('Penggantian Trafo', { konstruksi: 'Portal', konstruksiSesudah: 'Beton' });
  assert.deepEqual(di(g, 'OUTGOING_SESUDAH'), ['NAMEPLATE_KUBIKEL_OUTGOING_SESUDAH', 'FOTO_KUBIKEL_OUTGOING_SESUDAH']);
  assert.deepEqual(di(g, 'TRAFO_SESUDAH'), ['NAMEPLATE_SESUDAH', 'FULL_GARDU_SESUDAH']);
  assert.deepEqual(di(slotFormBa('Penggantian Trafo', { konstruksi: 'Portal', phbDiganti: true }), 'PHB_SESUDAH'), ['NAMEPLATE_PHB_SESUDAH', 'BOX_PHB_SESUDAH']);
  assert.equal(kartuFotoBa('LAMPIRAN_1'), '');
});

test('Penggantian: asal Eks Bongkaran Gardu Lain = nomor gardu asal dari Master Gardu', () => {
  const isi = { ...isianAwalBa('2026-11-21'), ...isianDariGardu(GARDU), petugas1Id: 'p1', kvaSesudah: '100', merkSesudah: 'Sintra', seriSesudah: 'X',
    tahunSesudah: '2026', konstruksiSesudah: 'Cantol', asalTrafo: 'Eks Bongkaran Gardu Lain' };
  const f = new Set(['NAMEPLATE', 'NAMEPLATE_SESUDAH']);
  assert.equal(galatIsianBa('Penggantian Trafo', isi, f).kolom, 'asalGardu');
  assert.equal(dataSimpanBa('Penggantian Trafo', 'b', { ...isi, asalGardu: 'TB0012' }).asalTrafo, 'TB0012');
  assert.equal(dataSimpanBa('Penggantian Trafo', 'b', { ...isi, asalTrafo: 'Gudang ULP', asalGardu: 'TB0012' }).asalTrafo, 'Gudang ULP');
});

test('Pengoperasian: konstruksi mengikuti kapasitas (> 250 kVA Beton, <= 250 kVA Portal / Cantol)', () => {
  assert.equal(konstruksiMenurutKva('400', 'Portal'), 'Beton');
  assert.equal(konstruksiMenurutKva('250', 'Beton'), '', '250 kVA masih Portal / Cantol, Beton dibuang');
  assert.equal(konstruksiMenurutKva('160', 'Cantol'), 'Cantol');
  assert.equal(konstruksiMenurutKva('', 'Portal'), null);
  const isi = { ...isianAwalBa('2026-11-21'), prefix: 'TB', sectionId: 's1', merk: 'Sintra', seri: 'X', tahun: '2026' };
  assert.equal(galatIsianBa('Pengoperasian Trafo', { ...isi, kva: '400', konstruksi: 'Portal' }, new Set()).kolom, 'konstruksi');
  assert.equal(galatIsianBa('Pengoperasian Trafo', { ...isi, kva: '100', konstruksi: 'Beton' }, new Set()).kolom, 'konstruksi');
  assert.notEqual(galatIsianBa('Pengoperasian Trafo', { ...isi, kva: '400', konstruksi: 'Beton' }, new Set()).kolom, 'konstruksi');
});

test('21 Nov 2026: Relokasi Trafo + Pembongkaran: slot foto (nameplate wajib), cek isian, data kirim simpan / ubah', () => {
  const awal = { ...isianAwalBa('2026-11-21'), ...isianDariGardu(GARDU), petugas1Id: 'p1' };
  assert.deepEqual(slotFormBa('Relokasi Trafo').filter((x) => x.wajib).map((x) => x.slot), ['NAMEPLATE', 'FULL_GARDU_SESUDAH']);
  assert.deepEqual(slotFormBa('Pembongkaran Trafo').filter((x) => x.wajib).map((x) => x.slot), ['NAMEPLATE', 'FULL_GARDU']);
  assert.equal(kartuFotoBa('FULL_GARDU_SESUDAH'), 'TRAFO_SESUDAH', 'konstruksi lokasi baru di kartu lokasi sesudah');
  const fotoR = new Set(['NAMEPLATE', 'FULL_GARDU_SESUDAH']);
  assert.equal(galatIsianBa('Relokasi Trafo', awal, fotoR).kolom, 'alamatSesudah');
  const rel = { ...awal, alamatSesudah: 'Jl. Baru', koordinatSesudah: '-3.02,106.47', sectionIdSesudah: 's-2' };
  assert.equal(galatIsianBa('Relokasi Trafo', { ...rel, koordinatSesudah: 'x' }, fotoR).kolom, 'koordinatSesudah');
  assert.equal(galatIsianBa('Relokasi Trafo', rel, new Set(['NAMEPLATE'])).kolom, 'foto');
  assert.equal(galatIsianBa('Relokasi Trafo', rel, fotoR), null);
  let d = dataSimpanBa('Relokasi Trafo', 'ba-r', rel);
  assert.deepEqual([d.jenis, d.garduId, d.alamatSesudah, d.koordinatSesudah, d.sectionIdSesudah, 'sectionId' in d, 'kvaSesudah' in d, d.vendor],
    ['Relokasi Trafo', 'g-1', 'Jl. Baru', '-3.02, 106.47', 's-2', false, false, '']);
  const u = dataUbahBa('Relokasi Trafo', 'ba-r', rel, 3);
  assert.deepEqual(['jenis' in u, 'garduId' in u, 'tanggalBa' in u, u.revision, u.alamatSesudah], [false, false, false, 3, 'Jl. Baru']);
  // Pembongkaran: alasan + lokasi penyimpanan wajib, tanpa kunci lokasi sesudah
  const fotoB = new Set(['NAMEPLATE', 'FULL_GARDU']);
  assert.equal(galatIsianBa('Pembongkaran Sementara Trafo', awal, fotoB).kolom, 'alasanBongkar');
  const bg = { ...awal, alasanBongkar: 'Pelebaran jalan', lokasiPenyimpanan: 'Gudang ULP' };
  assert.equal(galatIsianBa('Pembongkaran Trafo', { ...bg, lokasiPenyimpanan: ' ' }, fotoB).kolom, 'lokasiPenyimpanan');
  assert.equal(galatIsianBa('Pembongkaran Trafo', bg, fotoB), null);
  d = dataSimpanBa('Pembongkaran Trafo', 'ba-p', bg);
  assert.deepEqual([d.alasanBongkar, d.lokasiPenyimpanan, 'alamatSesudah' in d, 'sectionIdSesudah' in d, d.merkPhb], ['Pelebaran jalan', 'Gudang ULP', false, false, 'MZM']);
  // detail BA -> isian
  const i = isianDariDetail({ konstruksi: 'Portal', alamatSesudah: 'Jl. Baru', koordinatSesudah: '-3.02, 106.47', sectionIdSesudah: 's-2',
    alasanBongkar: 'A', lokasiPenyimpanan: 'B' }, '2026-11-21');
  assert.deepEqual([i.alamatSesudah, i.koordinatSesudah, i.sectionIdSesudah, i.alasanBongkar, i.lokasiPenyimpanan], ['Jl. Baru', '-3.02, 106.47', 's-2', 'A', 'B']);
});

test('detail BA: foto mengikuti slot form (non-Beton tanpa kubikel, Beton tanpa PHB-TR), foto tersimpan di luar itu tetap tampil', () => {
  const nama = (j, d) => slotDetailBa(j, d).map(([s]) => s);
  const portal = nama('Pengoperasian Trafo', { konstruksi: 'Portal', foto: [] });
  assert.ok(portal.includes('BOX_PHB') && !portal.some((s) => s.includes('KUBIKEL')));
  const beton = nama('Pengoperasian Trafo', { konstruksi: 'Beton', foto: [] });
  assert.ok(beton.includes('FOTO_KUBIKEL_INCOMING') && !beton.includes('BOX_PHB') && !beton.includes('NAMEPLATE_PHB'));
  assert.ok(nama('Pengoperasian Trafo', { konstruksi: 'Portal', foto: ['FOTO_KUBIKEL_INCOMING'] }).includes('FOTO_KUBIKEL_INCOMING'), 'foto tersimpan tidak disembunyikan');
  const ganti = nama('Penggantian Trafo', { konstruksi: 'Portal', foto: [] });
  assert.ok(!ganti.some((s) => s.includes('KUBIKEL') || s === 'BOX_PHB_SESUDAH'), 'penggantian tanpa ganti PHB / kubikel: slot sesudah disembunyikan');
  assert.deepStrictEqual(nama('Pemeriksaan Trafo', { foto: [] }).length, 7);
});
