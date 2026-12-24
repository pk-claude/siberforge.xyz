// New vs existing homes: which one buyers are choosing, what each costs, and
// how much of each is for sale. MSPUS and MSPNHSUS both cover NEW homes, so
// existing prices come from Case-Shiller (repeat sales of the same homes).
import { page, lede, releases, kpis, charts } from '/lib/desk.js';
import { F, avg, lvl, yoyM } from '/lib/metrics.js';
import { fred, last } from '/lib/sf-kit.js';
import { NAR_ANNUAL } from '/lib/nar-annual.js';

const EXISTING_2025 = 414400;             // NAR median price, all of 2025 (January 2026 release)
const mean = a => a.reduce((t, o) => t + o.value, 0) / a.length;
const year = (a, y) => a.filter(o => o.date.startsWith(y));

page(async () => {
  const d = await fred(['HSN1F', 'EXHOSLUSM495S', 'MSACSR', 'HOSSUPUSM673N', 'MSPUS', 'CSUSHPISA', 'MORTGAGE30US', 'HOUST', 'HOUST1F'], '1990-01-01');
  const share = (n, e) => n / (n + e) * 100, years = Object.keys(NAR_ANNUAL);
  const cats = [...years, '12 mo'], shares = years.map(y => share(mean(year(d.HSN1F, y)) / 1000, NAR_ANNUAL[y]));
  const now = share(mean(d.HSN1F.slice(-12)) / 1000, mean(d.EXHOSLUSM495S.slice(-12)) / 1e6); shares.push(now);
  const typical = shares.slice(0, -1).reduce((a, b) => a + b, 0) / years.length;
  const newYoy = last(yoy4(d.MSPUS)), oldYoy = last(yoyM(d.CSUSHPISA)), new25 = mean(year(d.MSPUS, '2025'));
  const supN = last(d.MSACSR), supE = last(d.HOSSUPUSM673N), pct = F.pct(1), dir = v => `${v >= 0 ? 'up' : 'down'} ${pct(Math.abs(v))}`;
  lede({
    lede: `New homes are ${F.num(0)(now)}% of home sales${now > typical + 1 ? `, against ${F.num(0)(typical)}% on average since 2000` : now < typical - 1 ? `, below the ${F.num(0)(typical)}% average since 2000` : ', about the average since 2000'}.`,
    body: `Owners with old, cheap mortgages are not listing, so buyers turn to builders. New homes used to cost clearly more than existing ones. In 2025 the two were level: the median new home averaged <b>${F.usd(0)(new25)}</b> and the median existing home <b>${F.usd(0)(EXISTING_2025)}</b>. Since then new-home prices are ${dir(newYoy.value)} from a year ago and existing-home prices are ${dir(oldYoy.value)}. Builders have <b>${F.num(1)(supN.value)} months</b> of homes to sell; for existing homes it is <b>${F.num(1)(supE.value)}</b>.`,
  });
  kpis('kpis', ['newhomes', 'existing', 'supply', 'starts', 'prices', 'mortgage'], d);
  await releases('releases', ['New Home Sales', 'Existing Sales', 'Case-Shiller', 'Housing Starts']);
  await charts('charts', [
    { title: 'New homes as a share of home sales', unit: '% of all home sales, by year; the last bar is the past 12 months', f: pct, suf: '%', cats, refs: [{ v: typical, label: `Average ${F.num(1)(typical)}%` }], series: [{ name: 'New homes', data: shares, type: 'bar' }], note: 'New sales are counted when the contract is signed, existing sales when the deal closes.', src: 'Census Bureau, NAR' },
    { title: 'New and existing home prices', unit: 'Start of the range = 100', f: F.num(1), rebase: true, series: [{ name: 'New homes', data: d.MSPUS }, { name: 'Existing homes', data: d.CSUSHPISA, c: 2 }], note: 'New is the median sale, so it falls when builders sell smaller homes. Existing tracks repeat sales of the same homes.', src: 'Census Bureau, S&amp;P Cotality' },
    { title: 'Homes for sale', unit: 'Months to sell the homes on the market', f: F.num(1), refs: [{ v: 6, label: 'Balanced: about 6' }], series: [{ name: 'New homes', data: d.MSACSR }, { name: 'Existing homes', data: d.HOSSUPUSM673N, c: 2 }], note: 'FRED may publish only the last 13 months of the existing-home series.', src: 'Census Bureau, NAR' },
    { title: 'New home sales and single-family starts', unit: 'Thousands, annual rate, 3-month average', f: F.k, suf: 'K', series: [{ name: 'Sales', data: avg(d.HSN1F, 3) }, { name: 'Starts', data: avg(d.HOUST1F, 3), c: 2 }], note: 'Starts running above sales add to builders&rsquo; unsold homes.', src: 'Census Bureau' },
  ], { cols: 2 });
});

function yoy4(a) { return a.slice(4).map((o, i) => ({ date: o.date, value: (o.value / a[i].value - 1) * 100 })); }
