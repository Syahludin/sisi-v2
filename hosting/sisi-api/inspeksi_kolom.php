<?php
/**
 * DIHASILKAN oleh backend/scripts/inspeksi-kolom.js dari header tab Apps Script (0701_Hartek.js, 0703_InsJar.js, 0704_InsDu.js). Jangan diedit tangan.
 * Urutan kolom = header tab tanpa kolom 'nomor' (diganti kolom urut di skema).
 */
declare(strict_types=1);

const INSPEKSI_KOLOM = [
    'ins_hartek_header' => ['kode_header', 'ulp', 'hari', 'tanggal', 'tim', 'koordinat_awal', 'koordinat_akhir', 'km_awal', 'km_akhir', 'kendala', 'wa_text', 'timestamp', 'input_by', 'timestamp_update', 'header_id', 'tim_id', 'status', 'revision', 'dibuat_oleh', 'waktu_perangkat', 'diubah_oleh'],
    'ins_hartek_penyulanggardu' => ['kode_header', 'kode_pg', 'tanggal', 'hari', 'ulp', 'jenis_pekerjaan', 'penyulang', 'section', 'no_gardu', 'daerah', 'jumlah_gawang', 'koordinat', 'header_id', 'pg_id', 'gardu_id', 'tim_id', 'dibuat_oleh', 'diubah_oleh', 'timestamp', 'timestamp_update', 'revision'],
    'ins_hartek_pekerjaan' => ['kode_header', 'kode_pg', 'kode_pekerjaan', 'tanggal', 'hari', 'ulp', 'jenis_pekerjaan', 'penyulang', 'section', 'no_gardu', 'pekerjaan', 'jumlah_pekerjaan', 'satuan_pekerjaan', 'kolom_gaspol', 'pekerjaan_id', 'jenis_id', 'pg_id', 'header_id', 'tim_id', 'dibuat_oleh', 'diubah_oleh', 'timestamp', 'timestamp_update', 'revision'],
    'ins_hartek_material' => ['kode_header', 'kode_pekerjaan', 'kode_material', 'tanggal', 'material', 'jumlah', 'satuan', 'kepemilikan', 'material_id', 'master_material_id', 'pekerjaan_id', 'pg_id', 'header_id', 'tim_id', 'dibuat_oleh', 'diubah_oleh', 'timestamp', 'timestamp_update', 'revision'],
    'ins_hartek_grounding' => ['kode_header', 'kode_pg', 'kode_pekerjaan', 'kode_grounding', 'tanggal', 'jenis_peralatan', 'nama_peralatan', 'kondisi_tanah', 'hasil_sebelum', 'hasil_sesudah', 'foto_sebelum_file_id', 'foto_sebelum_link', 'foto_sesudah_file_id', 'foto_sesudah_link', 'grounding_id', 'pekerjaan_id', 'pg_id', 'header_id', 'tim_id', 'dibuat_oleh', 'diubah_oleh', 'timestamp', 'timestamp_update', 'revision'],
    'ins_hartek_pemerataanbeban' => ['kode_header', 'kode_pg', 'kode_pekerjaan', 'kode_pemerataan', 'tanggal', 'penyulang', 'section', 'no_gardu', 'alamat', 'seb_r', 'seb_s', 'seb_t', 'ses_r', 'ses_s', 'ses_t', 'foto_arus_r_sebelum_file_id', 'foto_arus_r_sebelum_link', 'foto_arus_s_sebelum_file_id', 'foto_arus_s_sebelum_link', 'foto_arus_t_sebelum_file_id', 'foto_arus_t_sebelum_link', 'foto_arus_r_sesudah_file_id', 'foto_arus_r_sesudah_link', 'foto_arus_s_sesudah_file_id', 'foto_arus_s_sesudah_link', 'foto_arus_t_sesudah_file_id', 'foto_arus_t_sesudah_link', 'pemerataan_id', 'pekerjaan_id', 'pg_id', 'header_id', 'tim_id', 'dibuat_oleh', 'diubah_oleh', 'timestamp', 'timestamp_update', 'revision'],
    'ins_jar_header' => ['kode_header', 'ulp', 'hari', 'tanggal', 'tim', 'koordinat_awal', 'koordinat_akhir', 'km_awal', 'km_akhir', 'kendala', 'wa_text', 'timestamp', 'input_by', 'timestamp_update', 'header_id', 'tim_id', 'status', 'revision', 'dibuat_oleh', 'waktu_perangkat', 'diubah_oleh', 'tier'],
    'ins_jar_realisasi' => ['kode_header', 'kode_realisasi', 'tanggal', 'hari', 'ulp', 'tim', 'penyulang', 'tier', 'section', 'total_tiang', 'jumlah_temuan', 'realisasi_id', 'header_id', 'tim_id', 'dibuat_oleh', 'diubah_oleh', 'timestamp', 'timestamp_update', 'revision', 'panjang_km', 'metode_panjang', 'status_panjang', 'tiang_awal_id', 'tiang_akhir_id', 'km_awal', 'km_akhir', 'kendala', 'ditutup_pada'],
    'ins_tiang' => ['kode_header', 'kode_realisasi', 'kode_tiang_realisasi', 'tanggal', 'jam', 'hari', 'ulp', 'tim', 'penyulang', 'tier', 'section', 'segmen', 'nomor_tiang', 'urutan_jalur', 'urutan_inspeksi', 'hasil', 'ada_temuan', 'jumlah_temuan', 'jumlah_item_baik', 'jumlah_item_temuan', 'jumlah_item_tidak_dicek', 'keterangan', 'alasan_tidak_ditemukan', 'lat', 'lng', 'akurasi_m', 'sumber_koordinat', 'foto_tiang_file_id', 'foto_tiang_link', 'foto_kepala_file_id', 'foto_kepala_link', 'penghubung', 'status_verifikasi_tiang', 'ada_perubahan_data', 'induk_tiang_id', 'induk_status', 'jumlah_titik_suhu', 'jumlah_waspada', 'jumlah_kritis', 'beban_a', 'tanpa_sambungan', 'alat_ukur', 'arrester_diukur', 'switching_diukur', 'dibuat_oleh', 'diubah_oleh', 'timestamp', 'timestamp_update', 'revision', 'tiang_realisasi_id', 'tiang_id', 'realisasi_id', 'header_id', 'tim_id', 'section_id', 'segmen_id'],
    'ins_tiang_item' => ['kode_tiang_realisasi', 'item_id', 'label', 'kelompok', 'fasa', 'status', 'keterangan', 'jumlah_temuan_baru', 'jumlah_temuan_terbuka', 'dibuat_oleh', 'diubah_oleh', 'timestamp', 'timestamp_update', 'revision', 'item_realisasi_id', 'tiang_realisasi_id', 'tiang_id', 'realisasi_id'],
    'ins_tiang_suhu' => ['kode_suhu', 'kode_tiang_realisasi', 'tanggal', 'jam_ukur', 'tim', 'penyulang', 'section', 'segmen', 'nomor_tiang', 'lokasi', 'gawang_dari', 'gawang_ke', 'jarak_dari_tiang_m', 'komponen', 'jenis_sambungan', 'titik_ke', 'fasa', 'suhu_c', 'acuan_c', 'sumber_acuan', 'dt_c', 'status', 'dt_waspada_c', 'dt_kritis_c', 'jenis_temuan_id', 'foto_thermal_file_id', 'foto_thermal_link', 'sumber_temuan', 'dibuat_oleh', 'diubah_oleh', 'timestamp', 'timestamp_update', 'revision', 'suhu_id', 'tiang_realisasi_id', 'tiang_id', 'realisasi_id', 'temuan_id', 'batas_id', 'jenis_sambungan_id'],
    'ins_du_header' => ['kode_header', 'ulp', 'hari', 'tanggal', 'tim', 'koordinat_awal', 'koordinat_akhir', 'km_awal', 'km_akhir', 'kendala', 'wa_text', 'timestamp', 'input_by', 'timestamp_update', 'header_id', 'tim_id', 'status', 'revision', 'dibuat_oleh', 'waktu_perangkat', 'diubah_oleh'],
    'ins_du_realisasi' => ['kode_header', 'kode_realisasi', 'tanggal', 'hari', 'ulp', 'tim', 'no_gardu', 'penyulang', 'section', 'alamat', 'kapasitas_kva', 'merk_trafo', 'tier', 'status_ukur', 'jumlah_temuan', 'jumlah_temuan_lanjutan', 'realisasi_id', 'header_id', 'tim_id', 'gardu_id', 'section_id', 'dibuat_oleh', 'diubah_oleh', 'timestamp', 'timestamp_update', 'revision'],
    'ins_du_pengukuran' => ['kode_realisasi', 'kode_pengukuran', 'tanggal', 'no_gardu', 'kapasitas_kva', 'lwbp_waktu', 'lwbp_tegangan_rs', 'lwbp_tegangan_rt', 'lwbp_tegangan_st', 'lwbp_tegangan_rn', 'lwbp_tegangan_sn', 'lwbp_tegangan_tn', 'lwbp_beban_r', 'lwbp_beban_s', 'lwbp_beban_t', 'lwbp_beban_n', 'lwbp_pembebanan_kva', 'lwbp_persentase_beban', 'lwbp_kategori_beban', 'lwbp_ketidakseimbangan', 'wbp_waktu', 'wbp_tegangan_rs', 'wbp_tegangan_rt', 'wbp_tegangan_st', 'wbp_tegangan_rn', 'wbp_tegangan_sn', 'wbp_tegangan_tn', 'wbp_beban_r', 'wbp_beban_s', 'wbp_beban_t', 'wbp_beban_n', 'wbp_pembebanan_kva', 'wbp_persentase_beban', 'wbp_kategori_beban', 'wbp_ketidakseimbangan', 'cover_fco_atas', 'cover_fco_bawah', 'cover_bushing_tm', 'cover_bushing_tr', 'cover_arrester', 'jumperan_atas', 'jumperan_bawah', 'catatan', 'pengukuran_id', 'realisasi_id', 'header_id', 'tim_id', 'gardu_id', 'dibuat_oleh', 'diubah_oleh', 'timestamp', 'timestamp_update', 'revision'],
    'ins_temuan' => ['kode_header', 'kode_realisasi', 'kode_temuan', 'tanggal', 'hari', 'ulp', 'tim', 'objek_inspeksi', 'tier_inspeksi', 'penyulang', 'tier', 'section', 'segmen', 'nomor_tiang', 'no_gardu', 'jenis_temuan', 'deskripsi', 'koordinat', 'lat', 'lng', 'foto_temuan_file_id', 'foto_temuan_link', 'foto_tiang_file_id', 'foto_tiang_link', 'status', 'sumber', 'temuan_id', 'jenis_temuan_id', 'section_id', 'realisasi_id', 'header_id', 'tim_id', 'gardu_id', 'temuan_asal_id', 'belum_diperbaiki', 'status_wo', 'tim_tindak_lanjut', 'jenis_tim_tindak_lanjut', 'catatan_admin', 'diteruskan_oleh', 'waktu_diteruskan', 'dimulai_oleh', 'waktu_mulai', 'tindak_lanjut', 'jumlah_pekerjaan', 'diselesaikan_oleh', 'waktu_selesai', 'tim_tindak_lanjut_id', 'dibuat_oleh', 'diubah_oleh', 'timestamp', 'timestamp_update', 'revision', 'c4a_id', 'uniqueid', 'keterangan_tindak_lanjut', 'item_id', 'jumlah', 'tiang_id', 'tiang_realisasi_id', 'fasa', 'tingkat_suhu', 'suhu_id', 'foto_tl_sebelum_path', 'foto_tl_pekerjaan_path', 'foto_tl_sesudah_path'],
    'ins_tindak_lanjut' => ['kode_temuan', 'kode_tl', 'tanggal', 'tim', 'jenis_tim', 'objek_inspeksi', 'penyulang', 'section', 'no_gardu', 'pekerjaan', 'pekerjaan_lainnya', 'jumlah', 'satuan', 'diameter', 'nomor_tiang', 'koordinat', 'lat', 'lng', 'catatan', 'foto_sebelum_file_id', 'foto_sebelum_link', 'foto_pekerjaan_file_id', 'foto_pekerjaan_link', 'foto_sesudah_file_id', 'foto_sesudah_link', 'foto_meta', 'status', 'kode_realisasi_modul', 'tl_id', 'temuan_id', 'tim_id', 'jenis_id', 'section_id', 'realisasi_modul_id', 'rincian', 'dibuat_oleh', 'diubah_oleh', 'timestamp', 'timestamp_update', 'revision'],
    'ins_wo_riwayat' => ['kode_temuan', 'tim', 'jenis_tim', 'aksi', 'waktu', 'oleh', 'riwayat_id', 'temuan_id', 'tim_id', 'dibuat_oleh', 'diubah_oleh', 'timestamp', 'timestamp_update', 'revision'],
    'ins_wo_ganda' => ['kode_temuan', 'tim', 'jenis_tim', 'status', 'waktu_klaim', 'diklaim_oleh', 'waktu_siap', 'diputuskan_oleh', 'waktu_putusan', 'catatan', 'ganda_id', 'temuan_id', 'tim_id', 'dibuat_oleh', 'diubah_oleh', 'timestamp', 'timestamp_update', 'revision'],
];

/** Kunci utama (satu kolom id) tiap tabel. */
const INSPEKSI_KUNCI = [
    'ins_hartek_header' => 'header_id',
    'ins_hartek_penyulanggardu' => 'pg_id',
    'ins_hartek_pekerjaan' => 'pekerjaan_id',
    'ins_hartek_material' => 'material_id',
    'ins_hartek_grounding' => 'grounding_id',
    'ins_hartek_pemerataanbeban' => 'pemerataan_id',
    'ins_jar_header' => 'header_id',
    'ins_jar_realisasi' => 'realisasi_id',
    'ins_tiang' => 'tiang_realisasi_id',
    'ins_tiang_item' => 'item_realisasi_id',
    'ins_tiang_suhu' => 'suhu_id',
    'ins_du_header' => 'header_id',
    'ins_du_realisasi' => 'realisasi_id',
    'ins_du_pengukuran' => 'pengukuran_id',
    'ins_temuan' => 'temuan_id',
    'ins_tindak_lanjut' => 'tl_id',
    'ins_wo_riwayat' => 'riwayat_id',
    'ins_wo_ganda' => 'ganda_id',
];
