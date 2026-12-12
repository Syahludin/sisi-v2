import assert from 'node:assert/strict';
import test from 'node:test';

import { fotoDaftar, itemsPerHari, jumlahItem, kriteriaKeSaringan, namaBerkasFoto } from '../src/rincianKegiatan.js';
import { buatZip } from '../src/zipSimpan.js';

const it = (id, tanggal, o = {}) => ({ id, tanggal, tim: 'Tim ROW 1', penyulang: 'Bikang', section: 'S1', jenis: 'Rabas', nomorTiang: '', jumlah: 1, satuan: 'titik', foto: [], ...o });

test('itemsPerHari: kelompok per tanggal dalam urutan tanggal, hari tanpa item tidak ada', () => {
  const m = itemsPerHari([it('a', '2026-11-03'), it('b', '2026-11-03'), it('c', '2026-11-05')]);
  assert.deepEqual([...m.keys()], ['2026-11-03', '2026-11-05']);
  assert.equal(m.get('2026-11-03').length, 2);
  assert.equal(itemsPerHari([]).size, 0);
});

test('jumlahItem: jumlahkan jumlah per item (desimal dibulatkan 2), kosong = 0', () => {
  assert.equal(jumlahItem([it('a', 'x', { jumlah: 2.5 }), it('b', 'x', { jumlah: 1.25 })]), 3.75);
  assert.equal(jumlahItem([]), 0);
});

test('fotoDaftar: urutan item lalu slot SEBELUM, PEKERJAAN, SESUDAH; ketItem memuat tanggal, tim, tiang', () => {
  const daftar = fotoDaftar([
    it('a', '2026-11-03', { tim: 'Tim ROW 1', nomorTiang: 'T12', foto: [{ slot: 'SESUDAH', fotoId: 'f2' }, { slot: 'SEBELUM', fotoId: 'f1' }] }),
    it('b', '2026-11-04', { foto: [] }),
    it('c', '2026-11-05', { foto: [{ slot: 'PEKERJAAN', fotoId: 'f3' }] }),
  ]);
  assert.deepEqual(daftar.map((f) => [f.fotoId, f.slot]), [['f1', 'SEBELUM'], ['f2', 'SESUDAH'], ['f3', 'PEKERJAAN']]);
  assert.match(daftar[0].ket, /3 Nov.*Tim ROW 1.*T12/);
});

test('namaBerkasFoto: aman untuk nama berkas, memuat tanggal, tim, slot, urutan', () => {
  const [f] = fotoDaftar([it('a', '2026-11-03', { tim: 'Tim ROW/1', foto: [{ slot: 'SEBELUM', fotoId: 'f1' }] })]);
  assert.equal(namaBerkasFoto(f, 0), '01_2026-11-03_Tim-ROW-1_SEBELUM.jpg');
});

test('kriteriaKeSaringan: kriteria Har -> sumber + jenis / kolom endpoint; Inspeksi tanpa rincian', () => {
  assert.deepEqual(kriteriaKeSaringan('rowRabas', 'ROW'), { sumber: 'ROW', jenis: 'Rabas' });
  assert.deepEqual(kriteriaKeSaringan('rowSedang', 'ROW'), { sumber: 'ROW', jenis: 'Tebang Sedang' });
  assert.deepEqual(kriteriaKeSaringan('rowBesar', 'ROW'), { sumber: 'ROW', jenis: 'Tebang Besar' });
  assert.deepEqual(kriteriaKeSaringan('harkomIsolator', 'HARKOM'), { sumber: 'HARKONS', kolom: 'harkomIsolator' });
  assert.equal(kriteriaKeSaringan('insSutmKms', 'Inspeksi'), null);
});

test('buatZip: ZIP tanpa kompresi sah (tanda tangan, jumlah entri, nama, CRC32 dan isi cocok)', async () => {
  const enc = new TextEncoder();
  const zip = buatZip([{ nama: 'a.txt', data: enc.encode('halo') }, { nama: 'b/c.bin', data: new Uint8Array([1, 2, 3, 250]) }]);
  const dv = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const eocd = zip.length - 22;
  assert.equal(dv.getUint32(eocd, true), 0x06054b50);
  assert.equal(dv.getUint16(eocd + 10, true), 2, 'jumlah entri');
  let p = dv.getUint32(eocd + 16, true);   // awal direktori pusat
  const baca = [];
  for (let i = 0; i < 2; i += 1) {
    assert.equal(dv.getUint32(p, true), 0x02014b50);
    const crc = dv.getUint32(p + 16, true), ukuran = dv.getUint32(p + 24, true), n = dv.getUint16(p + 28, true), lokal = dv.getUint32(p + 42, true);
    const nama = new TextDecoder().decode(zip.subarray(p + 46, p + 46 + n));
    assert.equal(dv.getUint32(lokal, true), 0x04034b50);
    const nl = dv.getUint16(lokal + 26, true), xl = dv.getUint16(lokal + 28, true);
    const isi = zip.subarray(lokal + 30 + nl + xl, lokal + 30 + nl + xl + ukuran);
    baca.push([nama, [...isi], crc]);
    p += 46 + n;
  }
  assert.deepEqual(baca[0].slice(0, 2), ['a.txt', [...enc.encode('halo')]]);
  assert.deepEqual(baca[1].slice(0, 2), ['b/c.bin', [1, 2, 3, 250]]);
  const { crc32 } = await import('node:zlib');
  assert.equal(baca[0][2], crc32(enc.encode('halo')));
  assert.equal(baca[1][2], crc32(new Uint8Array([1, 2, 3, 250])));
});
