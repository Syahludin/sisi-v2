/**
 * v1.0.10 (permintaan Master Guswan 21 Okt 2026): WO tindak lanjut temuan inspeksi.
 *
 * Alur: temuan (petugas inspeksi jaringan / gardu, atau input admin) masuk db_temuan_inspeksi status "Penugasan Tim"
 *   -> ADMIN meneruskan WO ke tim aktif db_Tim (ROW / HARTEK / YANDAL): status_wo TERKIRIM, status "Progress Pekerjaan".
 *      Selama TERKIRIM, admin boleh memindah ke tim lain (teruskanWo lagi) atau menarik kembali (tarikWo).
 *   -> PETUGAS tim itu menekan Mulai Kerjakan WO (mulaiWo): status_wo DIKERJAKAN, WO TERKUNCI (tidak bisa dipindah /
 *      ditarik, temuan tidak bisa diubah petugas inspeksi).
 *   -> Petugas mencatat pekerjaan (simpanPekerjaanWo, 1 temuan bisa banyak pekerjaan) + foto (uploadFotoWo), status DRAFT
 *      di db_temuan_tindak_lanjut. Belum masuk realisasi tim.
 *        ROW    : diameter batang -> jenis Rabas / Tebang Sedang / Tebang Besar (aturan db_Jenis_Pekerjaan modul ROW).
 *        HARTEK : pekerjaan master HARTEK + jumlah (banyak pekerjaan per temuan).
 *        YANDAL : nama pekerjaan master YANDAL (1 pekerjaan = 1 P0).
 *   -> Petugas menekan Selesai (selesaiWo): BARU sekarang pekerjaan masuk realisasi tim (satu lock):
 *        ROW    : row_Eksekusi (+ row_Realisasi penyulang bila belum ada, + row_Foto) di Laporan Utama ROW hari ini.
 *        HARTEK : db_Hartek_Pekerjaan (+ db_Hartek_PenyulangGardu bila belum ada) di Laporan Utama Hartek hari ini.
 *        YANDAL : yan_P0 SELESAI (Menunggu verifikasi admin, point lewat Approval P0) di shift aktif.
 *      ID baris modul = tl_id (kirim ulang / gagal di tengah tidak membuat baris kembar). Temuan "Selesai".
 *
 * v1.0.16 (permintaan Master Guswan 22 Okt 2026):
 *  - HP mengerjakan WO offline (antrean di HP). Kalau admin memindah WO selama tim lama bekerja offline, kiriman tim
 *    lama ditolak WO_DIPINDAH (tim pernah ditugaskan, db_wo_riwayat). Petugas bisa tetap mengunggah (mulaiWo paksa):
 *    tim lama tercatat KLAIM di db_wo_ganda dan boleh mengunggah pekerjaan + foto. Selama ada klaim, Selesai tim mana
 *    pun DITAHAN (SIAP, menungguVerifikasi) sampai admin memilih tim yang sah (putuskanWoGanda, menu OPS_WO_GANDA).
 *    Tim terpilih: WO jadi milik tim itu (DIKERJAKAN), HP-nya mengirim ulang Selesai otomatis. Tim lain: pekerjaan
 *    BATAL, HP-nya membuang WO itu.
 *  - Koordinat pekerjaan wajib. WO Yandal: foto wajib dari kamera (galeri ditolak), koordinat dari GPS HP.
 *  - Hartek: satu isian boleh banyak pekerjaan + material (kolom rincian JSON), masuk db_Hartek_Pekerjaan +
 *    db_Hartek_Material saat Selesai. Foto tetap satu set per isian.
 *
 * Review 8 Nov 2026: file ini = konstanta, peran, helper bersama, sisi ADMIN (daftar / teruskan / pindah / tarik) dan cek
 * konfigurasi. Sisi petugas = 0708_TindakLanjut_Tim.js, Selesai -> realisasi tim = 0709_TindakLanjut_Selesai.js, verifikasi WO
 * ganda = 0710_TindakLanjut_Ganda.js.
 */

var WO_STATUS_ = { kirim: 'TERKIRIM', kerja: 'DIKERJAKAN', selesai: 'SELESAI', batal: 'BATAL' };
var WO_JENIS_TIM_ = ['ROW', 'HARTEK', 'YANDAL'];
var WO_MENU_ = { admin: 'OPS_PENERUSAN_WO', tim: 'OPS_WO_TIM', ganda: 'OPS_WO_GANDA' };
var WO_TL_SHEET_ = 'db_temuan_tindak_lanjut';
var WO_RIWAYAT_SHEET_ = 'db_wo_riwayat';   // v1.0.16
var WO_GANDA_SHEET_ = 'db_wo_ganda';       // v1.0.16
// Review Minggu 22 Nov 2026: tab isi getWoTim. Setiap tulis lewat helper tabel menaikkan WO_REV (catatTulisTabel_), kunci cache
// jawaban getWoTim per tim (denganCacheTim_). Perubahan di luar tab ini (master pekerjaan, izin material) terlihat paling lambat
// WO_TIM_CACHE_DETIK_.
var WO_REV_PROP_ = 'WO_REV';
var WO_TAB_BEREVISI_ = ['db_temuan_inspeksi', WO_TL_SHEET_, WO_GANDA_SHEET_];
var WO_TIM_CACHE_DETIK_ = 600;
var WO_GANDA_STATUS_ = { klaim: 'KLAIM', siap: 'SIAP', dipilih: 'DIPILIH', ditolak: 'DITOLAK' };
var WO_RINCIAN_MAKS_ = { pekerjaan: 15, material: 30 };
var WO_TL_STATUS_ = { draft: 'DRAFT', tercatat: 'TERCATAT', batal: 'BATAL' };
var WO_TEMUAN_STATUS_ = { tugas: 'Penugasan Tim', progress: 'Progress Pekerjaan', selesai: 'Selesai', batal: 'BATAL' };
var WO_SLOT_ = { SEBELUM: 'foto_sebelum', PEKERJAAN: 'foto_pekerjaan', SESUDAH: 'foto_sesudah' };
/** Foto wajib sebelum Selesai: ROW (foto_lengkap row_Eksekusi) + YANDAL (P0 SELESAI) 3 foto; HARTEK sebelum + sesudah. */
var WO_SLOT_WAJIB_ = { ROW: ['SEBELUM', 'PEKERJAAN', 'SESUDAH'], YANDAL: ['SEBELUM', 'PEKERJAAN', 'SESUDAH'], HARTEK: ['SEBELUM', 'SESUDAH'] };
var WO_SELESAI_HARI_ = 7;   // WO selesai masih tampil di daftar tim selama 7 hari

/* ===== peran ===== */

/** Admin: bukan PETUGAS (pola wajibAdminTemuan_). */
function wajibAdminWo_(sesi) {
  if (!sesi || sesi.role === 'PETUGAS' || ROLE_VALID_().indexOf(sesi.role) === -1) {
    throw new SisiError_('AKSES_DITOLAK', 'penerusan WO khusus admin');
  }
}

/** Petugas tim tindak lanjut: PETUGAS ROW / HARTEK / YANDAL dengan tim. YANDAL = HP + token shift (sama P0). */
function wajibPetugasWo_(sesi, platform) {
  if (!sesi || sesi.role !== 'PETUGAS' || WO_JENIS_TIM_.indexOf(sesi.jenisTim) === -1 || !sesi.timId) {
    throw new SisiError_('AKSES_DITOLAK', 'WO hanya petugas ROW / HARTEK / YANDAL');
  }
  if (sesi.jenisTim === 'YANDAL' && (!sesi._sampai || platform !== 'MOBILE')) throw new SisiError_('AKSES_DITOLAK', 'WO Yandal hanya dari HP saat shift');
}

/**
 * Dipakai petugas inspeksi (ubahTemuanInsJar / ubahTemuanInsDu): WO yang sudah dimulai tim = temuan terkunci.
 * v1.0.17 (permintaan Master Guswan 22 Okt 2026, integritas audit): temuan yang SUDAH DITERUSKAN ke tim (TERKIRIM) juga terkunci,
 * karena tim tindak lanjut bisa sudah menyalin isian petugas inspeksi ke HP (offline). Perbaikan = admin tarik WO dulu.
 */
function cekTemuanBolehDiubahWo_(t) {
  var s = String((t && t.status_wo) || '');
  if (s === WO_STATUS_.kerja || s === WO_STATUS_.selesai) throw new SisiError_('WO_SUDAH_DIMULAI', String(t.kode_temuan || ''));
  if (s === WO_STATUS_.kirim) throw new SisiError_('WO_SUDAH_DITERUSKAN', String(t.kode_temuan || ''));
}

/* ===== helper ===== */

function teksWo_(v) { return v === null || v === undefined ? '' : String(v).trim(); }

/**
 * 30 Nov 2026: section_id db_Jaringan dari NAMA section + penyulang (temuan migrasi / impor hanya menyimpan nama
 * section, kolom section_id kosong). Cocok: trim, huruf kecil, spasi dirapatkan. '' = tidak ada di master aktif.
 * [m] = hasil masterRow_() (opsional; tanpa [m] dibaca dari db_Jaringan aktif).
 */
function sectionIdWo_(m, penyulang, section) {
  var kunci = teksWo_(section).toLowerCase().replace(/\s+/g, ' ');
  if (!kunci) return '';
  var pen = teksWo_(penyulang).toLowerCase(), jar = m && m.jaringan;
  if (!jar) {
    jar = {};
    jaringanAktifHartek_().forEach(function (r) { jar[String(r.section_id)] = { penyulang: r.penyulang, section: r.section, aktif: true }; });
  }
  var hasil = '';
  Object.keys(jar).forEach(function (id) {
    var j = jar[id];
    if (hasil || !j || !isAktif_(j.aktif)) return;
    if (teksWo_(j.penyulang).toLowerCase() !== pen) return;
    if (teksWo_(j.section).toLowerCase().replace(/\s+/g, ' ') !== kunci) return;
    hasil = id;
  });
  return hasil;
}

function tabelTemuanWo_() { return tabelInsJar_(INSJAR_SHEET_.TEMUAN); }
function tabelTlWo_() { return tabelInsJar_(WO_TL_SHEET_); }

/** v1.0.16: tab tambahan (riwayat / ganda). Belum dibuat ADMIN_siapkanSheetInsJar = null (fitur lama tetap jalan). */
function tabelOpsiWo_(nama) {
  try { return tabelInsJar_(nama); } catch (e) {
    if (e && e.kode === 'SHEET_TIDAK_ADA') return null;
    throw e;
  }
}

/** v1.0.16: catat penugasan ke db_wo_riwayat (tab belum ada = dilewati). */
function catatRiwayatWo_(t, tim, aksi, sesi) {
  var tR = tabelOpsiWo_(WO_RIWAYAT_SHEET_);
  if (!tR) return;
  var sekarang = sekarangIso_();
  tambahBaris_(tR, sisipAuditInsJar_({
    nomor: tR.rows.length + 1, kode_temuan: teksWo_(t.kode_temuan), tim: tim ? tim.nama : '', jenis_tim: tim ? tim.jenis : '',
    aksi: aksi, waktu: sekarang, oleh: sesi.username || sesi.userId, riwayat_id: uuid_(), temuan_id: String(t.temuan_id),
    tim_id: tim ? tim.timId : ''
  }, sesi, sekarang));
}

/** v1.0.16: tim ini pernah ditugaskan WO ini (riwayat teruskan / pindah). */
function pernahDitugaskanWo_(temuanId, timId) {
  var tR = tabelOpsiWo_(WO_RIWAYAT_SHEET_);
  return !!tR && tR.rows.some(function (r) { return String(r.temuan_id) === String(temuanId) && String(r.tim_id) === String(timId); });
}

/** v1.0.16: baris db_wo_ganda satu temuan (semua status). Tab belum ada = []. */
function gandaTemuanWo_(rowsG, temuanId) {
  return (rowsG || []).filter(function (g) { return String(g.temuan_id) === String(temuanId); });
}

function gandaAktifWo_(g) { var s = teksWo_(g.status); return s === WO_GANDA_STATUS_.klaim || s === WO_GANDA_STATUS_.siap; }

/** Review 8 Nov 2026: baris dikelompokkan per temuan_id sekali jalan ({ id: [baris] }), pengganti saring ulang per temuan. */
function perTemuanWo_(rows) {
  var o = {};
  (rows || []).forEach(function (r) { var k = String(r.temuan_id); (o[k] = o[k] || []).push(r); });
  return o;
}

/**
 * v1.0.16: akses kerja petugas atas WO. Pemilik (tim_tindak_lanjut_id) = { t, pemilik: true }. Tim lama dengan klaim
 * KLAIM = { t, klaim: baris }. Tim lama tanpa klaim = WO_DIPINDAH (detail: tim baru / 'ditarik admin'). Selain itu
 * BUKAN_MILIK_TIM.
 */
function aksesWo_(rows, temuanId, sesi, rowsG) {
  var t = temuanWo_(rows, temuanId);
  if (String(t.tim_tindak_lanjut_id || '') === String(sesi.timId) && teksWo_(t.status_wo)) return { t: t, pemilik: true };
  var klaim = gandaTemuanWo_(rowsG, temuanId).filter(function (g) { return String(g.tim_id) === String(sesi.timId) && gandaAktifWo_(g); })[0];
  if (klaim) return { t: t, klaim: klaim };
  if (pernahDitugaskanWo_(temuanId, sesi.timId)) {
    throw new SisiError_('WO_DIPINDAH', teksWo_(t.tim_tindak_lanjut) || 'ditarik admin');
  }
  throw new SisiError_('BUKAN_MILIK_TIM', 'WO');
}

/** v1.0.16: pemilik = WO harus DIKERJAKAN; tim klaim = klaim masih KLAIM (belum menekan Selesai). */
function wajibBolehKerjaWo_(a) {
  if (a.pemilik) return wajibWoDikerjakan_(a.t);
  if (teksWo_(a.klaim.status) !== WO_GANDA_STATUS_.klaim) throw new SisiError_('WO_MENUNGGU_VERIFIKASI', teksWo_(a.t.kode_temuan));
}

function rowsGandaWo_() { var tG = tabelOpsiWo_(WO_GANDA_SHEET_); return tG ? tG.rows : []; }

/**
 * v1.0.16: rincian WO Hartek (banyak pekerjaan + material). Baris lama tanpa rincian = 1 pekerjaan (id = tl_id).
 * v1.0.17 (permintaan Master Guswan 22 Okt 2026): material MENEMPEL ke pekerjaan yang memakainya. Bentuk tersimpan:
 * {pekerjaan: [{id, jenisId, nama, jumlah, satuan, material: [{id, materialId, nama, jumlah, satuan, kepemilikan}]}]}.
 * Hasil selalu berisi pekerjaan[].material + daftar datar material[] (tiap baris + pekerjaanId) untuk pembaca lama.
 * Rincian lama (material di luar pekerjaan) = material dianggap milik pekerjaan pertama.
 */
function rincianWo_(r) {
  var o = null;
  try { o = JSON.parse(String(r.rincian || '')); } catch (e) { o = null; }
  var pk = o && Array.isArray(o.pekerjaan) && o.pekerjaan.length ? o.pekerjaan : [{
    id: String(r.tl_id), jenisId: teksWo_(r.jenis_id), nama: teksWo_(r.pekerjaan), jumlah: Number(r.jumlah) || 0, satuan: teksWo_(r.satuan)
  }];
  var lepas = o && Array.isArray(o.material) ? o.material : [];
  pk = pk.map(function (x, i) {
    var id = i === 0 ? String(r.tl_id) : String(x.id);
    var mt = (Array.isArray(x.material) ? x.material : []).concat(lepas.filter(function (m) {
      return m.pekerjaanId ? String(m.pekerjaanId) === id : i === 0;
    }));
    return Object.assign({}, x, { id: id, material: mt.map(function (m) { return Object.assign({}, m, { pekerjaanId: id }); }) });
  });
  var datar = [];
  pk.forEach(function (x) { datar = datar.concat(x.material); });
  return { pekerjaan: pk, material: datar };
}

/** Tim tujuan WO: db_Tim aktif berjenis ROW / HARTEK / YANDAL. */
function timTujuanWo_() {
  return tabel_('MASTER_SHEET_ID', 'db_Tim').rows.filter(function (r) {
    return r.tim_id && isAktif_(r.aktif) && WO_JENIS_TIM_.indexOf(teksWo_(r.jenis).toUpperCase()) !== -1;
  }).map(function (r) {
    return { timId: String(r.tim_id), nama: teksWo_(r.nama), kode: teksWo_(r.kode), jenis: teksWo_(r.jenis).toUpperCase() };
  }).sort(function (a, b) { return a.jenis.localeCompare(b.jenis) || a.nama.localeCompare(b.nama); });
}

function temuanWo_(rows, temuanId) {
  var l = rows.filter(function (r) { return String(r.temuan_id) === String(temuanId); });
  if (!l.length) throw new SisiError_('DATA_TIDAK_DITEMUKAN', 'temuan');
  if (l.length > 1) throw new SisiError_('DATA_GANDA', temuanId);
  return l[0];
}

function wajibWoDikerjakan_(t) {
  var s = teksWo_(t.status_wo);
  if (s === WO_STATUS_.selesai) throw new SisiError_('WO_SUDAH_SELESAI', teksWo_(t.kode_temuan));
  if (s !== WO_STATUS_.kerja) throw new SisiError_('WO_BELUM_DIMULAI', teksWo_(t.kode_temuan));
}

function metaFotoWo_(r) {
  try { var m = JSON.parse(String(r.foto_meta || '{}')); return m && typeof m === 'object' ? m : {}; } catch (e) { return {}; }
}

function tlKeHpWo_(r) {
  var foto = {};
  Object.keys(WO_SLOT_).forEach(function (s) { foto[s] = teksWo_(r[WO_SLOT_[s] + '_link']); });
  return {
    tlId: String(r.tl_id), kodeTl: teksWo_(r.kode_tl), temuanId: String(r.temuan_id), tanggal: tglSel_(r.tanggal),
    pekerjaan: teksWo_(r.pekerjaan), pekerjaanLainnya: teksWo_(r.pekerjaan_lainnya), jumlah: Number(r.jumlah) || 0,
    satuan: teksWo_(r.satuan), diameter: r.diameter === '' || r.diameter === null || r.diameter === undefined ? null : Number(r.diameter),
    nomorTiang: teksWo_(r.nomor_tiang), section: teksWo_(r.section), sectionId: teksWo_(r.section_id), koordinat: teksWo_(r.koordinat),
    catatan: teksWo_(r.catatan), jenisId: teksWo_(r.jenis_id), status: teksWo_(r.status), kodeRealisasiModul: teksWo_(r.kode_realisasi_modul),
    revision: Number(r.revision) || 1, foto: foto,
    rincian: teksWo_(r.jenis_tim) === 'HARTEK' ? rincianWo_(r) : null   // v1.0.16
  };
}

/** [timId] (v1.0.16) = hanya pekerjaan tim itu (WO ganda: tiap tim melihat kirimannya sendiri). */
function woKeHp_(t, rowsTl, timId) {
  var o = temuanKeHpInsJar_(t);
  o.pekerjaanWo = (rowsTl || []).filter(function (x) {
    return String(x.temuan_id) === String(t.temuan_id) && teksWo_(x.status) !== WO_TL_STATUS_.batal && (!timId || String(x.tim_id) === String(timId));
  }).map(tlKeHpWo_);
  return o;
}

/** Ringkasan isian kolom tindak_lanjut temuan, mis. "Tebang Sedang 2 Batang, Rabas / Pangkas 1 Gawang". */
function ringkasTindakLanjutWo_(tls) {
  var urut = [], jml = {}, sat = {};
  var tambah = function (n, jumlah, satuan) {
    if (!jml.hasOwnProperty(n)) { urut.push(n); jml[n] = 0; sat[n] = satuan; }
    jml[n] += Number(jumlah) || 0;
  };
  tls.forEach(function (x) {
    if (teksWo_(x.jenis_tim) === 'HARTEK') {   // v1.0.16: satu isian bisa banyak pekerjaan
      rincianWo_(x).pekerjaan.forEach(function (p) { tambah(teksWo_(p.nama), p.jumlah, teksWo_(p.satuan)); });
      return;
    }
    tambah(teksWo_(x.pekerjaan) + (teksWo_(x.pekerjaan_lainnya) ? ' (' + teksWo_(x.pekerjaan_lainnya) + ')' : ''), x.jumlah, teksWo_(x.satuan));
  });
  return urut.map(function (n) { return n + ' ' + jml[n] + (sat[n] ? ' ' + sat[n] : ''); }).join(', ');
}

/* ===== ADMIN: daftar + teruskan / pindah / tarik ===== */

/** v1.0.58: selisih daftar WO: perubahan yang tertulis sampai 3 menit sebelum `sejak` ikut dibawa (penulisan yang selesai belakangan). */
var WO_SELISIH_TUMPANG_MS_ = 180000;

/** Cap waktu sel (objek Date dari Sheets atau teks ISO) -> ms; kosong / tidak valid = 0. */
function waktuMsWo_(v) {
  if (v instanceof Date) return isNaN(v.getTime()) ? 0 : v.getTime();
  var s = teksWo_(v);
  if (!s) return 0;
  var ms = Date.parse(s);
  return isNaN(ms) ? 0 : ms;
}

/**
 * v1.0.58: temuan yang berubah sesudah [batasMs]: baris temuan sendiri, pekerjaan tindak lanjutnya, atau klaim WO ganda
 * (pekerjaan dan ganda berubah tanpa menyentuh baris temuan). Hasil { temuanId: true }.
 */
function idBerubahWo_(rowsTemuan, rowsTl, rowsG, batasMs) {
  var hasil = {};
  rowsTemuan.forEach(function (t) { if (waktuMsWo_(t.timestamp_update) > batasMs) hasil[String(t.temuan_id)] = true; });
  rowsTl.forEach(function (r) { if (waktuMsWo_(r.timestamp_update) > batasMs) hasil[String(r.temuan_id)] = true; });
  rowsG.forEach(function (g) {
    var ms = Math.max(waktuMsWo_(g.timestamp_update), waktuMsWo_(g.waktu_klaim), waktuMsWo_(g.waktu_siap), waktuMsWo_(g.waktu_putusan));
    if (ms > batasMs) hasil[String(g.temuan_id)] = true;
  });
  return hasil;
}

/**
 * status: BARU (belum diteruskan), TERKIRIM, DIKERJAKAN, SELESAI, AKTIF (selain SELESAI, default), SEMUA.
 * v1.0.58 sejak (ISO): hanya temuan yang berubah sesudah itu (status diabaikan, dari / sampai berlaku, tanpa batas 500);
 * ringkas + tim tetap penuh. tanpaBatas (getPetaTemuan_) = tanpa batas 500 juga pada unduhan penuh. Jawaban selalu membawa kursor (waktu server sebelum sheet dibaca) = sejak berikutnya.
 */
function getWoAdmin_(sesi, data, tanpaBatas) {
  wajibAdminWo_(sesi);
  var d = validasi_(data, {
    status: { tipe: 'pilihan', pilihan: ['BARU', 'TERKIRIM', 'DIKERJAKAN', 'SELESAI', 'AKTIF', 'SEMUA'] },
    dari: { tipe: 'tanggal' }, sampai: { tipe: 'tanggal' }, sejak: { tipe: 'waktu' }
  });
  var kursor = sekarangIso_();
  var status = d.status || 'AKTIF';
  var rowsTl = tabelTlWo_().rows, semua = tabelTemuanWo_().rows;
  var rowsG = rowsGandaWo_();
  var berubah = d.sejak ? idBerubahWo_(semua, rowsTl, rowsG, Date.parse(d.sejak) - WO_SELISIH_TUMPANG_MS_) : null;
  // tanggal dihitung sekali per baris, bukan di tiap perbandingan sort
  var rows = semua.map(function (t) { return { t: t, tgl: tglInsJar_(t) }; }).filter(function (x) {
    var s = teksWo_(x.t.status_wo), tgl = x.tgl;
    // WO dihapus (BATAL): tidak tampil di daftar penuh; selisih (sejak) tetap membawanya supaya klien membuang barisnya
    if (!berubah && temuanBatalWo_(x.t)) return false;
    if (d.dari && tgl < d.dari) return false;
    if (d.sampai && tgl > d.sampai) return false;
    if (berubah) return !!berubah[String(x.t.temuan_id)];
    if (status === 'SEMUA') return true;
    if (status === 'AKTIF') return s !== WO_STATUS_.selesai;
    if (status === 'BARU') return !s;
    return s === WO_STATUS_[{ TERKIRIM: 'kirim', DIKERJAKAN: 'kerja', SELESAI: 'selesai' }[status]];
  }).sort(function (a, b) { return a.tgl < b.tgl ? 1 : a.tgl > b.tgl ? -1 : b.t._baris - a.t._baris; })
    .map(function (x) { return x.t; });
  var ringkas = { baru: 0, terkirim: 0, dikerjakan: 0, selesai: 0 };
  semua.forEach(function (t) {
    var s = teksWo_(t.status_wo);
    if (!s) ringkas.baru++; else if (s === WO_STATUS_.kirim) ringkas.terkirim++; else if (s === WO_STATUS_.kerja) ringkas.dikerjakan++; else if (s === WO_STATUS_.selesai) ringkas.selesai++;
  });
  ringkas.ganda = {};
  rowsG.forEach(function (g) { if (gandaAktifWo_(g)) ringkas.ganda[String(g.temuan_id)] = true; });
  ringkas.ganda = Object.keys(ringkas.ganda).length;
  var tlPer = perTemuanWo_(rowsTl), gPer = perTemuanWo_(rowsG);
  return {
    status: status, selisih: !!berubah, kursor: kursor, ringkas: ringkas, tim: timTujuanWo_(),
    temuan: (berubah || tanpaBatas ? rows : rows.slice(0, 500)).map(function (t) {
      var id = String(t.temuan_id);
      var o = woKeHp_(t, tlPer[id]);
      o.wo.ganda = (gPer[id] || []).some(gandaAktifWo_);   // v1.0.16: menunggu verifikasi WO ganda
      return o;
    })
  };
}

/**
 * v1.0.15: foto temuan (slot TEMUAN / TIANG) untuk layar Penerusan WO. File Drive privat dibaca server:
 * KECIL (default) = thumbnail Drive (belum ada = file penuh), PENUH = file asli.
 * v1.0.16: + foto pekerjaan tim (SEBELUM / PEKERJAAN / SESUDAH + tlId) untuk detail WO dan verifikasi WO ganda.
 */
function getFotoWoAdmin_(sesi, data) {
  wajibAdminWo_(sesi);
  return fotoWoAdmin_(data);
}

/** v1.0.16: foto WO untuk layar Verifikasi WO Ganda (menu OPS_WO_GANDA), isi sama dengan getFotoWoAdmin_. */
function getFotoWoGanda_(sesi, data) {
  wajibAdminWo_(sesi);
  return fotoWoAdmin_(data);
}

/**
 * v1.0.50 (permintaan Master Guswan 30 Okt 2026): menu web Temuan Inspeksi (peta temuan, OPS_PETA_TEMUAN). Isi sama dengan
 * getWoAdmin_ / getFotoWoAdmin_ (baca saja); menu sendiri supaya hak akses peta terpisah dari Penerusan WO.
 */
function getPetaTemuan_(sesi, data) {
  wajibAdminWo_(sesi);
  return getWoAdmin_(sesi, data, true);   // peta: semua temuan rentang tanggal; filter penyulang di browser tidak boleh kehilangan temuan lama
}

/** Objek inspeksi temuan: kolom objek_inspeksi; baris lama tanpa kolom itu = Gardu bila ada no_gardu, selain itu Jaringan. */
function objekTemuanRekap_(t) {
  return teksWo_(t.objek_inspeksi) || (teksWo_(t.no_gardu) ? 'Gardu' : 'Jaringan');
}

/** Nama jenis temuan -> satuan dari kolom `satuan` db_Jenis_Temuan ('' = belum diisi; web jatuh ke aturan nama). Master tak terbaca = kosong. */
function petaSatuanJenisTemuan_() {
  var peta = {};
  try {
    tabel_('MASTER_SHEET_ID', 'db_Jenis_Temuan').rows.forEach(function (r) {
      var nama = teksWo_(r.jenis_temuan);
      if (nama) peta[nama] = teksWo_(r.satuan);
    });
  } catch (e) { if (!e || e.kode !== 'SHEET_TIDAK_ADA') throw e; }
  return peta;
}

/**
 * v1.0.51 getRekapJenisTemuan { dari?, sampai? } (tab Rincian Jenis Temuan, menu OPS_PETA_TEMUAN), port v1
 * getDpgRekapTemuanSectionVolume: semua temuan rentang tanggal (tanpa batas 500), dikelompokkan per
 * objek + penyulang + section + jenis temuan + tier. Volume = jumlah kolom `jumlah` per baris temuan (kosong = 1). Pivot per section + filter di browser.
 *   -> { dari, sampai, baris: [{ objek, penyulang, section, urutan, jenisTemuan, tier, satuan, jumlah, selesai, onProgress }] }
 * urutan = nomor urut section di db_Jaringan (0 = tidak ditemukan): kolom section di tabel diurut dari terkecil.
 * 26 Nov 2026: selesai = status WO SELESAI, onProgress = TERKIRIM / DIKERJAKAN (belum = sisanya); satuan dari master jenis temuan.
 * 1 Des 2026 (permintaan Master Guswan): pengelompokan memakai penyulang + section_id db_Jaringan; section_id kosong /
 * tidak dikenal master memakai nama section yang tercatat di baris (sectionRekap_). Hasil tiap baris membawa sectionId.
 */
function getRekapJenisTemuan_(sesi, data) {
  wajibAdminWo_(sesi);
  var d = validasi_(data, { dari: { tipe: 'tanggal' }, sampai: { tipe: 'tanggal' } });
  var hitung = {}, urut = [];
  var mst = petaSectionRekap_();
  var satuan = petaSatuanJenisTemuan_();
  tabelTemuanWo_().rows.forEach(function (t) {
    var tgl = tglInsJar_(t), jenis = teksWo_(t.jenis_temuan), sec = teksWo_(t.section);
    if (!jenis || !sec || temuanBatalWo_(t) || (d.dari && tgl < d.dari) || (d.sampai && tgl > d.sampai)) return;
    var objek = objekTemuanRekap_(t), peny = teksWo_(t.penyulang), tier = teksWo_(t.tier);
    var s = sectionRekap_(mst, peny, sec, t.section_id);
    var k = [objek, kunciNama_(peny), s.id || 'nama:' + kunciNama_(sec), jenis, tier].join(String.fromCharCode(1));
    if (!hitung.hasOwnProperty(k)) {
      hitung[k] = { objek: objek, penyulang: peny, section: s.section, sectionId: s.id, urutan: s.urutan, jenisTemuan: jenis, tier: tier,
                    satuan: satuan[jenis] || '', jumlah: 0, selesai: 0, onProgress: 0 };
      urut.push(k);
    }
    var b = hitung[k], sWo = teksWo_(t.status_wo), n = jumlahTemuan_(t);
    b.jumlah += n;
    if (sWo === WO_STATUS_.selesai) b.selesai += n; else if (sWo === WO_STATUS_.kirim || sWo === WO_STATUS_.kerja) b.onProgress += n;
  });
  return { dari: d.dari || '', sampai: d.sampai || '', baris: urut.map(function (k) { return hitung[k]; }) };
}

/**
 * 3 Des 2026 (spec realisasi-tiang): jumlah satu baris temuan = kolom `jumlah` (bilangan bulat >= 1). Kosong, bukan angka,
 * atau < 1 dibaca 1, jadi data lama (kolom belum ada) memberi angka rekap yang sama dengan menghitung baris.
 */
function jumlahTemuan_(t) {
  var n = Math.floor(Number(t && t.jumlah));
  return n >= 1 ? n : 1;
}

/**
 * 1 Des 2026: peta section db_Jaringan untuk rekap temuan.
 * -> { idNama: { 'penyulang|section' (kunciNama_): section_id }, perId: { section_id: { penyulang, section, urutan } } }
 * idNama hanya berisi baris AKTIF (yang boleh dipilih). perId memuat semua baris, termasuk yang tidak aktif.
 */
function petaSectionRekap_() {
  var idNama = {}, perId = {};
  tabel_('MASTER_SHEET_ID', 'db_Jaringan').rows.forEach(function (j) {
    var id = teksWo_(j.section_id), sec = teksWo_(j.section);
    if (!id || !sec) return;
    perId[id] = { penyulang: teksWo_(j.penyulang), section: sec, urutan: Number(j.urutan) || 0 };
    if (!isAktif_(j.aktif)) return;
    idNama[kunciNama_(j.penyulang) + '|' + kunciNama_(sec)] = id;
  });
  return { idNama: idNama, perId: perId };
}

/**
 * Section satu baris temuan untuk rekap: penyulang + section_id db_Jaringan. Nama section yang ADA di master
 * menang (jadi mengoreksi teks di sheet langsung berlaku); section_id tercatat dipakai bila namanya tidak dikenal
 * master (mis. temuan impor yang hanya menyimpan nama lama). Tidak ada di master = id '' + teks baris apa adanya.
 * -> { id, section, urutan }
 */
function sectionRekap_(mst, penyulang, section, sectionId) {
  var dariNama = mst.idNama[kunciNama_(penyulang) + '|' + kunciNama_(section)] || '';
  var lama = teksWo_(sectionId);
  var id = dariNama || (lama && mst.perId[lama] ? lama : '');
  if (!id) return { id: '', section: section, urutan: 0 };
  var j = mst.perId[id];
  return { id: id, section: j.section, urutan: j.urutan };
}

/**
 * 1 Des 2026 (permintaan Master Guswan): isi / betulkan kolom section_id db_temuan_inspeksi dari db_Jaringan aktif,
 * cocok penyulang + nama section (tanpa beda huruf besar / kecil, spasi dirapatkan). Baris yang namanya tidak ada di
 * master DILEWATI (dilaporkan), bukan dikosongkan. opsi { uji: true } = hitung saja, tidak menulis.
 * Sesudah menulis: WO_REV naik (catatTulisTabel_) dan cache jawaban baca web dibuang.
 * -> { total, cocok, terisi, diperbaiki, tanpaSection, tanpaMaster, jumlahUbah, diubah, contoh: [teks] }
 */
function isiSectionIdTemuan_(opsi) {
  opsi = opsi || {};
  var mst = petaSectionRekap_(), t = tabelTemuanWo_();
  var hasil = { total: t.rows.length, cocok: 0, terisi: 0, diperbaiki: 0, tanpaSection: 0, tanpaMaster: 0, jumlahUbah: 0, diubah: false, contoh: [] };
  var ubah = [];
  t.rows.forEach(function (r) {
    var peny = teksWo_(r.penyulang), sec = teksWo_(r.section), lama = teksWo_(r.section_id);
    if (!sec) { hasil.tanpaSection++; return; }
    var id = mst.idNama[kunciNama_(peny) + '|' + kunciNama_(sec)] || '';
    if (!id) {
      hasil.tanpaMaster++;
      if (hasil.contoh.length < 20) hasil.contoh.push('baris ' + r._baris + ': ' + peny + ' / ' + sec + ' tidak ada di db_Jaringan aktif');
      return;
    }
    if (lama === id) { hasil.cocok++; return; }
    if (lama) hasil.diperbaiki++; else hasil.terisi++;
    ubah.push({ baris: Number(r._baris), id: id });
  });
  hasil.jumlahUbah = ubah.length;
  if (opsi.uji || !ubah.length) return hasil;
  denganLock_(function () {
    var t2 = tabelTemuanWo_();   // baca ulang di dalam lock: baris bisa berubah sejak pembacaan di atas
    var kol = t2.header.indexOf('section_id');
    if (kol === -1) throw new SisiError_('KOLOM_TIDAK_ADA', 'section_id');
    if (!t2.rows.length) return;
    var nilai = t2.sheet.getRange(2, kol + 1, t2.rows.length, 1).getValues();
    ubah.forEach(function (u) {
      var i = u.baris - 2;
      if (i >= 0 && i < nilai.length) nilai[i][0] = u.id;
    });
    t2.sheet.getRange(2, kol + 1, nilai.length, 1).setValues(nilai);
    catatTulisTabel_(t2);
  });
  try { PropertiesService.getScriptProperties().setProperty(CACHE_BACA_REV_PROP_, revBaruCacheBaca_()); } catch (e) { /* cache gagal = abaikan */ }
  hasil.diubah = true;
  return hasil;
}

/** Admin (Master Guswan): jalankan isiSectionIdTemuan_ lalu laporkan di log. */
function ADMIN_isiSectionIdTemuan(opsi) {
  pastikanPemilik_();
  opsi = opsi || {};
  var h = isiSectionIdTemuan_(opsi);
  console.log('=== section_id temuan: ' + (h.diubah ? 'DITULIS' : opsi.uji ? 'UJI (tidak menulis)' : 'TIDAK ADA PERUBAHAN') + ' ===');
  console.log('total ' + h.total + ' | cocok ' + h.cocok + ' | terisi ' + h.terisi + ' | diperbaiki ' + h.diperbaiki +
    ' | tanpa section ' + h.tanpaSection + ' | tidak ada di master ' + h.tanpaMaster + ' | diubah ' + h.jumlahUbah);
  h.contoh.forEach(function (c) { console.log('LEWAT ' + c); });
  if (!h.diubah && h.jumlahUbah) console.log('Jalankan ulang tanpa { uji: true } untuk menulis: ADMIN_isiSectionIdTemuan()');
  return h;
}

/**
 * 10 Des 2026 (Ketua): WO yang sudah diteruskan tetapi kolom `tim_tindak_lanjut_id` kosong tidak pernah tampil di HP
 * (isiWoTim_ / aksesWo_ memakai ID tim, bukan nama), dan Selesai-nya ditolak WO_DIPINDAH sehingga realisasi tim
 * (row_Eksekusi / db_Hartek_Pekerjaan / yan_P0) tidak pernah ditulis. Baris lama itu hanya menyimpan nama tim.
 * [peta] nama tim (kunciNama_: tanpa beda huruf besar/kecil, spasi dirapatkan) -> { timId, nama } dari db_Tim.
 */
function petaTimTindakLanjutWo_() {
  var peta = {}, ganda = [];
  tabel_('MASTER_SHEET_ID', 'db_Tim').rows.forEach(function (r) {
    var id = teksWo_(r.tim_id), nama = teksWo_(r.nama);
    if (!id || !nama) return;
    var k = kunciNama_(nama);
    if (!peta[k]) { peta[k] = { timId: id, nama: nama }; return; }
    if (peta[k].timId !== id) ganda.push(nama + ' (' + peta[k].timId + ' / ' + id + ')');
  });
  return { peta: peta, ganda: ganda };
}

/**[peta] username (db_Users) -> username asli, dipakai hanya untuk menelusuri tim pemilik baris WO lama. */
function petaTimDariUserWo_() {
  var peta = {};
  try {
    tabel_('MASTER_SHEET_ID', 'db_Users').rows.forEach(function (r) {
      var u = teksWo_(r.username).toLowerCase(), id = teksWo_(r.tim_id);
      if (u && id) peta[u] = id;
    });
  } catch (e) { /* tanpa db_Users: tidak ada penelusuran */ }
  return peta;
}

/**
 * Tim pemilik baris WO lama yang nama timnya tidak sah (mis. "ROW"), ditelusuri dari user yang mengerjakan:
 * dimulai_oleh -> diselesaikan_oleh -> diteruskan_oleh (username db_Users) -> tim_id -> nama db_Tim.
 * -> { sumber, user, timId, nama } | null
 */
function timDariUserWo_(r, petaUser, petaNama) {
  var kolom = [['dimulai_oleh', 'dimulai_oleh'], ['diselesaikan_oleh', 'diselesaikan_oleh'], ['diteruskan_oleh', 'diteruskan_oleh']];
  for (var i = 0; i < kolom.length; i++) {
    var u = teksWo_(r[kolom[i][0]]).toLowerCase();
    if (!u) continue;
    var id = petaUser[u];
    if (id && petaNama[id]) return { sumber: kolom[i][1], user: u, timId: id, nama: petaNama[id] };
  }
  return null;
}

/** [peta] nilai kolom kode -> nilai kolom id untuk satu tab Inspeksi Jaringan (mis. kode_header -> header_id). */
function petaKodeInsJar_(namaTab, kolKode, kolId) {
  var peta = {};
  try {
    tabelInsJar_(namaTab).rows.forEach(function (r) {
      var k = teksWo_(r[kolKode]), id = teksWo_(r[kolId]);
      if (k && id && !peta[k]) peta[k] = id;
    });
  } catch (e) {
    if (!(e && (e.kode === 'SHEET_TIDAK_ADA' || e.kode === 'CONFIG_TIDAK_LENGKAP'))) throw e;
  }
  return peta;
}

/**
 * 10 Des 2026 (Ketua): temuan yang sudah Selesai tetapi `header_id` / `realisasi_id` / `tim_id` kosong tidak bisa
 * dihubungkan ke Laporan Utama + realisasi tim, jadi rekap dan realisasi tidak mengenalinya. Fungsi ini mengisi yang kosong
 * dari kunci yang ADA di baris itu: kode_header -> insjar_header.header_id, kode_realisasi -> insjar_realisasi.realisasi_id,
 * nama `tim` -> db_Tim.tim_id. Nilai yang sudah terisi TIDAK ditimpa. opsi { uji: true } = hitung saja.
 * -> { total, headerKosong, headerIsi, headerTakAda, realisasiKosong, realisasiIsi, realisasiTakAda,
 *      timKosong, timIsi, timTakAda, jumlahUbah, diubah, contoh: [teks] }
 */
function isiLinkTemuan_(opsi) {
  opsi = opsi || {};
  var t = tabelTemuanWo_();
  ['header_id', 'realisasi_id', 'tim_id'].forEach(function (k) {
    if (t.header.indexOf(k) === -1) throw new SisiError_('KOLOM_TIDAK_ADA', k);
  });
  var petaHeader = petaKodeInsJar_(INSJAR_SHEET_.HEADER, 'kode_header', 'header_id');
  var petaReal = petaKodeInsJar_(INSJAR_SHEET_.REALISASI, 'kode_realisasi', 'realisasi_id');
  var petaTim = petaTimTindakLanjutWo_().peta;
  var hasil = { total: t.rows.length, headerKosong: 0, headerIsi: 0, headerTakAda: 0, realisasiKosong: 0, realisasiIsi: 0,
    realisasiTakAda: 0, timKosong: 0, timIsi: 0, timTakAda: 0, jumlahUbah: 0, diubah: false, contoh: [] };
  var catat = function (teks) { if (hasil.contoh.length < 20) hasil.contoh.push(teks); };
  var ubah = [];   // [{ baris, kolom, nilai }]
  t.rows.forEach(function (r) {
    var kode = teksWo_(r.kode_temuan);
    if (!teksWo_(r.header_id)) {
      var kh = teksWo_(r.kode_header);
      if (!kh) { hasil.headerKosong++; catat('baris ' + r._baris + ': ' + kode + ' tanpa kode_header (header_id tidak bisa diisi)'); }
      else if (petaHeader[kh]) { hasil.headerKosong++; hasil.headerIsi++; ubah.push({ baris: Number(r._baris), kolom: 'header_id', nilai: petaHeader[kh] }); }
      else { hasil.headerKosong++; hasil.headerTakAda++; catat('baris ' + r._baris + ': ' + kode + ' kode_header ' + kh + ' tidak ada di insjar_header'); }
    }
    if (!teksWo_(r.realisasi_id)) {
      var kr = teksWo_(r.kode_realisasi);
      if (!kr) { hasil.realisasiKosong++; catat('baris ' + r._baris + ': ' + kode + ' tanpa kode_realisasi (realisasi_id tidak bisa diisi)'); }
      else if (petaReal[kr]) { hasil.realisasiKosong++; hasil.realisasiIsi++; ubah.push({ baris: Number(r._baris), kolom: 'realisasi_id', nilai: petaReal[kr] }); }
      else { hasil.realisasiKosong++; hasil.realisasiTakAda++; catat('baris ' + r._baris + ': ' + kode + ' kode_realisasi ' + kr + ' tidak ada di insjar_realisasi'); }
    }
    if (!teksWo_(r.tim_id)) {
      var nama = teksWo_(r.tim);
      if (!nama) { hasil.timKosong++; catat('baris ' + r._baris + ': ' + kode + ' tanpa nama tim inspeksi (tim_id tidak bisa diisi)'); }
      else if (petaTim[kunciNama_(nama)]) { hasil.timKosong++; hasil.timIsi++; ubah.push({ baris: Number(r._baris), kolom: 'tim_id', nilai: petaTim[kunciNama_(nama)].timId }); }
      else { hasil.timKosong++; hasil.timTakAda++; catat('baris ' + r._baris + ': ' + kode + ' tim "' + nama + '" tidak ada di db_Tim'); }
    }
  });
  hasil.jumlahUbah = ubah.length;
  if (opsi.uji || !ubah.length) return hasil;
  denganLock_(function () {
    var t2 = tabelTemuanWo_();   // baca ulang di dalam lock
    if (!t2.rows.length) return;
    ['header_id', 'realisasi_id', 'tim_id'].forEach(function (k) {
      var kolom = t2.header.indexOf(k);
      var nilai = t2.sheet.getRange(2, kolom + 1, t2.rows.length, 1).getValues();
      var ada = false;
      ubah.forEach(function (u) {
        if (u.kolom !== k) return;
        var i = u.baris - 2;
        if (i >= 0 && i < nilai.length) { nilai[i][0] = u.nilai; ada = true; }
      });
      if (ada) t2.sheet.getRange(2, kolom + 1, nilai.length, 1).setValues(nilai);
    });
    catatTulisTabel_(t2);
  });
  try { PropertiesService.getScriptProperties().setProperty(CACHE_BACA_REV_PROP_, revBaruCacheBaca_()); } catch (e) { /* cache gagal = abaikan */ }
  hasil.diubah = true;
  return hasil;
}

/** Laporkan hasil isiLinkTemuan_ ke log eksekusi. */
function laporkanLinkTemuan_(h, uji) {
  console.log('=== link temuan (header_id / realisasi_id / tim_id): ' + (h.diubah ? 'DITULIS' : uji ? 'UJI (tidak menulis)' : 'TIDAK ADA PERUBAHAN') + ' ===');
  console.log('total ' + h.total + ' | header_id kosong ' + h.headerKosong + ' (bisa diisi ' + h.headerIsi + ', kode tak ada ' + h.headerTakAda + ')' +
    ' | realisasi_id kosong ' + h.realisasiKosong + ' (bisa diisi ' + h.realisasiIsi + ', kode tak ada ' + h.realisasiTakAda + ')' +
    ' | tim_id kosong ' + h.timKosong + ' (bisa diisi ' + h.timIsi + ', tim tak ada ' + h.timTakAda + ')' + ' | diubah ' + h.jumlahUbah);
  h.contoh.forEach(function (c) { console.log('LEWAT ' + c); });
  if (!h.diubah && h.jumlahUbah) console.log('Jalankan ADMIN_isiLinkTemuan() (tanpa uji) untuk menulis.');
  return h;
}

/** Admin (Ketua): pratinjau pengisian header_id / realisasi_id / tim_id temuan. Tidak menulis. */
function ADMIN_cekLinkTemuan() {
  pastikanPemilik_();
  return laporkanLinkTemuan_(isiLinkTemuan_({ uji: true }), true);
}

/** Admin (Ketua): isi header_id / realisasi_id / tim_id yang kosong dari kode_header / kode_realisasi / nama tim. */
function ADMIN_isiLinkTemuan() {
  pastikanPemilik_();
  return laporkanLinkTemuan_(isiLinkTemuan_({}), false);
}

/**
 * Isi / betulkan `tim_tindak_lanjut_id` db_temuan_inspeksi dari nama tim (db_Tim) untuk baris yang sudah ber-status WO.
 * opsi { uji: true } = hitung saja, tidak menulis. Nama tim yang tidak ada di db_Tim / kosong DILEWATI (dilaporkan),
 * bukan dikarang. Sekalian dihitung kolom turunan yang kosong pada baris itu (section_id, jenis_temuan_id, gardu).
 * -> { total, berStatusWo, cocok, terisi, diperbaiki, tanpaTim, tanpaMaster, sectionKosong, jenisKosong, garduKosong,
 *      jumlahUbah, diubah, contoh: [teks], gandaMaster: [teks] }
 */
function isiTimTindakLanjutIdTemuan_(opsi) {
  opsi = opsi || {};
  var m = petaTimTindakLanjutWo_(), t = tabelTemuanWo_();
  var dariUser = petaTimDariUserWo_(), petaId = {};
  Object.keys(m.peta).forEach(function (k) { petaId[m.peta[k].timId] = m.peta[k].nama; });
  var hasil = { total: t.rows.length, berStatusWo: 0, cocok: 0, terisi: 0, diperbaiki: 0, tanpaTim: 0, tanpaMaster: 0, bisaDariUser: 0,
    sectionKosong: 0, jenisKosong: 0, garduKosong: 0, jumlahUbah: 0, diubah: false, contoh: [], gandaMaster: m.ganda };
  var catat = function (teks) { if (hasil.contoh.length < 20) hasil.contoh.push(teks); };
  var ubah = [];
  t.rows.forEach(function (r) {
    if (!teksWo_(r.status_wo)) return;   // belum diteruskan: bukan urusan WO
    hasil.berStatusWo++;
    if (!teksWo_(r.section_id)) hasil.sectionKosong++;
    if (!teksWo_(r.jenis_temuan_id)) hasil.jenisKosong++;
    if (teksWo_(r.objek_inspeksi) === 'Gardu' && !teksWo_(r.gardu_id) && !teksWo_(r.no_gardu)) hasil.garduKosong++;
    var kode = teksWo_(r.kode_temuan), nama = teksWo_(r.tim_tindak_lanjut), lama = teksWo_(r.tim_tindak_lanjut_id);
    if (!nama) { hasil.tanpaTim++; catat('baris ' + r._baris + ': ' + kode + ' tanpa nama tim (isi nama tim dulu)'); return; }
    var tim = m.peta[kunciNama_(nama)];
    if (!tim) {
      hasil.tanpaMaster++;
      // nama tim tidak sah (mis. hanya "ROW" / "Yandal"): telusuri pemiliknya dari kolom user, sekadar dilaporkan
      var u = timDariUserWo_(r, dariUser, petaId);
      if (u) { hasil.bisaDariUser++; catat('baris ' + r._baris + ': ' + kode + ' tim "' + nama + '" -> bisa ditelusuri dari ' + u.sumber + ' = ' + u.user + ' (tim "' + u.nama + '")'); }
      else catat('baris ' + r._baris + ': ' + kode + ' tim "' + nama + '" tidak ada di db_Tim');
      return;
    }
    if (lama === tim.timId) { hasil.cocok++; return; }
    if (lama) hasil.diperbaiki++; else hasil.terisi++;
    ubah.push({ baris: Number(r._baris), id: tim.timId });
  });
  hasil.jumlahUbah = ubah.length;
  if (opsi.uji || !ubah.length) return hasil;
  denganLock_(function () {
    var t2 = tabelTemuanWo_();   // baca ulang di dalam lock: baris bisa berubah sejak pembacaan di atas
    var kol = t2.header.indexOf('tim_tindak_lanjut_id');
    if (kol === -1) throw new SisiError_('KOLOM_TIDAK_ADA', 'tim_tindak_lanjut_id');
    if (!t2.rows.length) return;
    var nilai = t2.sheet.getRange(2, kol + 1, t2.rows.length, 1).getValues();
    ubah.forEach(function (u) {
      var i = u.baris - 2;
      if (i >= 0 && i < nilai.length) nilai[i][0] = u.id;
    });
    t2.sheet.getRange(2, kol + 1, nilai.length, 1).setValues(nilai);
    catatTulisTabel_(t2);
  });
  try { PropertiesService.getScriptProperties().setProperty(CACHE_BACA_REV_PROP_, revBaruCacheBaca_()); } catch (e) { /* cache gagal = abaikan */ }
  hasil.diubah = true;
  return hasil;
}

/** Laporkan hasil isiTimTindakLanjutIdTemuan_ ke log eksekusi. */
function laporkanTimWo_(h, uji) {
  console.log('=== tim WO: ' + (h.diubah ? 'DITULIS' : uji ? 'UJI (tidak menulis)' : 'TIDAK ADA PERUBAHAN') + ' ===');
  console.log('total ' + h.total + ' | ber-status WO ' + h.berStatusWo + ' | cocok ' + h.cocok + ' | terisi ' + h.terisi +
    ' | diperbaiki ' + h.diperbaiki + ' | tanpa nama tim ' + h.tanpaTim + ' | tidak ada di db_Tim ' + h.tanpaMaster + ' | diubah ' + h.jumlahUbah);
  console.log('kolom turunan kosong: section_id ' + h.sectionKosong + ' | jenis_temuan_id ' + h.jenisKosong + ' | gardu ' + h.garduKosong);
  console.log('nama tim tidak sah yang bisa ditelusuri dari kolom user (dimulai_oleh / diselesaikan_oleh / diteruskan_oleh): ' + h.bisaDariUser);
  h.gandaMaster.forEach(function (c) { console.log('NAMA TIM GANDA ' + c); });
  h.contoh.forEach(function (c) { console.log('LEWAT ' + c); });
  if (!h.diubah && h.jumlahUbah) console.log('Jalankan ADMIN_isiTimWo() (tanpa uji) untuk menulis.');
  return h;
}

/** Admin (Ketua): pratinjau perbaikan tim WO. Tidak menulis apa pun. */
function ADMIN_cekTimWo() {
  pastikanPemilik_();
  return laporkanTimWo_(isiTimTindakLanjutIdTemuan_({ uji: true }), true);
}

/** Admin (Ketua): isi / betulkan tim_tindak_lanjut_id, lalu bereskan section_id temuan yang kosong. */
function ADMIN_isiTimWo() {
  pastikanPemilik_();
  var h = laporkanTimWo_(isiTimTindakLanjutIdTemuan_({}), false);
  var s = isiSectionIdTemuan_({});
  console.log('=== section_id temuan: ' + (s.diubah ? 'DITULIS' : 'TIDAK ADA PERUBAHAN') + ' | terisi ' + s.terisi +
    ' | diperbaiki ' + s.diperbaiki + ' | diubah ' + s.jumlahUbah + ' ===');
  h.section = s;
  return h;
}

/**
 * 1 Des 2026 (permintaan Master Guswan): daftar pemetaan section LAMA (data migrasi v1) -> section db_Jaringan aktif.
 * Dipakai ADMIN_perbaikiSectionTemuan() TANPA argumen. MENAMBAH PERBAIKAN BARU = tambah satu baris di daftar ini
 * (penyulang, lama, baru) lalu jalankan lagi fungsi yang sama; tidak perlu membuat fungsi baru.
 * Aturan: `lama` = teks section persis di baris temuan (boleh beda huruf besar/kecil & spasi), `baru` = nama
 * section di db_Jaringan AKTIF untuk penyulang itu. Baris yang tidak cocok pemetaan tidak disentuh, dan pemetaan
 * yang `baru`-nya tidak ada di master dilaporkan LEWAT (tidak menulis).
 */
var PETA_SECTION_LAMA_ = [
  // penyulang | section lama (v1) | section sekarang
  { penyulang: 'Palas', lama: 'PMT Palas - LBS Delas', baru: 'PMT Palas - ACR Palas' },
  { penyulang: 'Palas', lama: 'LBS Bedengung - ACR Bedengung - LBS Irat', baru: 'LBS Bedengung - ACR Bedengung' }
];

/**
 * 1 Des 2026 (permintaan Master Guswan): betulkan NAMA section baris temuan lama (migrasi v1) yang tidak ada di
 * db_Jaringan — sekaligus mengisi section_id-nya. Pemetaan eksplisit, bukan tebakan:
 *   ADMIN_perbaikiSectionTemuan({ uji: true })   -> pakai PETA_SECTION_LAMA_ di atas
 *   opsi { peta: [{ penyulang: 'Palas', lama: '...', baru: '...' }] } -> pakai daftar lain (menimpa daftar bawaan)
 * `baru` harus nama section yang ADA di db_Jaringan aktif untuk penyulang itu; baris yang tidak cocok pemetaan
 * tidak disentuh. Pencocokan pakai kunciNama_ (tanpa beda huruf besar/kecil, spasi dirapatkan).
 * Sesudah menulis: WO_REV naik (catatTulisTabel_) dan cache jawaban baca web dibuang.
 * -> { uji, total, ubah, diubah, lewat: [{peta, alasan}], contoh: [teks] }
 */
function perbaikiSectionTemuan_(opsi) {
  opsi = opsi || {};
  var peta = (opsi.peta && opsi.peta.length) ? opsi.peta : PETA_SECTION_LAMA_;
  if (!peta.length) throw new SisiError_('FIELD_WAJIB', 'PETA_SECTION_LAMA_ kosong / opsi.peta');
  var mst = petaSectionRekap_(), t = tabelTemuanWo_();
  var hasil = { uji: !!opsi.uji, total: t.rows.length, ubah: 0, diubah: false, lewat: [], contoh: [] };
  // siapkan tujuan tiap pemetaan: { penyulang, lama (kunci), baru (nama baku), id }
  var rencana = peta.map(function (p) {
    var id = mst.idNama[kunciNama_(p.penyulang) + '|' + kunciNama_(p.baru)] || '';
    if (!id) hasil.lewat.push({ peta: p, alasan: 'section "' + p.baru + '" tidak ada di db_Jaringan aktif penyulang ' + p.penyulang });
    return { penyulang: kunciNama_(p.penyulang), lama: kunciNama_(p.lama), baru: p.baru, id: id };
  }).filter(function (r) { return r.id; });
  var ubah = [];   // [{ baris, section, id }]
  t.rows.forEach(function (r) {
    var peny = kunciNama_(r.penyulang), sec = kunciNama_(r.section);
    var p = rencana.filter(function (x) { return x.penyulang === peny && x.lama === sec; })[0];
    if (!p) return;
    if (teksWo_(r.section) === teksWo_(p.baru) && teksWo_(r.section_id) === p.id) return;   // sudah benar
    ubah.push({ baris: Number(r._baris), section: p.baru, id: p.id });
  });
  hasil.ubah = ubah.length;
  if (hasil.contoh.length < 20) rencana.forEach(function (p) { hasil.contoh.push(p.baru + ' -> ' + p.id); });
  if (opsi.uji || !ubah.length) return hasil;
  denganLock_(function () {
    var t2 = tabelTemuanWo_();
    var ks = t2.header.indexOf('section'), ki = t2.header.indexOf('section_id');
    if (ks === -1 || ki === -1) throw new SisiError_('KOLOM_TIDAK_ADA', 'section / section_id');
    if (!t2.rows.length) return;
    var nilaiS = t2.sheet.getRange(2, ks + 1, t2.rows.length, 1).getValues();
    var nilaiI = t2.sheet.getRange(2, ki + 1, t2.rows.length, 1).getValues();
    ubah.forEach(function (u) {
      var i = u.baris - 2;
      if (i < 0 || i >= nilaiS.length) return;
      nilaiS[i][0] = u.section; nilaiI[i][0] = u.id;
    });
    t2.sheet.getRange(2, ks + 1, nilaiS.length, 1).setValues(nilaiS);
    t2.sheet.getRange(2, ki + 1, nilaiI.length, 1).setValues(nilaiI);
    catatTulisTabel_(t2);
  });
  try { PropertiesService.getScriptProperties().setProperty(CACHE_BACA_REV_PROP_, revBaruCacheBaca_()); } catch (e) { /* cache gagal = abaikan */ }
  hasil.diubah = true;
  return hasil;
}

/** Admin (Master Guswan): jalankan perbaikiSectionTemuan_ dan laporkan di log. */
function ADMIN_perbaikiSectionTemuan(opsi) {
  pastikanPemilik_();
  opsi = opsi || {};
  var h = perbaikiSectionTemuan_(opsi);
  console.log('=== perbaiki section temuan: ' + (h.diubah ? 'DITULIS' : h.uji ? 'UJI (tidak menulis)' : 'TIDAK ADA PERUBAHAN') +
    ' | peta ' + ((opsi.peta && opsi.peta.length) ? 'dari argumen' : 'bawaan PETA_SECTION_LAMA_') + ' ===');
  console.log('total ' + h.total + ' baris | akan diubah ' + h.ubah);
  h.contoh.forEach(function (c) { console.log('PETA ' + c); });
  h.lewat.forEach(function (x) { console.log('LEWAT ' + x.alasan); });
  if (!h.diubah && h.ubah) console.log('Jalankan ulang tanpa uji untuk menulis.');
  return h;
}

/** Batas item getRincianTemuan_ (satu popup rincian; lebih dari ini = terpotong, filter diperkecil). */
var RINCIAN_TEMUAN_MAKS_ = 1000;

/**
 * 26 Nov 2026 getRincianTemuan { dari?, sampai?, objek?, penyulang?, section?, jenisTemuan? } (menu OPS_PETA_TEMUAN, baca saja):
 * temuan satuan untuk popup rincian Rekap Temuan. jenisTemuan = nama jenis dipisah "|" (kosong = semua). Bentuk item sama dengan getPetaTemuan_
 * (woKeHp_ + wo.ganda) ditambah satuan, supaya tombol Teruskan memakai aturan penerusan yang ada. Jumlah sama dengan baris getRekapJenisTemuan_.
 *   -> { items: [...], total, terpotong, tim: daftar tim tujuan (sama dengan getWoAdmin_) }
 */
function getRincianTemuan_(sesi, data) {
  wajibAdminWo_(sesi);
  var d = validasi_(data, {
    dari: { tipe: 'tanggal' }, sampai: { tipe: 'tanggal' },
    objek: { tipe: 'teks', maks: 20 }, penyulang: { tipe: 'teks', maks: 120 }, section: { tipe: 'teks', maks: 200 },
    sectionId: { tipe: 'teks', maks: 40 },
    jenisTemuan: { tipe: 'teks', maks: 4000 }
  });
  var jenis = d.jenisTemuan ? String(d.jenisTemuan).split('|').map(function (x) { return x.trim(); }).filter(function (x) { return x; }) : [];
  var mst = petaSectionRekap_();
  var rowsTl = tabelTlWo_().rows, rowsG = rowsGandaWo_(), tlPer = perTemuanWo_(rowsTl), gPer = perTemuanWo_(rowsG), satuan = petaSatuanJenisTemuan_();
  var cocok = tabelTemuanWo_().rows.map(function (t) { return { t: t, tgl: tglInsJar_(t) }; }).filter(function (x) {
    var t = x.t, nama = teksWo_(t.jenis_temuan);
    if (!nama || !teksWo_(t.section) || temuanBatalWo_(t)) return false;
    if ((d.dari && x.tgl < d.dari) || (d.sampai && x.tgl > d.sampai)) return false;
    if (d.objek && objekTemuanRekap_(t) !== d.objek) return false;
    // 1 Des 2026: sama dengan pengelompokan rekap (penyulang + section_id); nama baku master dipakai, jadi
    // baris yang teks section-nya variasi tetap ikut sel yang sama dan jumlah popup = angka sel.
    if (d.penyulang && kunciNama_(t.penyulang) !== kunciNama_(d.penyulang)) return false;
    if (d.section || d.sectionId) {
      var sBaris = sectionRekap_(mst, t.penyulang, t.section, t.section_id);
      if (d.sectionId) { if (sBaris.id !== d.sectionId) return false; }
      else if (kunciNama_(sBaris.section) !== kunciNama_(d.section)) return false;
    }
    return !jenis.length || jenis.indexOf(nama) !== -1;
  }).sort(function (a, b) { return a.tgl < b.tgl ? 1 : a.tgl > b.tgl ? -1 : b.t._baris - a.t._baris; });
  var maks = RINCIAN_TEMUAN_MAKS_;
  return {
    total: cocok.length, terpotong: cocok.length > maks, tim: timTujuanWo_(),
    items: cocok.slice(0, maks).map(function (x) {
      var id = String(x.t.temuan_id), o = woKeHp_(x.t, tlPer[id]);
      o.wo.ganda = (gPer[id] || []).some(gandaAktifWo_);
      o.satuan = satuan[teksWo_(x.t.jenis_temuan)] || '';
      o.jumlah = jumlahTemuan_(x.t);   // 3 Des 2026: volume temuan (kolom jumlah, kosong = 1), sama dengan angka rekap
      return o;
    })
  };
}

function getFotoPetaTemuan_(sesi, data) {
  wajibAdminWo_(sesi);
  return fotoWoAdmin_(data);
}

function fotoWoAdmin_(data) {
  var d = validasi_(data, {
    temuanId: { tipe: 'uuid', wajib: true },
    tlId: { tipe: 'uuid' },
    slot: { tipe: 'pilihan', wajib: true, pilihan: Object.keys(INSJAR_FOTO_).concat(Object.keys(WO_SLOT_)) },
    ukuran: { tipe: 'pilihan', pilihan: ['KECIL', 'PENUH'] }
  });
  var t = temuanWo_(tabelTemuanWo_().rows, d.temuanId);
  if (INSJAR_FOTO_[d.slot]) return jawabFotoDriveWo_(teksWo_(t[INSJAR_FOTO_[d.slot] + '_file_id']), d.slot, d.ukuran, { temuanId: String(d.temuanId) });
  if (!d.tlId) throw new SisiError_('FIELD_WAJIB', 'tlId');
  var r = tabelTlWo_().rows.filter(function (x) { return String(x.tl_id) === String(d.tlId); })[0];
  if (!r || String(r.temuan_id) !== String(t.temuan_id)) throw new SisiError_('DATA_TIDAK_DITEMUKAN', 'pekerjaan');
  return jawabFotoDriveWo_(teksWo_(r[WO_SLOT_[d.slot] + '_file_id']), d.slot, d.ukuran, { temuanId: String(d.temuanId), tlId: String(d.tlId) });
}

/** Jawaban satu foto Drive privat: KECIL = thumbnail (belum ada = penuh), PENUH = file asli. [isi] = kunci tambahan. */
function jawabFotoDriveWo_(fileId, slot, ukuran, isi) {
  if (!fileId) throw new SisiError_('FOTO_TIDAK_ADA', slot);
  var file;
  try { file = DriveApp.getFileById(fileId); } catch (e) { throw new SisiError_('FOTO_TIDAK_ADA', slot); }
  var o = Object.assign({ slot: slot, mime: 'image/jpeg' }, isi);
  if (ukuran !== 'PENUH') {
    try {
      var th = file.getThumbnail(), b = th && th.getBytes ? th.getBytes() : null;
      if (b && b.length) return Object.assign(o, { kecil: true, ukuranByte: b.length, data: Utilities.base64Encode(b) });
    } catch (eT) { /* thumbnail belum ada: penuh */ }
  }
  if (String(file.getMimeType() || '').indexOf('image/') !== 0) throw new SisiError_('FOTO_TIDAK_VALID', 'mime');
  var bytes = file.getBlob().getBytes();
  return Object.assign(o, { kecil: false, ukuranByte: bytes.length, data: Utilities.base64Encode(bytes) });
}

/** Teruskan WO ke tim (juga untuk memindah WO TERKIRIM ke tim lain). WO yang sudah dimulai / selesai ditolak. */
function teruskanWo_(sesi, data) {
  wajibAdminWo_(sesi);
  return kirimWoKeTim_(sesi, data, false);
}

/**
 * v1.0.18 (permintaan Master Guswan 22 Okt 2026): Pindah Tim TO (menu OPS_PINDAH_TIM_TO). Hanya WO TERKIRIM (belum dimulai tim)
 * yang dipindah ke tim lain. Penerusan WO (teruskanWo) tidak lagi memindah WO terkirim: tab Terkirim di sana hanya lihat.
 */
function pindahWo_(sesi, data) {
  wajibAdminWo_(sesi);
  return kirimWoKeTim_(sesi, data, true);
}

/** v1.0.18: daftar Pindah Tim TO = WO TERKIRIM (isi sama getWoAdmin). */
function getWoPindah_(sesi, data) {
  wajibAdminWo_(sesi);
  // v1.0.58: hanya status SEMUA (sinkron lokal HP, disaring di perangkat) yang lolos; selain itu dipaksa TERKIRIM seperti dulu
  var d = data || {};
  return getWoAdmin_(sesi, d.status === 'SEMUA' ? d : Object.assign({}, d, { status: 'TERKIRIM' }));
}

/** v1.0.18: foto temuan / tiang di layar Pindah Tim TO (isi sama getFotoWoAdmin). */
function getFotoWoPindah_(sesi, data) {
  wajibAdminWo_(sesi);
  return fotoWoAdmin_(data);
}

/** Teruskan (Penerusan WO) atau pindah (Pindah Tim TO) satu WO ke tim aktif. [pindahSaja] = mode Pindah Tim TO. */
function kirimWoKeTim_(sesi, data, pindahSaja) {
  var d = validasi_(data, {
    temuanId: { tipe: 'uuid', wajib: true },
    timId: { tipe: 'teks', wajib: true, maks: 60 },
    catatan: { tipe: 'teks', maks: 300, multiBaris: true, maksBaris: 5 },
    revision: { tipe: 'angka', wajib: true, bulat: true, min: 0 }
  });
  var jawab = denganLock_(function () {
    var tt = tabelTemuanWo_();
    var t = temuanWo_(tt.rows, d.temuanId);
    var s = teksWo_(t.status_wo);
    if (s === WO_STATUS_.kerja) throw new SisiError_('WO_SUDAH_DIMULAI', teksWo_(t.kode_temuan));
    if (s === WO_STATUS_.selesai) throw new SisiError_('WO_SUDAH_SELESAI', teksWo_(t.kode_temuan));
    // v1.0.17: kiriman ulang antrean HP sesudah timeout (WO sudah TERKIRIM ke tim + catatan yang sama) = berhasil
    if (Number(t.revision) !== d.revision && s === WO_STATUS_.kirim && String(t.tim_tindak_lanjut_id || '') === String(d.timId) &&
        (d.catatan === undefined || d.catatan === teksWo_(t.catatan_admin))) {
      return { temuanId: String(d.temuanId), revision: Number(t.revision) || 1, pindah: false, duplikat: true, temuan: woKeHp_(t, []) };
    }
    if (Number(t.revision) !== d.revision) throw new SisiError_('KONFLIK_REVISION', d.temuanId);
    if (gandaTemuanWo_(rowsGandaWo_(), d.temuanId).some(gandaAktifWo_)) throw new SisiError_('WO_GANDA_MENUNGGU', teksWo_(t.kode_temuan));
    var tim = timTujuanWo_().filter(function (x) { return x.timId === String(d.timId); })[0];
    if (!tim) throw new SisiError_('TIM_TIDAK_VALID', d.timId);
    // 10 Des 2026 (Ketua): saat diteruskan, nama + jenis tim wajib ada (tidak boleh kosong di temuan)
    if (!String(tim.nama || '').trim() || !String(tim.jenis || '').trim()) throw new SisiError_('TIM_TIDAK_LENGKAP', d.timId);
    var pindah = s === WO_STATUS_.kirim && String(t.tim_tindak_lanjut_id) !== tim.timId;
    if (pindahSaja && s !== WO_STATUS_.kirim) throw new SisiError_('WO_BELUM_DITERUSKAN', teksWo_(t.kode_temuan));
    if (pindah && !pindahSaja) throw new SisiError_('WO_PINDAH_DI_MENU_PINDAH', teksWo_(t.kode_temuan));
    var sekarang = sekarangIso_();
    var u = {
      status: WO_TEMUAN_STATUS_.progress, status_wo: WO_STATUS_.kirim,
      tim_tindak_lanjut: tim.nama, jenis_tim_tindak_lanjut: tim.jenis, tim_tindak_lanjut_id: tim.timId,
      catatan_admin: d.catatan !== undefined ? d.catatan : teksWo_(t.catatan_admin),
      diteruskan_oleh: sesi.username || sesi.userId, waktu_diteruskan: sekarang,
      timestamp_update: sekarang, diubah_oleh: sesi.userId
    };
    var rev = ubahBaris_(tt, 'temuan_id', d.temuanId, u, d.revision);
    var baru = Object.assign({}, t, u, { revision: rev });
    if (String(t.tim_tindak_lanjut_id || '') !== tim.timId) catatRiwayatWo_(t, tim, pindah ? 'PINDAH' : 'TERUSKAN', sesi);   // v1.0.16
    auditLog_(sesi, pindah ? 'WO_PINDAH' : 'WO_TERUSKAN', teksWo_(t.kode_temuan),
      (pindah ? teksWo_(t.tim_tindak_lanjut) + ' -> ' : '') + tim.nama, 'MOBILE', headerTabel_('AUTH_SHEET_ID', 'log_Audit'));
    return { temuanId: String(d.temuanId), revision: rev, pindah: pindah, temuan: woKeHp_(baru, []) };
  }, 20000);
  return jawab;
}

/** Tarik WO TERKIRIM kembali ke admin (belum dimulai tim). */
function tarikWo_(sesi, data) {
  wajibAdminWo_(sesi);
  var d = validasi_(data, { temuanId: { tipe: 'uuid', wajib: true }, revision: { tipe: 'angka', wajib: true, bulat: true, min: 0 } });
  return denganLock_(function () {
    var tt = tabelTemuanWo_();
    var t = temuanWo_(tt.rows, d.temuanId);
    var s = teksWo_(t.status_wo);
    if (s === WO_STATUS_.kerja) throw new SisiError_('WO_SUDAH_DIMULAI', teksWo_(t.kode_temuan));
    if (s === WO_STATUS_.selesai) throw new SisiError_('WO_SUDAH_SELESAI', teksWo_(t.kode_temuan));
    // v1.0.17: kiriman ulang antrean HP sesudah timeout (WO sudah ditarik, revisi HP tertinggal) = berhasil
    if (s !== WO_STATUS_.kirim && Number(t.revision) !== d.revision) {
      return { temuanId: String(d.temuanId), revision: Number(t.revision) || 1, duplikat: true, temuan: woKeHp_(t, []) };
    }
    if (s !== WO_STATUS_.kirim) throw new SisiError_('WO_BELUM_DITERUSKAN', teksWo_(t.kode_temuan));
    if (Number(t.revision) !== d.revision) throw new SisiError_('KONFLIK_REVISION', d.temuanId);
    if (gandaTemuanWo_(rowsGandaWo_(), d.temuanId).some(gandaAktifWo_)) throw new SisiError_('WO_GANDA_MENUNGGU', teksWo_(t.kode_temuan));
    var u = {
      status: WO_TEMUAN_STATUS_.tugas, status_wo: '', tim_tindak_lanjut: '', jenis_tim_tindak_lanjut: '', tim_tindak_lanjut_id: '',
      diteruskan_oleh: '', waktu_diteruskan: '', timestamp_update: sekarangIso_(), diubah_oleh: sesi.userId
    };
    var rev = ubahBaris_(tt, 'temuan_id', d.temuanId, u, d.revision);
    catatRiwayatWo_(t, null, 'TARIK', sesi);   // v1.0.16
    auditLog_(sesi, 'WO_TARIK', teksWo_(t.kode_temuan), teksWo_(t.tim_tindak_lanjut), 'MOBILE', headerTabel_('AUTH_SHEET_ID', 'log_Audit'));
    return { temuanId: String(d.temuanId), revision: rev, temuan: woKeHp_(Object.assign({}, t, u, { revision: rev }), []) };
  }, 20000);
}

/* ===== konfigurasi ===== */

function cekKonfigWo_(c) {
  var masalah = 0;
  var ok = function (p) { console.log('  [OK]          ' + p); };
  var perhatian = function (p) { masalah++; console.warn('  [PERHATIAN]   ' + p); };
  console.log('');
  console.log('--- WO Tindak Lanjut Temuan (db_temuan_tindak_lanjut) ---');
  if (!c.TEMUAN_SHEET_ID) { console.log('  [DILEWATI]    TEMUAN_SHEET_ID kosong'); return 0; }
  try {
    var t = tabel_('TEMUAN_SHEET_ID', WO_TL_SHEET_), hk = TEMUAN_HEADER_[WO_TL_SHEET_];
    var beda = bedaStruktur_(t.header.slice(0, hk.length), hk);
    if (beda.length) perhatian(WO_TL_SHEET_ + ': STRUKTUR BEDA -> ' + beda.slice(0, 5).join(' | ') + ' (jalankan ADMIN_siapkanSheetInsJar)');
    else ok(WO_TL_SHEET_ + ' (' + t.rows.length + ' baris)');
  } catch (e) { perhatian(WO_TL_SHEET_ + ': ' + (e.kode === 'SHEET_TIDAK_ADA' ? 'belum ada (jalankan ADMIN_siapkanSheetInsJar)' : (e.kode || e.message))); }
  try {
    var menu = tabel_('MASTER_SHEET_ID', 'db_Menu').rows.map(function (x) { return String(x.menu_kode).trim(); });
    [WO_MENU_.admin, WO_MENU_.tim, WO_MENU_.ganda].forEach(function (m) {
      if (menu.indexOf(m) === -1) perhatian('menu ' + m + ' belum ada di db_Menu (impor docs/db_Menu.tsv)');
      else ok('menu ' + m + ' ada di db_Menu');
    });
    [WO_RIWAYAT_SHEET_, WO_GANDA_SHEET_].forEach(function (n) {   // v1.0.16
      if (!tabelOpsiWo_(n)) perhatian(n + ' belum ada (jalankan ADMIN_siapkanSheetInsJar): WO ganda / WO dipindah belum dikenali');
      else ok(n + ' ada');
    });
    var tim = timTujuanWo_();
    if (!tim.length) perhatian('belum ada tim aktif ROW / HARTEK / YANDAL di db_Tim (tujuan WO)');
    else ok('tim tujuan WO: ' + tim.length);
  } catch (eM) { perhatian('db_Menu / db_Tim: ' + (eM.kode || eM.message)); }
  return masalah;
}
