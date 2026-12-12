import { useCallback, useEffect, useMemo, useState } from 'react';

import Ikon from '../../components/Ikon.jsx';
import SisiLoader from '../../components/SisiLoader.jsx';
import { kodeGalat, pesan } from '../../pesan.js';
import {
  MODUL_PEKERJAAN, OBJEK_TEMUAN, SATUAN_TEMUAN, TIER_TEMUAN, cekPekerjaan, cekTemuan, isianPekerjaanKosong, isianTemuanKosong, kirimPekerjaan,
  kirimTemuan, kolomPekerjaan, modulDef, saringMaster, ubahKeIsian,
} from './masterPilihan.js';

/**
 * 11 Des 2026 (Ketua): master data pilihan JENIS PEKERJAAN (tab modul ROW / HARTEK / YANDAL, kolom menyesuaikan modul) dan JENIS TEMUAN
 * di halaman Pengaturan. Sumber kebenaran = tab Sheet master; server (0207_Master_Pilihan.js) menulis ke Sheet, salinan Hostinger ikut,
 * HP melihatnya paling lama 10 menit kemudian. Baris tidak dihapus, hanya dinonaktifkan. Props: { api, boleh, jenis }.
 */
export default function MasterPilihan({ api, boleh, jenis }) {
  const temuan = jenis === 'temuan';
  const [baris, setBaris] = useState([]);
  const [modul, setModul] = useState('ROW');
  const [memuat, setMemuat] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  const [pesanOk, setPesanOk] = useState('');
  const [cari, setCari] = useState('');
  const [tampilNonaktif, setTampilNonaktif] = useState(true);
  const [isian, setIsian] = useState(null);
  const [sentuh, setSentuh] = useState(false);

  const muat = useCallback(async (bersihkanPesan = true) => {
    setMemuat(true); setGalat(''); if (bersihkanPesan) setPesanOk('');
    try {
      const j = await api('getMasterPilihan', { jenis }, { batasMs: 30000, langsung: true });
      setBaris((j.data && j.data.baris) || []);
    } catch (e) { setGalat(pesan(kodeGalat(e))); }
    setMemuat(false);
  }, [api, jenis]);

  useEffect(() => { setIsian(null); setCari(''); setSentuh(false); muat(); }, [muat]);

  const grup = useMemo(() => (temuan ? baris : baris.filter((b) => b.modul === modul)), [baris, temuan, modul]);
  const tampil = useMemo(() => saringMaster(grup, cari, tampilNonaktif), [grup, cari, tampilNonaktif]);
  const kolom = temuan ? [] : kolomPekerjaan(modul);
  const galatSemua = !isian ? {} : (temuan ? cekTemuan(isian, baris) : cekPekerjaan(modul, isian, baris));
  const galatIsian = sentuh ? galatSemua : {};

  const rincianGalat = (e) => {
    const k = kodeGalat(e);
    const rinci = (e && Array.isArray(e.galat) && e.galat[0] && e.galat[0].pesan) ? String(e.galat[0].pesan) : '';
    return pesan(k) + (rinci ? ' — ' + rinci : '');
  };

  const jalankan = async (aksi, data, ok) => {
    if (sibuk) return false;
    setSibuk(true); setGalat(''); setPesanOk('');
    try {
      const j = await api(aksi, { jenis, ...data }, { batasMs: 30000, langsung: true });
      if (j.data && j.data.baris) setBaris(j.data.baris);
      if (ok) setPesanOk(ok);
      setSibuk(false);
      return true;
    } catch (e) { setGalat(rincianGalat(e)); setSibuk(false); return false; }
  };

  const ubah = (v) => { setSentuh(true); setIsian(v); };   // galat tampil sesudah admin mengubah isian (Simpan mati selama masih ada galat)
  const mulaiTambah = () => { setPesanOk(''); setSentuh(false); setIsian(temuan ? isianTemuanKosong(baris) : isianPekerjaanKosong(modul, baris)); };
  const mulaiUbah = (b) => { setPesanOk(''); setSentuh(false); setIsian(ubahKeIsian(temuan ? 'temuan' : modul, b)); };

  const simpan = async () => {
    setSentuh(true);
    if (sibuk || !isian || Object.keys(galatSemua).length) return;
    const muatan = temuan ? kirimTemuan(isian) : kirimPekerjaan(modul, isian);
    delete muatan.jenis;
    const ok = await jalankan('simpanMasterPilihan', muatan, 'Tersimpan. Tampil di HP petugas paling lama 10 menit lagi.');
    if (ok) setIsian(null);
  };

  const geser = (b, arah) => jalankan('aturUrutanMasterPilihan', { kunci: b.kunci, arah });
  const ubahAktif = (b) => jalankan('aktifMasterPilihan', { kunci: b.kunci, aktif: !b.aktif }, (b.aktif ? 'Dinonaktifkan: ' : 'Diaktifkan: ') + b.nama + '.');
  const bisaUbah = !!boleh;
  const ubahPilihan = (kolomIsian, nilai, on) => {
    const sekarang = isian[kolomIsian] || [];
    ubah({ ...isian, [kolomIsian]: on ? sekarang.concat(nilai).filter((v, i, a) => a.indexOf(v) === i) : sekarang.filter((v) => v !== nilai) });
  };

  const sel = (b, k) => {
    const v = b[k.k === 'urut' ? 'urutan' : k.k];
    return v === '' || v === null || v === undefined ? <span className="pg-md-ekstra">—</span> : String(v);
  };

  const judul = temuan ? 'Jenis temuan' : 'Jenis pekerjaan';
  return (
    <section className="pg-kartu" aria-label={judul}>
      <h2>{judul}</h2>
      <p className="pg-teks">
        {temuan
          ? 'Daftar jenis temuan inspeksi yang dipilih petugas di HP. Objek dan tier menentukan di form mana pilihan itu muncul.'
          : 'Daftar pekerjaan yang dipilih petugas di HP. Kolom menyesuaikan modul.'}
        {' '}Baris tidak dihapus, hanya dinonaktifkan, supaya data lama tetap terbaca. Perubahan tampil di HP paling lama 10 menit kemudian.
      </p>

      {!temuan && (
        <div className="pg-md-tab" role="tablist" aria-label="Modul pekerjaan">
          {MODUL_PEKERJAAN.map((m) => (
            <button key={m.id} type="button" role="tab" aria-selected={m.id === modul}
              onClick={() => { setModul(m.id); setIsian(null); setCari(''); setSentuh(false); }}>{m.label}</button>
          ))}
        </div>
      )}
      {!temuan && <p className="pg-md-info">{modulDef(modul).bantu}</p>}
      {temuan && <p className="pg-md-info">Objek atau tier dikosongkan = tampil di semua. ID dan nilai aktif dibuat sistem, jadi baris yang ditambah dari sini langsung tampil di HP.</p>}

      <div className="pg-md-alat">
        <input type="search" placeholder={'Cari ' + judul.toLowerCase() + '…'} aria-label="Cari" value={cari} onChange={(e) => setCari(e.target.value)} />
        <label className="pg-md-saklar">
          <input type="checkbox" checked={tampilNonaktif} onChange={(e) => setTampilNonaktif(e.target.checked)} />
          Tampilkan yang nonaktif
        </label>
        <button type="button" className="k-tombol k-tombol--garis" onClick={() => muat()} disabled={memuat}>Muat ulang</button>
        <button type="button" className="k-tombol pg-tombol" onClick={mulaiTambah} disabled={!bisaUbah || !!isian || memuat}>+ Tambah</button>
      </div>

      {galat && <p className="k-pesan k-pesan--galat" role="alert">{galat}</p>}
      {pesanOk && <p className="k-pesan k-pesan--ok" role="status">{pesanOk}</p>}
      {!bisaUbah && <p className="pg-catatan">Hanya Admin / Super Admin yang bisa mengubah master. Daftar tetap bisa dibaca.</p>}

      {memuat ? <div className="pg-md-memuat"><SisiLoader ukuran={28} label="Memuat daftar" /></div> : (
        <div className="pg-md-tabel-bungkus">
          <table className="pg-md-tabel">
            <thead>
              <tr>
                {temuan ? (<><th>Urutan</th><th>Jenis temuan</th><th>Objek</th><th>Tier</th><th>Satuan</th></>)
                  : kolom.map((k) => <th key={k.k}>{k.k === 'nama' ? 'Nama' : k.label}</th>)}
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {tampil.map((b) => (
                <tr key={b.kunci} className={b.aktif ? '' : 'pg-md-nonaktif'}>
                  {temuan ? (
                    <>
                      <td>
                        <span className="pg-md-urut">
                          <button type="button" aria-label={'Naikkan ' + b.nama} disabled={!bisaUbah || sibuk} onClick={() => geser(b, 'naik')}>↑</button>
                          <button type="button" aria-label={'Turunkan ' + b.nama} disabled={!bisaUbah || sibuk} onClick={() => geser(b, 'turun')}>↓</button>
                        </span>
                        {b.urutan}
                      </td>
                      <td>{b.nama}{b.uiwKode ? <span className="pg-md-ekstra"> · UIW {b.uiwKode}</span> : null}</td>
                      <td>{(b.objek || []).join(', ') || '—'}</td>
                      <td>{(b.tier || []).length ? b.tier.join(', ') : 'Semua tier'}</td>
                      <td>{b.satuan || <span className="pg-md-ekstra">kosong</span>}</td>
                    </>
                  ) : kolom.map((k) => (
                    k.k === 'urut' ? (
                      <td key={k.k}>
                        <span className="pg-md-urut">
                          <button type="button" aria-label={'Naikkan ' + b.nama} disabled={!bisaUbah || sibuk} onClick={() => geser(b, 'naik')}>↑</button>
                          <button type="button" aria-label={'Turunkan ' + b.nama} disabled={!bisaUbah || sibuk} onClick={() => geser(b, 'turun')}>↓</button>
                        </span>
                        {b.urutan}
                      </td>
                    ) : <td key={k.k}>{sel(b, k)}</td>
                  ))}
                  <td><span className={'pg-md-pil ' + (b.aktif ? 'pg-md-pil--on' : 'pg-md-pil--off')}>{b.aktif ? 'Aktif' : 'Nonaktif'}</span></td>
                  <td>
                    <span className="pg-md-aksi-baris">
                      <button type="button" disabled={!bisaUbah || sibuk} onClick={() => mulaiUbah(b)}>Ubah</button>
                      <button type="button" disabled={!bisaUbah || sibuk} onClick={() => ubahAktif(b)}>{b.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button>
                    </span>
                  </td>
                </tr>
              ))}
              {!tampil.length && <tr><td colSpan={(temuan ? 5 : kolom.length) + 2} className="pg-md-kosong">Belum ada baris yang cocok.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {isian && (
        <form className="pg-md-form" onSubmit={(e) => { e.preventDefault(); simpan(); }}>
          <h4>{(isian.kunci ? 'Ubah ' : 'Tambah ') + judul.toLowerCase() + (temuan ? '' : ' · modul ' + modul)}</h4>
          <div className="pg-md-kisi">
            {temuan ? (
              <>
                <label className="pg-md-medan pg-md-medan--lebar">
                  Nama jenis temuan
                  <input value={isian.nama} autoFocus placeholder="Isolator pecah" aria-invalid={!!galatIsian.nama} onChange={(e) => ubah({ ...isian, nama: e.target.value })} />
                  {galatIsian.nama ? <span className="pg-md-galat">{galatIsian.nama}</span> : <span className="pg-md-bantu">Tulis persis seperti yang ingin muncul di HP.</span>}
                </label>
                <fieldset className="pg-md-medan pg-md-pilih">
                  <legend>Objek inspeksi</legend>
                  {OBJEK_TEMUAN.map((o) => (
                    <label key={o}><input type="checkbox" checked={(isian.objek || []).includes(o)} onChange={(e) => ubahPilihan('objek', o, e.target.checked)} /> {o}</label>
                  ))}
                  {galatIsian.objek && <span className="pg-md-galat">{galatIsian.objek}</span>}
                </fieldset>
                <fieldset className="pg-md-medan pg-md-pilih">
                  <legend>Tier</legend>
                  {TIER_TEMUAN.map((o) => (
                    <label key={o}><input type="checkbox" checked={(isian.tier || []).includes(o)} onChange={(e) => ubahPilihan('tier', o, e.target.checked)} /> {o}</label>
                  ))}
                  {galatIsian.tier ? <span className="pg-md-galat">{galatIsian.tier}</span> : <span className="pg-md-bantu">Kosong = semua tier.</span>}
                </fieldset>
                <label className="pg-md-medan">
                  Satuan
                  <select value={isian.satuan} onChange={(e) => ubah({ ...isian, satuan: e.target.value })} aria-invalid={!!galatIsian.satuan}>
                    <option value="">— pilih —</option>
                    {(SATUAN_TEMUAN.includes(isian.satuan) || !isian.satuan ? SATUAN_TEMUAN : SATUAN_TEMUAN.concat(isian.satuan)).map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  {galatIsian.satuan ? <span className="pg-md-galat">{galatIsian.satuan}</span> : <span className="pg-md-bantu">Dipakai rekap dan laporan WA.</span>}
                </label>
                <label className="pg-md-medan">
                  Urutan
                  <input type="number" min="0" max="9999" value={isian.urut ?? ''} onChange={(e) => ubah({ ...isian, urut: e.target.value })} />
                  {galatIsian.urut ? <span className="pg-md-galat">{galatIsian.urut}</span> : <span className="pg-md-bantu">Kosong = paling akhir.</span>}
                </label>
                <details className="pg-md-medan--lebar pg-md-lipat">
                  <summary>Padanan UIW (opsional)</summary>
                  <div className="pg-md-kisi">
                    <label className="pg-md-medan">Kode UIW<input value={isian.uiwKode} onChange={(e) => ubah({ ...isian, uiwKode: e.target.value })} placeholder="A1" /></label>
                    <label className="pg-md-medan">Kategori UIW
                      <select value={isian.uiwKategori} onChange={(e) => ubah({ ...isian, uiwKategori: e.target.value })}>
                        <option value="">—</option><option>Komponen</option><option>Peralatan</option><option>Pohon</option>
                      </select>
                    </label>
                    <label className="pg-md-medan pg-md-medan--lebar">Nama temuan UIW<input value={isian.uiwTemuan} onChange={(e) => ubah({ ...isian, uiwTemuan: e.target.value })} /></label>
                  </div>
                </details>
              </>
            ) : kolom.map((k) => (
              <label key={k.k} className={'pg-md-medan' + (k.k === 'nama' ? ' pg-md-medan--lebar' : '')}>
                {k.label}
                <input type={k.tipe || 'text'} step={k.tipe === 'number' ? 'any' : undefined} value={isian[k.k] ?? ''} autoFocus={k.k === 'nama'}
                  placeholder={k.contoh || ''} aria-invalid={!!galatIsian[k.k]} onChange={(e) => ubah({ ...isian, [k.k]: e.target.value })} />
                {galatIsian[k.k] ? <span className="pg-md-galat">{galatIsian[k.k]}</span> : (k.bantu ? <span className="pg-md-bantu">{k.bantu}</span> : null)}
              </label>
            ))}
          </div>
          <div className="pg-md-kaki">
            <button type="button" className="k-tombol k-tombol--garis" onClick={() => setIsian(null)} disabled={sibuk}>Batalkan</button>
            <button type="submit" className="k-tombol pg-tombol" disabled={sibuk || Object.keys(galatSemua).length > 0}>
              {sibuk ? <SisiLoader ukuran={16} warna="#fff" label="Menyimpan" /> : <Ikon nama="centang" ukuran={16} />}
              <span>{isian.kunci ? 'Simpan perubahan' : 'Simpan'}</span>
            </button>
          </div>
          <p className="pg-catatan">Kode baris dibuat server, tidak perlu diisi.{temuan ? '' : ' Status baru otomatis Aktif.'}</p>
        </form>
      )}
    </section>
  );
}
