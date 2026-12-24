// core.mjs -- the eight indicators every issue carries, in this order, and the
// rule that gives each one its word: Normal, Changed, Watch or Risk.
//
// The word is computed, never chosen by the writer, so it means the same thing
// every week. Risk and Watch come from fixed lines written below. Changed means
// the latest move was larger than nine in ten of the past ten years' moves.
import { METRICS, F, period, addDays, last } from './data.mjs';
import { NAR_ANNUAL } from '../../lib/nar-annual.js';

const step = (v, watch, risk, up = true) => (up ? v >= risk : v <= risk) ? 'Risk' : (up ? v >= watch : v <= watch) ? 'Watch' : null;
const value = (r, i = 1) => r.series[r.series.length - i].value;

export const CORE = [
  { id: 'gdp', name: 'Economic growth', what: 'Real GDP, yearly pace', group: 'The economy', bars: true,
    rule: 'Watch when the Atlanta Fed estimate for the current quarter is under 1%, Risk under 0%.',
    line: (r, f) => { const n = f.get('gdpnow'); return step(n.last.date > r.last.date ? n.last.value : r.last.value, 1, 0, false); } },
  { id: 'unrate', name: 'Unemployment', what: 'Share of the workforce', group: 'The economy',
    rule: 'Watch when the three-month rate is 0.3 points above its 12-month low, Risk at 0.5 (the Sahm rule).',
    line: (r, f) => step(f.raw('sahm'), 0.3, 0.5) },
  { id: 'corepce', name: 'Inflation', what: 'Core PCE, the Fed\u2019s gauge', group: 'Prices and rates', ref: { v: 2, label: 'Fed goal 2%' },
    rule: 'Watch from 2.5%, Risk from 3.5%. The Fed\u2019s goal is 2%.', line: r => step(r.last.value, 2.5, 3.5) },
  { id: 'y10', name: '10-year Treasury', what: 'Yield that steers mortgages', group: 'Prices and rates',
    rule: 'Watch in the top fifth of its ten-year range of readings, Risk in the top twentieth.', line: r => step(r.pct, 80, 95) },
  { id: 'retail', name: 'Store sales', what: 'After inflation, from a year ago', group: 'The consumer and markets', ref: { v: 0, label: 'No growth' },
    rule: 'Watch under 1% growth, Risk when sales shrink.', line: r => step(r.last.value, 1, 0, false) },
  { id: 'spx', name: 'S&P 500', what: 'Large US companies', group: 'The consumer and markets',
    rule: 'Watch at 10% below the one-year high, Risk at 20%.',
    line: r => { const from = addDays(r.last.date, -365), hi = Math.max(...r.series.filter(o => o.date >= from).map(o => o.value)); return step((1 - r.last.value / hi) * 100, 10, 20); } },
  { id: 'mortgage', name: 'Mortgage rate', what: '30-year fixed, weekly average', group: 'Housing',
    rule: 'Watch in the top fifth of its ten-year range of readings, Risk in the top twentieth.', line: r => step(r.pct, 80, 95) },
  { id: 'existing', name: 'Existing home sales', what: 'Yearly pace', group: 'Housing', bars: true,
    rule: 'Watch under 4.5 million, Risk under 3.8 million. The 2010s averaged about 5 million.', line: r => step(r.last.value, 4.5, 3.8, false),
    // FRED may only carry a year of this series, so the chart sets the latest month against every full year.
    chart: r => ({ from: '2000-01-01', series: [...Object.entries(NAR_ANNUAL).filter(([y]) => y >= '2000').map(([y, v]) => ({ date: `${y}-07-01`, value: v })), r.last], ends: ['2000', period('M', r.last.date)] }) },
];

// What mini() draws for one of the eight: five years, unless the entry says otherwise.
export function miniSpec(c, f) {
  const r = f.get(c.id), from = `${Number(r.last.date.slice(0, 4)) - 5}${r.last.date.slice(4)}`;
  return { series: r.series, from, freq: METRICS[c.id].freq, bars: c.bars, ref: c.ref, f: METRICS[c.id].f, ...(c.chart ? c.chart(r) : {}) };
}

// Was the latest change unusually large for this series? 2020 and 2021 are left
// out, so that the pandemic does not set the yardstick.
function moved(r, freq) {
  const s = r.series, gap = freq === 'D' ? 5 : 1, ch = [];
  const from = addDays(last(s).date, -3653);
  for (let i = s.length - 1; i - gap >= 0 && s[i].date >= from; i -= gap) {
    const y = s[i].date.slice(0, 4); if (y !== '2020' && y !== '2021') ch.push(Math.abs(freq === 'D' && s[i].value > 500 ? s[i].value / s[i - gap].value - 1 : s[i].value - s[i - gap].value));
  }
  if (ch.length < 12) return false;
  return ch.slice(1).filter(c => c < ch[0]).length / (ch.length - 1) >= 0.9;
}

export function tagOf(c, f) {
  const r = f.get(c.id);
  return c.line(r, f) || (moved(r, METRICS[c.id].freq) ? 'Changed' : 'Normal');
}

// "from 4.1% in Oct", "from 4.84% a week earlier"
export function changeLine(c, f) {
  const r = f.get(c.id), mt = METRICS[c.id]; if (!r.prior) return '';
  const mon = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
  if (c.id === 'spx') { const p = (r.last.value / r.prior.value - 1) * 100; return `${p >= 0 ? 'up' : 'down'} ${F.pct(1)(Math.abs(p))} in a week`; }
  const d = r.last.value - r.prior.value, same = mt.f(r.last.value) === mt.f(r.prior.value);
  const than = mt.freq === 'Q' ? `Q${Math.floor(Number(r.prior.date.slice(5, 7)) / 3 + 0.67)}` : mt.freq === 'M' ? mon(r.prior.date) : 'a week earlier';
  return same ? `unchanged from ${than}` : `${d > 0 ? 'up' : 'down'} from ${mt.f(r.prior.value)}${mt.freq === 'W' || mt.freq === 'D' ? ' ' : ' in '}${than}`;
}
