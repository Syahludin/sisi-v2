import { useEffect, useMemo, useState } from 'react';

import DaftarKegiatan from '../../components/DaftarKegiatan.jsx';
import Dialog from '../../components/Dialog.jsx';
import FotoPenampil from '../../components/FotoPenampil.jsx';
import { angkaHar, cocokCp, rincianHariHar, satuanHar, sumberHar } from '../../checkpoint.js';
import { fotoDaftar, itemsPerHari, jumlahItem, kriteriaKeSaringan } from '../../rincianKegiatan.js';
import { BULAN_PENDEK } from '../../gangguan.js';
import './harPopup.css';

const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const harinya = (iso) => NAMA_HARI[new Date(iso + 'T00:00:00Z').getUTCDay()];
const tgl = (iso) => Number(iso.slice(8, 10));

/**
 * Popup rincian harian satu sel minggu Har (klik angka M1..M5; desain 26 Nov 2026 docs/superpowers/specs/mockup/har-klik-minggu.html):
 * jalur hari (lingkaran berisi jumlah, hari kosong titik kecil), kartu hari terpilih berisi penyulang + section + jumlah + sumber.
 * Data dari har.baris yang sama dengan sel matriks (jumlah pasti sama). sel = { kunci, label, grup, bulan0, minggu }.
 */
export default function HarPopup({ har, tahun, sel, saring, api, onTutup }) {
  const r = useMemo(() => rincianHariHar(har, tahun, sel.kunci, sel.bulan0, sel.minggu, saring), [har, tahun, sel, saring]);
  const [pilih, setPilih] = useState(() => (r.hari.find((h) => h.jumlah) || r.hari[0] || {}).tanggal);
  const satuan = satuanHar(sel.kunci), sumber = sumberHar(sel.grup);
  // 26 Nov 2026: kegiatan satuan (tim, tiang, foto ROW) dari getRincianKegiatanCp untuk kriteria ROW / Hartek; Inspeksi tanpa rincian.
  const saringan = useMemo(() => kriteriaKeSaringan(sel.kunci, sel.grup), [sel]);
  const [rincian, setRincian] = useState(null);
  const [lihatMinggu, setLihatMinggu] = useState(false);
  useEffect(() => {
    if (!api || !saringan) return undefined;
    let batal = false;
    api('getRincianKegiatanCp', { ...saringan, dari: r.dari, sampai: r.sampai }, { batasMs: 120000 })
      .then((j) => { if (!batal) setRincian(j.data); }, () => { if (!batal) setRincian({ items: [], gagal: true }); });
    return () => { batal = true; };
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const itemsSaring = useMemo(() => (rincian?.items || []).filter((x) => cocokCp(x.penyulang, x.section, saring || {})), [rincian, saring]);
  const perHari = useMemo(() => itemsPerHari(itemsSaring), [itemsSaring]);
  const fotoMinggu = useMemo(() => fotoDaftar(itemsSaring), [itemsSaring]);
  const hari = r.hari.find((h) => h.tanggal === pilih) || r.hari[0];
  const filter = saring?.penyulang || saring?.section;
  return (
    <Dialog buka judul={sel.label} sub={`${sel.grup} · M${sel.minggu} · ${tgl(r.dari)}–${tgl(r.sampai)} ${BULAN_PENDEK[sel.bulan0]} ${tahun}${filter ? ' · difilter' : ''}`} onTutup={onTutup} tombolTutup lebar="min(620px, 96vw)">
      <p className="hp-ringkas">Total <b>{angkaHar(r.total)} {satuan}</b> dari {r.kegiatan} kegiatan{filter ? ' (sesuai filter penyulang / section)' : ''}</p>
      <div className="hp-jalur" role="group" aria-label="Hari dalam minggu">
        {r.hari.map((h) => (
          <div key={h.tanggal} className="hp-hari">
            {h.jumlah ? (
              <button type="button" className={'hp-bulat' + (h.tanggal === pilih ? ' hp-bulat--aktif' : '')} aria-pressed={h.tanggal === pilih} aria-label={`${harinya(h.tanggal)} ${tgl(h.tanggal)}: ${angkaHar(h.jumlah)} ${satuan}`} onClick={() => setPilih(h.tanggal)}>{angkaHar(h.jumlah)}</button>
            ) : <span className="hp-titik" aria-label={`${harinya(h.tanggal)} ${tgl(h.tanggal)}: kosong`} />}
            <small>{tgl(h.tanggal)}<br />{harinya(h.tanggal).slice(0, 3)}</small>
          </div>
        ))}
      </div>
      {hari && (
        <div className="hp-kartu">
          <div className="hp-kartu-kepala"><b>{harinya(hari.tanggal)}, {tgl(hari.tanggal)} {BULAN_PENDEK[sel.bulan0]} {tahun}</b><span>{angkaHar(hari.jumlah)} {satuan}</span></div>
          {!hari.baris.length && <p className="k-kosong">Tidak ada realisasi pada hari ini.</p>}
          {hari.baris.map((b, i) => (
            <div key={i} className="hp-baris">
              <div><b>{b.penyulang}</b>{b.section ? ' · ' + b.section : ''}<small>sumber {sumber}</small></div>
              <span className="hp-nilai">{angkaHar(b.nilai)} <small>{satuan}</small></span>
            </div>
          ))}
          {saringan && (
            <div className="hp-rincian">
              <b>Rincian kegiatan</b>
              {!rincian && <small>Memuat rincian…</small>}
              {rincian?.gagal && <small>Rincian tim dan foto belum bisa dimuat.</small>}
              {rincian && !rincian.gagal && !perHari.get(hari.tanggal)?.length && <small>Belum ada kegiatan terperinci pada hari ini{saringan.sumber === 'ROW' ? ' (hanya titik ROW berfoto lengkap yang terdaftar)' : ''}.</small>}
              {perHari.get(hari.tanggal)?.length > 0 && <DaftarKegiatan items={perHari.get(hari.tanggal)} api={api} aksiFoto="getFotoKegiatanCp" />}
              {perHari.get(hari.tanggal)?.length > 0 && jumlahItem(perHari.get(hari.tanggal)) !== hari.jumlah && <small>Rincian memuat {angkaHar(jumlahItem(perHari.get(hari.tanggal)))} dari {angkaHar(hari.jumlah)} {satuan} (rekap GASPOL dan rincian punya sumber hitung berbeda).</small>}
            </div>
          )}
        </div>
      )}
      {fotoMinggu.length > 0 && (
        <p className="hp-foto"><button type="button" className="tombol-foto" onClick={() => setLihatMinggu(true)}>Foto minggu ini<em>{fotoMinggu.length}</em></button></p>
      )}
      {lihatMinggu && <FotoPenampil api={api} aksi="getFotoKegiatanCp" daftar={fotoMinggu} judul={`${sel.label} · M${sel.minggu}`} onTutup={() => setLihatMinggu(false)} />}
      <p className="hp-jumlah">Jumlah M{sel.minggu}: <b>{angkaHar(r.total)} {satuan}</b> dari {r.hari.filter((h) => h.jumlah).length} hari kerja</p>
    </Dialog>
  );
}
