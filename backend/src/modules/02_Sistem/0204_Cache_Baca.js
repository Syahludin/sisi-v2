/**
 * v1.0.36 (optimasi kecepatan web admin): jawaban endpoint BACA dari website disimpan di CacheService, jadi pembacaan
 * ulang tidak membuka Sheets (±0,2 dtk, dulu 1-5 dtk). Hanya platform WEB dan endpoint bertanda `cache: true`.
 *   kunci   = revisi data + userId (jawaban bergantung peran / akses, mis. bisaUbah) + action + sha256(data)
 *   revisi  = Script Property CACHE_BACA_REV, naik setiap endpoint TULIS berhasil (kecuali menu petugas yang tidak
 *             mengubah data yang dicache: ROW, Hartek, Inspeksi Jaringan, Laporan UP3 / UIW punya ringkasan sendiri)
 *   umur    = 5 menit: perubahan dari pemicu / editor (tanpa endpoint) paling lambat terlihat 5 menit
 * Jawaban dipecah per 90 KB (batas CacheService 100 KB per kunci), maks 900 KB; lebih besar = tidak dicache.
 * Gagal baca / tulis cache = diabaikan (endpoint tetap jalan normal).
 */
var CACHE_BACA_REV_PROP_ = 'CACHE_BACA_REV';
var CACHE_BACA_DETIK_ = 300;
var CACHE_BACA_POTONG_ = 90000;
var CACHE_BACA_MAKS_ = 10;
// menu tulis yang TIDAK mengubah data endpoint bertanda cache
var CACHE_BACA_BEBAS_ = ['ROW_EKSEKUSI', 'OPS_HARTEK_INPUT', 'OPS_INSJAR_INPUT', 'OPS_LAP_UP3', 'OPS_LAP_UIW', 'OPS_GASPOL_UP3'];   // v1.0.44: kirim GASPOL menulis spreadsheet GASPOL saja

function revCacheBaca_() { return PropertiesService.getScriptProperties().getProperty(CACHE_BACA_REV_PROP_) || '0'; }

/** Revisi baru yang selalu berbeda (dua tulis di milidetik yang sama tetap membuang cache). */
function revBaruCacheBaca_() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

/** Sesudah endpoint tulis berhasil: revisi naik = semua jawaban tersimpan kedaluwarsa. */
function catatTulisCacheBaca_(ep) {
  if (!ep || !ep.tulis || CACHE_BACA_BEBAS_.indexOf(ep.menu) !== -1) return;
  try { PropertiesService.getScriptProperties().setProperty(CACHE_BACA_REV_PROP_, revBaruCacheBaca_()); }
  catch (e) { try { console.warn('catatTulisCacheBaca_: ' + e.message); } catch (x) { /* abaikan */ } }
}

/** Editor: buang semua jawaban tersimpan (mis. sesudah mengubah sheet manual). */
function ADMIN_bersihkanCacheBaca() {
  pastikanPemilik_();
  PropertiesService.getScriptProperties().setProperty(CACHE_BACA_REV_PROP_, revBaruCacheBaca_());
  hapusSemuaJawabanGarduMysql_();   // v1.0.38: jawaban jadi gardu di MySQL ikut dibuang
  console.log('Cache baca website dibuang.');
}

/**
 * 1 Des 2026 (permintaan Master Guswan): versi WEB dari ADMIN_bersihkanCacheBaca — tombol di halaman Pengaturan,
 * supaya data sheet yang diedit manual langsung terbaca tanpa membuka editor Apps Script.
 * Hanya peran web (ADMIN / ADMIN_ES / SUPER); rem 60 detik per akun supaya tidak dipakai berulang
 * (setiap pembersihan memaksa semua pembacaan web menghitung ulang dari Sheet). Dicatat di log_Audit.
 * -> { revisi, waktu, oleh }
 */
function bersihkanCacheBacaWeb_(sesi, data, platform) {
  if (platform !== 'WEB') throw new SisiError_('AKSES_DITOLAK', 'bersihkan cache hanya dari website');
  var role = String((sesi && sesi.role) || '');
  if (role !== 'ADMIN' && role !== 'ADMIN_ES' && role !== 'SUPER') throw new SisiError_('AKSES_DITOLAK', 'bersihkan cache khusus admin');
  var rem = null, kunci = 'bcbweb:' + String((sesi && sesi.userId) || '');
  try {
    rem = CacheService.getScriptCache();
    if (rem.get(kunci)) throw new SisiError_('TERLALU_SERING', 'tunggu 60 detik');
    rem.put(kunci, '1', 60);
  } catch (e) {
    if (e && e.kode) throw e;   // rem cache gagal (bukan TERLALU_SERING) = lanjut saja
    rem = null;
  }
  var rev = revBaruCacheBaca_();
  PropertiesService.getScriptProperties().setProperty(CACHE_BACA_REV_PROP_, rev);
  hapusSemuaJawabanGarduMysql_();
  try { auditLog_(sesi, 'bersihkanCacheBaca', 'cache baca web', 'revisi ' + rev, 'WEB'); } catch (eA) { /* audit gagal = abaikan */ }
  return { revisi: rev, waktu: sekarangIso_(), oleh: (sesi && sesi.username) || '' };
}

/**
 * Jalankan fn() lewat cache. Hasil { isi, dariCache }. Tidak memenuhi syarat = langsung fn().
 */
function denganCacheBaca_(ep, nama, sesi, data, platform, fn) {
  if (!ep || !ep.cache || ep.tulis || platform !== 'WEB' || !sesi) return { isi: fn(), dariCache: false };
  var cache, kunci;
  try {
    cache = CacheService.getScriptCache();
    kunci = 'cb:' + revCacheBaca_() + ':' + String(sesi.userId || '').slice(0, 40) + ':' + nama + ':' + sha256Hex_(JSON.stringify(data)).slice(0, 24);
    var ada = ambilBagianCache_(cache, kunci);
    if (ada !== null) return { isi: ada, dariCache: true };
  } catch (e) { cache = null; }
  var isi = fn();
  if (cache) simpanBagianCache_(cache, kunci, isi, CACHE_BACA_DETIK_);
  return { isi: isi, dariCache: false };
}

/** Jawaban tersimpan (kepala = jumlah bagian, lalu bagian kunci:0..n-1), atau null. Galat cache dilempar ke pemanggil. */
function ambilBagianCache_(cache, kunci) {
  var kepala = cache.get(kunci);
  if (!kepala) return null;
  var n = Number(kepala);
  var bagian = [];
  for (var i = 0; i < n; i++) bagian.push(kunci + ':' + i);
  var semua = cache.getAll ? cache.getAll(bagian) : null;
  var teks = '';
  for (var j = 0; j < n; j++) {
    var b = semua ? semua[bagian[j]] : cache.get(bagian[j]);
    if (b === null || b === undefined) return null;
    teks += b;
  }
  return JSON.parse(teks);
}

/** Simpan jawaban per 90 KB (maks CACHE_BACA_MAKS_ bagian; lebih besar = tidak disimpan). Gagal = diabaikan. */
function simpanBagianCache_(cache, kunci, isi, detik) {
  try {
    var t = JSON.stringify(isi);
    var m = Math.ceil(t.length / CACHE_BACA_POTONG_);
    if (m > 0 && m <= CACHE_BACA_MAKS_) {
      var o = {};
      for (var k = 0; k < m; k++) o[kunci + ':' + k] = t.slice(k * CACHE_BACA_POTONG_, (k + 1) * CACHE_BACA_POTONG_);
      cache.putAll(o, detik);
      cache.put(kunci, String(m), detik);   // kepala terakhir: bagian sudah lengkap saat kepala terbaca
    }
  } catch (e) { /* jawaban terlalu besar / cache penuh: abaikan */ }
}

/**
 * Review Minggu 22 Nov 2026: jawaban baca HP yang sama untuk semua anggota satu tim (mis. getWoTim, 37% waktu server production)
 * disimpan per tim + tanggal + revisi data [revProp] (naik di setiap tulis tab sumbernya, catatTulisTabel_). Guard / validasi
 * WAJIB sudah dijalankan pemanggil sebelum ini. Revisi dibaca SEBELUM sheet: tulis di tengah baca = kunci lama, tidak terpakai lagi.
 */
function denganCacheTim_(nama, revProp, sesi, detik, fn) {
  var cache, kunci;
  try {
    cache = CacheService.getScriptCache();
    kunci = 'ct:' + nama + ':' + revTabel_(revProp) + ':' + sesi.jenisTim + ':' + sesi.timId + ':' + tanggalHariIniHartek_();
    var ada = ambilBagianCache_(cache, kunci);
    if (ada !== null) return ada;
  } catch (e) { cache = null; }
  var isi = fn();
  if (cache) simpanBagianCache_(cache, kunci, isi, detik);
  return isi;
}
