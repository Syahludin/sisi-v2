import { useCallback, useEffect, useMemo, useState } from 'react';

import Dialog from '../components/Dialog.jsx';
import SisiLoader from '../components/SisiLoader.jsx';
import BarProgres from '../components/BarProgres.jsx';
import { kelompokSectionJenis, volumeTemuan } from '../kelompokSection.js';

/** Volume satu kelompok jenis temuan: jumlah kolom `jumlah` semua temuannya (kosong = 1). */
const volumeJenis = (g) => g.isi.reduce((n, t) => n + volumeTemuan(t), 0);
import { bolehTeruskan, bolehTeruskanDariDaftar, dataTeruskan, grupTim } from '../penerusanWo.js';
import { kodeGalat, pesan } from '../pesan.js';
import './rekapTemuan.css';

/** Status tampilan: '' = Baru, TERKIRIM / DIKERJAKAN = On Progress, SELESAI = Selesai (nilai data tidak diubah). */
const statusTampil = (t) => { const s = String(t?.wo?.status || ''); return !s ? 'Baru' : s === 'SELESAI' ? 'Selesai' : 'On Progress'; };

const tglPendek = (t) => { const [y, m, d] = String(t || '').split('-'); return d ? `${Number(d)}/${Number(m)}/${y}` : ''; };

/**
 * Popup rincian Rekap Temuan: temuan satuan (getRincianTemuan / getRincianTemuanC4a) dikelompokkan per jenis, centang temuan Baru lalu
 * Teruskan jadi WO (teruskanWo yang sama dengan menu Penerusan WO, satu per satu, hasil per temuan).
 * konteks = { judul, sub, penyulang, section, jenis: [nama] }. perSection (26 Nov 2026) = kelompok bertingkat: section (urut `urutan`, kunci
 * 'penyulang|section' huruf kecil) lalu jenis, tiap tingkat berupa dropdown buka-tutup; saringPenyulang = batasi ke penyulang terpilih.
 */
export default function RincianTemuanPopup({ api, sesi, objek, dari, sampai, konteks, onTutup, onBerubah, aksi = 'getRincianTemuan', perSection = false, urutan = [], saringPenyulang = [] }) {
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState('');
  const [pilih, setPilih] = useState(() => new Set());
  const [tutupJenis, setTutupJenis] = useState({});
  const [tutupSection, setTutupSection] = useState({});
  const [timId, setTimId] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [hasil, setHasil] = useState(null);

  const muat = useCallback(async () => {
    setGalat('');
    const q = { objek, dari, sampai };
    if (konteks.penyulang) q.penyulang = konteks.penyulang;
    if (konteks.section) q.section = konteks.section;
    if (konteks.jenis?.length) q.jenisTemuan = konteks.jenis.join('|');
    try { setData((await api(aksi, q, { batasMs: 150000 })).data); } catch (e) { setData(null); setGalat(pesan(kodeGalat(e))); }   // galat: jangan sisakan daftar lama (status bisa sudah berubah)
  }, [api, aksi, objek, dari, sampai, konteks]);
  useEffect(() => { setData(null); setPilih(new Set()); setHasil(null); muat(); }, [muat]);

  const semua = useMemo(() => {
    const p = new Set(saringPenyulang.map((x) => String(x).trim().toLowerCase()));
    return (data?.items || []).filter((t) => !p.size || p.has(String(t.penyulang).trim().toLowerCase()));
  }, [data, saringPenyulang]);
  const bertingkat = useMemo(() => (perSection ? kelompokSectionJenis(semua, { urutan }) : null), [perSection, semua, urutan]);
  const grup = useMemo(() => {
    const g = [];
    semua.forEach((t) => {
      let x = g.find((q) => q.jenis === t.jenisTemuan);
      if (!x) { x = { jenis: t.jenisTemuan, tier: t.tier || t.tierInspeksi, satuan: t.satuan || '', isi: [] }; g.push(x); }
      x.isi.push(t);
    });
    return g;
  }, [semua]);
  const boleh = (t) => bolehTeruskanDariDaftar(sesi, t);
  const bisaDipilih = semua.filter(boleh);
  const tim = useMemo(() => grupTim(data?.tim), [data]);
  const ubah = (id) => setPilih((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const adaAksi = bisaDipilih.length > 0;

  const kirim = async () => {
    const tujuan = (data?.tim || []).find((x) => x.timId === timId);
    const daftar = semua.filter((t) => pilih.has(t.temuanId) && bolehTeruskan(t));
    if (!tujuan || !daftar.length || sibuk) return;
    setSibuk(true);
    const h = [];
    for (const t of daftar) {
      try { await api('teruskanWo', dataTeruskan(t, tujuan.timId, ''), { batasMs: 60000 }); h.push({ t, ok: true }); } catch (e) { h.push({ t, ok: false, alasan: pesan(kodeGalat(e)) }); }
    }
    setHasil({ tim: tujuan.nama, h });
    setPilih(new Set());
    setSibuk(false);
    await muat();
    if (onBerubah) onBerubah();
  };

  const ringkasBaru = semua.filter((t) => statusTampil(t) === 'Baru').length;
  const barisJenis = (g, awalan) => {
    const kunci = awalan + '|' + g.jenis, buka = !tutupJenis[kunci];
    const baru = g.isi.filter((t) => statusTampil(t) === 'Baru').length;
    return (
      <section key={kunci} className="rt-jenis">
        <button type="button" className="rt-jenis-kepala" aria-expanded={buka} onClick={() => setTutupJenis((s) => ({ ...s, [kunci]: buka }))}>
          <span className="rt-panah">{buka ? '▾' : '▸'}</span><b>{g.jenis}</b>
          {g.tier && <span className={'rt-tier rt-tier--' + (g.tier === 'Tier 1' ? '1' : '2')}>{g.tier}</span>}
          {g.satuan && <span className="rt-sat">{g.satuan}</span>}
          <span className="rt-spacer" /><small>{g.isi.length} temuan{volumeJenis(g) !== g.isi.length ? ' · ' + volumeJenis(g) + (g.satuan ? ' ' + g.satuan : '') : ''} · {baru} baru</small>
        </button>
        {buka && g.isi.map((t) => (
          <div key={t.temuanId} className="rt-temuan">
            <input type="checkbox" aria-label={'Pilih ' + t.kodeTemuan} disabled={!boleh(t) || sibuk} checked={pilih.has(t.temuanId)} onChange={() => ubah(t.temuanId)} />
            <div className="rt-temuan-isi">
              <div><b>{t.kodeTemuan}</b> · {tglPendek(t.tanggal)} · {t.tim || 'Petugas'}{volumeTemuan(t) > 1 ? ' · jumlah ' + volumeTemuan(t) + (t.satuan ? ' ' + t.satuan : '') : ''}</div>
              <small>{[t.penyulang, t.section, t.noGardu && 'Gardu ' + t.noGardu, t.nomorTiang && 'Tiang ' + t.nomorTiang].filter(Boolean).join(' · ')}</small>
              {t.koordinat && <small>{t.koordinat}</small>}
              {t.wo?.tim && <small>Tim: {t.wo.tim}</small>}
            </div>
            <span className={'rt-status rt-status--' + statusTampil(t).replace(' ', '').toLowerCase()}>{statusTampil(t)}</span>
          </div>
        ))}
      </section>
    );
  };

  return (
    <Dialog buka judul={konteks.judul} sub={konteks.sub} onTutup={onTutup} kunci={sibuk} tombolTutup lebar="min(760px, 96vw)">
      {galat && <p className="k-pesan k-pesan--galat" role="alert">{galat} <button type="button" className="k-tautan" onClick={muat}>Coba lagi</button></p>}
      {!galat && !data && <div className="k-tengah rt-muat"><SisiLoader ukuran={44} label="Memuat" /><p>Memuat rincian temuan</p></div>}
      {data && (
        <>
          <div className="rt-pop-ringkas">
            <span><b>{semua.length}</b> temuan · <b>{ringkasBaru}</b> baru</span>
            <BarProgres selesai={semua.filter((t) => statusTampil(t) === 'Selesai').length} onProgress={semua.filter((t) => statusTampil(t) === 'On Progress').length} total={semua.length} tingkat={2} />
          </div>
          {data.terpotong && <p className="k-pesan">Menampilkan {data.items.length} dari {data.total} temuan. Persempit filter untuk melihat semuanya.</p>}
          {!semua.length && <p className="k-kosong">Tidak ada temuan.</p>}
          {!perSection && grup.map((g) => barisJenis(g, ''))}
          {perSection && bertingkat.map((s) => {
            const buka = !tutupSection[s.kunci];
            return (
              <section key={s.kunci} className="rt-sectionp">
                <button type="button" className="rt-section-kepala" aria-expanded={buka} onClick={() => setTutupSection((x) => ({ ...x, [s.kunci]: buka }))}>
                  <span className="rt-panah">{buka ? '▾' : '▸'}</span><b>{s.section || '-'}</b>
                  {!konteks.penyulang && <span className="rt-sat">{s.penyulang}</span>}
                  <span className="rt-spacer" /><small>{s.total} temuan{s.volume !== s.total ? ' (' + s.volume + ' volume)' : ''} · {s.baru} baru · {s.onProgress} on progress · {s.selesai} selesai</small>
                </button>
                {buka && <div className="rt-section-isi">{s.jenis.map((g) => barisJenis(g, s.kunci))}</div>}
              </section>
            );
          })}
          {hasil && (
            <div className="rt-hasil" role="status">
              <b>{hasil.h.filter((x) => x.ok).length} temuan diteruskan ke {hasil.tim}</b>
              {hasil.h.filter((x) => !x.ok).map((x) => <p key={x.t.temuanId} className="k-galat">{x.t.kodeTemuan}: {x.alasan}</p>)}
            </div>
          )}
          {adaAksi && (
            <div className="rt-aksi">
              <button type="button" className="k-tombol k-tombol--garis" disabled={sibuk} onClick={() => setPilih(new Set(bisaDipilih.filter(bolehTeruskan).map((t) => t.temuanId)))}>Pilih semua yang baru</button>
              <span className="rt-spacer" />
              <select className="k-input" aria-label="Tim tujuan" value={timId} onChange={(e) => setTimId(e.target.value)} disabled={sibuk}>
                <option value="">Pilih tim tujuan</option>
                {tim.map((g) => <optgroup key={g.jenis} label={g.label}>{g.tim.map((x) => <option key={x.timId} value={x.timId}>{x.nama}</option>)}</optgroup>)}
              </select>
              <button type="button" className="k-tombol k-tombol--utama" disabled={!pilih.size || !timId || sibuk} onClick={kirim}>
                {sibuk && <SisiLoader ukuran={16} warna="#fff" label="Mengirim" />}Teruskan jadi WO ({pilih.size})
              </button>
            </div>
          )}
        </>
      )}
    </Dialog>
  );
}
