import { useCallback, useEffect, useMemo, useState } from 'react';

import Ikon from '../../components/Ikon.jsx';
import SisiLoader from '../../components/SisiLoader.jsx';
import { kodeGalat, pesan } from '../../pesan.js';
import { MASTER, cekMaster, isianKosong, masterDef, normalNamaMaster, ringkasEkstra, saringBaris } from './masterData.js';

/**
 * 9 Des 2026 (Ketua): kartu "Master data pilihan (dropdown)" di halaman Pengaturan.
 * Mengolah tabel master yang selama ini hanya bisa diubah lewat spreadsheet: ukuran tiang, konstruksi,
 * section/penyulang, peralatan jaringan. Daftar putih & aturan validasi ada di server (tiang_master.php);
 * di sini hanya tampilan + form. Baris tidak dihapus — hanya dinonaktifkan.
 */
export default function MasterData({ api, boleh, tetap }) {
  const [daftar, setDaftar] = useState([]);
  const [master, setMaster] = useState(tetap || 'ukuran');   // tetap: master dipilih dari menu Pengaturan, daftar jenis di kartu ini disembunyikan
  const [baris, setBaris] = useState([]);
  const [bolehUbahMaster, setBolehUbahMaster] = useState(true);
  const [memuat, setMemuat] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  const [pesanOk, setPesanOk] = useState('');
  const [cari, setCari] = useState('');
  const [tampilNonaktif, setTampilNonaktif] = useState(true);
  const [isian, setIsian] = useState(null);
  const [sentuh, setSentuh] = useState(false);   // galat baru ditampilkan setelah admin menyentuh isian / menekan Simpan

  const def = masterDef(master);

  const muat = useCallback(async (id, bersihkanPesan = true) => {
    setMemuat(true); setGalat(''); if (bersihkanPesan) setPesanOk('');
    try {
      const j = await api('getMasterTiang', id ? { master: id } : {}, { batasMs: 30000, langsung: true });
      const d = j.data || {};
      if (d.daftar) setDaftar(d.daftar);
      if (id) { setBaris(d.baris || []); setBolehUbahMaster(d.bolehUbah !== false); }
    } catch (e) { setGalat(pesan(kodeGalat(e))); }
    setMemuat(false);
  }, [api]);

  useEffect(() => { muat(''); }, [muat]);
  useEffect(() => { if (tetap) { setMaster(tetap); setIsian(null); setCari(''); setPesanOk(''); } }, [tetap]);
  useEffect(() => { muat(master); }, [muat, master]);

  const tampil = useMemo(() => saringBaris(baris.map((b) => ({ ...b, master })), cari, tampilNonaktif), [baris, cari, tampilNonaktif, master]);
  const galatSemua = isian ? cekMaster(master, isian, baris) : {};
  const galatIsian = sentuh ? galatSemua : {};

  const mulaiTambah = () => { setPesanOk(''); setSentuh(false); setIsian(isianKosong(baris)); };
  const mulaiUbah = (b) => {
    const awal = { kunci: b.kunci, nama: b.nama, urut: b.urutan, aktif: !!b.aktif };
    (def.ekstra || []).forEach((e) => { awal[e.k] = b[e.k] || ''; });
    setPesanOk(''); setSentuh(false); setIsian(awal);
  };

  const simpan = async () => {
    setSentuh(true);
    if (sibuk || !isian || Object.keys(galatSemua).length) return;
    setSibuk(true); setGalat('');
    try {
      const kirim = { master, kunci: isian.kunci || undefined, nama: normalNamaMaster(isian.nama), aktif: !!isian.aktif };
      if (isian.urut !== '' && isian.urut !== undefined) kirim.urut = Number(isian.urut);
      (def.ekstra || []).forEach((e) => { if (isian[e.k] !== undefined) kirim[e.k] = isian[e.k]; });
      const j = await api('simpanMasterTiang', kirim, { batasMs: 30000, langsung: true });
      setPesanOk('Tersimpan' + (j.data && j.data.waktu ? ' pada ' + j.data.waktu : '') + '.');
      setIsian(null);
      await muat(master, false);   // pesan "Tersimpan pada …" jangan ikut terhapus oleh pemuatan ulang
    } catch (e) {
      const k = kodeGalat(e);
      const rinci = (e && Array.isArray(e.galat) && e.galat[0] && e.galat[0].pesan) ? String(e.galat[0].pesan) : '';
      setGalat(k === 'MASTER_NAMA_DOBEL'
        ? 'Nama itu sudah ada di daftar — muat ulang untuk melihat barisnya.'
        : pesan(k) + (rinci ? ' — ' + rinci : ''));
    }
    setSibuk(false);
  };

  const geser = async (b, arah) => {
    if (sibuk || !bolehUbahMaster) return;
    setSibuk(true); setGalat(''); setPesanOk('');
    try {
      const j = await api('aturUrutanMasterTiang', { master, kunci: b.kunci, arah }, { batasMs: 30000, langsung: true });
      setBaris((j.data && j.data.baris) || []);
    } catch (e) { setGalat(pesan(kodeGalat(e))); }
    setSibuk(false);
  };

  const ubahAktif = async (b) => {
    if (sibuk || !bolehUbahMaster) return;
    setSibuk(true); setGalat(''); setPesanOk('');
    try {
      await api('aktifMasterTiang', { master, kunci: b.kunci, aktif: !b.aktif }, { batasMs: 30000, langsung: true });
      setPesanOk((b.aktif ? 'Dinonaktifkan' : 'Diaktifkan') + ': ' + b.nama + '.');
      await muat(master, false);
    } catch (e) { setGalat(pesan(kodeGalat(e))); }
    setSibuk(false);
  };

  const bisaUbah = boleh && bolehUbahMaster;

  return (
    <section className="pg-kartu" aria-label="Master data pilihan">
      {!tetap && <h2>Master data pilihan (dropdown)</h2>}
      {!tetap && (
        <p className="pg-teks">
          Isi daftar yang muncul di form Verifikasi Tiang. Dulu harus diedit di spreadsheet; sekarang cukup di sini.
          Baris yang dinonaktifkan tidak hilang — data tiang lama tetap menunjuk ke sana, tetapi pilihan baru tidak menampilkannya.
        </p>
      )}

      <div className={'pg-md' + (tetap ? ' pg-md--satu' : '')}>
        {!tetap && <nav className="pg-md-daftar" aria-label="Jenis master">
          <header>Jenis master</header>
          {daftar.map((d) => (
            <button key={d.master} type="button" aria-current={d.master === master}
              onClick={() => { setCari(''); setIsian(null); setMaster(d.master); }}>
              <span>{d.label}</span>
              <small>{d.jumlah < 0 ? '—' : d.jumlah}</small>
            </button>
          ))}
          {!daftar.length && <p className="pg-catatan" style={{ padding: '10px 12px' }}>Daftar master belum termuat.</p>}
        </nav>}

        <div className="pg-md-panel">
          <div className="pg-md-kepala">
            <div>
              <h3>{def.label}</h3>
              <p>{master === 'peralatan'
                ? 'Chip peralatan di form hanya menampilkan yang Dipakai = INSJAR atau KEDUANYA.'
                : 'Urutan tampil di form mengikuti kolom Urutan (naik).'}</p>
            </div>
            <div className="pg-md-aksi">
              <button type="button" className="k-tombol k-tombol--garis" onClick={() => muat(master)} disabled={memuat}>Muat ulang</button>
              <button type="button" className="k-tombol pg-tombol" onClick={mulaiTambah} disabled={!bisaUbah || !!isian}>+ Tambah</button>
            </div>
          </div>

          <div className="pg-md-alat">
            <input type="search" placeholder={'Cari ' + def.namaLabel.toLowerCase() + '…'} aria-label="Cari baris master"
              value={cari} onChange={(e) => setCari(e.target.value)} />
            <label className="pg-md-saklar">
              <input type="checkbox" checked={tampilNonaktif} onChange={(e) => setTampilNonaktif(e.target.checked)} />
              Tampilkan yang nonaktif
            </label>
          </div>

          {galat && <p className="k-pesan k-pesan--galat" role="alert">{galat}</p>}
          {pesanOk && <p className="k-pesan k-pesan--ok" role="status">{pesanOk}</p>}
          {!bisaUbah && <p className="pg-catatan">Hanya Admin / Super Admin yang bisa mengubah master. Daftar tetap bisa dibaca.</p>}

          {memuat ? <div className="pg-md-memuat"><SisiLoader ukuran={28} label="Memuat master" /></div> : (
            <div className="pg-md-tabel-bungkus">
              <table className="pg-md-tabel">
                <thead>
                  <tr>
                    {def.id !== 'peralatan' && <th>Urutan</th>}
                    <th>{def.namaLabel}</th>
                    <th>Keterangan</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {tampil.map((b) => (
                    <tr key={b.kunci} className={b.aktif ? '' : 'pg-md-nonaktif'}>
                      {def.id !== 'peralatan' && (
                        <td>
                          <span className="pg-md-urut">
                            <button type="button" aria-label={'Naikkan ' + b.nama} disabled={!bisaUbah || sibuk} onClick={() => geser(b, 'naik')}>↑</button>
                            <button type="button" aria-label={'Turunkan ' + b.nama} disabled={!bisaUbah || sibuk} onClick={() => geser(b, 'turun')}>↓</button>
                          </span>
                          {b.urutan}
                        </td>
                      )}
                      <td>{b.nama}</td>
                      <td className="pg-md-ekstra">{ringkasEkstra(master, b)}</td>
                      <td><span className={'pg-md-pil ' + (b.aktif ? 'pg-md-pil--on' : 'pg-md-pil--off')}>{b.aktif ? 'Aktif' : 'Nonaktif'}</span></td>
                      <td>
                        <span className="pg-md-aksi-baris">
                          <button type="button" disabled={!bisaUbah || sibuk} onClick={() => mulaiUbah(b)}>Ubah</button>
                          <button type="button" disabled={!bisaUbah || sibuk} onClick={() => ubahAktif(b)}>{b.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button>
                        </span>
                      </td>
                    </tr>
                  ))}
                  {!tampil.length && (
                    <tr><td colSpan={def.id !== 'peralatan' ? 5 : 4} className="pg-md-kosong">Belum ada baris yang cocok.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {isian && (
            <form className="pg-md-form" onSubmit={(e) => { e.preventDefault(); simpan(); }}>
              <h4>{isian.kunci ? 'Ubah ' + def.label.toLowerCase() : 'Tambah ' + def.label.toLowerCase()}</h4>
              <div className="pg-md-kisi">
                <label className="pg-md-medan pg-md-medan--lebar">
                  {def.namaLabel}
                  <input value={isian.nama} autoFocus onChange={(e) => setIsian({ ...isian, nama: e.target.value })}
                    placeholder={def.contoh} aria-invalid={!!galatIsian.nama} />
                  {galatIsian.nama
                    ? <span className="pg-md-galat">{galatIsian.nama}</span>
                    : <span className="pg-md-bantu">Tulis persis seperti yang ingin muncul di form.</span>}
                </label>
                {def.id !== 'peralatan' && (
                  <label className="pg-md-medan">
                    Urutan
                    <input type="number" min="0" max="9999" value={isian.urut ?? ''} onChange={(e) => setIsian({ ...isian, urut: e.target.value })} />
                    {galatIsian.urut && <span className="pg-md-galat">{galatIsian.urut}</span>}
                  </label>
                )}
                {(def.ekstra || []).map((e) => (
                  <label key={e.k} className={'pg-md-medan' + (e.k === 'keterangan' ? ' pg-md-medan--lebar' : '')}>
                    {e.label}
                    {e.pilihan ? (
                      <select value={isian[e.k] || ''} onChange={(ev) => setIsian({ ...isian, [e.k]: ev.target.value })}>
                        <option value="">—</option>
                        {e.pilihan.map((p) => <option key={p} value={p}>{p}</option>)}
                      </select>
                    ) : (
                      <input value={isian[e.k] || ''} onChange={(ev) => setIsian({ ...isian, [e.k]: ev.target.value })} />
                    )}
                    {galatIsian[e.k] ? <span className="pg-md-galat">{galatIsian[e.k]}</span>
                      : (e.bantu ? <span className="pg-md-bantu">{e.bantu}</span> : null)}
                  </label>
                ))}
                <label className="pg-md-medan">
                  Aktif
                  <select value={isian.aktif ? 'YA' : 'TIDAK'} onChange={(e) => setIsian({ ...isian, aktif: e.target.value === 'YA' })}>
                    <option value="YA">Ya</option>
                    <option value="TIDAK">Tidak</option>
                  </select>
                </label>
              </div>
              <div className="pg-md-kaki">
                <button type="button" className="k-tombol k-tombol--garis" onClick={() => setIsian(null)} disabled={sibuk}>Batalkan</button>
                <button type="submit" className="k-tombol pg-tombol" disabled={sibuk || Object.keys(galatSemua).length > 0}>
                  {sibuk ? <SisiLoader ukuran={16} warna="#fff" label="Menyimpan" /> : <Ikon nama="centang" ukuran={16} />}
                  <span>{isian.kunci ? 'Simpan perubahan' : 'Simpan'}</span>
                </button>
              </div>
              <p className="pg-catatan">Kode baris dibuat server — tidak perlu diisi. Nama yang sama persis tidak bisa dobel.</p>
            </form>
          )}
        </div>
      </div>

      {!tetap && (
        <p className="pg-catatan">
          Fase berikutnya (belum ada): Segmen, Switching, Pemetaan kolom ITB, serta daftar Jenis kabel & Ukuran mm² yang masih tertanam di aplikasi.
        </p>
      )}
    </section>
  );
}

export { MASTER };
