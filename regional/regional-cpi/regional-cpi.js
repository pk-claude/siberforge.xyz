// Inflation by region: the four census regions and the metro areas BLS prices
// every month or every second month.
import { page, lede, releases, charts, bars } from '/lib/desk.js';
import { F } from '/lib/metrics.js';
import { fred, last, monthName, el } from '/lib/sf-kit.js';

const REGIONS = { CUUR0100SA0: 'Northeast', CUUR0200SA0: 'Midwest', CUUR0300SA0: 'South', CUUR0400SA0: 'West' };
// Areas whose FRED series is still updated. BLS redrew its sample in 2018, and
// the old codes for Atlanta, Los Angeles, Minneapolis and Phoenix stopped then.
const METROS = {
  CUURA101SA0: 'New York', CUURA102SA0: 'Philadelphia', CUURA103SA0: 'Boston', CUURA207SA0: 'Chicago', CUURA208SA0: 'Detroit',
  CUURA319SA0: 'Washington', CUURA320SA0: 'Miami', CUURA316SA0: 'Houston', CUURA318SA0: 'Dallas', CUURA422SA0: 'San Francisco', CUURA423SA0: 'Seattle',
};
const NAMES = { ...REGIONS, ...METROS }, ago = d => `${d.slice(0, 4) - 1}${d.slice(4)}`;

// Metro areas are priced every second month, so "a year ago" is looked up by
// date. Counting 12 readings back would give the change over two years.
function yearly(a) {
  const by = new Map(a.map(o => [o.date, o.value]));
  return a.filter(o => by.get(ago(o.date))).map(o => ({ date: o.date, value: (o.value / by.get(ago(o.date)) - 1) * 100 }));
}

page(async () => {
  const d = await fred([...Object.keys(NAMES), 'CPIAUCSL'], '1995-01-01'), pct = F.pct(1);
  const s = Object.fromEntries(Object.entries(d).map(([k, a]) => [k, yearly(a)])), us = last(s.CPIAUCSL);
  const row = id => { const l = last(s[id]), p = l && s[id].find(o => o.date === ago(l.date)); return l && { id, name: NAMES[id] || 'United States', value: l.value, change: p ? l.value - p.value : null, date: l.date, ref: id === 'CPIAUCSL' }; };
  const reg = Object.keys(REGIONS).map(row).sort((a, b) => b.value - a.value), met = Object.keys(METROS).map(row).filter(Boolean).sort((a, b) => b.value - a.value);
  const hot = reg[0], cold = reg[3];
  lede({
    lede: `Prices are rising fastest in the ${hot.name} and slowest in the ${cold.name}.`,
    body: `Consumer prices in the ${hot.name} are up <b>${pct(hot.value)}</b> from a year ago, against <b>${pct(cold.value)}</b> in the ${cold.name} and ${pct(us.value)} for the country. Among the metro areas with current data, <b>${met[0].name}</b> is highest at ${pct(met[0].value)} and <b>${met.at(-1).name}</b> lowest at ${pct(met.at(-1).value)}.`,
  });
  await releases('releases', ['CPI', 'PCE', 'Employment']);
  await charts('charts', [
    { title: 'Northeast and Midwest', unit: 'Consumer prices, % change from a year ago', f: pct, suf: '%', series: [{ name: 'Northeast', data: s.CUUR0100SA0 }, { name: 'Midwest', data: s.CUUR0200SA0, c: 2 }, { name: 'US', data: s.CPIAUCSL, c: 'ref', dash: true }], src: 'BLS' },
    { title: 'South and West', unit: 'Consumer prices, % change from a year ago', f: pct, suf: '%', series: [{ name: 'South', data: s.CUUR0300SA0 }, { name: 'West', data: s.CUUR0400SA0, c: 2 }, { name: 'US', data: s.CPIAUCSL, c: 'ref', dash: true }], src: 'BLS' },
  ], { cols: 2 });
  const all = [...reg, ...met, row('CPIAUCSL')], title = r => `${r.name}: ${monthName(r.date)}`;
  const panel = (t, hint, rows, f) => `<div class="dk-panel"><div class="dk-panel-head"><h3>${t}</h3><span class="dk-hint">${hint}</span></div>${bars(rows.map(r => ({ ...r, title: title(r) })), f)}</div>`;
  el('metros').innerHTML = `<div class="dk-bar"><h2>Regions and metro areas</h2><span class="dk-bar-note">Readings from ${monthName(met.reduce((a, r) => r.date < a ? r.date : a, us.date))} to ${monthName(us.date)}</span></div><div class="dk-grid dk-grid--2">${
    panel('Inflation now', '% change from a year ago', [...all].sort((a, b) => b.value - a.value), F.spct(1))}${
    panel('Compared with a year earlier', 'Change in the rate, points', all.filter(r => r.change != null).map(r => ({ ...r, value: r.change })).sort((a, b) => b.value - a.value), F.pp(1))}</div>`;
});
