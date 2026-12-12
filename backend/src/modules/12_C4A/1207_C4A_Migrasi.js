/**
 * Migrasi temuan inspeksi lama ke C4A wilayah (permintaan Master Guswan 27 Nov 2026). Spec: docs/superpowers/specs/2026-11-27-migrasi-c4a-wilayah-design.md
 *
 * Dua tahap, keduanya aman diulang:
 *  TAHAP 1 (ADMIN_migrasiC4AUniqueid): tulis uniqueid 8 hex pada temuan di db_temuan_inspeksi yang uniqueid-nya kosong. Sumber: kolom tim (H)
 *    BUKAN Inspeksi Gardu, belum bertaut C4A, tidak batal, jenis temuan ada di daftar (MIGRASI_C4A_JENIS_BAWAAN_ / Script Property MIGRASI_C4A_JENIS,
 *    dikurangi MIGRASI_C4A_KECUALI_BAWAAN_) dan sudah dipetakan ke kategori UIW. Belum ada c4a_id, jadi BELUM ada yang masuk antrean wilayah.
 *  TAHAP 2 (ADMIN_migrasiC4AKirim): SEMUA realisasi (insjar_realisasi, header AKTIF, tim bukan Inspeksi Gardu, penyulang + section terisi), dengan atau
 *    tanpa temuan, dikelompokkan per tanggal + penyulang + section; tiap kelompok mendapat laporan C4A sintetis (jarak_km = total_tiang x LAP_KMS_PER_TIANG_,
 *    metode REALISASI). Laporan yang sudah ada tetapi kmnya berubah (realisasi bertambah) diperbarui supaya KMS di wilayah ikut. Temuan yang uniqueid-nya
 *    TIDAK ada di sheet Temuan file wilayah ditautkan ke laporan (c4a_id); antrean UIW (1203) lalu mengirim Inspeksi + KMS + Temuan ke file wilayah.
 *    Temuan yang uniqueid-nya sudah ada di file wilayah dilewati (tidak disalin, tidak menimpa). Laporan REALISASI tidak ikut di Hasil C4A (km tim sudah dari realisasi).
 * Penulisan: Hostinger lewat internal_inspeksi.php (isi_uniqueid / tautan_c4a), Sheet lewat ubahBaris_. Laporan migrasi dikenali dari dibuat_oleh MIGRASI.
 * Banding hasil migrasi (29 Nov 2026, spec: docs/superpowers/specs/2026-11-29-banding-migrasi-c4a-design.md): ADMIN_bandingkanMigrasiC4A
 *  membandingkan sasaran migrasi dengan isi file wilayah (hanya baca) -> terkirim / bedaInduk / belumTerkirim / hilangDiWilayah / belumTertaut / belumUniqueid.
 */

var MIGRASI_C4A_PENANDA_ = 'MIGRASI';
var MIGRASI_C4A_METODE_ = 'REALISASI';
var MIGRASI_C4A_MS_ = 4 * 60 * 1000;

/**
 * Jenis temuan yang dikirim ke C4A wilayah (daftar Master Guswan 27 Nov 2026), dicocokkan menurut NAMA jenis temuan (huruf besar / spasi diabaikan).
 * Script Property MIGRASI_C4A_JENIS (jenis_temuan_id ATAU nama, dipisah koma) menggantikan daftar ini bila diisi.
 */
var MIGRASI_C4A_JENIS_BAWAAN_ = ['Andongan SUTM Kendur (Fasa R)', 'Andongan SUTM Kendur (Fasa S)', 'Andongan SUTM Kendur (Fasa T)',
  'Isolator Tarik Flash', 'Isolator Tarik Gompel', 'Isolator Tumpu Flash', 'Isolator Tumpu Gompel', 'Isolator Tumpu Miring',
  'Pangkas', 'Rabas', 'Rabas / Tebang', 'Tiang GSW Miring', 'Tiang HGW Miring', 'Tiang Miring', 'Tiang Retak Mayor', 'Tiang Retak Minor',
  'Top Ties Lepas dari SUTM', 'Travers Bengkok', 'Travers Miring'];

/** Dikeluarkan dari pilihan (Master Guswan 27 Nov 2026), menang atas daftar di atas. Script Property MIGRASI_C4A_KECUALI (id / nama, koma) menggantikan. */
var MIGRASI_C4A_KECUALI_BAWAAN_ = ['Akar Merambat', '1 Arrester Tidak Ada'];

/** Nama tim kolom H milik Inspeksi Gardu? */
function timGarduMigrasiC4A_(tim) {
  return /^inspeksi\s+gardu/.test(String(tim || '').replace(/\s+/g, ' ').trim().toLowerCase());
}

function kunciGrupMigrasiC4A_(tanggal, penyulang, section) {
  return tanggal + '|' + hcNorm_(penyulang) + '|' + hcNorm_(section);
}

/**
 * Murni (tanpa tulis). src: { temuan, realisasi (header AKTIF saja), laporan, peta, ulp, jenisIds (array | null), kecuali, idDiWilayah ({uniqueid: true} | null), semuaRealisasi (bool), acak (opsional) }.
 * Hasil: { jenis: [{id, nama, jumlah, dipetakan}], tim: {nama: n}, grup: [...], dilewati: {...} }.
 */
function rencanaMigrasiC4A_(src) {
  var acak = src.acak || Math.random;
  var pakai = {}, dilewati = { gardu: 0, batal: 0, dikecualikan: 0, sudahDiWilayah: 0, realisasiTidakLengkap: 0, sudahTertaut: 0, jenisTidakDipilih: 0, belumDipetakan: 0, tanpaRealisasi: 0 };
  (src.laporan || []).forEach(function (r) { if (r.c4a_id) pakai[String(r.c4a_id)] = true; });
  (src.temuan || []).forEach(function (t) { if (t.c4a_id) pakai[String(t.c4a_id)] = true; if (t.uniqueid) pakai[String(t.uniqueid)] = true; });
  var hexBaru = function () {
    for (var i = 0; i < 1000; i++) {
      var h = ('00000000' + Math.floor(acak() * 4294967296).toString(16)).slice(-8);
      if (!pakai[h]) { pakai[h] = true; return h; }
    }
    throw new SisiError_('MIGRASI_ID_HABIS', 'uniqueid');
  };
  var lapAda = {};
  (src.laporan || []).forEach(function (r) {
    if (String(r.dibuat_oleh) === MIGRASI_C4A_PENANDA_) lapAda[kunciGrupMigrasiC4A_(tglTeksC4A_(r.tanggal), r.penyulang, r.section)] = r;
  });
  var tiang = {}, realRow = {};
  (src.realisasi || []).forEach(function (r) {
    var tg = tglInsJar_(r), k = kunciGrupMigrasiC4A_(tg, r.penyulang, r.section);
    tiang[k] = (tiang[k] || 0) + (Number(r.total_tiang) || 0);
    if (!realRow[k]) realRow[k] = { r: r, tanggal: tg };
  });
  // pilihan = jenis_temuan_id (persis) ATAU nama jenis temuan (dinormalkan); token yang tidak cocok dengan satu pun temuan dilaporkan
  var pilih = src.jenisIds ? {} : null, kena = {}, kecuali = {}, jenisMigrasi = {}, timMigrasi = {}, uidBaru = {}, perluUid = [];
  (src.kecuali || []).forEach(function (x) { kecuali[String(x).trim()] = true; kecuali[hcNorm_(x)] = true; });
  if (pilih) src.jenisIds.forEach(function (x) { pilih[String(x).trim()] = true; pilih[hcNorm_(x)] = true; });

  var jenis = {}, tim = {}, grup = {}, urut = [];
  (src.temuan || []).forEach(function (t) {
    if (timGarduMigrasiC4A_(t.tim)) { dilewati.gardu++; return; }
    if (temuanBatalWo_(t)) { dilewati.batal++; return; }
    if (String(t.c4a_id || '').trim()) { dilewati.sudahTertaut++; return; }
    var jid = String(t.jenis_temuan_id), p = src.peta[jid];
    var dipetakan = !!(p && p.kode && p.kategori && p.temuan);
    var j = jenis[jid] || (jenis[jid] = { id: jid, nama: String(t.jenis_temuan || ''), jumlah: 0, dipetakan: dipetakan });
    j.jumlah++;
    var tn = String(t.tim || '').trim() || '(kosong)';
    tim[tn] = (tim[tn] || 0) + 1;
    if (!pilih) return;
    var nm = hcNorm_(t.jenis_temuan), terpilih = pilih[jid] ? jid : pilih[nm] ? nm : '';
    if (kecuali[jid] || kecuali[nm]) { dilewati.dikecualikan++; return; }
    if (!terpilih) { dilewati.jenisTidakDipilih++; return; }
    kena[terpilih] = true;
    if (!dipetakan) { dilewati.belumDipetakan++; return; }
    var tid = String(t.temuan_id), uid0 = String(t.uniqueid || '').trim().toLowerCase();
    // sudah ada di sheet Temuan file wilayah: tidak disalin lagi (uniqueid sama = temuan sama)
    if (uid0 && src.idDiWilayah && src.idDiWilayah[uid0]) { dilewati.sudahDiWilayah++; return; }
    var uid = uid0 || uidBaru[tid] || (uidBaru[tid] = hexBaru());
    if (!uid0) perluUid.push({ temuanId: tid, uniqueid: uid });   // tahap 1
    var tanggal = tglInsJar_(t), k = kunciGrupMigrasiC4A_(tanggal, t.penyulang, t.section);
    if (!(k in tiang)) { dilewati.tanpaRealisasi++; return; }
    var g = grup[k];
    if (!g) {
      var ada = lapAda[k];
      g = grup[k] = { kunci: k, tanggal: tanggal, penyulang: String(t.penyulang), section: String(t.section), sectionId: String(t.section_id || ''),
        ulp: String(t.ulp || src.ulp || ''), userId: String(t.dibuat_oleh || ''), tiang: tiang[k], km: Math.round(tiang[k] * LAP_KMS_PER_TIANG_ * 100) / 100,
        c4aId: ada ? String(ada.c4a_id) : hexBaru(), laporanAda: !!ada, ubahJarak: !!ada && Number(ada.jarak_km) !== Math.round(tiang[k] * LAP_KMS_PER_TIANG_ * 100) / 100, temuan: [] };
      urut.push(g);
    }
    g.temuan.push({ temuanId: tid, uniqueid: uid, baru: !uid0 });
    (jenisMigrasi[jid] || (jenisMigrasi[jid] = { id: jid, nama: String(t.jenis_temuan || ''), jumlah: 0 })).jumlah++;
    timMigrasi[tn] = (timMigrasi[tn] || 0) + 1;
  });
  var daftarJenis = Object.keys(jenis).map(function (k) { return jenis[k]; }).sort(function (a, b) { return b.jumlah - a.jumlah; });
  // semua realisasi masuk, dengan atau tanpa temuan (Master Guswan 27 Nov 2026); kelompok yang sudah punya laporan dengan km sama dilewati
  if (src.semuaRealisasi) {
    Object.keys(realRow).forEach(function (k) {
      var rr = realRow[k].r, g = grup[k];
      if (g) return;
      if (timGarduMigrasiC4A_(rr.tim) || !String(rr.penyulang || '').trim() || !String(rr.section || '').trim()) { dilewati.realisasiTidakLengkap++; return; }
      var km = Math.round(tiang[k] * LAP_KMS_PER_TIANG_ * 100) / 100, ada = lapAda[k];
      if (ada && Number(ada.jarak_km) === km) return;
      urut.push(grup[k] = { kunci: k, tanggal: realRow[k].tanggal, penyulang: String(rr.penyulang), section: String(rr.section), sectionId: '',
        ulp: String(rr.ulp || src.ulp || ''), userId: String(rr.dibuat_oleh || ''), tiang: tiang[k], km: km,
        c4aId: ada ? String(ada.c4a_id) : hexBaru(), laporanAda: !!ada, ubahJarak: !!ada, temuan: [] });
    });
  }
  var takCocok = pilih ? src.jenisIds.filter(function (x) { return !kena[String(x).trim()] && !kena[hcNorm_(x)]; }) : [];
  var urutJumlah = function (m) { return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.jumlah - a.jumlah; }); };
  return { jenis: daftarJenis, tim: tim, grup: urut, dilewati: dilewati, jenisTakCocok: takCocok, jenisMigrasi: urutJumlah(jenisMigrasi), timMigrasi: timMigrasi, perluUniqueid: perluUid };
}

/** Baris c4a_laporan sintetis satu kelompok (urutan kode dari baris yang sudah ada + yang baru ditambah). */
function barisLaporanMigrasiC4A_(g, tl, sekarang) {
  var awalan = 'C4A-' + cfg_().KODE_ULP + yymmddInsJar_(g.tanggal);
  var b = {
    nomor: tl.rows.length + 1, kode_c4a: awalan + pad3_(urutKodeInsJar_(tl.rows, 'kode_c4a', awalan)), tanggal: g.tanggal, hari: hariTanggalHartek_(g.tanggal),
    ulp: g.ulp, penyulang: g.penyulang, section: g.section,
    koordinat_awal: '', lat_awal: '', lng_awal: '', waktu_awal: '', sumber_awal: '',
    koordinat_akhir: '', lat_akhir: '', lng_akhir: '', waktu_akhir: '', sumber_akhir: '',
    jarak_km: g.km, metode_jarak: MIGRASI_C4A_METODE_, status_jarak: 'SELESAI', status: 'SELESAI', ditutup_otomatis: false, jumlah_temuan: g.temuan.length,
    c4a_id: g.c4aId, section_id: g.sectionId, user_id: g.userId, waktu_perangkat: ''
  };
  b.dibuat_oleh = MIGRASI_C4A_PENANDA_; b.diubah_oleh = MIGRASI_C4A_PENANDA_;
  b.timestamp = sekarang; b.timestamp_update = sekarang; b.revision = 1;
  return b;
}

/** Tautkan satu temuan ke laporan: Hostinger lewat tautan_c4a (idempoten), Sheet langsung. */
function tautkanTemuanMigrasiC4A_(konf, tt, temuanId, c4aId, uniqueid) {
  if (konf) { kirimInternalInspeksi_(konf, { aksi: 'tautan_c4a', temuanId: temuanId, c4aId: c4aId, uniqueid: uniqueid }); return; }
  ubahBaris_(tt, 'temuan_id', temuanId, { c4a_id: c4aId, uniqueid: uniqueid, diubah_oleh: MIGRASI_C4A_PENANDA_ });
}

/** Tahap 1: tulis uniqueid saja (c4a_id tetap kosong): Hostinger lewat isi_uniqueid (idempoten), Sheet langsung. */
function isiUniqueidMigrasiC4A_(konf, tt, temuanId, uniqueid) {
  if (konf) { kirimInternalInspeksi_(konf, { aksi: 'isi_uniqueid', temuanId: temuanId, uniqueid: uniqueid }); return; }
  ubahBaris_(tt, 'temuan_id', temuanId, { uniqueid: uniqueid, diubah_oleh: MIGRASI_C4A_PENANDA_ });
}

/** Baca semua sumber satu kali (tanpa lock). */
function bacaSumberMigrasiC4A_() {
  var hdr = {};
  barisInspeksi_(INSJAR_SHEET_.HEADER).forEach(function (h) { if (String(h.status || 'AKTIF').trim() === 'AKTIF') hdr[String(h.header_id)] = true; });
  var jenisProp = String(PropertiesService.getScriptProperties().getProperty('MIGRASI_C4A_JENIS') || '').trim();
  var kecualiProp = String(PropertiesService.getScriptProperties().getProperty('MIGRASI_C4A_KECUALI') || '').trim();
  return {
    temuan: barisInspeksi_(INSJAR_SHEET_.TEMUAN),
    realisasi: barisInspeksi_(INSJAR_SHEET_.REALISASI).filter(function (r) { return String(r.header_id) in hdr; }),
    kecuali: kecualiProp ? kecualiProp.split(',').map(function (x) { return x.trim(); }).filter(Boolean) : MIGRASI_C4A_KECUALI_BAWAAN_.slice(),
    laporan: tabelLaporanC4A_().rows, peta: petaUiwJenis_(), ulp: cfg_().ULP_NAMA, semuaRealisasi: true,
    jenisIds: jenisProp ? jenisProp.split(',').map(function (x) { return x.trim(); }).filter(Boolean) : MIGRASI_C4A_JENIS_BAWAAN_.slice()
  };
}

/**
 * Jalankan migrasi. opsi.terapkan !== true = dry-run (tidak menulis apa pun, hasilnya mencakup kedua tahap). opsi.tahap 'uniqueid' = tahap 1,
 * selain itu tahap 2. Penulisan per kelompok / per 25 temuan (lock singkat), berhenti sebelum batas waktu; jalankan lagi sampai sisa = 0.
 */
function migrasiC4A_(opsi) {
  var mulai = Date.now(), terapkan = !!(opsi && opsi.terapkan), tahap1 = !!(opsi && opsi.tahap === 'uniqueid');
  var src = bacaSumberMigrasiC4A_();
  // tahap 2 (dan dry-run): uniqueid yang sudah ada di sheet Temuan file wilayah tidak disalin. Tidak bisa dibaca = berhenti (jangan menebak).
  if (!tahap1 && cfg_().UIW_FILE_ID) src.idDiWilayah = bacaIdTemuanUiw_();
  var rencana = rencanaMigrasiC4A_(src);
  var hasil = { terapkan: terapkan, tahap: tahap1 ? 'uniqueid' : 'kirim', jenis: rencana.jenis, tim: rencana.tim, dilewati: rencana.dilewati, jenisTakCocok: rencana.jenisTakCocok,
    jenisMigrasi: rencana.jenisMigrasi, timMigrasi: rencana.timMigrasi, perluUniqueid: rencana.perluUniqueid.length, uniqueidDitulis: 0,
    cekWilayah: !!src.idDiWilayah, kelompok: rencana.grup.length,
    kelompokTanpaTemuan: rencana.grup.filter(function (g) { return !g.temuan.length; }).length, kelompokUbahKm: rencana.grup.filter(function (g) { return g.ubahJarak; }).length,
    temuan: rencana.grup.reduce(function (n, g) { return n + g.temuan.length; }, 0), km: 0, uniqueidBaru: 0, selesaiKelompok: 0, sisa: 0 };
  rencana.grup.forEach(function (g) { hasil.km += g.laporanAda ? 0 : g.km; hasil.uniqueidBaru += g.temuan.filter(function (x) { return x.baru; }).length; });
  hasil.km = Math.round(hasil.km * 100) / 100;
  if (!terapkan) return hasil;
  var konf = inspeksiBacaKonf_();
  if (tahap1) {
    for (var i = 0; i < rencana.perluUniqueid.length; i += 25) {
      if (Date.now() - mulai > MIGRASI_C4A_MS_) { hasil.sisa = rencana.perluUniqueid.length - i; break; }
      var paket = rencana.perluUniqueid.slice(i, i + 25);
      denganLock_(function () {
        var tt = konf ? null : tabelInsJar_(INSJAR_SHEET_.TEMUAN);
        paket.forEach(function (x) { isiUniqueidMigrasiC4A_(konf, tt, x.temuanId, x.uniqueid); });
      }, 30000);
      hasil.uniqueidDitulis += paket.length;
    }
    return hasil;
  }
  rencana.grup.forEach(function (g) {
    if (Date.now() - mulai > MIGRASI_C4A_MS_) { hasil.sisa++; return; }
    denganLock_(function () {
      var tl = tabelLaporanC4A_();
      var ada = tl.rows.filter(function (r) { return String(r.c4a_id) === g.c4aId; })[0];
      if (!ada) {
        var b = barisLaporanMigrasiC4A_(g, tl, sekarangIso_());
        tambahBaris_(tl, b);
        tl.rows.push(b);
      } else if (g.ubahJarak || g.temuan.length) {
        // laporan sudah ada: km mengikuti realisasi terbaru, jumlah temuan bertambah sebanyak yang baru ditautkan (yang sudah tertaut tidak ada di g.temuan)
        ubahBaris_(tl, 'c4a_id', g.c4aId, { jarak_km: g.km, jumlah_temuan: (Number(ada.jumlah_temuan) || 0) + g.temuan.length, diubah_oleh: MIGRASI_C4A_PENANDA_ });
      }
      var tt = konf ? null : tabelInsJar_(INSJAR_SHEET_.TEMUAN);
      g.temuan.forEach(function (x) { tautkanTemuanMigrasiC4A_(konf, tt, x.temuanId, g.c4aId, x.uniqueid); });
    }, 30000);
    hasil.selesaiKelompok++;
  });
  if (hasil.selesaiKelompok) jadwalkanSinkronUiw_();
  return hasil;
}

function logMigrasiC4A_(h) {
  console.log('=== Migrasi C4A wilayah, ' + (h.terapkan ? 'TERAPKAN tahap ' + (h.tahap === 'uniqueid' ? '1 (uniqueid)' : '2 (kirim ke wilayah)') : 'DRY-RUN, tidak ada yang ditulis') + ' ===');
  console.log('Jenis temuan yang dimigrasikan (id | nama | jumlah temuan):');
  h.jenisMigrasi.forEach(function (j) { console.log('  ' + j.id + ' | ' + j.nama + ' | ' + j.jumlah); });
  console.log('Tim (kolom H) yang dimigrasikan: ' + JSON.stringify(h.timMigrasi));
  console.log('Dilewati: ' + JSON.stringify(h.dilewati));
  if (h.jenisTakCocok.length) console.log('PERIKSA: pilihan jenis tanpa temuan belum bertaut (salah nama / sudah bertaut / tidak ada): ' + JSON.stringify(h.jenisTakCocok));
  console.log('Tahap 1: temuan yang perlu uniqueid: ' + h.perluUniqueid + (h.terapkan && h.tahap === 'uniqueid' ? ', ditulis: ' + h.uniqueidDitulis + ', sisa: ' + h.sisa : ''));
  console.log('Tahap 2: ' + (h.cekWilayah ? 'file wilayah sudah dicek (temuan yang sudah ada di sana dilewati)' : 'file wilayah TIDAK dicek (UIW_FILE_ID kosong)') +
    ', kelompok laporan: ' + h.kelompok + ' (tanpa temuan: ' + h.kelompokTanpaTemuan + ', km diperbarui: ' + h.kelompokUbahKm + '), temuan: ' + h.temuan + ', km realisasi laporan baru: ' + h.km);
  if (h.terapkan && h.tahap !== 'uniqueid') console.log('Kelompok selesai: ' + h.selesaiKelompok + ', sisa: ' + h.sisa);
  if (h.sisa) console.log('Belum selesai: jalankan lagi.');
  if (!h.terapkan && !h.jenisMigrasi.length) console.log('Tidak ada temuan yang cocok: periksa daftar jenis (MIGRASI_C4A_JENIS) dan pemetaan UIW di db_Jenis_Temuan.');
}

function jalankanMigrasiC4A_(opsi) {
  var h = migrasiC4A_(opsi);
  logMigrasiC4A_(h);
  return h;
}

/** Admin: lihat rencana kedua tahap (hanya baca; membaca file wilayah lewat salinan sementara). Hasil di log eksekusi. */
function ADMIN_migrasiC4ADryRun() { pastikanPemilik_(); return jalankanMigrasiC4A_({ terapkan: false }); }

/** Admin, TAHAP 1: tulis uniqueid saja di db_temuan_inspeksi. Belum ada yang dikirim ke wilayah. Ulangi sampai sisa = 0. */
function ADMIN_migrasiC4AUniqueid() { pastikanPemilik_(); return jalankanMigrasiC4A_({ terapkan: true, tahap: 'uniqueid' }); }

/** Admin, TAHAP 2: salin temuan yang belum ada di wilayah + hasil realisasi (KMS). Jalankan dry-run dulu. Ulangi sampai sisa = 0. */
function ADMIN_migrasiC4AKirim() { pastikanPemilik_(); return jalankanMigrasiC4A_({ terapkan: true, tahap: 'kirim' }); }

/* ===== Banding migrasi (permintaan Master Guswan 29 Nov 2026) ===== */

var BANDING_C4A_CONTOH_ = 15;
/** Urutan tetap supaya log selalu sama; arti tiap kategori ada di bandingMigrasiC4A_. */
var BANDING_C4A_KATEGORI_ = ['terkirim', 'bedaInduk', 'belumTerkirim', 'hilangDiWilayah', 'sudahDiWilayahTanpaTautan', 'tertaut', 'belumTertaut', 'belumUniqueid'];

/** Kunci pembanding: awalan kutip teks dari file UIW dibuang, huruf kecil (sama dengan bacaWilayahUiw_). */
function bandingKunciC4A_(v) { return String(v === null || v === undefined ? '' : v).trim().replace(/^'+|'+$/g, '').trim().toLowerCase(); }

/**
 * Murni (tanpa tulis, tanpa baca Drive). Membandingkan sasaran migrasi dengan isi file wilayah.
 * src: { temuan, realisasi (header AKTIF saja), laporan, peta, jenisIds (array | null), kecuali, antrean (opsional), wilayah ({temuan, inspeksi, kms} | null) }.
 * Kategori temuan (saling eksklusif, urut prioritas):
 *  belumUniqueid               uniqueid kosong: tahap 1 belum jalan.
 *  belumTertaut                c4a_id kosong dan uniqueid belum ada di wilayah: tahap 2 belum jalan.
 *  sudahDiWilayahTanpaTautan   uniqueid sudah ada di file wilayah tapi baris lokal tidak bertaut (migrasi sengaja tidak menautkan).
 *  belumTerkirim               sudah bertaut, uniqueid belum muncul di file, antrean belum TERKIRIM (ANTRE / MENUNGGU / GAGAL / PERLU_DATA).
 *  hilangDiWilayah             antrean mencatat TERKIRIM tetapi uniqueid tidak ada lagi di file (dihapus manual di wilayah?).
 *  bedaInduk                   uniqueid ada di file tetapi Inspeksi ID-nya beda dengan c4a_id lokal.
 *  terkirim                    uniqueid ada di file dan induknya cocok.
 *  tertaut                     c4a_id ada; wilayah tidak dibaca (mode lokal), jadi belum bisa dipastikan.
 * Kelompok = tanggal + penyulang + section dari realisasi AKTIF (kriteria sama dengan rencanaMigrasiC4A_).
 */
function bandingMigrasiC4A_(src) {
  var wil = src.wilayah || null, kunci = bandingKunciC4A_, orang = src.orang || {};
  var terkirimAntre = {}, antBy = {};
  (src.antrean || []).forEach(function (a) {
    var kunciAnt = String(a.jenis) + '|' + kunci(a.kunci);
    antBy[kunciAnt] = a;
    if (String(a.jenis) === 'TEMUAN' && String(a.status) === 'TERKIRIM') terkirimAntre[kunci(a.kunci)] = true;
  });
  var temuan = {}, contoh = {};
  BANDING_C4A_KATEGORI_.forEach(function (k) { temuan[k] = 0; contoh[k] = []; });
  var dilewati = { gardu: 0, batal: 0, dikecualikan: 0, jenisTidakDipilih: 0, belumDipetakan: 0 };
  var pilih = {}, kecuali = {}, sasaran = 0;
  var daftarPilih = src.jenisIds || null;
  if (daftarPilih) daftarPilih.forEach(function (x) { pilih[String(x).trim()] = true; pilih[hcNorm_(x)] = true; });
  (src.kecuali || []).forEach(function (x) { kecuali[String(x).trim()] = true; kecuali[hcNorm_(x)] = true; });
  (src.temuan || []).forEach(function (t) {
    if (timGarduMigrasiC4A_(t.tim)) { dilewati.gardu++; return; }
    if (temuanBatalWo_(t)) { dilewati.batal++; return; }
    var jid = String(t.jenis_temuan_id), nm = hcNorm_(t.jenis_temuan), p = (src.peta || {})[jid];
    if (kecuali[jid] || kecuali[nm]) { dilewati.dikecualikan++; return; }
    if (daftarPilih && !pilih[jid] && !pilih[nm]) { dilewati.jenisTidakDipilih++; return; }
    if (!(p && p.kode && p.kategori && p.temuan)) { dilewati.belumDipetakan++; return; }
    sasaran++;
    var uid = kunci(t.uniqueid), cid = kunci(t.c4a_id), kat;
    if (!uid) kat = 'belumUniqueid';
    else if (!cid) kat = wil && wil.temuan[uid] ? 'sudahDiWilayahTanpaTautan' : 'belumTertaut';
    else if (!wil) kat = 'tertaut';
    else if (wil.temuan[uid] === undefined) kat = terkirimAntre[uid] ? 'hilangDiWilayah' : 'belumTerkirim';
    else if (wil.temuan[uid] !== cid) kat = 'bedaInduk';
    else kat = 'terkirim';
    temuan[kat]++;
    if (contoh[kat].length < BANDING_C4A_CONTOH_) contoh[kat].push({ temuanId: String(t.temuan_id), kode: String(t.kode_temuan || ''),
      jenis: String(t.jenis_temuan || ''), tanggal: tglInsJar_(t), penyulang: String(t.penyulang || ''), section: String(t.section || ''),
      uniqueid: uid, c4aId: cid, indukWilayah: wil ? String(wil.temuan[uid] || '') : '' });
  });
  // kelompok realisasi (dengan atau tanpa temuan), kriteria sama dengan rencanaMigrasiC4A_
  var tiang = {}, urut = [];
  (src.realisasi || []).forEach(function (r) {
    if (timGarduMigrasiC4A_(r.tim) || !String(r.penyulang || '').trim() || !String(r.section || '').trim()) return;
    var k = kunciGrupMigrasiC4A_(tglInsJar_(r), r.penyulang, r.section);
    if (!(k in tiang)) urut.push(k);
    tiang[k] = (tiang[k] || 0) + (Number(r.total_tiang) || 0);
  });
  var lapMig = {};
  (src.laporan || []).forEach(function (r) {
    if (String(r.dibuat_oleh) === MIGRASI_C4A_PENANDA_) lapMig[kunciGrupMigrasiC4A_(tglTeksC4A_(r.tanggal), r.penyulang, r.section)] = r;
  });
  var bulat = function (n) { return Math.round(n * 100) / 100; };
  var kel = { total: 0, laporanAda: 0, laporanTidakAda: 0, kmsSama: 0, kmsBeda: 0, kmsTidakAda: 0, inspeksiTidakAda: 0, inspeksiTanpaAntrean: 0, kmLokal: 0, kmWilayah: 0 };
  /** Alasan antrean INSPEKSI untuk kelompok yang baris Inspeksinya belum ada: {"PERLU_DATA · kolom Petugas kosong": n}. */
  var antreanInspeksi = {};
  /** user_id laporan yang belum punya nama di db_Users: {user_id: {username, tim, tim_id, kelompok, contoh}} (dipetakan dulu, diisi kemudian). */
  var petugasKosong = {};
  var contohKelompok = [];
  var catatKel = function (o) { if (contohKelompok.length < BANDING_C4A_CONTOH_) contohKelompok.push(o); };
  urut.forEach(function (k) {
    kel.total++;
    var km = bulat(tiang[k] * LAP_KMS_PER_TIANG_), lap = lapMig[k];
    kel.kmLokal += km;
    if (!lap) { kel.laporanTidakAda++; catatKel({ kunci: k, catatan: 'laporan migrasi belum ada' }); return; }
    kel.laporanAda++;
    var id = kunci(lap.c4a_id), catatan = [];
    if (wil) {
      if (!(id in wil.kms)) { kel.kmsTidakAda++; catatan.push('KMS belum ada'); }
      else if (Math.abs(Number(wil.kms[id]) - km) > 0.009) { kel.kmsBeda++; catatan.push('KMS ' + Number(wil.kms[id]) + ' != ' + km); }
      else kel.kmsSama++;
      if (wil.kms[id] !== undefined && isFinite(Number(wil.kms[id]))) kel.kmWilayah += Number(wil.kms[id]);
      if (!wil.inspeksi[id]) {
        kel.inspeksiTidakAda++;
        // kenapa baris Inspeksi tidak ada: status antrean INSPEKSI + kolom bantu (ALASAN) antrean
        var ant = antBy['INSPEKSI|' + id], alasan;
        if (!ant) { kel.inspeksiTanpaAntrean++; alasan = 'belum masuk antrean'; }
        else alasan = String(ant.status || '') + (String(ant.bantu || '').trim() ? ' · ' + String(ant.bantu).trim() : '');
        antreanInspeksi[alasan] = (antreanInspeksi[alasan] || 0) + 1;
        catatan.push('Inspeksi belum ada: antrean ' + alasan);
        // pemetaan user_id laporan yang belum punya nama di db_Users (permintaan Master Guswan 29 Nov 2026: dipetakan dulu, diisi kemudian)
        var uidLap = kunci(lap.user_id), o = orang[uidLap] || {};
        if (!String(o.nama || '').trim()) {
          var p = petugasKosong[uidLap];
          if (!p) p = petugasKosong[uidLap] = { user_id: String(lap.user_id || ''), username: String(o.username || ''), tim: String(o.tim || ''),
            tim_id: String(o.tim_id || ''), kelompok: 0, contoh: [] };
          p.kelompok++;
          if (p.contoh.length < BANDING_C4A_CONTOH_) p.contoh.push(k);
        }
      }
    }
    if (catatan.length) catatKel({ kunci: k, c4aId: id, catatan: catatan.join('; ') });
  });
  kel.kmLokal = bulat(kel.kmLokal); kel.kmWilayah = bulat(kel.kmWilayah);
  var daftarPetugas = Object.keys(petugasKosong).map(function (k) { return petugasKosong[k]; })
    .sort(function (a, b) { return b.kelompok - a.kelompok; });
  return { wilayahDicek: !!wil, sasaran: sasaran, temuan: temuan, contoh: contoh, dilewati: dilewati, kelompok: kel, antreanInspeksi: antreanInspeksi,
    petugasKosong: daftarPetugas, contohKelompok: contohKelompok };
}

/** Peta user_id -> {nama, username, tim_id, tim} dari db_Users + db_Tim (dipakai memetakan Petugas yang kosong). */
function petaOrangC4A_() {
  var tim = {}, orang = {};
  try {
    tabel_('MASTER_SHEET_ID', 'db_Tim').rows.forEach(function (t) { tim[String(t.tim_id)] = String(t.nama || '').trim(); });
  } catch (e) { tim = {}; }   // db_Tim tidak ada: Petugas tetap ikut nama user
  tabel_('MASTER_SHEET_ID', 'db_Users').rows.forEach(function (u) {
    var id = String(u.user_id || '').trim().toLowerCase();
    orang[id] = { nama: String(u.nama || '').trim(), username: String(u.username || '').trim(), tim_id: String(u.tim_id || '').trim() };
    orang[id].tim = tim[orang[id].tim_id] || '';
  });
  return orang;
}

/** Baca sumber satu kali + file wilayah (salinan sementara) bila dipakai; sisanya murni. opsi.wilayah false = mode lokal. */
function bandingkanMigrasiC4A_(opsi) {
  var src = bacaSumberMigrasiC4A_();
  src.antrean = tabelInsJar_('uiw_antrean').rows;
  src.orang = petaOrangC4A_();
  var ada = !!cfg_().UIW_FILE_ID, cek = opsi && opsi.wilayah !== undefined ? !!opsi.wilayah : ada;
  if (cek && !ada) throw new SisiError_('CONFIG_TIDAK_LENGKAP', 'UIW_FILE_ID');
  if (cek) src.wilayah = bacaWilayahUiw_();
  var h = bandingMigrasiC4A_(src);
  h.fileDibaca = cek;
  return h;
}

function logBandingMigrasiC4A_(h) {
  console.log('=== Banding migrasi C4A, ' + (h.fileDibaca ? 'dibandingkan dengan file wilayah (hanya baca)' : 'LOKAL saja, file wilayah tidak dibaca') + ' ===');
  console.log('Sasaran temuan: ' + h.sasaran + ' | ' + BANDING_C4A_KATEGORI_.map(function (k) { return k + ': ' + h.temuan[k]; }).join(' | '));
  BANDING_C4A_KATEGORI_.forEach(function (k) {
    if (!h.temuan[k]) return;
    console.log('  ' + k + ' (' + h.temuan[k] + ')' + (h.temuan[k] > h.contoh[k].length ? ', contoh ' + h.contoh[k].length : '') + ':');
    h.contoh[k].forEach(function (c) {
      console.log('    ' + c.temuanId + ' | ' + c.kode + ' | ' + c.jenis + ' | ' + c.tanggal + ' | ' + c.penyulang + ' / ' + c.section +
        ' | uniqueid ' + (c.uniqueid || '-') + ' | c4a_id ' + (c.c4aId || '-') + (c.indukWilayah ? ' | induk wilayah ' + c.indukWilayah : ''));
    });
  });
  if (h.fileDibaca) {
    console.log('Kelompok realisasi: ' + h.kelompok.total + ' (laporan migrasi ada: ' + h.kelompok.laporanAda + ', belum: ' + h.kelompok.laporanTidakAda +
      ') | KMS sama: ' + h.kelompok.kmsSama + ', beda: ' + h.kelompok.kmsBeda + ', belum ada: ' + h.kelompok.kmsTidakAda +
      ' | Inspeksi belum ada: ' + h.kelompok.inspeksiTidakAda);
    console.log('Km lokal (tiang x ' + LAP_KMS_PER_TIANG_ + '): ' + h.kelompok.kmLokal + ' | km di file wilayah: ' + h.kelompok.kmWilayah);
    var alasan = Object.keys(h.antreanInspeksi || {});
    if (alasan.length) {
      console.log('Alasan baris Inspeksi belum ada (antrean INSPEKSI):');
      alasan.sort(function (a, b) { return h.antreanInspeksi[b] - h.antreanInspeksi[a]; }).forEach(function (a) {
        console.log('  ' + a + ': ' + h.antreanInspeksi[a]);
      });
      if (h.kelompok.inspeksiTanpaAntrean) console.log('  (termasuk ' + h.kelompok.inspeksiTanpaAntrean + ' kelompok yang belum punya baris antrean INSPEKSI)');
    }
    if (h.petugasKosong && h.petugasKosong.length) {
      var jml = h.petugasKosong.reduce(function (n, p) { return n + p.kelompok; }, 0);
      console.log('Pemetaan Petugas kosong (user_id laporan belum punya nama di db_Users): ' + h.petugasKosong.length + ' user_id, ' + jml + ' kelompok');
      h.petugasKosong.forEach(function (p) {
        console.log('  ' + (p.user_id || '(user_id kosong)') + ' | username: ' + (p.username || '-') + ' | tim: ' + (p.tim || '-') +
          ' (' + (p.tim_id || '-') + ') | kelompok: ' + p.kelompok + ' | contoh: ' + p.contoh.slice(0, 5).join(' , '));
      });
    }
  } else {
    console.log('Kelompok realisasi: ' + h.kelompok.total + ' (laporan migrasi ada: ' + h.kelompok.laporanAda + ', belum: ' + h.kelompok.laporanTidakAda + '), km lokal: ' + h.kelompok.kmLokal);
  }
  if (h.contohKelompok.length) {
    console.log('Kelompok yang perlu diperiksa:');
    h.contohKelompok.forEach(function (c) { console.log('  ' + c.kunci + ' | ' + (c.c4aId || '-') + ' | ' + c.catatan); });
  } else if (h.fileDibaca) console.log('Semua kelompok cocok (laporan, KMS, Inspeksi).');
  console.log('Dilewati (bukan sasaran migrasi): ' + JSON.stringify(h.dilewati));
}

function jalankanBandingMigrasiC4A_(opsi) {
  var h = bandingkanMigrasiC4A_(opsi);
  logBandingMigrasiC4A_(h);
  return h;
}

/** Admin: bandingkan sasaran migrasi C4A dengan file wilayah. Hanya baca; hasil di log eksekusi. */
function ADMIN_bandingkanMigrasiC4A(opsi) { pastikanPemilik_(); return jalankanBandingMigrasiC4A_(opsi); }
