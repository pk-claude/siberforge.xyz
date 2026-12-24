// Monthly trailing and with-hindsight forward P/E per company, from month-end
// prices and reported quarterly and annual EPS.
//
// A twelve-month sum only counts when all twelve months are reported. Months
// after the last report keep the last full sum, because that is what trailing
// earnings are until the next report. (Counting unreported months as zero
// overstated the last few months of nearly every company until Dec 2026.)

const back = (ym, off) => { const [y, m] = ym.slice(0, 7).split('-').map(Number), n = y * 12 + m - 1 - off; return `${Math.floor(n / 12)}-${String(n % 12 + 1).padStart(2, '0')}`; };
const pe = (px, eps) => (eps > 0 ? Math.round(px / eps * 100) / 100 : null);

// history: [{ t, prices: [['YYYY-MM', close]], qe: [[date, eps]], ae: [[date, eps]], err? }]
// -> { TICKER: [[month, price, trailing P/E, forward P/E], ...] }, last 60 months
export function computeSeries(history) {
  const series = {};
  for (const h of history) {
    const qe = h.qe || [], ae = h.ae || [];
    if (h.err || !h.prices?.length || (!qe.length && !ae.length)) continue;
    // Yahoo adds a live point for the current month: keep the later one.
    const px = new Map(h.prices), months = [...px.keys()], eps = new Map();
    for (const [d, v] of ae) for (let k = 0; k < 12; k++) eps.set(back(d, k), v / 12);
    for (const [d, v] of qe) for (let k = 0; k < 3; k++) eps.set(back(d, k), v / 3);
    const year = end => { let s = 0; for (let k = 0; k < 12; k++) { const v = eps.get(back(end, k)); if (v == null) return null; s += v; } return s; };
    const lastReported = [...eps.keys()].sort().at(-1), lastFull = year(lastReported);
    const out = months.slice(11).map(m => [m, px.get(m), pe(px.get(m), m > lastReported ? lastFull : year(m)), pe(px.get(m), year(back(m, -12)))]);
    if (out.length) series[h.t] = out.slice(-60);
  }
  return series;
}
