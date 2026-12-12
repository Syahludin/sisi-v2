import { useState } from 'react';

import Ikon from '../components/Ikon.jsx';
import SisiLoader from '../components/SisiLoader.jsx';
import { kodeGalat, pesan } from '../pesan.js';
import MasterData from './pengaturan/MasterData.jsx';
import MasterPilihan from './pengaturan/MasterPilihan.jsx';
import { BAGIAN_PENGATURAN, bagianDef } from './pengaturan/bagian.js';
import './pengaturan.css';

/**
 * Halaman Pengaturan (1 Des 2026, permintaan Master Guswan): fungsi pemeliharaan yang boleh dijalankan admin dari web,
 * dibuka dari tombol akun di bilah atas (pilihan Keluar / Pengaturan).
 * 11 Des 2026 (Ketua): dirombak jadi menu kiri berkelompok (Master data pilihan, Pemeliharaan) + dua master baru: Jenis pekerjaan dan Jenis temuan.
 * Fungsi pertama: Bersihkan cache jawaban baca (endpoint bersihkanCacheBaca = 0204_Cache_Baca.js), supaya data
 * spreadsheet yang diedit manual langsung terbaca tanpa membuka editor Apps Script. Hanya ADMIN / ADMIN_ES / SUPER,
 * dibatasi 60 detik sekali per akun. Dinonaktifkan untuk peran lain dengan penjelasan.
 * Props: { sesi, api }.
 */
export default function Pengaturan({ sesi, api }) {
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  const [hasil, setHasil] = useState(null);
  const [bagian, setBagian] = useState(BAGIAN_PENGATURAN[0].isi[0].id);
  const role = String((sesi && sesi.profil && sesi.profil.role) || '');
  const boleh = ['ADMIN', 'ADMIN_ES', 'SUPER'].indexOf(role) !== -1;
  // 9 Des 2026 (Ketua): master data hanya untuk Admin / Super (sama dengan izin tulis server, ADMIN_ES tidak termasuk)
  const bolehMaster = ['ADMIN', 'SUPER'].indexOf(role) !== -1;

  const bersihkan = async () => {
    if (sibuk || !boleh) return;
    setSibuk(true); setGalat(''); setHasil(null);
    try {
      const j = await api('bersihkanCacheBaca', {}, { batasMs: 30000, langsung: true });
      setHasil(j.data || {});
    } catch (e) { setGalat(pesan(kodeGalat(e))); }
    setSibuk(false);
  };

  const aktif = bagianDef(bagian);
  return (
    <div className="hlm">
      <header className="hlm-header">
        <div className="hlm-judul">
          <span className="hlm-label">Sistem</span>
          <h1>Pengaturan</h1>
          <p>Master data pilihan (daftar dropdown di HP dan website) serta fungsi pemeliharaan data. Perubahan di sini berlaku untuk semua pengguna.</p>
        </div>
      </header>

      <div className="pg-tata">
        <nav className="pg-menu" aria-label="Bagian pengaturan">
          {BAGIAN_PENGATURAN.map((g) => (
            <div key={g.judul}>
              <h3>{g.judul}</h3>
              {g.isi.map((b) => (
                <button key={b.id} type="button" aria-current={b.id === bagian} onClick={() => setBagian(b.id)}>
                  <span>{b.label}</span>
                  {b.baru && <small className="pg-menu-baru">Baru</small>}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <main className="pg-isi" aria-label={aktif.label}>
          {aktif.jenis === 'pilihan' && <MasterPilihan key={aktif.id} api={api} boleh={bolehMaster} jenis={aktif.id} />}
          {aktif.jenis === 'tiang' && <MasterData api={api} boleh={bolehMaster} tetap={aktif.id} />}
          {aktif.jenis === 'cache' && (
            <section className="pg-kartu" aria-label="Cache data">
              <h2>Bersihkan cache data</h2>
              <p className="pg-teks">
                Jawaban baca website disimpan 5 menit di server. Data spreadsheet yang diubah manual tidak otomatis
                menggugurkannya, jadi layar bisa menampilkan data lama. Tombol ini menggugurkan seluruh simpanan itu
                supaya semua halaman membaca ulang dari sumbernya.
              </p>
              <p className="pg-catatan">
                Setelah dibersihkan, buka halaman laporan lalu tekan Muat ulang. Pembersihan dibatasi satu kali per menit
                karena setiap kali dijalankan semua pengguna web ikut membaca ulang dari spreadsheet.
              </p>
              <div className="pg-aksi">
                <button type="button" className="k-tombol pg-tombol" onClick={bersihkan} disabled={sibuk || !boleh}>
                  {sibuk ? <SisiLoader ukuran={16} warna="#fff" label="Membersihkan" /> : <Ikon nama="ulang" ukuran={16} />}
                  <span>Bersihkan cache</span>
                </button>
                {!boleh && <span className="pg-catatan">Hanya untuk Admin / Admin ES / Super Admin.</span>}
              </div>
              {galat && <p className="k-pesan k-pesan--galat" role="alert">{galat}</p>}
              {hasil && (
                <p className="k-pesan k-pesan--ok" role="status">
                  Cache dibersihkan{hasil.waktu ? ' pada ' + hasil.waktu : ''}. Muat ulang halaman laporan untuk melihat data terbaru.
                </p>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
