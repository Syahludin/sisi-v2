/**
 * 26 Nov 2026 (permintaan Master Guswan): menu web "Hasil C4A" (OPS_C4A) untuk paparan ke manager. Spec: docs/superpowers/specs/2026-11-26-menu-c4a-hasil-design.md.
 * Satu jawaban: per penyulang > section (km C4A + tim inspeksi, tanggal terakhir, pekerjaan bulan terakhir, temuan per status), persentase
 * dihitung di web dari panjang aset lapangan (SUTM). Tim inspeksi = total tiang realisasi x LAP_KMS_PER_TIANG_ (sama dengan GASPOL UP3).
 */

function hcNorm_(v) { return String(v === null || v === undefined ? '' : v).replace(/\s+/g, ' ').trim().toLowerCase(); }
function hcBulat_(v) { return Math.round((Number(v) || 0) * 100) / 100; }
/** 'BIKANG ' -> 'Bikang' (nama penyulang seragam tanpa beda huruf besar / kecil dan spasi). */
function hcProper_(v) { return String(v || '').replace(/\s+/g, ' ').trim().toLowerCase().replace(/(^|[\s\-/.(])(\S)/g, function (_, a, b) { return a + b.toUpperCase(); }); }

/** Aktivitas pada satu bulan ('YYYY-MM'), terbaru dulu. Bulan kosong = tidak ada. */
function bulanSaja_(akt, bulan) {
  return bulan ? (akt || []).filter(function (a) { return a.tanggal.slice(0, 7) === bulan; }).sort(function (a, b) { return a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0; }) : [];
}

/**
 * v1.0.95 (26 Nov 2026): x diinspeksi per penyulang = putaran. Putaran pertama dihitung dari inspeksi tim pertama; jumlah realisasi
 * (km tiang) dikumpulkan urut tanggal, tiap kali melebihi aset penyulang masuk putaran berikutnya (+1), sisa lewat dibawa.
 * Tanpa aset (0) = 1 putaran bila ada inspeksi.
 */
function hcKaliPutaran_(realisasi, asetKm) {
  var urut = (realisasi || []).slice().sort(function (a, b) { return a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : 0; });
  if (!urut.length) return 0;
  if (!(asetKm > 0)) return 1;
  var kali = 1, terkumpul = 0;
  urut.forEach(function (r) {
    terkumpul += r.km;
    while (terkumpul > asetKm) { terkumpul -= asetKm; kali++; }
  });
  return kali;
}

/** 'YYYY-MM-DD' + n bulan kalender; hari dijepit ke akhir bulan tujuan (31 Agu + 6 bulan = 28 Feb). */
function hcTambahBulan_(iso, n) {
  var y = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7)) - 1 + n, d = Number(iso.slice(8, 10));
  var akhir = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), t = new Date(Date.UTC(y, m, Math.min(d, akhir)));
  return t.toISOString().slice(0, 10);
}

/**
 * Berapa kali jaringan diinspeksi tim inspeksi jaringan: tanggal paling awal = 1; tanggal berikutnya +1 hanya bila LEWAT 6 bulan dari inspeksi
 * yang terakhir terhitung (inspeksi < 6 bulan sesudahnya bukan inspeksi ulang). Urutan masukan bebas, tanggal ganda dihitung satu. Murni (diuji).
 */
function hcKaliInspeksi_(tanggal) {
  var u = {}, urut = [];
  (tanggal || []).forEach(function (t) { if (t && !u[t]) { u[t] = true; urut.push(t); } });
  urut.sort();
  var kali = 0, batas = '';
  urut.forEach(function (t) { if (!kali || t > batas) { kali++; batas = hcTambahBulan_(t, 6); } });
  return kali;
}

/**
 * Susun jawaban dari sumber mentah. Murni (diuji).
 * src: { aset: [{ penyulang, km }], c4a: [{ penyulang, section, tanggal, siapa, km, temuan }], insjar: [{ penyulang, section, tanggal, siapa, tiang, temuan }],
 *        temuan: [{ penyulang, section, status }], urutan: { 'penyulang|section' (hcNorm_): nomor } }
 */
function susunHasilC4a_(src) {
  var peny = {}, orang = {}, asetTotal = 0;
  // Daftar penyulang dan section dari db_Jaringan (src.master, aktif). Data lain (aset, C4A, realisasi inspeksi, temuan) hanya
  // dicocokkan ke daftar itu; yang tidak ada di db_Jaringan dibuang, supaya nama section di tabel selalu sama dengan master.
  var ambilPeny = function (nama, buat) {
    var k = hcNorm_(nama);
    if (!peny[k] && buat) peny[k] = { nama: hcProper_(nama), asetKm: 0, secs: {}, timKm: [] };
    return peny[k] || null;
  };
  var ambilSec = function (p, nama, k, buat) {
    var sk = hcNorm_(nama);
    if (!p.secs[sk] && buat) p.secs[sk] = { nama: String(nama || '').trim(), nomor: (src.urutan || {})[k + '|' + sk] || 0, c4aKm: 0, tiang: 0, akhir: '', akhirC4a: '', akt: [], aktC4a: [], tglTim: [], orang: {}, temuan: { baru: 0, onProgress: 0, selesai: 0 } };
    return p.secs[sk] || null;
  };
  (src.master || []).forEach(function (m) { ambilSec(ambilPeny(m.penyulang, true), m.section, hcNorm_(m.penyulang), true); });
  (src.aset || []).forEach(function (a) {
    var p = ambilPeny(a.penyulang); if (!p) return;
    p.asetKm = hcBulat_(p.asetKm + (Number(a.km) || 0)); asetTotal += Number(a.km) || 0;
  });
  var catat = function (s, a) {
    // v1.0.95 (26 Nov 2026): terakhir diinspeksi (tim inspeksi jaringan) + pekerjaan bulan terakhir hanya dari realisasi tim;
    // terakhir diinspeksi (pegawai) dari laporan C4A
    if (a.jenis !== 'C4A') {
      s.akt.push(a);
      if (a.tanggal > s.akhir) s.akhir = a.tanggal;
    } else {
      s.aktC4a.push(a);
      if (a.tanggal > s.akhirC4a) s.akhirC4a = a.tanggal;
    }
    var ko = a.siapa + '\u0001' + a.jenis, ks = s.orang[ko] || (s.orang[ko] = { siapa: a.siapa, jenis: a.jenis, laporan: 0, km: 0, tiang: 0, temuan: 0 });
    var kg = orang[ko] || (orang[ko] = { siapa: a.siapa, jenis: a.jenis, laporan: 0, km: 0, tiang: 0, temuan: 0, terakhir: '' });
    [ks, kg].forEach(function (o) { o.laporan++; o.km += a.km; o.tiang += a.tiang; o.temuan += a.temuan; });
    if (a.tanggal > kg.terakhir) kg.terakhir = a.tanggal;
  };
  (src.c4a || []).forEach(function (r) {
    var p = ambilPeny(r.penyulang), s = p && ambilSec(p, r.section, hcNorm_(r.penyulang));
    if (!s) return;
    var km = hcBulat_(r.km);
    s.c4aKm += km;
    catat(s, { tanggal: r.tanggal, siapa: String(r.siapa || ''), jenis: 'C4A', km: km, tiang: 0, temuan: Number(r.temuan) || 0 });
  });
  (src.insjar || []).forEach(function (r) {
    var p = ambilPeny(r.penyulang), s = p && ambilSec(p, r.section, hcNorm_(r.penyulang));
    if (!s) return;
    var tiang = Number(r.tiang) || 0;
    p.timKm.push({ tanggal: r.tanggal, km: tiang * LAP_KMS_PER_TIANG_ });
    s.tiang += tiang;
    s.tglTim.push(r.tanggal);
    catat(s, { tanggal: r.tanggal, siapa: String(r.siapa || ''), jenis: 'Tim Inspeksi', km: hcBulat_(tiang * LAP_KMS_PER_TIANG_), tiang: tiang, temuan: Number(r.temuan) || 0 });
  });
  (src.temuan || []).forEach(function (t) {
    var p = ambilPeny(t.penyulang), s = p && ambilSec(p, t.section, hcNorm_(t.penyulang)), st = String(t.status || '');
    if (!s) return;
    if (st === WO_STATUS_.selesai) s.temuan.selesai++; else if (st === WO_STATUS_.kirim || st === WO_STATUS_.kerja) s.temuan.onProgress++; else s.temuan.baru++;
  });
  var nomorUrut = function (s) { return s.nomor > 0 ? s.nomor : 1e9; };
  var daftarOrang = function (m) {
    return Object.keys(m).map(function (k) { var o = m[k]; o.km = hcBulat_(o.km); return o; }).sort(function (a, b) {
      return b.km - a.km || ((b.terakhir || '') < (a.terakhir || '') ? -1 : (b.terakhir || '') > (a.terakhir || '') ? 1 : 0);
    });
  };
  var penyulang = Object.keys(peny).map(function (k) {
    var p = peny[k], t = { baru: 0, onProgress: 0, selesai: 0 }, akhir = '', akhirC4a = '', c4a = 0, tiang = 0, aktC4a = [];
    var section = Object.keys(p.secs).map(function (sk) {
      var s = p.secs[sk], bulan = s.akhir.slice(0, 7);
      ['baru', 'onProgress', 'selesai'].forEach(function (x) { t[x] += s.temuan[x]; });
      c4a += s.c4aKm; tiang += s.tiang;
      if (s.akhir > akhir) akhir = s.akhir;
      if (s.akhirC4a > akhirC4a) akhirC4a = s.akhirC4a;
      aktC4a = aktC4a.concat(s.aktC4a);
      return { nama: s.nama, nomor: s.nomor, c4aKm: hcBulat_(s.c4aKm), timKm: hcBulat_(s.tiang * LAP_KMS_PER_TIANG_), tiang: s.tiang, akhir: s.akhir, akhirC4a: s.akhirC4a, kali: hcKaliInspeksi_(s.tglTim), temuan: s.temuan,
               orang: daftarOrang(s.orang).map(function (o) { return { siapa: o.siapa, jenis: o.jenis, laporan: o.laporan, km: o.km, tiang: o.tiang }; }),
               aktivitas: bulanSaja_(s.akt, bulan),
               aktivitasPegawai: bulanSaja_(s.aktC4a, s.akhirC4a.slice(0, 7)) };
    }).sort(function (a, b) { return nomorUrut(a) - nomorUrut(b) || (a.nama < b.nama ? -1 : a.nama > b.nama ? 1 : 0); });
    return { nama: p.nama, asetKm: hcBulat_(p.asetKm), c4aKm: hcBulat_(c4a), timKm: hcBulat_(tiang * LAP_KMS_PER_TIANG_), tiang: tiang, akhir: akhir, akhirC4a: akhirC4a, aktivitasPegawai: bulanSaja_(aktC4a, akhirC4a.slice(0, 7)), kali: hcKaliPutaran_(p.timKm, p.asetKm), temuan: t, section: section };
  }).sort(function (a, b) { return a.nama < b.nama ? -1 : a.nama > b.nama ? 1 : 0; });
  return { penyulang: penyulang, orang: daftarOrang(orang), asetKm: hcBulat_(asetTotal) };
}

/** Panjang aset lapangan (SUTM operasi, tidak hilang, sudah terpetakan) per penyulang lapangan: aturan tab Lapangan web/src/asetItb.js. */
function asetHasilC4a_() {
  var c = cfg_(), hasil = {};
  if (!c.SISI_ITB_SHEET_ID) return [];
  tabel_('SISI_ITB_SHEET_ID', ASET_SHEET_).rows.filter(function (r) { return r.kunci; }).forEach(function (r) {
    var o = keluarAset_(r);
    if (o.hilang || !o.pnyLap || o.sumber === 'BELUM' || String(o.status).toUpperCase() !== 'OPERATING' || o.kategori !== 'SUTM') return;
    var k = hcNorm_(o.pnyLap);
    if (!hasil[k]) hasil[k] = { penyulang: o.pnyLap, km: 0 };
    hasil[k].km += o.panjang;
  });
  return Object.keys(hasil).map(function (k) { return hasil[k]; });
}

/** Baca sumber mentah dalam rentang [dari, sampai] (modul yang belum diatur = kosong). */
function bacaSumberHasilC4a_(dari, sampai) {
  var c = cfg_(), dalam = function (t) { return !!t && t >= dari && t <= sampai; };
  var src = { aset: asetHasilC4a_(), c4a: [], insjar: [], temuan: [], urutan: {}, master: [] };
  tabel_('MASTER_SHEET_ID', 'db_Jaringan').rows.forEach(function (j) {
    var n = Number(j.urutan) || 0;
    if (n > 0) src.urutan[hcNorm_(j.penyulang) + '|' + hcNorm_(j.section)] = n;
    if (isAktif_(j.aktif) && String(j.penyulang || '').trim() && String(j.section || '').trim()) src.master.push({ penyulang: String(j.penyulang), section: String(j.section) });
  });
  var nama = {};
  try { tabel_('MASTER_SHEET_ID', 'db_Users').rows.forEach(function (u) { nama[String(u.user_id)] = String(u.nama || u.username || '').trim(); }); } catch (e) { /* tanpa nama: dibuat_oleh */ }
  tabelLaporanC4A_().rows.forEach(function (r) {
    var t = tglTeksC4A_(r.tanggal);
    if (!dalam(t) || !String(r.penyulang || '').trim()) return;
    if (String(r.metode_jarak) === 'REALISASI') return;   // laporan sintetis migrasi: dari realisasi tim, sudah dihitung sebagai Tim Inspeksi
    src.c4a.push({ penyulang: String(r.penyulang), section: String(r.section || ''), tanggal: t, siapa: nama[String(r.user_id)] || String(r.dibuat_oleh || ''),
                   km: Number(r.jarak_km) || 0, temuan: Number(r.jumlah_temuan) || 0 });
  });
  if (c.INSJAR_SHEET_ID) {
    var hdr = {};
    barisInspeksi_(INSJAR_SHEET_.HEADER).forEach(function (h) { if (String(h.status || 'AKTIF').trim() === 'AKTIF') hdr[String(h.header_id)] = String(h.tim || '').trim(); });
    barisInspeksi_(INSJAR_SHEET_.REALISASI).forEach(function (r) {
      var t = tglInsJar_(r);
      if (!(String(r.header_id) in hdr) || !dalam(t) || !String(r.penyulang || '').trim()) return;
      src.insjar.push({ penyulang: String(r.penyulang), section: String(r.section || ''), tanggal: t, siapa: hdr[String(r.header_id)] || 'Tim inspeksi',
                        tiang: Number(r.total_tiang) || 0, temuan: Number(r.jumlah_temuan) || 0 });
    });
  }
  tabelTemuanWo_().rows.forEach(function (t) {
    if (!String(t.penyulang || '').trim() || !String(t.section || '').trim() || temuanBatalWo_(t) || objekTemuanRekap_(t) !== 'Jaringan' || !dalam(tglInsJar_(t))) return;
    src.temuan.push({ penyulang: String(t.penyulang), section: String(t.section), status: String(t.status_wo || '') });
  });
  return src;
}

/** getHasilC4a { dari, sampai } (admin, menu OPS_C4A; maks setahun penuh) -> { dari, sampai, hariIni, ...susunHasilC4a_ }. */
function getHasilC4a_(sesi, data) {
  wajibAdminWo_(sesi);
  var d = validasi_(data, { dari: { tipe: 'tanggal', wajib: true }, sampai: { tipe: 'tanggal', wajib: true } });
  if (d.dari > d.sampai) throw new SisiError_('TANGGAL_DI_LUAR_BATAS', 'dari > sampai');
  if (selisihHari_(d.dari, d.sampai) > 366) throw new SisiError_('TANGGAL_DI_LUAR_BATAS', 'maks 366 hari');
  var hasil = susunHasilC4a_(bacaSumberHasilC4a_(d.dari, d.sampai));
  hasil.dari = d.dari; hasil.sampai = d.sampai; hasil.hariIni = tanggalHariIniHartek_();
  return hasil;
}
