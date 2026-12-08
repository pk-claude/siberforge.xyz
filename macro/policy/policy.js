// Policy & Rates: where the Fed is, what the 2-year prices, real rate vs
// neutral, the curve's shape and the 10-year's decomposition.
import { el, fmt, sgn, addDays, fred, last, at, pctile, yoy, since, tiles, lineChart, categoryChart, recessionRanges, asOfLine, setStatus, COLORS, dayName, monthName, change, ordinal, combine } from '/lib/sf-kit.js';
import { policyRead } from '/macro/state-core.js';

const MATS = [['DGS1MO', '1M'], ['DGS3MO', '3M'], ['DGS6MO', '6M'], ['DGS1', '1Y'], ['DGS2', '2Y'], ['DGS3', '3Y'], ['DGS5', '5Y'], ['DGS7', '7Y'], ['DGS10', '10Y'], ['DGS20', '20Y'], ['DGS30', '30Y']];
const IDS = ['DFF', 'DFEDTARL', 'DFEDTARU', 'PCEPILFE', 'PCEPI', 'T5YIE', 'FEDTARMD', 'FEDTARMDLR', 'DFII5', 'DFII10', 'T10YIE', 'THREEFYTP10', 'USREC', ...MATS.map(m => m[0])];

async function main() {
  setStatus('stale', 'Loading…');
  const d = await fred(IDS, '1985-01-01');
  const rec = recessionRanges(d.USREC);

  const ff = last(d.DFF), lo = last(d.DFEDTARL), hi = last(d.DFEDTARU), two = last(d.DGS2);
  const pce = yoy(d.PCEPILFE || []), lp = last(pce);
  const gap2 = ff && two ? (two.value - ff.value) * 100 : null;
  const sepLR = last(d.FEDTARMDLR);
  const thisYear = new Date().getUTCFullYear();
  // SEP medians: the latest vintage publishes one point per projection year.
  const sepPath = (d.FEDTARMD || []).filter(o => +o.date.slice(0, 4) >= thisYear);
  const neutralReal = sepLR ? sepLR.value - 2 : null;
  const realFF = ff && lp ? ff.value - lp.value : null;   // latest day; the stance uses a 30-day mean
  const realSeries = pce.map(o => { const f = at(d.DFF, addDays(o.date, 27)); return f ? { date: o.date, value: f.value - o.value } : null; }).filter(Boolean);

  // Stance: the real rate read across four deflators (state-core.js), using a
  // 30-day mean of the effective rate because single days jump at quarter-ends.
  const dffWin = ff ? (d.DFF || []).filter(o => o.date > addDays(ff.date, -30)) : [];
  const ff30 = dffWin.length ? { date: ff.date, value: dffWin.reduce((t, o) => t + o.value, 0) / dffWin.length } : null;
  const st = policyRead(d, ff30, neutralReal);
  const stance = st.label === 'unknown' ? '' : st.label;

  // Last policy move: the most recent change in the top of the target range.
  const tu = d.DFEDTARU || [];
  const moves = [];
  for (let i = 1; i < tu.length; i++) if (tu[i].value !== tu[i - 1].value) moves.push({ date: tu[i].date, from: tu[i - 1].value, to: tu[i].value, bp: Math.round((tu[i].value - tu[i - 1].value) * 100) });
  const move = moves.length ? moves[moves.length - 1] : null;
  const prevMove = moves.length > 1 ? moves[moves.length - 2] : null;
  const moveWord = m => (m.bp > 0 ? 'hike' : 'cut');
  const reversal = move && prevMove && Math.sign(move.bp) !== Math.sign(prevMove.bp);
  const moveText = move ? `a ${Math.abs(move.bp)}bp ${moveWord(move)} on ${dayName(move.date)}` : '';

  // Market-implied path. The 1-year rate one year ahead implied by the 1-year
  // and 2-year Treasury yields: (1+y2)^2 = (1+y1)(1+f), about 2*y2 - y1.
  const fwdSeries = combine(d.DGS2 || [], d.DGS1 || [], (y2, y1) => 2 * y2 - y1);
  const fwd = last(fwdSeries), one = last(d.DGS1);
  const fwdGap = fwd && ff30 ? (fwd.value - ff30.value) * 100 : null;
  const pathWord = fwdGap == null ? '' : fwdGap > 25 ? 'higher' : fwdGap < -25 ? 'lower' : 'about unchanged';
  const dir = fwdGap == null ? '' : `Treasury yields imply a 1-year rate of ${fmt(fwd.value, 2)}% one year from now, ${fmt(Math.abs(fwdGap), 0)}bp ${fwdGap >= 0 ? 'above' : 'below'} the effective rate: the market prices policy ${pathWord} a year out (the figure includes a term premium)`;

  const rng = lo && hi ? `${fmt(lo.value, 2)}&ndash;${fmt(hi.value, 2)}%` : '—';
  const realRange = st.realLo != null ? `${sgn(st.realLo, 1)}% to ${sgn(st.realHi, 1)}%` : '—';
  el('verdict').innerHTML = `Fed funds target <strong>${rng}</strong> (effective ${fmt(ff?.value, 2)}%)` +
    (move ? `, after ${moveText}` : '') + `. ` +
    (st.realLo != null ? `Adjusted for inflation the policy rate is ${realRange} depending on the inflation measure, against a neutral proxy of ${fmt(neutralReal, 1)}%: policy reads <strong>${stance}</strong>. ` : '') +
    (sepPath.length ? `The latest FOMC projections have the median rate at ${sepPath.map(o => `${fmt(o.value, 2)}% (end-${o.date.slice(0, 4)})`).join(', ')}.` : '');

  // Bottom line box
  const bl = el('bottomline');
  if (bl) {
    const kpi = (l, v, s2) => `<div class="sf-kpi"><div class="sf-kpi-l">${l}</div><div class="sf-kpi-v">${v}</div><div class="sf-kpi-s">${s2}</div></div>`;
    let p1 = `The Fed&rsquo;s target range is <b>${rng}</b>.` + (move ? ` The last move was ${moveText}, from ${fmt(move.from - 0.25, 2)}&ndash;${fmt(move.from, 2)}%` + (reversal ? `; the move before it was a ${moveWord(prevMove)} (${dayName(prevMove.date)}), so the direction has reversed` : '') + `.` : '');
    if (st.realLo != null) p1 += ` After inflation, the policy rate is between <b>${sgn(st.realLo, 1)}%</b> and <b>${sgn(st.realHi, 1)}%</b> depending on which inflation rate is subtracted. The neutral proxy is ${fmt(neutralReal, 1)}%, so the stance reads <b>${stance}</b>: ${st.why}.`;
    if (dir) p1 += ` ${dir}.`;
    const mrows = st.measures.map(m => `${m.name}: ${fmt(m.infl, 1)}% inflation, real rate ${sgn(m.real, 1)}%`).join(' · ');
    bl.innerHTML = `<h2>Bottom line</h2><p>${p1}</p>` +
      (mrows ? `<p>Real rate by measure. ${mrows}. The neutral rate cannot be observed; readings within half a point of the proxy count as neutral.</p>` : '') +
      `<div class="sf-kpis">
        ${kpi('Target range', rng, ff ? `effective ${fmt(ff.value, 2)}% (${dayName(ff.date)})` : '')}
        ${move ? kpi('Last move', `${sgn(move.bp, 0)}bp`, `${moveWord(move)}, ${dayName(move.date)}`) : ''}
        ${st.realLo != null ? kpi('Real policy rate', `${sgn(st.realLo, 1)} to ${sgn(st.realHi, 1)}%`, `${st.measures.length} inflation measures · ${stance}`) : ''}
        ${neutralReal != null ? kpi('Neutral proxy (real)', `${fmt(neutralReal, 1)}%`, `FOMC longer-run median ${fmt(sepLR.value, 1)}% minus 2%, ${monthName(sepLR.date)}`) : ''}
        ${fwd ? kpi('1-year rate, 1 year ahead', `${fmt(fwd.value, 2)}%`, fwdGap != null ? `${sgn(fwdGap, 0)}bp vs effective rate today` : '') : ''}
      </div>`;
  }

  // 1. policy vs market
  lineChart('chart-policy', [
    { label: 'Effective fed funds', data: since(d.DFF, '2000-01-01'), color: COLORS.accent, width: 2, stepped: true },
    { label: '2-year Treasury', data: since(d.DGS2, '2000-01-01'), color: COLORS.blue },
    { label: '1-year rate, 1 year ahead (implied)', data: since(fwdSeries, '2000-01-01'), color: COLORS.green, dash: [2, 3] },
    { label: 'Core PCE, % YoY', data: since(pce, '2000-01-01'), color: COLORS.red, dash: [4, 3] },
  ], { recessions: rec, yTitle: '%', dec: 2 });
  tiles('tiles-policy', [
    { label: 'Target range', value: lo && hi ? `${fmt(lo.value, 2)}–${fmt(hi.value, 2)}%` : '—', meta: ff ? `effective ${fmt(ff.value, 2)}%, ${dayName(ff.date)}` : '' },
    { label: 'Last move', value: move ? `${sgn(move.bp, 0)}bp` : '—', meta: move ? `${moveWord(move)} on ${dayName(move.date)}, to ${fmt(move.to - 0.25, 2)}–${fmt(move.to, 2)}%` : 'no change in the data window', threshold: prevMove ? `Before that: ${sgn(prevMove.bp, 0)}bp on ${dayName(prevMove.date)}` : '' },
    { label: '1-year rate, 1 year ahead', value: fwd ? `${fmt(fwd.value, 2)}%` : '—', meta: fwdGap != null ? `${sgn(fwdGap, 0)}bp vs the effective rate: market prices policy ${pathWord}` : '', status: fwdGap == null ? '' : Math.abs(fwdGap) > 75 ? 'caution' : 'ok', threshold: one ? `Implied by the 1-year (${fmt(one.value, 2)}%) and 2-year (${fmt(two.value, 2)}%) yields; includes a term premium` : '' },
    { label: '2Y minus fed funds', value: gap2 != null ? `${sgn(gap2, 0)}bp` : '—', meta: gap2 == null ? '' : gap2 < -25 ? '2-year below the policy rate' : gap2 > 25 ? '2-year above the policy rate' : '2-year close to the policy rate', threshold: 'Average expected rate over two years, plus a term premium' },
    { label: 'FOMC median, longer run', value: sepLR ? `${fmt(sepLR.value, 2)}%` : '—', meta: sepLR ? `SEP vintage ${monthName(sepLR.date)}` : '' },
  ]);

  // 2. real rate vs neutral. The neutral proxy is a step line: each FOMC
  // projection round's longer-run median minus 2%, carried forward to today.
  const lr = d.FEDTARMDLR || [];
  const neutralSeries = lr.map(o => ({ date: o.date, value: o.value - 2 }));
  const endDate = ff ? ff.date : (lp ? lp.date : null);
  if (neutralSeries.length && endDate && endDate > neutralSeries[neutralSeries.length - 1].date) neutralSeries.push({ date: endDate, value: neutralSeries[neutralSeries.length - 1].value });
  lineChart('chart-real', [
    { label: 'Real fed funds (FF − core PCE YoY)', data: since(realSeries, '1990-01-01'), color: COLORS.accent, width: 2, fill: true },
    ...(neutralSeries.length ? [{ label: 'Neutral proxy (FOMC longer-run median − 2%)', data: neutralSeries, color: COLORS.green, width: 1.8, stepped: true }] : []),
  ], { recessions: rec, yTitle: '%', dec: 2, lines: [{ value: 0, color: 'rgba(138,148,163,0.4)' }] });
  const firstLR = lr.length ? lr[0] : null;
  const lrChange = lr.length > 1 ? lr.filter((o, i) => i && o.value !== lr[i - 1].value).pop() : null;
  const by = k => st.measures.find(m => m.key === k);
  const c12 = by('core12'), be = by('be5');
  tiles('tiles-real', [
    { label: 'Real fed funds, range', value: st.realLo != null ? `${sgn(st.realLo, 1)} to ${sgn(st.realHi, 1)}%` : '—', meta: stance ? `stance: ${stance}` : '', status: st.tone, threshold: st.measures.length ? `Across ${st.measures.length} inflation measures; the chart shows the core PCE 12-month version` : '' },
    { label: 'On core PCE, 12-month', value: c12 ? `${sgn(c12.real, 2)}%` : (realFF != null ? `${sgn(realFF, 2)}%` : '—'), meta: realFF != null ? `${ordinal(pctile(realSeries, 20, realFF))} percentile of 20 years` : '', threshold: c12 ? `${sgn(c12.gap, 1)}pp to the neutral proxy` : '' },
    { label: 'On 5-year breakeven', value: be ? `${sgn(be.real, 2)}%` : '—', meta: be ? `uses expected inflation of ${fmt(be.infl, 2)}%` : '', threshold: be ? `${sgn(be.gap, 1)}pp to the neutral proxy` : '' },
    { label: 'Neutral proxy (real)', value: neutralReal != null ? `${fmt(neutralReal, 2)}%` : '—', meta: lrChange ? `FOMC longer-run median minus 2%; last changed ${monthName(lrChange.date)}` : 'FOMC longer-run median minus 2%', threshold: firstLR ? `Was ${fmt(firstLR.value - 2, 2)}% in ${firstLR.date.slice(0, 4)}. Model estimates of the neutral rate differ by a point or more` : '' },
  ]);

  // 3. curve snapshot
  const ref = last(d.DGS10)?.date;
  const snap = dt => MATS.map(([id]) => { const o = at(d[id], dt); return o ? o.value : null; });
  const today = snap(ref), m3 = snap(addDays(ref, -91)), m12 = snap(addDays(ref, -365));
  categoryChart('chart-curve', MATS.map(m => m[1]), [
    { label: `Today (${dayName(ref)})`, data: today, color: COLORS.accent, width: 3 },
    { label: '3 months ago', data: m3, color: COLORS.blue, dash: [5, 3] },
    { label: '12 months ago', data: m12, color: COLORS.grey, dash: [2, 3] },
  ], { yTitle: 'yield, %' });
  const s = (a, b) => (a != null && b != null ? (a - b) * 100 : null);
  const s210 = s(today[8], today[4]), s310 = s(today[8], today[1]);
  const d2 = change(d.DGS2, 91, 'diff'), d10 = change(d.DGS10, 91, 'diff');
  const slope = d2 == null || d10 == null ? null : (d10 - d2) * 100, lvl = d2 == null ? 0 : (d2 + d10) / 2;
  const shape = slope == null ? '' : Math.abs(slope) < 10 ? `roughly parallel ${lvl < 0 ? 'fall' : 'rise'}` :
    slope > 0 ? (lvl < 0 ? 'bull steepening (front end falling faster)' : 'bear steepening (long end rising faster)')
              : (lvl < 0 ? 'bull flattening (long end falling faster)' : 'bear flattening (front end rising faster)');
  tiles('tiles-curve', [
    { label: '10Y − 2Y', value: s210 != null ? `${sgn(s210, 0)}bp` : '—', meta: `3m ago ${sgn(s(m3[8], m3[4]), 0)}bp`, status: s210 < 0 ? 'warn' : 'ok' },
    { label: '10Y − 3M', value: s310 != null ? `${sgn(s310, 0)}bp` : '—', meta: `3m ago ${sgn(s(m3[8], m3[1]), 0)}bp`, status: s310 < 0 ? 'warn' : 'ok' },
    { label: '3-month change', value: `2Y ${sgn(d2 * 100, 0)}bp · 10Y ${sgn(d10 * 100, 0)}bp`, meta: shape },
  ]);

  // 4. 10y decomposition
  lineChart('chart-10y', [
    { label: '10Y nominal', data: since(d.DGS10, '2005-01-01'), color: COLORS.accent, width: 2 },
    { label: '10Y real (TIPS)', data: since(d.DFII10, '2005-01-01'), color: COLORS.blue },
    { label: '10Y breakeven', data: since(d.T10YIE, '2005-01-01'), color: COLORS.red },
    { label: 'Term premium (Kim-Wright)', data: since(d.THREEFYTP10, '2005-01-01'), color: COLORS.green, dash: [4, 3] },
  ], { recessions: rec, yTitle: '%', dec: 2, lines: [{ value: 0, color: 'rgba(138,148,163,0.4)' }] });
  const tp = last(d.THREEFYTP10);
  tiles('tiles-10y', [
    { label: '10Y real yield', value: `${fmt(last(d.DFII10)?.value, 2)}%`, meta: `${ordinal(pctile(d.DFII10, 20))} percentile of 20 years` },
    { label: '10Y breakeven inflation', value: `${fmt(last(d.T10YIE)?.value, 2)}%`, meta: 'market-implied average CPI over 10 years' },
    { label: 'Term premium', value: tp ? `${sgn(tp.value, 2)}%` : '—', meta: tp ? `${ordinal(pctile(d.THREEFYTP10, 20))} percentile of 20 years` : '', threshold: 'Negative for most of 2019-2021; a rising premium means investors want more pay for holding duration' },
  ]);

  await asOfLine('asof', { a: d.DFF, b: d.DGS10, c: d.PCEPILFE });
  setStatus('live', 'Snapshot data');
}
main().catch(e => { console.error(e); setStatus('error', 'Error loading data'); el('verdict').textContent = 'Data failed to load: ' + e.message; });
