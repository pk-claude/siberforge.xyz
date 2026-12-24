// Labor market page: how many jobs are being added, whether unemployment is
// rising, whether layoffs are picking up, and what pay is doing after prices.
import { page, lede, releases, kpis, charts, score } from '/lib/desk.js';
import { F, reading, avg, diff, lvl, yoyM } from '/lib/metrics.js';
import { fred, last, since } from '/lib/sf-kit.js';

const monthLong = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });

page(async () => {
  const d = await fred(['PAYEMS', 'UNRATE', 'IC4WSA', 'ICSA', 'CES0500000003', 'CPIAUCSL', 'SAHMREALTIME', 'JTSJOL'], '1980-01-01');
  const jobs = diff(d.PAYEMS), jobs3 = avg(jobs, 3), pc = last(jobs), p3 = last(jobs3), u = reading('unrate', d), s = reading('sahm', d), cl = reading('claims', d), rw = reading('realwages', d);
  const mean = (a, from, to) => { const v = a.filter(o => o.date >= from && o.date <= to).map(o => o.value); return v.reduce((x, y) => x + y, 0) / v.length; };
  const pre = mean(jobs, '2015-01-01', '2019-12-31'), jo19 = mean(d.JTSJOL, '2019-01-01', '2019-12-31');
  const pace = p3.value < 0 ? 'Employers are cutting jobs' : p3.value < 50 ? 'Hiring has nearly stalled' : p3.value < 125 ? 'Hiring is slow' : 'Hiring is solid';
  const lowClaims = cl.last.value < 275;
  const turn = s.last.value >= 0.5 ? 'and unemployment is rising at a pace seen in past recessions'
    : s.last.value >= 0.3 ? 'and unemployment is drifting up' : lowClaims ? 'but layoffs are low and unemployment is not rising' : 'and layoffs are picking up';
  lede({
    lede: `${pace}, ${turn}.`,
    body: `Payrolls ${pc.value < 0 ? 'fell' : 'rose'} by <b>${F.k(Math.abs(pc.value))}</b> in ${monthLong(pc.date)} and have averaged <b>${F.sk(p3.value)}</b> a month over three months, against ${F.sk(pre)} a month in 2015&ndash;19. Unemployment is <b>${F.pct(1)(u.last.value)}</b>, and hourly pay is ${rw.last.value >= 0 ? 'rising faster than' : 'losing ground to'} prices by <b>${F.num(1)(Math.abs(rw.last.value))} points</b> a year.${p3.value < 75 && s.last.value < 0.3 ? ' Few layoffs and slow growth in the workforce keep the jobless rate flat for now. The risk is that a small rise in layoffs has no hiring behind it to absorb it, so weekly claims are the series to watch.' : ''}`,
  });
  kpis('kpis', ['payrolls', 'payrolls3', 'unrate', 'claims', 'realwages', 'openings'], d);
  await releases('releases', ['Employment', 'Jobless Claims', 'CPI']);
  await charts('charts', [
    { title: 'Jobs added each month', unit: 'Nonfarm payrolls, thousands', f: F.sk, suf: 'K', series: [{ name: 'Monthly change', data: jobs, type: 'bar', c: 1, signed: true }, { name: '3-month average', data: jobs3, c: 4 }],
      note: 'Single months are revised twice, often by more than 50K. The average is the better guide.', src: 'BLS' },
    { title: 'Unemployment rate', unit: '% of the labor force', f: F.pct(1), suf: '%', series: [{ name: 'Unemployment', data: d.UNRATE }], src: 'BLS' },
    { title: 'Sahm rule', unit: 'Rise in the 3-month jobless rate above its 12-month low, points', f: F.num(2), refs: [{ v: 0.5, label: 'Recession signal 0.50' }], series: [{ name: 'Sahm rule', data: d.SAHMREALTIME }],
      note: 'It has marked every recession since 1970 early on. July 2024 was a false alarm.', src: 'St. Louis Fed, first-release data' },
    { title: 'Initial jobless claims', unit: 'New filings a week, thousands', f: F.k, suf: 'K', series: [{ name: 'Weekly', data: lvl(d.ICSA, 1e-3), c: 'ref', width: 1, tag: false }, { name: '4-week average', data: lvl(d.IC4WSA, 1e-3), c: 1 }],
      note: 'The fastest read on layoffs. It passed 350K near the start of the 2001 and 2008 recessions.', src: 'Department of Labor' },
    { title: 'Pay against prices', unit: '% change from a year ago', f: F.pct(1), suf: '%', series: [{ name: 'Hourly earnings', data: yoyM(d.CES0500000003), c: 1 }, { name: 'CPI', data: since(yoyM(d.CPIAUCSL), '2007-11-01'), c: 2 }],
      note: 'When the pay line is on top, real wages are rising.', src: 'BLS' },
    { title: 'Job openings', unit: 'Millions', f: F.num(1, 'M'), refs: [{ v: jo19 / 1000, label: '2019 average' }], series: [{ name: 'Openings', data: lvl(d.JTSJOL, 1e-3) }], src: 'BLS (JOLTS)' },
  ]);
  await score('score', 'labor', d);
});
