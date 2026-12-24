// /tools/ticker/: the lookup box, and what the page does with symbols one of
// its two price sources does not know. Prices are faked.
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
const errors = [];
const t = async (l, f) => { try { await f(); console.log('  PASS', l); } catch (e) { console.log('  FAIL', l, '--', e.message); errors.push(l); } };
const has = (text, re) => { if (!re.test(text)) throw new Error(`${re} not in "${text}"`); };

const html = fs.readFileSync('tools/ticker/index.html', 'utf8');
const js = fs.readFileSync('tools/ticker/ticker.js', 'utf8').replace(/^import .*$/gm, '');
const bars = (n, v0, v1) => Array.from({ length: n }, (_, i) => ({
  date: new Date(Date.UTC(2026, 11, 23) - (n - 1 - i) * 864e5).toISOString().slice(0, 10), value: v0 + (v1 - v0) * i / (n - 1) }));
const HISTORY = {
  SPY: { closes: bars(1800, 50, 100), currency: 'USD', name: 'SPY fund' },
  'BRK-B': { closes: bars(1800, 100, 200), currency: 'USD', name: 'Berkshire Hathaway Inc.' },
  NEWCO: { closes: bars(100, 10, 20), currency: 'USD', name: 'Newco' },
  VFIAX: { closes: bars(1800, 300, 600), currency: 'USD', name: 'Vanguard 500 Index Admiral' },
  'SHOP.TO': { closes: bars(1800, 50, 100), currency: 'CAD', name: 'Shopify' },
};
const NO_QUOTE = ['VFIAX', 'SHOP.TO'];              // Finnhub refuses these outright
const PRICED = ['SPY', 'BRK.B', 'NEWCO'];           // and answers 0 for the rest

async function open(query) {
  const asked = [];
  const { window } = new JSDOM(html, { url: 'https://www.siberforge.xyz/tools/ticker/' + query, runScripts: 'outside-only' });
  const { document } = window;
  document.body.insertAdjacentHTML('beforeend', '<i id="refresh-indicator"></i><i id="refresh-text"></i>');
  window.HTMLCanvasElement.prototype.getContext = () => ({});
  window.fetch = async url => {
    asked.push(url);
    const q = new URL(url, 'https://x').searchParams, syms = q.get('symbols').split(','), no = { ok: false, status: 502 };
    let body;
    if (q.get('mode') === 'history') { if (syms.some(s => !HISTORY[s])) return no; body = { series: syms.map(s => ({ symbol: s, ...HISTORY[s] })) }; }
    else if (q.get('mode') === 'quote') { if (syms.some(s => NO_QUOTE.includes(s))) return no; body = { quotes: syms.map(s => ({ symbol: s, price: PRICED.includes(s) ? 123.45 : 0, change: 1, changePct: 1 })) }; }
    else body = { news: [] };
    return { ok: true, json: async () => body };
  };
  window.eval(`const ETF_HOLDINGS = {}, SECTOR_PROFILES = {}; class Chart { destroy() {} }\n${js}`);
  await new Promise(r => setTimeout(r, 30));
  const text = id => document.getElementById(id).textContent.replace(/\s+/g, ' ').trim();
  return { document, asked, text, chartShown: document.querySelector('.ticker-chart-section').style.display !== 'none' };
}

await t('the box sends what is typed to this page as ?symbol=', async () => {
  const { document } = await open('');
  const form = document.querySelector('form.ticker-lookup');
  has(form.getAttribute('action'), /^\/tools\/ticker\/$/);
  has(form.elements.symbol.type, /^text$/);
});
await t('lower case, spaces and either share-class spelling find BRK.B', async () => {
  for (const q of ['?symbol=+brk.b+', '?symbol=BRK-B']) {
    const p = await open(q);
    has(p.text('t-symbol'), /^BRK\.B$/); has(p.text('t-name'), /Berkshire/); has(p.text('t-price'), /^\$123\.45$/);
    has(p.text('t-chart-stats'), /Total return\+100\.0%.*vs SPY0\.0 pp/);
    has(p.asked.join(' '), /mode=history\S*BRK-B/); has(p.asked.join(' '), /mode=news\S*BRK\.B/);
  }
});
await t('a mutual fund without a live quote shows its last close', async () => {
  const p = await open('?symbol=VFIAX');
  has(p.text('t-price'), /^\$600\.00$/); has(p.text('t-change'), /^Close 2026-12-23$/);
});
await t('a recent listing is compared with SPY over its own dates, and not annualized', async () => {
  const p = await open('?symbol=NEWCO');
  const spy = HISTORY.SPY.closes.slice(-100), want = 100 - (spy.at(-1).value / spy[0].value - 1) * 100;
  has(p.text('t-chart-stats'), new RegExp(`vs SPY\\+${want.toFixed(1)} pp`));
  if (/Annualized/.test(p.text('t-chart-stats'))) throw new Error('annualized');
});
await t('an unknown symbol and a foreign listing say so', async () => {
  const a = await open('?symbol=HOMEDEPOT'), b = await open('?symbol=SHOP.TO');
  has(a.text('t-lookup-msg'), /No prices found for HOMEDEPOT/); has(b.text('t-lookup-msg'), /priced in CAD/);
  if (a.chartShown || b.chartShown) throw new Error('empty chart left on the page');
});
console.log(errors.length ? `\n${errors.length} FAILURES` : '\nticker-lookup: all passed.');
process.exit(errors.length ? 1 : 0);
