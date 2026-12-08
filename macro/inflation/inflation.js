// Inflation Persistence page controller.
//
// Decomposes the current inflation print into its durable vs. reversible
// components. Answers: "Is this inflation episode structural (sticky/wages/
// shelter) or cyclical (energy/goods/used cars)?"
//
// Same visual pattern as the cycle page: composite score hero, 4 analytical
// sections with charts + tiles + interpretation, synthesis.

import { computeInflationScore as shared_computeInflationScore, phaseFor as shared_phaseFor, renderMethodology as shared_renderMethodology, renderMethodology, synthesisHtml, ordinal, realWages as shared_realWages, shelterIndex, headerHtml } from '/lib/composite-scores.js';
import { asOfLine, pctile } from '/lib/sf-kit.js';
import { inflationVsGoal } from '/macro/state-core.js';

const state = {
  series: {},
  recessionRanges: [],
};
const charts = {};

function el(id) { return document.getElementById(id); }
function fmt(n, d = 2) { return Number.isFinite(n) ? n.toFixed(d) : '—'; }
function setStatus(kind, text) {
  el('refresh-indicator').className = `dot ${kind}`;
  el('refresh-text').textContent = text;
}
async function fetchJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.json();
}
// Mean of a series over 2015-2019, the last stretch of low, stable inflation.
function avg1519(s) {
  const x = (s || []).filter(o => o.date >= '2015-01-01' && o.date <= '2019-12-31' && Number.isFinite(o.value));
  return x.length ? x.reduce((a, o) => a + o.value, 0) / x.length : null;
}
function latestValue(series) { return series && series.length ? series[series.length - 1] : null; }
function percentile(series, val) {
  if (!series || !series.length || !Number.isFinite(val)) return null;
  const sorted = series.map(o => o.value).filter(Number.isFinite).sort((a, b) => a - b);
  let lo = 0;
  for (let i = 0; i < sorted.length; i++) { if (sorted[i] <= val) lo = i + 1; else break; }
  return Math.round((lo / sorted.length) * 100);
}

// Year-over-year % change from a monthly INDEX-LEVEL series (e.g., CPIAUCSL).
function yoyPct(series) {
  const out = [];
  for (let i = 12; i < series.length; i++) {
    const cur = series[i].value, prev = series[i - 12].value;
    if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev <= 0) continue;
    out.push({ date: series[i].date, value: (cur / prev - 1) * 100 });
  }
  return out;
}

// 6-month annualized change from monthly index-level series (captures momentum
// better than YoY which smears 12 months of base effects).
function sixMonthAnnualized(series) {
  const out = [];
  for (let i = 6; i < series.length; i++) {
    const cur = series[i].value, prev = series[i - 6].value;
    if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev <= 0) continue;
    const ann = (Math.pow(cur / prev, 2) - 1) * 100;
    out.push({ date: series[i].date, value: ann });
  }
  return out;
}

// n-month annualized change from a monthly index-level series.
function annualizedN(series, n) {
  const out = [];
  for (let i = n; i < series.length; i++) {
    const cur = series[i].value, prev = series[i - n].value;
    if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev <= 0) continue;
    out.push({ date: series[i].date, value: (Math.pow(cur / prev, 12 / n) - 1) * 100 });
  }
  return out;
}
const monthLabel = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const signed = (n, d = 1) => Number.isFinite(n) ? (n > 0 ? '+' : '') + n.toFixed(d) : 'n/a';

// How far the recent pace sits from the 12-month rate, in words.
function paceWords(shortRate, yearRate) {
  if (!Number.isFinite(shortRate) || !Number.isFinite(yearRate)) return '';
  const d = shortRate - yearRate;
  return d > 0.3 ? 'above' : d < -0.3 ? 'below' : 'in line with';
}

// "Anchored" has one definition on this page: the 5-year and 10-year
// breakevens both sit inside the middle 80% (10th to 90th percentile) of
// their own last 20 years. Above that band on either tenor reads as drifting
// up, below it as drifting down. No fixed level is used.
function anchorRead() {
  const be5 = state.series.T5YIE || [], be10 = state.series.T10YIE || [];
  if (!be5.length || !be10.length) return null;
  const p5 = pctile(be5, 20), p10 = pctile(be10, 20);
  if (p5 == null || p10 == null) return null;
  const hi = Math.max(p5, p10), lo = Math.min(p5, p10);
  const state_ = hi > 90 ? 'high' : lo < 10 ? 'low' : 'anchored';
  return { p5, p10, state: state_,
    words: state_ === 'anchored' ? 'anchored' : state_ === 'high' ? 'above their usual range' : 'below their usual range' };
}
const bandStatus = p => p == null ? '' : (p > 97 || p < 3) ? 'warn' : (p > 90 || p < 10) ? 'caution' : 'ok';

// Productivity trend: annualized growth in nonfarm business output per hour
// over the last five years (20 quarters), which smooths the quarterly noise.
function productivityTrend() {
  const q = (state.series.OPHNFB || []).filter(o => Number.isFinite(o.value));
  if (q.length < 21) return null;
  const a = q[q.length - 1], b = q[q.length - 21];
  return { value: (Math.pow(a.value / b.value, 1 / 5) - 1) * 100, from: b.date, to: a.date };
}

// The usual wedge between core CPI and core PCE (2000-2019 average), used to
// flag when the CPI reads oddly low against PCE.
function cpiPceWedge() {
  const c = state.series._coreYoy || [], p = state.series._pceYoy || [];
  const pm = new Map(p.map(o => [o.date, o.value]));
  const d = c.filter(o => pm.has(o.date)).map(o => ({ date: o.date, value: o.value - pm.get(o.date) }));
  const base = d.filter(o => o.date >= '2000-01-01' && o.date <= '2019-12-31');
  if (!base.length || !d.length) return null;
  return { usual: base.reduce((t, o) => t + o.value, 0) / base.length, now: d[d.length - 1].value, date: d[d.length - 1].date };
}

// ---------- Bottom line ----------

function renderBottomLine() {
  const tgt = el('bottomline'); if (!tgt) return;
  const g = inflationVsGoal(state.series);
  if (!g) { tgt.hidden = true; return; }
  const col = v => !Number.isFinite(v) ? '' : v >= 3 ? 'var(--red, #ef4f5a)' : v >= 2.5 ? 'var(--amber, #f7a700)' : 'var(--green, #3ecf8e)';
  const pace3 = paceWords(g.core3, g.core12), pace6 = paceWords(g.core6, g.core12);
  const dirText = g.dir === 'rising' ? 'the recent pace is faster than the 12-month rate, so the trend is rising'
    : g.dir === 'easing' ? 'the recent pace is slower than the 12-month rate, so the trend is easing'
    : 'the recent pace matches the 12-month rate, so the trend is steady';
  const gapTxt = Math.abs(g.gap) < 0.25 ? 'close to' : `${fmt(Math.abs(g.gap), 1)} points ${g.gap > 0 ? 'above' : 'below'}`;
  const lcpi = latestValue(state.series._coreYoy || []);
  const w = cpiPceWedge();
  const anc = anchorRead();
  let p1 = `Core PCE inflation is <b>${fmt(g.core12, 1)}%</b> over 12 months, ${gapTxt} the Fed&rsquo;s 2% goal. ` +
    `Over the last 6 months it ran at ${fmt(g.core6, 1)}% annualized and over the last 3 months at <b>${fmt(g.core3, 1)}%</b>: ${dirText}. `;
  if (Number.isFinite(g.head12)) p1 += `Headline PCE, the measure the goal is defined on, is ${fmt(g.head12, 1)}%. `;
  if (anc) p1 += `Market-implied expectations are ${anc.words} (5-year and 10-year breakevens at the ${ordinal(anc.p5)} and ${ordinal(anc.p10)} percentile of their own 20 years).`;
  let p2 = '';
  if (w && lcpi && w.now < w.usual - 0.3) {
    p2 = `<p><b>Read CPI with care.</b> Core CPI shows ${fmt(lcpi.value, 1)}% over 12 months, ${fmt(Math.abs(w.now), 1)} points ${w.now < 0 ? 'below' : 'above'} core PCE. ` +
      `From 2000 to 2019 core CPI averaged ${fmt(Math.abs(w.usual), 1)} points ${w.usual >= 0 ? 'above' : 'below'} core PCE, so the CPI is about ${fmt(w.usual - w.now, 1)} points lower than its usual relationship implies. ` +
      `The likely cause is the October 2025 government shutdown: no CPI was collected that month (it is interpolated here) and some prices were carried forward, which depresses 12-month CPI rates that span the gap. ` +
      `PCE has no such hole, so it is the cleaner read until the gap drops out of the 12-month window.</p>`;
  }
  const kpi = (l, v, s, c) => `<div class="sf-kpi"${c ? ` style="--kpi:${c}"` : ''}><div class="sf-kpi-l">${l}</div><div class="sf-kpi-v">${v}</div><div class="sf-kpi-s">${s}</div></div>`;
  tgt.innerHTML = `<h2>Bottom line</h2><p>${p1}</p>${p2}
    <div class="sf-kpis">
      ${kpi('Core PCE, 12-month', `${fmt(g.core12, 1)}%`, `${monthLabel(g.date)} · goal 2.0%${Number.isFinite(g.chg6) ? ` · ${signed(g.chg6, 1)}pp vs 6 months ago` : ''}`, col(g.core12))}
      ${kpi('Core PCE, 6-month', `${fmt(g.core6, 1)}%`, `annualized · ${pace6} the 12-month rate`, col(g.core6))}
      ${kpi('Core PCE, 3-month', `${fmt(g.core3, 1)}%`, `annualized · ${pace3} the 12-month rate`, col(g.core3))}
      ${Number.isFinite(g.head12) ? kpi('Headline PCE, 12-month', `${fmt(g.head12, 1)}%`, 'the goal is defined on this measure', col(g.head12)) : ''}
      ${lcpi ? kpi('Core CPI, 12-month', `${fmt(lcpi.value, 1)}%`, p2 ? 'likely understated, see note' : monthLabel(lcpi.date), '') : ''}
    </div>`;
}

// Align two monthly series by date: return [{date, a, b}].
function pairByDate(a, b) {
  const map = new Map(a.map(o => [o.date, o.value]));
  const out = [];
  for (const o of b) {
    if (map.has(o.date)) out.push({ date: o.date, a: map.get(o.date), b: o.value });
  }
  return out;
}

// NBER range loading + shading plugin (copied pattern from cycle.js).
async function loadRecessionRanges() {
  const j = await fetchJSON('/api/fred?series=USREC&start=1960-01-01');
  const obs = j.series[0]?.observations || [];
  const ranges = [];
  let inR = false, rs = null;
  for (const o of obs) {
    const v = Number(o.value);
    if (v === 1 && !inR) { rs = o.date; inR = true; }
    else if (v === 0 && inR) { ranges.push({ start: rs, end: o.date }); inR = false; }
  }
  if (inR && rs) ranges.push({ start: rs, end: obs[obs.length - 1].date });
  state.recessionRanges = ranges;
}
const nberShadingPlugin = {
  id: 'nberShading',
  beforeDatasetsDraw(chart, args, opts) {
    const ranges = opts?.ranges;
    if (!ranges || !ranges.length) return;
    const { ctx, chartArea: a, scales: s } = chart;
    if (!a || !s.x) return;
    ctx.save();
    ctx.fillStyle = 'rgba(239, 79, 90, 0.10)';
    for (const r of ranges) {
      const x1 = s.x.getPixelForValue(new Date(r.start).getTime());
      const x2 = s.x.getPixelForValue(new Date(r.end).getTime());
      if (x2 < a.left || x1 > a.right) continue;
      ctx.fillRect(Math.max(x1, a.left), a.top, Math.min(x2, a.right) - Math.max(x1, a.left), a.bottom - a.top);
    }
    ctx.restore();
  },
};

function thresholdLinePlugin(thresholds) {
  return {
    id: `thresholds-${Math.random().toString(36).slice(2)}`,
    afterDatasetsDraw(chart) {
      const { ctx, chartArea: a, scales: s } = chart;
      if (!a) return;
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1;
      for (const t of thresholds) {
        const y = s.y.getPixelForValue(t.value);
        if (y < a.top || y > a.bottom) continue;
        ctx.strokeStyle = t.color || 'rgba(138, 148, 163, 0.5)';
        ctx.beginPath(); ctx.moveTo(a.left, y); ctx.lineTo(a.right, y); ctx.stroke();
        ctx.fillStyle = t.color || 'rgba(138, 148, 163, 0.8)';
        ctx.font = '10px Inter, sans-serif';
        ctx.fillText(t.label, a.left + 4, y - 3);
      }
      ctx.restore();
    },
  };
}

function timeSeriesChart(canvas, datasets, opts = {}) {
  if (charts[canvas.id]) charts[canvas.id].destroy();
  const pluginOpts = { nberShading: { ranges: state.recessionRanges } };
  const chartOpts = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { labels: { color: '#e5e9ee', font: { size: 11 }, boxWidth: 12 } },
      tooltip: { backgroundColor: '#13171c', borderColor: '#232b35', borderWidth: 1 },
      ...pluginOpts,
    },
    scales: {
      x: { type: 'time', time: { unit: 'year' },
           grid: { color: 'rgba(255,255,255,0.04)' },
           ticks: { color: '#8a94a3', font: { size: 10 } } },
      y: { grid: { color: 'rgba(255,255,255,0.04)' },
           ticks: { color: '#8a94a3', font: { size: 10 }, callback: opts.yTicks },
           title: { display: !!opts.yTitle, text: opts.yTitle, color: '#8a94a3', font: { size: 11 } } },
    },
  };
  if (opts.yMin !== undefined) chartOpts.scales.y.min = opts.yMin;
  if (opts.yMax !== undefined) chartOpts.scales.y.max = opts.yMax;
  charts[canvas.id] = new Chart(canvas.getContext('2d'), {
    type: 'line',
    data: { datasets },
    options: chartOpts,
    plugins: [nberShadingPlugin, ...(opts.extraPlugins || [])],
  });
  return charts[canvas.id];
}

function renderTiles(containerId, tiles) {
  const tgt = el(containerId);
  if (!tgt) return;
  tgt.innerHTML = tiles.map(t => {
    const statusClass = t.status ? `cycle-tile-${t.status}` : '';
    const metricAttr = t.metric ? ` data-tile-metric="${t.metric}"` : '';
    return `<div class="cycle-tile ${statusClass}"${metricAttr} title="${t.help || ''}">
      <div class="cycle-tile-label">${t.label}</div>
      <div class="cycle-tile-value">${t.value}</div>
      <div class="cycle-tile-meta">${t.meta || ''}</div>
      ${t.threshold ? `<div class="cycle-tile-threshold">${t.threshold}</div>` : ''}
    </div>`;
  }).join('');
}

// ---------- data load (batched, partial-failure tolerant) ----------

async function loadSeries() {
  const start = '1990-01-01';
  const batches = [
    ['CPIAUCSL', 'CPILFESL', 'PCEPILFE', 'PCEPI'],           // Section 1
    ['CORESTICKM159SFRBATL', 'COREFLEXCPIM159SFRBATL', 'CPIHOSSL', 'CUSR0000SAH1'],  // Section 2
    ['T5YIE', 'T10YIE', 'T5YIFR', 'MICH'],          // Section 3
    ['CES0500000003', 'OPHNFB'],                               // Section 4
  ];
  const errors = [];
  for (const b of batches) {
    try {
      const j = await fetchJSON(`/api/fred?series=${b.join(',')}&start=${start}`);
      for (const s of j.series) state.series[s.id] = s.observations;
      if (j.errors && j.errors.length) errors.push(...j.errors);
    } catch (err) {
      console.warn(`Batch ${b.join(',')} failed entirely:`, err);
      errors.push({ id: b.join(','), error: String(err.message || err) });
    }
  }
  if (errors.length) console.warn('[inflation] missing series:', errors);

  // Precompute derived series.
  if (state.series.CPIAUCSL) state.series._headlineYoy = yoyPct(state.series.CPIAUCSL);
  if (state.series.CPILFESL) state.series._coreYoy     = yoyPct(state.series.CPILFESL);
  if (state.series.PCEPILFE) state.series._pceYoy      = yoyPct(state.series.PCEPILFE);
  if (state.series.CPILFESL) state.series._core6m      = sixMonthAnnualized(state.series.CPILFESL);
  if (state.series.PCEPI)    state.series._pceHeadYoy  = yoyPct(state.series.PCEPI);
  if (state.series.PCEPILFE) state.series._pce3m       = annualizedN(state.series.PCEPILFE, 3);
  if (state.series.PCEPILFE) state.series._pce6m       = annualizedN(state.series.PCEPILFE, 6);
  state.shelterIsTrue = !!(state.series.CUSR0000SAH1 && state.series.CUSR0000SAH1.length);
  state.series._shelterYoy = yoyPct(shelterIndex(state.series));
  if (state.series.CES0500000003) state.series._wageYoy = yoyPct(state.series.CES0500000003);
  // Real wages = hourly earnings YoY minus headline CPI YoY (shared definition).
  state.series._realWages = shared_realWages(state.series);
}

// ---------- Section 1: Headline vs Core vs PCE ----------

function renderHeadlineSection() {
  const h = state.series._headlineYoy || [];
  const c = state.series._coreYoy     || [];
  const p = state.series._pceYoy      || [];

  timeSeriesChart(el('chart-headline'), [
    { label: 'Headline CPI YoY', data: h.map(o => ({ x: o.date, y: o.value })),
      borderColor: '#5a9cff', borderWidth: 1.6, pointRadius: 0, fill: false, tension: 0.1 },
    { label: 'Core CPI YoY', data: c.map(o => ({ x: o.date, y: o.value })),
      borderColor: '#f7a700', backgroundColor: 'rgba(247, 167, 0, 0.10)', borderWidth: 1.8, pointRadius: 0, fill: true, tension: 0.1 },
    { label: 'Core PCE YoY (Fed’s preferred gauge)', data: p.map(o => ({ x: o.date, y: o.value })),
      borderColor: '#3ecf8e', borderWidth: 1.6, pointRadius: 0, fill: false, tension: 0.1 },
  ], {
    yTitle: 'YoY (%)',
    extraPlugins: [thresholdLinePlugin([
      { value: 2, label: '2%: Fed target', color: 'rgba(62, 207, 142, 0.7)' },
    ])],
  });

  const lh = latestValue(h), lc = latestValue(c), lp = latestValue(p);
  const l6 = latestValue(state.series._core6m || []);
  const p3 = latestValue(state.series._pce3m || []), p6 = latestValue(state.series._pce6m || []);
  const tiles = [
    {
      label: 'Headline CPI',
      value: lh ? `${fmt(lh.value, 1)}%` : '—',
      meta: lh ? `as of ${lh.date.slice(0, 7)}` : '',
      threshold: 'volatile: moves with food and energy',
      status: lh ? (Math.abs(lh.value - 2) < 0.5 ? 'ok' : Math.abs(lh.value - 2) < 1.5 ? 'caution' : 'warn') : '',
    },
    {
      metric: 'CORE_CPI_YOY',
      label: 'Core CPI',
      value: lc ? `${fmt(lc.value, 1)}%` : '—',
      meta: lc ? `as of ${lc.date.slice(0, 7)}` : '',
      threshold: 'excludes food and energy; 12-month rate spans the Oct 2025 data gap',
      status: lc ? (lc.value < 2.5 ? 'ok' : lc.value < 3.5 ? 'caution' : 'warn') : '',
    },
    {
      label: 'Core PCE (Fed’s preferred gauge)',
      value: lp ? `${fmt(lp.value, 1)}%` : '—',
      meta: lp ? `as of ${lp.date.slice(0, 7)} · goal 2.0% (set on headline PCE)` : '',
      threshold: (p6 && p3) ? `6-month ${fmt(p6.value, 1)}%, 3-month ${fmt(p3.value, 1)}% annualized` : '',
      status: lp ? (lp.value < 2.3 ? 'ok' : lp.value < 3.0 ? 'caution' : 'warn') : '',
    },
    {
      label: 'Core PCE, 3-month annualized',
      value: p3 ? `${fmt(p3.value, 1)}%` : '—',
      meta: 'recent pace; noisier than the 12-month rate',
      threshold: (p3 && lp) ? `${paceWords(p3.value, lp.value)} the 12-month rate of ${fmt(lp.value, 1)}%` : '',
      status: (p3 && lp) ? (p3.value < lp.value - 0.3 ? 'ok' : p3.value > lp.value + 0.3 ? 'warn' : 'caution') : '',
    },
  ];
  renderTiles('tiles-headline', tiles);

  let note = '<strong>Current read:</strong> ';
  if (lh && lc && lp) {
    const gap = lh.value - lc.value;
    if (Math.abs(gap) < 0.3)   note += `Headline and core CPI are close together near ${fmt((lh.value+lc.value)/2, 1)}%, so food and energy are not adding much either way. `;
    else if (gap > 0)          note += `Headline CPI (${fmt(lh.value, 1)}%) is running above core (${fmt(lc.value, 1)}%): food and energy are pushing the total up. `;
    else                       note += `Headline CPI (${fmt(lh.value, 1)}%) is below core (${fmt(lc.value, 1)}%): food and energy are pulling the total down. `;
    note += `Core PCE is ${fmt(lp.value, 1)}% over 12 months against the 2% goal. `;
    if (p3 && p6) {
      const w3 = paceWords(p3.value, lp.value);
      note += `Its recent pace is ${fmt(p6.value, 1)}% over 6 months and ${fmt(p3.value, 1)}% over 3 months (annualized), ${w3} the 12-month rate` +
        (w3 === 'above' ? ', which means inflation has been picking up, not settling. ' : w3 === 'below' ? ', which means inflation has been slowing. ' : ', which means the pace is not changing much. ');
    }
    if (l6) note += `Core CPI over 6 months is ${fmt(l6.value, 1)}% annualized. `;
    const w = cpiPceWedge();
    if (w && w.now < w.usual - 0.3) note += `Core CPI sits ${fmt(w.usual - w.now, 1)} points lower against core PCE than usual, most likely because of the October 2025 data gap, so the PCE figures are the better guide.`;
  }
  el('note-headline').innerHTML = note;
}

// ---------- Section 2: Sticky vs Flexible ----------

function renderStickySection() {
  const sticky = state.series.CORESTICKM159SFRBATL || [];
  const flex   = state.series.COREFLEXCPIM159SFRBATL || [];
  const shelter = state.series._shelterYoy || [];

  timeSeriesChart(el('chart-sticky'), [
    { label: 'Sticky-Price Core CPI (YoY)', data: sticky.map(o => ({ x: o.date, y: o.value })),
      borderColor: '#ef4f5a', backgroundColor: 'rgba(239, 79, 90, 0.10)', borderWidth: 1.8, pointRadius: 0, fill: true, tension: 0.1 },
    { label: 'Flex-Price Core CPI (YoY)', data: flex.map(o => ({ x: o.date, y: o.value })),
      borderColor: '#5a9cff', borderWidth: 1.5, pointRadius: 0, fill: false, tension: 0.1 },
    { label: state.shelterIsTrue ? 'Shelter CPI (YoY)' : 'Housing CPI (YoY)', data: shelter.map(o => ({ x: o.date, y: o.value })),
      borderColor: '#f7a700', borderWidth: 1.5, borderDash: [4, 4], pointRadius: 0, fill: false, tension: 0.1 },
  ], {
    yTitle: 'YoY (%)',
    extraPlugins: [thresholdLinePlugin([
      { value: 2, label: '2%: target', color: 'rgba(62, 207, 142, 0.6)' },
    ])],
  });

  const ls = latestValue(sticky), lf = latestValue(flex), lsh = latestValue(shelter);
  const pctSticky = percentile(sticky.slice(-360), ls?.value); // last 30y of monthly obs

  const tiles = [
    {
      metric: 'STICKY_CPI',
      label: 'Sticky-Price Core CPI',
      value: ls ? `${fmt(ls.value, 1)}%` : '—',
      meta: pctSticky != null ? `${ordinal(pctSticky)} %ile past 30y` : '',
      threshold: avg1519(sticky) != null ? `2015–19 average ${fmt(avg1519(sticky), 1)}%` : '',
      status: ls ? (ls.value < 3 ? 'ok' : ls.value < 4 ? 'caution' : 'warn') : '',
      help: 'Atlanta Fed: CPI components whose prices change less often than about every 4.3 months, excluding food and energy.',
    },
    {
      label: 'Flex-Price Core CPI',
      value: lf ? `${fmt(lf.value, 1)}%` : '—',
      meta: 'volatile, reverses fast',
      threshold: 'rarely sticky beyond 6mo',
      status: lf ? (Math.abs(lf.value - 2) < 1.5 ? 'ok' : Math.abs(lf.value - 2) < 3 ? 'caution' : 'warn') : '',
    },
    {
      metric: 'SHELTER_CPI',
      label: state.shelterIsTrue ? 'Shelter CPI' : 'Housing CPI',
      value: lsh ? `${fmt(lsh.value, 1)}%` : '—',
      meta: state.shelterIsTrue ? 'about 35% of CPI, 44% of core · lags market rents by 6-12mo' : 'shelter plus utilities and furnishings · about 44% of CPI',
      threshold: avg1519(shelter) != null ? `2015–19 average ${fmt(avg1519(shelter), 1)}%` : '',
      status: lsh ? (lsh.value < 3.5 ? 'ok' : lsh.value < 5 ? 'caution' : 'warn') : '',
    },
  ];
  renderTiles('tiles-sticky', tiles);

  let note = '<strong>Current read:</strong> ';
  if (ls && lf) {
    const diff = ls.value - lf.value;
    if (diff > 2)      note += `Sticky (${fmt(ls.value, 1)}%) materially above flexible (${fmt(lf.value, 1)}%): the pressure is in slow-moving services and shelter prices, which respond slowly to policy. `;
    else if (diff > 0) note += `Sticky (${fmt(ls.value, 1)}%) moderately above flexible (${fmt(lf.value, 1)}%): slow-moving prices are rising faster than fast-moving ones. `;
    else               note += `Flexible (${fmt(lf.value, 1)}%) above sticky (${fmt(ls.value, 1)}%): the pressure is in fast-moving goods and energy prices, which tend to reverse. `;
    const shAvg = avg1519(shelter);
    if (lsh && shAvg != null) note += `${state.shelterIsTrue ? 'Shelter' : 'Housing'} inflation is ${fmt(lsh.value, 1)}%, ${lsh.value - shAvg > 1 ? 'well above' : lsh.value - shAvg > 0.3 ? 'above' : lsh.value - shAvg > -0.3 ? 'close to' : 'below'} its 2015–19 average of ${fmt(shAvg, 1)}%.`;
  } else {
    note += `Data loading or unavailable.`;
  }
  el('note-sticky').innerHTML = note;
}

// ---------- Section 3: Market expectations ----------

function renderExpectationsSection() {
  const be5 = state.series.T5YIE  || [];
  const be10 = state.series.T10YIE || [];
  const fwd = state.series.T5YIFR || [];
  const mich = state.series.MICH || [];

  timeSeriesChart(el('chart-expectations'), [
    { label: '5Y Breakeven', data: be5.map(o => ({ x: o.date, y: o.value })),
      borderColor: '#5a9cff', borderWidth: 1.6, pointRadius: 0, fill: false, tension: 0.1 },
    { label: '10Y Breakeven', data: be10.map(o => ({ x: o.date, y: o.value })),
      borderColor: '#f7a700', borderWidth: 1.6, pointRadius: 0, fill: false, tension: 0.1 },
    { label: '5y5y Forward (Fed-watched)', data: fwd.map(o => ({ x: o.date, y: o.value })),
      borderColor: '#3ecf8e', backgroundColor: 'rgba(62, 207, 142, 0.10)', borderWidth: 1.8, pointRadius: 0, fill: true, tension: 0.1 },
    { label: 'UMich 1y (consumer)', data: mich.map(o => ({ x: o.date, y: o.value })),
      borderColor: '#ef4f5a', borderWidth: 1.3, borderDash: [4, 4], pointRadius: 0, fill: false, tension: 0.1 },
  ], {
    yTitle: 'expected inflation (%)',
    extraPlugins: [thresholdLinePlugin([
      { value: 2, label: '2%: Fed target', color: 'rgba(62, 207, 142, 0.6)' },
    ])],
  });

  const l5 = latestValue(be5), l10 = latestValue(be10), lf = latestValue(fwd), lm = latestValue(mich);
  const anc = anchorRead();
  const pF = fwd.length ? pctile(fwd, 20) : null, pM = mich.length ? pctile(mich, 20) : null;
  const pTxt = p => p == null ? '' : `${ordinal(p)} percentile of its own 20 years`;

  const tiles = [
    {
      metric: 'T5YIE',
      label: '5Y Breakeven',
      value: l5 ? `${fmt(l5.value, 2)}%` : '—',
      meta: 'market-implied average CPI inflation, next 5 years',
      threshold: anc ? pTxt(anc.p5) : '',
      status: anc ? bandStatus(anc.p5) : '',
    },
    {
      label: '10Y Breakeven',
      value: l10 ? `${fmt(l10.value, 2)}%` : '—',
      meta: 'market-implied average CPI inflation, next 10 years',
      threshold: anc ? pTxt(anc.p10) : '',
      status: anc ? bandStatus(anc.p10) : '',
    },
    {
      metric: 'T5YIFR',
      label: '5y5y Forward',
      value: lf ? `${fmt(lf.value, 2)}%` : '—',
      meta: 'years 5 to 10, implied by the two breakevens',
      threshold: pTxt(pF),
      status: bandStatus(pF),
    },
    {
      metric: 'MICH',
      label: 'UMich 1y Expectation',
      value: lm ? `${fmt(lm.value, 1)}%` : '—',
      meta: 'consumer survey; noisy, tracks grocery and gas prices',
      threshold: pTxt(pM),
      status: bandStatus(pM),
    },
  ];
  renderTiles('tiles-expectations', tiles);

  let note = '<strong>Current read:</strong> ';
  if (anc && l5 && l10) {
    note += `The 5-year breakeven is ${fmt(l5.value, 2)}% (${ordinal(anc.p5)} percentile of its own 20 years) and the 10-year is ${fmt(l10.value, 2)}% (${ordinal(anc.p10)} percentile). `;
    note += anc.state === 'anchored'
      ? `Both sit inside the middle 80% of their 20-year range, which is this page&rsquo;s definition of <strong>anchored</strong>. `
      : anc.state === 'high'
        ? `At least one sits above the 90th percentile of its 20-year range, so by this page&rsquo;s definition expectations are <strong>above their usual range</strong>. `
        : `At least one sits below the 10th percentile of its 20-year range, so by this page&rsquo;s definition expectations are <strong>below their usual range</strong>. `;
    const g = inflationVsGoal(state.series);
    if (g && l5.value < g.core12 - 0.5) note += `Markets price inflation over the next five years ${fmt(g.core12 - l5.value, 1)} points below today&rsquo;s core PCE rate: they expect the current pace to fade. Breakevens are a market price that includes risk and liquidity premiums, not a forecast. `;
  }
  if (lm) note += `Consumers in the UMich survey expect ${fmt(lm.value, 1)}% over the next year${pM != null ? ` (${ordinal(pM)} percentile of 20 years)` : ''}.`;
  el('note-expectations').innerHTML = note;
}

// ---------- Section 4: Wages ----------

function renderWagesSection() {
  const wage = state.series._wageYoy   || [];
  const real = state.series._realWages || [];

  // Wage growth consistent with 2% inflation = 2% plus productivity growth,
  // assuming labor's share of income stays constant. The productivity trend
  // is measured (5-year annualized output per hour), not assumed.
  const prod = productivityTrend();
  const neutralWage = prod ? 2 + prod.value : null;
  const lines = [{ value: 0, label: '0%: real wages flat', color: 'rgba(138, 148, 163, 0.6)' }];
  if (neutralWage != null) lines.push({ value: neutralWage, label: `${fmt(neutralWage, 1)}%: 2% inflation plus ${fmt(prod.value, 1)}% productivity trend`, color: 'rgba(62, 207, 142, 0.5)' });

  timeSeriesChart(el('chart-wages'), [
    { label: 'Avg Hourly Earnings (YoY)', data: wage.map(o => ({ x: o.date, y: o.value })),
      borderColor: '#f7a700', backgroundColor: 'rgba(247, 167, 0, 0.10)', borderWidth: 1.8, pointRadius: 0, fill: true, tension: 0.1 },
    { label: 'Real wages (AHE − CPI)', data: real.map(o => ({ x: o.date, y: o.value })),
      borderColor: '#3ecf8e', borderWidth: 1.6, pointRadius: 0, fill: false, tension: 0.1 },
  ], {
    yTitle: 'YoY (%)',
    extraPlugins: [thresholdLinePlugin(lines)],
  });

  const lw = latestValue(wage), lr = latestValue(real);
  const net = lw && prod ? lw.value - prod.value : null;   // wage growth net of productivity
  const tiles = [
    {
      metric: 'AHE_YOY',
      label: 'Nominal wage growth (AHE)',
      value: lw ? `${fmt(lw.value, 1)}%` : '—',
      meta: 'private sector YoY',
      threshold: neutralWage != null ? `${fmt(neutralWage, 1)}% would match 2% inflation at the current productivity trend` : '',
      status: (lw && neutralWage != null) ? (lw.value < neutralWage + 0.25 ? 'ok' : lw.value < neutralWage + 1 ? 'caution' : 'warn') : '',
    },
    {
      label: 'Wage growth minus productivity',
      value: net != null ? `${fmt(net, 1)}%` : '—',
      meta: prod ? `productivity trend ${fmt(prod.value, 1)}% a year (output per hour, 5 years to ${prod.to.slice(0, 7)})` : 'productivity data unavailable',
      threshold: 'compare with the 2% goal; assumes labor’s share of income is steady',
      status: net != null ? (net < 2.25 ? 'ok' : net < 3 ? 'caution' : 'warn') : '',
    },
    {
      metric: 'REAL_WAGES',
      label: 'Real wages',
      value: lr ? `${lr.value >= 0 ? '+' : ''}${fmt(lr.value, 1)}%` : '—',
      meta: 'hourly earnings YoY − CPI YoY',
      threshold: 'above 0% = pay rising faster than prices (CPI-based, see data-gap note)',
      status: lr ? (lr.value > 0.5 ? 'ok' : lr.value > -0.5 ? 'caution' : 'warn') : '',
    },
  ];
  renderTiles('tiles-wages', tiles);

  let note = '<strong>Current read:</strong> ';
  if (lw && net != null) {
    note += `Hourly earnings are growing ${fmt(lw.value, 1)}% a year and output per hour has trended up ${fmt(prod.value, 1)}% a year over the last five years, so labor cost per unit of output is rising about ${fmt(net, 1)}%. `;
    note += net > 2.5 ? `That is above the 2% goal: wages are adding to price pressure. `
      : net < 1.5 ? `That is below the 2% goal: wages are not a source of price pressure. `
      : `That is close to the 2% goal: wages are roughly neutral for inflation. `;
    note += `This rule assumes labor&rsquo;s share of income is steady, and the productivity trend moves when the window changes. `;
  } else if (lw) {
    note += `Hourly earnings are growing ${fmt(lw.value, 1)}% a year. Productivity data is unavailable, so the comparison with the 2% goal is not shown. `;
  }
  if (lr) {
    if (lr.value > 0)            note += `Real wages are positive (${lr.value >= 0 ? '+' : ''}${fmt(lr.value, 1)}%): pay is outpacing CPI prices.`;
    else                         note += `Real wages are negative (${fmt(lr.value, 1)}%): CPI prices are outpacing pay.`;
  }
  el('note-wages').innerHTML = note;
}

// ---------- Persistence score ----------
//
// 0 = pure disinflation momentum / transitory; 100 = entrenched inflation.
// Weighted combination of five signals, each mapped to a 0-100 subscore.

// Single implementation: lib/composite-scores.js (percentile-based, point-in-time).
function computePersistenceScore() {
  return shared_computeInflationScore(state.series);
}

function renderPersistenceScore() {
  const result = computePersistenceScore();
  const tgt = el('persistence-score-section');
  if (!tgt || !result) { if (tgt) tgt.innerHTML = ''; return; }

  const score = result.score;
  const { label: phase, color } = shared_phaseFor('inflation', score);

  const bars = result.signals.map(s => {
    const sevColor = s.score < 33 ? '#3ecf8e' : s.score < 66 ? '#f7a700' : '#ef4f5a';
    return `<div class="cs-signal">
      <div class="cs-signal-name">${s.name}</div>
      <div class="cs-signal-bar"><div class="cs-signal-fill" style="width:${s.score.toFixed(0)}%;background:${sevColor}"></div></div>
      <div class="cs-signal-value">${s.raw}</div>
    </div>`;
  }).join('');

  tgt.innerHTML = `
    <div class="cs-score-card">
      <div class="cs-score-dial" style="--cs-color:${color}">
        <div class="cs-score-label">INFLATION PERSISTENCE SCORE</div>
        <div class="cs-score-value">${score.toFixed(0)}<span class="cs-score-scale">/100</span></div>
        <div class="cs-score-phase" style="color:${color}">${phase}</div>
        <div class="cs-score-desc">Each input ranked against its own last 20 years. 0 = every input at its 20-year low; 100 = every input at its 20-year high.</div>
      </div>
      <div class="cs-signals">
        <div class="cs-signals-title">Component readings</div>
        ${bars}
        <div class="cs-weights-note">Each signal is scored as its percentile within its own last 20 years (100 = most risk); weights and transforms under "How this score is built".${result.stale && result.stale.length ? " Stale input: " + result.stale.join(", ") + "." : ""}</div>
      </div>
    </div>
  `;
  // The weights were already visible; the 0-100 anchors behind each signal
  // were not. A reader cannot argue with a mapping they cannot see.
  renderMethodology(tgt, 'inflation');
}

// ---------- Synthesis ----------

function renderSynthesis() {
  const result = computePersistenceScore();
  const tgt = el('inflation-synthesis-content');
  if (!tgt || !result) return;

  const paragraph = synthesisHtml('inflation', state.series, result);

  tgt.innerHTML = `<p class="cycle-synthesis-para">${paragraph}</p>
    <div class="cycle-synthesis-links">
      Related views:
      <a href="/macro/regime/">Regime returns table &rarr;</a>
      <a href="/macro/cycle/">Cycle position &rarr;</a>
      <a href="/macro/indicators/">Indicator library &rarr;</a>
    </div>`;
}

// ---------- main ----------

async function main() {
  try {
    setStatus('stale', 'Loading inflation data…');
    await Promise.all([loadRecessionRanges(), loadSeries()]);

    renderBottomLine();
    renderPersistenceScore();
    renderHeadlineSection();
    renderStickySection();
    renderExpectationsSection();
    renderWagesSection();
    renderSynthesis();

    el('last-updated').textContent = `Fetched ${new Date().toLocaleString()}. Series carry their own observation dates.`;
    // Shared page header: one computed line and the data dates.
    { const v = document.getElementById('verdict'); if (v) v.innerHTML = headerHtml('inflation', state.series); }
    asOfLine('asof', state.series);
    setStatus('live', 'Snapshot data');
  } catch (err) {
    console.error(err);
    setStatus('error', `Error: ${err.message}`);
  }
}

main();


// ---------- per-page export hook (T16.6) ----------
// Wires window.__downloadPageData so the universal "Download data" button can
// export THIS page's in-memory series as a wide-format CSV.
import('/lib/csv-export.js').then(({ seriesToCSV }) => {
  window.__downloadPageData = (btn) => {
    if (btn) { btn.disabled = true; const orig = btn.textContent; btn.textContent = 'Exporting…'; setTimeout(() => { btn.textContent = orig; btn.disabled = false; }, 1500); }
    const series = [];
    for (const [id, obs] of Object.entries(state.series || {})) {
      if (id.startsWith('_')) continue;
      if (Array.isArray(obs) && obs.length) {
        series.push({ id, label: id, observations: obs });
      }
    }
    if (!series.length) { alert('No data loaded yet: wait for the page to finish loading.'); return; }
    seriesToCSV('siberforge-inflation.csv', series);
  };
}).catch(err => console.warn('export hook load failed:', err));
