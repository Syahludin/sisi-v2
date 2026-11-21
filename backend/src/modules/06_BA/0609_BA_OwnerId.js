/**
 * Pemetaan OwnerId + External Reference per section_id (19 Nov 2026, keputusan Master Guswan).
 * Pencarian lama mencocokkan NAMA section db_Jaringan dengan tab OwnerId file gardu lama (ownerIdGardu_), sering gagal karena nama beda.
 * Sekarang tab db_OwnerId_Section (SiSi_Master) menyimpan OwnerId per section_id; dibaca lebih dulu, pencocokan nama jadi cadangan.
 *   ADMIN_isiPemetaanOwnerId  isi tab dari pencocokan nama (baris MANUAL tidak ditimpa); yang tidak cocok = KOSONG, diisi tangan lalu sumber = MANUAL
 *   ADMIN_isiOwnerIdGardu     isi OwnerId + External Reference gardu yang masih kosong: kode db_Jaringan dulu, tab ini cadangan (tidak menimpa yang sudah terisi)
 */
var DB_OWNER_SECTION_HEADER_ = [
  "section_id",
  "penyulang",
  "section",
  "OwnerId",
  "External Reference",
  "sumber",
  "diubah_pada",
  "diubah_oleh",
];
var OWNER_SUMBER_ = ["OTOMATIS", "MANUAL", "KOSONG"];

/** OwnerId = kode GI (2) + ULP (5) + penyulang (2) + section (2) = 11 digit (format lama 8 digit tetap dikenali). Sel angka murni yang kehilangan 0 di depan dipulihkan; selain itu apa adanya. */
function rapikanOwnerId_(v) {
  var s = teksBa_(v);
  return /^\d{10}$/.test(s) ? "0" + s : /^\d{7}$/.test(s) ? "0" + s : s;
}

/** Email akun yang menjalankan fungsi ADMIN (kosong bila tidak terbaca). */
function penjalanOwnerId_() {
  try {
    return Session.getEffectiveUser().getEmail() || "";
  } catch (e) {
    return "";
  }
}

/**
 * Kode ULP 5 digit di OwnerId (ULP Toboali 16130; sama nilainya dengan KODE_ULP konfigurasi). Kosong = OwnerId tidak disusun dari kode db_Jaringan.
 */
var OWNER_ID_ULP_ = "16130";

/** Kode n digit dari sel (angka 7 yang kehilangan 0 dipulihkan jadi '07'); selain 1-n digit = kosong. */
function kodeOwner_(v, n) {
  var s = teksBa_(v);
  return new RegExp("^\\d{1," + n + "}$").test(s)
    ? ("00000" + s).slice(-n)
    : "";
}

function kode2Owner_(v) {
  return kodeOwner_(v, 2);
}

/**
 * OwnerId + External Reference dari satu baris db_Jaringan (19 Nov 2026): OwnerId = kode_gi + ULP + kode_penyulang + kode_section;
 * External Reference = 'SECTION - ' + JENIS_PEMUTUS + ' - ' + NAMA_PEMUTUS (kapital; keduanya kosong = 'SECTION', sama v1).
 * Kode ULP / GI / penyulang / section ada yang kosong = null (tidak ditebak).
 */
function ownerIdDariBaris_(r) {
  var ulp = kodeOwner_(OWNER_ID_ULP_, 5),
    gi = kode2Owner_(r.kode_gi),
    fd = kode2Owner_(r.kode_penyulang),
    sc = kode2Owner_(r.kode_section);
  if (!ulp || !gi || !fd || !sc) return null;
  var jenis = teksBa_(r.jenis_pemutus).toUpperCase(),
    nama = teksBa_(r.nama_pemutus).toUpperCase();
  return {
    ownerId: gi + ulp + fd + sc,
    externalReference:
      jenis || nama ? "SECTION - " + jenis + " - " + nama : "SECTION",
  };
}

/** OwnerId dari kode db_Jaringan untuk satu section_id, atau null (tab / kolom belum ada, kode belum lengkap). */
function ownerIdDariJaringan_(sectionId) {
  if (!sectionId) return null;
  var t;
  try {
    t = tabel_("MASTER_SHEET_ID", "db_Jaringan");
  } catch (e) {
    return null;
  }
  var r = t.rows.filter(function (x) {
    return String(x.section_id) === String(sectionId);
  })[0];
  return r ? ownerIdDariBaris_(r) : null;
}

/** Baris pemetaan section_id yang OwnerId-nya terisi -> { ownerId, externalReference }, atau null (tab belum ada / belum terisi). */
function pemetaanOwnerSection_(sectionId) {
  if (!sectionId) return null;
  var t;
  try {
    t = tabel_("MASTER_SHEET_ID", "db_OwnerId_Section");
  } catch (e) {
    return null;
  }
  var r = t.rows.filter(function (x) {
    return (
      String(x.section_id) === String(sectionId) && teksBa_(x.OwnerId) !== ""
    );
  })[0];
  return r
    ? {
        ownerId: rapikanOwnerId_(r.OwnerId),
        externalReference: teksBa_(r["External Reference"]),
      }
    : null;
}

/**
 * Isi tab db_OwnerId_Section untuk semua section aktif db_Jaringan. Aman diulang: baris sumber MANUAL (OwnerId terisi) tidak ditimpa,
 * baris lain dihitung ulang dari pencocokan nama. Section baru ditambah. -> { total, otomatis, manual, kosong }.
 */
function ADMIN_isiPemetaanOwnerId() {
  pastikanPemilik_();
  var c = cfg_();
  if (
    !bukaSpreadsheet_(c.MASTER_SHEET_ID).getSheetByName("db_OwnerId_Section")
  ) {
    console.error(
      "Tab db_OwnerId_Section belum ada: jalankan ADMIN_siapkanSheetGardu dulu.",
    );
    return { total: 0, otomatis: 0, manual: 0, kosong: 0, tabAda: false };
  }
  var hasil = denganLock_(function () {
    var t = tabel_("MASTER_SHEET_ID", "db_OwnerId_Section");
    var beda = bedaStruktur_(t.header, DB_OWNER_SECTION_HEADER_);
    if (beda.length)
      throw new SisiError_(
        "STRUKTUR_BERUBAH",
        "db_OwnerId_Section " + beda.slice(0, 3).join("; "),
      );
    var secs = tabel_("MASTER_SHEET_ID", "db_Jaringan").rows.filter(
      function (r) {
        return r.section_id && isAktif_(r.aktif);
      },
    );
    var ada = {};
    t.rows.forEach(function (r) {
      ada[String(r.section_id)] = r;
    });
    var sekarang = sekarangIso_(),
      oleh = penjalanOwnerId_();
    var ubah = [],
      baru = [],
      n = { total: secs.length, otomatis: 0, manual: 0, kosong: 0 };
    secs.forEach(function (s) {
      var id = String(s.section_id),
        r = ada[id];
      var nama = {
        penyulang: teksBa_(s.penyulang),
        section: teksBa_(s.section),
      };
      if (
        r &&
        teksBa_(r.sumber).toUpperCase() === "MANUAL" &&
        teksBa_(r.OwnerId) !== ""
      ) {
        n.manual++;
        if (
          teksBa_(r.penyulang) !== nama.penyulang ||
          teksBa_(r.section) !== nama.section
        ) {
          ubah.push({
            r: r,
            u: {
              penyulang: nama.penyulang,
              section: nama.section,
              diubah_pada: sekarang,
              diubah_oleh: oleh,
            },
          });
        }
        return;
      }
      var o = ownerIdGardu_(nama.penyulang, nama.section); // tanpa section_id: pencocokan nama saja, bukan tab ini
      var sumber = o.ditemukan ? "OTOMATIS" : "KOSONG";
      n[o.ditemukan ? "otomatis" : "kosong"]++;
      var nilai = {
        penyulang: nama.penyulang,
        section: nama.section,
        OwnerId: o.ownerId,
        "External Reference": o.externalReference,
        sumber: sumber,
      };
      if (!r) {
        baru.push(
          Object.assign(
            { section_id: id, diubah_pada: sekarang, diubah_oleh: oleh },
            nilai,
          ),
        );
        return;
      }
      var sama = Object.keys(nilai).every(function (k) {
        return teksBa_(r[k]) === teksBa_(nilai[k]);
      });
      if (!sama)
        ubah.push({
          r: r,
          u: Object.assign({ diubah_pada: sekarang, diubah_oleh: oleh }, nilai),
        });
    });
    tulisBlok_(t, ubah, baru);
    n.ditambah = baru.length;
    n.diubah = ubah.length;
    return n;
  });
  console.log(
    "Pemetaan OwnerId: " +
      hasil.total +
      " section aktif | OTOMATIS " +
      hasil.otomatis +
      " | MANUAL " +
      hasil.manual +
      " | KOSONG " +
      hasil.kosong +
      " (baris baru " +
      hasil.ditambah +
      ", diubah " +
      hasil.diubah +
      "). Isi OwnerId + External Reference baris KOSONG, ubah sumber jadi MANUAL.",
  );
  return hasil;
}

/**
 * Isi OwnerId + External Reference gardu (db_Gardu) yang masih KOSONG dari pemetaan section_id. Yang sudah terisi tidak diubah.
 * Sheet gardu lama ikut lewat sinkron harian. -> { periksa, diisi, tanpaPemetaan }.
 */
function ADMIN_isiOwnerIdGardu() {
  pastikanPemilik_();
  var hasil = denganLock_(function () {
    var tG = cekStrukturGardu_("GARDU_SHEET_ID", "db_Gardu");
    var peta = {};
    var tP = tabel_("MASTER_SHEET_ID", "db_OwnerId_Section");
    tP.rows.forEach(function (r) {
      if (teksBa_(r.OwnerId) !== "")
        peta[String(r.section_id)] = {
          ownerId: rapikanOwnerId_(r.OwnerId),
          externalReference: teksBa_(r["External Reference"]),
        };
    });
    // kode db_Jaringan lebih dulu (sumber utama), tab pemetaan = cadangan untuk section yang kodenya belum lengkap
    tabel_("MASTER_SHEET_ID", "db_Jaringan").rows.forEach(function (r) {
      var o = r.section_id && ownerIdDariBaris_(r);
      if (o) peta[String(r.section_id)] = o;
    });
    var sekarang = sekarangIso_(),
      oleh = penjalanOwnerId_();
    var ubah = [],
      tanpa = 0,
      periksa = 0;
    tG.rows.forEach(function (g) {
      if (teksBa_(g.OwnerId) !== "" || !teksBa_(g.gardu_id)) return;
      periksa++;
      var p = peta[teksBa_(g.section_id)];
      if (!p) {
        tanpa++;
        return;
      }
      ubah.push({
        r: g,
        u: {
          OwnerId: p.ownerId,
          "External Reference": p.externalReference,
          "Diubah Oleh": oleh,
          "Timestamp Update": sekarang,
          diubah_oleh: oleh,
        },
      });
    });
    tulisBlok_(tG, ubah, []);
    return { periksa: periksa, diisi: ubah.length, tanpaPemetaan: tanpa };
  });
  console.log(
    "OwnerId gardu: " +
      hasil.periksa +
      " gardu kosong diperiksa, " +
      hasil.diisi +
      " diisi, " +
      hasil.tanpaPemetaan +
      " tanpa pemetaan (section belum dipetakan).",
  );
  return hasil;
}
