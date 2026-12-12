import { useState } from 'react';

import Ikon from '../../components/Ikon.jsx';
import SisiLoader from '../../components/SisiLoader.jsx';
import { JENIS_FOTO, bentukPermintaan, cekPermintaan, daftarBagian, ringkasUkuran } from '../../eksporFoto.js';
import { kodeGalat, pesan } from '../../pesan.js';
import '../koreksiData.css';

/**
 * Ekspor Foto (menu OPS_EKSPOR_FOTO, admin): pilih kumpulan foto + rentang tanggal, lihat jumlah dan ukuran, unduh ZIP per bagian
 * (foto baru, di server Hostinger) dan CSV link Drive (foto lama). Logika murni di eksporFoto.js.
 */
export default function EksporFoto({ api, unduh }) {
  const [isian, setIsian] = useState({ jenis: 'wo', dari: '', sampai: '', penyulang: '', tim: '', kode: '' });
  const [ringkas, setRingkas] = useState(null);
  const [sibuk, setSibuk] = useState('');
  const [galat, setGalat] = useState('');
  const [cek, setCek] = useState({});
  const ubah = (k) => (e) => { setIsian({ ...isian, [k]: e.target.value }); setRingkas(null); };

  const hitung = async () => {
    const g = cekPermintaan(isian);
    setCek(g);
    if (Object.keys(g).length) return;
    setSibuk('hitung'); setGalat('');
    try { setRingkas((await api('getDaftarFoto', bentukPermintaan(isian), { langsung: true })).data); } catch (e) { setGalat(pesan(kodeGalat(e))); }
    setSibuk('');
  };

  const simpanBerkas = async (aksi, tambah, kunci) => {
    setSibuk(kunci); setGalat('');
    try {
      const { blob, nama } = await unduh(aksi, { ...bentukPermintaan(isian), ...tambah });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = nama;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 120000);
    } catch (e) { setGalat(pesan(kodeGalat(e))); }
    setSibuk('');
  };

  return (
    <div className="hlm kd">
      <header className="hlm-header">
        <div className="hlm-judul">
          <span className="hlm-label">Temuan &amp; Penerusan</span>
          <h1>Ekspor Foto</h1>
          <p>Foto baru (di server) diunduh sebagai ZIP per bagian, maksimal 100 MB atau 300 foto tiap bagian. Foto lama yang hanya ada di Drive diunduh sebagai daftar link (CSV).</p>
        </div>
      </header>

      <div className="kd-saring">
        <label className="k-medan"><span className="k-label">Kumpulan foto</span>
          <select className={'k-input' + (cek.jenis ? ' k-input--galat' : '')} value={isian.jenis} onChange={ubah('jenis')}>{JENIS_FOTO.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        </label>
        <label className="k-medan"><span className="k-label">Dari tanggal</span><input className="k-input" type="date" value={isian.dari} onChange={ubah('dari')} /></label>
        <label className="k-medan"><span className="k-label">Sampai tanggal</span><input className={'k-input' + (cek.sampai ? ' k-input--galat' : '')} type="date" value={isian.sampai} onChange={ubah('sampai')} />{cek.sampai && <span className="k-galat">{cek.sampai}</span>}</label>
        <label className="k-medan"><span className="k-label">Penyulang</span><input className="k-input" value={isian.penyulang} onChange={ubah('penyulang')} /></label>
        <label className="k-medan"><span className="k-label">Tim</span><input className="k-input" value={isian.tim} onChange={ubah('tim')} /></label>
        <label className="k-medan"><span className="k-label">Kode</span><input className="k-input" value={isian.kode} onChange={ubah('kode')} placeholder="Kode temuan / WO" /></label>
      </div>
      <div className="kd-halaman">
        <button type="button" className="k-tombol k-tombol--utama" onClick={hitung} disabled={!!sibuk}>
          {sibuk === 'hitung' ? <SisiLoader ukuran={16} label="Menghitung" /> : <Ikon nama="cari" ukuran={16} />}Hitung Foto
        </button>
      </div>

      {galat && <p className="k-pesan k-pesan--galat" role="alert">{galat}</p>}
      {ringkas && (
        <section className="kd-form">
          <p className="k-subjudul">{ringkas.baru} foto baru ({ringkasUkuran(ringkas.ukuranByte)}) · {ringkas.lama} foto lama (link Drive)</p>
          {ringkas.baru === 0 && <p className="k-kosong">Tidak ada foto baru di server untuk saringan ini.</p>}
          <div className="kd-halaman">
            {daftarBagian(ringkas.bagian).map((n) => (
              <button key={n} type="button" className="k-tombol k-tombol--garis" disabled={!!sibuk} onClick={() => simpanBerkas('unduhFotoZip', { bagian: n }, 'zip' + n)}>
                {sibuk === 'zip' + n ? <SisiLoader ukuran={16} label="Mengunduh" /> : <Ikon nama="simpan" ukuran={16} />}ZIP bagian {n} dari {ringkas.bagian}
              </button>
            ))}
            {ringkas.lama > 0 && (
              <button type="button" className="k-tombol k-tombol--garis" disabled={!!sibuk} onClick={() => simpanBerkas('unduhDaftarFotoLama', {}, 'csv')}>
                {sibuk === 'csv' ? <SisiLoader ukuran={16} label="Mengunduh" /> : <Ikon nama="dokumen" ukuran={16} />}Daftar foto lama (CSV)
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
