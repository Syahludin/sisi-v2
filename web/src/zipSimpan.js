/**
 * ZIP tanpa kompresi ("store") dibuat di browser untuk "Unduh semua foto": foto JPEG sudah terkompresi, jadi cukup disimpan apa adanya.
 * files: [{ nama, data: Uint8Array }] -> Uint8Array berkas .zip (nama UTF-8).
 */
let TABEL_CRC = null;
function crc32(b) {
  if (!TABEL_CRC) {
    TABEL_CRC = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; TABEL_CRC[n] = c >>> 0; }
  }
  let c = 0xFFFFFFFF;
  for (let i = 0; i < b.length; i += 1) c = TABEL_CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

export function buatZip(files) {
  const enc = new TextEncoder();
  const bagian = [], pusat = [];
  let offset = 0;
  files.forEach((f) => {
    const nama = enc.encode(f.nama), crc = crc32(f.data), n = f.data.length;
    const lokal = new DataView(new ArrayBuffer(30));
    lokal.setUint32(0, 0x04034b50, true); lokal.setUint16(4, 20, true); lokal.setUint16(6, 0x0800, true);   // bit 11 = nama UTF-8
    lokal.setUint32(14, crc, true); lokal.setUint32(18, n, true); lokal.setUint32(22, n, true); lokal.setUint16(26, nama.length, true);
    bagian.push(new Uint8Array(lokal.buffer), nama, f.data);
    const dir = new DataView(new ArrayBuffer(46));
    dir.setUint32(0, 0x02014b50, true); dir.setUint16(4, 20, true); dir.setUint16(6, 20, true); dir.setUint16(8, 0x0800, true);
    dir.setUint32(16, crc, true); dir.setUint32(20, n, true); dir.setUint32(24, n, true); dir.setUint16(28, nama.length, true); dir.setUint32(42, offset, true);
    pusat.push(new Uint8Array(dir.buffer), nama);
    offset += 30 + nama.length + n;
  });
  const ukuranPusat = pusat.reduce((a, p) => a + p.length, 0);
  const akhir = new DataView(new ArrayBuffer(22));
  akhir.setUint32(0, 0x06054b50, true); akhir.setUint16(8, files.length, true); akhir.setUint16(10, files.length, true);
  akhir.setUint32(12, ukuranPusat, true); akhir.setUint32(16, offset, true);
  const semua = [...bagian, ...pusat, new Uint8Array(akhir.buffer)];
  const hasil = new Uint8Array(semua.reduce((a, p) => a + p.length, 0));
  let o = 0;
  semua.forEach((p) => { hasil.set(p, o); o += p.length; });
  return hasil;
}
