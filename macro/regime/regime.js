// Regime page: where growth and core inflation sit against their own ten-year
// norms, and what the S&P 500 and its sectors did after each combination.
import { page, lede, kpis, charts } from '/lib/desk.js';
import { F } from '/lib/metrics.js';
import { el, last, fred, prices, monthName, esc } from '/lib/sf-kit.js';
import { quadrantPanel } from '/macro/regime/quadrant-panel.js';
import { buildRegimeMap, regimeCall, regimeDistribution, sixMonthAnnualized, toMonthlyMap, NEUTRAL_Z, REGIMES, axisWords } from '/macro/regime/regimes.js';
import { buildRegimeReturnsTable, regimeExcessStats } from '/macro/regime/regime-returns.js';
import { SECTOR_PROFILES, REGIME_NARRATIVES } from '/macro/regime/sector-profiles.js';

const ORDER = ['reflation', 'goldilocks', 'stagflation', 'disinflation'];
const SECTORS = Object.keys(SECTOR_PROFILES).filter(s => s !== 'SPY');
const WHAT = { reflation: 'Growth and inflation both above normal', goldilocks: 'Growth above normal, inflation below', stagflation: 'Growth below normal, inflation above', disinflation: 'Growth and inflation both below normal' };
const mon = ym => monthName(ym + '-01');
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const median = a => { const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };

page(async () => {
  const from = `${new Date().getUTCFullYear() - 40}-01-01`;
  const px = prices(['SPY', ...SECTORS], 30);
  const d = await fred(['CPILFESL', 'INDPRO', 'PAYEMS', 'RRSFS'], from);
  const map = buildRegimeMap({ cpi: d.CPILFESL, indpro: d.INDPRO, payems: d.PAYEMS, rrsfs: d.RRSFS }), call = regimeCall(map, 3);
  const latest = map.get(call.ym), named = call.regime ? REGIMES[call.regime] : null, z = F.chg(2);

  // ---- head ----
  lede({
    lede: named ? `${named.label} since ${mon(call.since)}: ${axisWords(call.g, call.sg, 'growth')}, ${axisWords(call.i, call.si, 'core inflation')}.` : 'No clear regime: growth and core inflation are not both away from their ten-year norms.',
    body: `Averaged over the last three complete months, growth is <b>${z(call.g)}</b> and core inflation <b>${z(call.i)}</b> standard deviations from normal. A quadrant is named only when both are more than ${NEUTRAL_Z} away. It has read ${named ? `<b>${named.label}</b>` : '<b>no clear regime</b>'} since ${mon(call.since)}; since 1996 the reading has changed about ${call.changesPerYear.toFixed(1)} times a year. It describes the present and does not forecast. &ldquo;Normal&rdquo; is each series&rsquo; own last ten years, which include 2021 to 2023, so normal inflation here is above the Fed&rsquo;s 2% goal.`,
  });

  // ---- the inputs ----
  const K = (id, name) => {
    const r = sixMonthAnnualized(toMonthlyMap(d[id])).map(o => ({ date: o.ym + '-01', value: o.value })), l = last(r);
    return { name, title: 'Six-month change at an annual rate', val: F.pct(1)(l.value), series: r, when: monthName(l.date), meta: `<span>10-year median <b>${F.pct(1)(median(r.slice(-120).map(o => o.value)))}</b></span>` };
  };
  const hist = call.history.map(h => ({ date: h.ym + '-01', g: h.g, i: h.i })), S = k => hist.map(h => ({ date: h.date, value: h[k] }));
  kpis('kpis', [
    { name: 'Growth, against normal', val: z(call.g), series: S('g'), when: mon(call.ym), meta: `<span>Latest month <b>${z(latest.growthZ)}</b></span>` },
    K('PAYEMS', 'Payrolls'), K('INDPRO', 'Industrial production'), K('RRSFS', 'Real retail sales'), K('CPILFESL', 'Core CPI'),
    { name: 'Inflation, against normal', val: z(call.i), series: S('i'), when: mon(call.ym), meta: `<span>Latest month <b>${z(latest.inflationZ)}</b></span>` },
  ], d);

  // ---- charts ----
  const refs = [{ v: NEUTRAL_Z, label: 'Above normal' }, { v: -NEUTRAL_Z, label: 'Below normal', below: true }];
  await charts('charts', [
    { title: 'Growth against its ten-year norm', unit: 'Standard deviations, 3-month average, capped at 3', f: F.num(2), refs, series: [{ name: 'Growth', data: S('g') }], src: 'Siberforge, from FRED data' },
    { title: 'Core inflation against its ten-year norm', unit: 'Standard deviations, 3-month average, capped at 3', f: F.num(2), refs, series: [{ name: 'Core inflation', data: S('i'), c: 2 }], src: 'Siberforge, from FRED data' },
  ], { title: 'Where the economy is', range: '10Y' });
  el('charts').querySelector('.dk-grid').insertAdjacentHTML('afterbegin', quadrantPanel(map, call));

  // ---- what came next ----
  const p = await px.catch(() => ({})), host = el('next');
  if (!p.SPY || p.SPY.length < 500) { host.innerHTML = '<div class="dk-bar"><h2>What came next</h2></div><div class="dk-panel dk-empty" style="min-height:90px">Prices did not load. Try again in a few minutes.</div>'; return; }
  const total = buildRegimeReturnsTable(p, map, [1, 3, 6]), over = {};
  for (const h of [1, 3, 6]) { over[h] = {}; for (const s of SECTORS) if (p[s]) over[h][s] = regimeExcessStats(p[s], p.SPY, map, h); }
  const view = { h: 6, vs: false };
  const seg = (name, list, cur) => `<div class="dk-range" role="group" aria-label="${name}">${list.map(([v, t]) => `<button type="button" data-${name === 'Horizon' ? 'h' : 'vs'}="${v}" aria-pressed="${String(v) === String(cur)}">${t}</button>`).join('')}</div>`;
  host.innerHTML = `<div class="dk-bar"><h2>What came next, since ${p.SPY[0].date.slice(0, 4)}</h2><div class="dk-bar-side">${seg('Horizon', [[1, '1 month'], [3, '3 months'], [6, '6 months']], 6)}${seg('Measure', [[0, 'Total return'], [1, 'Against the S&amp;P 500']], 0)}</div></div>
    <div class="dk-grid dk-grid--2"><div class="dk-panel dk-scroll" id="by-sector"></div><div class="dk-stack"><div class="dk-panel dk-scroll" id="by-quad"></div><div class="dk-panel" id="tilt"></div></div></div>`;
  // Tint: blue above zero, orange below, stronger as the number grows.
  const cell = (v, n, full, tip) => { if (!Number.isFinite(v) || n < 12) return '<td class="dk-old">\u2014</td>'; const a = Math.min(34, Math.abs(v) / full * 34).toFixed(0); return `<td class="dk-heat${n < 24 ? ' dk-old' : ''}" title="${esc(tip)}" style="--h:color-mix(in srgb, var(--c${v < 0 ? 2 : 1}) ${a}%, transparent)">${F.spct(1)(v)}</td>`; };
  const draw = () => {
    const { h, vs } = view, full = vs ? { 1: 1, 3: 2.5, 6: 4 }[h] : { 1: 2, 3: 5, 6: 10 }[h];
    const rows = (vs ? SECTORS : ['SPY', ...SECTORS]).filter(s => total[s]);
    el('by-sector').innerHTML = `<div class="dk-panel-head"><h3>${vs ? 'Average return less the S&amp;P 500&rsquo;s' : 'Average return'}, next ${h === 1 ? 'month' : h + ' months'}</h3><span class="dk-hint">grey = under 24 months of history</span></div>
      <table class="dk-table"><thead><tr><th scope="col"><span class="sr-only">Sector</span></th>${ORDER.map(r => `<th scope="col">${REGIMES[r].label.replace(', ', ',<br>')}</th>`).join('')}</tr></thead><tbody>${rows.map(s => `<tr><th scope="row"${s === 'SPY' ? ' style="font-weight:600"' : ''}>${SECTOR_PROFILES[s].label} <span class="dk-old">${s}</span></th>${ORDER.map(r => {
        const c = vs ? (over[h][s] || {})[r] : total[s][r][h]; if (!c) return cell(NaN, 0);
        return cell(c.mean, c.n, full, `${c.n} months${vs ? ` since ${c.first}; t-statistic ${c.t.toFixed(1)}, corrected for overlap` : `; median ${F.spct(1)(c.median)}, worst ${F.spct(1)(c.min)}, best ${F.spct(1)(c.max)}`}`);
      }).join('')}</tr>`).join('')}</tbody></table>`;
    const n = regimeDistribution(new Map([...map].filter(([ym]) => ym >= '1996-01'))), all = ORDER.reduce((t, r) => t + n[r], 0);
    el('by-quad').innerHTML = `<div class="dk-panel-head"><h3>S&amp;P 500 after each quadrant, next ${h === 1 ? 'month' : h + ' months'}</h3></div>
      <table class="dk-table"><thead><tr><th scope="col"><span class="sr-only">Quadrant</span></th><th scope="col">Share of months</th><th scope="col">Average</th><th scope="col">Median</th><th scope="col">Worst</th><th scope="col">Best</th></tr></thead><tbody>${ORDER.map(r => { const c = total.SPY[r][h]; return `<tr title="${esc(REGIME_NARRATIVES[r].body)}"><th scope="row">${REGIMES[r].label}<span class="dk-sub">${WHAT[r]}</span></th><td class="dk-old">${F.pct(0)(n[r] / all * 100)}</td><td class="dk-now">${F.spct(1)(c.mean)}</td><td>${F.spct(1)(c.median)}</td><td class="dk-old">${F.spct(1)(c.min)}</td><td class="dk-old">${F.spct(1)(c.max)}</td></tr>`; }).join('')}</tbody></table>`;
  };
  draw();
  host.addEventListener('click', e => {
    const b = e.target.closest('.dk-range button'); if (!b) return;
    b.parentElement.querySelectorAll('button').forEach(o => o.setAttribute('aria-pressed', String(o === b)));
    if (b.dataset.h) view.h = +b.dataset.h; else view.vs = b.dataset.vs === '1';
    draw();
  });

  // Eleven sectors are tested at once, so |t| >= 2 would flag one by chance
  // about four times in ten. 2.8 holds the chance of any false tilt near 5%.
  const T = 2.8, MIN = 36;
  const clear = call.regime ? SECTORS.map(s => ({ s, c: (over[6][s] || {})[call.regime] })).filter(o => o.c && o.c.n >= MIN && Math.abs(o.c.t) >= T).sort((a, b) => b.c.mean - a.c.mean) : [];
  el('tilt').innerHTML = `<div class="dk-panel-head"><h3>Is there a sector tilt to take from this?</h3></div><p class="dk-pad">${!call.regime
    ? '<b>No.</b> No quadrant is named today, so no sector record applies. This fills in once growth and inflation both move clearly away from normal.'
    : clear.length ? `After months labelled &ldquo;${named.label}&rdquo;, ${clear.map(o => `<b>${SECTOR_PROFILES[o.s].label}</b> ${o.c.mean > 0 ? 'beat' : 'lagged'} the S&amp;P 500 by ${Math.abs(o.c.mean).toFixed(1)} points over six months (t = ${o.c.t.toFixed(1)}, ${o.c.n} months)`).join('; ')}. These are past averages, not forecasts.`
      : `<b>No.</b> After months labelled &ldquo;${named.label}&rdquo;, no sector&rsquo;s six-month return against the S&amp;P 500 can be told apart from chance (every t-statistic is under ${T}).`}
    The <a href="/tools/backtest/">backtest</a> trades this rule month by month on what was known at the time, after costs.</p>`;
});
