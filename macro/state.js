// State of the Cycle -- the Macro front door. One screen: verdict, eight dials,
// what changed, what would change the call. Every number is computed here
// from the FRED snapshot; no prose is hand-written about current values.

import { el as $el, fmt, sgn, esc, todayIso, fred, last, tiles, lineChart, recessionRanges, asOfLine, setStatus, since, COLORS, monthName, ordinal } from '/lib/sf-kit.js';
import { computeComposite, phaseFor, ownHistoryText, inputSpread, NOISE_3M } from '/lib/composite-scores.js';
import { REGIMES, sixMonthAnnualized, toMonthlyMap } from '/macro/regime/regimes.js';
import { KINDS, LABELS, STATE_SERIES, computeState, headline, NO_REGIME } from '/macro/state-core.js';
import { quadrantSvg } from '/lib/quadrant.js';

// Tolerant element lookup: the landing page embeds this module with only the
// verdict and dials containers present.
const el = id => $el(id) || { set innerHTML(v) {}, set textContent(v) {} };

const PAGES = { cycle: '/macro/cycle/', labor: '/macro/labor/', inflation: '/macro/inflation/', credit: '/macro/credit/', housing: '/macro/housing/', consumer: '/macro/consumer/' };

const median = a => { const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };

function monthsAgo(n) { const d = new Date(); d.setUTCMonth(d.getUTCMonth() - n); return d.toISOString().slice(0, 10); }

async function main() {
  setStatus('stale', 'Loading…');
  const data = await fred(STATE_SERIES, '1960-01-01');

  // ---------- today: one shared computation (macro/state-core.js) ----------
  const S = computeState(data);
  const { regimeMap, months, latestYm, latest, smoothed, differs, realFF, realPct, neutralReal, lDff, lPce, probit, lProb, lSahm } = S;
  const conv = S.conviction, R = S.regime, st = S.stance, stance = st.label, call = S.call, INF = S.inflation;
  const RR = R || NO_REGIME;
  const gTxt = S.growthText, iTxt = S.inflationText;

  // ---------- composites, now and back-cast ----------
  const now = S.scores, m1 = {}, m3 = {}, m12 = {};
  for (const k of KINDS) {
    m1[k]  = computeComposite(k, data, monthsAgo(1));
    m3[k]  = computeComposite(k, data, monthsAgo(3));
    m12[k] = computeComposite(k, data, monthsAgo(12));
  }

  // ---------- hero: the call in a line, and the picture ----------
  const cyc = now.cycle, cycPh = cyc ? phaseFor('cycle', cyc.score) : null;
  const H = headline(S);
  const chip = !call ? '' : call.regime ? `${H.conviction} conviction` : 'both axes must clear &plusmn;0.25 z';
  el('hero-title').innerHTML = call
    ? `<span style="color:${RR.color}">${esc(H.title)}</span>${chip ? ` <span class="sf-hero-chip">${chip}</span>` : ''}`
    : 'Regime unavailable';
  el('hero-sub').textContent = call ? H.sub.charAt(0).toUpperCase() + H.sub.slice(1) + '.' : '';
  const realRange = st.realLo != null ? `${sgn(st.realLo, 1)} to ${sgn(st.realHi, 1)}%` : realFF != null ? `${sgn(realFF, 1)}%` : null;
  el('hero-facts').innerHTML = [
    INF ? `<li><b>${fmt(INF.core12, 1)}%</b> core PCE inflation<span>goal 2% &middot; ${esc(INF.dir || 'steady')}</span></li>` : '',
    cyc ? `<li><b>${fmt(cyc.score, 0)}/100</b> cycle risk<span>${esc(cycPh.label.toLowerCase())}</span></li>` : '',
    lProb ? `<li><b>${fmt(lProb.value, 0)}%</b> curve-model odds<span>recession in 12 months</span></li>` : '',
    realRange ? `<li><b>${realRange}</b> real fed funds<span>${esc(stance)}</span></li>` : '',
  ].join('');
  const trail = months.slice(-24).map(ym => { const m = regimeMap.get(ym); return { ym, g: m.growthZ, i: m.inflationZ, r: m.regime }; });
  el('hero-quadrant').innerHTML = quadrantSvg(trail, {
    size: 420, call: call ? call.regime : null, band: 0.25, avg: call ? { g: call.g, i: call.i } : null,
    palette: { text: 'var(--text)', muted: 'var(--muted)', line: 'var(--line)', panel: 'var(--panel)' },
  });
  el('hero-quadrant-cap').textContent = trail.length
    ? `Each dot is a month, ${monthName(trail[0].ym + '-01')} to ${monthName(latestYm + '-01')}. The ring is the average of the last three; inside the grey band an axis counts as on its norm.`
    : '';

  // ---------- verdict ----------
  const through = latestYm ? monthName(latestYm + '-01') : '';
  const infSentence = INF
    ? `Against the Fed&rsquo;s 2% goal, core PCE inflation is <strong>${fmt(INF.core12, 1)}%</strong> over 12 months and ${fmt(INF.core3, 1)}% annualized over the last three (${esc(INF.dir)})${INF.head12 != null ? `; headline PCE is ${fmt(INF.head12, 1)}%` : ''}. `
    : '';
  const callSentence = !call ? '' : call.regime
    ? `<strong>${RR.label}</strong> (${H.conviction} conviction): ${gTxt}, ${iTxt}. `
    : `<strong>No clear growth-and-inflation regime</strong>: ${gTxt}, ${iTxt}. `;
  const policySentence = realFF != null
    ? `Policy reads <strong>${esc(stance)}</strong>: real fed funds is ${realRange} depending on the inflation measure${neutralReal != null ? `, against a neutral proxy of ${fmt(neutralReal, 1)}%` : ''}.`
    : '';
  const full = callSentence + infSentence +
    (cyc ? `Cycle risk is <strong>${cycPh.label.toLowerCase()}</strong> at ${fmt(cyc.score, 0)}/100 (${ownHistoryText('cycle', cyc.score)}); the yield-curve model puts 12-month recession odds at ${fmt(lProb?.value, 0)}% and the Sahm rule is at ${fmt(lSahm?.value, 2)}pp (trigger 0.50). ` : '') +
    policySentence;
  const brief = (call
      ? `The call averages the last three complete months (through ${through}) and names a quadrant only when both axes sit more than 0.25 z from their 10-year norms. ` +
        `It has read <strong>${RR.label}</strong> since ${monthName(call.since + '-01')}` +
        (call.changesPerYear != null ? `; since 1996 it has changed about ${fmt(call.changesPerYear, 1)} times a year, so it describes the present and does not forecast. ` : '. ')
      : '') +
    infSentence +
    `The 10-year norm for core inflation is itself above the goal because the window includes 2021&ndash;23, so &ldquo;near norm&rdquo; is not &ldquo;near target&rdquo;.`;
  el('verdict').innerHTML = $el('hero-title') ? brief : full;

  // ---------- dials ----------
  const { cfnai, nfci, nfciPct } = S;
  const dialFor = (k) => {
    const s = now[k]; if (!s) return null;
    const ph = phaseFor(k, s.score);
    const d3 = m3[k] ? s.score - m3[k].score : null;
    const top = [...s.signals].sort((a, b) => b.score - a.score)[0];
    const sp = inputSpread(s);
    return { name: LABELS[k], href: PAGES[k], val: fmt(s.score, 0), unit: '/100', label: ph.label, color: ph.color, pos: ph.pct, chg: d3 != null && Math.abs(d3) >= NOISE_3M[k] ? d3 : null, chgUnit: 'pt',
      read: `${ownHistoryText(k, s.score).replace(/^./, c => c.toUpperCase())}. Highest-risk input: ${top.name} (${top.raw}, ${ordinal(fmt(top.score, 0))} pct).` +
        (sp && sp.split ? ` Inputs disagree: ${ordinal(fmt(sp.lo, 0))} to ${ordinal(fmt(sp.hi, 0))} pct.` : '') };
  };
  const gz = call ? call.g : null;
  const growthColor = gz == null ? COLORS.grey : gz >= 0.25 ? COLORS.green : gz <= -0.25 ? COLORS.red : '#b8c1cc';
  const nfciLabel = nfciPct == null ? '—' : nfciPct < 33 ? 'Looser than usual' : nfciPct > 67 ? 'Tighter than usual' : 'About usual';
  const dials = [
    { name: 'Growth', href: '/macro/regime/', val: gz != null ? sgn(gz, 2) : '—', unit: 'z, 3-mo avg', label: gz != null ? (Math.abs(gz) < 0.25 ? 'Near its 10-year norm' : gz > 0 ? 'Above its 10-year norm' : 'Below its 10-year norm') : '—', color: growthColor,
      pos: gz != null ? Math.max(0, Math.min(100, 50 - gz * 25)) : null, chg: null,
      read: `CFNAI 3-mo avg ${cfnai ? sgn(cfnai.value, 2) : '—'} (0 = trend growth; below -0.7 has marked recessions). ${latest ? 'Through ' + monthName(latestYm + '-01') + ', the latest month with payrolls, industrial production and retail sales all reported. Payroll growth is one of the three inputs, so slower labor-force growth pulls this axis down.' : ''}` },
    dialFor('labor'),
    dialFor('inflation'),
    { name: 'Policy stance', href: '/macro/policy/', val: realFF != null ? sgn(realFF, 1) : '—', unit: '% real', label: stance.charAt(0).toUpperCase() + stance.slice(1),
      color: st.gap == null ? COLORS.grey : st.tone === 'warn' ? COLORS.red : st.tone === 'caution' ? COLORS.accent : COLORS.green, pos: realPct, chg: null,
      read: `Fed funds ${fmt(lDff?.value, 2)}% (30-day average) less core PCE ${fmt(lPce?.value, 1)}%${neutralReal != null ? `; neutral proxy ${fmt(neutralReal, 1)}%, itself uncertain by about half a point` : ''}. ` +
        (st.realLo != null ? `Across four inflation measures the real rate runs ${sgn(st.realLo, 1)}% to ${sgn(st.realHi, 1)}%: ${st.why}.` : '') },
    { name: 'Financial conditions', href: '/macro/credit/', val: nfci ? sgn(nfci.value, 2) : '—', unit: 'NFCI', label: nfciLabel,
      color: nfciPct == null ? COLORS.grey : nfciPct < 33 ? COLORS.green : nfciPct > 67 ? COLORS.red : '#b8c1cc', pos: nfciPct, chg: null,
      read: `Chicago Fed index, week of ${nfci ? nfci.date : '—'}. Below zero is looser than the average since 1971, but it has been below zero about 90% of the time since 1990; against the last 20 years this is the ${ordinal(nfciPct)} percentile (higher = tighter).` },
    dialFor('credit'),
    dialFor('housing'),
    dialFor('consumer'),
  ].filter(Boolean);
  // Corner seal per dial (icon set in /lib/icons.svg), keyed by the first word of the dial name.
  const SEAL = { growth: 'growth', labor: 'labor', inflation: 'inflation', policy: 'policy', financial: 'conditions', credit: 'credit', housing: 'housing', consumer: 'consumer' };
  el('dials').innerHTML = dials.map(d => `<a class="sf-dial" href="${d.href}" style="--dial:${d.color}">
      <div class="sf-dial-top"><span class="sf-dial-name">${d.name}</span><span class="sf-dial-tr">${d.chg != null ? `<span class="sf-dial-chg ${d.chg > 1 ? 'up' : d.chg < -1 ? 'down' : ''}">${sgn(d.chg, 0)}${d.chgUnit} 3m</span>` : ''}${SEAL[d.name.split(' ')[0].toLowerCase()] ? `<svg class="sf-seal" aria-hidden="true"><use href="/lib/icons.svg#d-${SEAL[d.name.split(' ')[0].toLowerCase()]}"/></svg>` : ''}</span></div>
      <div class="sf-dial-val">${d.val}<small>${d.unit}</small></div>
      <div class="sf-dial-label">${d.label}</div>
      ${d.pos != null ? `<div class="sf-bar" aria-hidden="true"><i style="left:${Math.max(0, Math.min(100, d.pos))}%"></i></div>` : ''}
      <div class="sf-dial-read">${d.read}</div>
    </a>`).join('');

  // ---------- what changed ----------
  const moves = KINDS.filter(k => now[k] && m3[k]).map(k => {
    const d = now[k].score - m3[k].score;
    const prev = new Map(m3[k].signals.map(s => [s.name, s]));
    const driver = now[k].signals.map(s => ({ s, d: s.score - (prev.get(s.name)?.score ?? s.score) })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
    return { k, d, driver };
  }).sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  const items = [];
  const nameOf = r => r ? REGIMES[r].label : NO_REGIME.label;
  const c3 = call && call.history.length > 3 ? call.history[call.history.length - 4] : null;
  if (c3 && call && c3.regime !== call.regime) items.push(`<b>Regime call</b> changed from ${nameOf(c3.regime)} (${monthName(c3.ym + '-01')}) to ${nameOf(call.regime)} (${monthName(call.ym + '-01')}).`);
  else if (call) items.push(`<b>Regime call</b> unchanged at ${nameOf(call.regime)}. <span class="muted">The 3-month averages moved from growth ${sgn(c3 ? c3.g : call.g, 2)} z / inflation ${sgn(c3 ? c3.i : call.i, 2)} z to ${sgn(call.g, 2)} / ${sgn(call.i, 2)}.</span>`);
  if (INF && INF.chg6 != null) items.push(`<b>Core PCE inflation</b> is ${fmt(INF.core12, 1)}%, ${Math.abs(INF.chg6) < 0.1 ? 'unchanged from' : (INF.chg6 > 0 ? 'up ' : 'down ') + fmt(Math.abs(INF.chg6), 1) + ' points from'} six months ago. <span class="muted">Last three months annualized: ${fmt(INF.core3, 1)}%.</span>`);
  for (const m of moves.slice(0, 4)) {
    if (Math.abs(m.d) < NOISE_3M[m.k]) { items.push(`<b>${LABELS[m.k]}</b> ${fmt(now[m.k].score, 0)}, ${m.d >= 0 ? 'up' : 'down'} ${fmt(Math.abs(m.d), 0)}. <span class="muted">Inside its usual three-month wobble of about ${NOISE_3M[m.k]} points.</span>`); continue; }
    const phNow = phaseFor(m.k, now[m.k].score).label, phThen = phaseFor(m.k, m3[m.k].score).label;
    items.push(`<b>${LABELS[m.k]}</b> ${m.d >= 0 ? 'rose' : 'fell'} ${fmt(Math.abs(m.d), 0)} pts to ${fmt(now[m.k].score, 0)}${phNow !== phThen ? ` (${phThen} &rarr; ${phNow})` : ''}. ` +
      (m.driver && Math.abs(m.driver.d) >= 3 ? `<span class="muted">Largest move: ${m.driver.s.name}, now ${m.driver.s.raw}.</span>` : '<span class="muted">No single input moved much.</span>'));
  }
  el('changed').innerHTML = items.map(x => `<li>${x}</li>`).join('') || '<li class="muted">Little has moved.</li>';

  // ---------- what would change the call ----------
  const flips = [];
  const core6 = sixMonthAnnualized(toMonthlyMap(data.CPILFESL || []));
  if (core6.length > 120 && latest) {
    const med = median(core6.slice(-120).map(o => o.value)), cur = core6[core6.length - 1].value;
    flips.push(`<b>Inflation axis.</b> Core CPI 6-month annualized is ${fmt(cur, 1)}% against a 10-year median of ${fmt(med, 1)}% (a median lifted by 2021&ndash;23; a rate consistent with the 2% PCE goal is nearer 2.3&ndash;2.5%). The 3-month average sits ${sgn(call ? call.i : latest.inflationZ, 2)} z from the norm; it counts as hot above +0.25 and cool below &minus;0.25.`);
  }
  const comp = [['PAYEMS', 'Payroll growth'], ['INDPRO', 'Industrial production'], ['RRSFS', 'Real retail sales']].map(([id, name]) => {
    const r = sixMonthAnnualized(toMonthlyMap(data[id] || [])); if (r.length < 120) return null;
    const i = r.findIndex(o => o.ym === latestYm); if (i < 119) return null;
    return `${name} ${fmt(r[i].value, 1)}% (median ${fmt(median(r.slice(i - 119, i + 1).map(o => o.value)), 1)}%)`;
  }).filter(Boolean);
  if (latest && comp.length) flips.push(`<b>Growth axis.</b> The 3-month average is ${sgn(call ? call.g : latest.growthZ, 2)} z (latest month, ${monthName(latestYm + '-01')}: ${sgn(latest.growthZ, 2)}). It averages three 6-month annualized rates against their 10-year medians: ${comp.join('; ')}. The inputs disagree when hiring is weak and spending is not.`);
  const un = data.UNRATE || [];
  if (un.length > 15) {
    const ma3 = un.map((o, i) => i >= 2 ? (un[i].value + un[i - 1].value + un[i - 2].value) / 3 : null);
    const n = un.length - 1, prior = ma3.slice(n - 12, n).filter(v => v != null);
    const trig = Math.min(...prior) + 0.5;
    flips.push(`<b>Sahm trigger.</b> The 3-month average jobless rate is ${fmt(ma3[n], 2)}%; it triggers at about ${fmt(trig, 2)}%, i.e. a ${fmt(trig - ma3[n], 2)}pp rise.`);
  }
  const t3 = last(data.T10Y3M || []);
  if (t3) flips.push(`<b>Curve model above 30%</b> needs the 10Y&minus;3M spread (now ${fmt(t3.value * 100, 0)}bp) to average below about 0bp for a month.`);
  if (call) flips.push(call.regime
    ? `<b>Conviction</b> is ${call.conviction}: ${esc(conv.desc)}. Six months after a named call, the same quadrant was still in place a little over half the time.`
    : `<b>A quadrant is named</b> once both 3-month averages are more than 0.25 z from zero, and held until the average crosses back through zero. On the 3-month averages alone today would be ${REGIMES[call.nominal].label}, by a margin too small to state.`);
  el('flip').innerHTML = flips.map(x => `<li>${x}</li>`).join('');

  // ---------- scorecard ----------
  const cell = (s, k) => s ? `<td style="color:${phaseFor(k, s.score).color}">${fmt(s.score, 0)}</td>` : '<td>—</td>';
  el('scorecard').innerHTML = `<thead><tr><th>Composite</th><th>Now</th><th>Phase</th><th>1m ago</th><th>3m ago</th><th>12m ago</th><th>Stale inputs</th></tr></thead><tbody>` +
    KINDS.map(k => `<tr><th><a href="${PAGES[k]}">${LABELS[k]}</a></th>${cell(now[k], k)}<td>${now[k] ? phaseFor(k, now[k].score).label : '—'}</td>${cell(m1[k], k)}${cell(m3[k], k)}${cell(m12[k], k)}<td class="muted">${now[k]?.stale.join(', ') || '—'}</td></tr>`).join('') + '</tbody>';

  // ---------- recession odds chart ----------
  const rec = recessionRanges(data.USREC || []);
  const cycHist = [];
  if ($el('chart-odds')) for (let y = 1995; y <= new Date().getUTCFullYear(); y++) for (const mm of ['03', '06', '09', '12']) {
    const d = `${y}-${mm}-28`; if (d > todayIso()) break;
    const s = computeComposite('cycle', data, d); if (s) cycHist.push({ date: d, value: s.score });
  }
  if ($el('chart-odds') && cyc) cycHist.push({ date: todayIso(), value: cyc.score });
  if ($el('chart-odds')) lineChart('chart-odds', [
    { label: 'Curve model: P(recession in 12m), %', data: since(probit, '1995-01-01'), color: COLORS.red },
    { label: 'Cycle composite (0-100)', data: cycHist, color: COLORS.accent, width: 2 },
    { label: 'Sahm rule x 100, capped (trigger = 50)', data: since(data.SAHMREALTIME || [], '1995-01-01').map(o => ({ date: o.date, value: Math.min(100, Math.max(0, o.value * 100)) })), color: COLORS.blue, dash: [4, 3] },
  ], { recessions: rec, yMin: 0, yMax: 100, dec: 0, lines: [{ value: 50, label: '50', color: 'rgba(138,148,163,0.6)' }] });
  tiles('tiles-odds', [
    { label: 'Curve model (12m ahead)', value: `${fmt(lProb?.value, 0)}%`, meta: lProb ? `${monthName(lProb.date)} average spread` : '', status: lProb ? (lProb.value > 30 ? 'warn' : lProb.value > 20 ? 'caution' : 'ok') : '', threshold: 'Above 30% preceded every recession since 1968; also read 60%+ in 2023 with none. The latest point is the month to date' },
    { label: 'Sahm rule (real-time)', value: `${fmt(lSahm?.value, 2)}pp`, meta: lSahm ? monthName(lSahm.date) : '', status: lSahm ? (lSahm.value >= 0.5 ? 'warn' : lSahm.value >= 0.3 ? 'caution' : 'ok') : '', threshold: '0.50pp confirms a recession under way; triggered Jul-2024 without one' },
    { label: 'Cycle composite', value: cyc ? `${fmt(cyc.score, 0)}/100` : '—', meta: cycPh ? cycPh.label : '', status: cycPh ? (cycPh.pct >= 80 ? 'warn' : cycPh.pct >= 60 ? 'caution' : 'ok') : '', threshold: 'Average percentile of 5 signals; above 65 before 2001 and 2008, and also in 1998, 2011 and 2023-24 with no recession' },
  ]);

  await asOfLine('asof', { a: data.PAYEMS, b: data.CPILFESL, c: data.NFCI, d: data.T10Y3M });
  // Historical comparison: after the page is usable, and never able to break it.
  if ($el('analog')) import('/macro/analog.js').then(m => m.renderAnalog({ S, data })).catch(e => { console.warn('[analog]', e); const a = $el('analog'); if (a) a.hidden = true; });
  el('last-updated').textContent = '';
  setStatus('live', 'Snapshot data');
}

main().catch(err => { console.error(err); setStatus('error', 'Error loading data'); el('verdict').textContent = 'Data failed to load: ' + err.message; });
