import { useCallback, useEffect, useState } from 'react';

import SisiLoader from '../components/SisiLoader.jsx';
import { kodeGalat, pesan } from '../pesan.js';
import TabelRekapTemuan from './TabelRekapTemuan.jsx';

/**
 * Tab "Rincian Jenis Temuan" (menu Temuan Inspeksi): tampilan sama dengan Rekap Temuan Checkpoint (TabelRekapTemuan, 26 Nov 2026).
 * Memuat getRekapJenisTemuan { dari, sampai }; rentang tanggal diubah lewat filter Tanggal di tabel (onRentang dari PetaTemuan).
 */
export default function RincianJenisTemuan({ api, sesi, dari, sampai, hariIni, onRentang }) {
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState('');

  const muat = useCallback(async () => {
    setGalat('');
    try { setData((await api('getRekapJenisTemuan', { dari, sampai }, { batasMs: 150000 })).data.baris); }
    catch (e) { setGalat(pesan(kodeGalat(e))); }
  }, [api, dari, sampai]);
  useEffect(() => { setData(null); muat(); }, [muat]);

  if (galat) return <p className="k-pesan k-pesan--galat" role="alert">{galat} <button type="button" className="k-tautan" onClick={muat}>Coba lagi</button></p>;
  if (!data) return <div className="k-tengah pt-panel-isi"><SisiLoader ukuran={48} label="Memuat" /><p>Loading Rincian Jenis Temuan</p></div>;
  return (
    <section className="pt-panel-isi" aria-label="Rincian jenis temuan">
      <TabelRekapTemuan api={api} sesi={sesi} baris={data} dari={dari} sampai={sampai} hariIni={hariIni} onRentang={onRentang} onMuat={muat} />
    </section>
  );
}
