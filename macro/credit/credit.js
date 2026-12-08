// Credit & Liquidity deep-dive controller.
// Pulls NFCI, ANFCI, Baa/Aaa spreads, HY/IG OAS, 10Y-3M curve, 10Y real yield. Renders
// the composite score, three time-series charts, threshold tiles, and a
// data-driven narrative.

import { renderMethodology as shared_renderMethodology, computeCreditScore, phaseFor, synthesisHtml, ordinal, headerHtml } from '/lib/composite-scores.js';
import { asOfLine, recessionRanges, pctile } from '/lib/sf-kit.js';

const SERIES = ['NFCI', 'ANFCI', 'NFCIRISK', 'NFCICREDIT', 'NFCILEVERAGE', 'BAMLH0A0HYM2', 'BAMLC0A0CM', 'T10Y3M', 'DFII10', 'DGS10', 'MORTGAGE30US', 'BAA10Y', 'AAA10Y', 'USREC'];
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
  const start = '1971-01-01';
  const j = await fetchJSON(`/api/fred?series=${SERIES.join(',')}&start=${start}`);
  for (const s of j.series) state.data[s.id] = s.observations;
  if (j.errors?.length) state.errors.push(...j.errors);
}

function latest(arr) { return arr && arr.length ? arr[arr.length - 1] : null; }
// One percentile definition for the whole page: the latest value ranked within
// its own last 20 years (the same window the composite score uses), so a number
// never carries two different percentiles.
const YEARS = 20;
function pctOf(arr) {
  const a = (arr || []).filter(o => Number.isFinite(o.value));
  if (a.length < 2) return null;
  const from = new Date(a[a.length - 1].date); from.setFullYear(from.getFullYear() - YEARS);
  if (a[0].date > from.toISOString().slice(0, 10)) return null; // less than 20 years of history
  return pctile(a, YEARS);
}
const pctText = p => (p == null ? '' : p >= 99 ? `highest of the last ${YEARS} years` : p <= 1 ? `lowest of the last ${YEARS} years` : `higher than ${p}% of the last ${YEARS} years`);
const avgOf = list => { const v = list.filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

function shade() {
  const ranges = recessionRanges(state.data.USREC || []);
  return {
    id: 'creditShade',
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
function zeroLine(axis = 'y', label = '') {
  return {
    id: 'creditZero' + axis,
    afterDatasetsDraw(chart) {
      const { ctx, chartArea: a, scales: sc } = chart; const s = sc[axis]; if (!a || !s) return;
      const y = s.getPixelForValue(0); if (y < a.top || y > a.bottom) return;
      ctx.save(); ctx.setLineDash([5, 4]); ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(138,148,163,0.9)';
      ctx.beginPath(); ctx.moveTo(a.left, y); ctx.lineTo(a.right, y); ctx.stroke();
      if (label) { ctx.fillStyle = 'rgba(138,148,163,1)'; ctx.font = '600 11px Inter, sans-serif'; ctx.fillText(label, a.left + 6, y - 5); }
      ctx.restore();
    },
  };
}
const from1990 = arr => (arr || []).filter(o => o.date >= '1990-01-01');

// ---- bottom line: the price of risk against the price of money ----
function renderBottomLine() {
  const tgt = el('credit-bottomline'); if (!tgt) return;
  const d = state.data;
  const baa = latest(d.BAA10Y), risk = latest(d.NFCIRISK), hy = latest(d.BAMLH0A0HYM2);
  const t10 = latest(d.DGS10), mort = latest(d.MORTGAGE30US), real = latest(d.DFII10);
  const pBaa = pctOf(d.BAA10Y), pAaa = pctOf(d.AAA10Y), pRisk = pctOf(d.NFCIRISK), p10 = pctOf(d.DGS10), pMort = pctOf(d.MORTGAGE30US), pReal = pctOf(d.DFII10);
  // Price of risk = corporate bond spreads. The NFCI risk subindex is shown
  // beside them and called out when it disagrees.
  const riskP = avgOf([pBaa, pAaa]), moneyP = avgOf([p10, pMort, pReal]);
  if (riskP == null || moneyP == null) { tgt.hidden = true; return; }
  const riskWord = riskP < 30 ? 'cheap' : riskP > 70 ? 'expensive' : 'close to its usual price';
  const moneyWord = moneyP > 70 ? 'expensive' : moneyP < 30 ? 'cheap' : 'close to its usual price';
  let lead;
  if (riskP < 30 && moneyP > 70) lead = '<b>Risk is cheap and money is expensive.</b> Investors ask for little extra yield to hold corporate bonds, yet the base rates that every loan is priced from are near the top of their 20-year range.';
  else if (riskP > 70 && moneyP > 70) lead = '<b>Both risk and money are expensive.</b> Lenders want a large premium for credit risk on top of high base rates: the tightest combination.';
  else if (riskP > 70) lead = `<b>Risk is expensive; money is ${moneyWord}.</b> Lenders want a large premium for credit risk, which is the pattern of a credit scare.`;
  else lead = `<b>Risk is ${riskWord}; money is ${moneyWord}.</b> Credit risk premia and base interest rates are scored separately below because they can point in opposite directions.`;
  const second = riskP < 30 && moneyP > 70
    ? 'Why it matters: a single "financial conditions" number averages these two and lands near the middle, which hides both. Borrowers feel the high rates now (mortgages, refinancing). The low risk premia say markets see little default risk; they are also what would move first and fastest if that view changed.'
    : 'A single "financial conditions" number averages the two; reading them separately shows which one is doing the work.';
  const caveat = riskP < 30 && pRisk != null && pRisk > 40
    ? ` One caution on "cheap": the Chicago Fed's risk subindex, which adds volatility and funding-market measures, is ${pctText(pRisk)}, so the calm is in corporate bond spreads more than across markets.`
    : '';
  const kpi = (l, v, sub, color) => `<div class="sf-kpi"${color ? ` style="--kpi:${color}"` : ''}><div class="sf-kpi-l">${l}</div><div class="sf-kpi-v">${v}</div><div class="sf-kpi-s">${sub}</div></div>`;
  const cards = [];
  if (baa) cards.push(kpi('Baa corporate spread', `${(baa.value * 100).toFixed(0)}bp`, `price of risk: ${pctText(pBaa)}`));
  if (risk) cards.push(kpi('NFCI risk subindex', risk.value.toFixed(2), `price of risk: ${pctText(pRisk)}`));
  if (hy) cards.push(kpi('High-yield spread', `${(hy.value * 100).toFixed(0)}bp`, 'only three years of history on FRED, so no percentile'));
  if (t10) cards.push(kpi('10-year Treasury', `${t10.value.toFixed(2)}%`, `price of money: ${pctText(p10)}`));
  if (mort) cards.push(kpi('30-year mortgage', `${mort.value.toFixed(2)}%`, `price of money: ${pctText(pMort)}`));
  if (real) cards.push(kpi('10-year real yield', `${real.value.toFixed(2)}%`, `price of money: ${pctText(pReal)}`));
  tgt.innerHTML = `<h2>Bottom line</h2><p>${lead}</p><p>${second}${caveat}</p><div class="sf-kpis">${cards.join('')}</div>`;
}

// ---- level of rates: the price of money ----
function renderRatesChart() {
  const ctx = el('chart-rates');
  if (!ctx) return;
  const t10 = from1990(state.data.DGS10), mort = from1990(state.data.MORTGAGE30US), ry = state.data.DFII10 || [];
  new Chart(ctx, {
    type: 'line',
    data: {
      datasets: [
        { label: '30-year mortgage (%)', data: mort.map(o => ({ x: o.date, y: o.value })), borderColor: '#ef4f5a', borderWidth: 1.6, pointRadius: 0, tension: 0.05 },
        { label: '10-year Treasury (%)', data: t10.map(o => ({ x: o.date, y: o.value })), borderColor: '#5a9cff', borderWidth: 1.6, pointRadius: 0, tension: 0.05 },
        { label: '10-year real yield, TIPS (%)', data: ry.map(o => ({ x: o.date, y: o.value })), borderColor: '#f7a700', borderWidth: 1.4, pointRadius: 0, tension: 0.05 },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { labels: { color: '#8a94a3', font: { size: 11 } } } },
      scales: {
        x: { type: 'time', ticks: { color: '#8a94a3' }, grid: { color: 'rgba(255,255,255,0.04)' } },
        y: { ticks: { color: '#8a94a3', callback: v => `${v.toFixed(0)}%` }, grid: { color: 'rgba(255,255,255,0.04)' } },
      },
    },
    plugins: [shade(), zeroLine('y')],
  });
  const a = latest(t10), m = latest(mort), r = latest(ry);
  const p10 = pctOf(state.data.DGS10), pM = pctOf(state.data.MORTGAGE30US), pR = pctOf(ry);
  const tile = (metric, label, o, p) => (o ? `<div class="cycle-tile" data-tile-metric="${metric}"><div class="cycle-tile-label">${label}</div><div class="cycle-tile-value">${o.value.toFixed(2)}%</div><div class="cycle-tile-sub">${pctText(p)}</div></div>` : '');
  el('tiles-rates').innerHTML = tile('DGS10', '10-year Treasury', a, p10) + tile('MORTGAGE30US', '30-year mortgage', m, pM) + tile('DFII10', '10-year real yield', r, pR);
  if (a && m) {
    let txt = `The 10-year Treasury yields ${a.value.toFixed(2)}% and the average 30-year mortgage costs ${m.value.toFixed(2)}%, a gap of ${(m.value - a.value).toFixed(2)} points.`;
    if (r) txt += ` After expected inflation the 10-year yield is ${r.value.toFixed(2)}%, ${pctText(pR)}.`;
    txt += ' These rates set the cost of new borrowing whatever credit spreads do.';
    el('note-rates').textContent = txt;
  }
}

function valueAt(arr, monthsBack = 0) {
  if (!arr || !arr.length) return null;
  const idx = Math.max(0, arr.length - 1 - monthsBack);
  return arr[idx];
}

// ---- score hero ----
function renderScoreHero() {
  const tgt = el('credit-score-section');
  if (!tgt) return;
  const result = computeCreditScore(state.data);
  if (!result) { tgt.innerHTML = '<div class="cs-empty">Insufficient data.</div>'; return; }
  const phase = phaseFor('credit', result.score);

  const signalBars = result.signals.map(s => {
    const sevColor = phaseFor('credit', s.score).color;
    return `<div class="cs-signal">
      <div class="cs-signal-name">${s.name}</div>
      <div class="cs-signal-bar"><div class="cs-signal-fill" style="width:${s.score.toFixed(0)}%;background:${sevColor}"></div></div>
      <div class="cs-signal-value">${s.raw}</div>
    </div>`;
  }).join('');

  tgt.innerHTML = `
    <div class="cs-score-card">
      <div class="cs-score-dial" style="--cs-color:${phase.color}">
        <div class="cs-score-label">CREDIT &amp; LIQUIDITY COMPOSITE</div>
        <div class="cs-score-value">${result.score.toFixed(0)}<span class="cs-score-scale">/100</span></div>
        <div class="cs-score-phase" style="color:${phase.color}">${phase.label}</div>
        <div class="cs-score-desc">Higher = tighter financial conditions / more credit stress. The word above compares the score with its own history${phase.since ? ' since ' + phase.since : ''}. The score blends risk premia with the level of real yields, so a middling score can hide a wide gap between the two: see the bottom line above.</div>
      </div>
      <div class="cs-signals">
        <div class="cs-signals-title">Component readings</div>
        ${signalBars}
        <div class="cs-weights-note">Each signal is scored as its percentile within its own last 20 years (100 = most risk); weights and transforms under "How this score is built".</div>
      </div>
    </div>
  `;
  shared_renderMethodology(tgt, 'credit');
}

// ---- chart 1: NFCI overlay ----
function renderConditionsChart() {
  const ctx = el('chart-nfci');
  if (!ctx) return;
  const nfci = state.data.NFCI || [];
  const anfci = state.data.ANFCI || [];
  const riskSub = state.data.NFCIRISK || [];
  new Chart(ctx, {
    type: 'line',
    data: {
      datasets: [
        { label: 'NFCI', data: from1990(nfci).map(o => ({ x: o.date, y: o.value })), borderColor: '#f7a700', backgroundColor: 'rgba(247,167,0,0.10)', borderWidth: 1.6, pointRadius: 0, fill: true, tension: 0.05 },
        { label: 'Risk subindex', data: from1990(riskSub).map(o => ({ x: o.date, y: o.value })), borderColor: '#ef4f5a', borderWidth: 1.3, pointRadius: 0, tension: 0.05 },
        { label: 'ANFCI (adjusted for the economy)', data: from1990(anfci).map(o => ({ x: o.date, y: o.value })), borderColor: '#5a9cff', borderWidth: 1.3, pointRadius: 0, tension: 0.05, borderDash: [4, 3] },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      plugins: { legend: { labels: { color: '#8a94a3', font: { size: 11 } } } },
      scales: {
        x: { type: 'time', ticks: { color: '#8a94a3' }, grid: { color: 'rgba(255,255,255,0.04)' } },
        y: { ticks: { color: '#8a94a3' }, grid: { color: 'rgba(255,255,255,0.04)' } },
      },
    },
    plugins: [shade(), zeroLine('y', 'average since 1971 = 0')],
  });
  // Tiles
  const NAMES = { NFCI: 'NFCI', NFCIRISK: 'Risk subindex', NFCICREDIT: 'Credit subindex', NFCILEVERAGE: 'Leverage subindex' };
  const tilesHtml = ['NFCI', 'NFCIRISK', 'NFCICREDIT', 'NFCILEVERAGE'].map(id => {
    const arr = state.data[id] || [];
    const cur = latest(arr); const m12 = valueAt(arr, 52); // weekly so 52
    if (!cur) return '';
    const dz = m12 ? (cur.value - m12.value) : null;
    return `<div class="cycle-tile" data-tile-metric="${id}">
      <div class="cycle-tile-label">${NAMES[id]}</div>
      <div class="cycle-tile-value">${cur.value.toFixed(2)}</div>
      <div class="cycle-tile-sub">${pctText(pctOf(arr))}${dz != null ? `; ${dz >= 0 ? '+' : ''}${dz.toFixed(2)} over 12 months` : ''}</div>
    </div>`;
  }).join('');
  el('tiles-conditions').innerHTML = tilesHtml;

  // Note
  const cur = latest(nfci);
  if (cur) {
    const lvl = cur.value;
    let txt = '';
    const p = pctOf(nfci);
    // Zero is the index's average since 1971 by construction, an era that
    // includes the 1970s and 1980s. Most weeks since 2010 sit below zero, so
    // "below zero" alone says little; the 20-year rank is the useful comparison.
    const from20 = new Date(cur.date); from20.setFullYear(from20.getFullYear() - YEARS);
    const w20 = nfci.filter(o => o.date >= from20.toISOString().slice(0, 10));
    const below = w20.length ? Math.round(100 * w20.filter(o => o.value < 0).length / w20.length) : null;
    txt = `NFCI at ${lvl.toFixed(2)}. Zero is the average since 1971 by construction, not a neutral line for today${below != null ? `: ${below}% of weeks in the last ${YEARS} years were below zero` : ''}.`;
    if (p != null) txt += ` Today's reading is ${pctText(p)} (higher = tighter)${p < 30 ? ', so conditions are loose even by recent standards' : p > 70 ? ', so conditions are tight by recent standards' : ', so conditions are near their recent norm'}.`;
    const rs = latest(riskSub), cs = latest(state.data.NFCICREDIT), ls = latest(state.data.NFCILEVERAGE);
    if (rs && cs && ls) txt += ` By part: risk (volatility and funding spreads) ${rs.value.toFixed(2)}, credit (lending terms) ${cs.value.toFixed(2)}, leverage ${ls.value.toFixed(2)}.`;
    el('note-conditions').textContent = txt;
  }
}

// ---- chart 2: spreads ----
// FRED carries only about three years of the ICE BofA option-adjusted spreads,
// so the long history is Moody's Baa and Aaa yields minus the 10-year Treasury
// (the two series the composite scores). The OAS lines are drawn where they exist.
function renderSpreadsChart() {
  const ctx = el('chart-spreads');
  if (!ctx) return;
  const hy = state.data.BAMLH0A0HYM2 || [];
  const ig = state.data.BAMLC0A0CM || [];
  const baa = from1990(state.data.BAA10Y);
  const aaa = from1990(state.data.AAA10Y);
  const bp = arr => arr.map(o => ({ x: o.date, y: o.value * 100 }));
  new Chart(ctx, {
    type: 'line',
    data: {
      datasets: [
        { label: 'Baa − 10Y (bp)', data: bp(baa), borderColor: '#ef4f5a', borderWidth: 1.6, pointRadius: 0, fill: false, tension: 0.05 },
        { label: 'Aaa − 10Y (bp)', data: bp(aaa), borderColor: '#5a9cff', borderWidth: 1.4, pointRadius: 0, tension: 0.05 },
        { label: 'HY OAS (bp, 3 years on FRED)', data: bp(hy), borderColor: '#f7a700', borderWidth: 1.4, pointRadius: 0, tension: 0.05, borderDash: [4, 3] },
        { label: 'IG OAS (bp, 3 years on FRED)', data: bp(ig), borderColor: '#3ecf8e', borderWidth: 1.4, pointRadius: 0, tension: 0.05, borderDash: [4, 3] },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      plugins: { legend: { labels: { color: '#8a94a3', font: { size: 11 } } } },
      scales: {
        x: { type: 'time', ticks: { color: '#8a94a3' }, grid: { color: 'rgba(255,255,255,0.04)' } },
        y: { ticks: { color: '#8a94a3', callback: v => `${v.toFixed(0)}bp` }, grid: { color: 'rgba(255,255,255,0.04)' } },
      },
    },
    plugins: [shade()],
  });

  const hyL = latest(hy), igL = latest(ig), baaL = latest(baa), aaaL = latest(aaa);
  const pBaa = pctOf(baa), pAaa = pctOf(aaa);
  const since = arr => (arr.length ? arr[0].date.slice(0, 4) : '');
  el('tiles-spreads').innerHTML = `
    <div class="cycle-tile" data-tile-metric="BAA10Y"><div class="cycle-tile-label">Baa − 10Y</div><div class="cycle-tile-value">${baaL ? (baaL.value * 100).toFixed(0) + 'bp' : '—'}</div><div class="cycle-tile-sub">${pctText(pBaa)}</div></div>
    <div class="cycle-tile" data-tile-metric="AAA10Y"><div class="cycle-tile-label">Aaa − 10Y</div><div class="cycle-tile-value">${aaaL ? (aaaL.value * 100).toFixed(0) + 'bp' : '—'}</div><div class="cycle-tile-sub">${pctText(pAaa)}</div></div>
    <div class="cycle-tile" data-tile-metric="HY_OAS"><div class="cycle-tile-label">HY OAS</div><div class="cycle-tile-value">${hyL ? (hyL.value * 100).toFixed(0) + 'bp' : '—'}</div><div class="cycle-tile-sub">peaks: about 1,100bp in 2020, 2,000bp in 2008</div></div>
    <div class="cycle-tile" data-tile-metric="IG_OAS"><div class="cycle-tile-label">IG OAS</div><div class="cycle-tile-value">${igL ? (igL.value * 100).toFixed(0) + 'bp' : '—'}</div><div class="cycle-tile-sub">peak: above 600bp in 2008</div></div>`;

  if (baaL) {
    let txt = `Baa spread at ${(baaL.value * 100).toFixed(0)}bp`;
    if (pBaa != null) txt += `, ${pctText(pBaa)}: ${pBaa < 20 ? 'investors are being paid unusually little for corporate credit risk' : pBaa > 80 ? 'investors are demanding unusually high compensation for corporate credit risk' : 'within its usual range'}`;
    txt += '.';
    if (hyL) txt += ` High-yield OAS is ${(hyL.value * 100).toFixed(0)}bp.`;
    el('note-spreads').textContent = txt;
  }
}

// ---- chart 3: curve + real yields ----
function renderCurveChart() {
  const ctx = el('chart-curve');
  if (!ctx) return;
  const curve = state.data.T10Y3M || [];
  const ry = state.data.DFII10 || [];
  new Chart(ctx, {
    type: 'line',
    data: {
      datasets: [
        { label: '10Y-3M curve (bp)', data: from1990(curve).map(o => ({ x: o.date, y: o.value * 100 })), borderColor: '#3ecf8e', borderWidth: 1.6, pointRadius: 0, tension: 0.05, yAxisID: 'y' },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      plugins: { legend: { labels: { color: '#8a94a3', font: { size: 11 } } } },
      scales: {
        x: { type: 'time', ticks: { color: '#8a94a3' }, grid: { color: 'rgba(255,255,255,0.04)' } },
        y: { position: 'left', ticks: { color: '#8a94a3', callback: v => `${v.toFixed(0)}bp` }, grid: { color: 'rgba(255,255,255,0.04)' } },
      },
    },
    plugins: [shade(), zeroLine('y', 'inverted below this line')],
  });

  const cv = latest(curve), rv = latest(ry);
  const cBps = cv ? cv.value * 100 : null;
  const c90 = from1990(curve).map(o => o.value * 100).filter(Number.isFinite);
  const avgCurve = c90.length ? c90.reduce((a, b) => a + b, 0) / c90.length : null;
  const tiles = `
    <div class="cycle-tile" data-tile-metric="T10Y3M"><div class="cycle-tile-label">10Y-3M</div><div class="cycle-tile-value">${cBps != null ? (cBps >= 0 ? '+' : '') + cBps.toFixed(0) + 'bp' : '—'}</div><div class="cycle-tile-sub">${cBps != null && cBps < 0 ? 'inverted' : 'positive'}${avgCurve != null ? `; average since 1990 ${avgCurve.toFixed(0)}bp` : ''}</div></div>`;
  el('tiles-curve').innerHTML = tiles;

  if (cBps != null) {
    let txt = '';
    if (cBps < 0) txt = `Curve at ${cBps.toFixed(0)}bp: inverted. Inversions have preceded recessions by roughly 6 to 18 months, with one false signal in 2022-25.`;
    else if (cBps < 100) txt = `Curve at +${cBps.toFixed(0)}bp: positive${avgCurve != null && cBps < avgCurve ? ` but flatter than its average of ${avgCurve.toFixed(0)}bp since 1990` : ''}.`;
    else txt = `Curve at +${cBps.toFixed(0)}bp: positively sloped.`;
    el('note-curve').textContent = txt;
  }
}

function renderTakeaway() {
  const result = computeCreditScore(state.data);
  if (!result) return;
  const txt = synthesisHtml('credit', state.data, result);
  el('credit-takeaway-text').innerHTML = txt;
}

(async function () {
  setStatus('stale', 'Loading credit data…');
  try {
    await loadAll();
    renderBottomLine();
    renderScoreHero();
    renderSpreadsChart();
    renderConditionsChart();
    renderRatesChart();
    renderCurveChart();
    renderTakeaway();
    // Shared page header: one computed line and the data dates.
    { const v = document.getElementById('verdict'); if (v) v.innerHTML = headerHtml('credit', state.data); }
    asOfLine('asof', state.data);
    setStatus('live', 'Snapshot data');
  } catch (e) {
    console.error(e);
    setStatus('err', 'Failed to load credit data');
  }
})();

// download data hook
window.__downloadPageData = async function () {
  const { downloadJSON } = await import('/lib/csv-export.js');
  downloadJSON('credit-data.json', state.data);
};
