import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import SisiLoader from '../../components/SisiLoader.jsx';

/**
 * 9 Des 2026 (Ketua): lihat foto tiang / foto konstruksi UKURAN PENUH di Verifikasi Tiang web.
 * Klik kotak foto (thumbnail) di kolom kanan -> lapisan gelap berisi foto penuh dari server (`getFotoTiang` ukuran PENUH).
 * Foto yang baru dipilih dari galeri (belum dikirim) ditampilkan dari berkas lokal lewat [src].
 * Tutup: tombol Tutup, klik latar, atau Esc.
 */
export default function LihatFotoTiang({ api, tiangId, slot, label, src = '', onTutup }) {
  const [isi, setIsi] = useState({ memuat: !src, gambar: src, galat: '' });
  const lapisan = useRef(null);

  // 9 Des 2026 (Ketua): pakai <dialog> showModal -> masuk "top layer", pasti di atas kartu verifikasi
  // maupun dialog lain (z-index apa pun tidak bisa menimpanya).
  useEffect(() => {
    const d = lapisan.current;
    if (d && !d.open) d.showModal();
  }, []);

  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onTutup(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onTutup]);

  useEffect(() => {
    if (src) { setIsi({ memuat: false, gambar: src, galat: '' }); return undefined; }
    let batal = false;
    setIsi({ memuat: true, gambar: '', galat: '' });
    api('getFotoTiang', { tiangId, slot, ukuran: 'PENUH' }, { tanpaTembolok: true })
      .then((r) => { if (!batal) setIsi({ memuat: false, gambar: 'data:image/jpeg;base64,' + (r.data?.data || ''), galat: '' }); })
      .catch((e) => { if (!batal) setIsi({ memuat: false, gambar: '', galat: e?.kode === 'FOTO_TIDAK_ADA' ? 'Foto tidak ada di server.' : 'Foto gagal dimuat. Periksa sinyal lalu coba lagi.' }); });
    return () => { batal = true; };
  }, [api, tiangId, slot, src]);

  // 9 Des 2026 (Ketua): lapisan foto dipindah ke <body> lewat portal supaya tidak bertabrakan dengan peta Leaflet
  // (pane Leaflet ber-z-index 400-800 dan bisa naik di atas lapisan yang berada di dalam kartu).
  return createPortal(
    <dialog ref={lapisan} className="vt-lihat" aria-label={'Lihat ' + label}
      onCancel={(e) => { e.preventDefault(); onTutup(); }}
      onClick={(e) => { if (e.target === lapisan.current) onTutup(); }}>
      <div className="vt-lihat-isi" onClick={(e) => e.stopPropagation()}>
        <header>
          <b>{label}</b>
          <span>{tiangId}</span>
          <button type="button" className="k-tombol k-tombol--teks" onClick={onTutup}>Tutup</button>
        </header>
        <div className="vt-lihat-kanvas">
          {isi.memuat ? <SisiLoader ukuran={32} label="Memuat foto penuh" /> : isi.gambar ? <img src={isi.gambar} alt={label} /> : <p className="k-galat" role="alert">{isi.galat}</p>}
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
