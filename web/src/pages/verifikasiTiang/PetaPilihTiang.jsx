import { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import { jarakTerdaftar, teksTitik, titikAwal, titikJalur, WARNA_TANDA_ABU, WARNA_TANDA_AKTIF, WARNA_TANDA_TERDAFTAR, ZOOM_AWAL, ZOOM_NATIVE_SATELIT } from './petaTiang.js';

const SATELIT = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const JALAN = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

/** Ikon pin (SVG sendiri, bukan ikon bawaan leaflet yang berkas gambarnya tidak ikut bundel -> dulu tampil ikon rusak). */
const pin = (L, warna, kelas) => L.divIcon({
  className: 'vt-tanda ' + kelas,
  html: '<svg width="24" height="32" viewBox="0 0 24 32" aria-hidden="true">'
    + '<path d="M12 1c5.5 0 10 4.4 10 9.9 0 7.4-10 20.1-10 20.1S2 18.3 2 10.9C2 5.4 6.5 1 12 1z" fill="' + warna + '" stroke="#ffffff" stroke-width="2"/>'
    + '<circle cx="12" cy="11" r="3.6" fill="#ffffff"/></svg>',
  iconSize: [24, 32],
  iconAnchor: [12, 31],
  tooltipAnchor: [0, -28],
});

/** Tiang yang sedang dibuka = pin HIJAU; koordinat terdaftar (GIS/ITB) = pin ORANYE. */
const ikonAktif = (L) => pin(L, WARNA_TANDA_AKTIF, 'vt-tanda--aktif');
const ikonTerdaftar = (L) => pin(L, WARNA_TANDA_TERDAFTAR, 'vt-tanda--terdaftar');

/** Titik abu kecil untuk koordinat terdaftar dan tiang lain di jalur yang sama. */
const ikonAbu = (L) => L.divIcon({
  className: 'vt-tanda vt-tanda--abu',
  html: '<span style="display:block;width:12px;height:12px;border-radius:50%;background:' + WARNA_TANDA_ABU + ';border:2px solid #fff;box-shadow:0 0 2px rgba(0,0,0,.5)"></span>',
  iconSize: [12, 12],
  iconAnchor: [6, 6],
  tooltipAnchor: [0, -10],
});

/**
 * 9 Des 2026 (Ketua, varian B): peta menetap di langkah "Data Tiang" Verifikasi Tiang web.
 * Admin menggeser / mengklik peta untuk menaruh titik tiang, memakai "Lokasi saya" (izin lokasi browser), melihat jarak ke
 * koordinat terdaftar dan tiang lain di jalur yang sama (acuan abu-abu), lalu "Pakai titik ini" mengisi medan Koordinat.
 * Hasil pilih membuat payload memakai sumberKoordinat 'PETA' (aturan bentukPayloadVerifikasi).
 */
export default function PetaPilihTiang({ koordinat, terdaftar, jalur, tiangId, bisaUbah, toleransi = 50, onPilih }) {
  const el = useRef(null);
  const peta = useRef(null);
  const lapis = useRef(null);
  const latarRef = useRef({});
  const tanda = useRef(null);
  const saya = useRef(null);
  const Lref = useRef(null);
  const [siap, setSiap] = useState(false);
  const [titik, setTitik] = useState(() => titikAwal(koordinat, terdaftar));
  const [jenisLatar, setJenisLatar] = useState('satelit');
  const [pesan, setPesan] = useState('');
  const [cariSaya, setCariSaya] = useState(false);

  const awal = titikAwal(koordinat, terdaftar);

  // leaflet dimuat saat komponen ini dipakai saja (chunk terpisah, tidak menambah halaman lain)
  useEffect(() => {
    let batal = false;
    import('leaflet').then(({ default: L }) => { if (!batal) { Lref.current = L; setSiap(true); } }).catch(() => { if (!batal) setPesan('Peta gagal dimuat. Periksa sinyal lalu muat ulang halaman.'); });
    return () => { batal = true; };
  }, []);

  // buat peta sekali
  useEffect(() => {
    const L = Lref.current;
    if (!siap || !L || !el.current || peta.current) return undefined;
    const m = L.map(el.current, { center: [awal.lat, awal.lng], zoom: ZOOM_AWAL, preferCanvas: true });
    latarRef.current = {
      satelit: L.tileLayer(SATELIT, { maxZoom: 19, maxNativeZoom: ZOOM_NATIVE_SATELIT, attribution: 'Esri' }),
      jalan: L.tileLayer(JALAN, { maxZoom: 19, attribution: '© OpenStreetMap' }),
    };
    latarRef.current.satelit.addTo(m);
    lapis.current = L.layerGroup().addTo(m);
    peta.current = m;
    return () => { m.remove(); peta.current = null; };
  }, [siap]);   // eslint-disable-line react-hooks/exhaustive-deps

  // tanda: terdaftar (abu), tiang lain di jalur (abu kecil), titik pilihan (merah, bisa digeser admin)
  useEffect(() => {
    const L = Lref.current, m = peta.current;
    if (!L || !m || !lapis.current) return;
    lapis.current.clearLayers();
    const abu = ikonAbu(L);
    if (terdaftar && terdaftar.length === 2) L.marker(terdaftar, { icon: ikonTerdaftar(L), zIndexOffset: 300 }).addTo(lapis.current).bindTooltip('Koordinat terdaftar (GIS / ITB)');
    for (const t of titikJalur(jalur, tiangId)) L.marker([t.lat, t.lng], { icon: abu }).addTo(lapis.current).bindTooltip(t.nama + (t.sumber === 'TERVERIFIKASI' ? ' (terverifikasi)' : '') + ' — jalur ini');
    const p0 = titikAwal(koordinat, terdaftar);
    // tanda oranye = tiang yang sedang dibuka (bukan ikon bawaan leaflet: berkas gambarnya tidak ikut bundel dan tampil rusak)
    const merah = L.marker([p0.lat, p0.lng], { draggable: !!bisaUbah, icon: ikonAktif(L), zIndexOffset: 500 }).addTo(lapis.current).bindTooltip('Tiang ini (sedang dibuka)');
    merah.on('dragend', () => { const p = merah.getLatLng(); pilih([p.lat, p.lng]); });
    if (bisaUbah) m.on('click', (e) => { merah.setLatLng(e.latlng); pilih([e.latlng.lat, e.latlng.lng]); });
    tanda.current = merah;
    m.setView([p0.lat, p0.lng], m.getZoom() || ZOOM_AWAL);
    return () => { if (bisaUbah) m.off('click'); };
  }, [siap, terdaftar, jalur, tiangId, bisaUbah]);   // eslint-disable-line react-hooks/exhaustive-deps

  /** Pilih titik: perbarui tanda + keterangan di layar, lalu kabari halaman (mengisi medan Koordinat). */
  const pilih = (lat, lng) => {
    setTitik({ lat: Number(lat), lng: Number(lng) });
    onPilih([Number(lat), Number(lng)]);
  };

  // koordinat berubah dari luar (diketik / pakai titik / dasar terdaftar) -> ikutkan tanda
  useEffect(() => {
    const k = titikAwal(koordinat, terdaftar);
    setTitik((t) => (Math.abs(t.lat - k.lat) > 1e-7 || Math.abs(t.lng - k.lng) > 1e-7 ? k : t));
  }, [koordinat, terdaftar]);

  // tanda mengikuti state titik
  useEffect(() => {
    const p = tanda.current;
    if (!p) return;
    const sekarang = p.getLatLng();
    if (Math.abs(sekarang.lat - titik.lat) > 1e-7 || Math.abs(sekarang.lng - titik.lng) > 1e-7) {
      p.setLatLng([titik.lat, titik.lng]);
      peta.current?.panTo([titik.lat, titik.lng]);
    }
  }, [titik]);

  // ganti lapisan latar
  useEffect(() => {
    const m = peta.current, L = Lref.current;
    if (!m || !L || !latarRef.current[jenisLatar]) return;
    Object.values(latarRef.current).forEach((l) => { if (m.hasLayer(l)) m.removeLayer(l); });
    latarRef.current[jenisLatar].addTo(m);
  }, [jenisLatar, siap]);

  /** Lokasi saya: izin lokasi browser, peta bergeser ke posisi pengguna (titik biru), tidak otomatis memilih titik. */
  const lokasiSaya = () => {
    const L = Lref.current;
    if (!L || !peta.current) return;
    if (!navigator.geolocation) { setPesan('Browser ini tidak mendukung lokasi. Geser peta saja.'); return; }
    setPesan(''); setCariSaya(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCariSaya(false);
        const { latitude: lat, longitude: lng, accuracy } = pos.coords;
        if (saya.current) peta.current.removeLayer(saya.current);
        saya.current = L.circleMarker([lat, lng], { radius: 7, color: '#1a73e8', fillColor: '#1a73e8', fillOpacity: 0.9, weight: 2 })
          .addTo(peta.current).bindTooltip('Lokasi saya');
        peta.current.setView([lat, lng], Math.max(peta.current.getZoom(), ZOOM_AWAL));
        setPesan('Lokasi ditemukan (± ' + Math.round(accuracy || 0) + ' m). Geser tanda merah ke tiang lalu Pakai titik ini.');
      },
      (err) => {
        setCariSaya(false);
        setPesan(err && err.code === 1 ? 'Izin lokasi ditolak browser. Geser peta atau ketik koordinat manual.' : 'Lokasi tidak ditemukan. Coba lagi atau geser peta.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    );
  };

  const pakai = () => pilih(titik.lat, titik.lng);
  const kembali = () => { if (terdaftar && terdaftar.length === 2) pilih(terdaftar[0], terdaftar[1]); };
  const j = jarakTerdaftar(titik.lat, titik.lng, terdaftar, toleransi);
  const teksPilihan = teksTitik(titik.lat, titik.lng);

  return (
    <div className="vt-peta-kartu">
      <header>
        <b>Posisi di peta</b>
        <span className={'vt-peta-jarak' + (j.jauh ? ' vt-peta-jarak--jauh' : '')}>{j.teks}</span>
      </header>
      <div className="vt-peta" ref={el} role="application" aria-label="Peta pemilihan titik tiang" />
      <div className="vt-peta-kaki">
        <div className="vt-peta-baris">
          <div className="vt-peta-segmen" role="group" aria-label="Jenis peta">
            <button type="button" className={jenisLatar === 'satelit' ? 'aktif' : ''} onClick={() => setJenisLatar('satelit')}>Satelit</button>
            <button type="button" className={jenisLatar === 'jalan' ? 'aktif' : ''} onClick={() => setJenisLatar('jalan')}>Jalan</button>
          </div>
          <span className="vt-peta-koord">{teksPilihan}</span>
        </div>
        {bisaUbah && (
          <div className="vt-peta-baris">
            <button type="button" className="k-tombol k-tombol--garis" onClick={lokasiSaya} disabled={cariSaya}>{cariSaya ? 'Mencari lokasi…' : 'Lokasi saya'}</button>
            <button type="button" className="k-tombol k-tombol--garis" onClick={kembali} disabled={!terdaftar || terdaftar.length !== 2}>Kembalikan</button>
            <button type="button" className="k-tombol k-tombol--utama" onClick={pakai}>Pakai titik ini</button>
          </div>
        )}
      </div>
      {pesan && <p className="vt-peta-pesan" role="status">{pesan}</p>}
      {bisaUbah && <p className="vt-bantu">Geser pin <b style={{ color: WARNA_TANDA_AKTIF }}>hijau</b> (tiang ini) atau ketuk peta untuk memindahkan titik.
        Pin <b style={{ color: WARNA_TANDA_TERDAFTAR }}>oranye</b> = koordinat terdaftar (GIS / ITB){terdaftar ? '' : ' — belum ada'}; titik abu = tiang lain di jalur ini
        {titikJalur(jalur, tiangId).length ? '' : ' — belum ada yang berkoordinat'}.</p>}
    </div>
  );
}
