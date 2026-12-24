// chart-range.js -- time-range buttons for every Chart.js chart on a time axis
// that a page has not already given its own range control.
//
// Charts open on a window that answers "where are we now": five years for
// economic data. Nothing opens on its full history unless a page asks for it
// with <body data-chart-range="Max"> or one chart with <canvas data-range="20Y">
// (track-record charts that need several cycles). Ranges longer than the data
// are not offered. Opt a chart out with <canvas data-no-range="true">.
(function () {
  'use strict';
  const YEARS = { '1Y': 1, '3Y': 3, '5Y': 5, '10Y': 10, '20Y': 20, Max: null };
  const LABELS = Object.keys(YEARS);
  const DEFAULT = '5Y';
  const YEAR_MS = 365.25 * 864e5;

  const pageDefault = () => { const v = document.body && document.body.dataset.chartRange; return LABELS.includes(v) ? v : DEFAULT; };
  const defaultFor = c => (LABELS.includes(c.dataset.range) ? c.dataset.range : pageDefault());
  const xOf = chart => chart && chart.options && chart.options.scales && chart.options.scales.x;

  // First and last date in the chart's data, in ms.
  function extent(chart) {
    let lo = Infinity, hi = -Infinity;
    (chart.data.datasets || []).forEach(ds => {
      const d = ds.data || []; if (!d.length) return;
      [d[0], d[d.length - 1]].forEach(p => { const t = +new Date(p && p.x !== undefined ? p.x : NaN); if (t < lo) lo = t; if (t > hi) hi = t; });
    });
    (chart.data.labels || []).slice(0, 1).concat((chart.data.labels || []).slice(-1)).forEach(l => { const t = +new Date(l); if (t < lo) lo = t; if (t > hi) hi = t; });
    return Number.isFinite(lo) && Number.isFinite(hi) ? [lo, hi] : null;
  }

  function applyRange(chart, years) {
    const x = xOf(chart); if (!x) return;
    const ext = extent(chart);
    if (years == null || !ext) delete x.min;
    else x.min = Math.max(ext[0], ext[1] - years * YEAR_MS);
    delete x.max;
    const span = ext ? (ext[1] - (x.min || ext[0])) / YEAR_MS : years || 99;
    if (span > 0.5) x.time = Object.assign({}, x.time, { unit: span > 3.5 ? 'year' : span > 1.6 ? 'quarter' : 'month' });
    // Stop an opening animation first: updating mid-animation can leave the
    // full history drawn under the new window's axis labels.
    if (typeof chart.stop === 'function') chart.stop();
    chart.update('none');
  }

  // Pages with their own period selector (ticker page) keep it.
  function hasOwnControl(canvas) {
    let n = canvas.parentElement;
    for (let i = 0; i < 3 && n; i++, n = n.parentElement) if (n.querySelector('.period-tab, .chart-mode-tab')) return true;
    return false;
  }

  function attach(canvas, chart) {
    if (canvas.dataset.noRange === 'true' || hasOwnControl(canvas)) { canvas.dataset.rangeAttached = 'skip'; return; }
    const ext = extent(chart); if (!ext) return;       // data not in yet: try again on the next pass
    canvas.dataset.rangeAttached = '1';
    const span = (ext[1] - ext[0]) / YEAR_MS;
    const offered = LABELS.filter(l => YEARS[l] == null || YEARS[l] < span * 0.98);
    if (offered.length < 2) return;                    // too short to need a choice
    const want = defaultFor(canvas), start = offered.includes(want) ? want : 'Max';

    const bar = document.createElement('div');
    bar.className = 'chart-range-controls';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Chart time range');
    offered.forEach(label => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'crc-btn' + (label === start ? ' active' : '');
      b.dataset.range = label;
      b.textContent = label;
      b.setAttribute('aria-pressed', String(label === start));
      b.addEventListener('click', () => {
        bar.querySelectorAll('.crc-btn').forEach(o => { const on = o === b; o.classList.toggle('active', on); o.setAttribute('aria-pressed', String(on)); });
        applyRange(chart, YEARS[label]);
      });
      bar.appendChild(b);
    });
    const box = canvas.parentElement;
    if (chart.options.maintainAspectRatio === false) {
      // The chart fills a box of fixed height: keep that height for the plot and
      // let the box grow by the buttons, or the axis would be pushed out of it.
      const cs = getComputedStyle(box), plot = document.createElement('div');
      plot.style.cssText = `position:relative;height:${box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)}px`;
      box.style.height = 'auto'; box.style.maxHeight = 'none';
      canvas.before(plot); plot.append(canvas); plot.before(bar);
      chart.unbindEvents(); chart.bindEvents();        // follow the new parent's size
    } else canvas.before(bar);
    applyRange(chart, YEARS[start]);
  }

  function autoAttach() {
    if (typeof Chart === 'undefined') return 0;
    let n = 0;
    document.querySelectorAll('canvas').forEach(canvas => {
      if (canvas.dataset.rangeAttached) return;
      const chart = Chart.getChart(canvas); if (!chart) return;
      const x = xOf(chart);
      if (!x || x.type !== 'time') { canvas.dataset.rangeAttached = 'not-time'; return; }
      attach(canvas, chart); n++;
    });
    return n;
  }

  // Pages draw after their data arrives; look for new charts for 30 seconds.
  let polls = 0;
  const timer = setInterval(() => { autoAttach(); if (++polls > 100) clearInterval(timer); }, 300);
  window.__chartRangeAutoAttach = autoAttach;   // for pages that draw charts later
})();
