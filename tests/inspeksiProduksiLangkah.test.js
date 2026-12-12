const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

/** Pembungkus langkah migrasi production (0715): hanya memanggil fungsi admin yang sudah ada, urutan sesuai runbook. */
const src = fs.readFileSync(path.join(__dirname, '..', 'backend', 'src', 'modules', '07_Inspeksi', '0715_Inspeksi_Produksi_Langkah.js'), 'utf8');
const badan = (nama) => {
  const i = src.indexOf('function ' + nama + '(');
  assert.ok(i >= 0, nama + ' harus ada');
  const j = src.indexOf('\n}', i);
  return src.slice(i, j + 2);
};

test('0715: delapan langkah + status, masing-masing memanggil fungsi admin yang benar', () => {
  assert.match(badan('ADMIN_insProduksi1IsiMasterTiang'), /ADMIN_isiMasterInspeksiTiang\(true\)/);
  assert.match(badan('ADMIN_insProduksi2ImporKeHostinger'), /ADMIN_imporInspeksiKeHostinger\(\{\}\)/);
  assert.match(badan('ADMIN_insProduksi3ImporUlangMaster'), /ADMIN_imporInspeksiKeHostinger\(\{ ulang: true \}\)/);
  assert.match(badan('ADMIN_insProduksi4Bandingkan'), /ADMIN_bandingkanInspeksi\(\)/);
  assert.match(badan('ADMIN_insProduksi5TarikPaksa'), /ADMIN_tarikInspeksi\(\{ paksa: true \}\)/);
  assert.match(badan('ADMIN_insProduksi6PasangPemicu'), /ADMIN_pasangPemicuInspeksi\(\)/);
  assert.match(badan('ADMIN_insProduksi7ArsipFoto'), /ADMIN_arsipFotoInspeksi\(\)/);
  assert.match(badan('ADMIN_insProduksi8HapusPemicu'), /ADMIN_hapusPemicuInspeksi\(\)/);
  assert.match(badan('ADMIN_insProduksiStatus'), /bandingkanInspeksi_\(\)/);
});

test('0715: setiap langkah memanggil pastikanPemilik_ dulu, dan arsip foto berhenti setelah maksimal 8 putaran', () => {
  ['ADMIN_insProduksiStatus', 'ADMIN_insProduksi1IsiMasterTiang', 'ADMIN_insProduksi2ImporKeHostinger', 'ADMIN_insProduksi3ImporUlangMaster', 'ADMIN_insProduksi4Bandingkan', 'ADMIN_insProduksi5TarikPaksa',
    'ADMIN_insProduksi6PasangPemicu', 'ADMIN_insProduksi7ArsipFoto', 'ADMIN_insProduksi8HapusPemicu'].forEach((n) => {
    assert.match(badan(n), /pastikanPemilik_\(\);/, n);
  });
  assert.match(badan('ADMIN_insProduksi7ArsipFoto'), /i < 8/);
  assert.match(badan('ADMIN_insProduksi7ArsipFoto'), /if \(h\.selesai\)/);
});

test('0715: cek UIW melaporkan jenis Jaringan aktif tanpa kode UIW, hanya membaca', () => {
  assert.match(badan('ADMIN_insProduksiCekUiw'), /pastikanPemilik_\(\)/);
  assert.match(badan('ADMIN_insProduksiCekUiw'), /teksIsi_\(r\.uiw_kode\) === ''/);
  assert.match(badan('ADMIN_insProduksiCekUiw'), /isiAktif_\(r\.aktif\)/);
  assert.doesNotMatch(badan('ADMIN_insProduksiCekUiw'), /terapkanIsiMasterTiang_|ubahBaris_|appendRow/);
});

test('0715: cek versi app membaca properti versi + link, hanya membaca', () => {
  assert.match(badan('ADMIN_insProduksiCekVersiApp'), /pastikanPemilik_\(\)/);
  for (const k of ['VERSI_APP_MINIMUM', 'WAJIB_VERSI_APP', 'LINK_UPDATE_APP', 'APK_FOLDER_ID', 'CATATAN_UPDATE_APP']) {
    assert.match(badan('ADMIN_insProduksiCekVersiApp'), new RegExp("'" + k + "'"), k);
  }
  assert.match(badan('ADMIN_insProduksiCekVersiApp'), /infoVersi_\(\)/);
  assert.doesNotMatch(badan('ADMIN_insProduksiCekVersiApp'), /setProperty|deleteProperty/);
});
