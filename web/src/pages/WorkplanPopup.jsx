import { useEffect, useMemo, useState } from 'react';

import DaftarKegiatan from '../components/DaftarKegiatan.jsx';
import Dialog from '../components/Dialog.jsx';
import FotoPenampil from '../components/FotoPenampil.jsx';
import { properNama } from '../checkpoint.js';
import { fotoDaftar, itemsPerHari } from '../rincianKegiatan.js';
import { angkaWorkplan, hariWorkplan } from '../workplan.js';
import './workplanMingguan.css';

const NAMA_HARI = { Min: 'Minggu', Sen: 'Senin', Sel: 'Selasa', Rab: 'Rabu', Kam: 'Kamis', Jum: 'Jumat', Sab: 'Sabtu' };
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const tglAngka = (iso) => Number(iso.slice(8, 10));
const namaHari = (iso) => NAMA_HARI[hariWorkplan(iso).hari] || '';

/**
 * Popup rincian harian satu sel minggu Workplan UP3 (Gaya B "jalur mingguan", desain 26 Nov 2026): judul penyulang / section / pekerjaan,
 * jalur hari minggu itu (lingkaran berisi jumlah, titik kecil = kosong), kartu hari terpilih, jumlah minggu. Nilai harian = nilai yang
 * sama dengan sel (getWorkplanUp3). konteks = { penyulang, section, pekerjaan, minggu }.
 */
export default function WorkplanPopup({ konteks, api, tab, onTutup }) {
  const { penyulang, section, pekerjaan, minggu } = konteks;
  const hari = pekerjaan.harian.filter((h) => Math.ceil(tglAngka(h.tanggal) / 7) === minggu);
  const [pilih, setPilih] = useState(() => (hari.find((h) => h.nilai) || hari[0] || {}).tanggal);
  const dipilih = hari.find((h) => h.tanggal === pilih) || hari[0];
  // 26 Nov 2026: kegiatan satuan (tim, tiang, foto) minggu ini dari getRincianKegiatan; gagal / kosong = kartu sederhana dari nilai harian
  const [rincian, setRincian] = useState(null);
  const [lihatMinggu, setLihatMinggu] = useState(false);
  useEffect(() => {
    if (!api || !hari.length) return undefined;
    let batal = false;
    api('getRincianKegiatan', { sumber: tab, dari: hari[0].tanggal, sampai: hari[hari.length - 1].tanggal, penyulang, section: section.nama || '', jenis: pekerjaan.jenis }, { batasMs: 120000 })
      .then((j) => { if (!batal) setRincian(j.data); }, () => { if (!batal) setRincian({ items: [], gagal: true }); });
    return () => { batal = true; };
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const perHari = useMemo(() => itemsPerHari(rincian?.items), [rincian]);
  const fotoMinggu = useMemo(() => fotoDaftar(rincian?.items), [rincian]);
  const jumlah = Math.round(hari.reduce((a, h) => a + h.nilai, 0) * 100) / 100;
  const bulan = hari[0] ? BULAN[Number(hari[0].tanggal.slice(5, 7)) - 1] + ' ' + hari[0].tanggal.slice(0, 4) : '';
  return (
    <Dialog buka judul={`Penyulang ${properNama(penyulang)}`} sub={`${section.nama || '-'} · ${pekerjaan.jenis}`} onTutup={onTutup} tombolTutup lebar="min(600px, 96vw)">
      <p className="wp-pop-minggu">M{minggu} · {hari.length ? `${tglAngka(hari[0].tanggal)}–${tglAngka(hari[hari.length - 1].tanggal)} ${bulan}` : ''}</p>
      <div className="wp-pop-jalur" role="group" aria-label="Hari dalam minggu">
        {hari.map((h) => (
          <div key={h.tanggal} className="wp-pop-hari">
            {h.nilai
              ? <button type="button" className={'wp-pop-bulat' + (h.tanggal === pilih ? ' wp-pop-bulat--aktif' : '')} aria-pressed={h.tanggal === pilih} aria-label={`${namaHari(h.tanggal)} ${tglAngka(h.tanggal)}: ${angkaWorkplan(h.nilai)} ${pekerjaan.satuan}`} onClick={() => setPilih(h.tanggal)}>{angkaWorkplan(h.nilai)}</button>
              : <span className="wp-pop-titik" aria-label={`${namaHari(h.tanggal)} ${tglAngka(h.tanggal)}: kosong`} />}
            <small>{tglAngka(h.tanggal)}<br />{hariWorkplan(h.tanggal).hari}</small>
          </div>
        ))}
      </div>
      {dipilih && (
        <div className="wp-pop-kartu">
          <div className="wp-pop-kartu-kepala"><b>{namaHari(dipilih.tanggal)}, {tglAngka(dipilih.tanggal)} {bulan}</b><span>{dipilih.nilai ? `${angkaWorkplan(dipilih.nilai)} ${pekerjaan.satuan}` : 'kosong'}</span></div>
          {dipilih.nilai && perHari.get(dipilih.tanggal)?.length
            ? <DaftarKegiatan items={perHari.get(dipilih.tanggal)} api={api} aksiFoto="getFotoKegiatan" />
            : dipilih.nilai
              ? <p>{pekerjaan.jenis} · {angkaWorkplan(dipilih.nilai)} {pekerjaan.satuan} di {section.nama || 'section ini'}{!rincian ? ' · memuat rincian…' : rincian.gagal ? ' · rincian tim dan foto belum bisa dimuat' : ''}</p>
              : <p className="k-kosong">Tidak ada realisasi pada hari ini.</p>}
        </div>
      )}
      {fotoMinggu.length > 0 && (
        <p className="wp-pop-foto"><button type="button" className="tombol-foto" onClick={() => setLihatMinggu(true)}>Foto minggu ini<em>{fotoMinggu.length}</em></button></p>
      )}
      {lihatMinggu && <FotoPenampil api={api} aksi="getFotoKegiatan" daftar={fotoMinggu} judul={`${pekerjaan.jenis} · M${minggu}`} onTutup={() => setLihatMinggu(false)} />}
      <p className="wp-pop-jumlah">Jumlah M{minggu}: <b>{angkaWorkplan(jumlah)} {pekerjaan.satuan}</b> dari {hari.filter((h) => h.nilai).length} hari kerja</p>
    </Dialog>
  );
}
