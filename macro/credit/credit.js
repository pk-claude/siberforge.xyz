// Credit page: what companies and households pay over Treasuries, how easy
// money is to get, and whether loans are going bad.
import { page, lede, releases, kpis, charts, score } from '/lib/desk.js';
import { F, reading } from '/lib/metrics.js';
import { fred, last, asof, pctile } from '/lib/sf-kit.js';
import { seriesFor } from '/lib/composite-scores.js';

page(async () => {
  const d = await fred([...new Set([...seriesFor('credit'), 'BAMLH0A0HYM2', 'BAMLC0A0CM', 'NFCIRISK', 'NFCICREDIT', 'NFCILEVERAGE', 'VIXCLS', 'DRCRELEXFACBS', 'DRALACBS', 'MORTGAGE30US', 'DGS10', 'SP500'])], '1980-01-01');
  const bp = F.bp, baa = reading('baa', d), hy = reading('hy', d), nf = reading('nfci', d), rl = reading('real10', d), vx = reading('vix', d);
  const pb = pctile(d.BAA10Y), pr = pctile(d.DFII10), easy = nf.last.value < 0;
  const spreadWord = pb < 25 ? 'Lenders are asking for little extra yield' : pb < 75 ? 'Credit spreads are near normal' : 'Credit is under stress';
  lede({
    lede: `${spreadWord}${pr >= 75 ? ', even with real interest rates high' : easy ? ', and money is easy to get' : ', and conditions are tight'}.`,
    body: `Baa-rated companies pay <b>${bp(baa.last.value)}</b> over the 10-year Treasury, lower than ${100 - pb}% of the last 20 years. High-yield borrowers pay <b>${bp(hy.last.value)}</b>${hy.yearAgo ? `, against ${bp(hy.yearAgo.value)} a year ago` : ''}. The Chicago Fed&rsquo;s index of 105 financial measures is ${F.num(2)(nf.last.value)}, ${easy ? 'looser' : 'tighter'} than its average since 1971. The 10-year real yield is <b>${F.pct(2)(rl.last.value)}</b>, higher than ${pr}% of the last 20 years, so the cost of money comes from Treasuries and not from fear of default.`.replace(/, so the cost of money comes[^.]*/, m => (pr >= 75 && pb < 50 ? m : '')),
  });
  kpis('kpis', ['baa', 'hy', 'ig', 'nfci', 'vix', 'real10'], d);
  await releases('releases', ['Fed decision', 'Mortgage Rates', 'CC Delinquency']);
  const b = a => a.map(o => ({ date: o.date, value: o.value * 100 })), B = F.num(0, ' bp'), spread = b(asof(d.MORTGAGE30US, d.DGS10, (m, t) => m - t));
  await charts('charts', [
    { title: 'Corporate spreads', unit: 'Yield over the 10-year Treasury, basis points', f: B, dec: 0, series: [{ name: 'Baa', data: b(d.BAA10Y) }, { name: 'Aaa', data: b(d.AAA10Y), c: 3 }], note: 'Baa is the lowest investment grade. The gap to Aaa is the price of default risk.', src: 'Moody\u2019s' },
    { title: 'High-yield spread', unit: 'Junk bonds over Treasuries, basis points', f: B, dec: 0, series: [{ name: 'High yield', data: b(d.BAMLH0A0HYM2), c: 2 }], note: 'FRED carries only the last three years of this index.', src: 'ICE BofA' },
    { title: 'Investment-grade spread', unit: 'Over Treasuries, basis points', f: B, dec: 0, series: [{ name: 'Investment grade', data: b(d.BAMLC0A0CM) }], src: 'ICE BofA' },
    { title: 'Financial conditions', unit: 'Chicago Fed indexes; 0 is the average since 1971, higher is tighter', f: F.num(2), series: [{ name: 'NFCI', data: d.NFCI }, { name: 'Adjusted for the economy', data: d.ANFCI, c: 4 }], src: 'Chicago Fed' },
    { title: 'What drives conditions', unit: 'Parts of the NFCI', f: F.num(2), series: [{ name: 'Risk', data: d.NFCIRISK, c: 2 }, { name: 'Credit', data: d.NFCICREDIT, c: 1 }, { name: 'Leverage', data: d.NFCILEVERAGE, c: 3 }], src: 'Chicago Fed' },
    { title: 'Stock market volatility', unit: 'VIX: expected yearly swing of the S&amp;P 500 over the next 30 days', f: F.num(1), dec: 0, series: [{ name: 'VIX', data: d.VIXCLS }], src: 'Cboe' },
    { title: '10-year real yield', unit: 'Inflation-protected Treasury yield, %', f: F.pct(2), suf: '%', series: [{ name: 'Real yield', data: d.DFII10 }], src: 'Treasury' },
    { title: 'Mortgage spread', unit: '30-year mortgage over the 10-year Treasury, basis points', f: B, dec: 0, series: [{ name: 'Spread', data: spread }], src: 'Freddie Mac, Treasury' },
    { title: 'Bank loans 30+ days late', unit: '% of balances', f: F.pct(2), suf: '%', series: [{ name: 'Commercial property', data: d.DRCRELEXFACBS, c: 2 }, { name: 'All loans', data: d.DRALACBS }], src: 'Federal Reserve' },
  ]);
  await score('score', 'credit', d);
});
