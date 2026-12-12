import { jarakMeter, uraiKoordinat } from '../../tiang.js';

/** Aturan peta pemilihan titik tiang (web admin) — dipakai PetaPilihTiang.jsx; bagian murni supaya bisa diuji. */
export const ZOOM_AWAL = 18;
/** Citra Esri tidak punya ubin lebih dekat dari zoom 17 di wilayah kita; di atas itu ubin diperbesar (sama seperti HP). */
export const ZOOM_NATIVE_SATELIT = 17;
export const TOLERANSI_METER = 50;
/** Warna tanda peta (9 Des 2026, Ketua): tiang yang SEDANG DIBUKA = hijau, koordinat TERDAFTAR = oranye (pin), tiang lain = abu. */
export const WARNA_TANDA_AKTIF = '#16a34a';
export const WARNA_TANDA_TERDAFTAR = '#f59e0b';
export const WARNA_TANDA_ABU = '#8a9490';

/** Teks jarak untuk tampilan: < 1000 m -> "42 m"; >= 1000 m -> "1,20 km" (desimal koma). */
export function teksJarak(m) {
  if (m === null || m === undefined || m === '') return '';
  const n = Number(m);
  if (!Number.isFinite(n) || n < 0) return '';
  return n >= 1000 ? (n / 1000).toFixed(2).replace('.', ',') + ' km' : Math.round(n).toLocaleString('id-ID') + ' m';
}

/** "lat, lng" rapi 6 desimal. */
export function teksTitik(lat, lng) {
  return Number(lat).toFixed(6) + ', ' + Number(lng).toFixed(6);
}

/** Titik awal peta: koordinat isian -> koordinat terdaftar -> pusat ULP (default [-3, 106.45]). */
export function titikAwal(koordinat, terdaftar, pusat = [-3, 106.45]) {
  const k = uraiKoordinat(koordinat);
  if (k) return { lat: k[0], lng: k[1] };
  if (terdaftar && terdaftar.length === 2 && Number.isFinite(terdaftar[0]) && Number.isFinite(terdaftar[1])) return { lat: terdaftar[0], lng: terdaftar[1] };
  return { lat: pusat[0], lng: pusat[1] };
}

/** Keterangan jarak ke koordinat terdaftar: { m, teks, jauh } — jauh bila melewati toleransi (server tetap menanyakan dasar). */
export function jarakTerdaftar(lat, lng, terdaftar, toleransi = TOLERANSI_METER) {
  if (!terdaftar || terdaftar.length !== 2) return { m: null, teks: 'Koordinat terdaftar belum ada', jauh: false };
  const m = jarakMeter(terdaftar[0], terdaftar[1], Number(lat), Number(lng));
  return { m, teks: Math.round(m).toLocaleString('id-ID') + ' m dari koordinat terdaftar', jauh: m > toleransi };
}

/**
 * Koordinat yang ditampilkan di peta untuk satu tiang.
 * 9 Des 2026 (Ketua): tiang yang SUDAH TERVERIFIKASI memakai koordinat hasil verifikasi; selain itu koordinat
 * tersimpan, lalu koordinat terdaftar (GIS/ITB) sebagai cadangan — supaya tiang tidak hilang dari peta.
 */
export function koordPetaTiang(t) {
  if (!t) return null;
  const sah = (a, b) => Number.isFinite(Number(a)) && Number.isFinite(Number(b)) && !(Number(a) === 0 && Number(b) === 0);
  const verifikasi = String(t.statusVerifikasi || '').toUpperCase() === 'TERVERIFIKASI';
  if (sah(t.lat, t.lng)) return { lat: Number(t.lat), lng: Number(t.lng), sumber: verifikasi ? 'TERVERIFIKASI' : 'TERSIMPAN' };
  if (sah(t.latAset, t.lngAset)) return { lat: Number(t.latAset), lng: Number(t.lngAset), sumber: 'TERDAFTAR' };
  return null;
}

/** Titik tiang lain di jalur yang sama (acuan abu-abu): hanya yang punya koordinat dan bukan tiang ini. */
export function titikJalur(jalur, tiangId) {
  const hasil = [];
  for (const t of jalur || []) {
    if (!t || t.tiangId === tiangId) continue;
    const k = koordPetaTiang(t);
    if (!k) continue;
    hasil.push({ id: t.tiangId, lat: k.lat, lng: k.lng, sumber: k.sumber, nama: t.nomorTiang || t.nama || t.tiangId });
  }
  return hasil;
}
