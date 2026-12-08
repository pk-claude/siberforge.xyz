// The level words on the six composite scores (Low .. High) come from each
// score's own back-cast history, stored as quantiles in lib/composite-scores.js.
// This test fails when that stored table drifts from what the data now says,
// so the words cannot silently go stale: re-run `node scripts/score-bands.mjs`
// and paste the new table when it does.
import { KINDS, loadData, scoreHistory, quantiles } from '../score-bands.mjs';
const { HISTORY, ownPercentile, phaseFor } = await import('../../lib/composite-scores.js');

let failed = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS  ' : 'FAIL  ') + msg); if (!cond) failed++; };

const data = loadData();
const grid = Array.from({ length: 21 }, (_, i) => i / 20);
for (const k of KINDS) {
  const h = scoreHistory(data, k);
  ok(h.length >= 120, `${k}: at least ten years of full-coverage back-cast (${h.length} months)`);
  const q = quantiles(h.map(o => o.score), grid);
  const stored = HISTORY[k].q;
  const worst = Math.max(...q.slice(1, -1).map((v, i) => Math.abs(v - stored[i + 1])));
  ok(worst <= 4, `${k}: stored quantiles within 4 points of the data (worst gap ${worst.toFixed(1)})`);
  ok(String(HISTORY[k].since) === h[0].ym.slice(0, 4), `${k}: "since ${HISTORY[k].since}" matches the first back-cast month (${h[0].ym})`);
  ok(stored.every((v, i) => i === 0 || v >= stored[i - 1]), `${k}: quantiles are non-decreasing`);
  let prev = -1, mono = true;
  for (let s = 0; s <= 100; s++) { const p = ownPercentile(k, s); if (p < prev - 1e-9 || p < 0 || p > 100) mono = false; prev = p; }
  ok(mono, `${k}: own-history percentile rises with the score and stays in 0..100`);
  // About a fifth of history should land in each word.
  const words = {}; h.forEach(o => { const w = phaseFor(k, o.score).label; words[w] = (words[w] || 0) + 1; });
  const shares = Object.values(words).map(n => n / h.length);
  ok(Object.keys(words).length === 5 && Math.min(...shares) > 0.1 && Math.max(...shares) < 0.3, `${k}: each level word covers roughly a fifth of history (${Object.entries(words).map(([w, n]) => w + ' ' + Math.round(n / h.length * 100) + '%').join(', ')})`);
}
ok(phaseFor('cycle', null).label === '—', 'a missing score gets no level word');
process.exit(failed ? 1 : 0);
