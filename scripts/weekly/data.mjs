// data.mjs -- every number the weekly letter prints, read from the same FRED
// snapshot and the same indicator definitions as the site (lib/metrics.js).
//
//   const f = await facts('2026-12-28')
//   f.now('mortgage')            '7.15%'          latest reading
//   f.prior('mortgage')          '7.23%'          the one before (daily series: a week earlier)
//   f.ago('mortgage')            '6.21%'          a year earlier
//   f.move('mortgage')           '0.08 points'    size of the latest change, no sign
//   f.at('mortgage', '2026-10-15')                the reading on or before a date
//   f.when('mortgage')           'Dec 17'         what the latest reading covers
//   f.raw('mortgage')            7.15             for arithmetic
//   f.num(615.2, 'usd0')         '$615'           a number worked out from the data
//   f.cite('$164B', url, 'Home Depot 10-K')       a number from somewhere else, with its source
//   f.claim('the highest since 2007', test)       words that compare; the build stops if the test is false
//
// All of these mark the text they return. check.mjs refuses any other digit or
// superlative in the copy, so a figure is computed from the data or carries a
// source, and a comparison is tested again every time the issue is built.
import { fredLocal, manifest } from '../lib/fred-local.mjs';
import { METRICS, addMetrics, m, F, reading, period, yoyM, lvl } from '../../lib/metrics.js';
import { at, addDays, last } from '../../lib/sf-kit.js';

// Indicators only the letter uses.
addMetrics({
  stores: m('Building material and garden stores', 'Sales, % change from a year ago, not adjusted for inflation', ['MRTSSM444USS'], d => yoyM(d.MRTSSM444USS), F.pct(1), F.pp(1), 'M', 'Retail Sales', '/macro/housing/', 'Census Bureau'),
  gas: m('Gasoline', 'Regular, dollars a gallon', ['GASREGW'], d => lvl(d.GASREGW), F.usd(2), F.chg(2), 'W', null, '/macro/consumer/', 'EIA'),
});

export const OPEN = '\u0001', CLOSE = '\u0002';
const mark = s => OPEN + s + CLOSE;
export const plain = s => String(s).replace(/[\u0001\u0002]/g, '');

export const FORMATS = {
  pct0: F.pct(0), pct1: F.pct(1), pct2: F.pct(2), num0: F.comma(0), num1: F.num(1), num2: F.num(2),
  usd0: F.usd(0), usd2: F.usd(2), k: F.k, mil2: F.num(2, ' million'), pts1: F.num(1, ' points'), pts2: F.num(2, ' points'),
};

export async function facts(date) {
  const ids = [...new Set(Object.values(METRICS).flatMap(x => x.ids))];
  const d = await fredLocal([...ids, 'DFEDTARL', 'DFEDTARU', 'USREC', 'MSPUS', 'HOSSUPUSM673N'], '1970-01-01'), man = manifest(), cache = {}, sources = [], used = new Set();
  const read = id => { if (!METRICS[id]) throw new Error(`unknown indicator "${id}"`); used.add(METRICS[id].src || 'FRED'); return (cache[id] ||= reading(id, d)); };
  const say = (id, o) => { if (!o) throw new Error(`no reading of "${id}" for that date`); return mark(METRICS[id].f(o.value)); };
  return {
    date, d, man, METRICS, sources, used,
    get: read, raw: id => read(id).last.value, series: id => read(id).series,
    now: id => say(id, read(id).last), prior: id => say(id, read(id).prior), ago: id => say(id, read(id).yearAgo),
    at: (id, day) => say(id, at(read(id).series, day)),
    move: id => { const r = read(id), f = METRICS[id].f; return mark(f(Math.abs(r.change)).replace(/^\+/, '').replace(/%$/, ' points')); },
    when: id => mark(period(METRICS[id].freq, read(id).last.date).replace(/^Wk of /, '')),
    num: (v, fmt) => { if (!Number.isFinite(v)) throw new Error('f.num got ' + v); return mark((typeof fmt === 'function' ? fmt : FORMATS[fmt])(v)); },
    cite: (text, url, source) => { if (!/^https:\/\//.test(url) || !source) throw new Error(`cite("${text}") needs a link and a source name`); if (!sources.some(s => s.url === url)) sources.push({ url, source }); return mark(text); },
    claim: (text, test) => { if (test !== true) throw new Error(`the data no longer supports "${text}"`); return mark(text); },
    // Monthly principal and interest on a 30-year loan.
    payment: (loan, rate) => { const r = rate / 1200; return loan * r * (1 + r) ** 360 / ((1 + r) ** 360 - 1); },
    // The last time a series was at least this high (dir 1) or this low (dir -1), latest reading left out.
    since: (id, dir) => { const s = read(id).series, v = last(s).value; for (let i = s.length - 2; i >= 0; i--) if (dir > 0 ? s[i].value >= v : s[i].value <= v) return s[i].date; return null; },
  };
}
export { METRICS, F, period, at, addDays, last };
