/**
 * 21 Nov 2026 (keputusan Master Guswan): BA Relokasi Trafo, Pembongkaran Sementara Trafo, Pembongkaran Trafo, dan
 * lokasi sesudah (penyulang / section / OwnerId) untuk Penggantian Trafo. Nomor gardu tidak pernah berubah.
 *
 *  Relokasi Trafo                gardu pindah lokasi: trafo + PHB-TR / kubikel sama, alamat / koordinat / penyulang /
 *                                section (dan OwnerId) sesudah. Master Gardu = lokasi baru, status AKTIF.
 *  Pembongkaran Sementara Trafo  trafo dilepas sementara: gardu AKTIF -> TIDAK AKTIF, nomor tetap (aktif lagi lewat Penggantian).
 *  Pembongkaran Trafo            gardu dibongkar: status BATAL, nomor gardu bisa dipakai ulang Pengoperasian (nomorBatalTersedia_).
 *
 * Rekap_BA: kolom tanpa akhiran = keadaan SEBELUM (dari Master Gardu, boleh dikoreksi); lokasi sesudah di Penyulang Sesudah /
 * Section Sesudah / section_id_sesudah / OwnerId Sesudah / External Reference Sesudah / Alamat Sesudah / Lat Sesudah / Long Sesudah.
 * OwnerId sesudah: section sama = OwnerId acuan; section berubah = dihitung ulang (ownerIdGardu_). Tidak ketemu = kosong +
 * peringatan, BA tetap tersimpan. Nameplate trafo wajib di semua jenis (acuan BA Pengoperasian Trafo).
 */
var BA_JENIS_LOKASI_ = ['Penggantian Trafo', 'Relokasi Trafo'];   // punya lokasi sesudah
var BA_JENIS_BONGKAR_ = { 'Pembongkaran Sementara Trafo': 'TIDAK AKTIF', 'Pembongkaran Trafo': 'BATAL' };   // status gardu sesudah BA

function baBongkar_(jenis) { return Object.prototype.hasOwnProperty.call(BA_JENIS_BONGKAR_, jenis); }

/** Jenis yang disimpan / dikoreksi modul ini. */
function baLokasiBaru_(jenis) { return jenis === 'Relokasi Trafo' || baBongkar_(jenis); }

/**
 * Lokasi sesudah dari [acuan] (baris db_Gardu, atau lokasi sesudah tersimpan: acuanSesudahBa_) + section sesudah [sec]
 * (null = tetap). -> { penyulang, section, sectionId, ownerId, externalReference, peringatan[] }.
 */
function lokasiSesudahBa_(acuan, sec) {
  var secAcuan = teksBa_(acuan.section_id);
  var o = {
    penyulang: sec ? String(sec.penyulang) : teksBa_(acuan.Penyulang),
    section: sec ? String(sec.section) : teksBa_(acuan.Section),
    sectionId: sec ? String(sec.section_id) : secAcuan,
    peringatan: []
  };
  if (o.sectionId === secAcuan && teksBa_(acuan.OwnerId)) {
    o.ownerId = teksBa_(acuan.OwnerId);
    o.externalReference = teksBa_(acuan['External Reference']);
    return o;
  }
  var w = ownerIdGardu_(o.penyulang, o.section, o.sectionId);
  o.ownerId = w.ditemukan ? teksBa_(w.ownerId) : '';
  o.externalReference = w.ditemukan ? teksBa_(w.externalReference) : '';
  if (!w.ditemukan) {
    o.peringatan.push('OwnerId / External Reference sesudah kosong (' + (o.penyulang || '-') + ' / ' + (o.section || '-') + '): ' +
      (w.pesan || 'tidak ditemukan') + ' Lengkapi db_OwnerId_Section lalu koreksi BA.');
  }
  return o;
}

/** Lokasi sesudah tersimpan di baris BA. BA Penggantian lama (sebelum 21 Nov 2026) = kolom Penyulang / Section / OwnerId. */
function acuanSesudahBa_(r) {
  if (teksBa_(r.section_id_sesudah) === '' && teksBa_(r['Penyulang Sesudah']) === '') return r;
  return {
    Penyulang: r['Penyulang Sesudah'], Section: r['Section Sesudah'], section_id: r.section_id_sesudah,
    OwnerId: r['OwnerId Sesudah'], 'External Reference': r['External Reference Sesudah']
  };
}

/** Kolom Rekap_BA lokasi sesudah. */
function kolomLokasiSesudahBa_(loc) {
  return {
    'Penyulang Sesudah': loc.penyulang, 'Section Sesudah': loc.section, section_id_sesudah: loc.sectionId,
    'OwnerId Sesudah': loc.ownerId, 'External Reference Sesudah': loc.externalReference
  };
}

/** Kolom db_Gardu dari lokasi sesudah (OwnerId kosong = memang dikosongkan, keputusan Master Guswan). */
function masterLokasiBa_(loc, ptsLama) {
  return {
    Penyulang: loc.penyulang, Section: loc.section, 'PTS/LBS': loc.section || teksBa_(ptsLama), section_id: loc.sectionId,
    OwnerId: loc.ownerId, 'External Reference': loc.externalReference
  };
}

/** Data trafo + PHB-TR / kubikel + lokasi SEBELUM (Rekap_BA): isian HP, kosong = nilai [asal] (db_Gardu / baris BA). */
function isiTrafoSebelumBa_(d, asal) {
  var beton = (d.konstruksi || teksBa_(asal.Konstruksi)) === 'Beton';
  var u = beton ? isiPemeriksaanKubikelBa_(d, asal, null) : isiPemeriksaanBa_(d, asal, null);
  if (!beton) KUBIKEL_KOLOM_.forEach(function (k) { u[k] = ''; });
  u.Kepemilikan = d.kepemilikan || teksBa_(asal.Kepemilikan) || 'PLN';
  return u;
}

/** Field isian Relokasi / Pembongkaran (simpan + ubah). Data trafo kosong = diambil dari Master Gardu / baris BA. */
function fieldLokasiBaruBa_(tahunIni, jenis) {
  var f = fieldPemeriksaanBa_(tahunIni);
  delete f.kesimpulan;
  Object.assign(f, kubikelSebelumBa_(tahunIni), {
    kepemilikan: { tipe: 'pilihan', pilihan: BA_KEPEMILIKAN_ },
    vendor: { tipe: 'teks', maks: 100 }
  });
  if (jenis === 'Relokasi Trafo') {
    Object.assign(f, {
      alamatSesudah: { tipe: 'teks', wajib: true, maks: 200 },
      koordinatSesudah: { tipe: 'koordinat', wajib: true },
      sectionIdSesudah: { tipe: 'uuid', wajib: true }
    });
  } else {
    Object.assign(f, {
      alasanBongkar: { tipe: 'teks', wajib: true, maks: 300 },
      lokasiPenyimpanan: { tipe: 'teks', wajib: true, maks: 200 }
    });
  }
  return f;
}

/** Kolom db_Gardu sesudah Relokasi / Pembongkaran. seb = isiTrafoSebelumBa_, sesudah = { alamat, lat, lng } (Relokasi). */
function masterLokasiBaruBa_(jenis, seb, loc, sesudah, ptsLama) {
  var u = {
    'Status Gardu': jenis === 'Relokasi Trafo' ? 'AKTIF' : BA_JENIS_BONGKAR_[jenis],
    Alamat: sesudah ? sesudah.alamat : seb.Alamat, Lat: sesudah ? sesudah.lat : seb.Lat, Long: sesudah ? sesudah.lng : seb.Long,
    'Kapasitas (kVA)': seb['Kapasitas (kVA)'], Merk: seb.Merk, 'Nomor Seri': seb['Nomor Seri'], Tahun: seb.Tahun,
    'Jurusan Terpasang': seb['Jurusan Terpasang'], Kepemilikan: seb.Kepemilikan
  };
  Object.assign(u, masterKonstruksiBa_(seb.Konstruksi, [seb['Merk PHB-TR'], seb['Nomor Seri PHB-TR'], seb['Tahun PHB-TR']], kubikelDariBaris_(seb, '')));
  if (loc) Object.assign(u, masterLokasiBa_(loc, ptsLama));
  var arusNom = arusNominalGardu_(angkaBa_(seb['Kapasitas (kVA)']));
  if (arusNom !== '') u['Arus Maks per Fasa (A)'] = arusNom;
  return u;
}

/** Kolom Rekap_BA khusus jenis: lokasi sesudah (Relokasi) atau alasan + lokasi penyimpanan (Pembongkaran). */
function kolomJenisLokasiBa_(jenis, d, loc, asal) {
  if (jenis === 'Relokasi Trafo') {
    return Object.assign(kolomLokasiSesudahBa_(loc), {
      'Alamat Sesudah': d.alamatSesudah !== undefined ? d.alamatSesudah : teksBa_(asal['Alamat Sesudah']),
      'Lat Sesudah': d.koordinatSesudah ? d.koordinatSesudah.lat : asal['Lat Sesudah'],
      'Long Sesudah': d.koordinatSesudah ? d.koordinatSesudah.lng : asal['Long Sesudah']
    });
  }
  return {
    'Alasan Pembongkaran': d.alasanBongkar !== undefined ? d.alasanBongkar : teksBa_(asal['Alasan Pembongkaran']),
    'Lokasi Penyimpanan': d.lokasiPenyimpanan !== undefined ? d.lokasiPenyimpanan : teksBa_(asal['Lokasi Penyimpanan'])
  };
}

/** Pembongkaran Sementara hanya untuk gardu AKTIF; jenis lain AKTIF atau TIDAK AKTIF. */
function cekStatusLokasiBa_(jenis, g) {
  var st = teksBa_(g['Status Gardu']).toUpperCase();
  var boleh = jenis === 'Pembongkaran Sementara Trafo' ? ['AKTIF'] : ['AKTIF', 'TIDAK AKTIF'];
  if (boleh.indexOf(st) === -1) throw new SisiError_('GARDU_TIDAK_AKTIF', teksBa_(g['No Gardu']) + ' ' + st);
}

/** simpanBaGardu Relokasi Trafo / Pembongkaran Sementara Trafo / Pembongkaran Trafo. */
function simpanBaGarduLokasi_(sesi, data, tahunIni, platform) {
  var jenis = data && data.jenis, relokasi = jenis === 'Relokasi Trafo';
  var d = validasi_(data, Object.assign({
    baId: { tipe: 'uuid', wajib: true },
    jenis: { tipe: 'pilihan', wajib: true, pilihan: ['Relokasi Trafo', 'Pembongkaran Sementara Trafo', 'Pembongkaran Trafo'] },
    garduId: { tipe: 'uuid', wajib: true },
    tanggalBa: { tipe: 'tanggal', wajib: true },
    installId: { tipe: 'uuid' }
  }, fieldLokasiBaruBa_(tahunIni, jenis)));
  if (d.kepemilikan === 'Non-PLN (Lisdes)') d.kepemilikan = 'Non-PLN';
  var hariIni = tglJakarta_(new Date());
  if (d.tanggalBa > hariIni) throw new SisiError_('TANGGAL_TIDAK_VALID', 'tanggalBa di masa depan');
  if (d.tanggalPekerjaan > d.tanggalBa) throw new SisiError_('TANGGAL_TIDAK_VALID', 'tanggalPekerjaan sesudah tanggalBa');
  if (d.petugas2Id && d.petugas2Id === d.petugas1Id) throw new SisiError_('PEJABAT_TIDAK_VALID', 'petugas2Id sama dengan petugas1Id');

  var secSes = relokasi ? sectionBa_(d.sectionIdSesudah) : null;
  var pj = pejabatBa_(d.petugas1Id, d.petugas2Id);
  var folders = folderUploadAdaBa_(d.jenis, d.baId);
  var foto = {}, fotoMeta = {}, kurangFoto = [], wajibFoto = wajibFotoBa_(d.jenis, {});
  slotFotoBa_(d.jenis).forEach(function (s) {
    var f = cariFotoBaDi_(folders, d.baId + '-' + s.slot);
    if (!f) { if (wajibFoto.indexOf(s.slot) !== -1) kurangFoto.push(s.label); return; }
    foto[s.kolom] = 'https://drive.google.com/file/d/' + f.getId() + '/view';
    fotoMeta[s.slot] = { fileId: f.getId() };
  });

  var tersimpan = null;
  var hasil = denganLock_(function () {
    var tR = cekStrukturGardu_('GARDU_SHEET_ID', 'Rekap_BA');
    var tG = cekStrukturGardu_('GARDU_SHEET_ID', 'db_Gardu');
    var tLog = headerTabel_('AUTH_SHEET_ID', 'log_Audit');
    var ada = barisBa_(tR.rows, d.baId);
    if (ada) { tersimpan = ada; return jawabBa_(ada, 'DUPLIKAT'); }
    var g = tG.rows.filter(function (r) { return String(r.gardu_id) === d.garduId; })[0];
    if (!g) throw new SisiError_('GARDU_TIDAK_DITEMUKAN', d.garduId);
    cekStatusLokasiBa_(d.jenis, g);
    var g0 = Object.assign({}, g);   // keadaan sebelum: tulisBlok_ memperbarui g di memori
    if (kurangFoto.length) throw new SisiError_('FOTO_BELUM_LENGKAP', kurangFoto.join(', '));

    var noGardu = teksBa_(g['No Gardu']).toUpperCase();
    var sekarang = sekarangIso_(), oleh = sesi.userId || sesi.username;
    var nomor = nomorBaBerikut_(tR.rows, d.tanggalBa, 'TRF');
    var seb = isiTrafoSebelumBa_(d, g);
    var loc = relokasi ? lokasiSesudahBa_(g, secSes) : null;
    var stSesudah = relokasi ? 'AKTIF' : BA_JENIS_BONGKAR_[d.jenis];

    var ug = Object.assign(masterLokasiBaruBa_(d.jenis, seb, loc,
      relokasi ? { alamat: d.alamatSesudah, lat: d.koordinatSesudah.lat, lng: d.koordinatSesudah.lng } : null, g['PTS/LBS']), {
      'BA Terakhir': nomor.noBaFull, 'Jenis BA Terakhir': d.jenis, 'Tanggal BA Terakhir': d.tanggalBa,
      'Jumlah BA': (Number(g['Jumlah BA']) || 0) + 1,
      'Diubah Oleh': sesi.username || '', 'Timestamp Update': sekarang, ba_id_terakhir: d.baId, diubah_oleh: oleh
    });
    tulisBlok_(tG, [{ r: g, u: ug }], [], { bolehId: ['section_id', 'ba_id_terakhir'] });

    var noBa = tR.rows.reduce(function (m, r) { return Math.max(m, Number(r.No) || 0); }, 0) + 1;
    var ba = Object.assign({}, foto, seb, kolomJenisLokasiBa_(d.jenis, d, loc, {}), {
      No: noBa, 'ID BA': nomor.idBa, 'No BA Full': nomor.noBaFull, 'Jenis Peralatan': 'TRAFO', 'Jenis Pekerjaan': d.jenis,
      'Tanggal BA': d.tanggalBa, 'Tanggal Pekerjaan': d.tanggalPekerjaan, ULP: cfg_().ULP_NAMA,
      'Asal Nomor Gardu': teksBa_(g0['Asal Nomor']) || 'LAMA', 'Status Gardu Sesudah BA': stSesudah, 'Nama Peralatan': noGardu,
      'Nama Peralatan Sesudah': noGardu, 'BA Sebelumnya': teksBa_(g0['BA Terakhir']),
      OwnerId: teksBa_(g0.OwnerId), 'External Reference': teksBa_(g0['External Reference']),
      'Vendor Pekerja': d.vendor || '', Catatan: d.catatan || '',
      'Petugas 1': teksBa_(pj.p1.nama), 'Jabatan Petugas 1': teksBa_(pj.p1.jabatan),
      'Petugas 2': pj.p2 ? teksBa_(pj.p2.nama) : '', 'Jabatan Petugas 2': pj.p2 ? teksBa_(pj.p2.jabatan) : '',
      Mengetahui: teksBa_(pj.tahu.nama), 'Jabatan Mengetahui': teksBa_(pj.tahu.jabatan),
      'Status BA': 'AKTIF', 'Status PDF': 'BELUM', 'Revisi BA': 0, 'Status TTD': 'BELUM TTD', 'Diterapkan ke Master': 'YA',
      'Input Oleh': sesi.username || '', Timestamp: sekarang, 'Timestamp Update': sekarang,
      ba_id: d.baId, gardu_id: String(g.gardu_id),
      pejabat_id_1: String(pj.p1.pejabat_id), pejabat_id_2: pj.p2 ? String(pj.p2.pejabat_id) : '', pejabat_id_mengetahui: String(pj.tahu.pejabat_id),
      foto_meta: JSON.stringify(fotoMeta), install_id: d.installId || '', revision: 1, dibuat_oleh: oleh, diubah_oleh: oleh
    });
    tulisBlok_(tR, [], [ba]);
    auditLog_(sesi, 'BA_GARDU_SIMPAN', nomor.idBa, d.jenis + ' ' + noGardu + ' -> ' + stSesudah, platform, tLog);
    tersimpan = ba;
    return jawabBa_(ba, 'OK', { peringatan: loc ? loc.peringatan : [] });
  });
  var rapi = tersimpan ? rapikanSesudahBa_(tersimpan) : null;
  if (rapi) hasil.folder = rapi.folder;
  return hasil;
}

/** ubahBaGardu Relokasi / Pembongkaran: isian + foto pengganti. Master Gardu ikut hanya bila BA ini BA terakhir gardu. */
function ubahBaGarduLokasi_(sesi, data, awal, tahunIni, platform) {
  var jenis = teksBa_(awal['Jenis Pekerjaan']), relokasi = jenis === 'Relokasi Trafo';
  var d = validasi_(data, Object.assign({
    baId: { tipe: 'uuid', wajib: true },
    revision: { tipe: 'angka', wajib: true, bulat: true, min: 0 },
    alasan: { tipe: 'teks', maks: 300 }
  }, fieldLokasiBaruBa_(tahunIni, jenis)));
  if (d.kepemilikan === 'Non-PLN (Lisdes)') d.kepemilikan = 'Non-PLN';
  if (d.petugas2Id && d.petugas2Id === d.petugas1Id) throw new SisiError_('PEJABAT_TIDAK_VALID', 'petugas2Id sama dengan petugas1Id');
  if (d.tanggalPekerjaan > tglSelBa_(awal['Tanggal BA'])) throw new SisiError_('TANGGAL_TIDAK_VALID', 'tanggalPekerjaan sesudah tanggalBa');

  var secSes = relokasi ? sectionBa_(d.sectionIdSesudah) : null;
  var pj = pejabatBa_(d.petugas1Id, d.petugas2Id);
  var folders = [folderBa_(awal)].concat(folderUploadAdaBa_(jenis, d.baId));
  var revisi = [];
  slotFotoBa_(jenis).forEach(function (s) {
    var f = cariFotoBaDi_(folders, penandaRevisiBa_(d.baId, s.slot));
    if (f) revisi.push({ s: s, f: f });
  });

  var diubah = null;
  var hasil = denganLock_(function () {
    if (CacheService.getScriptCache().get('pdfba:' + d.baId)) throw new SisiError_('PDF_SEDANG_DIBUAT', teksBa_(awal['ID BA']));
    var tR = cekStrukturGardu_('GARDU_SHEET_ID', 'Rekap_BA');
    var tG = cekStrukturGardu_('GARDU_SHEET_ID', 'db_Gardu');
    var tLog = headerTabel_('AUTH_SHEET_ID', 'log_Audit');
    var r = barisBaAktif_(tR.rows, d.baId);
    if ((Number(r.revision) || 0) !== d.revision) throw new SisiError_('DATA_BERUBAH', teksBa_(r['ID BA']));
    var sekarang = sekarangIso_(), oleh = sesi.userId || sesi.username;
    var seb = isiTrafoSebelumBa_(d, r);
    var loc = relokasi ? lokasiSesudahBa_(acuanSesudahBa_(r), secSes) : null;
    var u = Object.assign({}, seb, kolomJenisLokasiBa_(jenis, d, loc, r), {
      'Tanggal Pekerjaan': d.tanggalPekerjaan,
      'Vendor Pekerja': d.vendor !== undefined ? d.vendor : teksBa_(r['Vendor Pekerja']),
      Catatan: d.catatan !== undefined ? d.catatan : teksBa_(r.Catatan),
      'Petugas 1': teksBa_(pj.p1.nama), 'Jabatan Petugas 1': teksBa_(pj.p1.jabatan),
      'Petugas 2': pj.p2 ? teksBa_(pj.p2.nama) : '', 'Jabatan Petugas 2': pj.p2 ? teksBa_(pj.p2.jabatan) : '',
      pejabat_id_1: String(pj.p1.pejabat_id), pejabat_id_2: pj.p2 ? String(pj.p2.pejabat_id) : ''
    });
    var beda = Object.keys(u).filter(function (k) {
      var lama = r[k];
      if (apakahTanggal_(lama)) lama = tglSelBa_(lama);
      return String(lama === null || lama === undefined ? '' : lama) !== String(u[k] === null || u[k] === undefined ? '' : u[k]);
    });
    var meta = metaFotoBa_(r), buang = [];
    revisi.forEach(function (x) {
      if (meta[x.s.slot] && meta[x.s.slot].fileId) buang.push(String(meta[x.s.slot].fileId));
      meta[x.s.slot] = { fileId: x.f.getId(), revisi: sekarang };
      u[x.s.kolom] = 'https://drive.google.com/file/d/' + x.f.getId() + '/view';
      beda.push('foto ' + x.s.label);
    });
    if (!beda.length) return Object.assign(jawabBa_(r, 'TIDAK_BERUBAH'), { revision: Number(r.revision) || 0, diubah: [] });
    if (teksBa_(r.ttd_file_id)) u['Status TTD'] = 'TTD ULANG';
    Object.assign(u, {
      foto_meta: JSON.stringify(meta), 'Revisi BA': (Number(r['Revisi BA']) || 0) + 1, 'Status PDF': 'BELUM',
      'Timestamp Update': sekarang, diubah_oleh: oleh
    });
    tulisBlok_(tR, [{ r: r, u: u }], [], { bolehId: ['pejabat_id_1', 'pejabat_id_2', 'section_id', 'section_id_sesudah'] });
    var peringatan = loc ? loc.peringatan.slice() : [];
    var g = tG.rows.filter(function (x) { return String(x.gardu_id) === teksBa_(r.gardu_id); })[0] || null;
    if (g && String(g.ba_id_terakhir) === d.baId) {
      var ug = Object.assign(masterLokasiBaruBa_(jenis, seb, loc,
        relokasi ? { alamat: u['Alamat Sesudah'], lat: u['Lat Sesudah'], lng: u['Long Sesudah'] } : null, g['PTS/LBS']),
        { 'Diubah Oleh': sesi.username || '', 'Timestamp Update': sekarang, diubah_oleh: oleh });
      tulisBlok_(tG, [{ r: g, u: ug }], [], { bolehId: ['section_id'] });
    } else if (g) {
      peringatan.push('Master Gardu ' + teksBa_(g['No Gardu']) + ' tidak diubah: sudah ada BA lebih baru.');
    }
    revisi.forEach(function (x) { try { x.f.setDescription(PENANDA_FOTO_ + d.baId + '-' + x.s.slot); } catch (eD) { /* penanda tetap REVISI */ } });
    buang.forEach(function (id) { try { DriveApp.getFileById(id).setTrashed(true); } catch (eB) { /* sudah tidak ada */ } });
    auditLog_(sesi, 'BA_GARDU_UBAH', teksBa_(r['ID BA']), beda.join(', ') + (d.alasan ? ' | ' + d.alasan : ''), platform, tLog);
    if (revisi.length) diubah = r;
    return Object.assign(jawabBa_(r, 'OK', { peringatan: peringatan }), { revision: Number(r.revision) || 0, revisiBa: u['Revisi BA'], diubah: beda });
  });
  if (diubah) rapikanSesudahBa_(diubah);
  return hasil;
}

/** Detail BA (getBaGardu): lokasi sesudah + pembongkaran. BA Penggantian lama = lokasi sesudah sama dengan kolom tanpa akhiran. */
function detailLokasiBa_(r) {
  var a = acuanSesudahBa_(r);
  var lat = angkaBa_(r['Lat Sesudah']), lng = angkaBa_(r['Long Sesudah']);
  return {
    penyulangSesudah: teksBa_(a.Penyulang), sectionSesudah: teksBa_(a.Section), sectionIdSesudah: teksBa_(a.section_id),
    ownerIdSesudah: teksBa_(a.OwnerId), externalReferenceSesudah: teksBa_(a['External Reference']),
    alamatSesudah: teksBa_(r['Alamat Sesudah']), koordinatSesudah: lat === null || lng === null ? '' : lat + ', ' + lng,
    alasanBongkar: teksBa_(r['Alasan Pembongkaran']), lokasiPenyimpanan: teksBa_(r['Lokasi Penyimpanan']),
    statusGarduSesudah: teksBa_(r['Status Gardu Sesudah BA'])
  };
}

/** Data engine PDF tambahan: lokasi sesudah (Penggantian / Relokasi) dan pembongkaran. */
function dataPdfLokasiBa_(r) {
  var a = acuanSesudahBa_(r);
  var latS = teksBa_(r['Lat Sesudah']), lngS = teksBa_(r['Long Sesudah']);
  return {
    penyulangSesudah: teksBa_(a.Penyulang), sectionSesudah: teksBa_(a.Section),
    ownerIdSesudah: teksBa_(a.OwnerId), externalRefSesudah: teksBa_(a['External Reference']),
    alamatSesudah: teksBa_(r['Alamat Sesudah']), koordinatSesudah: latS && lngS ? latS + ', ' + lngS : '',
    alasanBongkar: teksBa_(r['Alasan Pembongkaran']), lokasiPenyimpanan: teksBa_(r['Lokasi Penyimpanan']),
    statusGarduSesudah: teksBa_(r['Status Gardu Sesudah BA']), catatan: teksBa_(r.Catatan)
  };
}

/** Kolom db_Gardu <- baris BA (updateMasterGarduBa_ sesudah TTD): lokasi sesudah, status gardu sesudah BA. */
function masterDariBaLokasiBa_(r, u) {
  var jenis = teksBa_(r['Jenis Pekerjaan']);
  if (BA_JENIS_LOKASI_.indexOf(jenis) !== -1) {
    var a = acuanSesudahBa_(r);
    Object.assign(u, {
      Penyulang: teksBa_(a.Penyulang), Section: teksBa_(a.Section), 'PTS/LBS': teksBa_(a.Section), section_id: teksBa_(a.section_id),
      OwnerId: teksBa_(a.OwnerId), 'External Reference': teksBa_(a['External Reference'])
    });
  }
  if (jenis === 'Relokasi Trafo') Object.assign(u, { Alamat: teksBa_(r['Alamat Sesudah']), Lat: r['Lat Sesudah'], Long: r['Long Sesudah'] });
  if (teksBa_(r['Status Gardu Sesudah BA'])) u['Status Gardu'] = teksBa_(r['Status Gardu Sesudah BA']).toUpperCase();
  return u;
}

/** Teks WA EAM Relokasi / Pembongkaran (format v1: judul, tanggal, blok data, ekor lampiran). */
function teksEamLokasiBa_(r, ekor) {
  var jenis = teksBa_(r['Jenis Pekerjaan']);
  var lat = teksBa_(r.Lat), lng = teksBa_(r.Long);
  var trafo = [
    '*DATA TRAFO*',
    'Nomor Gardu : ' + teksBa_(r['Nama Peralatan']),
    'Kapasitas : ' + angkaPdf_(r['Kapasitas (kVA)']) + 'kVA',
    'Merk : ' + teksBa_(r.Merk),
    'Nomor Seri : ' + teksBa_(r['Nomor Seri']),
    'Tahun : ' + teksBa_(r.Tahun),
    'Konstruksi : ' + teksBa_(r.Konstruksi), ''
  ];
  var lokasi = function (judul, alamat, pny, sec, la, lo, own, ext) {
    return ['*' + judul + '*', 'Alamat : ' + alamat, 'Penyulang : ' + pny, 'Section : ' + sec, 'Koordinat : ' + la + ', ' + lo,
      'OwnerID : ' + own, 'External Reference : ' + ext, ''];
  };
  var blok = lokasi(jenis === 'Relokasi Trafo' ? 'LOKASI SEBELUM' : 'LOKASI GARDU', teksBa_(r.Alamat), teksBa_(r.Penyulang),
    teksBa_(r.Section), lat, lng, teksBa_(r.OwnerId), teksBa_(r['External Reference']));
  if (jenis === 'Relokasi Trafo') {
    blok = blok.concat(lokasi('LOKASI SESUDAH', teksBa_(r['Alamat Sesudah']), teksBa_(r['Penyulang Sesudah']), teksBa_(r['Section Sesudah']),
      teksBa_(r['Lat Sesudah']), teksBa_(r['Long Sesudah']), teksBa_(r['OwnerId Sesudah']), teksBa_(r['External Reference Sesudah'])));
  } else {
    blok = blok.concat(['*PEMBONGKARAN*', 'Alasan : ' + teksBa_(r['Alasan Pembongkaran']),
      'Lokasi Penyimpanan Trafo : ' + teksBa_(r['Lokasi Penyimpanan']),
      'Status Gardu Sesudah : ' + teksBa_(r['Status Gardu Sesudah BA']), '']);
  }
  return ['*' + jenis.toUpperCase() + ' ULP ' + cfg_().ULP_NAMA.toUpperCase() + '*', '',
    'Tanggal : ' + tglPanjangBa_(r['Tanggal BA']), ''].concat(trafo, blok, ekor).join('\n');
}

/** Baris lokasi sesudah untuk teks EAM Penggantian (hanya bila penyulang / section berubah). */
function barisLokasiSesudahEam_(r) {
  var a = acuanSesudahBa_(r);
  if (a === r || teksBa_(a.section_id) === teksBa_(r.section_id)) return [];
  return ['*LOKASI SESUDAH*', 'Penyulang : ' + teksBa_(a.Penyulang), 'Section : ' + teksBa_(a.Section),
    'OwnerID : ' + teksBa_(a.OwnerId), 'External Reference : ' + teksBa_(a['External Reference']), ''];
}

/**
 * 21 Nov 2026 editor: tambah kolom baru di UJUNG kanan Rekap_BA (Alamat Sesudah, OwnerId Sesudah, External Reference Sesudah).
 * Hanya bila header lama = awalan header baru (tidak ada kolom yang bergeser); selain itu tidak menulis apa pun.
 * Jalankan SEKALI sesudah deploy (staging lalu production), aman diulang.
 */
function ADMIN_tambahKolomRekapBa() {
  pastikanPemilik_();
  return denganLock_(function () {
    var t = tabel_('GARDU_SHEET_ID', 'Rekap_BA');
    var ada = (t.header || []).map(function (x) { return String(x === null || x === undefined ? '' : x).trim(); });
    while (ada.length && !ada[ada.length - 1]) ada.pop();
    var harap = REKAP_BA_HEADER_;
    if (ada.length >= harap.length) {
      var beda = bedaStruktur_(ada, harap);
      console.log(beda.length ? 'Rekap_BA: STRUKTUR BERBEDA, tidak diubah. ' + beda.slice(0, 5).join(' | ') : 'Rekap_BA: sudah lengkap.');
      return { ditambah: 0, beda: beda.length };
    }
    var awalan = bedaStruktur_(ada, harap.slice(0, ada.length));
    if (awalan.length) {
      console.error('Rekap_BA: kolom lama tidak sama urutannya, tidak diubah. ' + awalan.slice(0, 5).join(' | '));
      return { ditambah: 0, beda: awalan.length };
    }
    var baru = harap.slice(ada.length), sh = t.sheet;
    if (typeof sh.getMaxColumns === 'function' && sh.getMaxColumns() < harap.length) {
      sh.insertColumnsAfter(sh.getMaxColumns(), harap.length - sh.getMaxColumns());
    }
    sh.getRange(1, ada.length + 1, 1, baru.length).setValues([baru]);
    console.log('Rekap_BA: ditambah ' + baru.length + ' kolom: ' + baru.join(', '));
    return { ditambah: baru.length, beda: 0 };
  });
}
