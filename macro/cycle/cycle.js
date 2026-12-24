// Recession risk page: the odds a year out, whether one has started, and the
// series that have turned first. Opens on 20 years, because a recession
// signal means nothing without the last two recessions in view.
import { page, lede, releases, kpis, charts, score } from '/lib/desk.js';
import { F, reading } from '/lib/metrics.js';
import { fred, last, at, addDays } from '/lib/sf-kit.js';
import { seriesFor, termSpreadProbit } from '/lib/composite-scores.js';

page(async () => {
  const d = await fred([...new Set([...seriesFor('cycle'), 'RECPROUSM156N', 'T10Y2Y', 'CFNAIMA3', 'USREC', 'UNRATE'])], '1970-01-01');
  const odds = termSpreadProbit(d.T10Y3M), o = last(odds), cp = last(d.RECPROUSM156N), s = reading('sahm', d), cu = reading('curve310', d), baa = reading('baa', d), cf = reading('cfnai', d);
  const cy = []; for (let i = 52; i < d.IC4WSA.length; i++) cy.push({ date: d.IC4WSA[i].date, value: (d.IC4WSA[i].value / d.IC4WSA[i - 52].value - 1) * 100 });
  const c = last(cy), pct = F.pct(0);
  // Share of all months since 1970 that were recession months: the plain base rate.
  const near = d.USREC.reduce((a, r) => a + r.value, 0) / d.USREC.length * 100;
  const now = [s.last.value >= 0.5, cp.value >= 50, cf.last.value < -0.7].filter(Boolean).length;
  lede({
    lede: now >= 2 ? 'The data say a recession is under way.' : now === 1 ? 'One recession signal is on. The others are not.' : `No sign of a recession now, and the odds for the next year are ${o.value < 15 ? 'low' : o.value < 30 ? 'moderate' : 'high'}.`,
    body: `The yield curve puts the odds of a recession in 12 months at <b>${pct(o.value)}</b>; the US has spent ${pct(near)} of the time since 1970 in one. The model that dates recessions from jobs, income, sales and output gives a <b>${F.pct(1)(cp.value)}</b> chance that one has already begun. The Sahm rule reads ${F.num(2)(s.last.value)} against a trigger of 0.50, and jobless claims are ${c.value >= 0 ? 'up' : 'down'} ${pct(Math.abs(c.value))} from a year ago. All of these have been wrong before. The <a href="/macro/recession/">signal record</a> lists every hit and false alarm.`,
  });
  const K = (name, x, f, when, meta) => ({ name, val: f(last(x).value), series: x, when, meta });
  const mon = z => new Date(z + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  const ya = (x, f) => { const v = at(x, addDays(last(x).date, -364)); return v ? `<span>Year ago <b>${f(v.value)}</b></span>` : ''; };
  kpis('kpis', [K('Odds, next 12 months', odds, F.pct(1), mon(o.date), ya(odds, F.pct(1))), K('Odds, already in one', d.RECPROUSM156N, F.pct(1), mon(cp.date), ya(d.RECPROUSM156N, F.pct(1))), 'sahm', 'curve310', 'baa', 'cfnai'], d);
  await releases('releases', ['Employment', 'Jobless Claims', 'GDP', 'Ind. Production']);
  await charts('charts', [
    { title: 'Odds of a recession in 12 months', unit: 'From the 10-year minus 3-month yield spread, %', f: F.pct(1), suf: '%', dec: 0, zero: true, series: [{ name: 'Odds', data: odds }], note: 'It passed 30% before each of the last four recessions, and stayed above it through 2023 and 2024 without one.', src: 'Treasury; Estrella-Mishkin model' },
    { title: 'Odds that one has begun', unit: 'Smoothed probability from jobs, income, sales and output, %', f: F.pct(1), suf: '%', dec: 0, min: 0, max: 100, series: [{ name: 'Probability', data: d.RECPROUSM156N, c: 2 }], src: 'Chauvet and Piger, St. Louis Fed' },
    { title: 'Sahm rule', unit: 'Rise in the 3-month jobless rate above its 12-month low, points', f: F.num(2), refs: [{ v: 0.5, label: 'Recession signal 0.50' }], series: [{ name: 'Sahm rule', data: d.SAHMREALTIME }], src: 'St. Louis Fed, first-release data' },
    { title: 'Yield curve slope', unit: 'Basis points', f: F.num(0, ' bp'), dec: 0, series: [{ name: '10-year minus 3-month', data: d.T10Y3M.map(x => ({ date: x.date, value: x.value * 100 })) }, { name: '10-year minus 2-year', data: d.T10Y2Y.map(x => ({ date: x.date, value: x.value * 100 })), c: 4 }], src: 'Treasury' },
    { title: 'Corporate credit spread', unit: 'Baa yield over the 10-year Treasury, basis points', f: F.num(0, ' bp'), dec: 0, series: [{ name: 'Baa spread', data: d.BAA10Y.map(x => ({ date: x.date, value: x.value * 100 })) }], src: 'Moody\u2019s' },
    { title: 'Jobless claims', unit: '4-week average, % change from a year ago', f: F.pct(0), suf: '%', dec: 0, trimTo: '2021-12-31', series: [{ name: 'Claims', data: cy, c: 2 }], note: 'A rise of 20% or more has come with each recession since 1970, and with a few slowdowns that were not.', src: 'Department of Labor' },
  ], { range: '20Y', note: 'Opens on 20 years to show the last two recessions' });
  await score('score', 'cycle', d);
});
