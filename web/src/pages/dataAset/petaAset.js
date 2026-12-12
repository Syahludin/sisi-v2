/**
 * Peta Aset (tab baru menu Data Aset, 9 Des 2026 permintaan Ketua): semua aset TIANG yang sudah TERVERIFIKASI.
 * Data dari `getPetaTiang` (hanya status_verifikasi = TERVERIFIKASI; titik memakai koordinat verifikasi, cadangan koordinat terdaftar).
 * Berkas ini murni (tanpa React / Leaflet) supaya bisa diuji Node.
 */

export const WARNA_ASET = '#16a34a';

const teks = (v) => (v == null ? '' : String(v).trim());

/** Bentuk jawaban getPetaTiang -> titik + garis siap gambar (koordinat sah, 0,0 dibuang). */
export function bacaPetaAset(data) {
  const titik = [];
  for (const [i, t] of (data?.titik || []).entries()) {
    const lat = Number(t?.lat);
    const lng = Number(t?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) continue;
    titik.push({
      id: t?.tiangId ? String(t.tiangId) : 't' + i,
      nama: teks(t?.nama),
      nomor: teks(t?.nomorTiang) || teks(t?.nama),
      kode: teks(t?.kode),
      jenis: teks(t?.jenisTiang),
      waktu: teks(t?.verifikasiTerakhir),
      penyulang: [...new Set((t?.penyulang || []).map(teks).filter(Boolean))],
      lat,
      lng,
    });
  }
  const perId = new Map(titik.map((t) => [t.id, t]));
  const garis = (data?.garis || [])
    .map((g) => ({ a: perId.get(teks(g?.tiangId)), b: perId.get(teks(g?.indukTiangId)), penyulang: teks(g?.penyulang) }))
    .filter((g) => g.a && g.b);
  return { titik, garis, tanpaKoordinat: Number(data?.tanpaKoordinat) || 0 };
}

/** Daftar penyulang unik (untuk saringan), urut abjad. */
export function daftarPenyulang(titik) {
  const set = new Set();
  for (const t of titik || []) for (const p of t.penyulang || []) set.add(p);
  return [...set].sort((a, b) => a.localeCompare(b, 'id'));
}

/** Saring titik menurut penyulang + kata kunci (nomor tiang, nama, jalur, penyulang). */
export function saringPetaAset(titik, { penyulang = '', cari = '' } = {}) {
  const kata = teks(cari).toLowerCase();
  return (titik || []).filter((t) => {
    if (penyulang && !(t.penyulang || []).includes(penyulang)) return false;
    if (!kata) return true;
    return [t.nomor, t.nama, t.kode, ...(t.penyulang || [])].join(' ').toLowerCase().includes(kata);
  });
}

/** Angka ringkas untuk kepala tab. */
export function ringkasPetaAset(titik, tanpaKoordinat = 0) {
  const daftar = titik || [];
  return {
    titik: daftar.length,
    penyulang: daftarPenyulang(daftar).length,
    tanpaKoordinat: Number(tanpaKoordinat) || 0,
    tanpaNomor: daftar.filter((t) => !t.nomor).length,
  };
}

/** Tanggal verifikasi untuk popup: '2026-12-09 10.15' -> '9 Des 2026, 10.15' (zona Asia/Jakarta bila berbentuk ISO). */
export function teksWaktu(iso) {
  const s = teks(iso);
  if (!s) return '';
  const coba = new Date(s.replace(' ', 'T'));
  if (Number.isNaN(coba.getTime())) return s;
  return new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(coba).replace('.', ':');
}
