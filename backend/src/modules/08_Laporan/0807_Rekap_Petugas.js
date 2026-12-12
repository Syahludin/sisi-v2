/**
 * Rekap Laporan Petugas (Feeder 02 Laporan) — 9 Des 2026, permintaan Ketua.
 *
 * Satu halaman untuk memeriksa laporan harian seluruh kelompok tim:
 *   ROW (tim ROW 01..04), HARTEK, dan INSPEKSI (Laporan Gardu/Jaringan + Rekap Temuan per objek inspeksi).
 *
 * Baca-saja. Sumber:
 *   - ROW      : Sheet `ROW_SHEET_ID` (row_Header, row_Eksekusi)
 *   - Hartek   : `ins_hartek_header`, `ins_hartek_penyulanggardu`, `ins_hartek_pekerjaan`, `ins_hartek_material`
 *   - Inspeksi : `ins_jar_header`/`ins_jar_realisasi`, `ins_du_header`/`ins_du_realisasi`/`ins_du_pengukuran`
 *   - Temuan   : `ins_temuan` (db_temuan_inspeksi) + `ins_tindak_lanjut` (db_temuan_tindak_lanjut)
 * Semua tabel inspeksi dibaca lewat pembaca terpusat `bacaInspeksi_` (Hostinger/MySQL lebih dulu, Sheet sebagai salinan).
 */

var REKAP_MAKS_HARI_ = 31;
var REKAP_BATAS_ULP_ = 0;
var REKAP_STATUS_WO_ = { '': 'Belum diteruskan', TERKIRIM: 'WO terkirim', DIKERJAKAN: 'Dikerjakan', SELESAI: 'Selesai' };

/** Peran yang boleh membuka rekap seluruh tim (bukan hanya timnya). */
function wajibRekapPetugas_(sesi) {
  if (!sesi || ['ADMIN', 'ADMIN_ES', 'SUPER'].indexOf(String(sesi.role)) === -1) throw new SisiError_('AKSES_DITOLAK', 'rekap petugas');
}

/** 'yyyy-MM-dd' dari Date / teks. Kosong = ''. */
function tglRekap_(v) {
  if (v === '' || v === null || v === undefined) return '';
  if (v instanceof Date) return tglJakarta_(v);
  var s = String(v);
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  var d = new Date(s);
  return isNaN(d.getTime()) ? s.slice(0, 10) : tglJakarta_(d);
}

/** Rentang tanggal tervalidasi: { dari, sampai, hari }. Maks 31 hari supaya pembacaan tetap ringan. */
function rentangRekap_(data) {
  var d = validasi_({ dari: (data || {}).dari, sampai: (data || {}).sampai }, { dari: { tipe: 'tanggal' }, sampai: { tipe: 'tanggal' } });
  var hariIni = tglJakarta_(new Date());
  var dari = d.dari || hariIni, sampai = d.sampai || dari;
  if (dari > sampai) { var t = dari; dari = sampai; sampai = t; }
  var selisih = Math.round((Date.parse(sampai + 'T00:00:00Z') - Date.parse(dari + 'T00:00:00Z')) / 86400000) + 1;
  if (!(selisih >= 1) || selisih > REKAP_MAKS_HARI_) throw new SisiError_('RENTANG_TERLALU_PANJANG', String(selisih));
  return { dari: dari, sampai: sampai, hari: selisih };
}

/** Baris tabel inspeksi lewat pembaca terpusat. Hasil = array baris (kosong bila tidak ada). */
function bacaRekap_(tabel, rentang) {
  var h = bacaInspeksi_(tabel, rentang ? { dari: rentang.dari, sampai: rentang.sampai } : {});
  return (h && h.baris) || [];
}

/** true bila tanggal baris berada di dalam rentang. */
function dalamRekap_(nilai, dari, sampai) {
  var t = tglRekap_(nilai);
  return t !== '' && t >= dari && t <= sampai;
}

/** Nama tim tampil: pakai kolom `tim` (teks) bila ada, kalau tidak `tim_id`. */
function namaTimRekap_(r) {
  return String(r.tim || r['Tim'] || r.tim_id || '');
}

/** Status kirim satu laporan harian: LENGKAP bila sudah ditutup, MENUNGGU bila belum. */
function statusKirimRekap_(ditutup) {
  return String(ditutup || '') !== '' ? 'LENGKAP' : 'MENUNGGU';
}

/* ===== 1. Rekap laporan harian (ROW, Hartek, Inspeksi Gardu & Jaringan) ===== */

/**
 * getRekapLaporanPetugas { dari, sampai, penyulang? } -> {
 *   rentang: {dari, sampai},
 *   row: { tim: [{tim, pekerjaan, titik, panjangKm, temuan, status, terakhir}], rincian: [{tim, baris:[...]}] },
 *   hartek: { tim: [...], rincian: [...] },
 *   inspeksi: { gardu: {tim:[...], rincian:[...]}, jaringan: {tim:[...], rincian:[...]} }
 * }
 */
function getRekapLaporanPetugas_(sesi, data) {
  wajibRekapPetugas_(sesi);
  var r = rentangRekap_(data);
  var mulaiRekap = Date.now();   // dicatat di log eksekusi Apps Script supaya lambat / macet bisa diukur
  var peny = String((data && data.penyulang) || '').trim().toUpperCase();
  var cocokPeny = function (v) { return !peny || String(v || '').trim().toUpperCase() === peny; };

  // ---- ROW ----
  var rowH = tabel_('ROW_SHEET_ID', 'row_Header').rows.filter(function (h) {
    return dalamRekap_(h['Tanggal'], r.dari, r.sampai) && String(h.status || 'AKTIF') === 'AKTIF';
  });
  var rowE = tabel_('ROW_SHEET_ID', 'row_Eksekusi').rows.filter(function (e) {
    return dalamRekap_(e['Tanggal'], r.dari, r.sampai) && cocokPeny(e['Penyulang']);
  });
  if (peny) {
    var timAda = {};
    rowE.forEach(function (e) { timAda[namaTimRekap_(e)] = true; });
    rowH = rowH.filter(function (h) { return timAda[namaTimRekap_(h)] === true; });
  }
  var rowTim = {}, rowRincian = {};
  rowH.forEach(function (h) {
    var nama = namaTimRekap_(h);
    if (!rowTim[nama]) rowTim[nama] = { tim: nama, pekerjaan: 0, titik: 0, panjangKm: null, temuan: 0, status: 'MENUNGGU', terakhir: '' };
    if (String(h['KM Akhir'] || '') !== '') rowTim[nama].status = 'LENGKAP';
    // Panjang ROW tim = jarak odometer (KM Akhir - KM Awal) tiap laporan harian yang sudah ditutup; kosong bila tidak ada.
    var kmA = h['KM Awal'] === '' || h['KM Awal'] === undefined ? NaN : Number(h['KM Awal']);
    var kmB = h['KM Akhir'] === '' || h['KM Akhir'] === undefined ? NaN : Number(h['KM Akhir']);
    if (isFinite(kmA) && isFinite(kmB) && kmB >= kmA) rowTim[nama].panjangKm = (rowTim[nama].panjangKm || 0) + (kmB - kmA);
    var per = String(h['TimeStamp Update'] || h['TimeStamp'] || '');
    if (per > rowTim[nama].terakhir) rowTim[nama].terakhir = per;
  });
  rowE.forEach(function (e) {
    var nama = namaTimRekap_(e);
    if (!rowTim[nama]) rowTim[nama] = { tim: nama, pekerjaan: 0, titik: 0, panjangKm: null, temuan: 0, status: 'MENUNGGU', terakhir: '' };
    rowTim[nama].pekerjaan += 1;
    if (String(e['Nomor Tiang'] || '') !== '') rowTim[nama].titik += 1;
    if (String(e.temuan_id || '') !== '') rowTim[nama].temuan += 1;
    (rowRincian[nama] = rowRincian[nama] || { tim: nama, baris: [] }).baris.push({
      jam: jamRekap_(e['Timestamp']), penyulang: String(e['Penyulang'] || ''), section: String(e['Section'] || ''),
      kode: String(e['Kode Eksekusi'] || ''), kodePekerjaan: String(e['Kode Pekerjaan'] || ''), jenis: String(e['Jenis Pekerjaan'] || ''),
      diameter: String(e['Diameter'] || ''), jumlah: 1, panjang: null, petugas: String(e['Input Oleh'] || ''),
      temuanId: String(e.temuan_id || '')
    });
  });

  // ---- Hartek ----
  var hartekH = bacaRekap_('ins_hartek_header', r).filter(function (h) { return dalamRekap_(h.tanggal, r.dari, r.sampai); });
  var hartekPg = bacaRekap_('ins_hartek_penyulanggardu', r).filter(function (p) { return dalamRekap_(p.tanggal, r.dari, r.sampai) && cocokPeny(p.penyulang); });
  var hartekKerja = bacaRekap_('ins_hartek_pekerjaan', r).filter(function (k) { return dalamRekap_(k.tanggal, r.dari, r.sampai) && cocokPeny(k.penyulang); });
  var hartekMat = bacaRekap_('ins_hartek_material', r).filter(function (m) { return dalamRekap_(m.tanggal, r.dari, r.sampai); });
  var timHeader = {};
  hartekH.forEach(function (h) { timHeader[String(h.kode_header)] = String(h.tim || h['Tim'] || h.tim_id || ''); });
  var pgNama = {};
  hartekPg.forEach(function (p) { pgNama[String(p.kode_pg)] = p; });
  var hartekTim = {}, hartekRincian = {};
  var matPekerjaan = {}, matJenisTim = {};
  hartekMat.forEach(function (m) {
    var nm = String(m.material || '').trim();
    if (!nm) return;
    var pid = String(m.pekerjaan_id || '');
    if (pid) (matPekerjaan[pid] = matPekerjaan[pid] || []).push(nm + (m.jumlah !== '' && m.jumlah !== undefined && m.jumlah !== null ? ' ×' + String(m.jumlah) : ''));
  });
  hartekH.forEach(function (h) {
    var nama = namaTimRekap_(h);
    if (!hartekTim[nama]) hartekTim[nama] = { tim: nama, pg: 0, pekerjaan: 0, material: 0, temuan: 0, status: 'MENUNGGU', terakhir: String(h.timestamp_update || h.timestamp || '') };
    if (String(h.km_akhir || '') !== '') hartekTim[nama].status = 'LENGKAP';
  });
  hartekPg.forEach(function (p) {
    var nama = timHeader[String(p.kode_header)] || String(p.tim_id || '');
    if (!hartekTim[nama]) hartekTim[nama] = { tim: nama, pg: 0, pekerjaan: 0, material: 0, temuan: 0, status: 'MENUNGGU', terakhir: '' };
    hartekTim[nama].pg += 1;
  });
  hartekKerja.forEach(function (k) {
    var nama = timHeader[String(k.kode_header)] || String(k.tim_id || '');
    if (!hartekTim[nama]) hartekTim[nama] = { tim: nama, pg: 0, pekerjaan: 0, material: 0, temuan: 0, status: 'MENUNGGU', terakhir: '' };
    hartekTim[nama].pekerjaan += 1;
    var pg = pgNama[String(k.kode_pg)] || {};
    (hartekRincian[nama] = hartekRincian[nama] || { tim: nama, baris: [] }).baris.push({
      pg: String(k.jenis_pekerjaan || '') + (k.no_gardu ? ' ' + String(k.no_gardu) : ''),
      kodePg: String(k.kode_pg || ''), lokasi: String(k.penyulang || '') + (k.section ? ' · ' + String(k.section) : ''),
      pekerjaan: String(k.pekerjaan || ''), jumlah: Number(k.jumlah_pekerjaan) || 0, satuan: String(k.satuan_pekerjaan || ''),
      material: (matPekerjaan[String(k.pekerjaan_id || '')] || []).join(', '), temuan: 0, petugas: String(pg.tim || '')
    });
  });
  hartekMat.forEach(function (m) {
    var nama = timHeader[String(m.kode_header)] || String(m.tim_id || '');
    if (hartekTim[nama]) {
      hartekTim[nama].material += 1;
      var nmJenis = String(m.material || '').trim();
      var himp = matJenisTim[nama] = matJenisTim[nama] || {};
      if (nmJenis && !himp[nmJenis]) { himp[nmJenis] = true; hartekTim[nama].materialJenis = (hartekTim[nama].materialJenis || 0) + 1; }
    }
  });

  // ---- Inspeksi Jaringan ----
  // Segmen per realisasi (satu section bisa beberapa segmen): dikirim pada tiap baris tabel rekap.
  var ijSegmen = {};
  var ijTiangRekap = [];
  try { ijTiangRekap = bacaRekap_('ins_tiang', r); } catch (eTiang) { ijTiangRekap = []; }   // Sheet salinan lama tanpa tab ins_tiang
  ijTiangRekap.forEach(function (t) {
    var k = String(t.kode_realisasi || '');
    var s = String(t.segmen || '').trim();
    if (!k || !s) return;
    var daftar = ijSegmen[k] = ijSegmen[k] || [];
    if (daftar.indexOf(s) < 0) daftar.push(s);
  });
  var ijReal = bacaRekap_('ins_jar_realisasi', r).filter(function (x) { return dalamRekap_(x.tanggal, r.dari, r.sampai) && cocokPeny(x.penyulang); });
  var ijTim = {}, ijRincian = {};
  ijReal.forEach(function (x) {
    var nama = String(x.tim || '');
    ijTim[nama] = ijTim[nama] || { tim: nama, realisasi: 0, tiang: 0, panjangKmS: 0, temuan: 0, status: 'SELESAI', terakhir: '' };
    ijTim[nama].realisasi += 1;
    ijTim[nama].tiang += Number(x.total_tiang) || 0;
    ijTim[nama].panjangKmS += Number(x.panjang_km) || 0;
    ijTim[nama].temuan += Number(x.jumlah_temuan) || 0;
    if (String(x.status_panjang || '') !== 'SELESAI' && String(x.status_panjang || '') !== 'PENGGANTI') ijTim[nama].status = String(x.status_panjang || 'MENUNGGU');
    var per = String(x.timestamp_update || '');
    if (per > ijTim[nama].terakhir) ijTim[nama].terakhir = per;
    (ijRincian[nama] = ijRincian[nama] || { tim: nama, baris: [] }).baris.push({
      kode: String(x.kode_realisasi || ''), tier: String(x.tier || ''), penyulang: String(x.penyulang || ''), section: String(x.section || ''),
      tiang: Number(x.total_tiang) || 0, kmAwal: x.km_awal === '' ? null : Number(x.km_awal), kmAkhir: x.km_akhir === '' ? null : Number(x.km_akhir),
      panjangKmS: x.panjang_km === '' || x.panjang_km === undefined ? null : Number(x.panjang_km),
      temuan: Number(x.jumlah_temuan) || 0, statusPanjang: String(x.status_panjang || 'MENUNGGU'), tertutup: String(x.ditutup_pada || '') !== '',
      tanggal: String(x.tanggal || ''), tim: nama,
      segmen: (ijSegmen[String(x.kode_realisasi || '')] || []).join(', '),
      realisasiId: String(x.realisasi_id || '')
    });
  });

  // ---- Inspeksi Gardu ----
  var idReal = bacaRekap_('ins_du_realisasi', r).filter(function (x) { return dalamRekap_(x.tanggal, r.dari, r.sampai) && cocokPeny(x.penyulang); });
  var idUkur = bacaRekap_('ins_du_pengukuran', r).filter(function (x) { return dalamRekap_(x.tanggal, r.dari, r.sampai); });
  var idUkurSet = {};
  idUkur.forEach(function (u) { idUkurSet[String(u.realisasi_id)] = u; });
  var idTim = {}, idRincian = {};
  idReal.forEach(function (x) {
    var nama = String(x.tim || '');
    idTim[nama] = idTim[nama] || { tim: nama, gardu: 0, terukur: 0, temuan: 0, status: 'LENGKAP', terakhir: '' };
    idTim[nama].gardu += 1;
    if (String(x.status_ukur || '') !== '' && String(x.status_ukur || '') !== 'BELUM') idTim[nama].terukur += 1;
    idTim[nama].temuan += Number(x.jumlah_temuan) || 0;
    var per = String(x.timestamp_update || '');
    if (per > idTim[nama].terakhir) idTim[nama].terakhir = per;
    var u = idUkurSet[String(x.realisasi_id)] || {};
    var bebanMaks = function (pre) {
      var a = [u[pre + '_beban_r'], u[pre + '_beban_s'], u[pre + '_beban_t']].map(angkaRekap_).filter(function (n) { return n !== null && n !== undefined; });
      return a.length ? Math.max.apply(null, a) : null;
    };
    (idRincian[nama] = idRincian[nama] || { tim: nama, baris: [] }).baris.push({
      gardu: String(x.no_gardu || ''), lokasi: String(x.penyulang || '') + (x.section ? ' · ' + String(x.section) : ''),
      tier: String(x.tier || ''), lwbp: bebanMaks('lwbp'), wbp: bebanMaks('wbp'),
      kondisi: String(x.status_ukur || ''), temuan: Number(x.jumlah_temuan) || 0, petugas: String(x.tim || '')
    });
  });

  // Temuan yang ditangani tiap tim Hartek (WO diteruskan ke tim itu) — dipakai kolom Temuan di rekap.
  bacaRekap_('ins_temuan', r).forEach(function (t) {
    if (!dalamRekap_(t.tanggal, r.dari, r.sampai) || !cocokPeny(t.penyulang)) return;
    var nama = String(t.tim_tindak_lanjut || '');
    if (nama && hartekTim[nama]) hartekTim[nama].temuan += 1;
  });

  console.log('getRekapLaporanPetugas ' + r.dari + '..' + r.sampai + ': ' + (Date.now() - mulaiRekap) + ' ms');
  return {
    rentang: { dari: r.dari, sampai: r.sampai },
    row: { tim: objekNilaiRekap_(rowTim), rincian: objekNilaiRekap_(rowRincian) },
    hartek: { tim: objekNilaiRekap_(hartekTim), rincian: objekNilaiRekap_(hartekRincian) },
    inspeksi: { gardu: { tim: objekNilaiRekap_(idTim), rincian: objekNilaiRekap_(idRincian) }, jaringan: { tim: objekNilaiRekap_(ijTim), rincian: objekNilaiRekap_(ijRincian) } }
  };
}


/**
 * Rincian tiang satu pekerjaan Inspeksi Jaringan (10 Des 2026, Ketua): nomor, jam, koordinat, hasil, segmen, dan acuan foto
 * TIANG/KEPALA dari db_Tiang (foto kiriman tim inspeksi menggantikan acuan; waktu + nama pengganti ikut). Foto diunduh web
 * lewat getFotoTiang (tiangId + slot). Server Hostinger yang menjawab; tanpa konf MySQL = dibaca dari Sheet salinan.
 */
function getRekapTiangJaringanPetugas_(sesi, data) {
  wajibRekapPetugas_(sesi);
  var d = validasi_(data, {
    realisasiId: { tipe: 'teks', maks: 40 },
    kodeRealisasi: { tipe: 'teks', maks: 80 }
  });
  if (!d.realisasiId && !d.kodeRealisasi) throw new SisiError_('DATA_TIDAK_VALID', 'realisasiId');
  var konf = inspeksiBacaKonf_();
  if (konf && d.realisasiId) {
    var h = kirimMysql_(konf, '/ekspor_inspeksi.php', { jenis: 'insjar_tiang', realisasi_id: String(d.realisasiId) });
    return { realisasiId: String(d.realisasiId), tiang: (h && h.tiang) || [] };
  }
  var kode = String(d.kodeRealisasi || '');
  var tiang = bacaRekap_('ins_tiang').filter(function (t) { return String(t.kode_realisasi || '') === kode; }).map(function (t) {
    return {
      tiangId: String(t.tiang_id || ''), nomor: String(t.nomor_tiang || ''), jam: jamRekap_(t.jam), hasil: String(t.hasil || ''),
      lat: angkaRekap_(t.lat), lng: angkaRekap_(t.lng), segmen: String(t.segmen || ''),
      adaTemuan: Number(t.jumlah_temuan) > 0,
      foto: { TIANG: String(t.foto_tiang_file_id || '') !== '', KEPALA: String(t.foto_kepala_file_id || '') !== '' },
      fotoPada: { TIANG: '', KEPALA: '' }, fotoOleh: { TIANG: '', KEPALA: '' }
    };
  });
  return { kodeRealisasi: kode, tiang: tiang };
}

function angkaRekap_(v) {
  if (v === '' || v === null || v === undefined) return null;
  var n = Number(v);
  return isFinite(n) ? n : null;
}

function jamRekap_(v) {
  var s = String(v || '');
  var m = /T(\d{2}:\d{2})/.exec(s) || /(\d{2}:\d{2})/.exec(s);
  return m ? m[1] : '';
}

function objekNilaiRekap_(o) {
  return Object.keys(o).sort().map(function (k) { return o[k]; });
}

/* ===== 2. Rekap temuan per objek inspeksi (Gardu / Jaringan) ===== */

/**
 * getRekapTemuanPetugas { dari, sampai, objek: 'Gardu'|'Jaringan', penyulang?, jenisTemuan?, status? }
 * -> { rentang, objek, ringkas: {total, belum, terkirim, dikerjakan, selesai}, baris: [...] }
 * Hanya temuan dari tim inspeksi objek itu (objek_inspeksi = objek).
 */
function getRekapTemuanPetugas_(sesi, data) {
  wajibRekapPetugas_(sesi);
  var r = rentangRekap_(data);
  var objek = String((data && data.objek) || 'Gardu');
  if (objek !== 'Gardu' && objek !== 'Jaringan') throw new SisiError_('DATA_TIDAK_VALID', 'objek');
  var peny = String((data && data.penyulang) || '').trim().toUpperCase();
  var jenis = String((data && data.jenisTemuan) || '').trim();
  var status = String((data && data.status) || '').trim();

  var temuanRentang = bacaRekap_('ins_temuan', r);   // satu pembacaan per rentang: dipakai daftar dan pilihan jenis
  var baris = temuanRentang.filter(function (t) {
    if (!dalamRekap_(t.tanggal, r.dari, r.sampai)) return false;
    if (String(t.objek_inspeksi || '') !== objek) return false;
    if (peny && String(t.penyulang || '').trim().toUpperCase() !== peny) return false;
    if (jenis && String(t.jenis_temuan || '') !== jenis) return false;
    if (status && String(t.status_wo || '') !== status) return false;
    return String(t.temuan_id || '') !== '';
  }).map(function (t) {
    return {
      temuanId: String(t.temuan_id), tanggal: tglRekap_(t.tanggal), kodeTemuan: String(t.kode_temuan || ''),
      penyulang: String(t.penyulang || ''), section: String(t.section || ''),
      jenisTemuan: String(t.jenis_temuan || ''), deskripsi: String(t.deskripsi || ''),
      statusWo: String(t.status_wo || ''), statusLabel: REKAP_STATUS_WO_[String(t.status_wo || '')] || 'Belum diteruskan'
    };
  }).sort(function (a, b) {
    if (a.tanggal !== b.tanggal) return a.tanggal < b.tanggal ? -1 : 1;
    return a.kodeTemuan < b.kodeTemuan ? -1 : 1;
  });

  var ringkas = { total: baris.length, belum: 0, terkirim: 0, dikerjakan: 0, selesai: 0 };
  baris.forEach(function (b) {
    if (b.statusWo === '') ringkas.belum += 1;
    else if (b.statusWo === 'TERKIRIM') ringkas.terkirim += 1;
    else if (b.statusWo === 'DIKERJAKAN') ringkas.dikerjakan += 1;
    else if (b.statusWo === 'SELESAI') ringkas.selesai += 1;
  });

  var jenisTersedia = {};
  temuanRentang.forEach(function (t) {
    if (String(t.objek_inspeksi || '') !== objek) return;
    var n = String(t.jenis_temuan || '');
    if (n !== '') jenisTersedia[n] = true;
  });

  return {
    rentang: { dari: r.dari, sampai: r.sampai }, objek: objek, penyulang: peny, jenisTemuan: jenis, status: status,
    ringkas: ringkas, jenisTersedia: Object.keys(jenisTersedia).sort(), baris: baris
  };
}

/* ===== 3. Detail satu temuan (hasil inspeksi, foto, penerusan WO, tim, foto eksekusi) ===== */

/**
 * getRekapTemuanDetailPetugas { temuanId } -> {
 *   temuan: {...}, wo: {...}, tim: {...}, foto: {temuanId, temuanTambahanId, sebelumId, pekerjaanId, sesudahId}
 * }
 */
function getRekapTemuanDetailPetugas_(sesi, data) {
  wajibRekapPetugas_(sesi);
  var d = validasi_(data, { temuanId: { tipe: 'teks', wajib: true, maks: 60 } });
  var semua = bacaRekap_('ins_temuan');
  var t = semua.filter(function (x) { return String(x.temuan_id) === String(d.temuanId); })[0];
  if (!t) throw new SisiError_('DATA_TIDAK_DITEMUKAN', d.temuanId);
  var lanjut = bacaRekap_('ins_tindak_lanjut').filter(function (x) { return String(x.temuan_id) === String(d.temuanId); });
  var pertama = lanjut[0] || {};
  return {
    temuan: {
      temuanId: String(t.temuan_id), kodeTemuan: String(t.kode_temuan || ''), tanggal: tglRekap_(t.tanggal),
      objek: String(t.objek_inspeksi || ''), penyulang: String(t.penyulang || ''), section: String(t.section || ''),
      nomorTiang: String(t.nomor_tiang || ''), noGardu: String(t.no_gardu || ''), jenisTemuan: String(t.jenis_temuan || ''),
      deskripsi: String(t.deskripsi || ''), koordinat: String(t.koordinat || ''),
      timInspeksi: String(t.tim || ''), petugas: String(t.dibuat_oleh || ''),
      statusWo: String(t.status_wo || ''), statusLabel: REKAP_STATUS_WO_[String(t.status_wo || '')] || 'Belum diteruskan'
    },
    wo: {
      diteruskanOleh: String(t.diteruskan_oleh || ''), waktuDiteruskan: String(t.waktu_diteruskan || ''),
      timTindakLanjut: String(t.tim_tindak_lanjut || ''), jenisTim: String(t.jenis_tim_tindak_lanjut || ''),
      dimulaiOleh: String(t.dimulai_oleh || ''), waktuMulai: String(t.waktu_mulai || ''),
      diselesaikanOleh: String(t.diselesaikan_oleh || ''), waktuSelesai: String(t.waktu_selesai || ''),
      jumlahPekerjaan: Number(t.jumlah_pekerjaan) || 0,
      pekerjaan: lanjut.map(function (x) {
        return { pekerjaan: String(x.pekerjaan || ''), jumlah: Number(x.jumlah) || 0, satuan: String(x.satuan || ''), status: String(x.status || '') };
      })
    },
    foto: {
      temuanId: String(t.foto_temuan_file_id || ''), temuanTambahanId: String(t.foto_tiang_file_id || ''),
      sebelumId: String(pertama.foto_sebelum_file_id || ''), pekerjaanId: String(pertama.foto_pekerjaan_file_id || ''),
      sesudahId: String(pertama.foto_sesudah_file_id || '')
    }
  };
}

/* ===== 4. Satu foto temuan/WO untuk unduhan (Drive privat dibaca server) ===== */

/**
 * getRekapFotoPetugas { temuanId, slot: TEMUAN|TEMUAN2|SEBELUM|PEKERJAAN|SESUDAH, tlId?, ukuran: KECIL|PENUH }
 * Hanya foto yang memang tercatat pada temuan/WO itu — bukan ID Drive sembarang.
 */
function getRekapFotoPetugas_(sesi, data) {
  wajibRekapPetugas_(sesi);
  var d = validasi_(data, {
    temuanId: { tipe: 'teks', wajib: true, maks: 60 },
    tlId: { tipe: 'teks', maks: 60 },
    slot: { tipe: 'pilihan', wajib: true, pilihan: ['TEMUAN', 'TEMUAN2', 'SEBELUM', 'PEKERJAAN', 'SESUDAH'] },
    ukuran: { tipe: 'pilihan', pilihan: ['KECIL', 'PENUH'] }
  });
  var t = bacaRekap_('ins_temuan').filter(function (x) { return String(x.temuan_id) === String(d.temuanId); })[0];
  if (!t) throw new SisiError_('DATA_TIDAK_DITEMUKAN', 'temuan');
  if (d.slot === 'TEMUAN') return jawabFotoDriveWo_(String(t.foto_temuan_file_id || ''), d.slot, d.ukuran, { temuanId: String(t.temuan_id) });
  if (d.slot === 'TEMUAN2') return jawabFotoDriveWo_(String(t.foto_tiang_file_id || ''), d.slot, d.ukuran, { temuanId: String(t.temuan_id) });
  var kolom = { SEBELUM: 'foto_sebelum_file_id', PEKERJAAN: 'foto_pekerjaan_file_id', SESUDAH: 'foto_sesudah_file_id' }[d.slot];
  var lanjut = bacaRekap_('ins_tindak_lanjut').filter(function (x) {
    return String(x.temuan_id) === String(d.temuanId) && (!d.tlId || String(x.tl_id) === String(d.tlId));
  })[0];
  return jawabFotoDriveWo_(String((lanjut || {})[kolom] || ''), d.slot, d.ukuran, { temuanId: String(t.temuan_id) });
}

/* ===== 5. Alat sekali jalan: daftarkan menu + hak akses ===== */

/**
 * ADMIN_daftarkanMenuRekapPetugas() — jalankan sekali dari editor Apps Script.
 * Menambah baris db_Menu (platform WEB) dan db_Akses untuk ADMIN / SUPER / ADMIN_ES bila belum ada.
 * Aman dijalankan berulang: baris yang sudah ada tidak digandakan.
 */
function ADMIN_daftarkanMenuRekapPetugas() {
  pastikanPemilik_();
  var menu = tabel_('MASTER_SHEET_ID', 'db_Menu');
  var akses = tabel_('MASTER_SHEET_ID', 'db_Akses');
  var ada = menu.rows.filter(function (r) { return String(r.menu_kode) === 'OPS_REKAP_PETUGAS'; }).length > 0;
  if (!ada) {
    var urut = 0;
    menu.rows.forEach(function (r) { urut = Math.max(urut, Number(r.urutan) || 0); });
    menu.sheet.appendRow(['OPS_REKAP_PETUGAS', 'Rekap Laporan Petugas', 'WEB', '', String(urut + 1), 'YA']);
    console.log('db_Menu: OPS_REKAP_PETUGAS ditambahkan.');
  }
  ['ADMIN', 'SUPER', 'ADMIN_ES'].forEach(function (role) {
    var punya = akses.rows.filter(function (r) { return String(r.role) === role && String(r.menu_kode) === 'OPS_REKAP_PETUGAS'; }).length > 0;
    if (!punya) { akses.sheet.appendRow([role, '', 'OPS_REKAP_PETUGAS', 'LIHAT']); console.log('db_Akses: ' + role + ' mendapat OPS_REKAP_PETUGAS.'); }
  });
  return { menu: ada ? 'sudah ada' : 'ditambahkan', akses: 'diperiksa' };
}
