// Regime classifier.
//
// Pure module — no DOM, no fetch. Inputs are FRED-shape arrays of
// { date: 'YYYY-MM-DD', value: number }. Output is a Map<YYYY-MM, {regime, ...}>.
//
// Methodology (chosen by user, see ../../../_archive/macro_dashboard_redesign.md):
//   X-axis (growth)    = composite z-score of three 6m-annualized growth measures:
//                          INDPRO   (industrial production, monthly)
//                          PAYEMS   (nonfarm payrolls, monthly)
//                          RRSFS    (real retail sales, monthly)
//                        Each series is converted to 6m annualized rate-of-change,
//                        then robust-z-scored (median/MAD) on a trailing 120-month window. The
//                        three component z's are averaged to form the composite.
//
//   Y-axis (inflation) = z-score of CPILFESL (Core CPI) 6m annualized rate-of-change,
//                        same trailing-120m z-window.
//
// Quadrant convention (X, Y):
//   growthZ >= 0 & inflationZ <  0  -> goldilocks   (growth up, inflation cool)
//   growthZ >= 0 & inflationZ >= 0  -> reflation    (growth up, inflation up)
//   growthZ <  0 & inflationZ >= 0  -> stagflation  (growth down, inflation up)
//   growthZ <  0 & inflationZ <  0  -> disinflation (growth down, inflation down — recession risk)
//
// Why a TRAILING z-score window:
//   Regime "where are we vs recent history" beats "where are we vs all of history."
//   Inflation in the 1970s structurally swamps everything else; using a full-sample
//   z-score makes the 2024 episode look mild. 120 months captures roughly one full
//   cycle plus expansion, which is the right reference frame for cycle positioning.
//   Trailing means each month's z uses only earlier data. It is NOT fully
//   point-in-time: FRED serves the latest revised vintage, and a month's
//   regime is only knowable once its data is published (~mid next month).
//   Consumers that pair regimes with returns must therefore lag the regime one
//   month (see regime-returns.js prevMonth).

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// Daily/monthly FRED observations -> Map<'YYYY-MM', value>.
// For monthly FRED series, observations are already first-of-month dated; we
// just key by year-month. If multiple observations land in the same month
// (shouldn't for monthly series, but safe) keep the latest.
export function toMonthlyMap(series) {
  const m = new Map();
  for (const o of series) {
    const ym = o.date.slice(0, 7);
    m.set(ym, o.value);
  }
  return m;
}

// Step a YYYY-MM key forward/backward by N months.
function shiftMonth(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12 + 12) % 12 + 1;
  return `${ny}-${String(nm).padStart(2, '0')}`;
}

// 6-month annualized percent change. Returns [{ ym, value }] in the same
// order as the input keys' chronological sort.
//
// Annualization: ratio over 6m, raised to (12/6)=2 power, minus 1.
export function sixMonthAnnualized(monthlyMap) {
  const months = [...monthlyMap.keys()].sort();
  const out = [];
  for (const ym of months) {
    const back = shiftMonth(ym, -6);
    if (!monthlyMap.has(back)) continue;
    const cur = monthlyMap.get(ym);
    const prev = monthlyMap.get(back);
    if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev <= 0) continue;
    const ratio = cur / prev;
    const ann = Math.pow(ratio, 2) - 1;
    out.push({ ym, value: ann * 100 }); // percent, e.g. 2.4 = 2.4%
  }
  return out;
}

// Trailing ROBUST z-score over `window` months: (x - median) / (1.4826 * MAD),
// clipped to +/-3. A plain mean/sd z let the 2020 payroll collapse and the
// 2021-23 inflation spike dominate the window: PAYEMS 6m-annualized sd was ~9x
// its pre-COVID level, which silenced payrolls in the growth composite until
// ~2030 and pushed a 2.6% core-inflation print to "below norm". The median/MAD
// version is insensitive to a handful of extreme months.
// For points before `minObs` observations are available, returns NaN.
function median(sorted) {
  const n = sorted.length, h = n >> 1;
  return n % 2 ? sorted[h] : (sorted[h - 1] + sorted[h]) / 2;
}
export function rollingZScore(series, window = 120, minObs = 36) {
  const out = [];
  for (let i = 0; i < series.length; i++) {
    const start = Math.max(0, i - window + 1);
    const slice = series.slice(start, i + 1);
    if (slice.length < minObs) {
      out.push({ ym: series[i].ym, value: NaN });
      continue;
    }
    const vals = slice.map(o => o.value).sort((a, b) => a - b);
    const med = median(vals);
    const mad = median(vals.map(v => Math.abs(v - med)).sort((a, b) => a - b)) * 1.4826;
    const z = mad === 0 ? 0 : (series[i].value - med) / mad;
    out.push({ ym: series[i].ym, value: Math.max(-3, Math.min(3, z)) });
  }
  return out;
}

// Average multiple { ym, value } z-series by ym.
//
// A month is classified only when EVERY series that has started by then has
// reported it. Payrolls for a month arrive about two weeks before industrial
// production and retail sales, and averaging whatever is available meant the
// newest month was scored on payrolls alone for those two weeks: in Nov 2026
// that flipped the headline from Goldilocks to Stagflation on one series.
// Series that begin later in history (real retail sales, 1992) do not hold
// back the earlier months.
export function compositeZ(...zSeries) {
  const byYm = new Map();
  const firstYm = [];
  for (const s of zSeries) {
    let first = null;
    for (const o of s) {
      if (!Number.isFinite(o.value)) continue;
      if (first === null || o.ym < first) first = o.ym;
      if (!byYm.has(o.ym)) byYm.set(o.ym, []);
      byYm.get(o.ym).push(o.value);
    }
    firstYm.push(first);
  }
  const out = [];
  for (const ym of [...byYm.keys()].sort()) {
    const arr = byYm.get(ym);
    const expected = firstYm.filter(f => f !== null && f <= ym).length;
    if (!arr.length || arr.length < expected) continue;
    let s = 0; for (const v of arr) s += v;
    out.push({ ym, value: s / arr.length, components: arr.length });
  }
  return out;
}

// Classify a single (growthZ, inflationZ) point.
export function classifyRegime(growthZ, inflationZ) {
  if (!Number.isFinite(growthZ) || !Number.isFinite(inflationZ)) return null;
  if (growthZ >= 0 && inflationZ <  0) return 'goldilocks';
  if (growthZ >= 0 && inflationZ >= 0) return 'reflation';
  if (growthZ <  0 && inflationZ >= 0) return 'stagflation';
  if (growthZ <  0 && inflationZ <  0) return 'disinflation';
  return null;
}

// Display metadata for the four regimes. The key `stagflation` stays in code and
// data files; readers see "Slower growth, higher inflation" (renamed Dec 2026),
// because the quadrant is far milder than the 1970s sense of the word. Color choices match the macro
// dashboard's existing palette (--green/--accent/--red/--blue from styles.css).
export const REGIMES = {
  goldilocks:   { label: 'Goldilocks',   color: '#3ecf8e', desc: 'Growth above trend, inflation cooling',  short: 'Growth↑ Infl↓' },
  reflation:    { label: 'Reflation',    color: '#f7a700', desc: 'Growth and inflation both above trend',  short: 'Growth↑ Infl↑' },
  stagflation:  { label: 'Slower growth, higher inflation', color: '#ef4f5a', desc: 'Growth slowing, inflation hot',          short: 'Growth↓ Infl↑' },
  disinflation: { label: 'Disinflation', color: '#5a9cff', desc: 'Growth slowing, inflation cooling',      short: 'Growth↓ Infl↓' },
};

// ---------------------------------------------------------------------------
// Top-level: build the historical regime map.
// ---------------------------------------------------------------------------

// inputs is { cpi, indpro, payems, rrsfs } each a FRED observations array.
// Returns Map<YYYY-MM, { regime, growthZ, inflationZ, components }>.
//
// `components` records how many growth z's contributed (1, 2, or 3) — useful
// for diagnostics if early-history months drop a series.
export function buildRegimeMap({ cpi, indpro, payems, rrsfs }) {
  const cpiMonthly    = toMonthlyMap(cpi);
  const indproMonthly = toMonthlyMap(indpro);
  const payemsMonthly = toMonthlyMap(payems);
  const rrsfsMonthly  = toMonthlyMap(rrsfs);

  // 6m annualized rates of change.
  const cpiRate    = sixMonthAnnualized(cpiMonthly);
  const indproRate = sixMonthAnnualized(indproMonthly);
  const payemsRate = sixMonthAnnualized(payemsMonthly);
  const rrsfsRate  = sixMonthAnnualized(rrsfsMonthly);

  // Trailing 120-month z-scores.
  const cpiZ    = rollingZScore(cpiRate);
  const indproZ = rollingZScore(indproRate);
  const payemsZ = rollingZScore(payemsRate);
  const rrsfsZ  = rollingZScore(rrsfsRate);

  // Composite growth z = average of three.
  const growthZ = compositeZ(indproZ, payemsZ, rrsfsZ);
  const cpiZmap = new Map(cpiZ.map(o => [o.ym, o.value]));

  const out = new Map();
  for (const g of growthZ) {
    const inflZ = cpiZmap.get(g.ym);
    if (!Number.isFinite(inflZ) || !Number.isFinite(g.value)) continue;
    const regime = classifyRegime(g.value, inflZ);
    if (!regime) continue;
    out.set(g.ym, {
      regime,
      growthZ: g.value,
      inflationZ: inflZ,
      components: g.components,
    });
  }
  return out;
}

// Distribution diagnostic: { goldilocks: n, reflation: n, ... } over a regime map.
// Used at startup to sanity-check the classification balance — wildly skewed
// distributions (e.g., 80% in one quadrant) suggest a problem with the z-window.
export function regimeDistribution(regimeMap) {
  const out = { goldilocks: 0, reflation: 0, stagflation: 0, disinflation: 0 };
  for (const v of regimeMap.values()) out[v.regime] = (out[v.regime] || 0) + 1;
  return out;
}

// Smooth the "current regime" reading via majority vote over the last `window`
// months. Used ONLY for the live headline + table-row highlight — historical
// aggregation always uses the raw monthly classification.
//
// Why: a single noisy CPI or payrolls print can flip the headline regime month
// to month, which is whipsaw-y and unhelpful for a 6-24m positioning view. A
// 3-month majority vote means it takes 2-of-3 consecutive contradicting months
// to flip the call. Tie-break (rare with 3 votes) defers to the most recent.
//
// Returns { regime, ym, votes } where ym is the latest month covered.
export function smoothCurrentRegime(regimeMap, window = 3) {
  const months = [...regimeMap.keys()].sort();
  if (!months.length) return null;
  const tail = months.slice(-window);
  const votes = { goldilocks: 0, reflation: 0, stagflation: 0, disinflation: 0 };
  for (const ym of tail) {
    const r = regimeMap.get(ym).regime;
    votes[r] = (votes[r] || 0) + 1;
  }
  // Majority winner; tie-break on most recent observation.
  let bestRegime = regimeMap.get(tail[tail.length - 1]).regime;
  let bestCount = votes[bestRegime];
  for (const r of Object.keys(votes)) {
    if (votes[r] > bestCount) { bestRegime = r; bestCount = votes[r]; }
  }
  return { regime: bestRegime, ym: tail[tail.length - 1], votes, window };
}

// Conviction = distance to the NEAREST quadrant boundary, not distance from
// the origin: growth z = 2.0 with inflation z = 0.05 is one soft CPI print from
// flipping, however far it sits from the centre. If the latest month disagrees
// with the 3-month smoothed call, the call is by definition fragile.
export function regimeConviction(latest, smoothed) {
  if (!latest || !Number.isFinite(latest.growthZ) || !Number.isFinite(latest.inflationZ)) return null;
  const margin = Math.min(Math.abs(latest.growthZ), Math.abs(latest.inflationZ));
  const agrees = !smoothed || smoothed.regime === latest.regime;
  const why = `nearest boundary ${margin.toFixed(2)} z away` + (agrees ? '' : '; latest month disagrees with the 3-month call');
  if (!agrees || margin < 0.25) return { label: 'LOW',    color: '#ef4f5a', margin, desc: `Near a regime boundary (${why}).` };
  if (margin < 0.75)            return { label: 'MEDIUM', color: '#f7a700', margin, desc: `Clear of the boundary (${why}).` };
  return                               { label: 'HIGH',   color: '#3ecf8e', margin, desc: `Deep in the quadrant (${why}).` };
}

// ---------------------------------------------------------------------------
// The live call (Dec 2026).
//
// The raw monthly quadrant is a sign test at zero, and since 1996 it has
// changed 98 times in 368 months (median run: two months; 38% of months sit
// within a quarter of a standard deviation of a boundary). A 3-month vote on
// top of that still printed "Stagflation" from a 1-1-1 tie with both axes at
// zero. The call below is built to say nothing when there is nothing to say:
//
//   1. Average each axis over the last three complete months.
//   2. Dead band: an axis only counts as above/below its norm once the average
//      is more than NEUTRAL_Z from zero.
//   3. Hysteresis: once an axis is "above", it stays above until the average
//      crosses zero (and the same below), so a reading hovering at +/-0.25
//      does not flip the call month after month.
//   4. A quadrant is named only when BOTH axes are off the norm. Otherwise the
//      call is null: "no clear regime".
//
// Historical tables (base rates, sector returns, the backtest) still use the
// raw monthly classification; this function only governs what the site SAYS
// about today.
// ---------------------------------------------------------------------------
export const NEUTRAL_Z = 0.25;

export function regimeCall(regimeMap, window = 3) {
  const months = [...regimeMap.keys()].sort();
  if (!months.length) return null;
  const step = (s, z) => z > NEUTRAL_Z ? 1 : z < -NEUTRAL_Z ? -1 : ((s > 0 && z > 0) || (s < 0 && z < 0)) ? s : 0;
  let sg = 0, si = 0;
  const history = [];
  for (let k = 0; k < months.length; k++) {
    const tail = months.slice(Math.max(0, k - window + 1), k + 1).map(ym => regimeMap.get(ym));
    const g = tail.reduce((t, o) => t + o.growthZ, 0) / tail.length;
    const i = tail.reduce((t, o) => t + o.inflationZ, 0) / tail.length;
    sg = step(sg, g); si = step(si, i);
    history.push({ ym: months[k], g, i, sg, si, regime: sg && si ? classifyRegime(sg, si) : null });
  }
  const cur = history[history.length - 1];
  // How often the call itself has changed (a move into or out of "no clear
  // regime" counts), and how much of the time it names a quadrant at all.
  const h = history.filter(o => o.ym >= '1996-01');
  let changes = 0, named = 0;
  for (let k = 0; k < h.length; k++) { if (k && h[k].regime !== h[k - 1].regime) changes++; if (h[k].regime) named++; }
  // Months the current call has stood.
  let held = 1;
  for (let k = history.length - 2; k >= 0 && history[k].regime === cur.regime; k--) held++;
  const margin = Math.min(Math.abs(cur.g), Math.abs(cur.i));
  return {
    ...cur, window, history, held, since: history[history.length - held].ym,
    nominal: classifyRegime(cur.g, cur.i),
    margin,
    conviction: !cur.regime ? null : margin < 0.5 ? 'low' : margin < 1 ? 'medium' : 'high',
    changesPerYear: h.length > 24 ? changes / (h.length / 12) : null,
    namedShare: h.length ? named / h.length : null,
  };
}

// Plain words for one axis of the call.
export function axisWords(z, state, what) {
  if (!Number.isFinite(z)) return '';
  if (!state) return `${what} close to its 10-year norm`;
  const far = Math.abs(z) >= 1 ? 'well ' : Math.abs(z) < NEUTRAL_Z ? 'slightly ' : '';
  return `${what} ${far}${state > 0 ? 'above' : 'below'} its 10-year norm`;
}
