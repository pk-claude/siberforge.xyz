// scan.js -- how large was the latest change in each series, against the usual
// size of that series' own changes? Used by This week and by the front page.
import { sgn, addDays, todayIso, at, pctile, yoy, daysBetween } from '/lib/sf-kit.js';
import { F, period } from '/lib/metrics.js';

// [id, name, transform, format, page]
export const WATCH = [
  ['PAYEMS', 'Payrolls, monthly change', 'diff', F.sk, '/macro/labor/'],
  ['UNRATE', 'Unemployment rate', 'level', F.pct(1), '/macro/labor/'],
  ['IC4WSA', 'Initial jobless claims, 4-week average', 'thousands', F.k, '/macro/labor/'],
  ['CES0500000003', 'Average hourly earnings, year over year', 'yoy', F.pct(1), '/macro/labor/'],
  ['JTSJOL', 'Job openings', 'millions', F.num(2, 'M'), '/macro/labor/'],
  ['CPILFESL', 'Core CPI, year over year', 'yoy', F.pct(2), '/macro/inflation/'],
  ['CPIAUCSL', 'CPI, year over year', 'yoy', F.pct(2), '/macro/inflation/'],
  ['PCEPILFE', 'Core PCE prices, year over year', 'yoy', F.pct(2), '/macro/inflation/'],
  ['CORESTICKM159SFRBATL', 'Sticky-price core CPI', 'level', F.pct(2), '/macro/inflation/'],
  ['T5YIFR', 'Expected inflation, 5 to 10 years out', 'level', F.pct(2), '/macro/inflation/'],
  ['MICH', 'Household inflation expectations, 1 year', 'level', F.pct(1), '/macro/inflation/'],
  ['INDPRO', 'Industrial production, year over year', 'yoy', F.pct(1), '/macro/growth/'],
  ['RRSFS', 'Real retail sales, year over year', 'yoy', F.pct(1), '/macro/growth/'],
  ['UMCSENT', 'Consumer sentiment', 'level', F.num(1), '/macro/consumer/'],
  ['PSAVERT', 'Saving rate', 'level', F.pct(1), '/macro/consumer/'],
  ['GDPNOW', 'Atlanta Fed GDPNow', 'level', F.pct(1), '/macro/growth/'],
  ['CFNAI', 'Chicago Fed activity index', 'level', F.num(2), '/macro/growth/'],
  ['HOUST', 'Housing starts', 'level', F.k, '/macro/housing/'],
  ['PERMIT', 'Building permits', 'level', F.k, '/macro/housing/'],
  ['HSN1F', 'New home sales', 'level', F.k, '/macro/housing/'],
  ['CSUSHPISA', 'Home prices, year over year', 'yoy', F.pct(1), '/macro/housing/'],
  ['MORTGAGE30US', '30-year mortgage rate', 'level', F.pct(2), '/macro/housing/'],
  ['NFCI', 'Financial conditions index', 'level', F.num(2), '/macro/credit/'],
  ['BAA10Y', 'Baa corporate spread', 'level', F.pct(2), '/macro/credit/'],
  ['DGS2', '2-year Treasury yield', 'level', F.pct(2), '/macro/policy/'],
  ['DGS10', '10-year Treasury yield', 'level', F.pct(2), '/macro/policy/'],
  ['T10Y3M', '10-year minus 3-month yield', 'level', F.pct(2), '/macro/policy/'],
  ['DTWEXBGS', 'Broad dollar index', 'level', F.num(1), '/markets/global/'],
  ['DCOILWTICO', 'WTI crude oil', 'level', F.usd(2), '/markets/global/'],
  ['VIXCLS', 'VIX', 'level', F.num(1), '/markets/'],
];
export const WATCH_IDS = WATCH.map(w => w[0]);

function transform(a, t) {
  if (t === 'yoy') return yoy(a, 12);
  if (t === 'thousands' || t === 'millions') return a.map(o => ({ date: o.date, value: o.value / 1000 }));
  if (t === 'diff') return a.slice(1).map((o, i) => ({ date: o.date, value: o.value - a[i].value }));
  return a;
}

// Median and median absolute deviation instead of mean and standard deviation,
// and the pandemic months left out, so that one extreme episode does not set
// the yardstick (with 2020 included, a normal jobs report looked like nothing).
function robustZ(changes, dates, n, isYoy) {
  const skip = d => (d >= '2020-03-01' && d <= '2020-12-31') || (isYoy && d >= '2021-01-01' && d <= '2021-12-31');
  const pool = [];
  for (let i = changes.length - 2; i >= 0 && pool.length < n; i--) if (!skip(dates[i])) pool.push(changes[i]);
  if (pool.length < 24) return null;
  const med = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const m = med(pool);
  let scale = 1.4826 * med(pool.map(v => Math.abs(v - m)));
  if (!(scale > 0)) { // many identical changes (a rate that often does not move): fall back to the standard deviation
    const mu = pool.reduce((a, v) => a + v, 0) / pool.length;
    scale = Math.sqrt(pool.reduce((a, v) => a + (v - mu) ** 2, 0) / (pool.length - 1));
  }
  return scale > 0 ? (changes[changes.length - 1] - m) / scale : 0;
}

// One row per series. z: size of the latest change; pct: percentile of the
// level in 20 years; released: the day new figures arrived, if in the last week.
export function scan(d, man) {
  const cut = addDays(todayIso(), -7), rows = [];
  for (const [id, name, t, f, page] of WATCH) {
    let a = d[id] || [];
    const daily = a.length > 2 && daysBetween(a[a.length - 2].date, a[a.length - 1].date) < 5;
    if (daily) a = a.filter((o, i) => i === a.length - 1 || new Date(o.date + 'T00:00:00Z').getUTCDay() === 5); // Friday to Friday
    const x = transform(a, t); if (x.length < 30) continue;
    const l = x[x.length - 1], p = x[x.length - 2], weekly = !daily && daysBetween(p.date, l.date) < 10;
    const z = robustZ(x.slice(1).map((o, i) => o.value - x[i].value), x.slice(1).map(o => o.date), daily || weekly ? 520 : 120, t === 'yoy');
    if (z == null) continue;
    const e = man && man.series && man.series[id], day = e && e.changedAt ? e.changedAt.slice(0, 10) : null;
    // How long since the level was last this high (or this low)?
    const pct = pctile(x, 20), hi = pct >= 50;
    let since = null; for (let i = x.length - 2; i >= 0; i--) if (hi ? x[i].value >= l.value : x[i].value <= l.value) { since = x[i].date; break; }
    rows.push({ id, name, f, page, last: l, prior: p, change: l.value - p.value, z, pct, since, daily, weekly,
      yearAgo: at(x, addDays(l.date, -365)), avg3: id === 'PAYEMS' ? (l.value + p.value + x[x.length - 3].value) / 3 : null,
      period: period(daily ? 'D' : weekly ? 'W' : daysBetween(p.date, l.date) > 80 ? 'Q' : 'M', l.date), released: !daily && day && day >= cut ? day : null });
  }
  return rows;
}

// The change in the unit of the series: "+0.12 pp", "+1,234K".
export const changeText = r => { const s = r.f(Math.abs(r.change)).replace(/^\+/, ''); return /[1-9]/.test(s) ? (r.change > 0 ? '+' : '\u2212') + s.replace(/%$/, ' pp') : 'unchanged'; };

// The releases a reader asks about first, in that order, for one sentence.
const HEADLINE = [['PAYEMS', 'payrolls'], ['CPILFESL', 'core CPI inflation', F.pct(1)], ['PCEPILFE', 'core PCE inflation', F.pct(1)], ['GDPNOW', 'the GDPNow estimate'], ['RRSFS', 'real retail sales growth'], ['HSN1F', 'new home sales'], ['HOUST', 'housing starts'], ['INDPRO', 'industrial production growth'], ['JTSJOL', 'job openings'], ['UMCSENT', 'consumer sentiment'], ['CSUSHPISA', 'home price growth'], ['IC4WSA', 'average jobless claims'], ['MORTGAGE30US', 'the 30-year mortgage rate']];
export function headline(rows, n = 3) {
  const said = HEADLINE.map(([id, words, f]) => [rows.find(r => r.id === id && r.released), words, f]).filter(([r]) => r).slice(0, n)
    .map(([r, words, f]) => { const c = changeText(r); return `${words} ${c === 'unchanged' ? 'held at' : c[0] === '+' ? 'rose to' : 'fell to'} ${(f || r.f)(r.last.value)}`; });
  const t = said.length > 1 ? said.slice(0, -1).join(', ') + ' and ' + said[said.length - 1] : said[0] || '';
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// Plain words for how large a change is.
export function sizeWords(z) {
  const a = Math.abs(z);
  return a >= 3 ? 'Very large' : a >= 2 ? 'Unusually large' : a >= 1 ? 'Larger than usual' : 'Normal';
}
