// US equities page: trend, breadth, leadership and volatility.
import { page, lede, kpis, charts, quotes, bars, shortDay, board, withLive } from '/lib/desk.js';
import { F, reading, avg } from '/lib/metrics.js';
import { el, fred, prices, last, change, ytd, combine } from '/lib/sf-kit.js';

const SECTORS = [['XLK', 'Technology'], ['XLC', 'Communications'], ['XLY', 'Consumer discretionary'], ['XLF', 'Financials'], ['XLI', 'Industrials'], ['XLV', 'Health care'], ['XLP', 'Consumer staples'], ['XLE', 'Energy'], ['XLU', 'Utilities'], ['XLB', 'Materials'], ['XLRE', 'Real estate']];
const INDEXES = [['SPY', 'S&amp;P 500'], ['QQQ', 'Nasdaq-100'], ['IWM', 'Russell 2000'], ['RSP', 'S&amp;P 500, equal weight']];
const detail = s => `/tools/ticker/?symbol=${s}`;
const gap200 = a => { const m = avg(a, 200); return m.length ? (last(a).value / last(m).value - 1) * 100 : NaN; };
const ratio = (a, b) => combine(a || [], b || [], (x, y) => x / y);
const list = a => a.slice(0, -1).join(', ') + (a.length > 1 ? ' and ' : '') + a[a.length - 1];

page(async () => {
  const [d, px, b] = await Promise.all([fred(['SP500', 'VIXCLS'], '2006-01-01'), prices([...INDEXES, ...SECTORS].map(s => s[0]), 10), board()]);
  d.SP500 = withLive(d.SP500, b['^GSPC']); d.VIXCLS = withLive(d.VIXCLS, b['^VIX']);
  const spx = d.SP500, spy = px.SPY || [], vix = reading('vix', d), ok = spy.length > 250, pp = F.pp(1);
  const got = SECTORS.filter(([s]) => (px[s] || []).length > 250), up = got.filter(([s]) => gap200(px[s]) > 0).length;
  const lead = [...got].sort((a, b) => change(px[b[0]], 91) - change(px[a[0]], 91)), vs = s => change(px[s], 91) - change(spy, 91);
  const y = ytd(spx), g = gap200(spx);
  let top = -Infinity; const down = spx.map(o => { top = Math.max(top, o.value); return { date: o.date, value: (o.value / top - 1) * 100 }; }), dd = last(down).value;

  lede({
    lede: `The S&amp;P 500 is ${y >= 0 ? 'up' : 'down'} ${F.pct(0)(Math.abs(y))} this year${dd > -1 ? ' and close to its high' : `, ${F.pct(0)(-dd)} below its high`}${got.length ? `. ${up} of ${got.length} sectors are above their 200-day average` : ''}.`,
    body: `The index is ${F.pct(1)(Math.abs(g))} ${g >= 0 ? 'above' : 'below'} its own 200-day average. ${got.length > 4 ? `Over three months ${list(lead.slice(0, 2).map(s => s[1].toLowerCase()))} led, and ${list(lead.slice(-2).map(s => s[1].toLowerCase()))} lagged. The average stock (equal weight) has ${vs('RSP') >= 0 ? 'beaten' : 'trailed'} the index by <b>${F.num(1)(Math.abs(vs('RSP')))} points</b>, so the market is ${vs('RSP') < -2 ? 'being carried by its largest companies' : vs('RSP') > 2 ? 'broad' : 'neither narrow nor broad'}. ` : ''}The VIX is <b>${F.num(1)(vix.last.value)}</b>, higher than ${vix.pct}% of the last ten years.`,
  });
  const l = last(spx), day = iso => shortDay(iso).replace(/^\w+, /, ''), pday = ok ? day(last(spy).date) : '';
  kpis('kpis', [
    { name: 'S&amp;P 500', val: F.comma(0)(l.value), series: spx, when: day(l.date), meta: `<span>This year <b>${F.spct(1)(ytd(spx))}</b></span><span>1 year <b>${F.spct(1)(change(spx, 365))}</b></span>` },
    { name: 'Below its high', when: day(l.date), val: F.pct(1)(dd), series: down, meta: `<span>High <b>${F.comma(0)(top)}</b></span>` },
    { name: 'Against 200-day average', when: day(l.date), val: F.spct(1)(g), meta: got.length ? `<span>${up} of ${got.length} sectors above theirs</span>` : '' },
    { name: 'Equal weight less S&amp;P 500', when: pday, val: ok ? pp(vs('RSP')) : '\u2014', series: ratio(px.RSP, spy), meta: '<span>3 months; below 0 = narrow</span>' },
    { name: 'Small companies less S&amp;P 500', when: pday, val: ok ? pp(vs('IWM')) : '\u2014', series: ratio(px.IWM, spy), meta: '<span>3 months, Russell 2000</span>' },
    'vix',
  ], d);

  const none = 'Prices did not load. Try again in a few minutes.', from = 'start of the range = 100';
  await charts('charts', [
    { title: 'S&amp;P 500 and its 200-day average', unit: 'Index', f: F.comma(0), dec: 0, series: [{ name: 'S&amp;P 500', data: spx }, { name: '200-day average', data: avg(spx, 200), c: 'ref' }], src: 'S&amp;P, FRED' },
    { title: 'Distance below the high', unit: 'S&amp;P 500, % below its highest close so far', f: F.pct(1), suf: '%', zero: true, trim: false, series: [{ name: 'Drawdown', data: down, c: 2 }], src: 'S&amp;P, FRED' },
    { title: 'Volatility', unit: 'VIX: expected yearly swing of the S&amp;P 500 over the next 30 days', f: F.num(1), dec: 0, series: [{ name: 'VIX', data: d.VIXCLS, c: 4 }], src: 'Cboe' },
    { title: 'The average stock against the index', unit: `Equal weight over cap weight, ${from}`, f: F.num(1), dec: 0, rebase: true, series: [{ name: 'Equal weight / S&amp;P 500', data: ratio(px.RSP, spy) }], note: 'Falling means a few very large companies are doing the work.', src: 'Yahoo Finance (RSP, SPY)', empty: none },
    { title: 'Small companies against large', unit: `Russell 2000 over S&amp;P 500, ${from}`, f: F.num(1), dec: 0, rebase: true, series: [{ name: 'Small / large', data: ratio(px.IWM, spy) }], note: 'Small companies borrow more at floating rates, so they lag when credit is tight.', src: 'Yahoo Finance (IWM, SPY)', empty: none },
    { title: 'Appetite for risk', unit: `Consumer discretionary over staples, ${from}`, f: F.num(1), dec: 0, rebase: true, series: [{ name: 'Discretionary / staples', data: ratio(px.XLY, px.XLP) }], note: 'Falling means investors are moving to companies people buy from in any economy.', src: 'Yahoo Finance (XLY, XLP)', empty: none },
  ]);

  if (got.length) {
    const panel = (title, fn) => { const rows = [...got.map(([s, n]) => ({ name: n, value: fn(px[s]) })), { name: 'S&amp;P 500', value: fn(spy), ref: true }].sort((a, b) => b.value - a.value); return `<div class="dk-panel"><div class="dk-panel-head"><h3>${title}</h3><span class="dk-hint">total return</span></div>${bars(rows)}</div>`; };
    el('sectors').innerHTML = `<div class="dk-bar"><h2>Sectors</h2></div><div class="dk-grid">${panel('Past month', a => change(a, 30))}${panel('This year', a => ytd(a))}${panel('Past year', a => change(a, 365))}</div>`;
  }
  await quotes('prices', { title: 'Indexes and sector funds', note: 'returns include dividends; click a name for its holdings', data: px,
    items: [...INDEXES, ...lead].map(([s, n]) => [s, `${n} (${s})`, detail(s)]), extra: { head: 'From 200-day average', cell: a => F.spct(1)(gap200(a)) } });
});
