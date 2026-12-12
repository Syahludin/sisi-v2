import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buatZip } from '../zipSimpan.js';
import { buatXlsx } from '../xlsxSederhana.js';
import { MAKS_FOTO_BAGIAN, bagiFoto } from '../rekapPetugasData.js';
import './rekapPetugas.css';

/**
 * Rekap Laporan Petugas (Feeder 02) — 9 Des 2026, permintaan Ketua.
 * Satu halaman: tab ROW (ROW 01..04), HARTEK, dan INSPEKSI (sub Laporan + Rekap Temuan per objek inspeksi).
 * Baca-saja. Unduhan: CSV, Excel (.xlsx, satu lembar per tab), dan ZIP foto (5 foto per temuan, maks. 60 foto = 12 temuan
 * per bagian ZIP; bila satu hari lebih, foto dipecah otomatis `-bagian1`, `-bagian2`, …).
 */

const HARI_MS = 86400000;
const SLOT_FOTO = ['TEMUAN', 'TEMUAN2', 'SEBELUM', 'PEKERJAAN', 'SESUDAH'];
const STATUS_WO = [['', 'Semua status'], ['', 'Belum diteruskan'], ['TERKIRIM', 'WO terkirim'], ['DIKERJAKAN', 'Dikerjakan'], ['SELESAI', 'Selesai']];
const BATAS_MS = 60000;

const hariIni = () => {
  const d = new Date(Date.now() + 7 * 3600000);
  return d.toISOString().slice(0, 10);
};
const geserHari = (tgl, n) => new Date(Date.parse(tgl + 'T00:00:00Z') + n * HARI_MS).toISOString().slice(0, 10);
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const tglPanjang = (tgl) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(tgl || ''));
  return m ? `${m[3]} ${BULAN[Number(m[2]) - 1]} ${m[1]}` : String(tgl || '');
};
const angka = (n, d = 0) => (n === null || n === undefined || n === '' || isNaN(Number(n)) ? '—' : Number(n).toFixed(d));
const km = (n) => (n === null || n === undefined || n === '' ? '—' : Number(n).toFixed(3).replace('.', ','));
const jam = (iso) => {
  const m = /T(\d{2}:\d{2})/.exec(String(iso || '')) || /(\d{2}:\d{2})/.exec(String(iso || ''));
  return m ? m[1] : '';
};
const tanggalWaktu = (iso) => {
  const s = String(iso || '');
  const t = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  return t ? `${tglPanjang(t[1])} ${jam(s)}`.trim() : s || '—';
};

function namaBerkas(dasar) {
  const cap = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  return `${dasar}-${cap}`;
}

function unduhBlob(nama, mime, isi) {
  const b = isi instanceof Blob ? isi : new Blob([isi], { type: mime });
  const url = URL.createObjectURL(b);
  const a = document.createElement('a');
  a.href = url; a.download = nama;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function csvDari(judul, kolom, baris) {
  const garis = (r) => r.map((v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(';');
  return '\uFEFF' + [garis(judul), garis(kolom)].concat(baris.map(garis)).join('\r\n');
}

function b64KeByte(b64) {
  const teks = atob(b64);
  const out = new Uint8Array(teks.length);
  for (let i = 0; i < teks.length; i += 1) out[i] = teks.charCodeAt(i);
  return out;
}

const IKON_KARTU = {
  tim: 'M6 8.2a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2zm5.6.4a2.1 2.1 0 1 0 0-4.2 2.1 2.1 0 0 0 0 4.2zM1.2 13.6c0-2.3 2.1-3.8 4.8-3.8s4.8 1.5 4.8 3.8v.4H1.2v-.4zm10.1.4c.2-1.9-.6-3.3-1.6-4.2.6-.2 1.2-.3 1.9-.3 2.3 0 4.1 1.3 4.1 3.3v1.2h-4.4z',
  kerja: 'M10.6 1.8l1.4 1.4-1.1 1.1 1.5 1.5-1.2 1.2-1.5-1.5-2.9 2.9 1.5 1.5-1.2 1.2-1.5-1.5-1.1 1.1-1.4-1.4 1.1-1.1L1.7 9.2l1.2-1.2 1.5 1.5 2.9-2.9L5.8 5.1l1.2-1.2 1.5 1.5 1.1-1.1z',
  lokasi: 'M3 2.5a1.8 1.8 0 0 1 1.8 1.8c0 1.3-1.8 3.4-1.8 3.4S1.2 5.6 1.2 4.3A1.8 1.8 0 0 1 3 2.5zm10 6.4a1.8 1.8 0 0 1 1.8 1.8c0 1.3-1.8 3.4-1.8 3.4s-1.8-2.1-1.8-3.4A1.8 1.8 0 0 1 13 8.9zM4.8 5.6v1.7c0 1.2 1 2.2 2.2 2.2h2.2v1.4h-2.2a3.6 3.6 0 0 1-3.6-3.6V5.6h1.4z',
  awas: 'M8 1.6l6.4 11.2H1.6L8 1.6zm0 3.3a.9.9 0 0 0-.9.9v3a.9.9 0 0 0 1.8 0v-3a.9.9 0 0 0-.9-.9zm0 5.4a1 1 0 1 0 0 2 1 1 0 0 0 0-2z',
  pg: 'M3 2.5a1.8 1.8 0 0 1 1.8 1.8c0 1.3-1.8 3.4-1.8 3.4S1.2 5.6 1.2 4.3A1.8 1.8 0 0 1 3 2.5zm10 6.4a1.8 1.8 0 0 1 1.8 1.8c0 1.3-1.8 3.4-1.8 3.4s-1.8-2.1-1.8-3.4A1.8 1.8 0 0 1 13 8.9zM4.8 5.6v1.7c0 1.2 1 2.2 2.2 2.2h2.2v1.4h-2.2a3.6 3.6 0 0 1-3.6-3.6V5.6h1.4z',
  grafik: 'M2 13V8h2v5H2zm4 0V5h2v8H6zm4 0V3h2v10h-2zm4 0V7h2v6h-2z',
  jam: 'M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zm0 1.6a4.9 4.9 0 1 0 0 9.8 4.9 4.9 0 0 0 0-9.8zM8.6 4v3.7l2.6 1.5-.8 1.4L7.8 9.2V4h.8z',
  wo: 'M10.9 1.8l1.4 1.4-1.2 1.2 1.6 1.6-1.2 1.2-1.6-1.6-3.1 3.1 1.6 1.6-1.2 1.2-1.6-1.6-1.2 1.2-1.4-1.4 1.2-1.2L1.6 9.3l1.2-1.2 1.6 1.6 3.1-3.1L5.9 5l1.2-1.2 1.6 1.6 1.2-1.2z',
  selesai: 'M6.4 12.1L2.3 8l1.2-1.2 2.9 2.9 6.1-6.1L13.7 4.8z',
};

const MATA_PATH = 'M10 4.4c3.6 0 6.6 2.3 7.9 5.6-1.3 3.3-4.3 5.6-7.9 5.6S3.4 13.3 2.1 10C3.4 6.7 6.4 4.4 10 4.4zm0 1.6C7.3 6 5 7.5 3.8 10 4.9 12.5 7.3 14 10 14s5.1-1.5 6.2-4C15 7.5 12.7 6 10 6zm0 1.4a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2z';
const TIM_ROW = ['ROW 01', 'ROW 02', 'ROW 03', 'ROW 04'];
const STATUS_PIL = { LENGKAP: ['on', 'Lengkap'], MENUNGGU: ['warn', 'Menunggu km akhir'], BELUM: ['off', 'Belum kirim'] };
const PIL_WO = { '': ['off', 'Belum diteruskan'], TERKIRIM: ['info', 'WO terkirim'], DIKERJAKAN: ['warn', 'Dikerjakan'], SELESAI: ['on', 'Selesai'] };

const jumlahDari = (daftar, k) => daftar.reduce((a, x) => a + (Number(x[k]) || 0), 0);
const persen = (a, b) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);
const kmKoma = (n, d = 1) => (n === null || n === undefined || n === '' || isNaN(Number(n)) ? '—' : Number(n).toFixed(d).replace('.', ','));
const rentangTeks = (r) => (r.dari === r.sampai ? tglPanjang(r.dari) : `${tglPanjang(r.dari)} – ${tglPanjang(r.sampai)}`);
const pil2 = ([kelas, teks]) => <span className={`rp-pil2 ${kelas}`}>{teks}</span>;

function IkonMata() {
  return <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d={MATA_PATH} fill="currentColor" /></svg>;
}

/** Kartu angka rp-stat (ikon, angka besar, keterangan, bilah). */
function Kartu({ gaya = '', label, ikon, nilai, ket, bar }) {
  return (
    <div className={`kartu ${gaya}`.trim()}>
      <div className="kepala"><small>{label}</small>
        <span className="lambang"><svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d={IKON_KARTU[ikon]} fill="currentColor" /></svg></span>
      </div>
      <b>{nilai}</b><span className="ket">{ket}</span>
      <div className="bar"><i style={{ width: `${bar || 0}%` }} /></div>
    </div>
  );
}

/** Kotak angka rp-kpi (tab Inspeksi). */
function Kotak({ label, nilai, ket }) {
  return <div className="rp-kotak"><small>{label}</small><b>{nilai}</b><span>{ket}</span></div>;
}

/** ROW 01-04 selalu tampil; tim yang belum mengirim = baris "Belum kirim". Tim lain di luar daftar ikut di bawahnya. */
function timRowLengkap(tim) {
  const ada = new Map((tim || []).map((t) => [t.tim, t]));
  const hasil = TIM_ROW.map((n) => ada.get(n) || { tim: n, pekerjaan: 0, titik: 0, panjangKm: null, temuan: 0, status: 'BELUM', terakhir: '' });
  (tim || []).forEach((t) => { if (!TIM_ROW.includes(t.tim)) hasil.push(t); });
  return hasil;
}

/** Baris rincian ROW per pekerjaan (Kode Pekerjaan + jenis): rentang jam, jumlah titik, diameter & petugas tanpa ganda. */
function gabungPekerjaanRow(baris) {
  const peta = new Map();
  (baris || []).forEach((b) => {
    const kunci = `${b.kodePekerjaan || b.kode}|${b.jenis}`;
    const g = peta.get(kunci) || { kode: b.kodePekerjaan || b.kode, jenis: b.jenis, penyulang: b.penyulang, section: b.section, jam: [], titik: 0, diameter: [], petugas: [] };
    g.titik += Number(b.jumlah) || 1;
    if (b.jam) g.jam.push(b.jam);
    if (b.diameter && !g.diameter.includes(b.diameter)) g.diameter.push(b.diameter);
    if (b.petugas && !g.petugas.includes(b.petugas)) g.petugas.push(b.petugas);
    peta.set(kunci, g);
  });
  return [...peta.values()].map((g) => {
    const jam = [...g.jam].sort();
    return { ...g, jamTeks: jam.length ? (jam[0] === jam[jam.length - 1] ? jam[0] : `${jam[0]}–${jam[jam.length - 1]}`) : '—' };
  });
}

function Kosong({ judul, isi }) {
  return <div className="rp-kosong"><b>{judul}</b><span>{isi}</span></div>;
}

/** Tabel rekap per tim: klik baris = pilih tim untuk rincian di bawahnya. */
function TabelTim({ caption, kolom, tim, isi, foot, aktif, pilih, kelasTim }) {
  return (
    <div className="rp-tabel-bungkus">
      <table className="rp-tabel">
        <caption>{caption}</caption>
        <thead><tr>{kolom.map(([k, angka]) => <th key={k} className={angka ? 'angka' : undefined}>{k}</th>)}</tr></thead>
        <tbody>
          {tim.map((t) => (
            <tr key={t.tim} className={`rp-baris${aktif === t.tim ? ' rp-baris-aktif' : ''}`} aria-selected={aktif === t.tim} onClick={() => pilih(t.tim)}>
              <td><span className={`rp-tim ${kelasTim || ''}`.trim()}>{t.tim}</span></td>
              {isi(t).map((v, i) => <td key={i} className={kolom[i + 1][1] ? 'angka' : undefined}>{v}</td>)}
            </tr>
          ))}
          {!tim.length && <tr><td colSpan={kolom.length} className="rp-kosong-kecil">Belum ada laporan pada rentang ini.</td></tr>}
        </tbody>
        {foot ? <tfoot><tr>{foot.map((v, i) => <td key={i} className={kolom[i][1] ? 'angka' : undefined}>{v}</td>)}</tr></tfoot> : null}
      </table>
    </div>
  );
}

/** Tabel rincian satu tim. kolom = [[judul, angka?]], baris sudah berupa array sel. */
function TabelRincian2({ caption, kolom, baris, foot }) {
  return (
    <div className="rp-rincian">
      <div className="rp-tabel-bungkus">
        <table className="rp-tabel">
          <caption>{caption}</caption>
          <thead><tr>{kolom.map(([k, angka]) => <th key={k} className={angka ? 'angka' : undefined}>{k}</th>)}</tr></thead>
          <tbody>
            {baris.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={[kolom[j][1] ? 'angka' : '', kolom[j][2] || ''].join(' ').trim() || undefined}>{v}</td>)}</tr>)}
            {!baris.length && <tr><td colSpan={kolom.length} className="rp-kosong-kecil">Belum ada rincian pekerjaan.</td></tr>}
          </tbody>
          {foot && baris.length ? <tfoot><tr>{foot.map((v, i) => <td key={i} className={kolom[i][1] ? 'angka' : undefined}>{v}</td>)}</tr></tfoot> : null}
        </table>
      </div>
    </div>
  );
}

export default function RekapPetugas({ api: apiProp }) {
  // api dari Dashboard berganti identitas bila induknya dirender ulang; pemuat di bawah memakai versi tetap supaya
  // permintaan yang sedang berjalan tidak dibuang (urutMuat naik lagi) dan layar tidak macet di "Memuat rekap laporan".
  const apiRef = useRef(apiProp);
  apiRef.current = apiProp;
  const api = useCallback((...a) => apiRef.current(...a), []);
  const [dari, setDari] = useState(() => geserHari(hariIni(), -6));
  const [sampai, setSampai] = useState(() => hariIni());
  const [penyulang, setPenyulang] = useState('');
  const [tab, setTab] = useState('row');
  const [sub, setSub] = useState('laporan');
  const [objek, setObjek] = useState('Gardu');
  const [jenis, setJenis] = useState('');
  const [status, setStatus] = useState('');
  const [laporan, setLaporan] = useState(null);
  const [rekap, setRekap] = useState(null);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');
  const [menuUnduh, setMenuUnduh] = useState(false);
  const [toast, setToast] = useState('');
  const [detail, setDetail] = useState(null);
  const [memuatDetail, setMemuatDetail] = useState(false);
  const [fotoDetail, setFotoDetail] = useState({});
  const [sibukFoto, setSibukFoto] = useState('');
  const [fk, setFk] = useState(null);   // { memuat, jumlah, akanDiubah, baris } pratinjau lengkapi FK temuan PEG
  const [tJar, setTJar] = useState(null);   // { baris, tiang, memuat, galat } rincian tiang Inspeksi Jaringan
  const [fotoTiang, setFotoTiang] = useState({});   // `${tiangId}|${slot}` -> data URL
  const urutMuat = useRef(0);
  const [timAktif, setTimAktif] = useState({});   // kelompok -> nama tim yang rinciannya dibuka

  const kabar = useCallback((t) => { setToast(t); setTimeout(() => setToast(''), 4200); }, []);

  const rentang = useMemo(() => {
    const a = dari <= sampai ? [dari, sampai] : [sampai, dari];
    return { dari: a[0], sampai: a[1] };
  }, [dari, sampai]);

  const muat = useCallback(async (r, peny) => {
    const no = ++urutMuat.current;
    setMemuat(true); setGalat('');
    // 10 Des 2026: bagian Hartek + Inspeksi dari MySQL (PHP) tampil lebih dulu; ROW (Sheet) menyusul dari Apps Script.
    // PHP gagal / belum terpasang = diam saja, Apps Script tetap membawa semuanya.
    let appsSelesai = false;
    api('getRekapLaporanInspeksi', { dari: r.dari, sampai: r.sampai, penyulang: peny }, { batasMs: BATAS_MS }).then((p) => {
      if (no !== urutMuat.current || appsSelesai || !p || !p.data) return;
      setLaporan({ rentang: p.data.rentang, row: { tim: [], rincian: [] }, hartek: p.data.hartek, inspeksi: p.data.inspeksi, sebagian: true });
      setMemuat(false);
    }).catch((e) => console.warn('Rekap dari PHP tidak dipakai:', e && e.kode ? e.kode : e));
    try {
      const j = await api('getRekapLaporanPetugas', { dari: r.dari, sampai: r.sampai, penyulang: peny }, { batasMs: BATAS_MS });
      appsSelesai = true;
      if (no === urutMuat.current) setLaporan(j.data);
    } catch (e) {
      if (no === urutMuat.current) setGalat(String(e && e.message ? e.message : e));
    } finally {
      if (no === urutMuat.current) setMemuat(false);
    }
  }, [api]);

  const muatRekap = useCallback(async (r, o, peny, jn, st) => {
    const isi = { dari: r.dari, sampai: r.sampai, objek: o, penyulang: peny, jenisTemuan: jn, status: st };
    try {
      let j;
      try {
        j = await api('getRekapTemuanInspeksi', isi, { batasMs: BATAS_MS });   // MySQL: cepat + membawa kolom tindak lanjut
      } catch (e) {
        console.warn('Rekap temuan dari PHP tidak dipakai:', e && e.kode ? e.kode : e);
        j = await api('getRekapTemuanPetugas', isi, { batasMs: BATAS_MS });
      }
      setRekap(j.data);
    } catch (e) {
      setGalat(String(e && e.message ? e.message : e));
    }
  }, [api]);

  const bukaTiangJaringan = useCallback(async (b) => {
    setTJar({ baris: b, tiang: [], memuat: true, galat: '' });
    try {
      const j = await api('getRekapTiangJaringanPetugas', { realisasiId: b.realisasiId, kodeRealisasi: b.kode }, { batasMs: 120000 });
      setTJar({ baris: b, tiang: (j.data && j.data.tiang) || [], memuat: false, galat: '' });
    } catch (e) {
      setTJar({ baris: b, tiang: [], memuat: false, galat: String(e && e.message ? e.message : e) });
    }
  }, [api]);

  const unduhFotoTiang = useCallback(async (t, slot) => {
    const k = `${t.tiangId}|${slot}`;
    try {
      setSibukFoto(k);
      const j = await api('getFotoTiang', { tiangId: t.tiangId, slot, ukuran: 'PENUH' }, { batasMs: 90000 });
      const nama = `${t.nomor || t.tiangId}_${slot}.jpg`;
      unduhBlob(nama, j.data.mime || 'image/jpeg', b64KeByte(j.data.data));
      kabar(`${nama} diunduh.`);
    } catch (e) {
      kabar(`Foto ${slot === 'TIANG' ? 'Tiang' : 'Konstruksi'} tidak bisa diunduh: ${e && e.message ? e.message : e}`);
    } finally {
      setSibukFoto('');
    }
  }, [api, kabar]);

  const unduhSemuaFotoTiang = useCallback(async () => {
    if (!tJar) return;
    const berkas = [];
    try {
      setSibukFoto('semua');
      for (const t of tJar.tiang) {
        for (const slot of ['TIANG', 'KEPALA']) {
          if (!t.foto || !t.foto[slot]) continue;
          const j = await api('getFotoTiang', { tiangId: t.tiangId, slot, ukuran: 'PENUH' }, { batasMs: 90000 });
          berkas.push({ nama: `Foto/${t.nomor || t.tiangId}_${slot}.jpg`, data: b64KeByte(j.data.data) });
        }
      }
      if (!berkas.length) { kabar('Pekerjaan ini belum punya foto tiang.'); return; }
      unduhBlob(`${namaBerkas('Foto-' + tJar.baris.kode)}.zip`, 'application/zip', buatZip(berkas));
      kabar(`Foto ${tJar.baris.kode} diunduh — ${berkas.length} berkas.`);
    } catch (e) {
      kabar(`Gagal mengunduh foto: ${e && e.message ? e.message : e}`);
    } finally {
      setSibukFoto('');
    }
  }, [api, tJar, kabar]);

  useEffect(() => { muat(rentang, penyulang); }, [rentang.dari, rentang.sampai, penyulang, muat]);
  useEffect(() => {
    if (tab === 'inspeksi' && sub === 'rekap') muatRekap(rentang, objek, penyulang, jenis, status);
  }, [tab, sub, objek, penyulang, jenis, status, rentang.dari, rentang.sampai, muatRekap]);

  const opsiPenyulang = useMemo(() => {
    const set = new Set();
    if (laporan) {
      (laporan.row.rincian || []).forEach((g) => g.baris.forEach((b) => b.penyulang && set.add(b.penyulang)));
      (laporan.hartek.rincian || []).forEach((g) => g.baris.forEach((b) => b.lokasi && set.add(String(b.lokasi).split(' · ')[0])));
      ['gardu', 'jaringan'].forEach((k) => (laporan.inspeksi[k].rincian || []).forEach((g) => g.baris.forEach((b) => {
        String(b.lokasi || b.penyulang || '').split(' · ').forEach((x) => x && set.add(x));
      })));
    }
    (rekap ? rekap.baris : []).forEach((b) => b.penyulang && set.add(b.penyulang));
    return [...set].filter(Boolean).sort();
  }, [laporan, rekap]);

  const timRow = laporan ? laporan.row.tim : [];
  const timHartek = laporan ? laporan.hartek.tim : [];
  // 10 Des 2026: satu tabel per pekerjaan (bukan per tim); Tim dan Segmen ikut di baris.
  const insp = laporan ? laporan.inspeksi : { gardu: { tim: [], rincian: [] }, jaringan: { tim: [], rincian: [] } };
  const barisJaringan = useMemo(() => (insp.jaringan.rincian || [])
    .flatMap((g) => (g.baris || []).map((b) => ({ ...b, tim: g.tim }))), [laporan]);

  /* ===== unduhan: CSV & Excel ===== */

  const lembarAktif = useCallback(() => {
    if (tab === 'row') {
      const kolom = ['Tim', 'Pekerjaan', 'Titik', 'Panjang km', 'Temuan', 'Status', 'Terakhir'];
      const baris = timRow.map((t) => [t.tim, t.pekerjaan, t.titik, t.panjangKm === null || t.panjangKm === undefined ? '' : kmKoma(t.panjangKm), t.temuan, t.status, tanggalWaktu(t.terakhir)]);
      const rincian = [['Tim', 'Jam', 'Penyulang', 'Section', 'Kode Eksekusi', 'Jenis Pekerjaan', 'Diameter', 'Nomor Tiang', 'Petugas']];
      (laporan.row.rincian || []).forEach((g) => g.baris.forEach((b) => rincian.push([g.tim, b.jam, b.penyulang, b.section, b.kode, b.jenis, b.diameter, '', b.petugas])));
      return { nama: 'ROW', judul: `REKAP ROW ${tglPanjang(rentang.dari)} – ${tglPanjang(rentang.sampai)}`, kolom, baris, rincian };
    }
    if (tab === 'hartek') {
      const kolom = ['Tim', 'PG', 'Pekerjaan', 'Material', 'Temuan', 'Status', 'Terakhir'];
      const baris = timHartek.map((t) => [t.tim, t.pg, t.pekerjaan, t.material, t.temuan, t.status, tanggalWaktu(t.terakhir)]);
      const rincian = [['Tim', 'PG', 'Kode PG', 'Lokasi', 'Pekerjaan', 'Jumlah', 'Satuan', 'Material']];
      (laporan.hartek.rincian || []).forEach((g) => g.baris.forEach((b) => rincian.push([g.tim, b.pg, b.kodePg, b.lokasi, b.pekerjaan, b.jumlah, b.satuan, b.material || ''])));
      return { nama: 'HARTEK', judul: `REKAP HARTEK ${tglPanjang(rentang.dari)} – ${tglPanjang(rentang.sampai)}`, kolom, baris, rincian };
    }
    if (sub === 'laporan') {
      const kolom = ['Objek', 'Tim', 'Jumlah', 'Rincian', 'Temuan', 'Status', 'Terakhir'];
      const baris = [];
      insp.gardu.tim.forEach((t) => baris.push(['Gardu', t.tim, t.gardu, `terukur ${t.terukur}`, t.temuan, t.status, tanggalWaktu(t.terakhir)]));
      insp.jaringan.tim.forEach((t) => baris.push(['Jaringan', t.tim, t.realisasi, `${t.tiang} tiang`, t.temuan, t.status, tanggalWaktu(t.terakhir)]));
      const rincian = [['Objek', 'Tim', 'Kode', 'Lokasi', 'Jumlah', 'Panjang kmS', 'Temuan', 'Status']];
      (insp.gardu.rincian || []).forEach((g) => g.baris.forEach((b) => rincian.push(['Gardu', g.tim, b.gardu, b.lokasi, `${b.kondisi || '—'}`, '', b.temuan, b.kondisi])));
      (insp.jaringan.rincian || []).forEach((g) => g.baris.forEach((b) => rincian.push(['Jaringan', g.tim, b.kode, `${b.penyulang} · ${b.section}`, `${b.tiang} tiang`, b.panjangKmS, b.temuan, b.statusPanjang])));
      return { nama: 'Laporan Inspeksi', judul: `REKAP LAPORAN INSPEKSI ${tglPanjang(rentang.dari)} – ${tglPanjang(rentang.sampai)}`, kolom, baris, rincian };
    }
    const kolom = ['No', 'Tanggal', 'Kode Temuan', 'Tim Inspeksi', 'Objek', 'Lokasi', 'Penyulang', 'Section', 'Jenis Temuan', 'Deskripsi', 'Koordinat', 'Petugas Inspeksi',
      'Status WO', 'Diteruskan Oleh', 'Waktu Diteruskan', 'Tim Pengerjaan', 'Jenis Tim', 'Kode WO', 'Dimulai Oleh', 'Waktu Mulai', 'Diselesaikan Oleh', 'Waktu Selesai',
      'Pekerjaan Tindak Lanjut', 'Jumlah Pekerjaan', 'Catatan Tindak Lanjut', 'Foto Sebelum', 'Foto Pekerjaan', 'Foto Sesudah'];
    const baris = (rekap ? rekap.baris : []).map((b, i) => [i + 1, tglPanjang(b.tanggal), b.kodeTemuan, b.timInspeksi || '', b.objek || objek, b.objekLokasi || '', b.penyulang, b.section, b.jenisTemuan, b.deskripsi, b.koordinat || '', b.petugas || '',
      b.statusLabel, b.diteruskanOleh || '', tanggalWaktu(b.waktuDiteruskan), b.timPengerjaan || '', b.jenisTim || '', b.kodeWo || '', b.dimulaiOleh || '', tanggalWaktu(b.waktuMulai), b.diselesaikanOleh || '', tanggalWaktu(b.waktuSelesai),
      b.pekerjaan || '', b.jumlahPekerjaan || '', b.catatanTl || '', b.fotoSebelum ? 'Ada' : '', b.fotoPekerjaan ? 'Ada' : '', b.fotoSesudah ? 'Ada' : '']);
    return { nama: `Rekap Temuan ${objek}`, judul: `REKAP TEMUAN INSPEKSI ${objek.toUpperCase()} ${tglPanjang(rentang.dari)} – ${tglPanjang(rentang.sampai)}`, kolom, baris, rincian: null };
  }, [tab, sub, objek, timRow, timHartek, insp, laporan, rekap, rentang]);

  const unduhCsv = () => {
    const l = lembarAktif();
    unduhBlob(namaBerkas(`Rekap-${l.nama}`) + '.csv', 'text/csv;charset=utf-8', csvDari([l.judul], l.kolom, l.baris));
    setMenuUnduh(false);
    kabar(`CSV diunduh — ${l.baris.length} baris.`);
  };

  const unduhExcel = () => {
    const l = lembarAktif();
    const sheets = [{ nama: l.nama, baris: [[l.judul], [], l.kolom].concat(l.baris) }];
    if (l.rincian) sheets.push({ nama: 'Rincian', baris: [l.rincian[0]].concat(l.rincian.slice(1)) });
    unduhBlob(namaBerkas(`Rekap-${l.nama}`) + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buatXlsx(sheets));
    setMenuUnduh(false);
    kabar(`Excel diunduh — ${l.baris.length} baris, ${sheets.length} lembar.`);
  };

  /* ===== unduhan ZIP foto ===== */

  const fotoSatuTemuan = useCallback(async (t) => {
    const d = await api('getRekapTemuanDetailPetugas', { temuanId: t.temuanId }, { batasMs: BATAS_MS });
    const f = d.data.foto || {};
    const ada = [['TEMUAN', f.temuanId], ['TEMUAN2', f.temuanTambahanId], ['SEBELUM', f.sebelumId], ['PEKERJAAN', f.pekerjaanId], ['SESUDAH', f.sesudahId]].filter((x) => x[1]);
    const hasil = [];
    for (const [slot] of ada) {
      const j = await api('getRekapFotoPetugas', { temuanId: t.temuanId, slot, ukuran: 'PENUH' }, { batasMs: 90000 });
      hasil.push({ kode: t.kodeTemuan, slot, nama: `${t.kodeTemuan}-${slot}.jpg`, data: b64KeByte(j.data.data) });
    }
    return hasil;
  }, [api]);

  const unduhZip = async () => {
    if (tab !== 'inspeksi' || sub !== 'rekap' || !rekap || !rekap.baris.length) { kabar('Buka tab Inspeksi → Rekap Temuan dulu untuk mengunduh foto.'); setMenuUnduh(false); return; }
    setMenuUnduh(false);
    const maksTemuan = Math.floor(MAKS_FOTO_BAGIAN / 5);
    if (rekap.baris.length > maksTemuan) {
      const lanjut = window.confirm(`Temuan ${rekap.baris.length} baris melebihi ${maksTemuan} temuan per bagian ZIP (60 foto).\nFotomu akan dipecah otomatis menjadi beberapa berkas. Lanjutkan?`);
      if (!lanjut) return;
    }
    setSibukFoto('Menyiapkan foto…');
    try {
      const semua = [];
      const daftar = rekap.baris.slice(0, maksTemuan * 6);
      for (let i = 0; i < daftar.length; i += 1) {
        setSibukFoto(`Mengambil foto ${i + 1}/${daftar.length} — ${daftar[i].kodeTemuan}`);
        try { semua.push(...(await fotoSatuTemuan(daftar[i]))); } catch (e) { /* temuan tanpa foto dilewati */ }
      }
      if (!semua.length) { setSibukFoto(''); kabar('Tidak ada foto pada temuan di rentang ini.'); return; }
      const bagian = bagiFoto(semua, MAKS_FOTO_BAGIAN);
      for (let i = 0; i < bagian.length; i += 1) {
        const berkas = bagian[i].map((f) => ({ nama: `Foto/${f.kode}/${f.nama}`, data: f.data }));
        berkas.push({ nama: 'daftar-foto.csv', data: new TextEncoder().encode('\uFEFFKode Temuan;Slot;Nama Berkas\r\n' + bagian[i].map((f) => `${f.kode};${f.slot};${f.nama}`).join('\r\n')) });
        const nama = `Foto-Rekap-Temuan-${objek}` + (bagian.length === 1 ? '' : `-bagian${i + 1}`) + '.zip';
        unduhBlob(nama, 'application/zip', buatZip(berkas));
        if (i < bagian.length - 1) await new Promise((r) => setTimeout(r, 800));
      }
      setSibukFoto('');
      kabar(bagian.length === 1 ? `ZIP foto diunduh — ${semua.length} berkas.` : `ZIP foto dipecah ${bagian.length} bagian — ${semua.length} berkas.`);
    } catch (e) {
      setSibukFoto('');
      kabar('Gagal menyiapkan foto: ' + String(e && e.message ? e.message : e));
    }
  };

  /* ===== detail ===== */

  const bukaDetail = async (t) => {
    setDetail({ baris: t, isi: null });
    setFotoDetail({});
    setMemuatDetail(true);
    try {
      const j = await api('getRekapTemuanDetailPetugas', { temuanId: t.temuanId }, { batasMs: BATAS_MS });
      setDetail({ baris: t, isi: j.data });
      const f = j.data.foto || {};
      const ada = [['TEMUAN', f.temuanId], ['TEMUAN2', f.temuanTambahanId], ['SEBELUM', f.sebelumId], ['PEKERJAAN', f.pekerjaanId], ['SESUDAH', f.sesudahId]].filter((x) => x[1]);
      for (const [slot] of ada) {
        try {
          const k = await api('getRekapFotoPetugas', { temuanId: t.temuanId, slot, ukuran: 'KECIL' }, { batasMs: 90000 });
          setFotoDetail((s) => ({ ...s, [slot]: `data:${k.data.mime || 'image/jpeg'};base64,${k.data.data}` }));
        } catch (e) { /* foto belum ada */ }
      }
    } catch (e) {
      setDetail({ baris: t, isi: null, galat: String(e && e.message ? e.message : e) });
    } finally {
      setMemuatDetail(false);
    }
  };

  const unduhFotoDetail = async () => {
    if (!detail || !detail.isi) return;
    setSibukFoto('Menyiapkan foto temuan…');
    try {
      const berkas = (await fotoSatuTemuan(detail.baris)).map((f) => ({ nama: `Foto/${f.kode}/${f.nama}`, data: f.data }));
      berkas.push({ nama: 'daftar-foto.csv', data: new TextEncoder().encode('\uFEFFKode Temuan;Slot;Nama Berkas\r\n' + detail.baris.kodeTemuan + ';SEMUA;' + detail.baris.kodeTemuan + '-*.jpg') });
      unduhBlob(`Foto-${detail.baris.kodeTemuan}.zip`, 'application/zip', buatZip(berkas));
      setSibukFoto('');
      kabar(`Foto ${detail.baris.kodeTemuan} diunduh — ${berkas.length - 1} berkas.`);
    } catch (e) {
      setSibukFoto('');
      kabar('Gagal mengunduh foto: ' + String(e && e.message ? e.message : e));
    }
  };

  const cekFk = async () => {
    setFk({ memuat: true, jumlah: 0, akanDiubah: 0 });
    try {
      const j = await api('cekFkTemuanPeg', {}, { batasMs: 120000 });
      setFk({ memuat: false, jumlah: j.data.jumlah || 0, akanDiubah: j.data.akanDiubah || 0, baris: j.data.baris || [] });
      kabar(j.data.jumlah ? `${j.data.jumlah} temuan berkolom kosong (FK / foto tindak lanjut), ${j.data.akanDiubah} bisa diisi.` : 'Tidak ada kolom temuan yang perlu dilengkapi.');
    } catch (e) {
      setFk(null);
      kabar('Gagal memeriksa FK: ' + String(e && e.message ? e.message : e));
    }
  };

  const terapkanFk = async () => {
    if (!fk || !fk.akanDiubah) return;
    setFk({ ...fk, menerapkan: true });
    try {
      const j = await api('isiFkTemuanPeg', {}, { batasMs: 180000 });
      setFk({ memuat: false, jumlah: 0, akanDiubah: 0, baris: [] });
      kabar(`Kolom temuan dilengkapi: ${j.data.diubah} baris diubah, ${j.data.dilewati} dilewati.`);
      if (tab === 'inspeksi' && sub === 'rekap') muatRekap(rentang, objek, penyulang, jenis, status);
    } catch (e) {
      setFk({ ...fk, menerapkan: false });
      kabar('Gagal mengisi FK: ' + String(e && e.message ? e.message : e));
    }
  };

  const jumlahFotoDetail = detail && detail.isi
    ? ['temuanId', 'temuanTambahanId', 'sebelumId', 'pekerjaanId', 'sesudahId'].filter((k) => detail.isi.foto && detail.isi.foto[k]).length
    : 0;

  /* ===== turunan tampilan ===== */
  const pilihTim = (kel) => (nama) => setTimAktif((a) => ({ ...a, [kel]: nama }));
  const timDipilih = (kel, daftar) => {
    const a = timAktif[kel];
    if (a && daftar.some((t) => t.tim === a)) return a;
    return ((daftar.find((t) => t.status !== 'BELUM') || daftar[0]) || {}).tim || '';
  };
  const statusSel = (st) => pil2(STATUS_PIL[st] || ['abu', st || '—']);
  const jam2 = (iso) => (iso ? jam(iso) || '—' : '—');
  const rentangLabel = rentangTeks(rentang);

  const timRowSemua = timRowLengkap(timRow);
  const rowLapor = timRowSemua.filter((t) => t.status !== 'BELUM');
  const rowTerpilih = timDipilih('row', timRowSemua);
  const rowBelum = timRowSemua.filter((t) => t.status === 'BELUM').map((t) => t.tim);
  const rowPekerjaan = gabungPekerjaanRow(((laporan && laporan.row.rincian) || []).find((g) => g.tim === rowTerpilih)?.baris);

  const hartekTerpilih = timDipilih('hartek', timHartek);
  const hartekBaris = (((laporan && laporan.hartek.rincian) || []).find((g) => g.tim === hartekTerpilih) || { baris: [] }).baris;
  const garduTerpilih = timDipilih('gardu', insp.gardu.tim);
  const garduBaris = ((insp.gardu.rincian || []).find((g) => g.tim === garduTerpilih) || { baris: [] }).baris;
  const ringkasRekap = rekap ? rekap.ringkas : { total: 0, belum: 0, terkirim: 0, dikerjakan: 0, selesai: 0 };
  const berjalan = ringkasRekap.terkirim + ringkasRekap.dikerjakan;
  const semuaKosong = !!laporan && !timRow.length && !timHartek.length && !insp.gardu.tim.length && !insp.jaringan.tim.length;

  const cari = (e) => {
    e.preventDefault();
    muat(rentang, penyulang);
    if (tab === 'inspeksi' && sub === 'rekap') muatRekap(rentang, objek, penyulang, jenis, status);
  };
  const reset = () => {
    setDari(geserHari(hariIni(), -6)); setSampai(hariIni()); setPenyulang(''); setJenis(''); setStatus(''); setRekap(null);
  };

  return (
    <div className="hlm rp">
      <header className="hlm-header">
        <div className="hlm-judul">
          <h1>Rekap Laporan Petugas</h1>
          <p>Rekapitulasi realisasi harian per kelompok tim — ROW (ROW 01–04), Hartek, dan Inspeksi (Laporan &amp; Rekap Temuan).</p>
        </div>
        <div className="hlm-aksi">
          <div className={`rp-unduh${menuUnduh ? ' buka' : ''}`}>
            <button type="button" className="k-tombol k-tombol--utama" aria-haspopup="menu" aria-expanded={menuUnduh}
              onClick={() => setMenuUnduh((v) => !v)} disabled={!!sibukFoto}>
              {sibukFoto || 'Download file'} <span className="rp-unduh-caret">▾</span>
            </button>
            {menuUnduh && (
              <ul className="rp-unduh-menu" role="menu" aria-label="Pilih format unduhan">
                <li><button type="button" role="menuitem" onClick={unduhCsv}>CSV</button></li>
                <li><button type="button" role="menuitem" onClick={unduhExcel}>Excel</button></li>
                <li><button type="button" role="menuitem" onClick={unduhZip}>ZIP foto</button></li>
              </ul>
            )}
          </div>
        </div>
      </header>

      <div className="rp-tab">
        <div className="rp-pil" role="tablist" aria-label="Kelompok tim">
          {[['row', 'ROW'], ['hartek', 'HARTEK'], ['inspeksi', 'INSPEKSI']].map(([k, n]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'rp-tab-aktif' : ''} onClick={() => setTab(k)}>{n}</button>
          ))}
        </div>
        <span className="rp-rentang">{rentangLabel}</span>
      </div>

      <form className="rp-saring" onSubmit={cari}>
        <label className="rp-medan"><span className="k-label">Dari</span>
          <input type="date" className="k-input" value={dari} max={sampai} onChange={(e) => setDari(e.target.value)} />
        </label>
        <label className="rp-medan"><span className="k-label">Sampai</span>
          <input type="date" className="k-input" value={sampai} min={dari} onChange={(e) => setSampai(e.target.value)} />
        </label>
        <label className="rp-medan"><span className="k-label">Penyulang</span>
          <select className="k-input" value={penyulang} onChange={(e) => { setPenyulang(e.target.value); setJenis(''); setRekap(null); }}>
            <option value="">Semua penyulang</option>
            {opsiPenyulang.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <button type="submit" className="k-tombol k-tombol--utama">Cari</button>
        <button type="button" className="k-tombol k-tombol--teks" onClick={reset}>Reset</button>
        <span className="rp-spasi" />
      </form>

      {galat ? <div className="rp-catatan rp-catatan--galat">Gagal memuat: {galat}</div> : null}
      {memuat && !laporan ? <div className="rp-catatan">Memuat rekap laporan…</div> : null}
      {laporan && laporan.sebagian ? <div className="rp-catatan">Data Hartek dan Inspeksi sudah tampil; data ROW masih dimuat…</div> : null}

      {tab === 'row' && laporan && (
        <section className="rp-panel" role="tabpanel">
          <div className="rp-stat">
            <Kartu gaya="kartu--emas" label="Tim melapor" ikon="tim" nilai={`${rowLapor.length} / ${timRowSemua.length}`}
              ket={rowBelum.length ? `${rowBelum.join(', ')} belum kirim` : 'semua tim sudah kirim'} bar={persen(rowLapor.length, timRowSemua.length)} />
            <Kartu label="Pekerjaan" ikon="kerja" nilai={jumlahDari(timRow, 'pekerjaan')} ket={`${jumlahDari(timRow, 'titik')} titik tebangan`} bar={timRow.length ? 100 : 0} />
            <Kartu gaya="kartu--teal" label="Panjang ROW" ikon="lokasi" nilai={`${kmKoma(jumlahDari(timRow, 'panjangKm'))} km`} ket="dari odometer"
              bar={persen(timRow.filter((t) => Number(t.panjangKm) > 0).length, timRowSemua.length)} />
            <Kartu gaya="kartu--merah" label="Temuan" ikon="awas" nilai={jumlahDari(timRow, 'temuan')} ket="tercatat dari pekerjaan ROW"
              bar={persen(jumlahDari(timRow, 'temuan'), jumlahDari(timRow, 'titik'))} />
          </div>

          <TabelTim caption={`Rekap ${timRowSemua.length} tim ROW — klik baris tim untuk melihat rincian pekerjaannya`}
            kolom={[['Tim'], ['Pekerjaan', 1], ['Titik', 1], ['Panjang', 1], ['Temuan', 1], ['Status kirim'], ['Terakhir kirim', 1]]}
            tim={timRowSemua} aktif={rowTerpilih} pilih={pilihTim('row')}
            isi={(t) => [t.pekerjaan, t.titik, t.panjangKm === null || t.panjangKm === undefined ? '—' : `${kmKoma(t.panjangKm)} km`, t.temuan, statusSel(t.status), jam2(t.terakhir)]}
            foot={[`${timRowSemua.length} tim`, jumlahDari(timRow, 'pekerjaan'), jumlahDari(timRow, 'titik'), `${kmKoma(jumlahDari(timRow, 'panjangKm'))} km`,
              jumlahDari(timRow, 'temuan'), `${timRow.filter((t) => t.status === 'LENGKAP').length} lengkap · ${timRowSemua.length - timRow.filter((t) => t.status === 'LENGKAP').length} kurang`, '—']} />

          {rowTerpilih && timRow.some((t) => t.tim === rowTerpilih) ? (
            <>
              <TabelRincian2 caption={`Rincian ${rowTerpilih} — ${rowPekerjaan.length} pekerjaan · ${jumlahDari(rowPekerjaan, 'titik')} titik`}
                kolom={[['Jam'], ['Penyulang · Section'], ['Kode ROW'], ['Jenis pekerjaan'], ['Diameter', 1], ['Jumlah', 1], ['Panjang', 1], ['Petugas']]}
                baris={rowPekerjaan.map((g) => [g.jamTeks, `${g.penyulang}${g.section ? ' · ' + g.section : ''}`, <span key="k" className="rp-tebal">{g.kode}</span>, g.jenis || '—',
                  g.diameter.length ? g.diameter.join(', ') : '—', `${g.titik} titik`, '—', g.petugas.join(', ') || '—'])} />
              {(timRow.find((t) => t.tim === rowTerpilih) || {}).status === 'MENUNGGU'
                ? <p className="rp-catatan">Status “Menunggu km akhir” berarti pekerjaan sudah disimpan, tetapi laporan harian belum ditutup — angka tetap tampil, hanya belum final.</p> : null}
            </>
          ) : (
            <div className="rp-rincian"><Kosong judul={`${rowTerpilih || 'Tim ROW'} belum mengirim laporan`} isi="Belum ada pekerjaan yang tercatat pada rentang tanggal ini." /></div>
          )}
        </section>
      )}

      {tab === 'hartek' && laporan && (
        <section className="rp-panel" role="tabpanel">
          <div className="rp-stat">
            <Kartu label="Tim melapor" ikon="tim" nilai={`${timHartek.filter((t) => t.status === 'LENGKAP').length} / ${timHartek.length}`} ket="laporan sudah ditutup"
              bar={persen(timHartek.filter((t) => t.status === 'LENGKAP').length, timHartek.length)} />
            <Kartu gaya="kartu--teal" label="PG diinspeksi" ikon="pg" nilai={jumlahDari(timHartek, 'pg')} ket={`${timHartek.length} tim Hartek`} bar={timHartek.length ? 100 : 0} />
            <Kartu gaya="kartu--emas" label="Pekerjaan" ikon="kerja" nilai={jumlahDari(timHartek, 'pekerjaan')}
              ket={`${jumlahDari(((laporan.hartek.rincian) || []).flatMap((g) => g.baris), 'jumlah')} satuan kerja`} bar={timHartek.length ? 100 : 0} />
            <Kartu gaya="kartu--merah" label="Temuan" ikon="awas" nilai={jumlahDari(timHartek, 'temuan')} ket="ditangani tim Hartek"
              bar={persen(jumlahDari(timHartek, 'temuan'), jumlahDari(timHartek, 'pekerjaan'))} />
          </div>

          <TabelTim caption="Rekap kelompok Hartek" kelasTim="rp-tim--hartek"
            kolom={[['Tim'], ['PG', 1], ['Pekerjaan', 1], ['Material', 1], ['Temuan', 1], ['Status kirim'], ['Terakhir kirim', 1]]}
            tim={timHartek} aktif={hartekTerpilih} pilih={pilihTim('hartek')}
            isi={(t) => [t.pg, t.pekerjaan, t.materialJenis ? `${t.materialJenis} jenis` : '—', t.temuan, statusSel(t.status), jam2(t.terakhir)]} />

          {hartekTerpilih ? (
            <TabelRincian2 caption={`Rincian ${hartekTerpilih} — ${[...new Set(hartekBaris.map((b) => b.pg).filter(Boolean))].join(', ') || 'PG'} · ${hartekBaris.length} pekerjaan`}
              kolom={[['Pekerjaan'], ['Jumlah', 1], ['Satuan'], ['Material'], ['Petugas']]}
              baris={hartekBaris.map((b) => [b.pekerjaan || '—', b.jumlah, b.satuan || '—', b.material || '—', b.petugas || '—'])}
              foot={[`${hartekBaris.length} pekerjaan`, jumlahDari(hartekBaris, 'jumlah'), '—', `${new Set(hartekBaris.map((b) => b.material).filter(Boolean)).size} kelompok material`, `${new Set(hartekBaris.map((b) => b.petugas).filter(Boolean)).size} tim`]} />
          ) : null}
        </section>
      )}

      {tab === 'inspeksi' && laporan && (
        <section className="rp-panel" role="tabpanel">
          <div className="rp-bilah">
            <div className="rp-sub" role="tablist" aria-label="Isi inspeksi">
              <button type="button" role="tab" aria-selected={sub === 'laporan'} className={sub === 'laporan' ? 'rp-sub-aktif' : ''} onClick={() => setSub('laporan')}>Laporan</button>
              <button type="button" role="tab" aria-selected={sub === 'rekap'} className={sub === 'rekap' ? 'rp-sub-aktif' : ''} onClick={() => setSub('rekap')}>Rekap Temuan</button>
            </div>
            <div className="rp-jenis" role="group" aria-label="Jenis inspeksi">
              <button type="button" aria-selected={objek === 'Gardu'} onClick={() => { setObjek('Gardu'); setJenis(''); }}>Inspeksi Gardu</button>
              <button type="button" aria-selected={objek === 'Jaringan'} onClick={() => { setObjek('Jaringan'); setJenis(''); }}>Inspeksi Jaringan</button>
            </div>
            <span className="rp-spasi" />
          </div>

          {sub === 'laporan' && objek === 'Gardu' && (
            <div>
              <div className="rp-kpi">
                <Kotak label="Tim melapor" nilai={`${insp.gardu.tim.length} / ${insp.gardu.tim.length}`} ket={insp.gardu.tim.map((t) => t.tim).join(' & ') || 'belum ada'} />
                <Kotak label="Gardu" nilai={jumlahDari(insp.gardu.tim, 'gardu')} ket={`${jumlahDari(insp.gardu.tim, 'terukur')} dengan pengukuran`} />
                <Kotak label="Temuan" nilai={jumlahDari(insp.gardu.tim, 'temuan')} ket="dari inspeksi gardu" />
                <Kotak label="Pengukuran" nilai={`${jumlahDari(insp.gardu.tim, 'terukur')} gardu`} ket="LWBP / WBP terisi" />
              </div>
              <TabelTim caption="Rekap tim Inspeksi Gardu" kelasTim="rp-tim--gardu"
                kolom={[['Tim'], ['Gardu', 1], ['Terukur', 1], ['Temuan', 1], ['Status kirim'], ['Terakhir kirim', 1]]}
                tim={insp.gardu.tim} aktif={garduTerpilih} pilih={pilihTim('gardu')}
                isi={(t) => [t.gardu, t.terukur, t.temuan, statusSel(t.status), jam2(t.terakhir)]} />
              {garduTerpilih ? (
                <TabelRincian2 caption={`Rincian ${garduTerpilih} — ${garduBaris.length} gardu · ${jumlahDari(garduBaris, 'temuan')} temuan`}
                  kolom={[['Gardu'], ['Penyulang · Section'], ['Tier'], ['Pengukuran LWBP / WBP', 1], ['Kondisi'], ['Temuan', 1], ['Petugas']]}
                  baris={garduBaris.map((b) => [b.gardu, b.lokasi || '—', b.tier || '—',
                    b.lwbp === null && b.wbp === null ? '—' : `${angka(b.lwbp)} A / ${angka(b.wbp)} A`,
                    pil2(b.temuan > 0 ? ['warn', 'Ada temuan'] : ['on', 'Baik']), b.temuan, b.petugas || '—'])}
                  foot={[`${garduBaris.length} gardu`, '', '', `${garduBaris.filter((b) => b.lwbp !== null || b.wbp !== null).length} terukur`, '', jumlahDari(garduBaris, 'temuan'), `${new Set(garduBaris.map((b) => b.petugas).filter(Boolean)).size} tim`]} />
              ) : <div className="rp-rincian"><Kosong judul="Belum ada Inspeksi Gardu" isi="Belum ada gardu yang diinspeksi pada rentang tanggal ini." /></div>}
            </div>
          )}

          {sub === 'laporan' && objek === 'Jaringan' && (
            <div>
              <div className="rp-kpi">
                <Kotak label="Tim melapor" nilai={`${insp.jaringan.tim.length} / ${insp.jaringan.tim.length}`} ket={insp.jaringan.tim.map((t) => t.tim).join(' & ') || 'belum ada'} />
                <Kotak label="Realisasi" nilai={barisJaringan.length} ket={`${jumlahDari(barisJaringan, 'tiang')} tiang`} />
                <Kotak label="Panjang kmS" nilai={kmKoma(jumlahDari(barisJaringan, 'panjangKmS'), 2)} ket="hasil hitung server" />
                <Kotak label="Temuan" nilai={jumlahDari(barisJaringan, 'temuan')} ket="dari inspeksi jaringan" />
              </div>
              <div className="rp-tabel-bungkus">
                <table className="rp-tabel">
                  <caption>Pekerjaan Inspeksi Jaringan sesuai rentang — <span className="rp-cap-rentang">{rentangLabel}</span> · ikon mata membuka rincian tiang &amp; foto</caption>
                  <thead><tr>
                    <th className="angka">No</th><th>Kode Pekerjaan</th><th>Tim</th><th>Tanggal</th><th>Penyulang</th><th>Section</th><th>Segmen</th>
                    <th className="angka">Jumlah Tiang</th><th className="angka">Panjang kmS</th><th className="angka">Temuan</th><th className="rp-kolom-mata">Detail</th>
                  </tr></thead>
                  <tbody>
                    {barisJaringan.map((b, i) => (
                      <tr key={b.realisasiId || `${b.kode}-${i}`}>
                        <td className="angka">{i + 1}</td>
                        <td className="rp-kode">{b.kode}</td>
                        <td><span className="rp-tim rp-tim--jaringan">{b.tim}</span></td>
                        <td>{b.tanggal ? tglPanjang(String(b.tanggal).slice(0, 10)) : '—'}</td>
                        <td>{b.penyulang}</td>
                        <td>{b.section}</td>
                        <td>{b.segmen || '—'}</td>
                        <td className="angka">{b.tiang}</td>
                        <td className="angka">{km(b.panjangKmS)}</td>
                        <td className="angka">{b.temuan}</td>
                        <td className="rp-kolom-mata">
                          <button type="button" className="rp-mata" title="Rincian tiang & foto" aria-label={`Rincian tiang ${b.kode}`} onClick={() => bukaTiangJaringan(b)}><IkonMata /></button>
                        </td>
                      </tr>
                    ))}
                    {!barisJaringan.length && <tr><td colSpan={11} className="rp-kosong-kecil">Belum ada pekerjaan Inspeksi Jaringan pada rentang ini.</td></tr>}
                  </tbody>
                  <tfoot><tr>
                    <td colSpan={7}>{barisJaringan.length} pekerjaan · {insp.jaringan.tim.length} tim</td>
                    <td className="angka">{jumlahDari(barisJaringan, 'tiang')}</td>
                    <td className="angka">{km(jumlahDari(barisJaringan, 'panjangKmS'))}</td>
                    <td className="angka">{jumlahDari(barisJaringan, 'temuan')}</td>
                    <td />
                  </tr></tfoot>
                </table>
              </div>
              <p className="rp-catatan">Satu tabel untuk semua pekerjaan Inspeksi Jaringan pada rentang tanggal. Status <b>Standar</b> berarti koordinat tiang tidak wajar
                (&gt; 250 m/tiang), server memakai patokan 0,05 km/tiang.</p>
              <p className="rp-sumber-foto"><b>Foto Tiang &amp; Foto Konstruksi</b> dibaca dari data tiang (db_Tiang). Kiriman tim inspeksi menggantikan foto lama; berkas lama tetap tersimpan dan waktu penggantian dicatat (tanggal, jam, nama tim).</p>
            </div>
          )}

          {sub === 'rekap' && (
            <div>
              <div className="rp-stat">
                <Kartu label="Total temuan" ikon="grafik" nilai={ringkasRekap.total} ket={`temuan Inspeksi ${objek}`} bar={ringkasRekap.total ? 100 : 0} />
                <Kartu gaya="kartu--merah" label="Belum diteruskan" ikon="jam" nilai={ringkasRekap.belum} ket="menunggu penerusan ke WO" bar={persen(ringkasRekap.belum, ringkasRekap.total)} />
                <Kartu gaya="kartu--emas" label="WO berjalan" ikon="wo" nilai={berjalan} ket={`${ringkasRekap.terkirim} terkirim · ${ringkasRekap.dikerjakan} dikerjakan`} bar={persen(berjalan, ringkasRekap.total)} />
                <Kartu gaya="kartu--teal" label="Selesai" ikon="selesai" nilai={ringkasRekap.selesai} ket="sudah ditindaklanjuti" bar={persen(ringkasRekap.selesai, ringkasRekap.total)} />
              </div>

              <div className="rp-saring2">
                <label className="rp-medan"><span className="k-label">Jenis temuan</span>
                  <select className="k-input" value={jenis} onChange={(e) => setJenis(e.target.value)}>
                    <option value="">Semua jenis temuan</option>
                    {(rekap ? rekap.jenisTersedia : []).map((j) => <option key={j} value={j}>{j}</option>)}
                  </select>
                </label>
                <label className="rp-medan"><span className="k-label">Status</span>
                  <select className="k-input" value={status} onChange={(e) => setStatus(e.target.value)}>
                    {STATUS_WO.map(([v, n]) => <option key={n} value={v}>{n === 'Semua status' ? 'Semua status' : n}</option>)}
                  </select>
                </label>
                <button type="button" className="k-tombol k-tombol--teks" onClick={() => { setJenis(''); setStatus(''); }}>Reset</button>
                <span className="rp-spasi" />
              </div>

              <div className="rp-catatan-inline">
                <button type="button" className="k-tombol k-tombol--garis" onClick={cekFk} disabled={!!fk && fk.memuat}>
                  {fk && fk.memuat ? 'Memeriksa…' : 'Lengkapi kolom kosong temuan'}
                </button>
                {fk && !fk.memuat ? <span> {fk.jumlah} temuan berkolom kosong · {fk.akanDiubah} bisa diisi</span> : null}
                {fk && !fk.memuat && fk.akanDiubah > 0 ? (
                  <button type="button" className="k-tombol k-tombol--utama" onClick={terapkanFk} disabled={fk.menerapkan}>
                    {fk.menerapkan ? 'Mengisi…' : 'Isi sekarang'}
                  </button>
                ) : null}
              </div>

              <div className="rp-tabel-bungkus">
                <table className="rp-tabel">
                  <caption>Rekap temuan Inspeksi {objek} — <span className="rp-cap-rentang">{rentangLabel}</span> · hanya tim Inspeksi {objek}</caption>
                  <thead><tr><th className="angka">No</th><th>Tanggal</th><th>Kode Temuan</th><th>Penyulang</th><th>Section</th><th>Jenis Temuan</th><th>Deskripsi</th><th>Status</th><th>Detail</th></tr></thead>
                  <tbody>
                    {(rekap ? rekap.baris : []).map((b, i) => (
                      <tr key={b.temuanId}>
                        <td className="angka">{i + 1}</td><td className="rp-kode">{tglPanjang(b.tanggal)}</td><td className="rp-tebal">{b.kodeTemuan}</td><td>{b.penyulang}</td>
                        <td>{b.section}</td><td>{b.jenisTemuan}</td><td>{b.deskripsi}</td><td>{pil2(PIL_WO[b.statusWo] || PIL_WO[''])}</td>
                        <td><button type="button" className="rp-mata" title="Detail temuan" aria-label={`Rincian ${b.kodeTemuan}`} onClick={() => bukaDetail(b)}><IkonMata /></button></td>
                      </tr>
                    ))}
                    {rekap && !rekap.baris.length && <tr><td colSpan={9} className="rp-kosong-kecil">Tidak ada temuan pada rentang dan saringan ini.</td></tr>}
                  </tbody>
                  <tfoot><tr><td colSpan={8}>{rekap ? rekap.baris.length : 0} temuan</td><td>{ringkasRekap.belum} belum · {berjalan + ringkasRekap.selesai} berjalan/selesai</td></tr></tfoot>
                </table>
              </div>
              <p className="rp-catatan">Hanya temuan dari tim Inspeksi {objek} yang tampil; temuan Inspeksi {objek === 'Gardu' ? 'Jaringan' : 'Gardu'} ada di pilihan “Inspeksi {objek === 'Gardu' ? 'Jaringan' : 'Gardu'}”.</p>
            </div>
          )}
        </section>
      )}

      {semuaKosong ? <Kosong judul={`Belum ada laporan pada ${rentangLabel}`} isi="Tidak ada realisasi ROW, Hartek, Inspeksi Gardu, maupun Inspeksi Jaringan yang masuk pada rentang ini. Lebarkan tanggal, atau pastikan tim sudah mengisi km akhir di laporan utama." /> : null}

      {detail && (
        <div className="rp-modal" role="dialog" aria-label="Detail temuan">
          <div className="rp-modal-latar" onClick={() => setDetail(null)} />
          <div className="rp-modal-kotak">
            <div className="rp-modal-kepala">
              <div>
                <h2>{detail.baris.kodeTemuan}</h2>
                <p>{tglPanjang(detail.baris.tanggal)} · {detail.baris.penyulang} · {detail.baris.section}</p>
              </div>
              <button type="button" className="rp-modal-unduh" onClick={unduhFotoDetail} disabled={!!sibukFoto}>
                {sibukFoto ? 'Menyiapkan…' : <>Unduh foto <span>({jumlahFotoDetail} foto)</span></>}
              </button>
              <button type="button" className="rp-modal-tutup" onClick={() => setDetail(null)}>×</button>
            </div>
            <div className="rp-modal-isi">
              {memuatDetail ? <div className="rp-catatan">Memuat detail…</div> : null}
              {detail.galat ? <div className="rp-catatan rp-catatan--galat">{detail.galat}</div> : null}
              {detail.isi && (
                <>
                  <div className="rp-bagian">
                    <h3>Hasil inspeksi</h3>
                    <dl className="rp-kisi2">
                      <div><dt>Objek inspeksi</dt><dd>{detail.isi.temuan.objek}{detail.isi.temuan.nomorTiang ? ` · ${detail.isi.temuan.nomorTiang}` : ''}{detail.isi.temuan.noGardu ? ` · Gardu ${detail.isi.temuan.noGardu}` : ''}</dd></div>
                      <div><dt>Jenis temuan</dt><dd>{detail.isi.temuan.jenisTemuan}</dd></div>
                      <div><dt>Deskripsi</dt><dd>{detail.isi.temuan.deskripsi}</dd></div>
                      <div><dt>Status</dt><dd>{detail.isi.temuan.statusLabel}</dd></div>
                      <div><dt>Tim inspeksi</dt><dd>{detail.isi.temuan.timInspeksi || '—'}</dd></div>
                      <div><dt>Petugas</dt><dd>{detail.isi.temuan.petugas || '—'}</dd></div>
                    </dl>
                  </div>
                  <div className="rp-bagian">
                    <h3>Penerusan WO</h3>
                    <dl className="rp-kisi2">
                      <div><dt>Diteruskan oleh</dt><dd>{detail.isi.wo.diteruskanOleh || '—'}</dd></div>
                      <div><dt>Waktu diteruskan</dt><dd>{tanggalWaktu(detail.isi.wo.waktuDiteruskan)}</dd></div>
                      <div><dt>Tim tindak lanjut</dt><dd>{detail.isi.wo.timTindakLanjut || '—'}{detail.isi.wo.jenisTim ? ` (${detail.isi.wo.jenisTim})` : ''}</dd></div>
                      <div><dt>Dimulai</dt><dd>{detail.isi.wo.dimulaiOleh || '—'} {jam(detail.isi.wo.waktuMulai)}</dd></div>
                      <div><dt>Diselesaikan</dt><dd>{detail.isi.wo.diselesaikanOleh || '—'} {jam(detail.isi.wo.waktuSelesai)}</dd></div>
                      <div><dt>Pekerjaan</dt><dd>{detail.isi.wo.pekerjaan.length ? detail.isi.wo.pekerjaan.map((p) => `${p.pekerjaan} ${p.jumlah} ${p.satuan}`).join(' · ') : '—'}</dd></div>
                    </dl>
                  </div>
                  <div className="rp-bagian">
                    <h3>Foto eksekusi</h3>
                    <div className="rp-foto-baris">
                      {[['TEMUAN', 'Foto temuan'], ['TEMUAN2', 'Foto tambahan'], ['SEBELUM', 'Sebelum'], ['PEKERJAAN', 'Pekerjaan'], ['SESUDAH', 'Sesudah']].map(([slot, label]) => (
                        <figure className="rp-foto" key={slot}>
                          {fotoDetail[slot] ? <img className="kotak" src={fotoDetail[slot]} alt={label} /> : <div className="kotak">tidak ada</div>}
                          <figcaption>{label}</figcaption>
                        </figure>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {tJar && (
        <div className="rp-modal">
          <div className="rp-modal-latar" onClick={() => setTJar(null)} />
          <div className="rp-modal-kotak" role="dialog" aria-modal="true" aria-labelledby="tjar-judul">
            <div className="rp-modal-kepala">
              <div>
                <h2 id="tjar-judul">Rincian tiang {tJar.baris.kode}</h2>
                <p>{tJar.baris.tim} · {tJar.baris.penyulang}{tJar.baris.section ? ` · ${tJar.baris.section}` : ''}{tJar.baris.segmen ? ` · ${tJar.baris.segmen}` : ''}</p>
              </div>
              <button type="button" className="rp-modal-unduh" onClick={unduhSemuaFotoTiang} disabled={sibukFoto === 'semua' || tJar.memuat}>
                {sibukFoto === 'semua' ? 'Mengunduh…' : `Unduh semua foto (${tJar.tiang.reduce((n, t) => n + (t.foto ? [t.foto.TIANG, t.foto.KEPALA].filter(Boolean).length : 0), 0)})`}
              </button>
              <button type="button" className="rp-modal-tutup" aria-label="Tutup rincian tiang" onClick={() => setTJar(null)}>✕</button>
            </div>
            <div className="rp-modal-isi">
              <section className="rp-bagian">
                <h3>Pekerjaan</h3>
                <dl className="rp-kisi2">
                  <div><dt>Kode pekerjaan</dt><dd>{tJar.baris.kode}</dd></div>
                  <div><dt>Tim</dt><dd>{tJar.baris.tim}</dd></div>
                  <div><dt>Tanggal</dt><dd>{tJar.baris.tanggal ? tglPanjang(String(tJar.baris.tanggal).slice(0, 10)) : '—'}</dd></div>
                  <div><dt>Penyulang · Section · Segmen</dt><dd>{[tJar.baris.penyulang, tJar.baris.section, tJar.baris.segmen].filter(Boolean).join(' · ') || '—'}</dd></div>
                  <div><dt>Jumlah tiang</dt><dd>{tJar.baris.tiang} tiang</dd></div>
                  <div><dt>Panjang kmS</dt><dd>{km(tJar.baris.panjangKmS)} kmS</dd></div>
                </dl>
              </section>
              <section className="rp-bagian">
                <h3>Tiang diinspeksi</h3>
                {tJar.memuat ? <div className="rp-catatan">Memuat rincian tiang…</div> : null}
                {tJar.galat ? <div className="rp-catatan rp-catatan--galat">Gagal memuat: {tJar.galat}</div> : null}
                {!tJar.memuat && !tJar.galat && !tJar.tiang.length ? <div className="rp-catatan">Belum ada tiang yang tercatat pada pekerjaan ini.</div> : null}
                <div className="rp-tiang-daftar">
                  {tJar.tiang.map((t) => (
                    <div className="rp-tiang" key={t.tiangId || t.nomor}>
                      <div className="rp-tiang-kepala">
                        <b>{t.nomor || t.tiangId || '—'}</b>
                        <span className="rp-tiang-meta">
                          {[t.jam, t.lat !== null && t.lat !== undefined ? `${Number(t.lat).toFixed(5).replace('.', ',')}, ${Number(t.lng).toFixed(5).replace('.', ',')}` : '', t.segmen].filter(Boolean).join(' · ') || '—'}
                        </span>
                        <span className={`rp-pil2 ${t.adaTemuan ? 'warn' : 'on'}`}>{t.adaTemuan ? 'Ada temuan' : (t.hasil || 'Baik')}</span>
                      </div>
                      <div className="rp-tiang-foto">
                        {['TIANG', 'KEPALA'].map((slot) => {
                          const ada = t.foto && t.foto[slot];
                          const pada = t.fotoPada && t.fotoPada[slot];
                          const oleh = t.fotoOleh && t.fotoOleh[slot];
                          return (
                            <figure className="rp-foto-unduh" key={slot}>
                              <div className="kotak">{ada ? (slot === 'TIANG' ? 'Foto Tiang' : 'Foto Konstruksi') : 'tidak ada'}</div>
                              <figcaption className="ket">
                                <span>{slot === 'TIANG' ? 'Foto Tiang' : 'Foto Konstruksi'}</span>
                                <button type="button" disabled={!ada || sibukFoto === `${t.tiangId}|${slot}` || !t.tiangId}
                                  onClick={() => unduhFotoTiang(t, slot)}>
                                  {sibukFoto === `${t.tiangId}|${slot}` ? '…' : 'Unduh'}
                                </button>
                              </figcaption>
                              <p className="rp-tiang-catatan">{pada ? <>Foto diganti <b>{tanggalWaktu(pada)}</b>{oleh ? ` oleh ${oleh}` : ''} — foto sebelumnya tetap tersimpan di arsip.</> : 'Foto asli, belum diganti tim inspeksi.'}</p>
                            </figure>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        </div>
      )}

      {toast ? <div className="rp-toast">{toast}</div> : null}
      <p className="rp-endnote">Halaman ini hanya membaca. Perbaikan angka dilakukan lewat Koreksi Data (Feeder 03) agar tercatat siapa mengubah dan alasannya.</p>
    </div>
  );
}
