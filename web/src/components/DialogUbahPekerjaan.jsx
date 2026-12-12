import { useEffect, useState } from 'react';

import { isianPekerjaan, pakaiRincian, payloadUbahPekerjaan } from '../ubahWo.js';
import Dialog from './Dialog.jsx';
import Ikon from './Ikon.jsx';
import SisiLoader from './SisiLoader.jsx';
import '../pages/penerusanWo.css';

/**
 * 9 Des 2026 (Ketua, mockup ubah-wo-web): admin memperbaiki isian pekerjaan tim yang sudah ada.
 * ROW / pekerjaan tunggal : jenis, jumlah, satuan, diameter, tanggal, catatan.
 * Hartek / Yantek (rincian): banyak pekerjaan + material per pekerjaan (tambah / hapus baris).
 * Bentuk isian mengikuti form tim; batas server 15 pekerjaan & 30 baris material.
 */
const MAKS_PEKERJAAN = 15;
const MAKS_MATERIAL = 30;

export default function DialogUbahPekerjaan({ p, sibuk, galat, onTutup, onSimpan }) {
  const [isi, setIsi] = useState(null);
  useEffect(() => { setIsi(p ? isianPekerjaan(p) : null); }, [p]);
  if (!p || !isi) return <Dialog buka={false} onTutup={onTutup} />;
  const rincian = pakaiRincian(p);
  const ubah = (k, v) => setIsi((x) => ({ ...x, [k]: v }));
  const ubahBaris = (i, k, v) => setIsi((x) => ({ ...x, rincian: x.rincian.map((r, j) => (j === i ? { ...r, [k]: v } : r)) }));
  const ubahBahan = (i, j, k, v) => setIsi((x) => ({
    ...x,
    rincian: x.rincian.map((r, ri) => (ri !== i ? r : { ...r, material: r.material.map((m, mi) => (mi === j ? { ...m, [k]: v } : m)) })),
  }));
  const tambahBaris = (i) => setIsi((x) => ({ ...x, rincian: x.rincian.map((r, j) => (j !== i ? r : { ...r, material: [...r.material, { nama: '', jumlah: '1', satuan: r.satuan || 'buah', kepemilikan: 'PLN' }] })) }));
  const buangBahan = (i, j) => setIsi((x) => ({ ...x, rincian: x.rincian.map((r, ri) => (ri !== i ? r : { ...r, material: r.material.filter((_, mi) => mi !== j) })) }));
  const tambahPekerjaan = () => setIsi((x) => ({ ...x, rincian: [...x.rincian, { nama: '', jumlah: '1', satuan: '', material: [] }] }));
  const buangPekerjaan = (i) => setIsi((x) => ({ ...x, rincian: x.rincian.filter((_, j) => j !== i) }));
  const jumlahMaterial = rincian ? isi.rincian.reduce((a, r) => a + r.material.length, 0) : 0;
  const payload = payloadUbahPekerjaan(p, isi);
  const adaUbah = Object.keys(payload).length > 2;
  const terlaluBanyak = rincian && (isi.rincian.length > MAKS_PEKERJAAN || jumlahMaterial > MAKS_MATERIAL);
  const kirim = (e) => {
    if (e) e.preventDefault();
    if (!adaUbah || terlaluBanyak) return;
    onSimpan(payload);
  };
  return (
    <Dialog buka judul="Ubah pekerjaan" sub={[p.kodeTl, p.pekerjaan, p.status].filter(Boolean).join(' · ')} kunci={sibuk} onTutup={onTutup}
      lebar="min(820px, 96vw)" tombolTutup>
      <form className="pw-ubah" onSubmit={kirim}>
        {!rincian && (
          <div className="pw-ubah-grid">
            <label>Jenis pekerjaan<input className="k-input" type="text" value={isi.pekerjaan} onChange={(e) => ubah('pekerjaan', e.target.value)} /></label>
            <label>Jumlah<input className="k-input" type="number" min="0" step="0.01" value={isi.jumlah} onChange={(e) => ubah('jumlah', e.target.value)} /></label>
            <label>Satuan<input className="k-input" type="text" value={isi.satuan} onChange={(e) => ubah('satuan', e.target.value)} /></label>
            <label>Diameter (cm)<input className="k-input" type="number" min="0" value={isi.diameter} onChange={(e) => ubah('diameter', e.target.value)} /></label>
            <label>Tanggal<input className="k-input" type="date" value={isi.tanggal} onChange={(e) => ubah('tanggal', e.target.value)} /></label>
          </div>
        )}

        {rincian && (
          <div className="pw-ubah-rincian">
            {isi.rincian.map((r, i) => (
              <fieldset key={i} className="pw-ubah-pk">
                <legend>Pekerjaan {i + 1}
                  {isi.rincian.length > 1 && (
                    <button type="button" className="k-tautan pw-ubah-buang" onClick={() => buangPekerjaan(i)} title="Hapus pekerjaan"><Ikon nama="hapus" ukuran={14} /> Hapus</button>
                  )}
                </legend>
                <div className="pw-ubah-grid">
                  <label>Nama pekerjaan<input className="k-input" type="text" value={r.nama} onChange={(e) => ubahBaris(i, 'nama', e.target.value)} /></label>
                  <label>Jumlah<input className="k-input" type="number" min="0" step="0.01" value={r.jumlah} onChange={(e) => ubahBaris(i, 'jumlah', e.target.value)} /></label>
                  <label>Satuan<input className="k-input" type="text" value={r.satuan} onChange={(e) => ubahBaris(i, 'satuan', e.target.value)} /></label>
                </div>
                {r.material.map((m, j) => (
                  <div key={j} className="pw-ubah-bahan">
                    <label>Material<input className="k-input" type="text" value={m.nama} onChange={(e) => ubahBahan(i, j, 'nama', e.target.value)} /></label>
                    <label>Jumlah<input className="k-input" type="number" min="0" step="0.01" value={m.jumlah} onChange={(e) => ubahBahan(i, j, 'jumlah', e.target.value)} /></label>
                    <label>Satuan<input className="k-input" type="text" value={m.satuan} onChange={(e) => ubahBahan(i, j, 'satuan', e.target.value)} /></label>
                    <label>Kepemilikan
                      <select className="k-input" value={m.kepemilikan} onChange={(e) => ubahBahan(i, j, 'kepemilikan', e.target.value)}>
                        <option value="PLN">PLN</option>
                        <option value="PELANGGAN">Pelanggan</option>
                      </select>
                    </label>
                    <button type="button" className="k-tombol k-tombol--teks pw-ubah-hapus-bahan" onClick={() => buangBahan(i, j)} title="Hapus material"><Ikon nama="hapus" ukuran={14} /></button>
                  </div>
                ))}
                {jumlahMaterial < MAKS_MATERIAL && (
                  <button type="button" className="k-tombol k-tombol--garis pw-ubah-tambah" onClick={() => tambahBaris(i)}>+ Tambah material</button>
                )}
              </fieldset>
            ))}
            {isi.rincian.length < MAKS_PEKERJAAN && (
              <button type="button" className="k-tombol k-tombol--garis pw-ubah-tambah" onClick={tambahPekerjaan}>+ Tambah pekerjaan</button>
            )}
          </div>
        )}

        <label className="pw-ubah-lebar">Catatan pekerjaan
          <textarea className="k-input" rows={2} value={isi.catatan} onChange={(e) => ubah('catatan', e.target.value)} />
        </label>
        {rincian && <label className="pw-ubah-lebar">Tanggal<input className="k-input" type="date" value={isi.tanggal} onChange={(e) => ubah('tanggal', e.target.value)} /></label>}
        <p className="k-catatan">Pekerjaan yang sudah tercatat di realisasi ikut diperbarui supaya laporan dan teks WA tim tetap sesuai.</p>
        {terlaluBanyak && <p className="k-pesan k-pesan--galat" role="alert">Maksimal {MAKS_PEKERJAAN} pekerjaan dan {MAKS_MATERIAL} baris material.</p>}
        {galat && <p className="k-pesan k-pesan--galat" role="alert">{galat}</p>}
        <div className="k-dialog-aksi">
          <button type="button" className="k-tombol k-tombol--teks" onClick={onTutup} disabled={sibuk}>Batal</button>
          <button type="submit" className="k-tombol k-tombol--utama" disabled={sibuk || !adaUbah || terlaluBanyak}>
            {sibuk && <SisiLoader ukuran={16} warna="#fff" label="Menyimpan" />}Simpan perubahan
          </button>
        </div>
      </form>
    </Dialog>
  );
}
