import { useMemo, useState } from 'react';

import { properNama } from '../checkpoint.js';
import { angkaWorkplan, susunMingguan } from '../workplan.js';
import WorkplanPopup from './WorkplanPopup.jsx';
import './workplanMingguan.css';

/**
 * Tampilan MINGGUAN Workplan UP3 (26 Nov 2026; mockup docs/superpowers/specs/mockup/workplan-rincian-popup.html): penyulang buka-tutup,
 * section urut nomor (master), kolom Pekerjaan (Pangkas / Tebang atau nama pekerjaan), M1..M5 + Total. Klik angka minggu -> popup rincian
 * harian (WorkplanPopup). Data = baris getWorkplanUp3 untuk SATU bulan (realisasi per tanggal); master = db_Jaringan (nomor section).
 */
export default function WorkplanMingguan({ baris, tanggal, master, bulanTeks, api, tab }) {
  const [tutup, setTutup] = useState({});
  const [popup, setPopup] = useState(null);
  const susunan = useMemo(() => susunMingguan(baris, tanggal, master), [baris, tanggal, master]);
  const kelas = (j) => 'wm-jenis' + (/^pangkas$/i.test(j) ? ' wm-jenis--pangkas' : /^tebang$/i.test(j) ? ' wm-jenis--tebang' : '');

  if (!susunan.length) return <p className="k-kosong">Tidak ada realisasi pada bulan dan filter ini.</p>;
  return (
    <div className="wm">
      <div className="wm-aksi">
        <button type="button" className="k-tombol k-tombol--garis" onClick={() => setTutup({})}>Buka semua</button>
        <button type="button" className="k-tombol k-tombol--garis" onClick={() => setTutup(Object.fromEntries(susunan.map((p) => [p.penyulang, true])))}>Tutup semua</button>
        <span className="wm-petunjuk">Klik angka biru untuk melihat realisasi harian minggu itu</span>
      </div>
      <div className="wm-gulir">
        <table className="wm-tabel">
          <thead>
            <tr><th className="wm-kiri">Penyulang / Section</th><th>Pekerjaan</th>{[1, 2, 3, 4, 5].map((w) => <th key={w}>M{w}</th>)}<th>Total</th></tr>
          </thead>
          <tbody>
            {susunan.map((p) => {
              const buka = !tutup[p.penyulang];
              return [
                <tr key={p.penyulang} className="wm-peny" onClick={() => setTutup((s) => ({ ...s, [p.penyulang]: buka }))}>
                  <td colSpan={2} className="wm-kiri"><button type="button" aria-expanded={buka}>{buka ? '▼' : '▶'} PENYULANG {properNama(p.penyulang)}</button><small>{p.section.length} section</small></td>
                  {[0, 1, 2, 3, 4].map((w) => {
                    const n = p.section.reduce((a, s) => a + s.pekerjaan.reduce((x, k) => x + k.perMinggu[w], 0), 0);
                    return <td key={w}>{n ? angkaWorkplan(Math.round(n * 100) / 100) : <span className="wm-nol">0</span>}</td>;
                  })}
                  <td>{angkaWorkplan(p.total)}</td>
                </tr>,
                ...(buka ? p.section.flatMap((s) => s.pekerjaan.map((k, i) => (
                  <tr key={p.penyulang + '|' + s.nama + '|' + k.jenis} className="wm-sec">
                    {i === 0 && <td rowSpan={s.pekerjaan.length} className="wm-kiri wm-nama">{s.nomor > 0 && <b className="wm-nomor">{s.nomor}</b>}{s.nama || '-'}</td>}
                    <td><span className={kelas(k.jenis)}>{k.jenis}</span></td>
                    {k.perMinggu.map((v, w) => (
                      <td key={w}>{v
                        ? <button type="button" className="wm-angka" title="Lihat realisasi harian"
                          onClick={() => setPopup({ penyulang: p.penyulang, section: s, pekerjaan: k, minggu: w + 1, bulanTeks })}>{angkaWorkplan(v)}</button>
                        : <span className="wm-nol">0</span>}</td>
                    ))}
                    <td className="wm-total">{angkaWorkplan(k.total)}</td>
                  </tr>
                ))) : []),
              ];
            })}
          </tbody>
        </table>
      </div>
      {popup && <WorkplanPopup konteks={popup} api={api} tab={tab} onTutup={() => setPopup(null)} />}
    </div>
  );
}
