/**
 * v0.67.0 (keputusan Master Guswan 9 Okt 2026): penerapan sheet Gardu + BA.
 * - Spreadsheet gardu (Script Property GARDU_SHEET_ID, file "Pengukuran Gardu Toboali"), tab BARU milik v2:
 *   Rekap_BA (BA trafo + switching, 1 baris per BA) dan db_Gardu (1 baris per gardu fisik di lokasinya).
 *   Tab lama (Master_Gardu, Rekap Gardu, dst) tidak disentuh.
 * - db_Pejabat_BA di SiSi_Master (Pemeriksa / Mengetahui untuk BA).
 * Struktur DIKUNCI: header harus sama persis dengan konstanta di bawah (urutan + judul), dicek setiap kali dibaca
 * untuk ditulis (cekStrukturGardu_) dan di ADMIN_cekKonfigurasi. Kolom baru hanya boleh DITAMBAH di versi berikutnya
 * lewat migrasi resmi, tidak pernah dikurangi / digeser.
 */
var REKAP_BA_HEADER_ = [
  'No', 'ID BA', 'No BA Full', 'Jenis Peralatan', 'Jenis Pekerjaan', 'Tanggal BA', 'Tanggal Pekerjaan', 'ULP',
  'Asal Nomor Gardu', 'Status Gardu Sesudah BA', 'Penyulang', 'Section', 'Alamat', 'Lat', 'Long', 'Nama Peralatan',
  'Konstruksi', 'Jenis Switching', 'Tipe', 'Merk', 'Nomor Seri', 'Tahun', 'Kapasitas (kVA)', 'Jurusan Terpasang',
  'Kepemilikan', 'OwnerId', 'External Reference', 'Merk PHB-TR', 'Nomor Seri PHB-TR', 'Tahun PHB-TR',
  'Merk Kubikel Incoming', 'Nomor Seri Kubikel Incoming', 'Tahun Kubikel Incoming', 'Merk Kubikel Outgoing', 'Nomor Seri Kubikel Outgoing', 'Tahun Kubikel Outgoing',
  'Nama Peralatan Sesudah', 'Konstruksi Sesudah', 'Jenis Switching Sesudah', 'Tipe Sesudah', 'Merk Sesudah', 'Nomor Seri Sesudah',
  'Tahun Sesudah', 'Kapasitas Sesudah (kVA)', 'Jurusan Terpasang Sesudah', 'Asal Peralatan', 'PHB-TR Diganti',
  'Merk PHB-TR Sesudah', 'Nomor Seri PHB-TR Sesudah', 'Tahun PHB-TR Sesudah', 'Kubikel Diganti',
  'Merk Kubikel Incoming Sesudah', 'Nomor Seri Kubikel Incoming Sesudah', 'Tahun Kubikel Incoming Sesudah', 'Merk Kubikel Outgoing Sesudah', 'Nomor Seri Kubikel Outgoing Sesudah', 'Tahun Kubikel Outgoing Sesudah', 'Penyulang Sesudah', 'Section Sesudah',
  'Lat Sesudah', 'Long Sesudah', 'Panjang Perluasan SUTM (kmS)', 'Vendor Pekerja', 'Kesimpulan', 'Catatan',
  'Alasan Pembongkaran', 'Lokasi Penyimpanan', 'Foto Nameplate', 'Foto Konstruksi', 'Foto Nameplate PHB-TR',
  'Foto Box PHB-TR',
  'Foto Nameplate Kubikel Incoming', 'Foto Nameplate Kubikel Outgoing', 'Foto Kubikel Incoming', 'Foto Kubikel Outgoing', 'Foto SLD Sebelum', 'Foto Nameplate Sesudah', 'Foto Konstruksi Sesudah',
  'Foto Nameplate PHB-TR Sesudah', 'Foto Box PHB-TR Sesudah',
  'Foto Nameplate Kubikel Incoming Sesudah', 'Foto Nameplate Kubikel Outgoing Sesudah', 'Foto Kubikel Incoming Sesudah', 'Foto Kubikel Outgoing Sesudah', 'Foto SLD Sesudah', 'Foto Pemeriksaan 1',
  'Foto Pemeriksaan 2', 'Foto Pemeriksaan 3', 'Foto Pemeriksaan 4', 'Foto Pemeriksaan 5', 'Foto Pemeriksaan 6',
  'Petugas 1', 'Jabatan Petugas 1', 'Petugas 2', 'Jabatan Petugas 2', 'Mengetahui', 'Jabatan Mengetahui',
  'Status BA', 'Alasan Batal', 'Waktu Batal', 'BA Sebelumnya', 'Menggantikan BA', 'Digantikan Oleh BA', 'Status PDF',
  'File PDF URL', 'Waktu PDF', 'Revisi BA', 'Alasan Revisi', 'Link BA TTD', 'Status TTD', 'Waktu TTD',
  'Diterapkan ke Master', 'Input Oleh', 'Timestamp', 'Timestamp Update', 'ba_id', 'gardu_id', 'switching_id',
  'section_id', 'section_id_sesudah', 'pejabat_id_1', 'pejabat_id_2', 'pejabat_id_mengetahui', 'foto_meta',
  'pdf_file_id', 'ttd_file_id', 'riwayat_meta', 'install_id', 'ba_id_sebelumnya', 'ba_id_asal', 'ba_id_pengganti',
  'revision', 'dibuat_oleh', 'diubah_oleh',
  // 21 Nov 2026: lokasi sesudah Penggantian / Relokasi Trafo (ditambah di ujung lewat ADMIN_tambahKolomRekapBa)
  'Alamat Sesudah', 'OwnerId Sesudah', 'External Reference Sesudah'
];

var DB_GARDU_HEADER_DASAR_ = [
  'No', 'No Gardu', 'Prefix', 'ULP', 'Status Gardu', 'Asal Nomor', 'Lanjutan Dari Gardu', 'Nomor Dipakai Ulang',
  'Alamat', 'Penyulang', 'Section', 'PTS/LBS', 'Lat', 'Long', 'Konstruksi', 'Kapasitas (kVA)', 'Merk', 'Nomor Seri',
  'Tahun', 'Jurusan Terpasang', 'Asal Trafo', 'Merk PHB-TR', 'Nomor Seri PHB-TR', 'Tahun PHB-TR', 'Merk Kubikel Incoming', 'Nomor Seri Kubikel Incoming', 'Tahun Kubikel Incoming', 'Merk Kubikel Outgoing', 'Nomor Seri Kubikel Outgoing', 'Tahun Kubikel Outgoing',
  'Kepemilikan', 'OwnerId', 'External Reference', 'BA Pengoperasian', 'Tanggal Operasi', 'BA Terakhir', 'Jenis BA Terakhir',
  'Tanggal BA Terakhir', 'Jumlah BA',
  // pengukuran terakhir (v0.80.0: 10 angka disisipkan di sini, nama sama yan_Gardu)
  'Tanggal Ukur Terakhir', 'Kode Ukur Terakhir', 'Waktu Beban',
  'Beban R (A)', 'Beban S (A)', 'Beban T (A)', 'Beban N (A)', 'Tegangan R-S (V)', 'Tegangan R-T (V)', 'Tegangan S-T (V)',
  'Tegangan R-N (V)', 'Tegangan S-N (V)', 'Tegangan T-N (V)',
  'Arus Maks per Fasa (A)', 'Pembebanan (kVA)', 'Persentase Beban (%)', 'Kategori Beban', 'Sumber Data',
  // v1.0.23 (keputusan Master Guswan 23 Okt 2026): kolom pengukuran di atas = WBP; blok LWBP lengkap + cover gardu (Inspeksi Gardu)
  'Tanggal Ukur LWBP', 'Kode Ukur LWBP',
  'Beban R LWBP (A)', 'Beban S LWBP (A)', 'Beban T LWBP (A)', 'Beban N LWBP (A)', 'Tegangan R-S LWBP (V)', 'Tegangan R-T LWBP (V)',
  'Tegangan S-T LWBP (V)', 'Tegangan R-N LWBP (V)', 'Tegangan S-N LWBP (V)', 'Tegangan T-N LWBP (V)',
  'Pembebanan LWBP (kVA)', 'Persentase Beban LWBP (%)', 'Kategori Beban LWBP', 'Sumber Data LWBP',
  'Tanggal Cover', 'Cover FCO Atas', 'Cover FCO Bawah', 'Cover Bushing TM', 'Cover Bushing TR', 'Cover Arrester', 'Jumperan Atas', 'Jumperan Bawah',
  'Diubah Oleh',
  'Timestamp', 'Timestamp Update', 'gardu_id', 'gardu_id_lanjutan', 'gardu_id_nomor_baru', 'section_id',
  'ba_id_pengoperasian', 'ba_id_terakhir', 'ukur_id_terakhir', 'ukur_id_lwbp', 'revision', 'dibuat_oleh', 'diubah_oleh'
];

/**
 * v1.0.35 (keputusan Master Guswan 26 Okt 2026): db_Gardu = SUMBER UTAMA data gardu. Form Update Data Gardu v1 (HI, 182 isian) dari
 * website ditulis ke db_Gardu; 3 file sheet lama (Master HI Toboali / HP / UP3) mengikuti db_Gardu (0506_Gardu_HI.js).
 * Satu baris per isian: kunci form v1 (data-col) | tab.huruf kolom sheet lama (mg = Master_Gardu & 1. DATA TRAFO,
 * sf = Suhu & Fisik Trafo & 2. SUHU & FISIK TRAFO; kunci berhuruf juga = kolom INPUT TBL) | kolom db_Gardu | tipe.
 * Kolom db yang sudah ada dipakai ulang (identitas, blok WBP / LWBP, cover); @TANGGAL_UKUR = tanggal blok pengukuran.
 * Kolom baru (HI_GARDU_KOLOM_BARU_) ditambah di db_Gardu lewat ADMIN_rombakDbGardu. Urutan baris = urutan form v1.
 */
var HI_GARDU_KATALOG_TEKS_ = [
  'B|mg.B|ULP|text',
  'C|mg.C|No Gardu|text',
  'E|mg.E|Penyulang|select',
  'F|mg.F|Section|select',
  'D|mg.D|Alamat|text',
  'G|mg.G|Lokasi Kelas Gardu|select',
  'H|mg.H|Line Primer Gardu|select',
  'I|mg.I|Lat|text',
  'J|mg.J|Long|text',
  'K|mg.K|Konstruksi|select',
  'L|mg.L|Merk|select',
  'M|mg.M|Kapasitas (kVA)|select',
  'N|mg.N|Nomor Seri|text',
  'O|mg.O|Tahun|text',
  'P|mg.P|Type Seal|select',
  'kepemilikan|mg.V|Kepemilikan|select',
  'phbMerk|mg.Q|Merk PHB-TR|text',
  'phbSeri|mg.R|Nomor Seri PHB-TR|text',
  'phbTahun|mg.S|Tahun PHB-TR|text',
  'R|mg.U|@TANGGAL_UKUR|date',
  'Q|mg.T|Jam Ukur WBP|time',
  'S|mg.W|Petugas Inspeksi|text',
  'T|mg.X|Jurusan Terpasang|number',
  'U|mg.Y|Jurusan TR Terpakai|number',
  'V|mg.Z|Tap Trafo (Nomor/Tap)|text',
  'W|mg.AA|Tap Trafo Tegangan (V)|text',
  'X|mg.AB|Tegangan R-S (V)|number',
  'Y|mg.AC|Tegangan S-T (V)|number',
  'Z|mg.AD|Tegangan R-T (V)|number',
  'AA|mg.AE|Tegangan R-N (V)|number',
  'AB|mg.AF|Tegangan S-N (V)|number',
  'AC|mg.AG|Tegangan T-N (V)|number',
  'AD|mg.AH|Beban R (A)|number',
  'AE|mg.AI|Beban S (A)|number',
  'AF|mg.AJ|Beban T (A)|number',
  'AG|mg.AK|Beban N (A)|number',
  'AX|mg.BB|Cos Phi R WBP|number',
  'AY|mg.BC|Cos Phi S WBP|number',
  'AZ|mg.BD|Cos Phi T WBP|number',
  'AH|mg.AL|Beban Jurusan A R WBP (A)|number',
  'AI|mg.AM|Beban Jurusan A S WBP (A)|number',
  'AJ|mg.AN|Beban Jurusan A T WBP (A)|number',
  'AK|mg.AO|Beban Jurusan A N WBP (A)|number',
  'AL|mg.AP|Beban Jurusan B R WBP (A)|number',
  'AM|mg.AQ|Beban Jurusan B S WBP (A)|number',
  'AN|mg.AR|Beban Jurusan B T WBP (A)|number',
  'AO|mg.AS|Beban Jurusan B N WBP (A)|number',
  'AP|mg.AT|Beban Jurusan C R WBP (A)|number',
  'AQ|mg.AU|Beban Jurusan C S WBP (A)|number',
  'AR|mg.AV|Beban Jurusan C T WBP (A)|number',
  'AS|mg.AW|Beban Jurusan C N WBP (A)|number',
  'AT|mg.AX|Beban Jurusan D R WBP (A)|number',
  'AU|mg.AY|Beban Jurusan D S WBP (A)|number',
  'AV|mg.AZ|Beban Jurusan D T WBP (A)|number',
  'AW|mg.BA|Beban Jurusan D N WBP (A)|number',
  'BA|mg.BE|Tegangan R-S LWBP (V)|number',
  'BB|mg.BF|Tegangan S-T LWBP (V)|number',
  'BC|mg.BG|Tegangan R-T LWBP (V)|number',
  'BD|mg.BH|Tegangan R-N LWBP (V)|number',
  'BE|mg.BI|Tegangan S-N LWBP (V)|number',
  'BF|mg.BJ|Tegangan T-N LWBP (V)|number',
  'BG|mg.BK|Beban R LWBP (A)|number',
  'BH|mg.BL|Beban S LWBP (A)|number',
  'BI|mg.BM|Beban T LWBP (A)|number',
  'BJ|mg.BN|Beban N LWBP (A)|number',
  'CA|mg.CE|Cos Phi R LWBP|number',
  'CB|mg.CF|Cos Phi S LWBP|number',
  'CC|mg.CG|Cos Phi T LWBP|number',
  'BK|mg.BO|Beban Jurusan A R LWBP (A)|number',
  'BL|mg.BP|Beban Jurusan A S LWBP (A)|number',
  'BM|mg.BQ|Beban Jurusan A T LWBP (A)|number',
  'BN|mg.BR|Beban Jurusan A N LWBP (A)|number',
  'BO|mg.BS|Beban Jurusan B R LWBP (A)|number',
  'BP|mg.BT|Beban Jurusan B S LWBP (A)|number',
  'BQ|mg.BU|Beban Jurusan B T LWBP (A)|number',
  'BR|mg.BV|Beban Jurusan B N LWBP (A)|number',
  'BS|mg.BW|Beban Jurusan C R LWBP (A)|number',
  'BT|mg.BX|Beban Jurusan C S LWBP (A)|number',
  'BU|mg.BY|Beban Jurusan C T LWBP (A)|number',
  'BV|mg.BZ|Beban Jurusan C N LWBP (A)|number',
  'BW|mg.CA|Beban Jurusan D R LWBP (A)|number',
  'BX|mg.CB|Beban Jurusan D S LWBP (A)|number',
  'BY|mg.CC|Beban Jurusan D T LWBP (A)|number',
  'BZ|mg.CD|Beban Jurusan D N LWBP (A)|number',
  'CD|sf.H|Suhu Body Trafo (°C)|number',
  'CO|sf.S|Suhu PHB-TR (°C)|number',
  'CP|sf.T|Suhu Outlet (°C)|number',
  'CE|sf.I|Suhu FCO R (°C)|number',
  'CF|sf.J|Suhu FCO S (°C)|number',
  'CG|sf.K|Suhu FCO T (°C)|number',
  'CH|sf.L|Suhu Bushing TM R (°C)|number',
  'CI|sf.M|Suhu Bushing TM S (°C)|number',
  'CJ|sf.N|Suhu Bushing TM T (°C)|number',
  'CK|sf.O|Suhu Bushing TR R (°C)|number',
  'CL|sf.P|Suhu Bushing TR S (°C)|number',
  'CM|sf.Q|Suhu Bushing TR T (°C)|number',
  'CN|sf.R|Suhu Bushing TR N (°C)|number',
  'CX|sf.AB|Visual Body Trafo|select',
  'CY|sf.AC|Kebocoran|select',
  'CQ|sf.U|Visual Bushing TM R|select',
  'CR|sf.V|Visual Bushing TM S|select',
  'CS|sf.W|Visual Bushing TM T|select',
  'CT|sf.X|Visual Bushing TR R|select',
  'CU|sf.Y|Visual Bushing TR S|select',
  'CV|sf.Z|Visual Bushing TR T|select',
  'CW|sf.AA|Visual Bushing TR N|select',
  'CZ|sf.AD|Conector Outlet|select',
  'DA|sf.AE|Jenis Arrester|select',
  'DB|sf.AF|Arrester R|select',
  'DC|sf.AG|Arrester S|select',
  'DD|sf.AH|Arrester T|select',
  'DE|sf.AI|Jenis FCO|select',
  'DF|sf.AJ|FCO R|select',
  'DG|sf.AK|FCO S|select',
  'DH|sf.AL|FCO T|select',
  'DI|sf.AM|PHB-TR Kondisi Pintu|select',
  'DJ|sf.AN|PHB-TR Kondisi Lantai|select',
  'DK|sf.AO|PHB-TR Kondisi Dinding|select',
  'DL|sf.AP|PHB-TR Kondisi Engsel|select',
  'DM|sf.AQ|PHB-TR Kunci|select',
  'DN|sf.AR|PHB-TR Instalasi|select',
  'DO|sf.AS|Rating Onload|text',
  'DP|sf.AT|Kondisi Onload|text',
  'DQ|sf.AU|Grounding Arrester Nilai|text',
  'DR|sf.AV|Grounding Arrester Kondisi|select',
  'DS|sf.AW|Grounding Netral Nilai|text',
  'DT|sf.AX|Grounding Netral Kondisi|select',
  'DU|sf.AY|Konstruksi Grounding Trafo|select',
  'DV|sf.AZ|NH A R Rating|text',
  'DW|sf.BA|NH A R Kondisi|select',
  'DX|sf.BB|NH A S Rating|text',
  'DY|sf.BC|NH A S Kondisi|select',
  'DZ|sf.BD|NH A T Rating|text',
  'EA|sf.BE|NH A T Kondisi|select',
  'EB|sf.BF|NH B R Rating|text',
  'EC|sf.BG|NH B R Kondisi|select',
  'ED|sf.BH|NH B S Rating|text',
  'EE|sf.BI|NH B S Kondisi|select',
  'EF|sf.BJ|NH B T Rating|text',
  'EG|sf.BK|NH B T Kondisi|select',
  'EH|sf.BL|NH C R Rating|text',
  'EI|sf.BM|NH C R Kondisi|select',
  'EJ|sf.BN|NH C S Rating|text',
  'EK|sf.BO|NH C S Kondisi|select',
  'EL|sf.BP|NH C T Rating|text',
  'EM|sf.BQ|NH C T Kondisi|select',
  'EN|sf.BR|NH D R Rating|text',
  'EO|sf.BS|NH D R Kondisi|select',
  'EP|sf.BT|NH D S Rating|text',
  'EQ|sf.BU|NH D S Kondisi|select',
  'ER|sf.BV|NH D T Rating|text',
  'ES|sf.BW|NH D T Kondisi|select',
  'ET|sf.BX|Kabel Utama Jenis|select',
  'EU|sf.BY|Kabel Utama Ukuran (mm²)|select',
  'EV|sf.BZ|Kabel Utama Kondisi|select',
  'EW|sf.CA|Kabel Jurusan A Jenis|select',
  'EX|sf.CB|Kabel Jurusan A Ukuran (mm²)|select',
  'EY|sf.CC|Kabel Jurusan A Kondisi|select',
  'EZ|sf.CD|Kabel Jurusan B Jenis|select',
  'FA|sf.CE|Kabel Jurusan B Ukuran (mm²)|select',
  'FB|sf.CF|Kabel Jurusan B Kondisi|select',
  'FC|sf.CG|Kabel Jurusan C Jenis|select',
  'FD|sf.CH|Kabel Jurusan C Ukuran (mm²)|select',
  'FE|sf.CI|Kabel Jurusan C Kondisi|select',
  'FF|sf.CJ|Kabel Jurusan D Jenis|select',
  'FG|sf.CK|Kabel Jurusan D Ukuran (mm²)|select',
  'FH|sf.CL|Kabel Jurusan D Kondisi|select',
  'FI|sf.CM|Pipa Jenis|select',
  'FJ|sf.CN|Pipa Kondisi|select',
  'FK|sf.CO|Busbar Kondisi|select',
  'FL|sf.CP|Sepatu Kabel Incoming|select',
  'FM|sf.CQ|Sepatu Kabel Jurusan A|select',
  'FN|sf.CR|Sepatu Kabel Jurusan B|select',
  'FO|sf.CS|Sepatu Kabel Jurusan C|select',
  'FP|sf.CT|Sepatu Kabel Jurusan D|select',
  'coverFcoAtas|mg.FP|Cover FCO Atas|select',
  'coverFcoBawah|mg.FQ|Cover FCO Bawah|select',
  'coverBushingTm|mg.FR|Cover Bushing TM|select',
  'coverBushingTr|mg.FS|Cover Bushing TR|select',
  'coverArrester|mg.FT|Cover Arrester|select',
  'coverJumperanAtas|mg.FU|Jumperan Atas|select',
  'coverJumperanBawah|mg.FV|Jumperan Bawah|select',
];

/** [{kunci, tab, huruf, kolom, tipe}] dari HI_GARDU_KATALOG_TEKS_. */
function katalogHiGardu_() {
  if (katalogHiGardu_.memo) return katalogHiGardu_.memo;
  katalogHiGardu_.memo = HI_GARDU_KATALOG_TEKS_.map(function (s) {
    var p = s.split('|'), t = p[1].split('.');
    return { kunci: p[0], tab: t[0], huruf: t[1], kolom: p[2], tipe: p[3] };
  });
  return katalogHiGardu_.memo;
}

/** Kolom db_Gardu baru untuk isian HI (yang belum punya kolom di struktur dasar), urutan form v1. */
var HI_GARDU_KOLOM_BARU_ = HI_GARDU_KATALOG_TEKS_.map(function (s) { return s.split('|')[2]; }).filter(function (k) {
  return k.charAt(0) !== '@' && DB_GARDU_HEADER_DASAR_.indexOf(k) === -1;
});

/** v1.0.35: kapan baris ini terakhir berhasil ditulis ke 3 file sheet lama + ringkasan hasilnya (lihat 0506_Gardu_HI.js). */
var SINKRON_SHEET_KOLOM_ = ['Sinkron Sheet Lama', 'Hasil Sinkron Sheet Lama'];

/** Struktur db_Gardu terkini: dasar + kolom HI + kolom sinkron, disisip sebelum 'Diubah Oleh'. */
var DB_GARDU_HEADER_ = (function () {
  var h = DB_GARDU_HEADER_DASAR_.slice(), i = h.indexOf('Diubah Oleh');
  h.splice.apply(h, [i, 0].concat(HI_GARDU_KOLOM_BARU_, SINKRON_SHEET_KOLOM_));
  return h;
})();

/**
 * v1.0.23: kolom blok pengukuran per periode. Kolom lama (Tanggal Ukur Terakhir, 10 angka, Pembebanan, Persentase,
 * Kategori, Sumber Data, ukur_id_terakhir) = WBP; LWBP punya blok sendiri. Arus Maks per Fasa (nominal trafo) bersama.
 */
var UKUR_BLOK_LWBP_ = {
  'Tanggal Ukur Terakhir': 'Tanggal Ukur LWBP', 'Kode Ukur Terakhir': 'Kode Ukur LWBP',
  'Beban R (A)': 'Beban R LWBP (A)', 'Beban S (A)': 'Beban S LWBP (A)', 'Beban T (A)': 'Beban T LWBP (A)', 'Beban N (A)': 'Beban N LWBP (A)',
  'Tegangan R-S (V)': 'Tegangan R-S LWBP (V)', 'Tegangan R-T (V)': 'Tegangan R-T LWBP (V)', 'Tegangan S-T (V)': 'Tegangan S-T LWBP (V)',
  'Tegangan R-N (V)': 'Tegangan R-N LWBP (V)', 'Tegangan S-N (V)': 'Tegangan S-N LWBP (V)', 'Tegangan T-N (V)': 'Tegangan T-N LWBP (V)',
  'Pembebanan (kVA)': 'Pembebanan LWBP (kVA)', 'Persentase Beban (%)': 'Persentase Beban LWBP (%)', 'Kategori Beban': 'Kategori Beban LWBP',
  'Sumber Data': 'Sumber Data LWBP', ukur_id_terakhir: 'ukur_id_lwbp'
};

/** v1.0.23: 7 isian cover Inspeksi Gardu (kunci INSDU_COVER_) -> kolom db_Gardu. */
var COVER_GARDU_ = { coverFcoAtas: 'Cover FCO Atas', coverFcoBawah: 'Cover FCO Bawah', coverBushingTm: 'Cover Bushing TM',
  coverBushingTr: 'Cover Bushing TR', coverArrester: 'Cover Arrester', jumperanAtas: 'Jumperan Atas', jumperanBawah: 'Jumperan Bawah' };

/** v1.0.23: kolom tanggal db_Gardu, format tampil sel dd mmmm yyyy (16 Oktober 2026). */
var KOLOM_TANGGAL_GARDU_ = ['Tanggal Operasi', 'Tanggal BA Terakhir', 'Tanggal Ukur Terakhir', 'Tanggal Ukur LWBP', 'Tanggal Cover'];

/**
 * v1.0.23: isian pengukuran (bernama kolom lama / WBP) -> kolom blok [periode]. WBP = nama sama + Waktu Beban WBP.
 * Kunci di luar blok (Arus Maks, Diubah Oleh, Timestamp, ...) ikut apa adanya.
 */
function kolomUkurPeriode_(periode, u) {
  var hasil = {};
  Object.keys(u).forEach(function (k) {
    if (k === 'Waktu Beban') return;
    hasil[periode === 'LWBP' && UKUR_BLOK_LWBP_[k] ? UKUR_BLOK_LWBP_[k] : k] = u[k];
  });
  if (periode !== 'LWBP') hasil['Waktu Beban'] = 'WBP';
  return hasil;
}

/** v1.0.23: nilai blok [periode] dari baris db_Gardu, dengan nama kolom lama / WBP (kebalikan kolomUkurPeriode_). */
function ukurBlokGardu_(g, periode) {
  var hasil = {};
  Object.keys(UKUR_BLOK_LWBP_).forEach(function (k) { hasil[k] = g[periode === 'LWBP' ? UKUR_BLOK_LWBP_[k] : k]; });
  return hasil;
}

/** v1.0.23: tanggal ukur terbaru gardu (WBP atau LWBP), yyyy-MM-dd atau ''. */
function tglUkurTerbaruGardu_(g) {
  var a = tglSel_(g['Tanggal Ukur Terakhir']), b = tglSel_(g['Tanggal Ukur LWBP']);
  return a > b ? a : b;
}

var DB_PEJABAT_BA_HEADER_ = ['pejabat_id', 'nama', 'jabatan', 'peran', 'urutan', 'aktif', 'revision', 'diubah_pada', 'diubah_oleh'];

var BA_JENIS_PERALATAN_ = ['TRAFO', 'SWITCHING'];
var BA_JENIS_PEKERJAAN_ = {
  TRAFO: ['Pengoperasian Trafo', 'Penggantian Trafo', 'Relokasi Trafo', 'Pemeriksaan Trafo', 'Pemeriksaan Kubikel', 'Pembongkaran Sementara Trafo', 'Pembongkaran Trafo'],
  SWITCHING: ['Pengoperasian Switching', 'Penggantian Switching', 'Relokasi Switching', 'Pemeriksaan Switching', 'Kerusakan Switching']
};
var GARDU_STATUS_ = ['AKTIF', 'TIDAK AKTIF', 'BONGKAR RAMPUNG', 'BATAL'];
var GARDU_ASAL_NOMOR_ = ['BARU', 'ULANG BATAL', 'ULANG LOKASI SAMA', 'ULANG LOKASI LAIN'];
var GARDU_PREFIX_ = ['TB', 'PY', 'TL', 'PG'];
var PEJABAT_PERAN_ = ['PEMERIKSA', 'MENGETAHUI'];

/** Kategori beban trafo (sama v1 gardu_card_widgets): Underload < 50, Cukup < 80, Overload < 100, Buruk >= 100. */
function kategoriBeban_(persen) {
  var p = Number(persen);
  if (persen === '' || persen === null || persen === undefined || !isFinite(p)) return '';
  if (p < 50) return 'Underload';
  if (p < 80) return 'Cukup';
  if (p < 100) return 'Overload';
  return 'Buruk';
}

/** Header sheet (tanpa kolom kosong di ujung) dibanding header harapan. Hasil: daftar beda, kosong = sama persis. */
function bedaStruktur_(ada, harap) {
  var a = (ada || []).map(function (x) { return String(x === null || x === undefined ? '' : x).trim(); });
  while (a.length && !a[a.length - 1]) a.pop();
  var beda = [];
  for (var i = 0; i < Math.max(a.length, harap.length); i++) {
    if (a[i] !== harap[i]) beda.push(kolomHuruf_(i + 1) + ': harap "' + (harap[i] || '-') + '", ada "' + (a[i] || '-') + '"');
  }
  return beda;
}

function kolomHuruf_(n) {
  var s = '';
  while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

/** Struktur gardu per sheet (idKey, nama, header). */
function strukturGardu_() {
  return [
    { idKey: 'GARDU_SHEET_ID', nama: 'Rekap_BA', header: REKAP_BA_HEADER_ },
    { idKey: 'GARDU_SHEET_ID', nama: 'db_Gardu', header: DB_GARDU_HEADER_ },
    { idKey: 'GARDU_SHEET_ID', nama: 'res_NomorGardu', header: RES_NOMOR_HEADER_ },   // v0.73.0 pesan nomor per BA
    { idKey: 'MASTER_SHEET_ID', nama: 'db_Pejabat_BA', header: DB_PEJABAT_BA_HEADER_ },
    { idKey: 'MASTER_SHEET_ID', nama: 'db_OwnerId_Section', header: DB_OWNER_SECTION_HEADER_ }   // 19 Nov 2026 pemetaan OwnerId per section_id
  ];
}

/** Baca sheet gardu untuk ditulis: struktur beda sedikit saja = tolak (STRUKTUR_BERUBAH), tidak ada yang ditulis. */
function cekStrukturGardu_(idKey, nama) {
  var s = strukturGardu_().filter(function (x) { return x.idKey === idKey && x.nama === nama; })[0];
  if (!s) throw new SisiError_('SHEET_TIDAK_ADA', nama);
  var t = tabel_(idKey, nama);
  var beda = bedaStruktur_(t.header, s.header);
  if (beda.length) throw new SisiError_('STRUKTUR_BERUBAH', nama + ' ' + beda.slice(0, 3).join('; '));
  return t;
}

/** Validasi dropdown di kolom (baris 2 ke bawah). Gagal (mis. stub) = diabaikan, bukan inti keamanan. */
function pasangDropdown_(sh, header, kolom, pilihan) {
  var i = header.indexOf(kolom);
  if (i === -1 || typeof SpreadsheetApp.newDataValidation !== 'function') return;
  var aturan = SpreadsheetApp.newDataValidation().requireValueInList(pilihan, true).setAllowInvalid(false).build();
  sh.getRange(2, i + 1, Math.max(sh.getMaxRows() - 1, 1), 1).setDataValidation(aturan);
}

/**
 * Proteksi tab: hanya akun script (pemilik deploy) yang boleh edit, orang lain lihat saja.
 * Hasil: teks status untuk log. Gagal (bukan pemilik file / domain membatasi) = peringatan, bukan error.
 */
function proteksiSheet_(sh) {
  try {
    if (typeof sh.protect !== 'function') return 'proteksi dilewati (tidak didukung)';
    var p = sh.protect().setDescription('SiSi v2: hanya ditulis script');
    var aku = Session.getEffectiveUser();
    p.addEditor(aku);
    p.removeEditors(p.getEditors().filter(function (e) { return e.getEmail() !== aku.getEmail(); }));
    if (p.canDomainEdit()) p.setDomainEdit(false);
    return 'diproteksi (editor: ' + aku.getEmail() + ')';
  } catch (e) {
    return 'PERINGATAN proteksi gagal: ' + (e.message || e) + '. Proteksi manual: Data > Lindungi sheet.';
  }
}

/**
 * v0.67.0: buat tab Rekap_BA + db_Gardu (GARDU_SHEET_ID) dan db_Pejabat_BA (SiSi_Master) bila belum ada:
 * header, baris 1 dibekukan, dropdown, proteksi. Sudah ada = HANYA dicek strukturnya (tidak ditulis ulang).
 * Jalankan dari editor Apps Script sesudah deploy. Aman dijalankan berulang.
 */
function ADMIN_siapkanSheetGardu() {
  pastikanPemilik_();
  var c = cfg_();
  if (!c.GARDU_SHEET_ID) { console.error('GARDU_SHEET_ID kosong: isi Script Property dengan ID spreadsheet Pengukuran Gardu Toboali.'); return; }
  var masalah = 0;
  denganLock_(function () {
    strukturGardu_().forEach(function (s) {
      var ss = bukaSpreadsheet_(c[s.idKey]);
      var sh = ss.getSheetByName(s.nama);
      if (!sh) {
        sh = ss.insertSheet(s.nama);
        if (typeof sh.getMaxColumns === 'function' && sh.getMaxColumns() < s.header.length) {
          sh.insertColumnsAfter(sh.getMaxColumns(), s.header.length - sh.getMaxColumns());
        }
        sh.getRange(1, 1, 1, s.header.length).setValues([s.header.slice()]);
        if (typeof sh.setFrozenRows === 'function') sh.setFrozenRows(1);
        if (s.nama === 'Rekap_BA') {
          pasangDropdown_(sh, s.header, 'Jenis Peralatan', BA_JENIS_PERALATAN_);
          pasangDropdown_(sh, s.header, 'Jenis Pekerjaan', BA_JENIS_PEKERJAAN_.TRAFO.concat(BA_JENIS_PEKERJAAN_.SWITCHING));
          pasangDropdown_(sh, s.header, 'Status BA', ['AKTIF', 'BATAL']);
          pasangDropdown_(sh, s.header, 'Status PDF', PDF_STATUS_);   // v0.71.0
          pasangDropdown_(sh, s.header, 'Status Gardu Sesudah BA', GARDU_STATUS_);
        }
        if (s.nama === 'db_Gardu') {
          pasangDropdown_(sh, s.header, 'Status Gardu', GARDU_STATUS_);
          pasangDropdown_(sh, s.header, 'Asal Nomor', GARDU_ASAL_NOMOR_);
          formatTanggalGardu_(sh, s.header);   // v1.0.23
        }
        if (s.nama === 'db_Pejabat_BA') pasangDropdown_(sh, s.header, 'peran', PEJABAT_PERAN_);
        if (s.nama === 'db_OwnerId_Section') {
          pasangDropdown_(sh, s.header, 'sumber', OWNER_SUMBER_);
          // OwnerId diketik tangan: format teks supaya 0 di depan tidak hilang
          if (typeof sh.getRange(2, 1).setNumberFormat === 'function') sh.getRange(2, s.header.indexOf('OwnerId') + 1, Math.max(sh.getMaxRows() - 1, 1), 1).setNumberFormat('@');
        }
        if (s.nama === 'res_NomorGardu') pasangDropdown_(sh, s.header, 'Status', RES_STATUS_);
        var pr = s.idKey === 'GARDU_SHEET_ID' ? proteksiSheet_(sh) : 'master (proteksi mengikuti SiSi_Master)';
        if (/PERINGATAN/.test(pr)) masalah++;
        console.log(s.nama + ': dibuat (' + s.header.length + ' kolom), ' + pr);
        return;
      }
      var t = tabel_(s.idKey, s.nama);
      var beda = bedaStruktur_(t.header, s.header);
      if (beda.length) {
        masalah++;
        console.error(s.nama + ': STRUKTUR BERUBAH (' + beda.length + ' kolom beda), tidak diubah. ' + beda.slice(0, 5).join(' | ') +
          (s.nama === 'db_Gardu' ? ' -> jalankan ADMIN_rombakDbGardu (susun ulang kolom menurut nama, isi tetap)' : ''));
      } else console.log(s.nama + ': sudah ada, struktur OK (' + t.rows.length + ' baris).');
    });
  });
  console.log(masalah ? 'SELESAI dengan ' + masalah + ' masalah' : 'SEMUA OK');
}

/** v1.0.23: jam ukur HH:mm dari sel: Date (Sheets) = jam WIB, teks ISO = jam di teks, 'HH:mm...' = apa adanya. */
function jamUkurSel_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return isNaN(v.getTime()) ? '' : Utilities.formatDate(v, 'Asia/Jakarta', 'HH:mm');
  var s = String(v === null || v === undefined ? '' : v).trim(), m = /T(\d{2}:\d{2})/.exec(s) || /^(\d{1,2}:\d{2})/.exec(s);
  return m ? m[1] : '';
}

var BULAN_JS_ = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };

/**
 * v1.0.23 (laporan Master Guswan: tanggal ukur 'Fri Oct 16'): teks tanggal gaya JavaScript = String(Date) dari sel yang diubah
 * Sheets menjadi tanggal, kadang terpotong 10 huruf. -> yyyy-MM-dd. Tanpa tahun = tahun terdekat yang tidak melewati
 * [hariIni] (pengukuran tidak pernah di masa depan). Bukan pola ini = ''.
 */
function tglTeksJs_(v, hariIni) {
  var m = /^(?:[A-Z][a-z]{2} )?([A-Z][a-z]{2}) (\d{1,2})(?: (\d{4}))?/.exec(String(v === null || v === undefined ? '' : v).trim());
  if (!m || !BULAN_JS_[m[1]]) return '';
  var bd = pad2_(BULAN_JS_[m[1]]) + '-' + pad2_(Number(m[2]));
  if (m[3]) return m[3] + '-' + bd;
  var hari = hariIni || tglJakarta_(new Date()), y = Number(hari.slice(0, 4));
  return (y + '-' + bd) > hari ? (y - 1) + '-' + bd : y + '-' + bd;
}

/**
 * v1.0.23 editor: perbaiki tanggal db_Gardu yang tersimpan sebagai teks String(Date) (mis. 'Fri Oct 16') menjadi
 * yyyy-MM-dd, lalu format kolom tanggal dd mmmm yyyy. Tanggal yang sudah benar tidak disentuh. Aman diulang.
 */
function ADMIN_perbaikiTanggalGardu() {
  pastikanPemilik_();
  return denganLock_(function () {
    var t = cekStrukturGardu_('GARDU_SHEET_ID', 'db_Gardu'), isi = [], hariIni = tglJakarta_(new Date());
    t.rows.forEach(function (r) {
      var u = perbaikanTanggalGardu_(r, hariIni);
      if (Object.keys(u).length) isi.push({ r: r, u: u });
    });
    if (isi.length) tulisBlok_(t, isi, []);
    formatTanggalGardu_(t.sheet, t.header);
    console.log('Tanggal db_Gardu diperbaiki: ' + isi.length + ' gardu' +
      (isi.length ? ' (' + isi.slice(0, 10).map(function (x) { return teksGarduLama_(x.r['No Gardu']); }).join(', ') + (isi.length > 10 ? ', ...' : '') + ')' : '') +
      '. Kolom tanggal tampil dd mmmm yyyy.');
    return { diperbaiki: isi.length };
  });
}

/** Kolom tanggal satu baris db_Gardu yang berisi teks String(Date) -> {kolom: yyyy-MM-dd} (murni). */
function perbaikanTanggalGardu_(r, hariIni) {
  var u = {};
  KOLOM_TANGGAL_GARDU_.forEach(function (k) {
    var v = r[k];
    if (v === '' || v === null || v === undefined || Object.prototype.toString.call(v) === '[object Date]') return;
    if (/^\d{4}-\d{2}-\d{2}/.test(String(v).trim())) return;
    var t = tglTeksJs_(v, hariIni);
    if (t) u[k] = t;
  });
  return u;
}

/** v1.0.23: kolom tanggal db_Gardu tampil dd mmmm yyyy (16 Oktober 2026). Stub tanpa format = dilewati. */
function formatTanggalGardu_(sh, header) {
  KOLOM_TANGGAL_GARDU_.forEach(function (k) {
    var i = header.indexOf(k);
    if (i === -1 || typeof sh.getMaxRows !== 'function') return;
    var r = sh.getRange(2, i + 1, Math.max(sh.getMaxRows() - 1, 1), 1);
    if (typeof r.setNumberFormat === 'function') r.setNumberFormat('dd mmmm yyyy');
  });
}

/**
 * v1.0.23 (murni, mengubah [baris] di tempat): kolom lama berisi pengukuran LWBP (Waktu Beban LWBP) dan blok LWBP masih
 * kosong = nilainya dipindah ke blok LWBP, kolom lama dikosongkan (kolom lama sekarang khusus WBP). Hasil: jumlah baris.
 */
function pindahUkurLwbpGardu_(baris, header) {
  var i = function (k) { return header.indexOf(k); }, n = 0;
  baris.forEach(function (b) {
    if (String(b[i('Waktu Beban')] || '').trim().toUpperCase() !== 'LWBP') return;
    if (String(b[i('Tanggal Ukur LWBP')] || '').trim()) return;
    Object.keys(UKUR_BLOK_LWBP_).forEach(function (k) {
      b[i(UKUR_BLOK_LWBP_[k])] = b[i(k)];
      b[i(k)] = '';
    });
    b[i('Waktu Beban')] = '';
    n++;
  });
  return n;
}

/** v0.67.0: jumlah sel spreadsheet (batas Google 10 juta). Hasil { sel, sheet } atau null kalau tidak terbaca. */
function jumlahSelSpreadsheet_(id) {
  try {
    var sh = bukaSpreadsheet_(id).getSheets();
    var n = 0;
    sh.forEach(function (s) { n += s.getMaxRows() * s.getMaxColumns(); });
    return { sel: n, sheet: sh.length };
  } catch (e) { return null; }
}


/**
 * v0.80.0 (keputusan Master Guswan 10 Okt 2026, masih staging): susun ulang db_Gardu ke struktur terbaru MENURUT NAMA KOLOM.
 * Isi tiap sel ikut kolomnya (tidak ada yang hilang): kolom lama yang tidak dikenal / judul ganda = dibatalkan tanpa menulis.
 * Kolom baru = kosong. Revision tidak berubah. Sudah sesuai = tidak menulis apa pun.
 */
function ADMIN_rombakDbGardu() {
  pastikanPemilik_();
  var c = cfg_();
  if (!c.GARDU_SHEET_ID) { console.error('GARDU_SHEET_ID kosong'); return; }
  return denganLock_(function () {
    var sh = bukaSpreadsheet_(c.GARDU_SHEET_ID).getSheetByName('db_Gardu');
    if (!sh) { console.error('Tab db_Gardu tidak ada: jalankan ADMIN_siapkanSheetGardu'); return { status: 'TIDAK_ADA' }; }
    var semua = sh.getDataRange().getValues();
    var head = (semua[0] || []).map(function (x) { return String(x === null || x === undefined ? '' : x).trim(); });
    while (head.length && !head[head.length - 1]) head.pop();
    if (!bedaStruktur_(head, DB_GARDU_HEADER_).length) { console.log('db_Gardu sudah sesuai struktur terbaru (' + DB_GARDU_HEADER_.length + ' kolom).'); return { status: 'SUDAH' }; }
    var asing = head.filter(function (h) { return h && DB_GARDU_HEADER_.indexOf(h) === -1; });
    var ganda = head.filter(function (h, i) { return h && head.indexOf(h) !== i; });
    var kosongJudul = head.some(function (h) { return !h; });
    if (asing.length || ganda.length || kosongJudul) {
      console.error('Rombak db_Gardu DIBATALKAN (tidak ada yang ditulis): ' + (asing.length ? 'kolom tidak dikenal ' + asing.join(', ') + '; ' : '') +
        (ganda.length ? 'judul ganda ' + ganda.join(', ') + '; ' : '') + (kosongJudul ? 'ada kolom tanpa judul di tengah' : ''));
      return { status: 'BATAL', asing: asing, ganda: ganda };
    }
    var data = semua.slice(1).filter(function (r) { return r.some(function (v) { return v !== '' && v !== null && v !== undefined; }); });
    var baru = [DB_GARDU_HEADER_.slice()].concat(data.map(function (r) {
      return DB_GARDU_HEADER_.map(function (h) { var i = head.indexOf(h); return i === -1 || r[i] === undefined || r[i] === null ? '' : r[i]; });
    }));
    // v1.0.23: kolom lama = WBP. Pengukuran LWBP yang tersimpan di kolom lama dipindah ke blok LWBP (yang masih kosong).
    var pindah = pindahUkurLwbpGardu_(baru.slice(1), DB_GARDU_HEADER_);
    var lebarLama = Math.max(semua[0] ? semua[0].length : 0, sh.getLastColumn());
    if (typeof sh.getMaxColumns === 'function' && sh.getMaxColumns() < DB_GARDU_HEADER_.length) {
      sh.insertColumnsAfter(sh.getMaxColumns(), DB_GARDU_HEADER_.length - sh.getMaxColumns());
    }
    sh.getRange(1, 1, baru.length, DB_GARDU_HEADER_.length).setValues(baru);
    if (lebarLama > DB_GARDU_HEADER_.length) {
      var sisa = lebarLama - DB_GARDU_HEADER_.length;
      sh.getRange(1, DB_GARDU_HEADER_.length + 1, baru.length, sisa).setValues(baru.map(function () { return new Array(sisa).fill(''); }));
    }
    pasangDropdown_(sh, DB_GARDU_HEADER_, 'Status Gardu', GARDU_STATUS_);
    pasangDropdown_(sh, DB_GARDU_HEADER_, 'Asal Nomor', GARDU_ASAL_NOMOR_);
    formatTanggalGardu_(sh, DB_GARDU_HEADER_);
    var tambah = DB_GARDU_HEADER_.filter(function (h) { return head.indexOf(h) === -1; });
    console.log('db_Gardu dirombak: ' + data.length + ' baris, ' + DB_GARDU_HEADER_.length + ' kolom' + (tambah.length ? ', kolom baru: ' + tambah.join(', ') : '') +
      '. Isi tetap' + (pindah ? ', ' + pindah + ' pengukuran LWBP dipindah ke blok LWBP' : '') + '.');
    return { status: 'OK', baris: data.length, tambah: tambah, pindahLwbp: pindah };
  });
}

/**
 * BA kubikel (keputusan Master Guswan 19 Nov 2026): susun ulang satu tab gardu ke [header] MENURUT NAMA KOLOM, isi tiap sel ikut kolomnya.
 * Kolom lama tidak dikenal / judul ganda / judul kosong di tengah = dibatalkan tanpa menulis. Sudah sesuai = tidak menulis.
 * -> { status: 'OK' | 'SUDAH' | 'BATAL', baris, tambah, asing, ganda }.
 */
function susunUlangMenurutNama_(sh, header) {
  var semua = sh.getDataRange().getValues();
  var head = (semua[0] || []).map(function (x) { return String(x === null || x === undefined ? '' : x).trim(); });
  while (head.length && !head[head.length - 1]) head.pop();
  if (!bedaStruktur_(head, header).length) return { status: 'SUDAH', baris: 0, tambah: [], asing: [], ganda: [] };
  var asing = head.filter(function (h) { return h && header.indexOf(h) === -1; });
  var ganda = head.filter(function (h, i) { return h && head.indexOf(h) !== i; });
  if (asing.length || ganda.length || head.some(function (h) { return !h; })) return { status: 'BATAL', baris: 0, tambah: [], asing: asing, ganda: ganda };
  var data = semua.slice(1).filter(function (r) { return r.some(function (v) { return v !== '' && v !== null && v !== undefined; }); });
  var baru = [header.slice()].concat(data.map(function (r) {
    return header.map(function (h) { var i = head.indexOf(h); return i === -1 || r[i] === undefined || r[i] === null ? '' : r[i]; });
  }));
  var lebarLama = Math.max(semua[0] ? semua[0].length : 0, sh.getLastColumn());
  if (typeof sh.getMaxColumns === 'function' && sh.getMaxColumns() < header.length) sh.insertColumnsAfter(sh.getMaxColumns(), header.length - sh.getMaxColumns());
  sh.getRange(1, 1, baru.length, header.length).setValues(baru);
  if (lebarLama > header.length) {
    var sisa = lebarLama - header.length;
    sh.getRange(1, header.length + 1, baru.length, sisa).setValues(baru.map(function () { return new Array(sisa).fill(''); }));
  }
  return { status: 'OK', baris: data.length, tambah: header.filter(function (h) { return head.indexOf(h) === -1; }), asing: [], ganda: [] };
}

/**
 * BA kubikel: susun ulang Rekap_BA ke struktur terbaru (22 kolom kubikel / Konstruksi Sesudah disisipkan di tengah). Jalankan dari editor
 * Apps Script SESUDAH deploy kode baru (selama belum, simpan BA ditolak STRUKTUR_BERUBAH). Isi tetap; aman diulang.
 */
function ADMIN_rombakRekapBa() {
  pastikanPemilik_();
  var c = cfg_();
  if (!c.GARDU_SHEET_ID) { console.error('GARDU_SHEET_ID kosong'); return; }
  return denganLock_(function () {
    var sh = bukaSpreadsheet_(c.GARDU_SHEET_ID).getSheetByName('Rekap_BA');
    if (!sh) { console.error('Tab Rekap_BA tidak ada: jalankan ADMIN_siapkanSheetGardu'); return { status: 'TIDAK_ADA' }; }
    var r = susunUlangMenurutNama_(sh, REKAP_BA_HEADER_);
    if (r.status === 'SUDAH') console.log('Rekap_BA sudah sesuai struktur terbaru (' + REKAP_BA_HEADER_.length + ' kolom).');
    else if (r.status === 'BATAL') console.error('Rombak Rekap_BA DIBATALKAN (tidak ada yang ditulis): ' + (r.asing.length ? 'kolom tidak dikenal ' + r.asing.join(', ') + '; ' : '') + (r.ganda.length ? 'judul ganda ' + r.ganda.join(', ') + '; ' : '') + 'periksa judul kolom.');
    else console.log('Rekap_BA dirombak: ' + r.baris + ' baris, ' + REKAP_BA_HEADER_.length + ' kolom, kolom baru: ' + r.tambah.join(', ') + '. Isi tetap.');
    return r;
  });
}
