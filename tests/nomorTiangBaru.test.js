const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const VEKTOR = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'nomorTiangBaru.json'), 'utf8'));
const SPEC = fs.readFileSync(path.join(__dirname, '..', 'docs', 'superpowers', 'specs', '2026-12-09-penamaan-tiang-baru-design.md'), 'utf8');
const POLA = new RegExp(VEKTOR.pola);
const POLA_UTAMA = new RegExp(VEKTOR.polaUtama);
const POLA_CABANG = new RegExp(VEKTOR.polaCabang);
const POLA_LAMA = new RegExp(VEKTOR.polaLama);

// Kembaran JS dari hosting/sisi-api/tiang_nomor.php (tokenPenyulang, bentukNomorTiang, pecahNomorTiangBaru, kunciNomorTiang, usulNomorBaru).
function tokenPenyulang(nama) {
  return nama.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}
function bentukNomorTiang(token, nomor, induk = '', arah = '', sisip = '') {
  if (!/^[A-Z][A-Z0-9]{2,11}$/.test(token)) throw new Error('TOKEN_PENYULANG_TIDAK_VALID');
  if (nomor < 1) throw new Error('NOMOR_TIANG_TIDAK_VALID');
  if (nomor > 9999) throw new Error('NOMOR_TIANG_PENUH');
  if (sisip !== '' && !/^[A-Z]{1,2}$/.test(sisip)) throw new Error('SISIP_TIDAK_VALID');
  const n = String(nomor).padStart(4, '0');
  if (arah === '') {
    if (induk !== '') throw new Error('ARAH_WAJIB_UNTUK_CABANG');
    return `${token}.${n}${sisip}`;
  }
  if (!/^\d{4}$/.test(induk)) throw new Error('INDUK_TIDAK_VALID');
  if (!/^[A-D]$/.test(arah)) throw new Error('ARAH_TIDAK_VALID');
  return `${token}.${induk}-${arah}.${n}${sisip}`;
}
function pecahNomorTiangBaru(nomor) {
  const m = /^([A-Z][A-Z0-9]{2,11})\.(\d{4})(?:-([A-D])\.(\d{4}))?([A-Z]{1,2})?$/.exec(nomor.trim());
  if (!m) return null;
  const sisip = m[5] || '';
  if (!m[3]) return { token: m[1], induk: '', arah: '', nomor: m[2], sisip, utama: true };
  return { token: m[1], induk: m[2], arah: m[3], nomor: m[4], sisip, utama: false };
}
function kunciNomorTiang(nomor) {
  const p = pecahNomorTiangBaru(nomor);
  if (!p) return null;
  const kunci = p.utama ? `${p.token}|${p.nomor}` : `${p.token}|${p.induk}|${p.arah}|${p.nomor}`;
  return p.sisip === '' ? kunci : `${kunci}|${p.sisip}`;
}
function hurufSisipBerikut(terpakai) {
  const pakai = new Set(terpakai.map((h) => h.toUpperCase()));
  for (let n = 1; ; n++) {
    let h = '';
    for (let i = n; i > 0; i = Math.floor((i - 1) / 26)) h = String.fromCharCode(65 + ((i - 1) % 26)) + h;
    if (!pakai.has(h)) return h;
  }
}
function usulNomorBaru(sekitar, dekat, token, induk = '', arah = '') {
  const grup = (n) => {
    const p = pecahNomorTiangBaru(n);
    return p && p.token === token && p.induk === induk && p.arah === arah ? p : null;
  };
  const pola = sekitar.map(grup).filter(Boolean);
  const dekatP = dekat.map(grup).find(Boolean) || null;
  if (dekatP) {
    const sisip = [...pola, dekatP].filter((p) => p.nomor === dekatP.nomor && p.sisip !== '').map((p) => p.sisip);
    return bentukNomorTiang(token, Number(dekatP.nomor), induk, arah, hurufSisipBerikut(sisip));
  }
  const maks = pola.reduce((m, p) => Math.max(m, Number(p.nomor)), 0);
  if (maks + 1 > 9999) throw new Error('NOMOR_TIANG_PENUH');
  return bentukNomorTiang(token, maks + 1, induk, arah);
}
// Kembaran arahNomorTiang: bearing induk->tiang, 0 = utara, searah jarum jam. A utara, B timur, C selatan, D barat.
function arahNomorTiang(induk, tiang) {
  const r = (d) => (d * Math.PI) / 180;
  const [lat1, lng1] = induk;
  const [lat2, lng2] = tiang;
  const dLon = r(lng2 - lng1);
  const y = Math.sin(dLon) * Math.cos(r(lat2));
  const x = Math.cos(r(lat1)) * Math.sin(r(lat2)) - Math.sin(r(lat1)) * Math.cos(r(lat2)) * Math.cos(dLon);
  const theta = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  return ['A', 'B', 'C', 'D'][Math.floor(((theta + 45) % 360) / 90)];
}

test('berkas vektor valid dan memuat minimal 8 contoh', () => {
  assert.ok(Array.isArray(VEKTOR.vektor));
  assert.ok(VEKTOR.vektor.length >= 8, `hanya ${VEKTOR.vektor.length} contoh`);
});

test('pola di berkas vektor sama dengan spec', () => {
  assert.ok(SPEC.includes(VEKTOR.pola));
  assert.ok(SPEC.includes(VEKTOR.polaUtama));
  assert.ok(SPEC.includes(VEKTOR.polaCabang));
});

test('setiap nomor baru cocok pola sesuai jenisnya (utama atau cabang)', () => {
  for (const v of VEKTOR.vektor.filter((x) => x.baru !== null)) {
    assert.ok(POLA.test(v.baru), `${v.baru} tidak cocok pola gabungan`);
    if (v.induk === '') assert.ok(POLA_UTAMA.test(v.baru), `${v.baru} seharusnya utama`);
    else assert.ok(POLA_CABANG.test(v.baru), `${v.baru} seharusnya cabang`);
  }
});

test('setiap teks tolak TIDAK cocok pola baru', () => {
  assert.ok(VEKTOR.tolak.length >= 8);
  for (const t of VEKTOR.tolak) assert.ok(!POLA.test(t), `${t} seharusnya ditolak`);
});

test('aturan JS kembar PHP: token, bentuk, pecah, dan kunci cocok dengan vektor', () => {
  for (const v of VEKTOR.vektor.filter((x) => x.baru !== null)) {
    assert.strictEqual(tokenPenyulang(v.namaPenyulang), v.token, `token ${v.namaPenyulang}`);
    assert.strictEqual(bentukNomorTiang(v.token, v.nomor, v.induk, v.arah, v.sisip), v.baru, `bentuk ${v.baru}`);
    const p = pecahNomorTiangBaru(v.baru);
    assert.strictEqual(p.sisip, v.sisip);
    assert.strictEqual(p.utama, v.induk === '');
    const dasar = v.induk === ''
      ? `${v.token}|${v.nomor.toString().padStart(4, '0')}`
      : `${v.token}|${v.induk}|${v.arah}|${v.nomor.toString().padStart(4, '0')}`;
    const kunci = v.sisip ? `${dasar}|${v.sisip}` : dasar;
    assert.strictEqual(kunciNomorTiang(v.baru), kunci, `kunci ${v.baru}`);
  }
});

test('teks tolak tidak terpecah oleh aturan JS kembar', () => {
  for (const t of VEKTOR.tolak) assert.strictEqual(pecahNomorTiangBaru(t), null, t);
});

test('usul nomor: utama dan cabang, nomor berikutnya dan huruf sisip', () => {
  assert.strictEqual(usulNomorBaru([], [], 'BIKANG'), 'BIKANG.0001');
  assert.strictEqual(usulNomorBaru(['BIKANG.0070', 'BIKANG.0071A'], [], 'BIKANG'), 'BIKANG.0072');
  assert.strictEqual(usulNomorBaru(['BIKANG.0071-B.0020'], [], 'BIKANG', '0071', 'B'), 'BIKANG.0071-B.0021');
  assert.strictEqual(usulNomorBaru(['BIKANG.0071-A.0005'], [], 'BIKANG', '0071', 'B'), 'BIKANG.0071-B.0001');
  assert.strictEqual(usulNomorBaru(['BIKANG.0071'], ['BIKANG.0071'], 'BIKANG'), 'BIKANG.0071A');
  assert.strictEqual(usulNomorBaru(['BIKANG.0071', 'BIKANG.0071A'], ['BIKANG.0071'], 'BIKANG'), 'BIKANG.0071B');
});

test('usul nomor: grup penuh (9999) ditolak, tidak dipotong', () => {
  assert.throws(() => usulNomorBaru(['BIKANG.9999'], [], 'BIKANG'), /NOMOR_TIANG_PENUH/);
});

test('arah mata angin: kembaran JS cocok dengan vektor arah', () => {
  for (const a of VEKTOR.arah) assert.strictEqual(arahNomorTiang(a.induk, a.tiang), a.huruf, JSON.stringify(a));
});

test('pola lama tetap terbaca untuk nomor lama yang berpola', () => {
  for (const v of VEKTOR.vektor.filter((x) => x.lama && x.lama.includes('.'))) {
    assert.ok(POLA_LAMA.test(v.lama), `${v.lama} seharusnya pola lama`);
  }
});
