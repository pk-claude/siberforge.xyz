// desk.js -- the page kit for dashboard pages (ES module; styles in desk.css).
//
//   page(run)                          status line and error handling
//   lede({ lede, body, asof })         the sentence at the top of the page
//   kpis(host, ids, data)              number strip
//   table(host, spec, data, manifest)  indicator table
//   charts(host, specs, opts)          chart grid with one time-range control
//   score(host, kind, data)            composite score, its inputs, its history
//
// Chart rules, the same everywhere: one y axis, on the right, next to the
// latest value; straight 2px lines; hairline grid; recessions shaded; every
// reference line named; the legend is also the readout and follows the cursor,
// and the cursor line moves on every chart in the group at once. Charts open
// on five years. The 2020-21 readings are left off the scale when they would
// flatten everything else, and the chart says so.
import { el, esc, last, at, addDays, recessionRanges, setStatus, fred } from './sf-kit.js';
import { METRICS, reading, period, F } from './metrics.js';
import { computeComposite, phaseFor, ownHistoryText, SPECS, NOISE_3M, renderMethodology } from './composite-scores.js';
import { seriesToCSV } from './csv-export.js';

const DAY = 864e5, YEAR = 365.25 * DAY;
const ms = iso => Date.parse(iso + 'T00:00:00Z');
const iso = t => new Date(t).toISOString().slice(0, 10);
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const node = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const hostOf = h => (typeof h === 'string' ? el(h) : h);

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export async function page(run) {
  setStatus('stale', 'Loading\u2026');
  try {
    await run();
    const m = window.SF_FRED ? await window.SF_FRED.manifest() : null;
    setStatus('live', m ? window.SF_FRED.stamp(m.generatedAt) : 'Live');
  } catch (e) {
    console.error(e);
    setStatus('error', 'Data did not load');
    const l = el('lede'); if (l) l.textContent = 'The data did not load. Reload the page to try again.';
  }
}

export function lede({ lede: line, body, asof }) {
  if (el('lede') && line) el('lede').innerHTML = line;
  if (el('body')) el('body').innerHTML = body || '';
  if (el('asof') && asof) el('asof').innerHTML = asof;
}

// ---------------------------------------------------------------------------
// Sparkline: five years, or what there is
// ---------------------------------------------------------------------------
export function spark(series, years = 5) {
  if (!series || series.length < 2) return '<svg class="spark" aria-hidden="true"></svg>';
  const from = addDays(last(series).date, -Math.round(years * 365.25));
  let a = series.filter(o => o.date >= from);
  if (a.length > 90) { const k = Math.ceil(a.length / 90); a = a.filter((o, i) => (a.length - 1 - i) % k === 0); }
  const x0 = ms(a[0].date), x1 = ms(last(a).date) || 1, v = a.map(o => o.value), lo = Math.min(...v), hi = Math.max(...v);
  const X = o => (x1 === x0 ? 100 : (ms(o.date) - x0) / (x1 - x0) * 100), Y = o => (hi === lo ? 12 : 22 - (o.value - lo) / (hi - lo) * 20);
  return `<svg class="spark" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><path d="M${a.map(o => X(o).toFixed(1) + ' ' + Y(o).toFixed(1)).join('L')}"/></svg>`;
}

// ---------------------------------------------------------------------------
// Number strip. Items are metric ids or { name, val, meta, series }.
// ---------------------------------------------------------------------------
export function kpis(host, items, data) {
  const h = hostOf(host); if (!h) return;
  const cells = items.map(it => {
    if (typeof it !== 'string') return it;
    const r = reading(it, data); if (!r) return { name: METRICS[it].name, val: '\u2014', meta: 'no data' };
    const f = r.metric.f, was = r.metric.freq === 'D' ? 'week ago' : 'prior';
    return { name: r.metric.name, title: r.metric.unit, val: f(r.last.value), series: r.series,
      meta: `${period(r.metric.freq, r.last.date)}${r.prior ? ` &middot; ${was} <b>${f(r.prior.value)}</b>` : ''}${r.yearAgo ? ` &middot; year ago <b>${f(r.yearAgo.value)}</b>` : ''}` };
  });
  h.className = 'dk-panel dk-kpis';
  h.style.setProperty('--n', cells.length);
  h.innerHTML = cells.map(c => `<div class="dk-kpi"${c.title ? ` title="${esc(c.title)}"` : ''}>
    <div class="dk-kpi-name">${c.name}</div>
    <div class="dk-kpi-row"><div class="dk-kpi-val">${c.val}</div>${c.series ? spark(c.series) : ''}</div>
    <div class="dk-kpi-meta">${c.meta || ''}</div></div>`).join('');
}

// ---------------------------------------------------------------------------
// Indicator table: { title, href, link, ids }
// ---------------------------------------------------------------------------
const isNew = (mt, man) => { const e = man && man.series && man.series[mt.ids[0]]; return !!(e && mt.freq !== 'D' && e.changedAt && Date.now() - Date.parse(e.changedAt) < 3 * DAY); };

export function table(host, spec, data, man) {
  const h = hostOf(host); if (!h) return;
  const rows = spec.ids.map(id => {
    const r = reading(id, data), mt = METRICS[id]; if (!r) return '';
    const f = mt.f;
    return `<tr title="${esc(mt.unit)}"><th scope="row"><a href="${mt.page}">${mt.name}</a>${isNew(mt, man) ? '<span class="dk-new">New</span>' : ''}<span class="dk-sub">${mt.short} &middot; ${period(mt.freq, r.last.date)}</span></th>
      <td class="dk-now">${f(r.last.value)}</td><td class="dk-old">${r.prior ? f(r.prior.value) : ''}</td><td class="dk-old dk-hide-s">${r.yearAgo ? f(r.yearAgo.value) : ''}</td><td>${spark(r.series)}</td></tr>`;
  }).join('');
  h.className = 'dk-panel';
  h.innerHTML = `<div class="dk-panel-head"><h3>${spec.title}</h3>${spec.href ? `<a href="${spec.href}">${spec.link || 'Detail'}</a>` : ''}</div>
    <table class="dk-table"><thead><tr><th scope="col"><span class="sr-only">Indicator</span></th><th scope="col">Latest</th><th scope="col">Prior</th><th scope="col" class="dk-hide-s">Year ago</th><th scope="col">5 years</th></tr></thead><tbody>${rows}</tbody></table>`;
}

// ---------------------------------------------------------------------------
// Charts
// ---------------------------------------------------------------------------
const RANGES = { '1Y': 1, '3Y': 3, '5Y': 5, '10Y': 10, '20Y': 20, Max: null };
const PAN = [ms('2020-03-01'), ms('2021-12-31')];
const LEFT = 4, MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
let recessions = null;
async function loadRecessions() {
  if (!recessions) recessions = fred(['USREC'], '1945-01-01').then(d => recessionRanges(d.USREC).map(r => [ms(r.start), ms(r.end)])).catch(() => []);
  return recessions;
}

const niceStep = raw => { const p = 10 ** Math.floor(Math.log10(raw)), n = raw / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; };
const stepDec = s => { for (let d = 0; d < 4; d++) if (Math.abs(s * 10 ** d - Math.round(s * 10 ** d)) < 1e-6) return d; return 4; };
const M = '\u2212';
const tickText = (v, d, spec) => { const s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); return (v < 0 && Number(s.replace(/,/g, '')) !== 0 ? M : '') + (spec.pre || '') + s + (spec.suf || ''); };
const defFmt = spec => v => tickText(v, spec.dec ?? 1, spec);

// Index of the last point at or before t.
function idxAt(p, t) { let lo = 0, hi = p.length - 1, a = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (p[m].x <= t) { a = m; lo = m + 1; } else hi = m - 1; } return a; }

function freqOf(p) { const n = Math.min(12, p.length - 1), g = n > 0 ? (p[p.length - 1].x - p[p.length - 1 - n].x) / n / DAY : 30; return g > 300 ? 'A' : g > 80 ? 'Q' : g > 20 ? 'M' : g > 5 ? 'W' : 'D'; }
const GAP = { A: 366, Q: 92, M: 31, W: 7, D: 5 };
function dateText(fr, t) {
  const d = new Date(t), m = MONTHS[d.getUTCMonth()], y = d.getUTCFullYear();
  return fr === 'A' ? String(y) : fr === 'Q' ? `Q${Math.floor(d.getUTCMonth() / 3) + 1} ${y}` : fr === 'M' ? `${m} ${y}` : `${m} ${d.getUTCDate()}, ${y}`;
}

// x-axis ticks chosen by hand, so labels are round dates and never rotate.
function dateTicks(lo, hi, px) {
  const yrs = (hi - lo) / YEAR, out = [], room = Math.max(3, Math.floor(px / 62));
  const push = (y, m) => { const t = Date.UTC(y, m, 1); if (t >= lo && t <= hi) out.push(t); };
  const y0 = new Date(lo).getUTCFullYear(), y1 = new Date(hi).getUTCFullYear();
  if (yrs <= 3.6) {
    const step = [1, 2, 3, 6].find(s => yrs * 12 / s <= room) || 6;
    for (let y = y0; y <= y1; y++) for (let m = 0; m < 12; m += step) push(y, m);
    return { ticks: out, label: t => { const d = new Date(t), m = d.getUTCMonth(); return m === 0 ? String(d.getUTCFullYear()) : MONTHS[m]; } };
  }
  const step = [1, 2, 5, 10, 20].find(s => yrs / s <= room) || 20;
  for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step) push(y, 0);
  return { ticks: out, label: t => String(new Date(t).getUTCFullYear()) };
}

function prepare(spec) {
  if (spec.ready) return spec;
  spec.series = spec.series.filter(Boolean).map((s, i) => ({
    ...s, c: s.c || i + 1,
    pts: spec.cats ? (s.data || []).map((v, k) => ({ x: k, y: v })).filter(p => Number.isFinite(p.y))
      : (s.data || []).filter(o => Number.isFinite(o.value)).map(o => ({ x: ms(o.date), y: o.value })),
  })).filter(s => s.pts.length);
  spec.series.forEach(s => { s.fr = spec.cats ? null : freqOf(s.pts); });
  // The series the cursor snaps to and the date label follows: the first one.
  spec.lead = spec.series[0];
  spec.ready = true;
  return spec;
}

function windowOf(spec, years) {
  if (spec.cats) return [-0.25, spec.cats.length - 0.75];
  const firsts = spec.series.map(s => s.pts[0].x), lasts = spec.series.map(s => s.pts[s.pts.length - 1].x);
  const hi = Math.max(...lasts), min = Math.min(...firsts);
  const lo = years == null ? min : Math.max(min, hi - years * YEAR);
  const pad = spec.series.some(s => s.type === 'bar') ? GAP[spec.series.find(s => s.type === 'bar').fr] * DAY * 0.6 : 0;
  return [lo - pad, hi + pad];
}

// Vertical scale from what is visible. Returns the scale and any 2020-21
// extremes that were left off it.
function scaleOf(spec, [x0, x1]) {
  let lo = Infinity, hi = -Infinity, plo = Infinity, phi = -Infinity;
  spec.series.forEach(s => s.pts.forEach(p => {
    if (p.x < x0 || p.x > x1) return;
    if (!spec.cats && p.x >= PAN[0] && p.x <= PAN[1]) { plo = Math.min(plo, p.y); phi = Math.max(phi, p.y); } else { lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); }
  }));
  const bars = spec.series.some(s => s.type === 'bar');
  if (bars || spec.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  (spec.refs || []).forEach(r => { if (!r.soft) { lo = Math.min(lo, r.v); hi = Math.max(hi, r.v); } });
  let off = null;
  if (plo < lo || phi > hi) {
    const span = hi - lo, all = Math.max(hi, phi) - Math.min(lo, plo);
    if (!(span > 0) || all <= span * 1.6 || spec.trim === false) { lo = Math.min(lo, plo); hi = Math.max(hi, phi); }
    else {
      // Keep the side that fits; report the side that does not.
      if (plo < lo && lo - plo <= span * 0.3) lo = plo;
      if (phi > hi && phi - hi <= span * 0.3) hi = phi;
      off = { lo: plo < lo ? plo : null, hi: phi > hi ? phi : null };
    }
  }
  if (!(hi > lo)) { const d = Math.abs(hi) * 0.05 || 1; lo -= d; hi += d; }
  if (spec.min !== undefined) lo = spec.min;
  if (spec.max !== undefined) hi = spec.max;
  const step = niceStep((hi - lo) / 4.2);
  const min = spec.min !== undefined ? spec.min : Math.floor((lo - (lo === 0 ? 0 : (hi - lo) * 0.04)) / step) * step;
  const max = spec.max !== undefined ? spec.max : Math.ceil((hi + (hi === 0 ? 0 : (hi - lo) * 0.04)) / step) * step;
  return { min, max, step, dec: stepDec(step), off };
}

const fmtOf = (spec, s) => s.f || spec.f || defFmt(spec);

// Canvas layers Chart.js does not draw: recession bands, named reference
// lines, and the latest value of each line on the right-hand axis.
const layers = {
  id: 'desk',
  beforeDatasetsDraw(chart) {
    const { ctx, chartArea: a, scales: { x, y } } = chart, { card } = chart.$desk, t = card.tk;
    ctx.save();
    if (!card.spec.cats && card.spec.bands !== false) {
      ctx.fillStyle = t.band;
      card.rec.forEach(([s, e]) => { const l = Math.max(a.left, x.getPixelForValue(s)), r = Math.min(a.right, x.getPixelForValue(e)); if (r > l) ctx.fillRect(l, a.top, r - l, a.bottom - a.top); });
    }
    if (y.min < 0 && y.max > 0) { const py = Math.round(y.getPixelForValue(0)) + 0.5; ctx.strokeStyle = t.axis; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.left, py); ctx.lineTo(a.right, py); ctx.stroke(); }
    ctx.restore();
  },
  afterDatasetsDraw(chart) {
    const { ctx, chartArea: a, scales: { x, y } } = chart, { card } = chart.$desk, t = card.tk, spec = card.spec;
    ctx.save();
    ctx.font = `500 11.5px ${t.font}`; ctx.textBaseline = 'alphabetic';
    (spec.refs || []).forEach(r => {
      const py = Math.round(y.getPixelForValue(r.v)) + 0.5; if (py < a.top - 1 || py > a.bottom + 1) return;
      ctx.strokeStyle = t.muted; ctx.lineWidth = 1; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(a.left, py); ctx.lineTo(a.right, py); ctx.stroke(); ctx.setLineDash([]);
      if (!r.label) return;
      const below = r.below || py - 16 < a.top, ty = below ? py + 13 : py - 5, w = ctx.measureText(r.label).width, tx = r.right ? a.right - w - 4 : a.left + 4;
      ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = t.panel; ctx.strokeText(r.label, tx, ty); ctx.fillStyle = t.muted; ctx.fillText(r.label, tx, ty);
    });
    // Latest-value tags, pushed apart so none overlap.
    const tags = spec.cats ? [] : spec.series.filter(s => s.type !== 'bar' && s.tag !== false).map(s => { const p = s.pts[s.pts.length - 1]; return { s, p, px: x.getPixelForValue(p.x), py: y.getPixelForValue(p.y) }; })
      .filter(g => g.p.x >= x.max - (x.max - x.min) * 0.12 && g.py >= a.top - 2 && g.py <= a.bottom + 2).sort((p, q) => p.py - q.py);
    const H = 17; tags.forEach(g => { g.ty = g.py; });
    for (let k = 0; k < 6; k++) for (let i = 1; i < tags.length; i++) { const d = H - (tags[i].ty - tags[i - 1].ty); if (d > 0) { tags[i].ty += d / 2; tags[i - 1].ty -= d / 2; } }
    ctx.font = `600 11.5px ${t.font}`; ctx.textBaseline = 'middle';
    tags.forEach(g => {
      const col = t.color(g.s.c), txt = fmtOf(spec, g.s)(g.p.y), w = ctx.measureText(txt).width + 9;
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(g.px, g.py, 3, 0, 7); ctx.fill();
      ctx.fillStyle = t.panel; ctx.strokeStyle = col; ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.roundRect(a.right + 5, g.ty - H / 2 + 0.5, w, H - 1, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = t.text; ctx.fillText(txt, a.right + 9.5, g.ty + 0.5);
    });
    ctx.restore();
  },
};

function tokens() {
  const root = getComputedStyle(document.documentElement), g = n => root.getPropertyValue(n).trim();
  const c = { 1: g('--c1'), 2: g('--c2'), 3: g('--c3'), 4: g('--c4'), 5: g('--c5'), ref: g('--c-ref') };
  return { muted: g('--muted'), text: g('--text'), panel: g('--panel'), grid: g('--grid'), axis: g('--axis'), band: g('--band'), font: g('--font-sans') || 'sans-serif', color: k => c[k] || c[1] };
}

function paint(card) {
  const { spec } = card, plot = card.root.querySelector('.dk-plot');
  if (!spec.series.length) { plot.innerHTML = `<div class="dk-empty">${spec.empty || 'This series is not available right now.'}</div>`; return; }
  const win = windowOf(spec, card.years), sc = scaleOf(spec, win), t = card.tk = tokens();
  const cv = document.createElement('canvas').getContext('2d'); cv.font = `600 11.5px ${t.font}`;
  const wTag = Math.max(0, ...spec.series.filter(s => s.type !== 'bar').map(s => cv.measureText(fmtOf(spec, s)(s.pts[s.pts.length - 1].y)).width + 18));
  const xt = spec.cats ? { ticks: spec.cats.map((c, i) => i), label: i => spec.cats[i] } : dateTicks(win[0], win[1], plot.clientWidth - 50);
  const datasets = spec.series.map((s, i) => {
    const col = t.color(s.c), bar = s.type === 'bar';
    const lo = Math.max(0, idxAt(s.pts, win[0]) - (bar ? -1 : 0)), pts = spec.cats ? s.pts : s.pts.slice(lo);
    return bar ? { type: 'bar', data: pts, backgroundColor: s.signed ? pts.map(p => (p.y < 0 ? t.color(2) : col)) : col, borderWidth: 0, barPercentage: 0.82, categoryPercentage: 0.95, maxBarThickness: 26, order: 10 + i }
      : { type: 'line', data: pts, borderColor: col, borderWidth: s.width || 2, borderDash: s.dash ? [5, 4] : [], borderJoinStyle: 'round', stepped: s.step ? 'before' : false, tension: 0, spanGaps: true, pointRadius: spec.cats ? 2.5 : 0, pointBackgroundColor: col, pointHoverRadius: spec.cats ? 2.5 : 0, order: i };
  });
  if (card.chart) { card.chart.destroy(); card.chart = null; }
  let canvas = plot.querySelector('canvas'); if (!canvas) { canvas = document.createElement('canvas'); plot.prepend(canvas); }
  canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', card.summary());
  const config = {
    type: 'line', data: { datasets }, plugins: [layers],
    options: {
      responsive: true, maintainAspectRatio: false, animation: false, parsing: false, normalized: true, events: [],
      layout: { padding: { top: 6, left: LEFT, right: 0, bottom: 0 } },
      plugins: { legend: { display: false }, tooltip: { enabled: false }, decimation: { enabled: !spec.cats && !datasets.some(d => d.type === 'bar'), algorithm: 'min-max' } },
      scales: {
        x: { type: 'linear', min: win[0], max: win[1], grid: { display: false }, border: { display: false },
          afterBuildTicks: ax => { ax.ticks = xt.ticks.map(value => ({ value })); },
          ticks: { autoSkip: !!spec.cats, maxRotation: 0, minRotation: 0, color: t.muted, padding: 2, font: { family: t.font, size: 11.5 }, callback: xt.label } },
        y: { position: 'right', min: sc.min, max: sc.max, border: { display: false }, grid: { color: t.grid, drawTicks: false, lineWidth: 1 },
          afterFit: ax => { ax.width = Math.max(ax.width, wTag); },
          ticks: { stepSize: sc.step, color: t.muted, padding: 8, font: { family: t.font, size: 11.5 }, callback: v => tickText(v, sc.dec, spec) } },
      },
    },
  };
  const C = window.Chart;
  // $desk must exist before the first draw, which happens in the constructor.
  config.plugins = [{ id: 'deskInit', beforeInit: c => { c.$desk = { card }; } }, layers];
  card.chart = new C(canvas, config);
  const off = card.root.querySelector('.dk-off');
  off.hidden = !sc.off;
  if (sc.off) { const f = fmtOf(spec, spec.lead), e = [sc.off.lo, sc.off.hi].filter(v => v != null).map(f); off.textContent = `2020\u201321 runs off the scale (${e.join(' and ')}). `; }
  readout(card, null);
}

// Legend values: at date t, or the latest of each series when t is null.
function readout(card, t) {
  const { spec, root } = card; if (!spec.series.length) return;
  const bs = root.querySelectorAll('.dk-legend b'), focus = spec.focus ?? (spec.cats ? spec.cats.length - 1 : null);
  spec.series.forEach((s, i) => {
    const p = spec.cats ? s.pts.find(q => q.x === (t == null ? focus : Math.round(t)))
      : t == null ? s.pts[s.pts.length - 1] : (() => { const k = idxAt(s.pts, t); return k >= 0 && t - s.pts[k].x <= GAP[s.fr] * DAY * 1.6 ? s.pts[k] : null; })();
    s.hit = p || null;
    if (bs[i]) bs[i].textContent = p ? fmtOf(spec, s)(p.y) : '\u2014';
  });
  const tm = root.querySelector('.dk-legend time');
  if (tm) tm.textContent = spec.cats ? spec.cats[t == null ? focus : Math.round(t)] || '' : spec.lead.hit ? dateText(spec.lead.fr, spec.lead.hit.x) : dateText(spec.lead.fr, t);
}

function cursor(card, t) {
  if (!card.chart) return;
  readout(card, t);
  const { root, spec, chart } = card, line = root.querySelector('.dk-cross'), dots = root.querySelectorAll('.dk-dot'), a = chart.chartArea, { x, y } = chart.scales;
  const show = t != null && t >= x.min && t <= x.max;
  line.style.display = show ? 'block' : 'none';
  if (show) { line.style.height = a.bottom - a.top + 'px'; line.style.transform = `translate(${Math.round(x.getPixelForValue(t))}px, ${a.top}px)`; }
  spec.series.forEach((s, i) => {
    const d = dots[i]; if (!d) return;
    const on = show && s.hit && s.type !== 'bar' && s.hit.y >= y.min && s.hit.y <= y.max && s.hit.x >= x.min;
    d.style.display = on ? 'block' : 'none';
    if (on) d.style.transform = `translate(${x.getPixelForValue(s.hit.x)}px, ${y.getPixelForValue(s.hit.y)}px)`;
  });
}

let uid = 0;
function makeCard(spec, group, { big = false } = {}) {
  prepare(spec);
  const id = 'ch' + ++uid;
  const root = node(`<figure class="${big ? '' : 'dk-panel '}dk-chart" ${spec.span ? `data-span="${spec.span}"` : ''} aria-labelledby="${id}">
    <div class="dk-chart-head"><div><h3 id="${id}">${spec.title}</h3><p class="dk-unit">${spec.unit || ''}</p></div>
      ${big ? '' : `<div class="dk-tools"><button type="button" data-act="csv" title="Download this chart\u2019s data">CSV</button><button type="button" data-act="big" title="Larger chart with a table">Expand</button></div>`}</div>
    <div class="dk-legend">${spec.series.map(s => `<span><i class="${s.type === 'bar' ? 'bar' : s.dash ? 'dash' : ''}" style="--k:var(--c${s.c === 'ref' ? '-ref' : s.c})"></i>${s.name}<b></b></span>`).join('')}<time></time></div>
    <div class="dk-plot" tabindex="0" role="group" aria-label="${esc(spec.title.replace(/<[^>]+>/g, ''))}: left and right arrow keys move the cursor"><div class="dk-cross"></div>${spec.series.map(s => `<div class="dk-dot" style="background:var(--c${s.c === 'ref' ? '-ref' : s.c})"></div>`).join('')}</div>
    ${spec.note && !big ? `<p class="dk-note">${spec.note}</p>` : ''}
    <p class="dk-src"><span class="dk-off" hidden></span>${spec.src ? 'Source: ' + spec.src : ''}</p></figure>`);
  const card = { spec, root, group, years: group.years, rec: group.rec, chart: null, t: null,
    summary: () => `${spec.title.replace(/<[^>]+>/g, '')}. ${spec.series.map(s => `${s.name}: ${fmtOf(spec, s)(s.pts[s.pts.length - 1].y)}`).join('; ')}.` };
  const plot = root.querySelector('.dk-plot');
  const snap = t => { if (spec.cats) return Math.max(0, Math.min(spec.cats.length - 1, Math.round(t))); const p = spec.lead.pts, k = Math.max(0, idxAt(p, t)), n = p[k + 1]; return n && n.x - t < t - p[k].x ? n.x : p[k].x; };
  plot.addEventListener('pointermove', e => {
    if (!card.chart) return;
    const r = plot.getBoundingClientRect(), a = card.chart.chartArea, px = Math.max(a.left, Math.min(a.right, e.clientX - r.left));
    group.move(card, snap(card.chart.scales.x.getValueForPixel(px)));
  });
  plot.addEventListener('pointerleave', () => group.move(card, null));
  plot.addEventListener('blur', () => group.move(card, null));
  plot.addEventListener('keydown', e => {
    const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (!d || !card.chart) return;
    e.preventDefault();
    const p = spec.lead.pts, k = card.t == null ? p.length - 1 : Math.max(0, idxAt(p, card.t)) + d;
    group.move(card, p[Math.max(0, Math.min(p.length - 1, k))].x);
  });
  root.addEventListener('click', e => {
    const act = e.target.closest('[data-act]'); if (!act) return;
    if (act.dataset.act === 'csv') saveCsv(spec); else enlarge(card);
  });
  return card;
}

function saveCsv(spec) {
  const name = spec.title.replace(/<[^>]+>/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.csv';
  seriesToCSV(name, spec.series.map(s => ({ label: s.name.replace(/<[^>]+>/g, ''), observations: s.pts.map(p => ({ date: spec.cats ? spec.cats[p.x] : iso(p.x), value: p.y })) })));
}

const rangeHtml = (cur, list = Object.keys(RANGES)) => `<div class="dk-range" role="group" aria-label="Time range">${list.map(r => `<button type="button" data-r="${r}" aria-pressed="${r === cur}">${r}</button>`).join('')}</div>`;
function wireRange(root, fn) {
  root.addEventListener('click', e => { const b = e.target.closest('.dk-range button'); if (!b) return; b.parentElement.querySelectorAll('button').forEach(o => o.setAttribute('aria-pressed', String(o === b))); fn(RANGES[b.dataset.r]); });
}

// A larger copy of one chart, its own range control and the latest readings.
function enlarge(card) {
  const { spec } = card, cur = Object.keys(RANGES).find(k => RANGES[k] === card.years) || '5Y';
  const group = { years: card.years, rec: card.rec, move: (c, t) => { c.t = t; cursor(c, t); } };
  const dlg = node(`<dialog class="dk-dialog" aria-label="${esc(spec.title.replace(/<[^>]+>/g, ''))}"><div class="dk-dialog-in">
    <div class="dk-dialog-bar">${spec.cats ? '<span></span>' : rangeHtml(cur)}<span><button type="button" class="sf-btn" data-csv>Download CSV</button> <button type="button" class="sf-btn" data-close>Close</button></span></div>
    <div class="dk-dialog-chart"></div><div class="dk-dialog-table" tabindex="0"></div></div></dialog>`);
  const copy = makeCard(spec, group, { big: true });
  dlg.querySelector('.dk-dialog-chart').append(copy.root);
  const rows = [...spec.lead.pts].slice(-60).reverse();
  dlg.querySelector('.dk-dialog-table').innerHTML = `<table><thead><tr><th scope="col">${spec.cats ? '' : 'Date'}</th>${spec.series.map(s => `<th scope="col">${s.name}</th>`).join('')}</tr></thead><tbody>${(spec.cats ? spec.lead.pts : rows).map(p => `<tr><th scope="row">${spec.cats ? spec.cats[p.x] : dateText(spec.lead.fr, p.x)}</th>${spec.series.map(s => { const q = spec.cats ? s.pts.find(z => z.x === p.x) : (() => { const k = idxAt(s.pts, p.x); return k >= 0 && p.x - s.pts[k].x <= GAP[s.fr] * DAY * 1.6 ? s.pts[k] : null; })(); return `<td>${q ? fmtOf(spec, s)(q.y) : ''}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`;
  document.body.append(dlg);
  wireRange(dlg, y => { group.years = copy.years = y; paint(copy); });
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); else if (e.target.closest('[data-csv]')) saveCsv(spec); });
  dlg.addEventListener('close', () => { if (copy.chart) copy.chart.destroy(); live.delete(copy); dlg.remove(); });
  dlg.showModal(); live.add(copy); paint(copy);
}

const live = new Set();
document.addEventListener('siberforge:themechange', () => live.forEach(c => paint(c)));

// Chart grid. opts: { title, note, range: '5Y', cols: 3 }. Returns { set(specs) }.
export async function charts(host, specs, opts = {}) {
  const h = hostOf(host); if (!h) return;
  const start = opts.range || '5Y', group = { years: RANGES[start], rec: await loadRecessions(), cards: [] };
  let frame = 0;
  group.move = (src, t) => {
    src.t = t;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => group.cards.forEach(c => { if (c === src) cursor(c, t); else if (!c.spec.cats && !src.spec.cats) cursor(c, t); }));
  };
  const timed = specs.some(s => s && !s.cats);
  h.innerHTML = `<div class="dk-bar"><h2>${opts.title || 'Charts'}</h2><div class="dk-bar-side">${opts.note ? `<span class="dk-bar-note">${opts.note}</span>` : ''}${timed ? `<span class="dk-bar-note dk-key-rec">US recessions</span>${rangeHtml(start)}` : ''}</div></div><div class="dk-grid${opts.cols === 2 ? ' dk-grid--2' : ''}"></div>`;
  const grid = h.querySelector('.dk-grid');
  specs.filter(Boolean).forEach(s => { const c = makeCard(s, group); group.cards.push(c); live.add(c); grid.append(c.root); });
  group.cards.forEach(paint);
  wireRange(h, y => { group.years = y; group.cards.forEach(c => { if (c.spec.cats) return; c.years = y; paint(c); }); });
  return group;
}

// ---------------------------------------------------------------------------
// Horizontal bars around zero: [{ name, value, title, ref }]
// ---------------------------------------------------------------------------
export function bars(rows, f = F.spct(1)) {
  const v = rows.map(r => r.value).filter(Number.isFinite), lo = Math.min(0, ...v), hi = Math.max(0, ...v), span = hi - lo || 1, zero = -lo / span * 100;
  return `<div class="dk-bars" style="--zero:${zero.toFixed(2)}%">${rows.map(r => {
    const w = Math.abs(r.value || 0) / span * 100, left = r.value < 0 ? zero - w : zero;
    return `<div class="dk-bars-row${r.ref ? ' is-ref' : ''}"${r.title ? ` title="${esc(r.title)}"` : ''}><span>${r.name}</span><span class="dk-bars-track"><i class="${r.value < 0 ? 'neg' : ''}" style="left:${left.toFixed(2)}%;width:${w.toFixed(2)}%"></i></span><span>${f(r.value)}</span></div>`;
  }).join('')}</div>`;
}

// ---------------------------------------------------------------------------
// Composite score: the number, what it is made of, where it has been
// ---------------------------------------------------------------------------
const SCORE = {
  cycle: ['Cycle risk score', 'Higher means more recession risk.'], labor: ['Labor score', 'Higher means a weaker labor market.'],
  inflation: ['Inflation score', 'Higher means inflation that is harder to shift.'], credit: ['Credit score', 'Higher means tighter money and more credit stress.'],
  housing: ['Housing score', 'Higher means closer to a housing contraction.'], consumer: ['Consumer score', 'Higher means more household stress.'],
};
export async function scoreHistory() {
  try { return await (await fetch('/data/macro/state-history.json')).json(); } catch (e) { return null; }
}
export const scoreSeries = (hist, kind) => { const k = hist ? hist.kinds.indexOf(kind) : -1; return k < 0 ? [] : hist.rows.filter(r => r.s[k] != null && r.c[k] >= 60).map(r => ({ date: r.d, value: r.s[k] })).concat(hist.today && hist.today.s[k] != null ? [{ date: hist.today.d, value: hist.today.s[k] }] : []); };

export async function score(host, kind, data, title = 'Score') {
  const h = hostOf(host); if (!h) return;
  const r = computeComposite(kind, data); if (!r) { h.hidden = true; return; }
  const ph = phaseFor(kind, r.score), n = Math.round(r.score), prev = computeComposite(kind, data, addDays(iso(Date.now()), -91));
  const d = prev ? n - Math.round(prev.score) : null, [name, means] = SCORE[kind];
  const lo = [...r.signals].sort((a, b) => a.score - b.score), split = last(lo).score - lo[0].score >= 70;
  h.innerHTML = `<div class="dk-bar"><h2>${title}</h2><span class="dk-bar-note">Each input is ranked against its own last 20 years; the score is their weighted average.</span></div>
    <div class="dk-score"><div class="dk-panel dk-score-main"><div class="dk-kpi-name">${name}</div><div class="dk-score-num">${n}<small> / 100</small></div><div class="dk-score-word">${ph.label}</div>
      <p class="dk-score-text">${means} Today it is ${ownHistoryText(kind, r.score)}${d == null ? '' : Math.abs(d) < NOISE_3M[kind] ? `, little changed from ${Math.round(prev.score)} three months ago` : `, ${d > 0 ? 'up' : 'down'} ${Math.abs(d)} points in three months`}.${split ? ` The inputs disagree: ${lo[0].name} is near the low end and ${last(lo).name} near the high end, so read them one by one.` : ''}</p><div class="dk-score-how"></div></div>
      <div class="dk-panel"><div class="dk-panel-head"><h3>What is in it</h3><span class="dk-hint">right = more risk</span></div><table class="dk-inputs"><thead><tr><th scope="col">Input</th><th scope="col" style="text-align:right">Reading</th><th scope="col">Rank in 20 years</th></tr></thead><tbody>
        ${[...r.signals].sort((a, b) => b.score - a.score).map(s => `<tr title="${Math.round(s.score)} of 100"><th scope="row">${s.name}</th><td>${String(s.raw).replace(/^-/, M)}</td><td><span class="dk-gauge"><u style="left:50%"></u><i style="left:${s.score.toFixed(0)}%"></i></span></td></tr>`).join('')}</tbody></table></div>
      <div class="dk-score-hist"></div></div>`;
  renderMethodology(h.querySelector('.dk-score-how'), kind);
  const hist = scoreSeries(await scoreHistory(), kind);
  const slot = h.querySelector('.dk-score-hist'); slot.style.display = 'grid';
  const card = makeCard({ title: 'The score over time', unit: '0 to 100, month-end, using only data published by then', series: [{ name, data: hist }], f: F.num(0), dec: 0, min: 0, max: 100, src: 'Siberforge, from FRED data' },
    { years: 10, rec: await loadRecessions(), move: (c, t) => { c.t = t; cursor(c, t); } });
  slot.append(card.root); live.add(card); paint(card);
}
export { SPECS };
