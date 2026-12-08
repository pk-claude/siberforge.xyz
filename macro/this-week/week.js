// This Week: surprise-vs-history scan across the key series.
import { el, fmt, sgn, esc, addDays, todayIso, fred, fredInfo, prices, last, at, pctile, yoy, since, change, setStatus, asOfLine, dayName, monthName, daysBetween, ordinal } from '/lib/sf-kit.js';
import { fomcBetween } from '/macro/this-week/schedule.js';

// [id, label, transform, decimals, unit, page]
const U = [
  ['PAYEMS', 'Nonfarm payrolls (monthly change, k)', 'diff', 0, 'k', '/macro/labor/'],
  ['UNRATE', 'Unemployment rate', 'level', 1, '%', '/macro/labor/'],
  ['IC4WSA', 'Initial claims, 4-wk avg', 'thousands', 0, 'k', '/macro/labor/'],
  ['CES0500000003', 'Average hourly earnings, YoY', 'yoy', 1, '%', '/macro/labor/'],
  ['JTSJOL', 'Job openings (JOLTS)', 'level', 0, 'k', '/macro/labor/'],
  ['CPILFESL', 'Core CPI, YoY', 'yoy', 2, '%', '/macro/inflation/'],
  ['CPIAUCSL', 'Headline CPI, YoY', 'yoy', 2, '%', '/macro/inflation/'],
  ['PCEPILFE', 'Core PCE, YoY', 'yoy', 2, '%', '/macro/inflation/'],
  ['CORESTICKM159SFRBATL', 'Sticky-price core CPI', 'level', 2, '%', '/macro/inflation/'],
  ['T5YIFR', '5y5y inflation expectations', 'level', 2, '%', '/macro/inflation/'],
  ['MICH', 'UMich 1-yr inflation expectations', 'level', 1, '%', '/macro/inflation/'],
  ['INDPRO', 'Industrial production, YoY', 'yoy', 1, '%', '/macro/indicators/'],
  ['RRSFS', 'Real retail sales, YoY', 'yoy', 1, '%', '/macro/consumer/'],
  ['UMCSENT', 'UMich consumer sentiment', 'level', 1, '', '/macro/consumer/'],
  ['PSAVERT', 'Personal saving rate', 'level', 1, '%', '/macro/consumer/'],
  ['GDPNOW', 'Atlanta Fed GDPNow', 'level', 1, '%', '/macro/indicators/'],
  ['CFNAI', 'Chicago Fed activity index', 'level', 2, '', '/macro/'],
  ['HOUST', 'Housing starts', 'level', 0, 'k', '/macro/housing/'],
  ['PERMIT', 'Building permits', 'level', 0, 'k', '/macro/housing/'],
  ['EXHOSLUSM495S', 'Existing home sales', 'level', 0, '', '/macro/housing/'],
  ['HSN1F', 'New home sales', 'level', 0, 'k', '/macro/housing/'],
  ['CSUSHPISA', 'Case-Shiller home prices, YoY', 'yoy', 1, '%', '/macro/housing/'],
  ['MORTGAGE30US', '30Y mortgage rate', 'level', 2, '%', '/macro/housing/'],
  ['NFCI', 'Chicago Fed NFCI', 'level', 2, '', '/macro/credit/'],
  ['BAA10Y', 'Baa - 10Y spread', 'level', 2, '%', '/macro/credit/'],
  ['DGS2', '2Y Treasury', 'level', 2, '%', '/macro/policy/'],
  ['DGS10', '10Y Treasury', 'level', 2, '%', '/macro/policy/'],
  ['T10Y3M', '10Y - 3M spread', 'level', 2, '%', '/macro/policy/'],
  ['DTWEXBGS', 'Broad dollar index', 'level', 1, '', '/markets/global/'],
  ['DCOILWTICO', 'WTI crude', 'level', 1, '$', '/markets/global/'],
  ['VIXCLS', 'VIX', 'level', 1, '', '/markets/'],
];
const MKT = [['SPY', 'S&P 500'], ['QQQ', 'Nasdaq-100'], ['IWM', 'Russell 2000'], ['RSP', 'S&P 500 equal-weight'], ['EFA', 'Developed ex-US'], ['EEM', 'Emerging markets'], ['TLT', '20+Y Treasuries'], ['HYG', 'High-yield bonds'], ['GLD', 'Gold'], ['USO', 'Crude oil'], ['UUP', 'US dollar']];

const freqStep = { d: 1, w: 7, m: 30, q: 91 };
function transform(a, t) {
  if (t === 'yoy') { // detect frequency by spacing
    const gap = a.length > 2 ? daysBetween(a[a.length - 2].date, a[a.length - 1].date) : 30;
    return yoy(a, gap > 80 ? 4 : 12);
  }
  if (t === 'thousands') return a.map(o => ({ date: o.date, value: o.value / 1000 }));
  if (t === 'diff') return a.slice(1).map((o, i) => ({ date: o.date, value: o.value - a[i].value }));
  return a;
}

// Size of the latest change against the usual size of this series' changes.
// Median and median absolute deviation instead of mean and standard deviation,
// and the pandemic months left out, so that one extreme episode does not set
// the yardstick (with 2020 included, a normal jobs report looked like nothing).
function robustZ(changes, dates, n, isYoy) {
  const skip = d => (d >= '2020-03-01' && d <= '2020-12-31') || (isYoy && d >= '2021-01-01' && d <= '2021-12-31');
  const pool = [];
  for (let i = changes.length - 2; i >= 0 && pool.length < n; i--) if (!skip(dates[i])) pool.push(changes[i]);
  if (pool.length < 24) return null;
  const sorted = a => [...a].sort((x, y) => x - y);
  const med = a => { const s2 = sorted(a), m = s2.length >> 1; return s2.length % 2 ? s2[m] : (s2[m - 1] + s2[m]) / 2; };
  const m = med(pool);
  let scale = 1.4826 * med(pool.map(v => Math.abs(v - m)));
  if (!(scale > 0)) { // many identical changes (a rate that often does not move): fall back to the standard deviation
    const mu = pool.reduce((a, v) => a + v, 0) / pool.length;
    scale = Math.sqrt(pool.reduce((a, v) => a + (v - mu) ** 2, 0) / (pool.length - 1));
  }
  return scale > 0 ? (changes[changes.length - 1] - m) / scale : 0;
}

function sentence(r) {
  const ch = r.l.value - r.p.value, az = Math.abs(r.z);
  const tiny = Math.abs(ch) < 1.5 * Math.pow(10, -r.dec); // one unit of the last digit shown
  const size = ch === 0 ? 'no change' : tiny ? 'little changed' : az >= 2 ? 'an unusually large move for this series' : az >= 1 ? 'a larger move than usual' : 'a normal-sized move';
  const range = r.pct >= 90 ? ' The level is near the top of its 20-year range.' : r.pct <= 10 ? ' The level is near the bottom of its 20-year range.' : '';
  let extra = '';
  if (r.id === 'PAYEMS' && r.avg3 != null) extra = ` The 3-month average is ${sgn(r.avg3, 0)}k a month.`;
  return `${size.charAt(0).toUpperCase() + size.slice(1)}.${extra}${range}`;
}

async function main() {
  setStatus('stale', 'Loading…');
  const ids = U.map(u => u[0]);
  const [d, px, man] = await Promise.all([fred(ids, '1995-01-01'), prices(MKT.map(m => m[0]), 1), window.SF_FRED ? window.SF_FRED.manifest() : null]);
  const weekAgo = addDays(todayIso(), -8);

  const rows = [];
  for (const [id, label, t, dec, unit, page] of U) {
    let a = d[id] || [];
    const daily = a.length > 2 && daysBetween(a[a.length - 2].date, a[a.length - 1].date) < 5;
    if (daily) a = a.filter((o, i) => i === a.length - 1 || new Date(o.date + 'T00:00:00Z').getUTCDay() === 5); // weekly (Friday) changes for daily series
    const x = transform(a, t);
    if (x.length < 30) continue;
    const l = x[x.length - 1], p = x[x.length - 2];
    const ch = x.slice(1).map((o, i) => o.value - x[i].value);
    const weekly = !daily && x.length > 2 && daysBetween(x[x.length - 2].date, l.date) < 10;
    const quarterly = !daily && !weekly && daysBetween(x[x.length - 2].date, l.date) > 80;
    // About 10 years of changes: 520 weeks, 120 months or 40 quarters.
    const z = robustZ(ch, x.slice(1).map(o => o.date), daily || weekly ? 520 : quarterly ? 40 : 120, t === 'yoy');
    if (z == null) continue;
    const info = man?.series?.[id];
    const changed = info && info.changedAt ? info.changedAt.slice(0, 10) : null;
    const fresh = changed && changed >= weekAgo ? true : daysBetween(l.date, todayIso()) <= 10;
    const avg3 = id === 'PAYEMS' && x.length >= 3 ? (x[x.length - 1].value + x[x.length - 2].value + x[x.length - 3].value) / 3 : null;
    rows.push({ id, label, dec, unit, page, l, p, z, pct: pctile(x, 20), fresh, daily, weekly, changed, avg3 });
  }
  const v = (r, val) => `${r.unit === '$' ? '$' : ''}${fmt(val, r.dec)}${r.unit && r.unit !== '$' ? r.unit : ''}`;
  const period = r => r.daily ? 'wk to ' + dayName(r.l.date) : r.weekly ? 'wk of ' + dayName(r.l.date) : monthName(r.l.date);

  // Released in the last 7 days: monthly, quarterly and weekly series whose
  // data changed in the snapshot. Daily market series change every day and are
  // covered by the markets table. Kept in catalog order (jobs first), so a
  // release is listed whether or not its move was large.
  const cut = addDays(todayIso(), -7);
  const released = rows.filter(r => !r.daily && r.changed && r.changed >= cut);
  if (el('tbl-new')) {
    el('tbl-new').innerHTML = released.length
      ? `<thead><tr><th>Release</th><th>Updated</th><th>Period</th><th>Latest</th><th>Prior</th><th>Change</th><th>How big is that?</th></tr></thead><tbody>` +
        released.map(r => `<tr class="${Math.abs(r.z) >= 2 ? 'sf-hl' : ''}"><th><a href="${r.page}">${esc(r.label)}</a></th><td class="muted">${dayName(r.changed)}</td>
          <td class="muted">${period(r)}</td><td>${v(r, r.l.value)}</td><td>${v(r, r.p.value)}</td>
          <td class="${r.l.value - r.p.value >= 0 ? 'pos' : 'neg'}">${sgn(r.l.value - r.p.value, r.dec)}</td><td style="text-align:left;white-space:normal">${sentence(r)}</td></tr>`).join('') + '</tbody>'
      : `<tbody><tr><td class="muted" style="text-align:left">No tracked monthly or weekly release changed in the data snapshot in the last 7 days${man?.generatedAt ? ' (snapshot of ' + dayName(man.generatedAt.slice(0, 10)) + ')' : ''}.</td></tr></tbody>`;
  }

  rows.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
  el('tbl-moves').innerHTML = `<thead><tr><th>Series</th><th>Period</th><th>Latest</th><th>Prior</th><th>Change</th><th>Size vs usual</th><th>20y pct</th></tr></thead><tbody>` +
    rows.slice(0, 15).map(r => `<tr class="${Math.abs(r.z) >= 2 ? 'sf-hl' : ''}"><th><a href="${r.page}">${esc(r.label)}</a>${r.fresh ? ' <span class="muted">&middot; new</span>' : ''}</th>
      <td class="muted">${period(r)}</td><td>${v(r, r.l.value)}</td><td>${v(r, r.p.value)}</td>
      <td class="${r.l.value - r.p.value >= 0 ? 'pos' : 'neg'}">${sgn(r.l.value - r.p.value, r.dec)}</td><td>${sgn(r.z, 1)}</td><td>${r.pct}</td></tr>`).join('') + '</tbody>';

  const ext = rows.filter(r => r.pct >= 95 || r.pct <= 5).sort((a, b) => Math.abs(b.pct - 50) - Math.abs(a.pct - 50));
  el('extremes').innerHTML = ext.map(r => `<li><b><a href="${r.page}" style="color:inherit">${esc(r.label)}</a></b> at ${v(r, r.l.value)}: <span style="color:var(--accent)">${r.pct >= 100 ? 'the highest' : r.pct <= 0 ? 'the lowest' : 'the ' + ordinal(r.pct) + ' percentile'}</span> of the last 20 years.</li>`).join('') || '<li class="muted">No tracked series is in the top or bottom 5% of its 20-year range.</li>';

  // Calendar: FRED release dates from the API, plus Fed decision days, which
  // FRED does not list. Shown even if the API is unavailable.
  {
    const today = todayIso(), horizon = addDays(today, 14);
    let items = [], apiOk = true;
    try {
      const rj = await (await fetch('/api/releases?days=14')).json();
      items = (rj.releases || []).map(x => ({ date: x.date, short: x.short, name: x.name }));
    } catch (e) { apiOk = false; }
    items = items.concat(fomcBetween(today, horizon)).sort((a, b) => a.date.localeCompare(b.date));
    const when = d => { const n = daysBetween(today, d); return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : 'in ' + n + ' days'; };
    el('calendar').innerHTML = (items.map(x => `<li><b>${esc(x.short)}</b> <span class="muted">${esc(x.name)}</span><br>${dayName(x.date)} &middot; ${when(x.date)}${x.scheduled ? ' <span class="muted">&middot; scheduled, from the Fed calendar</span>' : ''}</li>`).join('')
      || '<li class="muted">No tracked releases in the next 14 days.</li>')
      + (apiOk ? '' : '<li class="muted">Data release dates are unavailable right now; only Fed decision days are shown.</li>');
  }

  // Markets
  const wk = s => { const a = px[s] || []; if (a.length < 6) return null; return (a[a.length - 1].value / a[a.length - 6].value - 1) * 100; };
  const bp = id => { const a = d[id] || []; const l = last(a); if (!l) return null; const p = at(a, addDays(l.date, -7)); return p ? (l.value - p.value) * 100 : null; };
  el('tbl-mkt').innerHTML = `<thead><tr><th>Market</th><th>Last</th><th>1 week</th></tr></thead><tbody>` +
    MKT.map(([s, l]) => { const a = px[s] || [], w = wk(s); return `<tr><th>${l} <span class="muted">${s}</span></th><td>${a.length ? '$' + fmt(last(a).value, 2) : '—'}</td><td class="${w >= 0 ? 'pos' : 'neg'}">${w == null ? '—' : sgn(w, 1) + '%'}</td></tr>`; }).join('') +
    [['DGS2', '2Y Treasury'], ['DGS10', '10Y Treasury'], ['BAA10Y', 'Baa - 10Y spread']].map(([id, l]) => { const b = bp(id); return `<tr><th>${l}</th><td>${fmt(last(d[id])?.value, 2)}%</td><td>${b == null ? '—' : sgn(b, 0) + 'bp'}</td></tr>`; }).join('') + '</tbody>';

  const big = rows.filter(r => Math.abs(r.z) >= 2);
  const spyW = wk('SPY');
  el('verdict').innerHTML = (big.length
    ? `<strong>${big.length} series</strong> moved at least twice as much as usual in the latest reading: ${big.slice(0, 4).map(r => `${esc(r.label)} (${sgn(r.z, 1)})`).join(', ')}. `
    : 'No tracked series moved by twice its usual amount in its latest reading. ') +
    (released.length ? `${released.length} tracked release${released.length === 1 ? '' : 's'} came out in the last 7 days${released.some(r => r.id === 'PAYEMS') ? ', including the jobs report' : ''}. ` : '') +
    (ext.length ? `${ext.length} sit at the edge of their 20-year range, led by ${esc(ext[0].label)} (${ext[0].pct >= 100 ? 'a 20-year high' : ext[0].pct <= 0 ? 'a 20-year low' : ordinal(ext[0].pct) + ' percentile'}). ` : '') +
    (spyW != null ? (Math.abs(spyW) < 0.05 ? 'The S&P 500 is flat on the week.' : `The S&P 500 is ${sgn(spyW, 1)}% on the week.`) : '');

  await asOfLine('asof', { a: d.IC4WSA, b: d.DGS10 });
  setStatus('live', 'Snapshot data');
}
main().catch(e => { console.error(e); setStatus('error', 'Error loading data'); el('verdict').textContent = 'Data failed to load: ' + e.message; });
