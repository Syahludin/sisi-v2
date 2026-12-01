import { useEffect, useMemo, useState } from 'react';

import Ikon from '../../components/Ikon.jsx';
import SisiLoader from '../../components/SisiLoader.jsx';
import { kodeGalat, pesan } from '../../pesan.js';
import { labelSwitching } from '../../masterSwitching.js';
import {
  bentukPayloadVerifikasi, bolehEdit, cekIsianTiang, cekPeralatan, HASIL_VERIFIKASI, huluBenar, isianDariTiang, isianSirkuit, JENIS_KABEL, JENIS_TIANG, kandidatHulu,
  kunciKosongSirkuit, namaTiang, PERAN_TITIK, penyulangTersedia, pilihHulu, pilihSwitching, POSISI_SIRKUIT, sectionDari, segmenDari, selisihTerdaftarM,
  SIRKUIT_MAKS_WEB, SISI_JALAN, statusTiang, switchingDari, terkunciTiang, titikAwal, TOLERANSI_KOORDINAT_M, UKURAN_KABEL, UKURAN_TIANG_BAKU, nomorTiangSah,
} from '../../tiang.js';

const SLOT_FOTO = [['TIANG', 'Foto Tiang'], ['KEPALA', 'Foto Konstruksi']];
const LANGKAH = ['Data Tiang', 'Penyulang', 'Hasil Verifikasi'];
const NAMA_KUNCI = { penyulang: 'Penyulang', sectionId: 'Section', segmenId: 'Segmen', konstruksiId: 'Konstruksi', peranTitik: 'Peran titik', jenisKabel: 'Jenis kabel',
  ukuranMm2: 'Ukuran kabel', posisi: 'Posisi', induk: 'Tiang hulu', indukKeterangan: 'Keterangan tiang awal', switching: 'Switching hulu' };
const KETERANGAN_HASIL = {
  TERVERIFIKASI: 'Data tiang dan penyulang sudah diperiksa, benar, dan lengkap. Semua isian penyulang wajib terisi.',
  PERLU_PERBAIKAN: 'Ada data yang masih salah atau kurang. Penyulang boleh belum lengkap.',
  TIDAK_DITEMUKAN: 'Tiang tidak ditemukan di lapangan. Koordinat tidak diperiksa.',
};
const opBaru = () => 'web-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);

/** Foto tiang dari server (thumbnail). Dimuat sekali per tiang; tanpa foto / gagal = keterangan, bukan galat halaman. Hanya baca. */
export function FotoTiang({ api, tiangId, slot, label, ada }) {
  const [isi, setIsi] = useState({ memuat: ada, src: '' });
  useEffect(() => {
    let batal = false;
    if (!ada) { setIsi({ memuat: false, src: '' }); return undefined; }
    setIsi({ memuat: true, src: '' });
    api('getFotoTiang', { tiangId, slot, ukuran: 'KECIL' }, { tanpaTembolok: true })   // foto tidak disimpan di tembolok sesi (penuh, menggeser data lain)
      .then((r) => { if (!batal) setIsi({ memuat: false, src: 'data:image/jpeg;base64,' + (r.data?.data || '') }); })
      .catch(() => { if (!batal) setIsi({ memuat: false, src: '' }); });
    return () => { batal = true; };
  }, [api, tiangId, slot, ada]);
  return (
    <figure className="vt-foto">
      <div className="vt-foto-kotak">
        {isi.memuat ? <SisiLoader ukuran={24} label="Memuat foto" /> : isi.src ? <img src={isi.src} alt={label} /> : <span>{ada ? 'Foto tidak terbaca' : 'Belum ada foto'}</span>}
      </div>
      <figcaption>{label}</figcaption>
    </figure>
  );
}

/** Kolom isian berlabel. [galat] = pesan merah; [bantu] = keterangan kecil; [lebar] = membentang dua kolom. */
function Medan({ label, galat, bantu, lebar, anak }) {
  return (
    <label className={'k-medan vt-medan' + (lebar ? ' vt-medan--lebar' : '')}>
      <span className="k-label">{label}</span>
      {anak}
      {galat ? <small className="k-galat" role="alert">{galat}</small> : bantu ? <small className="vt-bantu">{bantu}</small> : null}
    </label>
  );
}

/** Pilihan dropdown dari pasangan [nilai, label]; nilai di luar daftar (mis. data lama) tetap tampil supaya tidak hilang diam-diam. */
function Pilih({ nilai, opsi, kosong = 'Pilih', onUbah, mati, salah }) {
  const ada = opsi.some(([k]) => String(k) === String(nilai));
  return (
    <select className={'k-input' + (salah ? ' k-input--galat' : '')} value={nilai ?? ''} onChange={(e) => onUbah(e.target.value)} disabled={mati}>
      <option value="">{kosong}</option>
      {!ada && nilai !== '' && nilai !== null && nilai !== undefined && <option value={nilai}>{String(nilai)}</option>}
      {opsi.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
    </select>
  );
}

/** Kartu satu penyulang: semua data asli (nama penyulang, section, segmen, konstruksi, nomor tiang hulu), bukan id. */
function KartuPenyulang({ no, s, ganda, pilihan, kandidat, namaHulu, posisiLain, mati, galat, bisaHapus, onUbah, onHapus }) {
  const kosong = galat || s.dicoba ? kunciKosongSirkuit(s, ganda) : new Set();
  const salah = (k) => kosong.has(k);
  const pny = s.penyulang;
  const set = (patch) => onUbah({ ...s, ...patch });
  const switching = switchingDari(pilihan, pny).map((w) => [w.switchingId, labelSwitching(w.jenis, w.nama)]);
  const awal = s.indukStatus === 'TITIK_AWAL';
  const hulu = s.indukTiangId;
  const adaHulu = kandidat.some((x) => x.tiangId === hulu);
  const opsiHulu = kandidat.map((x) => [x.tiangId, namaTiang(x)]);
  return (
    <section className="vt-kartu-sirkuit" aria-label={'Penyulang ' + no}>
      <header>
        <h3>Penyulang {no}</h3>
        {bisaHapus && !mati && <button type="button" className="k-tombol k-tombol--teks" onClick={onHapus}>Hapus penyulang ini</button>}
      </header>
      {galat && <p className="k-galat" role="alert">{galat}</p>}
      <div className="vt-isian-grid vt-isian-grid--tiga">
        <Medan label="Penyulang *" anak={<Pilih nilai={s.penyulang} opsi={penyulangTersedia(pilihan).map((p) => [p, p])} kosong="Pilih penyulang" mati={mati} salah={salah('penyulang')}
          onUbah={(v) => set({ penyulang: v, sectionId: '', segmenId: '', switchingId: '', switchingKeterangan: s.switchingKeterangan })} />} />
        <Medan label="Section *" anak={<Pilih nilai={s.sectionId} opsi={sectionDari(pilihan, pny).map((x) => [x.sectionId, x.section])} mati={mati || !pny} salah={salah('sectionId')}
          kosong={pny ? 'Pilih section' : 'Pilih penyulang dulu'} onUbah={(v) => set({ sectionId: v, segmenId: '' })} />} />
        <Medan label="Segmen *" anak={<Pilih nilai={s.segmenId} opsi={segmenDari(pilihan, pny, s.sectionId).map((x) => [x.segmenId, x.nama])} mati={mati || !pny} salah={salah('segmenId')}
          kosong="Pilih segmen" onUbah={(v) => set({ segmenId: v })} />} />
        <Medan label={ganda ? 'Posisi *' : 'Posisi'} anak={ganda
          ? <Pilih nilai={s.posisi} opsi={POSISI_SIRKUIT.filter(([k]) => k === s.posisi || !posisiLain.includes(k))} mati={mati} salah={salah('posisi')} onUbah={(v) => set({ posisi: v })} />
          : <input className="k-input" value="Atas" disabled readOnly />} />
        <Medan label="Peran titik *" anak={<Pilih nilai={s.peranTitik} opsi={PERAN_TITIK} mati={mati} salah={salah('peranTitik')} onUbah={(v) => set({ peranTitik: v })} />} />
        <Medan label="Konstruksi *" anak={<Pilih nilai={s.konstruksiId} opsi={(pilihan?.konstruksi || []).map((x) => [x.konstruksiId, x.kode])} mati={mati} salah={salah('konstruksiId')}
          kosong={(pilihan?.konstruksi || []).length ? 'Pilih konstruksi' : 'Daftar konstruksi belum diisi admin'} onUbah={(v) => set({ konstruksiId: v })} />} />
      </div>

      <div className="vt-hulu">
        <div className="vt-hulu-kepala">
          <span className="k-label">Tiang hulu *</span>
          <div className="vt-pilihan-ganda" role="group" aria-label="Jenis hulu">
            <button type="button" className={!awal ? 'aktif' : ''} disabled={mati} onClick={() => set({ ...pilihHulu(s, s.indukAsli), indukStatus: s.indukAsli ? '' : s.indukStatus })}>Tiang Hulu</button>
            <button type="button" className={awal ? 'aktif' : ''} disabled={mati} onClick={() => onUbah(titikAwal(s))}>Tiang Awal SKTM</button>
          </div>
        </div>
        {awal ? (
          <Medan label="Keterangan tiang awal *" galat={salah('indukKeterangan') ? 'Wajib diisi' : ''}
            anak={<input className={'k-input' + (salah('indukKeterangan') ? ' k-input--galat' : '')} value={s.indukKeterangan} disabled={mati} onChange={(e) => set({ indukKeterangan: e.target.value })} />} />
        ) : (
          <div className="vt-isian-grid">
            <Medan label="Pilih tiang hulu" galat={salah('induk') && !hulu ? 'Wajib diisi' : ''}
              anak={<Pilih nilai={hulu} opsi={opsiHulu} kosong="Pilih tiang hulu" mati={mati} salah={salah('induk') && !hulu} onUbah={(v) => onUbah(pilihHulu(s, v))} />}
              bantu={hulu && !adaHulu ? namaHulu(hulu) + ' belum terverifikasi / di luar jalur ini' : ''} />
            <div className="vt-hulu-status">
              <span className="k-label">Status hulu</span>
              {s.indukStatus === 'BENAR' ? <span className="k-status k-status--ok">Tiang hulu benar</span>
                : s.indukStatus === 'DIGANTI' ? <span className="k-status k-status--ok">Tiang hulu diganti</span>
                  : <span className="vt-belum">Belum dikonfirmasi{salah('induk') && hulu ? ' (wajib)' : ''}</span>}
              {!s.indukStatus && hulu && !mati && <button type="button" className="k-tombol k-tombol--garis" onClick={() => onUbah(huluBenar(s))}>Tiang hulu benar</button>}
            </div>
          </div>
        )}
      </div>

      <div className="vt-isian-grid vt-isian-grid--tiga">
        <Medan label="Switching hulu *" anak={<Pilih nilai={s.switchingId} opsi={switching} kosong="Tidak ada / langsung dari GI" mati={mati} onUbah={(v) => onUbah(pilihSwitching(s, v))} />} />
        {!s.switchingId && (
          <Medan label="Keterangan tanpa switching *" galat={salah('switching') ? 'Wajib diisi' : ''}
            anak={<input className={'k-input' + (salah('switching') ? ' k-input--galat' : '')} value={s.switchingKeterangan} disabled={mati} onChange={(e) => set({ switchingKeterangan: e.target.value })} />} />
        )}
        <Medan label="Switching di tiang ini" anak={<Pilih nilai={s.switchingDiTiang} opsi={switching} kosong="Tidak ada" mati={mati} onUbah={(v) => set({ switchingDiTiang: v })} />} />
        <Medan label="Jenis kabel *" anak={<Pilih nilai={s.jenisKabel} opsi={JENIS_KABEL.map((x) => [x, x])} mati={mati} salah={salah('jenisKabel')} onUbah={(v) => set({ jenisKabel: v })} />} />
        <Medan label="Ukuran mm² *" anak={<Pilih nilai={s.ukuranMm2} opsi={UKURAN_KABEL.map((x) => [x, x])} mati={mati} salah={salah('ukuranMm2')} onUbah={(v) => set({ ukuranMm2: v === '' ? '' : Number(v) })} />} />
      </div>
    </section>
  );
}

/**
 * Detail tiang (Verifikasi Tiang web), tiga langkah: 1 Data Tiang, 2 Penyulang, 3 Hasil Verifikasi. Admin (akses UBAH) mengedit semuanya
 * kecuali FOTO (tampil terus di kolom kanan sebagai referensi; foto diambil dari HP). Simpan = satu pintu dengan HP (simpanVerifikasiTiang).
 * Akun tanpa UBAH melihat semuanya baca-saja. Yang tampil adalah data asli (nomor tiang, nama segmen / section / konstruksi), bukan id.
 */
export default function DetailTiang({ t, api, aksi, pilihan, ukuranPilihan = [], kode = '', onTutup, onSelesai }) {
  const bisaUbah = bolehEdit(t, aksi);
  const s = statusTiang(t);
  const [langkah, setLangkah] = useState(0);
  const [i, setI] = useState(() => { const d = isianDariTiang(t); return d.sirkuit.length || !bolehEdit(t, aksi) ? d : { ...d, sirkuit: [isianSirkuit({})] }; });   // tiang tanpa penyulang: satu kartu kosong
  const [jalur, setJalur] = useState([]);
  const [usul, setUsul] = useState({ nomor: '', peringatan: '' });
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState({});
  const [pesanGalat, setPesanGalat] = useState('');
  const ubah = (k, v) => { setI((x) => ({ ...x, [k]: v })); setGalat((g) => ({ ...g, [k]: undefined })); };
  const mati = sibuk || !bisaUbah;

  // tiang satu jalur: pilihan tiang hulu + nama hulu yang ditampilkan (nomor tiang terverifikasi, bukan id)
  useEffect(() => {
    const k = t.kode || kode;
    if (!k) return undefined;
    let batal = false;
    api('getTiangJalur', { kode: k }, { batasMs: 120000 }).then((r) => { if (!batal) setJalur(r.data?.tiang || []); }).catch(() => { /* tanpa daftar: hulu tampil id */ });
    return () => { batal = true; };
  }, [api, t.kode, kode]);

  useEffect(() => {
    if (!bisaUbah || t.nomorTiang) return undefined;
    let batal = false;
    api('getUsulNomorTiang', { tiangId: t.tiangId }, { tanpaTembolok: true }).then((r) => {   // usulan selalu dihitung ulang server
      if (batal) return;
      const d = r.data || {};
      setUsul({ nomor: d.nomor || '', peringatan: d.peringatan || '' });
      if (d.nomor) setI((x) => (x.nomorTiang ? x : { ...x, nomorTiang: d.nomor }));
    }).catch(() => { /* tanpa usulan: nomor diisi manual */ });
    return () => { batal = true; };
  }, [api, t.tiangId, t.nomorTiang, bisaUbah]);

  const kandidat = useMemo(() => kandidatHulu(jalur, t.tiangId), [jalur, t.tiangId]);
  const namaHulu = (id) => { const x = jalur.find((y) => y.tiangId === id); return x ? namaTiang(x) : id; };
  const selisih = useMemo(() => selisihTerdaftarM(t, i.koordinat), [t, i.koordinat]);
  const tidakDitemukan = i.statusVerifikasi === 'TIDAK_DITEMUKAN';
  const perluDasar = selisih !== null && selisih > TOLERANSI_KOORDINAT_M && !tidakDitemukan;
  const opsiUkuran = (ukuranPilihan.length ? ukuranPilihan : UKURAN_TIANG_BAKU).map((u) => [u, u]);
  const ubahSirkuit = (n, baru) => { setI((x) => ({ ...x, sirkuit: x.sirkuit.map((c, k) => (k === n ? baru : c)) })); setGalat((g) => ({ ...g, ['sirkuit' + n]: undefined, posisi: undefined })); };
  const tambahSirkuit = () => setI((x) => ({ ...x, sirkuit: [...x.sirkuit, isianSirkuit({})] }));
  const hapusSirkuit = (n) => setI((x) => ({ ...x, sirkuit: x.sirkuit.filter((_, k) => k !== n) }));

  /** Langkah tempat galat itu berada (server memakai kunci isian HP: jenis, ukuran, sisi, posisi, sirkuit<n>, ...). */
  const langkahGalat = (k) => (/^sirkuit|^posisi/.test(k) ? 1 : k === 'statusVerifikasi' ? 2 : 0);   // peralatan / keterangan di langkah 0
  const lompatKeGalat = (g) => {
    const kunci = Object.keys(g).filter((k) => g[k]);
    if (kunci.length) setLangkah(Math.min(...kunci.map(langkahGalat)));
  };

  const lanjut = () => {
    if (langkah === 0 && !nomorTiangSah(i.nomorTiang)) {
      setGalat((g) => ({ ...g, nomorTiang: 'Nomor tiang harus berpola PLS0001.C0215.B0071 (akhiran huruf untuk tiang sisip).' }));
      return;
    }
    setLangkah((n) => Math.min(2, n + 1));
  };

  const simpan = async () => {
    const g = { ...cekIsianTiang(i), ...cekPeralatan(i, pilihan?.peralatan) };
    setGalat(g);
    if (Object.keys(g).length) { setPesanGalat('Periksa isian yang bertanda merah.'); lompatKeGalat(g); return; }
    setSibuk(true); setPesanGalat('');
    try {
      const r = await api('simpanVerifikasiTiang', bentukPayloadVerifikasi({ ...i, opId: opBaru() }), { batasMs: 90000 });
      onSelesai(r.data.tiang);
    } catch (e) {
      const dariServer = {};
      (e.galat || []).forEach((x) => { if (x.field && !dariServer[x.field]) dariServer[x.field] = x.pesan; });
      setGalat(dariServer);
      setPesanGalat((e.galat || [])[0]?.pesan || pesan(kodeGalat(e)));
      lompatKeGalat(dariServer);
      setSibuk(false);
    }
  };

  const ganda = i.sirkuit.length > 1;
  const langkah1 = (
    <div className="vt-isian-grid">
      <Medan label="Nomor tiang (format baru)" galat={galat.nomorTiang} lebar bantu={usul.peringatan || (usul.nomor ? 'Usulan sistem: ' + usul.nomor : '')}
        anak={<input className="k-input vt-kode" value={i.nomorTiang} onChange={(e) => ubah('nomorTiang', e.target.value.toUpperCase())} placeholder="PLS0001.C0215.B0071" disabled={mati} />} />
      <Medan label="Nomor ITB" bantu="Referensi dari data aset, tidak diubah" lebar anak={<input className="k-input vt-kode" value={t.nama || ''} disabled readOnly />} />
      <Medan label="Koordinat" galat={galat.koordinat} lebar
        bantu={selisih !== null ? 'Selisih dari koordinat terdaftar: ' + Math.round(selisih) + ' m (batas ' + TOLERANSI_KOORDINAT_M + ' m)' : ''}
        anak={<input className="k-input vt-kode" value={i.koordinat} onChange={(e) => ubah('koordinat', e.target.value)} placeholder="-3.0001, 106.5005" disabled={mati} />} />
      {perluDasar && (
        <Medan label="Koordinat yang dipakai" galat={galat.dasarKoordinat} lebar
          anak={<Pilih nilai={i.dasarKoordinat} opsi={[['LAPANGAN', 'Yang diketik (lapangan)'], ['TERDAFTAR', 'Terdaftar (GIS / ITB)']]} mati={mati} onUbah={(v) => ubah('dasarKoordinat', v)} />} />
      )}
      <Medan label="Jenis tiang" anak={<Pilih nilai={i.jenisTiang} opsi={JENIS_TIANG} mati={mati} onUbah={(v) => ubah('jenisTiang', v)} />} />
      <Medan label="Sisi jalan" anak={<Pilih nilai={i.sisiJalan} opsi={SISI_JALAN} mati={mati} onUbah={(v) => ubah('sisiJalan', v)} />} />
      <Medan label="Ukuran tiang" lebar anak={<Pilih nilai={i.ukuranTiang} opsi={opsiUkuran} mati={mati} onUbah={(v) => ubah('ukuranTiang', v)} />} />
      {/* 1 Des 2026: penanda peralatan di tiang (boleh lebih dari satu), sumber db_jenis_peralatan INSJAR / KEDUANYA */}
      <div className="vt-peralatan">
        <span className="k-label">Peralatan di tiang ini</span>
        <div className="vt-chip-baris" role="group" aria-label="Peralatan di tiang ini">
          {(pilihan?.peralatan || []).map((x) => {
            const aktif = (i.peralatan || []).includes(x.peralatanId);
            return (
              <button key={x.peralatanId} type="button" className={'vt-chip' + (aktif ? ' vt-chip--aktif' : '')} aria-pressed={aktif} disabled={mati}
                onClick={() => ubah('peralatan', aktif ? (i.peralatan || []).filter((id) => id !== x.peralatanId) : [...(i.peralatan || []), x.peralatanId])}>
                {x.nama}
              </button>
            );
          })}
          {!(pilihan?.peralatan || []).length && <span className="vt-sub">Belum ada master peralatan (isi db_jenis_peralatan).</span>}
        </div>
        {galat.peralatan && <p className="k-galat" role="alert">{galat.peralatan}</p>}
        <Medan label="Keterangan peralatan" lebar galat={galat.keterangan}
          bantu="Opsional: jumlah, posisi, atau peralatan lain yang belum ada di master."
          anak={<input className="k-input" value={i.peralatanKeterangan || ''} maxLength={120} disabled={mati} onChange={(e) => ubah('peralatanKeterangan', e.target.value)} placeholder="mis. arrester 2 unit sisi kiri" />} />
      </div>
    </div>
  );

  const langkah2 = (
    <div className="vt-sirkuit-daftar">
      {galat.posisi && <p className="k-galat" role="alert">{galat.posisi}</p>}
      {i.sirkuit.map((c, n) => (
        <KartuPenyulang key={c.sirkuitId || 'baru-' + n} no={n + 1} s={c} ganda={ganda} pilihan={pilihan} kandidat={kandidat} namaHulu={namaHulu} mati={mati}
          posisiLain={i.sirkuit.filter((_, k) => k !== n).map((x) => x.posisi)} galat={galat['sirkuit' + n]} bisaHapus={n > 0} onUbah={(baru) => ubahSirkuit(n, baru)} onHapus={() => hapusSirkuit(n)} />
      ))}
      {!mati && i.sirkuit.length < SIRKUIT_MAKS_WEB && (
        <button type="button" className="k-tombol k-tombol--garis vt-tambah" onClick={tambahSirkuit}><Ikon nama="tambah" ukuran={16} />Tambah penyulang {i.sirkuit.length + 1}</button>
      )}
    </div>
  );

  const nama = (daftar, nilai) => (daftar.find(([k]) => k === nilai) || [])[1] || nilai || '';
  const barisSirkuit = (c) => {
    const sec = (pilihan?.jaringan || []).find((x) => x.sectionId === c.sectionId)?.section;
    const seg = (pilihan?.segmen || []).find((x) => x.segmenId === c.segmenId)?.nama;
    const kons = (pilihan?.konstruksi || []).find((x) => x.konstruksiId === c.konstruksiId)?.kode;
    const sw = (pilihan?.switching || []).find((x) => x.switchingId === c.switchingId);
    const hulu = c.indukStatus === 'TITIK_AWAL' ? 'Tiang awal SKTM' + (c.indukKeterangan ? ' (' + c.indukKeterangan + ')' : '')
      : c.indukTiangId ? namaHulu(c.indukTiangId) + (c.indukStatus === 'BENAR' ? ' (sudah dikonfirmasi)' : c.indukStatus === 'DIGANTI' ? ' (diganti)' : ' (usulan, belum dikonfirmasi)') : '';
    return [
      ['Penyulang', c.penyulang], ...(ganda ? [['Posisi', nama(POSISI_SIRKUIT, c.posisi)]] : []), ['Section', sec], ['Segmen', seg], ['Konstruksi', kons],
      ['Peran titik', nama(PERAN_TITIK, c.peranTitik)], ['Kabel', [c.jenisKabel, c.ukuranMm2 && c.ukuranMm2 + ' mm²'].filter(Boolean).join(' · ')],
      ['Tiang hulu', hulu], ['Switching hulu', sw ? labelSwitching(sw.jenis, sw.nama) : c.switchingKeterangan],
    ];
  };
  const Baris = ({ daftar }) => (
    <dl className="vt-baris">
      {daftar.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className={v ? '' : 'vt-kosong'}>{v || 'Belum diisi'}</dd></div>)}
    </dl>
  );
  const langkah3 = (
    <div className="vt-ringkasan">
      <p className="vt-pengantar">Periksa ringkasan di bawah. Pilih <b>Ubah</b> pada bagian yang perlu dikoreksi, lalu tentukan hasil verifikasi dan simpan.</p>

      <section className="vt-bagian">
        <header><h3>Data tiang</h3>{bisaUbah && <button type="button" className="k-tombol k-tombol--teks" onClick={() => setLangkah(0)}>Ubah</button>}</header>
        <Baris daftar={[
          ['Nomor tiang', i.nomorTiang || t.nomorUsulan], ['Nomor ITB', t.nama], ['Koordinat', i.koordinat],
          ['Jenis tiang', nama(JENIS_TIANG, i.jenisTiang)], ['Ukuran tiang', i.ukuranTiang], ['Sisi jalan', nama(SISI_JALAN, i.sisiJalan)],
        ]} />
      </section>

      {i.sirkuit.map((c, n) => {
        const kurang = [...kunciKosongSirkuit(c, ganda)].map((k) => NAMA_KUNCI[k] || k);
        return (
          <section className="vt-bagian" key={n}>
            <header>
              <h3>Penyulang {n + 1}</h3>
              {kurang.length ? <span className="vt-tanda vt-tanda--kurang">Belum lengkap</span> : <span className="vt-tanda vt-tanda--lengkap">Lengkap</span>}
              {bisaUbah && <button type="button" className="k-tombol k-tombol--teks" onClick={() => setLangkah(1)}>Ubah</button>}
            </header>
            <Baris daftar={barisSirkuit(c)} />
            {kurang.length > 0 && <p className="vt-bantu">Yang masih kosong: {kurang.join(', ')}.</p>}
          </section>
        );
      })}

      <section className="vt-bagian vt-bagian--hasil">
        <header><h3>Hasil verifikasi</h3></header>
        {galat.statusVerifikasi && <p className="k-galat" role="alert">{galat.statusVerifikasi}</p>}
        <div className="vt-hasil" role="radiogroup" aria-label="Hasil verifikasi">
          {HASIL_VERIFIKASI.map(([k, l]) => (
            <button type="button" role="radio" aria-checked={i.statusVerifikasi === k} key={k} disabled={mati}
              className={'vt-hasil-opsi vt-hasil-opsi--' + k + (i.statusVerifikasi === k ? ' aktif' : '')} onClick={() => ubah('statusVerifikasi', k)}>
              <b>{l}</b><span>{KETERANGAN_HASIL[k]}</span>
            </button>
          ))}
        </div>
        {!i.statusVerifikasi && bisaUbah && <p className="vt-bantu">Belum dipilih. Pilih salah satu hasil sebelum menyimpan.</p>}
      </section>
    </div>
  );

  return (
    <div className="vt-detail">
      <div className="vt-detail-status">
        <span className={'k-status k-status--' + s.kelas}>{s.label}</span>
        {terkunciTiang(t) && <span className="vt-kunci"><Ikon nama="kunci" ukuran={14} />Terkunci</span>}
        {t.perluReview && <span className="k-status k-status--draf">Tiang baru, perlu review</span>}
      </div>

      <ol className="vt-langkah" aria-label="Langkah">
        {LANGKAH.map((l, n) => (
          <li key={l}>
            <button type="button" className={n === langkah ? 'aktif' : n < langkah ? 'lewat' : ''} aria-current={n === langkah ? 'step' : undefined} onClick={() => setLangkah(n)}>
              <b>{n + 1}</b><span>{l}</span>
            </button>
          </li>
        ))}
      </ol>

      <div className="vt-detail-badan">
        <div className="vt-panel">{langkah === 0 ? langkah1 : langkah === 1 ? langkah2 : langkah3}</div>
        <aside className="vt-kolom-foto" aria-label="Foto tiang">
          <h3>Foto</h3>
          {SLOT_FOTO.map(([slot, label]) => <FotoTiang key={slot} api={api} tiangId={t.tiangId} slot={slot} label={label} ada={!!t.foto?.[slot]} />)}
        </aside>
      </div>

      {pesanGalat && <p className="k-pesan k-pesan--galat" role="alert">{pesanGalat}</p>}
      <div className="k-dialog-aksi vt-aksi">
        {langkah === 0
          ? <button type="button" className="k-tombol k-tombol--teks" onClick={onTutup} disabled={sibuk}>{bisaUbah ? 'Batal' : 'Tutup'}</button>
          : <button type="button" className="k-tombol k-tombol--garis" onClick={() => setLangkah((n) => n - 1)} disabled={sibuk}>Kembali</button>}
        {langkah < 2
          ? <button type="button" className="k-tombol" onClick={lanjut} disabled={sibuk}>Berikutnya</button>
          : bisaUbah
            ? <button type="button" className="k-tombol" onClick={simpan} disabled={sibuk}>{sibuk ? <SisiLoader ukuran={16} label="Menyimpan" /> : <Ikon nama="simpan" ukuran={16} />}Simpan</button>
            : <button type="button" className="k-tombol k-tombol--teks" onClick={onTutup}>Tutup</button>}
      </div>
    </div>
  );
}
