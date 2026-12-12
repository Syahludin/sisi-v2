/**
 * 11 Des 2026 (Ketua): diagnosa HANYA-BACA "WO sudah diteruskan tetapi tidak masuk ke tim".
 * Mengambil WO aktif (TERKIRIM / DIKERJAKAN) dari MySQL (ins_temuan, sumber yang dibaca HP; bila API belum diatur, dari salinan Sheet),
 * lalu mencocokkan tim tujuannya dengan db_Tim + db_Users: tim_id dikenal, aktif, berjenis ROW / HARTEK / YANDAL, punya petugas aktif,
 * nama tim di temuan sama dengan db_Tim. Tidak mengubah apa pun dan tidak mencetak nilai rahasia.
 */
var CEK_WO_TIM_JENIS_ = ['ROW', 'HARTEK', 'YANDAL'];

/** Seluruh baris satu tabel dari MySQL (halaman 500), jatuh ke salinan Sheet bila MySQL belum diatur / gagal. */
function bacaTabelCek_(tabel, sid, sheet) {
  var konf = null;
  try { konf = konfigMysql_(); } catch (e) { konf = null; }
  if (konf) {
    try {
      var baris = [], kursor = null;
      do {
        var h = kirimMysql_(konf, '/ekspor_inspeksi.php', { jenis: 'tabel', tabel: tabel, kursor: kursor, batas: 500 });
        baris = baris.concat(h.baris || []);
        kursor = h.kursor || null;
      } while (kursor);
      return { sumber: 'MySQL (yang dibaca HP)', rows: baris };
    } catch (eM) { console.warn('MySQL tidak terbaca, memakai salinan Sheet: ' + ((eM && (eM.kode || eM.message)) || eM)); }
  }
  return { sumber: 'salinan Sheet (bisa tertinggal sampai 10 menit)', rows: tabel_(sid, sheet).rows };
}

function bacaWoAktifCek_() { return bacaTabelCek_('ins_temuan', 'TEMUAN_SHEET_ID', INSJAR_SHEET_.TEMUAN); }

/** api (opsional, untuk uji): { temuan: () => rows, tim: () => rows, users: () => rows }. */
function cekWoTim_(api) {
  api = api || {};
  var temuan = api.temuan ? { sumber: 'uji', rows: api.temuan() } : bacaWoAktifCek_();
  var timRows = api.tim ? api.tim() : tabel_('MASTER_SHEET_ID', 'db_Tim').rows;
  var userRows = api.users ? api.users() : tabel_('MASTER_SHEET_ID', 'db_Users').rows;
  var tim = {};
  timRows.forEach(function (r) { if (r.tim_id) tim[String(r.tim_id)] = r; });
  var petugas = {};
  userRows.forEach(function (u) {
    if (String(u.role || '').toUpperCase() === 'PETUGAS' && isAktif_(u.aktif) && u.tim_id) petugas[String(u.tim_id)] = (petugas[String(u.tim_id)] || 0) + 1;
  });
  var masalah = [], catatan = [], perTim = {}, aktif = [];
  temuan.rows.forEach(function (t) {
    var s = String(t.status_wo || '').trim();
    if (s !== 'TERKIRIM' && s !== 'DIKERJAKAN') return;
    aktif.push(t);
    var kode = String(t.kode_temuan || t.temuan_id || '?'), id = String(t.tim_tindak_lanjut_id || '').trim();
    if (!id) { masalah.push(kode + ': status ' + s + ' tetapi tim_tindak_lanjut_id kosong (WO tidak punya tujuan)'); return; }
    var p = perTim[id] = perTim[id] || { timId: id, nama: '', jenis: '', terkirim: 0, dikerjakan: 0, petugasAktif: petugas[id] || 0 };
    if (s === 'TERKIRIM') p.terkirim++; else p.dikerjakan++;
    var r = tim[id];
    if (!r) { masalah.push(kode + ': tim ' + id + ' tidak ada di db_Tim'); return; }
    p.nama = String(r.nama || ''); p.jenis = String(r.jenis || '').toUpperCase();
    if (!isAktif_(r.aktif)) masalah.push(kode + ': tim "' + p.nama + '" tidak aktif di db_Tim');
    if (CEK_WO_TIM_JENIS_.indexOf(p.jenis) === -1) masalah.push(kode + ': tim "' + p.nama + '" berjenis "' + p.jenis + '", bukan ROW / HARTEK / YANDAL (petugasnya tidak bisa membuka WO)');
    if (!petugas[id]) masalah.push(kode + ': tim "' + p.nama + '" tanpa petugas aktif (db_Users role PETUGAS dengan tim_id ini)');
    if (String(t.tim_tindak_lanjut || '').trim() !== p.nama) masalah.push(kode + ': nama tim di temuan beda dengan db_Tim ("' + String(t.tim_tindak_lanjut || '') + '" vs "' + p.nama + '")');
    if (String(t.jenis_tim_tindak_lanjut || '').toUpperCase() !== p.jenis) masalah.push(kode + ': jenis tim di temuan beda dengan db_Tim ("' + String(t.jenis_tim_tindak_lanjut || '') + '" vs "' + p.jenis + '")');
  });
  var daftarTim = Object.keys(perTim).map(function (k) { return perTim[k]; }).sort(function (a, b) { return a.nama.localeCompare(b.nama); });
  if (daftarTim.some(function (p) { return p.jenis === 'YANDAL'; })) catatan.push('Tim YANDAL: WO hanya tampil di HP saat shift berjalan (login tahap 2), bukan di luar shift.');
  var terbaru = aktif.slice().sort(function (a, b) { return String(b.waktu_diteruskan || '') < String(a.waktu_diteruskan || '') ? -1 : 1; }).slice(0, 10)
    .map(function (t) { return { kode: String(t.kode_temuan || ''), status: String(t.status_wo), tim: String(t.tim_tindak_lanjut || ''), waktu: String(t.waktu_diteruskan || '') }; });
  return { sumber: temuan.sumber, aktif: aktif.length, perTim: daftarTim, terbaru: terbaru, masalah: masalah, catatan: catatan };
}

/** Editor: cetak hasil cekWoTim_ (hanya baca). */
function ADMIN_cekWoTim() {
  pastikanPemilik_();
  var r = cekWoTim_();
  console.log('=== WO aktif per tim (sumber: ' + r.sumber + ') ===');
  console.log('WO aktif (TERKIRIM + DIKERJAKAN): ' + r.aktif);
  r.perTim.forEach(function (p) {
    console.log((p.nama || p.timId) + ' [' + (p.jenis || '?') + '] terkirim ' + p.terkirim + ', dikerjakan ' + p.dikerjakan + ', petugas aktif ' + p.petugasAktif);
  });
  console.log('=== 10 penugasan terbaru ===');
  r.terbaru.forEach(function (t) { console.log(t.waktu + '  ' + t.kode + '  ' + t.status + '  -> ' + t.tim); });
  r.catatan.forEach(function (c) { console.log('Catatan: ' + c); });
  if (!r.masalah.length) console.log('Tidak ada masalah data pada WO aktif.');
  else { console.warn('=== MASALAH (' + r.masalah.length + ') ==='); r.masalah.slice(0, 40).forEach(function (m) { console.warn(m); }); }
  return r;
}

/** Kode temuan yang diperiksa ADMIN_cekWoKode (ubah daftar ini lalu jalankan lagi). */
var CEK_WO_KODE_ = ['IJR-16130260409001-PNY.001-TJR.027'];

/** api (opsional, untuk uji): { temuan, riwayat, tim }. Hasil per kode: ringkasan baris temuan + riwayat penugasan + simpulan. */
function cekWoKode_(kodeList, api) {
  api = api || {};
  var temuan = api.temuan ? api.temuan() : bacaTabelCek_('ins_temuan', 'TEMUAN_SHEET_ID', INSJAR_SHEET_.TEMUAN).rows;
  var riwayat = api.riwayat ? api.riwayat() : bacaTabelCek_('ins_wo_riwayat', 'TEMUAN_SHEET_ID', 'db_wo_riwayat').rows;
  var timRows = api.tim ? api.tim() : tabel_('MASTER_SHEET_ID', 'db_Tim').rows;
  return kodeList.map(function (kode) {
    var t = temuan.filter(function (x) { return String(x.kode_temuan || '').trim() === kode; })[0];
    if (!t) return { kode: kode, simpulan: 'kode tidak ditemukan di ins_temuan (salah ketik, atau temuan belum sampai ke MySQL)' };
    var id = String(t.tim_tindak_lanjut_id || '').trim(), statusWo = String(t.status_wo || '').trim();
    var tim = timRows.filter(function (r) { return String(r.tim_id) === id; })[0];
    var rw = riwayat.filter(function (r) { return String(r.temuan_id) === String(t.temuan_id); })
      .sort(function (a, b) { return String(a.waktu || '') < String(b.waktu || '') ? -1 : 1; })
      .map(function (r) { return { aksi: String(r.aksi || ''), tim: String(r.tim || ''), waktu: String(r.waktu || ''), oleh: String(r.oleh || '') }; });
    var simpulan;
    if (!statusWo && !id) simpulan = 'belum diteruskan: status_wo kosong dan tim_tindak_lanjut_id kosong (penerusan tidak tersimpan di MySQL, atau WO ditarik)';
    else if (statusWo === 'SELESAI') simpulan = 'WO sudah SELESAI (tidak tampil di daftar aktif tim, hanya 7 hari terakhir)';
    else if (statusWo !== 'TERKIRIM' && statusWo !== 'DIKERJAKAN') simpulan = 'status_wo "' + statusWo + '" tidak dikenal HP (hanya TERKIRIM / DIKERJAKAN / SELESAI yang ditampilkan)';
    else if (!id) simpulan = 'status ' + statusWo + ' tetapi tim_tindak_lanjut_id kosong';
    else if (!tim) simpulan = 'status ' + statusWo + ' ke tim_id yang tidak ada di db_Tim';
    else simpulan = 'status ' + statusWo + ' ke tim "' + String(tim.nama || '') + '" (' + String(tim.jenis || '') + '): data benar, cek sisi HP bila tidak tampil';
    return { kode: kode, statusTemuan: String(t.status || ''), statusWo: statusWo, timId: id, timNama: String(t.tim_tindak_lanjut || ''), timAda: !!tim,
      waktuDiteruskan: String(t.waktu_diteruskan || ''), diteruskanOleh: String(t.diteruskan_oleh || ''), revision: t.revision, diubah: String(t.timestamp_update || ''),
      riwayat: rw, simpulan: simpulan };
  });
}

/** Editor: periksa kode di CEK_WO_KODE_ (hanya baca). */
function ADMIN_cekWoKode() {
  pastikanPemilik_();
  var hasil = cekWoKode_(CEK_WO_KODE_);
  hasil.forEach(function (r) {
    console.log('=== ' + r.kode + ' ===');
    if (r.statusWo === undefined) { console.warn(r.simpulan); return; }
    console.log('status temuan: ' + r.statusTemuan + ' | status_wo: ' + (r.statusWo || '(kosong)') + ' | revision ' + r.revision);
    console.log('tim: ' + (r.timNama || '(kosong)') + ' | tim_id ada di db_Tim: ' + (r.timAda ? 'ya' : 'TIDAK'));
    console.log('diteruskan: ' + (r.waktuDiteruskan || '(belum)') + ' oleh ' + (r.diteruskanOleh || '-') + ' | diubah terakhir ' + r.diubah);
    r.riwayat.forEach(function (w) { console.log('riwayat: ' + w.waktu + ' ' + w.aksi + ' -> ' + w.tim + ' oleh ' + w.oleh); });
    if (!r.riwayat.length) console.log('riwayat penugasan: kosong');
    console.log('SIMPULAN: ' + r.simpulan);
  });
  return hasil;
}

/**
 * Selisih WO antara Sheet salinan (dibaca web) dan MySQL (dibaca HP). Web menulis lewat Apps Script ke Sheet; kalau penulisan itu tidak
 * ikut ke MySQL (pembekuan INSPEKSI_TULIS_BEKU tidak aktif), tim di HP tidak pernah menerimanya dan tarikan 10 menit berikutnya
 * menimpa Sheet. Hasil: { selisih: [{ kode, sheet:{statusWo,tim,timId}, mysql:{...}, arti }], sama }. api (uji): { sheet, mysql }.
 */
function cekSelisihWo_(api) {
  api = api || {};
  var sheetRows = api.sheet ? api.sheet() : tabel_('TEMUAN_SHEET_ID', INSJAR_SHEET_.TEMUAN).rows;
  var mysqlRows = api.mysql ? api.mysql() : bacaTabelCek_('ins_temuan', 'TEMUAN_SHEET_ID', INSJAR_SHEET_.TEMUAN).rows;
  var ringkas = function (t) { return { statusWo: String(t.status_wo || '').trim(), tim: String(t.tim_tindak_lanjut || '').trim(), timId: String(t.tim_tindak_lanjut_id || '').trim() }; };
  var mp = {};
  mysqlRows.forEach(function (t) { mp[String(t.temuan_id)] = t; });
  var selisih = [], sama = 0;
  sheetRows.forEach(function (s) {
    var m = mp[String(s.temuan_id)], a = ringkas(s);
    if (!m) { if (a.statusWo) selisih.push({ kode: String(s.kode_temuan || ''), sheet: a, mysql: null, arti: 'ada WO di Sheet tetapi baris tidak ada di MySQL' }); return; }
    var b = ringkas(m);
    if (a.statusWo === b.statusWo && a.timId === b.timId) { if (a.statusWo) sama++; return; }
    var arti;
    if (a.statusWo && !b.statusWo) arti = 'WO hanya di Sheet (' + a.statusWo + ' -> ' + a.tim + '): tim di HP tidak menerimanya';
    else if (!a.statusWo && b.statusWo) arti = 'Sheet kosong, MySQL masih ' + b.statusWo + ' -> ' + b.tim + ' (penarikan web tidak sampai ke MySQL)';
    else arti = 'Sheet ' + a.statusWo + ' -> ' + a.tim + ', MySQL ' + b.statusWo + ' -> ' + b.tim + ' (HP memakai MySQL)';
    selisih.push({ kode: String(s.kode_temuan || ''), sheet: a, mysql: b, arti: arti });
  });
  return { selisih: selisih, sama: sama };
}

/** Editor: cetak selisih WO Sheet vs MySQL (hanya baca). */
function ADMIN_cekSelisihWo() {
  pastikanPemilik_();
  var r = cekSelisihWo_();
  console.log('WO sama di Sheet dan MySQL: ' + r.sama);
  if (!r.selisih.length) { console.log('Tidak ada selisih WO antara Sheet dan MySQL.'); return r; }
  console.warn('SELISIH (' + r.selisih.length + '): HP membaca MySQL');
  r.selisih.slice(0, 60).forEach(function (x) { console.warn(x.kode + ': ' + x.arti); });
  if (r.selisih.length > 60) console.warn('... ' + (r.selisih.length - 60) + ' lagi');
  return r;
}
