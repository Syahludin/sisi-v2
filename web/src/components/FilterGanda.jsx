import { useEffect, useRef, useState } from 'react';

import './filterGanda.css';

/**
 * Filter pilihan ganda berbentuk tombol berlabel + daftar berkotak centang (desain Rekap Temuan / Har, 26 Nov 2026).
 * opsi: [{ nilai, label, kelompok?, hitung? }]. Kelompok = judul bagian (klik judul mencentang seluruh isinya).
 * nilai: array nilai terpilih; kosong = semua. Menutup bila klik di luar atau Esc.
 */
export default function FilterGanda({ label, nilai, opsi, onUbah, lebar = 'sedang' }) {
  const [buka, setBuka] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!buka) return undefined;
    const luar = (e) => { if (ref.current && !ref.current.contains(e.target)) setBuka(false); };
    const esc = (e) => { if (e.key === 'Escape') setBuka(false); };
    document.addEventListener('mousedown', luar);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', luar); document.removeEventListener('keydown', esc); };
  }, [buka]);

  const pilih = new Set(nilai);
  const n = nilai.length;
  const teksNilai = !n ? 'Semua' : n <= 2 ? nilai.map((v) => opsi.find((o) => o.nilai === v)?.label ?? v).join(', ') : `${n} dipilih`;
  const ubah = (v) => onUbah(pilih.has(v) ? nilai.filter((x) => x !== v) : [...nilai, v]);
  const grup = [];
  opsi.forEach((o) => {
    const k = o.kelompok || '';
    let g = grup.find((x) => x.k === k);
    if (!g) { g = { k, isi: [] }; grup.push(g); }
    g.isi.push(o);
  });
  const ubahKelompok = (g) => {
    const semua = g.isi.every((o) => pilih.has(o.nilai));
    const buang = new Set(g.isi.map((o) => o.nilai));
    onUbah(semua ? nilai.filter((v) => !buang.has(v)) : [...new Set([...nilai, ...buang])]);
  };

  return (
    <div className="fg" ref={ref}>
      <button type="button" className={'fg-tombol' + (n ? ' fg-tombol--isi' : '') + (buka ? ' fg-tombol--buka' : '')} aria-haspopup="listbox" aria-expanded={buka} onClick={() => setBuka(!buka)}>
        <span className="fg-label">{label}</span><b>{teksNilai}</b>{n > 0 && <em className="fg-lencana">{n}</em>}<span className="fg-panah" aria-hidden="true">▾</span>
      </button>
      {buka && (
        <div className={'fg-panel fg-panel--' + lebar} role="listbox" aria-multiselectable="true" aria-label={label}>
          <div className="fg-kepala">
            <b>{label}</b>
            <span><button type="button" onClick={() => onUbah(opsi.map((o) => o.nilai))}>Pilih semua</button><button type="button" onClick={() => onUbah([])}>Hapus</button></span>
          </div>
          <div className="fg-isi">
            {grup.map((g) => (
              <div key={g.k || '_'}>
                {g.k && <button type="button" className="fg-grup" onClick={() => ubahKelompok(g)}><span>{g.k}</span><em>{g.isi.filter((o) => pilih.has(o.nilai)).length}/{g.isi.length}</em></button>}
                {g.isi.map((o) => (
                  <label key={o.nilai} className={'fg-opsi' + (pilih.has(o.nilai) ? ' fg-opsi--aktif' : '')}>
                    <input type="checkbox" checked={pilih.has(o.nilai)} onChange={() => ubah(o.nilai)} />
                    <span>{o.label}</span>{o.hitung !== undefined && <em>{o.hitung}</em>}
                  </label>
                ))}
              </div>
            ))}
            {!opsi.length && <p className="fg-kosong">Tidak ada pilihan.</p>}
          </div>
          <div className="fg-kaki">{n} dari {opsi.length} dipilih</div>
        </div>
      )}
    </div>
  );
}
