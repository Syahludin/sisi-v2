import { useEffect, useState } from 'react';
import { KotakFotoTiang } from './DetailTiang.jsx';
import { jenisFotoSah, KUALITAS_FOTO, MAKS_BYTE_FOTO, PESAN_FOTO, SISI_MAKS_FOTO, ukuranFotoTeks, ukuranPerkecil } from './fotoGaleri.js';
import TombolUnduhFoto from './TombolUnduhFoto.jsx';

/** base64 tanpa awalan data URL, seperti yang dikirim HP. */
function keBase64(buffer) {
  const b = new Uint8Array(buffer);
  let s = '';
  const potong = 0x8000;
  for (let i = 0; i < b.length; i += potong) s += String.fromCharCode.apply(null, b.subarray(i, i + potong));
  return btoa(s);
}

async function sidik(buffer) {
  const h = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** Perkecil foto di browser: sisi terpanjang 1600 px, JPEG kualitas 90, maksimum 2 MB — sama dengan versi HP. */
async function siapkanFoto(file) {
  if (!jenisFotoSah(file.type)) throw new Error(PESAN_FOTO.jenis);
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise((ok, gagal) => {
      const g = new Image();
      g.onload = () => ok(g);
      g.onerror = () => gagal(new Error(PESAN_FOTO.rusak));
      g.src = url;
    });
    const uk = ukuranPerkecil(im.naturalWidth || im.width, im.naturalHeight || im.height);
    const c = document.createElement('canvas');
    c.width = uk.lebar; c.height = uk.tinggi;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error(PESAN_FOTO.kanvas);
    ctx.drawImage(im, 0, 0, uk.lebar, uk.tinggi);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', KUALITAS_FOTO / 100));
    if (!blob) throw new Error(PESAN_FOTO.kanvas);
    if (blob.size > MAKS_BYTE_FOTO) throw new Error(PESAN_FOTO.besar);
    const buffer = await blob.arrayBuffer();
    return { sha256: await sidik(buffer), ukuranByte: blob.size, data: keBase64(buffer), pratinjau: URL.createObjectURL(blob), lebar: uk.lebar, tinggi: uk.tinggi };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * 9 Des 2026 (Ketua, varian A): kartu foto di kolom kanan Verifikasi Tiang + tombol "Ganti foto" yang mengambil berkas dari
 * galeri / berkas komputer. Foto baru hanya DISIAPKAN di sini; penggantian terjadi saat Simpan lewat payload `foto`.
 * Hanya dipakai untuk admin berakses UBAH; akun baca-saja tetap memakai <FotoTiang>.
 */
export default function FotoTiangGaleri({ api, tiangId, slot, label, ada, paket, onPilih, onLihat }) {
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  const [pratinjau, setPratinjau] = useState('');

  useEffect(() => () => { if (pratinjau) URL.revokeObjectURL(pratinjau); }, [pratinjau]);

  const pilih = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setGalat(''); setSibuk(true);
    try {
      const p = await siapkanFoto(f);
      setPratinjau(p.pratinjau);
      onPilih(slot, p);
    } catch (err) {
      setGalat(err.message || PESAN_FOTO.rusak);
    } finally { setSibuk(false); }
  };

  const batal = () => { setGalat(''); setPratinjau(''); onPilih(slot, null); };
  const baru = !!paket;
  const bisaLihat = baru || !!ada;   // klik kotak = lihat ukuran penuh (foto server atau pratinjau foto baru)

  return (
    <figure className="vt-foto">
      <div className={baru ? 'vt-foto-kotak vt-foto-kotak--baru' : 'vt-foto-kotak'}>
        {baru
          ? <button type="button" className="vt-foto-lihat" onClick={() => onLihat && onLihat(pratinjau)} aria-label={'Lihat ' + label + ' baru ukuran penuh'} title={'Lihat ' + label}><img src={pratinjau} alt={label + ' baru'} /></button>
          : <KotakFotoTiang api={api} tiangId={tiangId} slot={slot} label={label} ada={ada} onLihat={onLihat ? () => onLihat('') : undefined} />}
      </div>
      <figcaption>{label}</figcaption>
      {baru ? (
        <>
          <p className="vt-foto-baru">Foto baru siap dikirim · {ukuranFotoTeks(paket.ukuranByte)}</p>
          <button type="button" className="k-tombol k-tombol--teks vt-foto-tombol" onClick={batal} disabled={sibuk}>Batalkan</button>
        </>
      ) : (
        <div className="vt-foto-aksi">
          <label className={'k-tombol k-tombol--garis vt-foto-tombol' + (sibuk ? ' vt-foto-tombol--sibuk' : '')}>
            {sibuk ? 'Memproses…' : 'Ganti foto'}
            <input type="file" accept="image/*" onChange={pilih} disabled={sibuk} hidden />
          </label>
          <TombolUnduhFoto api={api} tiangId={tiangId} slot={slot} ada={!!ada} label={label} />
        </div>
      )}
      {!baru && bisaLihat && <p className="vt-foto-bantu">Ketuk foto untuk melihat ukuran penuh</p>}
      {galat && <p className="k-galat" role="alert">{galat}</p>}
    </figure>
  );
}
