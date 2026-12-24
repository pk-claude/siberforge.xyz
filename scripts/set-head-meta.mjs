// set-head-meta.mjs -- title, description, canonical and link-preview tags for
// the pages listed below. Crawlers and chat/social previews do not run
// JavaScript, so these have to be in the static HTML.
//
//   node scripts/set-head-meta.mjs          write
//   node scripts/set-head-meta.mjs --check  exit 1 if any page is out of date
//
// Idempotent: everything between the <title> line and the first stylesheet or
// script that follows is managed here; re-running replaces it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORIGIN = 'https://www.siberforge.xyz';
// The live card: regime, key numbers and the regime map, re-rendered by the
// data job whenever a number on it changes (scripts/share-card.mjs).
const OG_IMAGE = ORIGIN + '/share/macro.png';

export const PAGES = {
  'weekly/index.html':           ['Newsletter', '/weekly/', 'The US economy in five minutes, every Monday: last week, eight numbers with small charts, housing and home improvement, one deeper look, and what is due.'],
  'macro/index.html':            ['Cycle summary', '/macro/', 'Where the US economy stands in the cycle: growth against inflation, six scores with their history, recession odds, and what would change the call.'],
  'macro/this-week/index.html':  ['This week', '/macro/this-week/', 'What was released, what moved most against its own history, the week in markets, and what is due next.'],
  'macro/indicators/index.html': ['All indicators', '/macro/indicators/', 'Every US indicator on the site in one table: latest, prior, year ago, place in its five-year range, and the next release date.'],
  'macro/growth/index.html':     ['Growth', '/macro/growth/', 'How fast the US economy is growing: GDP and the Atlanta Fed estimate, industrial production, retail sales, factory surveys and productivity.'],
  'macro/labor/index.html':      ['Labor', '/macro/labor/', 'The US job market: payrolls, unemployment, jobless claims, job openings and pay after inflation.'],
  'macro/inflation/index.html':  ['Inflation', '/macro/inflation/', 'US inflation: CPI and PCE, core, shelter and services, sticky and flexible prices, wages, and what bond markets expect.'],
  'macro/consumer/index.html':   ['Consumer', '/macro/consumer/', 'US households: spending, income after inflation, saving, sentiment, card debt and late payments.'],
  'macro/housing/index.html':    ['Housing', '/macro/housing/', 'US housing: permits, starts, sales, supply, prices, mortgage rates and what a payment takes from income.'],
  'macro/policy/index.html':     ['Fed & rates', '/macro/policy/', 'The Fed\'s rate, what Treasury yields price in, the rate after inflation, the yield curve and the term premium.'],
  'macro/liquidity/index.html':  ['Liquidity & fiscal', '/macro/liquidity/', 'The Fed balance sheet, bank reserves, the federal deficit, interest cost and federal debt.'],
  'macro/credit/index.html':     ['Credit', '/macro/credit/', 'Corporate bond spreads, financial conditions, market volatility, mortgage spreads and late bank loans.'],
  'macro/cycle/index.html':      ['Recession risk', '/macro/cycle/', 'How close the US economy is to a recession: yield-curve odds, the Sahm rule, financial conditions and credit spreads.'],
  'macro/recession/index.html':  ['Recession signals: the record', '/macro/recession/', 'Four recession signals tested against every NBER recession on file, false alarms included.'],
  'macro/regime/index.html':     ['Regime', '/macro/regime/', 'Growth and inflation against their ten-year norms, how firm the reading is, and what each sector did next in the past.'],
  'markets/index.html':          ['US stock market', '/markets/', 'The S&P 500 and its 11 sectors: returns, what drove the index, distance from the high, and breadth.'],
  'markets/bonds/index.html':    ['Bonds', '/markets/bonds/', 'The Treasury curve now and a year ago, real yields, corporate spreads, and whether bonds still offset stocks.'],
  'markets/global/index.html':   ['Global, FX & commodities', '/markets/global/', 'The dollar and major currencies, stock markets outside the US, government yields abroad, oil, copper and gold.'],
  'markets/valuation/index.html': ['Valuation', '/markets/valuation/', 'Trailing and forward P/E for the S&P 500, the Nasdaq-100, sectors and every member, with each company\'s own history.'],
  'regional/index.html':         ['Regional', '/regional/', 'US states and metros: inflation, unemployment, home prices, affordability, new vs existing homes, migration and climate risk.'],
  'regional/regional-cpi/index.html': ['Regional inflation', '/regional/regional-cpi/', 'Consumer price inflation in the four US regions and in every metro area the BLS still prices.'],
  'regional/build-buy/index.html': ['New vs existing homes', '/regional/build-buy/', 'New homes against existing homes: share of sales, prices, months of supply, and what builders are starting.'],
  'tools/compare/index.html':    ['Compare two indicators', '/tools/compare/', 'Any two US indicators or markets side by side: levels, rolling correlation, and which one tends to lead.'],
  'tools/network/index.html':    ['Correlations', '/tools/network/', 'How closely 20 US indicators and markets move together, over three, five or ten years.'],
  'supply/index.html':          ['Supply chain', '/supply/', 'What it costs to move goods: truckload rates, freight volumes, diesel, inventories, ports and the New York Fed supply pressure index.'],
  'supply/middle-mile/index.html': ['Trucking and rail', '/supply/middle-mile/', 'US freight: truckload rates, shipments, trucking prices, diesel, rail traffic, trucking jobs and truck sales.'],
  'supply/dc/index.html':       ['Warehousing', '/supply/dc/', 'What it costs to run a warehouse: inventories, storage prices, pay, boxes, pallets and electricity.'],
  'supply/dc/industrial-re.html': ['Industrial property', '/supply/dc/industrial-re.html', 'Warehouse owners and commercial property: REIT prices and dividends, property prices, late loans and factory construction.'],
  'supply/last-mile/index.html': ['Last mile', '/supply/last-mile/', 'Getting goods to the door: e-commerce share and growth, parcel and local trucking prices, courier jobs and fuel.'],
  'supply/international/index.html': ['Trade and ports', '/supply/international/', 'Goods crossing borders: imports and exports, container ports, the Suez and Panama canals, and supply pressure.'],
  'supply/insights/index.html': ['All supply-chain indicators', '/supply/insights/', 'Every supply-chain indicator in one table: latest, prior, year ago, place in its five-year range, and the next release date.'],
  'supply/data.html':           ['Supply-chain downloads', '/supply/data.html', 'Every supply-chain series on the site as a CSV file, with its source, unit and latest date.'],
  'briefings/index.html':        ['Briefings', '/briefings/', 'Talk companions: present a macro briefing slide by slide, then dive deeper into the live data behind each point.'],
  'briefings/2026-12-macro/index.html': ['Dec 2026 briefing: Prices up. Rates up. Moves down.', '/briefings/2026-12-macro/', 'Inflation and the Fed, the 30-year mortgage rate and existing home sales: the chain behind the frozen housing market and home-improvement demand.'],
};

const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function block(title, url, desc) {
  const full = `Siberforge — ${title}`;
  return [
    `<title>Siberforge &mdash; ${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}" />`,
    `<link rel="canonical" href="${ORIGIN}${url}" />`,
    `<link rel="icon" href="/favicon.ico" sizes="any" />`,
    `<link rel="apple-touch-icon" href="/apple-touch-icon.png" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="Siberforge" />`,
    `<meta property="og:title" content="${esc(full)}" />`,
    `<meta property="og:description" content="${esc(desc)}" />`,
    `<meta property="og:url" content="${ORIGIN}${url}" />`,
    `<meta property="og:image" content="${OG_IMAGE}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="Siberforge: where the US cycle stands, with the growth and inflation regime map" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ].join('\n');
}

// Lines this script owns inside <head>.
const OWNED = /^\s*(<title>.*<\/title>|<meta name="description"[^>]*>|<link rel="canonical"[^>]*>|<link rel="icon"[^>]*>|<link rel="apple-touch-icon"[^>]*>|<meta property="og:[^>]*>|<meta name="twitter:[^>]*>)\s*$/;

const check = process.argv.includes('--check');
let stale = 0;
for (const [file, [title, url, desc]] of Object.entries(PAGES)) {
  const p = path.join(ROOT, file);
  const src = fs.readFileSync(p, 'utf8');
  const eol = src.includes('\r\n') ? '\r\n' : '\n';
  const lines = src.split(/\r?\n/);
  const headEnd = lines.findIndex(l => /<\/head>/i.test(l));
  const titleAt = lines.findIndex(l => /<title>/.test(l));
  if (titleAt < 0 || headEnd < 0) { console.error(`${file}: no <title> in <head>`); process.exit(2); }
  const kept = lines.filter((l, i) => !(i < headEnd && OWNED.test(l)));
  // Re-insert where the title was (count owned lines removed above it).
  const removedBefore = lines.slice(0, titleAt).filter(l => OWNED.test(l)).length;
  kept.splice(titleAt - removedBefore, 0, ...block(title, url, desc).split('\n'));
  const out = kept.join(eol);
  if (out !== src) {
    stale++;
    if (check) console.log(`STALE  ${file}`);
    else { fs.writeFileSync(p, out); console.log(`wrote  ${file}`); }
  }
}
if (check && stale) { console.error(`${stale} page(s) need: node scripts/set-head-meta.mjs`); process.exit(1); }
console.log(check ? 'Head metadata is current.' : `${stale} page(s) updated.`);
