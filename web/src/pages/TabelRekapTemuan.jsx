import { useMemo, useState } from 'react';

import BarProgres from '../components/BarProgres.jsx';
import FilterGanda from '../components/FilterGanda.jsx';
import FilterTanggal from '../components/FilterTanggal.jsx';
import KartuRingkas from '../components/KartuRingkas.jsx';
import { properNama } from '../checkpoint.js';
import { kelompokJenis } from '../kelompokTemuan.js';
import { rekapPerPenyulang } from '../rekapPenyulang.js';
import RincianTemuanPopup from './RincianTemuanPopup.jsx';
import './rekapTemuan.css';

const OBJEK = ['Jaringan', 'Gardu'];

/**
 * Rekap Temuan Inspeksi per penyulang (26 Nov 2026; mockup docs/superpowers/specs/mockup/rekap-temuan.html), dipakai tab Rincian Jenis
 * Temuan (Temuan Inspeksi) dan sub-tab Temuan (Checkpoint). baris = getRekapJenisTemuan.baris; penyulang (baris) buka-tutup, section urut
 * nomor, kolom = kelompok jenis temuan; klik angka -> RincianTemuanPopup (rincian + teruskan jadi WO). Penyulang + jenis disaring di sini.
 * Props: { api, sesi, baris, dari, sampai, hariIni, onRentang? (tanpa = rentang tidak bisa diubah di sini), tanpaPenyulang?, onMuat?, aksiRincian? (getRincianTemuanCp di Checkpoint) }.
 */
export default function TabelRekapTemuan({ api, sesi, baris, dari, sampai, hariIni, onRentang, tanpaPenyulang = false, onMuat, aksiRincian = 'getRincianTemuan' }) {
  const [objek, setObjek] = useState('Jaringan');
  const [penyulang, setPenyulang] = useState([]);
  const [jenis, setJenis] = useState([]);
  const [tutup, setTutup] = useState({});      // penyulang -> true = ditutup
  const [bukaJenis, setBukaJenis] = useState({});   // 'penyulang|section' -> true = rincian per jenis terbuka
  const [popup, setPopup] = useState(null);

  const r = useMemo(() => rekapPerPenyulang(baris, { objek, penyulang, jenis }), [baris, objek, penyulang, jenis]);
  const opsiPenyulang = useMemo(() => {
    const m = new Map();
    (baris || []).forEach((b) => { if ((b.objek || 'Jaringan') === objek) { const k = String(b.penyulang || '').trim(); m.set(k, (m.get(k) || 0) + (Number(b.jumlah) || 0)); } });
    return [...m.entries()].filter(([k]) => k).sort((a, b) => a[0].localeCompare(b[0], 'id', { numeric: true })).map(([k, n]) => ({ nilai: k, label: properNama(k), hitung: n }));
  }, [baris, objek]);
  const opsiJenis = useMemo(() => {
    const m = new Map();
    (baris || []).forEach((b) => { if ((b.objek || 'Jaringan') === objek) m.set(b.jenisTemuan, (m.get(b.jenisTemuan) || 0) + (Number(b.jumlah) || 0)); });
    return [...m.entries()].map(([k, n]) => ({ nilai: k, label: k, kelompok: kelompokJenis(objek, k), hitung: n }))
      .sort((a, b) => r.kolom.indexOf(a.kelompok) - r.kolom.indexOf(b.kelompok) || a.label.localeCompare(b.label, 'id', { numeric: true }));
  }, [baris, objek, r.kolom]);

  const ubahObjek = (o) => { setObjek(o); setJenis([]); setPenyulang([]); };
  const semuaTutup = (v) => setTutup(Object.fromEntries(r.penyulang.map((p) => [p.nama, v])));
  const adaFilter = penyulang.length > 0 || jenis.length > 0;
  const bukaPopup = (p, s, namaJenis, judulJenis) => setPopup({
    judul: judulJenis, sub: `Penyulang ${properNama(p.nama)}${s ? ' · ' + s.nama : ''} · ${objek}`, penyulang: p.nama, section: s ? s.nama : '', jenis: namaJenis,
  });
  const nol = <span className="rt-nol">0</span>;

  return (
    <section className="rt" aria-label="Rekap temuan inspeksi">
      <div className="rt-bar">
        <div className="rt-objek" role="tablist" aria-label="Objek inspeksi">
          {OBJEK.map((o) => <button key={o} type="button" role="tab" aria-selected={objek === o} className={objek === o ? 'aktif' : ''} onClick={() => ubahObjek(o)}>{o}</button>)}
        </div>
        <KartuRingkas tipe="total" angka={r.total} label="Total temuan" />
        <KartuRingkas tipe="proses" angka={r.onProgress} label="On Progress" />
        <KartuRingkas tipe="selesai" angka={r.selesai} label="Selesai" />
        <span className="rt-spacer" />
        <div className="rt-bar-progres"><BarProgres selesai={r.selesai} onProgress={r.onProgress} total={r.total} tingkat={2} /></div>
        <button type="button" className="k-tombol k-tombol--garis" onClick={() => semuaTutup(false)}>Buka semua</button>
        <button type="button" className="k-tombol k-tombol--garis" onClick={() => semuaTutup(true)}>Tutup semua</button>
      </div>

      <div className="rt-filter">
        <span className="rt-filter-judul">Filter</span>
        {!tanpaPenyulang && <FilterGanda label="Penyulang" nilai={penyulang} opsi={opsiPenyulang} onUbah={setPenyulang} />}
        <FilterGanda label="Jenis temuan" nilai={jenis} opsi={opsiJenis} onUbah={setJenis} lebar="lebar" />
        {onRentang && <FilterTanggal dari={dari} sampai={sampai} hariIni={hariIni} onUbah={onRentang} />}
        {adaFilter && <button type="button" className="rt-reset" onClick={() => { setPenyulang([]); setJenis([]); }}>Reset filter</button>}
        <span className="rt-spacer" />
        <span className="rt-legenda"><i className="rt-lg rt-lg--selesai" />Selesai<i className="rt-lg rt-lg--proses" />On Progress<i className="rt-lg rt-lg--belum" />Belum</span>
      </div>

      {r.total === 0 ? <p className="k-kosong">Tidak ada temuan pada rentang dan filter ini.</p> : (
        <div className="rt-gulir">
          <table className="rt-tabel">
            <thead>
              <tr>
                <th className="rt-kiri" scope="col">Penyulang / Section</th>
                {r.kolom.map((k) => <th key={k} scope="col">{k}</th>)}
                <th scope="col">Total</th><th scope="col">Volume</th><th scope="col" className="rt-kol-progres">Progres selesai</th>
              </tr>
            </thead>
            <tbody>
              {r.penyulang.map((p) => {
                const buka = !tutup[p.nama];
                return [
                  <tr key={p.nama} className="rt-peny" onClick={() => setTutup((s) => ({ ...s, [p.nama]: buka }))}>
                    <td className="rt-kiri"><button type="button" className="rt-baris-tombol" aria-expanded={buka}>{buka ? '▼' : '▶'} PENYULANG {properNama(p.nama)}</button><small>{p.section.length} section</small></td>
                    {r.kolom.map((k) => <td key={k}>{p.perKelompok[k] || <span className="rt-nol">0</span>}</td>)}
                    <td>{p.total}</td><td className="rt-nol">–</td>
                    <td><BarProgres selesai={p.selesai} onProgress={p.onProgress} total={p.total} tingkat={1} /></td>
                  </tr>,
                  ...(buka ? p.section.flatMap((s, iSek) => {
                    const kunci = p.nama + '|' + s.nama, rinci = !!bukaJenis[kunci];
                    return [
                      <tr key={kunci} className="rt-sec">
                        <td className="rt-kiri">
                          <button type="button" className="rt-panah" aria-expanded={rinci} aria-label={'Rincian jenis ' + s.nama} onClick={() => setBukaJenis((x) => ({ ...x, [kunci]: !rinci }))}>{rinci ? '▾' : '▸'}</button>
                          <b className="rt-nomor">{iSek + 1}</b>{s.nama}
                        </td>
                        {r.kolom.map((k) => (
                          <td key={k}>{s.perKelompok[k]
                            ? <button type="button" className={'rt-angka' + (s.jenis.filter((j) => j.kelompok === k).every((j) => j.selesai + j.onProgress >= j.jumlah) ? ' rt-angka--tuntas' : '')}
                              onClick={() => bukaPopup(p, s, s.jenis.filter((j) => j.kelompok === k).map((j) => j.jenisTemuan), `${k} · ${s.perKelompok[k]} temuan`)}>{s.perKelompok[k]}</button>
                            : nol}</td>
                        ))}
                        <td className="rt-total"><button type="button" className="rt-angka" onClick={() => bukaPopup(p, s, s.jenis.map((j) => j.jenisTemuan), `Semua jenis · ${s.total} temuan`)}>{s.total}</button></td>
                        <td className="rt-nol">–</td>
                        <td><BarProgres selesai={s.selesai} onProgress={s.onProgress} total={s.total} tingkat={2} /></td>
                      </tr>,
                      ...(rinci ? s.jenis.map((j) => (
                        <tr key={kunci + '|' + j.jenisTemuan} className="rt-jenis-baris">
                          <td className="rt-kiri">{j.jenisTemuan}{j.tier && <span className={'rt-tier rt-tier--' + (j.tier === 'Tier 1' ? '1' : '2')}>{j.tier}</span>}<span className="rt-sat">{j.satuan}</span></td>
                          <td colSpan={r.kolom.length} className="rt-kel">{j.kelompok}</td>
                          <td><button type="button" className="rt-angka" onClick={() => bukaPopup(p, s, [j.jenisTemuan], `${j.jenisTemuan} · ${j.jumlah} ${j.satuan}`)}>{j.jumlah}</button></td>
                          <td className="rt-volume"><b>{j.jumlah}</b> {j.satuan}</td>
                          <td><BarProgres selesai={j.selesai} onProgress={j.onProgress} total={j.jumlah} tingkat={3} /></td>
                        </tr>
                      )) : []),
                    ];
                  }) : []),
                ];
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="rt-catatan">Section urut menurut nomor section. Klik tanda ▸ pada section untuk melihat tiap jenis temuan; klik angka untuk rincian dan meneruskan temuan. Angka hijau = semua sudah diteruskan atau selesai.</p>

      {popup && <RincianTemuanPopup api={api} sesi={sesi} aksi={aksiRincian} objek={objek} dari={dari} sampai={sampai} konteks={popup} onTutup={() => setPopup(null)} onBerubah={onMuat} />}
    </section>
  );
}
