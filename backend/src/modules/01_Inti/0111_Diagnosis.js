/**
 * Laporan diagnosis dari HP (permintaan Master Guswan 25 Nov 2026): aplikasi yang keluar sendiri tanpa pesan (mis. Samsung seri S) tidak
 * bisa melapor saat kejadian, jadi HP menanyakan petugas saat dibuka lagi ("Kirim laporan?") lalu memanggil laporDiagnosis.
 *   - Satu baris per kejadian di tab log_Diagnosis (SiSi_Auth, dibuat bila belum ada).
 *   - Tanpa nama / user / koordinat / token: hanya info perangkat, alasan keluar, dan jejak peristiwa singkat dari HP.
 *   - Semua akun bersesi boleh melapor (tanpa menu). Rem: satu kejadian (kunci) hanya sekali, maks DIAG_MAKS_JAM_ per akun per jam.
 *     Rem memakai CacheService (tanpa membaca sheet); cache gagal = laporan tetap ditulis.
 */
var DIAG_SHEET_ = 'log_Diagnosis';
var DIAG_HEADER_ = ['Waktu Server', 'Waktu Kejadian', 'Peran', 'Platform', 'Model', 'Android', 'Versi App', 'Alasan Keluar', 'Jejak', 'Kunci'];
var DIAG_MAKS_JAM_ = 10;
var DIAG_DETIK_KUNCI_ = 21600;   // 6 jam (batas cache Apps Script)

function wajibSesiDiagnosis_(sesi) {
  if (!sesi || ROLE_VALID_().indexOf(sesi.role) === -1) throw new SisiError_('AKSES_DITOLAK', 'diagnosis');
}

/** Tab log_Diagnosis (dibuat bila belum ada). Header diubah orang = STRUKTUR_BERUBAH (tidak menulis ke kolom salah). */
function tabelDiagnosis_() {
  var ss = bukaSpreadsheet_(cfg_().AUTH_SHEET_ID);
  if (!ss.getSheetByName(DIAG_SHEET_)) ss.insertSheet(DIAG_SHEET_).getRange(1, 1, 1, DIAG_HEADER_.length).setValues([DIAG_HEADER_]);
  var t = headerTabel_('AUTH_SHEET_ID', DIAG_SHEET_);
  var beda = bedaStruktur_(t.header.slice(0, DIAG_HEADER_.length), DIAG_HEADER_);
  if (beda.length) throw new SisiError_('STRUKTUR_BERUBAH', DIAG_SHEET_ + ' ' + beda.slice(0, 3).join('; '));
  return t;
}

/** Rem per kejadian dan per akun per jam. Mengembalikan 'ok' / 'duplikat' / 'terlalu_sering'. Cache bermasalah = 'ok'. */
function remDiagnosis_(sesi, kunci) {
  try {
    var c = CacheService.getScriptCache();
    var kKejadian = 'diag:k:' + kunci, kJam = 'diag:n:' + sesi.userId + ':' + jamUkur_(Date.now());
    if (c.get(kKejadian)) return 'duplikat';
    var n = Number(c.get(kJam) || 0);
    if (n >= DIAG_MAKS_JAM_) return 'terlalu_sering';
    c.put(kKejadian, '1', DIAG_DETIK_KUNCI_);
    c.put(kJam, String(n + 1), 3600);
  } catch (e) { /* cache gagal: tetap diterima */ }
  return 'ok';
}

/**
 * laporDiagnosis { kunci, waktu?, model?, android?, versiApp?, alasan?, jejak? } -> { diterima, alasan? }
 * kunci = id kejadian dari HP (idempoten: kirim ulang setelah gagal jaringan tidak menggandakan baris).
 */
function laporDiagnosis_(sesi, data, platform) {
  wajibSesiDiagnosis_(sesi);
  var d = validasi_(data, {
    kunci: { tipe: 'teks', wajib: true, maks: 60 },
    waktu: { tipe: 'teks', maks: 40 },
    model: { tipe: 'teks', maks: 80 },
    android: { tipe: 'teks', maks: 40 },
    versiApp: { tipe: 'teks', maks: 40 },
    alasan: { tipe: 'teks', maks: 200 },
    jejak: { tipe: 'teks', maks: 3000, multiBaris: true, maksBaris: 60 }
  });
  var rem = remDiagnosis_(sesi, d.kunci);
  if (rem !== 'ok') return { diterima: false, alasan: rem };
  denganLock_(function () {
    tambahBanyak_(tabelDiagnosis_(), [{
      'Waktu Server': sekarangIso_(), 'Waktu Kejadian': d.waktu || '', Peran: sesi.role, Platform: platform || '', Model: d.model || '',
      Android: d.android || '', 'Versi App': d.versiApp || '', 'Alasan Keluar': d.alasan || '', Jejak: d.jejak || '', Kunci: d.kunci
    }]);
  }, 15000);
  return { diterima: true };
}

/** Setup dari editor (aman diulang): buat tab log_Diagnosis + header tebal, atau periksa headernya bila sudah ada. */
function ADMIN_siapkanLogDiagnosis() {
  pastikanPemilik_();
  var ss = bukaSpreadsheet_(cfg_().AUTH_SHEET_ID), sh = ss.getSheetByName(DIAG_SHEET_);
  if (!sh) {
    sh = ss.insertSheet(DIAG_SHEET_);
    sh.getRange(1, 1, 1, DIAG_HEADER_.length).setValues([DIAG_HEADER_]).setFontWeight('bold');
    sh.setFrozenRows(1);
    console.log(DIAG_SHEET_ + ' dibuat.');
    return 'dibuat';
  }
  tabelDiagnosis_();   // header berbeda = STRUKTUR_BERUBAH
  console.log(DIAG_SHEET_ + ' sudah ada, header sesuai.');
  return 'sudah ada';
}
