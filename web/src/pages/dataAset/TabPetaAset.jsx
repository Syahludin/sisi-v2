import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import SisiLoader from '../../components/SisiLoader.jsx';
import { kodeGalat, pesan } from '../../pesan.js';
import { bacaPetaAset, daftarPenyulang, ringkasPetaAset, saringPetaAset, teksWaktu, WARNA_ASET } from './petaAset.js';
import './petaAset.css';

const PUSAT = [-2.98, 106.45];
const LATAR = {
  satelit: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', maxZoom: 19, attribution: 'Esri, Maxar, Earthstar Geographics' },
  jalan: { url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', maxZoom: 19, attribution: '© OpenStreetMap' },
};
const angka = (n) => Number(n || 0).toLocaleString('id-ID');

/**
 * Tab "Peta Aset" di menu Data Aset: semua aset TIANG yang sudah terverifikasi (baca saja).
 * Leaflet diimpor dinamis supaya tidak membebani halaman Data Aset saat tab lain dibuka.
 */
export default function TabPetaAset({ api }) {
  const [data, setData] = useState(null);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');
  const [penyulang, setPenyulang] = useState('');
  const [cari, setCari] = useState('');
  const [garis, setGaris] = useState(true);
  const [latar, setLatar] = useState('satelit');
  const [pilih, setPilih] = useState(null);
  const [info, setInfo] = useState('');
  const [siap, setSiap] = useState(false);   // peta (leaflet) sudah dibuat -> efek gambar titik boleh jalan

  const wadah = useRef(null);
  const peta = useRef(null);
  const lapisLatar = useRef({});
  const lapisGaris = useRef(null);
  const lapisTitik = useRef(null);
  const sudahPas = useRef(false);

  const muat = useCallback(async () => {
    setMemuat(true); setGalat('');
    try { setData(bacaPetaAset((await api('getPetaTiang', {}, { batasMs: 90000 })).data)); }
    catch (e) { setGalat(pesan(kodeGalat(e))); }
    setMemuat(false);
  }, [api]);
  useEffect(() => { muat(); }, [muat]);

  const titik = useMemo(() => data?.titik || [], [data]);
  const penyulangAda = useMemo(() => daftarPenyulang(titik), [titik]);
  const tampil = useMemo(() => saringPetaAset(titik, { penyulang, cari }), [titik, penyulang, cari]);
  const ringkas = useMemo(() => ringkasPetaAset(titik, data?.tanpaKoordinat), [titik, data]);
  const perId = useMemo(() => new Map(titik.map((t) => [t.id, t])), [titik]);
  const dipilih = pilih ? perId.get(pilih) || null : null;

  // peta dibuat sekali setelah data ada (elemen peta baru dirender saat itu)
  useEffect(() => {
    if (!data || !wadah.current || peta.current) return undefined;
    let batal = false;
    (async () => {
      const L = (await import('leaflet')).default;
      await import('leaflet/dist/leaflet.css');
      if (batal || !wadah.current) return;
      const m = L.map(wadah.current, { center: PUSAT, zoom: 10, preferCanvas: true });
      Object.entries(LATAR).forEach(([k, v]) => { lapisLatar.current[k] = L.tileLayer(v.url, { maxZoom: v.maxZoom, attribution: v.attribution }); });
      lapisLatar.current.satelit.addTo(m);
      lapisGaris.current = L.layerGroup().addTo(m);
      lapisTitik.current = L.layerGroup().addTo(m);
      peta.current = m;
      m.on('click', () => setPilih(null));
      setSiap(true);
    })();
    return () => { batal = true; setSiap(false); if (peta.current) { peta.current.remove(); peta.current = null; } lapisLatar.current = {}; lapisGaris.current = null; lapisTitik.current = null; sudahPas.current = false; };
  }, [data]);

  useEffect(() => {
    const m = peta.current;
    if (!m) return;
    Object.entries(lapisLatar.current).forEach(([k, l]) => { if (k === latar) l.addTo(m); else m.removeLayer(l); });
  }, [latar, data, siap]);

  // gambar garis induk + titik tiang
  useEffect(() => {
    const m = peta.current;
    if (!m || !lapisTitik.current || !lapisGaris.current) return;
    let batal = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (batal || !peta.current) return;
      lapisGaris.current.clearLayers();
      lapisTitik.current.clearLayers();
      const idTampil = new Set(tampil.map((t) => t.id));
      if (garis) {
        for (const g of data?.garis || []) {
          if (!idTampil.has(g.a.id) && !idTampil.has(g.b.id)) continue;
          L.polyline([[g.a.lat, g.a.lng], [g.b.lat, g.b.lng]], { color: WARNA_ASET, weight: 2, opacity: 0.55, interactive: false }).addTo(lapisGaris.current);
        }
      }
      for (const t of tampil) {
        L.circleMarker([t.lat, t.lng], { radius: pilih === t.id ? 9 : 6, color: pilih === t.id ? '#0f172a' : '#ffffff', weight: pilih === t.id ? 3 : 2, fillColor: WARNA_ASET, fillOpacity: 0.95, bubblingMouseEvents: false })
          .on('click', () => setPilih(t.id))
          .bindTooltip(t.nomor || t.nama || t.id, { direction: 'top', offset: [0, -6] })
          .addTo(lapisTitik.current);
      }
      if (!sudahPas.current && tampil.length) {
        peta.current.fitBounds(L.latLngBounds(tampil.map((t) => [t.lat, t.lng])), { padding: [24, 24], maxZoom: 16 });
        sudahPas.current = true;
      }
    })();
    return () => { batal = true; };
  }, [tampil, garis, pilih, data, siap]);

  const paskan = () => {
    (async () => {
      const L = (await import('leaflet')).default;
      if (peta.current && tampil.length) peta.current.fitBounds(L.latLngBounds(tampil.map((t) => [t.lat, t.lng])), { padding: [24, 24], maxZoom: 16 });
    })();
  };
  const salin = async (t) => {
    const teksK = Number(t.lat).toFixed(6) + ', ' + Number(t.lng).toFixed(6);
    try { await navigator.clipboard.writeText(teksK); setInfo('Koordinat ' + teksK + ' disalin.'); }
    catch { setInfo('Koordinat: ' + teksK); }
  };

  if (!data) return memuat ? <div className="k-tengah das-panel"><SisiLoader ukuran={40} label="Memuat peta aset" /></div> : <p className="k-pesan k-pesan--galat" role="alert">{galat}</p>;

  const kartu = [['Aset terverifikasi', ringkas.titik, 'titik'], ['Penyulang', ringkas.penyulang, ''], ['Tanpa koordinat', ringkas.tanpaKoordinat, ringkas.tanpaKoordinat ? 'merah' : '']];

  return (
    <div className="pa">
      {galat && <p className="k-pesan k-pesan--galat" role="alert">{galat}</p>}
      {info && <p className="k-pesan k-pesan--ok" role="status">{info}</p>}
      <div className="pa-kpi" aria-label="Ringkasan peta aset">
        {kartu.map(([l, v, kelas]) => (
          <div key={l} className={'pa-kpi-kartu' + (kelas ? ' pa-kpi--' + kelas : '')}><small>{l}</small><b>{angka(v)}</b></div>
        ))}
      </div>
      <div className="pa-alat">
        <label className="pa-cari">
          <span>Cari</span>
          <input className="k-input" value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Nomor tiang / nama / jalur" />
        </label>
        <label>
          <span>Penyulang</span>
          <select className="k-input" value={penyulang} onChange={(e) => setPenyulang(e.target.value)}>
            <option value="">Semua penyulang</option>
            {penyulangAda.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label className="pa-centang"><input type="checkbox" checked={garis} onChange={(e) => setGaris(e.target.checked)} /> Garis induk</label>
        <div className="pa-latar" role="group" aria-label="Latar peta">
          <button type="button" className={latar === 'satelit' ? 'aktif' : ''} onClick={() => setLatar('satelit')}>Satelit</button>
          <button type="button" className={latar === 'jalan' ? 'aktif' : ''} onClick={() => setLatar('jalan')}>Jalan</button>
        </div>
        <button type="button" className="k-tombol k-tombol--garis pa-paskan" onClick={paskan} disabled={!tampil.length}>Paskan tampilan</button>
      </div>
      <p className="pa-ket">Menampilkan <b>{angka(tampil.length)}</b> dari {angka(ringkas.titik)} aset tiang terverifikasi.
        {ringkas.tanpaNomor ? ` ${angka(ringkas.tanpaNomor)} tiang belum bernomor.` : ''} Tanda hijau = titik hasil verifikasi.</p>
      <div className="pa-isi">
        <div className="pa-peta" ref={wadah} role="application" aria-label="Peta aset terverifikasi" data-titik={tampil.length} data-total={ringkas.titik} />
        <aside className={'pa-rincian' + (dipilih ? '' : ' kosong')}>
          {dipilih ? (
            <>
              <header><h3>{dipilih.nomor || '(tanpa nomor)'}</h3><button type="button" className="pa-tutup" onClick={() => setPilih(null)} aria-label="Tutup rincian">×</button></header>
              <dl>
                {dipilih.nama && dipilih.nama !== dipilih.nomor && <><dt>Nama ITB</dt><dd>{dipilih.nama}</dd></>}
                <dt>Jalur</dt><dd>{dipilih.kode || '-'}</dd>
                <dt>Penyulang</dt><dd>{dipilih.penyulang.join(', ') || '-'}</dd>
                <dt>Jenis</dt><dd>{dipilih.jenis || '-'}</dd>
                <dt>Diverifikasi</dt><dd>{teksWaktu(dipilih.waktu) || '-'}</dd>
                <dt>Koordinat</dt><dd>{Number(dipilih.lat).toFixed(6)}, {Number(dipilih.lng).toFixed(6)}</dd>
              </dl>
              <div className="pa-rincian-aksi">
                <button type="button" className="k-tombol k-tombol--garis" onClick={() => salin(dipilih)}>Salin koordinat</button>
                <a className="k-tombol k-tombol--garis" href={'https://www.google.com/maps?q=' + dipilih.lat + ',' + dipilih.lng} target="_blank" rel="noreferrer">Buka di Google Maps</a>
              </div>
            </>
          ) : <p className="pa-ket">Ketuk salah satu titik untuk melihat rincian tiang.</p>}
        </aside>
      </div>
    </div>
  );
}
