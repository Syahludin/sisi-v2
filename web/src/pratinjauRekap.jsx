// Pratinjau lokal (bukan bagian aplikasi): header atas memakai komponen asli MenuAtas + kelas db-bar,
// isi memakai kelas halaman asli (hlm / hlm-header / k-tombol), supaya mockup = tampilan sungguhan.
import { createRoot } from 'react-dom/client';

import './styles/font.css';
import './styles/tokens.css';
import './styles/umum.css';
import './styles/komponen.css';
import './pages/dashboard.css';
import './pages/rekapPetugas.css';
import './components/menuAtas.css';

import Ikon from './components/Ikon.jsx';
import MenuAtas from './components/MenuAtas.jsx';
import { aset } from './rute.js';

const FEEDER = [
  { grup: 'Monitoring', no: '01', menu: [
    { kode: 'OPS_REKAP_GANGGUAN', nama: 'History Gangguan', desc: 'Gangguan penyulang', halaman: 'histori-gangguan' },
    { kode: 'OPS_DATA_ASET', nama: 'Data Aset', desc: 'Panjang jaringan per penyulang', halaman: 'data-aset' },
  ] },
  { grup: 'Laporan', no: '02', menu: [
    { kode: 'OPS_LAP_UP3', nama: 'Laporan UP3', desc: 'Laporan harian keandalan', halaman: 'laporan-up3' },
    { kode: 'OPS_REKAP_PETUGAS', nama: 'Rekap Laporan Petugas', desc: 'Rekapitulasi realisasi per tim', halaman: 'rekap-petugas' },
  ] },
  { grup: 'Temuan & Penerusan', no: '03', menu: [
    { kode: 'OPS_PETA_TEMUAN', nama: 'Peta Temuan', desc: 'Peta sebaran temuan', halaman: 'temuan-inspeksi' },
  ] },
  { grup: 'Jaringan & Gardu', no: '05', menu: [
    { kode: 'OPS_VERIFIKASI_TIANG', nama: 'Verifikasi Tiang', desc: 'Progres verifikasi tiang', halaman: 'verifikasi-tiang' },
  ] },
];
const REL = ['OPS_LAP_UP3', 'OPS_PETA_TEMUAN', 'OPS_REKAP_PETUGAS'];

function Kepala() {
  return (
    <header className="db-bar">
      <span className="db-bus" aria-hidden="true" />
      <div className="db-sumber">
        <span className="db-logo"><img src={aset('img/logo-sisi.png')} alt="" /></span>
        <button type="button" className="db-judul">SiSi</button>
      </div>
      <MenuAtas feeder={FEEDER} rel={REL} aktif="rekap-petugas" tutup={[]}
        onPilih={() => {}} onLepas={() => {}} onTutup={() => {}} onTutupSemua={() => {}}>
        <button type="button" className="db-tema" aria-label="Ganti tema" title="Tema gelap"><Ikon nama="bulan" ukuran={16} /></button>
        <div className="db-akun">
          <span className="db-avatar" aria-hidden="true">A</span>
          <span className="db-nama"><b>Admin ULP</b><small>admin · ADMIN</small></span>
          <button type="button" className="db-keluar db-akun-tombol" aria-label="Pengaturan dan keluar" title="Pengaturan"><Ikon nama="gear" ukuran={17} /></button>
        </div>
      </MenuAtas>
    </header>
  );
}

const PIL = 'rp-pil';
const TABS = ['ROW', 'HARTEK', 'INSPEKSI'];

function Tab({ aktif, sub }) {
  return (
    <div className="rp-tab">
      <div className="rp-pil" role="tablist" aria-label="Kelompok tim">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={t === aktif} className={t === aktif ? 'rp-tab-aktif' : ''}>{t}</button>
        ))}
      </div>
      {aktif === 'INSPEKSI' && (
        <div className="rp-sub" role="tablist" aria-label="Jenis inspeksi">
          <button type="button" role="tab" aria-selected={sub === 'gardu'} className={sub === 'gardu' ? 'rp-sub-aktif' : ''}>Inspeksi Gardu</button>
          <button type="button" role="tab" aria-selected={sub === 'jaringan'} className={sub === 'jaringan' ? 'rp-sub-aktif' : ''}>Inspeksi Jaringan</button>
        </div>
      )}
    </div>
  );
}

function Saring() {
  return (
    <form className="rp-saring" onSubmit={(e) => e.preventDefault()}>
      <label className="rp-medan"><span className="k-label">Dari</span><input type="date" className="k-input" defaultValue="2026-12-09" /></label>
      <label className="rp-medan"><span className="k-label">Sampai</span><input type="date" className="k-input" defaultValue="2026-12-09" /></label>
      <label className="rp-medan"><span className="k-label">Penyulang</span>
        <select className="k-input" defaultValue=""><option value="">Semua penyulang</option><option>TOBOALI 1</option><option>PAYUNG</option></select>
      </label>
      <button type="submit" className="k-tombol k-tombol--utama"><Ikon nama="cari" ukuran={16} />Cari</button>
      <span className="rp-spasi" />
      <button type="button" className="k-tombol k-tombol--garis">Ekspor CSV</button>
      <button type="button" className="k-tombol k-tombol--garis">Salin teks WhatsApp</button>
    </form>
  );
}

function Kotak({ judul, nilai, ket }) {
  return <div className="rp-kotak"><small>{judul}</small><b>{nilai}</b><span>{ket}</span></div>;
}

function TabelTimRow() {
  return (
    <div className="rp-tabel-bungkus">
      <table className="rp-tabel">
        <caption>Rekap 4 tim ROW — hari ini (klik baris tim untuk melihat rincian pekerjaannya)</caption>
        <thead><tr><th>Tim</th><th className="angka">Pekerjaan</th><th className="angka">Titik</th><th className="angka">Panjang</th><th className="angka">Temuan</th><th>Status kirim</th><th>Terakhir kirim</th></tr></thead>
        <tbody>
          <tr className="rp-baris-aktif"><td>ROW 01</td><td className="angka">2</td><td className="angka">19</td><td className="angka">6,0 km</td><td className="angka">5</td><td><span className="rp-pil2 on">Lengkap</span></td><td>15:42</td></tr>
          <tr><td>ROW 02</td><td className="angka">2</td><td className="angka">14</td><td className="angka">6,9 km</td><td className="angka">2</td><td><span className="rp-pil2 on">Lengkap</span></td><td>14:58</td></tr>
          <tr><td>ROW 03</td><td className="angka">1</td><td className="angka">5</td><td className="angka">4,1 km</td><td className="angka">3</td><td><span className="rp-pil2 warn">Menunggu km akhir</span></td><td>13:20</td></tr>
          <tr><td>ROW 04</td><td className="angka">1</td><td className="angka">3</td><td className="angka">1,4 km</td><td className="angka">0</td><td><span className="rp-pil2 off">Belum kirim</span></td><td>—</td></tr>
        </tbody>
        <tfoot><tr><td>4 tim</td><td className="angka">6</td><td className="angka">41</td><td className="angka">18,4 km</td><td className="angka">10</td><td>3 lengkap · 1 kurang</td><td>—</td></tr></tfoot>
      </table>
    </div>
  );
}

function RincianRow() {
  return (
    <div className="rp-tabel-bungkus">
      <table className="rp-tabel">
        <caption>Rincian pekerjaan ROW 01 — 2 pekerjaan · 19 titik · 6,0 km</caption>
        <thead><tr><th>Jam</th><th>Penyulang · Section</th><th>Kode ROW</th><th>Jenis pekerjaan</th><th className="angka">Diameter</th><th className="angka">Jumlah</th><th className="angka">Panjang</th><th>Petugas</th></tr></thead>
        <tbody>
          <tr><td>09:10–11:05</td><td>TOBOALI 1 · TJR</td><td>ROW-TJR.012</td><td>Tebang Sedang</td><td className="angka">38 cm</td><td className="angka">7 titik</td><td className="angka">3,2 km</td><td>Rahmat, Yudi</td></tr>
          <tr><td>09:20–10:40</td><td>TOBOALI 1 · KRA</td><td>ROW-KRA.007</td><td>Rabas / Pangkas</td><td className="angka">—</td><td className="angka">12 titik</td><td className="angka">2,8 km</td><td>Rahmat, Yudi</td></tr>
        </tbody>
      </table>
    </div>
  );
}

function TabelHartek() {
  return (
    <div className="rp-tabel-bungkus">
      <table className="rp-tabel">
        <caption>Tim Hartek 01 — 1 laporan · 1 PG · 4 pekerjaan · 3 temuan</caption>
        <thead><tr><th>PG</th><th>Lokasi</th><th>Pekerjaan</th><th className="angka">Jumlah</th><th>Satuan</th><th>Material</th><th className="angka">Temuan</th><th>Petugas</th></tr></thead>
        <tbody>
          <tr><td>Gd. TOBOALI 012</td><td>TOBOALI 1 · TJR</td><td>Ganti FCO</td><td className="angka">3</td><td>buah</td><td>FCO 200 A ×3</td><td className="angka">1</td><td>Iwan, Sahrul</td></tr>
          <tr><td>Gd. TOBOALI 012</td><td>TOBOALI 1 · TJR</td><td>Kencangkan jumper</td><td className="angka">6</td><td>titik</td><td>—</td><td className="angka">1</td><td>Iwan, Sahrul</td></tr>
          <tr><td>Gd. TOBOALI 012</td><td>TOBOALI 1 · TJR</td><td>Bersihkan isolator</td><td className="angka">6</td><td>buah</td><td>—</td><td className="angka">0</td><td>Iwan, Sahrul</td></tr>
          <tr><td>Gd. TOBOALI 012</td><td>TOBOALI 1 · TJR</td><td>Pasang grounding</td><td className="angka">1</td><td>set</td><td>Kabel BC 50 ×4 m</td><td className="angka">1</td><td>Iwan, Sahrul</td></tr>
        </tbody>
        <tfoot><tr><td colspan="3">4 pekerjaan</td><td className="angka">16</td><td>—</td><td>2 jenis material</td><td className="angka">3</td><td>2 petugas</td></tr></tfoot>
      </table>
    </div>
  );
}

function TabelGardu() {
  return (
    <div className="rp-tabel-bungkus">
      <table className="rp-tabel">
        <caption>Tim Inspeksi Gardu 01 — 1 laporan · 4 gardu · 6 temuan</caption>
        <thead><tr><th>Gardu</th><th>Penyulang · Section</th><th>Jenis inspeksi</th><th className="angka">Pengukuran</th><th>Kondisi</th><th className="angka">Temuan</th><th>Petugas</th></tr></thead>
        <tbody>
          <tr><td>KRA 004</td><td>TOBOALI 1 · KRA</td><td>Inspeksi Gardu (Tier 1)</td><td className="angka">LWBP 132 A · WBP 118 A</td><td><span className="rp-pil2 on">Baik</span></td><td className="angka">2</td><td>Hendra, Joko</td></tr>
          <tr><td>TJR 012</td><td>TOBOALI 1 · TJR</td><td>Inspeksi Gardu (Tier 1)</td><td className="angka">LWBP 96 A · WBP 88 A</td><td><span className="rp-pil2 warn">Perlu tindak lanjut</span></td><td className="angka">3</td><td>Hendra, Joko</td></tr>
          <tr><td>TJR 018</td><td>TOBOALI 1 · TJR</td><td>Inspeksi Gardu (Tier 2)</td><td className="angka">—</td><td><span className="rp-pil2 on">Baik</span></td><td className="angka">1</td><td>Hendra, Joko</td></tr>
          <tr><td>PLS 003</td><td>PAYUNG · PLS</td><td>Inspeksi Gardu (Tier 1)</td><td className="angka">LWBP 74 A · WBP 70 A</td><td><span className="rp-pil2 on">Baik</span></td><td className="angka">0</td><td>Wawan</td></tr>
        </tbody>
        <tfoot><tr><td colspan="3">4 gardu</td><td className="angka">3 dengan pengukuran</td><td>1 perlu tindak lanjut</td><td className="angka">6</td><td>3 petugas</td></tr></tfoot>
      </table>
    </div>
  );
}

function TabelJaringan() {
  return (
    <div className="rp-tabel-bungkus">
      <table className="rp-tabel">
        <caption>Tim Inspeksi Jaringan 01 — 2 realisasi · 146 tiang · 8,91 kmS · 11 temuan</caption>
        <thead><tr><th>Kode</th><th>Tier</th><th>Penyulang · Section</th><th className="angka">Tiang</th><th className="angka">Km awal → akhir</th><th className="angka">Panjang kmS</th><th className="angka">Temuan</th><th>Status panjang</th></tr></thead>
        <tbody>
          <tr><td>IJR-16130261209001-PNY.001</td><td>Tier 1</td><td>TOBOALI 1 · TJR</td><td className="angka">60</td><td className="angka">12 → 47</td><td className="angka">2,98</td><td className="angka">7</td><td><span className="rp-pil2 on">Selesai</span></td></tr>
          <tr><td>IJR-16130261209001-PNY.002</td><td>Tier 2</td><td>TOBOALI 1 · KRA</td><td className="angka">86</td><td className="angka">47 → 88</td><td className="angka">5,93</td><td className="angka">4</td><td><span className="rp-pil2 on">Selesai</span></td></tr>
        </tbody>
        <tfoot><tr><td colspan="3">2 realisasi</td><td className="angka">146</td><td className="angka">—</td><td className="angka">8,91</td><td className="angka">11</td><td>semua selesai</td></tr></tfoot>
      </table>
    </div>
  );
}

function Layar({ label, judul, ket, isi, aktif, sub }) {
  return (
    <section className="rp-bingkai">
      <p className="rp-label"><b>{label}</b> {judul}</p>
      <div className="rp-layar"><Kepala />
        <main className="db-isi"><div className="hlm rp">
          <header className="hlm-header">
            <div className="hlm-judul">
              <h1>Rekap Laporan Petugas</h1>
              <p>{ket}</p>
            </div>
          </header>
          <Tab aktif={aktif} sub={sub} />
          <Saring />
          {isi}
        </div></main>
      </div>
    </section>
  );
}

function App() {
  return (
    <>
      <Layar label="BINGKAI 1" judul="tab ROW — rekap 4 tim ROW 01–04 + rincian tim terpilih"
        ket="Realisasi tim ROW hari ini per tim, lalu rincian pekerjaan tim yang diklik."
        aktif="ROW" isi={<>
          <div className="rp-kpi">
            <Kotak judul="Tim melapor" nilai="3 / 4" ket="ROW 04 belum kirim" />
            <Kotak judul="Pekerjaan" nilai="6" ket="41 titik tebangan" />
            <Kotak judul="Panjang ROW" nilai="18,4 km" ket="dari odometer / rute" />
            <Kotak judul="Temuan" nilai="10" ket="3 sudah diteruskan" />
          </div>
          <TabelTimRow />
          <RincianRow />
          <p className="rp-catatan">Klik satu baris tim untuk menampilkan rinciannya di bawah tabel. Rincian hanya membaca laporan yang sudah masuk.</p>
        </>} />

      <Layar label="BINGKAI 2" judul="tab HARTEK — satu tim, rincian pekerjaan per PG"
        ket="Realisasi tim Hartek: pekerjaan per PG, jumlah, satuan, dan material yang dipakai."
        aktif="HARTEK" isi={<>
          <div className="rp-kpi">
            <Kotak judul="Tim melapor" nilai="1 / 1" ket="laporan ditutup 14:58" />
            <Kotak judul="PG" nilai="1" ket="Gd. TOBOALI 012" />
            <Kotak judul="Pekerjaan" nilai="4" ket="16 satuan kerja" />
            <Kotak judul="Temuan" nilai="3" ket="1 sudah diteruskan" />
          </div>
          <TabelHartek />
        </>} />

      <Layar label="BINGKAI 3" judul="tab INSPEKSI → sub-tab Inspeksi Gardu"
        ket="Realisasi inspeksi gardu: gardu yang diinspeksi, pengukuran, kondisi, dan temuan."
        aktif="INSPEKSI" sub="gardu" isi={<>
          <div className="rp-kpi">
            <Kotak judul="Tim melapor" nilai="1 / 1" ket="Inspeksi Gardu 01" />
            <Kotak judul="Gardu" nilai="4" ket="3 dengan pengukuran" />
            <Kotak judul="Temuan" nilai="6" ket="2 perlu tindak lanjut" />
            <Kotak judul="Pengukuran" nilai="3 gardu" ket="LWBP / WBP terisi" />
          </div>
          <TabelGardu />
        </>} />

      <Layar label="BINGKAI 4" judul="tab INSPEKSI → sub-tab Inspeksi Jaringan"
        ket="Realisasi inspeksi jaringan: tiang, km awal–akhir, panjang kmS dari server, dan temuan."
        aktif="INSPEKSI" sub="jaringan" isi={<>
          <div className="rp-kpi">
            <Kotak judul="Tim melapor" nilai="1 / 1" ket="Inspeksi Jaringan 01" />
            <Kotak judul="Realisasi" nilai="2" ket="Tier 1 + Tier 2" />
            <Kotak judul="Panjang kmS" nilai="8,91" ket="146 tiang" />
            <Kotak judul="Temuan" nilai="11" ket="4 sudah diteruskan" />
          </div>
          <TabelJaringan />
          <p className="rp-catatan">Panjang kmS dihitung server saat laporan Tier ditutup (MST jarak tiang), bukan odometer. Status <b>Standar</b> berarti koordinat tiang tidak wajar sehingga dipakai 0,05 km/tiang.</p>
        </>} />
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
