/**
 * Verifikasi Tiang + Segmen (menu OPS_VERIFIKASI_TIANG, ADMIN / SUPER): logika murni (diuji di test/tiang.test.js).
 * Mirror HP (mobile/lib/features/tiang/tiang_model.dart). Data: getVerifikasiTiang (jalur), getSegmen.
 */

export const MENU_TIANG = 'OPS_VERIFIKASI_TIANG';

export const AWAL_SEGMEN = [['GI', 'GI'], ['SWITCHING', 'Switching'], ['GARDU', 'Gardu'], ['PERCABANGAN', 'Percabangan'], ['UJUNG_KABEL', 'Ujung Kabel (Tiang Naik/Turun)']];
export const AKHIR_SEGMEN = [['SWITCHING', 'Switching'], ['GARDU', 'Gardu'], ['PERCABANGAN', 'Percabangan'], ['UJUNG_KABEL', 'Ujung Kabel (Tiang Naik/Turun)'], ['UJUNG', 'Ujung']];
/** Segmen seragam: udara (berisi tiang) atau kabel tanah (tanpa tiang; data kabel di segmen). */
export const JENIS_SEGMEN = [['UDARA', 'Udara (SUTM)'], ['KABEL_TANAH', 'Kabel Tanah (SKTM)']];
/** Jenis kabel tanah dari data aset ITB (kategori SKTM). */
export const JENIS_KABEL_TANAH = [['N2XSEBY - 1 CORE', 'N2XSEBY - 1 CORE'], ['NA2XSEYBY - 3 CORE', 'NA2XSEYBY - 3 CORE']];
export const kabelTanah = (s) => s?.jenisSegmen === 'KABEL_TANAH';

const teks = (v) => (v === null || v === undefined ? '' : String(v).trim());

/** Selesai = terverifikasi + tidak ditemukan; persen bulat. */
export const selesaiJalur = (j) => (j.terverifikasi || 0) + (j.tidakDitemukan || 0);
export const persenJalur = (j) => (j.jumlah ? Math.round((selesaiJalur(j) * 100) / j.jumlah) : 0);

/** Total semua jalur. */
export function totalJalur(jalur) {
  const t = { jumlah: 0, terverifikasi: 0, perluDilengkapi: 0, perluPerbaikan: 0, tidakDitemukan: 0, bertanda: 0 };
  (jalur || []).forEach((j) => Object.keys(t).forEach((k) => { t[k] += j[k] || 0; }));
  return t;
}

/** Saring + urut segmen: penyulang ('' = semua), nonaktif disembunyikan kecuali diminta; urut penyulang lalu urutan. */
export const saringSegmen = (daftar, { penyulang = '', nonaktif = false } = {}) => (daftar || [])
  .filter((s) => (nonaktif || s.aktif) && (!penyulang || s.penyulang === penyulang))
  .sort((a, b) => a.penyulang.localeCompare(b.penyulang) || (a.urutan || 0) - (b.urutan || 0) || a.nama.localeCompare(b.nama));

export const isianSegmenBaru = (penyulang = '') => ({
  segmenId: '', revision: null, nama: '', penyulang, sectionId: '', urutan: '', indukSegmenId: '', awalJenis: 'SWITCHING', awalNama: '',
  awalSwitchingId: '', akhirJenis: 'GARDU', akhirNama: '', akhirSwitchingId: '', segmenItb: '', catatan: '', aktif: true,
  jenisSegmen: 'UDARA', jenisKabel: '', ukuranMm2: '', panjangKabelM: '', penghantarId: '',
});

const angkaKeTeks = (v) => (v === null || v === undefined ? '' : String(v));
export const isianSegmenDari = (s) => ({
  ...isianSegmenBaru(), ...s, urutan: angkaKeTeks(s.urutan), ukuranMm2: angkaKeTeks(s.ukuranMm2), panjangKabelM: angkaKeTeks(s.panjangKabelM),
  jenisSegmen: s.jenisSegmen || 'UDARA',
});

/** Galat per kolom sebelum kirim (server memeriksa ulang). */
export function cekSegmen(i, jaringan) {
  const g = {};
  if (!teks(i.nama)) g.nama = 'Nama segmen wajib diisi.';
  if (!(jaringan || []).some((x) => x.penyulang === i.penyulang)) g.penyulang = 'Pilih penyulang.';
  if (!(jaringan || []).some((x) => x.sectionId === i.sectionId && x.penyulang === i.penyulang)) g.sectionId = 'Pilih section milik penyulang ini.';
  if (!teks(i.awalNama)) g.awalNama = 'Nama titik awal wajib diisi.';
  if (!teks(i.akhirNama)) g.akhirNama = 'Nama titik akhir wajib diisi.';
  if (teks(i.urutan) && !/^\d+$/.test(teks(i.urutan))) g.urutan = 'Isi angka bulat.';
  if (kabelTanah(i)) {
    if (teks(i.ukuranMm2) && !(Number(teks(i.ukuranMm2).replace(',', '.')) > 0)) g.ukuranMm2 = 'Isi angka lebih dari 0.';
    if (teks(i.panjangKabelM) && !(Number(teks(i.panjangKabelM).replace(',', '.')) > 0)) g.panjangKabelM = 'Isi angka lebih dari 0.';
  }
  return g;
}

/** Isian -> payload simpanSegmen (kolom kosong tidak dikirim; switching batas hanya bila jenisnya SWITCHING). */
export function payloadSegmen(i) {
  const p = {};
  ['nama', 'penyulang', 'sectionId', 'indukSegmenId', 'awalJenis', 'awalNama', 'akhirJenis', 'akhirNama', 'segmenItb', 'catatan']
    .forEach((k) => { if (teks(i[k])) p[k] = teks(i[k]); });
  if (i.awalJenis === 'SWITCHING' && teks(i.awalSwitchingId)) p.awalSwitchingId = teks(i.awalSwitchingId);
  if (i.akhirJenis === 'SWITCHING' && teks(i.akhirSwitchingId)) p.akhirSwitchingId = teks(i.akhirSwitchingId);
  if (teks(i.urutan)) p.urutan = Number(teks(i.urutan));
  p.jenisSegmen = kabelTanah(i) ? 'KABEL_TANAH' : 'UDARA';
  if (kabelTanah(i)) {
    if (teks(i.jenisKabel)) p.jenisKabel = teks(i.jenisKabel);
    if (teks(i.ukuranMm2)) p.ukuranMm2 = Number(teks(i.ukuranMm2).replace(',', '.'));
    if (teks(i.panjangKabelM)) p.panjangKabelM = Number(teks(i.panjangKabelM).replace(',', '.'));
    if (teks(i.penghantarId)) p.penghantarId = teks(i.penghantarId);
  }
  if (i.segmenId) { p.segmenId = i.segmenId; p.revision = i.revision; p.aktif = !!i.aktif; }
  return p;
}

/** Status satu tiang untuk tampilan web: kunci saringan, label, kelas lencana k-status (ok / draf / tolak / belum). Mirror Tiang.statusTampil HP. */
export function statusTiang(t) {
  const s = t?.statusVerifikasi || 'BELUM';
  if (s === 'TERVERIFIKASI') return (t.kurang || []).length ? { kunci: 'DILENGKAPI', label: 'Perlu Dilengkapi', kelas: 'draf' } : { kunci: 'TERVERIFIKASI', label: 'Terverifikasi', kelas: 'ok' };
  if (s === 'DATA_AWAL') return { kunci: 'DATA_AWAL', label: 'Menunggu Verifikasi', kelas: 'draf' };
  if (s === 'PERLU_PERBAIKAN') return { kunci: 'PERLU_PERBAIKAN', label: 'Perlu Perbaikan', kelas: 'tolak' };
  if (s === 'TIDAK_DITEMUKAN') return { kunci: 'TIDAK_DITEMUKAN', label: 'Tidak Ditemukan', kelas: 'belum' };
  return { kunci: 'BELUM', label: 'Belum Diverifikasi', kelas: 'belum' };
}

/** Pilihan saringan rincian jalur ('' = semua, CEK = bertanda cek). */
export const SARING_TIANG = [['', 'Semua'], ['BELUM', 'Belum'], ['DATA_AWAL', 'Menunggu Verifikasi'], ['TERVERIFIKASI', 'Terverifikasi'], ['DILENGKAPI', 'Perlu Dilengkapi'],
  ['PERLU_PERBAIKAN', 'Perlu Perbaikan'], ['TIDAK_DITEMUKAN', 'Tidak Ditemukan'], ['CEK', 'Bertanda Cek']];

const cocokStatus = (t, status) => !status || (status === 'CEK' ? !!teks(t.tandaCek) : statusTiang(t).kunci === status);

/** Saring tiang satu jalur menurut status dan teks cari (nama / id), urut nama. */
export const saringTiang = (daftar, { status = '', cari = '' } = {}) => {
  const q = teks(cari).toLowerCase();
  return (daftar || [])
    .filter((t) => cocokStatus(t, status) && (!q || teks(t.nama).toLowerCase().includes(q) || teks(t.tiangId).toLowerCase().includes(q)))
    .sort((a, b) => teks(a.nama).localeCompare(teks(b.nama), 'id', { numeric: true }));
};

/** Jumlah tiang per pilihan saringan (untuk angka di chip). */
export const hitungStatusTiang = (daftar) => Object.fromEntries(SARING_TIANG.map(([k]) => [k, (daftar || []).filter((t) => cocokStatus(t, k)).length]));

/** Baris KPI zona hijau Verifikasi Tiang (spec 2026-11-21 §6, maks 4 sel): tidak ditemukan & bertanda cek di subbaris. */
export function kpiTiang(t, jumlahJalur) {
  const n = (k) => Number(t[k]) || 0;
  return [
    { kunci: 'progres', label: 'Progres verifikasi', nilai: persenJalur(t) + '%', sub: selesaiJalur(t) + ' dari ' + n('jumlah') + ' tiang · ' + jumlahJalur + ' jalur', bahaya: false },
    { kunci: 'terverifikasi', label: 'Terverifikasi', nilai: n('terverifikasi'), sub: '+ ' + n('tidakDitemukan') + ' tidak ditemukan', bahaya: false },
    { kunci: 'dilengkapi', label: 'Perlu dilengkapi', nilai: n('perluDilengkapi'), sub: 'foto / isian kurang', bahaya: false },
    { kunci: 'perbaikan', label: 'Perlu perbaikan', nilai: n('perluPerbaikan'), sub: n('bertanda') + ' bertanda cek', bahaya: n('perluPerbaikan') > 0 },
  ];
}

/* ===== Alur verifikasi baru (24 Nov 2026): detail baca-saja, Edit, nomor, foto, koordinat ===== */

/** Pola nomor tiang baru (spec 2026-12-09 §1, sama dengan server): utama TOKEN.NNNN, cabang TOKEN.NNNN-A.NNNN (A-D = arah), sisip di akhiran. */
export const POLA_NOMOR_BARU = /^[A-Z][A-Z0-9]{2,11}\.\d{4}(?:-[A-D]\.\d{4})?(?:[A-Z]{1,2})?$/;
/** Pola nomor lama (masa transisi, tetap terbaca): awalan 3 huruf + 4 angka, lalu .C#### / .B####, akhiran huruf = tiang sisip. */
export const POLA_NOMOR_TIANG = /^[A-Z]{3}\d{4}(\.[A-Z]\d{4})*[A-Z]{0,2}$/;
const PECAH_NOMOR_BARU = /^([A-Z][A-Z0-9]{2,11})\.(\d{4})(?:-([A-D])\.(\d{4}))?([A-Z]{1,2})?$/;

/** BIKANG.0071 -> utama; BIKANG.0071-B.0021A -> cabang { token, induk, arah, nomor, sisip, utama }; bukan pola baru = null. */
export const uraiNomorTiangBaru = (v) => {
  const m = PECAH_NOMOR_BARU.exec(teks(v).toUpperCase());
  if (!m) return null;
  const sisip = m[5] || '';
  return m[3] ? { token: m[1], induk: m[2], arah: m[3], nomor: m[4], sisip, utama: false } : { token: m[1], induk: '', arah: '', nomor: m[2], sisip, utama: true };
};
export const nomorTiangSah = (v) => { const n = teks(v).toUpperCase(); return !n || POLA_NOMOR_BARU.test(n) || POLA_NOMOR_TIANG.test(n); };
/** Nomor yang ditampilkan: nomor baru bila ada, selain itu nomor lama. */
export const nomorTampil = (t) => teks(t?.nomorTiang) || teks(t?.nomorLama) || '';
/** "Nomor lama: ..." untuk rincian bila berbeda dari yang ditampilkan; selain itu ''. */
export const nomorLamaTeks = (t) => { const lama = teks(t?.nomorLama); return lama && lama !== nomorTampil(t) ? 'Nomor lama: ' + lama : ''; };

export const KATEGORI_TIANG = { SISIP: 'Tiang Sisip', DOUBLE_GARDU: 'Tiang Double (Gardu)', DOUBLE_KOOI: 'Tiang Double (Kooi)', LAINNYA: 'Lain-lain' };
export const JENIS_TIANG = [['BETON', 'Beton'], ['BESI', 'Besi'], ['KAYU', 'Kayu']];
export const SISI_JALAN = [['KIRI', 'Kiri'], ['KANAN', 'Kanan']];
export const HASIL_VERIFIKASI = [['TERVERIFIKASI', 'Terverifikasi'], ['PERLU_PERBAIKAN', 'Perlu Perbaikan'], ['TIDAK_DITEMUKAN', 'Tidak Ditemukan']];
export const TOLERANSI_KOORDINAT_M = 10;

/* ===== Penyulang (sirkuit) di web, cermin HP (tiang_model.dart IsianSirkuit) ===== */
export const POSISI_SIRKUIT = [['ATAS', 'Atas'], ['TENGAH', 'Tengah'], ['BAWAH', 'Bawah']];
export const PERAN_TITIK = [['biasa', 'Biasa'], ['switching', 'Switching'], ['gardu', 'Gardu'], ['percabangan', 'Percabangan'], ['ujung', 'Ujung']];
export const JENIS_KABEL = ['AAAC', 'AAACS', 'MVTIC', 'XLPE', 'A3CS'];
export const UKURAN_KABEL = [35, 50, 70, 95, 120, 150, 240];
/** Cadangan bila db_Ukuran_Tiang belum diisi admin; daftar utama dari server (getVerifikasiTiang.ukuran). */
export const UKURAN_TIANG_BAKU = ['9 Meter 100 daN', '9 Meter 200 daN', '11 Meter 200 daN', '11 Meter 350 daN', '12 Meter 200 daN', '12 Meter 350 daN', '13 Meter 350 daN', '14 Meter 350 daN'];
export const KET_TITIK_AWAL = 'Tiang Awal SKTM';
export const KET_TANPA_SWITCHING = 'Tidak ada switching';
/** Web mengubah sampai dua penyulang per tiang (server menerima 1-3; yang ketiga tetap dipertahankan bila sudah ada). */
export const SIRKUIT_MAKS_WEB = 2;

const KUNCI_ISIAN_SIRKUIT = ['sirkuitId', 'penyulang', 'posisi', 'konstruksiId', 'sectionId', 'segmenId', 'indukTiangId', 'peranTitik', 'switchingId',
  'switchingDiTiang', 'jenisKabel', 'indukStatus', 'indukKeterangan', 'switchingKeterangan'];

/** Satu penyulang dari bentuk API -> isian form (teks semua; ukuranMm2 angka atau ''). indukAsli = induk usulan (memilih induk lain = Diganti). */
export function isianSirkuit(s = {}) {
  const i = Object.fromEntries(KUNCI_ISIAN_SIRKUIT.map((k) => [k, teks(s[k])]));
  i.ukuranMm2 = s.ukuranMm2 === null || s.ukuranMm2 === undefined || s.ukuranMm2 === '' ? '' : Number(s.ukuranMm2);
  i.indukAsli = i.indukTiangId;
  if (!POSISI_SIRKUIT.some(([k]) => k === i.posisi)) i.posisi = '';
  if (!i.switchingId && !i.switchingKeterangan) i.switchingKeterangan = KET_TANPA_SWITCHING;   // bawaan HP: tanpa switching hulu = keterangan terisi
  return i;
}

/** Pilih tiang hulu: sama dengan induk usulan = belum dikonfirmasi (tekan Tiang Hulu Benar), beda = Diganti. */
export const pilihHulu = (s, id) => ({ ...s, indukTiangId: id, indukKeterangan: '', indukStatus: !id || id === s.indukAsli ? '' : 'DIGANTI' });
export const huluBenar = (s) => ({ ...s, indukStatus: 'BENAR' });
/** Tiang awal SKTM: tanpa tiang hulu, keterangan wajib (bawaan terisi, boleh diubah). */
export const titikAwal = (s) => ({ ...s, indukTiangId: '', indukStatus: 'TITIK_AWAL', indukKeterangan: teks(s.indukKeterangan) || KET_TITIK_AWAL });
export const pilihSwitching = (s, id) => ({ ...s, switchingId: id, switchingKeterangan: id ? '' : (teks(s.switchingKeterangan) || KET_TANPA_SWITCHING) });

/** Isian wajib penyulang yang masih kosong (kunci kolom), cermin IsianSirkuit.kunciKosong HP. Posisi hanya wajib bila penyulang ganda. */
export function kunciKosongSirkuit(s, ganda) {
  const k = new Set(['penyulang', 'sectionId', 'segmenId', 'konstruksiId', 'peranTitik', 'jenisKabel'].filter((x) => !teks(s[x])));
  if (ganda && !teks(s.posisi)) k.add('posisi');
  if (!Number(s.ukuranMm2)) k.add('ukuranMm2');
  if (s.indukStatus === 'TITIK_AWAL') {
    if (!teks(s.indukKeterangan)) k.add('indukKeterangan');
  } else if (!['BENAR', 'DIGANTI'].includes(s.indukStatus) || !teks(s.indukTiangId)) k.add('induk');
  if (!teks(s.switchingId) && !teks(s.switchingKeterangan)) k.add('switching');
  return k;
}

/** Nama tampilan tiang untuk pemilih / keterangan: nomor tiang terverifikasi, kalau belum ada nomor ITB / GIS, terakhir id. */
export const namaTiang = (t) => teks(t?.nomorTiang) || teks(t?.nama) || teks(t?.tiangId);

/** Tiang yang boleh jadi hulu (admin: hanya yang terverifikasi, bukan tiang ini), urut nama. */
export const kandidatHulu = (daftar, tiangId) => (daftar || [])
  .filter((x) => x.tiangId !== tiangId && x.statusVerifikasi === 'TERVERIFIKASI')
  .sort((a, b) => namaTiang(a).localeCompare(namaTiang(b), 'id', { numeric: true }));

/** Pilihan section / segmen / switching menurut penyulang terpilih (cermin PilihanTiang HP). */
export const penyulangTersedia = (pilihan) => [...new Set((pilihan?.jaringan || []).map((x) => teks(x.penyulang)).filter(Boolean))].sort();
export const sectionDari = (pilihan, penyulang) => (pilihan?.jaringan || []).filter((x) => x.penyulang === penyulang);
export const segmenDari = (pilihan, penyulang, sectionId) => (pilihan?.segmen || []).filter((x) => x.penyulang === penyulang && (!sectionId || x.sectionId === sectionId));
export const switchingDari = (pilihan, penyulang) => (pilihan?.switching || []).filter((x) => !penyulang || x.penyulang === penyulang);

/** Tiang terverifikasi terkunci: dibuka baca-saja. */
export const terkunciTiang = (t) => t?.terkunci === true || t?.statusVerifikasi === 'TERVERIFIKASI';

/** Hanya akses UBAH (admin) yang melihat tombol Edit / Verifikasi; tiang apa pun dibuka baca-saja dulu. */
export const bolehEdit = (tiang, aksi) => !!tiang && aksi === 'UBAH';

/** Label tombol pembuka isian: tiang menunggu verifikasi = Verifikasi, selain itu Edit. */
export const labelBukaIsian = (t) => (t?.statusVerifikasi === 'DATA_AWAL' ? 'Verifikasi' : 'Edit');

/** Jarak meter (haversine), sama dengan server. */
export function jarakMeter(lat1, lng1, lat2, lng2) {
  const rad = Math.PI / 180;
  const x = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(x)));
}

/** "lat, lng" (atau dipisah spasi) -> [lat, lng]; salah / di luar rentang = null. */
export function uraiKoordinat(v) {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(teks(v));
  if (!m) return null;
  const [la, ln] = [Number(m[1]), Number(m[2])];
  return Math.abs(la) <= 90 && Math.abs(ln) <= 180 ? [la, ln] : null;
}

const koordinatTeks = (t) => (t?.lat != null && t?.lng != null ? t.lat + ', ' + t.lng : '');

/** Selisih (m) koordinat yang diketik dari koordinat terdaftar tiang (GIS / ITB); null bila tidak bisa dibandingkan. */
export function selisihTerdaftarM(t, koordinat) {
  const k = uraiKoordinat(koordinat);
  if (!k || t?.latAset == null || t?.lngAset == null) return null;
  return jarakMeter(t.latAset, t.lngAset, k[0], k[1]);
}

/** Isian awal untuk MENAMBAH tiang di satu jalur (web): tanpa id, nama & nomor kosong, satu kartu penyulang kosong. */
export function isianTiangBaru(kode) {
  const t = { tiangId: '', nama: '', kode, nomorTiang: '', latAset: null, lngAset: null, lat: null, lng: null, sirkuit: [], foto: {}, revision: 0, statusVerifikasi: 'BELUM', peralatan: [] };
  return { ...isianDariTiang(t), baru: true, kode, statusVerifikasi: 'PERLU_PERBAIKAN', sirkuit: [isianSirkuit({})] };
}

/** Isian awal form edit dari satu tiang (bentuk API): nomor terisi nomor sekarang, kalau kosong usulan server. */
export const isianDariTiang = (t, usulan = '') => ({
  tiang: t,
  baru: false,
  statusVerifikasi: '',   // hasil verifikasi sengaja kosong: admin memilihnya di langkah terakhir
  sirkuit: (t.sirkuit || []).map(isianSirkuit),
  nomorTiang: teks(t.nomorTiang) || teks(usulan),
  // 9 Des 2026 (Ketua): nama tiang (nomor ITB) boleh DIPERBAIKI admin lewat Edit, bukan hanya saat tiang baru dibuat
  nama: teks(t.nama),
  koordinat: koordinatTeks(t),
  dasarKoordinat: '',
  jenisTiang: teks(t.jenisTiang) || teks(t.jenisTiangAset),
  ukuranTiang: teks(t.ukuranTiang) || teks(t.ukuranTiangAset),
  sisiJalan: teks(t.sisiJalan),
  // 1 Des 2026: peralatan yang ada di tiang (id db_jenis_peralatan) + keterangan bebas
  peralatan: [...(t.peralatan || [])],
  peralatanKeterangan: teks(t.peralatanKeterangan),
  foto: {},
});

const SIRKUIT_KUNCI = [...KUNCI_ISIAN_SIRKUIT, 'ukuranMm2'];
const sirkuitBersih = (s) => Object.fromEntries(SIRKUIT_KUNCI.filter((k) => s?.[k] !== null && s?.[k] !== undefined && s[k] !== '').map((k) => [k, s[k]]));

/**
 * Isian form -> payload simpanVerifikasiTiang (satu pintu dengan HP). Sirkuit dikirim apa adanya (diedit dari HP). Koordinat yang berubah
 * dicatat sebagai dipilih manual (PETA, tanpa akurasi); yang tidak berubah mempertahankan sumber dan akurasi lama. Foto web tanpa watermark.
 */
export function bentukPayloadVerifikasi(i) {
  const t = i.tiang || {};
  const p = { opId: i.opId, tiangId: t.tiangId, revision: t.revision, statusVerifikasi: i.statusVerifikasi };
  const nomor = teks(i.nomorTiang).toUpperCase();
  if (nomor) p.nomorTiang = nomor;
  if (i.statusVerifikasi !== 'TIDAK_DITEMUKAN') {
    const koordinat = teks(i.koordinat);
    const berubah = koordinat !== koordinatTeks(t);
    p.koordinat = koordinat;
    if (i.dasarKoordinat) p.dasarKoordinat = i.dasarKoordinat;
    if (berubah || t.sumberKoordinat === 'peta') p.sumberKoordinat = 'PETA';
    else if (t.akurasiM != null) p.akurasiM = t.akurasiM;
    if (teks(i.jenisTiang)) p.jenisTiang = i.jenisTiang;
    if (teks(i.ukuranTiang)) p.ukuranTiang = i.ukuranTiang;
    if (teks(i.sisiJalan)) p.sisiJalan = i.sisiJalan;
    // hanya dikirim bila ada, atau bila tiang ini sebelumnya punya peralatan (supaya bisa dikosongkan)
    const alat = (i.peralatan || []).filter(Boolean);
    if (alat.length || (t.peralatan || []).length) p.peralatan = alat;
    if (teks(i.peralatanKeterangan) || (t.peralatanKeterangan || '') !== '') p.peralatanKeterangan = teks(i.peralatanKeterangan);
    const daftar = i.sirkuit || (t.sirkuit || []).map(isianSirkuit);
    p.sirkuit = daftar.map((s) => sirkuitBersih(daftar.length === 1 ? { ...s, posisi: 'ATAS' } : s));   // satu penyulang selalu Atas (aturan HP / server)
  }
  if (i.foto && Object.keys(i.foto).length) p.foto = i.foto;
  // 9 Des 2026 (Ketua): tiang BARU dari web - tanpa tiangId/revision, membawa nama + kode jalur (status dihitung pemanggil)
  if (i.baru) {
    delete p.tiangId;
    delete p.revision;
    p.nama = teks(i.nama) || teks(t.nama);
    p.kode = teks(i.kode || t.kode);
  }
  return p;
}

/** Galat sebelum kirim (server tetap memeriksa ulang): kunci field -> pesan. */
export function cekIsianTiang(i) {
  const g = {};
  if (i.baru) {   // tiang baru: nama wajib; nomor TIDAK wajib (9 Des 2026: server membuat nomor dari penyulang yang dipilih)
    // 9 Des 2026 (Ketua): layar kini menulis nama ke `i.nama`; validasi lama membaca `i.tiang.nama` sehingga isian yang
    // sudah diisi tetap ditolak "wajib diisi". Terima keduanya supaya data lama/tes lama tidak patah.
    if (!(teks(i.nama) || teks(i.tiang?.nama))) g.nama = 'Nama / nomor ITB tiang baru wajib diisi.';
    if (!teks(i.sirkuit?.[0]?.penyulang)) g.sirkuit0 = 'Pilih penyulang tiang baru.';
  }
  if (!teks(i.statusVerifikasi)) g.statusVerifikasi = 'Pilih hasil verifikasi.';
  // nomor boleh kosong: server membuatnya dari penyulang (BIKANG.0001 / BIKANG.0071-B.0021). Bila diisi, harus sah.
  if (teks(i.nomorTiang) && !nomorTiangSah(i.nomorTiang)) g.nomorTiang = 'Nomor tiang harus berpola BIKANG.0071 atau BIKANG.0071-B.0021 (akhiran huruf untuk tiang sisip).';
  if (i.statusVerifikasi === 'TIDAK_DITEMUKAN') return g;
  if (!uraiKoordinat(i.koordinat)) g.koordinat = 'Koordinat wajib diisi, contoh: -3.0001, 106.5005.';
  const selisih = selisihTerdaftarM(i.tiang, i.koordinat);
  if (selisih !== null && selisih > TOLERANSI_KOORDINAT_M && !i.dasarKoordinat) g.dasarKoordinat = 'Selisih koordinat lebih dari ' + TOLERANSI_KOORDINAT_M + ' m: pilih koordinat yang dipakai.';
  const daftar = i.sirkuit || [];
  daftar.forEach((s, n) => {
    // terverifikasi = semua isian penyulang wajib lengkap (cermin HP / server); hasil lain boleh belum lengkap, server tetap memeriksa
    if (i.statusVerifikasi === 'TERVERIFIKASI' && kunciKosongSirkuit(s, daftar.length > 1).size) g['sirkuit' + n] = 'Penyulang ' + (n + 1) + ' belum lengkap, isi kolom yang bertanda merah.';
  });
  const posisi = daftar.map((s) => teks(s.posisi)).filter(Boolean);
  if (daftar.length > 1 && posisi.length !== new Set(posisi).size) g.posisi = 'Posisi penyulang tidak boleh sama.';
  return g;
}

/**
 * 1 Des 2026: periksa pilihan peralatan sebelum kirim (cermin server): id harus ada di daftar master form,
 * maks 10, tanpa ganda, keterangan maks 120. -> { peralatan?, keterangan? } kosong = lolos.
 */
export function cekPeralatan(i, master) {
  const g = {};
  const daftar = i.peralatan || [];
  const sah = new Set((master || []).map((x) => x.peralatanId));
  if (daftar.length > 10) g.peralatan = 'Pilih maksimal 10 peralatan.';
  else if (new Set(daftar).size !== daftar.length) g.peralatan = 'Peralatan tidak boleh ganda.';
  else if (daftar.some((id) => !sah.has(id))) g.peralatan = 'Peralatan tidak ada di master';
  if (teks(i.peralatanKeterangan).length > 120) g.keterangan = 'Keterangan maksimal 120 huruf';
  return g;
}

export const FOTO_SISI_MAKS = 1600;
export const FOTO_BYTE_MAKS = 2 * 1024 * 1024;

/** Ukuran gambar sesudah dikecilkan: sisi terpanjang maksimal [maks], perbandingan tetap, tidak pernah diperbesar. */
export function ukuranKecil(lebar, tinggi, maks = FOTO_SISI_MAKS) {
  const skala = Math.min(1, maks / Math.max(lebar, tinggi));
  return { lebar: Math.max(1, Math.round(lebar * skala)), tinggi: Math.max(1, Math.round(tinggi * skala)) };
}

/** File gambar -> Blob JPEG, sisi terpanjang maksimal [maksSisi], di bawah batas server (2 MB); mutu diturunkan bertahap. Tanpa watermark. */
export async function kecilkanFoto(file, maksSisi = FOTO_SISI_MAKS) {
  const gambar = await createImageBitmap(file);
  const { lebar, tinggi } = ukuranKecil(gambar.width, gambar.height, maksSisi);
  const kanvas = document.createElement('canvas');
  kanvas.width = lebar; kanvas.height = tinggi;
  kanvas.getContext('2d').drawImage(gambar, 0, 0, lebar, tinggi);
  gambar.close?.();
  for (let mutu = 0.88; mutu >= 0.4; mutu -= 0.12) {
    const blob = await new Promise((ok) => kanvas.toBlob(ok, 'image/jpeg', mutu));
    if (blob && blob.size <= FOTO_BYTE_MAKS) return blob;
  }
  throw new Error('FOTO_TERLALU_BESAR');
}

/** Blob -> { sha256, ukuranByte, data (base64) } seperti paket foto HP. */
export async function bungkusFoto(blob) {
  const byte = new Uint8Array(await blob.arrayBuffer());
  const sidik = Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', byte)), (b) => b.toString(16).padStart(2, '0')).join('');
  let biner = '';
  for (let n = 0; n < byte.length; n += 0x8000) biner += String.fromCharCode(...byte.subarray(n, n + 0x8000));
  return { sha256: sidik, ukuranByte: byte.length, data: globalThis.btoa(biner) };
}
