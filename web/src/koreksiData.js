/**
 * Koreksi Data (menu OPS_KOREKSI_DATA, admin): logika murni (diuji di test/koreksiData.test.js).
 * Data: getKoreksiTabel, cariKoreksi, simpanKoreksi, getRiwayatKoreksi (inspeksi.php; server menegakkan ulang semua aturan).
 */

export const MENU_KOREKSI = 'OPS_KOREKSI_DATA';
export const ALASAN_MIN = 5;
/** Kolom yang wajib terisi (server menolak dikosongkan). */
const WAJIB = ['status', 'tanggal', 'tim'];   // tim_id tidak dikoreksi lewat layar: server mengikutkannya dari nama tim

export const NAMA_TABEL = {
  ins_hartek_header: 'Hartek · Laporan Utama', ins_hartek_penyulanggardu: 'Hartek · Penyulang / Gardu', ins_hartek_pekerjaan: 'Hartek · Pekerjaan',
  ins_hartek_material: 'Hartek · Material', ins_hartek_grounding: 'Hartek · Grounding', ins_hartek_pemerataanbeban: 'Hartek · Pemerataan Beban',
  ins_jar_header: 'Inspeksi Jaringan · Laporan Utama', ins_jar_realisasi: 'Inspeksi Jaringan · Realisasi',
  ins_tiang: 'Inspeksi Jaringan · Tiang', ins_tiang_item: 'Inspeksi Jaringan · Item Papan Periksa', ins_tiang_suhu: 'Inspeksi Jaringan · Suhu Tier 2',
  ins_du_header: 'Inspeksi Gardu · Laporan Utama', ins_du_realisasi: 'Inspeksi Gardu · Realisasi', ins_du_pengukuran: 'Inspeksi Gardu · Pengukuran',
  ins_temuan: 'Temuan Inspeksi', ins_tindak_lanjut: 'Pekerjaan WO', ins_wo_riwayat: 'Riwayat Penugasan WO', ins_wo_ganda: 'WO Ganda',
};
export const LABEL_KOLOM = {
  status: 'Status', tanggal: 'Tanggal', penyulang: 'Penyulang', section: 'Section', no_gardu: 'No Gardu', jumlah: 'Jumlah', jumlah_pekerjaan: 'Jumlah pekerjaan',
  koordinat: 'Koordinat', deskripsi: 'Deskripsi', tim: 'Tim', tier: 'Tier',
};
export const namaTabel = (n) => NAMA_TABEL[n] || n;
export const labelKolom = (k) => LABEL_KOLOM[k] || k;

const teks = (v) => (v === null || v === undefined ? '' : String(v));

/** Isian awal form dari baris: tiap kolom boleh = teks nilainya. */
export const isianDari = (baris, kolomBoleh) => Object.fromEntries((kolomBoleh || []).map((k) => [k, teks(baris && baris[k])]));

const angkaSama = (a, b) => a !== '' && b !== '' && Number.isFinite(Number(a)) && Number.isFinite(Number(b)) && Number(a) === Number(b);

/** Hanya kolom yang BERUBAH dari baris asli (perbandingan teks terpotong; angka dibandingkan sebagai angka). */
export function bentukPerubahan(baris, isian, kolomBoleh) {
  const hasil = {};
  (kolomBoleh || []).forEach((k) => {
    if (!isian || !(k in isian)) return;
    const baru = teks(isian[k]).trim(), lama = teks(baris && baris[k]).trim();
    if (baru !== lama && !angkaSama(baru, lama)) hasil[k] = baru;
  });
  return hasil;
}

/** Galat per kolom + alasan sebelum kirim (server memeriksa ulang). */
export function cekKoreksi(perubahan, alasan) {
  const g = {};
  Object.keys(perubahan || {}).forEach((k) => {
    const v = teks(perubahan[k]).trim();
    if (!v) { if (WAJIB.includes(k)) g[k] = 'Tidak boleh dikosongkan.'; return; }
    if (k === 'tanggal' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) g[k] = 'Format tanggal YYYY-MM-DD.';
    if ((k === 'jumlah' || k === 'jumlah_pekerjaan') && !(Number(v.replace(',', '.')) >= 0)) g[k] = 'Isi angka 0 atau lebih.';
    if (k === 'koordinat' && !/^-?\d{1,3}(\.\d+)?\s*,\s*-?\d{1,3}(\.\d+)?$/.test(v)) g[k] = 'Format: lat, lng (mis. -2.9, 106.5).';
  });
  if (!Object.keys(perubahan || {}).length) g.perubahan = 'Belum ada kolom yang diubah.';
  if (teks(alasan).trim().length < ALASAN_MIN) g.alasan = 'Alasan wajib, minimal ' + ALASAN_MIN + ' karakter.';
  return g;
}

/** Isi permintaan simpanKoreksi: hanya kolom yang berubah (angka dikirim sebagai angka). */
export function payloadKoreksi({ tabel, kunci, revision, perubahan, alasan }) {
  const p = {};
  Object.keys(perubahan || {}).forEach((k) => {
    const v = teks(perubahan[k]).trim();
    p[k] = (k === 'jumlah' || k === 'jumlah_pekerjaan') && v !== '' ? Number(v.replace(',', '.')) : v;
  });
  return { tabel, kunci, revision: Number(revision) || 0, perubahan: p, alasan: teks(alasan).trim() };
}

export const jumlahHalaman = (total, per) => Math.max(1, Math.ceil((Number(total) || 0) / (Number(per) || 20)));

/** Judul + keterangan kartu baris: kode (kolom kode_* pertama, selain itu kunci) dan lokasi / tanggal / status. */
export function ringkasBaris(baris, kunciKolom) {
  const kodeKolom = Object.keys(baris || {}).find((k) => k.startsWith('kode_') && teks(baris[k]));
  const judul = teks(baris[kodeKolom]) || teks(baris[kunciKolom]);
  const lokasi = [baris.penyulang, baris.section, baris.no_gardu ? 'Gardu ' + baris.no_gardu : ''].map((v) => teks(v).trim()).filter(Boolean).join(' · ');
  const tgl = teks(baris.tanggal).slice(0, 10);
  const sub = [lokasi, tgl, teks(baris.status)].filter(Boolean).join(' · ');
  return { judul, sub };
}

/** Nilai riwayat (lama / baru) untuk tampilan: kosong = '(kosong)'. */
export const tampilNilai = (v) => (teks(v) === '' ? '(kosong)' : teks(v));
