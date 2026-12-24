// Inflation page: how far from 2%, which way it is moving, how broad it is,
// and whether anyone expects it to last.
import { page, lede, releases, kpis, charts, score } from '/lib/desk.js';
import { F, reading, avg, yoyM, annualized } from '/lib/metrics.js';
import { fred, last, at, addDays, pctile } from '/lib/sf-kit.js';
import { seriesFor, shelterIndex } from '/lib/composite-scores.js';
import { inflationVsGoal } from '/macro/state-core.js';

page(async () => {
  const d = await fred([...new Set([...seriesFor('inflation'), 'CPIAUCSL', 'PCEPI', 'PCEPILFE', 'COREFLEXCPIM159SFRBATL', 'T5YIE', 'T10YIE', 'MICH', 'OPHNFB', 'GASREGW'])], '1980-01-01');
  const pct = F.pct(1), v = inflationVsGoal(d), core = reading('corepce', d), head = reading('pce', d), sh = reading('shelter', d), fw = reading('fwd5y5y', d), wg = reading('wages', d);
  // The wage growth that fits 2% inflation: 2% plus the 5-year trend in output per hour.
  const lp = last(d.OPHNFB), p5 = at(d.OPHNFB, addDays(lp.date, -1826)), prod = (Math.pow(lp.value / p5.value, 1 / 5) - 1) * 100, fit = 2 + prod;
  const rank = Math.round((pctile(d.T5YIE) + pctile(d.T10YIE)) / 2), calm = [d.T5YIE, d.T10YIE].every(s => { const p = pctile(s); return p >= 10 && p <= 90; });
  const level = v.gap > 1 ? 'well above' : v.gap > 0.4 ? 'above' : v.gap > -0.3 ? 'close to' : 'below';
  lede({
    lede: `Inflation is ${level} the Fed&rsquo;s 2% goal${v.dir === 'rising' ? ' and picking up' : v.dir === 'easing' ? (v.gap > 0.4 ? ', but easing' : ' and easing') : v.gap > 0.4 ? ' and not coming down' : ' and steady'}.`,
    body: `Core PCE prices, the Fed&rsquo;s guide to the trend, are up <b>${pct(v.core12)}</b> from a year ago and have run at <b>${pct(v.core3)}</b> over the last three months. Headline PCE is ${pct(head.last.value)}. Shelter, the largest part of the CPI, is rising ${pct(sh.last.value)}. Pay is up ${pct(wg.last.value)}, ${wg.last.value > fit + 0.3 ? 'more than' : wg.last.value < fit - 0.3 ? 'less than' : 'about'} the ${pct(fit)} that would fit 2% inflation, so ${wg.last.value > fit + 0.3 ? 'wages are adding to it' : 'wages are not the source'}. ${calm ? `Bond markets still expect inflation to come back: the 5-year rate starting five years from now is ${F.pct(2)(fw.last.value)}.` : `Bond-market expectations are ${rank > 50 ? 'above' : 'below'} their usual range, at ${F.pct(2)(fw.last.value)} for years 5 to 10.`}`,
  });
  kpis('kpis', ['corepce', 'corepce3', 'pce', 'cpi', 'shelter', 'fwd5y5y'], d);
  await releases('releases', ['CPI', 'PCE', 'Sticky CPI', 'Employment']);
  const goal = [{ v: 2, label: 'Fed goal 2%' }];
  await charts('charts', [
    { title: 'PCE inflation', unit: '% change from a year ago; the index the Fed targets', f: pct, suf: '%', refs: goal, series: [{ name: 'Core', data: yoyM(d.PCEPILFE) }, { name: 'Headline', data: yoyM(d.PCEPI), c: 2 }], src: 'BEA' },
    { title: 'CPI inflation', unit: '% change from a year ago', f: pct, suf: '%', series: [{ name: 'Core', data: yoyM(d.CPILFESL) }, { name: 'Headline', data: yoyM(d.CPIAUCSL), c: 2 }], src: 'BLS' },
    { title: 'Core PCE, recent pace', unit: 'Annual rate', f: pct, suf: '%', refs: goal, series: [{ name: 'Last 3 months', data: annualized(d.PCEPILFE, 3), c: 4 }, { name: 'Last 6 months', data: annualized(d.PCEPILFE, 6) }],
      note: `The short rates lead the yearly one. ${v.core3 > v.core12 + 0.3 ? 'They are above it now, so the yearly rate is likely to rise.' : v.core3 < v.core12 - 0.3 ? 'They are below it now, so the yearly rate is likely to fall.' : 'They are close to it now, so the yearly rate has little reason to move.'}`, src: 'BEA' },
    { title: 'Sticky and flexible prices', unit: 'Core CPI, % change from a year ago', f: pct, suf: '%', series: [{ name: 'Sticky', data: d.CORESTICKM159SFRBATL }, { name: 'Flexible', data: d.COREFLEXCPIM159SFRBATL, c: 2 }],
      note: 'Sticky prices, such as rent and insurance, change rarely. When they rise, inflation tends to last.', src: 'Atlanta Fed' },
    { title: 'Shelter', unit: '% change from a year ago', f: pct, suf: '%', series: [{ name: 'Shelter CPI', data: yoyM(shelterIndex(d)) }, { name: 'Core CPI', data: yoyM(d.CPILFESL), c: 'ref' }], src: 'BLS' },
    { title: 'Pay growth', unit: 'Average hourly earnings, % change from a year ago', f: pct, suf: '%', refs: [{ v: fit, label: `Fits 2% inflation: ${pct(fit)}` }], series: [{ name: 'Hourly earnings', data: yoyM(d.CES0500000003) }],
      note: `The line is 2% plus the five-year trend in productivity, ${pct(prod)}.`, src: 'BLS' },
    { title: 'What bond markets expect', unit: 'Average yearly inflation priced into Treasuries, %', f: F.pct(2), suf: '%', series: [{ name: 'Next 5 years', data: d.T5YIE }, { name: 'Next 10 years', data: d.T10YIE, c: 3 }, { name: 'Years 5 to 10', data: d.T5YIFR, c: 4 }], src: 'Federal Reserve' },
    { title: 'What households expect', unit: 'Inflation over the next 12 months, %', f: pct, suf: '%', series: [{ name: 'Survey median', data: d.MICH }], src: 'University of Michigan' },
    { title: 'Gasoline', unit: 'Regular, dollars a gallon', f: F.usd(2), pre: '$', series: [{ name: 'Pump price', data: d.GASREGW }], note: 'The price households notice most, and a driver of the survey next to it.', src: 'EIA' },
  ]);
  await score('score', 'inflation', d);
});
