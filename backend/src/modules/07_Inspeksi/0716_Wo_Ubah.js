/**
 * 9 Des 2026 (Ketua, mockup `docs/superpowers/specs/mockup/ubah-wo-web.html`): admin boleh MEMPERBAIKI data yang sudah ada
 * di Penerusan Tim / Peta Temuan.
 *
 *  - ubahTemuanWoAdmin: semua isian temuan (jenis, objek, tier, penyulang, section, nomor tiang / gardu, tanggal,
 *    koordinat, deskripsi). Kode temuan TIDAK berubah (dipakai WO, realisasi, riwayat); kode lama dicatat di audit bila
 *    penyulang / section / nomor tiang berubah.
 *  - ubahPekerjaanWoAdmin: isian pekerjaan tim.
 *      ROW    : pekerjaan / jenis, jumlah, satuan, diameter, catatan, tanggal.
 *      HARTEK : rincian pekerjaan + material per pekerjaan (JSON `rincian`).
 *      YANDAL : sama seperti Hartek (pekerjaan + material).
 *    Pekerjaan DRAFT  : cukup baris WO diperbarui.
 *    Pekerjaan TERCATAT: realisasi modul ikut diperbarui supaya angka laporan tidak melenceng
 *      (ROW: row_Eksekusi + hitung ulang realisasi & teks WA; HARTEK: baris db_Hartek_Pekerjaan/Material;
 *      YANDAL: yan_P0 + rekap shift). Di luar jendela modul = DATA_TERKUNCI, tidak ada yang ditulis.
 *
 * Tanpa alasan wajib (keputusan Ketua). Semua perubahan dicatat di log_Audit.
 */

var UBAH_TEMUAN_WO_ = {
  temuanId: { tipe: 'uuid', wajib: true },
  revision: { tipe: 'angka', wajib: true, bulat: true, min: 0 },
  jenisTemuanId: { tipe: 'teks', maks: 60 },
  objekInspeksi: { tipe: 'pilihan', pilihan: ['Jaringan', 'Gardu'] },
  tierInspeksi: { tipe: 'pilihan', pilihan: ['Tier 1', 'Tier 2'] },
  penyulang: { tipe: 'teks', maks: 100 },
  section: { tipe: 'teks', maks: 80 },
  segmen: { tipe: 'teks', maks: 60 },
  nomorTiang: { tipe: 'teks', maks: 30 },
  noGardu: { tipe: 'teks', maks: 60 },
  tanggal: { tipe: 'tanggal' },
  koordinat: { tipe: 'koordinat' },
  deskripsi: { tipe: 'teks', maks: 500, multiBaris: true, maksBaris: 5 }
};

/** ubahTemuanWoAdmin { temuanId, revision, ...isian } -> { temuanId, revision, kodeTemuan }. */
function ubahTemuanWoAdmin_(sesi, data) {
  wajibAdminWo_(sesi);
  var d = validasi_(data, UBAH_TEMUAN_WO_);
  return denganLock_(function () {
    var tt = tabelTemuanWo_();
    var t = temuanWo_(tt.rows, d.temuanId);
    if (temuanBatalWo_(t)) throw new SisiError_('DATA_TIDAK_DITEMUKAN', teksWo_(t.kode_temuan));
    var u = {}, ubahLokasi = false, ubahObjek = false;
    if (d.jenisTemuanId !== undefined) {
      var objek = d.objekInspeksi !== undefined ? d.objekInspeksi : (teksWo_(t.objek_inspeksi) || INSJAR_OBJEK_);
      var tier = d.tierInspeksi !== undefined ? d.tierInspeksi : teksWo_(t.tier_inspeksi);
      var jenis = jenisTemuanInsJar_(d.jenisTemuanId, objek, tier);
      u.jenis_temuan = jenis.nama;
      u.jenis_temuan_id = jenis.jenisTemuanId;
    }
    if (d.objekInspeksi !== undefined) { u.objek_inspeksi = d.objekInspeksi; ubahObjek = true; }
    if (d.tierInspeksi !== undefined) u.tier_inspeksi = d.tierInspeksi;
    if (d.penyulang !== undefined || d.section !== undefined) {
      var penyulang = d.penyulang !== undefined ? d.penyulang : teksWo_(t.penyulang);
      var section = d.section !== undefined ? d.section : teksWo_(t.section);
      var lok = lokasiJaringanInsJar_(penyulang, section, true);
      u.penyulang = lok.penyulang;
      u.section = lok.section;
      u.section_id = lok.sectionId;
      ubahLokasi = true;
    }
    if (d.segmen !== undefined) u.segmen = d.segmen;
    if (d.nomorTiang !== undefined) { u.nomor_tiang = String(d.nomorTiang).toUpperCase(); ubahLokasi = true; }
    if (d.noGardu !== undefined) u.no_gardu = d.noGardu;
    if (d.tanggal !== undefined) { u.tanggal = d.tanggal; u.hari = hariTanggalHartek_(d.tanggal); }
    if (d.koordinat !== undefined) {
      u.koordinat = d.koordinat ? d.koordinat.teks : '';
      u.lat = d.koordinat ? d.koordinat.lat : '';
      u.lng = d.koordinat ? d.koordinat.lng : '';
    }
    if (d.deskripsi !== undefined) u.deskripsi = d.deskripsi;
    if (!Object.keys(u).length) throw new SisiError_('FIELD_WAJIB', 'isian');
    // objek Gardu tidak memakai segmen jaringan (aturan yang sama dengan input temuan)
    if (ubahObjek && teksWo_(u.objek_inspeksi) !== INSJAR_OBJEK_) u.segmen = '';
    var sekarang = sekarangIso_();
    u.timestamp_update = sekarang;
    u.diubah_oleh = sesi.userId;
    // 9 Des 2026 (Ketua): endpoint turunan ikut berubah — salinan penyulang/section/tiang di baris pekerjaan disamakan
    var tTl = tabelTlWo_(), ubahTl = [];
    if (ubahLokasi) {
      var lokasiBaru = { penyulang: u.penyulang !== undefined ? u.penyulang : teksWo_(t.penyulang),
        section: u.section !== undefined ? u.section : teksWo_(t.section),
        section_id: u.section_id !== undefined ? u.section_id : teksWo_(t.section_id),
        nomor_tiang: u.objek_inspeksi !== undefined && teksWo_(u.objek_inspeksi) !== INSJAR_OBJEK_ ? ''
          : (u.nomor_tiang !== undefined ? u.nomor_tiang : teksWo_(t.nomor_tiang)) };
      tTl.rows.forEach(function (x) {
        if (String(x.temuan_id) !== String(d.temuanId) || teksWo_(x.status) === WO_TL_STATUS_.batal) return;
        ubahTl.push({ r: x, u: Object.assign({ timestamp_update: sekarang, diubah_oleh: sesi.userId }, lokasiBaru) });
      });
    }
    var rev = ubahBaris_(tt, 'temuan_id', d.temuanId, u, d.revision);
    if (ubahTl.length) tulisBlok_(tTl, ubahTl, [], { bolehId: ['section_id'] });   // section asal boleh disamakan dengan temuan
    var ringkas = [];
    if (ubahLokasi) ringkas.push('lokasi ' + teksWo_(t.penyulang) + '/' + teksWo_(t.section) + '/' + teksWo_(t.nomor_tiang) + ' -> ' + teksWo_(u.penyulang !== undefined ? u.penyulang : t.penyulang) + '/' + teksWo_(u.section !== undefined ? u.section : t.section) + '/' + teksWo_(u.nomor_tiang !== undefined ? u.nomor_tiang : t.nomor_tiang));
    if (d.jenisTemuanId !== undefined) ringkas.push('jenis ' + teksWo_(t.jenis_temuan) + ' -> ' + u.jenis_temuan);
    if (u.tanggal) ringkas.push('tanggal ' + teksWo_(t.tanggal) + ' -> ' + u.tanggal);
    if (u.deskripsi !== undefined) ringkas.push('deskripsi diubah');
    if (u.koordinat !== undefined) ringkas.push('koordinat ' + (teksWo_(t.koordinat) || '-') + ' -> ' + (u.koordinat || '-'));
    auditLog_(sesi, 'WO_TEMUAN_UBAH', teksWo_(t.kode_temuan), ringkas.join(' | '), 'WEB', headerTabel_('AUTH_SHEET_ID', 'log_Audit'));
    return { temuanId: String(d.temuanId), revision: rev, kodeTemuan: teksWo_(t.kode_temuan) };
  }, 30000);
}

var UBAH_PEKERJAAN_WO_ = {
  tlId: { tipe: 'uuid', wajib: true },
  revision: { tipe: 'angka', wajib: true, bulat: true, min: 0 },
  tanggal: { tipe: 'tanggal' },
  catatan: { tipe: 'teks', maks: 500, multiBaris: true, maksBaris: 5 },
  pekerjaan: { tipe: 'teks', maks: 120 },
  pekerjaanLainnya: { tipe: 'teks', maks: 120 },
  jenisId: { tipe: 'teks', maks: 60 },
  jumlah: { tipe: 'angka', min: 0 },
  satuan: { tipe: 'teks', maks: 20 },
  diameter: { tipe: 'angka', bulat: true, min: 0, max: 1000 },
  rincian: { tipe: 'teks', maks: 20000 }   // JSON [{jenisId,nama,jumlah,satuan,material:[...]}]
};

/** Rincian pekerjaan dari web -> bentuk tersimpan rincianWo_ (nama & satuan dilengkapi dari isian / baris lama). */
function rincianUbahWo_(mentah, lama) {
  var arr = [];
  try { arr = JSON.parse(String(mentah || '[]')); } catch (e) { throw new SisiError_('FORMAT_SALAH', 'rincian'); }
  if (!Array.isArray(arr) || !arr.length) throw new SisiError_('FIELD_WAJIB', 'rincian');
  if (arr.length > WO_RINCIAN_MAKS_.pekerjaan) throw new SisiError_('TERLALU_BANYAK', 'pekerjaan');
  var jumlahMaterial = 0;
  var lamaById = {};
  (lama && lama.pekerjaan ? lama.pekerjaan : []).forEach(function (p) { lamaById[String(p.id)] = p; });
  var hasil = arr.map(function (x, i) {
    if (!x || typeof x !== 'object') throw new SisiError_('DATA_TIDAK_VALID', 'rincian[' + i + ']');
    var nama = teksWo_(x.nama);
    if (!nama) throw new SisiError_('FIELD_WAJIB', 'rincian[' + i + '].nama');
    var lamaP = lamaById[String(x.id || '')] || {};
    var jumlah = Number(x.jumlah);
    if (!isFinite(jumlah) || jumlah < 0) throw new SisiError_('TIPE_SALAH', 'rincian[' + i + '].jumlah');
    var material = (Array.isArray(x.material) ? x.material : []).map(function (m, j) {
      var namaM = teksWo_(m && m.nama);
      if (!namaM) throw new SisiError_('FIELD_WAJIB', 'rincian[' + i + '].material[' + j + '].nama');
      var jm = Number(m.jumlah);
      if (!isFinite(jm) || jm < 0) throw new SisiError_('TIPE_SALAH', 'rincian[' + i + '].material[' + j + '].jumlah');
      var milik = teksWo_(m.kepemilikan);
      if (['PLN', 'PELANGGAN'].indexOf(milik.toUpperCase()) === -1) throw new SisiError_('PILIHAN_TIDAK_VALID', 'kepemilikan');
      return { id: teksWo_(m.id) || uuid_(), materialId: teksWo_(m.materialId), nama: namaM,
        jumlah: jm, satuan: teksWo_(m.satuan) || 'buah', kepemilikan: milik.toUpperCase(), pekerjaanId: String(x.id || lamaP.id || '') };
    });
    jumlahMaterial += material.length;
    return { id: teksWo_(x.id) || (i === 0 ? String(lamaP.id || '') : '') || uuid_(),
      jenisId: teksWo_(x.jenisId) || teksWo_(lamaP.jenisId), nama: nama, jumlah: jumlah,
      satuan: teksWo_(x.satuan) || teksWo_(lamaP.satuan) || 'buah', material: material };
  });
  if (jumlahMaterial > WO_RINCIAN_MAKS_.material) throw new SisiError_('TERLALU_BANYAK', 'material');
  hasil.forEach(function (p) { p.material.forEach(function (m) { m.pekerjaanId = p.id; }); });
  var datar = [];
  hasil.forEach(function (p) { datar = datar.concat(p.material); });
  return { pekerjaan: hasil, material: datar };
}

/** ubahPekerjaanWoAdmin { tlId, revision, ...isian } -> { tlId, revision, status }. */
function ubahPekerjaanWoAdmin_(sesi, data) {
  wajibAdminWo_(sesi);
  var d = validasi_(data, UBAH_PEKERJAAN_WO_);
  return denganLock_(function () {
    var tTl = tabelTlWo_(), tt = tabelTemuanWo_();
    var r = tTl.rows.filter(function (x) { return String(x.tl_id) === String(d.tlId); })[0];
    if (!r) throw new SisiError_('DATA_TIDAK_DITEMUKAN', 'pekerjaan');
    var st = teksWo_(r.status);
    if (st === WO_TL_STATUS_.batal) throw new SisiError_('DATA_TIDAK_DITEMUKAN', 'pekerjaan');
    var jenisTim = teksWo_(r.jenis_tim).toUpperCase();
    var u = {};
    if (d.tanggal !== undefined) u.tanggal = d.tanggal;
    if (d.catatan !== undefined) u.catatan = d.catatan;
    if (d.rincian !== undefined) {
      var baru = rincianUbahWo_(d.rincian, rincianWo_(r));
      var satu = baru.pekerjaan[0];
      u.rincian = JSON.stringify(baru);
      u.pekerjaan = satu.nama;
      u.jumlah = satu.jumlah;
      u.satuan = satu.satuan;
      u.jenis_id = satu.jenisId || teksWo_(r.jenis_id);
    } else {
      if (d.pekerjaan !== undefined) u.pekerjaan = d.pekerjaan;
      if (d.pekerjaanLainnya !== undefined) u.pekerjaan_lainnya = d.pekerjaanLainnya;
      if (d.jenisId !== undefined) u.jenis_id = d.jenisId;
      if (d.jumlah !== undefined) u.jumlah = d.jumlah;
      if (d.satuan !== undefined) u.satuan = d.satuan;
      if (d.diameter !== undefined) u.diameter = d.diameter;
    }
    if (!Object.keys(u).length) throw new SisiError_('FIELD_WAJIB', 'isian');
    // Realisasi modul ikut disesuaikan dulu (kalau sudah TERCATAT); gagal = tidak ada yang ditulis.
    if (st === WO_TL_STATUS_.tercatat) sesuaikanRealisasiWo_(sesi, r, jenisTim, u);
    var sekarang = sekarangIso_();
    u.timestamp_update = sekarang;
    u.diubah_oleh = sesi.userId;
    var rev = ubahBaris_(tTl, 'tl_id', d.tlId, u, d.revision);
    // 9 Des 2026 (Ketua): ringkasan WO di header temuan ikut berubah (dipakai laporan, WA, daftar WO)
    var sisa = tTl.rows.filter(function (x) {
      return String(x.temuan_id) === String(r.temuan_id) && teksWo_(x.status) !== WO_TL_STATUS_.batal;
    }).map(function (x) {
      // baris yang baru diubah belum tentu sudah tercermin di objek rows -> pakai isian baru
      return String(x.tl_id) === String(d.tlId) ? Object.assign({}, x, u) : x;
    });
    ubahBaris_(tt, 'temuan_id', r.temuan_id, { tindak_lanjut: ringkasTindakLanjutWo_(sisa), jumlah_pekerjaan: sisa.length,
      timestamp_update: sekarang, diubah_oleh: sesi.userId });
    auditLog_(sesi, 'WO_PEKERJAAN_UBAH', teksWo_(r.kode_tl), [teksWo_(u.pekerjaan || r.pekerjaan), teksWo_(u.jumlah !== undefined ? u.jumlah : r.jumlah), teksWo_(u.satuan || r.satuan)].filter(Boolean).join(' '),
      'WEB', headerTabel_('AUTH_SHEET_ID', 'log_Audit'));
    return { tlId: String(d.tlId), revision: rev, status: st };
  }, 60000);
}

/** Samakan baris realisasi modul dengan isian WO yang baru diubah (hanya pekerjaan TERCATAT). */
function sesuaikanRealisasiWo_(sesi, tl, jenisTim, u) {
  if (jenisTim === 'ROW') return sesuaikanRealisasiRowWo_(sesi, tl, u);
  if (jenisTim === 'HARTEK') return sesuaikanRealisasiHartekWo_(tl, u);
  if (jenisTim === 'YANDAL') return sesuaikanRealisasiYandalWo_(sesi, tl, u);
  throw new SisiError_('DATA_TIDAK_VALID', 'jenis_tim ' + jenisTim);
}

function sesuaikanRealisasiRowWo_(sesi, tl, u) {
  var c = cfg_();
  if (!c.ROW_SHEET_ID) throw new SisiError_('CONFIG_TIDAK_LENGKAP', 'ROW_SHEET_ID');
  var waktu = waktuRow_(), master = masterRow_();
  var ctx = konteksSync_(bacaJendelaRow_(waktu), master, sesi, c, waktu);
  var e = ctx.byId.eksekusi[String(tl.tl_id)];
  if (!e) throw new SisiError_('DATA_TERKUNCI', teksWo_(tl.kode_tl));   // di luar jendela ROW (7 hari)
  var isi = {};
  if (u.jenis_id !== undefined) isi.jenisId = u.jenis_id;
  if (u.diameter !== undefined) isi.diameter = u.diameter;
  if (!Object.keys(isi).length) return;   // kolom lain (pekerjaan/jumlah/satuan) tidak ada di row_Eksekusi
  var h = ubahRow_(ctx, { jenis: 'eksekusi', id: String(tl.tl_id), revision: Number(e.revision) || 0, isi: isi }, e);
  if (h.status === 'DITOLAK' || h.status === 'KONFLIK_REVISION') throw new SisiError_(h.alasan || 'KONFLIK_REVISION', teksWo_(tl.kode_tl));
  hitungUlangRealisasi_(ctx);
  hitungUlangWa_(ctx);
  tulisSync_(ctx);
}

function sesuaikanRealisasiHartekWo_(tl, u) {
  if (u.rincian === undefined) return;   // kolom ringkas tidak dipakai Hartek
  var baru = JSON.parse(u.rincian);
  var lama = rincianWo_(tl);
  var tPk = tabelHartek_(HARTEK_SHEET_.PEKERJAAN), tMt = tabelHartek_(HARTEK_SHEET_.MATERIAL);
  var idLama = {};
  lama.pekerjaan.forEach(function (p) { idLama[String(p.id)] = true; });
  // material lama ditulis ulang seluruhnya; baris pekerjaan dicocokkan per pekerjaan_id, sisanya baris baru
  hapusBarisWo_(tMt, tMt.rows.filter(function (m) { return idLama[String(m.pekerjaan_id)]; }));
  var ubahPk = [], tambahPk = [];
  baru.pekerjaan.forEach(function (p, i) {
    var ada = tPk.rows.filter(function (x) { return String(x.pekerjaan_id) === String(p.id); })[0];
    if (ada) {
      ubahPk.push({ r: ada, u: { pekerjaan: p.nama, jumlah_pekerjaan: p.jumlah, satuan_pekerjaan: p.satuan } });
      return;
    }
    tambahPk.push({ kode_header: '', kode_pg: teksWo_(tl.realisasi_modul_id), kode_pekerjaan: teksWo_(tl.kode_tl) + '-' + (i + 1),
      tanggal: teksWo_(tl.tanggal), hari: hariTanggalHartek_(teksWo_(tl.tanggal)), ulp: teksWo_(tl.ulp),
      jenis_pekerjaan: teksWo_(tl.jenis_tim), penyulang: teksWo_(tl.penyulang), section: teksWo_(tl.section),
      no_gardu: teksWo_(tl.no_gardu), pekerjaan: p.nama, jumlah_pekerjaan: p.jumlah, satuan_pekerjaan: p.satuan,
      pekerjaan_id: p.id, jenis_id: p.jenisId || '', pg_id: teksWo_(tl.realisasi_modul_id), header_id: '',
      tim_id: teksWo_(tl.tim_id) });
  });
  if (ubahPk.length) tulisBlok_(tPk, ubahPk, []);
  if (tambahPk.length) tambahBanyak_(tPk, tambahPk);
  var mBaru = [];
  baru.pekerjaan.forEach(function (p, i) {
    var kodePk = teksWo_(tl.kode_tl) + '-' + (i + 1);
    p.material.forEach(function (m, j) {
      mBaru.push({ kode_header: '', kode_pekerjaan: kodePk, kode_material: teksWo_(tl.kode_tl) + '-' + (i + 1) + '.' + (j + 1),
        tanggal: teksWo_(tl.tanggal), material: m.nama, jumlah: m.jumlah, satuan: m.satuan, kepemilikan: m.kepemilikan,
        material_id: m.id, master_material_id: m.materialId || '', pekerjaan_id: p.id, pg_id: teksWo_(tl.realisasi_modul_id),
        header_id: '', tim_id: teksWo_(tl.tim_id) });
    });
  });
  if (mBaru.length) tambahBanyak_(tMt, mBaru);
}

function sesuaikanRealisasiYandalWo_(sesi, tl, u) {
  if (u.rincian === undefined) return;
  var tb = bacaSheetYandal_(['yan_P0']);
  var r = tb.yan_P0.rows.filter(function (x) { return String(x.p0_id) === String(tl.tl_id); })[0];
  if (!r) throw new SisiError_('DATA_TIDAK_DITEMUKAN', 'P0');
  if (String(r.status || 'AKTIF') === 'BATAL') throw new SisiError_('DATA_TERKUNCI', teksWo_(tl.kode_tl));
  var baru = JSON.parse(u.rincian);
  var jumlah = baru.pekerjaan.reduce(function (a, p) { return a + Number(p.jumlah || 0); }, 0);
  var ms = sekarangMsYandal_();
  tulisBlok_(tb.yan_P0, [{ r: r, u: { pekerjaan: baru.pekerjaan.map(function (p) { return p.nama; }).join(', '),
    jumlah: jumlah, 'Timestamp Update': new Date(ms).toISOString(), diubah_oleh: sesi.userId } }], []);
  rekapShiftId_([r.shift_id], ms, sesi.userId);
}
