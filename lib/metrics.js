// metrics.js -- the headline indicators, defined once (ES module, no DOM).
//
// The overview scoreboard, the All indicators table and the number strips on
// the topic pages all read from here, so a number, its unit and its label
// cannot differ from one page to another.
//
//   name   what a reader calls it
//   unit   what the number is, in words (shown under the name or in a tooltip)
//   ids    FRED series the calculation needs; ids[0] is the one that is released
//   build  (data) -> [{date, value}], oldest first
//   f      format a value         df   format a change
//   freq   D daily, W weekly, M monthly, Q quarterly
//   rel    release name in the calendar (data/fred/releases.json `short`)
//   page   where the detail is    src  who publishes it
import { yoy, combine, last, at, addDays } from './sf-kit.js';
import { realWages, shelterIndex } from './composite-scores.js';

// ---------- number formats (a real minus sign, never a hyphen) ----------
const M = '\u2212';
const neg = s => String(s).replace(/^-/, M);
const fix = (v, d) => { const s = v.toFixed(d); return neg(/^-0(\.0+)?$/.test(s) ? s.slice(1) : s); };
const plus = (v, d) => { const s = fix(v, d); return v > 0 && Number(v.toFixed(d)) !== 0 ? '+' + s : s; };
// Each format carries `dec`, the decimals it shows (in the metric's own units),
// so a change can be taken between the two numbers the reader sees.
const mk = (dec, fn) => Object.assign(v => (Number.isFinite(v) ? fn(v) : '\u2014'), { dec });
const group = (v, d) => neg(v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
export const F = {
  num: (d, suffix = '') => mk(d, v => fix(v, d) + suffix),
  pct: d => mk(d, v => fix(v, d) + '%'),
  spct: d => mk(d, v => plus(v, d) + '%'),
  chg: d => mk(d, v => plus(v, d)),
  pp: d => mk(d, v => plus(v, d) + ' pp'),
  bp: mk(2, v => fix(v * 100, 0) + ' bp'),           // from percentage points
  sbp: mk(2, v => plus(v * 100, 0) + ' bp'),
  k: mk(0, v => group(Math.round(v), 0) + 'K'),
  sk: mk(0, v => (Math.round(v) > 0 ? '+' : '') + group(Math.round(v), 0) + 'K'),
  usd: d => mk(d, v => (v < 0 ? M : '') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })),
  comma: d => mk(d, v => group(v, d)),
  bn: d => mk(d, v => '$' + group(v, d) + 'B'),
};

// ---------- transforms ----------
export const lvl = (a, k = 1) => (a || []).map(o => ({ date: o.date, value: o.value * k }));
export const diff = (a, n = 1) => { const o = []; for (let i = n; i < (a || []).length; i++) o.push({ date: a[i].date, value: a[i].value - a[i - n].value }); return o; };
// Growth over n observations at an annual rate; `per` = observations a year.
export const annualized = (a, n, per = 12) => { const o = []; for (let i = n; i < (a || []).length; i++) { const p = a[i - n].value; if (p > 0) o.push({ date: a[i].date, value: (Math.pow(a[i].value / p, per / n) - 1) * 100 }); } return o; };
export const avg = (a, n) => { const o = []; let s = 0; for (let i = 0; i < (a || []).length; i++) { s += a[i].value; if (i >= n) s -= a[i - n].value; if (i >= n - 1) o.push({ date: a[i].date, value: s / n }); } return o; };
export const real = (nominal, prices) => combine(nominal || [], prices || [], (x, p) => x / p * 100);
export const yoyM = a => yoy(a || [], 12);
export const yoyQ = a => yoy(a || [], 4);

export const m = (name, unit, ids, build, f, df, freq, rel, page, src) => ({ name, unit, ids, build, f, df, freq, rel, page, src });
const CPI = 'BLS', BEA = 'BEA', CB = 'Census Bureau', FED = 'Federal Reserve';

export const METRICS = {
  // ---- growth ----
  gdp:      m('Real GDP', '% change from the prior quarter, annual rate', ['GDPC1'], d => annualized(d.GDPC1, 1, 4), F.pct(1), F.pp(1), 'Q', 'GDP', '/macro/growth/', BEA),
  gdpYoy:   m('Real GDP, year over year', '% change from a year ago', ['GDPC1'], d => yoyQ(d.GDPC1), F.pct(1), F.pp(1), 'Q', 'GDP', '/macro/growth/', BEA),
  gdpnow:   m('GDPNow estimate', 'Atlanta Fed estimate of the current quarter, annual rate', ['GDPNOW'], d => lvl(d.GDPNOW), F.pct(1), F.pp(1), 'Q', null, '/macro/growth/', 'Atlanta Fed'),
  indpro:   m('Industrial production', '% change from a year ago', ['INDPRO'], d => yoyM(d.INDPRO), F.pct(1), F.pp(1), 'M', 'Ind. Production', '/macro/growth/', FED),
  retail:   m('Real retail sales', '% change from a year ago, after inflation', ['RRSFS'], d => yoyM(d.RRSFS), F.pct(1), F.pp(1), 'M', 'Retail Sales', '/macro/growth/', 'St. Louis Fed'),
  cfnai:    m('Chicago Fed activity index', '85 indicators, 3-month average; 0 = trend growth, below \u22120.7 = recession likely', ['CFNAIMA3'], d => lvl(d.CFNAIMA3), F.num(2), F.chg(2), 'M', null, '/macro/growth/', 'Chicago Fed'),
  empire:   m('Empire State factory survey', 'New York manufacturers, net % reporting improvement', ['GACDISA066MSFRBNY'], d => lvl(d.GACDISA066MSFRBNY), F.num(1), F.chg(1), 'M', 'Empire State', '/macro/growth/', 'New York Fed'),
  // ---- labor ----
  payrolls: m('Nonfarm payrolls', 'Monthly change, thousands of jobs', ['PAYEMS'], d => diff(d.PAYEMS), F.sk, F.sk, 'M', 'Employment', '/macro/labor/', CPI),
  payrolls3:m('Payrolls, 3-month average', 'Average monthly change, thousands of jobs', ['PAYEMS'], d => avg(diff(d.PAYEMS), 3), F.sk, F.sk, 'M', 'Employment', '/macro/labor/', CPI),
  unrate:   m('Unemployment rate', '% of the labor force', ['UNRATE'], d => lvl(d.UNRATE), F.pct(1), F.pp(1), 'M', 'Employment', '/macro/labor/', CPI),
  claims:   m('Initial jobless claims', '4-week average', ['IC4WSA'], d => lvl(d.IC4WSA, 1e-3), F.k, F.sk, 'W', 'Jobless Claims', '/macro/labor/', 'Labor Dept.'),
  openings: m('Job openings', 'Millions (JOLTS)', ['JTSJOL'], d => lvl(d.JTSJOL, 1e-3), F.num(1, 'M'), F.chg(1), 'M', 'JOLTS', '/macro/labor/', CPI),
  wages:    m('Average hourly earnings', '% change from a year ago', ['CES0500000003'], d => yoyM(d.CES0500000003), F.pct(1), F.pp(1), 'M', 'Employment', '/macro/labor/', CPI),
  realwages:m('Real wages', 'Hourly earnings growth minus CPI inflation, points', ['CES0500000003', 'CPIAUCSL'], d => realWages(d), F.spct(1), F.pp(1), 'M', 'CPI', '/macro/labor/', CPI),
  particip: m('Participation rate', '% of adults working or looking', ['CIVPART'], d => lvl(d.CIVPART), F.pct(1), F.pp(1), 'M', 'Employment', '/macro/labor/', CPI),
  sahm:     m('Sahm rule', 'Rise in the 3-month jobless rate from its 12-month low; 0.50 = recession signal', ['SAHMREALTIME'], d => lvl(d.SAHMREALTIME), F.num(2), F.chg(2), 'M', 'Employment', '/macro/cycle/', 'St. Louis Fed'),
  // ---- inflation ----
  cpi:      m('CPI inflation', '% change from a year ago', ['CPIAUCSL'], d => yoyM(d.CPIAUCSL), F.pct(1), F.pp(1), 'M', 'CPI', '/macro/inflation/', CPI),
  corecpi:  m('Core CPI inflation', '% change from a year ago, excluding food and energy', ['CPILFESL'], d => yoyM(d.CPILFESL), F.pct(1), F.pp(1), 'M', 'CPI', '/macro/inflation/', CPI),
  pce:      m('PCE inflation', '% change from a year ago; the Fed targets 2%', ['PCEPI'], d => yoyM(d.PCEPI), F.pct(1), F.pp(1), 'M', 'PCE', '/macro/inflation/', BEA),
  corepce:  m('Core PCE inflation', '% change from a year ago; the Fed\u2019s guide to the trend', ['PCEPILFE'], d => yoyM(d.PCEPILFE), F.pct(1), F.pp(1), 'M', 'PCE', '/macro/inflation/', BEA),
  corepce3: m('Core PCE, 3-month pace', '3-month change at an annual rate', ['PCEPILFE'], d => annualized(d.PCEPILFE, 3), F.pct(1), F.pp(1), 'M', 'PCE', '/macro/inflation/', BEA),
  sticky:   m('Sticky-price core CPI', '% change from a year ago; prices that change rarely', ['CORESTICKM159SFRBATL'], d => lvl(d.CORESTICKM159SFRBATL), F.pct(1), F.pp(1), 'M', 'Sticky CPI', '/macro/inflation/', 'Atlanta Fed'),
  shelter:  m('Shelter CPI', '% change from a year ago', ['CUSR0000SAH1'], d => yoyM(shelterIndex(d)), F.pct(1), F.pp(1), 'M', 'CPI', '/macro/inflation/', CPI),
  fwd5y5y:  m('5y5y expected inflation', 'Bond-market rate for years 5 to 10', ['T5YIFR'], d => lvl(d.T5YIFR), F.pct(2), F.sbp, 'D', null, '/macro/inflation/', FED),
  mich:     m('Expected inflation, households', 'Next 12 months, Michigan survey median', ['MICH'], d => lvl(d.MICH), F.pct(1), F.pp(1), 'M', null, '/macro/inflation/', 'Univ. of Michigan'),
  // ---- consumer ----
  spending: m('Real consumer spending', '% change from a year ago, after inflation', ['PCE', 'PCEPI'], d => yoyM(real(d.PCE, d.PCEPI)), F.pct(1), F.pp(1), 'M', 'PCE', '/macro/consumer/', BEA),
  income:   m('Real disposable income', '% change from a year ago, after inflation and taxes', ['DSPIC96'], d => yoyM(d.DSPIC96), F.pct(1), F.pp(1), 'M', 'PCE', '/macro/consumer/', BEA),
  saving:   m('Personal saving rate', '% of after-tax income', ['PSAVERT'], d => lvl(d.PSAVERT), F.pct(1), F.pp(1), 'M', 'PCE', '/macro/consumer/', BEA),
  sentiment:m('Consumer sentiment', 'Michigan index, 1966 = 100', ['UMCSENT'], d => lvl(d.UMCSENT), F.num(1), F.chg(1), 'M', null, '/macro/consumer/', 'Univ. of Michigan'),
  ccdelinq: m('Credit-card delinquency', '% of card balances 30+ days late', ['DRCCLACBS'], d => lvl(d.DRCCLACBS), F.pct(2), F.pp(2), 'Q', 'CC Delinquency', '/macro/consumer/', FED),
  debtserv: m('Debt service ratio', 'Required debt payments, % of after-tax income', ['TDSP'], d => lvl(d.TDSP), F.pct(1), F.pp(1), 'Q', null, '/macro/consumer/', FED),
  // ---- housing ----
  mortgage: m('30-year mortgage rate', 'Freddie Mac weekly average', ['MORTGAGE30US'], d => lvl(d.MORTGAGE30US), F.pct(2), F.sbp, 'W', 'Mortgage Rates', '/macro/housing/', 'Freddie Mac'),
  starts:   m('Housing starts', 'Thousands, annual rate', ['HOUST'], d => lvl(d.HOUST), F.k, F.sk, 'M', 'Housing Starts', '/macro/housing/', CB),
  permits:  m('Building permits', 'Thousands, annual rate', ['PERMIT'], d => lvl(d.PERMIT), F.k, F.sk, 'M', 'Housing Starts', '/macro/housing/', CB),
  existing: m('Existing home sales', 'Millions, annual rate', ['EXHOSLUSM495S'], d => lvl(d.EXHOSLUSM495S, 1e-6), F.num(2, 'M'), F.chg(2), 'M', 'Existing Sales', '/macro/housing/', 'NAR'),
  newhomes: m('New home sales', 'Thousands, annual rate', ['HSN1F'], d => lvl(d.HSN1F), F.k, F.sk, 'M', 'New Home Sales', '/macro/housing/', CB),
  prices:   m('Home prices', 'Case-Shiller national index, % change from a year ago', ['CSUSHPISA'], d => yoyM(d.CSUSHPISA), F.pct(1), F.pp(1), 'M', 'Case-Shiller', '/macro/housing/', 'S&P Cotality'),
  supply:   m('New-home supply', 'Months to sell the homes on the market', ['MSACSR'], d => lvl(d.MSACSR), F.num(1, ' mo'), F.chg(1), 'M', 'New Home Sales', '/macro/housing/', CB),
  // ---- policy, rates, credit ----
  fedfunds: m('Fed funds rate', 'Effective rate', ['DFF'], d => lvl(d.DFF), F.pct(2), F.sbp, 'D', null, '/macro/policy/', FED),
  y2:       m('2-year Treasury', 'Yield', ['DGS2'], d => lvl(d.DGS2), F.pct(2), F.sbp, 'D', null, '/macro/policy/', 'Treasury'),
  y10:      m('10-year Treasury', 'Yield', ['DGS10'], d => lvl(d.DGS10), F.pct(2), F.sbp, 'D', null, '/macro/policy/', 'Treasury'),
  y30:      m('30-year Treasury', 'Yield', ['DGS30'], d => lvl(d.DGS30), F.pct(2), F.sbp, 'D', null, '/macro/policy/', 'Treasury'),
  real10:   m('10-year real yield', 'Inflation-protected Treasury yield', ['DFII10'], d => lvl(d.DFII10), F.pct(2), F.sbp, 'D', null, '/macro/policy/', 'Treasury'),
  curve210: m('2s10s curve', '10-year minus 2-year yield', ['T10Y2Y'], d => lvl(d.T10Y2Y), F.bp, F.sbp, 'D', null, '/macro/policy/', 'Treasury'),
  curve310: m('3m10y curve', '10-year minus 3-month yield', ['T10Y3M'], d => lvl(d.T10Y3M), F.bp, F.sbp, 'D', null, '/macro/cycle/', 'Treasury'),
  baa:      m('Baa corporate spread', 'Yield over the 10-year Treasury', ['BAA10Y'], d => lvl(d.BAA10Y), F.bp, F.sbp, 'D', null, '/macro/credit/', 'Moody\u2019s'),
  hy:       m('High-yield spread', 'ICE BofA index, over Treasuries', ['BAMLH0A0HYM2'], d => lvl(d.BAMLH0A0HYM2), F.bp, F.sbp, 'D', null, '/macro/credit/', 'ICE BofA'),
  ig:       m('Investment-grade spread', 'ICE BofA index, over Treasuries', ['BAMLC0A0CM'], d => lvl(d.BAMLC0A0CM), F.bp, F.sbp, 'D', null, '/macro/credit/', 'ICE BofA'),
  nfci:     m('Financial conditions', 'Chicago Fed NFCI; 0 = average since 1971, above 0 = tighter', ['NFCI'], d => lvl(d.NFCI), F.num(2), F.chg(2), 'W', null, '/macro/credit/', 'Chicago Fed'),
  // ---- markets ----
  spx:      m('S&P 500', 'Index', ['SP500'], d => lvl(d.SP500), F.comma(0), null, 'D', null, '/markets/', 'S&P'),
  vix:      m('VIX', 'Expected S&P 500 volatility', ['VIXCLS'], d => lvl(d.VIXCLS), F.num(1), F.chg(1), 'D', null, '/markets/', 'Cboe'),
  wti:      m('WTI oil, spot', 'Dollars a barrel', ['DCOILWTICO'], d => lvl(d.DCOILWTICO), F.usd(2), null, 'D', null, '/markets/global/', 'EIA'),
  dollar:   m('Dollar, broad', 'Trade-weighted index, 2006 = 100', ['DTWEXBGS'], d => lvl(d.DTWEXBGS), F.num(1), null, 'D', null, '/markets/global/', FED),
};
// One or two words for the unit, for tables where the full text does not fit.
const SHORT = {
  gdp: 'Quarterly, annual rate', gdpnow: 'Current quarter, annual rate', cfnai: '3-month average, 0 = trend', empire: 'Net % improving',
  payrolls: 'Monthly change', payrolls3: 'Monthly change', unrate: '% of labor force', claims: '4-week average', openings: 'JOLTS', realwages: 'Pay growth minus CPI',
  particip: '% of adults', sahm: '0.50 = signal', corepce3: 'Annual rate', fwd5y5y: 'Bond market, years 5 to 10', mich: 'Next 12 months', saving: '% of income',
  sentiment: 'Michigan index', ccdelinq: '% of balances', debtserv: '% of income', mortgage: 'Freddie Mac', starts: 'Annual rate', permits: 'Annual rate', existing: 'Annual rate',
  newhomes: 'Annual rate', supply: 'Months of sales', fedfunds: 'Effective', real10: 'TIPS', curve210: '10y minus 2y', curve310: '10y minus 3m', baa: 'Over 10-year', hy: 'Over Treasuries',
  ig: 'Over Treasuries', nfci: 'NFCI, 0 = average',
};
// Adds indicators to METRICS. A section with its own (supply/metrics.js) calls this too.
export function addMetrics(defs, shorts = {}) {
  Object.entries(defs).forEach(([k, mt]) => { METRICS[k] = Object.assign(mt, { id: k, short: shorts[k] || (mt.unit.startsWith('% change from a year ago') || k === 'prices' ? 'Year over year' : mt.unit) }); });
}
addMetrics(METRICS, SHORT);

export const seriesOf = ids => [...new Set(ids.flatMap(i => METRICS[i].ids))];

// Everything a table row or a number tile shows about one metric.
export function reading(id, data, { rangeYears = 10 } = {}) {
  const mt = METRICS[id], s = mt.build(data).filter(o => Number.isFinite(o.value));
  const l = last(s); if (!l) return null;
  // Daily series: "prior" is a week earlier, so a table of mixed frequencies
  // does not compare one day of a yield with one month of payrolls.
  const p = mt.freq === 'D' ? at(s, addDays(l.date, -7)) : s[s.length - 2] || null;
  const y = at(s, addDays(l.date, -364)), gap = y ? (Date.parse(l.date) - Date.parse(y.date)) / 864e5 : 0;
  const from = addDays(l.date, -Math.round(rangeYears * 365.25)), h = s.filter(o => o.date >= from).map(o => o.value);
  // From the rounded figures, so 2.8% to 2.9% never reads as a change of 0.2.
  const round = v => { const k = 10 ** (mt.f.dec ?? 2); return Math.round(v * k) / k; };
  let below = 0, eq = 0; h.forEach(v => { if (v < l.value) below++; else if (v === l.value) eq++; });
  return { metric: mt, series: s, last: l, prior: p, yearAgo: y && gap < 420 ? y : null, change: p ? round(l.value) - round(p.value) : null,
    pct: Math.round(100 * (below + 0.5 * eq) / h.length), lo: Math.min(...h), hi: Math.max(...h), rangeFrom: s[0].date > from ? s[0].date : from };
}

// "Nov 2026", "Q3 2026", "week of Dec 12" or "Dec 21", by frequency.
export function period(freq, iso) {
  const dt = new Date(iso + 'T00:00:00Z'), o = x => dt.toLocaleDateString('en-US', { ...x, timeZone: 'UTC' });
  if (freq === 'Q') return `Q${Math.floor(dt.getUTCMonth() / 3) + 1} ${dt.getUTCFullYear()}`;
  if (freq === 'M') return o({ month: 'short', year: 'numeric' });
  return (freq === 'W' ? 'Wk of ' : '') + o({ month: 'short', day: 'numeric' });
}
