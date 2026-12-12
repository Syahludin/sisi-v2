/**
 * v1.0.38 API baca MySQL (Hostinger) untuk aksi baca berat (docs/rancangan-hybrid-mysql.md). Google Sheet tetap sumber
 * utama: kalau API ini gagal / belum diatur, pemanggil membaca lewat Apps Script seperti biasa.
 * Tiket bertanda dari Apps Script (getTiketApi, berlaku 15 menit) disimpan di memori saja dan diperbarui sebelum habis.
 */
import { GalatApi } from './api.js';

/** JSON kanonik (kunci objek diurutkan, rekursif). Sama persis dengan backend 0205_Mysql.js kanonMysql_. */
export function kanon(v) {
  const urut = (x) => (Array.isArray(x) ? x.map(urut)
    : x && typeof x === 'object' ? Object.keys(x).sort().reduce((o, k) => { o[k] = urut(x[k]); return o; }, {}) : x);
  return JSON.stringify(urut(v === undefined ? {} : v));
}

/**
 * Aksi yang bisa dibaca dari API baca: gangguan.php (salinan tabel) atau jawaban.php (v1.0.38 jawaban jadi Pengukuran
 * Gardu, disimpan Apps Script). Nilai = (data) -> boleh. getMaster hanya untuk modul gardu.
 */
const AKSI_BACA = {
  getHistoriGangguan: () => true,
  getRiwayatGardu: () => true,
  getHiGardu: () => true,
  getMaster: (d) => ['{"modul":["gardu"]}', '{"modul":["jaringan"]}'].includes(kanon(d)),
  getPetaTemuan: () => true,   // v1.0.50 Temuan Inspeksi
  getWoAdmin: () => true,
  // Review 8 Nov 2026: menu admin lain (jawaban jadi; gagal / BELUM_ADA = Apps Script seperti biasa)
  getRekapJenisTemuan: () => true,
  getCheckpoint: () => true,
  getCoverGardu: () => true,
  getDataAset: () => true,
  getJadwalPadam: () => true,
  getMasterJadwalPadam: () => true,
  getApprovalP0: () => true,
  getDaftarBaGardu: () => true,
  getBaGardu: () => true,
  getGudangStok: () => true,
  getSelisihGudang: () => true,
  getPemakaianGudang: () => true,
  getIzinMaterial: () => true,
  getWorkplanUp3: () => true,
  getGaspolUp3: () => true,
};
export const bolehBacaMysql = (action, data) => !!AKSI_BACA[action] && AKSI_BACA[action](data || {});

/**
 * Modul tiang di Hostinger (tiang.php, POST { action, data }): dipakai bila tiket bertanda tiang = true (TIANG_API_URL terisi di backend).
 * Selalu dari server (tanpa "langsung"): data MySQL tidak punya salinan basi seperti Sheet. Gagal = Apps Script seperti biasa.
 */
const AKSI_TIANG = new Set(['getVerifikasiTiang', 'getTiangJalur', 'getPetaTiang', 'getPetaKoordinatTiang', 'getSegmen', 'getMasterSwitching',
  'getAntrianTiang', 'getUsulNomorTiang', 'getFotoTiang', 'getTiangDataAwal',
  'getMasterTiang']);   // 9 Des 2026 (Ketua): master data dropdown di halaman Pengaturan (tiang.php)
export const bolehBacaTiang = (action) => AKSI_TIANG.has(action);

/** Tulis tiang (admin verifikasi dari website, 24 Nov 2026): hanya lewat Hostinger, satu aturan dengan HP; tanpa jalur mundur ke Apps Script. */
// 9 Des 2026 (Ketua): menulis master dropdown juga wajib lewat Hostinger (tanpa jalur mundur Apps Script)
const AKSI_TIANG_TULIS = new Set(['simpanVerifikasiTiang', 'simpanMasterTiang', 'aturUrutanMasterTiang', 'aktifMasterTiang']);
export const bolehTulisTiang = (action) => AKSI_TIANG_TULIS.has(action);

/** Aksi inspeksi.php dari website (Koreksi Data): hanya lewat Hostinger, tanpa jalur mundur ke Apps Script (modulnya tidak ada di sana). */
const AKSI_INSPEKSI = new Set(['getKoreksiTabel', 'cariKoreksi', 'getRiwayatKoreksi', 'simpanKoreksi', 'getDaftarFoto',
  'cekFkTemuanPeg', 'isiFkTemuanPeg',
  'getRekapLaporanInspeksi', 'getRekapTemuanInspeksi']);   // 10 Des 2026: Rekap Laporan Petugas bagian Hartek/Inspeksi + Rekap Temuan dari MySQL (lebih cepat; ROW tetap Apps Script)   // 9 Des 2026: lengkapi realisasi_id / header_id / tim_id temuan lama berkode PEG
export const bolehInspeksi = (action) => AKSI_INSPEKSI.has(action);

/**
 * 11 Des 2026 (Ketua): WO admin (Penerusan WO, Pindah Tim TO, WO Ganda) dari website. Data WO di Hostinger (MySQL) yang dibaca HP; Apps Script hanya menulis
 * ke Sheet salinan, jadi WO yang diteruskan dari web tidak pernah sampai ke tim. Tulis WAJIB lewat inspeksi.php (tanpa jalur mundur, sama dengan HP admin).
 * ubahTemuanWoAdmin / ubahPekerjaanWoAdmin belum punya padanan PHP: tetap Apps Script. Baca daftar WO dari Hostinger hanya untuk ADMIN / SUPER
 * (inspeksi.php menolak ADMIN_ES); gagal apa pun = jalur lama Apps Script.
 */
const AKSI_WO_TULIS = new Set(['teruskanWo', 'pindahWo', 'tarikWo', 'hapusWo', 'hapusPekerjaanWoAdmin', 'putuskanWoGanda']);
const AKSI_WO_BACA = new Set(['getWoAdmin', 'getWoPindah', 'getWoGanda', 'getPetaTemuan']);
export const bolehWoTulis = (action) => AKSI_WO_TULIS.has(action);
export const bolehWoBaca = (action, role) => AKSI_WO_BACA.has(action) && (role === 'ADMIN' || role === 'SUPER');

const SISA_MS = 60000;   // tiket diperbarui bila sisa < 1 menit
let tiket = null;        // { token (sesi), tiket, sampaiMs, tiang }
let diminta = null;      // { token, janji }: beberapa baca bersamaan = SATU getTiketApi

export function lupakanTiket() { tiket = null; diminta = null; }

/** Simpan tiket { tiket, sampai } yang sudah ada (mis. ikut jawaban cekSesi saat website dibuka). Salah bentuk = diabaikan. */
export function simpanTiket(token, d) {
  const sampaiMs = Date.parse(d && d.sampai);
  if (!d || typeof d.tiket !== 'string' || !Number.isFinite(sampaiMs)) return false;
  tiket = { token, tiket: d.tiket, sampaiMs, tiang: d.tiang === true, inspeksi: d.inspeksi === true };
  return true;
}

/** Tiket sesi ini bertanda inspeksi (INSPEKSI_API_URL terisi)? Dipanggil sesudah tiketBaca. */
export const inspeksiDiHostinger = (token) => !!(tiket && tiket.token === token && tiket.inspeksi);

/** Tiket sesi ini bertanda tiang di Hostinger (TIANG_API_URL terisi)? Dipanggil sesudah tiketBaca. */
export const tiangDiHostinger = (token) => !!(tiket && tiket.token === token && tiket.tiang);

/** Tiket untuk token sesi ini; minta baru lewat ambilTiket (getTiketApi) bila belum ada / hampir habis. */
export async function tiketBaca(token, ambilTiket, sekarang = Date.now()) {
  if (tiket && tiket.token === token && tiket.sampaiMs - sekarang > SISA_MS) return tiket.tiket;
  if (!diminta || diminta.token !== token) {
    const janji = (async () => {
      const d = await ambilTiket();
      if (!simpanTiket(token, d)) throw new GalatApi('JAWABAN_TIDAK_VALID');
      return d.tiket;
    })();
    diminta = { token, janji };
    janji.then(() => { if (diminta && diminta.janji === janji) diminta = null; }, () => { if (diminta && diminta.janji === janji) diminta = null; });
  }
  return diminta.janji;
}

/** URL GET aksi baca (data = parameter query, nilai kosong tidak dikirim). */
export function urlBaca(dasar, action, data = {}) {
  if (action !== 'getHistoriGangguan') return dasar + '/jawaban.php?aksi=' + encodeURIComponent(action) + '&data=' + encodeURIComponent(kanon(data));
  const q = new URLSearchParams();
  Object.keys(data || {}).sort().forEach((k) => { const v = data[k]; if (v !== undefined && v !== null && v !== '') q.set(k, String(v)); });
  const s = q.toString();
  return dasar + '/gangguan.php' + (s ? '?' + s : '');
}

/** Baca lewat API PHP. Hasil amplop sama dengan Apps Script ({ ok, data, waktu }). Gagal = GalatApi. */
export async function bacaMysql(dasar, action, data, tiketTeks, { batasMs = 30000 } = {}, fetchFn = globalThis.fetch) {
  const henti = new AbortController();
  const jam = setTimeout(() => henti.abort(), batasMs);
  let res;
  try {
    res = await fetchFn(urlBaca(dasar, action, data), {
      method: 'GET', headers: { 'X-SiSi-Tiket': tiketTeks }, cache: 'no-store', credentials: 'omit', signal: henti.signal,
    });
  } catch (e) {
    throw new GalatApi(e && e.name === 'AbortError' ? 'WAKTU_HABIS' : 'JARINGAN');
  } finally {
    clearTimeout(jam);
  }
  let j = null;
  try { j = await res.json(); } catch { j = null; }
  if (!j || typeof j !== 'object') throw new GalatApi(res && res.ok ? 'JAWABAN_TIDAK_VALID' : 'JARINGAN');
  if (j.ok !== true || !j.data) throw new GalatApi(typeof j.kode === 'string' && j.kode ? j.kode : 'KESALAHAN_SERVER');
  // belum pernah disinkron (tabel kosong) = jangan tampilkan kosong, baca dari Apps Script
  if (action === 'getHistoriGangguan' && !j.data.sinkron) throw new GalatApi('MYSQL_BELUM_SINKRON');
  return j;
}

/** POST tiang.php. Hasil amplop sama dengan Apps Script ({ ok, data }). Gagal = GalatApi (kode server bila ada). */
export const bacaTiang = (dasar, action, data, tiketTeks, opsi, fetchFn) => kirimPhp(dasar, 'tiang.php', action, data, tiketTeks, opsi, fetchFn);

/** POST inspeksi.php (Koreksi Data dst., hanya admin): sama dengan bacaTiang, berkas lain. */
export const bacaInspeksi = (dasar, action, data, tiketTeks, opsi, fetchFn) => kirimPhp(dasar, 'inspeksi.php', action, data, tiketTeks, opsi, fetchFn);

async function kirimPhp(dasar, berkas, action, data, tiketTeks, { batasMs = 30000 } = {}, fetchFn = globalThis.fetch) {
  const henti = new AbortController();
  const jam = setTimeout(() => henti.abort(), batasMs);
  let res;
  try {
    res = await fetchFn(dasar + '/' + berkas, {
      method: 'POST', headers: { 'X-SiSi-Tiket': tiketTeks, 'Content-Type': 'application/json' }, body: JSON.stringify({ action, data: data || {} }),
      cache: 'no-store', credentials: 'omit', signal: henti.signal,
    });
  } catch (e) {
    throw new GalatApi(e && e.name === 'AbortError' ? 'WAKTU_HABIS' : 'JARINGAN');
  } finally {
    clearTimeout(jam);
  }
  let j = null;
  try { j = await res.json(); } catch { j = null; }
  if (!j || typeof j !== 'object') throw new GalatApi(res && res.ok ? 'JAWABAN_TIDAK_VALID' : 'JARINGAN');
  if (j.ok !== true || !j.data) {
    const galat = Array.isArray(j.galat) ? j.galat : [];   // 422: semua masalah isian sekaligus ({ field, pesan })
    const e = new GalatApi(typeof j.kode === 'string' && j.kode ? j.kode : 'KESALAHAN_SERVER', galat[0]?.field);
    if (galat.length) e.galat = galat;
    throw e;
  }
  return j;
}

/**
 * Unduh berkas dari inspeksi.php (ZIP foto, CSV): POST { action, data } -> { blob, nama (dari Content-Disposition) }.
 * Gagal = GalatApi (kode server bila jawabannya JSON galat, selain itu JARINGAN / WAKTU_HABIS).
 */
export async function unduhInspeksi(dasar, action, data, tiketTeks, { batasMs = 300000 } = {}, fetchFn = globalThis.fetch) {
  const henti = new AbortController();
  const jam = setTimeout(() => henti.abort(), batasMs);
  try {
    let res;
    try {
      res = await fetchFn(dasar + '/inspeksi.php', {
        method: 'POST', headers: { 'X-SiSi-Tiket': tiketTeks, 'Content-Type': 'application/json' }, body: JSON.stringify({ action, data: data || {} }),
        cache: 'no-store', credentials: 'omit', signal: henti.signal,
      });
    } catch (e) {
      throw new GalatApi(e && e.name === 'AbortError' ? 'WAKTU_HABIS' : 'JARINGAN');
    }
    if (!res.ok) {
      let j = null;
      try { j = await res.json(); } catch { j = null; }
      throw new GalatApi(j && typeof j.kode === 'string' && j.kode ? j.kode : 'JARINGAN');
    }
    const h = res.headers.get('content-disposition') || '';
    const m = /filename="?([^";]+)"?/i.exec(h);
    return { blob: await res.blob(), nama: m ? m[1] : 'unduhan' };
  } finally {
    clearTimeout(jam);
  }
}
