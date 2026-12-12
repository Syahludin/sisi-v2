import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import DetailTiang from './pages/verifikasiTiang/DetailTiang.jsx';
import TabPetaAset from './pages/dataAset/TabPetaAset.jsx';
import LihatFotoTiang from './pages/verifikasiTiang/LihatFotoTiang.jsx';
import Pengaturan from './pages/Pengaturan.jsx';
import './styles/tokens.css';
import './pages/verifikasiTiang.css';

const mode = new URLSearchParams(location.search).get('mode') || 'tiang';

const JPG = '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwcJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPDs0NDT/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
const apiTiang = async (aksi) => ({ ok: true, data: aksi === 'getFotoTiang' ? { data: JPG } : aksi === 'getTiangJalur' ? { tiang: [
  { tiangId: 'tLain1', nomorTiang: 'B0069', statusVerifikasi: 'TERVERIFIKASI', lat: -2.9829, lng: 106.4531, latAset: -2.99, lngAset: 106.46 },
  { tiangId: 'tLain2', nomorTiang: 'B0072', statusVerifikasi: 'BELUM', lat: null, lng: null, latAset: -2.9811, lngAset: 106.4552 },
] } : {} });
const pilihan = { konstruksi: [], jaringan: [], segmen: [], switching: [], peralatan: [] };

// 9 Des 2026: master data (Pengaturan). Data palsu untuk memeriksa tabel & form tanpa login.
const masterBaris = {
  ukuran: [
    { kunci: 'U0001', nama: '9 Meter 100 daN', keterangan: '', urutan: 1, aktif: true },
    { kunci: 'U0005', nama: '12 Meter 200 daN', keterangan: '', urutan: 5, aktif: true },
    { kunci: 'U0006', nama: '12 Meter 350 daN', keterangan: '', urutan: 6, aktif: true },
    { kunci: 'U0007', nama: '13 Meter 350 daN', keterangan: 'tidak dipakai', urutan: 7, aktif: false },
  ],
};
const pilihanDb = {
  pekerjaan: [
    { kunci: 'r1', modul: 'ROW', nama: 'Rabas', satuan: 'Btg', diameterMin: 0, diameterMax: 25, bobot: '', jenisPekerjaan: '', kolomGaspol: '', urutan: 1, aktif: true },
    { kunci: 'r2', modul: 'ROW', nama: 'Tebang Sedang', satuan: 'Btg', diameterMin: 25, diameterMax: 50, bobot: '', jenisPekerjaan: '', kolomGaspol: '', urutan: 2, aktif: true },
    { kunci: 'h1', modul: 'HARTEK', nama: 'Ganti Isolator', satuan: 'Bh', diameterMin: '', diameterMax: '', bobot: '', jenisPekerjaan: 'Rutin', kolomGaspol: 'Isolator', urutan: 1, aktif: true },
    { kunci: 'y1', modul: 'YANDAL', nama: 'Perbaikan Kabel Putus', satuan: '', diameterMin: '', diameterMax: '', bobot: 3, jenisPekerjaan: '', kolomGaspol: '', urutan: 1, aktif: true },
    { kunci: 'y2', modul: 'YANDAL', nama: 'Lain - Lain', satuan: '', diameterMin: '', diameterMax: '', bobot: '', jenisPekerjaan: '', kolomGaspol: '', urutan: 9, aktif: false },
  ],
  temuan: [
    { kunci: 'jt-1', nama: 'Isolator pecah', objek: ['Jaringan'], tier: ['Tier 1', 'Tier 2'], satuan: 'Bh', urutan: 1, aktif: true, uiwKode: 'A1', uiwKategori: 'Komponen', uiwTemuan: '' },
    { kunci: 'jt-2', nama: 'Pintu gardu rusak', objek: ['Gardu'], tier: [], satuan: '', urutan: 2, aktif: true, uiwKode: '', uiwKategori: '', uiwTemuan: '' },
  ],
};
const apiMaster = async (aksi, data) => {
  if (aksi === 'getMasterTiang') {
    const daftar = [
      { master: 'ukuran', label: 'Ukuran tiang', jumlah: 4, bolehUbah: true },
      { master: 'konstruksi', label: 'Konstruksi', jumlah: 5, bolehUbah: true },
      { master: 'jaringan', label: 'Section / penyulang', jumlah: 17, bolehUbah: true },
      { master: 'peralatan', label: 'Peralatan jaringan', jumlah: 23, bolehUbah: true },
    ];
    if (!data || !data.master) return { ok: true, data: { daftar, master: '', baris: [] } };
    return { ok: true, data: { daftar, master: data.master, baris: masterBaris[data.master] || [], bolehUbah: true, kolomEkstra: ['keterangan'], waktu: '2026-12-09T10:00:00Z' } };
  }
  if (aksi === 'simpanMasterTiang') return { ok: true, data: { kunci: 'U0008', waktu: '2026-12-09T10:00:00Z' } };
  if (aksi === 'aktifMasterTiang') return { ok: true, data: { waktu: '2026-12-09T10:00:00Z' } };
  if (aksi === 'aturUrutanMasterTiang') return { ok: true, data: { baris: masterBaris.ukuran, waktu: '2026-12-09T10:00:00Z' } };
  // 11 Des 2026: master Jenis pekerjaan / temuan (data palsu bertahan selama halaman terbuka)
  if (aksi === 'getMasterPilihan') return { ok: true, data: { jenis: data.jenis, baris: pilihanDb[data.jenis].slice(), bolehUbah: true } };
  if (aksi === 'simpanMasterPilihan') {
    const l = pilihanDb[data.jenis];
    if (data.nama.toLowerCase() === 'galat') { const e = new Error('MASTER_NAMA_DOBEL'); e.kode = 'MASTER_NAMA_DOBEL'; throw e; }
    if (data.kunci) Object.assign(l.find((b) => b.kunci === data.kunci), { nama: data.nama, satuan: data.satuan || '' });
    else l.push({ kunci: 'N' + l.length, modul: data.modul, nama: data.nama, satuan: data.satuan || '', diameterMin: data.diameterMin ?? '', diameterMax: data.diameterMax ?? '', bobot: data.bobot ?? '', jenisPekerjaan: data.jenisPekerjaan || '', kolomGaspol: data.kolomGaspol || '', objek: String(data.objek || '').split(',').filter(Boolean), tier: String(data.tier || '').split(',').filter(Boolean), urutan: data.urut || l.length + 1, aktif: true });
    return { ok: true, data: { kunci: 'N', baris: l.slice() } };
  }
  if (aksi === 'aktifMasterPilihan') { const b = pilihanDb[data.jenis].find((x) => x.kunci === data.kunci); b.aktif = data.aktif; return { ok: true, data: { baris: pilihanDb[data.jenis].slice() } }; }
  if (aksi === 'aturUrutanMasterPilihan') return { ok: true, data: { baris: pilihanDb[data.jenis].slice() } };
  return { ok: true, data: {} };
};
const sesiAdmin = { profil: { role: 'ADMIN', nama: 'Uji Admin' }, user: 'uji' };
const t = { tiangId: 'tIni', nama: 'BIK0171', kode: 'B0071', nomorTiang: '', sirkuit: [{ sirkuitId: 's1', penyulang: 'Bikang', indukTiangId: 'tLain1' }], foto: { TIANG: true, KONSTRUKSI: true }, revision: 0, statusVerifikasi: 'BELUM', peralatan: [], lat: -2.982, lng: 106.4546, latAset: -2.9824, lngAset: 106.4541 };

const apiPeta = async (aksi) => ({ ok: true, data: aksi === 'getPetaTiang' ? {
  titik: [
    { tiangId: 'A1', nama: 'PLS0001.C0215.B0069', nomorTiang: 'PLS0001.C0215.B0069', kode: 'B0071', lat: -2.9829, lng: 106.4531, penyulang: ['Bikang'], jenisTiang: 'Besi', verifikasiTerakhir: '2026-12-09 10:15' },
    { tiangId: 'A2', nama: 'PLS0001.C0215.B0072', nomorTiang: 'PLS0001.C0215.B0072', kode: 'B0071', lat: -2.9811, lng: 106.4552, penyulang: ['Bikang'], jenisTiang: 'Besi', verifikasiTerakhir: '2026-12-09 10:40' },
    { tiangId: 'A3', nama: 'PLS0002.C0301.B0010', nomorTiang: 'PLS0002.C0301.B0010', kode: 'B0080', lat: -2.9755, lng: 106.4611, penyulang: ['Toboali'], jenisTiang: 'Beton', verifikasiTerakhir: '' },
  ],
  garis: [{ tiangId: 'A2', indukTiangId: 'A1', penyulang: 'Bikang' }],
  tanpaKoordinat: 4,
} : {} });

createRoot(document.getElementById('akar')).render(
  <StrictMode>
    {mode === 'pengaturan' ? (
      <Pengaturan sesi={sesiAdmin} api={apiMaster} />
    ) : mode === 'foto' ? (
      <div>
        <div className="peta-palsu" style={{ position: 'relative', zIndex: 700, height: 320, background: '#2f6b3f', color: '#fff' }}>PETA (z-index 700)</div>
        <LihatFotoTiang api={async () => ({ data: {} })} tiangId="T1" slot="TIANG" label="Foto tiang"
          src={'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#d9e6dc"/><text x="30" y="210" font-size="40">FOTO UJI</text></svg>')}
          onTutup={() => {}} />
      </div>
    ) : mode === 'peta'
      ? <TabPetaAset api={apiPeta} />
      : <DetailTiang t={t} api={apiTiang} aksi="UBAH" pilihan={pilihan} kode="B0071" onTutup={() => {}} onSelesai={() => {}} />}
  </StrictMode>,
);
