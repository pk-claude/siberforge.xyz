// The downloads page: one row per file the refresh writes (supply/indicators.js),
// with its latest value and date from supply/data/snapshot.json.
import { page, lede } from '/lib/desk.js';
import { period } from '/lib/metrics.js';
import { el } from '/lib/sf-kit.js';
import { CATEGORIES, INDICATORS } from '/supply/indicators.js';

const SOURCE = { fred: 'FRED', eia: 'EIA', yahoo: 'Yahoo Finance', derived: 'Siberforge calculation', 'scrape:cass': 'Cass Information Systems', 'scrape:nyfed-gscpi': 'New York Fed', 'scrape:shipbunker': 'Ship &amp; Bunker', 'scrape:imf-portwatch': 'IMF PortWatch', 'scrape:bts-borders': 'Bureau of Transportation Statistics', 'scrape:reshoring': 'Reshoring Initiative' };
const FREQ = { daily: ['Daily', 'D', 14], weekly: ['Weekly', 'W', 28], monthly: ['Monthly', 'M', 150], quarterly: ['Quarterly', 'Q', 300], annual: ['Yearly', 'Q', 900] };
const value = (v, d) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '\u2212');
const when = (i, date) => (i.freq === 'annual' ? date.slice(0, 4) : period(FREQ[i.freq][1], date));

page(async () => {
  const { series, generatedAt } = await (await fetch('/supply/data/snapshot.json')).json();
  const rows = INDICATORS.filter(i => series[i.id]?.lastDate), made = new Date(generatedAt);
  // Behind: further back than this kind of release ever is.
  const behind = i => (made - new Date(series[i.id].lastDate)) / 864e5 > FREQ[i.freq][2];
  const late = rows.filter(behind);
  lede({
    lede: `${rows.length} supply-chain series, each as a CSV file with its full history.`,
    body: `Last refreshed ${made.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' })}. ${late.length ? `${late.length} ${late.length === 1 ? 'series has' : 'series have'} had no new data for longer than usual: ${late.map(i => i.label).join('; ')}.` : 'No series is behind its usual schedule.'}`,
  });
  el('table').innerHTML = `<div class="dk-bar"><h2>Files</h2><a class="dk-bar-note" href="/supply/data/bundle.zip" download>Download everything (.zip)</a></div><div class="dk-panel dk-scroll"><table class="dk-table dk-table--wide">${Object.entries(CATEGORIES).map(([key, title]) => `<tbody><tr class="dk-group"><th scope="rowgroup">${title}</th>${['Latest', 'Period', 'Published', 'Source', 'File'].map(c => `<td class="dk-old">${c}</td>`).join('')}</tr>${rows.filter(i => i.category === key).map(i => {
    const s = series[i.id], src = i.source === 'fred' ? `FRED <a href="https://fred.stlouisfed.org/series/${i.sourceId}" target="_blank" rel="noopener">${i.sourceId}</a>` : SOURCE[i.source];
    return `<tr id="${i.id}"><th scope="row">${i.label}<span class="dk-sub">${i.unit}</span></th><td class="dk-now">${value(s.lastValue, i.decimals)}</td><td class="dk-old">${when(i, s.lastDate)}${behind(i) ? ' <span class="dk-new">Late</span>' : ''}</td><td class="dk-old">${FREQ[i.freq][0]}</td><td class="dk-old">${src}</td><td><a href="/supply/data/history/${i.id}.csv" download aria-label="${i.label}, CSV">CSV</a></td></tr>`;
  }).join('')}</tbody>`).join('')}</table></div>`;
});
