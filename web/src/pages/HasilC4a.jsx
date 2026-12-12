import { useCallback, useEffect, useMemo, useState } from 'react';

import BarProgres from '../components/BarProgres.jsx';
import Dialog from '../components/Dialog.jsx';
import FilterGanda from '../components/FilterGanda.jsx';
import FilterTanggal from '../components/FilterTanggal.jsx';
import Ikon from '../components/Ikon.jsx';
import KartuRingkas from '../components/KartuRingkas.jsx';
import SisiLoader from '../components/SisiLoader.jsx';
import { properNama } from '../checkpoint.js';
import { kelasUmur, labelBulan, persenAset, ringkasHasil, saringHasil, umurBulan, urutkanHasil } from '../hasilC4a.js';
import { kodeGalat, pesan } from '../pesan.js';
import { hariIniWib } from '../tanggal.js';
import RincianTemuanPopup from './RincianTemuanPopup.jsx';
import './rekapTemuan.css';
import './hasilC4a.css';

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const tgl = (iso) => (iso ? `${Number(iso.slice(8, 10))} ${BULAN[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}` : '–');
const km = (v) => (Math.round((Number(v) || 0) * 10) / 10).toString().replace('.', ',');
const bln = (a) => (a ? a.slice(0, 7) : '');

/**
 * Menu Hasil C4A (OPS_C4A; 26 Nov 2026, mockup docs/superpowers/specs/mockup/c4a-menu.html): hasil C4A pegawai + tim inspeksi (satu kolom kms),
 * persentase terhadap aset lapangan per penyulang, bulan terakhir diinspeksi (klik = pekerjaan + siapa), temuan dan tindak lanjutnya.
 */
export default function HasilC4a({ api, sesi }) {
  const hariIni = hariIniWib();
  const [dari, setDari] = useState(hariIni.slice(0, 4) + '-01-01');
  const [sampai, setSampai] = useState(hariIni);
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState('');
  const [penyulang, setPenyulang] = useState([]);
  const [tutup, setTutup] = useState({});
  const [popup, setPopup] = useState(null);   // { jenis: 'km' | 'bulan' | 'temuan', ... }

  const muat = useCallback(async () => {
    setGalat('');
    try { setData((await api('getHasilC4a', { dari, sampai }, { batasMs: 150000 })).data); } catch (e) { setGalat(pesan(kodeGalat(e))); }
  }, [api, dari, sampai]);
  useEffect(() => { setData(null); muat(); }, [muat]);

  const tampil = useMemo(() => { if (!data) return null; const r = saringHasil(data, penyulang); return { ...r, penyulang: urutkanHasil(r.penyulang) }; }, [data, penyulang]);   // urut: persen terinspeksi terbesar
  const ring = useMemo(() => (tampil ? ringkasHasil(tampil) : null), [tampil]);
  const opsiPenyulang = useMemo(() => (data?.penyulang || []).map((p) => ({ nilai: p.nama, label: properNama(p.nama) })), [data]);

  const bukaKm = (p, s) => setPopup({ jenis: 'km', judul: 'Hasil inspeksi section', sub: `${p.nama} · ${s.nama}`, s });
  // pegawai = laporan C4A (akhirC4a / aktivitasPegawai); tim = realisasi inspeksi jaringan (akhir / aktivitas)
  const bukaBulan = (p, s, pegawai = false) => {
    const sec = s ? [s] : p.section, akhir = pegawai ? (s ? s.akhirC4a : p.akhirC4a) : (s ? s.akhir : p.akhir);
    const daftar = sec.filter((x) => bln(pegawai ? x.akhirC4a : x.akhir) === bln(akhir)).flatMap((x) => (pegawai ? x.aktivitasPegawai : x.aktivitas).map((a) => ({ ...a, section: x.nama }))).sort((a, b) => (a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0));
    setPopup({ jenis: 'bulan', judul: (pegawai ? 'Laporan C4A pegawai ' : 'Pekerjaan inspeksi ') + labelBulan(akhir), sub: `${p.nama}${s ? ' · ' + s.nama : ' · semua section'}`, daftar, semuaSection: !s });
  };
  const bukaTemuan = (p, s) => setPopup({ jenis: 'temuan', konteks: { judul: 'Temuan dan tindak lanjut', sub: `${p.nama} · ${s.nama} · Jaringan`, penyulang: p.nama, section: s.nama, jenis: [] } });
  // Temuan total (penyulang atau semua penyulang yang tampil): kelompok bertingkat section -> jenis, urut seperti tabel
  const urutanTabel = (daftar) => daftar.flatMap((p) => p.section.map((s) => p.nama.toLowerCase() + '|' + s.nama.toLowerCase()));
  const bukaTemuanTotal = (p) => setPopup({ jenis: 'temuanTotal', konteks: { judul: 'Temuan dan tindak lanjut', sub: (p ? p.nama : 'Semua penyulang yang tampil') + ' · Jaringan', penyulang: p ? p.nama : '', section: '', jenis: [] }, urutan: urutanTabel(p ? [p] : tampil.penyulang), saring: p ? [] : penyulang });

  const lencanaBulan = (akhir, aksi) => (akhir
    ? <button type="button" className={'hc-bulan hc-bulan--' + kelasUmur(umurBulan(akhir, data.hariIni || hariIni))} onClick={aksi} title="Lihat pekerjaan di bulan ini">{labelBulan(akhir)}</button>
    : <span className="hc-belum">Belum pernah</span>);
  const bar = (c, t, aset) => {
    const pc = persenAset(c, t, aset);
    return pc === null
      ? <span className="rt-nol" title="Penyulang ini belum punya panjang aset lapangan">–</span>
      : <div className="hc-cv" title={`C4A ${km(c)} kms + tim inspeksi ${km(t)} kms dari aset ${km(aset)} kms`}><div className="hc-cvb"><i style={{ width: pc + '%' }} /></div><div className="hc-cvt"><b>{pc}%</b> · {km(c + t)} / {km(aset)} kms</div></div>;
  };
  const jumlahTemuan = (t) => t.baru + t.onProgress + t.selesai;

  return (
    <div className="hlm hc">
      <header className="hlm-header">
        <div className="hlm-judul">
          <h1>Hasil C4A</h1>
          <p>Hasil C4A pegawai dan tim inspeksi dibanding aset lapangan, kapan terakhir diinspeksi, dan tindak lanjut temuan.</p>
        </div>
        <div className="hlm-aksi">
          <button type="button" className="k-tombol k-tombol--garis" onClick={muat} disabled={!data && !galat}><Ikon nama="ulang" ukuran={16} />Muat ulang</button>
        </div>
      </header>

      {galat && <p className="k-pesan k-pesan--galat" role="alert">{galat} <button type="button" className="k-tautan" onClick={muat}>Coba lagi</button></p>}
      {!galat && !data && <div className="k-tengah"><SisiLoader ukuran={56} label="Memuat" /><p>Loading Hasil C4A</p></div>}

      {tampil && (
        <section className="rt">
          <div className="rt-bar">
            <KartuRingkas tipe="total" angka={km(ring.asetKm) + ' kms'} label="Aset lapangan" />
            <KartuRingkas tipe="selesai" angka={km(ring.hasilKm) + ' kms'} label="Hasil inspeksi" />
            <KartuRingkas tipe="proses" angka={ring.temuan} label="Temuan" onKlik={ring.temuan ? () => bukaTemuanTotal(null) : undefined} />
            <span className="rt-spacer" />
            <div className="rt-bar-progres"><BarProgres selesai={ring.selesai} onProgress={ring.onProgress} total={ring.temuan} tingkat={2} /></div>
            <button type="button" className="k-tombol k-tombol--garis" onClick={() => setTutup({})}>Buka semua</button>
            <button type="button" className="k-tombol k-tombol--garis" onClick={() => setTutup(Object.fromEntries(tampil.penyulang.map((p) => [p.nama, true])))}>Tutup semua</button>
          </div>
          <div className="rt-filter">
            <span className="rt-filter-judul">Filter</span>
            <FilterGanda label="Penyulang" nilai={penyulang} opsi={opsiPenyulang} onUbah={setPenyulang} />
            <FilterTanggal dari={dari} sampai={sampai} hariIni={hariIni} onUbah={(d, s) => { setDari(d); setSampai(s); }} />
            {penyulang.length > 0 && <button type="button" className="rt-reset" onClick={() => setPenyulang([])}>Reset filter</button>}
            <span className="rt-spacer" />
            <span className="rt-legenda">Hasil inspeksi = C4A pegawai + tim inspeksi (tiang × 0,05 kms)</span>
          </div>

          {(
            <>
              {!tampil.penyulang.length ? <p className="k-kosong">Tidak ada data pada rentang dan filter ini.</p> : (
                <div className="rt-gulir">
                  <table className="rt-tabel">
                    <thead>
                      <tr><th className="rt-kiri">Penyulang / Section</th><th>Aset lapangan</th><th>Hasil inspeksi</th><th className="rt-kol-progres">Terinspeksi dari aset</th><th>Terakhir diinspeksi<br />(Tim Inspeksi Jaringan)</th><th>Terakhir diinspeksi<br />(Pegawai)</th><th title="Dihitung dari tanggal inspeksi tim inspeksi jaringan; inspeksi dalam 6 bulan sejak inspeksi yang terhitung bukan inspeksi ulang">Kali diinspeksi</th><th>Temuan</th><th className="rt-kol-progres">Tindak lanjut temuan</th></tr>
                    </thead>
                    <tbody>
                      {tampil.penyulang.map((p) => {
                        const buka = !tutup[p.nama];
                        return [
                          <tr key={p.nama} className="rt-peny" onClick={() => setTutup((s) => ({ ...s, [p.nama]: buka }))}>
                            <td className="rt-kiri"><button type="button" className="rt-baris-tombol" aria-expanded={buka}>{buka ? '▼' : '▶'} {p.nama}</button><small>{p.section.length} section</small></td>
                            <td>{p.asetKm ? km(p.asetKm) + ' kms' : <span className="rt-nol">–</span>}</td>
                            <td><b>{km(p.c4aKm + p.timKm)} kms</b></td>
                            <td>{bar(p.c4aKm, p.timKm, p.asetKm)}</td>
                            <td onClick={(e) => e.stopPropagation()}>{lencanaBulan(p.akhir, () => bukaBulan(p, null))}</td>
                            <td onClick={(e) => e.stopPropagation()}>{lencanaBulan(p.akhirC4a, () => bukaBulan(p, null, true))}</td>
                            <td><b>{p.kali}</b>×</td>
                            <td onClick={(e) => e.stopPropagation()}>{jumlahTemuan(p.temuan) ? <button type="button" className="rt-angka" onClick={() => bukaTemuanTotal(p)}>{jumlahTemuan(p.temuan)}</button> : <span className="rt-nol">0</span>}</td>
                            <td><BarProgres selesai={p.temuan.selesai} onProgress={p.temuan.onProgress} total={jumlahTemuan(p.temuan)} tingkat={1} /></td>
                          </tr>,
                          ...(buka ? p.section.map((s, no) => (
                            <tr key={p.nama + '|' + s.nama} className="rt-sec">
                              <td className="rt-kiri"><b className="rt-nomor">{no + 1}</b>{s.nama}</td>
                              <td className="rt-nol" title="Panjang aset hanya tersedia per penyulang">–</td>
                              <td>{s.c4aKm + s.timKm > 0 ? <button type="button" className="rt-angka" onClick={() => bukaKm(p, s)}>{km(s.c4aKm + s.timKm)} kms</button> : <span className="rt-nol">0</span>}</td>
                              <td className="rt-nol">–</td>
                              <td>{lencanaBulan(s.akhir, () => bukaBulan(p, s))}</td>
                              <td>{lencanaBulan(s.akhirC4a, () => bukaBulan(p, s, true))}</td>
                              <td>{s.kali ? <>{s.kali}×</> : <span className="rt-nol">0</span>}</td>
                              <td>{jumlahTemuan(s.temuan) ? <button type="button" className="rt-angka" onClick={() => bukaTemuan(p, s)}>{jumlahTemuan(s.temuan)}</button> : <span className="rt-nol">0</span>}</td>
                              <td>{jumlahTemuan(s.temuan) ? <BarProgres selesai={s.temuan.selesai} onProgress={s.temuan.onProgress} total={jumlahTemuan(s.temuan)} tingkat={2} /> : <span className="rt-nol">–</span>}</td>
                            </tr>
                          )) : []),
                        ];
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

        </section>
      )}

      {popup?.jenis === 'km' && (
        <Dialog buka judul={popup.judul} sub={popup.sub} onTutup={() => setPopup(null)} tombolTutup lebar="min(560px, 96vw)">
          <p className="hc-ket">C4A {km(popup.s.c4aKm)} kms + tim inspeksi {km(popup.s.timKm)} kms ({popup.s.tiang} tiang)</p>
          {popup.s.orang.map((o) => (
            <div key={o.siapa + o.jenis} className="hc-baris"><div><b>{o.siapa}</b> <span className={'rt-tier rt-tier--' + (o.jenis === 'C4A' ? '2' : '1')}>{o.jenis}</span><small>{o.laporan} laporan{o.tiang ? ` · ${o.tiang} tiang` : ''}</small></div><span className="hc-nilai">{km(o.km)} kms</span></div>
          ))}
        </Dialog>
      )}
      {popup?.jenis === 'bulan' && (
        <Dialog buka judul={popup.judul} sub={popup.sub} onTutup={() => setPopup(null)} tombolTutup lebar="min(600px, 96vw)">
          <p className="hc-ket">{popup.daftar.length} pekerjaan · {km(popup.daftar.reduce((a, x) => a + x.km, 0))} kms · dilakukan oleh {[...new Set(popup.daftar.map((x) => x.siapa))].join(', ') || '–'}</p>
          {popup.daftar.map((a, i) => (
            <div key={i} className="hc-baris"><div><b>{tgl(a.tanggal)}</b> · {a.siapa} <span className={'rt-tier rt-tier--' + (a.jenis === 'C4A' ? '2' : '1')}>{a.jenis}</span>{popup.semuaSection && <small>{a.section}</small>}<small>{a.temuan} temuan dicatat</small></div><span className="hc-nilai">{km(a.km)} kms</span></div>
          ))}
        </Dialog>
      )}
      {popup?.jenis === 'temuanTotal' && <RincianTemuanPopup api={api} sesi={sesi} aksi="getRincianTemuanC4a" objek="Jaringan" dari={dari} sampai={sampai} konteks={popup.konteks} perSection urutan={popup.urutan} saringPenyulang={popup.saring} onTutup={() => setPopup(null)} onBerubah={muat} />}
      {popup?.jenis === 'temuan' && <RincianTemuanPopup api={api} sesi={sesi} aksi="getRincianTemuanC4a" objek="Jaringan" dari={dari} sampai={sampai} konteks={popup.konteks} onTutup={() => setPopup(null)} onBerubah={muat} />}
    </div>
  );
}
