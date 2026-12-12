import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const akar = path.join(import.meta.dirname, '..', 'src', 'pages', 'verifikasiTiang');
const baca = (f) => fs.readFileSync(path.join(akar, f), 'utf8');

test('9 Des 2026 (Ketua): foto tiang & foto konstruksi bisa dilihat ukuran penuh di Verifikasi Tiang web', () => {
  const lihat = baca('LihatFotoTiang.jsx');
  assert.match(lihat, /api\('getFotoTiang', \{ tiangId, slot, ukuran: 'PENUH' \}/, 'meminta ukuran PENUH, bukan thumbnail');
  assert.match(lihat, /if \(e\.key === 'Escape'\) onTutup\(\)/, 'Esc menutup');
  assert.match(lihat, /onClick=\{onTutup\}/, 'klik latar menutup');
  assert.match(lihat, /FOTO_TIDAK_ADA/, 'foto kosong dijelaskan, bukan layar kosong');
  assert.match(lihat, /src = ''/, 'pratinjau foto baru (belum dikirim) bisa dilihat tanpa ke server');
});

test('9 Des 2026: kotak foto bisa diketuk dan modal dipasang di halaman detail', () => {
  const detail = baca('DetailTiang.jsx');
  assert.match(detail, /aria-label=\{'Lihat ' \+ label \+ ' ukuran penuh'\}/, 'kotak foto jadi tombol lihat');
  assert.match(detail, /const \[lihat, setLihat\] = useState\(null\)/);
  assert.match(detail, /<LihatFotoTiang api=\{api\} tiangId=\{t\.tiangId\} slot=\{lihat\.slot\} label=\{lihat\.label\} src=\{lihat\.src\}/);
  // baca-saja DAN editor sama-sama bisa membuka foto penuh
  assert.match(detail, /onLihat=\{\(\) => setLihat\(\{ slot, label, src: '' \}\)\}/, 'akun baca-saja juga bisa lihat');
  assert.match(detail, /onLihat=\{\(src\) => setLihat\(\{ slot, label, src: src \|\| '' \}\)\}/, 'editor meneruskan pratinjau foto baru');
  const editor = baca('FotoTiangGaleri.jsx');
  assert.match(editor, /onLihat=\{onLihat \? \(\) => onLihat\(''\) : undefined\}/, 'foto server di editor tetap bisa dilihat');
  assert.match(editor, /onClick=\{\(\) => onLihat && onLihat\(pratinjau\)\}/, 'pratinjau foto baru bisa dilihat penuh');
});
