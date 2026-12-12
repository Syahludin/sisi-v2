/**
 * v0.81.0 (permintaan Master Guswan 10 Okt 2026): notifikasi update app. Versi backend DITULIS DI KODE dan WAJIB sama dengan
 * versi app (mobile/pubspec.yaml), dicek test. Deploy backend = server langsung memberi tahu HP lama untuk update.
 *
 * ping -> data.versi = { server, minimum, linkUnduh, catatan }. Semua jawaban proses_ juga membawa `versi` (server),
 * jadi HP yang sedang terbuka tahu kalau backend baru saja di-deploy.
 * HP: app < minimum = WAJIB update (tidak bisa ditutup); minimum <= app < server = update tersedia (boleh Nanti);
 *     app > server = server belum diperbarui (info).
 *
 * Script Properties (opsional):
 *   VERSI_APP_MINIMUM   x.y.z, kosong / tidak valid = versi server (default: app wajib sama dengan backend).
 *                       Lebih besar dari versi server = dipotong ke versi server.
 *   NOTIFIKASI_UPDATE_APP  'TIDAK' = HP TIDAK menampilkan "Update tersedia" / info server lama (hemat data petugas saat deploy harian);
 *                       wajib update (app < VERSI_APP_MINIMUM) tetap tampil, dan Cek Pembaruan manual di Pengaturan tetap jujur.
 *                       Kosong / selain TIDAK = notifikasi menyala (perilaku lama). Dibawa ping sebagai versi.notifikasi.
 *   TIANG_API_URL       https://<domain>/sisi-api[-staging] : alamat API tiang di Hostinger (HP menambah /tiang.php). Kosong = HP memakai
 *                       jalur Apps Script lama (jalur mundur). Dibawa ping sebagai versi.tiangApi.
 *   PETA_TILE_URL       https://.../{z}/{x}/{y}.png : alamat tile peta pengganti OpenStreetMap (maks 200 karakter). Kosong / tidak valid = HP
 *                       memakai OSM bawaan. Dibawa ping sebagai versi.petaTileUrl.
 *   PETA_OFFLINE_URL    https://.../manifest.json : manifest paket Peta Offline (10 Des 2026, rancangan
 *                       2026-12-10-peta-offline-bangka-design.md). Kosong / tidak valid = HP tidak menawarkan unduh peta.
 *                       Dibawa ping sebagai versi.petaOfflineUrl.
 *   LINK_UPDATE_APP     https://... tempat APK terbaru (mis. folder Drive / App Distribution). Kosong = minta ke admin.
 *   CATATAN_UPDATE_APP  catatan singkat isi pembaruan (maks 300 karakter, satu baris per poin dipisah |).
 *   WAJIB_VERSI_APP     v0.81.1: 'YA' = server MENOLAK panggilan HP (selain ping) dari app di bawah VERSI_APP_MINIMUM,
 *                       termasuk app lama tanpa fitur update (<= 0.80, tidak mengirim versiApp, mis. production v0.50.0):
 *                       kode UPDATE_APLIKASI_DULU. Nyalakan sesudah APK baru dibagikan. Web (rpc) tidak terpengaruh.
 *   APK_FOLDER_ID       v1.0.19: folder Drive berisi APK (nama memuat versi, mis. SiSi-STG-1.0.19.apk). HP yang login
 *                       memanggil getUpdateApp lalu mengunduh + memasang APK langsung dari app (tanpa unduh terpisah).
 */
var VERSI_BACKEND_ = '1.2.2';   // 11 Des 2026 (Ketua): dinaikkan ke 1.2.2, sama dengan APK 1.2.2+307. (10 Des: 1.2.0, APK 1.2.0+303.) Minimum ikut 1.2.0, tetapi HP TIDAK dipaksa update selama WAJIB_VERSI_APP bukan 'YA'.

function pecahVersi_(v) {
  var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(v === null || v === undefined ? '' : v).trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** -1 / 0 / 1 (a < b, sama, a > b). Tidak valid = null. */
function bandingVersi_(a, b) {
  var x = pecahVersi_(a), y = pecahVersi_(b);
  if (!x || !y) return null;
  for (var i = 0; i < 3; i++) { if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; }
  return 0;
}

function infoVersi_() {
  var min = propApi_('VERSI_APP_MINIMUM');
  if (!pecahVersi_(min) || bandingVersi_(min, VERSI_BACKEND_) > 0) min = VERSI_BACKEND_;
  var link = propApi_('LINK_UPDATE_APP');
  if (!/^https:\/\/[^\s]+$/.test(link) || link.length > 500) link = '';
  var tiangApi = propApi_('TIANG_API_URL').replace(/\/+$/, '');
  if (!/^https:\/\/[a-z0-9.-]+(:\d+)?(\/[A-Za-z0-9._-]+)*$/i.test(tiangApi) || tiangApi.length > 200) tiangApi = '';
  var inspeksiApi = propApi_('INSPEKSI_API_URL').replace(/\/+$/, '');
  if (!/^https:\/\/[a-z0-9.-]+(:\d+)?(\/[A-Za-z0-9._-]+)*$/i.test(inspeksiApi) || inspeksiApi.length > 200) inspeksiApi = '';
  var petaTileUrl = propApi_('PETA_TILE_URL');
  if (!/^https:\/\/[^\s]+$/.test(petaTileUrl) || petaTileUrl.length > 200 || petaTileUrl.indexOf('{z}') < 0 || petaTileUrl.indexOf('{x}') < 0 || petaTileUrl.indexOf('{y}') < 0) petaTileUrl = '';
  var petaOfflineUrl = propApi_('PETA_OFFLINE_URL');
  if (!/^https:\/\/[^\s]+\.json$/.test(petaOfflineUrl) || petaOfflineUrl.length > 200) petaOfflineUrl = '';
  var catatan = String(propApi_('CATATAN_UPDATE_APP')).replace(/[\x00-\x1f]+/g, ' ').trim().slice(0, 300);
  var notif = propApi_('NOTIFIKASI_UPDATE_APP').toUpperCase() !== 'TIDAK';
  return { server: VERSI_BACKEND_, minimum: min, linkUnduh: link, catatan: catatan, notifikasi: notif, tiangApi: tiangApi, inspeksiApi: inspeksiApi, petaTileUrl: petaTileUrl, petaOfflineUrl: petaOfflineUrl };
}

/** v0.81.1: HP di bawah versi minimum ditolak kalau WAJIB_VERSI_APP = YA. versiApp kosong = app lama (<= 0.80). */
function cekVersiHp_(req, platform, nama) {
  if (platform !== 'MOBILE' || nama === 'ping' || nama === 'getUpdateApp' || nama === 'getUpdateAppPublik') return;   // v1.0.19: unduh update tetap boleh
  if (propApi_('WAJIB_VERSI_APP').toUpperCase() !== 'YA') return;
  var v = String(req.versiApp || '');
  var b = bandingVersi_(v, infoVersi_().minimum);
  if (b === null || b < 0) throw new SisiError_('UPDATE_APLIKASI_DULU', v || 'tanpa versi');
}

/** v1.0.56: endpoint bertanda versiMinApp hanya untuk app >= versi itu (mis. Pindah Tim Petugas semua tim). App lama tetap bisa memakai fitur lain. */
function cekVersiFitur_(req, platform, ep) {
  if (platform !== 'MOBILE' || !ep.versiMinApp) return;
  var v = String(req.versiApp || '');
  var b = bandingVersi_(v, ep.versiMinApp);
  if (b === null || b < 0) throw new SisiError_('UPDATE_APLIKASI_DULU', v || 'tanpa versi');
}

/* ===== v1.0.19: update APK dari folder Drive ===== */

var APK_CACHE_ = 'apk:terbaru:v1';

/** Versi x.y.z dari nama file APK (mis. 'SiSi-STG-1.0.19+193.apk' -> '1.0.19'). null = bukan APK berversi. */
/** Nomor build (versionCode) dari nama berkas, mis. SiSi-1.1.5+291.apk -> 291; 0 bila tidak ada. 9 Des 2026 (Ketua):
 *  dua APK boleh punya versi sama (1.1.5+287 dan 1.1.5+291); tanpa ini folder bisa memilih berkas lama. */
function buildNamaApk_(nama) {
  var m = /\+(\d{1,6})\b/.exec(String(nama || ''));
  return m ? Number(m[1]) : 0;
}

function versiNamaApk_(nama) {
  var n = String(nama || '');
  if (!/\.apk$/i.test(n)) return null;
  var m = /(\d{1,3})\.(\d{1,3})\.(\d{1,3})/.exec(n);
  return m ? m[1] + '.' + m[2] + '.' + m[3] : null;
}

/**
 * APK versi tertinggi di APK_FOLDER_ID (cache 10 menit): {versi, nama, fileId, ukuranByte, sha256, url}. File dibuka untuk
 * "siapa saja yang punya link" (hanya baca) supaya HP bisa mengunduh langsung (APK terlalu besar untuk lewat Apps Script).
 * Folder kosong / tidak diatur = null.
 */
function apkTerbaru_() {
  var cache = CacheService.getScriptCache();
  var c = cache.get(APK_CACHE_);
  if (c) return JSON.parse(c);
  var id = propKonfig_('APK_FOLDER_ID');
  if (!id) return null;
  var it = DriveApp.getFolderById(id).getFiles(), pilih = null;
  while (it.hasNext()) {
    var f = it.next(), v = versiNamaApk_(f.getName());
    if (!v || (typeof f.isTrashed === 'function' && f.isTrashed())) continue;
    var b2 = buildNamaApk_(f.getName());
    if (!pilih || bandingVersi_(v, pilih.versi) > 0 || (bandingVersi_(v, pilih.versi) === 0 && b2 > pilih.build)) pilih = { versi: v, build: b2, file: f };
  }
  if (!pilih) return null;
  var f2 = pilih.file, fid = String(f2.getId());
  try { f2.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (eS) { /* sudah publik / shared drive: dicoba unduh apa adanya */ }
  var meta = {};
  try { meta = Drive.Files.get(fid, { fields: 'size,sha256Checksum', supportsAllDrives: true }) || {}; } catch (eM) { meta = {}; }
  var hasil = { versi: pilih.versi, nama: String(f2.getName()), fileId: fid, ukuranByte: Number(meta.size || f2.getSize()) || 0,
                sha256: String(meta.sha256Checksum || '').toLowerCase(),
                url: 'https://drive.usercontent.google.com/download?id=' + fid + '&export=download&confirm=t' };
  cache.put(APK_CACHE_, JSON.stringify(hasil), 600);
  return hasil;
}

/** getUpdateApp {versiApp} -> {tersedia, apk?}. Hanya APK yang lebih baru dari app pemanggil. */
function wajibSesiUpdate_(sesi) {
  if (!sesi || ROLE_VALID_().indexOf(sesi.role) === -1) throw new SisiError_('AKSES_DITOLAK', 'update');
}

function getUpdateApp_(sesi, data) {
  wajibSesiUpdate_(sesi);
  return jawabUpdateApp_(data);
}

/** {versiApp} -> {tersedia, apk?}: APK versi tertinggi yang lebih baru dari app pemanggil. Dipakai versi bersesi dan versi publik. */
function jawabUpdateApp_(data) {
  var versiApp = validasi_(data, { versiApp: { tipe: 'teks', maks: 20 } }).versiApp;
  var apk = apkTerbaru_();
  if (!apk) return { tersedia: false };
  var lebihBaru = !pecahVersi_(versiApp) || bandingVersi_(apk.versi, versiApp) > 0;
  return lebihBaru ? { tersedia: true, apk: apk } : { tersedia: false, versi: apk.versi };
}

/** Rem global update tanpa sesi: maks UPDATE_PUBLIK_MAKS_ panggilan per menit untuk SEMUA HP (jawabannya sudah di-cache 10 menit). */
var UPDATE_PUBLIK_MAKS_ = 60;

/**
 * v1.0.61 (permintaan Master Guswan 5 Nov 2026): update aplikasi dari halaman LOGIN. Sama dengan getUpdateApp tetapi TANPA sesi,
 * supaya petugas yang belum bisa login (app terlalu lama) tetap bisa mengunduh + memasang APK terbaru dari app.
 * Yang dibuka hanya info APK (versi, ukuran, sha256, link unduh) yang memang sudah "siapa saja yang punya link"; tidak ada data SiSi.
 */
function getUpdateAppPublik_(sesi, data) {
  var cache = CacheService.getScriptCache();
  var kunci = 'rem:updpub:' + Math.floor(Date.now() / 60000);
  var n = Number(cache.get(kunci) || 0) + 1;
  if (n > UPDATE_PUBLIK_MAKS_) throw new SisiError_('TERLALU_SERING');
  cache.put(kunci, String(n), 120);
  return jawabUpdateApp_(data);
}
