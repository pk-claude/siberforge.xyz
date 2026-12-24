// The nine readings behind the Cycle summary: six composite scores, growth,
// financial conditions and the policy rate. Used here and on the front page.
import { el, last, at, addDays, todayIso, ordinal, esc } from '/lib/sf-kit.js';
import { F } from '/lib/metrics.js';
import { spark, scoreSeries } from '/lib/desk.js';
import { computeComposite, phaseFor, inputSpread } from '/lib/composite-scores.js';

const SCORES = [['cycle', 'Recession risk', '/macro/cycle/'], ['labor', 'Labor market weakness', '/macro/labor/'], ['inflation', 'Inflation persistence', '/macro/inflation/'],
  ['consumer', 'Consumer stress', '/macro/consumer/'], ['housing', 'Housing weakness', '/macro/housing/'], ['credit', 'Credit and money tightness', '/macro/credit/']];
const M = '\u2212';

export function scoreRows(S, data, hist) {
  const ago = n => addDays(todayIso(), -n), z = F.chg(2), num = F.num(0);
  const rows = SCORES.map(([k, name, href]) => {
    const s = S.scores[k]; if (!s) return null;
    const ph = phaseFor(k, s.score), a = computeComposite(k, data, ago(91)), b = computeComposite(k, data, ago(365)), sp = inputSpread(s);
    const top = [...s.signals].sort((p, q) => q.score - p.score)[0];
    return { k, name, href, sub: 'score, 0 to 100', now: num(s.score), word: ph.label, m3: a ? num(a.score) : '', m12: b ? num(b.score) : '', d3: a ? s.score - a.score : null, series: scoreSeries(hist, k), pos: ph.pct ?? s.score,
      why: `${top.name} ${String(top.raw).replace(/^-/, M)}${sp && sp.split ? '<span class="dk-sub">inputs disagree widely</span>' : ''}` };
  }).filter(Boolean);
  const c = S.call, h = c ? c.history : [], back = n => h[h.length - 1 - n];
  const growth = c && { k: 'growth', name: 'Growth', href: '/macro/growth/', sub: 'against its ten-year norm, in standard deviations', now: z(c.g), word: Math.abs(c.g) < 0.25 ? 'Near normal' : c.g > 0 ? 'Above normal' : 'Below normal', m3: z(back(3).g), m12: z(back(12).g),
    series: h.map(o => ({ date: o.ym + '-01', value: o.g })), pos: Math.max(0, Math.min(100, 50 - c.g * 25)), why: S.cfnai ? `Chicago Fed activity index ${F.num(2)(S.cfnai.value)}` : '' };
  const nf = data.NFCI || [], v = (d, n) => { const p = at(d, addDays(last(d).date, -n)); return p ? p.value : NaN; };
  const cond = nf.length && { k: 'nfci', name: 'Financial conditions', href: '/macro/credit/', sub: 'Chicago Fed index, above zero = tight', now: F.num(2)(S.nfci.value), word: S.nfciPct < 33 ? 'Looser than usual' : S.nfciPct > 67 ? 'Tighter than usual' : 'About usual', m3: F.num(2)(v(nf, 91)), m12: F.num(2)(v(nf, 364)), series: nf, pos: S.nfciPct, why: `Tighter than ${Math.round(S.nfciPct)}% of the last 20 years` };
  const st = S.stance, rh = S.realHist, pol = rh.length && { k: 'policy', name: 'Fed policy', href: '/macro/policy/', sub: 'fed funds rate less core PCE inflation', now: F.pct(1)(S.realFF), word: st.label.charAt(0).toUpperCase() + st.label.slice(1), m3: F.pct(1)(v(rh, 91)), m12: F.pct(1)(v(rh, 364)), series: rh, pos: S.realPct,
    why: S.neutralReal != null ? `Neutral is about ${F.pct(1)(S.neutralReal)}` : '' };
  return [rows[0], growth, ...rows.slice(1), cond, pol].filter(Boolean);
}

// `short` leaves out the heading, the year-ago figure and the last column.
export function scorecard(host, rows, { short = false } = {}) {
  const h = typeof host === 'string' ? el(host) : host;
  h.innerHTML = `${short ? '' : `<div class="dk-bar"><h2>Scorecard</h2><span class="dk-bar-note">Scores rank each area against its own last 20 years; higher means more risk</span></div>`}
    <div class="dk-panel dk-scroll"><table class="dk-table dk-table--wide dk-scorecard" style="margin-top:10px"><thead><tr><th scope="col"><span class="sr-only">Area</span></th><th scope="col">Today</th><th scope="col">Reading</th><th scope="col">3 months ago</th>${short ? '' : '<th scope="col">Year ago</th>'}<th scope="col">10 years</th><th scope="col"><span class="dk-ends"><span>less</span><span>risk</span><span>more</span></span></th>${short ? '' : '<th scope="col">Highest-ranked input</th>'}</tr></thead><tbody>${rows.map(r => `<tr><th scope="row"><a href="${r.href}">${r.name}</a><span class="dk-sub">${r.sub}</span></th>
      <td class="dk-now">${r.now}</td><td>${r.word}</td><td class="dk-old">${r.m3}</td>${short ? '' : `<td class="dk-old">${r.m12}</td>`}<td>${spark(r.series, 10)}</td>
      <td title="${esc(`${ordinal(Math.round(r.pos))} percentile of its own history`)}"><span class="dk-gauge"><u style="left:50%"></u><i style="left:${r.pos.toFixed(0)}%"></i></span></td>${short ? '' : `<td>${r.why}</td>`}</tr>`).join('')}</tbody></table></div>`;
}
