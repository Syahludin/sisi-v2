import { useCallback, useEffect, useMemo, useState } from 'react';

import Dialog from '../components/Dialog.jsx';
import Ikon from '../components/Ikon.jsx';
import SisiLoader from '../components/SisiLoader.jsx';
import { aksiMenu } from '../katalog.js';
import { ALASAN_MIN, MENU_KOREKSI, bentukPerubahan, cekKoreksi, isianDari, jumlahHalaman, labelKolom, namaTabel, payloadKoreksi, ringkasBaris, tampilNilai } from '../koreksiData.js';
import { kodeGalat, pesan } from '../pesan.js';
import './koreksiData.css';

/**
 * Koreksi Data (menu OPS_KOREKSI_DATA, admin): pilih tabel, cari baris, ubah kolom yang diizinkan server, alasan wajib, riwayat koreksi baris.
 * Pengganti mengedit Sheet salinan (ditimpa tarikan 10 menit). Logika murni di koreksiData.js; server menegakkan ulang semua aturan.
 */
export default function KoreksiData({ api, sesi }) {
  const boleh = sesi ? aksiMenu(sesi, MENU_KOREKSI) === 'UBAH' : false;
  const [tabel, setTabel] = useState([]);
  const [nama, setNama] = useState('');
  const [cari, setCari] = useState('');
  const [status, setStatus] = useState('');
  const [tanggal, setTanggal] = useState('');
  const [halaman, setHalaman] = useState(1);
  const [hasil, setHasil] = useState(null);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');
  const [dibuka, setDibuka] = useState(null);   // { baris }

  useEffect(() => {
    api('getKoreksiTabel', {}).then((r) => { setTabel(r.data.tabel || []); setNama((r.data.tabel || [])[0]?.nama || ''); }).catch((e) => { setGalat(pesan(kodeGalat(e))); setMemuat(false); });
  }, [api]);

  const muat = useCallback(async () => {
    if (!nama) return;
    setMemuat(true); setGalat('');
    try {
      const d = (await api('cariKoreksi', { tabel: nama, cari: cari.trim() || undefined, status: status.trim() || undefined, tanggal: tanggal || undefined, halaman })).data;
      setHasil(d);
    } catch (e) { setGalat(pesan(kodeGalat(e))); }
    setMemuat(false);
  }, [api, nama, cari, status, tanggal, halaman]);
  useEffect(() => { muat(); }, [muat]);

  const ganti = (fn) => (e) => { fn(e.target.value); setHalaman(1); };
  const banyak = hasil ? jumlahHalaman(hasil.total, hasil.perHalaman) : 1;

  return (
    <div className="hlm kd">
      <header className="hlm-header">
        <div className="hlm-judul">
          <span className="hlm-label">Temuan &amp; Penerusan</span>
          <h1>Koreksi Data</h1>
          <p>Koreksi kolom data inspeksi, Hartek, temuan, dan WO. Setiap koreksi wajib beralasan dan tercatat dengan nilai lama dan barunya. Foto dan kolom id tidak bisa diubah di sini.</p>
        </div>
        <div className="hlm-aksi">
          <button type="button" className="k-tombol k-tombol--garis" onClick={muat} disabled={memuat}>
            {memuat ? <SisiLoader ukuran={16} label="Memuat" /> : <Ikon nama="ulang" ukuran={16} />}Muat Ulang
          </button>
        </div>
      </header>

      <div className="kd-saring">
        <label className="k-medan"><span className="k-label">Tabel</span>
          <select className="k-input" value={nama} onChange={ganti(setNama)}>{tabel.map((t) => <option key={t.nama} value={t.nama}>{namaTabel(t.nama)}</option>)}</select>
        </label>
        <label className="k-medan"><span className="k-label">Cari</span><input className="k-input" value={cari} onChange={ganti(setCari)} placeholder="Kode, penyulang, gardu, tim" /></label>
        <label className="k-medan"><span className="k-label">Status</span><input className="k-input" value={status} onChange={ganti(setStatus)} placeholder="Persis" /></label>
        <label className="k-medan"><span className="k-label">Tanggal</span><input className="k-input" type="date" value={tanggal} onChange={ganti(setTanggal)} /></label>
      </div>

      {galat && <p className="k-pesan k-pesan--galat" role="alert">{galat}</p>}
      {!hasil && memuat && <div className="k-tengah"><SisiLoader ukuran={40} label="Memuat" /></div>}
      {hasil && (
        <>
          <p className="k-subjudul">{hasil.total} baris · halaman {hasil.halaman} dari {banyak}</p>
          {!hasil.baris.length && <p className="k-kosong">Tidak ada baris yang cocok.</p>}
          <ul className="kd-daftar">
            {hasil.baris.map((b) => {
              const r = ringkasBaris(b, hasil.kunci);
              return (
                <li key={b[hasil.kunci]}>
                  <button type="button" className="kd-kartu" onClick={() => setDibuka({ baris: b })}>
                    <strong>{r.judul}</strong><span>{r.sub || '—'}</span><span className="kd-rev">revisi {b.revision || 1}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="kd-halaman">
            <button type="button" className="k-tombol k-tombol--garis" disabled={halaman <= 1 || memuat} onClick={() => setHalaman(halaman - 1)}>Sebelumnya</button>
            <button type="button" className="k-tombol k-tombol--garis" disabled={halaman >= banyak || memuat} onClick={() => setHalaman(halaman + 1)}>Berikutnya</button>
          </div>
        </>
      )}

      {dibuka && hasil && (
        <FormKoreksi api={api} tabel={hasil.tabel} kunci={hasil.kunci} kolomBoleh={hasil.kolomBoleh} baris={dibuka.baris} boleh={boleh}
          onTutup={() => setDibuka(null)} onSimpan={(baru) => { setDibuka({ baris: baru }); muat(); }} />
      )}
    </div>
  );
}

function FormKoreksi({ api, tabel, kunci, kolomBoleh, baris, boleh, onTutup, onSimpan }) {
  const [isian, setIsian] = useState(() => isianDari(baris, kolomBoleh));
  const [alasan, setAlasan] = useState('');
  const [simpan, setSimpan] = useState(false);
  const [galat, setGalat] = useState('');
  const [riwayat, setRiwayat] = useState(null);
  const [cek, setCek] = useState({});
  useEffect(() => { setIsian(isianDari(baris, kolomBoleh)); setAlasan(''); setCek({}); }, [baris, kolomBoleh]);
  const muatRiwayat = useCallback(() => api('getRiwayatKoreksi', { tabel, kunci: baris[kunci] }).then((r) => setRiwayat(r.data.riwayat || [])).catch(() => setRiwayat([])), [api, tabel, kunci, baris]);
  useEffect(() => { muatRiwayat(); }, [muatRiwayat]);

  const perubahan = useMemo(() => bentukPerubahan(baris, isian, kolomBoleh), [baris, isian, kolomBoleh]);
  const kirim = async () => {
    const g = cekKoreksi(perubahan, alasan);
    setCek(g);
    if (Object.keys(g).length) return;
    setSimpan(true); setGalat('');
    try {
      const d = (await api('simpanKoreksi', payloadKoreksi({ tabel, kunci: baris[kunci], revision: baris.revision, perubahan, alasan }))).data;
      onSimpan(d.baris);
    } catch (e) { setGalat(pesan(kodeGalat(e))); }
    setSimpan(false);
  };
  const r = ringkasBaris(baris, kunci);
  return (
    <Dialog buka judul={r.judul} sub={namaTabel(tabel) + (r.sub ? ' · ' + r.sub : '')} onTutup={onTutup} kunci={simpan} tombolTutup lebar="min(640px, 96vw)">
      <div className="kd-form">
        {kolomBoleh.map((k) => (
          <label key={k} className="k-medan"><span className="k-label">{labelKolom(k)}</span>
            {k === 'deskripsi'
              ? <textarea className={'k-input' + (cek[k] ? ' k-input--galat' : '')} rows={3} value={isian[k] ?? ''} disabled={!boleh} onChange={(e) => setIsian({ ...isian, [k]: e.target.value })} />
              : <input className={'k-input' + (cek[k] ? ' k-input--galat' : '')} value={isian[k] ?? ''} disabled={!boleh} onChange={(e) => setIsian({ ...isian, [k]: e.target.value })} />}
            {cek[k] && <span className="k-galat">{cek[k]}</span>}
          </label>
        ))}
        {boleh && (
          <label className="k-medan"><span className="k-label">Alasan koreksi (min. {ALASAN_MIN} karakter)</span>
            <textarea className={'k-input' + (cek.alasan ? ' k-input--galat' : '')} rows={2} value={alasan} onChange={(e) => setAlasan(e.target.value)} />
            {cek.alasan && <span className="k-galat">{cek.alasan}</span>}
          </label>
        )}
        {cek.perubahan && <p className="k-galat">{cek.perubahan}</p>}
        {galat && <p className="k-pesan k-pesan--galat" role="alert">{galat}</p>}
      </div>
      <div className="k-dialog-aksi">
        <button type="button" className="k-tombol k-tombol--garis" onClick={onTutup} disabled={simpan}>Tutup</button>
        {boleh && <button type="button" className="k-tombol k-tombol--utama" onClick={kirim} disabled={simpan}>{simpan ? <SisiLoader ukuran={16} label="Menyimpan" /> : 'Simpan Koreksi'}</button>}
      </div>
      <h3 className="k-h2">Riwayat koreksi</h3>
      {!riwayat && <SisiLoader ukuran={20} label="Memuat" />}
      {riwayat && !riwayat.length && <p className="k-kosong">Belum ada koreksi.</p>}
      {riwayat && riwayat.map((x, i) => (
        <div key={i} className="kd-riwayat">
          <strong>{x.waktu.slice(0, 16).replace('T', ' ')} · {x.oleh}</strong>
          <span>{x.alasan}</span>
          {Object.keys(x.perubahan).map((k) => <span key={k} className="kd-beda">{labelKolom(k)}: {tampilNilai(x.perubahan[k].lama)} → {tampilNilai(x.perubahan[k].baru)}</span>)}
        </div>
      ))}
    </Dialog>
  );
}
