/**
 * v1.0.47: form buat / ubah Berita Acara Gardu di website (mirror HP ba_pengoperasian_screen / ba_penggantian_screen /
 * ba_pemeriksaan_screen + ba_antrean), logika murni tanpa React. Server (simpanBaGardu / ubahBaGardu) tetap menegakkan
 * semua aturan; di sini hanya cek dini supaya admin tahu kolom mana yang salah sebelum mengirim.
 *
 * Foto website SELALU dari file (galeri / folder komputer). Guard: hanya JPEG / PNG / WebP (tipe, ekstensi, DAN isi
 * file dicek), lalu dikonversi ke JPEG <= 2048 px dan <= 2 MB di browser (batas uploadFotoBaGardu).
 */
import { JENIS_BA, SLOT_FOTO_BA, SLOT_KUBIKEL_BA, slotSwitching, swKerusakan, swSesudah } from './beritaAcara.js';

export const JENIS_FORM_BA = ['Pengoperasian Trafo', 'Penggantian Trafo', 'Relokasi Trafo', 'Pemeriksaan Trafo', 'Pemeriksaan Kubikel',
  'Pembongkaran Sementara Trafo', 'Pembongkaran Trafo', ...JENIS_BA.SWITCHING];
/** 21 Nov 2026: Pembongkaran sementara (gardu TIDAK AKTIF, nomor tetap) dan permanen (nomor BATAL, bisa dipakai ulang). */
export const BA_BONGKAR = ['Pembongkaran Sementara Trafo', 'Pembongkaran Trafo'];
/** v1.0.49: jenis switching (sama v1 swJenisSwitching). */
export const JENIS_ALAT_SWITCHING = ['LBS Motorized', 'Recloser', 'Fuse Cut Out (FCO)', 'Disconnecting Switch (DS)'];
export const baSwitching = (jenis) => JENIS_BA.SWITCHING.includes(jenis);
export const PREFIX_GARDU = ['TB', 'PY', 'TL', 'PG'];
export const KONSTRUKSI_BA = ['Portal', 'Cantol', 'Beton'];
export const KEPEMILIKAN_BA = ['PLN', 'Non-PLN'];
/** Merk trafo (sama v1 BA_MERK_TRAFO / HP merkTrafoBa); boleh ketik merk lain. */
export const MERK_TRAFO_BA = ['Alsthom Atlantique', 'Amtra Electric', 'B&D', 'Centrado', 'J&P', 'Lucky Light', 'Mastergreen', 'Maxima', 'Monata',
  'Morawa', 'Trafindo', 'Trafoindo', 'Triputra Electric Abadi', 'Schneider', 'Shenyang', 'Sintra', 'Starlite', 'Unindo', 'Voltra', 'Weltraf'];
export const KVA_STANDAR_BA = [25, 50, 100, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600];
export const ASAL_TRAFO_BA = ['Gudang UP3 (Baru)', 'Gudang UP3 (Rekondisi)', 'Gudang ULP', 'Eks Bongkaran Gardu Lain'];
/** Asal "Eks Bongkaran Gardu Lain": nomor gardu asal dipilih dari Master Gardu, nilai Asal Trafo yang dikirim = nomor gardu itu. */
export const ASAL_EKS_GARDU_BA = 'Eks Bongkaran Gardu Lain';
const NO_GARDU_ASAL = new RegExp('^(' + PREFIX_GARDU.join('|') + ')\\d+$');

const FOTO_PHB_SESUDAH = ['NAMEPLATE_PHB_SESUDAH', 'BOX_PHB_SESUDAH'];
const FOTO_KUBIKEL_SESUDAH = SLOT_KUBIKEL_BA.map((k) => k + '_SESUDAH');

/** 19 Nov 2026: enam isian kubikel (kunci server; sesudah = kunci + 'Sesudah'). Gardu Beton memakai kubikel, bukan PHB-TR. */
export const KUBIKEL_KUNCI_BA = ['merkKubikelIncoming', 'seriKubikelIncoming', 'tahunKubikelIncoming', 'merkKubikelOutgoing', 'seriKubikelOutgoing', 'tahunKubikelOutgoing'];
const NAMA_KUBIKEL = { merk: 'Merk', seri: 'Nomor Seri', tahun: 'Tahun' };
/** Label isian kubikel, mis. "Merk Kubikel Incoming" (+ " Sesudah"). */
export function labelKubikelBa(kunci, sesudah = false) {
  const m = /^(merk|seri|tahun)Kubikel(Incoming|Outgoing)$/.exec(kunci);
  return NAMA_KUBIKEL[m[1]] + ' Kubikel ' + m[2] + (sesudah ? ' Sesudah' : '');
}
/** Batas kapasitas konstruksi (keputusan Master Guswan 20 Nov 2026): > 250 kVA = Beton, <= 250 kVA = Portal / Cantol. */
export const BATAS_BETON_KVA = 250;
/**
 * Konstruksi menurut kapasitas: > 250 kVA pasti Beton; <= 250 kVA Portal atau Cantol (pilihan petugas, bawaan = asal bila Portal / Cantol,
 * '' = wajib dipilih). Kapasitas belum diisi = null (belum bisa ditentukan).
 */
export function konstruksiMenurutKva(kvaIsian, pilihan, asal = '') {
  const kva = angkaIsian(kvaIsian);
  if (!(typeof kva === 'number' && Number.isFinite(kva) && kva > 0)) return null;
  if (kva > BATAS_BETON_KVA) return 'Beton';
  const pc = (v) => (v === 'Portal' || v === 'Cantol' ? v : '');
  return pc(pilihan) || pc(asal);
}
/**
 * Konstruksi sesudah (Penggantian) mengikuti Kapasitas Sesudah: > 250 kVA Beton, <= 250 kVA HARUS dipilih Portal / Cantol (tanpa bawaan dari
 * konstruksi sebelum, supaya tidak terlewat karena sudah terisi; '' = belum dipilih). Kapasitas belum diisi = sama dengan sebelum.
 */
export function konstruksiSesudahBa(isi) {
  return konstruksiMenurutKva(isi.kvaSesudah, isi.konstruksiSesudah, '') ?? (isi.konstruksiSesudah || isi.konstruksi);
}
/** Kapasitas berpindah sisi batas Beton (250 kVA): pilihan Portal / Cantol lama dikosongkan, wajib dipilih lagi. */
export const lewatBatasBeton = (lama, baru) => (Number(angkaIsian(lama)) > BATAS_BETON_KVA) !== (Number(angkaIsian(baru)) > BATAS_BETON_KVA);
/**
 * Kartu tempat foto tampil (sesuai data yang diisi): 'TRAFO' (nameplate trafo), 'PHB' (nameplate / box PHB-TR), 'INCOMING' / 'OUTGOING'
 * (kubikel), + '_SESUDAH'. '' = kartu Foto Lampiran (full gardu / konstruksi, lampiran).
 */
export function kartuFotoBa(slot) {
  const ses = slot.endsWith('_SESUDAH'), d = ses ? slot.slice(0, -8) : slot;
  const k = d === 'NAMEPLATE' || d === 'FULL_GARDU' ? 'TRAFO' : d === 'NAMEPLATE_PHB' || d === 'BOX_PHB' ? 'PHB' : (/_KUBIKEL_(INCOMING|OUTGOING)$/.exec(d) || [])[1] || '';
  return k && k + (ses ? '_SESUDAH' : '');
}
export const fotoKartuBa = (slots, kartu) => slots.filter((s) => kartuFotoBa(s.slot) === kartu);
/** Beton -> Portal / Cantol: PHB-TR baru wajib. */
export const phbBaruBa = (isi) => isi.konstruksi === 'Beton' && konstruksiSesudahBa(isi) !== 'Beton';
/** PHB-TR sesudah dipakai: konstruksi sesudah bukan Beton dan (dicentang diganti, atau berubah dari Beton). */
export const phbGantiBa = (isi) => konstruksiSesudahBa(isi) !== 'Beton' && (!!isi.phbDiganti || phbBaruBa(isi));
/** Asal Trafo tersimpan -> isian: nomor gardu (TB0012) = Eks Bongkaran Gardu Lain + gardu asal. */
function asalDariDetail(asal) {
  return NO_GARDU_ASAL.test(asal) ? { asalTrafo: ASAL_EKS_GARDU_BA, asalGardu: asal } : { asalTrafo: asal, asalGardu: '' };
}
/** Kubikel sesudah wajib (isian + foto): konstruksi sesudah Beton dan (berubah ke Beton, atau kubikel dicentang diganti). Sama kubikelSesudahWajib_ server. */
export const kubikelBaruBa = (isi) => konstruksiSesudahBa(isi) === 'Beton' && (isi.konstruksi !== 'Beton' || !!isi.kubikelDiganti);

/** Slot foto wajib per jenis (sama wajibFotoBa_ server). */
function wajibFoto(jenis, isi) {
  if (jenis === 'Pengoperasian Trafo') return ['NAMEPLATE', 'FULL_GARDU', ...(isi.konstruksi === 'Beton' ? SLOT_KUBIKEL_BA : ['NAMEPLATE_PHB', 'BOX_PHB'])];
  if (jenis === 'Penggantian Trafo') {
    return ['NAMEPLATE', 'NAMEPLATE_SESUDAH', ...(kubikelBaruBa(isi) ? FOTO_KUBIKEL_SESUDAH : phbBaruBa(isi) ? FOTO_PHB_SESUDAH : [])];
  }
  if (jenis === 'Pemeriksaan Kubikel') return ['NAMEPLATE', ...SLOT_KUBIKEL_BA.slice(0, 2)];
  if (jenis === 'Pemeriksaan Trafo') return ['NAMEPLATE'];
  if (jenis === 'Relokasi Trafo') return ['NAMEPLATE', 'FULL_GARDU_SESUDAH'];
  if (BA_BONGKAR.includes(jenis)) return ['NAMEPLATE', 'FULL_GARDU'];
  return [];
}

/** Slot yang tampil di form: [{ slot, label, wajib }]. Foto PHB-TR / kubikel mengikuti konstruksi (Beton = kubikel) dan penggantian. */
export function slotFormBa(jenis, isi = {}) {
  if (baSwitching(jenis)) return slotSwitching(jenis).map(([slot, label, wajib]) => ({ slot, label, wajib }));
  const wajib = wajibFoto(jenis, isi);
  const tampil = (slot) => {
    if (jenis === 'Pengoperasian Trafo') return SLOT_KUBIKEL_BA.includes(slot) ? isi.konstruksi === 'Beton' : !(isi.konstruksi === 'Beton' && ['NAMEPLATE_PHB', 'BOX_PHB'].includes(slot));
    if (jenis !== 'Penggantian Trafo') return true;
    if (FOTO_PHB_SESUDAH.includes(slot)) return phbGantiBa(isi);
    if (FOTO_KUBIKEL_SESUDAH.includes(slot)) return kubikelBaruBa(isi);
    return true;
  };
  return (SLOT_FOTO_BA[jenis] || []).filter(([slot]) => tampil(slot)).map(([slot, label]) => ({ slot, label, wajib: wajib.includes(slot) }));
}

/** Pilihan kVA: standar + kVA bulat dari Master Gardu (1-5000), urut naik. */
export function pilihanKvaBa(master = []) {
  const s = new Set(KVA_STANDAR_BA);
  master.forEach((k) => { if (typeof k === 'number' && k >= 1 && k <= 5000 && Number.isInteger(k)) s.add(k); });
  return [...s].sort((a, b) => a - b);
}

/** Angka isian: koma = titik, kosong / "-" = null, bukan angka = NaN. */
export function angkaIsian(v) {
  const s = String(v ?? '').trim().replace(',', '.');
  if (!s || s === '-') return null;
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

/** Sama server (validasi_ tipe angka). '' = sah. */
export function cekAngka(v, { min, max, wajib = true, bulat = false }) {
  const n = angkaIsian(v);
  if (n === null) return wajib ? 'Wajib diisi' : '';
  if (Number.isNaN(n)) return 'Harus angka';
  if (bulat && !Number.isInteger(n)) return 'Harus angka bulat';
  if (n < min || n > max) return 'Harus ' + min + ' sampai ' + max;
  return '';
}

/** Koordinat "lat, lng" (tipe koordinat server). '' = sah. */
export function cekKoordinat(v, wajib = true) {
  const s = String(v ?? '').trim();
  if (!s) return wajib ? 'Wajib diisi' : '';
  const m = /^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/.exec(s);
  if (!m || Math.abs(Number(m[1])) > 90 || Math.abs(Number(m[2])) > 180) return 'Format: -3.012345, 106.456789';
  return '';
}

const teks = (v) => (v === null || v === undefined ? '' : String(v));
const angkaTeks = (v) => (typeof v === 'number' && Number.isFinite(v) ? String(v).replace('.', ',') : teks(v));

/** Isian kosong awal. */
export function isianAwalBa(hariIni) {
  return {
    tanggalBa: hariIni, tanggalPekerjaan: hariIni, prefix: '', nomorBatalId: '', garduId: '', penyulang: '', sectionId: '',
    alamat: '', koordinat: '', konstruksi: 'Portal', kva: '', merk: '', seri: '', tahun: '', jurusan: '',
    merkPhb: '', seriPhb: '', tahunPhb: '', kepemilikan: 'PLN', perluasanSutm: '', vendor: '', catatan: '',
    kvaSesudah: '', merkSesudah: '', seriSesudah: '', tahunSesudah: '', asalTrafo: 'Gudang UP3 (Rekondisi)', asalGardu: '', phbDiganti: false,
    merkPhbSesudah: '', seriPhbSesudah: '', tahunPhbSesudah: '', jurusanSesudah: '', kesimpulan: '', petugas1Id: '', petugas2Id: '',
    // kubikel (gardu Beton): sebelum + sesudah; konstruksiSesudah kosong = sama dengan sebelum
    konstruksiSesudah: '', kubikelDiganti: false, ...Object.fromEntries(KUBIKEL_KUNCI_BA.flatMap((k) => [[k, ''], [k + 'Sesudah', '']])),
    // v1.0.49 switching
    jenisSwitching: '', namaSwitching: '', tipe: '', kerusakan: '', jenisSwitchingSesudah: '', namaSwitchingSesudah: '',
    penyulangSesudah: '', sectionIdSesudah: '', tipeSesudah: '', koordinatSesudah: '', asalSwitching: '',
    // 21 Nov 2026: lokasi sesudah (Penggantian / Relokasi) + pembongkaran
    alamatSesudah: '', alasanBongkar: '', lokasiPenyimpanan: '',
  };
}

/** Enam isian kubikel dari master (g.kubikel = { incoming, outgoing: { merk, seri, tahun } }); sesudah = salinan sebelum sampai dicentang diganti. */
function kubikelDariMaster(kub) {
  const a = (x) => (kub && kub[x]) || {};
  const sebelum = {
    merkKubikelIncoming: teks(a('incoming').merk), seriKubikelIncoming: teks(a('incoming').seri), tahunKubikelIncoming: angkaTeks(a('incoming').tahun),
    merkKubikelOutgoing: teks(a('outgoing').merk), seriKubikelOutgoing: teks(a('outgoing').seri), tahunKubikelOutgoing: angkaTeks(a('outgoing').tahun),
  };
  return { ...sebelum, ...Object.fromEntries(Object.entries(sebelum).map(([k, v]) => [k + 'Sesudah', v])) };
}

/**
 * Penyulang + section gardu dicocokkan ke master jaringan aktif: penyulang diambil dari baris section-nya
 * (nama penyulang di Master Gardu bisa beda tulisan). Section yang tidak ada di jaringan dikosongkan, supaya
 * dropdown tidak menampilkan ID mentah dan petugas memilih ulang.
 */
export function lokasiJaringanBa(jaringan, penyulang, sectionId) {
  const baris = sectionId ? jaringan.find((x) => x.id === sectionId) : null;
  if (baris) return { penyulang: baris.penyulang, sectionId: baris.id };
  return { penyulang: jaringan.some((x) => x.penyulang === penyulang) ? penyulang : '', sectionId: '' };
}

/** Data trafo + PHB-TR + kubikel dari satu gardu master (getMaster modul gardu) -> sebagian isian. */
export function isianDariGardu(g) {
  const k = KONSTRUKSI_BA.find((x) => x.toLowerCase() === (g.konstruksi || '').toLowerCase()) || 'Portal';
  const koordinat = typeof g.lat === 'number' && typeof g.lng === 'number' ? g.lat + ', ' + g.lng : '';
  return {
    garduId: g.id, penyulang: teks(g.penyulang), sectionId: teks(g.sectionId), alamat: teks(g.alamat), koordinat, konstruksi: k,
    // lokasi sesudah = lokasi sekarang sampai diubah (Penggantian: penyulang / section; Relokasi: alamat + koordinat baru diisi)
    penyulangSesudah: teks(g.penyulang), sectionIdSesudah: teks(g.sectionId), alamatSesudah: '', koordinatSesudah: '',
    kva: angkaTeks(g.kva), merk: teks(g.merk), seri: teks(g.seri), tahun: teks(g.tahun), jurusan: teks(g.jurusan),
    merkPhb: teks(g.merkPhb), seriPhb: teks(g.seriPhb), tahunPhb: teks(g.tahunPhb),
    kepemilikan: String(g.kepemilikan || '').startsWith('Non') ? 'Non-PLN' : 'PLN',
    ...kubikelDariMaster(g.kubikel),
    konstruksiSesudah: '', kubikelDiganti: false,
    // PHB-TR sesudah = PHB-TR sekarang sampai dicentang diganti
    merkPhbSesudah: teks(g.merkPhb), seriPhbSesudah: teks(g.seriPhb), tahunPhbSesudah: teks(g.tahunPhb), jurusanSesudah: teks(g.jurusan),
  };
}

/** Isian dari getBaGardu (mode ubah). */
export function isianDariDetail(d, hariIni) {
  const a = isianAwalBa(hariIni);
  const ambil = (k) => teks(d[k]);
  const angka = (k) => angkaTeks(d[k]);
  return {
    ...a, tanggalBa: ambil('tanggalBa').slice(0, 10) || hariIni, tanggalPekerjaan: ambil('tanggalPekerjaan').slice(0, 10) || hariIni, garduId: ambil('garduId'),
    penyulang: ambil('penyulang'), sectionId: ambil('sectionId'), alamat: ambil('alamat'), koordinat: ambil('koordinat'),
    konstruksi: KONSTRUKSI_BA.includes(ambil('konstruksi')) ? ambil('konstruksi') : 'Portal', kva: angka('kva'), merk: ambil('merk'), seri: ambil('seri'),
    tahun: angka('tahun'), jurusan: angka('jurusan'), merkPhb: ambil('merkPhb'), seriPhb: ambil('seriPhb'), tahunPhb: angka('tahunPhb'),
    kepemilikan: ambil('kepemilikan').startsWith('Non') ? 'Non-PLN' : 'PLN', perluasanSutm: angka('perluasanSutm'),
    vendor: ambil('vendor'), catatan: ambil('catatan'), kesimpulan: ambil('kesimpulan'),
    kvaSesudah: angka('kvaSesudah'), merkSesudah: ambil('merkSesudah'), seriSesudah: ambil('seriSesudah'), tahunSesudah: angka('tahunSesudah'),
    ...asalDariDetail(ambil('asalTrafo') || a.asalTrafo), phbDiganti: d.phbDiganti === true,
    merkPhbSesudah: ambil('merkPhbSesudah'), seriPhbSesudah: ambil('seriPhbSesudah'), tahunPhbSesudah: angka('tahunPhbSesudah'),
    jurusanSesudah: angka('jurusanSesudah') || angka('jurusan'), petugas1Id: ambil('petugas1Id'), petugas2Id: ambil('petugas2Id'),
    jenisSwitching: ambil('jenisSwitching'), namaSwitching: ambil('namaSwitching'), tipe: ambil('tipe'), kerusakan: ambil('kerusakan'),
    jenisSwitchingSesudah: ambil('jenisSwitchingSesudah'), namaSwitchingSesudah: ambil('namaSwitchingSesudah'),
    penyulangSesudah: ambil('penyulangSesudah'), sectionIdSesudah: ambil('sectionIdSesudah'), tipeSesudah: ambil('tipeSesudah'),
    koordinatSesudah: ambil('koordinatSesudah'), asalSwitching: ambil('asalSwitching'),
    alamatSesudah: ambil('alamatSesudah'), alasanBongkar: ambil('alasanBongkar'), lokasiPenyimpanan: ambil('lokasiPenyimpanan'),
    konstruksiSesudah: KONSTRUKSI_BA.includes(d.kubikel?.konstruksiSesudah) ? d.kubikel.konstruksiSesudah : '',
    kubikelDiganti: d.kubikel?.kubikelDiganti === true,
    ...Object.fromEntries(KUBIKEL_KUNCI_BA.flatMap((k) => [[k, angkaTeks(d.kubikel?.[k])], [k + 'Sesudah', angkaTeks(d.kubikel?.[k + 'Sesudah'])]])),
  };
}

/**
 * Foto yang tampil di detail BA: slot yang sama dengan form input untuk data BA itu (mis. Pengoperasian gardu non-Beton tanpa foto kubikel),
 * ditambah slot di luar itu yang ternyata sudah punya foto tersimpan (tidak pernah menyembunyikan foto yang ada). [[slot, label]].
 */
export function slotDetailBa(jenis, d) {
  const ada = new Set((d && d.foto) || []);
  const form = new Set(slotFormBa(jenis, d ? isianDariDetail(d, '') : {}).map((s) => s.slot));
  return (SLOT_FOTO_BA[jenis] || []).filter(([s]) => form.has(s) || ada.has(s));
}

/**
 * Isian salah pertama, urut dari atas form (sama HP _isianSalah + cekKelengkapan*). null = siap kirim.
 * foto = Set slot yang terisi (baru atau sudah tersimpan di server). edit = nomor / gardu / tanggal BA tetap.
 */
export function galatIsianBa(jenis, isi, foto, { edit = false, tahunIni = new Date().getFullYear() } = {}) {
  const wajib = (v) => (String(v ?? '').trim() ? '' : 'Wajib diisi');
  if (baSwitching(jenis)) return galatSwitching(jenis, isi, foto, wajib);
  const tahun = (v, w = true) => cekAngka(v, { min: 1950, max: tahunIni + 1, bulat: true, wajib: w });
  const operasi = jenis === 'Pengoperasian Trafo';
  // PHB-TR dipakai: gardu bukan Beton, Pemeriksaan Trafo selalu. Merk, nomor seri, tahun wajib (Master Guswan 21 Nov 2026)
  const pakaiPhb = jenis === 'Pemeriksaan Trafo' || (jenis !== 'Pemeriksaan Kubikel' && isi.konstruksi !== 'Beton');
  const aturan = [
    ...(edit ? [] : operasi ? [['prefix', 'Kode Gardu', () => (isi.prefix ? '' : 'Pilih kode gardu (prefix) dulu')]]
      : [['garduId', 'Gardu', () => (isi.garduId ? '' : 'Pilih gardu dari Master Gardu dulu')]]),
    ['tanggalPekerjaan', 'Tanggal Pekerjaan', () => (isi.tanggalPekerjaan > isi.tanggalBa ? 'Tidak boleh sesudah Tanggal BA' : '')],
    ...(operasi || jenis === 'Penggantian Trafo' ? [['sectionId', 'Section', () => (isi.sectionId ? '' : 'Pilih penyulang dan section')]] : []),
    ['kva', 'Kapasitas', () => cekAngka(isi.kva, { min: 1, max: 5000 })],
    ...(operasi ? [['konstruksi', 'Konstruksi', () => {
      const k = konstruksiMenurutKva(isi.kva, isi.konstruksi);
      if (k === null || k === isi.konstruksi) return wajib(isi.konstruksi);
      return k === 'Beton' ? 'Kapasitas di atas ' + BATAS_BETON_KVA + ' kVA wajib Beton' : 'Pilih Portal atau Cantol';
    }]] : []),
    ['merk', 'Merk trafo', () => wajib(isi.merk)],
    ['seri', 'Nomor Seri', () => wajib(isi.seri)],
    ['tahun', 'Tahun trafo', () => tahun(isi.tahun)],
    ['koordinat', 'Koordinat', () => cekKoordinat(isi.koordinat, operasi)],
    ['jurusan', 'Jurusan Terpasang', () => cekAngka(isi.jurusan, { min: 1, max: 12, bulat: true })],
    ['alamat', 'Alamat', () => wajib(isi.alamat)],
    ...(pakaiPhb ? [
      ['merkPhb', 'Merk PHB-TR', () => wajib(isi.merkPhb)],
      ['seriPhb', 'Nomor Seri PHB-TR', () => wajib(isi.seriPhb)],
      ['tahunPhb', 'Tahun PHB-TR', () => tahun(isi.tahunPhb)],
    ] : []),
    ...(jenis === 'Pemeriksaan Kubikel' ? [['konstruksi', 'Konstruksi', () => (isi.konstruksi === 'Beton' ? '' : 'Pemeriksaan Kubikel hanya untuk gardu berkonstruksi Beton')]] : []),
    // kubikel sebelum: wajib di Pengoperasian Beton, selain itu terisi dari master (boleh dikoreksi)
    ...(isi.konstruksi === 'Beton' && jenis !== 'Pemeriksaan Trafo' ? aturanKubikel(isi, '', operasi, tahun) : []),
    ...(operasi ? [['perluasanSutm', 'Panjang Perluasan SUTM', () => cekAngka(isi.perluasanSutm, { min: 0, max: 100, wajib: false })]] : []),
    ...(jenis === 'Penggantian Trafo' ? [
      ['kvaSesudah', 'Kapasitas Sesudah', () => cekAngka(isi.kvaSesudah, { min: 1, max: 5000 })],
      ['merkSesudah', 'Merk Trafo Sesudah', () => wajib(isi.merkSesudah)],
      ['seriSesudah', 'Nomor Seri Sesudah', () => wajib(isi.seriSesudah)],
      ['tahunSesudah', 'Tahun Trafo Sesudah', () => tahun(isi.tahunSesudah)],
      ['konstruksiSesudah', 'Konstruksi Sesudah', () => (konstruksiSesudahBa(isi) ? '' : 'Pilih Portal atau Cantol')],
      // 23 Nov 2026: konstruksi sesudah Beton = Asal Trafo tidak diisi, Kepemilikan otomatis Non-PLN
      ...(konstruksiSesudahBa(isi) !== 'Beton' ? [['asalTrafo', 'Asal Trafo', () => wajib(isi.asalTrafo)]] : []),
      ...(konstruksiSesudahBa(isi) !== 'Beton' && isi.asalTrafo === ASAL_EKS_GARDU_BA ? [['asalGardu', 'Nomor Gardu Asal', () => (isi.asalGardu ? '' : 'Pilih gardu asal trafo bongkaran')]] : []),
      // penyulang / section sesudah: Master Gardu ikut, OwnerId dihitung ulang server bila section berubah
      ['sectionIdSesudah', 'Section Sesudah', () => (isi.sectionIdSesudah ? '' : 'Pilih penyulang dan section sesudah')],
      ...(phbGantiBa(isi) ? [
        ['merkPhbSesudah', 'Merk PHB-TR Sesudah', () => wajib(isi.merkPhbSesudah)],
        ['seriPhbSesudah', 'Nomor Seri PHB-TR Sesudah', () => wajib(isi.seriPhbSesudah)],
        ['tahunPhbSesudah', 'Tahun PHB-TR Sesudah', () => tahun(isi.tahunPhbSesudah)],
        ['jurusanSesudah', 'Jumlah Jurusan Sesudah', () => cekAngka(isi.jurusanSesudah, { min: 1, max: 12, bulat: true })],
      ] : []),
      ...(kubikelBaruBa(isi) ? aturanKubikel(isi, 'Sesudah', true, tahun) : []),
    ] : []),
    ...(jenis === 'Relokasi Trafo' ? [
      ['alamatSesudah', 'Alamat Baru', () => wajib(isi.alamatSesudah)],
      ['koordinatSesudah', 'Koordinat Baru', () => cekKoordinat(isi.koordinatSesudah, true)],
      ['sectionIdSesudah', 'Section Sesudah', () => (isi.sectionIdSesudah ? '' : 'Pilih penyulang dan section sesudah')],
    ] : []),
    ...(BA_BONGKAR.includes(jenis) ? [
      ['alasanBongkar', 'Alasan Pembongkaran', () => wajib(isi.alasanBongkar)],
      ['lokasiPenyimpanan', 'Lokasi Penyimpanan Trafo', () => wajib(isi.lokasiPenyimpanan)],
    ] : []),
    ['foto', 'Foto', () => {
      const kurang = slotFormBa(jenis, isi).filter((s) => s.wajib && !foto.has(s.slot)).map((s) => s.label);
      return kurang.length ? 'Belum lengkap: ' + kurang.join(', ') : '';
    }],
    ['petugas1Id', 'Petugas 1', () => (isi.petugas1Id ? '' : 'Pilih Petugas 1')],
    ['petugas2Id', 'Petugas 2', () => (isi.petugas2Id && isi.petugas2Id === isi.petugas1Id ? 'Tidak boleh sama dengan Petugas 1' : '')],
  ];
  for (const [kolom, label, cek] of aturan) {
    const g = cek();
    if (g) return { kolom, pesan: label + ': ' + g };
  }
  return null;
}

/** Aturan isian kubikel (sufiks '' = sebelum, 'Sesudah'): teks wajib bila wajibAda, tahun 1950..tahun ini + 1 (kosong boleh bila tidak wajib). */
function aturanKubikel(isi, sufiks, wajibAda, tahun) {
  return KUBIKEL_KUNCI_BA.map((k) => [k + sufiks, labelKubikelBa(k, !!sufiks), () => (/^tahun/.test(k)
    ? tahun(isi[k + sufiks], wajibAda)
    : (wajibAda && !String(isi[k + sufiks] ?? '').trim() ? 'Wajib diisi' : ''))]);
}

/** v1.0.49 cek isian switching (sama fieldSwitchingBa_ server). */
function galatSwitching(jenis, isi, foto, wajib) {
  const aturan = [
    ['tanggalPekerjaan', 'Tanggal Pekerjaan', () => (isi.tanggalPekerjaan > isi.tanggalBa ? 'Tidak boleh sesudah Tanggal BA' : '')],
    ['jenisSwitching', 'Jenis Switching', () => (isi.jenisSwitching ? '' : 'Wajib dipilih')],
    ['namaSwitching', 'Nama Switching', () => wajib(isi.namaSwitching)],
    ['sectionId', 'Section', () => (isi.sectionId ? '' : 'Pilih penyulang dan section')],
    ['koordinat', 'Koordinat', () => cekKoordinat(isi.koordinat, false)],
    ...(swSesudah(jenis) ? [
      ['jenisSwitchingSesudah', 'Jenis Switching Sesudah', () => (isi.jenisSwitchingSesudah ? '' : 'Wajib dipilih')],
      ['namaSwitchingSesudah', 'Nama Switching Sesudah', () => wajib(isi.namaSwitchingSesudah)],
      ['sectionIdSesudah', 'Section Sesudah', () => (isi.sectionIdSesudah ? '' : 'Pilih penyulang dan section sesudah')],
      ['koordinatSesudah', 'Koordinat Sesudah', () => cekKoordinat(isi.koordinatSesudah, false)],
    ] : []),
    ['foto', 'Foto', () => {
      const kurang = slotFormBa(jenis).filter((s) => s.wajib && !foto.has(s.slot)).map((s) => s.label);
      return kurang.length ? 'Belum lengkap: ' + kurang.join(', ') : '';
    }],
    ['petugas1Id', 'Petugas 1', () => (isi.petugas1Id ? '' : 'Pilih Petugas 1')],
    ['petugas2Id', 'Petugas 2', () => (isi.petugas2Id && isi.petugas2Id === isi.petugas1Id ? 'Tidak boleh sama dengan Petugas 1' : '')],
  ];
  for (const [kolom, label, cek] of aturan) {
    const g = cek();
    if (g) return { kolom, pesan: label + ': ' + g };
  }
  return null;
}

/** v1.0.49 data simpanBaGardu switching. Opsional kosong tetap dikirim '' (ubah: boleh dikosongkan). */
function dataSwitching(jenis, baId, isi) {
  const t = (v) => String(v ?? '').trim();
  const ko = (v) => (cekKoordinat(v) === '' ? t(v).replace(/\s*,\s*/, ', ') : undefined);
  const d = {
    baId, jenis, tanggalBa: isi.tanggalBa, tanggalPekerjaan: isi.tanggalPekerjaan, jenisSwitching: isi.jenisSwitching,
    namaSwitching: t(isi.namaSwitching), sectionId: isi.sectionId, merk: t(isi.merk), tipe: t(isi.tipe), seri: t(isi.seri),
    catatan: t(isi.catatan), petugas1Id: isi.petugas1Id,
  };
  if (isi.petugas2Id) d.petugas2Id = isi.petugas2Id;
  if (ko(isi.koordinat)) d.koordinat = ko(isi.koordinat);
  if (swKerusakan(jenis)) d.kerusakan = t(isi.kerusakan);
  if (swSesudah(jenis)) {
    Object.assign(d, { jenisSwitchingSesudah: isi.jenisSwitchingSesudah, namaSwitchingSesudah: t(isi.namaSwitchingSesudah),
      sectionIdSesudah: isi.sectionIdSesudah, merkSesudah: t(isi.merkSesudah), tipeSesudah: t(isi.tipeSesudah),
      seriSesudah: t(isi.seriSesudah), asalSwitching: t(isi.asalSwitching) });
    if (ko(isi.koordinatSesudah)) d.koordinatSesudah = ko(isi.koordinatSesudah);
  }
  return d;
}

/** Isian -> data simpanBaGardu (sama HP _isi). Kunci kosong opsional tidak dikirim. */
export function dataSimpanBa(jenis, baId, isi) {
  if (baSwitching(jenis)) return dataSwitching(jenis, baId, isi);
  const n = (v) => { const x = angkaIsian(v); return x === null || Number.isNaN(x) ? undefined : x; };
  const t = (v) => String(v ?? '').trim();
  const beton = isi.konstruksi === 'Beton';
  const opsi = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== ''));
  const umum = {
    baId, jenis, tanggalBa: isi.tanggalBa, tanggalPekerjaan: isi.tanggalPekerjaan, alamat: t(isi.alamat), konstruksi: isi.konstruksi,
    kva: n(isi.kva), merk: t(isi.merk), seri: t(isi.seri), tahun: n(isi.tahun), jurusan: n(isi.jurusan),
    merkPhb: beton ? '' : t(isi.merkPhb), seriPhb: beton ? '' : t(isi.seriPhb), tahunPhb: beton ? undefined : n(isi.tahunPhb), catatan: t(isi.catatan),
    petugas1Id: isi.petugas1Id, petugas2Id: isi.petugas2Id || undefined,
  };
  const kubikel = (sufiks) => Object.fromEntries(KUBIKEL_KUNCI_BA.map((k) => [k + sufiks, /^tahun/.test(k) ? n(isi[k + sufiks]) : t(isi[k + sufiks])]));
  if (cekKoordinat(isi.koordinat) === '') umum.koordinat = t(isi.koordinat).replace(/\s*,\s*/, ', ');
  if (jenis === 'Pengoperasian Trafo') {
    return opsi({ ...umum, ...(beton ? kubikel('') : {}), prefix: isi.prefix, nomorBatalId: isi.nomorBatalId || undefined, sectionId: isi.sectionId,
      kepemilikan: beton ? 'Non-PLN' : isi.kepemilikan, perluasanSutm: n(isi.perluasanSutm), vendor: t(isi.vendor) });   // Beton = Non-PLN otomatis
  }
  const gardu = { garduId: isi.garduId, sectionId: isi.sectionId || undefined };
  if (jenis === 'Pemeriksaan Kubikel') {
    // tanpa PHB-TR (server menolak kunci PHB-TR); kubikel kosong = nilai master
    const { merkPhb: _m, seriPhb: _s, tahunPhb: _t, ...tanpaPhb } = umum;
    return { ...opsi({ ...tanpaPhb, ...gardu, ...kubikel('') }), kesimpulan: t(isi.kesimpulan), catatan: t(isi.catatan) };
  }
  if (jenis === 'Pemeriksaan Trafo') {
    // kosong tetap dikirim: kesimpulan / catatan / PHB-TR boleh dikosongkan saat ubah
    return { ...opsi({ ...umum, ...gardu }), merkPhb: t(isi.merkPhb), seriPhb: t(isi.seriPhb), kesimpulan: t(isi.kesimpulan), catatan: t(isi.catatan) };
  }
  if (jenis === 'Relokasi Trafo' || BA_BONGKAR.includes(jenis)) {
    // 21 Nov 2026: data trafo sebelum (kosong = master) + lokasi baru / alasan + lokasi penyimpanan; vendor / catatan boleh dikosongkan
    const khusus = jenis === 'Relokasi Trafo'
      ? { alamatSesudah: t(isi.alamatSesudah), sectionIdSesudah: isi.sectionIdSesudah,
        koordinatSesudah: cekKoordinat(isi.koordinatSesudah) === '' ? t(isi.koordinatSesudah).replace(/\s*,\s*/, ', ') : undefined }
      : { alasanBongkar: t(isi.alasanBongkar), lokasiPenyimpanan: t(isi.lokasiPenyimpanan) };
    return { ...opsi({ ...umum, garduId: isi.garduId, kepemilikan: isi.kepemilikan, ...(beton ? kubikel('') : {}), ...khusus }),
      vendor: t(isi.vendor), catatan: t(isi.catatan) };
  }
  const ganti = phbGantiBa(isi);
  const kubBaru = kubikelBaruBa(isi);
  const pilih = (sesudah, sebelum) => (ganti && t(sesudah) ? t(sesudah) : t(sebelum));
  return opsi({
    ...umum, garduId: isi.garduId, sectionId: isi.sectionId || undefined, sectionIdSesudah: isi.sectionIdSesudah || undefined,
    kepemilikan: konstruksiSesudahBa(isi) === 'Beton' ? 'Non-PLN' : isi.kepemilikan, vendor: t(isi.vendor),
    kvaSesudah: n(isi.kvaSesudah), merkSesudah: t(isi.merkSesudah), seriSesudah: t(isi.seriSesudah), tahunSesudah: n(isi.tahunSesudah),
    asalTrafo: konstruksiSesudahBa(isi) === 'Beton' ? '' : isi.asalTrafo === ASAL_EKS_GARDU_BA ? t(isi.asalGardu) : t(isi.asalTrafo), phbDiganti: ganti,
    konstruksiSesudah: konstruksiSesudahBa(isi), kubikelDiganti: beton && konstruksiSesudahBa(isi) === 'Beton' && !!isi.kubikelDiganti,
    ...(beton ? kubikel('') : {}), ...(kubBaru ? kubikel('Sesudah') : {}),
    merkPhbSesudah: pilih(isi.merkPhbSesudah, isi.merkPhb), seriPhbSesudah: pilih(isi.seriPhbSesudah, isi.seriPhb),
    tahunPhbSesudah: ganti && n(isi.tahunPhbSesudah) !== undefined ? n(isi.tahunPhbSesudah) : n(isi.tahunPhb),
    jurusanSesudah: ganti ? (n(isi.jurusanSesudah) ?? n(isi.jurusan)) : n(isi.jurusan),
  });
}

/** Data ubahBaGardu: tanpa jenis / nomor / gardu / Tanggal BA (tetap), + revision. */
export function dataUbahBa(jenis, baId, isi, revision) {
  const { jenis: _j, prefix: _p, nomorBatalId: _n, garduId: _g, tanggalBa: _t, ...sisa } = dataSimpanBa(jenis, baId, isi);
  return { ...sisa, revision };
}

// ---------------- foto ----------------

export const FOTO_BA_MAKS_MASUK = 25 * 1024 * 1024;   // file asli dari komputer / galeri
export const FOTO_BA_MAKS_BYTE = 2 * 1024 * 1024;     // = FOTO_MAKS_BYTE_ server
export const FOTO_BA_MAKS_SISI = 2048;                // = FOTO_MAKS_SISI_ server
export const TERIMA_FOTO_BA = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';
const TIPE_FOTO = { 'image/jpeg': 'JPEG', 'image/jpg': 'JPEG', 'image/pjpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WEBP' };
const EKSTENSI_FOTO = { jpg: 'JPEG', jpeg: 'JPEG', jfif: 'JPEG', png: 'PNG', webp: 'WEBP' };

/** Jenis gambar dari byte awal (tanda tangan file), null = bukan foto yang diterima. */
export function jenisGambarBytes(b) {
  if (!b || b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'JPEG';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'PNG';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'WEBP';
  return null;
}

/**
 * Guard foto: tipe MIME, ekstensi, ukuran, dan isi file (byte awal) harus foto JPEG / PNG / WebP. '' = boleh.
 * b = 16 byte awal file (Uint8Array).
 */
export function galatFileFoto(nama, tipe, ukuran, b) {
  const ext = String(nama || '').toLowerCase().split('.').pop();
  const dariTipe = TIPE_FOTO[String(tipe || '').toLowerCase()];
  if (!dariTipe || !EKSTENSI_FOTO[ext]) return 'Hanya file foto JPG, PNG, atau WebP.';
  if (!ukuran) return 'File kosong.';
  if (ukuran > FOTO_BA_MAKS_MASUK) return 'File terlalu besar (maks 25 MB).';
  if (!jenisGambarBytes(b)) return 'Isi file bukan foto (JPG / PNG / WebP).';
  return '';
}

/** Ukuran gambar sesudah diperkecil (sisi terpanjang <= maks), bulat. */
export function skalaFoto(lebar, tinggi, maks = FOTO_BA_MAKS_SISI) {
  const s = Math.min(1, maks / Math.max(lebar, tinggi));
  return { lebar: Math.max(1, Math.round(lebar * s)), tinggi: Math.max(1, Math.round(tinggi * s)) };
}

/**
 * Browser: File -> { jpeg: Uint8Array, url (pratinjau) }. Gagal dibaca sebagai gambar = Error (pesan siap tampil).
 * Foto diputar sesuai EXIF (createImageBitmap imageOrientation), diperkecil, lalu JPEG; mutu diturunkan sampai <= 2 MB.
 */
export async function fotoKeJpegBa(file) {
  const awal = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const galat = galatFileFoto(file.name, file.type, file.size, awal);
  if (galat) throw new Error(galat);
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error('Foto tidak bisa dibaca (rusak / bukan foto).'); }
  const { lebar, tinggi } = skalaFoto(bmp.width, bmp.height);
  const kanvas = document.createElement('canvas');
  kanvas.width = lebar; kanvas.height = tinggi;
  const ctx = kanvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, lebar, tinggi);   // PNG transparan = latar putih
  ctx.drawImage(bmp, 0, 0, lebar, tinggi);
  if (bmp.close) bmp.close();
  for (const mutu of [0.85, 0.75, 0.65, 0.55]) {
    const blob = await new Promise((ok) => kanvas.toBlob(ok, 'image/jpeg', mutu));
    if (!blob) break;
    if (blob.size <= FOTO_BA_MAKS_BYTE) return { jpeg: new Uint8Array(await blob.arrayBuffer()), url: URL.createObjectURL(blob) };
  }
  throw new Error('Foto terlalu besar sesudah diperkecil. Pakai foto lain.');
}
