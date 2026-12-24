// chart-theme.js -- one look for every Chart.js chart on the site.
//
// Three jobs:
//   1. Defaults: site font, hairline horizontal grid, no vertical grid, no
//      axis frame, no rotated labels, 2px straight lines, no animation, a
//      legend of short line keys, and a crosshair that reads every series at
//      one date.
//   2. Color. Older pages write dark-theme hex into their chart config. Before
//      each update this swaps known literals for the current theme's tokens:
//      axis and grid greys for ink tokens, and the old series colors for the
//      validated series palette (tokens.css --c1..--c5), hue for hue, so text
//      that says "the red line" stays true.
//   3. Theme switches: every live chart repaints when light/dark flips.
//
// New charts (lib/desk.js) read the tokens directly and need none of (2).
(function () {
  'use strict';
  if (typeof window === 'undefined' || !window.Chart) return;
  const Chart = window.Chart;

  // Old literal -> token. Keys are lower-case #rrggbb.
  const MAP = {
    // ink, surfaces, lines
    '#8a94a3': '--muted', '#94a3b8': '--muted', '#b8c1cc': '--c-ref', '#95a5a6': '--c-ref',
    '#e5e9ee': '--text', '#13171c': '--panel', '#232b35': '--line',
    '#1a2028': '--panel-2', '#0b0d10': '--bg',
    // series: hue for hue into the validated palette
    '#5a9cff': '--c1', '#3b82f6': '--c1', '#60a5fa': '--c1', '#3eb8e0': '--c1', '#2563eb': '--c1', '#5aa6ff': '--c1', '#3498db': '--c1',
    '#ef4f5a': '--c2', '#ef4444': '--c2', '#ff7eb6': '--c2', '#e63946': '--c2', '#dc2626': '--c2', '#ef6b6b': '--c2', '#ff6b6b': '--c2', '#e74c3c': '--c2',
    '#3ecf8e': '--c3', '#10b981': '--c3', '#2ec4c4': '--c3', '#22c55e': '--c3', '#16a34a': '--c3', '#3fd17a': '--c3', '#2ecc71': '--c3', '#27ae60': '--c3', '#4caf50': '--c3',
    '#f7a700': '--c4', '#f59e0b': '--c4', '#e09a3e': '--c4', '#d97706': '--c4', '#f39c12': '--c4', '#ffa500': '--c4',
    '#b07cff': '--c5', '#a855f7': '--c5', '#8b5cf6': '--c5', '#7c3aed': '--c5',
  };
  const GRID = /^rgba\(\s*(?:255,\s*255,\s*255|128,\s*128,\s*128)\s*,\s*0?\.(?:0\d+|1\d?)\s*\)$/;

  const cssVar = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const hex2 = n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');

  // Split a color string into #rrggbb and alpha; null when it is neither hex nor rgb().
  function parse(c) {
    let m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(c);
    if (m) return { base: '#' + m[1].toLowerCase(), a: m[2] ? parseInt(m[2], 16) / 255 : 1 };
    m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(c);
    if (m) return { base: '#' + hex2(+m[1]) + hex2(+m[2]) + hex2(+m[3]), a: m[4] === undefined ? 1 : +m[4] };
    return null;
  }
  // The color to paint for a literal found in a config, or null to leave it alone.
  function translate(c) {
    if (GRID.test(c)) return cssVar('--grid') || null;
    const p = parse(c), token = p && MAP[p.base];
    const v = token && cssVar(token);
    if (!v) return null;
    return p.a < 1 && /^#[0-9a-f]{6}$/i.test(v) ? v + hex2(p.a * 255) : v;
  }

  // The ORIGINAL literal at each path, per chart, so a second theme flip maps
  // from the source value and not from whatever was substituted last time.
  const originals = new WeakMap();
  function paint(record, node, key, path) {
    const src = record[path] !== undefined ? record[path] : node[key];
    const next = translate(src);
    if (!next) return;
    record[path] = src;
    if (node[key] !== next) node[key] = next;
  }
  function walk(node, record, path) {
    Object.keys(node).forEach(k => {
      const v = node[k], p = path + '.' + k;
      if (typeof v === 'string') paint(record, node, k, p);
      else if (v && typeof v === 'object' && !(v instanceof Date) && k !== 'data' && k !== 'datasets') walk(v, record, p);
    });
  }

  const COLOR_KEYS = ['borderColor', 'backgroundColor', 'pointBackgroundColor', 'pointBorderColor', 'hoverBackgroundColor'];
  function walkDatasets(chart, record) {
    (chart.data.datasets || []).forEach((ds, i) => {
      COLOR_KEYS.forEach(k => {
        const p = 'ds' + i + '.' + k;
        if (typeof ds[k] === 'string') paint(record, ds, k, p);
        else if (Array.isArray(ds[k])) ds[k].forEach((c, j) => { if (typeof c === 'string') paint(record, ds[k], j, p + '.' + j); });
      });
      if ((ds.type || chart.config.type) === 'line') {
        // Straight, even lines; no tinted area under a line that is not a stack.
        if (ds.tension) ds.tension = 0;
        if (typeof ds.borderWidth === 'number') ds.borderWidth = Math.min(2, Math.max(1.5, ds.borderWidth));
        const y = chart.options.scales && chart.options.scales[ds.yAxisID || 'y'];
        if (ds.fill === true && !(y && y.stacked)) ds.fill = false;
      }
    });
  }

  const live = new Set();
  Chart.register({
    id: 'siberforgeTheme',
    beforeUpdate(chart) {
      if (!originals.has(chart)) originals.set(chart, Object.create(null));
      live.add(chart);
      const record = originals.get(chart);
      walk(chart.options, record, 'options');
      walkDatasets(chart, record);
    },
    afterDestroy(chart) { live.delete(chart); },
  });

  // Crosshair: a hairline at the hovered date on every time-axis chart.
  Chart.register({
    id: 'siberforgeCrosshair',
    afterDatasetsDraw(chart) {
      const x = chart.scales.x, act = chart.tooltip && chart.tooltip.getActiveElements && chart.tooltip.getActiveElements();
      if (!x || x.type !== 'time' || !act || !act.length || !chart.chartArea) return;
      const { ctx, chartArea: a } = chart, px = act[0].element.x;
      ctx.save(); ctx.strokeStyle = cssVar('--muted'); ctx.lineWidth = 1; ctx.globalAlpha = 0.6;
      ctx.beginPath(); ctx.moveTo(px, a.top); ctx.lineTo(px, a.bottom); ctx.stroke(); ctx.restore();
    },
  });

  function applyDefaults() {
    const d = Chart.defaults, muted = cssVar('--muted') || d.color, text = cssVar('--text');
    d.color = muted;
    d.borderColor = cssVar('--grid');
    d.animation = false;
    if (d.font) { d.font.family = cssVar('--font-sans') || d.font.family; d.font.size = 11.5; }
    if (d.elements && d.elements.line) { d.elements.line.tension = 0; d.elements.line.borderWidth = 2; d.elements.line.borderJoinStyle = 'round'; }
    if (d.elements && d.elements.point) { d.elements.point.hoverRadius = 3.5; d.elements.point.hitRadius = 6; }
    if (d.scale) {
      d.scale.border = Object.assign({}, d.scale.border, { display: false });
      d.scale.ticks.maxRotation = 0;
      d.scale.ticks.autoSkipPadding = 14;
    }
    if (d.scales && d.scales.time) {
      d.scales.time.grid = Object.assign({}, d.scales.time.grid, { display: false });
      d.scales.time.time = Object.assign({}, d.scales.time.time, { displayFormats: { day: 'MMM d', week: 'MMM d', month: 'MMM yyyy', quarter: 'MMM yyyy', year: 'yyyy' }, tooltipFormat: 'MMM d, yyyy' });
    }
    if (Chart.overrides && Chart.overrides.line) Chart.overrides.line.interaction = { mode: 'index', intersect: false };
    const t = d.plugins && d.plugins.tooltip;
    if (t) {
      Object.assign(t, { backgroundColor: cssVar('--panel'), borderColor: cssVar('--line'), borderWidth: 1, titleColor: text, bodyColor: text, padding: 10, cornerRadius: 4, displayColors: true, boxWidth: 8, boxHeight: 8, caretSize: 0 });
    }
    const l = d.plugins && d.plugins.legend;
    if (l) {
      l.position = 'top'; l.align = 'start';
      if (l.labels) Object.assign(l.labels, { color: text, boxWidth: 14, boxHeight: 1.5, padding: 14 });
    }
  }
  applyDefaults();

  document.addEventListener('siberforge:themechange', () => {
    applyDefaults();
    live.forEach(chart => { try { chart.update('none'); } catch (_) { live.delete(chart); } });
  });
})();
