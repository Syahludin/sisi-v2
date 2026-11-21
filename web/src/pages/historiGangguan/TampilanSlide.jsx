import { useEffect, useMemo, useRef, useState } from 'react';

import { aset } from '../../rute.js';
import SisiLoader from '../../components/SisiLoader.jsx';
import { jenisGgn, kategoriAlat, KATEGORI_ALAT, kodeFgtm, tigaTahun } from '../../gangguan.js';
import { angka } from './bantu.js';
import { GrafikBulan, GrafikTahun, LegendaAlat, Pie, SkalaGrafik } from './Grafik.jsx';

const BULAN_PANJANG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const BARIS_SLIDE = 10;
const SKALA_SLIDE = 1.3;   // teks grafik di slide sedikit lebih besar supaya terbaca setelah di-capture
const tglPanjang = (t) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(t || '')); return m ? m[3] + ' ' + BULAN_PANJANG[Number(m[2]) - 1] + ' ' + m[1] : '-'; };

/**
 * Tampilan Slide (tombol di tab Data Gangguan): daftar kejadian mengikuti filter, ditata seperti slide "Gangguan Penyulang"
 * (No, Tanggal, Penyulang, Kategori, Kode FGTM, Temuan / Penyebab), 10 baris per halaman di bidang 16:9 tanpa scroll supaya
 * bisa langsung di-capture. Tombol halaman ada di luar bidang. baris = kejadian tersaring satu jenis; urut dari yang terlama.
 * Tab Statistik: tiga grafik (per bulan, perbandingan 3 tahun, pie Kode FGTM) dalam satu bidang 16:9 = satu capture.
 * stat = { bulan, tahun | null (belum dimuat), pie, tahunBanding, tahunKini }.
 */
export function TampilanSlide({ buka, onTutup, baris, jenis, penyulang, dari, sampai, stat }) {
  const [tab, setTab] = useState('daftar');
  const ref = useRef(null);
  const [hlm, setHlm] = useState(0);
  const j = jenisGgn(jenis);
  const urut = useMemo(() => [...baris].sort((a, b) => (String(a[j.waktu]) < String(b[j.waktu]) ? -1 : String(a[j.waktu]) > String(b[j.waktu]) ? 1 : 0)), [baris, j.waktu]);
  const jumlahHlm = Math.max(1, Math.ceil(urut.length / BARIS_SLIDE));
  const aktif = Math.min(hlm, jumlahHlm - 1);
  const isi = urut.slice(aktif * BARIS_SLIDE, (aktif + 1) * BARIS_SLIDE);
  const th1 = String(dari).slice(0, 4), th2 = String(sampai).slice(0, 4);
  const nama = penyulang || 'Semua Penyulang';
  const judul = tab === 'statistik' ? `Statistik ${j.label} ${nama}`.toUpperCase() : `${j.label} ${nama} ${th1 === th2 ? th1 : th1 + '-' + th2}`.toUpperCase();
  const jenisGangguan = j.kode === 'penyulang' ? 'Gangguan' : j.label;

  useEffect(() => { setHlm(0); }, [buka, baris]);
  useEffect(() => { if (buka) setTab('daftar'); }, [buka]);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (buka && !d.open) { d.showModal(); d.focus(); }   // fokus awal di dialog, bukan di elemen pertama (legenda pie)
    if (!buka && d.open) d.close();
  }, [buka]);
  useEffect(() => {
    if (!buka) return undefined;
    const tombol = (e) => {
      if (tab !== 'daftar') return;
      if (e.key === 'ArrowRight') setHlm((h) => Math.min(h + 1, jumlahHlm - 1));
      if (e.key === 'ArrowLeft') setHlm((h) => Math.max(h - 1, 0));
    };
    window.addEventListener('keydown', tombol);
    return () => window.removeEventListener('keydown', tombol);
  }, [buka, jumlahHlm, tab]);

  return (
    <dialog ref={ref} className="ggn-slide-dlg" tabIndex={-1} aria-label="Tampilan Slide" onCancel={(e) => { e.preventDefault(); onTutup(); }}>
      {buka && (
        <>
          <div className="ggn-slide">
            <header>
              <img className="ggn-slide-sisi" src={aset('img/logo-sisi.png')} alt="" />
              <h2>{judul}</h2>
              <img className="ggn-slide-pln" src={aset('img/logo-pln.png')} alt="PLN" />
            </header>
            {tab === 'statistik' ? (
              <SkalaGrafik.Provider value={SKALA_SLIDE}>
                <div className="ggn-slide-stat" style={{ '--ggn-s': SKALA_SLIDE }}>
                  <section className="ggn-slide-kartu ggn-slide-bulan ggn-w--merah">
                    <h3>{jenisGangguan} per bulan {th1 === th2 ? th1 : th1 + '-' + th2}<small>{nama}</small></h3>
                    <LegendaAlat />
                    <GrafikBulan isi={stat.bulan} />
                  </section>
                  <section className="ggn-slide-kartu ggn-slide-tahun ggn-w--merah">
                    <h3>{j.label} &middot; perbandingan 3 tahun<small>{tigaTahun(stat.tahunBanding).join(' · ')}</small></h3>
                    <LegendaAlat />
                    {stat.tahun ? <GrafikTahun isi={stat.tahun} /> : <div className="k-tengah"><SisiLoader ukuran={32} label="Memuat" /></div>}
                  </section>
                  <section className="ggn-slide-kartu ggn-slide-pie">
                    <h3>Kode FGTM<small>Keseluruhan &middot; {angka(stat.pie.reduce((n, x) => n + x.jumlah, 0))} kejadian</small></h3>
                    <Pie isi={stat.pie} onPilih={() => {}} aktif="" />
                  </section>
                </div>
              </SkalaGrafik.Provider>
            ) : (
            <table>
                <colgroup><col className="c-no" /><col className="c-tgl" /><col className="c-pny" /><col className="c-kat" /><col className="c-fgtm" /><col /></colgroup>
                <thead><tr><th className="n">No</th><th>Tanggal</th><th>Penyulang</th><th>Kategori</th><th>Kode FGTM</th><th>{jenis === 'pickup' ? 'Temuan' : 'Temuan / Penyebab'}</th></tr></thead>
                <tbody>
                  {isi.map((o, i) => {
                    const kat = KATEGORI_ALAT.find((k) => k.kode === kategoriAlat(o, jenis));
                    const f = jenis !== 'pickup' && o.kode_fgtm ? kodeFgtm(o.kode_fgtm) : null;
                    return (
                      <tr key={aktif * BARIS_SLIDE + i}>
                        <td className="n">{aktif * BARIS_SLIDE + i + 1}</td>
                        <td>{tglPanjang(o[j.waktu])}</td>
                        <td>{o.penyulang || '-'}</td>
                        <td><span className={'ggn-slide-kat ggn-slide-kat--' + kat.kode}>{kat.label}</span></td>
                        <td>{f ? <><b>{f.kode}</b> {f.label}</> : '-'}</td>
                        <td>{o[j.sebab] || '-'}</td>
                      </tr>
                    );
                  })}
                  {!isi.length && <tr><td colSpan={6} className="kosong">Tidak ada kejadian untuk pilihan ini.</td></tr>}
                </tbody>
              </table>
            )}
          </div>
          <div className="ggn-slide-alat">
            <div className="ggn-tab" role="tablist" aria-label="Isi slide">
              <button type="button" role="tab" aria-selected={tab === 'daftar'} className={tab === 'daftar' ? 'aktif' : ''} onClick={() => setTab('daftar')}>Daftar Kejadian</button>
              <button type="button" role="tab" aria-selected={tab === 'statistik'} className={tab === 'statistik' ? 'aktif' : ''} onClick={() => setTab('statistik')}>Statistik</button>
            </div>
            {tab === 'daftar' && <>
            <button type="button" className="k-tombol k-tombol--garis" disabled={aktif === 0} onClick={() => setHlm(aktif - 1)}>&#9664; Sebelumnya</button>
            <span>Halaman {aktif + 1} dari {jumlahHlm} · {urut.length} kejadian</span>
            <button type="button" className="k-tombol k-tombol--garis" disabled={aktif >= jumlahHlm - 1} onClick={() => setHlm(aktif + 1)}>Berikutnya &#9654;</button>
            </>}
            <button type="button" className="k-tombol k-tombol--utama" onClick={onTutup}>Tutup</button>
          </div>
        </>
      )}
    </dialog>
  );
}
