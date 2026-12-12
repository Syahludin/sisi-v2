/**
 * Inspeksi gardu / jaringan, Hartek, Temuan, dan WO di Hostinger (MySQL), sisi Apps Script
 * (rancangan dan rencana: berkas 2026-11-25 inspeksi-hartek-hostinger di docs/superpowers):
 * ukur skala, impor awal (Sheet -> MySQL), tarikan 10 menit (MySQL -> Sheet + foto baru -> Drive), pembaca terpusat, jembatan WO.
 * Pola sama dengan 11_Aset/1109_Tiang_Hostinger.js (konfigMysql_, kirimMysql_).
 */

/** Tabel yang pindah: nama MySQL, properti ID spreadsheet, nama tab. Urutan = urutan impor (induk dulu). C4A (c4a_laporan, uiw_antrean) TIDAK ikut. */
var INSPEKSI_TABEL_ = [
  { tabel: 'ins_hartek_header', sid: 'HARTEK_SHEET_ID', sheet: 'db_Hartek_Header' },
  { tabel: 'ins_hartek_penyulanggardu', sid: 'HARTEK_SHEET_ID', sheet: 'db_Hartek_PenyulangGardu' },
  { tabel: 'ins_hartek_pekerjaan', sid: 'HARTEK_SHEET_ID', sheet: 'db_Hartek_Pekerjaan' },
  { tabel: 'ins_hartek_material', sid: 'HARTEK_SHEET_ID', sheet: 'db_Hartek_Material' },
  { tabel: 'ins_hartek_grounding', sid: 'HARTEK_SHEET_ID', sheet: 'db_Hartek_Grounding' },
  { tabel: 'ins_hartek_pemerataanbeban', sid: 'HARTEK_SHEET_ID', sheet: 'db_Hartek_PemerataanBeban' },
  { tabel: 'ins_jar_header', sid: 'INSJAR_SHEET_ID', sheet: 'insjar_header' },
  { tabel: 'ins_jar_realisasi', sid: 'INSJAR_SHEET_ID', sheet: 'insjar_realisasi' },
  // 3 Des 2026 (spec realisasi-tiang): inspeksi per tiang. Tiang (induk) dulu, lalu item dan suhu.
  { tabel: 'ins_tiang', sid: 'INSJAR_SHEET_ID', sheet: 'insjar_tiang' },
  { tabel: 'ins_tiang_item', sid: 'INSJAR_SHEET_ID', sheet: 'insjar_tiang_item' },
  { tabel: 'ins_tiang_suhu', sid: 'INSJAR_SHEET_ID', sheet: 'insjar_tiang_suhu' },
  { tabel: 'ins_du_header', sid: 'INSDU_SHEET_ID', sheet: 'db_insdu_header' },
  { tabel: 'ins_du_realisasi', sid: 'INSDU_SHEET_ID', sheet: 'db_insdu_realisasi' },
  { tabel: 'ins_du_pengukuran', sid: 'INSDU_SHEET_ID', sheet: 'db_insdu_pengukuran' },
  { tabel: 'ins_temuan', sid: 'TEMUAN_SHEET_ID', sheet: 'db_temuan_inspeksi' },
  { tabel: 'ins_tindak_lanjut', sid: 'TEMUAN_SHEET_ID', sheet: 'db_temuan_tindak_lanjut' },
  { tabel: 'ins_wo_riwayat', sid: 'TEMUAN_SHEET_ID', sheet: 'db_wo_riwayat' },
  { tabel: 'ins_wo_ganda', sid: 'TEMUAN_SHEET_ID', sheet: 'db_wo_ganda' }
];

/** Baris tab, atau null bila tab belum ada (modul belum disiapkan). */
function barisTabInspeksi_(def) {
  try {
    return tabel_(def.sid, def.sheet).rows;
  } catch (e) {
    if (e && e.kode === 'SHEET_TIDAK_ADA') return null;
    throw e;
  }
}

/**
 * Task 0: jumlah baris tiap tab dan jumlah foto (sel `*_file_id` terisi) per tabel. Hanya membaca.
 * Hasil { tabel: {nama: {baris}}, foto: {nama: n} (hanya yang > 0), totalFoto }.
 */
function ukurSkalaInspeksi_() {
  var hasil = { tabel: {}, foto: {}, totalFoto: 0 };
  INSPEKSI_TABEL_.forEach(function (def) {
    var rows = barisTabInspeksi_(def);
    hasil.tabel[def.tabel] = { baris: rows ? rows.length : null };
    if (!rows) return;
    var n = 0;
    rows.forEach(function (r) {
      Object.keys(r).forEach(function (k) {
        if (/_file_id$/.test(k) && String(r[k] || '').trim() !== '') n++;
      });
    });
    if (n) { hasil.foto[def.tabel] = n; hasil.totalFoto += n; }
  });
  return hasil;
}

/** Admin (Master Guswan): ukur skala data sebelum mengatur batas impor / tarikan. Hanya membaca; hasil di log eksekusi. */
function ADMIN_ukurSkalaInspeksi() {
  pastikanPemilik_();
  var h = ukurSkalaInspeksi_();
  console.log('=== Skala data inspeksi ===');
  Object.keys(h.tabel).forEach(function (t) { console.log(t + ': ' + (h.tabel[t].baris === null ? '(tab belum ada)' : h.tabel[t].baris + ' baris')); });
  Object.keys(h.foto).forEach(function (t) { console.log('foto ' + t + ': ' + h.foto[t]); });
  console.log('total foto: ' + h.totalFoto);
  return h;
}

/* ===== Task 2: impor awal, Sheet -> MySQL Hostinger (impor_inspeksi.php) ===== */

var INSPEKSI_IMPOR_KEMAJUAN_ = 'INSPEKSI_IMPOR_KEMAJUAN';
var INSPEKSI_IMPOR_POTONG_ = 300;
var INSPEKSI_IMPOR_MS_ = 4 * 60 * 1000;

/** Master yang disalin ke ins_salinan_master (dipakai validasi PHP). db_Users / db_Akses TIDAK disalin: tiket membawa peran dan menu. */
var INSPEKSI_MASTER_ = [
  { tab: 'db_Tim', sid: 'MASTER_SHEET_ID', kunci: 'tim_id' },
  { tab: 'db_Gardu', sid: 'GARDU_SHEET_ID', kunci: 'gardu_id' },
  { tab: 'db_Jaringan', sid: 'MASTER_SHEET_ID', kunci: 'section_id' },
  { tab: 'db_Jenis_Pekerjaan', sid: 'MASTER_SHEET_ID', kunci: 'jenis_id' },
  { tab: 'db_Jenis_Temuan', sid: 'MASTER_SHEET_ID', kunci: 'jenis_temuan_id' },
  { tab: 'db_Material', sid: 'MASTER_SHEET_ID', kunci: 'material_id' },
  // master tanpa kolom id tunggal: kunci _k dibuat di sini (gabung = semua kolom disambung '|', pilih = kolom pertama yang terisi)
  { tab: 'db_Material_Tim', sid: 'MASTER_SHEET_ID', kunci: '_k', gabung: ['tim_id', 'material_id'] },
  { tab: 'db_Kepemilikan_Material', sid: 'MASTER_SHEET_ID', kunci: '_k', pilih: ['kepemilikan_id', 'kepemilikan', 'nama_kepemilikan', 'nama'] },
  { tab: 'db_jenis_peralatan', sid: 'MASTER_SHEET_ID', kunci: '_k', pilih: ['peralatan_id', 'jenis_peralatan', 'nama_peralatan', 'nama'] },
  // 3 Des 2026: master Papan Periksa tiang (Tier 1), batas suhu (Tier 2), jenis sambungan (Tier 2)
  { tab: 'db_Checklist_Tiang', sid: 'MASTER_SHEET_ID', kunci: 'checklist_id' },
  { tab: 'db_Batas_Suhu', sid: 'MASTER_SHEET_ID', kunci: 'batas_id' },
  { tab: 'db_Jenis_Sambungan', sid: 'MASTER_SHEET_ID', kunci: 'jenis_sambungan_id' }
];

/** Tambah kunci _k pada baris master yang tidak punya kolom id tunggal. */
function kunciMasterInspeksi_(m, o) {
  if (m.gabung) o._k = m.gabung.map(function (k) { return String(o[k] === undefined || o[k] === null ? '' : o[k]).trim(); }).join('|');
  else if (m.pilih) {
    o._k = '';
    for (var i = 0; i < m.pilih.length && !o._k; i++) o._k = String(o[m.pilih[i]] === undefined || o[m.pilih[i]] === null ? '' : o[m.pilih[i]]).trim();
  }
  return o;
}

/** Baris sheet (objek berkunci header) -> objek polos untuk JSON: tanggal jadi ISO, kunci internal (_baris, ...) dibuang. */
function barisImporInspeksi_(r, masalah) {
  var o = {};
  Object.keys(r).forEach(function (k) {
    if (k.charAt(0) === '_') return;
    var v = r[k];
    if (v instanceof Date && isNaN(v.getTime())) {   // sel Sheets berisi "Invalid Date": dikosongkan + dilaporkan, impor tidak berhenti
      o[k] = '';
      if (masalah) masalah.push({ kolom: k, baris: r._baris });
      return;
    }
    o[k] = v instanceof Date ? v.toISOString() : (v === undefined ? '' : v);
  });
  return o;
}

/**
 * Kirim isi sheet ke Hostinger, potongan 300 baris: master dulu (salinan), lalu tabel induk -> anak (urutan INSPEKSI_TABEL_).
 * Kemajuan disimpan di Script Property sehingga bisa dilanjutkan bila waktu habis (±4 menit per proses). opsi: { tabel: 'ins_temuan'
 * (satu tabel saja, selalu dari awal), ulang: true (mulai dari awal) }. Hasil { selesai, tabel: {nama: {terkirim, ditulis, ditolak, total}},
 * ditolak: [contoh], berhenti? }.
 */
function imporInspeksiKeHostinger_(opsi) {
  opsi = opsi || {};
  var konf = konfigMysql_();
  if (!konf) throw new SisiError_('CONFIG_TIDAK_LENGKAP', 'MYSQL_API_URL');
  var props = PropertiesService.getScriptProperties();
  var tunggal = !!opsi.tabel, kemajuan = {};
  if (!opsi.ulang && !tunggal) { try { kemajuan = JSON.parse(props.getProperty(INSPEKSI_IMPOR_KEMAJUAN_) || '{}'); } catch (e) { kemajuan = {}; } }
  var mulai = Date.now(), hasil = { selesai: true, tabel: {}, ditolak: [], peringatan: [] };
  var kerja = [];
  if (!tunggal) {
    var c = cfg_();   // pengaturan ULP untuk kode berantai Hartek / Inspeksi (HAR-<KODE_ULP>...) dan nama ULP di baris
    kerja.push({ nama: 'master:_pengaturan', kunci: 'kunci', baris: [{ kunci: 'ulp', KODE_ULP: String(c.KODE_ULP || ''), ULP_NAMA: String(c.ULP_NAMA || '') }] });
    INSPEKSI_MASTER_.forEach(function (m) { kerja.push({ nama: 'master:' + m.tab, def: { sid: m.sid, sheet: m.tab }, kunci: m.kunci, master: m }); });
  }
  INSPEKSI_TABEL_.forEach(function (d) { if (!tunggal || opsi.tabel === d.tabel) kerja.push({ nama: d.tabel, def: d }); });
  for (var t = 0; t < kerja.length; t++) {
    var w = kerja[t], rows = w.baris || barisTabInspeksi_(w.def);
    var h = hasil.tabel[w.nama] = { terkirim: 0, ditulis: 0, ditolak: 0, total: rows ? rows.length : 0 };
    if (!rows) continue;
    for (var i = kemajuan[w.nama] || 0; i < rows.length; i += INSPEKSI_IMPOR_POTONG_) {
      if (Date.now() - mulai > INSPEKSI_IMPOR_MS_) {
        hasil.selesai = false; hasil.berhenti = w.nama;
        if (!tunggal) props.setProperty(INSPEKSI_IMPOR_KEMAJUAN_, JSON.stringify(kemajuan));
        return hasil;
      }
      var potong = rows.slice(i, i + INSPEKSI_IMPOR_POTONG_).map(function (x) {
        var masalah = [], o = barisImporInspeksi_(x, masalah);
        masalah.forEach(function (m) { if (hasil.peringatan.length < 20) hasil.peringatan.push(w.nama + ' baris ' + m.baris + ' kolom ' + m.kolom + ': tanggal tidak valid, dikosongkan'); });
        return o;
      });
      if (w.master) potong = potong.map(function (o) { return kunciMasterInspeksi_(w.master, o); });
      var isi = { tabel: w.nama, baris: potong, urutAwal: i + 1 };
      if (w.kunci) isi.kunci = w.kunci;
      var r = kirimMysql_(konf, '/impor_inspeksi.php', isi);
      h.terkirim += potong.length;
      h.ditulis += r.ditulis;
      (r.ditolak || []).forEach(function (x) {
        h.ditolak++;
        if (hasil.ditolak.length < 20) hasil.ditolak.push(w.nama + ' baris ' + (i + x.baris) + ': ' + x.alasan);
      });
      kemajuan[w.nama] = i + potong.length;
    }
  }
  if (!tunggal) props.deleteProperty(INSPEKSI_IMPOR_KEMAJUAN_);
  return hasil;
}

/** Admin (Master Guswan): impor awal / ulang Sheet -> Hostinger. opsi { tabel, ulang }. Hasil di log eksekusi; dapat diulang sampai selesai. */
function ADMIN_imporInspeksiKeHostinger(opsi) {
  pastikanPemilik_();
  var h = imporInspeksiKeHostinger_(opsi);
  console.log('=== Impor inspeksi ke Hostinger ' + (h.selesai ? '(SELESAI)' : '(BERHENTI di ' + h.berhenti + ', jalankan lagi)') + ' ===');
  Object.keys(h.tabel).forEach(function (t) { var x = h.tabel[t]; console.log(t + ': ' + x.ditulis + ' ditulis / ' + x.total + ' baris, ditolak ' + x.ditolak); });
  h.ditolak.forEach(function (d) { console.log('DITOLAK ' + d); });
  h.peringatan.forEach(function (d) { console.log('PERINGATAN ' + d); });
  return h;
}

/** Jumlah baris sheet vs MySQL per tabel: { sama, tabel: {nama: {sheet, mysql, selisih}} }. Tab belum ada = sheet 0. */
function bandingkanInspeksi_() {
  var konf = konfigMysql_();
  if (!konf) throw new SisiError_('CONFIG_TIDAK_LENGKAP', 'MYSQL_API_URL');
  var mysql = kirimMysql_(konf, '/ekspor_inspeksi.php', { jenis: 'hitung' }).tabel || {};
  var hasil = { sama: true, tabel: {} };
  INSPEKSI_TABEL_.forEach(function (def) {
    var rows = barisTabInspeksi_(def), s = rows ? rows.length : 0, m = Number(mysql[def.tabel] || 0);
    hasil.tabel[def.tabel] = { sheet: s, mysql: m, selisih: s - m };
    if (s !== m) hasil.sama = false;
  });
  return hasil;
}

function ADMIN_bandingkanInspeksi() {
  pastikanPemilik_();
  var h = bandingkanInspeksi_();
  console.log('=== Banding Sheet vs Hostinger: ' + (h.sama ? 'SAMA' : 'ADA SELISIH') + ' ===');
  Object.keys(h.tabel).forEach(function (t) { var x = h.tabel[t]; console.log(t + ': sheet ' + x.sheet + ', mysql ' + x.mysql + (x.selisih ? '  <-- selisih ' + x.selisih : '')); });
  return h;
}

/* ===== Task 3: tarikan 10 menit (MySQL -> Sheet salinan) dan arsip foto baru ke Drive ===== */

var INSPEKSI_TARIK_VERSI_ = 'INSPEKSI_TARIK_VERSI';
var INSPEKSI_TARIK_TERAKHIR_ = 'INSPEKSI_TARIK_TERAKHIR';
var INSPEKSI_TARIK_BATAS_ = 500;
var INSPEKSI_TARIK_MS_ = 5.5 * 60 * 1000;
var INSPEKSI_ARSIP_MS_ = 4 * 60 * 1000;
var INSPEKSI_ARSIP_BATCH_ = 20;
var INSPEKSI_ARSIP_FOLDER_ = 'Arsip Hostinger';
// 3 Des 2026: SUHU = foto termal Inspeksi Tier 2 (ins_tiang_suhu.foto_thermal_*)
var INSPEKSI_ARSIP_JENIS_ = { TEMUAN: 'Temuan', TL: 'Tindak Lanjut', HGROUND: 'Hartek Grounding', HPEMERATA: 'Hartek Pemerataan', SUHU: 'Thermal Tiang' };
var INSPEKSI_CATATAN_SALINAN_ = 'SALINAN dari server Hostinger (diisi otomatis tiap 10 menit). Jangan diedit di sini: perubahan tidak masuk ke server dan akan tertimpa. Koreksi lewat web (Koreksi Data).';

/**
 * Tarik isi MySQL ke tab Sheet salinan: hanya tabel yang versinya (jumlah baris + waktu ubah terbesar) berubah sejak tarikan terakhir,
 * ditulis PENUH (menimpa baris data; header tidak disentuh). Tab yang di server kosong sedangkan di Sheet berisi DILEWATI (cegah hapus tak
 * sengaja) kecuali opsi.paksa. Berhenti sebelum batas waktu Apps Script; tabel sisa ditarik putaran berikutnya (versi tersimpan per tabel
 * yang selesai). Foto baru diarsip ke Drive lebih dulu. Hasil { waktu, selesai, berhenti?, tabel: {nama: {baris, dilewati?}}, arsip }.
 */
function tarikInspeksi_(opsi) {
  opsi = opsi || {};
  var konf = konfigMysql_();
  if (!konf) throw new SisiError_('CONFIG_TIDAK_LENGKAP', 'MYSQL_API_URL');
  var mulai = Date.now(), props = PropertiesService.getScriptProperties();
  var hasil = { waktu: sekarangIso_(), selesai: true, tabel: {} };
  try { hasil.arsip = arsipFotoInspeksi_(); } catch (eA) { hasil.arsip = { galat: (eA && (eA.kode || eA.message)) || String(eA) }; }
  var versiServer = kirimMysql_(konf, '/ekspor_inspeksi.php', { jenis: 'hitung' }).versi || {};
  var tersimpan = {};
  try { tersimpan = JSON.parse(props.getProperty(INSPEKSI_TARIK_VERSI_) || '{}'); } catch (e) { tersimpan = {}; }
  for (var t = 0; t < INSPEKSI_TABEL_.length; t++) {
    var def = INSPEKSI_TABEL_[t], tab;
    try { tab = tabel_(def.sid, def.sheet); } catch (eT) {
      if (eT && eT.kode === 'SHEET_TIDAK_ADA') { hasil.tabel[def.tabel] = { baris: 0, dilewati: 'tab belum ada di Sheet' }; continue; }
      throw eT;
    }
    if (!opsi.paksa && tersimpan[def.tabel] === versiServer[def.tabel]) { hasil.tabel[def.tabel] = { baris: 0, dilewati: 'tidak berubah' }; continue; }
    if (Date.now() - mulai > INSPEKSI_TARIK_MS_) { hasil.selesai = false; hasil.berhenti = def.tabel; break; }
    var baris = [], kursor = null, habis = false;
    while (!habis) {
      var h = kirimMysql_(konf, '/ekspor_inspeksi.php', { jenis: 'tabel', tabel: def.tabel, kursor: kursor, batas: INSPEKSI_TARIK_BATAS_ });
      baris = baris.concat(h.baris);
      kursor = h.kursor;
      habis = !kursor;
    }
    var sh = tab.sheet, kolom = tab.header.length, terakhir = sh.getLastRow();
    if (!baris.length && terakhir > 1 && !opsi.paksa) { hasil.tabel[def.tabel] = { baris: 0, dilewati: 'server kosong, Sheet berisi ' + (terakhir - 1) + ' baris' }; continue; }
    if (baris.length) {
      sh.getRange(2, 1, baris.length, kolom).setValues(baris.map(function (r) {
        return tab.header.map(function (k) {
          var v = Object.prototype.hasOwnProperty.call(r, k) ? r[k] : '';
          return typeof v === 'string' && v !== '' ? nilaiTeksSheet_(v) : v;
        });
      }));
    }
    if (terakhir - 1 > baris.length) {   // baris lama yang sudah tidak ada di server dikosongkan
      var sisa = terakhir - 1 - baris.length;
      sh.getRange(baris.length + 2, 1, sisa, kolom).setValues(Array.apply(null, Array(sisa)).map(function () { return Array.apply(null, Array(kolom)).map(function () { return ''; }); }));
    }
    try { sh.getRange(1, 1).setNote(INSPEKSI_CATATAN_SALINAN_); } catch (eN) { /* catatan hanya penanda */ }
    hasil.tabel[def.tabel] = { baris: baris.length };
    tersimpan[def.tabel] = versiServer[def.tabel];
    props.setProperty(INSPEKSI_TARIK_VERSI_, JSON.stringify(tersimpan));
  }
  props.setProperty(INSPEKSI_TARIK_TERAKHIR_, JSON.stringify({ waktu: hasil.waktu, selesai: hasil.selesai }));
  return hasil;
}

/**
 * Foto baru (belum diarsip) diunduh dari Hostinger lalu disimpan ke Drive: FOTO_TEMUAN_FOLDER_ID / Arsip Hostinger / <jenis> / <bulan> /
 * <kode>_<SLOT>.jpg, lalu ditandai di server dengan id berkas Drive. Idempoten (penanda berkas memuat sidik); foto yang gagal dilewati agar tidak
 * menghalangi yang lain. Hasil { selesai, diarsip, gagal: [alasan] }.
 */
function arsipFotoInspeksi_() {
  var konf = konfigMysql_();
  if (!konf) throw new SisiError_('CONFIG_TIDAK_LENGKAP', 'MYSQL_API_URL');
  var folderId = cfg_().FOTO_TEMUAN_FOLDER_ID;
  if (!folderId) throw new SisiError_('CONFIG_TIDAK_LENGKAP', 'FOTO_TEMUAN_FOLDER_ID');
  var mulai = Date.now(), hasil = { selesai: true, diarsip: 0, gagal: [] }, bulan = sekarangIso_().slice(0, 7);
  for (;;) {
    var daftar = kirimMysql_(konf, '/ekspor_inspeksi.php', { jenis: 'foto_belum_diarsip', batas: INSPEKSI_ARSIP_BATCH_, lewati: hasil.gagal.length }).foto;
    if (!daftar.length) break;
    for (var i = 0; i < daftar.length; i++) {
      var f = daftar[i];
      if (Date.now() - mulai > INSPEKSI_ARSIP_MS_) { hasil.selesai = false; return hasil; }
      try {
        var u = kirimMysql_(konf, '/ekspor_inspeksi.php', { jenis: 'foto_unduh', pemilik: f.pemilik, id: f.id, slot: f.slot });
        var bytes = Utilities.base64Decode(u.data);
        if (bytes.length !== u.bytes) throw new SisiError_('FOTO_RUSAK', 'ukuran');
        if (typeof Utilities.computeDigest === 'function' && f.sha256) {
          var hex = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes).map(function (b) { return ('0' + ((b < 0 ? b + 256 : b)).toString(16)).slice(-2); }).join('');
          if (hex !== f.sha256) throw new SisiError_('FOTO_RUSAK', 'sidik');
        }
        var r = simpanFotoLapangan_(folderId, [INSPEKSI_ARSIP_FOLDER_, INSPEKSI_ARSIP_JENIS_[f.pemilik] || f.pemilik, bulan],
          f.pemilik + '|' + f.id + '|' + f.slot + '|' + f.sha256, (f.kode || f.id) + '_' + f.slot + '.jpg', bytes);
        kirimMysql_(konf, '/ekspor_inspeksi.php', { jenis: 'foto_tandai', pemilik: f.pemilik, id: f.id, slot: f.slot, drive_file_id: r.fileId });
        hasil.diarsip++;
      } catch (e) {
        hasil.gagal.push(f.pemilik + ' ' + f.id + ' ' + f.slot + ': ' + ((e && (e.kode || e.message)) || e));
      }
    }
  }
  return hasil;
}

/** Admin (Master Guswan): tarik data Inspeksi dari Hostinger ke Sheet salinan sekarang (opsi { paksa: true } = semua tabel walau tidak berubah). */
function ADMIN_tarikInspeksi(opsi) {
  pastikanPemilik_();
  var h = tarikInspeksi_(opsi);
  console.log('=== Tarik inspeksi ' + (h.selesai ? '(SELESAI)' : '(BERHENTI di ' + h.berhenti + ', ulangi)') + ' ===');
  Object.keys(h.tabel).forEach(function (k) { console.log(k + ': ' + h.tabel[k].baris + ' baris' + (h.tabel[k].dilewati ? ' (' + h.tabel[k].dilewati + ')' : '')); });
  return h;
}

/** Admin: arsipkan foto baru ke Drive sekarang. */
function ADMIN_arsipFotoInspeksi() {
  pastikanPemilik_();
  var h = arsipFotoInspeksi_();
  console.log('Arsip foto inspeksi: ' + h.diarsip + ' diarsip, ' + h.gagal.length + ' gagal' + (h.selesai ? '' : ' (BERHENTI, ulangi)'));
  h.gagal.slice(0, 10).forEach(function (g) { console.log('GAGAL ' + g); });
  return h;
}

/* ===== pembekuan tulis, jalur mundur, hook master (Task 12) ===== */

/** Menu endpoint -> modul yang pindah ke Hostinger (peralihan bertahap: hartek, insjar + temuan, insdu, wo). */
var INSPEKSI_MODUL_MENU_ = {
  OPS_HARTEK_INPUT: 'hartek', OPS_INSJAR_INPUT: 'insjar', OPS_INPUT_TEMUAN: 'insjar', OPS_INSDU_INPUT: 'insdu',
  OPS_WO_TIM: 'wo', OPS_PENERUSAN_WO: 'wo', OPS_PINDAH_TIM_TO: 'wo', OPS_WO_GANDA: 'wo'
};

/**
 * Dipanggil proses_ sesudah guard: endpoint TULIS modul inspeksi yang sudah pindah (Script Property INSPEKSI_TULIS_BEKU = daftar modul
 * "hartek,insjar,insdu,wo") ditolak PINDAH_HOSTINGER; endpoint baca dan modul lain tidak. INSPEKSI_API_URL kosong = jalur lama / jalur
 * mundur: tidak ada pembekuan. Modul dibaca dari menu endpoint (INSPEKSI_MODUL_MENU_), jadi endpoint baru otomatis ikut.
 */
function cekBekuInspeksi_(ep, nama, data) {
  if (!ep || !ep.tulis) return;
  var modul = INSPEKSI_MODUL_MENU_[ep.menu];
  if (!modul) return;
  if (INSPEKSI_C4A_APPS_SCRIPT_.indexOf(nama) !== -1 || (nama === 'simpanTemuanInspeksi' && data && data.c4aId)) return;   // Laporan C4A tetap di Apps Script
  if (!propApi_('INSPEKSI_API_URL')) return;
  var beku = propApi_('INSPEKSI_TULIS_BEKU').toLowerCase().split(',').map(function (x) { return x.trim(); });
  if (beku.indexOf(modul) !== -1) throw new SisiError_('PINDAH_HOSTINGER', modul);
}

/**
 * Aksi Laporan C4A yang tetap dijalankan Apps Script walau modul insjar beku: laporan C4A ada di Sheet. Temuannya ditulis ke MySQL lewat
 * internal_inspeksi.php (simpanTemuanC4A_ / ubahTemuanInspeksi_). Foto temuan C4A lewat PHP (uploadFotoTemuanInspeksi) seperti temuan admin lain.
 */
var INSPEKSI_C4A_APPS_SCRIPT_ = ['buatLaporanC4A', 'tutupLaporanC4A', 'ubahTemuanInspeksi'];

/**
 * POST internal_inspeksi.php dari Apps Script. Galat domain PHP (400 / 403 / 404 / 409 / 422 dengan kode, mis. UNIQUEID_BENTROK, BUKAN_MILIK_ANDA,
 * KONFLIK_REVISION) diteruskan dengan kodenya ke HP; galat sistem (tanda, jaringan, 5xx) tetap MYSQL_GAGAL supaya HP mencoba lagi.
 */
function kirimInternalInspeksi_(konf, isi) {
  try { return kirimMysql_(konf, '/internal_inspeksi.php', isi); } catch (e) {
    var m = e && e.kode === 'MYSQL_GAGAL' ? /^(400|403|404|409|422) ([A-Z][A-Z_]+)$/.exec(String(e.detail || '')) : null;
    if (m && m[2].indexOf('TANDA_') !== 0) throw new SisiError_(m[2], 'internal_inspeksi');
    throw e;
  }
}

/** Nama tab master inspeksi (db_Tim, db_Gardu, ...)? */
function masterInspeksiDef_(namaTab) {
  return INSPEKSI_MASTER_.filter(function (m) { return m.tab === namaTab; })[0] || null;
}

var INSPEKSI_MASTER_SIDIK_ = 'INSPEKSI_MASTER_SIDIK';

/** Kirim satu tab master ke ins_salinan_master (potongan 300); hasil sidik isinya. Galat dilempar pemanggil. */
function kirimMasterInspeksi_(konf, m) {
  var rows = tabel_(m.sid, m.tab).rows.map(function (x) { return barisImporInspeksi_(x); }).map(function (o) { return kunciMasterInspeksi_(m, o); });
  for (var i = 0; i < rows.length; i += INSPEKSI_IMPOR_POTONG_) {
    var isi = { tabel: 'master:' + m.tab, baris: rows.slice(i, i + INSPEKSI_IMPOR_POTONG_), urutAwal: i + 1, kunci: m.kunci };
    kirimMysql_(konf, '/impor_inspeksi.php', isi);
  }
  return rows.length ? bytesKeHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(rows), Utilities.Charset.UTF_8)) : '';
}

/**
 * Dipanggil sesudah tab master (tim, gardu, jaringan, jenis pekerjaan / temuan, material, ...) ditulis: salinan di Hostinger diperbarui seketika.
 * Tidak pernah melempar: gagal = pemicu 10 menit (dorongSemuaMasterInspeksi_) menyusul. API belum diatur / bukan master = tidak melakukan apa pun.
 */
function dorongMasterInspeksi_(tab) {
  var m = masterInspeksiDef_(tab);
  if (!m) return;
  try {
    var konf = inspeksiBacaKonf_();
    if (!konf) return;
    var sidik = kirimMasterInspeksi_(konf, m), p = PropertiesService.getScriptProperties(), s = {};
    try { s = JSON.parse(p.getProperty(INSPEKSI_MASTER_SIDIK_) || '{}'); } catch (e) { s = {}; }
    if (sidik) { s[tab] = sidik; p.setProperty(INSPEKSI_MASTER_SIDIK_, JSON.stringify(s)); }
  } catch (e) { try { console.warn('dorong master inspeksi ' + tab + ': ' + ((e && (e.kode || e.message)) || e)); } catch (x) { /* abaikan */ } }
}

/** Semua master yang isinya berubah sejak dorongan terakhir (pemicu 10 menit; menutup tulis yang tidak lewat helper tulis). */
function dorongSemuaMasterInspeksi_() {
  var konf = inspeksiBacaKonf_();
  if (!konf) return { dikirim: [] };
  var p = PropertiesService.getScriptProperties(), s = {}, dikirim = [];
  try { s = JSON.parse(p.getProperty(INSPEKSI_MASTER_SIDIK_) || '{}'); } catch (e) { s = {}; }
  INSPEKSI_MASTER_.forEach(function (m) {
    try {
      var rows = tabel_(m.sid, m.tab).rows.map(function (x) { return barisImporInspeksi_(x); }).map(function (o) { return kunciMasterInspeksi_(m, o); });
      if (!rows.length) return;
      var sidik = bytesKeHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(rows), Utilities.Charset.UTF_8));
      if (s[m.tab] === sidik) return;
      s[m.tab] = kirimMasterInspeksi_(konf, m);
      dikirim.push(m.tab);
    } catch (e) { try { console.warn('dorong master inspeksi ' + m.tab + ': ' + ((e && (e.kode || e.message)) || e)); } catch (x) { /* abaikan */ } }
  });
  p.setProperty(INSPEKSI_MASTER_SIDIK_, JSON.stringify(s));
  return { dikirim: dikirim };
}

/**
 * Admin: persiapan mundur ke jalur Apps Script. Tarik PENUH (paksa) dari Hostinger ke Sheet salinan; ulangi sampai siap = true. Sesudahnya
 * kosongkan INSPEKSI_API_URL dan INSPEKSI_TULIS_BEKU di Script Properties secara manual (fungsi ini tidak mengubah property).
 */
function ADMIN_mundurInspeksi() {
  pastikanPemilik_();
  var h = tarikInspeksi_({ paksa: true });
  console.log(h.selesai ? 'SIAP MUNDUR: Sheet salinan sudah sama dengan Hostinger. Kosongkan INSPEKSI_API_URL dan INSPEKSI_TULIS_BEKU lalu deploy ulang.'
    : 'BELUM selesai (berhenti di ' + h.berhenti + '): jalankan ADMIN_mundurInspeksi lagi sampai SIAP MUNDUR.');
  return { siap: !!h.selesai, berhenti: h.berhenti || '', tabel: h.tabel };
}

/* ===== pembaca terpusat (Task 9) ===== */

var INSPEKSI_BACA_HALAMAN_ = 500;
var INSPEKSI_BACA_MS_ = 6 * 60 * 1000;
var inspeksiCatatan_ = '';   // diisi saat satu pembacaan jatuh ke Sheet salinan (berlaku selama satu eksekusi)

/** Server Hostinger dipakai membaca bila INSPEKSI_API_URL dan MYSQL_API_* diatur; selain itu jalur lama (Sheet = sumber asli). */
function inspeksiBacaKonf_() {
  try {
    if (!propApi_('INSPEKSI_API_URL')) return null;
    return konfigMysql_();
  } catch (e) { return null; }
}

/** Baris tab lewat pembaca lama modul 07 (cek struktur ikut). */
function bacaTabInspeksiLama_(def) {
  if (def.sid === 'HARTEK_SHEET_ID') return tabelHartek_(def.sheet).rows;
  if (def.sid === 'INSDU_SHEET_ID') return tabelInsDu_(def.sheet).rows;
  return tabelInsJar_(def.sheet).rows;
}

/**
 * Baca satu tabel inspeksi: dari server Hostinger berhalaman (500 baris, maks 6 menit), atau Sheet salinan bila server tidak terjangkau.
 * Hasil { baris, sumber: 'hostinger'|'salinan', per } dengan baris bentuk baca tab (kosong = '', _baris diisi). opsi { filter: {kolom: nilai}, kolom: [..] }.
 * Server mati = salinan + catatan "data per <tarikan terakhir>" (catatanDataInspeksi_). Belum dialihkan (INSPEKSI_API_URL kosong) = pembaca lama, tanpa catatan.
 */
function bacaInspeksi_(tabel, opsi) {
  opsi = opsi || {};
  var def = INSPEKSI_TABEL_.filter(function (x) { return x.tabel === tabel; })[0];
  if (!def) throw new SisiError_('DATA_TIDAK_VALID', 'tabel ' + tabel);
  var konf = inspeksiBacaKonf_(), baris = null, sumber = 'hostinger', per = '';
  if (konf) {
    try {
      var mulai = Date.now(), kursor = null;
      baris = [];
      do {
        if (Date.now() - mulai > INSPEKSI_BACA_MS_) throw new SisiError_('MYSQL_GAGAL', 'baca terlalu lama');
        var paket = { jenis: 'tabel', tabel: tabel, kursor: kursor, batas: INSPEKSI_BACA_HALAMAN_ };
        if (opsi.dari && opsi.sampai) { paket.dari = opsi.dari; paket.sampai = opsi.sampai; }   // rekap per rentang: server menyaring kolom tanggal
        var h = kirimMysql_(konf, '/ekspor_inspeksi.php', paket);
        h.baris.forEach(function (r) {
          var o = { _baris: baris.length + 2 };
          Object.keys(r).forEach(function (k) { o[k] = r[k] === null ? '' : r[k]; });
          baris.push(o);
        });
        kursor = h.kursor;
      } while (kursor);
      per = sekarangIso_();
    } catch (e) { baris = null; }
  }
  if (!baris) {
    sumber = 'salinan';
    baris = konf ? tabel_(def.sid, def.sheet).rows : bacaTabInspeksiLama_(def);
    if (konf) {
      try { per = String(JSON.parse(PropertiesService.getScriptProperties().getProperty(INSPEKSI_TARIK_TERAKHIR_) || '{}').waktu || ''); } catch (eP) { per = ''; }
      inspeksiCatatan_ = 'Data inspeksi per ' + (per || 'tarikan terakhir (waktu tidak diketahui)') + ': server Hostinger tidak terjangkau.';
    }
  }
  if (opsi.filter) {
    baris = baris.filter(function (r) { return Object.keys(opsi.filter).every(function (k) { return String(r[k]) === String(opsi.filter[k]); }); });
  }
  if (opsi.kolom) {
    baris = baris.map(function (r) { var o = { _baris: r._baris }; opsi.kolom.forEach(function (k) { o[k] = r[k]; }); return o; });
  }
  return { baris: baris, sumber: sumber, per: per };
}

/** Pengganti tabelHartek_ / tabelInsJar_ / tabelInsDu_(nama).rows untuk pembaca LAPORAN (baca saja): nama = judul tab Sheet. */
function barisInspeksi_(namaTab) {
  var def = INSPEKSI_TABEL_.filter(function (x) { return x.sheet === namaTab; })[0];
  if (!def) throw new SisiError_('DATA_TIDAK_VALID', 'tab ' + namaTab);
  return inspeksiBacaKonf_() ? bacaInspeksi_(def.tabel).baris : bacaTabInspeksiLama_(def);
}

/** Catatan untuk laporan bila ada pembacaan dari salinan selama eksekusi ini ('' = semua dari server / jalur lama). */
function catatanDataInspeksi_() { return inspeksiCatatan_; }

/** Tambah catatanData ke hasil laporan bila perlu (hasil dikembalikan apa adanya bila tidak ada catatan). */
function sertakanCatatanInspeksi_(hasil) {
  if (inspeksiCatatan_ && hasil && typeof hasil === 'object') hasil.catatanData = inspeksiCatatan_;
  return hasil;
}

/* ===== jembatan realisasi WO ke ROW / Yandal (Task 8) ===== */

var JEMBATAN_SELISIH_DETIK_ = 300;

/**
 * Penerima panggilan PHP (inspeksi_jembatan.php) lewat doPost action 'jembatanWo': { action, waktu, tanda, payload }. Apps Script tidak bisa
 * membaca header, jadi tanda ada di tubuh = HMAC(MYSQL_API_SECRET, waktu + '.' + sha256 hex payload) (payload = teks JSON apa adanya).
 * Hasil { ok: true, data: { hasil: [{ tlId, kode }] } }.
 */
function jembatanWoTerima_(req) {
  var konf = konfigMysql_();
  if (!konf) throw new SisiError_('CONFIG_TIDAK_LENGKAP', 'MYSQL_API_SECRET');
  var payload = typeof req.payload === 'string' ? req.payload : '', waktu = String(req.waktu || '');
  if (!/^\d{9,11}$/.test(waktu) || Math.abs(Math.floor(Date.now() / 1000) - Number(waktu)) > JEMBATAN_SELISIH_DETIK_) throw new SisiError_('TANDA_KEDALUWARSA');
  if (String(req.tanda || '').toLowerCase() !== tandaPdf_(konf.rahasia, waktu, payload)) throw new SisiError_('TANDA_TIDAK_VALID');
  var p;
  try { p = JSON.parse(payload); } catch (e) { throw new SisiError_('DATA_TIDAK_VALID', 'payload'); }
  var wo = p && (p.modul === 'ROW' || p.modul === 'YANDAL');
  var sah = p && p.sesi && (wo ? (p.temuan && Array.isArray(p.tls))
    : p.modul === 'GARDU_UKUR' ? (p.pengukuran && p.pengukuran.pengukuran_id && (p.periode === 'LWBP' || p.periode === 'WBP'))
    : p.modul === 'GARDU_TRAFO' ? !!p.garduId : false);
  if (!sah) throw new SisiError_('DATA_TIDAK_VALID', 'payload');
  return { ok: true, data: terapkanRealisasiWo_(p) };
}

/**
 * Tulis realisasi satu WO ROW / YANDAL (aturan catatRealisasiRowWo_ / catatRealisasiYandalWo_ di 0709). Idempoten menurut tl_id: pekerjaan yang
 * sudah ada di row_Eksekusi / yan_P0 dilewati dan kodenya dikembalikan, jadi panggilan ulang tidak menulis dobel.
 */
function terapkanRealisasiWo_(p) {
  if (p.modul === 'GARDU_UKUR' || p.modul === 'GARDU_TRAFO') return terapkanGarduInsDu_(p);
  var sesi = { userId: String(p.sesi.userId || ''), timId: String(p.sesi.timId || ''), timNama: String(p.sesi.timNama || ''), nama: String(p.sesi.nama || ''),
               username: String(p.sesi.username || ''), jenisTim: p.modul };
  var hasil = denganLock_(function () {
    return p.modul === 'ROW' ? catatRealisasiRowWo_(sesi, p.temuan, p.tls) : catatRealisasiYandalWo_(sesi, p.temuan, p.tls);
  }, 30000);
  return { hasil: hasil.map(function (h) { return { tlId: String(h.id), kode: String(h.kode) }; }) };
}

/**
 * Penulisan balik Inspeksi Gardu ke db_Gardu (Master Gardu masih di Sheet): GARDU_UKUR = pengukuran terakhir (terapkanUkurInsDu_: master
 * lebih baru / milik ukur lain lebih baru = dilewati), GARDU_TRAFO = merk / kapasitas dari petugas (perbaruiTrafoMasterInsDu_). Idempoten.
 * Hasil { hasil: [{ tlId, kode: 'YA' | 'TIDAK' }] }; tlId = pengukuran_id / gardu_id. Sheet lama Master Gardu menyusul (pemicu sekali jalan).
 */
function terapkanGarduInsDu_(p) {
  var sesi = { userId: String(p.sesi.userId || ''), timId: String(p.sesi.timId || ''), timNama: String(p.sesi.timNama || ''), nama: String(p.sesi.nama || ''),
               username: String(p.sesi.username || ''), jenisTim: 'INSPEKSI_GARDU' };
  var ukur = p.modul === 'GARDU_UKUR';
  var yes = denganLock_(function () {
    if (ukur) return terapkanUkurInsDu_(p.pengukuran, p.periode, sesi, sekarangIso_()) === 'YA';
    var ada = function (v) { return v === null || v === undefined || v === '' ? undefined : v; };
    return perbaruiTrafoMasterInsDu_(String(p.garduId), ada(p.kapasitasKva) === undefined ? undefined : Number(p.kapasitasKva), ada(p.merkTrafo), sesi) === true;
  }, 30000);
  jadwalSheetLamaInsDu_();
  return { hasil: [{ tlId: ukur ? String(p.pengukuran.pengukuran_id) : String(p.garduId), kode: yes ? 'YA' : 'TIDAK' }] };
}

/**
 * 10 Des 2026 (Ketua): jembatan realisasi WO ROW / Yandal dibalik arahnya = TARIK.
 * Jalur lama (PHP memanggil Apps Script) putus: penulisan realisasi butuh 20-40 detik per temuan (salin foto + tulis
 * jendela ROW), sementara PHP dibatasi Hostinger (±30-60 detik) dan koneksi MySQL-nya mati ("gone away"), juga ScriptLock
 * sering SERVER_SIBUK. Sekarang Apps Script yang mengambil antrean (`jembatan_ambil`), menulis realisasi sendiri tanpa
 * dibatasi waktu PHP, lalu melapor (`jembatan_selesai`). Tanpa API PHP = null.
 * -> { diproses, terkirim, gagal, sisa }
 */
function ulangiJembatanInspeksi_() {
  var konf = konfigMysql_();
  if (!konf) return null;
  var total = { diproses: 0, terkirim: 0, gagal: 0, sisa: 0 };
  for (var putaran = 0; putaran < 6; putaran++) {
    var a;
    try { a = kirimMysql_(konf, '/internal_inspeksi.php', { aksi: 'jembatan_ambil', maks: 1 }); }
    catch (e) { if (putaran === 0) throw e; break; }
    var grup = (a && a.grup) || [];
    total.sisa = Number(a && a.sisa) || 0;
    if (!grup.length) break;
    for (var i = 0; i < grup.length; i++) {
      var g = grup[i], hasil = [], galat = '';
      total.diproses += (((g.payload || {}).tls) || []).length || 1;
      for (var coba = 1; coba <= 3; coba++) {   // ScriptLock sibuk (SERVER_SIBUK) = tunggu, jangan buang pekerjaan
        try { hasil = (terapkanRealisasiWo_(g.payload) || {}).hasil || []; galat = ''; break; }
        catch (e2) {
          galat = String((e2 && (e2.kode || e2.message)) || e2);
          if (galat !== 'SERVER_SIBUK' || coba === 3) break;
          Utilities.sleep(4000 * coba);
        }
      }
      try {
        var h = kirimMysql_(konf, '/internal_inspeksi.php', { aksi: 'jembatan_selesai', grup: g.temuan_id, hasil: hasil, galat: galat });
        total.terkirim += Number(h && h.terkirim) || 0;
        total.gagal += Number(h && h.gagal) || 0;
        total.sisa = Number(h && h.sisa) || total.sisa;
      } catch (e3) { console.log('jembatan: laporan hasil gagal (' + g.temuan_id + '): ' + ((e3 && (e3.kode || e3.message)) || e3)); }
    }
    if (!total.sisa) break;
  }
  return total;
}

/** Admin: kirim ulang jembatan realisasi WO ROW / Yandal sekarang. */
function ADMIN_ulangiJembatan() {
  pastikanPemilik_();
  // 10 Des 2026: sisi PHP hanya mengirim selama ±20 detik per panggilan (antrean besar bisa lewat batas waktu = 500).
  // Ulangi sampai habis (maks 8 putaran) supaya satu klik dari editor menyelesaikan seluruh antrean.
  var total = { diproses: 0, terkirim: 0, gagal: 0, sisa: 0, putaran: 0 };
  for (var i = 1; i <= 8; i++) {
    var h = ulangiJembatanInspeksi_();
    if (!h) { console.log('Jembatan WO: API PHP belum diatur'); return null; }
    total.putaran = i;
    total.diproses += Number(h.diproses) || 0;
    total.terkirim += Number(h.terkirim) || 0;
    total.gagal += Number(h.gagal) || 0;
    total.sisa = Number(h.sisa) || 0;
    console.log('Jembatan WO putaran ' + i + ': ' + (Number(h.diproses) || 0) + ' diproses, ' + (Number(h.terkirim) || 0) + ' terkirim, ' +
      (Number(h.gagal) || 0) + ' gagal, sisa ' + total.sisa);
    if (!total.sisa) break;
    Utilities.sleep(800);
  }
  console.log('Jembatan WO total: ' + total.diproses + ' diproses, ' + total.terkirim + ' terkirim, ' + total.gagal + ' gagal' +
    (total.sisa ? ' (SISA ' + total.sisa + ' — jalankan lagi / tunggu pemicu 10 menit)' : ''));
  return total;
}

/**
 * Admin: pulihkan jembatan realisasi WO yang sudah GAGAL (batas 5 percobaan = berhenti permanen), lalu kirim ulang
 * sekarang. Dipakai bila sebabnya sudah diperbaiki (URL jembatan, rahasia, atau SQL yang dulu dipotong tenggat).
 */
function ADMIN_resetJembatan() {
  pastikanPemilik_();
  var konf = konfigMysql_();
  if (!konf) { console.log('Jembatan WO: API PHP belum diatur'); return null; }
  var r = kirimMysql_(konf, '/internal_inspeksi.php', { aksi: 'jembatan_reset' });
  console.log('Jembatan WO: ' + (Number(r && r.direset) || 0) + ' baris GAGAL dipulihkan (MENUNGGU, percobaan 0).');
  return { direset: Number(r && r.direset) || 0, kirim: ADMIN_ulangiJembatan() };
}

var INSPEKSI_PEMICU_ = ['ADMIN_pemicuInspeksi'];

/** Tiap 10 menit: kirim ulang jembatan WO, tarik data + arsip foto baru. Galat dicatat; pemicu berikutnya mencoba lagi. */
function ADMIN_pemicuInspeksi() {
  pastikanPemilik_();
  try { dorongSemuaMasterInspeksi_(); } catch (e) { console.error('pemicu inspeksi (master): ' + ((e && (e.kode || e.message)) || e)); }
  try { ulangiJembatanInspeksi_(); } catch (e) { console.error('pemicu inspeksi (jembatan): ' + ((e && (e.kode || e.message)) || e)); }
  try { tarikInspeksi_({}); } catch (e) { console.error('pemicu inspeksi (tarik): ' + ((e && (e.kode || e.message)) || e)); }
}

/** Editor: pasang pemicu tiap 10 menit (pemicu lama diganti). */
function ADMIN_pasangPemicuInspeksi() {
  pastikanPemilik_();
  ADMIN_hapusPemicuInspeksi();
  ScriptApp.newTrigger('ADMIN_pemicuInspeksi').timeBased().everyMinutes(10).create();
  console.log('Pemicu inspeksi dipasang: ADMIN_pemicuInspeksi (tiap 10 menit).');
}

/** Editor: hapus pemicu inspeksi. */
function ADMIN_hapusPemicuInspeksi() {
  pastikanPemilik_();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (INSPEKSI_PEMICU_.indexOf(t.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(t);
  });
}
