import './filterGanda.css';

/** Kartu ringkasan angka (Total temuan / On Progress / Selesai). tipe: total | proses | selesai. */
export default function KartuRingkas({ tipe, angka, label, onKlik }) {
  const isi = (
    <>
      <i aria-hidden="true">{tipe === 'total' ? 'Σ' : tipe === 'selesai' ? '✓' : ''}</i>
      <div><b>{angka}</b><small>{label}</small></div>
    </>
  );
  return onKlik
    ? <button type="button" className={'kr kr--' + tipe + ' kr--klik'} onClick={onKlik} title="Lihat rincian">{isi}</button>
    : <div className={'kr kr--' + tipe}>{isi}</div>;
}
