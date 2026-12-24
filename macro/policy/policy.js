// Fed and rates page: where the policy rate is, where markets and the Fed see
// it going, whether it is tight after inflation, and what moves the 10-year.
import { page, lede, releases, kpis, charts } from '/lib/desk.js';
import { F, reading } from '/lib/metrics.js';
import { fred, last, at, addDays, yoy, combine, since, dayName, change } from '/lib/sf-kit.js';
import { policyRead, realPolicySeries } from '/macro/state-core.js';

const MATS = [['DGS1MO', '1M'], ['DGS3MO', '3M'], ['DGS6MO', '6M'], ['DGS1', '1Y'], ['DGS2', '2Y'], ['DGS3', '3Y'], ['DGS5', '5Y'], ['DGS7', '7Y'], ['DGS10', '10Y'], ['DGS20', '20Y'], ['DGS30', '30Y']];

page(async () => {
  const d = await fred(['DFF', 'DFEDTARL', 'DFEDTARU', 'PCEPILFE', 'PCEPI', 'T5YIE', 'FEDTARMD', 'FEDTARMDLR', 'DFII5', 'DFII10', 'T10YIE', 'THREEFYTP10', 'T10Y2Y', 'T10Y3M', ...MATS.map(m => m[0])], '1985-01-01');
  const p2 = F.pct(2), lo = last(d.DFEDTARL), hi = last(d.DFEDTARU), ff = last(d.DFF), lr = last(d.FEDTARMDLR), neutral = lr.value - 2;
  // 30-day mean of the effective rate: single days jump at quarter-ends.
  const win = d.DFF.filter(o => o.date > addDays(ff.date, -30)), ff30 = { date: ff.date, value: win.reduce((t, o) => t + o.value, 0) / win.length };
  const st = policyRead(d, ff30, neutral);
  const moves = []; for (let i = 1; i < d.DFEDTARU.length; i++) { const a = d.DFEDTARU[i - 1], b = d.DFEDTARU[i]; if (a.value !== b.value) moves.push({ date: b.date, bp: Math.round((b.value - a.value) * 100) }); }
  const mv = moves[moves.length - 1], pm = moves[moves.length - 2], verb = m => (m.bp > 0 ? 'raised' : 'cut'), turned = pm && Math.sign(pm.bp) !== Math.sign(mv.bp);
  // The 1-year rate one year ahead implied by the 1- and 2-year yields.
  const fwd = combine(d.DGS2, d.DGS1, (y2, y1) => 2 * y2 - y1), fw = last(fwd), gap = (fw.value - ff30.value) * 100;
  const y10 = reading('y10', d), dir = gap > 25 ? 'higher' : gap < -25 ? 'lower' : 'about where they are';
  const word = { mixed: 'policy is tight or loose depending on the inflation measure', 'close to neutral': 'policy is close to neutral' }[st.label] || `policy is ${st.label}`;
  const real = d => realPolicySeries(d), neutralLine = [...d.FEDTARMDLR.map(o => ({ date: o.date, value: o.value - 2 })), { date: ff.date, value: neutral }];
  lede({
    lede: `The Fed ${mv.bp > 0 ? 'is raising rates' : 'has been cutting rates'}, and the bond market expects them to be ${dir} a year from now.`,
    body: `The Fed last ${verb(mv)} its target by ${Math.abs(mv.bp)} basis points on ${dayName(mv.date)}, to <b>${lo.value.toFixed(2)}&ndash;${hi.value.toFixed(2)}%</b>${turned ? `. That reversed direction: the move before it, on ${dayName(pm.date)}, was a ${Math.abs(pm.bp)} basis point ${pm.bp > 0 ? 'increase' : 'cut'}` : ''}. Treasury yields imply a one-year rate of <b>${p2(fw.value)}</b> a year from now. After inflation the policy rate is between ${F.spct(1)(st.realLo)} and ${F.spct(1)(st.realHi)}, against a neutral rate of about ${F.pct(1)(neutral)} by the Fed&rsquo;s own estimate, so ${word}. The 10-year yields <b>${p2(y10.last.value)}</b>, ${F.sbp(y10.yearAgo ? y10.last.value - y10.yearAgo.value : 0)} from a year ago.`,
  });
  kpis('kpis', ['fedfunds', 'y2', 'y10', 'y30', 'curve210', 'real10'], d);
  await releases('releases', ['Fed decision', 'CPI', 'Employment', 'PCE']);
  const ref = last(d.DGS10).date, snap = dt => MATS.map(([id]) => at(d[id], dt)?.value ?? NaN), cats = MATS.map(m => m[1]);
  const yr = new Date().getUTCFullYear(), sep = d.FEDTARMD.filter(o => +o.date.slice(0, 4) >= yr);
  const d2 = change(d.DGS2, 91, 'diff') * 100, d10 = change(d.DGS10, 91, 'diff') * 100;
  const shape = Math.abs(d10 - d2) < 10 ? `Both ends ${d2 + d10 > 0 ? 'rose' : 'fell'} by similar amounts` : d10 > d2 ? 'It is steeper' : 'It is flatter';
  await charts('charts', [
    { title: 'The Fed and the 2-year Treasury', unit: '%', f: p2, suf: '%', series: [{ name: 'Fed funds', data: d.DFF, c: 1, step: true }, { name: '2-year', data: d.DGS2, c: 4 }], note: 'The 2-year usually moves before the Fed does.', src: 'Federal Reserve, Treasury' },
    { title: 'The Fed\u2019s own projections', unit: 'Median policymaker, year-end fed funds rate, %', f: F.pct(1), suf: '%', cats: [...sep.map(o => o.date.slice(0, 4)), 'Longer run'], focus: 0, series: [{ name: 'Projection', data: [...sep.map(o => o.value), lr.value] }], note: `Longer run is where they think rates settle: ${F.pct(1)(lr.value)}.`, src: 'FOMC projections' },
    { title: 'Policy rate after inflation', unit: 'Fed funds minus core PCE inflation, %', f: F.pct(1), suf: '%', series: [{ name: 'Real rate', data: real(d) }, { name: 'Neutral, Fed estimate', data: neutralLine, c: 'ref', step: true, dash: true }], note: 'Above neutral, policy slows the economy. Neutral cannot be observed, and estimates differ by a point.', src: 'Federal Reserve, BEA' },
    { title: 'Yield curve', unit: 'Treasury yields by maturity, %', f: p2, suf: '%', cats, series: [{ name: 'Today', data: snap(ref), c: 1 }, { name: '3 months ago', data: snap(addDays(ref, -91)), c: 4 }, { name: 'A year ago', data: snap(addDays(ref, -365)), c: 'ref' }], focus: 8, note: `${shape} than three months ago: the 2-year moved ${F.sbp(d2 / 100)} and the 10-year ${F.sbp(d10 / 100)}.`.replace('amounts than three months ago', 'amounts over three months'), src: 'Treasury' },
    { title: 'Slope of the curve', unit: 'Basis points', f: F.num(0, ' bp'), dec: 0, series: [{ name: '10-year minus 2-year', data: d.T10Y2Y.map(o => ({ date: o.date, value: o.value * 100 })) }, { name: '10-year minus 3-month', data: d.T10Y3M.map(o => ({ date: o.date, value: o.value * 100 })), c: 2 }], note: 'Below 0 the curve is inverted, which has come before every recession since 1970, though not always soon.', src: 'Treasury' },
    { title: 'Treasury yields', unit: '%', f: p2, suf: '%', series: [{ name: '2-year', data: d.DGS2, c: 4 }, { name: '10-year', data: d.DGS10, c: 1 }, { name: '30-year', data: d.DGS30, c: 3 }], src: 'Treasury' },
    { title: 'What the 10-year is made of', unit: '%', f: p2, suf: '%', series: [{ name: 'Real yield', data: d.DFII10 }, { name: 'Expected inflation', data: d.T10YIE, c: 2 }], note: 'The two add up to the 10-year yield. A rise in the first is tighter money; in the second, inflation worry.', src: 'Treasury, Federal Reserve' },
    { title: 'Term premium', unit: 'Extra yield for holding a 10-year bond instead of rolling short ones, %', f: p2, suf: '%', series: [{ name: 'Term premium', data: d.THREEFYTP10 }], src: 'Federal Reserve (Kim-Wright model)' },
    { title: 'Rate a year from now', unit: '1-year Treasury rate one year ahead, implied by yields, %', f: p2, suf: '%', series: [{ name: 'Implied', data: fwd }, { name: 'Fed funds', data: d.DFF, c: 'ref', step: true }], note: 'Above the fed funds line, the market prices higher rates. It includes a small premium for risk.', src: 'Treasury; Siberforge calculation' },
  ]);
});
