import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const akar = path.join(import.meta.dirname, '..', 'src', 'pages', 'verifikasiTiang');
const baca = (f) => fs.readFileSync(path.join(akar, f), 'utf8');

// 9 Des 2026 (Ketua): "tambahkan fitur download foto pada bagian hasil terverifikasi, ada 2 button, ganti atau download".
test('kartu foto terverifikasi punya DUA tombol: Ganti foto + Download', () => {
  const editor = baca('FotoTiangGaleri.jsx');
  assert.match(editor, /className="vt-foto-aksi"/, 'tombol dibungkus baris dua kolom');
  assert.match(editor, /Ganti foto/, 'tombol ganti tetap ada');
  assert.match(editor, /<TombolUnduhFoto api=\{api\} tiangId=\{tiangId\} slot=\{slot\} ada=\{!!ada\} label=\{label\} \/>/, 'tombol download di sebelah ganti');
});

test('akun baca-saja (hasil terverifikasi tanpa hak ubah) tetap bisa mengunduh foto', () => {
  const detail = baca('DetailTiang.jsx');
  assert.match(detail, /<TombolUnduhFoto api=\{props\.api\} tiangId=\{props\.tiangId\} slot=\{props\.slot\} ada=\{!!props\.ada\} label=\{props\.label\} \/>/);
});

test('tombol Download meminta foto UKURAN PENUH lalu mengunduh dengan nama berkas yang aman', () => {
  const t = baca('TombolUnduhFoto.jsx');
  assert.match(t, /api\('getFotoTiang', \{ tiangId, slot, ukuran: 'PENUH' \}, \{ tanpaTembolok: true \}\)/, 'PENUH, bukan thumbnail');
  assert.match(t, /namaUnduhanFoto\(tiangId, slot\)/, 'nama berkas dari helper teruji');
  assert.match(t, /a\.download = nama/, 'memakai atribut download, bukan membuka tab baru');
  assert.match(t, /URL\.revokeObjectURL\(url\)/, 'URL objek dibersihkan');
  assert.match(t, /FOTO_TIDAK_ADA/, 'foto kosong dijelaskan');
  assert.match(t, /disabled=\{sibuk \|\| !ada\}/, 'tidak bisa diketuk saat sibuk / belum ada foto');
});
