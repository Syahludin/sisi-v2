/**
 * Langkah migrasi Inspeksi ke Hostinger untuk PRODUCTION, satu berkas, masing-masing satu klik Run di editor
 * (7 Des 2026, permintaan Ketua). Semua fungsi di sini hanya PEMBUNGKUS: tidak ada logika baru, aturan tetap di
 * 0705 (migrasi), 0707/0708 (tindak lanjut), 0712 (Hostinger: impor / tarik / arsip / pemicu), dan 0714 (isi master).
 *
 * Urutan pakai di editor Apps Script production:
 *   ADMIN_insProduksi1IsiMasterTiang()      -> tulis master db_Checklist_Tiang / db_Batas_Suhu / db_Jenis_Sambungan (+ UIW jenis)
 *   ADMIN_insProduksi2ImporKeHostinger()    -> Sheet -> MySQL, dapat diulang sampai log (SELESAI)
 *   ADMIN_insProduksi3ImporUlangMaster()    -> kirim ulang SEMUA baris (upsert) supaya master baru masuk ins_salinan_master
 *   ADMIN_insProduksi4Bandingkan()          -> selisih Sheet vs MySQL per tabel harus 0
 *   ADMIN_insProduksi5TarikPaksa()          -> MySQL -> Sheet sekarang (Sheet jadi sama dengan server)
 *   ADMIN_insProduksi6PasangPemicu()        -> pemicu 10 menit: tarik + dorong master + jembatan WO
 *   ADMIN_insProduksi7ArsipFoto()           -> arsip foto baru ke Drive sampai habis
 *   ADMIN_insProduksi8HapusPemicu()         -> hentikan pemicu (bila perlu berhenti / mundur)
 *   ADMIN_insProduksiStatus()                -> ringkasan: versi backend, API yang dipakai, selisih tiap tabel
 */

/** Ringkasan keadaan sebelum / sesudah langkah: versi, API inspeksi, MySQL, dan selisih Sheet vs Hostinger. */
function ADMIN_insProduksiStatus() {
  pastikanPemilik_();
  var p = PropertiesService.getScriptProperties();
  var konf = null;
  try { konf = konfigMysql_(); } catch (e) { konf = null; }
  console.log('=== Status migrasi inspeksi production ===');
  console.log('versi backend: ' + VERSI_BACKEND_);
  console.log('ENV: ' + String(p.getProperty('ENV') || ''));
  console.log('INSPEKSI_API_URL: ' + (String(p.getProperty('INSPEKSI_API_URL') || '').trim() || '(kosong = jalur Sheet)'));
  console.log('MYSQL_API_URL: ' + (konf ? konf.url : '(kosong)'));
  console.log('MYSQL_API_SECRET: ' + (konf ? 'terisi' : 'kosong'));
  console.log('pemicu terpasang: ' + ScriptApp.getProjectTriggers().filter(function (t) { return INSPEKSI_PEMICU_ && INSPEKSI_PEMICU_.indexOf(t.getHandlerFunction()) !== -1; }).length);
  if (!konf) return null;
  var h = bandingkanInspeksi_();
  console.log('Sheet vs Hostinger: ' + (h.sama ? 'SAMA (selisih 0)' : 'ADA SELISIH'));
  Object.keys(h.tabel).forEach(function (t) {
    var x = h.tabel[t];
    console.log('  ' + t + ': sheet ' + x.sheet + ', mysql ' + x.mysql + (x.selisih ? '  <-- selisih ' + x.selisih : ''));
  });
  return h;
}

/** Langkah 1: tulis sungguhan master Inspeksi Tiang (22 checklist, 5 batas suhu, 7 jenis sambungan, jenis temuan + UIW). */
function ADMIN_insProduksi1IsiMasterTiang() {
  pastikanPemilik_();
  console.log('=== Langkah produksi 1: isi master inspeksi tiang ===');
  var h = ADMIN_isiMasterInspeksiTiang(true);
  console.log('selesai: checklist +' + h.checklist + ', batas suhu +' + h.batas + ', sambungan +' + h.sambungan + ', jenis baru +' + h.jenisBaru + ', dinonaktifkan ' + h.jenisDinonaktifkan);
  return h;
}

/** Langkah 2: impor Sheet -> MySQL (melanjutkan kemajuan; jalankan ulang bila log menyebut BERHENTI). */
function ADMIN_insProduksi2ImporKeHostinger() {
  pastikanPemilik_();
  console.log('=== Langkah produksi 2: impor inspeksi ke Hostinger ===');
  return ADMIN_imporInspeksiKeHostinger({});
}

/** Langkah 3: kirim ulang SEMUA baris (upsert) supaya master yang baru diisi ikut ke ins_salinan_master (dibaca PHP). */
function ADMIN_insProduksi3ImporUlangMaster() {
  pastikanPemilik_();
  console.log('=== Langkah produksi 3: impor ulang penuh (upsert, master ikut) ===');
  return ADMIN_imporInspeksiKeHostinger({ ulang: true });
}

/** Langkah 4: bandingkan jumlah baris Sheet vs MySQL. Semua harus selisih 0 sebelum tarikan / cutover. */
function ADMIN_insProduksi4Bandingkan() {
  pastikanPemilik_();
  console.log('=== Langkah produksi 4: banding Sheet vs Hostinger ===');
  return ADMIN_bandingkanInspeksi();
}

/** Langkah 5: tarik MySQL -> Sheet sekarang (paksa semua tabel). Sheet menjadi sama dengan server. */
function ADMIN_insProduksi5TarikPaksa() {
  pastikanPemilik_();
  console.log('=== Langkah produksi 5: tarik MySQL -> Sheet (paksa) ===');
  return ADMIN_tarikInspeksi({ paksa: true });
}

/** Langkah 6: pasang pemicu 10 menit (tarik + dorong master + jembatan WO). */
function ADMIN_insProduksi6PasangPemicu() {
  pastikanPemilik_();
  console.log('=== Langkah produksi 6: pasang pemicu inspeksi ===');
  ADMIN_pasangPemicuInspeksi();
  return true;
}

/** Langkah 7: arsip foto baru ke Drive sampai habis (maks 8 putaran per eksekusi, sisanya jalankan lagi). */
function ADMIN_insProduksi7ArsipFoto() {
  pastikanPemilik_();
  console.log('=== Langkah produksi 7: arsip foto inspeksi ===');
  var diarsip = 0, gagal = 0;
  for (var i = 0; i < 8; i++) {
    var h = ADMIN_arsipFotoInspeksi();
    diarsip += Number(h.diarsip || 0);
    gagal += (h.gagal || []).length;
    if (h.selesai) { console.log('arsip foto SELESAI: ' + diarsip + ' diarsip, ' + gagal + ' gagal'); return { selesai: true, diarsip: diarsip, gagal: gagal }; }
  }
  console.log('arsip foto BELUM selesai: ' + diarsip + ' diarsip, ' + gagal + ' gagal (jalankan lagi)');
  return { selesai: false, diarsip: diarsip, gagal: gagal };
}

/** Langkah 8 (bila perlu): hapus pemicu inspeksi. */
function ADMIN_insProduksi8HapusPemicu() {
  pastikanPemilik_();
  console.log('=== Langkah produksi 8: hapus pemicu inspeksi ===');
  ADMIN_hapusPemicuInspeksi();
  return true;
}

/** Cek peta UIW (C4A): jenis Jaringan yang AKTIF tapi belum punya uiw_kode, dan jenis yang masih nonaktif. Hanya membaca. */
function ADMIN_insProduksiCekUiw() {
  pastikanPemilik_();
  var rows = tabel_('MASTER_SHEET_ID', 'db_Jenis_Temuan').rows;
  var aktif = rows.filter(function (r) { return String(r.objek_inspeksi || '').toLowerCase().indexOf('jaringan') !== -1 && isiAktif_(r.aktif); });
  var tanpa = aktif.filter(function (r) { return teksIsi_(r.uiw_kode) === ''; });
  var mati = rows.filter(function (r) { return String(r.objek_inspeksi || '').toLowerCase().indexOf('jaringan') !== -1 && !isiAktif_(r.aktif); });
  console.log('=== Cek UIW jenis temuan Jaringan ===');
  console.log('jenis Jaringan: ' + aktif.length + ' aktif, ' + mati.length + ' nonaktif, ' + tanpa.length + ' aktif tanpa kode UIW');
  tanpa.slice(0, 30).forEach(function (r) { console.log('  TANPA UIW: ' + teksIsi_(r.jenis_temuan) + ' (tier ' + teksIsi_(r.tier_inspeksi) + ')'); });
  if (tanpa.length > 30) console.log('  ... dan ' + (tanpa.length - 30) + ' lagi');
  return { aktif: aktif.length, nonaktif: mati.length, tanpaUiw: tanpa.length };
}

/**
 * Cek pengaturan versi APK di Script Properties (hanya membaca): kenapa LINK_UPDATE_APP kosong / minimum tidak naik.
 * Menampilkan nilai mentah + hasil validasi yang dipakai HP (infoVersi_).
 */
function ADMIN_insProduksiCekVersiApp() {
  pastikanPemilik_();
  var mentah = function (k) { return propApi_(k) === '' ? '(belum diisi)' : propApi_(k); };   // properti tersendiri atau CFG_JSON
  var link = propApi_('LINK_UPDATE_APP');
  var min = propApi_('VERSI_APP_MINIMUM');
  var alasanLink = '';
  if (!link) alasanLink = 'kosong / tidak ada';
  else if (link.length > 500) alasanLink = 'terlalu panjang (' + link.length + ' > 500)';
  else if (!/^https:\/\/[^\s]+$/.test(link)) alasanLink = 'harus diawali https:// dan tanpa spasi';
  var info = infoVersi_();
  console.log('=== Cek versi aplikasi (production) ===');
  console.log('VERSI_BACKEND_: ' + VERSI_BACKEND_);
  console.log('VERSI_APP_MINIMUM mentah: ' + mentah('VERSI_APP_MINIMUM') + (pecahVersi_(min) ? ' (format sah)' : ' (format TIDAK sah: harus x.y.z)'));
  console.log('minimum yang dipakai HP: ' + info.minimum + (info.minimum === VERSI_BACKEND_ ? ' (dipaksa = versi backend)' : ' (dari property)'));
  console.log('WAJIB_VERSI_APP: ' + mentah('WAJIB_VERSI_APP') + (propApi_('WAJIB_VERSI_APP').toUpperCase() === 'YA' ? ' -> HP di bawah minimum DITOLAK' : ' -> pemaksaan versi MATI (HP lama tetap boleh)'));
  console.log('LINK_UPDATE_APP panjang ' + link.length + ', alasan bila kosong: ' + (alasanLink || 'sah'));
  console.log('LINK_UPDATE_APP isi: ' + (link || '(kosong)'));
  console.log('LINK_UPDATE_APP yang diterima HP: ' + (info.linkUnduh || '(kosong)'));
  console.log('APK_FOLDER_ID: ' + mentah('APK_FOLDER_ID'));
  console.log('CATATAN_UPDATE_APP: ' + (info.catatan || '(kosong)'));
  console.log('NOTIFIKASI_UPDATE_APP (notifikasi menyala): ' + info.notifikasi);
  return info;
}
