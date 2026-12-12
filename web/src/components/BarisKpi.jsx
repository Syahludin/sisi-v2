/**
 * Baris KPI di zona hijau kepala halaman (spec 2026-11-21-hijau-mengalir §6; gaya .hlm-kpi di dashboard.css).
 * sel = [{ kunci, label, nilai, sub, bahaya }] dari fungsi kpi* halaman (maks 4); bahaya = angka perhatian.
 */
export default function BarisKpi({ sel }) {
  return (
    <div className="hlm-kpi">
      {sel.map((k) => (
        <div key={k.kunci} className={'hlm-kpi-sel' + (k.bahaya ? ' hlm-kpi-sel--bahaya' : '')}><span>{k.label}</span><b>{k.nilai}</b><small>{k.sub}</small></div>
      ))}
    </div>
  );
}
