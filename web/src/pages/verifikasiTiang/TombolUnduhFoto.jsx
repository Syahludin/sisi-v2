import { useState } from 'react';
import { namaUnduhanFoto } from './fotoGaleri.js';

/** Picu unduhan berkas di browser dari URL objek (blob:). */
export function unduhBerkas(url, nama) {
  const a = document.createElement('a');
  a.href = url;
  a.download = nama;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** base64 (tanpa awalan data URL) -> Blob JPEG, tanpa data URL raksasa di DOM. */
export function blobDariBase64(b64) {
  const bersih = String(b64 || '').replace(/\s+/g, '');
  const biner = atob(bersih);
  const arr = new Uint8Array(biner.length);
  for (let i = 0; i < biner.length; i += 1) arr[i] = biner.charCodeAt(i);
  return new Blob([arr], { type: 'image/jpeg' });
}

/**
 * 9 Des 2026 (Ketua): tombol "Download" di kartu foto Verifikasi Tiang (berdampingan dengan "Ganti foto").
 * Foto diambil UKURAN PENUH dari server (`getFotoTiang` ukuran PENUH) lalu diunduh sebagai
 * `Foto-<SLOT>-<tiangId>.jpg`. Berkas tidak ditembolokkan sesi supaya data lain tidak tergeser.
 */
export default function TombolUnduhFoto({ api, tiangId, slot, ada = true, label = 'Foto', onGalat }) {
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');

  const lapor = (pesan) => {
    setGalat(pesan);
    if (onGalat) onGalat(pesan);
  };

  const unduh = async () => {
    if (sibuk) return;
    setGalat('');
    setSibuk(true);
    try {
      const r = await api('getFotoTiang', { tiangId, slot, ukuran: 'PENUH' }, { tanpaTembolok: true });
      const b64 = r?.data?.data || '';
      if (!b64) throw new Error('FOTO_TIDAK_ADA');
      const url = URL.createObjectURL(blobDariBase64(b64));
      try {
        unduhBerkas(url, namaUnduhanFoto(tiangId, slot));
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 20000);
      }
    } catch (e) {
      lapor(e?.kode === 'FOTO_TIDAK_ADA' || e?.message === 'FOTO_TIDAK_ADA' ? 'Foto tidak ada di server.' : 'Foto gagal diunduh. Periksa sinyal lalu coba lagi.');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className="k-tombol k-tombol--garis vt-foto-tombol vt-foto-unduh"
        onClick={unduh}
        disabled={sibuk || !ada}
        title={ada ? 'Unduh ' + label : 'Belum ada ' + label + ' untuk diunduh'}
      >
        {sibuk ? 'Mengunduh…' : 'Download'}
      </button>
      {galat && <p className="k-galat" role="alert">{galat}</p>}
    </>
  );
}
