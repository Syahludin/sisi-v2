import { useEffect, useMemo, useState } from 'react';

import { opsiPenyulang, opsiSection, sertakanNilai } from '../jaringanPilihan.js';
import { isianTemuan, payloadUbahTemuan, pilihanJenisTemuan, pilihanSection } from '../ubahWo.js';
import Dialog from './Dialog.jsx';
import SisiLoader from './SisiLoader.jsx';
import '../pages/penerusanWo.css';

/**
 * 9 Des 2026 (Ketua, mockup ubah-wo-web): admin memperbaiki isian temuan yang sudah ada — jenis, objek, tier,
 * penyulang, section, nomor tiang / gardu, tanggal, koordinat, deskripsi. Foto tidak diubah di sini.
 * Pilihan jenis / penyulang / section dibangun dari data yang sudah dimuat (tanpa memanggil master lagi).
 * onSimpan(payload) dipanggil pemanggil (api ubahTemuanWoAdmin) dan dialog ditutup bila berhasil.
 */
export default function DialogUbahTemuan({ t, daftar, jaringan, sibuk, galat, onTutup, onSimpan }) {
  const [isi, setIsi] = useState(null);
  useEffect(() => { setIsi(t ? isianTemuan(t) : null); }, [t]);
  const semua = useMemo(() => [...(daftar || []), t].filter(Boolean), [daftar, t]);
  const jenis = useMemo(() => pilihanJenisTemuan(semua), [semua]);
  // 9 Des 2026 (Ketua): pilihan penyulang/section dari db_Jaringan (urut `urutan`), bukan dari daftar temuan
  const adaMaster = !!(jaringan && jaringan.penyulang && jaringan.penyulang.length);
  const penyulang = useMemo(() => {
    if (adaMaster) return sertakanNilai(opsiPenyulang(jaringan), isi?.penyulang).map((o) => o.nilai);
    return [...new Set(semua.map((x) => String(x.penyulang || '').trim()).filter(Boolean))].sort();
  }, [adaMaster, jaringan, isi?.penyulang, semua]);
  const section = useMemo(() => {
    if (adaMaster) return sertakanNilai(opsiSection(jaringan, isi?.penyulang), isi?.section).map((o) => o.nilai);
    const s = pilihanSection(semua, isi?.penyulang);
    const kini = String(t?.section || '').trim();
    return kini && !s.includes(kini) ? [...s, kini].sort() : s;
  }, [adaMaster, jaringan, isi?.penyulang, isi?.section, semua, t?.section]);
  if (!t || !isi) return <Dialog buka={false} onTutup={onTutup} />;
  const ubah = (k, v) => setIsi((x) => ({ ...x, [k]: v }));
  const payload = payloadUbahTemuan(t, isi);
  const adaUbah = Object.keys(payload).length > 2;
  const kirim = (e) => {
    if (e) e.preventDefault();
    if (!adaUbah) return;
    onSimpan(payload);
  };
  return (
    <Dialog buka judul="Ubah temuan" sub={t.kodeTemuan + ' · ' + (t.jenisTemuan || 'Temuan')} kunci={sibuk} onTutup={onTutup}
      lebar="min(760px, 96vw)" tombolTutup>
      <form className="pw-ubah" onSubmit={kirim}>
        <div className="pw-ubah-grid">
          <label>Jenis temuan
            <select className="k-input" value={isi.jenisTemuanId} onChange={(e) => ubah('jenisTemuanId', e.target.value)}>
              {!jenis.some((x) => x.id === isi.jenisTemuanId) && <option value={isi.jenisTemuanId}>{t.jenisTemuan || '-'}</option>}
              {jenis.map((x) => <option key={x.id} value={x.id}>{x.nama}</option>)}
            </select>
          </label>
          <label>Objek inspeksi
            <select className="k-input" value={isi.objekInspeksi} onChange={(e) => ubah('objekInspeksi', e.target.value)}>
              {['Jaringan', 'Gardu'].map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </label>
          <label>Tier inspeksi
            <select className="k-input" value={isi.tierInspeksi} onChange={(e) => ubah('tierInspeksi', e.target.value)}>
              {['Tier 1', 'Tier 2'].map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </label>
          <label>Penyulang
            <select className="k-input" value={isi.penyulang} onChange={(e) => {
              const baru = e.target.value;
              const adaSection = adaMaster ? opsiSection(jaringan, baru).some((o) => o.nilai === isi.section) : true;
              setIsi((x) => ({ ...x, penyulang: baru, ...(adaSection ? {} : { section: '' }) }));
            }}>
              {!penyulang.includes(isi.penyulang) && <option value={isi.penyulang}>{isi.penyulang || '-'}</option>}
              {penyulang.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </label>
          <label>Section
            <select className="k-input" value={isi.section} onChange={(e) => ubah('section', e.target.value)}>
              {!section.includes(isi.section) && <option value={isi.section}>{isi.section || '-'}</option>}
              {section.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </label>
          {isi.objekInspeksi === 'Gardu' ? (
            <label>No gardu<input className="k-input" type="text" value={isi.noGardu} onChange={(e) => ubah('noGardu', e.target.value)} /></label>
          ) : (
            <label>Nomor tiang<input className="k-input" type="text" value={isi.nomorTiang} onChange={(e) => ubah('nomorTiang', e.target.value)} /></label>
          )}
          <label>Tanggal temuan<input className="k-input" type="date" value={isi.tanggal} onChange={(e) => ubah('tanggal', e.target.value)} /></label>
          <label>Koordinat (lat, lng)<input className="k-input" type="text" value={isi.koordinat} placeholder="-2.5561, 105.7781" onChange={(e) => ubah('koordinat', e.target.value)} /></label>
        </div>
        <label className="pw-ubah-lebar">Deskripsi temuan
          <textarea className="k-input" rows={3} value={isi.deskripsi} onChange={(e) => ubah('deskripsi', e.target.value)} />
        </label>
        <p className="k-catatan">Kode temuan tidak berubah; perubahan dicatat di log audit (siapa, kapan, apa yang diubah).</p>
        {galat && <p className="k-pesan k-pesan--galat" role="alert">{galat}</p>}
        <div className="k-dialog-aksi">
          <button type="button" className="k-tombol k-tombol--teks" onClick={onTutup} disabled={sibuk}>Batal</button>
          <button type="submit" className="k-tombol k-tombol--utama" disabled={sibuk || !adaUbah}>
            {sibuk && <SisiLoader ukuran={16} warna="#fff" label="Menyimpan" />}Simpan perubahan
          </button>
        </div>
      </form>
    </Dialog>
  );
}
