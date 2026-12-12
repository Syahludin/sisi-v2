/**
 * 11 Des 2026 (Ketua): master data pilihan JENIS PEKERJAAN dan JENIS TEMUAN dari halaman Pengaturan web.
 * Sumber kebenaran tetap tab Sheet (db_Jenis_Pekerjaan, db_Jenis_Temuan di SiSi_Master): pemicu 10 menit hanya menyalinnya ke Hostinger,
 * jadi tulis di MySQL akan tertimpa. Tulis lewat tambahBaris_ / ubahBaris_ = salinan Hostinger ikut seketika (catatTulisTabel_).
 * Tidak ada hapus permanen (hanya aktif = false) supaya data lama tetap menunjuk baris itu. ID dibuat server (UUID), aktif = true.
 * Hanya ADMIN / SUPER dari WEB. Aturan per modul pekerjaan: ROW = diameter (tidak tumpang tindih antar baris aktif), YANDAL = bobot
 * (kosong hanya untuk "Lain - Lain"), HARTEK = satuan wajib, kelompok + kolom GASPOL opsional.
 * Aksi: getMasterPilihan, simpanMasterPilihan, aturUrutanMasterPilihan, aktifMasterPilihan.
 */
var MASTER_PILIHAN_ = {
  pekerjaan: { tab: 'db_Jenis_Pekerjaan', kunci: 'jenis_id', grup: 'modul' },
  temuan: { tab: 'db_Jenis_Temuan', kunci: 'jenis_temuan_id', grup: '' }
};
var MASTER_PILIHAN_MODUL_ = ['ROW', 'HARTEK', 'YANDAL'];

function wajibAdminMasterPilihan_(sesi, platform) {
  if (platform !== 'WEB' || !sesi || ['ADMIN', 'SUPER'].indexOf(sesi.role) === -1) throw new SisiError_('AKSES_DITOLAK', 'master pilihan khusus admin web');
}

var MASTER_PILIHAN_SKEMA_ = {
  jenis: { tipe: 'pilihan', pilihan: ['pekerjaan', 'temuan'], wajib: true },
  kunci: { tipe: 'teks', maks: 64 },
  modul: { tipe: 'pilihan', pilihan: MASTER_PILIHAN_MODUL_ },
  nama: { tipe: 'teks', maks: 80 },
  satuan: { tipe: 'teks', maks: 20 },
  diameterMin: { tipe: 'angka', min: 0, max: 1000 },
  diameterMax: { tipe: 'angka', min: 0, max: 1000 },
  bobot: { tipe: 'angka', min: 0, max: 1000 },
  jenisPekerjaan: { tipe: 'teks', maks: 80 },
  kolomGaspol: { tipe: 'teks', maks: 80 },
  objek: { tipe: 'teks', maks: 40 },
  tier: { tipe: 'teks', maks: 40 },
  uiwKode: { tipe: 'teks', maks: 20 },
  uiwKategori: { tipe: 'teks', maks: 40 },
  uiwTemuan: { tipe: 'teks', maks: 120 },
  urut: { tipe: 'angka', min: 0, max: 9999, bulat: true }
};

function namaRapatMaster_(v) { return String(v === undefined || v === null ? '' : v).trim().replace(/\s+/g, ' '); }
function angkaMaster_(v) { var n = Number(v); return v === '' || v === null || v === undefined || !isFinite(n) ? '' : n; }
function urutanMaster_(r) { var n = Number(r.urutan); return r.urutan === '' || r.urutan === null || r.urutan === undefined || !isFinite(n) ? 1e9 : n; }
function lainLainMaster_(nama) { return /^lain-lain/.test(String(nama || '').toLowerCase().replace(/\s+/g, '')); }

function daftarMaster_(teks, semua) {
  var raw = String(teks || '').trim();
  if (!raw) return [];
  return raw.split(/[;,|&]+/).map(function (x) { return x.trim(); }).filter(function (x) { return x; });
}

function barisPekerjaanMaster_(r) {
  return { kunci: String(r.jenis_id), modul: String(r.modul || ''), nama: String(r.nama || '').trim(), satuan: String(r.satuan || '').trim(),
    diameterMin: angkaMaster_(r.diameter_min), diameterMax: angkaMaster_(r.diameter_max), bobot: angkaMaster_(r.bobot),
    jenisPekerjaan: String(r.jenis_pekerjaan || '').trim(), kolomGaspol: String(r.kolom_gaspol || '').trim(),
    urutan: urutanMaster_(r) === 1e9 ? '' : urutanMaster_(r), aktif: isAktif_(r.aktif) };
}

function barisTemuanMaster_(r) {
  return { kunci: String(r.jenis_temuan_id), nama: String(r.jenis_temuan || '').trim(),
    objek: daftarMaster_(r.objek_inspeksi), tier: daftarMaster_(r.tier_inspeksi), satuan: String(r.satuan || '').trim(),
    urutan: urutanMaster_(r) === 1e9 ? '' : urutanMaster_(r), aktif: isAktif_(r.aktif),
    uiwKode: String(r.uiw_kode || '').trim(), uiwKategori: String(r.uiw_kategori || '').trim(), uiwTemuan: String(r.uiw_temuan || '').trim() };
}

function bacaMasterPilihan_(jenis) {
  var def = MASTER_PILIHAN_[jenis], t = tabel_('MASTER_SHEET_ID', def.tab);
  var rows = t.rows.filter(function (r) { return r[def.kunci] !== '' && r[def.kunci] !== null && r[def.kunci] !== undefined; });
  return { t: t, rows: rows, baris: rows.map(jenis === 'pekerjaan' ? barisPekerjaanMaster_ : barisTemuanMaster_) };
}

function getMasterPilihan_(sesi, data, platform) {
  wajibAdminMasterPilihan_(sesi, platform);
  var d = validasi_(data, MASTER_PILIHAN_SKEMA_);
  return { jenis: d.jenis, baris: bacaMasterPilihan_(d.jenis).baris, bolehUbah: true };
}

/** Kolom yang ada di header saja (tab lama bisa belum punya kolom Hartek / UIW). */
function hanyaKolomAda_(t, o) {
  var h = {};
  Object.keys(o).forEach(function (k) { if (t.header.indexOf(k) !== -1) h[k] = o[k]; });
  return h;
}

function cekDiameterTumpang_(rows, kunciSendiri, a, b) {
  var ada = rows.some(function (r) {
    return String(r.modul) === 'ROW' && isAktif_(r.aktif) && String(r.jenis_id) !== String(kunciSendiri) &&
      angkaMaster_(r.diameter_min) !== '' && angkaMaster_(r.diameter_max) !== '' && a < Number(r.diameter_max) && b > Number(r.diameter_min);
  });
  if (ada) throw new SisiError_('MASTER_DIAMETER_TUMPANG', 'diameterMin');
}

function simpanMasterPilihan_(sesi, data, platform) {
  wajibAdminMasterPilihan_(sesi, platform);
  var d = validasi_(data, MASTER_PILIHAN_SKEMA_), jenis = d.jenis, def = MASTER_PILIHAN_[jenis];
  var nama = namaRapatMaster_(d.nama);
  if (!nama) throw new SisiError_('FIELD_WAJIB', 'nama');
  var hasil = denganLock_(function () {
    var b = bacaMasterPilihan_(jenis), t = b.t, ada = null;
    if (d.kunci) {
      ada = b.rows.filter(function (r) { return String(r[def.kunci]) === d.kunci; })[0];
      if (!ada) throw new SisiError_('MASTER_TIDAK_ADA', d.kunci);
    }
    var nilai = {}, modul = '';
    if (jenis === 'pekerjaan') {
      if (!d.modul) throw new SisiError_('FIELD_WAJIB', 'modul');
      modul = d.modul;
      if (ada && String(ada.modul) !== modul) throw new SisiError_('MASTER_MODUL_TETAP', 'modul');
      var kembar = b.rows.some(function (r) {
        return String(r.modul) === modul && String(r[def.kunci]) !== String(d.kunci || '') && namaRapatMaster_(r.nama).toLowerCase() === nama.toLowerCase();
      });
      if (kembar) throw new SisiError_('MASTER_NAMA_DOBEL', 'nama');
      var satuan = namaRapatMaster_(d.satuan);
      nilai = { modul: modul, nama: nama };
      if (modul === 'ROW') {
        if (d.diameterMin === undefined) throw new SisiError_('FIELD_WAJIB', 'diameterMin');
        if (d.diameterMax === undefined) throw new SisiError_('FIELD_WAJIB', 'diameterMax');
        if (!(d.diameterMax > d.diameterMin)) throw new SisiError_('MASTER_DIAMETER_TIDAK_VALID', 'diameterMax');
        if (!satuan) throw new SisiError_('MASTER_SATUAN_WAJIB', 'satuan');
        if (!ada || isAktif_(ada.aktif)) cekDiameterTumpang_(b.rows, d.kunci, d.diameterMin, d.diameterMax);
        nilai.satuan = satuan; nilai.diameter_min = d.diameterMin; nilai.diameter_max = d.diameterMax;
      } else if (modul === 'YANDAL') {
        if (d.bobot === undefined && !lainLainMaster_(nama)) throw new SisiError_('MASTER_BOBOT_WAJIB', 'bobot');
        nilai.bobot = lainLainMaster_(nama) ? '' : d.bobot;
        if (satuan) nilai.satuan = satuan;
      } else {
        if (!satuan) throw new SisiError_('MASTER_SATUAN_WAJIB', 'satuan');
        nilai.satuan = satuan; nilai.jenis_pekerjaan = namaRapatMaster_(d.jenisPekerjaan); nilai.kolom_gaspol = namaRapatMaster_(d.kolomGaspol);
      }
    } else {
      var objek = daftarMaster_(d.objek), tier = daftarMaster_(d.tier), sat = namaRapatMaster_(d.satuan);
      if (!objek.length) throw new SisiError_('MASTER_OBJEK_WAJIB', 'objek');
      objek.forEach(function (o) { if (INSPEKSI_OBJEK_.indexOf(o) === -1) throw new SisiError_('PILIHAN_TIDAK_VALID', 'objek'); });
      tier.forEach(function (x) { if (INSJAR_TIER_.indexOf(x) === -1) throw new SisiError_('PILIHAN_TIDAK_VALID', 'tier'); });
      if (!sat) throw new SisiError_('MASTER_SATUAN_WAJIB', 'satuan');
      var kembarT = b.rows.some(function (r) { return String(r[def.kunci]) !== String(d.kunci || '') && namaRapatMaster_(r.jenis_temuan).toLowerCase() === nama.toLowerCase(); });
      if (kembarT) throw new SisiError_('MASTER_NAMA_DOBEL', 'nama');
      nilai = { jenis_temuan: nama, objek_inspeksi: objek.join(';'), tier_inspeksi: tier.join(';'), satuan: sat };
      ['uiwKode:uiw_kode', 'uiwKategori:uiw_kategori', 'uiwTemuan:uiw_temuan'].forEach(function (p) {
        var s = p.split(':'); if (d[s[0]] !== undefined) nilai[s[1]] = namaRapatMaster_(d[s[0]]);
      });
    }
    var grup = b.rows.filter(function (r) { return jenis !== 'pekerjaan' || String(r.modul) === modul; });
    var akhir = grup.reduce(function (m, r) { var u = urutanMaster_(r); return u < 1e9 && u > m ? u : m; }, 0);
    var urut = d.urut !== undefined ? d.urut : (ada ? urutanMaster_(ada) : akhir + 1);
    if (urut < 1e9) nilai.urutan = urut;
    var cap = { diubah_pada: sekarangIso_(), diubah_oleh: (sesi && sesi.username) || '', timestamp_update: sekarangIso_() };
    var kunci;
    if (ada) {
      kunci = d.kunci;
      ubahBaris_(t, def.kunci, kunci, hanyaKolomAda_(t, Object.assign({}, nilai, cap)));
    } else {
      kunci = uuid_();
      var baru = Object.assign({}, nilai, cap, { aktif: true, revision: 1, dibuat_pada: sekarangIso_() });
      baru[def.kunci] = kunci;
      if (jenis === 'temuan') baru.nomor = b.rows.reduce(function (m, r) { var n = Number(r.nomor); return isFinite(n) && n > m ? n : m; }, 0) + 1;
      tambahBaris_(t, baru);
    }
    return kunci;
  });
  selesaiMasterPilihan_(sesi, 'simpanMasterPilihan', jenis, nama, d.kunci ? 'ubah' : 'tambah');
  return { kunci: hasil, baris: bacaMasterPilihan_(jenis).baris };
}

/** Sesudah tulis: cache + revisi master HP (pekerjaan), catatan audit. Gagal mencatat tidak menggagalkan simpan. */
function selesaiMasterPilihan_(sesi, aksi, jenis, nama, ket) {
  if (jenis === 'pekerjaan') { try { perbaruiMasterJaringan_(); } catch (e) { /* cache gagal = umur cache membatasi basi */ } }
  try { auditLog_(sesi, aksi, jenis + ': ' + nama, ket, 'WEB'); } catch (eA) { /* audit gagal = abaikan */ }
}

function aturUrutanMasterPilihan_(sesi, data, platform) {
  wajibAdminMasterPilihan_(sesi, platform);
  var d = validasi_(data, { jenis: MASTER_PILIHAN_SKEMA_.jenis, kunci: { tipe: 'teks', maks: 64, wajib: true }, arah: { tipe: 'pilihan', pilihan: ['naik', 'turun'], wajib: true } });
  var def = MASTER_PILIHAN_[d.jenis];
  var nama = denganLock_(function () {
    var b = bacaMasterPilihan_(d.jenis), t = b.t;
    var ini = b.rows.filter(function (r) { return String(r[def.kunci]) === d.kunci; })[0];
    if (!ini) throw new SisiError_('MASTER_TIDAK_ADA', d.kunci);
    var grup = b.rows.filter(function (r) { return d.jenis !== 'pekerjaan' || String(r.modul) === String(ini.modul); });
    var nm = function (r) { return String(d.jenis === 'pekerjaan' ? r.nama : r.jenis_temuan || '').trim(); };
    grup.sort(function (a, c) { return urutanMaster_(a) - urutanMaster_(c) || nm(a).localeCompare(nm(c)); });
    var i = grup.indexOf(ini), j = d.arah === 'naik' ? i - 1 : i + 1;
    if (j >= 0 && j < grup.length) { var tmp = grup[i]; grup[i] = grup[j]; grup[j] = tmp; }
    grup.forEach(function (r, n) {
      if (urutanMaster_(r) === n + 1) return;
      ubahBaris_(t, def.kunci, String(r[def.kunci]), hanyaKolomAda_(t, { urutan: n + 1, diubah_pada: sekarangIso_(), diubah_oleh: (sesi && sesi.username) || '' }));
    });
    return nm(ini);
  });
  selesaiMasterPilihan_(sesi, 'aturUrutanMasterPilihan', d.jenis, nama, d.arah);
  return { baris: bacaMasterPilihan_(d.jenis).baris };
}

function aktifMasterPilihan_(sesi, data, platform) {
  wajibAdminMasterPilihan_(sesi, platform);
  var d = validasi_(data, { jenis: MASTER_PILIHAN_SKEMA_.jenis, kunci: { tipe: 'teks', maks: 64, wajib: true }, aktif: { tipe: 'bool', wajib: true } });
  var def = MASTER_PILIHAN_[d.jenis];
  var nama = denganLock_(function () {
    var b = bacaMasterPilihan_(d.jenis), t = b.t;
    var ini = b.rows.filter(function (r) { return String(r[def.kunci]) === d.kunci; })[0];
    if (!ini) throw new SisiError_('MASTER_TIDAK_ADA', d.kunci);
    if (d.aktif && d.jenis === 'pekerjaan' && String(ini.modul) === 'ROW') cekDiameterTumpang_(b.rows, d.kunci, Number(ini.diameter_min), Number(ini.diameter_max));
    ubahBaris_(t, def.kunci, d.kunci, hanyaKolomAda_(t, { aktif: d.aktif, diubah_pada: sekarangIso_(), diubah_oleh: (sesi && sesi.username) || '' }));
    return String(d.jenis === 'pekerjaan' ? ini.nama : ini.jenis_temuan || '').trim();
  });
  selesaiMasterPilihan_(sesi, 'aktifMasterPilihan', d.jenis, nama, d.aktif ? 'aktifkan' : 'nonaktifkan');
  return { baris: bacaMasterPilihan_(d.jenis).baris };
}
