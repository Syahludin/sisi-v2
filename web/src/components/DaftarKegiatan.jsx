import { useState } from 'react';

import { fotoDaftar } from '../rincianKegiatan.js';
import FotoPenampil from './FotoPenampil.jsx';
import './fotoPenampil.css';

const angka = (v) => String(Math.round((Number(v) || 0) * 100) / 100).replace('.', ',');

const IkonKamera = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
);

/**
 * Daftar kegiatan satu hari (dari getRincianKegiatan) di dalam kartu popup: tim, jenis, tiang, koordinat, jumlah + satuan, dan tombol
 * "Lihat foto (n)" bila ada foto. aksiFoto = getFotoKegiatan / getFotoKegiatanCp.
 */
export default function DaftarKegiatan({ items, api, aksiFoto }) {
  const [penampil, setPenampil] = useState(null);   // { judul, daftar }
  if (!items.length) return null;
  return (
    <>
      {items.map((x) => {
        const foto = fotoDaftar([x]);
        return (
          <div key={x.id} className="dk-baris">
            <div className="dk-isi">
              <b>{x.jenis}</b>{x.tim ? ' · ' + x.tim : ''}
              <small>{[x.penyulang, x.section, x.nomorTiang && 'Tiang ' + x.nomorTiang].filter(Boolean).join(' · ')}</small>
              {x.koordinat && <small>{x.koordinat}</small>}
            </div>
            <span className="dk-nilai">{angka(x.jumlah)} <small>{x.satuan}</small></span>
            {foto.length > 0 && (
              <button type="button" className="tombol-foto" onClick={() => setPenampil({ judul: `${x.jenis} · ${x.tim || ''}`.trim(), daftar: foto })}>
                <IkonKamera />Lihat foto<em>{foto.length}</em>
              </button>
            )}
          </div>
        );
      })}
      {penampil && <FotoPenampil api={api} aksi={aksiFoto} daftar={penampil.daftar} judul={penampil.judul} onTutup={() => setPenampil(null)} />}
    </>
  );
}
