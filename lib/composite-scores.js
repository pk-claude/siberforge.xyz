// Shared composite-score computations.
//
// Each dashboard page (cycle, inflation, housing, real-economy) has its own
// composite-score function. This module reimplements them as pure functions
// that take raw FRED observations and return { score, signals }, so the
// landing-page Today's Read can compute all four in one place without
// re-running each page's full DOM-rendering pipeline.

// ---------- helpers ----------

export function latestValue(s) { return s && s.length ? s[s.length - 1] : null; }

// 12-month % change from monthly index series.
export function yoyPct(series) {
  const out = [];
  for (let i = 12; i < series.length; i++) {
    const cur = series[i].value, prev = series[i - 12].value;
    if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev <= 0) continue;
    out.push({ date: series[i].date, value: (cur / prev - 1) * 100 });
  }
  return out;
}

// 6-month annualized rate of change. Used for Core CPI 6m view.
export function sixMonthAnnualized(series) {
  const out = [];
  for (let i = 6; i < series.length; i++) {
    const cur = series[i].value, prev = series[i - 6].value;
    if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev <= 0) continue;
    out.push({ date: series[i].date, value: (Math.pow(cur / prev, 2) - 1) * 100 });
  }
  return out;
}

// Sahm rule from monthly UNRATE: the 3-month average unemployment rate minus
// the lowest 3-month average of the previous 12 months (Sahm 2019). Can be
// negative when unemployment is falling. FRED's SAHMREALTIME is the same rule
// on first-release data; pages prefer that and use this for long history.
export function computeSahm(unrate) {
  const ma3 = [];
  for (let i = 2; i < unrate.length; i++) {
    ma3.push({ date: unrate[i].date, value: (unrate[i].value + unrate[i - 1].value + unrate[i - 2].value) / 3 });
  }
  const out = [];
  for (let i = 12; i < ma3.length; i++) {
    let low = Infinity;
    for (let k = i - 12; k < i; k++) low = Math.min(low, ma3[k].value);
    out.push({ date: ma3[i].date, value: ma3[i].value - low });
  }
  return out;
}

// ---------- score engine ----------
//
// Every composite is built the same way, and the specs below are the ONLY
// place the method is written down: renderMethodology() prints them, so the
// disclosure cannot drift from the code.
//
//   1. Each signal is a stationary transform of one or more FRED series
//      (a spread level, a YoY rate, a 6-month annualized rate ...).
//   2. Point-in-time: an observation only counts once it would have been
//      published (date + typical release lag <= as-of date). No look-ahead
//      in the back-casts ("1m ago", "12m ago").
//   3. Score = percentile rank of the latest value within that signal's own
//      trailing 20-year history (min 5 years), sign-aligned so that
//      100 = the most risk the panel is named for. (That holds for each INPUT.
//      The composite is an average of them; see HISTORY for its own scale.)
//   4. Composite = weighted mean of the available signals. A signal whose
//      latest print is older than its normal release cycle is flagged stale.
//
// This replaces hand-picked linear anchors (e.g. "HY OAS 200bp = 0,
// 1200bp = 100"), which were judgements with no distributional basis.

// Days from an observation's date (period start) to its release. Quarterly bank
// and household-debt series come out about two months after quarter end.
const LAG_DAYS   = { daily: 1, weekly: 8, monthly: 45, quarterly: 150, annual: 420 };
const STALE_DAYS = { daily: 10, weekly: 21, monthly: 125, quarterly: 260, annual: 550 };
const WINDOW_YEARS = 20;
const MIN_YEARS = 5;

function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function daysBetween(a, b) {
  return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000);
}
const todayIso = () => new Date().toISOString().slice(0, 10);

// Observations that would have been public on `asOf`.
export function pointInTime(arr, asOf, freq, lagDays = null) {
  if (!arr) return [];
  if (!asOf) return arr;
  const lag = lagDays ?? LAG_DAYS[freq] ?? 30;
  return arr.filter(o => addDays(o.date, lag) <= asOf);
}

// Monthly average of a daily/weekly series -> [{date:'YYYY-MM-01', value}].
export function monthlyAverage(arr) {
  const m = new Map();
  for (const o of arr || []) {
    if (!Number.isFinite(o.value)) continue;
    const k = o.date.slice(0, 7) + '-01';
    const e = m.get(k) || [0, 0]; e[0] += o.value; e[1] += 1; m.set(k, e);
  }
  return [...m.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([date, [s, n]]) => ({ date, value: s / n }));
}

// Standard normal CDF (Abramowitz-Stegun 7.1.26, |err| < 1.5e-7).
export function normCdf(x) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x / 2);
  return x >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

// NY Fed-style term-spread probit: probability of a US recession 12 months
// ahead from the monthly-average 10Y-3M spread (percentage points).
// Coefficients: Estrella & Trubin (2006), P = Phi(-0.5333 - 0.6330 * S).
export function termSpreadProbit(t10y3m) {
  return monthlyAverage(t10y3m).map(o => ({ date: o.date, value: 100 * normCdf(-0.5333 - 0.6330 * o.value) }));
}

function pctRank(values, x) {
  let below = 0, equal = 0;
  for (const v of values) { if (v < x) below++; else if (v === x) equal++; }
  return (below + 0.5 * equal) / values.length;
}

const lvl  = id => d => d[id] || [];
const yoy  = id => d => yoyPct(d[id] || []);
const ann6 = id => d => sixMonthAnnualized(d[id] || []);
const bps  = v => `${(v * 100).toFixed(0)}bp`;
const pct1 = v => `${v.toFixed(1)}%`;
const pct2 = v => `${v.toFixed(2)}%`;
const sgn1 = v => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;

// Real wage growth = average hourly earnings YoY minus HEADLINE CPI YoY, the
// deflator BLS uses in its Real Earnings release. Core CPI leaves out food and
// energy, which households pay for, so it overstates purchasing power whenever
// energy is rising.
export function realWages(d) {
  const w = yoyPct(d.CES0500000003 || []), c = new Map(yoyPct(d.CPIAUCSL || []).map(o => [o.date, o.value]));
  return w.filter(o => c.has(o.date)).map(o => ({ date: o.date, value: o.value - c.get(o.date) }));
}

// CPI shelter (rent + owners' equivalent rent + lodging). CPIHOSSL is the
// broader "housing" aggregate, which adds utilities and furnishings; it is the
// fallback only while the shelter series is absent from the snapshot.
export function shelterIndex(d) {
  return (d.CUSR0000SAH1 && d.CUSR0000SAH1.length ? d.CUSR0000SAH1 : d.CPIHOSSL) || [];
}

// sign +1: higher value = more risk. -1: lower value = more risk.
export const SPECS = {
  cycle: {
    title: 'Cycle Risk Composite', scale: 'Higher = more recession risk.',
    signals: [
      { name: 'Term-spread probit (12m ahead)', weight: 0.25, freq: 'monthly', srcFreq: 'daily', sign: +1, ids: ['T10Y3M'], build: d => termSpreadProbit(d.T10Y3M), fmt: v => `${v.toFixed(0)}%`, how: 'P = Phi(-0.533 - 0.633 x monthly-avg 10Y-3M spread)' },
      { name: 'Sahm rule (real-time)',          weight: 0.25, freq: 'monthly', sign: +1, ids: ['SAHMREALTIME'], build: lvl('SAHMREALTIME'), fmt: v => `${v.toFixed(2)}pp`, how: 'FRED SAHMREALTIME, first-release unemployment' },
      { name: 'Baa - 10Y spread',               weight: 0.20, freq: 'daily',   sign: +1, ids: ['BAA10Y'], build: lvl('BAA10Y'), fmt: bps, how: 'Moody\'s Baa corporate yield minus 10Y Treasury (history since 1986; ICE HY OAS on FRED only covers 3 years)' },
      { name: 'Chicago Fed NFCI',               weight: 0.15, freq: 'weekly',  sign: +1, ids: ['NFCI'], build: lvl('NFCI'), fmt: v => v.toFixed(2), how: 'level' },
      { name: 'Jobless claims 4wk, YoY',        weight: 0.15, freq: 'weekly',  sign: +1, ids: ['IC4WSA'], build: d => weeklyYoy(d.IC4WSA || []), fmt: sgn1, how: '4-week average initial claims vs a year earlier' },
    ],
  },
  inflation: {
    title: 'Inflation Persistence Composite', scale: 'Higher = stickier / more persistent inflation.',
    signals: [
      { name: 'Sticky-price core CPI', weight: 0.30, freq: 'monthly', sign: +1, ids: ['CORESTICKM159SFRBATL'], build: lvl('CORESTICKM159SFRBATL'), fmt: pct1, how: 'Atlanta Fed, YoY' },
      { name: '5y5y forward breakeven', weight: 0.20, freq: 'daily', sign: +1, ids: ['T5YIFR'], build: lvl('T5YIFR'), fmt: pct2, how: 'level' },
      { name: 'Core CPI 6m annualized', weight: 0.20, freq: 'monthly', sign: +1, ids: ['CPILFESL'], build: ann6('CPILFESL'), fmt: pct1, how: '6-month change, annualized' },
      { name: 'Wage growth (AHE YoY)',  weight: 0.15, freq: 'monthly', sign: +1, ids: ['CES0500000003'], build: yoy('CES0500000003'), fmt: pct1, how: 'YoY' },
      { name: 'Shelter CPI YoY',        weight: 0.15, freq: 'monthly', sign: +1, ids: ['CPIHOSSL'], prefer: ['CUSR0000SAH1'], build: d => yoyPct(shelterIndex(d)), fmt: pct1, how: 'CPI shelter index, YoY (the broader CPI housing index stands in if shelter has not loaded)' },
    ],
  },
  housing: {
    title: 'Housing Cycle Composite', scale: 'Higher = closer to contraction.',
    signals: [
      { name: 'New-home months supply',      weight: 0.25, freq: 'monthly', sign: +1, ids: ['MSACSR'], build: lvl('MSACSR'), fmt: v => `${v.toFixed(1)}mo`, how: 'Census months of supply of new houses, level (FRED carries only 13 months of the existing-home series, too short to rank)' },
      { name: 'Permits YoY',                 weight: 0.15, freq: 'monthly', sign: -1, ids: ['PERMIT'], build: yoy('PERMIT'), fmt: sgn1, how: 'YoY; lower = more risk' },
      { name: '30Y mortgage rate',           weight: 0.15, freq: 'weekly',  sign: +1, ids: ['MORTGAGE30US'], build: lvl('MORTGAGE30US'), fmt: pct2, how: 'level' },
      { name: 'Single-family starts YoY',    weight: 0.15, freq: 'monthly', sign: -1, ids: ['HOUST1F'], build: yoy('HOUST1F'), fmt: sgn1, how: 'YoY; lower = more risk' },
      { name: 'Case-Shiller HPI YoY',        weight: 0.10, freq: 'monthly', sign: -1, ids: ['CSUSHPISA'], lagDays: 90, build: yoy('CSUSHPISA'), fmt: sgn1, how: 'YoY; lower = more risk (monotone)' },
      { name: 'SF mortgage delinquency',     weight: 0.10, freq: 'quarterly', sign: +1, ids: ['DRSFRMACBS'], build: lvl('DRSFRMACBS'), fmt: pct2, how: 'level' },
      { name: 'Construction employment YoY', weight: 0.10, freq: 'monthly', sign: -1, ids: ['USCONS'], build: yoy('USCONS'), fmt: sgn1, how: 'YoY; lower = more risk' },
    ],
  },
  consumer: {
    title: 'Consumer Stress Composite', scale: 'Higher = more household stress.',
    signals: [
      { name: 'Real wage growth',        weight: 0.25, freq: 'monthly', sign: -1, ids: ['CES0500000003', 'CPIAUCSL'], build: realWages, fmt: sgn1, how: 'average hourly earnings YoY minus headline CPI YoY; lower = more stress' },
      { name: 'Personal saving rate',    weight: 0.15, freq: 'monthly', sign: -1, ids: ['PSAVERT'], lagDays: 60, build: lvl('PSAVERT'), fmt: pct1, how: 'level; lower = less cushion' },
      { name: 'Credit-card delinquency', weight: 0.20, freq: 'quarterly', sign: +1, ids: ['DRCCLACBS'], build: lvl('DRCCLACBS'), fmt: pct2, how: 'level' },
      { name: 'Jobless claims (4wk)',    weight: 0.15, freq: 'weekly', sign: +1, ids: ['IC4WSA'], build: lvl('IC4WSA'), fmt: v => `${(v / 1000).toFixed(0)}K`, how: 'level' },
      { name: 'UMich sentiment',         weight: 0.10, freq: 'monthly', sign: -1, ids: ['UMCSENT'], build: lvl('UMCSENT'), fmt: v => v.toFixed(0), how: 'level; lower = more stress' },
      { name: 'Debt service ratio',      weight: 0.15, freq: 'quarterly', sign: +1, ids: ['TDSP'], build: lvl('TDSP'), fmt: pct1, how: 'level' },
    ],
  },
  credit: {
    title: 'Credit & Liquidity Composite', scale: 'Higher = tighter financial conditions / more credit stress.',
    signals: [
      { name: 'Chicago Fed NFCI',  weight: 0.25, freq: 'weekly', sign: +1, ids: ['NFCI'], build: lvl('NFCI'), fmt: v => v.toFixed(2), how: 'level' },
      { name: 'Adjusted NFCI',     weight: 0.15, freq: 'weekly', sign: +1, ids: ['ANFCI'], build: lvl('ANFCI'), fmt: v => v.toFixed(2), how: 'level, net of the cycle' },
      { name: 'Baa - 10Y spread',  weight: 0.25, freq: 'daily',  sign: +1, ids: ['BAA10Y'], build: lvl('BAA10Y'), fmt: bps, how: 'Moody\'s Baa minus 10Y Treasury' },
      { name: 'Aaa - 10Y spread',  weight: 0.10, freq: 'daily',  sign: +1, ids: ['AAA10Y'], build: lvl('AAA10Y'), fmt: bps, how: 'Moody\'s Aaa minus 10Y Treasury' },
      { name: '10Y-3M curve',      weight: 0.10, freq: 'daily',  sign: -1, ids: ['T10Y3M'], build: lvl('T10Y3M'), fmt: bps, how: 'level; more inverted = tighter' },
      { name: '10Y real yield',    weight: 0.15, freq: 'daily',  sign: +1, ids: ['DFII10'], build: lvl('DFII10'), fmt: pct2, how: 'TIPS yield (since 2003)' },
    ],
  },
  labor: {
    title: 'Labor Market Composite', scale: 'Higher = weaker labor market.',
    signals: [
      { name: 'Unemployment rate',       weight: 0.20, freq: 'monthly', sign: +1, ids: ['UNRATE'], build: lvl('UNRATE'), fmt: pct1, how: 'level' },
      { name: 'Sahm rule (real-time)',   weight: 0.20, freq: 'monthly', sign: +1, ids: ['SAHMREALTIME'], build: lvl('SAHMREALTIME'), fmt: v => `${v.toFixed(2)}pp`, how: 'FRED SAHMREALTIME' },
      { name: 'Initial claims (4wk MA)', weight: 0.20, freq: 'weekly',  sign: +1, ids: ['IC4WSA'], build: lvl('IC4WSA'), fmt: v => `${(v / 1000).toFixed(0)}K`, how: 'level' },
      { name: 'Payrolls 6m annualized',  weight: 0.20, freq: 'monthly', sign: -1, ids: ['PAYEMS'], build: ann6('PAYEMS'), fmt: sgn1, how: '6-month change, annualized; lower = weaker' },
      { name: 'Wage growth (AHE YoY)',   weight: 0.20, freq: 'monthly', sign: -1, ids: ['CES0500000003'], build: yoy('CES0500000003'), fmt: sgn1, how: 'YoY; lower = more slack' },
    ],
  },
};

function weeklyYoy(arr) {
  const out = [];
  for (let i = 52; i < arr.length; i++) {
    const cur = arr[i].value, prev = arr[i - 52].value;
    if (Number.isFinite(cur) && Number.isFinite(prev) && prev > 0) out.push({ date: arr[i].date, value: (cur / prev - 1) * 100 });
  }
  return out;
}

// Series ids a composite needs -- callers use this to know what to fetch.
// `ids` are required (and must be in the snapshot); `prefer` are better
// substitutes used when they have loaded. `required: true` returns ids only.
export function seriesFor(kind, { required = false } = {}) {
  return [...new Set((SPECS[kind]?.signals || []).flatMap(s => required ? s.ids : [...s.ids, ...(s.prefer || [])]))];
}

function scoreSignal(spec, data, asOf) {
  // Point-in-time inputs, then the transform.
  const pit = {};
  for (const id of [...spec.ids, ...(spec.prefer || [])]) pit[id] = pointInTime(data[id], asOf, spec.srcFreq || spec.freq, spec.lagDays);
  const series = spec.build(pit).filter(o => Number.isFinite(o.value));
  if (!series.length) return null;
  const last = series[series.length - 1];
  const from = addDays(last.date, -Math.round(WINDOW_YEARS * 365.25));
  const hist = series.filter(o => o.date >= from).map(o => o.value);
  const spanYears = daysBetween(series[0].date, last.date) / 365.25;
  if (spanYears < MIN_YEARS) return null;
  const p = pctRank(hist, last.value);
  const risk = spec.sign > 0 ? p : 1 - p;
  const ref = asOf || todayIso();
  return {
    name: spec.name, weight: spec.weight, score: 100 * risk,
    raw: spec.fmt(last.value), value: last.value, date: last.date,
    stale: daysBetween(last.date, ref) > (STALE_DAYS[spec.freq] ?? 90),
    windowYears: Math.min(WINDOW_YEARS, spanYears),
  };
}

// Generic composite. `asOf` (YYYY-MM-DD) back-casts point-in-time.
export function computeComposite(kind, data, asOf = null) {
  const spec = SPECS[kind];
  if (!spec) return null;
  const signals = spec.signals.map(s => scoreSignal(s, data || {}, asOf)).filter(Boolean);
  if (!signals.length) return null;
  const totalW = signals.reduce((a, x) => a + x.weight, 0);
  const score = signals.reduce((a, x) => a + x.score * x.weight, 0) / totalW;
  return { score, signals, cutoff: asOf, coverage: totalW, stale: signals.filter(x => x.stale).map(x => x.name) };
}

export const computeCycleScore     = (d, c = null) => computeComposite('cycle', d, c);
export const computeInflationScore = (d, c = null) => computeComposite('inflation', d, c);
export const computeHousingScore   = (d, c = null) => computeComposite('housing', d, c);
export const computeConsumerScore  = (d, c = null) => computeComposite('consumer', d, c);
export const computeCreditScore    = (d, c = null) => computeComposite('credit', d, c);
export const computeLaborScore     = (d, c = null) => computeComposite('labor', d, c);

// Back-compat: METHODOLOGY is derived from SPECS, never hand-copied.
export const METHODOLOGY = Object.fromEntries(Object.entries(SPECS).map(([k, v]) => [k, v]));

export function renderMethodology(host, kind) {
  if (!host) return;
  const m = SPECS[kind];
  if (!m) return;
  const rows = m.signals.map(s =>
    '<tr><th>' + s.name + '</th><td>' + (s.weight * 100).toFixed(0) + '%</td><td>' +
    (s.sign > 0 ? 'higher = more risk' : 'lower = more risk') + '</td><td>' + s.how + '</td></tr>').join('');
  const el = document.createElement('details');
  el.className = 'sf-method';
  el.innerHTML =
    '<summary>How this score is built</summary>' +
    '<div class="sf-method-body">' +
      '<p>' + m.scale + ' Each signal is scored as its percentile within its own trailing ' + WINDOW_YEARS +
      '-year history (minimum ' + MIN_YEARS + ' years), direction-aligned so 100 = most risk; the composite is the weighted mean. ' +
      'Inputs are point-in-time: a print counts only once it would have been published, so the "1m / 12m ago" readings use only data public then (revisions excepted: FRED serves the latest vintage).</p>' +
      '<table><thead><tr><th>Signal</th><th>Weight</th><th>Direction</th><th>Transform</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<p style="margin-top:8px">The words beside the score (Low, Below average, Average, Elevated, High) are quintiles of this score&rsquo;s own month-end history since ' + (HISTORY[kind] ? HISTORY[kind].since : '2003') + '. They are not fixed cuts of the 0&ndash;100 scale: an average of percentiles bunches toward 50, so a reading in the 60s can already be in the top fifth. Weights are judgemental and equal-ish by design; they are not fitted to past recessions, which avoids overfitting a sample of four. Several inputs appear in more than one score (NFCI, the Baa spread, jobless claims, wage growth), so the six scores are not six independent readings.</p>' +
    '</div>';
  host.appendChild(el);
}

// ---------------------------------------------------------------------------
// Bands (Dec 2026).
//
// A weighted mean of percentiles is not itself a percentile: averaging pulls
// it toward 50. The old fixed cuts (25 / 45 / 65 / 80) therefore lied in both
// directions -- the cycle score sat at or above 80 in only 3% of months, and
// a consumer score of 57 was labelled "Mixed" although it was higher than 98%
// of that score's own history. The old names also claimed things a level
// cannot know ("Late Expansion", "Accelerating"), and "Tight" meant good on
// the labor score and bad on the credit score.
//
// So: one set of level words for all six scores, cut at the 20th / 40th /
// 60th / 80th percentile of each score's OWN month-end back-cast history.
// HISTORY holds that distribution (every 5th percentile, 0..100). It is
// generated by `node scripts/score-bands.mjs` and scripts/test/score-bands.mjs
// fails when it drifts from the data.
// ---------------------------------------------------------------------------
// Median absolute 3-month change of each score, in points: moves smaller than
// this are routine and are not narrated as a change.
export const NOISE_3M = { cycle: 5, inflation: 4, housing: 5, consumer: 4, credit: 5, labor: 5 };

export const HISTORY = {
  cycle:     { since: 2003, q: [20, 25, 29, 32, 37, 40, 42, 44, 47, 49, 51, 53, 55, 57, 59, 62, 64, 68, 72, 77, 88] },
  inflation: { since: 2012, q: [20, 28, 32, 34, 35, 37, 41, 45, 50, 54, 58, 60, 63, 65, 68, 74, 77, 81, 85, 88, 94] },
  housing:   { since: 2003, q: [8, 19, 23, 27, 33, 36, 38, 40, 42, 46, 48, 51, 56, 60, 64, 67, 70, 71, 74, 83, 88] },
  consumer:  { since: 2012, q: [11, 14, 16, 19, 21, 24, 26, 27, 29, 29, 31, 32, 34, 36, 38, 39, 42, 47, 49, 53, 62] },
  credit:    { since: 2008, q: [18, 24, 29, 32, 35, 37, 40, 41, 43, 45, 47, 49, 52, 55, 58, 60, 62, 66, 71, 77, 91] },
  labor:     { since: 2012, q: [4, 11, 17, 19, 22, 24, 26, 27, 29, 31, 33, 36, 38, 42, 45, 46, 48, 50, 54, 61, 80] },
};

// Where a score sits in its own history: 0..100 (share of past months below it).
export function ownPercentile(kind, score) {
  const h = HISTORY[kind];
  if (!h || score == null || !Number.isFinite(score)) return null;
  const q = h.q;
  if (score <= q[0]) return 0;
  if (score >= q[q.length - 1]) return 100;
  for (let i = 1; i < q.length; i++) {
    if (score <= q[i]) {
      const span = q[i] - q[i - 1];
      return 5 * (i - 1) + (span > 0 ? 5 * (score - q[i - 1]) / span : 5);
    }
  }
  return 100;
}

const BAND_WORDS = [
  { max: 20,  label: 'Low',           color: '#3ecf8e' },
  { max: 40,  label: 'Below average', color: '#5a9cff' },
  { max: 60,  label: 'Average',       color: '#b8c1cc' },
  { max: 80,  label: 'Elevated',      color: '#f7a700' },
  { max: 101, label: 'High',          color: '#ef4f5a' },
];

// { label, color, pct, since }: the level word, and the own-history percentile behind it.
export function phaseFor(kind, score) {
  const pct = ownPercentile(kind, score);
  if (pct == null) return { label: '—', color: '#8a94a3', pct: null, since: null };
  const b = BAND_WORDS.find(x => pct < x.max) || BAND_WORDS[BAND_WORDS.length - 1];
  return { label: b.label, color: b.color, pct, since: HISTORY[kind].since };
}

// "higher than 57% of months since 2003" -- the sentence that gives a score meaning.
export function ownHistoryText(kind, score) {
  const ph = phaseFor(kind, score);
  if (ph.pct == null) return '';
  const p = Math.round(ph.pct);
  return p <= 1 ? `the lowest readings since ${ph.since}` : p >= 99 ? `the highest readings since ${ph.since}` : `higher than ${p}% of months since ${ph.since}`;
}

// Spread of the inputs behind a score. 48 from inputs at {4, 100} and 48 from
// inputs at {45, 50} are different facts; this says which one it is.
export function inputSpread(result) {
  if (!result || !result.signals || result.signals.length < 2) return null;
  const s = result.signals.map(x => x.score);
  const lo = Math.min(...s), hi = Math.max(...s);
  return { lo, hi, split: hi - lo >= 70 };
}

// 1 -> "1st", 22 -> "22nd", 113 -> "113th".
export function ordinal(n) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return '—';
  const m = Math.abs(v) % 100, t = m % 10;
  const suf = (m >= 11 && m <= 13) ? 'th' : t === 1 ? 'st' : t === 2 ? 'nd' : t === 3 ? 'rd' : 'th';
  return v + suf;
}

// One factual paragraph about a composite, built only from its own inputs:
// the level, which inputs push it up or hold it down, how it moved over three
// months, and what is stale. It replaces score-band boilerplate that asserted
// things the data on the page did not show.
export function synthesisHtml(kind, data, result = null) {
  const spec = SPECS[kind];
  const r = result || computeComposite(kind, data);
  if (!spec || !r) return '';
  const phase = phaseFor(kind, r.score);
  const item = s => `${s.name} (${s.raw}, ${ordinal(s.score)} pct)`;
  const sorted = [...r.signals].sort((a, b) => b.score - a.score);
  const up = sorted.filter(s => s.score >= 60).slice(0, 3);
  const down = sorted.filter(s => s.score <= 40).reverse().slice(0, 3);
  const parts = [];
  const sp = inputSpread(r);
  parts.push(`${spec.title} reads <strong style="color:${phase.color}">${r.score.toFixed(0)}/100 (${phase.label.toLowerCase()}: ${ownHistoryText(kind, r.score)})</strong>. ` +
    `Each input is ranked against its own last ${WINDOW_YEARS} years, where the 100th percentile is the most risk; the score is their weighted average.` +
    (sp && sp.split ? ` <strong>The inputs disagree</strong>: they run from the ${ordinal(sp.lo)} to the ${ordinal(sp.hi)} percentile, so the average hides more than it shows.` : ''));
  parts.push(up.length
    ? `Pushing it up: ${up.map(item).join('; ')}.`
    : 'No input sits above the 60th percentile of risk.');
  parts.push(down.length
    ? `Holding it down: ${down.map(item).join('; ')}.`
    : 'No input sits below the 40th percentile of risk.');
  const d3 = new Date(); d3.setUTCDate(d3.getUTCDate() - 91);
  const prev = computeComposite(kind, data, d3.toISOString().slice(0, 10));
  if (prev) {
    // Difference of the rounded scores, so the sentence agrees with the numbers shown.
    const delta = Math.round(r.score) - Math.round(prev.score);
    const was = new Map(prev.signals.map(s => [s.name, s.score]));
    const mover = r.signals.filter(s => was.has(s.name))
      .map(s => ({ s, d: s.score - was.get(s.name) }))
      .sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
    let t = Math.abs(delta) < NOISE_3M[kind]
      ? `Little changed from ${prev.score.toFixed(0)} three months ago.`
      : `${delta > 0 ? 'Up' : 'Down'} ${Math.abs(delta).toFixed(0)} points from ${prev.score.toFixed(0)} three months ago.`;
    if (mover && Math.abs(mover.d) >= 5) {
      t += ` Largest move: ${mover.s.name}, ${mover.d > 0 ? 'up' : 'down'} ${Math.abs(mover.d).toFixed(0)} percentile points to ${mover.s.raw}.`;
    }
    parts.push(t);
  }
  if (r.stale && r.stale.length) parts.push(`Awaiting a new print: ${r.stale.join(', ')}.`);
  return parts.join(' ');
}

// One line for the page header: the score, its phase, how it moved in three
// months and the input that is furthest into risk territory.
export function headerHtml(kind, data, result = null) {
  const spec = SPECS[kind];
  const r = result || computeComposite(kind, data);
  if (!spec || !r) return 'Score unavailable: the inputs did not load.';
  const phase = phaseFor(kind, r.score);
  const d3 = new Date(); d3.setUTCDate(d3.getUTCDate() - 91);
  const prev = computeComposite(kind, data, d3.toISOString().slice(0, 10));
  const delta = prev ? Math.round(r.score) - Math.round(prev.score) : null;
  const top = [...r.signals].sort((a, b) => b.score - a.score)[0];
  const low = [...r.signals].sort((a, b) => a.score - b.score)[0];
  return `${spec.title} reads <strong style="color:${phase.color}">${r.score.toFixed(0)}/100, ${phase.label.toLowerCase()}</strong> (${ownHistoryText(kind, r.score)})` +
    (delta == null ? '. ' : Math.abs(delta) < NOISE_3M[kind] ? ', little changed in three months. ' : `, ${delta > 0 ? 'up' : 'down'} ${Math.abs(delta)} points in three months. `) +
    (top ? `Furthest into risk: ${top.name} (${top.raw}, ${ordinal(top.score)} percentile). ` : '') +
    (low && low !== top ? `Least: ${low.name} (${low.raw}, ${ordinal(low.score)}).` : '');
}
