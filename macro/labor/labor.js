// Labor Market deep-dive controller. Pulls UNRATE, IC4WSA, PAYEMS,
// CES0500000003 (AHE), CPILFESL (for real-wages context) and renders
// composite score, three time-series charts, threshold tiles, and a
// data-driven narrative.

import { renderMethodology as shared_renderMethodology, computeLaborScore, phaseFor, computeSahm, yoyPct, synthesisHtml, realWages, headerHtml } from '/lib/composite-scores.js';
import { asOfLine, recessionRanges } from '/lib/sf-kit.js';

const SERIES = ['UNRATE', 'IC4WSA', 'PAYEMS', 'CES0500000003', 'CPIAUCSL', 'SAHMREALTIME', 'JTSJOL', 'CIVPART', 'USREC'];
const state = { data: {}, errors: [] };

const el = id => document.getElementById(id);
const fmt = (n, d = 1) => Number.isFinite(n) ? n.toFixed(d) : '—';

function setStatus(kind, txt) {
  const ind = el('refresh-indicator'), tx = el('refresh-text');
  if (ind) ind.className = `dot ${kind}`;
  if (tx) tx.textContent = txt;
}

async function fetchJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.json();
}

async function loadAll() {
  const start = '1990-01-01';
  const j = await fetchJSON(`/api/fred?series=${SERIES.join(',')}&start=${start}`);
  for (const s of j.series) state.data[s.id] = s.observations;
  if (j.errors?.length) state.errors.push(...j.errors);
}

const latest = arr => arr && arr.length ? arr[arr.length - 1] : null;
const kfmt = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(Math.round(v)).toLocaleString('en-US')}K`;
const monthLong = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
const monthYear = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
// The pandemic months are 10 to 30 times larger than anything else in these
// series; left on the axis they flatten every other year into a line.
const PANDEMIC = o => o.date >= '2020-03-01' && o.date <= '2020-12-31';

// Chart plugins: NBER recession shading and labelled horizontal reference lines.
function shade() {
  const ranges = recessionRanges(state.data.USREC || []);
  return {
    id: 'laborShade',
    beforeDatasetsDraw(chart) {
      const { ctx, chartArea: a, scales: sc } = chart; if (!a || !sc.x) return;
      ctx.save(); ctx.fillStyle = 'rgba(138,148,163,0.16)';
      for (const r of ranges) {
        const x0 = sc.x.getPixelForValue(new Date(r.start)), x1 = sc.x.getPixelForValue(new Date(r.end));
        if (x1 < a.left || x0 > a.right) continue;
        ctx.fillRect(Math.max(x0, a.left), a.top, Math.min(x1, a.right) - Math.max(x0, a.left), a.bottom - a.top);
      }
      ctx.restore();
    },
  };
}
function refLines(lines) {
  return {
    id: 'laborLines',
    afterDatasetsDraw(chart) {
      const { ctx, chartArea: a, scales: sc } = chart; if (!a) return;
      ctx.save(); ctx.setLineDash([5, 4]); ctx.lineWidth = 1.2; ctx.font = '600 11px Inter, sans-serif';
      for (const t of lines) {
        const s = sc[t.axis || 'y']; if (!s) continue;
        const y = s.getPixelForValue(t.value); if (y < a.top || y > a.bottom) continue;
        ctx.strokeStyle = t.color; ctx.beginPath(); ctx.moveTo(a.left, y); ctx.lineTo(a.right, y); ctx.stroke();
        ctx.fillStyle = t.color; ctx.textAlign = t.align === 'right' ? 'right' : 'left';
        ctx.fillText(t.label, t.align === 'right' ? a.right - 6 : a.left + 6, y - 5);
      }
      ctx.restore();
    },
  };
}

// Monthly payroll change (thousands) and its 3-month average.
function payrollChanges() {
  const p = state.data.PAYEMS || [];
  const chg = [];
  for (let i = 1; i < p.length; i++) if (Number.isFinite(p[i].value) && Number.isFinite(p[i - 1].value)) chg.push({ date: p[i].date, value: p[i].value - p[i - 1].value });
  const avg3 = [];
  for (let i = 2; i < chg.length; i++) avg3.push({ date: chg[i].date, value: (chg[i].value + chg[i - 1].value + chg[i - 2].value) / 3 });
  return { chg, avg3 };
}
const meanOf = (a, from, to) => { const v = a.filter(o => o.date >= from && o.date <= to).map(o => o.value); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null; };

// ---- bottom line: the five numbers that answer the page's question ----
function renderBottomLine() {
  const tgt = el('labor-bottomline'); if (!tgt) return;
  const { chg, avg3 } = payrollChanges();
  const u = state.data.UNRATE || [], jo = state.data.JTSJOL || [], part = state.data.CIVPART || [];
  const rt = state.data.SAHMREALTIME || [];
  const sahm = latest(rt.length ? rt : computeSahm(u));
  const pc = latest(chg), pa = latest(avg3), cu = latest(u), j = latest(jo), cp = latest(part);
  if (!pc || !pa || !cu) { tgt.hidden = true; return; }
  const avg12 = chg.length >= 12 ? chg.slice(-12).reduce((a, o) => a + o.value, 0) / 12 : null;
  const pre = meanOf(chg, '2015-01-01', '2019-12-31');
  const uLow = u.length >= 12 ? Math.min(...u.slice(-12).map(o => o.value)) : null;
  const j19 = meanOf(jo, '2019-01-01', '2019-12-31');
  const jPeak = jo.length ? jo.reduce((m, o) => (o.value > m.value ? o : m)) : null;
  const p12 = part.length > 12 ? part[part.length - 13] : null;

  const hiring = pa.value < 0 ? 'Employers are cutting jobs on net' : pa.value < 50 ? 'Hiring has nearly stalled' : pa.value < 125 ? 'Hiring is slow' : 'Hiring is solid';
  const rising = sahm && sahm.value >= 0.5 ? 'and unemployment is rising at a pace that has marked past recessions' : sahm && sahm.value >= 0.3 ? 'and unemployment is drifting up' : 'but unemployment is not rising';
  let lead = `<b>${hiring}, ${rising}.</b> Payrolls ${pc.value < 0 ? 'fell' : 'rose'} ${Math.abs(Math.round(pc.value)).toLocaleString('en-US')}K in ${monthLong(pc.date)} and have averaged ${kfmt(pa.value)} a month over three months`;
  if (pre != null) lead += `, against ${kfmt(pre)} a month in 2015 to 2019`;
  lead += `. The unemployment rate is ${cu.value.toFixed(1)}%`;
  if (uLow != null) lead += cu.value - uLow < 0.05 ? ', its lowest of the past 12 months' : `, ${(cu.value - uLow).toFixed(1)} points above its 12-month low`;
  lead += '.';
  const quiet = pa.value < 75 && (!sahm || sahm.value < 0.3);
  const why = quiet
    ? 'Weak hiring with steady unemployment means few people are being laid off and the labour force is growing slowly, so fewer new jobs are needed to keep the jobless rate flat. The risk in this mix is that a small rise in layoffs has no hiring cushion behind it. Watch weekly claims and the Sahm gap below for that turn.'
    : 'Payroll figures are revised in each of the two following months, often by more than 50K, so the three-month average is a better guide than any single month.';
  const kpi = (l, v, sub, color) => `<div class="sf-kpi"${color ? ` style="--kpi:${color}"` : ''}><div class="sf-kpi-l">${l}</div><div class="sf-kpi-v">${v}</div><div class="sf-kpi-s">${sub}</div></div>`;
  const cards = [
    kpi(`Payrolls, ${monthLong(pc.date)}`, kfmt(pc.value), 'jobs added or lost in the month', pc.value < 0 ? '#ef4f5a' : null),
    kpi('Payrolls, 3-month average', kfmt(pa.value), avg12 != null ? `12-month average ${kfmt(avg12)}` : '', pa.value < 0 ? '#ef4f5a' : pa.value < 50 ? '#f7a700' : null),
    kpi('Unemployment rate', `${cu.value.toFixed(1)}%`, sahm ? `Sahm gap ${sahm.value.toFixed(2).replace('-', '−')} pts; 0.50 is the recession trigger` : '', sahm && sahm.value >= 0.5 ? '#ef4f5a' : null),
  ];
  if (j && j19) cards.push(kpi(`Job openings, ${monthYear(j.date)}`, `${(j.value / 1000).toFixed(1)}M`, `${j.value >= j19 ? '+' : '−'}${Math.abs((j.value / j19 - 1) * 100).toFixed(0)}% vs the 2019 average${jPeak ? `; peak ${(jPeak.value / 1000).toFixed(1)}M in ${monthYear(jPeak.date)}` : ''}`));
  if (cp) cards.push(kpi('Participation rate', `${cp.value.toFixed(1)}%`, p12 ? `${cp.value - p12.value >= 0 ? '+' : '−'}${Math.abs(cp.value - p12.value).toFixed(1)} pts over 12 months` : 'share of adults working or looking'));
  tgt.innerHTML = `<h2>Bottom line</h2><p>${lead}</p><p>${why}</p><div class="sf-kpis">${cards.join('')}</div>`;
}

// ---- monthly payroll change: bars plus the 3-month average ----
function renderPayrollChart() {
  const ctx = el('chart-payrolls');
  if (!ctx) return;
  const { chg, avg3 } = payrollChanges();
  if (!chg.length) return;
  // Axis limits from every month except March to December 2020.
  const normal = chg.filter(o => !PANDEMIC(o)).map(o => o.value);
  const yMin = Math.floor(Math.min(...normal) / 100) * 100, yMax = Math.ceil(Math.max(...normal) / 100) * 100;
  const worst = chg.filter(PANDEMIC).reduce((m, o) => (o.value < m.value ? o : m), { value: 0 });
  const best = chg.filter(PANDEMIC).reduce((m, o) => (o.value > m.value ? o : m), { value: 0 });
  new Chart(ctx, {
    data: {
      datasets: [
        { type: 'line', label: '3-month average', data: avg3.map(o => ({ x: o.date, y: o.value })), borderColor: '#f7a700', borderWidth: 2, pointRadius: 0, tension: 0.05, order: 1 },
        { type: 'bar', label: 'Monthly change (thousands)', data: chg.map(o => ({ x: o.date, y: o.value })), backgroundColor: chg.map(o => (o.value < 0 ? 'rgba(239,79,90,0.75)' : 'rgba(90,156,255,0.55)')), barPercentage: 1, categoryPercentage: 0.9, order: 2 },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { labels: { color: '#8a94a3', font: { size: 11 } } }, tooltip: { callbacks: { label: c => `${c.dataset.label}: ${kfmt(c.parsed.y)}` } } },
      scales: {
        x: { type: 'time', offset: false, ticks: { color: '#8a94a3' }, grid: { color: 'rgba(255,255,255,0.04)' } },
        y: { min: yMin, max: yMax, ticks: { color: '#8a94a3', callback: v => `${v}K` }, grid: { color: 'rgba(255,255,255,0.04)' } },
      },
    },
    plugins: [shade(), refLines([{ value: 0, label: '', color: 'rgba(138,148,163,0.9)' }])],
  });
  const pc = latest(chg), pa = latest(avg3);
  const neg12 = chg.slice(-12).filter(o => o.value < 0).length;
  const pre = meanOf(chg, '2015-01-01', '2019-12-31');
  el('tiles-payrolls').innerHTML = `
    <div class="cycle-tile" data-tile-metric="PAYEMS"><div class="cycle-tile-label">${monthLong(pc.date)} change</div><div class="cycle-tile-value" style="color:${pc.value < 0 ? '#ef4f5a' : 'inherit'}">${kfmt(pc.value)}</div><div class="cycle-tile-sub">first or second estimate; revised in the next two reports</div></div>
    <div class="cycle-tile" data-tile-metric="PAYEMS"><div class="cycle-tile-label">3-month average</div><div class="cycle-tile-value">${kfmt(pa.value)}</div><div class="cycle-tile-sub">${pre != null ? `2015 to 2019 average ${kfmt(pre)}` : ''}</div></div>
    <div class="cycle-tile" data-tile-metric="PAYEMS"><div class="cycle-tile-label">Months with job losses</div><div class="cycle-tile-value">${neg12} of 12</div><div class="cycle-tile-sub">in the last 12 months</div></div>`;
  let txt = `Payrolls ${pc.value < 0 ? 'fell' : 'rose'} ${Math.abs(Math.round(pc.value)).toLocaleString('en-US')}K in ${monthLong(pc.date)}; the three-month average is ${kfmt(pa.value)}. `;
  txt += `${neg12} of the last 12 months showed a net loss of jobs. `;
  if (worst.date) txt += `The axis is cut at the largest moves outside 2020: ${monthYear(worst.date)} (${kfmt(worst.value)}) and ${monthYear(best.date)} (${kfmt(best.value)}) run off the chart.`;
  el('note-payrolls').textContent = txt;
}

function renderScoreHero() {
  const tgt = el('labor-score-section');
  if (!tgt) return;
  const result = computeLaborScore(state.data);
  if (!result) { tgt.innerHTML = '<div class="cs-empty">Insufficient data.</div>'; return; }
  const phase = phaseFor('labor', result.score);

  const signalBars = result.signals.map(s => {
    const sevColor = phaseFor('labor', s.score).color;
    return `<div class="cs-signal">
      <div class="cs-signal-name">${s.name}</div>
      <div class="cs-signal-bar"><div class="cs-signal-fill" style="width:${s.score.toFixed(0)}%;background:${sevColor}"></div></div>
      <div class="cs-signal-value">${s.raw}</div>
    </div>`;
  }).join('');

  tgt.innerHTML = `
    <div class="cs-score-card">
      <div class="cs-score-dial" style="--cs-color:${phase.color}">
        <div class="cs-score-label">LABOR MARKET COMPOSITE</div>
        <div class="cs-score-value">${result.score.toFixed(0)}<span class="cs-score-scale">/100</span></div>
        <div class="cs-score-phase" style="color:${phase.color}">${phase.label}</div>
        <div class="cs-score-desc">Higher = a weaker labor market. The word above the bar compares the score with its own history since 2012.</div>
      </div>
      <div class="cs-signals">
        <div class="cs-signals-title">Component readings</div>
        ${signalBars}
        <div class="cs-weights-note">Each signal is scored as its percentile within its own last 20 years (100 = most risk); weights and transforms under "How this score is built".</div>
      </div>
    </div>
  `;
  shared_renderMethodology(tgt, 'labor');
}

function renderUnrateChart() {
  const ctx = el('chart-unrate');
  if (!ctx) return;
  const u = state.data.UNRATE || [];
  // First-release Sahm rule from FRED where it exists; the same rule computed
  // from today's revised unemployment rate before that.
  const rt = state.data.SAHMREALTIME || [];
  const sahm = rt.length ? [...computeSahm(u).filter(o => o.date < rt[0].date), ...rt] : computeSahm(u);
  new Chart(ctx, {
    type: 'line',
    data: {
      datasets: [
        { label: 'Unemployment rate', data: u.map(o => ({ x: o.date, y: o.value })), borderColor: '#5a9cff', backgroundColor: 'rgba(90,156,255,0.10)', borderWidth: 1.6, pointRadius: 0, fill: true, tension: 0.05, yAxisID: 'y' },
        { label: 'Sahm rule, real-time (pp)', data: sahm.map(o => ({ x: o.date, y: o.value })), borderColor: '#ef4f5a', borderWidth: 1.4, pointRadius: 0, tension: 0.05, yAxisID: 'y2' },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      plugins: { legend: { labels: { color: '#8a94a3', font: { size: 11 } } } },
      scales: {
        x: { type: 'time', ticks: { color: '#8a94a3' }, grid: { color: 'rgba(255,255,255,0.04)' } },
        y: { position: 'left', ticks: { color: '#5a9cff', callback: v => `${v.toFixed(1)}%` }, grid: { color: 'rgba(255,255,255,0.04)' } },
        y2: { position: 'right', ticks: { color: '#ef4f5a', callback: v => `${v.toFixed(2)}pp` }, grid: { display: false } },
      },
    },
    plugins: [shade(), refLines([{ value: 0.5, axis: 'y2', label: 'Sahm trigger 0.50', color: '#ef4f5a', align: 'right' }])],
  });
  const cur = latest(u), s = latest(sahm);
  el('tiles-unrate').innerHTML = `
    <div class="cycle-tile" data-tile-metric="UNRATE"><div class="cycle-tile-label">Unemployment rate</div><div class="cycle-tile-value">${cur ? cur.value.toFixed(1) + '%' : '—'}</div><div class="cycle-tile-sub">12-month low ${u.length ? Math.min(...u.slice(-12).map(o => o.value)).toFixed(1) : '—'}%</div></div>
    <div class="cycle-tile" data-tile-metric="SAHM"><div class="cycle-tile-label">Sahm Rule</div><div class="cycle-tile-value" style="color:${s && s.value >= 0.5 ? '#ef4f5a' : s && s.value >= 0.4 ? '#f7a700' : '#3ecf8e'}">${s ? s.value.toFixed(2) + 'pp' : '—'}</div><div class="cycle-tile-sub">trigger 0.50pp</div></div>`;
  if (s) {
    let txt = '';
    if (s.value >= 0.5) txt = `Sahm rule at ${s.value.toFixed(2)}pp: at or above the 0.50pp trigger.`;
    else if (s.value >= 0.4) txt = `Sahm rule at ${s.value.toFixed(2)}pp: close to the 0.50pp trigger.`;
    else if (s.value >= 0.2) txt = `Sahm rule at ${s.value.toFixed(2)}pp: the 3-month average jobless rate is rising, but is under half-way to the trigger.`;
    else txt = `Sahm rule at ${s.value.toFixed(2)}pp: the 3-month average jobless rate is at or near its 12-month low.`;
    if (cur) txt += ` Unemployment is ${cur.value.toFixed(1)}%.`;
    el('note-unrate').textContent = txt;
  }
}

function renderClaimsChart() {
  const ctx = el('chart-claims');
  if (!ctx) return;
  const c = state.data.IC4WSA || [];
  // Cap the axis just above the highest reading outside March 2020 to December 2021.
  const normalMax = Math.max(...c.filter(o => o.date < '2020-03-01' || o.date > '2021-12-31').map(o => o.value));
  const capK = Number.isFinite(normalMax) ? Math.ceil(normalMax * 1.05 / 50000) * 50000 : undefined;
  const peak = c.reduce((m, o) => (o.value > m.value ? o : m), { value: 0 });
  new Chart(ctx, {
    type: 'line',
    data: {
      datasets: [{ label: 'Initial claims (4wk MA)', data: c.map(o => ({ x: o.date, y: o.value })), borderColor: '#f7a700', backgroundColor: 'rgba(247,167,0,0.10)', borderWidth: 1.6, pointRadius: 0, fill: true, tension: 0.05 }],
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { type: 'time', ticks: { color: '#8a94a3' }, grid: { color: 'rgba(255,255,255,0.04)' } },
        y: { min: 0, max: capK, ticks: { color: '#8a94a3', callback: v => `${(v / 1000).toFixed(0)}K` }, grid: { color: 'rgba(255,255,255,0.04)' } },
      },
    },
    plugins: [shade()],
  });
  const cur = latest(c);
  if (cur) {
    const k = cur.value;
    const last52Min = c.length >= 52 ? Math.min(...c.slice(-52).map(o => o.value)) : null;
    const last52Max = c.length >= 52 ? Math.max(...c.slice(-52).map(o => o.value)) : null;
    el('tiles-claims').innerHTML = `
      <div class="cycle-tile" data-tile-metric="IC4WSA"><div class="cycle-tile-label">Claims (4wk MA)</div><div class="cycle-tile-value">${(k / 1000).toFixed(0)}K</div><div class="cycle-tile-sub">passed 350K around the start of the 2001 and 2008 recessions</div></div>
      <div class="cycle-tile" data-tile-metric="IC4WSA"><div class="cycle-tile-label">52w range</div><div class="cycle-tile-value">${last52Min ? (last52Min / 1000).toFixed(0) : '—'}-${last52Max ? (last52Max / 1000).toFixed(0) : '—'}K</div><div class="cycle-tile-sub">lowest and highest of the last 52 weeks</div></div>`;
    let txt = '';
    if (k > 350000) txt = `Claims at ${(k / 1000).toFixed(0)}K: a level reached around the start of the 2001 and 2008 recessions.`;
    else if (k > 280000) txt = `Claims at ${(k / 1000).toFixed(0)}K: above the 200–275K of recent expansions.`;
    else if (k > 230000) txt = `Claims at ${(k / 1000).toFixed(0)}K: within the range of recent expansions.`;
    else txt = `Claims at ${(k / 1000).toFixed(0)}K: layoffs are historically low. That measures firing, not hiring.`;
    if (capK && peak.value > capK) txt += ` The axis stops at ${(capK / 1000).toFixed(0)}K; the ${peak.date.slice(0, 4)} peak of ${(peak.value / 1e6).toFixed(1)} million runs off the chart.`;
    el('note-claims').textContent = txt;
  }
}

function renderWagesChart() {
  const ctx = el('chart-wages');
  if (!ctx) return;
  const wages = state.data.CES0500000003 || [];
  const payems = state.data.PAYEMS || [];
  const wagesYoy = yoyPct(wages);
  // Real wages: hourly earnings YoY minus headline CPI YoY (shared definition).
  const real = realWages(state.data);
  // Payrolls 6m annualized
  const payAnn = [];
  for (let i = 6; i < payems.length; i++) {
    const cur = payems[i].value, prev = payems[i - 6].value;
    if (Number.isFinite(cur) && Number.isFinite(prev) && prev > 0) {
      payAnn.push({ date: payems[i].date, value: (Math.pow(cur / prev, 2) - 1) * 100 });
    }
  }
  new Chart(ctx, {
    type: 'line',
    data: {
      datasets: [
        { label: 'AHE YoY (%)', data: wagesYoy.map(o => ({ x: o.date, y: o.value })), borderColor: '#3ecf8e', borderWidth: 1.6, pointRadius: 0, tension: 0.05 },
        { label: 'Real wages (AHE - CPI)', data: real.map(o => ({ x: o.date, y: o.value })), borderColor: '#5a9cff', borderWidth: 1.4, pointRadius: 0, tension: 0.05, borderDash: [4, 3] },
        { label: 'Payrolls 6m ann. (%)', data: payAnn.map(o => ({ x: o.date, y: o.value })), borderColor: '#f7a700', borderWidth: 1.4, pointRadius: 0, tension: 0.05 },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      plugins: { legend: { labels: { color: '#8a94a3', font: { size: 11 } } } },
      scales: {
        x: { type: 'time', ticks: { color: '#8a94a3' }, grid: { color: 'rgba(255,255,255,0.04)' } },
        y: { min: -6, max: 10, ticks: { color: '#8a94a3', callback: v => `${v.toFixed(0)}%` }, grid: { color: 'rgba(255,255,255,0.04)' } },
      },
    },
    plugins: [shade(), refLines([{ value: 0, label: '', color: 'rgba(138,148,163,0.9)' }])],
  });
  const lw = latest(wagesYoy), lr = latest(real), lp = latest(payAnn);
  el('tiles-wages').innerHTML = `
    <div class="cycle-tile" data-tile-metric="AHE_YOY"><div class="cycle-tile-label">AHE YoY</div><div class="cycle-tile-value">${lw ? lw.value.toFixed(1) + '%' : '—'}</div><div class="cycle-tile-sub">2015–19 average 2.7%</div></div>
    <div class="cycle-tile" data-tile-metric="REAL_WAGES"><div class="cycle-tile-label">Real wages</div><div class="cycle-tile-value" style="color:${lr && lr.value < 0 ? '#ef4f5a' : '#3ecf8e'}">${lr ? (lr.value >= 0 ? '+' : '') + lr.value.toFixed(1) + 'pp' : '—'}</div><div class="cycle-tile-sub">wage growth less CPI inflation</div></div>
    <div class="cycle-tile" data-tile-metric="PAYEMS_6M"><div class="cycle-tile-label">Payrolls 6m ann.</div><div class="cycle-tile-value">${lp ? (lp.value >= 0 ? '+' : '') + lp.value.toFixed(1) + '%' : '—'}</div><div class="cycle-tile-sub">2015–19 average 1.6%</div></div>`;
  if (lw && lr) {
    let txt = `Average hourly earnings are up ${lw.value.toFixed(1)}% on the year; after CPI inflation that is ${lr.value >= 0 ? '+' : ''}${lr.value.toFixed(1)}pp in real terms`;
    txt += lr.value < 0 ? ', so pay is losing ground to prices.' : ', so pay is outpacing prices.';
    if (lp) txt += ` Payrolls have grown at a ${lp.value.toFixed(1)}% annualized pace over six months${lp.value < 1 ? ', below the roughly 1% that keeps pace with labor-force growth' : ''}.`;
    el('note-wages').textContent = txt;
  }
}

function renderTakeaway() {
  const result = computeLaborScore(state.data);
  if (!result) return;
  const txt = synthesisHtml('labor', state.data, result);
  el('labor-takeaway-text').innerHTML = txt;
}

(async function () {
  setStatus('stale', 'Loading labor data…');
  try {
    await loadAll();
    renderBottomLine();
    renderScoreHero();
    renderUnrateChart();
    renderClaimsChart();
    renderPayrollChart();
    renderWagesChart();
    renderTakeaway();
    // Shared page header: one computed line and the data dates.
    { const v = document.getElementById('verdict'); if (v) v.innerHTML = headerHtml('labor', state.data); }
    asOfLine('asof', state.data);
    setStatus('live', 'Snapshot data');
  } catch (e) {
    console.error(e);
    setStatus('err', 'Failed to load labor data');
  }
})();

window.__downloadPageData = async function () {
  const { downloadJSON } = await import('/lib/csv-export.js');
  downloadJSON('labor-data.json', state.data);
};
