// Cycle summary: where growth, inflation and the six scores stand, what has
// changed, what would change it, and the past months that looked most alike.
import { page, lede, charts, scoreHistory, scoreSeries } from '/lib/desk.js';
import { F } from '/lib/metrics.js';
import { el, last, fred, monthName, addDays, todayIso } from '/lib/sf-kit.js';
import { computeComposite, phaseFor, NOISE_3M } from '/lib/composite-scores.js';
import { sixMonthAnnualized, toMonthlyMap, REGIMES, NEUTRAL_Z } from '/macro/regime/regimes.js';
import { KINDS, STATE_SERIES, computeState, NO_REGIME } from '/macro/state-core.js';
import { quadrantPanel } from '/macro/regime/quadrant-panel.js';
import { scoreRows, scorecard } from '/macro/scorecard.js';
import { analog } from '/macro/analog.js';

const median = a => { const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const join = a => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '');
const NAME = { cycle: 'Recession risk', labor: 'Labor', inflation: 'Inflation', credit: 'Credit', housing: 'Housing', consumer: 'Consumer' };
const HIGH = { labor: 'the labor market is weak', inflation: 'inflation is persistent', credit: 'money is tight', housing: 'housing is weak', consumer: 'households are under stress' };

page(async () => {
  const [d, hist] = await Promise.all([fred(STATE_SERIES, '1960-01-01'), scoreHistory()]);
  const S = computeState(d), { call, inflation: inf, latest } = S, pct = F.pct(1), z = F.chg(2);
  const cyc = phaseFor('cycle', S.scores.cycle.score), high = Object.keys(HIGH).filter(k => S.scores[k] && phaseFor(k, S.scores[k].score).label === 'High').map(k => HIGH[k]);
  lede({
    lede: `Recession risk is ${cyc.label.toLowerCase()}${high.length ? `, but ${join(high)}` : ', and no other area stands out'}.`,
    body: `${call.regime ? `The regime is <b>${REGIMES[call.regime].label}</b>: ` : 'There is <b>no clear regime</b>: '}${S.growthText}, ${S.inflationText}. Core PCE inflation is <b>${pct(inf.core12)}</b> against a 2% goal, and ${pct(inf.core3)} at an annual rate over the last three months. The yield curve puts the odds of a recession within 12 months at <b>${F.pct(0)(S.lProb.value)}</b>. After inflation the Fed&rsquo;s rate is between ${pct(S.stance.realLo)} and ${pct(S.stance.realHi)}, depending on the inflation measure, against a neutral rate of about ${pct(S.neutralReal)}.`,
  });
  const rows = scoreRows(S, d, hist);
  scorecard('scorecard', rows);

  // ---- what changed ----
  const ch = [], c3 = call.history[call.history.length - 4], nameOf = r => (r ? REGIMES[r].label : NO_REGIME.label);
  ch.push(c3.regime !== call.regime ? ['Regime', `changed from ${nameOf(c3.regime)} to ${nameOf(call.regime)}`] : ['Regime', `still ${nameOf(call.regime).toLowerCase()}; growth went from ${z(c3.g)} to ${z(call.g)}, inflation from ${z(c3.i)} to ${z(call.i)}`]);
  if (inf.chg6 != null) ch.push(['Core PCE inflation', `${pct(inf.core12)}, ${Math.abs(inf.chg6) < 0.1 ? 'unchanged from' : `${inf.chg6 > 0 ? 'up' : 'down'} ${Math.abs(inf.chg6).toFixed(1)} points from`} six months ago`]);
  const then = Object.fromEntries(KINDS.map(k => [k, computeComposite(k, d, addDays(todayIso(), -91))]));
  KINDS.filter(k => S.scores[k] && then[k]).map(k => ({ k, d: S.scores[k].score - then[k].score })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 4).forEach(({ k, d: x }) => {
    const n = Math.round(S.scores[k].score), by = Math.round(Math.abs(x));
    if (Math.abs(x) < NOISE_3M[k]) return ch.push([NAME[k], `${n}, little changed`]);
    const was = new Map(then[k].signals.map(s => [s.name, s.score])), top = S.scores[k].signals.map(s => ({ s, d: s.score - (was.get(s.name) ?? s.score) })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
    return ch.push([NAME[k], `score ${x > 0 ? 'up' : 'down'} ${by} to ${n}${Math.abs(top.d) >= 3 ? `, mostly ${top.s.name} (now ${String(top.s.raw).replace(/^-/, '\u2212')})` : ''}`]);
  });

  // ---- what would change it ----
  const six = id => sixMonthAnnualized(toMonthlyMap(d[id])), r1 = (id, n) => { const r = six(id), i = r.findIndex(o => o.ym === S.latestYm), w = r.slice(i - 119, i + 1).map(o => o.value); return `${n} ${pct(r[i].value)} (${pct(median(w))})`; };
  const un = d.UNRATE.map(o => o.value), ma = un.map((v, i) => (i > 1 ? (v + un[i - 1] + un[i - 2]) / 3 : null)).filter(v => v != null), trig = Math.min(...ma.slice(-13, -1)) + 0.5, t3 = last(d.T10Y3M).value * 100;
  const fl = [
    ['Growth', `counts as strong above +${NEUTRAL_Z} and weak below \u2212${NEUTRAL_Z}; it is at ${z(call.g)}, and ${z(latest.growthZ)} in the latest month. Six-month pace, with the ten-year median: ${[r1('PAYEMS', 'payrolls'), r1('INDPRO', 'industrial production'), r1('RRSFS', 'real retail sales')].join(', ')}`],
    ['Inflation', `the same bands apply; it is at ${z(call.i)}. Core CPI is running at ${r1('CPILFESL', '').trim()}`],
    ['Sahm rule', `signals a recession if the three-month jobless rate rises from ${F.pct(2)(last(ma))} to ${F.pct(2)(trig)}`],
    ['Yield curve', `the odds pass 30% if the 10-year falls to about the 3-month yield; it is now ${F.num(0, ' bp')(t3)} above`],
  ];
  const list = (title, hint, a) => `<div class="dk-panel"><div class="dk-panel-head"><h3>${title}</h3><span class="dk-hint">${hint}</span></div><dl class="dk-facts">${a.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}.</dd></div>`).join('')}</dl></div>`;
  el('where').innerHTML = `<div class="dk-bar"><h2>Regime</h2><a class="dk-bar-note" href="/macro/regime/">What came next in the past</a></div><div class="dk-grid">${quadrantPanel(S.regimeMap, call)}${list('What changed', 'last three months', ch)}${list('What would change the reading', 'data through ' + monthName(S.latestYm + '-01'), fl)}</div>`;

  await charts('charts', [
    { title: 'Odds of a recession in 12 months', unit: 'From the 10-year minus 3-month yield spread, %', f: pct, suf: '%', dec: 0, zero: true, series: [{ name: 'Odds', data: S.probit }], src: 'Siberforge, NY Fed model specification' },
    { title: 'Sahm rule', unit: 'Rise in the 3-month jobless rate above its 12-month low, points', f: F.num(2), refs: [{ v: 0.5, label: 'Recession signal 0.50' }], series: [{ name: 'Sahm rule', data: d.SAHMREALTIME }], src: 'St. Louis Fed, first-release data' },
    { title: 'Recession risk score', unit: '0 to 100, month-end', f: F.num(0), dec: 0, min: 0, max: 100, series: [{ name: 'Score', data: scoreSeries(hist, 'cycle') }], src: 'Siberforge, from FRED data' },
  ], { title: 'Recession signals', range: '20Y', note: 'Opens on 20 years to show the last two recessions' });

  analog('analog', S, hist).catch(e => { console.warn(e); el('analog').hidden = true; });
});
