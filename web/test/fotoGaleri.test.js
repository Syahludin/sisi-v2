import test from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../src/pages/verifikasiTiang/fotoGaleri.js';

test('9 Des 2026: aturan foto galeri web SAMA dengan HP (1600 px, JPEG 90, maks 2 MB)', () => {
  assert.equal(m.SISI_MAKS_FOTO, 1600);
  assert.equal(m.KUALITAS_FOTO, 90);
  assert.equal(m.MAKS_BYTE_FOTO, 2 * 1024 * 1024);
});

test('9 Des 2026: berkas yang diterima hanya gambar galeri (JPEG / PNG / WEBP)', () => {
  for (const ok of ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'IMAGE/JPEG', '']) assert.equal(m.jenisFotoSah(ok), true, ok);
  for (const no of ['application/pdf', 'image/heic', 'video/mp4', 'image/gif']) assert.equal(m.jenisFotoSah(no), false, no);
});

test('9 Des 2026: foto hanya diperkecil, tidak pernah diperbesar; sisi terpanjang 1600 px', () => {
  assert.deepEqual(m.ukuranPerkecil(4000, 3000), { lebar: 1600, tinggi: 1200, skala: 0.4 });
  assert.deepEqual(m.ukuranPerkecil(3000, 4000), { lebar: 1200, tinggi: 1600, skala: 0.4 });
  assert.deepEqual(m.ukuranPerkecil(800, 600), { lebar: 800, tinggi: 600, skala: 1 });
  assert.deepEqual(m.ukuranPerkecil(0, 0), { lebar: 1, tinggi: 1, skala: 1 });
});

test('9 Des 2026: ukuran ditampilkan ramah (KB / MB) dan paket kirim hanya berisi kunci yang dikenal server', () => {
  assert.equal(m.ukuranFotoTeks(940 * 1024), '940 KB');
  assert.equal(m.ukuranFotoTeks(1.24 * 1024 * 1024), '1,24 MB');
  const peta = m.paketSiapKirim({
    TIANG: { sha256: 'a'.repeat(64), ukuranByte: 900000, data: 'AAAA', pratinjau: 'blob:x', lebar: 1600, tinggi: 1200 },
    KEPALA: null,
  });
  assert.deepEqual(Object.keys(peta), ['TIANG'], 'slot kosong tidak dikirim');
  assert.deepEqual(Object.keys(peta.TIANG).sort(), ['data', 'sha256', 'ukuranByte'], 'kunci tampilan dibuang');
});

test('9 Des 2026: pesan galat siap tampil untuk berkas salah / kebesaran', () => {
  assert.match(m.PESAN_FOTO.jenis, /JPEG, PNG, atau WEBP/);
  assert.match(m.PESAN_FOTO.besar, /lebih dari 2 MB/);
  assert.match(m.PESAN_FOTO.rusak, /tidak bisa dibaca/);
});

test('9 Des 2026: nama berkas unduhan foto aman dan menyebut slot + tiang', () => {
  assert.equal(m.namaUnduhanFoto('17113428', 'TIANG'), 'Foto-TIANG-17113428.jpg');
  assert.equal(m.namaUnduhanFoto('17113428', 'KEPALA'), 'Foto-KEPALA-17113428.jpg');
  assert.equal(m.namaUnduhanFoto('a/b c', 'TIANG'), 'Foto-TIANG-a_b_c.jpg', 'karakter asing diganti, bukan dibiarkan');
  assert.equal(m.namaUnduhanFoto('', ''), 'Foto-TIANG-tiang.jpg', 'kunci kosong tetap menghasilkan nama sah');
});
