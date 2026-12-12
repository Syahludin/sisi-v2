import { useEffect, useState } from 'react';

import { kodeGalat, pesan } from '../pesan.js';
import Dialog from './Dialog.jsx';
import Ikon from './Ikon.jsx';
import SisiLoader from './SisiLoader.jsx';

export const MAKS_ALASAN_HAPUS = 200;

/**
 * 23 Nov 2026: konfirmasi hapus pekerjaan WO / WO utuh (status BATAL, data tidak dihapus permanen).
 * d = { judul, sub, ket, wajibAlasan, tombol } atau null. onKonfirmasi(alasan) = Promise; galat server tampil di dialog.
 */
export default function DialogHapusWo({ d, onTutup, onKonfirmasi }) {
  const [alasan, setAlasan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  useEffect(() => { setAlasan(''); setSibuk(false); setGalat(''); }, [d]);
  const kurang = !!d?.wajibAlasan && !alasan.trim();
  const konfirmasi = async () => {
    if (kurang || sibuk) return;
    setSibuk(true); setGalat('');
    try { await onKonfirmasi(alasan.trim()); } catch (e) { setGalat(pesan(kodeGalat(e))); setSibuk(false); }
  };
  return (
    <Dialog buka={!!d} judul={d?.judul || ''} sub={d?.sub || ''} onTutup={sibuk ? () => {} : onTutup} lebar="min(520px, 94vw)">
      {d && (
        <>
          {d.ket && <p className="pw-catatan">{d.ket}</p>}
          <label className="k-medan">
            <span className="k-label">Alasan{d.wajibAlasan ? ' *' : ' (opsional)'}</span>
            <textarea className="k-input" rows={3} maxLength={MAKS_ALASAN_HAPUS} value={alasan} disabled={sibuk} onChange={(e) => setAlasan(e.target.value)} />
            <small className="pw-hitung">{alasan.trim().length}/{MAKS_ALASAN_HAPUS}</small>
          </label>
          {galat && <p className="k-pesan k-pesan--galat" role="alert">{galat}</p>}
          <div className="k-dialog-aksi">
            <button type="button" className="k-tombol k-tombol--teks" onClick={onTutup} disabled={sibuk}>Batal</button>
            <button type="button" className="k-tombol k-tombol--bahaya" onClick={konfirmasi} disabled={kurang || sibuk}>
              {sibuk ? <SisiLoader ukuran={16} label="Menghapus" /> : <Ikon nama="tutup" ukuran={16} />}{d.tombol || 'Hapus'}
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
