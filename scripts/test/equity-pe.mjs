// The two pure steps of the valuation pipeline: monthly P/E per company, and
// the daily index P/E built from the per-company snapshots.
import { computeSeries } from '../lib/pe-series.mjs';
import { indexHistory, tradingDay } from '../lib/pe-history.mjs';

let fails = 0;
const eq = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : ` | got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

// 2024 and 2025 earned 12 a share; Q1 to Q3 2026 earned 6 each. Price 120.
const months = []; for (let y = 2024; y <= 2026; y++) for (let m = 1; m <= 12; m++) months.push([`${y}-${String(m).padStart(2, '0')}`, 120]);
const s = computeSeries([{ t: 'X', prices: [...months, ['2026-12', 150]], ae: [['2025-12-31', 12], ['2024-12-31', 12]], qe: [['2026-09-30', 6], ['2026-06-30', 6], ['2026-03-31', 6]] }]).X;
const at = m => s.filter(r => r[0] === m);
eq('a full year of reports gives price over earnings', at('2025-06')[0][2], 10);
eq('quarterly reports replace the annual pace', at('2026-09')[0][2], Math.round(120 / 21 * 100) / 100);
eq('months after the last report keep the last full year', at('2026-11')[0][2], at('2026-09')[0][2]);
eq('the current month appears once, at the latest price', at('2026-12'), [['2026-12', 150, Math.round(150 / 21 * 100) / 100, null]]);
eq('forward P/E uses the twelve months that followed', at('2024-12')[0][3], 10);
eq('forward P/E is blank until those months are reported', at('2025-12')[0][3], null);
const gap = computeSeries([{ t: 'Y', prices: months, ae: [['2026-12-31', 12]], qe: [] }]).Y;
eq('no P/E from a part-reported year', gap.find(r => r[0] === '2026-06')[2], null);

const day = (d, rows) => ({ captured_at: `2026-09-${d}T21:35:00Z`, rows });
const A = { t: 'A', mc: 200e9, fpe: 20, tpe: 25 }, B = { t: 'B', mc: 100e9, fpe: 10, tpe: 20 };
const co = [{ t: 'A', n: 'Alpha', sp: true }, { t: 'A2', n: 'Alpha', sp: true }, { t: 'B', n: 'Beta', sp: true, ndx: true }];
const h = indexHistory([day('01', [A, B, { ...A, t: 'A2' }]), day('02', [A, { ...B, fpe: 0.2 }]), day('03', [A]), day('04', [A, B]), day('08', [A, B])], co);
eq('index P/E is total value over total earnings, one share class each', h[0].spf, 15);
eq('a bad print takes the last good earnings', h[1].spf, 15);
eq('a missing company takes the last good day', h[2].spf, 15);
const jump = indexHistory([...h.keys(), 9].map(i => day(String(10 + i), [A, i > 3 ? { ...B, fpe: 4 } : B])), co);
eq('a real jump after a report shows at once', jump.at(-1).spf, Math.round(300 / 35 * 100) / 100);
eq('the Nasdaq-100 uses its own members', h[0].ndxf, 10);
eq('a late run belongs to the previous trading day', [tradingDay('2026-12-23T01:36:00Z'), tradingDay('2026-12-22T22:30:00Z'), tradingDay('2026-12-22T02:00:00Z')], ['2026-12-22', '2026-12-22', '2026-12-21']);

process.exit(fails ? 1 : 0);
