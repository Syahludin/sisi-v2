/**
 * Pemeriksaan pemicu + pengaturan foto (11 Des 2026, permintaan Ketua): jalankan ADMIN_cekPemicuFoto dari editor Apps Script.
 * Hanya MEMBACA (nilai properti dibaca lewat propKonfig_, sama dengan cfg_): daftar pemicu terpasang, apakah properti penting terisi (nilainya TIDAK dicetak), dan ruang foto di Hostinger.
 * Hasil { pemicu, properti, ruang, peringatan } juga dikembalikan untuk tes.
 */
var CEK_PEMICU_WAJIB_ = [
  { fungsi: 'ADMIN_pemicuInspeksi', ket: 'inspeksi: tarik data + arsip foto baru ke Drive (tiap 10 menit)' },
  { fungsi: 'ADMIN_pemicuTiangJam', ket: 'tiang: tarik data + arsip foto tiang ke Drive (tiap jam)' },
  { fungsi: 'ADMIN_pemicuTiangMalam', ket: 'tiang: impor master malam (harian)' }
];
var CEK_PEMICU_OPSIONAL_ = [
  { fungsi: 'ADMIN_pemicuImporFotoInspeksi', ket: 'impor foto lama Drive -> Hostinger (mati sendiri bila selesai)' }
];
var CEK_PROPERTI_FOTO_ = ['INSPEKSI_API_URL', 'TIANG_API_URL', 'MYSQL_API_URL', 'MYSQL_API_SECRET', 'FOTO_TEMUAN_FOLDER_ID', 'TIANG_FOTO_FOLDER_ID', 'TIANG_FOTO_BATAS_MB'];

function cekPemicuFoto_(api) {
  api = api || {};
  var trigger = (api.triggers || function () { return ScriptApp.getProjectTriggers(); })();
  // nilai dibaca seperti cfg_(): properti tersendiri, lalu CFG_JSON (kunci alamat / folder bisa tersimpan di CFG_JSON)
  var props = (api.props || function () { return { getProperty: function (k) { return propKonfig_(k); } }; })();
  var terpasang = {};
  trigger.forEach(function (t) { var f = t.getHandlerFunction(); terpasang[f] = (terpasang[f] || 0) + 1; });
  var hasil = { pemicu: [], properti: [], ruang: null, peringatan: [] };
  CEK_PEMICU_WAJIB_.concat(CEK_PEMICU_OPSIONAL_).forEach(function (p) {
    var wajib = CEK_PEMICU_WAJIB_.indexOf(p) !== -1, n = terpasang[p.fungsi] || 0;
    hasil.pemicu.push({ fungsi: p.fungsi, ket: p.ket, terpasang: n, wajib: wajib });
    if (wajib && n === 0) hasil.peringatan.push('Pemicu belum terpasang: ' + p.fungsi);
    if (n > 1) hasil.peringatan.push('Pemicu ganda (' + n + '): ' + p.fungsi);
  });
  CEK_PROPERTI_FOTO_.forEach(function (k) {
    var isi = String(props.getProperty(k) || '').trim();
    if (isi === '' && k === 'FOTO_TEMUAN_FOLDER_ID') isi = String(props.getProperty('INSJAR_FOTO_FOLDER_ID') || '').trim();   // nama lama
    hasil.properti.push({ kunci: k, terisi: isi !== '' });
    if (isi === '' && k !== 'TIANG_FOTO_BATAS_MB') hasil.peringatan.push('Properti kosong: ' + k);
  });
  var batas = Number(props.getProperty('TIANG_FOTO_BATAS_MB')) || 12000;   // props = propKonfig_ (properti atau CFG_JSON)
  if (batas <= 12000) hasil.peringatan.push('TIANG_FOTO_BATAS_MB masih bawaan (' + batas + ' MB); ruang Hostinger lebih besar, isi sesuai kapasitas');
  try {
    var r = (api.ruang || cekRuangTiang_)();
    if (r) {
      hasil.ruang = { fotoMb: Math.round((r.foto_bytes || 0) / 1048576), melewati: !!r.melewati, cadanganTerlambat: !!r.cadanganTerlambat };
      if (r.melewati) hasil.peringatan.push('Ruang foto melewati ambang');
      if (r.cadanganTerlambat) hasil.peringatan.push('Cadangan harian tiang terlambat');
    }
  } catch (e) {
    hasil.peringatan.push('Ruang foto tidak terbaca: ' + ((e && (e.kode || e.message)) || e));
  }
  // salinan Sheet tiang (SiSi_Tiang) dipakai tarikan malam: gagal dibuka = pemicu malam melapor CONFIG_TIDAK_VALID
  try {
    (api.sheetTiang || function () { tabelTiangSisi_('db_Tiang'); })();
    hasil.sheetTiang = 'bisa dibuka';
  } catch (eS) {
    hasil.sheetTiang = 'GAGAL';
    hasil.peringatan.push('Sheet tiang (TIANG_SHEET_ID / db_Tiang): ' + ((eS && (eS.message || eS.kode)) || eS));
  }
  return hasil;
}

/** Editor: cetak ringkasan pemicu + pengaturan foto. */
function ADMIN_cekPemicuFoto() {
  pastikanPemilik_();
  var h = cekPemicuFoto_();
  console.log('=== Pemicu foto ===');
  h.pemicu.forEach(function (p) { console.log((p.terpasang ? 'ADA   ' : (p.wajib ? 'HILANG' : 'tidak ')) + ' ' + p.fungsi + ' x' + p.terpasang + ' - ' + p.ket); });
  console.log('=== Properti (nilai tidak dicetak) ===');
  h.properti.forEach(function (p) { console.log((p.terisi ? 'terisi ' : 'KOSONG ') + p.kunci); });
  console.log('Sheet tiang (SiSi_Tiang): ' + h.sheetTiang);
  if (h.ruang) console.log('Ruang foto Hostinger: ' + h.ruang.fotoMb + ' MB' + (h.ruang.melewati ? ' (MELEWATI AMBANG)' : ''));
  console.log(h.peringatan.length ? '=== PERINGATAN ===' : 'Tidak ada peringatan.');
  h.peringatan.forEach(function (x) { console.warn(x); });
  return h;
}
