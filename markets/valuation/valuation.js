// Valuation page: what the S&P 500 and Nasdaq-100 cost against their profits,
// by index, by sector and by company.
import { page, lede, kpis, charts, bars, modal, shortDay } from '/lib/desk.js';
import { F } from '/lib/metrics.js';
import { el, esc, fred, at, monthName } from '/lib/sf-kit.js';

const get = f => fetch(`/markets/valuation/${f}`).then(r => { if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); });
// Yahoo's sector names in the words used on the rest of the site.
const SECTOR = { Technology: 'Technology', 'Communication Services': 'Communications', 'Consumer Cyclical': 'Consumer discretionary', 'Consumer Defensive': 'Consumer staples', 'Financial Services': 'Financials', Healthcare: 'Health care', Industrials: 'Industrials', Energy: 'Energy', 'Basic Materials': 'Materials', Utilities: 'Utilities', 'Real Estate': 'Real estate', Financials: 'Financials' };
const x1 = F.num(1), pos = v => (v > 0 ? v : null), pe = v => (v > 0 ? (v >= 1000 ? F.comma(0)(v) : x1(v)) : '<span class="dk-old">\u2014</span>');
const usd = v => (v == null ? '\u2014' : Math.abs(v) >= 1e12 ? `$${(v / 1e12).toFixed(2)}T` : `$${(v / 1e9).toFixed(Math.abs(v) >= 1e10 ? 0 : 1)}B`), p1 = v => (v == null ? '\u2014' : F.pct(1)(v * 100));
const shortName = n => n.replace(/,? (Class [A-C] )?(Common|Ordinary) (Stock|Shares?).*$/, '').replace(/,? (Inc|Incorporated|Corp|Corporation|Ltd|Limited|plc|N\.V)\.?$/i, '');
const median = a => { const s = a.filter(v => v > 0).sort((p, q) => p - q), n = s.length >> 1; return s.length ? (s.length % 2 ? s[n] : (s[n - 1] + s[n]) / 2) : null; };
// Total market value over total earnings; losses count against the total.
const total = (rows, k) => { let cap = 0, e = 0; for (const r of rows) if (r.mc && r[k]) { cap += r.mc; e += r.mc / r[k]; } return cap / e; };

const COLS = [ // key, heading, cell, first click sorts high to low?
  ['n', 'Company', r => `<button type="button" class="dk-link" data-t="${r.t}">${esc(r.n)}</button> <span class="dk-old">${r.t}</span>`, false],
  ['s', 'Sector', r => r.s, false],
  ['fpe', 'Forward P/E', r => pe(r.fpe), false], ['tpe', 'Trailing P/E', r => pe(r.tpe), false], ['npe', 'P/E on 5-year earnings', r => pe(r.npe), false],
  ['mc', 'Market value', r => usd(r.mc), true], ['px', 'Price', r => F.usd(2)(r.px), true],
  ['rg', 'Sales growth', r => p1(r.rg), true], ['om', 'Operating margin', r => p1(r.om), true], ['div', 'Dividend yield', r => p1(r.div), true],
];

page(async () => {
  const [companies, hist, d] = await Promise.all([get('data/companies.json'), get('data/history.json'), fred(['DGS10'], '2015-01-01')]);
  // Prices and multiples from the latest daily file, the rest from the weekly one.
  const today = new Map((await get(`snapshots/${hist.latest}`)).rows.map(r => [r.t, r]));
  const all = companies.map(c => { const t = today.get(c.t) || c; return { ...c, n: shortName(c.n), px: t.px ?? c.px, mc: t.mc ?? c.mc, fpe: t.fpe, tpe: t.tpe, npe: t.npe, s: SECTOR[c.sec] || c.sec }; });
  const seen = new Set(), sp = all.filter(r => r.sp && !seen.has(r.n) && seen.add(r.n)); // one share class each
  const now = hist.days[hist.days.length - 1], first = hist.days[0], line = k => hist.days.map(o => ({ date: o.d, value: o[k] })), yld = k => hist.days.map(o => ({ date: o.d, value: 100 / o[k] }));
  const y10 = at(d.DGS10, now.d), ey = 100 / now.spf, gap = ey - y10.value, grow = (now.spt / now.spf - 1) * 100, when = shortDay(now.d).replace(/^\w+, /, ''), p1f = F.pct(1);
  const sect = [...new Set(sp.map(r => r.s))].map(s => { const rows = sp.filter(r => r.s === s); return { name: s, f: total(rows, 'fpe'), t: total(rows, 'tpe'), n: median(rows.map(r => r.npe)) }; }), byF = [...sect].sort((a, b) => a.f - b.f), dear = byF[byF.length - 1];
  const since = monthName(first.d);

  lede({
    lede: `The S&amp;P 500 costs ${x1(now.spf)} times expected profits, ${now.spf < first.spf ? 'down' : 'up'} from ${x1(first.spf)} in ${since}.`,
    body: `That is an earnings yield of <b>${p1f(ey)}</b>, against ${F.pct(2)(y10.value)} on the 10-year Treasury. On the profits of the last twelve months the index costs <b>${x1(now.spt)}</b> times, so the lower number depends on analysts being right that profits will be ${F.pct(0)(grow)} higher. The typical company costs ${x1(now.med)} times expected profits. ${dear.name} is the most expensive sector at ${x1(dear.f)} and ${byF[0].name.toLowerCase()} the cheapest at ${x1(byF[0].f)}.`,
  });
  const then = k => `<span>${since} <b>${x1(first[k])}</b></span>`;
  kpis('kpis', [
    { name: 'S&amp;P 500, forward P/E', val: x1(now.spf), series: line('spf'), when, meta: then('spf') },
    { name: 'S&amp;P 500, trailing P/E', val: x1(now.spt), series: line('spt'), when, meta: then('spt') },
    { name: 'Typical company, forward', val: x1(now.med), series: line('med'), when, meta: then('med') },
    { name: 'Nasdaq-100, forward P/E', val: x1(now.ndxf), series: line('ndxf'), when, meta: then('ndxf') },
    { name: 'Earnings yield less 10-year', val: F.pp(1)(gap), series: hist.days.map(o => ({ date: o.d, value: 100 / o.spf - at(d.DGS10, o.d).value })), when, meta: `<span>${since} <b>${F.pp(1)(100 / first.spf - at(d.DGS10, first.d).value)}</b></span>` },
    { name: 'Profit growth expected', val: F.spct(0)(grow), series: hist.days.map(o => ({ date: o.d, value: (o.spt / o.spf - 1) * 100 })), when, meta: `<span>${since} <b>${F.spct(0)((first.spt / first.spf - 1) * 100)}</b></span>` },
  ], {});

  el('index').innerHTML = `<div class="dk-bar"><h2>Index valuation</h2><span class="dk-bar-note">daily since ${since}, when this site began recording estimates</span></div><div id="index-charts"></div>`;
  const src = 'Yahoo Finance estimates; Siberforge calculation';
  await charts('index-charts', [
    { title: 'S&amp;P 500 price to earnings', unit: 'Times earnings', f: x1, dec: 0, series: [{ name: 'Last 12 months', data: line('spt'), c: 'ref' }, { name: 'Expected', data: line('spf'), c: 1 }], src },
    { title: 'Earnings yield against bonds', unit: 'Expected S&amp;P 500 earnings as a % of price, and the 10-year Treasury yield', f: F.pct(2), suf: '%', series: [{ name: 'Earnings yield', data: yld('spf'), c: 1 }, { name: '10-year Treasury', data: d.DGS10.filter(o => o.date >= first.d), c: 4 }], src: 'Yahoo Finance estimates, Treasury' },
    { title: 'Indexes and the typical company', unit: 'Times expected earnings', f: x1, dec: 0, series: [{ name: 'Nasdaq-100', data: line('ndxf'), c: 2 }, { name: 'S&amp;P 500', data: line('spf'), c: 1 }, { name: 'S&amp;P 500 median', data: line('med'), c: 3 }], src },
  ], { bare: true });

  const all500 = { name: 'S&amp;P 500', f: now.spf, t: now.spt, n: median(sp.map(r => r.npe)), ref: true };
  const panel = (title, hint, v, f) => `<div class="dk-panel"><div class="dk-panel-head"><h3>${title}</h3><span class="dk-hint">${hint}</span></div>${bars([...sect, all500].map(s => ({ name: s.name, value: v(s), ref: s.ref })).sort((a, b) => b.value - a.value), f)}</div>`;
  el('sectors').innerHTML = `<div class="dk-bar"><h2>S&amp;P 500 sectors</h2></div><div class="dk-grid">${panel('Forward P/E', 'on expected earnings', s => s.f, x1)}${panel('P/E on 5-year earnings', 'median company, on its five-year average', s => s.n, x1)}${panel('Profit growth expected', 'forward against last 12 months', s => (s.t / s.f - 1) * 100, F.spct(0))}</div>`;

  companyTable(all);
});

function companyTable(all) {
  const st = { index: 'sp', sector: '', q: '', key: 'mc', down: true, open: false }, host = el('companies'), sectors = [...new Set(all.map(r => r.s))].sort();
  host.innerHTML = `<div class="dk-bar"><h2>Companies</h2><div class="dk-bar-side">
      <div class="dk-range" role="group" aria-label="Index"><button type="button" data-i="sp" aria-pressed="true">S&amp;P 500</button><button type="button" data-i="ndx" aria-pressed="false">Nasdaq-100</button></div>
      <select class="dk-field" aria-label="Sector"><option value="">All sectors</option>${sectors.map(s => `<option>${s}</option>`).join('')}</select>
      <input class="dk-field" type="search" placeholder="Company or ticker" aria-label="Find a company" /></div></div>
    <div class="dk-panel dk-scroll"><table class="dk-table dk-table--wide" style="margin-top:10px"><thead></thead><tbody></tbody></table></div><p class="dk-more"></p>`;
  const draw = () => {
    const [, , , down1] = COLS.find(c => c[0] === st.key), text = st.key === 'n' || st.key === 's', val = r => (/pe$/.test(st.key) ? pos(r[st.key]) : r[st.key]);
    const rows = all.filter(r => r[st.index] && (!st.sector || r.s === st.sector) && (!st.q || r.t.toLowerCase().startsWith(st.q) || r.n.toLowerCase().includes(st.q)))
      .sort((a, b) => { const x = val(a), y = val(b); if (x == null || y == null) return (x == null) - (y == null); return (text ? x.localeCompare(y) : x - y) * (st.down ? -1 : 1) || b.mc - a.mc; });
    const show = st.open ? rows : rows.slice(0, 50);
    host.querySelector('thead').innerHTML = `<tr>${COLS.map(([k, h]) => `<th scope="col"${k === 's' ? ' class="dk-text"' : ''}${k === st.key ? ` aria-sort="${st.down ? 'descending' : 'ascending'}"` : ''}><button type="button" class="dk-sort" data-k="${k}">${h}</button></th>`).join('')}</tr>`;
    host.querySelector('tbody').innerHTML = show.map(r => `<tr>${COLS.map(([k, , cell], i) => (i ? `<td${k === 's' ? ' class="dk-text"' : k === 'fpe' ? ' class="dk-now"' : ''}>${cell(r)}</td>` : `<th scope="row">${cell(r)}</th>`)).join('')}</tr>`).join('') || `<tr><th scope="row" colspan="${COLS.length}">No company matches.</th></tr>`;
    host.querySelector('.dk-more').innerHTML = rows.length > 50 && !st.open ? `<button type="button" class="sf-btn" data-all>Show all ${rows.length}</button>` : `${rows.length} ${rows.length === 1 ? 'company' : 'companies'}`;
  };
  host.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.t) return company(all.find(r => r.t === b.dataset.t), all);
    if (b.dataset.i) { st.index = b.dataset.i; host.querySelectorAll('[data-i]').forEach(o => o.setAttribute('aria-pressed', String(o === b))); }
    else if (b.dataset.k) { const k = b.dataset.k; st.down = k === st.key ? !st.down : COLS.find(c => c[0] === k)[3]; st.key = k; } else st.open = true;
    draw();
    if (b.dataset.k) host.querySelector(`[data-k="${b.dataset.k}"]`).focus();
  });
  host.querySelector('select').addEventListener('change', e => { st.sector = e.target.value; draw(); });
  host.querySelector('input').addEventListener('input', e => { st.q = e.target.value.trim().toLowerCase(); draw(); });
  draw();
}

let monthly;
async function company(r, all) {
  const dlg = modal(r.n, { left: `<h2 class="dk-dialog-h">${esc(r.n)} <span class="dk-old">${r.t}</span></h2>` });
  const peers = (r.peers || []).map(p => all.find(o => o.t === p.t)).filter(Boolean);
  const vs = r.tpe > 0 && r.npe > 0 ? r.npe / r.tpe : null;
  const back = `the stock would cost ${x1(r.npe)} times earnings rather than ${x1(r.tpe)}`;
  const read = !vs ? '' : vs > 1.15 ? `Earnings are ${vs > 1.5 ? 'far ' : ''}above their five-year average. If they fell back to it, ${back}.` : vs >= 0.87 ? 'Earnings are close to their five-year average, so the two measures agree.' : `Earnings are below their five-year average. If they recovered to it, ${back}.`;
  dlg.querySelector('.dk-dialog-chart').innerHTML = `<div class="dk-company-chart"></div>${read ? `<p class="dk-note">${read}</p>` : ''}${r.desc ? `<p class="dk-src">${esc(r.desc.replace(/\s\S*$/, ''))}${r.desc.length >= 500 ? '\u2026' : ''}</p>` : ''}`;
  const rows = (h, a) => `<tr><th scope="row" colspan="2" class="dk-dialog-g">${h}</th></tr>${a.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`).join('')}`;
  dlg.querySelector('.dk-dialog-table').innerHTML = `<table><tbody>${rows('Valuation', [['Forward P/E', pe(r.fpe)], ['Trailing P/E', pe(r.tpe)], ['P/E on 5-year earnings', pe(r.npe)], ['Price to book', r.pb == null ? '\u2014' : x1(r.pb)], ['Market value', usd(r.mc)], ['Price', F.usd(2)(r.px)], ['52-week range', `${F.usd(0)(r.l52)}\u2013${F.usd(0)(r.h52)}`], ['Dividend yield', p1(r.div)]])
    }${rows('Business', [['Sector', r.s], ['Sales, last 12 months', usd(r.rev)], ['Net income', usd(r.ni)], ['Sales growth', p1(r.rg)], ['Gross margin', p1(r.gm)], ['Operating margin', p1(r.om)], ['Net margin', p1(r.pm)], ['Beta', r.beta == null ? '\u2014' : F.num(2)(r.beta)]])
    }${peers.length ? rows(r.peer_kind === 'sector' ? 'Same sector, forward P/E' : 'Same industry, forward P/E', peers.map(p => [`${esc(p.n)} <span class="dk-old">${p.t}</span>`, pe(p.fpe)])) : ''}</tbody></table>`;
  monthly = monthly || get('data/series.json');
  const s = (await monthly)[r.t] || [], col = k => s.filter(o => o[k] > 0).map(o => ({ date: o[0] + '-01', value: o[k] }));
  // A few months of near-zero earnings can send the ratio into the hundreds.
  const v = [...col(2), ...col(3)].map(o => o.value).sort((a, b) => a - b), cap = v.length && v[v.length - 1] > 3 * v[v.length >> 1] ? Math.ceil(2.5 * v[v.length >> 1] / 20) * 20 : undefined;
  if (!dlg.isConnected) return;
  const g = await charts(dlg.querySelector('.dk-company-chart'), [{ title: 'Price to earnings, five years', unit: `Month-end price over earnings per share${cap ? '; the highest readings are off the scale' : ''}`, f: x1, dec: 0, max: cap, series: [{ name: 'Last 12 months', data: col(2), c: 1 }, { name: 'On what it earned in the next 12 months', data: col(3), c: 3, dash: true }], src: 'Yahoo Finance; Siberforge calculation', empty: 'There is no five-year earnings history for this company.' }], { bare: true, cols: 1 });
  dlg.addEventListener('close', () => g.drop());
}
