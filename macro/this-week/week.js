// This week: what came out, what moved most for its own history, what is next.
import { el, addDays, todayIso, daysBetween, fred, ordinal } from '/lib/sf-kit.js';
import { page, lede, quotes, shortDay, isOut } from '/lib/desk.js';
import { upcoming } from '/lib/calendar.js';
import { WATCH_IDS, scan, changeText, sizeWords, headline } from '/macro/this-week/scan.js';

const MARKETS = [['SPY', 'S&amp;P 500 (SPY)', '/markets/'], ['QQQ', 'Nasdaq-100 (QQQ)', '/markets/'], ['IWM', 'Russell 2000 (IWM)', '/markets/'], ['RSP', 'S&amp;P 500 equal weight (RSP)', '/markets/'],
  ['EFA', 'Developed markets outside the US (EFA)', '/markets/global/'], ['EEM', 'Emerging markets (EEM)', '/markets/global/'], ['TLT', 'Treasuries, 20 years and longer (TLT)', '/markets/bonds/'], ['HYG', 'High-yield bonds (HYG)', '/markets/bonds/'],
  ['GLD', 'Gold (GLD)', '/markets/global/'], ['USO', 'Crude oil (USO)', '/markets/global/'], ['UUP', 'US dollar (UUP)', '/markets/global/']];

const cells = r => `<td class="dk-now">${r.f(r.last.value)}</td><td class="dk-old">${r.f(r.prior.value)}</td><td>${changeText(r)}</td>`;
const name = r => `<th scope="row"><a href="${r.page}">${r.name}</a><span class="dk-sub">${r.daily ? 'week to ' : ''}${r.period}</span></th>`;
const panel = (title, hint, head, rows, empty) => `<div class="dk-panel dk-scroll">${title ? `<div class="dk-panel-head"><h3>${title}</h3><span class="dk-hint">${hint}</span></div>` : ''}
  ${rows.length ? `<table class="dk-table"><thead><tr><th scope="col"><span class="sr-only">Series</span></th>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>` : `<div class="dk-empty" style="min-height:90px">${empty}</div>`}</div>`;

// "Highest since Mar 2001", when it has been at least a year.
function edge(r) {
  const hi = r.pct >= 50;
  if (r.pct >= 100 || r.pct <= 0) return `20-year ${hi ? 'high' : 'low'}`;
  if (r.since && daysBetween(r.since, r.last.date) > 400) return `${hi ? 'Highest' : 'Lowest'} since ${new Date(r.since + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })}`;
  return hi ? `Higher than ${r.pct}% of readings` : `Lower than ${100 - r.pct}% of readings`;
}

page(async () => {
  const [d, man, next] = await Promise.all([fred(WATCH_IDS, '1995-01-01'), window.SF_FRED.manifest(), upcoming(21)]);
  const rows = scan(d, man), out = rows.filter(r => r.released), today = todayIso();
  const ends = rows.filter(r => r.pct >= 95 || r.pct <= 5).sort((a, b) => Math.abs(b.pct - 50) - Math.abs(a.pct - 50)).slice(0, 10);
  const moves = [...rows].sort((a, b) => Math.abs(b.z) - Math.abs(a.z)).slice(0, Math.max(6, ends.length)); // the two tables end level

  // ---- head ----
  const jobs = out.find(r => r.id === 'PAYEMS'), big = moves.filter(r => Math.abs(r.z) >= 2), n = next.find(i => !isOut(i.date, man) && !['Jobless Claims', 'Mortgage Rates', 'Sticky CPI'].includes(i.short));
  const low = s => s.replace(/^(?!GDP|CPI|Case|Baa|Atlanta|Chicago)[A-Z](?=[a-z])/, c => c.toLowerCase());
  lede({
    lede: headline(rows) ? headline(rows) + '.' : 'No tracked monthly or weekly series was updated in the last seven days.',
    body: `${out.length ? `${out.length} tracked series ${out.length === 1 ? 'was' : 'were'} updated in the last seven days. ` : ''}${big.length ? `${big.length === 1 ? 'One' : big.length} of all ${rows.length} moved at least twice as much as usual at the latest reading: ${big.slice(0, 4).map(r => `${low(r.name)} (${changeText(r)}, to ${r.f(r.last.value)})`).join('; ')}. ` : 'None moved unusually far for its own history. '}${jobs ? `The three-month average for payrolls is ${jobs.f(jobs.avg3)}. ` : ''}${n ? `Next major release: ${low(n.name)}, ${shortDay(n.date)}.` : ''}`,
  });
  const cal = el('releases'); cal.className = 'dk-panel';
  cal.innerHTML = `<div class="dk-list-h">Coming up, next three weeks</div><ul class="dk-list">${next.filter(i => !isOut(i.date, man)).slice(0, 8).map(i => `<li><span><a href="${i.href}">${i.name}</a></span><span class="dk-sub">${i.date === today ? 'Today' : shortDay(i.date)}</span></li>`).join('') || '<li>Nothing tracked is due.</li>'}</ul>`;

  // ---- tables ----
  el('released').innerHTML = `<div class="dk-bar"><h2>Released in the last seven days</h2><span class="dk-bar-note">Size is measured against ten years of the series&rsquo; own changes</span></div>` +
    panel('', '', ['Latest', 'Prior', 'Change', 'Year ago', 'Size of the move', 'Updated'],
      out.map(r => `<tr>${name(r)}${cells(r)}<td class="dk-old">${r.yearAgo ? r.f(r.yearAgo.value) : ''}</td><td>${changeText(r) === 'unchanged' ? 'None' : sizeWords(r.z)}</td><td class="dk-old">${shortDay(r.released)}</td></tr>`), 'Nothing tracked was updated in the last seven days.').replace('class="dk-table"', 'class="dk-table dk-table--wide" style="margin-top:10px"');
  el('moves').innerHTML = `<div class="dk-bar"><h2>What stands out</h2><span class="dk-bar-note">All ${rows.length} tracked series, whenever they were last updated</span></div><div class="dk-grid dk-grid--2">` +
    panel('Largest moves for their own history', '2.0 or more is uncommon', ['Latest', 'Prior', 'Change', 'Size'], moves.map(r => `<tr>${name(r)}${cells(r)}<td class="dk-now">${Math.abs(r.z).toFixed(1)}&times;</td></tr>`), '') +
    panel('At the edge of their 20-year range', 'top or bottom 5%', ['Latest', 'Year ago', 'Where that is'], ends.map(r => `<tr>${name(r)}<td class="dk-now">${r.f(r.last.value)}</td><td class="dk-old">${r.yearAgo ? r.f(r.yearAgo.value) : ''}</td><td>${edge(r)}</td></tr>`), 'Nothing is in the top or bottom 5% of its range.') + '</div>';
  await quotes('markets', { title: 'Markets', note: 'total return, dividends included', items: MARKETS });
});
