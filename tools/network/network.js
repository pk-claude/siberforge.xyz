// Correlations: every pair among 20 indicators, over a chosen window.
import { page, lede, bars } from '/lib/desk.js';
import { F, seriesOf } from '/lib/metrics.js';
import { fred, el, monthName } from '/lib/sf-kit.js';
import { monthly, pairs, corr, within, monthsBack, spoken, BASES } from '/lib/correlate.js';

const GROUPS = {
  Growth: { indpro: 'Factory output', cfnai: 'Activity index', spending: 'Spending', sentiment: 'Sentiment' },
  Labor: { payrolls3: 'Payrolls', unrate: 'Jobless rate', claims: 'Jobless claims', wages: 'Wages' },
  Housing: { permits: 'Permits', prices: 'Home prices' },
  Inflation: { corepce: 'Core PCE', fwd5y5y: '5y5y inflation' },
  Rates: { fedfunds: 'Fed funds', y10: '10-year yield', mortgage: 'Mortgage rate', curve210: '2s10s curve' },
  Markets: { baa: 'Baa spread', spx: 'S&P 500', dollar: 'Dollar', wti: 'Oil' },
};
const IDS = Object.values(GROUPS).flatMap(Object.keys), NAME = Object.assign({}, ...Object.values(GROUPS)), GROUP = Object.fromEntries(Object.entries(GROUPS).flatMap(([g, o]) => Object.keys(o).map(k => [k, g])));
const WINDOWS = { '3Y': 36, '5Y': 60, '10Y': 120 }, two = F.chg(2), num = F.num(2);
const buttons = (attr, list, cur, label) => `<div class="dk-range" role="group" aria-label="${label}">${list.map(([k, t]) => `<button type="button" data-${attr}="${k}" aria-pressed="${k === cur}">${t}</button>`).join('')}</div>`;

page(async () => {
  const data = await fred(seriesOf(IDS), '2012-01-01'), st = { win: '5Y', basis: 'change' };
  const series = Object.fromEntries(Object.keys(BASES).map(b => [b, Object.fromEntries(IDS.map(id => [id, monthly(id, data, b)]))]));
  const draw = () => {
    const s = series[st.basis], n = WINDOWS[st.win], end = s.unrate.at(-1).date, from = monthsBack(end, n - 1), r = {};
    for (const a of IDS) for (const b of IDS) if (a < b) { const p = within(pairs(s[a], s[b]), from); r[a + b] = r[b + a] = p.length >= n * 0.8 ? corr(p) : null; }
    const link = (a, b) => `/tools/compare/?a=${a}&b=${b}&basis=${st.basis}&window=${n}`;
    const cell = (a, b) => {
      const v = a === b ? null : r[a + b]; if (a === b) return '<td class="cx-self"></td>'; if (v == null) return '<td title="Too little shared history">&ndash;</td>';
      return `<td style="--k:var(--c${v < 0 ? 2 : 1});--m:${Math.round(Math.abs(v) * 60)}%"><a href="${link(a, b)}" title="${NAME[a]} and ${NAME[b]}: ${two(v)}">${num(v)}</a></td>`;
    };
    el('matrix').innerHTML = `<div class="dk-bar"><h2>Every pair</h2><div class="dk-bar-side"><span class="dk-bar-note">${monthName(from)} to ${monthName(end)}</span>${buttons('basis', Object.entries(BASES), st.basis, 'What to compare')}${buttons('win', Object.keys(WINDOWS).map(k => [k, k]), st.win, 'Window')}</div></div>
      <div class="dk-panel dk-scroll cx-box"><table class="cx"><thead><tr><th></th>${IDS.map(id => `<th scope="col">${NAME[id]}</th>`).join('')}</tr></thead><tbody>${IDS.map(a => `<tr><th scope="row">${NAME[a]}</th>${IDS.map(b => cell(a, b)).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="cx-key"><span><i style="--k:var(--c1)"></i>Move together</span><span><i style="--k:var(--c2)"></i>Move in opposite directions</span><span>Stronger color, closer link. Click a number to see the pair.</span></p>`;
    const list = IDS.flatMap((a, i) => IDS.slice(i + 1).map(b => ({ a, b, value: r[a + b], name: `<a href="${link(a, b)}">${NAME[a]}, ${NAME[b].replace(/^(?!Baa|S&P|Fed|Core)[A-Z]/, c => c.toLowerCase())}</a>` }))).filter(x => x.value != null && GROUP[x.a] !== GROUP[x.b]).sort((x, y) => y.value - x.value);
    const panel = (t, rows) => `<div class="dk-panel"><div class="dk-panel-head"><h3>${t}</h3><span class="dk-hint">Pairs from different groups</span></div>${bars(rows, two)}</div>`;
    el('pairs').innerHTML = `<div class="dk-bar"><h2>Strongest links</h2></div><div class="dk-grid dk-grid--2 cx-bars">${panel('Move together', list.slice(0, 10))}${panel('Move in opposite directions', list.slice(-10).reverse())}</div>`;
    const top = list[0], low = list.at(-1);
    lede({
      lede: `Over the past ${n / 12} years, ${spoken(top.a)} and ${spoken(top.b)} have moved together most closely.`,
      body: `Their correlation is <b>${two(top.value)}</b>, where +1 is lockstep and 0 is no link. The strongest opposite pair is <b>${spoken(low.a)} and ${spoken(low.b)}</b>, at ${two(low.value)}. These are associations over one window. They change with the window you pick, and they do not show which one causes the other.`,
    });
  };
  el('matrix').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.win) st.win = b.dataset.win; if (b.dataset.basis) st.basis = b.dataset.basis; const k = b.dataset.win ? 'win' : 'basis'; draw(); el('matrix').querySelector(`[data-${k}="${st[k]}"]`).focus(); });
  draw();
});
