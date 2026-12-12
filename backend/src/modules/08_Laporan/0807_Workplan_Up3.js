/**
 * v1.0.60: Workplan UP3 (menu OPS_WORKPLAN_UP3, khusus web admin). Realisasi ROW dan Hartek per Penyulang + Section + Jenis
 * Kegiatan, satu kolom per tanggal rentang, dengan susunan kolom seperti sheet WORKPLAN PRIORITAS PENYULANG. Sheet workplan
 * hanya acuan susunan kolom: tidak dibaca dan tidak ditulis oleh sistem, admin menyalin angkanya sendiri dari website.
 *   - Tab ROW (row_Realisasi AKTIF): Pangkas = Rabas, Tebang = Sedang + Besar, satuan titik.
 *   - Tab HARKONS (db_Hartek_Pekerjaan, header AKTIF): jumlah_pekerjaan per nama pekerjaan, satuan dari data.
 * Baris hanya untuk kombinasi yang punya realisasi di rentang. Penyulang / Section sama tanpa beda huruf besar/kecil dan spasi.
 */
var WORKPLAN_TAB_ = { ROW: true, HARKONS: true };
var WORKPLAN_MAKS_HARI_ = 62;

function wpTeks_(v) { return v === null || v === undefined ? '' : String(v).trim(); }
function wpNorm_(v) { return wpTeks_(v).toLowerCase().replace(/\s+/g, ' '); }

/** Semua tanggal 'yyyy-MM-dd' dari..sampai (termasuk ujung). Murni. */
function wpDaftarTanggal_(dari, sampai) {
  var out = [], t = Date.parse(dari + 'T00:00:00Z'), akhir = Date.parse(sampai + 'T00:00:00Z');
  for (; t <= akhir; t += 864e5) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

/**
 * Susun baris workplan dari data realisasi. Murni (diuji).
 * data: ROW = [{tanggal, penyulang, section, rabas, sedang, besar}]; HARKONS = [{tanggal, penyulang, section, pekerjaan, satuan, jumlah}].
 * Hasil: [{ no, penyulang, section, jenis, satuan, realisasi: [nilai per tanggal], total }] urut penyulang, section, jenis
 * (ROW: Pangkas sebelum Tebang). Kombinasi bernilai 0 di seluruh rentang tidak ditampilkan.
 */
function susunWorkplan_(tab, tanggal, data) {
  var idx = {}, per = {}, urut = [];
  tanggal.forEach(function (t, i) { idx[t] = i; });
  var tambah = function (x, jenis, satuan, nilai) {
    if (!(x.tanggal in idx) || !nilai) return;
    var k = wpNorm_(x.penyulang) + '||' + wpNorm_(x.section) + '||' + wpNorm_(jenis);
    if (!per[k]) {
      per[k] = { penyulang: wpTeks_(x.penyulang), section: wpTeks_(x.section), jenis: wpTeks_(jenis), satuan: satuan,
                 realisasi: tanggal.map(function () { return 0; }), total: 0 };
      urut.push(k);
    }
    per[k].realisasi[idx[x.tanggal]] += nilai;
    per[k].total += nilai;
  };
  data.forEach(function (x) {
    if (!wpTeks_(x.penyulang)) return;
    if (tab === 'ROW') {
      tambah(x, 'Pangkas', 'titik', Number(x.rabas) || 0);
      tambah(x, 'Tebang', 'titik', (Number(x.sedang) || 0) + (Number(x.besar) || 0));
    } else if (wpTeks_(x.pekerjaan)) {
      tambah(x, x.pekerjaan, wpTeks_(x.satuan), Number(x.jumlah) || 0);
    }
  });
  var kunci = function (k) {
    var p = per[k];
    return [wpNorm_(p.penyulang), wpNorm_(p.section), p.jenis === 'Pangkas' ? '0' : wpNorm_(p.jenis)].join('||');
  };
  return urut.sort(function (a, b) { var x = kunci(a), y = kunci(b); return x < y ? -1 : x > y ? 1 : 0; }).map(function (k, i) {
    var p = per[k];
    p.realisasi = p.realisasi.map(function (v) { return Math.round(v * 100) / 100; });
    p.total = Math.round(p.total * 100) / 100;
    p.no = i + 1;
    return p;
  });
}

/** Realisasi modul v2 dalam rentang, bentuk masukan susunWorkplan_. Modul yang belum diatur di server = daftar kosong. */
function sumberWorkplan_(tab, dari, sampai) {
  var c = cfg_(), dalam = function (t) { return !!t && t >= dari && t <= sampai; }, hasil = [];
  if (tab === 'ROW') {
    if (!c.ROW_SHEET_ID) return hasil;
    // Per section dihitung dari eksekusi (kolom Section realisasi hanya daftar gabungan "A - B, C - D"). Sama dengan
    // hitungUlangRealisasi_: hanya eksekusi AKTIF dengan foto lengkap, Rabas / Sedang / Besar dari nama jenis pekerjaan.
    var master = masterRow_(), jenisById = {}, induk = {};
    master.jenis.forEach(function (j) { jenisById[j.jenis_id] = j; });
    tabel_('ROW_SHEET_ID', ROW_SHEET_.realisasi).rows.forEach(function (r) {
      var t = tanggalDariKode_(r['Kode Pekerjaan']);
      if (r.status === 'AKTIF' && dalam(t)) induk[String(r.realisasi_id)] = { tanggal: t, penyulang: r.Penyulang };
    });
    tabel_('ROW_SHEET_ID', ROW_SHEET_.eksekusi).rows.forEach(function (e) {
      var r = induk[String(e.realisasi_id)];
      if (!r || e.status !== 'AKTIF' || !isAktif_(e.foto_lengkap)) return;
      var kol = kolomHitungJenis_(jenisById[String(e.jenis_id)]);
      if (!kol) return;
      var j = master.jaringan[String(e.section_id)];
      var o = { tanggal: r.tanggal, penyulang: r.penyulang, section: j ? j.section : e.Section, rabas: 0, sedang: 0, besar: 0 };
      o[kol.toLowerCase()] = 1;
      hasil.push(o);
    });
    return hasil;
  }
  if (!c.HARTEK_SHEET_ID) return hasil;
  var aktif = {};
  barisInspeksi_(HARTEK_SHEET_.HEADER).forEach(function (h) {
    if (wpTeks_(h.status || 'AKTIF') === 'AKTIF') aktif[String(h.header_id)] = true;
  });
  barisInspeksi_(HARTEK_SHEET_.PEKERJAAN).forEach(function (r) {
    var t = tglHartek_(r);
    if (!aktif[String(r.header_id)] || !dalam(t)) return;
    hasil.push({ tanggal: t, penyulang: r.penyulang, section: r.section, pekerjaan: r.pekerjaan, satuan: r.satuan_pekerjaan, jumlah: r.jumlah_pekerjaan });
  });
  return hasil;
}

/**
 * getWorkplanUp3 { tab: 'ROW' | 'HARKONS', dari, sampai } (maks 62 hari) -> { tab, dari, sampai, tanggal: ['yyyy-MM-dd'],
 *   baris: [{ no, penyulang, section, jenis, satuan, realisasi: [per tanggal], total }] }.
 */
function getWorkplanUp3_(sesi, data) {
  peranLaporanUp3_(sesi, false);
  var d = validasi_(data, {
    tab: { tipe: 'teks', wajib: true, maks: 10 },
    dari: { tipe: 'tanggal', wajib: true },
    sampai: { tipe: 'tanggal', wajib: true }
  });
  // review 8 Nov 2026: hasOwnProperty, bukan WORKPLAN_TAB_[tab] ('constructor' / 'toString' dulu lolos lewat prototipe)
  if (!Object.prototype.hasOwnProperty.call(WORKPLAN_TAB_, d.tab)) throw new SisiError_('FORMAT_SALAH', 'tab');
  if (d.dari > d.sampai) throw new SisiError_('TANGGAL_DI_LUAR_BATAS', 'dari > sampai');
  if (selisihHari_(d.dari, d.sampai) >= WORKPLAN_MAKS_HARI_) throw new SisiError_('TANGGAL_DI_LUAR_BATAS', 'maks ' + WORKPLAN_MAKS_HARI_ + ' hari');
  var tanggal = wpDaftarTanggal_(d.dari, d.sampai);
  return sertakanCatatanInspeksi_({ tab: d.tab, dari: d.dari, sampai: d.sampai, tanggal: tanggal, baris: susunWorkplan_(d.tab, tanggal, sumberWorkplan_(d.tab, d.dari, d.sampai)) });
}

/* ===== Rincian kegiatan + foto (26 Nov 2026, permintaan Master Guswan): isi popup Workplan UP3 dan Har ===== */

/** Batas item getRincianKegiatan_ (satu popup; lebih dari ini = terpotong, filter diperkecil). */
var RINCIAN_KEGIATAN_MAKS_ = 1000;

/** kolom hitung ROW ('Rabas' | 'Sedang' | 'Besar') cocok dengan nama pekerjaan Workplan / Har: Pangkas = Rabas, Tebang = Sedang + Besar. Kosong = semua. */
function jenisRowCocok_(kolom, jenis) {
  var j = wpNorm_(jenis);
  if (!j) return true;
  if (j === 'pangkas' || j === 'rabas') return kolom === 'Rabas';
  if (j === 'tebang') return kolom === 'Sedang' || kolom === 'Besar';
  if (j === 'tebang sedang') return kolom === 'Sedang';
  if (j === 'tebang besar') return kolom === 'Besar';
  return false;
}

/**
 * Eksekusi ROW (satu titik pekerjaan) dalam rentang, dengan saringan sama seperti sumberWorkplan_ (realisasi AKTIF, eksekusi AKTIF dengan
 * foto lengkap, section dari master jaringan) supaya jumlahnya sama dengan angka sel. foto = foto AKTIF terbaru tiap slot.
 */
function rincianKegiatanRow_(d) {
  var c = cfg_(), hasil = [];
  if (!c.ROW_SHEET_ID) return hasil;
  var dalam = function (t) { return !!t && t >= d.dari && t <= d.sampai; };
  var master = masterRow_(), jenisById = {}, induk = {}, fotoPer = {};
  master.jenis.forEach(function (j) { jenisById[j.jenis_id] = j; });
  tabel_('ROW_SHEET_ID', ROW_SHEET_.realisasi).rows.forEach(function (r) {
    var t = tanggalDariKode_(r['Kode Pekerjaan']);
    if (r.status === 'AKTIF' && dalam(t)) induk[String(r.realisasi_id)] = { tanggal: t, penyulang: wpTeks_(r.Penyulang), tim: wpTeks_(r.Tim) };
  });
  tabel_('ROW_SHEET_ID', ROW_SHEET_.foto).rows.forEach(function (f) {
    if (f.status !== 'AKTIF' || !wpTeks_(f.drive_file_id)) return;
    var id = String(f.eksekusi_id);
    if (!fotoPer[id]) fotoPer[id] = {};
    fotoPer[id][String(f.slot)] = { slot: String(f.slot), fotoId: String(f.foto_id) };   // baris belakangan = foto pengganti
  });
  tabel_('ROW_SHEET_ID', ROW_SHEET_.eksekusi).rows.forEach(function (e) {
    var r = induk[String(e.realisasi_id)];
    if (!r || e.status !== 'AKTIF' || !isAktif_(e.foto_lengkap)) return;
    var kol = kolomHitungJenis_(jenisById[String(e.jenis_id)]);
    if (!kol || !jenisRowCocok_(kol, d.jenis)) return;
    var j = master.jaringan[String(e.section_id)], section = j ? j.section : wpTeks_(e.Section);
    if (d.penyulang && wpNorm_(r.penyulang) !== wpNorm_(d.penyulang)) return;
    if (d.section && wpNorm_(section) !== wpNorm_(d.section)) return;
    var foto = fotoPer[String(e.eksekusi_id)] || {};
    hasil.push({
      id: String(e.eksekusi_id), kode: wpTeks_(e['Kode Eksekusi']), tanggal: r.tanggal, tim: r.tim, penyulang: r.penyulang, section: section,
      jenis: wpTeks_(e['Jenis Pekerjaan']) || wpTeks_(jenisById[String(e.jenis_id)] && jenisById[String(e.jenis_id)].nama), nomorTiang: wpTeks_(e['Nomor Tiang']),
      koordinat: wpTeks_(e['Koordinat Pekerjaan']), diameter: e.Diameter === '' || e.Diameter === undefined ? null : Number(e.Diameter),
      jumlah: 1, satuan: 'titik', foto: Object.keys(foto).sort().map(function (s) { return foto[s]; })
    });
  });
  return hasil;
}

/** Pekerjaan Hartek (HARKONS) dalam rentang, header AKTIF; tim = nama tim di header. Filter: nama pekerjaan (jenis) atau kolom GASPOL (kolom, mis. harkomIsolator). */
function rincianKegiatanHartek_(d) {
  var c = cfg_(), hasil = [];
  if (!c.HARTEK_SHEET_ID) return hasil;
  var tim = {};
  barisInspeksi_(HARTEK_SHEET_.HEADER).forEach(function (h) {
    if (wpTeks_(h.status || 'AKTIF') === 'AKTIF') tim[String(h.header_id)] = wpTeks_(h.tim);
  });
  barisInspeksi_(HARTEK_SHEET_.PEKERJAAN).forEach(function (r) {
    var t = tglHartek_(r);
    if (!(String(r.header_id) in tim) || !t || t < d.dari || t > d.sampai || !wpTeks_(r.pekerjaan)) return;
    if (d.kolom && kolomGaspolHartek_(r.kolom_gaspol) !== d.kolom) return;
    if (d.jenis && wpNorm_(r.pekerjaan) !== wpNorm_(d.jenis)) return;
    if (d.penyulang && wpNorm_(r.penyulang) !== wpNorm_(d.penyulang)) return;
    if (d.section && wpNorm_(r.section) !== wpNorm_(d.section)) return;
    hasil.push({
      id: String(r.pekerjaan_id), kode: wpTeks_(r.kode_pekerjaan), tanggal: t, tim: tim[String(r.header_id)], penyulang: wpTeks_(r.penyulang), section: wpTeks_(r.section),
      jenis: wpTeks_(r.pekerjaan), nomorTiang: '', koordinat: '', diameter: null, jumlah: Number(r.jumlah_pekerjaan) || 0, satuan: wpTeks_(r.satuan_pekerjaan), foto: []
    });
  });
  return hasil;
}

/**
 * getRincianKegiatan { sumber: 'ROW' | 'HARKONS', dari, sampai (maks 62 hari), penyulang?, section?, jenis?, kolom? } (admin; menu OPS_WORKPLAN_UP3,
 * pintu Checkpoint = getRincianKegiatanCp): kegiatan satuan di balik satu angka Workplan / Har. -> { items: [{ id, kode, tanggal, tim, penyulang,
 * section, jenis, nomorTiang, koordinat, diameter, jumlah, satuan, foto: [{ slot, fotoId }] }], total, terpotong }. Baca saja.
 */
function getRincianKegiatan_(sesi, data) {
  peranLaporanUp3_(sesi, false);
  var d = validasi_(data, {
    sumber: { tipe: 'teks', wajib: true, maks: 10 }, dari: { tipe: 'tanggal', wajib: true }, sampai: { tipe: 'tanggal', wajib: true },
    penyulang: { tipe: 'teks', maks: 120 }, section: { tipe: 'teks', maks: 200 }, jenis: { tipe: 'teks', maks: 120 }, kolom: { tipe: 'teks', maks: 40 }
  });
  if (!Object.prototype.hasOwnProperty.call(WORKPLAN_TAB_, d.sumber)) throw new SisiError_('FORMAT_SALAH', 'sumber');
  if (d.dari > d.sampai) throw new SisiError_('TANGGAL_DI_LUAR_BATAS', 'dari > sampai');
  if (selisihHari_(d.dari, d.sampai) >= WORKPLAN_MAKS_HARI_) throw new SisiError_('TANGGAL_DI_LUAR_BATAS', 'maks ' + WORKPLAN_MAKS_HARI_ + ' hari');
  var semua = d.sumber === 'ROW' ? rincianKegiatanRow_(d) : rincianKegiatanHartek_(d);
  semua.sort(function (a, b) { return a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : a.kode < b.kode ? -1 : a.kode > b.kode ? 1 : 0; });
  var maks = RINCIAN_KEGIATAN_MAKS_;
  return { items: semua.slice(0, maks), total: semua.length, terpotong: semua.length > maks };
}

/**
 * getFotoKegiatan { fotoId } (admin; menu OPS_WORKPLAN_UP3, pintu Checkpoint = getFotoKegiatanCp): satu foto ROW (row_Foto AKTIF) dibaca dari Drive,
 * sha256 diperiksa (bytesFotoTerverifikasi_). -> { fotoId, slot, mime, ukuranByte, sha256, data (base64) }.
 */
function getFotoKegiatan_(sesi, data) {
  peranLaporanUp3_(sesi, false);
  var d = validasi_(data, { fotoId: { tipe: 'uuid', wajib: true } });
  if (!cfg_().ROW_SHEET_ID) throw new SisiError_('CONFIG_TIDAK_LENGKAP', 'ROW_SHEET_ID');
  var f = tabel_('ROW_SHEET_ID', ROW_SHEET_.foto).rows.filter(function (r) { return String(r.foto_id) === String(d.fotoId) && r.status === 'AKTIF' && wpTeks_(r.drive_file_id); })[0];
  if (!f) throw new SisiError_('FOTO_TIDAK_ADA', 'foto');
  var v = bytesFotoTerverifikasi_(f.drive_file_id, f.sha256);
  return { fotoId: String(d.fotoId), slot: String(f.slot), mime: 'image/jpeg', ukuranByte: v.bytes.length, sha256: v.sha256, data: Utilities.base64Encode(v.bytes) };
}
