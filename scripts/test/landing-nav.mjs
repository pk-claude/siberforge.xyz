// Front page: it is the dashboard itself. The headline, numbers, board, charts
// and release list each have a place in the static HTML, home.js fills every
// one of them, and every link it writes points at a page in the navigation.
import { JSDOM } from 'jsdom';
import { existsSync, readFileSync } from 'node:fs';
const R = process.cwd();
const errors = [];
const t = (l, f) => { try { f(); console.log('  PASS', l); } catch (e) { console.log('  FAIL', l, '--', e.message); errors.push(l); } };
const dom = new JSDOM(readFileSync(R + '/index.html', 'utf8'), { runScripts: 'outside-only', url: 'https://www.siberforge.xyz/' });
const w = dom.window, d = w.document;
const home = readFileSync(R + '/home.js', 'utf8');

t('one h1, and it says what the page covers', () => { const h = [...d.querySelectorAll('h1')]; if (h.length !== 1 || !/economy and markets/i.test(h[0].textContent)) throw new Error(h.map(x => x.textContent).join(' / ')); });
t('newsletter sign-up has its place and its script', () => { if (!d.querySelector('[data-weekly-signup]') || !d.querySelector('script[src="/weekly/weekly.js"]')) throw new Error('missing'); });
t('home.js is the page module', () => { if (!d.querySelector('script[type="module"][src="/home.js"]')) throw new Error('not loaded'); });
t('every part has a place, and home.js fills it', () => {
  for (const id of ['lede', 'body', 'kpis', 'releases', 'tape', 'board', 'charts', 'cycle']) {
    if (!d.getElementById(id)) throw new Error('no #' + id);
    if (id !== 'lede' && id !== 'body' && !home.includes(`'${id}'`)) throw new Error('home.js never fills #' + id);
  }
});
t('headline comes from the data', () => { if (!/lede\(\{/.test(home)) throw new Error('home.js never calls lede()'); });
t('every link in home.js is a real page', () => {
  const links = [...home.matchAll(/['"`](\/[a-z][a-z0-9/-]*\/)(?:[?#][^'"`]*)?['"`]/g)].map(m => m[1]).filter(h => !h.startsWith('/api/') && !h.startsWith('/data/') && !h.startsWith('/lib/'));
  if (!links.length) throw new Error('no links found');
  const dead = links.filter(h => !existsSync(R + h + 'index.html'));
  if (dead.length) throw new Error(dead.join(', '));
});
t('nothing loads from another host', () => {
  const far = [...d.querySelectorAll('script[src], link[rel="stylesheet"], img[src]')].map(e => e.getAttribute('src') || e.getAttribute('href')).filter(u => /^(https?:)?\/\//.test(u));
  if (far.length) throw new Error(far.join(', '));
});
console.log(errors.length ? `${errors.length} landing failure(s)` : 'landing: all passed.');
process.exit(errors.length ? 1 : 0);
