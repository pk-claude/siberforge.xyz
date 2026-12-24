// Front page: the state of the economy and markets on one screen. Everything
// on it is computed from the same data and definitions as the topic pages.
import { page, lede, kpis, tape, table, charts, releases, scoreHistory, shortDay, isOut } from '/lib/desk.js';
import { F, seriesOf, reading, period, diff, avg, annualized, yoyM, real } from '/lib/metrics.js';
import { el, fred, last, at, addDays, todayIso } from '/lib/sf-kit.js';
import { upcoming } from '/lib/calendar.js';
import { WATCH_IDS, scan } from '/macro/this-week/scan.js';
import { STATE_SERIES, computeState } from '/macro/state-core.js';
import { quadrantPanel } from '/macro/regime/quadrant-panel.js';
import { scoreRows, scorecard } from '/macro/scorecard.js';

const TABLES = [
  { title: 'Growth', href: '/macro/growth/', ids: ['gdp', 'gdpnow', 'indpro', 'retail', 'cfnai'] },
  { title: 'Labor', href: '/macro/labor/', ids: ['payrolls', 'unrate', 'claims', 'openings', 'wages'] },
  { title: 'Inflation', href: '/macro/inflation/', ids: ['corepce', 'cpi', 'corecpi', 'shelter', 'fwd5y5y'] },
  { title: 'Consumer', href: '/macro/consumer/', ids: ['spending', 'income', 'saving', 'sentiment', 'ccdelinq'] },
  { title: 'Housing', href: '/macro/housing/', ids: ['mortgage', 'starts', 'permits', 'newhomes', 'prices'] },
  { title: 'Rates and credit', href: '/macro/policy/', ids: ['fedfunds', 'curve210', 'real10', 'baa', 'nfci'] },
];
const board = fetch('/api/stocks?mode=board').then(r => (r.ok ? r.json() : null)).then(j => Object.fromEntries(((j && j.board) || []).map(b => [b.symbol, b]))).catch(() => ({}));

// ---- one cell of the market row: the live price, or FRED's last close ----
const et = t => { const d = new Date(t), o = x => d.toLocaleString('en-US', { ...x, timeZone: 'America/New_York' }); return o({ dateStyle: 'short' }) === new Date().toLocaleString('en-US', { dateStyle: 'short', timeZone: 'America/New_York' }) ? o({ hour: 'numeric', minute: '2-digit' }) + ' ET' : o({ month: 'short', day: 'numeric' }); };
const price = (name, href, b, series, f) => {
  const a = b ? b.closes : series || []; if (!a.length) return { name, href, val: '\u2014', when: 'not available' };
  const now = b ? b.price : last(a).value, prev = b ? b.prev : (a[a.length - 2] || {}).value, c = (now / prev - 1) * 100;
  return { name, href, val: f(now), chg: Number.isFinite(c) ? F.spct(1)(c) : '', tone: c > 0.05 ? 'up' : c < -0.05 ? 'down' : 'flat', series: a, when: b ? et(b.time) : shortDay(last(a).date).replace(/^\w+, /, '') };
};
const rate = (name, href, series, f, step = 'today') => {
  const l = last(series), p = series[series.length - 2], c = Math.round((l.value - p.value) * 100);
  return { name, href, val: f(l.value), chg: c ? `${F.num(0)(c).replace(/^(\d)/, '+$1')} bp${step === 'week' ? ' in a week' : ''}` : 'unchanged', series, when: shortDay(l.date).replace(/^\w+, /, '') };
};

page(async () => {
  const [d, man, next, hist] = await Promise.all([
    fred([...new Set([...seriesOf(TABLES.flatMap(t => t.ids)), ...STATE_SERIES, ...WATCH_IDS, 'SP500', 'BAMLH0A0HYM2', 'GDPNOW', 'DFEDTARL', 'DFEDTARU', 'DGS1'])], '1960-01-01'),
    window.SF_FRED.manifest(), upcoming(45), scoreHistory()]);
  const S = computeState(d), inf = S.inflation, pct = F.pct(1);

  // ---- the headline: prices, then jobs, then what the Fed is doing ----
  const jobs = avg(diff(d.PAYEMS), 3), j3 = last(jobs).value, gdp = annualized(d.GDPC1, 1, 4), g = last(gdp), now = last(d.GDPNOW), ahead = now && now.date > g.date;
  const lo = last(d.DFEDTARL).value, hi = last(d.DFEDTARU).value, y2 = last(d.DGS2).value, y1 = last(d.DGS1).value, fwd = 2 * y2 - y1, ff = S.lDff.value;
  const level = inf.gap > 1 ? 'well above' : inf.gap > 0.4 ? 'above' : inf.gap > -0.3 ? 'close to' : 'below';
  const hire = j3 < 0 ? 'employers are cutting jobs' : j3 < 50 ? 'hiring has nearly stalled' : j3 < 125 ? 'hiring is slow' : 'hiring is solid';
  lede({
    lede: `Inflation is ${level} the Fed&rsquo;s 2% goal ${inf.gap > 0.4 && j3 < 125 ? 'while' : 'and'} ${hire}.`,
    body: `Core PCE prices are up <b>${pct(inf.core12)}</b> from a year ago. Employers have added <b>${F.k(j3)}</b> jobs a month over three months, and unemployment is <b>${pct(last(d.UNRATE).value)}</b>. GDP grew at a ${pct(g.value)} rate in ${period('Q', g.date)}${ahead ? `; the Atlanta Fed&rsquo;s estimate for ${period('Q', now.date)} is <b>${pct(now.value)}</b>` : ''}. The Fed&rsquo;s rate is ${lo.toFixed(2)}&ndash;${hi.toFixed(2)}%, and Treasury yields price in ${fwd > ff + 0.25 ? 'higher rates' : fwd < ff - 0.25 ? 'lower rates' : 'little change'} a year from now. The yield curve puts the odds of a recession within 12 months at <b>${F.pct(0)(S.lProb.value)}</b>.`.replace(/have added <b>\u2212([\d,]+K)<\/b> jobs/, 'have cut <b>$1</b> jobs'),
  });
  kpis('kpis', ['gdp', 'unrate', 'corepce', 'fedfunds'], d);

  // ---- just released, coming up ----
  const rows = scan(d, man).filter(r => r.released).sort((a, b) => b.released.localeCompare(a.released)).slice(0, 4), major = next.filter(i => !isOut(i.date, man) && !['Jobless Claims', 'Mortgage Rates', 'Sticky CPI'].includes(i.short)).slice(0, 4);
  const cal = el('releases'); cal.className = 'dk-panel';
  cal.innerHTML = `<div class="dk-list-h">Just released</div><ul class="dk-list">${rows.map(r => `<li><span><a href="${r.page}">${r.name.replace(', year over year', '').replace(', monthly change', '')}</a> <span class="dk-sub">${shortDay(r.released).replace(/^\w+, /, '')}</span></span><span><b>${r.f(r.last.value)}</b> <span class="dk-sub">from ${r.f(r.prior.value)}</span></span></li>`).join('') || '<li>Nothing in the last seven days.</li>'}</ul>
    <div class="dk-list-h">Coming up</div><ul class="dk-list">${major.map(i => `<li><span><a href="${i.href}">${i.name}</a></span><span class="dk-sub">${i.date === todayIso() ? 'Today' : shortDay(i.date)}</span></li>`).join('')}</ul>`;

  // ---- markets ----
  const b = await board, tnx = b['^TNX'], y10 = last(d.DGS10).value;
  // The live 10-year is used only when it is on the same scale as the official one.
  const ten = tnx && Math.abs(tnx.price - y10) < 1 ? { ...rate('10-year Treasury', '/macro/policy/', [...tnx.closes.slice(0, -1), { date: tnx.closes[tnx.closes.length - 1].date, value: tnx.price }], F.pct(2)), when: et(tnx.time) } : rate('10-year Treasury', '/macro/policy/', d.DGS10, F.pct(2));
  tape('tape', [
    price('S&amp;P 500', '/markets/', b['^GSPC'], d.SP500, F.comma(0)), price('Nasdaq-100', '/markets/', b['^NDX'], null, F.comma(0)),
    { ...price('VIX', '/macro/credit/', b['^VIX'], d.VIXCLS, F.num(1)), tone: '' },
    rate('2-year Treasury', '/macro/policy/', d.DGS2, F.pct(2)), ten, rate('30-year mortgage', '/macro/housing/', d.MORTGAGE30US, F.pct(2), 'week'),
    rate('High-yield spread', '/macro/credit/', d.BAMLH0A0HYM2, F.bp),
    b['DX-Y.NYB'] ? price('Dollar index', '/markets/global/', b['DX-Y.NYB'], null, F.num(1)) : price('Dollar, broad', '/markets/global/', null, d.DTWEXBGS, F.num(1)),
    price('Oil (WTI)', '/markets/global/', b['CL=F'], d.DCOILWTICO, F.usd(2)), price('Gold', '/markets/global/', b['GC=F'], null, F.comma(0)),
  ]);

  // ---- scoreboard ----
  el('board').innerHTML = `<div class="dk-bar"><h2>Key indicators</h2><a class="dk-bar-note" href="/macro/indicators/">All 53 indicators</a></div><div class="dk-grid">${TABLES.map((t, i) => `<div id="t${i}"></div>`).join('')}</div>`;
  TABLES.forEach((t, i) => table('t' + i, t, d, man));

  // ---- charts ----
  const goal = [{ v: 2, label: 'Fed goal 2%' }], bp = a => a.map(o => ({ date: o.date, value: o.value * 100 })), link = (href, t) => `<a href="${href}">${t}</a>`, spx = b['^GSPC'];
  const live = spx ? spx.closes.filter(o => o.date > last(d.SP500).date) : [];
  await charts('charts', [
    { title: link('/macro/growth/', 'Real GDP'), unit: '% change from the prior quarter, annual rate', f: pct, suf: '%', series: [{ name: 'GDP', data: gdp, type: 'bar', signed: true }, ahead && { name: `GDPNow for ${period('Q', now.date)}`, data: [now], type: 'bar', c: 4 }], src: 'BEA, Atlanta Fed' },
    { title: link('/macro/labor/', 'Jobs added each month'), unit: 'Nonfarm payrolls, thousands', f: F.sk, suf: 'K', series: [{ name: 'Monthly change', data: diff(d.PAYEMS), type: 'bar', c: 1, signed: true }, { name: '3-month average', data: jobs, c: 4 }], src: 'BLS' },
    { title: link('/macro/inflation/', 'PCE inflation'), unit: '% change from a year ago; the index the Fed targets', f: pct, suf: '%', refs: goal, series: [{ name: 'Core', data: yoyM(d.PCEPILFE) }, { name: 'Headline', data: yoyM(d.PCEPI), c: 2 }], src: 'BEA' },
    { title: link('/macro/labor/', 'Unemployment rate'), unit: '% of the labor force', f: pct, suf: '%', series: [{ name: 'Unemployment', data: d.UNRATE }], src: 'BLS' },
    { title: link('/macro/consumer/', 'Household income and spending'), unit: '% change from a year ago, after inflation, 3-month average', f: pct, suf: '%', trimTo: '2022-04-30', series: [{ name: 'Spending', data: yoyM(avg(real(d.PCE, d.PCEPI), 3)) }, { name: 'After-tax income', data: yoyM(avg(d.DSPIC96, 3)), c: 3 }], src: 'BEA' },
    { title: link('/macro/housing/', 'Permits and starts'), unit: 'Thousands of homes, annual rate, 3-month average', f: F.k, suf: 'K', series: [{ name: 'Permits', data: avg(d.PERMIT, 3) }, { name: 'Starts', data: avg(d.HOUST, 3), c: 2 }], src: 'Census Bureau' },
    { title: link('/macro/policy/', 'Interest rates'), unit: '%', f: F.pct(2), suf: '%', series: [{ name: 'Fed funds', data: d.DFF, c: 'ref', step: true }, { name: '2-year Treasury', data: d.DGS2, c: 4 }, { name: '10-year Treasury', data: d.DGS10, c: 1 }], src: 'Federal Reserve, Treasury' },
    { title: link('/macro/credit/', 'Corporate credit spread'), unit: 'Baa yield over the 10-year Treasury, basis points', f: F.num(0, ' bp'), dec: 0, series: [{ name: 'Baa spread', data: bp(d.BAA10Y) }], src: 'Moody\u2019s' },
    { title: link('/markets/', 'S&amp;P 500'), unit: 'Index, daily close', f: F.comma(0), dec: 0, series: [{ name: 'S&amp;P 500', data: [...d.SP500, ...live] }], src: 'S&amp;P' },
  ], { title: 'Trends' });

  // ---- cycle ----
  el('cycle').innerHTML = `<div class="dk-bar"><h2>Where the cycle stands</h2><a class="dk-bar-note" href="/macro/">Cycle summary</a></div><div class="dk-grid">${quadrantPanel(S.regimeMap, S.call)}<div id="scorecard" class="dk-span2"></div></div>`;
  scorecard('scorecard', scoreRows(S, d, hist), { short: true });
});
