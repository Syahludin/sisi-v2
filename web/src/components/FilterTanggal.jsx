import { useEffect, useRef, useState } from 'react';

import './filterGanda.css';

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const ringkas = (t) => { const [y, m, d] = String(t).split('-'); return `${Number(d)} ${BULAN[Number(m) - 1]} ${y}`; };
const tambahHari = (iso, n) => { const t = new Date(iso + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

/**
 * Rentang tanggal (Dari / Sampai) berbentuk tombol + panel, dengan pintasan Bulan ini / 7 hari. hariIni = 'YYYY-MM-DD' (WIB).
 * onUbah(dari, sampai) hanya dipanggil bila keduanya sah dan dari <= sampai. Menutup bila klik di luar atau Esc.
 */
export default function FilterTanggal({ dari, sampai, hariIni, onUbah }) {
  const [buka, setBuka] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!buka) return undefined;
    const luar = (e) => { if (ref.current && !ref.current.contains(e.target)) setBuka(false); };
    const esc = (e) => { if (e.key === 'Escape') setBuka(false); };
    document.addEventListener('mousedown', luar);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', luar); document.removeEventListener('keydown', esc); };
  }, [buka]);
  const terapkan = (d, s) => { if (/^\d{4}-\d{2}-\d{2}$/.test(d) && /^\d{4}-\d{2}-\d{2}$/.test(s) && d <= s) onUbah(d, s); };
  return (
    <div className="fg" ref={ref}>
      <button type="button" className={'fg-tombol fg-tombol--isi' + (buka ? ' fg-tombol--buka' : '')} aria-expanded={buka} onClick={() => setBuka(!buka)}>
        <span className="fg-label">Tanggal</span><b>{ringkas(dari)} – {ringkas(sampai)}</b><span className="fg-panah" aria-hidden="true">▾</span>
      </button>
      {buka && (
        <div className="fg-panel fg-panel--tgl">
          <div className="fg-kepala"><b>Rentang tanggal</b>
            <span>
              <button type="button" onClick={() => terapkan(hariIni.slice(0, 8) + '01', hariIni)}>Bulan ini</button>
              <button type="button" onClick={() => terapkan(tambahHari(hariIni, -6), hariIni)}>7 hari</button>
            </span>
          </div>
          <div className="fg-tgl">
            <label>Dari<input type="date" value={dari} max={sampai} onChange={(e) => terapkan(e.target.value, sampai)} /></label>
            <label>Sampai<input type="date" value={sampai} min={dari} max={hariIni} onChange={(e) => terapkan(dari, e.target.value)} /></label>
          </div>
        </div>
      )}
    </div>
  );
}
