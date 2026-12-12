/**
 * Panjang realisasi Inspeksi Jaringan dari tiang (rencana 2 Des 2026 tahap B, aturan v25-v27 di spec realisasi-tiang).
 * Panjang = JUMLAH JARAK TIANG (garis lurus antar tiang berurutan, urutan hulu -> hilir), per realisasi (tanggal + tim + tier +
 * penyulang). 9 Des 2026 (Ketua): rute jalan kendaraan TIDAK dipakai — 71 tiang harusnya ± 3,5 kmS, bukan 69 km odometer.
 * Km awal / akhir realisasi tetap odometer kendaraan, tidak dipakai di sini.
 *
 * Bentuk kode: perencana murni (rencanaPanjangTiang_, tanpa I/O) + penghitung rute (jarakRantaiInsJar_, rute disuntik) + penerap
 * (prosesPanjangInsJar_, menulis insjar_realisasi). Percabangan: tiap tiang yang diinspeksi dihitung jaraknya ke tiang diinspeksi
 * terdekat di sisi hulu, jadi jalur cabang tidak menggandakan jarak ruas yang sama.
 * status_panjang: MENUNGGU (diminta, belum dihitung) | SELESAI | PENGGANTI (selesai, ada tiang diganti tiang terverifikasi sebelumnya)
 * | CURIGA (hasil dihitung tetapi rata-rata > 250 m/tiang: koordinat / induk perlu dibetulkan)
 * | GAGAL (Maps gagal, diulang setelah jeda) | BUTUH_DATA (tiang tanpa koordinat dan tanpa pengganti, perlu dibetulkan manual).
 */

var PANJANG_TITIK_RUTE_MAKS_ = 25;   // asal + 23 titik singgah + tujuan, batas DirectionFinder
/** 9 Des 2026 (Ketua): patokan kesepakatan 1 tiang = 50 m (0,05 km), sama dengan LAP_KMS_PER_TIANG_.
 *  Dipakai bila koordinat / induk tiang tidak wajar sehingga jumlah jarak tiang melampaui 250 m/tiang. */
var PANJANG_TIANG_STANDAR_KM_ = 0.05;

function kosongPanjang_(v) { return v === '' || v === null || v === undefined; }

/** Koordinat sah {lat, lng} dari pasangan nilai, atau null. (0, 0) dianggap kosong. */
function koordPanjang_(lat, lng) {
  if (kosongPanjang_(lat) || kosongPanjang_(lng)) return null;
  var a = Number(lat), b = Number(lng);
  if (!isFinite(a) || !isFinite(b) || (a === 0 && b === 0)) return null;
  return { lat: a, lng: b };
}

/** Koordinat satu tiang: titik yang dicatat saat inspeksi, lalu koordinat lapangan db_Tiang, GIS, aset. */
function koordTiangPanjang_(baris, tiang) {
  return koordPanjang_(baris && baris.lat, baris && baris.lng)
    || koordPanjang_(tiang && tiang.lat, tiang && tiang.lng)
    || koordPanjang_(tiang && tiang.lat_gis, tiang && tiang.lng_gis)
    || koordPanjang_(tiang && tiang.lat_aset, tiang && tiang.lng_aset);
}

/** Tiang terverifikasi pertama ke arah hulu (induk) yang punya koordinat: { id, koord } atau null. */
function penggantiTiangPanjang_(id, induk, tiang) {
  var lihat = {}, x = induk[id];
  lihat[id] = true;
  while (x && !lihat[x]) {
    lihat[x] = true;
    var t = tiang[x];
    if (t && String(t.status_verifikasi) === 'TERVERIFIKASI') {
      var k = koordTiangPanjang_(null, t);
      if (k) return { id: String(x), koord: k };
    }
    x = induk[x];
  }
  return null;
}

/**
 * Perencana murni. src = {
 *   baris: [baris insjar_tiang satu realisasi] (tiang_id, nomor_tiang, urutan_jalur, hasil, lat, lng),
 *   tiang: { tiang_id: baris db_Tiang }, induk: { tiang_id: induk_tiang_id } (sirkuit penyulang itu) }
 * -> { status: 'SIAP' | 'BUTUH_DATA', bantu, titik: [{ id, nomor, lat, lng }] urut hulu -> hilir, rantai: [[titik...]] (tiap rantai
 *      = rute berurutan), jumlahTiang, awalId, akhirId, pengganti: [{ tiang, pengganti }] }
 */
function rencanaPanjangTiang_(src) {
  var tiang = src.tiang || {}, induk = src.induk || {};
  var node = {}, daftar = [], sudah = {}, tanpa = [], pengganti = [];
  (src.baris || []).forEach(function (b) {
    var id = String(b.tiang_id || '').trim();
    if (!id || sudah[id] || String(b.hasil) === 'TIDAK_DITEMUKAN') return;   // tiang yang tidak ada tidak dilewati petugas
    sudah[id] = true;
    var nomor = String(b.nomor_tiang || (tiang[id] && (tiang[id].nomor_tiang || tiang[id].nama)) || id);
    var k = koordTiangPanjang_(b, tiang[id]), eff = id;
    if (!k) {
      var g = penggantiTiangPanjang_(id, induk, tiang);
      if (!g) { tanpa.push(nomor); return; }
      eff = g.id; k = g.koord;
      pengganti.push({ tiang: nomor, pengganti: String((tiang[eff] && (tiang[eff].nomor_tiang || tiang[eff].nama)) || eff) });
    }
    if (!node[eff]) {
      node[eff] = { id: eff, nomor: eff === id ? nomor : String((tiang[eff] && (tiang[eff].nomor_tiang || tiang[eff].nama)) || eff),
        lat: k.lat, lng: k.lng, urutan: Number(b.urutan_jalur) || 0 };
      daftar.push(node[eff]);
    }
  });
  if (tanpa.length) {
    return { status: 'BUTUH_DATA', bantu: 'tiang tanpa koordinat dan tanpa pengganti terverifikasi: ' + tanpa.slice(0, 10).join(', ') + (tanpa.length > 10 ? ' (+' + (tanpa.length - 10) + ')' : ''),
      titik: [], rantai: [], jumlahTiang: daftar.length, awalId: '', akhirId: '', pengganti: pengganti, tanpaKoordinat: tanpa };
  }
  var adaTopologi = daftar.some(function (n) { return !!induk[n.id]; });
  var kedalaman = {}, hulu = {};
  var banding = function (a, b) {
    return (kedalaman[a.id] - kedalaman[b.id]) || (a.urutan - b.urutan) || String(a.nomor).localeCompare(String(b.nomor)) || String(a.id).localeCompare(String(b.id));
  };
  if (adaTopologi) {
    daftar.forEach(function (n) {
      var lihat = {}, x = induk[n.id], d = 0, dekat = '';
      lihat[n.id] = true;
      while (x && !lihat[x]) {
        lihat[x] = true; d++;
        if (!dekat && node[x]) dekat = x;
        x = induk[x];
      }
      kedalaman[n.id] = d; hulu[n.id] = dekat;
    });
    daftar.sort(banding);
  } else {
    daftar.forEach(function (n) { kedalaman[n.id] = 0; });
    daftar.sort(banding);
    daftar.forEach(function (n, i) { hulu[n.id] = i ? daftar[i - 1].id : ''; });
  }
  var anak = {};
  daftar.forEach(function (n) { if (hulu[n.id]) { (anak[hulu[n.id]] = anak[hulu[n.id]] || []).push(n); } });
  var rantai = [];
  var mulai = function (awal, ikut) {
    var r = ikut ? [node[awal], ikut] : [node[awal]], cur = ikut ? ikut.id : awal;
    var antre = [];
    for (;;) {
      var c = anak[cur];
      if (!c || !c.length) break;
      for (var i = 1; i < c.length; i++) antre.push([cur, c[i]]);
      r.push(c[0]); cur = c[0].id;
    }
    if (r.length > 1) rantai.push(r);
    antre.forEach(function (e) { mulai(e[0], e[1]); });
  };
  daftar.forEach(function (n) { if (!hulu[n.id]) mulai(n.id, null); });
  var titik = daftar.map(function (n) { return { id: n.id, nomor: n.nomor, lat: n.lat, lng: n.lng }; });
  return { status: 'SIAP', bantu: '', titik: titik, rantai: rantai.map(function (r) { return r.map(function (n) { return { id: n.id, nomor: n.nomor, lat: n.lat, lng: n.lng }; }); }),
    jumlahTiang: daftar.length, awalId: daftar.length ? daftar[0].id : '', akhirId: daftar.length ? daftar[daftar.length - 1].id : '',
    pengganti: pengganti, tanpaKoordinat: [] };
}

/**
 * 9 Des 2026 (Ketua): panjang realisasi = JUMLAH JARAK TIANG, bukan rute jalan kendaraan.
 * Jarak antar tiang berurutan dihitung garis lurus (haversine, meter). Rute Maps dibuang karena menghasilkan
 * angka odometer-jalan (71 tiang bisa 69 km) padahal kesepakatan: 71 tiang ± 3,5 kmS (rata-rata gawang ± 50 m).
 */
function jarakGarisM_(a, b) {
  var R = 6371000, rad = Math.PI / 180;
  var dLat = (Number(b.lat) - Number(a.lat)) * rad, dLng = (Number(b.lng) - Number(a.lng)) * rad;
  var la1 = Number(a.lat) * rad, la2 = Number(b.lat) * rad;
  var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * 9 Des 2026 (Ketua): panjang = panjang jaringan yang terbentuk dari tiang-tiang yang diinspeksi.
 * Dipakai Minimum Spanning Tree (Prim) atas koordinat tiang: setiap tiang tersambung ke tiang terdekat yang sudah masuk,
 * sehingga urutan induk / urutan jalur yang salah TIDAK lagi membuat jarak melompat (kasus Palas: 68,97 km -> ±3,4 km).
 * Hasil dalam meter. [jarak] disuntik di tes.
 */
function mstInsJar_(titik, jarak) {
  var f = jarak || jarakGarisM_;
  var n = (titik || []).length;
  if (n < 2) return 0;
  var masuk = [true], total = 0, terbaik = [];
  for (var i = 0; i < n; i++) terbaik[i] = i === 0 ? 0 : f(titik[0], titik[i]);
  for (var langkah = 1; langkah < n; langkah++) {
    var pilih = -1;
    for (var j = 0; j < n; j++) {
      if (masuk[j]) continue;
      if (pilih < 0 || terbaik[j] < terbaik[pilih]) pilih = j;
    }
    masuk[pilih] = true;
    total += terbaik[pilih];
    for (var k = 0; k < n; k++) {
      if (masuk[k]) continue;
      var m = f(titik[pilih], titik[k]);
      if (m < terbaik[k]) terbaik[k] = m;
    }
  }
  return total;
}

/** Total jarak (meter) semua rantai = jumlah jarak antar tiang berurutan (garis lurus). [jarak] disuntik di tes. */
function jarakRantaiInsJar_(rantai, jarak) {
  var f = jarak || jarakGarisM_;
  var total = 0;
  rantai.forEach(function (r) {
    for (var i = 1; i < r.length; i++) total += Number(f(r[i - 1], r[i])) || 0;
  });
  return total;
}

/** Baca tab kegiatan tiang. Satu tempat supaya sumber MySQL (tahap C) cukup diganti di sini. */
function barisTiangInsJar_(nama) {
  return tabelInsJar_(nama).rows;
}

/** Konteks baca untuk penghitungan: { tiang (baris insjar_tiang), master (db_Tiang per id), sirkuit (db_Tiang_Sirkuit) }. */
function bacaKonteksPanjangInsJar_() {
  var master = {};
  tabel_('TIANG_SHEET_ID', 'db_Tiang').rows.forEach(function (t) { if (t.tiang_id) master[String(t.tiang_id)] = t; });
  return { tiang: barisTiangInsJar_(INSJAR_SHEET_.TIANG), master: master, sirkuit: tabel_('TIANG_SHEET_ID', 'db_Tiang_Sirkuit').rows };
}

/** { panjangKm, metode: GARIS_LURUS | NOL, status, bantu, awalId, akhirId, jumlahTiang } untuk satu baris realisasi. */
function hitungPanjangInsJar_(real, ctx, rute) {
  var kunciPeny = kunciNama_(real.penyulang), induk = {};
  ctx.sirkuit.forEach(function (s) {
    if (kunciNama_(s.penyulang) === kunciPeny && s.induk_tiang_id && String(s.aktif) !== 'false' && String(s.aktif).toUpperCase() !== 'TIDAK') induk[String(s.tiang_id)] = String(s.induk_tiang_id);
  });
  var baris = ctx.tiang.filter(function (t) { return String(t.realisasi_id) === String(real.realisasi_id); });
  var p = rencanaPanjangTiang_({ baris: baris, tiang: ctx.master, induk: induk });
  var dasar = { awalId: p.awalId, akhirId: p.akhirId, jumlahTiang: p.jumlahTiang };
  if (p.status !== 'SIAP') return Object.assign({ panjangKm: null, metode: '', status: 'BUTUH_DATA', bantu: p.bantu }, dasar);
  if (!p.jumlahTiang) return Object.assign({ panjangKm: 0, metode: 'NOL', status: 'SELESAI', bantu: '' }, dasar);
  // 9 Des 2026 (Ketua): panjang realisasi = PANJANG JARINGAN (km), bukan jumlah tiang x 0,05.
  // Dihitung dari koordinat tiang memakai MST (Prim): setiap tiang tersambung ke tiang terdekat yang sudah masuk, sehingga
  // urutan/induk tiang yang zig-zag (kasus Palas: 68,97 km) tidak lagi membengkakkan hasil. 71 tiang Palas = 4,39 km.
  var bantu = p.pengganti.map(function (g) { return g.tiang + ' diganti ' + g.pengganti; }).join('; ');
  if (p.jumlahTiang < 2) return Object.assign({ panjangKm: 0, metode: 'NOL', status: p.pengganti.length ? 'PENGGANTI' : 'SELESAI', bantu: bantu }, dasar);
  var meter = mstInsJar_(p.titik, rute);
  var rerata = meter / p.jumlahTiang;
  if (rerata > 250) {
    // koordinat / jumlah tiang tidak wajar: jangan laporkan panjang jaringan palsu; pakai patokan 0,05 km/tiang + tanda
    return Object.assign({ panjangKm: Math.round(p.jumlahTiang * PANJANG_TIANG_STANDAR_KM_ * 100) / 100, metode: 'STANDAR', status: 'STANDAR',
      bantu: 'jarak koordinat tidak wajar (rata-rata ' + Math.round(rerata) + ' m/tiang): dipakai 0,05 km/tiang; periksa koordinat / induk tiang'
        + (bantu ? '; ' + bantu : '') }, dasar);
  }
  return Object.assign({ panjangKm: Math.round(meter) / 1000, metode: 'JARAK_TIANG', status: p.pengganti.length ? 'PENGGANTI' : 'SELESAI',
    bantu: bantu }, dasar);
}

/**
 * 9 Des 2026 (Ketua): panjang dihitung SEKETIKA saat laporan harian (Tier) ditutup — tanpa menunggu pemicu.
 * Menghitung semua realisasi milik header itu, menulis panjang_km/metode/status + tiang awal/akhir, dan menandai
 * ditutup_pada bila diminta. Hasil = jumlah realisasi yang dihitung.
 */
function hitungPanjangHeader_(headerId, opsi) {
  opsi = opsi || {};
  if (!headerId) return 0;
  var tR = tabelInsJar_(INSJAR_SHEET_.REALISASI), ctx = null, n = 0, sekarang = sekarangIso_();
  tR.rows.forEach(function (r) {
    if (String(r.header_id) !== String(headerId)) return;
    if (kosongPanjang_(r.penyulang)) return;
    ctx = ctx || bacaKonteksPanjangInsJar_();
    var h = hitungPanjangInsJar_(r, ctx, opsi.rute);
    var u = {
      panjang_km: h.panjangKm === null ? '' : h.panjangKm, metode_panjang: h.metode, status_panjang: h.status,
      tiang_awal_id: h.awalId, tiang_akhir_id: h.akhirId, diubah_oleh: 'SISTEM', timestamp_update: sekarang
    };
    if (opsi.tutup && kosongPanjang_(r.ditutup_pada)) u.ditutup_pada = sekarang;
    try {
      denganLock_(function () { return ubahBaris_(tR, 'realisasi_id', r.realisasi_id, u, r.revision); }, 30000);
    } catch (e) {
      if (!e || (e.kode !== 'KONFLIK_REVISION' && e.kode !== 'SERVER_SIBUK')) throw e;
      console.warn('panjang ' + r.kode_realisasi + ' ditunda: ' + e.kode);
      return;
    }
    if (h.bantu) console.warn('panjang ' + r.kode_realisasi + ': ' + h.status + ' ' + h.bantu);
    n++;
  });
  return n;
}

/**
 * Hitung panjang semua realisasi yang laporannya sudah dikirim (ditutup_pada terisi) dan status_panjang MENUNGGU, atau GAGAL yang sudah
 * lewat jeda. opsi { rute (tes), batasMs }. Rute dihitung DI LUAR lock; hasil ditulis dalam lock singkat dengan revision lama
 * (revision berubah = hasil dibuang, putaran berikutnya). Hasil = jumlah realisasi diproses.
 */
function prosesPanjangInsJar_(opsi) {
  opsi = opsi || {};
  // 9 Des 2026 (Ketua): sekali jalan setelah rumus MST dipasang, SEMUA realisasi tertutup dihitung ulang otomatis
  // (tanpa perlu editor). Ditandai di Script Property supaya hanya terjadi satu kali.
  var penanda = 'PANJANG_VERSI', versiKini = 'MST1';
  var sudah = '';
  try { sudah = String(PropertiesService.getScriptProperties().getProperty(penanda) || ''); } catch (e) { sudah = versiKini; }
  var migrasi = sudah !== versiKini;
  if (migrasi) opsi.paksa = true;
  var tR = tabelInsJar_(INSJAR_SHEET_.REALISASI), ctx = null, n = 0;
  tR.rows.forEach(function (r) {
    if (kosongPanjang_(r.ditutup_pada) || (opsi.batasMs && Date.now() > opsi.batasMs)) return;
    var st = String(r.status_panjang || '');
    // opsi.paksa (9 Des 2026): hitung ulang SEMUA realisasi yang sudah ditutup, termasuk yang dulu SELESAI dengan rumus rute jalan
    if (!opsi.paksa) {
      // 9 Des 2026: hasil rumus lama (metode_panjang RUTE_JALAN) dihitung ulang otomatis, tanpa perlu paksa manual
      var lamaRute = String(r.metode_panjang || '') === 'RUTE_JALAN';
      if (!lamaRute && st !== 'MENUNGGU' && st !== 'CURIGA' && !(st === 'GAGAL' && Date.now() - Date.parse(r.timestamp_update || 0) >= 5 * 60000)) return;
    }
    ctx = ctx || bacaKonteksPanjangInsJar_();
    var h = hitungPanjangInsJar_(r, ctx, opsi.rute);
    var u = { panjang_km: h.panjangKm === null ? '' : h.panjangKm, metode_panjang: h.metode, status_panjang: h.status,
      tiang_awal_id: h.awalId, tiang_akhir_id: h.akhirId, diubah_oleh: 'SISTEM' };
    try {
      denganLock_(function () { return ubahBaris_(tR, 'realisasi_id', r.realisasi_id, u, r.revision); }, 30000);
    } catch (e) {
      if (!e || (e.kode !== 'KONFLIK_REVISION' && e.kode !== 'SERVER_SIBUK')) throw e;
      console.warn('panjang ' + r.kode_realisasi + ' ditunda: ' + e.kode);
      return;
    }
    if (h.bantu) console.warn('panjang ' + r.kode_realisasi + ': ' + h.status + ' ' + h.bantu);
    n++;
  });
  if (migrasi) {
    try { PropertiesService.getScriptProperties().setProperty(penanda, versiKini); } catch (e) { /* tanpa properti: ulang lain kali */ }
  }
  return n;
}

/**
 * 9 Des 2026 (Ketua): diagnosa satu realisasi — tampilkan rantai, jarak tiap ruas, dan ruas yang mencurigakan (> 200 m).
 * Jalankan di editor: ADMIN_diagnosaPanjangInsJar('IJR-...'). Tanpa argumen = 5 realisasi terakhir yang sudah ditutup.
 */
function ADMIN_diagnosaPanjangInsJar(kodeRealisasi) {
  pastikanPemilik_();
  var tR = tabelInsJar_(INSJAR_SHEET_.REALISASI), ctx = bacaKonteksPanjangInsJar_();
  var daftar = tR.rows.filter(function (r) {
    if (kosongPanjang_(r.ditutup_pada)) return false;
    return kodeRealisasi ? String(r.kode_realisasi) === String(kodeRealisasi) : true;
  });
  if (!kodeRealisasi) daftar = daftar.slice(-5);
  if (!daftar.length) { console.log('Tidak ada realisasi tertutup yang cocok: ' + (kodeRealisasi || '(kosong)')); return null; }
  daftar.forEach(function (real) {
    var kunciPeny = kunciNama_(real.penyulang), induk = {};
    ctx.sirkuit.forEach(function (s2) {
      if (kunciNama_(s2.penyulang) === kunciPeny && s2.induk_tiang_id && String(s2.aktif) !== 'false' && String(s2.aktif).toUpperCase() !== 'TIDAK') induk[String(s2.tiang_id)] = String(s2.induk_tiang_id);
    });
    var baris = ctx.tiang.filter(function (t) { return String(t.realisasi_id) === String(real.realisasi_id); });
    var p = rencanaPanjangTiang_({ baris: baris, tiang: ctx.master, induk: induk });
    var meter = mstInsJar_(p.titik), meterRantai = jarakRantaiInsJar_(p.rantai);
    console.log('== ' + real.kode_realisasi + ' | ' + real.penyulang + ' | ' + real.tier + ' | ' + real.tanggal
      + ' | tiang ' + p.jumlahTiang + ' | rantai ' + p.rantai.length + ' | MST ' + (Math.round(meter) / 1000) + ' km'
      + ' | urutan topologi ' + (Math.round(meterRantai) / 1000) + ' km'
      + ' | status tersimpan ' + (real.status_panjang || '-') + '/' + (real.metode_panjang || '-'));
    console.log('   tiang tanpa koordinat & tanpa pengganti: ' + ((p.tanpaKoordinat || []).join(', ') || '-')
      + ' | tiang pengganti: ' + ((p.pengganti || []).length));
    var besar = [];
    p.rantai.forEach(function (r, i) {
      var teks = r.map(function (n) { return n.nomor + '@' + n.lat.toFixed(5) + ',' + n.lng.toFixed(5); });
      for (var k = 1; k < r.length; k++) {
        var m = jarakGarisM_(r[k - 1], r[k]);
        if (m > 200) besar.push('ruas ' + i + ' ' + r[k - 1].nomor + ' -> ' + r[k].nomor + ' = ' + Math.round(m) + ' m');
      }
      console.log('   rantai ' + i + ' (' + r.length + ' tiang): ' + teks.join(' | '));
    });
    console.log('   ruas > 200 m: ' + (besar.length ? besar.join('; ') : 'tidak ada'));
  });
  return true;
}

/** Editor / pemicu 5 menit: hitung panjang realisasi yang menunggu. Hasil di log. */
function ADMIN_hitungPanjangInsJar(opsi) {
  pastikanPemilik_();
  opsi = opsi || {};
  var n = prosesPanjangInsJar_({ batasMs: Date.now() + 4 * 60 * 1000, rute: opsi.rute, paksa: !!opsi.paksa });
  console.log('Panjang realisasi inspeksi jaringan dihitung: ' + n);
  return n;
}

/**
 * 9 Des 2026 (Ketua): "realisasi hari ini 60 tiang tapi 45,68 kmS" — angka itu sisa rumus lama (jumlah jarak antar tiang
 * berurutan / rute jalan) yang tersimpan dan tidak dihitung ulang karena statusnya sudah SELESAI. Fungsi ini (baca-saja)
 * mencetak, untuk realisasi yang ditutup HARI INI: jumlah tiang, nilai tersimpan, dan hasil hitung ulang (MST + rantai).
 * Jalankan di editor tanpa argumen; ubah TANGGAL bila perlu memeriksa hari lain (format yyyy-MM-dd).
 */
function ADMIN_cekPanjangHariIni() {
  pastikanPemilik_();
  var TANGGAL = '';   // kosong = hari ini (WIB); isi 'yyyy-MM-dd' untuk hari lain
  var hari = TANGGAL || tglJakarta_(new Date());
  var tR = tabelInsJar_(INSJAR_SHEET_.REALISASI);
  var daftar = tR.rows.filter(function (r) { return !kosongPanjang_(r.ditutup_pada) && String(tglTeksPanjang_(r.ditutup_pada) || r.tanggal).slice(0, 10) === hari; });
  console.log('== Panjang realisasi ' + hari + ': ' + daftar.length + ' realisasi tertutup');
  if (!daftar.length) return { hari: hari, jumlah: 0 };
  var ctx = bacaKonteksPanjangInsJar_(), hasil = [];
  daftar.forEach(function (real) {
    var kunciPeny = kunciNama_(real.penyulang), induk = {};
    ctx.sirkuit.forEach(function (s2) {
      if (kunciNama_(s2.penyulang) === kunciPeny && s2.induk_tiang_id && String(s2.aktif) !== 'false' && String(s2.aktif).toUpperCase() !== 'TIDAK') induk[String(s2.tiang_id)] = String(s2.induk_tiang_id);
    });
    var baris = ctx.tiang.filter(function (t) { return String(t.realisasi_id) === String(real.realisasi_id); });
    var p = rencanaPanjangTiang_({ baris: baris, tiang: ctx.master, induk: induk });
    var meter = p.status === 'SIAP' ? mstInsJar_(p.titik) : 0;
    var meterRantai = p.status === 'SIAP' ? jarakRantaiInsJar_(p.rantai) : 0;
    var baris2 = {
      kode: String(real.kode_realisasi || ''), penyulang: String(real.penyulang || ''), tier: String(real.tier || ''),
      tiang: p.jumlahTiang || baris.length,
      tersimpan: String(real.panjang_km === '' || real.panjang_km === null || real.panjang_km === undefined ? '-' : real.panjang_km),
      metode: String(real.metode_panjang || '-'), status: String(real.status_panjang || '-'),
      mst: Math.round(meter) / 1000, rantai: Math.round(meterRantai) / 1000,
      tanpaKoordinat: (p.tanpaKoordinat || []).length, pengganti: (p.pengganti || []).length, siap: p.status
    };
    hasil.push(baris2);
    console.log('  ' + baris2.kode + ' | ' + baris2.penyulang + ' ' + baris2.tier + ' | tiang ' + baris2.tiang
      + ' | tersimpan ' + baris2.tersimpan + ' km (' + baris2.metode + '/' + baris2.status + ')'
      + ' | MST ' + baris2.mst + ' km | urutan ' + baris2.rantai + ' km'
      + ' | tanpa koordinat ' + baris2.tanpaKoordinat + ' | pengganti ' + baris2.pengganti);
  });
  return { hari: hari, jumlah: daftar.length, hasil: hasil };
}

/** Sel tanggal / Date jadi yyyy-MM-dd (WIB) untuk perbandingan hari. */
function tglTeksPanjang_(v) {
  if (v instanceof Date) return tglJakarta_(v);
  return String(v || '').slice(0, 10);
}

/** Editor: tampilkan pemicu yang terpasang untuk hitung panjang (ada/tidak, tiap berapa menit). Baca-saja. */
function ADMIN_cekPemicuPanjang() {
  pastikanPemilik_();
  var daftar = ScriptApp.getProjectTriggers().map(function (t) {
    var jenis = '';
    try { jenis = String(t.getEventType()); } catch (e) { jenis = ''; }
    return String(t.getHandlerFunction()) + ' [' + jenis + ']';
  });
  var ada = daftar.filter(function (x) { return x.indexOf('ADMIN_hitungPanjangInsJar') === 0; });
  console.log('Pemicu panjang realisasi: ' + (ada.length ? ada.join(', ') : 'TIDAK ADA'));
  console.log('Semua pemicu: ' + (daftar.length ? daftar.join(' | ') : 'tidak ada'));
  return { panjang: ada, semua: daftar };
}

/** Editor: hitung panjang SEKARANG untuk realisasi yang menunggu (tanpa menunggu pemicu 5 menit). */
function ADMIN_hitungPanjangSekarang() {
  pastikanPemilik_();
  var n = prosesPanjangInsJar_({ batasMs: Date.now() + 4 * 60 * 1000 });
  console.log('Panjang dihitung sekarang: ' + n + ' realisasi.');
  return n;
}

/** Editor: hitung ULANG PAKSA semua realisasi tertutup dengan rumus baru (MST jarak tiang). tanpa argumen. */
function ADMIN_paksaHitungPanjang() {
  pastikanPemilik_();
  var n = ADMIN_hitungPanjangInsJar({ paksa: true });
  console.log('Hitung ulang paksa selesai: ' + n + ' realisasi. Jalankan ADMIN_cekPanjangHariIni untuk melihat hasilnya.');
  return n;
}

/** Editor: pasang pemicu tiap 5 menit untuk ADMIN_hitungPanjangInsJar (pemicu lama diganti). */
function ADMIN_pasangPemicuPanjangInsJar() {
  pastikanPemilik_();
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'ADMIN_hitungPanjangInsJar') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('ADMIN_hitungPanjangInsJar').timeBased().everyMinutes(5).create();
  console.log('Pemicu dipasang: ADMIN_hitungPanjangInsJar tiap 5 menit.');
}
