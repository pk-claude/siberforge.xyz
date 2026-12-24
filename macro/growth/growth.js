// Growth page: how fast the economy is growing now, and whether the monthly
// data agree with GDP.
import { page, lede, releases, kpis, charts } from '/lib/desk.js';
import { F, reading, avg, lvl, yoyM, yoyQ, annualized, real, period } from '/lib/metrics.js';
import { fred, last, addDays } from '/lib/sf-kit.js';

page(async () => {
  const d = await fred(['GDPC1', 'GDPNOW', 'INDPRO', 'RRSFS', 'CFNAIMA3', 'GACDISA066MSFRBNY', 'DTCDFSA066MSFRBPHI', 'DTMSAMFRBDAL', 'MCUMFN', 'HTRUCKSSAAR', 'OPHNFB', 'PCE', 'PCEPI'], '1980-01-01');
  const gdp = annualized(d.GDPC1, 1, 4), g = last(gdp), now = last(d.GDPNOW), ahead = now && now.date > g.date;
  const yy = reading('gdpYoy', d), cf = reading('cfnai', d), ip = reading('indpro', d), rs = reading('retail', d), sp = reading('spending', d);
  const pct = F.pct(1);
  const slowing = ahead && now.value < g.value - 1, faster = ahead && now.value > g.value + 1;
  const base = cf.last.value < -0.7 ? 'Activity has fallen to recession levels' : yy.last.value < 1 ? 'Growth is weak' : yy.last.value < 1.75 ? 'Growth is below trend' : yy.last.value <= 2.75 ? 'Growth is close to trend' : 'Growth is above trend';
  const q = period('Q', g.date), nq = ahead ? period('Q', now.date) : '';
  lede({
    lede: `${base}${slowing ? ', but this quarter looks much slower' : faster ? ', and this quarter looks faster' : ''}.`,
    body: `Real GDP grew at a <b>${pct(g.value)}</b> annual rate in ${q} and is up <b>${pct(yy.last.value)}</b> from a year earlier.${ahead ? ` The Atlanta Fed&rsquo;s running estimate for ${nq} is <b>${pct(now.value)}</b>.` : ''} Over the past year industrial production is ${ip.last.value >= 0 ? 'up' : 'down'} ${pct(Math.abs(ip.last.value))}, real consumer spending is ${sp.last.value >= 0 ? 'up' : 'down'} ${pct(Math.abs(sp.last.value))} and real retail sales are ${rs.last.value >= 0 ? 'up' : 'down'} ${pct(Math.abs(rs.last.value))}. The Chicago Fed&rsquo;s monthly index, which combines 85 indicators, is ${F.num(2)(cf.last.value)}: ${cf.last.value > 0.1 ? 'above-trend growth' : cf.last.value > -0.1 ? 'growth close to trend' : cf.last.value > -0.7 ? 'growth below trend, short of the &minus;0.70 that has marked recessions' : 'a level that has marked recessions'}.`,
  });
  kpis('kpis', ['gdp', 'gdpnow', 'gdpYoy', 'cfnai', 'indpro', 'retail'], d);
  await releases('releases', ['GDP', 'Ind. Production', 'Retail Sales', 'Empire State']);
  const surv = id => avg(d[id], 3);
  const util = d.MCUMFN, uAvg = util.filter(o => o.date > addDays(last(util).date, -7305)), uMean = uAvg.reduce((a, o) => a + o.value, 0) / uAvg.length;
  await charts('charts', [
    { title: 'Real GDP', unit: '% change from the prior quarter, annual rate', f: pct, suf: '%', series: [{ name: 'GDP', data: gdp, type: 'bar', signed: true }, ahead && { name: `GDPNow for ${nq}`, data: [now], type: 'bar', c: 4 }],
      note: 'Trend growth is about 2%. One quarter can swing on trade and inventories.', src: 'BEA, Atlanta Fed' },
    { title: 'Real GDP, year over year', unit: '% change from a year ago', f: pct, suf: '%', series: [{ name: 'GDP', data: yoyQ(d.GDPC1) }], src: 'BEA' },
    { title: 'Chicago Fed activity index', unit: '85 indicators, 3-month average; 0 is trend growth', f: F.num(2), refs: [{ v: -0.7, label: 'Recession likely below \u22120.70' }], series: [{ name: 'CFNAI', data: d.CFNAIMA3 }], src: 'Chicago Fed' },
    { title: 'Consumer spending and retail sales', unit: '% change from a year ago, after inflation, 3-month average', f: pct, suf: '%', series: [{ name: 'Consumer spending', data: yoyM(avg(real(d.PCE, d.PCEPI), 3)) }, { name: 'Retail sales', data: yoyM(avg(d.RRSFS, 3)), c: 2 }],
      note: 'Spending covers services too, and is about two-thirds of GDP.', src: 'BEA, Census Bureau' },
    { title: 'Industrial production', unit: '% change from a year ago', f: pct, suf: '%', series: [{ name: 'Production', data: yoyM(d.INDPRO) }], src: 'Federal Reserve' },
    { title: 'Factory surveys', unit: 'Net % of manufacturers reporting improvement, 3-month average', f: F.num(0), series: [{ name: 'New York', data: surv('GACDISA066MSFRBNY') }, { name: 'Philadelphia', data: surv('DTCDFSA066MSFRBPHI'), c: 2 }, { name: 'Texas', data: surv('DTMSAMFRBDAL'), c: 3 }],
      note: 'Out weeks before the official data. Above 0, more factories report gains than losses.', src: 'New York, Philadelphia and Dallas Feds' },
    { title: 'Factory capacity in use', unit: '% of manufacturing capacity', f: pct, suf: '%', refs: [{ v: uMean, label: '20-year average' }], series: [{ name: 'In use', data: util }], src: 'Federal Reserve' },
    { title: 'Heavy truck sales', unit: 'Thousands, annual rate, 3-month average', f: F.k, suf: 'K', series: [{ name: 'Trucks', data: lvl(avg(d.HTRUCKSSAAR, 3), 1000) }], note: 'Fleets cut orders early in a slowdown, so this tends to turn before GDP.', src: 'BEA' },
    { title: 'Productivity', unit: 'Output per hour, % change from a year ago', f: pct, suf: '%', series: [{ name: 'Productivity', data: yoyQ(d.OPHNFB) }], note: 'Faster productivity lets pay rise without adding to inflation.', src: 'BLS' },
  ]);
});
