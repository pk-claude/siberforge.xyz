// Liquidity and federal finances page: how much cash the Fed leaves in the
// system, and what the deficit and interest bill look like.
import { page, lede, releases, kpis, charts } from '/lib/desk.js';
import { F, lvl } from '/lib/metrics.js';
import { fred, last, at, asof, combine, change, since } from '/lib/sf-kit.js';

page(async () => {
  const d = await fred(['WALCL', 'WTREGEN', 'RRPONTSYD', 'WRESBAL', 'SP500', 'MTSDS133FMS', 'GDP', 'A091RC1Q027SBEA', 'FGRECPT', 'GFDEGDQ188S', 'USREC', 'M2SL'], '1980-01-01');
  const tn = F.usd(2), T = v => tn(v) + 'tn', pct = F.pct(1);
  const usdT = Object.assign(v => (Number.isFinite(v) ? T(v) : '\u2014'), { dec: 2 });
  // Net liquidity on the weekly balance-sheet dates, $ trillions. The reverse
  // repo facility counts from its start in September 2013.
  const net = d.WALCL.map(o => { const t = at(d.WTREGEN, o.date), r = at(d.RRPONTSYD, o.date); return t ? { date: o.date, value: (o.value - t.value) / 1e6 - (r && o.date >= '2013-09-23' ? r.value / 1e3 : 0) } : null; }).filter(Boolean);
  const res = asof(d.WRESBAL, d.GDP, (r, g) => r / 1000 / g * 100), scarce = Math.min(...res.filter(o => o.date.startsWith('2019-09')).map(o => o.value));
  const def = []; for (let i = 11; i < d.MTSDS133FMS.length; i++) { const g = at(d.GDP, d.MTSDS133FMS[i].date), s = d.MTSDS133FMS.slice(i - 11, i + 1).reduce((a, o) => a + o.value, 0) / 1000; if (g) def.push({ date: d.MTSDS133FMS[i].date, value: -s / g.value * 100 }); }
  const calm = since(def, '1990-01-01').filter(o => !(at(d.USREC, o.date)?.value === 1)), calmAvg = calm.reduce((a, o) => a + o.value, 0) / calm.length;
  const int = combine(d.A091RC1Q027SBEA, d.FGRECPT, (a, b) => a / b * 100);
  const n = last(net), n13 = change(net, 91, 'diff'), rp = last(res), df = last(def), it = last(int), debt = last(d.GFDEGDQ188S);
  // Does it lead stocks? Correlation of 13-week changes since 2024.
  const w = net.filter(o => o.date >= '2024-01-01').map(o => { const i = net.indexOf(o), p = net[i - 13], a = at(d.SP500, o.date), b = at(d.SP500, p.date); return a && b ? [o.value / p.value - 1, a.value / b.value - 1] : null; }).filter(Boolean);
  const mean = k => w.reduce((a, p) => a + p[k], 0) / w.length, mx = mean(0), my = mean(1);
  const corr = w.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / Math.sqrt(w.reduce((a, p) => a + (p[0] - mx) ** 2, 0) * w.reduce((a, p) => a + (p[1] - my) ** 2, 0));
  const move = Math.abs(n13) < 0.05 ? 'Cash in the financial system is steady' : n13 > 0 ? 'Cash in the financial system is rising' : 'Cash in the financial system is shrinking';
  lede({
    lede: `${move}, and the deficit is ${df.value > calmAvg * 1.25 ? 'large for an economy that is not in recession' : df.value < calmAvg * 0.75 ? 'small by recent standards' : 'about average for an economy that is not in recession'}.`,
    body: `Net liquidity, the Fed&rsquo;s assets minus the Treasury&rsquo;s cash and the reverse repo facility, is <b>${T(n.value)}</b>, ${n13 >= 0 ? 'up' : 'down'} ${F.usd(0)(Math.abs(n13) * 1000)}bn over three months. Bank reserves are ${pct(rp.value)} of GDP; money markets seized up in September 2019 at ${pct(scarce)}. The federal deficit over the last 12 months is <b>${pct(df.value)}</b> of GDP, against an average of ${pct(calmAvg)} outside recessions since 1990, and interest takes <b>${pct(it.value)}</b> of federal revenue.`,
  });
  const K = (name, s, f, title) => { const l = last(s), y = at(s, `${+l.date.slice(0, 4) - 1}${l.date.slice(4)}`), q = f; return { name, title, val: q(l.value), series: s, when: new Date(l.date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }), meta: y ? `<span>Year ago <b>${q(y.value)}</b></span>` : '' }; };
  kpis('kpis', [K('Net liquidity', net, usdT), K('Fed balance sheet', lvl(d.WALCL, 1e-6), usdT), K('Bank reserves, % of GDP', res, pct), K('Deficit, % of GDP', def, pct, 'Last 12 months'), K('Interest, % of revenue', int, pct), K('Federal debt, % of GDP', d.GFDEGDQ188S, F.pct(0))], d);
  await releases('releases', ['Fed decision', 'GDP', 'CPI']);
  await charts('charts', [
    { title: 'Net liquidity', unit: 'Fed assets minus Treasury cash and reverse repo, trillions of dollars', f: usdT, pre: '$', suf: 'tn', series: [{ name: 'Net liquidity', data: net }], note: `Often used to call stocks. Since 2024 its three-month changes have had a correlation of ${F.num(2)(corr)} with the S&amp;P 500${Math.abs(corr) < 0.3 ? ', close to none' : ''}.`, src: 'Federal Reserve; Siberforge calculation' },
    { title: 'What moves it', unit: 'Trillions of dollars', f: usdT, pre: '$', suf: 'tn', series: [{ name: 'Fed assets', data: lvl(d.WALCL, 1e-6) }, { name: 'Treasury cash', data: lvl(d.WTREGEN, 1e-6), c: 4 }, { name: 'Reverse repo', data: lvl(since(d.RRPONTSYD, '2013-09-23'), 1e-3), c: 3 }], src: 'Federal Reserve' },
    { title: 'Bank reserves', unit: '% of GDP', f: pct, suf: '%', refs: [{ v: scarce, label: `September 2019 stress ${pct(scarce)}` }], series: [{ name: 'Reserves', data: res }], src: 'Federal Reserve, BEA' },
    { title: 'Federal deficit', unit: 'Last 12 months, % of GDP', f: pct, suf: '%', trimTo: '2022-03-31', refs: [{ v: calmAvg, label: `Average outside recessions ${pct(calmAvg)}` }], series: [{ name: 'Deficit', data: def }], src: 'Treasury, BEA' },
    { title: 'Interest bill', unit: 'Federal interest payments, % of revenue', f: pct, suf: '%', series: [{ name: 'Interest', data: int }], src: 'BEA' },
    { title: 'Federal debt', unit: 'Gross debt, % of GDP', f: F.pct(0), suf: '%', series: [{ name: 'Debt', data: d.GFDEGDQ188S }], note: 'Includes what the government owes its own trust funds.', src: 'Treasury, OMB' },
  ]);
});
