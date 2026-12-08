// score-bands.mjs -- empirical distribution of each composite's own back-cast
// history. A weighted mean of percentiles is not itself a percentile (it is
// compressed toward 50), so the bands in lib/composite-scores.js are set from
// these quantiles rather than from fixed 25/45/65/80 cuts.
//
//   node scripts/score-bands.mjs          print the table to paste into BANDS
//   import { scoreHistory, quantiles }    used by scripts/test/score-bands.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { SPECS, computeComposite, seriesFor } = await import('../lib/composite-scores.js');

export const KINDS = Object.keys(SPECS);
export const START = '2003-01';
const load = id => { try { const j = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/fred', id + '.json'), 'utf8')); const h = fs.existsSync(path.join(ROOT, 'data/fred', id + '.hist.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'data/fred', id + '.hist.json'), 'utf8')) : null; const d = h ? [...h.d, ...j.d] : j.d, v = h ? [...h.v, ...j.v] : j.v; const m = new Map(); d.forEach((x, i) => { if (v[i] != null && Number.isFinite(+v[i])) m.set(x, +v[i]); }); return [...m.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([date, value]) => ({ date, value })); } catch { return []; } };

export function loadData() {
  const data = {};
  for (const id of new Set(KINDS.flatMap(k => seriesFor(k)))) data[id] = load(id);
  return data;
}

// Month-end back-casts with (near) full input coverage.
export function scoreHistory(data, kind, end = new Date().toISOString().slice(0, 7)) {
  const out = [];
  let [y, m] = START.split('-').map(Number);
  for (;;) {
    const ym = `${y}-${String(m).padStart(2, '0')}`;
    if (ym > end) break;
    const r = computeComposite(kind, data, `${ym}-28`);
    if (r && r.coverage >= 0.95) out.push({ ym, score: r.score });
    if (++m > 12) { m = 1; y++; }
  }
  return out;
}

export function quantiles(values, qs) {
  const s = [...values].sort((a, b) => a - b);
  return qs.map(q => { const p = q * (s.length - 1), i = Math.floor(p), f = p - i; return s[i] + (s[Math.min(i + 1, s.length - 1)] - s[i]) * f; });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const data = loadData();
  const grid = Array.from({ length: 21 }, (_, i) => i / 20);
  for (const k of KINDS) {
    const h = scoreHistory(data, k);
    const q = quantiles(h.map(o => o.score), grid).map(v => Math.round(v));
    console.log(`  ${k}: { since: '${h[0]?.ym}', n: ${h.length}, q: [${q.join(', ')}] },`);
  }
}
