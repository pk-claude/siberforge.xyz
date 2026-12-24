// Global markets page: the dollar, currencies, stock markets abroad, foreign
// interest rates and commodities.
import { page, lede, kpis, charts, quotes, shortDay } from '/lib/desk.js';
import { F } from '/lib/metrics.js';
import { fred, prices, last, at, change, ytd, pctile, combine } from '/lib/sf-kit.js';

// [id, name, is the quote dollars per unit?, decimals]
const FX = [['DEXUSEU', 'Euro', true, 3], ['DEXUSUK', 'British pound', true, 3], ['DEXJPUS', 'Japanese yen', false, 1], ['DEXCHUS', 'Chinese yuan', false, 3], ['DEXCAUS', 'Canadian dollar', false, 3], ['DEXMXUS', 'Mexican peso', false, 2]];
const EQ = [['SPY', 'United States (SPY)'], ['EFA', 'Developed markets outside the US (EFA)'], ['EEM', 'Emerging markets (EEM)'], ['EWJ', 'Japan (EWJ)'], ['EWG', 'Germany (EWG)'], ['EWU', 'United Kingdom (EWU)'], ['FXI', 'China, large companies (FXI)'], ['INDA', 'India (INDA)'], ['EWY', 'South Korea (EWY)'], ['EWZ', 'Brazil (EWZ)']];
const CMD = [['GLD', 'Gold (GLD)'], ['CPER', 'Copper (CPER)'], ['DBC', 'Broad commodities (DBC)']];

page(async () => {
  const [d, px] = await Promise.all([fred(['DTWEXBGS', ...FX.map(f => f[0]), 'ECBDFR', 'DFF', 'DGS10', 'IRLTLT01DEM156N', 'IRLTLT01JPM156N', 'IRLTLT01GBM156N', 'DCOILWTICO', 'DCOILBRENTEU', 'DHHNGSP', 'PCOPPUSDM'], '1995-01-01'), prices([...EQ, ...CMD].map(s => s[0]), 10)]);
  const p2 = F.pct(2), usd = d.DTWEXBGS, u3 = change(usd, 91), rank = pctile(usd, 20), oil = last(d.DCOILWTICO), oy = change(d.DCOILWTICO, 365), brent = last(d.DCOILBRENTEU), spy = px.SPY, efa = px.EFA, au = px.GLD, rel = spy && efa ? change(efa, 365) - change(spy, 365) : null;
  const us10 = monthlyMean(d.DGS10), de = last(d.IRLTLT01DEM156N), usm = at(us10, de.date), uy = ytd(usd), day = o => shortDay(o.date).replace(/^\w+, /, '');
  lede({
    lede: `The dollar is ${Math.abs(u3) < 1 ? 'little changed' : `${u3 > 0 ? 'up' : 'down'} ${F.pct(1)(Math.abs(u3))}`} over three months and ${rank >= 90 ? 'near the top of' : rank <= 10 ? 'near the bottom of' : rank > 60 ? 'in the upper part of' : rank < 40 ? 'in the lower part of' : 'in the middle of'} its 20-year range. WTI crude is $${oil.value.toFixed(0)}.`,
    body: `The Fed&rsquo;s broad dollar index is ${uy >= 0 ? 'up' : 'down'} ${F.pct(1)(Math.abs(uy))} this year. ${rel == null ? '' : `Stocks in developed markets outside the US have ${rel >= 0 ? 'beaten' : 'trailed'} the S&amp;P 500 by <b>${F.num(1)(Math.abs(rel))} points</b> over a year, in dollars. `}US crude is ${oy >= 0 ? 'up' : 'down'} ${F.pct(0)(Math.abs(oy))} from a year ago${au ? `, and gold is ${change(au, 365) >= 0 ? 'up' : 'down'} ${F.pct(0)(Math.abs(change(au, 365)))}` : ''}. The 10-year Treasury paid <b>${F.num(1)(usm.value - de.value)} points</b> more than the German one in ${new Date(de.date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' })}, and the Fed&rsquo;s rate is ${F.num(1)(last(d.DFF).value - last(d.ECBDFR).value)} points above the European Central Bank&rsquo;s.`,
  });
  const K = (name, a, f, title) => ({ name, title, val: f(last(a).value), series: a, when: day(last(a)), meta: `<span>1 month <b>${F.spct(1)(change(a, 30))}</b></span><span>1 year <b>${F.spct(1)(change(a, 365))}</b></span>` });
  kpis('kpis', [K('Dollar, broad', usd, F.num(1), 'Trade-weighted index, 2006 = 100'), K('Dollars per euro', d.DEXUSEU, F.num(3)), K('Yen per dollar', d.DEXJPUS, F.num(1)), K('WTI oil, spot', d.DCOILWTICO, F.usd(2)), K('Brent oil, spot', d.DCOILBRENTEU, F.usd(2)), K('Natural gas, US', d.DHHNGSP, F.usd(2), 'Henry Hub, dollars per million BTU')], d);

  const none = 'Prices did not load. Try again in a few minutes.';
  await charts('charts', [
    { title: 'The dollar', unit: 'Against 26 trading partners, 2006 = 100', f: F.num(1), dec: 0, series: [{ name: 'Broad dollar', data: usd }], src: 'Federal Reserve' },
    { title: 'Euro', unit: 'Dollars per euro; up = stronger euro', f: F.num(3), series: [{ name: 'Euro', data: d.DEXUSEU, c: 3 }], src: 'Federal Reserve' },
    { title: 'Yen', unit: 'Yen per dollar; up = weaker yen', f: F.num(1), dec: 0, series: [{ name: 'Yen', data: d.DEXJPUS, c: 2 }], src: 'Federal Reserve' },
    { title: 'Stock markets', unit: 'Total return in dollars, start of the range = 100', f: F.num(0), dec: 0, rebase: true, series: [{ name: 'US', data: px.SPY, c: 1 }, { name: 'Other developed', data: px.EFA, c: 3 }, { name: 'Emerging', data: px.EEM, c: 2 }], src: 'Yahoo Finance (SPY, EFA, EEM)', empty: none },
    { title: '10-year government yields', unit: '%, monthly', f: p2, suf: '%', series: [{ name: 'US', data: us10, c: 1 }, { name: 'UK', data: d.IRLTLT01GBM156N, c: 4 }, { name: 'Germany', data: d.IRLTLT01DEM156N, c: 3 }, { name: 'Japan', data: d.IRLTLT01JPM156N, c: 2 }], note: 'Higher yields in Japan can draw Japanese savings home from US bonds.', src: 'Treasury, OECD' },
    { title: 'Central bank rates', unit: '%', f: p2, suf: '%', series: [{ name: 'Fed funds', data: d.DFF, c: 1, step: true }, { name: 'European Central Bank', data: d.ECBDFR, c: 3, step: true }], src: 'Federal Reserve, ECB' },
    { title: 'Oil', unit: 'Spot price, dollars a barrel', f: F.usd(2), pre: '$', dec: 0, series: [{ name: 'WTI (US)', data: d.DCOILWTICO, c: 1 }, { name: 'Brent (world)', data: d.DCOILBRENTEU, c: 2 }], src: 'EIA' },
    { title: 'Copper', unit: 'Dollars a tonne, monthly average', f: F.usd(0), pre: '$', dec: 0, series: [{ name: 'Copper', data: d.PCOPPUSDM, c: 4 }], note: 'Used in building, power and cars, so it tends to follow world industry.', src: 'IMF' },
    { title: 'Copper against gold', unit: 'Copper fund over gold fund, start of the range = 100', f: F.num(1), dec: 0, rebase: true, series: [{ name: 'Copper / gold', data: combine(px.CPER || [], px.GLD || [], (a, b) => a / b) }], note: 'Rising means investors favour growth over safety. It often moves with the 10-year yield.', src: 'Yahoo Finance (CPER, GLD)', empty: none },
  ]);

  // Every currency is shown the usual way round, but its returns are always
  // the change in what it is worth in dollars, so plus means it gained.
  const fx = Object.fromEntries(FX.map(([id, , direct]) => [id, direct ? d[id] : d[id].map(o => ({ date: o.date, value: 1 / o.value }))]));
  await quotes('fx', { title: 'Currencies against the dollar', note: 'plus = the currency gained on the dollar', data: fx, items: FX.map(([id, n, direct, dec]) => [id, `${n}<span class="dk-sub">${direct ? 'dollars per unit' : 'per dollar'}</span>`, null, v => F.num(dec)(direct ? v : 1 / v)]) });
  await quotes('equities', { title: 'Stock markets', note: 'US-listed funds, in dollars, dividends included', data: px, items: EQ });
  await quotes('commodities', { title: 'Commodities', note: 'funds; the oil and gas spot prices from EIA run a day or two behind', data: { ...px, WTI: d.DCOILWTICO, BRENT: d.DCOILBRENTEU, GAS: d.DHHNGSP }, items: [['WTI', 'Crude oil, US (WTI)', null, F.usd(2)], ['BRENT', 'Crude oil, world (Brent)', null, F.usd(2)], ['GAS', 'Natural gas, US (Henry Hub)', null, F.usd(2)], ...CMD] });
});

function monthlyMean(a) { const m = new Map(); for (const o of a) { const k = o.date.slice(0, 7) + '-01', e = m.get(k) || [0, 0]; e[0] += o.value; e[1]++; m.set(k, e); } return [...m].map(([date, [t, n]]) => ({ date, value: t / n })); }
