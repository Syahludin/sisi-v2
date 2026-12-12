/**
 * 23 Nov 2026 (permintaan Master Guswan): penghapusan pekerjaan WO di seluruh tim. Hapus = status BATAL (baris tetap ada,
 * tidak tampil di daftar mana pun), bukan hapus permanen.
 *
 *  - Pekerjaan DRAFT (WO masih dikerjakan): petugas tim itu atau admin.
 *  - Pekerjaan TERCATAT (WO sudah SELESAI): petugas tim itu atau admin, alasan wajib. Realisasi tim ikut dibatalkan supaya angka
 *    laporan (dan teks WA Laporan Tim) ikut turun:
 *      ROW    : row_Eksekusi (tl_id) BATAL + hitung ulang realisasi + teks WA. Jendela ROW 7 hari: lebih tua = DATA_TERKUNCI.
 *      HARTEK : baris db_Hartek_Pekerjaan + db_Hartek_Material pekerjaan itu dihapus (tabel Hartek tanpa kolom status; WO tetap
 *               menyimpan datanya sebagai BATAL). Baris PenyulangGardu induk dibiarkan.
 *      YANDAL : yan_P0 (p0_id = tl_id) BATAL + rekap shift dihitung ulang (poin P0 yang disetujui ikut hilang dari rekap).
 *    Header WO (temuan) tidak ikut berubah; ringkasan tindak lanjut + jumlah pekerjaan dihitung ulang.
 *  - WO utuh (hapusWo, khusus admin): hanya bila semua pekerjaannya BATAL (atau belum ada) dan tidak ada klaim ganda aktif.
 *    Temuan + WO jadi BATAL: tidak tampil di daftar WO, rekap jenis temuan, peta, dan riwayat gardu.
 */

/** Temuan / WO yang sudah dihapus (BATAL): tidak ditampilkan. */
function temuanBatalWo_(t) {
  return teksWo_(t.status_wo) === WO_STATUS_.batal || teksWo_(t.status) === WO_TEMUAN_STATUS_.batal;
}

/** Hapus baris sheet dari bawah ke atas (nomor baris di atasnya tidak bergeser). */
function hapusBarisWo_(t, rows) {
  if (!rows.length) return;
  if (!t.dalamLock || !LOCK_AKTIF_.ya) throw new SisiError_('HARUS_DALAM_LOCK', t.nama);
  rows.slice().sort(function (a, b) { return b._baris - a._baris; }).forEach(function (r) { t.sheet.deleteRow(r._baris); });
  catatTulisTabel_(t);
}

function batalRealisasiRowWo_(sesi, tl) {
  var c = cfg_();
  if (!c.ROW_SHEET_ID) throw new SisiError_('CONFIG_TIDAK_LENGKAP', 'ROW_SHEET_ID');
  var waktu = waktuRow_(), master = masterRow_();
  var ctx = konteksSync_(bacaJendelaRow_(waktu), master, sesi, c, waktu);
  var e = ctx.byId.eksekusi[String(tl.tl_id)];
  if (!e) throw new SisiError_('DATA_TERKUNCI', teksWo_(tl.kode_tl));   // di luar jendela ROW (7 hari)
  if (e.status === 'BATAL') return;
  var h = batalRow_(ctx, { jenis: 'eksekusi', id: String(tl.tl_id), revision: Number(e.revision) || 0,
    isi: { alasan: 'LAINNYA', catatan: 'Hapus pekerjaan WO' } }, e);
  if (h.status === 'DITOLAK' || h.status === 'KONFLIK_REVISION') throw new SisiError_(h.alasan || 'KONFLIK_REVISION', teksWo_(tl.kode_tl));
  hitungUlangRealisasi_(ctx);
  hitungUlangWa_(ctx);
  tulisSync_(ctx);
}

function batalRealisasiHartekWo_(tl) {
  var ids = {};
  rincianWo_(tl).pekerjaan.forEach(function (p) { ids[String(p.id)] = true; });
  var tPk = tabelHartek_(HARTEK_SHEET_.PEKERJAAN), tMt = tabelHartek_(HARTEK_SHEET_.MATERIAL);
  hapusBarisWo_(tMt, tMt.rows.filter(function (m) { return ids[String(m.pekerjaan_id)]; }));
  hapusBarisWo_(tPk, tPk.rows.filter(function (p) { return ids[String(p.pekerjaan_id)]; }));
}

function batalRealisasiYandalWo_(sesi, tl) {
  var tb = bacaSheetYandal_(['yan_P0']);
  var r = tb.yan_P0.rows.filter(function (x) { return String(x.p0_id) === String(tl.tl_id); })[0];
  if (!r) throw new SisiError_('DATA_TIDAK_DITEMUKAN', 'P0');
  if (String(r.status || 'AKTIF') === 'BATAL') return;
  var ms = sekarangMsYandal_();
  tulisBlok_(tb.yan_P0, [{ r: r, u: { status: 'BATAL', 'Timestamp Update': new Date(ms).toISOString(), diubah_oleh: sesi.userId } }], []);
  rekapShiftId_([r.shift_id], ms, sesi.userId);
}

/** Batalkan realisasi tim untuk satu pekerjaan TERCATAT (menurut jenis tim pekerjaan itu). */
function batalRealisasiWo_(sesi, tl) {
  var jenis = teksWo_(tl.jenis_tim);
  if (jenis === 'ROW') return batalRealisasiRowWo_(sesi, tl);
  if (jenis === 'HARTEK') return batalRealisasiHartekWo_(tl);
  if (jenis === 'YANDAL') return batalRealisasiYandalWo_(sesi, tl);
  throw new SisiError_('DATA_TIDAK_VALID', 'jenis_tim ' + jenis);
}

/** hapusPekerjaanWo (petugas tim itu) { tlId, revision, alasan? } -> { tlId, revision, status }. Alasan wajib untuk pekerjaan TERCATAT. */
function hapusPekerjaanWo_(sesi, data, platform) {
  wajibPetugasWo_(sesi, platform);
  return hapusPekerjaanInti_(sesi, data, platform, false);
}

/** hapusPekerjaanWoAdmin (admin, pekerjaan tim mana pun): aturan sama. */
function hapusPekerjaanWoAdmin_(sesi, data) {
  wajibAdminWo_(sesi);
  return hapusPekerjaanInti_(sesi, data, 'WEB', true);
}

function hapusPekerjaanInti_(sesi, data, platform, admin) {
  var d = validasi_(data, {
    tlId: { tipe: 'uuid', wajib: true }, revision: { tipe: 'angka', wajib: true, bulat: true, min: 0 },
    alasan: { tipe: 'teks', maks: 200 }
  });
  return denganLock_(function () {
    var tTl = tabelTlWo_(), tt = tabelTemuanWo_();
    var r = tTl.rows.filter(function (x) { return String(x.tl_id) === String(d.tlId); })[0];
    if (!r) throw new SisiError_('DATA_TIDAK_DITEMUKAN', 'pekerjaan');
    if (!admin && String(r.tim_id) !== String(sesi.timId)) throw new SisiError_('BUKAN_MILIK_TIM', 'pekerjaan');
    var st = teksWo_(r.status);
    if (st === WO_TL_STATUS_.batal) return { tlId: String(d.tlId), duplikat: true };
    if (st === WO_TL_STATUS_.draft) {
      if (!admin) wajibBolehKerjaWo_(aksesWo_(tt.rows, r.temuan_id, sesi, rowsGandaWo_()));
    } else if (st === WO_TL_STATUS_.tercatat) {
      if (!teksWo_(d.alasan)) throw new SisiError_('FIELD_WAJIB', 'alasan');
      batalRealisasiWo_(sesi, r);
    } else {
      throw new SisiError_('DATA_TIDAK_VALID', 'status ' + st);
    }
    var sekarang = sekarangIso_();
    var rev = ubahBaris_(tTl, 'tl_id', d.tlId, { status: WO_TL_STATUS_.batal, timestamp_update: sekarang, diubah_oleh: sesi.userId }, d.revision);
    if (st === WO_TL_STATUS_.tercatat) {
      // header WO tetap; ringkasan + jumlah pekerjaan dihitung ulang dari yang tersisa
      var sisa = tTl.rows.filter(function (x) {
        return String(x.temuan_id) === String(r.temuan_id) && String(x.tl_id) !== String(d.tlId) && teksWo_(x.status) !== WO_TL_STATUS_.batal;
      });
      ubahBaris_(tt, 'temuan_id', r.temuan_id, { tindak_lanjut: ringkasTindakLanjutWo_(sisa), jumlah_pekerjaan: sisa.length,
        timestamp_update: sekarang, diubah_oleh: sesi.userId });
    }
    auditLog_(sesi, 'WO_PEKERJAAN_HAPUS', teksWo_(r.kode_tl), teksWo_(r.pekerjaan) + (teksWo_(d.alasan) ? ' | ' + teksWo_(d.alasan) : ''), platform,
      headerTabel_('AUTH_SHEET_ID', 'log_Audit'));
    return { tlId: String(d.tlId), revision: rev, status: WO_TL_STATUS_.batal };
  }, 60000);
}

/** hapusWo { temuanId, revision, alasan } (admin). Semua pekerjaan harus sudah BATAL. Temuan + WO jadi BATAL. */
function hapusWo_(sesi, data) {
  wajibAdminWo_(sesi);
  var platform = 'WEB';
  var d = validasi_(data, {
    temuanId: { tipe: 'uuid', wajib: true }, revision: { tipe: 'angka', wajib: true, bulat: true, min: 0 },
    alasan: { tipe: 'teks', wajib: true, maks: 200 }
  });
  return denganLock_(function () {
    var tt = tabelTemuanWo_(), tTl = tabelTlWo_();
    var t = temuanWo_(tt.rows, d.temuanId);
    if (temuanBatalWo_(t)) return { temuanId: String(d.temuanId), duplikat: true };
    if (!teksWo_(t.status_wo)) throw new SisiError_('WO_TIDAK_ADA', teksWo_(t.kode_temuan));
    var aktif = tTl.rows.filter(function (x) { return String(x.temuan_id) === String(t.temuan_id) && teksWo_(x.status) !== WO_TL_STATUS_.batal; });
    if (aktif.length) throw new SisiError_('WO_MASIH_ADA_PEKERJAAN', teksWo_(t.kode_temuan));
    if (gandaTemuanWo_(rowsGandaWo_(), t.temuan_id).some(gandaAktifWo_)) throw new SisiError_('WO_ADA_KLAIM', teksWo_(t.kode_temuan));
    var sekarang = sekarangIso_();
    var rev = ubahBaris_(tt, 'temuan_id', d.temuanId, { status: WO_TEMUAN_STATUS_.batal, status_wo: WO_STATUS_.batal, tindak_lanjut: '',
      jumlah_pekerjaan: 0, timestamp_update: sekarang, diubah_oleh: sesi.userId }, d.revision);
    auditLog_(sesi, 'WO_HAPUS', teksWo_(t.kode_temuan), teksWo_(d.alasan), platform, headerTabel_('AUTH_SHEET_ID', 'log_Audit'));
    return { temuanId: String(d.temuanId), revision: rev, status: WO_TEMUAN_STATUS_.batal };
  }, 30000);
}
