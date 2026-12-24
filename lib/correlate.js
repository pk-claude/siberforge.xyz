// Correlation between two indicators, on monthly averages. Used by
// /tools/network/ (every pair at once) and /tools/compare/ (one pair).
import { METRICS } from './metrics.js';

export const BASES = { change: '12-month change', level: 'Level' };
const ago = d => `${d.slice(0, 4) - 1}${d.slice(4)}`;

// Rates and indexes that can be negative change in points, the rest in percent.
export const inPoints = id => { const m = METRICS[id]; return /%|bp/.test(m.f(1)) || ['payrolls3', 'cfnai', 'nfci', 'sentiment', 'vix', 'empire'].includes(id); };

// The name as it reads inside a sentence.
const THE = ['cfnai', 'unrate', 'saving', 'debtserv', 'fedfunds', 'y2', 'y10', 'y30', 'real10', 'curve210', 'curve310', 'mortgage', 'baa', 'hy', 'spx', 'vix', 'dollar'];
const SAY = { gdpYoy: 'real GDP growth', payrolls3: 'payroll growth', mich: 'households\u2019 expected inflation', saving: 'the saving rate', particip: 'the participation rate', empire: 'the Empire State factory survey', dollar: 'the broad dollar', wti: 'oil' };
export const spoken = id => { if (SAY[id]) return SAY[id]; const n = METRICS[id].name, w = /^[A-Z][a-z]/.test(n) && !/^(Chicago|Michigan|Empire|Baa)/.test(n) ? n[0].toLowerCase() + n.slice(1) : n; return (THE.includes(id) ? 'the ' : '') + w; };

export function monthly(id, data, basis = 'level') {
  const m = new Map();
  for (const o of METRICS[id].build(data)) if (Number.isFinite(o.value)) { const k = o.date.slice(0, 7) + '-01', b = m.get(k) || [0, 0]; m.set(k, [b[0] + o.value, b[1] + 1]); }
  const a = [...m].map(([date, [t, n]]) => ({ date, value: t / n }));
  if (basis === 'level') return a;
  const by = new Map(a.map(o => [o.date, o.value])), pts = inPoints(id);
  return a.filter(o => by.get(ago(o.date)) != null).map(o => { const p = by.get(ago(o.date)); return { date: o.date, value: pts ? o.value - p : (o.value / p - 1) * 100 }; });
}

// Months both series have. `lag` > 0 pairs each month of `a` with `b` that many
// months later, so a high value means `a` moves first.
const shift = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCMonth(t.getUTCMonth() + n); return t.toISOString().slice(0, 10); };
export function pairs(a, b, lag = 0) {
  const by = new Map(b.map(o => [o.date, o.value]));
  return a.map(o => [o.date, o.value, by.get(lag ? shift(o.date, lag) : o.date)]).filter(p => p[2] != null);
}

export function corr(p) {
  const n = p.length; if (n < 12) return null;
  let x = 0, y = 0, xx = 0, yy = 0, xy = 0;
  for (const [, a, b] of p) { x += a; y += b; }
  x /= n; y /= n;
  for (const [, a, b] of p) { xx += (a - x) ** 2; yy += (b - y) ** 2; xy += (a - x) * (b - y); }
  return xx && yy ? xy / Math.sqrt(xx * yy) : null;
}

export const within = (p, from) => p.filter(q => q[0] >= from);
export const monthsBack = (date, n) => shift(date, -n);
// One reading a month: the correlation over the `n` months ending there. Months
// with less than 80% of the window filled are left out.
export function rolling(p, n) {
  return p.map((q, i) => { const w = p.slice(0, i + 1).filter(r => r[0] > monthsBack(q[0], n)); return { date: q[0], value: w.length >= n * 0.8 / step(p) ? corr(w) : null }; }).filter(o => o.value != null);
}
// 1 for monthly pairs, 3 when one side is quarterly.
export const step = p => (p.length > 1 ? Math.max(1, Math.round((Date.parse(p.at(-1)[0]) - Date.parse(p[0][0])) / 2629800000 / (p.length - 1))) : 1);
