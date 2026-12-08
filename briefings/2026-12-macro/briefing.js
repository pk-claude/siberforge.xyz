// briefing.js -- December 2026 macro briefing (talk companion).
//
// Every live number comes from the FRED snapshot (lib/fred-snapshot.js), so the
// page keeps itself current. Figures FRED cannot supply (FHFA outstanding-rate
// stats, NAR annual totals before the 13 months FRED carries, Home Depot's
// reported comps) are constants below, each with its source in the
// methodology block of index.html.
import { fred, last, at, yoy, combine, recessionRanges, setStatus, snapshotTime, dayName, monthName, esc } from '/lib/sf-kit.js';

// ---------- fixed figures ----------
const OUTSTANDING_RATE = 4.4;            // FHFA NMDB, avg rate on outstanding mortgages, Q2 2026
const LOCK_IN = [                        // FHFA NMDB, share of outstanding loans by rate, Q2 2026
  ['Below 3%', 19.2], ['3% to 4%', 29.9], ['4% to 5%', 16.5], ['5% to 6%', 12.0], ['6% and above', 22.5],
];
const NAR_ANNUAL = {                     // NAR existing-home sales, millions, calendar-year totals (2007-2010 as rebenchmarked by NAR in 2011)
  2000: 5.17, 2001: 5.33, 2002: 5.63, 2003: 6.18, 2004: 6.78, 2005: 7.08, 2006: 6.48, 2007: 5.03,
  2008: 4.11, 2009: 4.34, 2010: 4.19, 2011: 4.26, 2012: 4.66, 2013: 5.09, 2014: 4.94, 2015: 5.25,
  2016: 5.45, 2017: 5.51, 2018: 5.34, 2019: 5.34, 2020: 5.64, 2021: 6.12, 2022: 5.03, 2023: 4.09, 2024: 4.06,
};
const HD_Q3 = { comp: 2.2, ticket: 3.0, trans: -0.5, ticketUsd: 93.09 }; // Q3 FY2026 release
const FOMC = { date: '2026-12-09', label: 'Fed rate decision (FOMC)' };

const SLIDES = 5;
const $ = id => document.getElementById(id);
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const C = {
  accent: '#f7a700', red: '#ef4f5a', green: '#3ecf8e', blue: '#5a9cff', purple: '#b07cff', teal: '#2ec4c4', grey: '#8a94a3',
};
const f1 = n => Number.isFinite(n) ? n.toFixed(1) : '—';
const f2 = n => Number.isFinite(n) ? n.toFixed(2) : '—';
const sg = (n, d = 1) => Number.isFinite(n) ? (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(d) : '—';
const usd = n => Number.isFinite(n) ? '$' + Math.round(n).toLocaleString('en-US') : '—';
const yr = d => d.slice(0, 4);
const mean = a => a.reduce((s, o) => s + o.value, 0) / (a.length || 1);
const maxIn = (a, from, to) => a.filter(o => o.date >= from && o.date <= to).reduce((m, o) => (!m || o.value > m.value ? o : m), null);
const minIn = (a, from, to) => a.filter(o => o.date >= from && o.date <= to).reduce((m, o) => (!m || o.value < m.value ? o : m), null);

// ---------- charts ----------
const charts = {};
let RECESSIONS = [];

// Plugins: dashed reference lines with a label at the right edge, labelled
// point marks, and NBER recession shading.
const refLines = {
  id: 'bfLines',
  afterDatasetsDraw(chart, _a, o) {
    const { ctx, chartArea: a, scales: s } = chart; if (!a || !o.lines) return;
    ctx.save(); ctx.font = '600 10.5px Inter, sans-serif';
    for (const t of o.lines) {
      const y = s.y.getPixelForValue(t.value); if (y < a.top || y > a.bottom) continue;
      ctx.setLineDash([5, 4]); ctx.lineWidth = 1.2; ctx.strokeStyle = t.color;
      ctx.beginPath(); ctx.moveTo(a.left, y); ctx.lineTo(a.right, y); ctx.stroke();
      ctx.setLineDash([]); ctx.fillStyle = t.color; ctx.textAlign = t.right ? 'right' : 'left';
      ctx.fillText(t.label, t.right ? a.right - 4 : a.left + 6, t.below ? y + 12 : y - 4);
    }
    ctx.restore();
  },
};
const marks = {
  id: 'bfMarks',
  afterDatasetsDraw(chart, _a, o) {
    const { ctx, chartArea: a, scales: s } = chart; if (!a || !o.marks) return;
    ctx.save(); ctx.font = '700 11px Inter, sans-serif';
    const text = css('--text') || '#e5e9ee';
    for (const m of o.marks) {
      const x = s.x.getPixelForValue(typeof m.x === 'string' ? new Date(m.x).getTime() : m.x);
      const y = s[m.axis || 'y'].getPixelForValue(m.y);
      if (x < a.left - 1 || x > a.right + 1 || y < a.top - 1 || y > a.bottom + 1) continue;
      ctx.fillStyle = m.color || C.accent; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
      const w = ctx.measureText(m.text).width;
      let tx = m.side === 'left' || x + w + 10 > a.right ? x - w - 7 : x + 7;
      tx = Math.max(a.left + 2, tx);
      let ty = y + (m.dy ?? -7);
      ty = Math.min(Math.max(ty, a.top + 11), a.bottom - 3);
      ctx.fillStyle = text; ctx.fillText(m.text, tx, ty);
    }
    ctx.restore();
  },
};
const shade = {
  id: 'bfShade',
  beforeDatasetsDraw(chart, _a, o) {
    const { ctx, chartArea: a, scales: s } = chart; if (!a || !o.on || !s.x || s.x.type !== 'time') return;
    ctx.save(); ctx.fillStyle = 'rgba(138,148,163,0.13)';
    for (const r of RECESSIONS) {
      const x0 = s.x.getPixelForValue(new Date(r.start).getTime()), x1 = s.x.getPixelForValue(new Date(r.end).getTime());
      if (x1 < a.left || x0 > a.right) continue;
      ctx.fillRect(Math.max(x0, a.left), a.top, Math.min(x1, a.right) - Math.max(x0, a.left), a.bottom - a.top);
    }
    ctx.restore();
  },
};

function baseScales(o) {
  const muted = css('--muted') || '#8a94a3', grid = 'rgba(128,128,128,0.12)';
  return {
    x: { type: 'time', time: { unit: o.unit || 'year' }, grid: { color: grid }, ticks: { color: muted, font: { size: 10.5 }, maxTicksLimit: 9 } },
    y: { grid: { color: grid }, ticks: { color: muted, font: { size: 10.5 }, callback: o.yTicks || (v => v + (o.suffix ?? '')) }, min: o.yMin, max: o.yMax, suggestedMin: o.sMin, suggestedMax: o.sMax },
  };
}

// datasets: [{label, data:[{date,value}], color, width, dash, fill, stepped}]
function ts(id, datasets, o = {}) {
  const c = $(id); if (!c || !window.Chart) return;
  if (charts[id]) charts[id].destroy();
  const muted = css('--muted') || '#8a94a3';
  // Headroom above the highest point so peak labels are not clipped.
  if (o.sMax === undefined && o.yMax === undefined) {
    const v = datasets.flatMap(d => d.data.map(p => p.value)).filter(Number.isFinite);
    if (v.length) { const hi = Math.max(...v), lo = Math.min(...v); o.sMax = hi + (hi - lo) * 0.08; }
  }
  charts[id] = new Chart(c.getContext('2d'), {
    type: 'line',
    data: {
      datasets: datasets.map(d => ({
        label: d.label, data: d.data.map(p => ({ x: p.date, y: p.value })),
        borderColor: d.color, backgroundColor: d.bg || (d.color + '26'), borderWidth: d.width || 1.8,
        borderDash: d.dash || [], fill: d.fill ?? false, pointRadius: 0, pointHoverRadius: 3, tension: 0, spanGaps: true, stepped: d.stepped || false,
      })),
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: datasets.filter(d => !d.hideLegend).length > 1, labels: { color: muted, font: { size: 11 }, boxWidth: 12, filter: (it, data) => !datasets[it.datasetIndex]?.hideLegend } },
        tooltip: { filter: it => !datasets[it.datasetIndex]?.hideLegend, callbacks: { title: it => it.length ? new Date(it[0].parsed.x).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '', label: x => `${x.dataset.label}: ${Number(x.parsed.y).toFixed(o.dec ?? 2)}${o.suffix ?? ''}` } },
        bfLines: { lines: o.lines || [] }, bfMarks: { marks: o.marks || [] }, bfShade: { on: o.recessions !== false },
      },
      scales: baseScales(o),
    },
    plugins: [shade, refLines, marks],
  });
}

// Value formatters live outside the Chart options: Chart.js treats functions in
// plugin options as scriptable and calls them with a context object.
const BAR_FMT = {};
function bars(id, labels, values, o = {}) {
  const c = $(id); if (!c || !window.Chart) return;
  BAR_FMT[id] = o.fmt || (v => v);
  if (charts[id]) charts[id].destroy();
  const muted = css('--muted') || '#8a94a3', grid = 'rgba(128,128,128,0.12)';
  charts[id] = new Chart(c.getContext('2d'), {
    type: 'bar',
    data: { labels, datasets: [{ label: o.label || '', data: values, backgroundColor: o.colors || C.accent, borderRadius: 2, maxBarThickness: 46 }] },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false, indexAxis: o.horizontal ? 'y' : 'x',
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: x => `${o.label ? o.label + ': ' : ''}${BAR_FMT[id](x.parsed[o.horizontal ? 'x' : 'y'])}` } },
        bfLines: { lines: o.lines || [] }, bfMarks: { marks: [] }, bfShade: { on: false },
        bfValues: { on: !!o.values, horizontal: !!o.horizontal },
      },
      scales: {
        x: { grid: { color: o.horizontal ? grid : 'transparent' }, ticks: Object.assign({ color: muted, font: { size: 10.5 }, maxRotation: 0, autoSkip: true }, o.horizontal ? { callback: v => v + (o.suffix || '') } : {}), min: o.xMin, suggestedMax: o.xMax },
        y: { grid: { color: o.horizontal ? 'transparent' : grid }, ticks: Object.assign({ color: muted, font: { size: o.horizontal ? 12 : 10.5 } }, o.horizontal ? {} : { callback: v => (o.tick || (t => t))(v) }), min: o.yMin, max: o.yMax, suggestedMin: o.sMin, suggestedMax: o.sMax },
      },
    },
    plugins: [refLines, barValues],
  });
}
const barValues = {
  id: 'bfValues',
  afterDatasetsDraw(chart, _a, o) {
    if (!o.on) return;
    const { ctx } = chart; const meta = chart.getDatasetMeta(0);
    ctx.save(); ctx.font = '700 11px Inter, sans-serif'; ctx.fillStyle = css('--text') || '#e5e9ee';
    meta.data.forEach((b, i) => {
      const v = chart.data.datasets[0].data[i]; const t = (BAR_FMT[chart.canvas.id] || String)(v);
      if (o.horizontal) { ctx.textAlign = 'left'; ctx.fillText(t, b.x + 5, b.y + 4); }
      else { ctx.textAlign = 'center'; ctx.fillText(t, b.x, v >= 0 ? b.y - 5 : b.y + 13); }
    });
    ctx.restore();
  },
};

// ---------- tiles ----------
function kpis(id, list) {
  const t = $(id); if (!t) return;
  t.innerHTML = list.map(x => `<div class="bf-kpi${x.tone ? ' bf-' + x.tone : ''}">
    <div class="bf-kpi-k">${x.k}</div><div class="bf-kpi-v">${x.v}</div><div class="bf-kpi-m">${x.m || ''}</div></div>`).join('');
}

// ---------- math ----------
function payment(loan, ratePct, years = 30) {
  const r = ratePct / 1200, n = years * 12;
  return r === 0 ? loan / n : loan * r / (1 - Math.pow(1 + r, -n));
}
// Monthly average of a weekly/daily series.
function monthly(a) {
  const m = new Map();
  for (const o of a) { const k = o.date.slice(0, 7) + '-01'; const e = m.get(k) || [0, 0]; e[0] += o.value; e[1]++; m.set(k, e); }
  return [...m.entries()].sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([date, [s, n]]) => ({ date, value: s / n }));
}
function quarterly(a) {
  const m = new Map();
  for (const o of a) { const q = Math.floor((+o.date.slice(5, 7) - 1) / 3) * 3 + 1; const k = o.date.slice(0, 4) + '-' + String(q).padStart(2, '0') + '-01'; const e = m.get(k) || [0, 0]; e[0] += o.value; e[1]++; m.set(k, e); }
  return [...m.entries()].sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([date, [s, n]]) => ({ date, value: s / n }));
}
// Carry an annual series forward onto arbitrary dates (latest year carried past its end).
function annualOn(dates, annual) {
  const m = new Map(annual.map(o => [o.date.slice(0, 4), o.value]));
  const lastA = last(annual);
  return dates.map(d => m.get(d.slice(0, 4)) ?? (d.slice(0, 4) > lastA.date.slice(0, 4) ? lastA.value : null));
}

// ---------- main ----------
async function main() {
  setStatus('loading', 'Loading data…');
  const S = await fred([
    'CPIAUCSL', 'CPILFESL', 'CUSR0000SAH1', 'PCEPILFE', 'DFF', 'DFEDTARL', 'DFEDTARU', 'DGS10',
    'MORTGAGE30US', 'MSPUS', 'MEHOINUSA646N', 'EXHOSLUSM495S', 'HSN1F', 'HOUST', 'MSACSR', 'PRRESCONS', 'USREC',
  ], '1954-01-01');
  RECESSIONS = recessionRanges(S.USREC || []);
  const get = id => (S[id] || []).filter(o => Number.isFinite(o.value));

  // Inflation
  const cpi = yoy(get('CPIAUCSL')).filter(o => o.date >= '1960-01-01');
  const core = yoy(get('CPILFESL')).filter(o => o.date >= '1960-01-01');
  const shelter = yoy(get('CUSR0000SAH1'));
  const pce = yoy(get('PCEPILFE'));
  const cpiL = last(cpi), coreL = last(core), pceL = last(pce), shL = last(shelter);
  const cpiAvg = mean(cpi);
  const cpiPrev = at(cpi, cpi[cpi.length - 4]?.date);   // three prints earlier

  // Fed
  const dff = monthly(get('DFF')).filter(o => o.date >= '1960-01-01');
  const ffL = last(get('DFF')), tU = last(get('DFEDTARU')), tL = last(get('DFEDTARL'));
  const ffAvg = mean(dff);
  const real = combine(dff, pce, (a, b) => a - b);
  const realL = last(real);
  const tU1y = at(get('DFEDTARU'), new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10));

  // Mortgages
  const mort = get('MORTGAGE30US');
  const mortL = last(mort), mortAvg = mean(mort);
  const mort1y = at(mort, new Date(new Date(mortL.date).getTime() - 364 * 864e5).toISOString().slice(0, 10));
  const mortPeak = maxIn(mort, '1971-01-01', '2100-01-01');
  const mortLow = minIn(mort, '2019-01-01', '2100-01-01');
  const price = last(get('MSPUS'));
  const loan = price.value * 0.8;
  const payNow = payment(loan, mortL.value), payOld = payment(loan, OUTSTANDING_RATE);

  // Payment-to-income, quarterly from 1984
  const mq = quarterly(mort);
  const pq = get('MSPUS').filter(o => o.date >= '1984-01-01');
  const inc = get('MEHOINUSA646N'); // nominal income: prices and payments are in current dollars, so income must be too
  const incOn = annualOn(pq.map(o => o.date), inc);
  const mqMap = new Map(mq.map(o => [o.date, o.value]));
  const pti = pq.map((o, i) => {
    const r = mqMap.get(o.date), y = incOn[i];
    return r && y ? { date: o.date, value: payment(o.value * 0.8, r) / (y / 12) * 100 } : null;
  }).filter(Boolean);
  const ptiL = last(pti), ptiAvg = mean(pti), ptiPeak = maxIn(pti, '1984-01-01', '2100-01-01');

  // Home sales
  const ehs = get('EXHOSLUSM495S');
  const ehsL = last(ehs);
  const ehs1y = at(ehs, new Date(new Date(ehsL.date).getTime() - 360 * 864e5).toISOString().slice(0, 10));
  const ehsYoY = ehs1y && ehs1y.date < ehsL.date ? (ehsL.value / ehs1y.value - 1) * 100 : null;
  const last12 = ehs.slice(-12);
  const ehs12 = last12.length === 12 ? mean(last12) / 1e6 : null;
  const narYears = Object.keys(NAR_ANNUAL);
  const narAvg = narYears.reduce((s, y) => s + NAR_ANNUAL[y], 0) / narYears.length;
  const nhs = get('HSN1F'), starts = get('HOUST'), supply = get('MSACSR');
  const resc = yoy(get('PRRESCONS'));
  const nhsL = last(nhs), supL = last(supply), rescL = last(resc);
  const pir = combine(pq, pq.map((o, i) => ({ date: o.date, value: incOn[i] })).filter(o => o.value), (p, y) => p / y);

  // ---------- slide 1: chain ----------
  $('c-cpi').textContent = f1(cpiL.value) + '%';
  $('c-ff').textContent = tL && tU ? `${f2(tL.value)}–${f2(tU.value)}%` : f2(ffL.value) + '%';
  // Last change in the target, from the data; no claim about what the Fed will do next.
  const tSer = get('DFEDTARU'); let lastMove = null;
  for (let k = tSer.length - 1; k > 0; k--) if (tSer[k].value !== tSer[k - 1].value) { lastMove = { date: tSer[k].date, d: tSer[k].value - tSer[k - 1].value }; break; }
  const nextFed = FOMC.date >= new Date().toISOString().slice(0, 10) ? '; next decision Dec 9' : '';
  $('c-ff-m').textContent = lastMove ? `${lastMove.d > 0 ? 'Raised' : 'Cut'} ${f2(Math.abs(lastMove.d))} pts in ${monthName(lastMove.date)}${nextFed}` : 'Its target range today';
  $('c-mort').textContent = f2(mortL.value) + '%';
  $('c-mort-m').textContent = `The average existing mortgage: about ${OUTSTANDING_RATE}%`;
  $('c-ehs').textContent = f2(ehsL.value / 1e6) + 'M';
  $('c-ehs-m').textContent = `${monthName(ehsL.date)} pace, vs a ${narAvg.toFixed(1)}M long-run average`;
  document.querySelectorAll('.js-mort').forEach(e => { e.textContent = f2(mortL.value) + '%'; });

  // ---------- slide 2 ----------
  kpis('k2', [
    { k: 'Inflation (CPI)', v: f1(cpiL.value) + '%', m: `${monthName(cpiL.date)}, vs a year earlier. ${cpiPrev ? (cpiL.value > cpiPrev.value ? 'Up' : 'Down') + ' from ' + f1(cpiPrev.value) + '% in ' + monthName(cpiPrev.date) : ''}`, tone: cpiL.value > 3 ? 'warn' : '' },
    { k: 'Core inflation', v: f1(coreL.value) + '%', m: 'Without food and energy' },
    { k: 'Fed target range', v: tL && tU ? `${f2(tL.value)}–${f2(tU.value)}%` : '—', m: `Effective rate ${f2(ffL.value)}%` },
    { k: 'Real policy rate', v: sg(realL.value, 1) + '%', m: 'Fed rate minus core PCE inflation', tone: realL.value > 1 ? 'warn' : '' },
  ]);
  const p80 = maxIn(cpi, '1979-01-01', '1981-12-31'), p22 = maxIn(cpi, '2021-06-01', '2023-06-01');
  ts('ch-cpi', [
    { label: 'Inflation (CPI)', data: cpi, color: C.accent, width: 2 },
  ], {
    suffix: '%', dec: 1, sMin: -2,
    lines: [{ value: 2, label: 'Fed goal 2%', color: C.green, below: true }, { value: cpiAvg, label: `Avg since 1960: ${f1(cpiAvg)}%`, color: C.grey }],
    marks: [
      p80 && { x: p80.date, y: p80.value, text: `${yr(p80.date)}: ${f1(p80.value)}%`, color: C.red, dy: 4 },
      p22 && { x: p22.date, y: p22.value, text: `${yr(p22.date)}: ${f1(p22.value)}%`, color: C.red, side: 'left' },
      { x: cpiL.date, y: cpiL.value, text: `Now ${f1(cpiL.value)}%`, color: C.accent, side: 'left', dy: -9 },
    ].filter(Boolean),
  });
  $('an-cpi').innerHTML = `Today's <b>${f1(cpiL.value)}%</b> is near the ${f1(cpiAvg)}% average since 1960, but about <b>${(cpiL.value / 2).toFixed(1)}&times;</b> the Fed's goal. The 1980 and 2022 spikes both ended with the Fed raising rates hard.`;
  const ff81 = maxIn(dff, '1979-01-01', '1982-12-31');
  ts('ch-ff', [
    { label: 'Fed funds rate', data: dff, color: C.blue, width: 2 },
  ], {
    suffix: '%', dec: 2, yMin: 0,
    lines: [{ value: ffAvg, label: `Avg since 1960: ${f1(ffAvg)}%`, color: C.grey }],
    marks: [
      ff81 && { x: ff81.date, y: ff81.value, text: `${yr(ff81.date)}: ${f1(ff81.value)}%`, color: C.red, dy: 4 },
      { x: ffL.date, y: ffL.value, text: `Now ${f2(ffL.value)}%`, color: C.blue, side: 'left', dy: -9 },
    ].filter(Boolean),
  });
  $('an-ff').innerHTML = `The rate is <b>${f2(ffL.value)}%</b>, below its ${f1(ffAvg)}% long-run average. Subtract inflation and it is about <b>${sg(realL.value, 1)}%</b> in real terms: ${realL.value > 1 ? 'tight enough to slow spending' : realL.value > 0 ? 'only mildly tight' : 'still loose'}. Markets expect a hike on Dec 9.`;
  $('tk2').textContent = `Inflation is ${f1(cpiL.value)}% against a 2% goal.`;

  ts('ch-core', [
    { label: 'Headline CPI', data: cpi.filter(o => o.date >= '2015-01-01'), color: C.accent },
    { label: 'Core CPI', data: core.filter(o => o.date >= '2015-01-01'), color: C.blue },
    { label: 'Shelter', data: shelter.filter(o => o.date >= '2015-01-01'), color: C.purple },
  ], { suffix: '%', dec: 1, unit: 'year', lines: [{ value: 2, label: '2%', color: C.green, below: true }], marks: shL ? [{ x: shL.date, y: shL.value, text: `Shelter ${f1(shL.value)}%`, color: C.purple, side: 'left', dy: 14 }] : [] });
  ts('ch-pce', [{ label: 'Core PCE', data: pce.filter(o => o.date >= '1990-01-01'), color: C.teal, width: 2 }], {
    suffix: '%', dec: 1, sMin: 0, lines: [{ value: 2, label: 'Fed goal 2%', color: C.green, below: true }],
    marks: [{ x: pceL.date, y: pceL.value, text: `Now ${f1(pceL.value)}%`, color: C.teal, side: 'left' }],
  });
  ts('ch-real', [{ label: 'Real policy rate', data: real, color: C.purple, width: 2, fill: { target: { value: 0 }, above: 'rgba(239,79,90,0.16)', below: 'rgba(62,207,142,0.14)' } }], {
    suffix: '%', dec: 1, lines: [{ value: 0, label: 'Neutral-ish: 0 to 1%', color: C.grey }],
    marks: [{ x: realL.date, y: realL.value, text: `Now ${sg(realL.value, 1)}%`, color: C.purple, side: 'left' }],
  });
  const t10 = monthly(get('DGS10'));
  ts('ch-10y', [
    { label: '10-year Treasury', data: t10, color: C.blue, width: 2 },
    { label: 'Inflation (CPI)', data: cpi, color: C.accent, width: 1.2 },
  ], { suffix: '%', dec: 2, marks: [{ x: last(t10).date, y: last(t10).value, text: `10-yr ${f2(last(t10).value)}%`, color: C.blue, side: 'left', dy: -9 }] });

  // ---------- slide 3 ----------
  kpis('k3', [
    { k: '30-year mortgage', v: f2(mortL.value) + '%', m: `Week of ${dayName(mortL.date)}` },
    { k: 'A year ago', v: mort1y ? f2(mort1y.value) + '%' : '—', m: mort1y ? `${sg(mortL.value - mort1y.value, 2)} pts since then` : '', tone: mort1y && mortL.value > mort1y.value ? 'warn' : '' },
    { k: 'What owners already pay', v: `~${OUTSTANDING_RATE}%`, m: 'Average outstanding mortgage (FHFA)' },
    { k: 'Same house, new loan', v: '+' + usd(payNow - payOld) + '/mo', m: `${usd(price.value)} median new home, 20% down: ${usd(payNow)} vs ${usd(payOld)}`, tone: 'warn' },
  ]);
  const gapFrom = mort.filter(o => o.date >= '2022-01-01');
  ts('ch-mort', [
    { label: '30-year mortgage rate', data: mort, color: C.accent, width: 2 },
    { label: 'Gap vs owners\' rate', data: gapFrom.map(o => ({ date: o.date, value: OUTSTANDING_RATE })), color: 'rgba(0,0,0,0)', width: 0, hideLegend: true,
      fill: { target: 0, below: 'rgba(239,79,90,0.22)', above: 'rgba(0,0,0,0)' } },
  ], {
    suffix: '%', dec: 2, yMin: 0,
    lines: [{ value: mortAvg, label: `Avg since 1971: ${f1(mortAvg)}%`, color: C.grey }, { value: OUTSTANDING_RATE, label: `Avg existing loan ~${OUTSTANDING_RATE}%`, color: C.green, below: true }],
    marks: [
      { x: mortPeak.date, y: mortPeak.value, text: `${yr(mortPeak.date)}: ${f1(mortPeak.value)}%`, color: C.red, dy: 4 },
      mortLow && { x: mortLow.date, y: mortLow.value, text: `${yr(mortLow.date)} low: ${f2(mortLow.value)}%`, color: C.green, side: 'left', dy: 14 },
      { x: mortL.date, y: mortL.value, text: `Now ${f2(mortL.value)}%`, color: C.accent, side: 'left', dy: -9 },
    ].filter(Boolean),
  });
  $('an-mort').innerHTML = `Today's <b>${f2(mortL.value)}%</b> is ${mortL.value < mortAvg ? 'below' : 'above'} the ${f1(mortAvg)}% average since 1971. But it is <b>${f1(mortL.value - OUTSTANDING_RATE)} points</b> above what the average owner pays. Moving means giving up a cheap loan.`;
  ts('ch-pti', [{ label: 'Payment as % of income', data: pti, color: C.red, width: 2 }], {
    suffix: '%', dec: 1, yMin: 0, unit: 'year',
    lines: [{ value: ptiAvg, label: `Avg since 1984: ${f1(ptiAvg)}%`, color: C.grey }],
    marks: [
      { x: ptiPeak.date, y: ptiPeak.value, text: `Peak ${f1(ptiPeak.value)}%`, color: C.red, side: 'left', dy: -8 },
      { x: ptiL.date, y: ptiL.value, text: `Now ${f1(ptiL.value)}%`, color: C.red, side: 'left', dy: 14 },
    ],
  });
  // Honest framing: against 40 years the burden is ordinary; the squeeze is the
  // change since the low, which is when most current owners bought or refinanced.
  const ptiLow = pti.filter(o => o.date >= '2012-01-01').reduce((m, o) => (o.value < m.value ? o : m));
  const ptiGap = ptiL.value - ptiAvg;
  const incY = last(inc).date.slice(0, 4);
  $('an-pti').innerHTML = `The payment takes <b>${f1(ptiL.value)}%</b> of the median household's income, ${Math.abs(ptiGap) < 1.5 ? 'about the same as' : ptiGap > 0 ? 'above' : 'below'} the ${f1(ptiAvg)}% average since 1984 and far below the ${f1(ptiPeak.value)}% of ${yr(ptiPeak.date)}. ` +
    `The squeeze is the change: it was <b>${f1(ptiLow.value)}%</b> in ${yr(ptiLow.date)}, when many owners locked in. Taxes and insurance are extra; income is the ${incY} figure.`;
  $('tk3').textContent = `New loans cost ${f1(mortL.value - OUTSTANDING_RATE)} points more than what owners pay.`;

  // Calculator
  const cp = $('cl-price'), cd = $('cl-down'), co = $('cl-old'), cn = $('cl-new');
  cp.value = Math.round(price.value / 1000) * 1000; co.value = OUTSTANDING_RATE; cn.value = mortL.value.toFixed(2);
  const calc = () => {
    const pr = Math.max(0, +cp.value || 0), dn = +cd.value, ro = +co.value, rn = +cn.value;
    $('cl-old-o').textContent = ro.toFixed(2) + '%'; $('cl-new-o').textContent = rn.toFixed(2) + '%';
    const L = pr * (1 - dn), a = payment(L, ro), b = payment(L, rn), d = b - a;
    $('cl-out').innerHTML = `<div><span>Your payment</span><b>${usd(a)}</b><small>at ${ro.toFixed(2)}%</small></div>
      <div><span>Same house, new loan</span><b>${usd(b)}</b><small>at ${rn.toFixed(2)}%</small></div>
      <div class="${d > 0 ? 'bf-bad' : 'bf-good'}"><span>Difference</span><b>${d >= 0 ? '+' : '−'}${usd(Math.abs(d))}/mo</b><small>${d >= 0 ? '+' : '−'}${usd(Math.abs(d) * 12)} a year</small></div>`;
  };
  [cp, cd, co, cn].forEach(e => e.addEventListener('input', calc)); calc();

  const spread = combine(monthly(mort), t10, (a, b) => a - b);
  ts('ch-spread', [
    { label: '30-year mortgage', data: monthly(mort), color: C.accent, width: 2 },
    { label: '10-year Treasury', data: t10.filter(o => o.date >= '1971-04-01'), color: C.blue },
    { label: 'Spread (mortgage − 10-yr)', data: spread, color: C.grey, dash: [3, 3], width: 1.2 },
  ], { suffix: '%', dec: 2 });
  bars('ch-lock', LOCK_IN.map(x => x[0]), LOCK_IN.map(x => x[1]), {
    horizontal: true, values: true, fmt: v => v.toFixed(1) + '%', suffix: '%', xMin: 0, xMax: 36, label: 'Share of loans',
    colors: LOCK_IN.map(x => x[0].startsWith('6') ? C.red : x[0].startsWith('5') ? C.accent : C.green),
  });

  // ---------- slide 4 ----------
  kpis('k4', [
    { k: 'Existing home sales', v: f2(ehsL.value / 1e6) + 'M', m: `${monthName(ehsL.date)}, annual pace. NAR: lowest since 2010`, tone: 'warn' },
    { k: 'vs a year earlier', v: ehsYoY == null ? '—' : sg(ehsYoY, 1) + '%', m: ehs1y ? `${f2(ehs1y.value / 1e6)}M in ${monthName(ehs1y.date)}` : '', tone: ehsYoY < 0 ? 'warn' : '' },
    { k: 'Missing moves', v: f1(narAvg - ehsL.value / 1e6) + 'M', m: `a year, vs the ${narAvg.toFixed(1)}M 2000–2024 average` },
    { k: 'HD US comps, Q3', v: sg(HD_Q3.comp, 1) + '%', m: `Ticket ${sg(HD_Q3.ticket, 1)}%, transactions ${sg(HD_Q3.trans, 1)}%`, tone: 'good' },
  ]);
  const yrs = narYears.map(String);
  const vals = narYears.map(y => NAR_ANNUAL[y]);
  if (ehs12) { yrs.push('Last 12 mo'); vals.push(+ehs12.toFixed(2)); }
  bars('ch-ehs', yrs.map(y => (y.length === 4 ? "'" + y.slice(2) : y)), vals, {
    label: 'Sales (millions)', fmt: v => v.toFixed(2) + 'M', tick: v => v + 'M', yMin: 0, sMax: 7.5,
    colors: vals.map((v, i) => (i === vals.length - 1 && ehs12 ? C.red : v < narAvg ? 'rgba(247,167,0,0.55)' : C.accent)),
    lines: [{ value: narAvg, label: `2000–2024 avg ${narAvg.toFixed(1)}M`, color: C.grey }],
  });
  $('an-ehs').innerHTML = `The last 12 months averaged <b>${ehs12 ? ehs12.toFixed(2) + 'M' : '—'}</b> sales, about <b>${ehs12 ? f1(narAvg - ehs12) : '—'} million fewer</b> moves a year than the long-run norm, and below even 2008&ndash;2011. October's ${f2(ehsL.value / 1e6)}M pace was the lowest since 2010.`;
  bars('ch-hd', ['US comp sales', 'Avg ticket', 'Transactions'], [HD_Q3.comp, HD_Q3.ticket, HD_Q3.trans], {
    label: 'vs year ago', values: true, fmt: v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1) + '%', tick: v => v + '%', yMin: -1.5, yMax: 4,
    colors: [C.accent, C.green, C.red], lines: [{ value: 0, label: '', color: C.grey }],
  });
  $('tk4').textContent = `About ${f1(narAvg - ehsL.value / 1e6)} million fewer moves a year than normal.`;

  bars('ch-ehs-m', ehs.map(o => monthName(o.date).replace(' 20', " '")), ehs.map(o => +(o.value / 1e6).toFixed(2)), {
    label: 'Annual pace', fmt: v => v.toFixed(2) + 'M', tick: v => v.toFixed(1) + 'M', yMin: 0, sMax: 5,
    colors: ehs.map((o, i) => (i === ehs.length - 1 ? C.red : C.accent)),
  });
  ts('ch-nhs', [{ label: 'New home sales (thousands, annual pace)', data: nhs, color: C.teal, width: 1.6 }], {
    dec: 0, suffix: 'k', yMin: 0, lines: [{ value: mean(nhs), label: `Avg since 1963: ${Math.round(mean(nhs))}k`, color: C.grey }],
    marks: [{ x: nhsL.date, y: nhsL.value, text: `Now ${Math.round(nhsL.value)}k`, color: C.teal, side: 'left', dy: -9 }],
  });
  ts('ch-starts', [{ label: 'Housing starts (thousands, annual pace)', data: starts, color: C.blue, width: 1.4 }], {
    dec: 0, suffix: 'k', yMin: 0, lines: [{ value: mean(starts), label: `Avg since 1959: ${Math.round(mean(starts))}k`, color: C.grey }],
    marks: [{ x: last(starts).date, y: last(starts).value, text: `Now ${Math.round(last(starts).value)}k`, color: C.blue, side: 'left', dy: -9 }],
  });
  ts('ch-supply', [{ label: "Months' supply (new homes)", data: supply, color: C.purple, width: 1.6 }], {
    dec: 1, suffix: '', yMin: 0, lines: [{ value: 6, label: '~6 months: balanced', color: C.grey }],
    marks: [{ x: supL.date, y: supL.value, text: `Now ${f1(supL.value)} months`, color: C.purple, side: 'left', dy: -9 }],
  });
  ts('ch-resc', [{ label: 'Residential construction spending, YoY', data: resc, color: C.accent, width: 1.6, fill: { target: { value: 0 }, above: 'rgba(62,207,142,0.14)', below: 'rgba(239,79,90,0.16)' } }], {
    dec: 1, suffix: '%', lines: [{ value: 0, label: '', color: C.grey }],
    marks: [{ x: rescL.date, y: rescL.value, text: `Now ${sg(rescL.value, 1)}%`, color: C.accent, side: 'left', dy: 14 }],
  });
  ts('ch-pir', [{ label: 'Median price ÷ median income', data: pir, color: C.red, width: 2 }], {
    dec: 1, suffix: '×', lines: [{ value: mean(pir), label: `Avg since 1984: ${f1(mean(pir))}×`, color: C.grey }],
    marks: [{ x: last(pir).date, y: last(pir).value, text: `Now ${f1(last(pir).value)}×`, color: C.red, side: 'left', dy: 14 }],
  });

  // ---------- slide 5 ----------
  $('w-cpi').textContent = f1(cpiL.value) + '%';
  $('w-mort').textContent = f2(mortL.value) + '%';
  $('w-ehs').textContent = f2(ehsL.value / 1e6) + 'M';
  calendar();
  poll();

  // as-of line
  const snap = await snapshotTime();
  $('asof').innerHTML = `Inflation through ${monthName(cpiL.date)} &middot; mortgage rate week of ${dayName(mortL.date)} &middot; home sales through ${monthName(ehsL.date)}` +
    (snap ? ` &middot; data snapshot ${dayName(snap.slice(0, 10))}` : '') + ` &middot; <a href="#method">Sources</a>`;
  setStatus('ok', 'Data loaded');
}

async function calendar() {
  const want = /Employment|CPI$|Existing|Housing Starts|Mortgage|Retail|PCE|Personal Income|GDP/i;
  const ul = $('cal'); const today = new Date().toISOString().slice(0, 10);
  let rows = [];
  try {
    const r = await fetch('/api/releases?days=21');
    const j = await r.json();
    rows = (j.releases || []).filter(x => want.test(x.short || x.name) && !/Sticky/.test(x.short)).map(x => ({ date: x.date, label: x.name }));
  } catch (e) { /* fall back to the Fed date alone */ }
  if (FOMC.date >= today) rows.push({ date: FOMC.date, label: FOMC.label, key: true });
  const seen = new Set();
  rows = rows.sort((a, b) => (a.date < b.date ? -1 : 1)).filter(x => { const k = x.date + x.label; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 7);
  ul.innerHTML = rows.length ? rows.map(x => `<li${x.key ? ' class="bf-key"' : ''}><b>${new Date(x.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</b> ${esc(x.label)}</li>`).join('') : '<li>No scheduled releases found.</li>';
}

function poll() {
  const box = $('poll'); const out = $('poll-out'); const back = $('poll-back');
  let v = null; try { v = localStorage.getItem('bf-2026-12-poll'); } catch (e) { /* private mode */ }
  const show = () => {
    box.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    if (v) {
      const t = { higher: 'higher', lower: 'lower', same: 'about the same' }[v];
      out.textContent = `You said: ${t}. We'll come back to it at the end.`;
      back.innerHTML = `You guessed <b>${t}</b>. While inflation runs near 4%, there is little room for mortgage rates to fall far. What would change your mind?`;
    }
  };
  box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; v = b.dataset.v; try { localStorage.setItem('bf-2026-12-poll', v); } catch (er) { /* ignore */ } show(); });
  show();
}

// ---------- presenting ----------
function deck() {
  const slides = [...document.querySelectorAll('.bf-slide')];
  const chips = [...document.querySelectorAll('#bf-chips a')];
  let cur = 0;
  const body = document.body;
  const setCur = i => {
    cur = Math.max(0, Math.min(SLIDES - 1, i));
    chips.forEach((c, k) => c.classList.toggle('on', k === cur));
    $('pg-n').textContent = `${cur + 1} / ${SLIDES}`;
  };
  const go = i => {
    setCur(i);
    slides[cur].scrollIntoView({ behavior: body.classList.contains('bf-present') ? 'auto' : 'smooth', block: 'start' });
    history.replaceState(null, '', '#s' + (cur + 1));
  };
  // Track the slide in view.
  const io = new IntersectionObserver(es => {
    es.forEach(e => { if (e.isIntersecting) setCur(slides.indexOf(e.target)); });
  }, { rootMargin: '-45% 0px -50% 0px' });
  slides.forEach(s => io.observe(s));
  chips.forEach((c, k) => c.addEventListener('click', e => { e.preventDefault(); go(k); }));

  const resize = () => Object.values(charts).forEach(ch => ch.resize());
  const present = on => {
    body.classList.toggle('bf-present', on);
    $('bf-pager').setAttribute('aria-hidden', on ? 'false' : 'true');
    if (on && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    setTimeout(() => { resize(); go(cur); }, 120);
  };
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && body.classList.contains('bf-present')) present(false); });
  const toggle = (btn, cls) => { const on = !body.classList.contains(cls); body.classList.toggle(cls, on); btn.setAttribute('aria-pressed', on); return on; };
  $('bf-present').addEventListener('click', () => present(!body.classList.contains('bf-present')));
  $('bf-notes').addEventListener('click', () => toggle($('bf-notes'), 'bf-show-notes'));
  const deepBtn = $('bf-deep');
  const allDeep = on => { document.querySelectorAll('.bf-deeper').forEach(d => { d.open = on; }); deepBtn.setAttribute('aria-pressed', on); setTimeout(resize, 60); };
  deepBtn.addEventListener('click', () => allDeep(deepBtn.getAttribute('aria-pressed') !== 'true'));
  document.querySelectorAll('.bf-deeper').forEach(d => d.addEventListener('toggle', () => setTimeout(resize, 30)));
  $('pg-prev').addEventListener('click', () => go(cur - 1));
  $('pg-next').addEventListener('click', () => go(cur + 1));
  $('pg-exit').addEventListener('click', () => present(false));

  document.addEventListener('keydown', e => {
    if (e.target.closest('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    const presenting = body.classList.contains('bf-present');
    if (k === 'ArrowRight' || k === 'PageDown' || (presenting && (k === ' ' || k === 'ArrowDown'))) { e.preventDefault(); go(cur + 1); }
    else if (k === 'ArrowLeft' || k === 'PageUp' || (presenting && k === 'ArrowUp')) { e.preventDefault(); go(cur - 1); }
    else if (k === 'Home' && presenting) { e.preventDefault(); go(0); }
    else if (k === 'End' && presenting) { e.preventDefault(); go(SLIDES - 1); }
    else if (k === 'p' || k === 'P') present(!presenting);
    else if (k === 'n' || k === 'N') toggle($('bf-notes'), 'bf-show-notes');
    else if (k === 'd' || k === 'D') allDeep(deepBtn.getAttribute('aria-pressed') !== 'true');
    else if (k === 'q' || k === 'Q') qrOpen(true);
    else if (k === 'Escape') { if (!$('bf-qr').hidden) qrOpen(false); else if (presenting) present(false); }
    else if (/^[1-5]$/.test(k)) go(+k - 1);
  });

  const m = location.hash.match(/^#s([1-5])$/);
  if (m) setTimeout(() => go(+m[1] - 1), 400);
  else setCur(0);
}

// ---------- QR ----------
const PAGE_URL = 'https://www.siberforge.xyz/briefings/2026-12-macro/';
let qrLib = null;
async function qrSvg(cell) {
  try {
    if (!qrLib) { const mod = await import('https://cdn.jsdelivr.net/npm/qrcode-generator@2.0.4/dist/qrcode.mjs'); qrLib = mod.default || mod.qrcode || mod; }
    const q = qrLib(0, 'M'); q.addData(PAGE_URL); q.make();
    return q.createSvgTag({ cellSize: cell, margin: 2, scalable: true });
  } catch (e) { return ''; }
}
async function qrOpen(on) {
  const m = $('bf-qr'); m.hidden = !on;
  if (on && !$('qr-big').innerHTML) { $('qr-big').innerHTML = await qrSvg(8) || '<p>QR code unavailable offline.</p>'; }
  $('qr-url').textContent = PAGE_URL.replace('https://', '');
}
async function qrInit() {
  $('bf-qr-btn').addEventListener('click', () => qrOpen(true));
  $('bf-qr-close').addEventListener('click', () => qrOpen(false));
  $('bf-qr').addEventListener('click', e => { if (e.target.id === 'bf-qr') qrOpen(false); });
  const svg = await qrSvg(4); if (svg) $('qr-inline').innerHTML = svg;
}

function start() {
  deck(); qrInit();
  main().catch(err => { console.error(err); setStatus('error', 'Data failed to load'); $('asof').textContent = 'Some data failed to load: ' + err.message; });
}
// Chart.js loads with defer; module scripts also run after parsing, but wait for it explicitly.
if (window.Chart) start(); else window.addEventListener('load', start);
