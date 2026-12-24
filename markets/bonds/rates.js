// Bonds page: Treasury yields, the curve, spreads, volatility, and whether
// bonds still offset losses in stocks.
import { page, lede, kpis, charts, quotes } from '/lib/desk.js';
import { F, reading, lvl } from '/lib/metrics.js';
import { fred, prices, last, at, addDays, combine, change } from '/lib/sf-kit.js';
import { CURVE_IDS, curveChart } from '/macro/policy/curve.js';
import { dailyToMonthEnd } from '/macro/regime/regime-returns.js';

const FUNDS = [['AGG', 'US investment-grade bonds (AGG)'], ['BIL', 'Treasury bills (BIL)'], ['SHY', 'Treasuries, 1 to 3 years (SHY)'], ['IEF', 'Treasuries, 7 to 10 years (IEF)'], ['TLT', 'Treasuries, 20 years and longer (TLT)'], ['TIP', 'Inflation-protected Treasuries (TIP)'], ['LQD', 'Investment-grade corporates (LQD)'], ['HYG', 'High-yield corporates (HYG)'], ['MUB', 'Municipal bonds (MUB)']];
const monthly = closes => { const m = [...dailyToMonthEnd(closes || []).values()], o = []; for (let i = 1; i < m.length; i++) o.push({ date: m[i].date.slice(0, 7) + '-01', value: m[i].value / m[i - 1].value - 1 }); return o; };
const corr = p => { const n = p.length, mx = p.reduce((t, q) => t + q[0], 0) / n, my = p.reduce((t, q) => t + q[1], 0) / n; let a = 0, b = 0, c = 0; p.forEach(([x, y]) => { a += (x - mx) * (y - my); b += (x - mx) ** 2; c += (y - my) ** 2; }); return a / Math.sqrt(b * c); };

page(async () => {
  const [d, px] = await Promise.all([fred([...CURVE_IDS, 'DFII5', 'DFII10', 'DFII30', 'T5YIE', 'T10YIE', 'T5YIFR', 'THREEFYTP10', 'T10Y2Y', 'T10Y3M', 'BAA10Y', 'BAMLH0A0HYM2', 'BAMLC0A0CM'], '1985-01-01'), prices(['SPY', ...FUNDS.map(f => f[0])], 30)]);
  const p2 = F.pct(2), bp = a => lvl(a, 100), B = F.num(0, ' bp'), y10 = reading('y10', d), y2 = reading('y2', d), hy = reading('hy', d), baa = reading('baa', d), real = reading('real10', d), tp = last(d.THREEFYTP10);
  // 24-month correlation of monthly returns, S&P 500 and 7-10 year Treasuries.
  const pairs = combine(monthly(px.SPY), monthly(px.IEF), (a, b) => [a, b]), sb = pairs.map((o, i) => (i >= 23 ? { date: o.date, value: corr(pairs.slice(i - 23, i + 1).map(q => q.value)) } : null)).filter(Boolean), c = last(sb);
  // Yearly pace of the 10-year's daily moves over the last 30 trading days.
  const dy = d.DGS10.slice(1).map((o, i) => (o.value - d.DGS10[i].value) * 100), vol = []; for (let i = 29; i < dy.length; i++) { const w = dy.slice(i - 29, i + 1), m = w.reduce((t, x) => t + x, 0) / 30; vol.push({ date: d.DGS10[i + 1].date, value: Math.sqrt(w.reduce((t, x) => t + (x - m) ** 2, 0) / 29 * 252) }); }
  const chg = y10.yearAgo ? (y10.last.value - y10.yearAgo.value) * 100 : 0, slope = last(d.T10Y2Y).value * 100, tight = baa.pct < 25 ? 'low' : baa.pct > 75 ? 'high' : 'about normal';
  lede({
    lede: `The 10-year Treasury yields ${p2(y10.last.value)}, ${Math.abs(chg) < 10 ? 'little changed from' : `${chg > 0 ? 'up' : 'down'} ${F.num(0)(Math.abs(chg))} basis points from`} a year ago, and the extra yield on corporate bonds is ${tight}.`,
    body: `The curve is ${slope < 0 ? 'inverted' : slope < 50 ? 'nearly flat' : 'upward sloping'}: the 10-year is <b>${B(slope)}</b> ${slope < 0 ? 'under' : 'over'} the 2-year. After expected inflation the 10-year yields <b>${p2(real.last.value)}</b>. Baa corporate bonds pay ${B(baa.last.value * 100)} over Treasuries, higher than ${baa.pct}% of the last ten years, and junk bonds pay ${B(hy.last.value * 100)}. ${c ? `Over the last two years stocks and Treasuries have moved ${c.value > 0.2 ? 'together' : c.value < -0.2 ? 'in opposite directions' : 'independently'} (a correlation of <b>${F.num(2)(c.value)}</b>), so Treasuries ${c.value > 0.2 ? 'have not cushioned stock losses' : c.value < -0.2 ? 'have cushioned stock losses' : 'have been a weak cushion for stock losses'}.` : ''}`,
  });
  kpis('kpis', ['y2', 'y10', 'y30', 'real10', 'baa', 'hy'], d);
  await charts('charts', [
    { title: 'Treasury yields', unit: '%', f: p2, suf: '%', series: [{ name: '2-year', data: d.DGS2, c: 4 }, { name: '10-year', data: d.DGS10, c: 1 }, { name: '30-year', data: d.DGS30, c: 3 }], src: 'Treasury' },
    curveChart(d),
    { title: 'Slope of the curve', unit: 'Basis points', f: B, dec: 0, series: [{ name: '10-year minus 2-year', data: bp(d.T10Y2Y) }, { name: '30-year minus 5-year', data: combine(d.DGS30, d.DGS5, (a, b) => (a - b) * 100), c: 3 }], note: 'Below 0 the curve is inverted.', src: 'Treasury' },
    { title: 'Yields after inflation', unit: 'Inflation-protected Treasury yields, %', f: p2, suf: '%', series: [{ name: '5-year', data: d.DFII5, c: 4 }, { name: '10-year', data: d.DFII10, c: 1 }, { name: '30-year', data: d.DFII30, c: 3 }], src: 'Treasury' },
    { title: 'Expected inflation', unit: 'Average yearly rate priced into Treasuries, %', f: p2, suf: '%', refs: [{ v: 2, label: 'Fed goal 2%', below: true }], series: [{ name: 'Next 5 years', data: d.T5YIE, c: 4 }, { name: 'Next 10 years', data: d.T10YIE, c: 1 }, { name: 'Years 5 to 10', data: d.T5YIFR, c: 3 }], src: 'Federal Reserve' },
    { title: 'Term premium', unit: 'Extra yield for holding a 10-year bond instead of rolling short ones, %', f: p2, suf: '%', series: [{ name: 'Term premium', data: d.THREEFYTP10 }], src: 'Federal Reserve (Kim-Wright model)' },
    { title: 'Corporate spreads', unit: 'Over Treasuries, basis points', f: B, dec: 0, series: [{ name: 'High yield', data: bp(d.BAMLH0A0HYM2), c: 2 }, { name: 'Investment grade', data: bp(d.BAMLC0A0CM), c: 1 }], note: 'FRED carries only the last three years of these indexes. The Credit page has longer ones.', src: 'ICE BofA' },
    { title: 'Do bonds offset stocks?', unit: 'Correlation of monthly returns over 24 months, S&amp;P 500 and 7 to 10-year Treasuries', f: F.num(2), min: -1, max: 1, series: [{ name: 'Correlation', data: sb, c: 4 }], note: 'Below 0, Treasuries tend to rise when stocks fall. Above 0, they fall together, as in 2022.', src: 'Yahoo Finance (SPY, IEF); Siberforge calculation', empty: 'Prices did not load. Try again in a few minutes.' },
    { title: 'How much yields swing', unit: '10-year yield, yearly pace of daily moves over 30 days, basis points', f: B, dec: 0, series: [{ name: 'Volatility', data: vol }], note: 'Actual past moves. The MOVE index, which uses option prices, is not on FRED.', src: 'Treasury; Siberforge calculation' },
  ]);
  await quotes('funds', { title: 'Bond funds', note: 'returns include interest', data: px, items: FUNDS });
});
