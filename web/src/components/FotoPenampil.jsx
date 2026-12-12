import { useCallback, useEffect, useRef, useState } from 'react';

import { kodeGalat, pesan } from '../pesan.js';
import { namaBerkasFoto } from '../rincianKegiatan.js';
import { buatZip } from '../zipSimpan.js';
import Dialog from './Dialog.jsx';
import SisiLoader from './SisiLoader.jsx';
import './fotoPenampil.css';

const LABEL_SLOT = { SEBELUM: 'Sebelum', PEKERJAAN: 'Pekerjaan', SESUDAH: 'Sesudah' };
const unduhBlob = (blob, nama) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nama;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};
const kePangkal = (b64) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i += 1) u[i] = s.charCodeAt(i); return u; };

/**
 * Penampil foto kegiatan (ROW): foto besar berlabel Sebelum / Pekerjaan / Sesudah + keterangan, panah (juga tombol kiri / kanan keyboard),
 * deret gambar kecil, "Unduh foto ini" dan "Unduh semua (ZIP)" (ZIP dibuat di browser dari foto yang dibaca satu per satu).
 * daftar = fotoDaftar(items); aksi = getFotoKegiatan / getFotoKegiatanCp; foto dibaca saat dipilih (base64 dari Drive via server).
 */
export default function FotoPenampil({ api, aksi, daftar, awal = 0, judul, onTutup }) {
  const [i, setI] = useState(Math.min(Math.max(awal, 0), Math.max(daftar.length - 1, 0)));
  const [cache, setCache] = useState({});     // fotoId -> base64
  const [galat, setGalat] = useState({});     // fotoId -> pesan
  const [zip, setZip] = useState(null);       // { selesai, total } | null
  const ambil = useRef({});

  const muat = useCallback(async (f) => {
    if (!f || cache[f.fotoId] || ambil.current[f.fotoId]) return cache[f?.fotoId];
    ambil.current[f.fotoId] = true;
    try {
      const b64 = (await api(aksi, { fotoId: f.fotoId }, { batasMs: 120000 })).data.data;
      setCache((c) => ({ ...c, [f.fotoId]: b64 }));
      return b64;
    } catch (e) {
      setGalat((g) => ({ ...g, [f.fotoId]: pesan(kodeGalat(e)) }));
      return null;
    } finally { ambil.current[f.fotoId] = false; }
  }, [api, aksi, cache]);

  const f = daftar[i];
  useEffect(() => { muat(f); }, [i]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const tombol = (e) => { if (e.key === 'ArrowRight') setI((x) => Math.min(x + 1, daftar.length - 1)); else if (e.key === 'ArrowLeft') setI((x) => Math.max(x - 1, 0)); };
    document.addEventListener('keydown', tombol);
    return () => document.removeEventListener('keydown', tombol);
  }, [daftar.length]);

  const unduhSatu = () => { const b = cache[f?.fotoId]; if (b) unduhBlob(new Blob([kePangkal(b)], { type: 'image/jpeg' }), namaBerkasFoto(f, i)); };
  const unduhSemua = async () => {
    setZip({ selesai: 0, total: daftar.length });
    const berkas = [];
    for (let k = 0; k < daftar.length; k += 1) {
      const b = cache[daftar[k].fotoId] || await muat(daftar[k]);
      if (b) berkas.push({ nama: namaBerkasFoto(daftar[k], k), data: kePangkal(b) });
      setZip({ selesai: k + 1, total: daftar.length });
    }
    if (berkas.length) unduhBlob(new Blob([buatZip(berkas)], { type: 'application/zip' }), 'foto-kegiatan.zip');
    setZip(null);
  };

  const gambar = f && cache[f.fotoId];
  return (
    <Dialog buka judul={judul || 'Foto kegiatan'} sub={f ? f.ket : ''} onTutup={onTutup} tombolTutup lebar="min(780px, 96vw)">
      {!daftar.length && <p className="k-kosong">Tidak ada foto.</p>}
      {f && (
        <>
          <div className="fp-besar">
            <span className={'fp-label fp-label--' + f.slot.toLowerCase()}>{(LABEL_SLOT[f.slot] || f.slot).toUpperCase()}</span>
            {gambar && <img src={'data:image/jpeg;base64,' + gambar} alt={`Foto ${LABEL_SLOT[f.slot] || f.slot}: ${f.ket}`} />}
            {!gambar && !galat[f.fotoId] && <SisiLoader ukuran={40} label="Memuat foto" />}
            {galat[f.fotoId] && <p className="k-pesan k-pesan--galat" role="alert">{galat[f.fotoId]} <button type="button" className="k-tautan" onClick={() => { setGalat((g) => ({ ...g, [f.fotoId]: '' })); muat(f); }}>Coba lagi</button></p>}
            <button type="button" className="fp-panah fp-panah--kiri" aria-label="Foto sebelumnya" disabled={i === 0} onClick={() => setI(i - 1)}>‹</button>
            <button type="button" className="fp-panah fp-panah--kanan" aria-label="Foto berikutnya" disabled={i === daftar.length - 1} onClick={() => setI(i + 1)}>›</button>
            <span className="fp-urut">{i + 1} / {daftar.length}</span>
          </div>
          <div className="fp-deret" role="group" aria-label="Foto lain">
            {daftar.map((x, k) => (
              <button key={x.fotoId} type="button" className={'fp-kecil' + (k === i ? ' fp-kecil--aktif' : '')} onClick={() => setI(k)} aria-label={`Foto ${k + 1}: ${LABEL_SLOT[x.slot] || x.slot}`}>
                {cache[x.fotoId] ? <img src={'data:image/jpeg;base64,' + cache[x.fotoId]} alt="" /> : <span>{(LABEL_SLOT[x.slot] || x.slot).slice(0, 1)}</span>}
              </button>
            ))}
          </div>
          <div className="fp-aksi">
            <button type="button" className="k-tombol k-tombol--garis" disabled={!gambar} onClick={unduhSatu}>Unduh foto ini</button>
            <button type="button" className="k-tombol k-tombol--garis" disabled={!!zip} onClick={unduhSemua}>
              {zip ? `Menyiapkan ZIP ${zip.selesai}/${zip.total}…` : `Unduh semua (ZIP, ${daftar.length})`}
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
