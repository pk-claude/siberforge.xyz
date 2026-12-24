// Housing page: building, selling, prices, what a mortgage costs against
// income, and how housing-related companies trade.
import { page, lede, releases, kpis, charts, score, quotes } from '/lib/desk.js';
import { F, reading, avg, lvl, yoyM, period } from '/lib/metrics.js';
import { fred, last, at, asof, prices } from '/lib/sf-kit.js';
import { seriesFor } from '/lib/composite-scores.js';

// Monthly principal and interest on $1 borrowed for 30 years.
const pay = rate => { const r = rate / 1200, n = 360; return r * (1 + r) ** n / ((1 + r) ** n - 1); };

// Payment on the median new home (20% down, 30-year fixed) as a share of
// median household income. The Census income figure is annual and up to two
// years old, so later months grow it with average hourly earnings.
function paymentShare(d) {
  const inc = d.MEHOINUSA646N || [], ahe = d.CES0500000003 || [], li = last(inc); if (!li) return [];
  const yr = li.date.slice(0, 4), a = ahe.filter(o => o.date.startsWith(yr)), base = a.reduce((t, o) => t + o.value, 0) / a.length;
  const byYear = new Map(inc.map(o => [o.date.slice(0, 4), o.value]));
  const income = date => { const y = date.slice(0, 4); if (y > yr) { const w = at(ahe, date); return w && base ? li.value * w.value / base : li.value; } return byYear.get(y); };
  const months = new Map(); for (const o of d.MORTGAGE30US) months.set(o.date.slice(0, 7) + '-01', o.value);
  return [...months].map(([date, rate]) => { const p = at(d.MSPUS, date), i = income(date); return p && i ? { date, value: p.value * 0.8 * pay(rate) / (i / 12) * 100 } : null; }).filter(Boolean);
}

page(async () => {
  const d = await fred([...new Set([...seriesFor('housing'), 'HOUST', 'HSN1F', 'EXHOSLUSM495S', 'DGS10', 'MSPUS', 'MEHOINUSA646N', 'CES0500000003', 'RRVRUSQ156N', 'RHVRUSQ156N', 'MRTSSM444USS', 'WPU081'])], '1980-01-01');
  const pct = F.pct(1), mg = reading('mortgage', d), st = reading('starts', d), nh = reading('newhomes', d), ex = reading('existing', d), hp = reading('prices', d), sup = reading('supply', d);
  const share = paymentShare(d), sh = last(share), sh19 = share.filter(o => o.date.startsWith('2019')), s19 = sh19.reduce((a, o) => a + o.value, 0) / sh19.length;
  const p1 = last(yoyM(avg(d.PERMIT, 3))), n1 = last(yoyM(avg(d.HSN1F, 3)));
  const spread = asof(d.MORTGAGE30US, d.DGS10, (m, t) => m - t);
  const act = (p1.value + n1.value) / 2, word = act < -10 ? 'Housing is contracting' : act < -3 ? 'Housing is slowing' : act <= 3 ? 'Housing is flat' : 'Housing is recovering';
  const heavy = sh.value > s19 * 1.2, chg = v => `${v >= 0 ? 'up' : 'down'} ${pct(Math.abs(v))}`;
  lede({
    lede: `${word}${heavy ? `, held back by a ${F.pct(2)(mg.last.value)} mortgage rate` : ''}.`,
    body: `A 30-year mortgage costs <b>${F.pct(2)(mg.last.value)}</b>${mg.yearAgo ? `, against ${F.pct(2)(mg.yearAgo.value)} a year ago` : ''}. At that rate the payment on the median new home takes <b>${F.num(0)(sh.value)}%</b> of the median household&rsquo;s income, against ${F.num(0)(s19)}% in 2019; lenders have long treated 28% as the limit. Over three months, permits are ${chg(p1.value)} from a year ago and new home sales are ${chg(n1.value)}. Builders have <b>${F.num(1)(sup.last.value)} months</b> of new homes to sell, where about six is balanced. National prices are ${chg(hp.last.value)} from a year ago.`,
  });
  kpis('kpis', ['mortgage', 'permits', 'starts', 'newhomes', 'existing', 'prices'], d);
  await releases('releases', ['Mortgage Rates', 'Housing Starts', 'New Home Sales', 'Case-Shiller']);
  await charts('charts', [
    { title: 'Permits and starts', unit: 'Thousands of homes, annual rate, 3-month average', f: F.k, suf: 'K', series: [{ name: 'Permits', data: avg(d.PERMIT, 3) }, { name: 'Starts', data: avg(d.HOUST, 3), c: 2 }], note: 'Permits come first and are the better guide to what gets built.', src: 'Census Bureau' },
    { title: 'New home sales', unit: 'Thousands, annual rate, 3-month average', f: F.k, suf: 'K', series: [{ name: 'New homes', data: avg(d.HSN1F, 3) }], src: 'Census Bureau' },
    { title: 'Supply of new homes', unit: 'Months to sell the homes on the market', f: F.num(1), refs: [{ v: 6, label: 'Balanced: about 6' }], series: [{ name: 'Supply', data: d.MSACSR }], src: 'Census Bureau' },
    { title: 'Mortgage rate and the 10-year Treasury', unit: '%', f: F.pct(2), suf: '%', series: [{ name: '30-year mortgage', data: d.MORTGAGE30US, c: 2 }, { name: '10-year Treasury', data: d.DGS10 }], note: `The gap is ${F.num(2)(last(spread).value)} points, against about 1.7 on average before 2022.`, src: 'Freddie Mac, Treasury' },
    { title: 'What a new mortgage takes from income', unit: 'Payment on the median new home, % of median household income', f: F.pct(0), suf: '%', refs: [{ v: 28, label: 'Lenders\u2019 usual limit 28%' }], series: [{ name: 'Payment share', data: share }], note: 'Assumes 20% down and a 30-year loan. Excludes taxes and insurance.', src: 'Census Bureau, Freddie Mac, BLS; Siberforge calculation' },
    { title: 'Home prices', unit: 'Case-Shiller national index, % change from a year ago', f: pct, suf: '%', series: [{ name: 'Prices', data: yoyM(d.CSUSHPISA) }], note: 'Published two months late, and each month is a three-month average.', src: 'S&amp;P Cotality' },
    { title: 'Home improvement store sales', unit: 'Building material and garden stores, % change from a year ago, 3-month average', f: pct, suf: '%', series: [{ name: 'Sales', data: yoyM(avg(d.MRTSSM444USS, 3)) }], src: 'Census Bureau' },
    { title: 'Vacant homes', unit: '% vacant', f: pct, suf: '%', series: [{ name: 'Rentals', data: d.RRVRUSQ156N, c: 2 }, { name: 'Owner homes', data: d.RHVRUSQ156N }], src: 'Census Bureau' },
    { title: 'Lumber and wood prices', unit: 'Producer price index, % change from a year ago', f: pct, suf: '%', series: [{ name: 'Lumber', data: yoyM(d.WPU081) }], src: 'BLS' },
  ]);
  await score('score', 'housing', d);
  await quotes('stocks', { title: 'Housing stocks', items: [['HD', 'Home Depot'], ['LOW', 'Lowe\u2019s'], ['BLDR', 'Builders FirstSource'], ['ITB', 'Home builders (ITB)'], ['XHB', 'Builders and suppliers (XHB)'], ['WOOD', 'Timber (WOOD)'], ['SPY', 'S&amp;P 500 (SPY)']] });
});
