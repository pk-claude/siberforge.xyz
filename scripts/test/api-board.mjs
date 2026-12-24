// api/stocks.js?mode=board: the front page's market row. Yahoo is faked here;
// the point is which bar counts as the previous close.
import handler, { BOARD, yahooBoard } from '../../api/stocks.js';
const errors = [];
const t = async (l, f) => { try { await f(); console.log('  PASS', l); } catch (e) { console.log('  FAIL', l, '--', e.message); errors.push(l); } };
const eq = (a, b, what = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what} ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); };
const at = iso => Date.parse(iso) / 1000;
const NY = -5 * 3600;

// bars: [time, close]; the price is Yahoo's latest trade.
function reply(bars, price, time, gmtoffset = NY) {
  return { ok: true, json: async () => ({ chart: { result: [{ meta: { regularMarketPrice: price, regularMarketTime: at(time), gmtoffset }, timestamp: bars.map(b => at(b[0])), indicators: { quote: [{ close: bars.map(b => b[1]) }] } }] } }) };
}
const real = globalThis.fetch;
const fake = f => { globalThis.fetch = async url => f(decodeURIComponent(String(url).split('/chart/')[1].split('?')[0]), String(url)); };

const week = [['2026-12-21T14:30:00Z', 100], ['2026-12-22T14:30:00Z', 102], ['2026-12-23T14:30:00Z', 103.2]];

await t('during the day: change is against yesterday, not today\'s own bar', async () => {
  fake(() => reply(week, 103.5, '2026-12-23T18:00:00Z'));
  const r = await yahooBoard('^GSPC');
  eq([r.price, r.prev], [103.5, 102]);
  eq(r.closes.map(c => c.date), ['2026-12-21', '2026-12-22', '2026-12-23']);
  eq(r.closes.at(-1).value, 103.5, 'last point');
});
await t('before the open: the last close is compared with the one before it', async () => {
  fake(() => reply(week, 103.2, '2026-12-23T21:00:00Z'));
  const r = await yahooBoard('^GSPC');
  eq([r.price, r.prev], [103.2, 102]);
});
await t('an evening futures trade keeps the exchange\'s calendar day', async () => {
  // 2026-12-24 01:00 UTC is still the evening of the 23rd in New York.
  fake(() => reply(week, 71, '2026-12-24T01:00:00Z'));
  eq((await yahooBoard('CL=F')).closes.at(-1).date, '2026-12-23');
});
await t('empty bars are skipped', async () => {
  fake(() => reply([week[0], ['2026-12-22T14:30:00Z', null], week[2]], 103.2, '2026-12-23T21:00:00Z'));
  eq((await yahooBoard('GC=F')).prev, 100);
});
await t('no price is an error, not a zero', async () => {
  fake(() => reply(week, undefined, '2026-12-23T21:00:00Z'));
  let threw = false; try { await yahooBoard('^VIX'); } catch { threw = true; }
  if (!threw) throw new Error('returned a quote');
});

const call = async () => {
  let code = 200, body; const headers = {};
  const res = { setHeader: (k, v) => { headers[k] = v; }, status(c) { code = c; return res; }, json(o) { body = o; return res; }, end: () => res };
  await handler({ method: 'GET', headers: { 'x-forwarded-for': '7.7.7.7', origin: 'https://www.siberforge.xyz' }, query: { mode: 'board', symbols: 'AAPL' } }, res);
  return { code, body, headers };
};
await t('one failed symbol leaves a gap; symbols in the query are ignored', async () => {
  const asked = [];
  fake(s => { asked.push(s); return s === '^VIX' ? { ok: false, status: 500 } : reply(week, 103.5, '2026-12-23T18:00:00Z'); });
  const r = await call();
  eq(r.code, 200); eq(r.body.board.map(b => b.symbol), BOARD.filter(s => s !== '^VIX')); eq(asked, BOARD);
  if (!/s-maxage=300/.test(r.headers['Cache-Control'])) throw new Error(r.headers['Cache-Control']);
});
await t('nothing back is a 502 and is not cached', async () => {
  fake(() => ({ ok: false, status: 429 }));
  const r = await call();
  eq(r.code, 502); if (r.headers['Cache-Control']) throw new Error(r.headers['Cache-Control']);
});
globalThis.fetch = real;
console.log(errors.length ? `\n${errors.length} FAILURES` : '\napi-board: all passed.');
process.exit(errors.length ? 1 : 0);
