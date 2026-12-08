// Liquidity & Fiscal.
import { el, fmt, sgn, addDays, fred, last, at, asof, combine, pctile, since, tiles, lineChart, recessionRanges, asOfLine, setStatus, COLORS, change, dayName, monthName, ordinal } from '/lib/sf-kit.js';

const IDS = ['WALCL', 'WTREGEN', 'RRPONTSYD', 'WRESBAL', 'SP500', 'MTSDS133FMS', 'GDP', 'A091RC1Q027SBEA', 'FGRECPT', 'GFDEGDQ188S', 'USREC'];

async function main() {
  setStatus('stale', 'Loading…');
  const d = await fred(IDS, '1980-01-01');
  const rec = recessionRanges(d.USREC);

  // Net liquidity, weekly on WALCL dates, $bn.
  const tga = d.WTREGEN || [], rrp = d.RRPONTSYD || [];
  const netliq = (d.WALCL || []).map(o => {
    const t = at(tga, o.date), r = at(rrp, o.date);
    return t ? { date: o.date, value: o.value / 1000 - t.value / 1000 - (r && o.date >= '2013-09-23' ? r.value : 0) } : null;
  }).filter(Boolean);
  const nl = last(netliq), nl13 = change(netliq, 91, 'diff'), nl52 = change(netliq, 365, 'diff');
  const spx = since(d.SP500, '2016-01-01');
  // How closely has it moved with equities? Correlation of 13-week % changes
  // (levels of two trending series correlate by default, so changes are the test).
  const pairs = [];
  for (let i = 13; i < netliq.length; i++) {
    const a = at(spx, netliq[i].date), b = at(spx, netliq[i - 13].date);
    if (!a || !b || !spx.length || netliq[i - 13].date < spx[0].date) continue;
    pairs.push({ date: netliq[i].date, x: netliq[i].value / netliq[i - 13].value - 1, y: a.value / b.value - 1, lx: netliq[i].value, ly: a.value });
  }
  const corr = (p, kx = 'x', ky = 'y') => {
    if (p.length < 26) return null;
    const mx = p.reduce((q, o) => q + o[kx], 0) / p.length, my = p.reduce((q, o) => q + o[ky], 0) / p.length;
    let sxy = 0, sx = 0, sy = 0; for (const o of p) { sxy += (o[kx] - mx) * (o[ky] - my); sx += (o[kx] - mx) ** 2; sy += (o[ky] - my) ** 2; }
    return sx && sy ? sxy / Math.sqrt(sx * sy) : null;
  };
  const early = pairs.filter(o => o.date >= '2020-01-01' && o.date < '2024-01-01'), late = pairs.filter(o => o.date >= '2024-01-01');
  const cEarlyLvl = corr(early, 'lx', 'ly'), cEarly = corr(early), cLate = corr(late), cLateLvl = corr(late, 'lx', 'ly');
  const nl24 = at(netliq, '2024-01-03'), sp24 = at(spx, '2024-01-03'), spL = last(spx);
  lineChart('chart-netliq', [
    { label: 'Net liquidity ($bn)', data: since(netliq, '2016-01-01'), color: COLORS.accent, width: 2 },
    { label: 'S&P 500 (right)', data: spx, color: COLORS.blue, axis: 'y2' },
  ], { recessions: rec, yTitle: '$bn', y2Title: 'index', dec: 0 });
  const note = el('note-netliq');
  if (note && nl && nl24 && sp24 && spL) {
    const dl = (nl.value / nl24.value - 1) * 100, ds = (spL.value / sp24.value - 1) * 100;
    let t = `Since January 2024 net liquidity has ${dl >= 0 ? 'risen' : 'fallen'} ${fmt(Math.abs(dl), 0)}% while the S&P 500 has ${ds >= 0 ? 'risen' : 'fallen'} ${fmt(Math.abs(ds), 0)}%.`;
    if (cEarlyLvl != null && cLateLvl != null) t += ` The two levels had a correlation of ${sgn(cEarlyLvl, 2)} in 2020 to 2023 and ${sgn(cLateLvl, 2)} since.`;
    if (cEarly != null && cLate != null) t += ` Measured the stricter way, on 13-week changes, the correlation was ${sgn(cEarly, 2)} in 2020 to 2023 and is ${sgn(cLate, 2)} since 2024${Math.abs(cLate) < 0.3 && Math.abs(cEarly) < 0.3 ? ': close to no relationship in either period' : ''}.`;
    t += ' So this chart shows where the Fed\u2019s balance sheet is going, not where stocks are going. Two lines on separate axes can be made to look related by the choice of scale.';
    note.textContent = t;
  }
  tiles('tiles-netliq', [
    { label: 'Net liquidity', value: nl ? `$${fmt(nl.value / 1000, 2)}tn` : '—', meta: nl ? `week of ${dayName(nl.date)}` : '' },
    { label: 'Change, 3 months', value: nl13 != null ? `${sgn(nl13, 0)}bn` : '—', meta: `12 months: ${sgn(nl52, 0)}bn`, status: nl13 == null ? '' : nl13 < -150 ? 'caution' : 'ok' },
    { label: 'Link to the S&P 500', value: cLate != null ? `${sgn(cLate, 2)}` : '—', meta: cLate != null ? `correlation of 13-week changes since 2024${cEarly != null ? `; ${sgn(cEarly, 2)} in 2020 to 2023` : ''}` : '', threshold: '+1 = move together, 0 = unrelated, below 0 = opposite' },
    { label: 'Components', value: `Fed $${fmt(last(d.WALCL)?.value / 1e6, 2)}tn`, meta: `TGA $${fmt(last(tga)?.value / 1000, 0)}bn · RRP $${fmt(last(rrp)?.value, 0)}bn`, threshold: 'A TGA rebuild drains liquidity even with the Fed balance sheet flat' },
  ]);

  // Reserves / GDP.
  const gdp = d.GDP || [];
  const resPct = asof(d.WRESBAL || [], gdp, (r, g) => r / 1000 / g * 100);
  const rp = last(resPct);
  // Benchmarks from the same series: the low of September 2019, when repo rates
  // spiked, and the level on the day the Fed stopped shrinking its balance sheet.
  const sep19 = resPct.filter(o => o.date >= '2019-09-01' && o.date <= '2019-09-30');
  const scarce = sep19.length ? Math.min(...sep19.map(o => o.value)) : null;
  const QT_END = '2025-12-01';
  const qtEnd = at(resPct, QT_END);
  const resLines = [];
  if (scarce != null) resLines.push({ value: scarce, label: `Sep 2019 repo stress: ${fmt(scarce, 1)}%`, color: COLORS.red });
  if (qtEnd) resLines.push({ value: qtEnd.value, label: `Fed stopped runoff here: ${fmt(qtEnd.value, 1)}%`, color: COLORS.grey });
  lineChart('chart-res', [
    { label: 'Reserves, % of GDP', data: since(resPct, '2009-01-01'), color: COLORS.green, width: 2, fill: true },
  ], { recessions: rec, yTitle: '% of GDP', dec: 1, lines: resLines });
  tiles('tiles-res', [
    { label: 'Reserve balances', value: `$${fmt(last(d.WRESBAL)?.value / 1e6, 2)}tn`, meta: rp ? `${fmt(rp.value, 1)}% of GDP` : '' },
    { label: 'Cushion above 2019 stress', value: rp && scarce != null ? `${sgn(rp.value - scarce, 1)} pts` : '—', meta: scarce != null ? `reserves were ${fmt(scarce, 1)}% of GDP at the September 2019 low` : '', status: rp && scarce != null ? (rp.value - scarce < 1 ? 'warn' : rp.value - scarce < 2 ? 'caution' : 'ok') : '', threshold: 'One past episode, not a known threshold: the scarce point moves with bank regulation and demand for reserves' },
    { label: 'Versus end of runoff', value: rp && qtEnd ? `${sgn(rp.value - qtEnd.value, 1)} pts` : '—', meta: qtEnd ? `${fmt(qtEnd.value, 1)}% of GDP on ${dayName(qtEnd.date)}, the last reading before runoff ended on 1 December 2025` : '' },
    { label: 'Change, 12 months', value: `${sgn(change(d.WRESBAL, 365, 'diff') / 1000, 0)}bn`, meta: `Fed assets ${sgn(change(d.WALCL, 365, 'diff') / 1000, 0)}bn over the same 12 months` },
  ]);

  // Fiscal.
  const mts = d.MTSDS133FMS || [];
  const roll = [];
  for (let i = 11; i < mts.length; i++) {
    const sum = mts.slice(i - 11, i + 1).reduce((a, o) => a + o.value, 0) / 1000; // $bn
    const g = at(gdp, mts[i].date); if (g) roll.push({ date: mts[i].date, value: -sum / g.value * 100 });
  }
  // Same-quarter interest over same-quarter receipts (receipts arrive a release
  // later; pairing the newest interest with the previous quarter's receipts overstated it).
  const intShare = combine(d.A091RC1Q027SBEA || [], d.FGRECPT || [], (a, b) => a / b * 100);
  const qName = iso => `Q${Math.floor((+iso.slice(5, 7) - 1) / 3) + 1} ${iso.slice(0, 4)}`;
  const def = last(roll), is = last(intShare), debt = last(d.GFDEGDQ188S);
  lineChart('chart-fiscal', [
    { label: 'Deficit, 12m rolling, % of GDP', data: since(roll, '1990-01-01'), color: COLORS.red, width: 2 },
    { label: 'Gross interest, % of receipts', data: since(intShare, '1990-01-01'), color: COLORS.accent },
  ], { recessions: rec, yTitle: '%', dec: 1 });
  // Benchmark from the data: the average 12-month deficit since 1990 in months
  // that were not NBER recession months.
  const inRec = iso => { const r = at(d.USREC || [], iso); return !!(r && r.value === 1); };
  const calm = since(roll, '1990-01-01').filter(o => !inRec(o.date));
  const calmAvg = calm.length ? calm.reduce((a, o) => a + o.value, 0) / calm.length : null;
  const calmPct = def && calm.length ? Math.round(100 * calm.filter(o => o.value < def.value).length / calm.length) : null;
  const defSize = def && calmAvg != null ? (def.value > calmAvg * 1.25 ? 'large for an economy not in recession' : def.value < calmAvg * 0.75 ? 'small by the standards of the last 35 years' : 'about average for an economy not in recession') : '';
  const isPct = is ? pctile(intShare, 40) : null;
  tiles('tiles-fiscal', [
    { label: 'Deficit, last 12 months', value: def ? `${fmt(def.value, 1)}% of GDP` : '—', meta: def ? `through ${monthName(def.date)}` : '', status: def && calmAvg != null ? (def.value > calmAvg * 1.25 ? 'caution' : 'ok') : '', threshold: calmAvg != null ? `Average since 1990 outside recessions: ${fmt(calmAvg, 1)}%${calmPct != null ? `; today is larger than ${calmPct}% of those months` : ''}` : '' },
    { label: 'Interest / receipts', value: is ? `${fmt(is.value, 1)}%` : '—', meta: is ? `${qName(is.date)}; ${isPct >= 99 ? 'the highest of the last 40 years' : `higher than ${isPct}% of the last 40 years`}` : '', status: is ? (isPct >= 90 ? 'warn' : isPct >= 75 ? 'caution' : 'ok') : '', threshold: 'Gross interest paid, national-accounts basis; the budget\u2019s net interest figure is lower' },
    { label: 'Federal debt, gross', value: debt ? `${fmt(debt.value, 0)}% of GDP` : '—', meta: debt ? qName(debt.date) : '', threshold: 'Includes debt the government owes its own trust funds; debt held by the public is lower' },
  ]);

  el('verdict').innerHTML =
    (nl ? `Net Fed liquidity is <strong>$${fmt(nl.value / 1000, 2)}tn</strong>, ${nl13 >= 0 ? 'up' : 'down'} $${fmt(Math.abs(nl13), 0)}bn over three months. ` : '') +
    (rp ? `Reserves are ${fmt(rp.value, 1)}% of GDP${scarce != null ? `, against ${fmt(scarce, 1)}% when repo markets seized in September 2019` : ''}. ` : '') +
    (def ? `The federal deficit runs at <strong>${fmt(def.value, 1)}% of GDP</strong> over the last 12 months${defSize ? ', ' + defSize : ''}${is ? `, and gross interest takes ${fmt(is.value, 1)}% of federal receipts` : ''}.` : '');

  await asOfLine('asof', { a: d.WALCL, b: mts, c: gdp });
  setStatus('live', 'Snapshot data');
}
main().catch(e => { console.error(e); setStatus('error', 'Error loading data'); el('verdict').textContent = 'Data failed to load: ' + e.message; });
