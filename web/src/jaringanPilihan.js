/**
 * 9 Des 2026 (Ketua): dropdown penyulang & section di web mengambil nilai dari db_Jaringan (master `getMaster`
 * modul "jaringan") dan diurutkan menurut kolom `urutan` dari kecil ke besar — bukan lagi dari daftar temuan yang
 * kebetulan tampil, supaya penyulang/section yang belum punya temuan tetap bisa dipilih.
 */
const teks = (v) => (v === null || v === undefined ? '' : String(v)).trim();

/** Urut baku: `urutan` kecil dulu, lalu nama (abjad) bila urutan sama / kosong. */
export function urutMaster(a, b) {
  const ua = Number(a?.urutan) || 0, ub = Number(b?.urutan) || 0;
  if (ua !== ub) return ua - ub;
  return teks(a?.nama).localeCompare(teks(b?.nama), 'id');
}

/**
 * Master db_Jaringan -> { section: [{id, penyulang, section, urutan}] terurut, penyulang: [nama...] terurut }.
 * Baris nonaktif (aktif === false) dilewati; penyulang diurutkan menurut `urutan` terkecil anggotanya.
 */
export function susunJaringan(isiMaster) {
  const baris = (Array.isArray(isiMaster) ? isiMaster : [])
    .filter((r) => r && r.aktif !== false && teks(r.section) && teks(r.penyulang))
    .map((r) => ({ id: teks(r.id), penyulang: teks(r.penyulang), section: teks(r.section), urutan: Number(r.urutan) || 0 }))
    .sort((a, b) => urutMaster({ nama: a.section, urutan: a.urutan }, { nama: b.section, urutan: b.urutan }));
  const terkecil = new Map();
  baris.forEach((r) => {
    const kini = terkecil.get(r.penyulang);
    if (kini === undefined || r.urutan < kini) terkecil.set(r.penyulang, r.urutan);
  });
  const penyulang = [...terkecil.entries()]
    .map(([nama, urutan]) => ({ nama, urutan }))
    .sort(urutMaster)
    .map((x) => x.nama);
  return { section: baris, penyulang };
}

/** Pilihan dropdown penyulang: [{ nilai, label }]. */
export function opsiPenyulang(jaringan) {
  return (jaringan?.penyulang || []).map((nama) => ({ nilai: nama, label: nama }));
}

/** Pilihan dropdown section untuk satu penyulang, terurut menurut `urutan`. */
export function opsiSection(jaringan, penyulang) {
  const nama = teks(penyulang);
  return (jaringan?.section || [])
    .filter((r) => r.penyulang === nama)
    .sort((a, b) => urutMaster({ nama: a.section, urutan: a.urutan }, { nama: b.section, urutan: b.urutan }))
    .map((r) => ({ nilai: r.section, label: r.section, id: r.id }));
}

/** Isi master jaringan dari jawaban api() `getMaster` (amplop { data: { modul: { jaringan: { isi } } } }). */
export function jaringanDariJawaban(jawaban) {
  const isi = jawaban?.data?.modul?.jaringan?.isi
    || jawaban?.modul?.jaringan?.isi
    || (Array.isArray(jawaban?.data?.modul) ? jawaban.data.modul : null);
  return susunJaringan(isi || []);
}

/** Gabungkan hasil master dengan nilai yang sedang dipakai (supaya nilai lama tidak hilang bila tidak ada di master). */
export function sertakanNilai(opsi, nilai) {
  const v = teks(nilai);
  if (!v || opsi.some((o) => o.nilai === v)) return opsi;
  return [{ nilai: v, label: v + ' (tidak ada di db_Jaringan)' }, ...opsi];
}
