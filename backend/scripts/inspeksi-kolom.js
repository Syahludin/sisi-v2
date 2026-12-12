/**
 * Membuat hosting/sisi-api/inspeksi_kolom.php dari header tab Apps Script (sumber kebenaran: 0701_Hartek.js, 0703_InsJar.js, 0704_InsDu.js).
 * Jalankan ulang bila header tab berubah: node backend/scripts/inspeksi-kolom.js
 * Tes tests/inspeksi-php.test.js membandingkan kolom tabel hasilnya dengan header tab, jadi file yang basi terdeteksi.
 */
const fs = require('fs');
const path = require('path');
const { buatKonteks } = require('../../tests/harness');

const g = buatKonteks({});
const du = g.headerInsDu_();
const TABEL = {
  ins_hartek_header: [g.HARTEK_HEADER_.db_Hartek_Header, 'header_id'],
  ins_hartek_penyulanggardu: [g.HARTEK_HEADER_.db_Hartek_PenyulangGardu, 'pg_id'],
  ins_hartek_pekerjaan: [g.HARTEK_HEADER_.db_Hartek_Pekerjaan, 'pekerjaan_id'],
  ins_hartek_material: [g.HARTEK_HEADER_.db_Hartek_Material, 'material_id'],
  ins_hartek_grounding: [g.HARTEK_HEADER_.db_Hartek_Grounding, 'grounding_id'],
  ins_hartek_pemerataanbeban: [g.HARTEK_HEADER_.db_Hartek_PemerataanBeban, 'pemerataan_id'],
  ins_jar_header: [g.INSJAR_HEADER_.insjar_header, 'header_id'],
  ins_jar_realisasi: [g.INSJAR_HEADER_.insjar_realisasi, 'realisasi_id'],
  ins_tiang: [g.INSJAR_HEADER_.insjar_tiang, 'tiang_realisasi_id'],
  ins_tiang_item: [g.INSJAR_HEADER_.insjar_tiang_item, 'item_realisasi_id'],
  ins_tiang_suhu: [g.INSJAR_HEADER_.insjar_tiang_suhu, 'suhu_id'],
  ins_du_header: [du.db_insdu_header, 'header_id'],
  ins_du_realisasi: [du.db_insdu_realisasi, 'realisasi_id'],
  ins_du_pengukuran: [du.db_insdu_pengukuran, 'pengukuran_id'],
  ins_temuan: [g.TEMUAN_HEADER_.db_temuan_inspeksi, 'temuan_id'],
  ins_tindak_lanjut: [g.TEMUAN_HEADER_.db_temuan_tindak_lanjut, 'tl_id'],
  ins_wo_riwayat: [g.TEMUAN_HEADER_.db_wo_riwayat, 'riwayat_id'],
  ins_wo_ganda: [g.TEMUAN_HEADER_.db_wo_ganda, 'ganda_id'],
};

const kolom = Object.entries(TABEL).map(([t, [h]]) => `    '${t}' => [${Array.from(h).filter((k) => k !== 'nomor').map((k) => `'${k}'`).join(', ')}],`);
const kunci = Object.entries(TABEL).map(([t, [, k]]) => `    '${t}' => '${k}',`);
const isi = `<?php
/**
 * DIHASILKAN oleh backend/scripts/inspeksi-kolom.js dari header tab Apps Script (0701_Hartek.js, 0703_InsJar.js, 0704_InsDu.js). Jangan diedit tangan.
 * Urutan kolom = header tab tanpa kolom 'nomor' (diganti kolom urut di skema).
 */
declare(strict_types=1);

const INSPEKSI_KOLOM = [
${kolom.join('\n')}
];

/** Kunci utama (satu kolom id) tiap tabel. */
const INSPEKSI_KUNCI = [
${kunci.join('\n')}
];
`;
fs.writeFileSync(path.join(__dirname, '..', '..', 'hosting', 'sisi-api', 'inspeksi_kolom.php'), isi);
console.log('inspeksi_kolom.php: ' + Object.keys(TABEL).length + ' tabel');
