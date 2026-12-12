/**
 * 9 Des 2026 (Ketua, mockup ubah-wo-web): bantu layar "Ubah temuan" / "Ubah pekerjaan" di web admin.
 * Semua fungsi di sini murni (tanpa React) supaya bisa diuji: menyusun isian awal dari data server,
 * membandingkan isian baru dengan data lama (kirim yang berubah saja), dan merapikan tampilan rincian.
 */

const teks = (v) => (v === null || v === undefined ? '' : String(v)).trim();

/** Angka isian: '' / null = null (dikosongkan), selain itu Number (NaN -> null). */
export function angkaIsian(v) {
  const s = teks(v).replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Isian awal dialog Ubah Temuan (nilai server -> bentuk isian). */
export function isianTemuan(t) {
  return {
    jenisTemuanId: teks(t?.jenisTemuanId),
    objekInspeksi: teks(t?.objekInspeksi) || 'Jaringan',
    tierInspeksi: teks(t?.tierInspeksi) || 'Tier 2',
    penyulang: teks(t?.penyulang),
    section: teks(t?.section),
    nomorTiang: teks(t?.nomorTiang),
    noGardu: teks(t?.noGardu),
    tanggal: teks(t?.tanggal),
    koordinat: teks(t?.koordinat),
    deskripsi: teks(t?.deskripsi),
  };
}

const KUNCI_TEMUAN = ['jenisTemuanId', 'objekInspeksi', 'tierInspeksi', 'penyulang', 'section', 'nomorTiang', 'noGardu', 'tanggal', 'koordinat', 'deskripsi'];

/** Payload ubahTemuanWoAdmin: hanya isian yang BERUBAH + temuanId + revision. Kosong = tidak ada perubahan. */
export function payloadUbahTemuan(t, isian) {
  const awal = isianTemuan(t);
  const isi = {};
  KUNCI_TEMUAN.forEach((k) => {
    const baru = teks(isian?.[k]);
    if (baru !== teks(awal[k])) isi[k] = baru;
  });
  if ('deskripsi' in isi && !isi.deskripsi) delete isi.deskripsi;   // deskripsi tidak wajib, tidak boleh dikirim kosong
  return { temuanId: teks(t?.temuanId), revision: Number(t?.revision) || 1, ...isi };
}

/** Isian awal dialog Ubah Pekerjaan (ROW: kolom tunggal; Hartek/Yantek: rincian pekerjaan + material). */
export function isianPekerjaan(p) {
  const rincian = p && p.rincian && Array.isArray(p.rincian.pekerjaan) ? p.rincian.pekerjaan : null;
  return {
    tanggal: teks(p?.tanggal),
    catatan: teks(p?.catatan),
    pekerjaan: teks(p?.pekerjaan),
    pekerjaanLainnya: teks(p?.pekerjaanLainnya),
    jenisId: teks(p?.jenisId),
    jumlah: teks(p?.jumlah === null || p?.jumlah === undefined ? '' : p.jumlah),
    satuan: teks(p?.satuan),
    diameter: teks(p?.diameter === null || p?.diameter === undefined ? '' : p.diameter),
    rincian: rincian
      ? rincian.map((x) => ({
        id: teks(x.id),
        jenisId: teks(x.jenisId),
        nama: teks(x.nama),
        jumlah: teks(x.jumlah),
        satuan: teks(x.satuan),
        material: (Array.isArray(x.material) ? x.material : []).map((m) => ({
          id: teks(m.id), materialId: teks(m.materialId), nama: teks(m.nama),
          jumlah: teks(m.jumlah), satuan: teks(m.satuan), kepemilikan: teks(m.kepemilikan) || 'PLN',
        })),
      }))
      : null,
  };
}

/** Rincian isian -> rincian yang dikirim ke server (angka jadi number, baris kosong dibuang). */
export function rincianKirim(rincian) {
  return (Array.isArray(rincian) ? rincian : [])
    .filter((x) => teks(x.nama))
    .map((x) => ({
      ...(teks(x.id) ? { id: teks(x.id) } : {}),
      ...(teks(x.jenisId) ? { jenisId: teks(x.jenisId) } : {}),
      nama: teks(x.nama),
      jumlah: angkaIsian(x.jumlah) ?? 0,
      satuan: teks(x.satuan),
      material: (Array.isArray(x.material) ? x.material : [])
        .filter((m) => teks(m.nama))
        .map((m) => ({
          ...(teks(m.id) ? { id: teks(m.id) } : {}),
          ...(teks(m.materialId) ? { materialId: teks(m.materialId) } : {}),
          nama: teks(m.nama), jumlah: angkaIsian(m.jumlah) ?? 0, satuan: teks(m.satuan),
          kepemilikan: (teks(m.kepemilikan) || 'PLN').toUpperCase(),
        })),
    }));
}

/** Payload ubahPekerjaanWoAdmin: hanya isian yang berubah. rincian dikirim sebagai JSON teks. */
export function payloadUbahPekerjaan(p, isian) {
  const awal = isianPekerjaan(p);
  const isi = {};
  ['tanggal', 'catatan', 'pekerjaan', 'pekerjaanLainnya', 'jenisId', 'satuan'].forEach((k) => {
    const baru = teks(isian?.[k]);
    if (baru !== teks(awal[k])) isi[k] = baru;
  });
  ['jumlah', 'diameter'].forEach((k) => {
    const baru = angkaIsian(isian?.[k]);
    const lama = awal[k] === '' ? null : angkaIsian(awal[k]);
    if (baru !== lama) isi[k] = baru === null ? 0 : baru;
  });
  if (isian?.rincian) {
    const baru = JSON.stringify(rincianKirim(isian.rincian));
    if (baru !== JSON.stringify(rincianKirim(awal.rincian))) isi.rincian = baru;
  }
  return { tlId: teks(p?.tlId), revision: Number(p?.revision) || 1, ...isi };
}

/** Pilihan jenis temuan dari data yang sudah dimuat (jenisTemuanId unik, urut nama). */
export function pilihanJenisTemuan(daftar) {
  const peta = new Map();
  (Array.isArray(daftar) ? daftar : []).forEach((t) => {
    const id = teks(t?.jenisTemuanId);
    const nama = teks(t?.jenisTemuan);
    if (id && nama && !peta.has(id)) peta.set(id, nama);
  });
  return [...peta.entries()].map(([id, nama]) => ({ id, nama })).sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
}

/** Pilihan section untuk satu penyulang (dari data yang sudah dimuat). */
export function pilihanSection(daftar, penyulang) {
  const set = new Set();
  (Array.isArray(daftar) ? daftar : []).forEach((t) => {
    if (teks(t?.penyulang) !== teks(penyulang)) return;
    const s = teks(t?.section);
    if (s) set.add(s);
  });
  return [...set].sort((a, b) => a.localeCompare(b, 'id'));
}

/** Baris rincian untuk ditampilkan ringkas, mis. "Ganti isolator 2 buah (Isolator pin 20 kV 2 buah PLN)". */
export function ringkasRincian(p) {
  const r = p && p.rincian && Array.isArray(p.rincian.pekerjaan) ? p.rincian.pekerjaan : [];
  if (!r.length) return '';
  return r.map((x) => {
    const dasar = [teks(x.nama), teks(x.jumlah), teks(x.satuan)].filter(Boolean).join(' ');
    const m = (Array.isArray(x.material) ? x.material : [])
      .map((y) => [teks(y.nama), teks(y.jumlah), teks(y.satuan), teks(y.kepemilikan)].filter(Boolean).join(' '));
    return dasar + (m.length ? ' (' + m.join(', ') + ')' : '');
  }).join(', ');
}

/** true = pekerjaan ini memakai rincian (banyak pekerjaan + material), bukan kolom tunggal. */
export function pakaiRincian(p) {
  return !!(p && p.rincian && Array.isArray(p.rincian.pekerjaan) && p.rincian.pekerjaan.length);
}
