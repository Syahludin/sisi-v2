import { progres } from '../rekapPenyulang.js';
import './filterGanda.css';

/**
 * Bar progres bergaris: selesai = hijau solid, On Progress = kuning bergaris diagonal, sisanya belum (kosong).
 * tingkat 1 (penyulang / ringkasan, keterangan lengkap), 2 (section), 3 (jenis); tebal bar dan huruf mengikuti tingkat.
 */
export default function BarProgres({ selesai = 0, onProgress = 0, total = 0, tingkat = 2 }) {
  const p = progres(selesai, onProgress, total);
  const w = (v) => (total ? (v / total) * 100 : 0);
  const rincian = `${selesai} selesai · ${onProgress} on progress · ${p.belum} belum, dari ${total} temuan`;
  return (
    <div className={`bp bp--${tingkat}` + (p.penuh ? ' bp--penuh' : '')} title={rincian}>
      <div className="bp-bar" role="img" aria-label={`${p.persenSelesai}% selesai. ${rincian}`}>
        <i className="bp-selesai" style={{ width: w(selesai) + '%' }} /><i className="bp-proses" style={{ width: w(onProgress) + '%' }} />
      </div>
      <div className="bp-teks">
        <b>{p.penuh ? '✓ ' : ''}{p.persenSelesai}%</b>{' · '}{tingkat === 1 ? `${selesai} selesai · ${onProgress} on progress · ${p.belum} belum` : `${selesai}/${total}`}
      </div>
    </div>
  );
}
