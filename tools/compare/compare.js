// Compare two indicators: each on its own chart, how closely they have moved
// over time, and which one tends to move first.
import { page, lede, charts } from '/lib/desk.js';
import { METRICS, F, seriesOf } from '/lib/metrics.js';
import { fred, last, el, esc } from '/lib/sf-kit.js';
import { monthly, pairs, corr, rolling, within, monthsBack, inPoints, step, spoken, BASES } from '/lib/correlate.js';

const GROUPS = {
  Growth: ['gdpYoy', 'cfnai', 'indpro', 'retail', 'empire'], Labor: ['payrolls3', 'unrate', 'claims', 'openings', 'wages', 'realwages', 'particip'],
  Inflation: ['corepce', 'pce', 'corecpi', 'cpi', 'shelter', 'sticky', 'mich', 'fwd5y5y'], Consumer: ['spending', 'income', 'saving', 'sentiment', 'ccdelinq', 'debtserv'],
  Housing: ['mortgage', 'permits', 'starts', 'newhomes', 'supply', 'prices'], 'Rates and the Fed': ['fedfunds', 'y2', 'y10', 'y30', 'real10', 'curve210', 'curve310'],
  'Credit and markets': ['baa', 'hy', 'nfci', 'spx', 'vix', 'dollar', 'wti'],
};
const ALL = Object.values(GROUPS).flat(), WINDOWS = { 36: '3 years', 60: '5 years', 120: '10 years' }, two = F.chg(2), LAGS = Array.from({ length: 25 }, (_, i) => i - 12);
// Links may name a metric (unrate) or, as older ones do, a FRED series (UNRATE).
const find = q => (ALL.includes(q) ? q : ALL.find(k => METRICS[k].ids.length === 1 && METRICS[k].ids[0] === q));

page(async () => {
  const q = new URLSearchParams(location.search);
  const st = { a: find(q.get('a')) || 'corepce', b: find(q.get('b')) || 'unrate', basis: BASES[q.get('basis')] ? q.get('basis') : 'level', window: WINDOWS[q.get('window')] ? +q.get('window') : 60 };
  let group;
  const pick = (k, label) => `<label>${label} <select class="dk-field" data-k="${k}">${Object.entries(GROUPS).map(([g, ids]) => `<optgroup label="${g}">${ids.map(id => `<option value="${id}"${id === st[k] ? ' selected' : ''}>${METRICS[id].name}</option>`).join('')}</optgroup>`).join('')}</select></label>`;
  const other = (k, label, o) => `<label>${label} <select class="dk-field" data-k="${k}">${Object.entries(o).map(([v, t]) => `<option value="${v}"${String(st[k]) === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
  const draw = async () => {
    history.replaceState(null, '', `?a=${st.a}&b=${st.b}&basis=${st.basis}&window=${st.window}`);
    el('controls').innerHTML = `${pick('a', 'First')}<button type="button" class="sf-btn" data-swap>Swap</button>${pick('b', 'Second')}${other('basis', 'Compare', BASES)}${other('window', 'Correlation over', WINDOWS)}`;
    const d = await fred(seriesOf([st.a, st.b]), '1970-01-01'), A = METRICS[st.a], B = METRICS[st.b], a = monthly(st.a, d, st.basis), b = monthly(st.b, d, st.basis);
    const p = pairs(a, b), now = p.length ? corr(within(p, monthsBack(last(p)[0], st.window - 1))) : null, roll = rolling(p, st.window), from = p.length ? monthsBack(last(p)[0], st.window - 1) : '';
    const na = spoken(st.a), nb = spoken(st.b);
    const lags = LAGS.map(n => (n % step(p) ? null : corr(within(pairs(a, b, n), from)))), best = lags.reduce((m, v, i) => (v != null && Math.abs(v) > Math.abs(lags[m] ?? 0) + 0.02 ? i : m), 12), lead = LAGS[best];
    const strength = Math.abs(now), how = strength < 0.2 ? 'have shown no steady link' : now > 0 ? `have ${strength > 0.6 ? 'moved closely together' : 'tended to move together'}` : `have ${strength > 0.6 ? 'moved in opposite directions' : 'tended to move in opposite directions'}`;
    lede({
      lede: now == null ? 'These two have too little shared history to compare.' : `${na[0].toUpperCase() + na.slice(1)} and ${nb} ${how} over the past ${WINDOWS[st.window]}.`,
      body: now == null ? '' : `Their correlation is <b>${two(now)}</b>, where +1 is lockstep, &minus;1 is mirror image and 0 is no link. ${lead ? `The link is strongest (${two(lags[best])}) when ${lead > 0 ? na : nb} is compared with ${lead > 0 ? nb : na} <b>${Math.abs(lead)} months later</b>.` : 'It is strongest with no delay between them.'} Correlation does not show which one causes the other.`,
    });
    // Yield curves and spreads are kept in points and shown in basis points.
    const line = (m, id, s, c) => {
      const change = st.basis === 'change', pt = inPoints(id), bp = (change && m.df ? m.df : m.f)(1).endsWith(' bp'), x = change ? s : m.build(d), one = m.f(1);
      const suf = bp ? ' bp' : change ? (pt ? '' : '%') : (one.match(/(%|K|M| mo)$/) || [''])[0];
      return { title: m.name, unit: change ? (pt ? `Change over 12 months, ${bp ? 'basis points' : 'points'}` : '% change over 12 months') : m.unit, suf, pre: !change && one.startsWith('$') ? '$' : '',
        f: bp ? (change ? F.chg(0) : F.num(0, ' bp')) : change ? (pt ? F.chg(1) : F.spct(1)) : m.f, series: [{ name: m.name, data: bp ? x.map(o => ({ date: o.date, value: o.value * 100 })) : x, c }], src: m.src };
    };
    const cur = group && el('charts').querySelector('.dk-range [aria-pressed="true"]')?.dataset.r; if (group) group.drop();
    group = await charts('charts', [
      line(A, st.a, a, 1), line(B, st.b, b, 2),
      { title: 'How closely they move', unit: `Correlation over the ${WINDOWS[st.window]} to each month`, f: two, min: -1, max: 1, refs: [{ v: 0, label: 'No link' }], series: [{ name: 'Correlation', data: roll }] },
      { title: 'Which one moves first', unit: `Correlation with one series moved by some months, past ${WINDOWS[st.window]}`, f: two, min: -1, max: 1, cats: LAGS.map(n => (n === 0 ? '0' : `${n > 0 ? '+' : '\u2212'}${Math.abs(n)}`)), focus: best, series: [{ name: 'Correlation', data: lags, type: 'bar' }], note: `Right of 0: ${esc(nb)} that many months after ${esc(na)}. Left of 0: the reverse.` },
    ], { cols: 2, range: cur || (st.window > 60 ? '10Y' : '5Y') });
  };
  el('controls').addEventListener('change', e => { const k = e.target.dataset.k; if (!k) return; st[k] = k === 'window' ? +e.target.value : e.target.value; draw().then(() => el('controls').querySelector(`[data-k="${k}"]`).focus()); });
  el('controls').addEventListener('click', e => { if (e.target.closest('[data-swap]')) { [st.a, st.b] = [st.b, st.a]; draw(); } });
  await draw();
});
