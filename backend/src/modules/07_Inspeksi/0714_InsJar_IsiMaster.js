/**
 * Isi awal master Inspeksi Tiang (Papan Periksa + Tier 2), 3 Des 2026. Sumber: docs/superpowers/specs (realisasi tiang, bagian master)
 * dan kelompok-jenis-temuan.tsv. Dijalankan Master dari editor SETELAH ADMIN_siapkanSheetInsJar (tab dan kolom sudah ada), sebelum / sesudah
 * ADMIN_lengkapiMaster (urutan bebas; fungsi ini mengisi id sendiri). Aman diulang: baris yang sudah ada tidak ditimpa, hanya sel KOSONG diisi.
 *
 * 3 Des 2026 (Master): sekaligus MERAPIKAN daftar jenis temuan Jaringan: jenis Jaringan yang tidak ada di daftar baru (termasuk semua jenis per fasa)
 * hanya DINONAKTIFKAN (aktif = FALSE), tidak dihapus: temuan lama tetap terbaca dan db_temuan_inspeksi tidak diubah. Gardu / objek campuran / objek kosong tidak disentuh.
 * Tanpa argumen = hanya lapor; ADMIN_isiMasterInspeksiTiang(true) = tulis sungguhan.
 *
 * Isinya: db_Checklist_Tiang (22 item), db_Batas_Suhu (5 komponen), db_Jenis_Sambungan (7 jenis), dan kolom baru db_Jenis_Temuan
 * (kelompok_checklist, item_checklist, tier, pakai_jumlah; jenis yang belum ada ditambahkan, jenis per fasa lama dinonaktifkan).
 * Kolom item_id / item_checklist / tier ditulis sebagai TEKS (format @) supaya "01" tidak menjadi 1.
 */

// [item_id, kelompok, sub_kelompok, label, fasa, fasa_nama, perlu_peralatan, tier, dipakai_bersama, pakai]
var ISI_CHECKLIST_TIANG_ = [
  ['01', 'Isolator', '', 'Isolator Fasa R', 'R', 'Jalan', '', '1', 'TIDAK'],
  ['02', 'Isolator', '', 'Isolator Fasa S', 'S', 'Tengah', '', '1', 'TIDAK'],
  ['03', 'Isolator', '', 'Isolator Fasa T', 'T', 'Hutan', '', '1', 'TIDAK'],
  ['04', 'Andongan', '', 'Andongan Fasa R', 'R', 'Jalan', '', '1', 'TIDAK'],
  ['05', 'Andongan', '', 'Andongan Fasa S', 'S', 'Tengah', '', '1', 'TIDAK'],
  ['06', 'Andongan', '', 'Andongan Fasa T', 'T', 'Hutan', '', '1', 'TIDAK'],
  ['11', 'Konduktor', '', 'Konduktor Fasa R', 'R', 'Jalan', '', '1', 'TIDAK'],
  ['12', 'Konduktor', '', 'Konduktor Fasa S', 'S', 'Tengah', '', '1', 'TIDAK'],
  ['13', 'Konduktor', '', 'Konduktor Fasa T', 'T', 'Hutan', '', '1', 'TIDAK'],
  ['07', 'ROW', '', 'ROW Antar Gawang', '', '', '', '1', 'YA'],
  ['08', 'Akar Merambat', '', 'ROW Akar Merambat', '', '', '', '1', 'YA'],
  ['09', 'Perlengkapan', '', 'Travers', '', '', '', '1', 'TIDAK'],
  ['10', 'Perlengkapan', '', 'Top Ties', '', '', '', '1', 'TIDAK'],
  ['14', 'Perlengkapan', 'Arrester / Sejenisnya', 'Arrester Fasa R', 'R', 'Jalan', 'Arrester', '1', 'TIDAK'],
  ['19', 'Perlengkapan', 'Arrester / Sejenisnya', 'Arrester Fasa S', 'S', 'Tengah', 'Arrester', '1', 'TIDAK'],
  ['20', 'Perlengkapan', 'Arrester / Sejenisnya', 'Arrester Fasa T', 'T', 'Hutan', 'Arrester', '1', 'TIDAK'],
  ['16', 'Tiang', '', 'Kondisi Tiang', '', '', '', '1', 'YA'],
  ['17', 'Tiang', '', 'Skur / Guy Wire', '', '', '', '1', 'YA'],
  ['18', 'Lain-lain', '', 'Benda Asing & Sarang', '', '', '', '1', 'TIDAK'],
  ['15', 'Switching', '', 'Switching (LBS) Fasa R', 'R', 'Jalan', 'Switching', '2', 'TIDAK'],
  ['21', 'Switching', '', 'Switching (LBS) Fasa S', 'S', 'Tengah', 'Switching', '2', 'TIDAK'],
  ['22', 'Switching', '', 'Switching (LBS) Fasa T', 'T', 'Hutan', 'Switching', '2', 'TIDAK']
];

// [komponen, nama_komponen, perlu_peralatan, dt_waspada_c, dt_kritis_c, nama jenis temuan]
var ISI_BATAS_SUHU_ = [
  ['ISOLATOR', 'Isolator', '', 10, 25, 'Suhu Isolator Tinggi'],
  ['ARRESTER', 'Arrester', 'Arrester', 10, 25, 'Suhu Arrester Tinggi'],
  ['SWITCHING', 'Kontak LBS / Switching', 'Switching', 10, 25, 'Suhu Switching Tinggi'],
  ['SAMBUNGAN', 'Sambungan di tiang', '', 10, 25, 'Suhu Sambungan Tinggi'],
  ['JOINT', 'Joint di gawang', '', 10, 25, 'Joint Panas']
];

// [lokasi, nama]
var ISI_JENIS_SAMBUNGAN_ = [
  ['TIANG', 'Jumper'], ['TIANG', 'Konektor percabangan'], ['TIANG', 'Schoen / terminal'], ['TIANG', 'Klem'],
  ['GAWANG', 'Joint / sleeve'], ['GAWANG', 'Konektor press'], ['GAWANG', 'Lilitan']
];

// [jenis_temuan, satuan, kelompok_checklist, item_checklist (id, koma), tier (1 / 2), pakai_jumlah]
var ISI_JENIS_TEMUAN_TIANG_ = [
  ["Isolator Tarik Flash", "Buah", "Isolator", "", "1", "YA"],
  ["Isolator Tarik Gompel", "Buah", "Isolator", "", "1", "YA"],
  ["Isolator Tarik Iler", "Buah", "Isolator", "", "1", "YA"],
  ["Isolator Tumpu Flash", "Buah", "Isolator", "", "1", "YA"],
  ["Isolator Tumpu Gompel", "Buah", "Isolator", "", "1", "YA"],
  ["Isolator Tumpu Miring", "Buah", "Isolator", "", "1", "YA"],
  ["Sarang Semut di Isolator", "Titik", "Lain-lain", "", "1", "TIDAK"],
  ["Andongan SUTM Kendur", "Titik", "Andongan", "", "1", "TIDAK"],
  ["Kawat Rantas", "Titik", "Konduktor", "", "1", "TIDAK"],
  ["Joint Panas", "Titik", "Konduktor", "", "2", "TIDAK"],
  ["Suhu Sambungan Tinggi", "Titik", "Konduktor", "", "2", "TIDAK"],
  ["SUTM Hampir Lepas", "Titik", "Konduktor", "", "1", "TIDAK"],
  ["Layang - Layang", "Titik", "Lain-lain", "", "1", "TIDAK"],
  ["Sarang Burung di Jaringan", "Titik", "Lain-lain", "", "1", "TIDAK"],
  ["Pangkas", "Gwg", "ROW", "", "1", "TIDAK"],
  ["Rabas", "Gwg", "ROW", "", "1", "TIDAK"],
  ["Rabas / Tebang", "Btg", "ROW", "", "1", "TIDAK"],
  ["Akar Merambat", "Titik", "Akar Merambat", "", "1", "TIDAK"],
  ["Arrester Tidak Ada", "Titik", "Perlengkapan", "14,19,20", "1", "TIDAK"],
  ["Arrester Rusak", "Titik", "Perlengkapan", "14,19,20", "1", "TIDAK"],
  ["Travers Bengkok", "Titik", "Perlengkapan", "09", "1", "TIDAK"],
  ["Travers Miring", "Titik", "Perlengkapan", "09", "1", "TIDAK"],
  ["Top Ties Lepas dari SUTM", "Titik", "Perlengkapan", "10", "1", "TIDAK"],
  ["Suhu Switching Tinggi", "Titik", "Switching", "15,21,22", "2", "TIDAK"],
  ["Tiang Miring", "Titik", "Tiang", "16", "1", "TIDAK"],
  ["Tiang Retak Mayor", "Titik", "Tiang", "16", "1", "TIDAK"],
  ["Tiang Retak Minor", "Titik", "Tiang", "16", "1", "TIDAK"],
  ["Manset Tiang Pecah", "Titik", "Tiang", "16", "1", "TIDAK"],
  ["Tiang GSW Miring", "Titik", "Tiang", "16", "1", "TIDAK"],
  ["Tiang HGW Miring", "Titik", "Tiang", "16", "1", "TIDAK"],
  ["Skur GW Kendur", "Titik", "Tiang", "17", "1", "TIDAK"],
  ["Skur GW Lepas", "Titik", "Tiang", "17", "1", "TIDAK"],
  ["Skur GW Putus", "Titik", "Tiang", "17", "1", "TIDAK"],
  ["Skur HGW Lepas", "Titik", "Tiang", "17", "1", "TIDAK"],
  ["Skur HGW Putus", "Titik", "Tiang", "17", "1", "TIDAK"],
  ["Suhu Isolator Tinggi", "Titik", "Isolator", "", "2", "TIDAK"],
  ["Suhu Arrester Tinggi", "Titik", "Perlengkapan", "14,19,20", "2", "TIDAK"],
  ["Sambungan Belitan", "Titik", "Konduktor", "", "1", "YA"]
];

// nama lain yang dianggap SAMA dengan nama di daftar (master lama belum dirapikan); nama master tidak diubah
var ISI_JENIS_ALIAS_ = { 'Arrester Tidak Ada': ['1 Arrester Tidak Ada'] };

var ISI_KOLOM_TEKS_ = ['item_id', 'item_checklist', 'tier'];

function teksIsi_(v) { return String(v === null || v === undefined ? '' : v).replace(/^'/, '').trim(); }
function isiAktif_(v) { var s = teksIsi_(v).toUpperCase(); return s === 'TRUE' || s === '1' || s === 'YA'; }
function idItemIsi_(v) { var s = teksIsi_(v); return /^\d$/.test(s) ? '0' + s : s; }

/**
 * Perencana murni (tanpa I/O). src = { checklist, batas, sambungan, jenis }, masing-masing { rows: [objek] } dari tabel_().
 * -> { tambah: { tab: [objek] }, ubah: [{ tab, baris, kolom, nilai }], laporan: { ... } }
 * `baru` = pembuat id (uuid_) dan `waktu` disuntik supaya bisa diuji.
 */
function rencanaIsiMasterTiang_(src, baru, waktu) {
  var rc = { tambah: { db_Checklist_Tiang: [], db_Batas_Suhu: [], db_Jenis_Sambungan: [], db_Jenis_Temuan: [] }, ubah: [],
    laporan: { checklist: 0, batas: 0, sambungan: 0, jenisBaru: 0, jenisDiisi: 0, jenisBeda: [], jenisDinonaktifkan: 0, hapusBerUiw: [], jenisTidakAktif: [], daftarNonaktif: [] } };
  var audit = function () { return { dibuat_oleh: 'isi-master', diubah_oleh: 'isi-master', timestamp: waktu, timestamp_update: waktu, revision: 1 }; };
  function gabung(a, b) { Object.keys(b).forEach(function (k) { a[k] = b[k]; }); return a; }

  var sudahItem = {};
  src.checklist.rows.forEach(function (r) { sudahItem[idItemIsi_(r.item_id)] = true; });
  ISI_CHECKLIST_TIANG_.forEach(function (c, i) {
    if (sudahItem[c[0]]) return;
    rc.tambah.db_Checklist_Tiang.push(gabung({ item_id: c[0], kelompok: c[1], sub_kelompok: c[2], label: c[3], fasa: c[4], fasa_nama: c[5], perlu_peralatan: c[6], tier: c[7],
      dipakai_bersama: c[8], urutan: (i + 1) * 10, aktif: 'TRUE', checklist_id: baru() }, audit()));
    rc.laporan.checklist++;
  });

  // jenis temuan lebih dulu: id jenis dipakai db_Batas_Suhu
  var jenisPerNama = {};
  // 7 Des 2026: jenis per fasa lama ("... (Fasa Jalan)") menyimpan kode UIW (C4A). Jenis gabungan baru yang namanya sama tanpa fasa
  // mewarisi kode UIW itu supaya laporan UIW tidak jatuh ke kategori "Lainnya" sesudah jenis lama dinonaktifkan.
  var uiwPerNama = {};
  var namaDasarJenis_ = function (n) { return String(n || '').replace(/\s*\(Fasa\s+[RST]\)\s*$/i, '').trim(); };
  src.jenis.rows.forEach(function (r) {
    var objek = String(r.objek_inspeksi || '').toLowerCase();
    if (objek && objek.indexOf('jaringan') === -1) return;
    var n = teksIsi_(r.jenis_temuan);
    if (!n) return;
    var u = { uiw_kode: teksIsi_(r.uiw_kode), uiw_kategori: teksIsi_(r.uiw_kategori), uiw_temuan: teksIsi_(r.uiw_temuan) };
    if (!u.uiw_kode) return;
    var dasar = namaDasarJenis_(n);
    if (!uiwPerNama[dasar]) uiwPerNama[dasar] = u;
  });
  var uiwJenis_ = function (nama) {
    var u = uiwPerNama[namaDasarJenis_(nama)];
    if (u) return u;
    var a = ISI_JENIS_ALIAS_[nama] || [];
    for (var i = 0; i < a.length; i++) if (uiwPerNama[namaDasarJenis_(a[i])]) return uiwPerNama[namaDasarJenis_(a[i])];
    return null;
  };
  var jenisPerNama = {};
  src.jenis.rows.forEach(function (r) {
    var objek = String(r.objek_inspeksi || '').toLowerCase();
    if (objek && objek.indexOf('jaringan') === -1) return;
    var n = teksIsi_(r.jenis_temuan);
    if (n && !jenisPerNama[n]) jenisPerNama[n] = r;
  });
  var idJenis = {};
  ISI_JENIS_TEMUAN_TIANG_.forEach(function (j) {
    var r = jenisPerNama[j[0]];
    (ISI_JENIS_ALIAS_[j[0]] || []).forEach(function (a) { if (!r && jenisPerNama[a]) r = jenisPerNama[a]; });
    var nilai = { satuan: j[1], kelompok_checklist: j[2], item_checklist: j[3], tier: j[4], pakai_jumlah: j[5] };
    var uiw = uiwJenis_(j[0]);
    if (uiw) { nilai.uiw_kode = uiw.uiw_kode; if (uiw.uiw_kategori) nilai.uiw_kategori = uiw.uiw_kategori; if (uiw.uiw_temuan) nilai.uiw_temuan = uiw.uiw_temuan; }
    if (!r) {
      var id = baru();
      idJenis[j[0]] = id;
      rc.tambah.db_Jenis_Temuan.push(gabung({ jenis_temuan: j[0], objek_inspeksi: 'Jaringan', tier_inspeksi: j[4] === '2' ? 'Tier 2' : 'Tier 1', aktif: 'TRUE', jenis_temuan_id: id,
        revision: 1, timestamp_update: waktu, diubah_oleh: 'isi-master' }, nilai));
      rc.laporan.jenisBaru++;
      return;
    }
    idJenis[j[0]] = teksIsi_(r.jenis_temuan_id);
    var diisi = false;
    Object.keys(nilai).forEach(function (k) {
      var lama = teksIsi_(r[k]);
      if (lama === '') { if (nilai[k] !== '') { rc.ubah.push({ tab: 'db_Jenis_Temuan', baris: r._baris, kolom: k, nilai: nilai[k] }); diisi = true; } }
      else if (lama !== nilai[k]) rc.laporan.jenisBeda.push(j[0] + ' · ' + k + ': master "' + lama + '", usulan "' + nilai[k] + '" (tidak ditimpa)');
    });
    if (diisi) rc.laporan.jenisDiisi++;
    if (!isiAktif_(r.aktif)) rc.laporan.jenisTidakAktif.push(j[0]);
  });
  // rapikan: jenis Jaringan (objek HANYA Jaringan) di luar daftar baru dinonaktifkan, termasuk semua jenis per fasa (tidak dihapus)
  var dipakai = {};
  ISI_JENIS_TEMUAN_TIANG_.forEach(function (j) { dipakai[j[0]] = true; (ISI_JENIS_ALIAS_[j[0]] || []).forEach(function (a) { dipakai[a] = true; }); });
  src.jenis.rows.forEach(function (r) {
    var objek = String(r.objek_inspeksi || '').toLowerCase().split(/[;,|&]+/).map(function (x) { return x.trim(); }).filter(Boolean);
    var nama = teksIsi_(r.jenis_temuan);
    if (objek.length !== 1 || objek[0] !== 'jaringan' || !nama || dipakai[nama]) return;
    if (!isiAktif_(r.aktif)) return;
    if (r.uiw_kode) rc.laporan.hapusBerUiw.push(nama + ' (UIW ' + r.uiw_kode + ')');
    rc.ubah.push({ tab: 'db_Jenis_Temuan', baris: r._baris, kolom: 'aktif', nilai: 'FALSE' });
    rc.laporan.jenisDinonaktifkan++;
    rc.laporan.daftarNonaktif.push(nama);
  });

  var sudahBatas = {};
  src.batas.rows.forEach(function (r) { sudahBatas[teksIsi_(r.komponen).toUpperCase()] = r; });
  ISI_BATAS_SUHU_.forEach(function (b) {
    var jid = idJenis[b[5]] || '';
    var ada = sudahBatas[b[0]];
    if (ada) {
      if (teksIsi_(ada.jenis_temuan_id) === '' && jid) rc.ubah.push({ tab: 'db_Batas_Suhu', baris: ada._baris, kolom: 'jenis_temuan_id', nilai: jid });
      return;
    }
    rc.tambah.db_Batas_Suhu.push(gabung({ komponen: b[0], nama_komponen: b[1], perlu_peralatan: b[2], dt_waspada_c: b[3], dt_kritis_c: b[4], jenis_temuan_id: jid, aktif: 'TRUE', batas_id: baru() }, audit()));
    rc.laporan.batas++;
  });

  var sudahSamb = {};
  src.sambungan.rows.forEach(function (r) { sudahSamb[teksIsi_(r.lokasi).toUpperCase() + '|' + teksIsi_(r.nama).toLowerCase()] = true; });
  ISI_JENIS_SAMBUNGAN_.forEach(function (s, i) {
    if (sudahSamb[s[0] + '|' + s[1].toLowerCase()]) return;
    rc.tambah.db_Jenis_Sambungan.push(gabung({ lokasi: s[0], nama: s[1], urutan: (i + 1) * 10, aktif: 'TRUE', jenis_sambungan_id: baru() }, audit()));
    rc.laporan.sambungan++;
  });
  return rc;
}

/** Tulis rencana ke sheet master. Kolom teks diberi format @ dulu. nomor baris baru = nomor berikutnya. */
function terapkanIsiMasterTiang_(tab, rc) {
  Object.keys(rc.tambah).forEach(function (nama) {
    var baris = rc.tambah[nama];
    if (!baris.length) return;
    var t = tab[nama];
    ISI_KOLOM_TEKS_.forEach(function (k) {
      var i = t.header.indexOf(k);
      if (i !== -1 && t.sheet.getRange(1, i + 1).setNumberFormat) t.sheet.getRange(2, i + 1, Math.max(t.sheet.getMaxRows() - 1, baris.length + t.rows.length, 1), 1).setNumberFormat('@');
    });
    var nomor = t.rows.length;
    baris.forEach(function (o) { if (t.header.indexOf('nomor') !== -1 && o.nomor === undefined) o.nomor = ++nomor; });
    tambahBanyak_(t, baris);
  });
  rc.ubah.forEach(function (u) {
    var t = tab[u.tab];
    var i = t.header.indexOf(u.kolom);
    if (i === -1) throw new SisiError_('KOLOM_TIDAK_ADA', u.kolom);
    var sel = t.sheet.getRange(u.baris, i + 1);
    if (ISI_KOLOM_TEKS_.indexOf(u.kolom) !== -1 && sel.setNumberFormat) sel.setNumberFormat('@');
    sel.setValue(u.nilai);
  });
  if (rc.ubah.length) Object.keys(tab).forEach(function (n) { if (rc.ubah.some(function (u) { return u.tab === n; })) catatTulisTabel_(tab[n]); });
}

function jalankanIsiMasterTiang_(uji) {   // uji = true: hanya lapor
  var nama = ['db_Checklist_Tiang', 'db_Batas_Suhu', 'db_Jenis_Sambungan', 'db_Jenis_Temuan'];
  var rc;
  denganLock_(function () {
    var tab = {};
    nama.forEach(function (n) {
      try { tab[n] = tabel_('MASTER_SHEET_ID', n); } catch (e) {
        if (e.kode === 'SHEET_TIDAK_ADA') throw new SisiError_('SHEET_TIDAK_SIAP', n + ' belum ada: jalankan ADMIN_siapkanSheetInsJar dulu');
        throw e;
      }
    });
    ['kelompok_checklist', 'item_checklist', 'tier', 'pakai_jumlah'].forEach(function (k) {
      if (tab.db_Jenis_Temuan.header.indexOf(k) === -1) throw new SisiError_('SHEET_TIDAK_SIAP', 'kolom ' + k + ' belum ada di db_Jenis_Temuan: jalankan ADMIN_siapkanSheetInsJar dulu');
    });
    var src = { checklist: tab.db_Checklist_Tiang, batas: tab.db_Batas_Suhu, sambungan: tab.db_Jenis_Sambungan, jenis: tab.db_Jenis_Temuan };
    rc = rencanaIsiMasterTiang_(src, uuid_, sekarangIso_());
    if (!uji) terapkanIsiMasterTiang_(tab, rc);
  });
  var l = rc.laporan;
  console.log((uji ? '[UJI] ' : '') + 'isi master inspeksi tiang: checklist +' + l.checklist + ', batas suhu +' + l.batas + ', jenis sambungan +' + l.sambungan +
    ', jenis temuan baru +' + l.jenisBaru + ', jenis temuan diisi ' + l.jenisDiisi + ', jenis DINONAKTIFKAN ' + l.jenisDinonaktifkan);
  l.daftarNonaktif.forEach(function (n) { console.log('  [' + (uji ? 'AKAN DINONAKTIFKAN' : 'DINONAKTIFKAN') + '] ' + n); });
  l.hapusBerUiw.forEach(function (s) { console.log('  [PERHATIAN] jenis lama punya padanan UIW (C4A) dan hilang dari dropdown: ' + s); });
  l.jenisBeda.forEach(function (s) { console.log('  [BEDA] ' + s); });
  l.jenisTidakAktif.forEach(function (s) { console.log('  [PERHATIAN] "' + s + '" tidak aktif di master: tidak muncul di dropdown HP'); });
  return l;
}

/** Editor: tanpa argumen = HANYA LAPOR; ADMIN_isiMasterInspeksiTiang(true) = tulis sungguhan. */
function ADMIN_isiMasterInspeksiTiang(terapkan) { pastikanPemilik_(); return jalankanIsiMasterTiang_(terapkan !== true); }

/** Editor: jalankan TULIS SUNGGUHAN (tanpa perlu mengubah kode / mengisi argumen). 7 Des 2026. */
function ADMIN_isiMasterInspeksiTiangTerapkan() { pastikanPemilik_(); return jalankanIsiMasterTiang_(false); }
