// Signal record page: four recession triggers, whether each is on, and how
// each has done since its data begin. The arithmetic is in recession-core.js.
import { page, lede, kpis, charts } from '/lib/desk.js';
import { F } from '/lib/metrics.js';
import { fred, last } from '/lib/sf-kit.js';
import { SERIES, HISTORY_START, SIGNALS, computeSignals, compositeOverTime, calibrate, isTriggered } from '/macro/recession/recession-core.js';

// Plain names; spreads are shown in basis points like everywhere else.
const NAMES = { sahm: ['Jobs', 'Sahm rule'], curve: ['Interest rates', '10-year minus 3-month yield'], credit: ['Credit', 'Baa spread over the 10-year'], activity: ['Activity', 'Chicago Fed index, 3-month average'] };
const BP = new Set(['curve', 'credit']);
const NOTES = {
  sahm: 'Confirms a recession within months of its start.', curve: 'The only one that fires well ahead, by 6 to 18 months, and the one with the longest false alarm.',
  credit: 'Fires when lenders pull back, usually once trouble has begun.', activity: 'The Chicago Fed\u2019s own rule of thumb for a recession having begun.',
};
const month = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });

page(async () => {
  const raw = await fred(SERIES, HISTORY_START), { signals, seriesBySignal } = computeSignals(raw), count = compositeOverTime(seriesBySignal);
  const on = signals.filter(s => s.triggered), k = id => (BP.has(id) ? 100 : 1), f = id => (BP.has(id) ? F.num(0, ' bp') : F.num(2));
  const cal = signals.map(s => [s, calibrate(seriesBySignal[s.id], v => isTriggered(v, s), raw.USREC)]);
  const two = calibrate(count.map(o => ({ date: o.date, value: o.count })), v => v >= 2, raw.USREC);
  const caught = cal.reduce((a, [, c]) => a + c.caught, 0), cover = cal.reduce((a, [, c]) => a + c.covered, 0), fa = cal.reduce((a, [, c]) => a + c.falseAlarms.length, 0);
  lede({
    lede: on.length ? `${on.length} of 4 recession signals ${on.length === 1 ? 'is' : 'are'} on.` : 'None of the four recession signals is on.',
    body: `Each signal is on or off against a fixed trigger. Together they have caught ${caught} of ${cover} chances to flag a recession and raised ${fa} false alarms. ${on.length ? `On now: ${on.map(s => NAMES[s.id][1].toLowerCase()).join(', ')}. ` : ''}Two or more at once is the reading to take seriously: ${two.falseAlarms.length ? `it has been wrong ${two.falseAlarms.length === 1 ? 'once' : two.falseAlarms.length + ' times'} (${[...new Set(two.falseAlarms)].join(', ')})` : 'it has not given a false alarm'} since ${two.since.slice(0, 4)}, but it mostly comes at the start of a recession and not before.`,
  });
  kpis('kpis', signals.map(s => ({ name: NAMES[s.id][0], when: month(s.currentDate), val: f(s.id)(s.currentValue * k(s.id)), series: s.series, meta: `<span>${s.triggered ? '<b class="down">On</b>' : '<b>Off</b>'}, on ${s.direction === 'above' ? 'at' : 'below'} <b>${f(s.id)(s.threshold * k(s.id))}</b></span>` })));
  const mo = n => `${n} month${n === 1 ? '' : 's'}`;
  const when = c => (c.medianLead == null ? '\u2014' : c.medianLead > 0 ? `${mo(c.medianLead)} before` : c.medianLead === 0 ? 'same month' : `${mo(-c.medianLead)} after`);
  const row = (name, sub, c) => `<tr><th scope="row">${name}<span class="dk-sub">${sub}</span></th><td class="dk-now">${c.caught} of ${c.covered}</td><td>${when(c)}</td><td>${c.onMonths ? `${Math.round(c.onFollowed / c.onMonths * 100)}%` : '\u2014'}</td><td class="dk-old">${c.baseRate == null ? '\u2014' : Math.round(c.baseRate) + '%'}</td><td>${c.falseAlarms.length} of ${c.episodes}<span class="dk-sub">${[...new Set(c.falseAlarms)].join(', ') || 'none'}</span></td><td class="dk-old">${c.since.slice(0, 4)}</td></tr>`;
  document.getElementById('record').innerHTML = `<div class="dk-bar"><h2>Track record</h2><span class="dk-bar-note">Computed from the data each time the page loads</span></div>
    <div class="dk-panel dk-scroll"><table class="dk-table dk-table--wide" style="margin-top:10px"><thead><tr><th scope="col">Signal</th><th scope="col">Recessions caught</th><th scope="col">Typical timing</th><th scope="col">When on, recession within a year</th><th scope="col">Any month</th><th scope="col">False alarms</th><th scope="col">Data since</th></tr></thead><tbody>
    ${cal.map(([s, c]) => row(NAMES[s.id][0], NAMES[s.id][1], c)).join('')}${row('Two or more at once', 'Any two of the four', two)}</tbody></table></div>`;
  await charts('charts', [
    { title: 'How many signals were on', unit: 'Out of four', span: 2, f: F.num(0), dec: 0, min: 0, max: 4, series: [{ name: 'Signals on', data: count.map(o => ({ date: o.date, value: o.count })), step: true, c: 2 }], src: 'Siberforge, from FRED data' },
    ...signals.map(s => ({ title: NAMES[s.id][0], unit: NAMES[s.id][1] + (BP.has(s.id) ? ', basis points' : ''), f: f(s.id), dec: BP.has(s.id) ? 0 : undefined, refs: [{ v: s.threshold * k(s.id), label: `Signal ${s.direction === 'above' ? 'at' : 'below'} ${f(s.id)(s.threshold * k(s.id))}` }], series: [{ name: NAMES[s.id][1], data: s.series.map(o => ({ date: o.date, value: o.value * k(s.id) })), c: 1 }], note: NOTES[s.id], src: { sahm: 'St. Louis Fed, first-release data', curve: 'Treasury', credit: 'Moody\u2019s', activity: 'Chicago Fed' }[s.id] })),
  ], { range: 'Max', cols: 2, note: 'Opens on the full record, because the record is the point of this page' });
});
