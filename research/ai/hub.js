// /research/ai/hub.js — AI hub page: sankey hero + pillar card metrics
import { injectLoadingStyles, setStatus } from '/research/ai/lib/loading.js';

// Hardcoded sankey data (2025E): hyperscalers -> capex buckets -> end beneficiaries.
// Values are approximate capex $ billions.
const SANKEY_DATA = {
  nodes: [
    { name: 'MSFT' }, { name: 'GOOGL' }, { name: 'META' }, { name: 'AMZN' },
    { name: 'Compute & semis' }, { name: 'Power & DC infra' }, { name: 'Networking & other' },
    { name: 'NVDA' }, { name: 'AVGO' }, { name: 'AMD' }, { name: 'TSM' }, { name: 'Custom silicon' },
    { name: 'CEG / VST' }, { name: 'GEV / ETR' }, { name: 'Land / buildings' }
  ],
  links: [
    { source: 0, target: 4, value: 55 }, { source: 0, target: 5, value: 25 }, { source: 0, target: 6, value: 15 },
    { source: 1, target: 4, value: 54 }, { source: 1, target: 5, value: 22 }, { source: 1, target: 6, value: 14 },
    { source: 2, target: 4, value: 42 }, { source: 2, target: 5, value: 18 }, { source: 2, target: 6, value: 10 },
    { source: 3, target: 4, value: 68 }, { source: 3, target: 5, value: 30 }, { source: 3, target: 6, value: 17 },
    { source: 4, target: 7, value: 130 }, { source: 4, target: 8, value: 38 }, { source: 4, target: 9, value: 24 },
    { source: 4, target: 10, value: 18 }, { source: 4, target: 11, value: 9 },
    { source: 5, target: 12, value: 38 }, { source: 5, target: 13, value: 30 }, { source: 5, target: 14, value: 27 }
  ]
};

const token = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const script = src => document.querySelector(`script[src="${src}"]`) ? Promise.resolve() : new Promise((ok, fail) => {
  const el = document.createElement('script');
  el.src = src; el.onload = ok; el.onerror = () => fail(new Error('could not load ' + src));
  document.head.append(el);
});

async function renderSankey() {
  const container = document.getElementById('ai-sankey');
  if (!container) return;

  await script('/lib/vendor/d3-7.8.5.min.js');
  await script('/lib/vendor/d3-sankey-0.12.3.min.js');   // adds sankey to window.d3
  const d3 = window.d3, { sankey: d3Sankey, sankeyLinkHorizontal } = d3;

  const box = getComputedStyle(container);
  const width = Math.max(640, (container.clientWidth || 960) - parseFloat(box.paddingLeft) - parseFloat(box.paddingRight));
  const height = 460;
  const margin = { top: 20, right: 0, bottom: 20, left: 0 };

  // Per-source colors so each hyperscaler's flow is traceable.
  const SOURCE_COLORS = {
    'MSFT': token('--c1'),
    'GOOGL': token('--c3'),
    'META':  token('--c2'),
    'AMZN':  token('--c4')
  };
  const INTERMEDIATE_COLOR = token('--c-ref');
  const SINK_COLOR = token('--c-ref');

  function nodeColor(node) {
    if (SOURCE_COLORS[node.name]) return SOURCE_COLORS[node.name];
    if (node.category === 'intermediate') return INTERMEDIATE_COLOR;
    return SINK_COLOR;
  }
  function linkColor(link, alpha) {
    const baseHex = SOURCE_COLORS[link.source.name] || INTERMEDIATE_COLOR;
    const c = d3.color(baseHex);
    if (c) c.opacity = alpha;
    return c ? c.toString() : baseHex;
  }

  const nodes = SANKEY_DATA.nodes.map((n, i) => {
    let category = 'intermediate';
    if (i < 4) category = 'source';
    else if (i >= 7) category = 'sink';
    return { ...n, category };
  });

  const sankey = d3Sankey()
    .nodeWidth(16)
    .nodePadding(20)
    .extent([[margin.left, margin.top], [width - margin.right, height - margin.bottom]]);

  const layout = sankey({
    nodes: nodes.map(d => ({ ...d })),
    links: SANKEY_DATA.links.map(d => ({ ...d }))
  });
  const sn = layout.nodes;
  const sl = layout.links;

  container.innerHTML = '';

  const svg = d3.create('svg')
    .attr('width', width)
    .attr('height', height)
    .attr('viewBox', [0, 0, width, height])
    .attr('style', 'display: block');
  container.style.overflowX = 'auto';

  svg.append('g')
    .attr('fill', 'none')
    .selectAll('path')
    .data(sl)
    .join('path')
    .attr('d', sankeyLinkHorizontal())
    .attr('stroke', d => linkColor(d, d.source.category === 'source' ? 0.55 : 0.4))
    .attr('stroke-width', d => Math.max(1.5, d.width))
    .append('title').text(d => `${d.source.name} to ${d.target.name}: about $${d.value}B`);

  svg.append('g')
    .selectAll('rect')
    .data(sn)
    .join('rect')
    .attr('x', d => d.x0)
    .attr('y', d => d.y0)
    .attr('height', d => Math.max(2, d.y1 - d.y0))
    .attr('width', d => d.x1 - d.x0)
    .attr('fill', d => nodeColor(d))
    .attr('opacity', 0.95);

  svg.append('g')
    .attr('font-family', 'inherit')
    .attr('font-size', 13)
    .selectAll('text')
    .data(sn)
    .join('text')
    .attr('x', d => d.x0 < width / 2 ? d.x1 + 8 : d.x0 - 8)
    .attr('y', d => (d.y1 + d.y0) / 2)
    .attr('dy', '0.35em')
    .attr('text-anchor', d => d.x0 < width / 2 ? 'start' : 'end')
    .attr('fill', 'var(--text)')
    .attr('font-weight', d => SOURCE_COLORS[d.name] ? 600 : 500)
    .text(d => d.name);

  container.appendChild(svg.node());
}

function setupThemeListener() {
  const observer = new MutationObserver(() => {
    renderSankey().catch(err => console.warn('Sankey re-render after theme change failed:', err));
  });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

// One number per pillar, computed from files the data jobs refresh. A pillar
// whose file does not load keeps its dash.
const getJson = url => fetch(url).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });
const quarters = async tickers => (await Promise.all(tickers.map(t => getJson(`/research/data/${t}.json`)))).map(c => c.quarterly);
const yearAgo = (points, date) => points.find(p => p.date === `${date.slice(0, 4) - 1}${date.slice(4)}`);
const growth = (a, b) => `${a >= b ? '+' : '\u2212'}${Math.abs((a / b - 1) * 100).toFixed(Math.abs(a / b - 1) < 0.1 ? 1 : 0)}%`;
const monthYear = date => new Date(date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });

const METRICS = {
  async compute() {
    const all = await quarters(['NVDA', 'AMD', 'AVGO', 'TSM']), sum = k => all.reduce((t, q) => t + q[q.length - k].revenue, 0);
    return [growth(sum(1), sum(5)), 'revenue, latest quarter against a year ago (NVDA, AMD, AVGO, TSM)'];
  },
  async hyperscaler() {
    const all = await quarters(['MSFT', 'GOOGL', 'META', 'AMZN']), last = all.map(q => q[q.length - 1].capex);
    if (last.some(v => !(v > 0))) throw new Error('a company has no capex for the latest quarter');
    return [`$${Math.round(last.reduce((a, b) => a + b, 0) / 1e9)}B`, 'capital spending, latest quarter, all four'];
  },
  async power() {
    const rows = (await fetch('/supply/data/history/ELEC_INDUSTRIAL.csv').then(r => r.text())).trim().split(/\r?\n/).map(l => l.split(',')).map(([date, v]) => ({ date, value: +v })).filter(p => p.value > 0);
    const l = rows[rows.length - 1];
    return [growth(l.value, yearAgo(rows, l.date).value), `US industrial electricity price, from a year ago, ${monthYear(l.date)}`];
  },
  async adopter() {
    const rows = (await getJson('/api/fred?series=OPHNFB')).series[0].observations.map(o => ({ date: o.date, value: +o.value })).filter(p => p.value > 0), l = rows[rows.length - 1];
    return [growth(l.value, yearAgo(rows, l.date).value), `US output per hour, from a year ago, Q${Math.ceil(l.date.slice(5, 7) / 3)} ${l.date.slice(0, 4)}`];
  },
};
function setMetrics() {
  Object.entries(METRICS).forEach(async ([id, compute]) => {
    try {
      const [value, label] = await compute(), el = document.getElementById(`hub-${id}-val`);
      el.textContent = value; el.nextElementSibling.textContent = label;
    } catch (err) { console.warn(`${id}: no number`, err); }
  });
}

window.addEventListener('DOMContentLoaded', async () => {
  injectLoadingStyles();
  setStatus('Loading capex flows...', true);
  setMetrics();
  setupThemeListener();
  try {
    await renderSankey();
    setStatus('Ready', false);
  } catch (err) {
    console.error('Sankey render failed:', err);
    setStatus('Sankey failed to load', false);
    const container = document.getElementById('ai-sankey');
    if (container) {
      const msg = (err && err.message) ? err.message : String(err);
      const safe = msg.replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
      container.innerHTML = '<div style="padding:1.5rem;color:#9aa0a6;font-size:13px;">Capex flow chart failed to load: <code style="color:#ef6b6b;">' + safe + '</code></div>';
    }
  }
});
