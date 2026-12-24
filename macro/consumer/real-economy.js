// Consumer page: are incomes keeping up, are households still spending, and
// are they falling behind on debt.
import { page, lede, releases, kpis, charts, score } from '/lib/desk.js';
import { F, reading, avg, yoyM, real } from '/lib/metrics.js';
import { fred, last } from '/lib/sf-kit.js';
import { seriesFor, realWages } from '/lib/composite-scores.js';

page(async () => {
  const d = await fred([...new Set([...seriesFor('consumer'), 'PCE', 'PCEPI', 'DSPIC96', 'DRALACBS', 'DRSFRMACBS', 'REVOLSL', 'RRSFS', 'ECOMPCTSA'])], '1980-01-01');
  const pct = F.pct(1), sp = reading('spending', d), inc = reading('income', d), sv = reading('saving', d), rw = reading('realwages', d), cc = reading('ccdelinq', d), ds = reading('debtserv', d);
  const s19 = d.PSAVERT.filter(o => o.date.startsWith('2019')), sv19 = s19.reduce((a, o) => a + o.value, 0) / s19.length;
  const spendOn = sp.last.value >= 2 ? 'Households are still spending' : sp.last.value >= 0.75 ? 'Household spending is growing slowly' : 'Household spending has stalled';
  const lag = inc.last.value < sp.last.value - 0.3;
  const ccDir = cc.yearAgo ? cc.last.value - cc.yearAgo.value : 0;
  lede({
    lede: `${spendOn}${lag ? ', and faster than their incomes are growing' : ', and incomes are keeping up'}.`,
    body: `After inflation, consumer spending is up <b>${pct(sp.last.value)}</b> from a year ago and disposable income is ${inc.last.value >= 0 ? 'up' : 'down'} <b>${pct(Math.abs(inc.last.value))}</b>. ${lag ? `The gap comes out of saving: households keep <b>${pct(sv.last.value)}</b> of income, against ${pct(sv19)} in 2019.` : `Households save ${pct(sv.last.value)} of income, against ${pct(sv19)} in 2019.`} Hourly pay is ${rw.last.value >= 0 ? 'rising faster than prices' : 'falling behind prices'} by ${F.num(1)(Math.abs(rw.last.value))} points. Credit-card delinquency is <b>${F.pct(2)(cc.last.value)}</b>, ${Math.abs(ccDir) < 0.05 ? 'about the same as' : ccDir < 0 ? 'lower than' : 'higher than'} a year ago, and required debt payments take ${pct(ds.last.value)} of income.`,
  });
  kpis('kpis', ['spending', 'income', 'realwages', 'saving', 'ccdelinq', 'sentiment'], d);
  await releases('releases', ['PCE', 'Retail Sales', 'Employment', 'CC Delinquency']);
  await charts('charts', [
    { title: 'Spending and income', unit: '% change from a year ago, after inflation', f: pct, suf: '%', series: [{ name: 'Consumer spending', data: yoyM(real(d.PCE, d.PCEPI)) }, { name: 'Disposable income', data: yoyM(d.DSPIC96), c: 2 }],
      trimTo: '2022-05-31', note: 'When spending grows faster than income, the difference comes from saving or borrowing.', src: 'BEA' },
    { title: 'Real wages', unit: 'Hourly earnings growth minus CPI inflation, points', f: F.chg(1), series: [{ name: 'Real wages', data: realWages(d) }], note: 'Above 0, an hour of work buys more than it did a year ago.', src: 'BLS' },
    { title: 'Saving rate', unit: '% of after-tax income', f: pct, suf: '%', refs: [{ v: sv19, label: `2019 average ${pct(sv19)}` }], series: [{ name: 'Saving', data: d.PSAVERT }], src: 'BEA' },
    { title: 'Real retail sales', unit: '% change from a year ago, after inflation, 3-month average', f: pct, suf: '%', series: [{ name: 'Retail sales', data: yoyM(avg(d.RRSFS, 3)) }], src: 'Census Bureau, St. Louis Fed' },
    { title: 'Consumer sentiment', unit: 'Index, 1966 = 100', f: F.num(1), dec: 0, series: [{ name: 'Sentiment', data: d.UMCSENT }], note: 'Low since 2022 while spending kept growing. Read it as mood, not as a forecast.', src: 'University of Michigan' },
    { title: 'Online share of retail', unit: '% of retail sales', f: pct, suf: '%', series: [{ name: 'E-commerce', data: d.ECOMPCTSA }], src: 'Census Bureau' },
    { title: 'Loans 30+ days late', unit: '% of balances at banks', f: F.pct(2), suf: '%', series: [{ name: 'Credit cards', data: d.DRCCLACBS, c: 2 }, { name: 'Home mortgages', data: d.DRSFRMACBS }, { name: 'All loans', data: d.DRALACBS, c: 'ref' }], src: 'Federal Reserve' },
    { title: 'Card and revolving debt', unit: '% change from a year ago', f: pct, suf: '%', series: [{ name: 'Balances', data: yoyM(d.REVOLSL) }], src: 'Federal Reserve' },
    { title: 'Debt payments', unit: 'Required payments, % of after-tax income', f: pct, suf: '%', series: [{ name: 'Debt service', data: d.TDSP }], note: 'It peaked near 16% before the 2008 crisis.', src: 'Federal Reserve' },
  ]);
  await score('score', 'consumer', d);
});
