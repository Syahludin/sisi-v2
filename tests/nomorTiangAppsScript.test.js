const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SUMBER = fs.readFileSync(path.join(__dirname, '..', 'backend', 'src', 'modules', '11_Aset', '1104_Tiang_Itb.js'), 'utf8');
const VEKTOR = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'nomorTiangBaru.json'), 'utf8'));

// Muat hanya definisi fungsi (tanpa menjalankan sheet / layanan Apps Script).
const konteks = {};
vm.createContext(konteks);
vm.runInContext(SUMBER, konteks);
const { tokenPenyulang_, bentukNomorTiang_, kunciNomorTiang_, arahNomorTiang_, usulNomorBaru_, uraiNamaTiang_, pecahNomorBaru_, POLA_NOMOR_BARU_ } = konteks;

const padNomor = (n) => String(n).padStart(4, '0');

test('pola baru di Apps Script sama dengan berkas vektor (dan PHP)', () => {
  assert.strictEqual(POLA_NOMOR_BARU_.source, VEKTOR.pola);
});

test('tokenPenyulang_, bentukNomorTiang_, dan kunciNomorTiang_ cocok dengan vektor', () => {
  for (const v of VEKTOR.vektor.filter((x) => x.baru !== null)) {
    assert.strictEqual(tokenPenyulang_(v.namaPenyulang), v.token, `token ${v.namaPenyulang}`);
    assert.strictEqual(bentukNomorTiang_(v.token, v.nomor, v.induk, v.arah, v.sisip), v.baru, `bentuk ${v.baru}`);
    const dasar = v.induk === '' ? `${v.token}|${padNomor(v.nomor)}` : `${v.token}|${v.induk}|${v.arah}|${padNomor(v.nomor)}`;
    const kunci = v.sisip ? `${dasar}|${v.sisip}` : dasar;
    assert.strictEqual(kunciNomorTiang_(v.baru), kunci, `kunci ${v.baru}`);
  }
});

test('teks tolak tidak dikenali pola baru', () => {
  for (const t of VEKTOR.tolak) assert.strictEqual(pecahNomorBaru_(t), null, t);
});

test('arah mata angin cocok dengan vektor arah', () => {
  for (const a of VEKTOR.arah) {
    assert.strictEqual(arahNomorTiang_(a.induk[0], a.induk[1], a.tiang[0], a.tiang[1]), a.huruf, JSON.stringify(a));
  }
});

test('usul nomor sama dengan usulNomorBaru PHP', () => {
  assert.strictEqual(usulNomorBaru_([], [], 'BIKANG', '', ''), 'BIKANG.0001');
  assert.strictEqual(usulNomorBaru_(['BIKANG.0071', 'BIKANG.0500', 'TOBOALI.0900'], [], 'BIKANG', '', ''), 'BIKANG.0501');
  assert.strictEqual(usulNomorBaru_(['BIKANG.0071'], ['BIKANG.0071'], 'BIKANG', '', ''), 'BIKANG.0071A');
  assert.strictEqual(usulNomorBaru_(['BIKANG.0071', 'BIKANG.0071A'], ['BIKANG.0071A'], 'BIKANG', '', ''), 'BIKANG.0071B');
  assert.strictEqual(usulNomorBaru_(['BIKANG.0071-B.0020', 'BIKANG.0071-A.0500'], [], 'BIKANG', '0071', 'B'), 'BIKANG.0071-B.0021');
});

test('usul nomor: grup penuh (9999) ditolak, tidak dipotong', () => {
  assert.throws(() => usulNomorBaru_(['BIKANG.9999'], [], 'BIKANG', '', ''), /NOMOR_TIANG_PENUH/);
});

test('uraiNamaTiang_ mengenali pola baru (utama dan cabang), pola lama tetap terbaca', () => {
  assert.strictEqual(uraiNamaTiang_('TIANG TM BIKANG.0071').baru.utama, true);
  assert.strictEqual(uraiNamaTiang_('TIANG TM BIKANG.0071-B.0021').baru.utama, false);
  const lama = uraiNamaTiang_('TIANG TM PLS0001.C0215.B0071A');
  assert.ok(!lama.baru);
  assert.strictEqual(lama.kode, 'PLS');
  assert.strictEqual(lama.segmen.length, 3);
});
