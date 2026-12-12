/**
 * Menu Hasil C4A (OPS_C4A, 26 Nov 2026), logika murni. Jawaban getHasilC4a: { penyulang: [{ nama, asetKm, c4aKm, timKm, tiang, akhir, temuan: { baru, onProgress, selesai },
 * section: [...] }], orang: [...], asetKm, dari, sampai, hariIni }. Hasil inspeksi = C4A + tim inspeksi (tiang x 0,05 km, dihitung server).
 */
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const bulat = (v) => Math.round((Number(v) || 0) * 100) / 100;
const kecil = (v) => String(v || '').trim().toLowerCase();

/** Persen terinspeksi dari aset (C4A + tim inspeksi) / aset, dibulatkan, dibatasi 100. Tanpa aset = null (tak ada penyebut). */
export function persenAset(c4aKm, timKm, asetKm) {
  if (!(Number(asetKm) > 0)) return null;
  return Math.min(100, Math.round(((Number(c4aKm) || 0) + (Number(timKm) || 0)) / Number(asetKm) * 100));
}

/** '2026-11-22' -> 'Nov 2026'; kosong = '–'. */
export const labelBulan = (iso) => (/^\d{4}-\d{2}/.test(iso || '') ? `${BULAN[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}` : '–');

/** Selisih bulan kalender antara tanggal inspeksi terakhir dan hari ini (0 = bulan ini); kosong = null. */
export function umurBulan(akhir, hariIni) {
  if (!/^\d{4}-\d{2}/.test(akhir || '') || !/^\d{4}-\d{2}/.test(hariIni || '')) return null;
  return (Number(hariIni.slice(0, 4)) * 12 + Number(hariIni.slice(5, 7))) - (Number(akhir.slice(0, 4)) * 12 + Number(akhir.slice(5, 7)));
}

/** Warna lencana bulan: baru (<= 1 bulan), sdg (<= 4 bulan), tua (lebih lama), belum (tak pernah). */
export const kelasUmur = (m) => (m === null || m === undefined ? 'belum' : m <= 1 ? 'baru' : m <= 4 ? 'sdg' : 'tua');

/** Saring penyulang terpilih (kosong = semua, tanpa beda huruf besar / kecil); asetKm dihitung ulang dari penyulang yang tampil. */
export function saringHasil(r, penyulang = []) {
  const pilih = new Set(penyulang.map(kecil));
  const daftar = (r.penyulang || []).filter((p) => !pilih.size || pilih.has(kecil(p.nama)));
  return { ...r, penyulang: daftar, asetKm: bulat(daftar.reduce((a, p) => a + (Number(p.asetKm) || 0), 0)) };
}

/**
 * Urut penyulang: persentase terinspeksi (dibatasi 100) terbesar dulu; seri = hasil kms terbesar, lalu nama; penyulang tanpa aset di bawah (urut hasil, lalu nama).
 * Mengembalikan salinan baru.
 */
export function urutkanHasil(daftar) {
  const hasil = (p) => (Number(p.c4aKm) || 0) + (Number(p.timKm) || 0);
  const persen = (p) => persenAset(p.c4aKm, p.timKm, p.asetKm);
  return [...(daftar || [])].sort((a, b) => {
    const pa = persen(a), pb = persen(b);
    if ((pa === null) !== (pb === null)) return pa === null ? 1 : -1;
    return ((pb ?? 0) - (pa ?? 0)) || (hasil(b) - hasil(a)) || String(a.nama).localeCompare(String(b.nama), 'id', { numeric: true });
  });
}

/**
 * Ringkasan kartu atas: total aset, hasil inspeksi (kms) dengan tiap penyulang dibatasi asetnya sendiri (hasil yang melebihi aset tidak dihitung dua kali;
 * penyulang tanpa aset tidak ikut), persen keseluruhan, dan jumlah temuan per status.
 */
export function ringkasHasil(r) {
  const daftar = r.penyulang || [];
  const asetKm = daftar.reduce((a, p) => a + (Number(p.asetKm) || 0), 0);
  const hasilKm = daftar.reduce((a, p) => (Number(p.asetKm) > 0 ? a + Math.min(Number(p.asetKm), (Number(p.c4aKm) || 0) + (Number(p.timKm) || 0)) : a), 0);
  const t = daftar.reduce((a, p) => ({ baru: a.baru + p.temuan.baru, onProgress: a.onProgress + p.temuan.onProgress, selesai: a.selesai + p.temuan.selesai }), { baru: 0, onProgress: 0, selesai: 0 });
  return { asetKm: bulat(asetKm), hasilKm: bulat(hasilKm), persen: asetKm > 0 ? Math.round(hasilKm / asetKm * 100) : null, temuan: t.baru + t.onProgress + t.selesai, ...t };
}
