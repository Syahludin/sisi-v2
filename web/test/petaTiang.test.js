import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as m from '../src/pages/verifikasiTiang/petaTiang.js';

const akar = path.join(import.meta.dirname, '..', 'src', 'pages', 'verifikasiTiang');
const baca = (f) => fs.readFileSync(path.join(akar, f), 'utf8');

test('9 Des 2026 (Ketua, varian B): titik awal peta = koordinat isian -> terdaftar -> pusat ULP', () => {
  assert.deepEqual(m.titikAwal('-2.98, 106.45', [-3, 106.5]), { lat: -2.98, lng: 106.45 });
  assert.deepEqual(m.titikAwal('', [-3, 106.5]), { lat: -3, lng: 106.5 });
  assert.deepEqual(m.titikAwal('salah', null, [-3.2, 106.4]), { lat: -3.2, lng: 106.4 });
  assert.equal(m.teksTitik(-2.98, 106.4546), '-2.980000, 106.454600');
});

test('9 Des 2026: jarak ke koordinat terdaftar diberi status jauh bila melewati batas 50 m', () => {
  const dekat = m.jarakTerdaftar(-2.98, 106.4546, [-2.98, 106.4546]);
  assert.equal(Math.round(dekat.m), 0);
  assert.equal(dekat.jauh, false);
  const jauh = m.jarakTerdaftar(-2.982, 106.4546, [-2.98, 106.4546]);
  assert.ok(jauh.m > 50 && jauh.jauh, 'sekitar 220 m -> jauh');
  assert.match(jauh.teks, /m dari koordinat terdaftar/);
  assert.match(m.jarakTerdaftar(-2.98, 106.4546, null).teks, /belum ada/);
});

test('9 Des 2026: titik tiang lain di jalur dipakai sebagai acuan, tiang tanpa koordinat dilewati', () => {
  const jalur = [
    { tiangId: 't1', nomorTiang: 'A1', lat: -2.98, lng: 106.454 },
    { tiangId: 't2', lat: -2.981, lng: 106.455 },
    { tiangId: 't3', lat: null, lng: null },
    { tiangId: 't4', lat: 0, lng: 0 },
    { tiangId: 't5', lat: -2.982, lng: 106.456 },
  ];
  const hasil = m.titikJalur(jalur, 't2');
  assert.deepEqual(hasil.map((x) => x.id), ['t1', 't5'], 'tiang ini + tanpa koordinat dibuang');
  assert.equal(hasil[0].nama, 'A1');
});

test('9 Des 2026: peta menetap di langkah Data Tiang, ada Lokasi saya, acuan abu-abu, dan tulisan koordinat', () => {
  const peta = baca('PetaPilihTiang.jsx');
  assert.match(peta, /navigator\.geolocation\.getCurrentPosition/, 'tombol Lokasi saya memakai izin lokasi browser');
  assert.match(peta, /Izin lokasi ditolak browser/, 'penolakan izin dijelaskan');
  assert.match(peta, /titikJalur\(jalur, tiangId\)/, 'tiang lain di jalur jadi acuan abu-abu');
  assert.match(peta, /m\.on\('click'/, 'klik peta memindah tanda');
  assert.match(peta, /draggable: !!bisaUbah/, 'tanda bisa digeser hanya bila admin berhak mengubah');
  assert.match(peta, /import\('leaflet'\)/, 'leaflet dimuat saat peta dipakai saja');
  assert.match(peta, /ZOOM_NATIVE_SATELIT/, 'zoom satelit dibatasi seperti HP');
});

test('9 Des 2026 (Ketua): tiang yang dibuka = pin HIJAU, koordinat terdaftar = pin ORANYE, tanpa ikon bawaan leaflet', () => {
  const peta = baca('PetaPilihTiang.jsx');
  assert.equal(m.WARNA_TANDA_AKTIF, '#16a34a');
  assert.equal(m.WARNA_TANDA_TERDAFTAR, '#f59e0b');
  assert.match(peta, /const pin = \(L, warna, kelas\) => L\.divIcon\(/, 'ikon dibuat sendiri (divIcon), bukan ikon bawaan');
  assert.match(peta, /const ikonAktif = \(L\) => pin\(L, WARNA_TANDA_AKTIF, 'vt-tanda--aktif'\)/, 'pin hijau untuk tiang ini');
  assert.match(peta, /const ikonTerdaftar = \(L\) => pin\(L, WARNA_TANDA_TERDAFTAR, 'vt-tanda--terdaftar'\)/, 'pin oranye untuk koordinat terdaftar');
  assert.match(peta, /if \(terdaftar && terdaftar\.length === 2\) L\.marker\(terdaftar, \{ icon: ikonTerdaftar\(L\)/, 'koordinat terdaftar memakai pin oranye');
  assert.match(peta, /icon: ikonAktif\(L\), zIndexOffset: 500/, 'tanda tiang ini memakai ikon oranye dan di atas tanda abu');
  assert.match(peta, /Tiang ini \(sedang dibuka\)/, 'tooltip menjelaskan pembeda');
  assert.match(peta, /const abu = ikonAbu\(L\)/, 'tiang lain dan koordinat terdaftar tetap abu');
  assert.match(peta, /L\.marker\(\[p0\.lat, p0\.lng\], \{ draggable: !!bisaUbah, icon: ikonAktif\(L\)/, 'tanda tiang ini memakai ikon sendiri (bukan ikon bawaan yang berkasnya hilang)');
  const detail = baca('DetailTiang.jsx');
  assert.match(detail, /<PetaPilihTiang koordinat=\{i\.koordinat\}/, 'peta dipasang di langkah Data Tiang');
  assert.match(detail, /onPilih=\{\(\[lat, lng\]\) => ubah\('koordinat', lat\.toFixed\(6\) \+ ', ' \+ lng\.toFixed\(6\)\)\}/, 'hasil pilih mengisi medan Koordinat');
  assert.match(detail, /bisaUbah=\{bisaUbah && !tidakDitemukan\}/, 'tiang tidak ditemukan tidak bisa dipilih titiknya');
});

test('9 Des 2026 (Ketua): tiang terverifikasi ditampilkan di peta memakai koordinat hasil verifikasi', () => {
  const v = m.koordPetaTiang({ statusVerifikasi: 'TERVERIFIKASI', lat: -2.98, lng: 106.45, latAset: -2.99, lngAset: 106.46 });
  assert.deepEqual(v, { lat: -2.98, lng: 106.45, sumber: 'TERVERIFIKASI' });
  const belum = m.koordPetaTiang({ statusVerifikasi: 'BELUM', lat: null, lng: null, latAset: -2.99, lngAset: 106.46 });
  assert.deepEqual(belum, { lat: -2.99, lng: 106.46, sumber: 'TERDAFTAR' }, 'tiang belum terverifikasi memakai koordinat terdaftar');
  assert.equal(m.koordPetaTiang({ lat: 0, lng: 0 }), null, 'koordinat 0,0 dianggap tidak ada');
  const j = m.titikJalur([{ tiangId: 'a', statusVerifikasi: 'TERVERIFIKASI', lat: -2.9, lng: 106.4, latAset: -3, lngAset: 106.5 }], 'b');
  assert.equal(j[0].sumber, 'TERVERIFIKASI');
  assert.equal(j[0].lat, -2.9);
});

test('9 Des 2026 (Ketua): jarak tiang ke tiang hulu ditampilkan pada kartu penyulang', () => {
  assert.equal(m.teksJarak(42.4), '42 m');
  assert.equal(m.teksJarak(1234.5), '1,23 km');
  assert.equal(m.teksJarak(null), '');
  const detail = baca('DetailTiang.jsx');
  assert.match(detail, /Jarak dari tiang hulu/, 'label tampil');
  assert.match(detail, /jarakHulu=\{jarakHuluTeks\(c\)\}/, 'dihitung per penyulang (hulu)');
  assert.match(detail, /koordPetaTiang\(induk\)/, 'memakai koordinat hulu dari daftar jalur');
});

test('9 Des 2026 (Ketua): foto diperbesar tidak bertabrakan dengan peta (portal ke body, z-index 4000)', () => {
  const lihat = baca('LihatFotoTiang.jsx');
  assert.match(lihat, /createPortal/, 'lapisan foto dipindah ke body');
  assert.match(lihat, /document\.body/, 'target portal body');
  assert.match(lihat, /<dialog/, 'memakai <dialog> (top layer), bukan <div>');
  assert.match(lihat, /showModal\(\)/, 'dialog dibuka showModal agar di atas kartu verifikasi');
  assert.match(lihat, /onCancel/, 'Esc tetap menutup');
  const css = baca('../verifikasiTiang.css');
  assert.match(css, /\.vt-lihat::backdrop/, 'latar gelap lewat ::backdrop');
  assert.match(css, /\.vt-lihat \{[^}]*z-index: 4000/, 'z-index tinggi untuk peramban tanpa top layer');
});
