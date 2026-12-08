// state-core.js -- the State of the Cycle computation, with no DOM.
//
// One implementation for three consumers, so they cannot disagree:
//   - macro/state.js            the page (browser)
//   - scripts/build-state.mjs   data/macro/state.json + state-history.json
//   - scripts/share-card.mjs    the link-preview image
//
// Imports are relative on purpose: they resolve to the same module URLs the
// page already loads, and they also resolve under Node.
import { last, at, addDays, pctile, yoy } from '../lib/sf-kit.js';
import { seriesFor, computeComposite, phaseFor, termSpreadProbit } from '../lib/composite-scores.js';
import { buildRegimeMap, regimeCall, axisWords, REGIMES } from './regime/regimes.js';

export const KINDS = ['cycle', 'labor', 'inflation', 'credit', 'housing', 'consumer'];
export const LABELS = { cycle: 'Cycle risk', labor: 'Labor market', inflation: 'Inflation persistence', credit: 'Credit & liquidity', housing: 'Housing', consumer: 'Consumer stress' };
export const EXTRA = ['PCEPI', 'T5YIE', 'CPILFESL', 'INDPRO', 'PAYEMS', 'RRSFS', 'DFF', 'PCEPILFE', 'NFCI', 'UNRATE', 'SAHMREALTIME', 'CFNAIMA3', 'T10Y3M', 'USREC', 'BAA10Y', 'FEDTARMDLR'];
export const STATE_SERIES = [...new Set([...KINDS.flatMap(k => seriesFor(k)), ...EXTRA])];

const isoToday = () => new Date().toISOString().slice(0, 10);
const shiftYm = (ym, n) => { const t = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
export const NO_REGIME = { label: 'No clear regime', color: '#b8c1cc' };
const annualized = (arr, n) => { const out = []; for (let i = n; i < arr.length; i++) { const a = arr[i].value, b = arr[i - n].value; if (Number.isFinite(a) && Number.isFinite(b) && b > 0) out.push({ date: arr[i].date, value: (Math.pow(a / b, 12 / n) - 1) * 100 }); } return out; };

// Inflation against the Fed's goal, in rates rather than scores. The 2% goal
// is defined on headline PCE; core PCE is the guide to the trend. PCE has no
// hole at October 2025 (the CPI does), so these are clean 12-month changes.
export function inflationVsGoal(data) {
  const core = data.PCEPILFE || [], head = data.PCEPI || [];
  const c12 = yoy(core), h12 = yoy(head), c3 = annualized(core, 3), c6 = annualized(core, 6);
  const lc = last(c12); if (!lc) return null;
  const prev6 = c12.length > 6 ? c12[c12.length - 7].value : null;
  const l3 = last(c3), l6 = last(c6), lh = last(h12);
  const chg = prev6 != null ? lc.value - prev6 : null;
  // Direction from the short rates: 3-month annualized against 12-month.
  const mom = l3 ? l3.value - lc.value : null;
  const dir = mom == null ? '' : mom > 0.3 ? 'rising' : mom < -0.3 ? 'easing' : 'steady';
  return { date: lc.date, core12: lc.value, core6: l6 ? l6.value : null, core3: l3 ? l3.value : null, head12: lh ? lh.value : null,
    chg6: chg, dir, gap: lc.value - 2 };
}

export function buildRegime(data) {
  return buildRegimeMap({ cpi: data.CPILFESL || [], indpro: data.INDPRO || [], payems: data.PAYEMS || [], rrsfs: data.RRSFS || [] });
}

// Real policy rate history: effective fed funds minus core PCE inflation (YoY).
export function realPolicySeries(data) {
  const corePce = yoy(data.PCEPILFE || []);
  const dff = data.DFF || [];
  return corePce.map(o => { const f = at(dff, addDays(o.date, 27)); return f ? { date: o.date, value: f.value - o.value } : null; }).filter(Boolean);
}

// Policy stance, read across several standard deflators instead of one.
//
// "Real fed funds" depends on which inflation rate is subtracted, and in late
// 2026 the choice decided the label: -0.57pp to neutral on core PCE YoY (just
// past the +/-0.5 band), -0.29 on the 6-month rate, -1.15 on headline PCE and
// +0.57 on the market's own 5-year expectation. One number with one label
// hid that. The read is now a range, and the label says "mixed" when the
// measures fall on both sides of neutral.
export function policyRead(data, dff, neutralReal) {
  if (!dff || neutralReal == null) return { label: 'unknown', gap: null, tone: '', measures: [], lo: null, hi: null, why: '' };
  const core = data.PCEPILFE || [];
  const c12 = last(yoy(core)), c6 = last(annualized(core, 6)), h12 = last(yoy(data.PCEPI || [])), be = last(data.T5YIE || []);
  const measures = [
    c12 && { key: 'core12', name: 'core PCE, 12-month', kind: 'realised', infl: c12.value },
    c6  && { key: 'core6',  name: 'core PCE, 6-month annualized', kind: 'realised', infl: c6.value },
    h12 && { key: 'head12', name: 'headline PCE, 12-month', kind: 'realised', infl: h12.value },
    be  && { key: 'be5',    name: '5-year breakeven (market-implied)', kind: 'expected', infl: be.value },
  ].filter(Boolean).map(m => ({ ...m, real: dff.value - m.infl, gap: dff.value - m.infl - neutralReal }));
  if (!measures.length) return { label: 'unknown', gap: null, tone: '', measures, lo: null, hi: null, why: '' };
  const gaps = measures.map(m => m.gap), lo = Math.min(...gaps), hi = Math.max(...gaps);
  const below = gaps.filter(g => g < -0.5).length, above = gaps.filter(g => g > 0.5).length, n = gaps.length;
  let label, why;
  if (below && above) { label = 'mixed'; why = 'below neutral against realised inflation, above it against the inflation markets expect'; }
  else if (below) { label = below === n ? (hi < -1 ? 'clearly accommodative' : 'accommodative') : 'neutral to accommodative'; why = 'at or below neutral on every measure'; }
  else if (above) { label = above === n ? (lo > 1 ? 'clearly restrictive' : 'restrictive') : 'neutral to restrictive'; why = 'at or above neutral on every measure'; }
  else { label = 'close to neutral'; why = 'within half a point of neutral on every measure'; }
  const central = measures[0].gap;
  const far = Math.max(Math.abs(lo), Math.abs(hi));
  return { label, why, gap: central, lo, hi, measures, realLo: Math.min(...measures.map(m => m.real)), realHi: Math.max(...measures.map(m => m.real)),
    tone: label === 'mixed' ? 'caution' : far > 1 ? 'warn' : far > 0.5 ? 'caution' : 'ok' };
}

// Everything the front door states about today.
export function computeState(data) {
  const scores = {};
  for (const k of KINDS) scores[k] = computeComposite(k, data);

  const regimeMap = buildRegime(data);
  const months = [...regimeMap.keys()].sort();
  const latestYm = months[months.length - 1] || null;
  const latest = latestYm ? regimeMap.get(latestYm) : null;
  // The call: 3-month average of each axis, dead band, hysteresis (regimes.js).
  const call = regimeCall(regimeMap, 3);
  const regime = call && call.regime ? REGIMES[call.regime] : null;
  const smoothed = call;                       // kept under the old name for callers
  const conviction = call && call.conviction ? { label: call.conviction.toUpperCase(), margin: call.margin, desc: `the nearer axis averages ${call.margin.toFixed(2)} z from its norm over three months` } : null;
  const differs = !!(call && call.regime && latest && call.regime !== latest.regime);

  const corePce = yoy(data.PCEPILFE || []);
  // 30-day mean of the effective rate: single days are distorted at quarter-ends.
  const dffAll = data.DFF || [], dffLast = last(dffAll);
  const dffWin = dffLast ? dffAll.filter(o => o.date > addDays(dffLast.date, -30)) : [];
  const lDff = dffWin.length ? { date: dffLast.date, value: dffWin.reduce((t, o) => t + o.value, 0) / dffWin.length } : null;
  const lPce = last(corePce);
  const realFF = lDff && lPce ? lDff.value - lPce.value : null;
  const realHist = realPolicySeries(data);
  const realPct = realHist.length && realFF != null ? pctile(realHist, 20, realFF) : null;
  const sepLR = last(data.FEDTARMDLR || []);
  const neutralReal = sepLR ? sepLR.value - 2 : null;
  const stance = policyRead(data, lDff, neutralReal);

  const probit = termSpreadProbit(data.T10Y3M || []);
  return {
    scores, regimeMap, months, latestYm, latest, smoothed, call, conviction, regime, differs,
    growthText: call ? axisWords(call.g, call.sg, 'growth') : '',
    inflationText: call ? axisWords(call.i, call.si, 'core inflation') : '',
    inflation: inflationVsGoal(data),
    corePce, lDff, lPce, realFF, realHist, realPct, neutralReal, stance,
    probit, lProb: last(probit), lSahm: last(data.SAHMREALTIME || []),
    cfnai: last(data.CFNAIMA3 || []), nfci: last(data.NFCI || []), nfciPct: pctile(data.NFCI || [], 20),
  };
}

// The dial vector as it would have read on `date` (publication lags applied;
// revised data, not original vintages). `date` omitted = today.
export function snapshotAt(data, regimeMap, date = null) {
  const d = date || isoToday();
  const s = {}, c = {};
  for (const k of KINDS) {
    const r = computeComposite(k, data, d);
    s[k] = r ? r.score : null; c[k] = r ? r.coverage : 0;
  }
  // A month's regime is knowable about six weeks after it ends.
  let ym = shiftYm(addDays(d, -16).slice(0, 7), -1), reg = null;
  for (let i = 0; i < 3 && !reg; i++) { reg = regimeMap.get(ym) || null; if (!reg) ym = shiftYm(ym, -1); }
  // Real policy rate as known then: fed funds on the day minus the latest core
  // PCE inflation that had been published (about two months after its month).
  const lp = last(yoy(data.PCEPILFE || []).filter(o => addDays(o.date, 60) <= d));
  // 30-day average of the effective rate: single days are distorted at
  // quarter- and year-ends (it printed 3.06% on 31 Dec 2007 against a 4.25% target).
  const from = addDays(d, -30);
  const win = (data.DFF || []).filter(o => o.date > from && o.date <= d);
  const dff = win.length ? { value: win.reduce((t, o) => t + o.value, 0) / win.length } : null;
  const nf = at(data.NFCI || [], addDays(d, -8));
  return {
    date: d, scores: s, coverage: c,
    regimeYm: reg ? ym : null, regime: reg ? reg.regime : null,
    growthZ: reg ? reg.growthZ : null, inflationZ: reg ? reg.inflationZ : null,
    realFF: dff && lp ? dff.value - lp.value : null,
    nfci: nf ? nf.value : null,
  };
}

// What followed a date, from the macro data alone.
export function outcomesAfter(data, date) {
  const un = data.UNRATE || [], rec = data.USREC || [];
  const end = addDays(date, 365);
  const lastRec = last(rec), lastUn = last(un);
  const u0 = at(un, date), u1 = lastUn && lastUn.date >= addDays(end, -31) ? at(un, end) : null;
  let recession = null;
  if (lastRec && lastRec.date >= end) {
    const inNow = (at(rec, date) || {}).value === 1;
    // One month of grace: from a December month-end, a recession whose first
    // month is the January 13 months on (Dec 2006 -> Jan 2008) is the same event.
    const endRec = addDays(end, 31);
    const starts = rec.some((o, i) => o.date > date && o.date <= endRec && o.value === 1 && i > 0 && rec[i - 1].value !== 1);
    recession = inNow ? 'already in one' : starts ? 'began within 12 months' : 'none within 12 months';
  }
  return { unrateChange: u0 && u1 ? u1.value - u0.value : null, recession };
}

// Distance between two dial vectors, in score points: root-mean-square gap over
// the six composites plus the two regime axes (one z = 20 points, so a move
// across a quadrant counts about as much as a 20-point score move).
export function dialDistance(a, b) {
  const parts = [];
  for (const k of KINDS) { if (a.scores[k] == null || b.scores[k] == null) return null; parts.push(a.scores[k] - b.scores[k]); }
  if (a.growthZ == null || b.growthZ == null || a.inflationZ == null || b.inflationZ == null) return null;
  parts.push((a.growthZ - b.growthZ) * 20, (a.inflationZ - b.inflationZ) * 20);
  return Math.sqrt(parts.reduce((t, x) => t + x * x, 0) / parts.length);
}

// One short headline and one supporting line, used verbatim by the page and
// the share card.
export function headline(S) {
  if (!S.call) return { title: 'Regime unavailable', conviction: '', sub: '' };
  const R = S.regime || NO_REGIME;
  const cyc = S.scores.cycle;
  return {
    title: R.label,
    color: R.color,
    regime: S.call.regime,                    // null = no clear regime
    conviction: S.call.conviction || '',
    sub: `${S.growthText}, ${S.inflationText}`,
    recession: cyc ? `Cycle risk ${cyc.score.toFixed(0)}/100 (${phaseFor('cycle', cyc.score).label.toLowerCase()})` : '',
  };
}
