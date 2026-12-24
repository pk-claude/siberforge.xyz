// "When did it last look like this?" on the Cycle summary page.
//
// Compares today's scores with the same scores at every past month-end
// (data/macro/state-history.json, written by scripts/build-state.mjs from the
// same code the page runs) and reports the closest matches and what followed.
// A description of history, never a forecast: the wording here is deliberate.
import { charts } from '/lib/desk.js';
import { F } from '/lib/metrics.js';
import { el, addDays, at, last, prices, monthName, todayIso } from '/lib/sf-kit.js';
import { KINDS, dialDistance } from '/macro/state-core.js';

// A past month qualifies as a match only if every score had at least this much
// of its inputs (by weight). Several inputs start in the 2000s, so earlier
// scores rest on fewer series; those cells are marked.
const MIN_COVERAGE = 60;
const FIXED = [['2007-12-31', 'eve of the financial crisis'], ['2020-02-29', 'month before Covid'], ['2022-06-30', 'inflation peak']];
const NAME = { cycle: 'Recession risk', labor: 'Labor market weakness', inflation: 'Inflation persistence', credit: 'Credit and money tightness', housing: 'Housing weakness', consumer: 'Consumer stress' };
const asVec = r => ({ scores: Object.fromEntries(KINDS.map((k, i) => [k, r.s[i]])), growthZ: r.g, inflationZ: r.i });

export async function analog(host, S, hist) {
  const h = el(host); if (!hist) { h.hidden = true; return; }
  const now = { scores: Object.fromEntries(KINDS.map(k => [k, S.scores[k] ? S.scores[k].score : null])), growthZ: S.latest ? S.latest.growthZ : null, inflationZ: S.latest ? S.latest.inflationZ : null };
  // Matches must be at least two years old: the months just behind us resemble
  // today trivially and their aftermath is still unfolding.
  const cutoff = addDays(todayIso(), -730);
  const rows = hist.rows.map(r => ({ ...r, dist: dialDistance(now, asVec(r)), full: r.c.every(c => c >= MIN_COVERAGE) }));
  const eligible = rows.filter(r => r.dist != null && r.full && r.d <= cutoff);
  if (!eligible.length) { h.hidden = true; return; }

  // Closest months, at least 18 months apart so one episode is counted once.
  const picks = [];
  for (const r of [...eligible].sort((a, b) => a.dist - b.dist)) {
    if (picks.every(p => Math.abs(new Date(p.d) - new Date(r.d)) > 548 * 864e5)) picks.push(r);
    if (picks.length === 3) break;
  }
  // The closest tenth of months. Neighbouring months share an episode, so the
  // sample is small and is reported as a count.
  const known = eligible.filter(r => r.rec && r.rec !== 'already in one');
  const near = [...known].sort((a, b) => a.dist - b.dist).slice(0, Math.max(10, Math.round(known.length / 10)));
  const began = a => a.filter(r => r.rec === 'began within 12 months').length;
  let spells = 0, prev = null; for (const d of near.map(r => r.d).sort()) { if (!prev || new Date(d) - new Date(prev) > 400 * 864e5) spells++; prev = d; }

  const n0 = F.num(0), z = F.chg(2), cols = [...picks.map((r, i) => ({ r, sub: ['closest match', 'second closest', 'third closest'][i] })), ...FIXED.map(([d, sub]) => ({ r: rows.find(x => x.d === d), sub })).filter(c => c.r)];
  const row = (name, today, fn, cls = '') => `<tr class="${cls}"><th scope="row">${name}</th><td class="dk-now">${today}</td>${cols.map(c => `<td>${fn(c.r)}</td>`).join('')}</tr>`;
  h.innerHTML = `<div class="dk-bar"><h2>When did it last look like this?</h2><span class="dk-bar-note">Resemblance, not a forecast</span></div>
    <p class="dk-body" style="margin:0 0 12px !important">Of the ${near.length} past months most like today, a recession began within a year of <b>${began(near)}</b> (${n0(began(near) / near.length * 100)}%, against ${n0(began(known) / known.length * 100)}% for all months since ${eligible[0].d.slice(0, 4)}). Those months come from only ${spells} separate stretch${spells === 1 ? '' : 'es'} of history, so treat this as a handful of episodes and not as a statistical result.</p>
    <div class="dk-grid"><div class="dk-panel dk-scroll" style="grid-column:span 2"><table class="dk-table" style="margin-top:10px"><thead><tr><th scope="col"><span class="sr-only">Measure</span></th><th scope="col">Today</th>${cols.map(c => `<th scope="col">${monthName(c.r.d)}<span class="dk-sub">${c.sub}</span></th>`).join('')}</tr></thead><tbody>
      ${row('Growth, against normal', z(now.growthZ), r => z(r.g))}${row('Core inflation, against normal', z(now.inflationZ), r => z(r.i))}
      ${KINDS.map((k, i) => row(NAME[k], n0(now.scores[k]), r => (r.s[i] == null ? '\u2014' : n0(r.s[i]) + (r.c[i] < 100 ? '<span title="Fewer inputs existed then">*</span>' : '')))).join('')}
      ${row('Fed funds rate after inflation', F.pct(1)(S.realFF), r => (r.ff == null ? '\u2014' : F.pct(1)(r.ff)))}
      ${row('Gap to today, in points', '', r => n0(r.dist))}
      ${row('Recession within 12 months?', '', r => ({ 'none within 12 months': 'No', 'began within 12 months': '<b>Yes</b>', 'already in one': 'Already in one' }[r.rec] || '\u2014'), 'dk-after')}
      ${row('Unemployment, next 12 months', '', r => (r.u12 == null ? '\u2014' : F.pp(1)(r.u12)))}
      <tr id="analog-spx">${`<th scope="row">S&amp;P 500, next 12 months</th><td></td>${cols.map(() => '<td class="dk-old">\u2026</td>').join('')}`}</tr></tbody></table></div><div id="analog-chart" class="dk-fill"></div></div>`;
  const series = rows.filter(r => r.dist != null && r.full).map(r => ({ date: r.d, value: r.dist }));
  await charts('analog-chart', [{ title: 'How far each month was from today', unit: 'Points; lower = more alike', f: n0, dec: 0, zero: true, trim: false, series: [{ name: 'Gap', data: series }], src: 'Siberforge, from the six scores and the two regime readings' }], { bare: true, range: 'Max' });

  // Prices are optional: without them the row is dropped.
  const tr = el('analog-spx'), px = (await prices(['SPY'], 35)).SPY || [], l = last(px);
  if (!l) { tr.remove(); return; }
  const fwd = d => { const a = at(px, d), b = at(px, addDays(d, 365)); return a && b && l.date >= addDays(d, 358) && a.date >= addDays(d, -10) ? (b.value / a.value - 1) * 100 : null; };
  tr.innerHTML = `<th scope="row">S&amp;P 500, next 12 months <span class="dk-old">with dividends</span></th><td></td>${cols.map(c => { const v = fwd(c.r.d); return `<td>${v == null ? '\u2014' : F.spct(0)(v)}</td>`; }).join('')}`;
}
