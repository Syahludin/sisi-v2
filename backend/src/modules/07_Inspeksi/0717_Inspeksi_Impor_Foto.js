/**
 * Impor foto lama inspeksi (temuan, foto tiang temuan, pekerjaan WO) dari Google Drive ke Hostinger (10 Des 2026).
 * Foto lama hanya ada di Drive (kolom *_file_id). Di sini tiap foto diunduh dari Drive lalu dikirim ke impor_inspeksi.php (jenis foto);
 * server menyimpannya di tiang_foto sebagai SUDAH diarsip (id Drive tetap di baris data), jadi arsipFotoInspeksi_ tidak mengunduhnya kembali.
 * Pola sama dengan imporFotoTiang_ (11_Aset/1109_Tiang_Hostinger.js): idempoten, berhenti sebelum batas waktu, dapat diulang.
 *
 * Urutan pakai (editor Apps Script): ADMIN_cekImporFotoInspeksi -> ADMIN_imporFotoInspeksi (ulangi sampai selesai)
 * atau ADMIN_pasangPemicuImporFotoInspeksi (tiap 10 menit, mati sendiri bila selesai).
 */

/** Pemilik foto (kunci INSPEKSI_FOTO di PHP) -> tabel, kunci baris, dan kolom id Drive per slot. Hanya foto yang lahir sebelum pindah ke Hostinger. */
var INSPEKSI_FOTO_IMPOR_ = [
  { pemilik: 'TEMUAN', tabel: 'ins_temuan', kunci: 'temuan_id', slot: { TEMUAN: 'foto_temuan_file_id', TIANG: 'foto_tiang_file_id' } },
  { pemilik: 'TL', tabel: 'ins_tindak_lanjut', kunci: 'tl_id', slot: { SEBELUM: 'foto_sebelum_file_id', PEKERJAAN: 'foto_pekerjaan_file_id', SESUDAH: 'foto_sesudah_file_id' } }
];
var INSPEKSI_IMPOR_FOTO_MS_ = 4 * 60 * 1000;
var INSPEKSI_FOTO_PEMICU_ = 'ADMIN_pemicuImporFotoInspeksi';
/** Rata-rata ukuran foto terukur di production (260-394 KB): hanya untuk perkiraan kasar di ADMIN_cekImporFotoInspeksi. */
var INSPEKSI_FOTO_RATA_KB_ = 330;
var INSPEKSI_WO_AKTIF_ = ['TERKIRIM', 'DIKERJAKAN'];

function tanggalUrutFoto_(v) {
  if (v instanceof Date) return isNaN(v.getTime()) ? '' : v.toISOString();
  return String(v === undefined || v === null ? '' : v);
}

/**
 * Daftar foto yang punya id Drive: [{ pemilik, id, slot, driveId, aktif, tanggal }], diurutkan WO aktif dulu (temuan berstatus_wo TERKIRIM /
 * DIKERJAKAN dan tindak lanjutnya), lalu tanggal terbaru ke lama. Data dibaca lewat bacaInspeksi_ (server, atau Sheet salinan bila server mati).
 */
function daftarFotoDriveInspeksi_() {
  var aktifTemuan = {}, hasil = [];
  var tabel = {};
  INSPEKSI_FOTO_IMPOR_.forEach(function (def) { tabel[def.pemilik] = bacaInspeksi_(def.tabel).baris; });
  tabel.TEMUAN.forEach(function (r) {
    if (INSPEKSI_WO_AKTIF_.indexOf(String(r.status_wo || '').trim().toUpperCase()) !== -1) aktifTemuan[String(r.temuan_id || '').trim()] = true;
  });
  INSPEKSI_FOTO_IMPOR_.forEach(function (def) {
    tabel[def.pemilik].forEach(function (r) {
      var id = String(r[def.kunci] || '').trim();
      if (!id) return;
      var aktif = def.pemilik === 'TEMUAN' ? !!aktifTemuan[id] : !!aktifTemuan[String(r.temuan_id || '').trim()];
      Object.keys(def.slot).forEach(function (slot) {
        var driveId = String(r[def.slot[slot]] || '').trim();
        if (driveId) hasil.push({ pemilik: def.pemilik, id: id, slot: slot, driveId: driveId, aktif: aktif, tanggal: tanggalUrutFoto_(r.tanggal) });
      });
    });
  });
  // sort stabil manual (indeks asli sebagai pemutus seri): mesin Apps Script lama tidak menjamin urutan seri
  var urut = hasil.map(function (x, i) { x.i = i; return x; });
  urut.sort(function (a, b) {
    if (a.aktif !== b.aktif) return a.aktif ? -1 : 1;
    if (a.tanggal !== b.tanggal) return a.tanggal > b.tanggal ? -1 : 1;
    return a.i - b.i;
  });
  return urut;
}

/** Foto yang sudah ada di Hostinger: { 'pemilik|id|slot': true }. */
function fotoSudahDiHostinger_(konf) {
  var ada = {};
  INSPEKSI_FOTO_IMPOR_.forEach(function (def) {
    kirimMysql_(konf, '/impor_inspeksi.php', { jenis: 'foto_ada', pemilik: def.pemilik }).ada.forEach(function (x) { ada[def.pemilik + '|' + x] = true; });
  });
  return ada;
}

/**
 * Pindahkan foto lama inspeksi dari Drive ke Hostinger satu per satu; yang sudah ada di Hostinger dilewati, jadi aman diulang.
 * Foto lebih besar dari FOTO_MAKS_BYTE_ dilewati dan dicatat di gagal (ukuran dicek dulu bila Drive memberi ukuran, tanpa mengunduh).
 * Berhenti sebelum INSPEKSI_IMPOR_FOTO_MS_ (±4 menit). Hasil { selesai, terkirim, dilewati, terlaluBesar, gagal: [alasan] }.
 */
function imporFotoInspeksi_() {
  var konf = konfigMysql_();
  if (!konf) throw new SisiError_('CONFIG_TIDAK_LENGKAP', 'MYSQL_API_URL');
  var mulai = Date.now(), hasil = { selesai: true, terkirim: 0, dilewati: 0, terlaluBesar: 0, gagal: [] };
  var ada = fotoSudahDiHostinger_(konf);
  var daftar = daftarFotoDriveInspeksi_();
  for (var i = 0; i < daftar.length; i++) {
    var f = daftar[i];
    if (ada[f.pemilik + '|' + f.id + '|' + f.slot]) { hasil.dilewati++; continue; }
    if (Date.now() - mulai > INSPEKSI_IMPOR_FOTO_MS_) { hasil.selesai = false; return hasil; }
    try {
      var berkas = DriveApp.getFileById(f.driveId);
      if (typeof berkas.getSize === 'function' && berkas.getSize() > FOTO_MAKS_BYTE_) throw new SisiError_('FOTO_TERLALU_BESAR', berkas.getSize());
      var bytes = berkas.getBlob().getBytes();
      if (bytes.length > FOTO_MAKS_BYTE_) throw new SisiError_('FOTO_TERLALU_BESAR', bytes.length);
      kirimMysql_(konf, '/impor_inspeksi.php', { jenis: 'foto', pemilik: f.pemilik, id: f.id, slot: f.slot,
        sha256: bytesKeHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes)), ukuranByte: bytes.length, data: Utilities.base64Encode(bytes) });
      hasil.terkirim++;
    } catch (e) {
      if (e && e.kode === 'FOTO_TERLALU_BESAR') hasil.terlaluBesar++;
      hasil.gagal.push(f.pemilik + ' ' + f.id + ' ' + f.slot + ': ' + ((e && (e.kode || e.message)) || e));
    }
  }
  return hasil;
}

/**
 * Hitung saja (tanpa mengirim dan tanpa membuka Drive): per pemilik/slot berapa foto ber-id Drive, berapa sudah ada di Hostinger, berapa kandidat,
 * dan perkiraan kasar MB (kandidat x rata-rata). Hasil { total, sudah, kandidat, perkiraanMb, perSlot: { 'TEMUAN/TIANG': {total, sudah, kandidat} } }.
 */
function cekImporFotoInspeksi_() {
  var konf = konfigMysql_();
  if (!konf) throw new SisiError_('CONFIG_TIDAK_LENGKAP', 'MYSQL_API_URL');
  var ada = fotoSudahDiHostinger_(konf);
  var hasil = { total: 0, sudah: 0, kandidat: 0, perkiraanMb: 0, perSlot: {} };
  daftarFotoDriveInspeksi_().forEach(function (f) {
    var k = f.pemilik + '/' + f.slot, h = hasil.perSlot[k] = hasil.perSlot[k] || { total: 0, sudah: 0, kandidat: 0 };
    h.total++; hasil.total++;
    if (ada[f.pemilik + '|' + f.id + '|' + f.slot]) { h.sudah++; hasil.sudah++; } else { h.kandidat++; hasil.kandidat++; }
  });
  hasil.perkiraanMb = Math.round(hasil.kandidat * INSPEKSI_FOTO_RATA_KB_ / 1024 * 10) / 10;
  return hasil;
}

/** Admin (Master Guswan): hitung kandidat impor foto inspeksi. Hanya membaca; hasil di log eksekusi. */
function ADMIN_cekImporFotoInspeksi() {
  pastikanPemilik_();
  var h = cekImporFotoInspeksi_();
  console.log('=== Cek impor foto inspeksi (Drive -> Hostinger) ===');
  Object.keys(h.perSlot).forEach(function (k) { var x = h.perSlot[k]; console.log(k + ': ' + x.total + ' foto Drive, ' + x.sudah + ' sudah di Hostinger, ' + x.kandidat + ' belum'); });
  console.log('Total ' + h.total + ' foto, ' + h.sudah + ' sudah ada, ' + h.kandidat + ' kandidat (perkiraan kasar ' + h.perkiraanMb + ' MB, rata-rata ' + INSPEKSI_FOTO_RATA_KB_ + ' KB).');
  return h;
}

/** Jalankan dari editor Apps Script (boleh berulang sampai "Selesai"): foto lama inspeksi Drive -> Hostinger. */
function ADMIN_imporFotoInspeksi() {
  pastikanPemilik_();
  var h = imporFotoInspeksi_();
  console.log('Foto inspeksi: ' + h.terkirim + ' dikirim, ' + h.dilewati + ' sudah ada, ' + h.gagal.length + ' gagal (' + h.terlaluBesar + ' terlalu besar). ' + (h.selesai ? 'Selesai.' : 'Belum selesai: jalankan lagi.'));
  h.gagal.slice(0, 20).forEach(function (x) { console.warn('GAGAL ' + x); });
  return h;
}

/** Penangan pemicu: impor satu putaran; bila selesai pemicu dihapus sendiri. Galat dicatat, pemicu berikutnya mencoba lagi. */
function ADMIN_pemicuImporFotoInspeksi() {
  pastikanPemilik_();
  try {
    var h = imporFotoInspeksi_();
    console.log('Pemicu impor foto inspeksi: ' + h.terkirim + ' dikirim, ' + h.dilewati + ' sudah ada, ' + h.gagal.length + ' gagal. ' + (h.selesai ? 'Selesai, pemicu dihapus.' : 'Lanjut putaran berikut.'));
    if (h.selesai) ADMIN_hapusPemicuImporFotoInspeksi();
  } catch (e) { console.error('pemicu impor foto inspeksi: ' + ((e && (e.kode || e.message)) || e)); }
}

/** Editor: pasang pemicu tiap 10 menit (pemicu lama diganti); mati sendiri begitu semua foto terkirim. */
function ADMIN_pasangPemicuImporFotoInspeksi() {
  pastikanPemilik_();
  ADMIN_hapusPemicuImporFotoInspeksi();
  ScriptApp.newTrigger(INSPEKSI_FOTO_PEMICU_).timeBased().everyMinutes(10).create();
  console.log('Pemicu impor foto inspeksi dipasang: ' + INSPEKSI_FOTO_PEMICU_ + ' (tiap 10 menit, berhenti sendiri bila selesai).');
}

/** Editor: hapus pemicu impor foto inspeksi. */
function ADMIN_hapusPemicuImporFotoInspeksi() {
  pastikanPemilik_();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === INSPEKSI_FOTO_PEMICU_) ScriptApp.deleteTrigger(t);
  });
}
