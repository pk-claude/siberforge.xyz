import { computeConsumerScore as shared_computeConsumerScore, phaseFor as shared_phaseFor, renderMethodology as shared_renderMethodology, synthesisHtml, ordinal, realWages as shared_realWages, headerHtml } from '/lib/composite-scores.js';
import { asOfLine } from '/lib/sf-kit.js';
// Real Economy page — consumer indicators: income, spending, credit health.
//
// Same visual pattern as cycle/inflation: composite score hero, three sections
// each with a chart + tile array + interpretation note, then a synthesis
// paragraph. Decision-relevant for consumer-discretionary and staples retail,
// consumer finance, and credit-sensitive businesses (XLY/XLP/consumer finance names).

const state = {
  series: {},
  stocks: {},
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

function latestValue(s) { return s && s.length ? s[s.length - 1] : null; }
function valueMonthsAgo(s, n) { return s && s.length > n ? s[s.length - 1 - n] : null; }
function percentile(s, val) {
  if (!s || !s.length || !Number.isFinite(val)) return null;
  const sorted = s.map(o => o.value).filter(Number.isFinite).sort((a, b) => a - b);
  let lo = 0;
  for (let i = 0; i < sorted.length; i++) { if (sorted[i] <= val) lo = i + 1; else break; }
  return Math.round((lo / sorted.length) * 100);
}

function yoyPct(series) {
  const out = [];
  for (let i = 12; i < series.length; i++) {
    const cur = series[i].value, prev = series[i - 12].value;
    if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev <= 0) continue;
    out.push({ date: series[i].date, value: (cur / prev - 1) * 100 });
  }
  return out;
}

// Normalize a price series to 100 at a given start date. Used for HD/LOW/XHB
// performance comparison against SPY over the same window.
function normalizeSeries(closes, baseDate) {
  if (!closes || !closes.length) return [];
  const idx = closes.findIndex(o => o.date >= baseDate);
  const start = idx >= 0 ? idx : 0;
  const base = closes[start].value;
  if (!base) return [];
  return closes.slice(start).map(o => ({ date: o.date, value: (o.value / base) * 100 }));
}

// NBER ranges + shading plugin (shared pattern).
async function loadRecessionRanges() {
  const j = await fetchJSON('/api/fred?series=USREC&start=1960-01-01');
  const obs = j.series[0]?.observations || [];
  const ranges = []; let inR = false, rs = null;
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
      ctx.save(); ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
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
      x: { type: 'time', time: { unit: opts.xUnit || 'year' },
           grid: { color: 'rgba(255,255,255,0.04)' },
           ticks: { color: '#8a94a3', font: { size: 10 } } },
      y: { grid: { color: 'rgba(255,255,255,0.04)' },
           ticks: { color: '#8a94a3', font: { size: 10 }, callback: opts.yTicks },
           title: { display: !!opts.yTitle, text: opts.yTitle, color: '#8a94a3', font: { size: 11 } } },
    },
  };
  if (opts.yMin !== undefined) chartOpts.scales.y.min = opts.yMin;
  if (opts.yMax !== undefined) chartOpts.scales.y.max = opts.yMax;
  if (opts.y2) {
    chartOpts.scales.y1 = { position: 'right',
      grid: { display: false }, ticks: { color: '#8a94a3', font: { size: 10 }, callback: opts.y2.yTicks },
      title: { display: !!opts.y2.yTitle, text: opts.y2.yTitle, color: '#8a94a3', font: { size: 11 } } };
  }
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

// ---------- data load ----------

async function loadAllData() {
  const startMacro = '1990-01-01';
  // Batched FRED fetches — partial-failure tolerant.
  const fredBatches = [
    ['PCE', 'DSPI', 'PSAVERT', 'TDSP'],
    ['CES0500000003', 'CPIAUCSL', 'IC4WSA', 'DRCCLACBS', 'UMCSENT'],
    ['DSPIC96', 'REVOLSL', 'DRALACBS'],
    ['PCEPI', 'RRSFS'],
  ];
  const errors = [];
  for (const b of fredBatches) {
    try {
      const j = await fetchJSON(`/api/fred?series=${b.join(',')}&start=${startMacro}`);
      for (const s of j.series) state.series[s.id] = s.observations;
      if (j.errors && j.errors.length) errors.push(...j.errors);
    } catch (err) {
      console.warn(`Batch ${b.join(',')} failed:`, err);
      errors.push({ id: b.join(','), error: String(err.message || err) });
    }
  }
  if (errors.length) console.warn('[real-economy] missing series:', errors);

  // Derived series
  if (state.series.PCE)  state.series._pceYoy  = yoyPct(state.series.PCE);
  if (state.series.DSPI) state.series._dspiYoy = yoyPct(state.series.DSPI);
  if (state.series.CES0500000003) state.series._wageYoy = yoyPct(state.series.CES0500000003);
  // Real wages = average hourly earnings YoY minus headline CPI YoY (the BLS
  // Real Earnings convention), same function the composite uses.
  state.series._realWages = shared_realWages(state.series);
  if (state.series.DSPIC96) state.series._dspic96Yoy = yoyPct(state.series.DSPIC96);
  if (state.series.REVOLSL) state.series._revolvingYoy = yoyPct(state.series.REVOLSL);
  // Spending adjusted for inflation: PCE in dollars divided by the PCE price
  // index. Plotting dollar spending beside real wages would mix two units.
  if (state.series.PCE && state.series.PCEPI) {
    const px = new Map(state.series.PCEPI.map(o => [o.date, o.value]));
    const real = state.series.PCE.filter(o => px.get(o.date) > 0).map(o => ({ date: o.date, value: o.value / px.get(o.date) }));
    state.series._realPceYoy = yoyPct(real);
  }
  if (state.series.RRSFS) state.series._rrsfsYoy = yoyPct(state.series.RRSFS);
}


// ---------- Section 2: Income & Purchasing Power ----------

function renderIncome() {
  const dspicYoy = state.series._dspic96Yoy || [];
  const realWageYoy = state.series._realWages || [];
  const savings = state.series.PSAVERT || [];

  timeSeriesChart(el('chart-income'), [
    { label: 'Real Disposable Income YoY', data: dspicYoy.map(o => ({ x: o.date, y: o.value })),
      borderColor: '#5a9cff', borderWidth: 1.5, pointRadius: 0, fill: false, tension: 0.1 },
    { label: 'Real Wages YoY', data: realWageYoy.map(o => ({ x: o.date, y: o.value })),
      borderColor: '#3ecf8e', backgroundColor: 'rgba(62, 207, 142, 0.10)', borderWidth: 1.6, pointRadius: 0, fill: true, tension: 0.1 },
  ], {
    yTitle: 'YoY (%)',
    extraPlugins: [thresholdLinePlugin([
      { value: 0, label: '0% YoY', color: 'rgba(138, 148, 163, 0.5)' },
    ])],
  });

  const ldspic = latestValue(dspicYoy), lrw = latestValue(realWageYoy);
  const lsav = latestValue(savings);
  const dspic12m = valueMonthsAgo(dspicYoy, 12), rw12m = valueMonthsAgo(realWageYoy, 12);
  const sav12m = valueMonthsAgo(savings, 12);

  const tiles = [
    {
      metric: 'DSPIC96',
      label: 'Real disposable income YoY',
      value: ldspic ? `${ldspic.value >= 0 ? '+' : ''}${fmt(ldspic.value, 1)}%` : '—',
      meta: dspic12m && ldspic ? `12m change: ${(ldspic.value - dspic12m.value >= 0 ? '+' : '')}${fmt(ldspic.value - dspic12m.value, 1)}pp` : '',
      threshold: '&gt; 0 = rising spending power',
      status: ldspic ? (ldspic.value > 1 ? 'ok' : ldspic.value > -1 ? 'caution' : 'warn') : '',
    },
    {
      metric: 'REAL_WAGES',
      label: 'Real wages YoY',
      value: lrw ? `${lrw.value >= 0 ? '+' : ''}${fmt(lrw.value, 1)}%` : '—',
      meta: rw12m && lrw ? `12m change: ${(lrw.value - rw12m.value >= 0 ? '+' : '')}${fmt(lrw.value - rw12m.value, 1)}pp` : '',
      threshold: 'hourly earnings growth less CPI inflation · within 0.5pp of zero is roughly flat',
      status: lrw ? (lrw.value > 0.5 ? 'ok' : lrw.value > -0.5 ? 'caution' : 'warn') : '',
    },
    {
      metric: 'PSAVERT',
      label: 'Personal saving rate',
      value: lsav ? `${fmt(lsav.value, 1)}%` : '—',
      meta: sav12m && lsav ? `12m ago: ${fmt(sav12m.value, 1)}%` : '',
      threshold: '&gt; 5% comfortable · &lt; 3.5% very thin · 2015–19 average 6.1%',
      status: lsav ? (lsav.value > 5 ? 'ok' : lsav.value > 3.5 ? 'caution' : 'warn') : '',
    },
  ];
  renderTiles('tiles-income', tiles);

  let note = '<strong>Current read:</strong> ';
  if (ldspic && lrw) {
    if (ldspic.value > 1 && lrw.value > 0) 
      note += `Both real disposable income (+${fmt(ldspic.value, 1)}%) and real wages (+${fmt(lrw.value, 1)}%) positive: purchasing power is rising. `;
    else if (ldspic.value < 0 && lrw.value < 0)
      note += `Both real disposable income (${fmt(ldspic.value, 1)}%) and real wages (${fmt(lrw.value, 1)}%) negative: purchasing power is falling. `;
    else
      note += `Mixed: real disposable income ${ldspic.value >= 0 ? '+' : ''}${fmt(ldspic.value, 1)}%, real wages ${lrw.value >= 0 ? '+' : ''}${fmt(lrw.value, 1)}%. `;
  }
  if (ldspic && lrw && lsav) {
    if (ldspic.value > 1 && lrw.value >= 0 && lsav.value > 5)
      note += `<em>Income is growing, wages are keeping up with prices and the saving rate is above 5%, so households have room to spend.</em>`;
    else if (ldspic.value < 0 && lsav.value < 3.5)
      note += `<em>Real income is falling and the saving rate is below 3.5%. Households can keep spending only by borrowing more or saving even less.</em>`;
  }
  el('note-income').innerHTML = note;
}

// ---------- Section 3: Credit Health & Stress ----------

function renderCredit() {
  const revolvingYoy = state.series._revolvingYoy || [];
  const ccDelinq = state.series.DRCCLACBS || [];
  const autoDelinq = state.series.DRALACBS || [];
  const tdsp = state.series.TDSP || [];

  timeSeriesChart(el('chart-credit'), [
    { label: 'Revolving credit YoY (dollars)', data: revolvingYoy.map(o => ({ x: o.date, y: o.value })),
      borderColor: '#5a9cff', borderWidth: 1.5, pointRadius: 0, fill: false, tension: 0.1 },
    { label: 'Credit Card Delinquency Rate', data: ccDelinq.map(o => ({ x: o.date, y: o.value })),
      borderColor: '#f7a700', borderWidth: 1.4, pointRadius: 0, fill: false, tension: 0.1 },
    { label: 'Delinquency rate, all bank loans', data: autoDelinq.map(o => ({ x: o.date, y: o.value })),
      borderColor: '#ef4f5a', backgroundColor: 'rgba(239, 79, 90, 0.08)', borderWidth: 1.6, pointRadius: 0, fill: true, tension: 0.1 },
  ], {
    yTitle: 'YoY credit growth (%) / Delinquency (%)',
    extraPlugins: [thresholdLinePlugin([
      { value: 0, label: '0% growth', color: 'rgba(138, 148, 163, 0.5)' },
    ])],
  });

  const lrevolving = latestValue(revolvingYoy), lccDelinq = latestValue(ccDelinq);
  const lautoDelinq = latestValue(autoDelinq), ltdsp = latestValue(tdsp);
  const ccDelinqPct = percentile(ccDelinq, lccDelinq?.value);
  const autoDelinqPct = percentile(autoDelinq, lautoDelinq?.value);
  const tdspPct = percentile(tdsp, ltdsp?.value);
  const revolving12m = valueMonthsAgo(revolvingYoy, 12);

  const tiles = [
    {
      metric: 'REVOLSL',
      label: 'Revolving credit YoY',
      value: lrevolving ? `${lrevolving.value >= 0 ? '+' : ''}${fmt(lrevolving.value, 1)}%` : '—',
      meta: revolving12m && lrevolving ? `12m change: ${(lrevolving.value - revolving12m.value >= 0 ? '+' : '')}${fmt(lrevolving.value - revolving12m.value, 1)}pp` : '',
      threshold: 'in dollars, not adjusted for inflation · neither good nor bad alone: read it with delinquencies',
      status: '',
    },
    {
      metric: 'DRCCLACBS',
      label: 'Credit card delinquency',
      value: lccDelinq ? `${fmt(lccDelinq.value, 2)}%` : '—',
      meta: ccDelinqPct != null ? `${ordinal(ccDelinqPct)} %ile since 1991` : '',
      threshold: '&lt; 2.5% low · &gt; 4% high · peak 6.8% in Q2 2009',
      status: lccDelinq ? (lccDelinq.value < 2.5 ? 'ok' : lccDelinq.value < 4 ? 'caution' : 'warn') : '',
    },
    {
      metric: 'DRALACBS',
      label: 'All bank loans delinquency',
      value: lautoDelinq ? `${fmt(lautoDelinq.value, 2)}%` : '—',
      meta: autoDelinqPct != null ? `${ordinal(autoDelinqPct)} %ile since 1990` : '',
      threshold: 'all loans at commercial banks · peak 7.4% in Q1 2010',
      status: lautoDelinq ? (lautoDelinq.value < 1.8 ? 'ok' : lautoDelinq.value < 2.5 ? 'caution' : 'warn') : '',
    },
    {
      metric: 'TDSP',
      label: 'Debt service ratio',
      value: ltdsp ? `${fmt(ltdsp.value, 1)}%` : '—',
      meta: tdspPct != null ? `${ordinal(tdspPct)} %ile since 2005` : '',
      threshold: '&lt; 11.5% low · &gt; 13.5% high · peak 15.8% in Q4 2007 · low 9.1% in Q1 2021',
      status: ltdsp ? (ltdsp.value < 11.5 ? 'ok' : ltdsp.value < 13.5 ? 'caution' : 'warn') : '',
    },
  ];
  renderTiles('tiles-credit', tiles);

  let note = '<strong>Current read:</strong> ';
  if (lrevolving && lccDelinq) {
    const d4 = valueMonthsAgo(ccDelinq, 4);
    const dir = d4 ? (lccDelinq.value > d4.value + 0.1 ? 'rising' : lccDelinq.value < d4.value - 0.1 ? 'falling' : 'flat') : null;
    const g = `${lrevolving.value >= 0 ? '+' : ''}${fmt(lrevolving.value, 1)}%`;
    note += `Card and other revolving balances are ${g} from a year earlier in dollars. Borrowing growth alone says little: it rises when households are confident and also when they are short of cash. `;
    note += `Card delinquency is ${fmt(lccDelinq.value, 2)}%${d4 ? `, ${dir === 'flat' ? 'about the same as' : dir === 'rising' ? 'up from' : 'down from'} ${fmt(d4.value, 2)}% a year earlier` : ''}`;
    if (ccDelinqPct != null) note += ` (${ordinal(ccDelinqPct)} percentile since 1991)`;
    note += '. ';
    if (lrevolving.value > 5 && dir === 'rising') note += `<em>Balances growing fast while more borrowers fall behind is the combination that points to strain.</em> `;
    else if (lrevolving.value < 0 && dir === 'rising') note += `<em>Balances shrinking while delinquencies rise usually means lenders are cutting credit lines.</em> `;
  }
  if (lautoDelinq) note += `Delinquencies across all bank loans are ${fmt(lautoDelinq.value, 2)}%.`;
  el('note-credit').innerHTML = note;
}

// ---------- Section 4: Consumer balance sheet ----------

function renderConsumer() {
  const pceYoy = state.series._pceYoy || [];
  const realPceYoy = state.series._realPceYoy || [];
  const rrsfsYoy = state.series._rrsfsYoy || [];
  const dspiYoy = state.series._dspiYoy || [];
  const savings = state.series.PSAVERT || [];
  const realW = state.series._realWages || [];
  const delinq = state.series.DRCCLACBS || [];
  const claims = state.series.IC4WSA || [];
  const sentiment = state.series.UMCSENT || [];

  timeSeriesChart(el('chart-consumer'), [
    { label: 'Real consumer spending YoY (PCE after inflation)', data: realPceYoy.map(o => ({ x: o.date, y: o.value })),
      borderColor: '#5a9cff', borderWidth: 1.4, pointRadius: 0, fill: false, tension: 0.1 },
    { label: 'Real Wages YoY (AHE − CPI)', data: realW.map(o => ({ x: o.date, y: o.value })),
      borderColor: '#3ecf8e', backgroundColor: 'rgba(62, 207, 142, 0.10)', borderWidth: 1.7, pointRadius: 0, fill: true, tension: 0.1 },
    { label: 'Personal Saving Rate (right axis)', data: savings.map(o => ({ x: o.date, y: o.value })),
      borderColor: '#f7a700', borderWidth: 1.4, pointRadius: 0, fill: false, tension: 0.1, yAxisID: 'y1' },
  ], {
    yTitle: 'YoY, after inflation (%)',
    y2: { yTitle: 'saving rate (%)', yTicks: v => `${v}%` },
    extraPlugins: [thresholdLinePlugin([
      { value: 0, label: '0%', color: 'rgba(138, 148, 163, 0.5)' },
    ])],
  });

  const lpce = latestValue(pceYoy), ldspi = latestValue(dspiYoy), lsav = latestValue(savings);
  const lrw = latestValue(realW), ldel = latestValue(delinq), lcla = latestValue(claims), lsent = latestValue(sentiment);
  const tdsp = latestValue(state.series.TDSP || []);

  const lrp = latestValue(realPceYoy), lrs = latestValue(rrsfsYoy);
  // Claims: no fixed level marks a downturn, so colour by the rise from the 12-month low.
  const cl52 = claims.slice(-52);
  const claimsLow = cl52.length ? Math.min(...cl52.map(o => o.value)) : null;
  const claimsRise = lcla && claimsLow != null ? lcla.value - claimsLow : null;

  // Real wages, saving rate, debt service and card delinquency have their tiles
  // in the two sections below; they are not repeated here.
  const tiles = [
    {
      metric: 'PCE',
      label: 'Real consumer spending YoY',
      value: lrp ? `${lrp.value >= 0 ? '+' : ''}${fmt(lrp.value, 1)}%` : '—',
      meta: lpce ? `in dollars: ${lpce.value >= 0 ? '+' : ''}${fmt(lpce.value, 1)}% · the gap is inflation` : 'PCE divided by the PCE price index',
      threshold: '2 to 3% is typical of expansions · below 0 has come with recessions',
      status: lrp ? (lrp.value >= 2 ? 'ok' : lrp.value >= 0 ? 'caution' : 'warn') : '',
    },
    {
      label: 'Real retail sales YoY',
      value: lrs ? `${lrs.value >= 0 ? '+' : ''}${fmt(lrs.value, 1)}%` : '—',
      meta: 'goods and restaurants, after inflation · about a third of spending',
      threshold: 'below 0 = fewer goods bought than a year ago',
      status: lrs ? (lrs.value >= 1 ? 'ok' : lrs.value >= 0 ? 'caution' : 'warn') : '',
    },
    {
      metric: 'IC4WSA',
      label: 'Jobless claims (4wk MA)',
      value: lcla ? `${(lcla.value / 1000).toFixed(0)}K` : '—',
      meta: claimsRise != null ? `${(claimsRise / 1000).toFixed(0)}K above the 12-month low` : 'weekly layoffs signal',
      threshold: 'no fixed level marks a downturn · a rise of 50K or more above the 12-month low is worth attention',
      status: claimsRise != null ? (claimsRise < 25000 ? 'ok' : claimsRise < 50000 ? 'caution' : 'warn') : '',
    },
    {
      metric: 'UMCSENT',
      label: 'UMich Consumer Sentiment',
      value: lsent ? `${fmt(lsent.value, 0)}` : '—',
      meta: 'index, 1966 Q1 = 100',
      threshold: '&gt; 80 near the average since 1978 (84) · &lt; 65 very low',
      status: lsent ? (lsent.value > 80 ? 'ok' : lsent.value > 65 ? 'caution' : 'warn') : '',
    },
  ];
  renderTiles('tiles-consumer', tiles);

  let note = '<strong>Current read:</strong> ';
  if (lrp) {
    note += `Spending after inflation is ${lrp.value >= 0 ? 'up' : 'down'} ${fmt(Math.abs(lrp.value), 1)}% from a year earlier`;
    if (lpce) note += ` (${lpce.value >= 0 ? '+' : ''}${fmt(lpce.value, 1)}% in dollars)`;
    note += '. ';
  }
  if (lrw && lsav) {
    if (lrw.value > 0.5 && lsav.value > 5)       note += `Real wages are ${lrw.value >= 0 ? '+' : ''}${fmt(lrw.value, 1)}% and the saving rate is ${fmt(lsav.value, 1)}%: income, not savings, is paying for the spending. `;
    else if (lrw.value < 0 && lrp && lrp.value > 0) note += `<em>Real wages are ${fmt(lrw.value, 1)}% while real spending is still growing, and the saving rate is ${fmt(lsav.value, 1)}%. Spending is running ahead of pay, which lasts only while households save less, borrow more or more people work.</em> `;
    else if (lrw.value < 0 && lsav.value < 4)    note += `<em>Real wages are ${fmt(lrw.value, 1)}% and the saving rate is only ${fmt(lsav.value, 1)}%: little room to keep spending.</em> `;
    else                                         note += `Real wages are ${lrw.value >= 0 ? '+' : ''}${fmt(lrw.value, 1)}% and the saving rate is ${fmt(lsav.value, 1)}%. `;
  }
  if (lsent) note += lsent.value < 65
    ? `Sentiment is ${fmt(lsent.value, 0)}, much weaker than spending. Since 2021 it has tracked prices and politics more than purchases.`
    : `Sentiment is ${fmt(lsent.value, 0)}.`;
  el('note-consumer').innerHTML = note;
}

// ---------- Consumer Health composite ----------

// Single implementation: lib/composite-scores.js (percentile-based, point-in-time).
function computeHealthScore() {
  return shared_computeConsumerScore(state.series);
}

function renderHealthScore() {
  const result = computeHealthScore();
  const tgt = el('consumer-health-section');
  if (!tgt || !result) return;
  const score = result.score;

  // Note the inverted scale: HIGHER score = MORE stress (like cycle/inflation)
  const { label: phase, color } = shared_phaseFor('consumer', score);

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
        <div class="cs-score-label">CONSUMER STRESS SCORE</div>
        <div class="cs-score-value">${score.toFixed(0)}<span class="cs-score-scale">/100</span></div>
        <div class="cs-score-phase" style="color:${color}">${phase}</div>
        <div class="cs-score-desc">0 = robust consumer (full purchasing power, low delinquency, tight labor); 100 = distressed (negative real wages, depleted savings, rising defaults).</div>
      </div>
      <div class="cs-signals">
        <div class="cs-signals-title">Component readings</div>
        ${bars}
        <div class="cs-weights-note">Each signal is scored as its percentile within its own last 20 years (100 = most risk); weights and transforms under "How this score is built".${result.stale && result.stale.length ? " Stale input: " + result.stale.join(", ") + "." : ""}</div>
      </div>
    </div>
  `;
  shared_renderMethodology(tgt, 'consumer');
}

// ---------- Synthesis ----------

function renderSynthesis() {
  const result = computeHealthScore();
  const tgt = el('re-synthesis-content');
  if (!tgt || !result) return;
  const paragraph = synthesisHtml('consumer', state.series, result);

  tgt.innerHTML = `<p class="cycle-synthesis-para">${paragraph}</p>
    <div class="cycle-synthesis-links">
      Related views:
      <a href="/macro/regime/">Regime returns table &rarr;</a>
      <a href="/macro/cycle/">Cycle position &rarr;</a>
      <a href="/macro/inflation/">Inflation persistence &rarr;</a>
      <a href="/tools/ticker/?sym=XLY">XLY (Discretionary) drilldown &rarr;</a>
      <a href="/tools/ticker/?sym=XLP">XLP (Staples) drilldown &rarr;</a>
    </div>`;
}

// ---------- main ----------

async function main() {
  try {
    setStatus('stale', 'Loading consumer data…');
    await Promise.all([loadRecessionRanges(), loadAllData()]);

    renderHealthScore();
    renderIncome();
    renderCredit();
    renderConsumer();
    renderSynthesis();

    el('last-updated').textContent = `Fetched ${new Date().toLocaleString()} \u2014 series carry their own observation dates`;
    // Shared page header: one computed line and the data dates.
    { const v = document.getElementById('verdict'); if (v) v.innerHTML = headerHtml('consumer', state.series); }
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
    if (!series.length) { alert('No data loaded yet — wait for the page to finish loading.'); return; }
    seriesToCSV('siberforge-real-economy.csv', series);
  };
}).catch(err => console.warn('export hook load failed:', err));
