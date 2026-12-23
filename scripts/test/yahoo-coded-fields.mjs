// Yahoo emptied TotalRevenue / DilutedEPS / DilutedAverageShares in December
// 2026 and moved the numbers to coded ids. Checks, against a stubbed Yahoo,
// that both statement fetchers read the coded ids when the old names are empty
// and still prefer the old names when they are populated.
import { fetchStatements } from '../sources/yahoo-single-name.mjs';
import { fetchEpsHistory } from '../sources/yahoo-equity-pe.mjs';

let fails = 0;
const eq = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : ` | got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

const legacy = (d, raw) => ({ asOfDate: d, currencyCode: 'TWD', reportedValue: { raw } });
const coded = (d, raw) => ({ asOfDate: d, currencyCode: 'TWD', restatedValue: { raw } });
function stub(store) {
  globalThis.fetch = async (url) => {
    const types = new URL(url).searchParams.get('type').split(',');
    // Emptied items come back as a block holding metadata only.
    const result = types.map(t => ({ meta: { type: [t] }, ...(store[t] ? { timestamp: [], [t]: store[t] } : {}) }));
    return { ok: true, status: 200, json: async () => ({ timeseries: { result } }) };
  };
}

stub({
  annualNetIncome: [legacy('2025-12-31', 5)],
  EQ2CG_12M: [coded('2025-12-31', 100), null, coded('2024-12-31', 0)],
  EQ2CG_3M: [coded('2026-09-30', 30)],
  EQ4P8_12M: [coded('2025-12-31', 1.5)], EQ4P8_3M: [coded('2026-06-30', 0.4), coded('2026-09-30', 0.5)],
  EQAFC_12M: [coded('2025-12-31', 7)],
});
let s = await fetchStatements('TSM');
eq('annual revenue from the coded id, zero kept', s.annual.TotalRevenue, [['2024-12-31', 0], ['2025-12-31', 100]]);
eq('quarterly revenue from the coded id', s.quarterly.TotalRevenue, [['2026-09-30', 30]]);
eq('diluted EPS and shares from the coded ids', [s.annual.DilutedEPS, s.annual.DilutedAverageShares], [[['2025-12-31', 1.5]], [['2025-12-31', 7]]]);
eq('items Yahoo still serves are untouched', s.annual.NetIncome, [['2025-12-31', 5]]);
eq('no coded id leaks into the result', Object.keys(s.annual).sort(), ['DilutedAverageShares', 'DilutedEPS', 'NetIncome', 'TotalRevenue']);
eq('statement currency still detected', s.currency, 'TWD');
eq('EPS history from the coded ids, newest first', await fetchEpsHistory('TSM'),
  { qe: [['2026-09-30', 0.5], ['2026-06-30', 0.4]], ae: [['2025-12-31', 1.5]] });

stub({
  annualTotalRevenue: [legacy('2025-12-31', 99)], EQ2CG_12M: [coded('2025-12-31', 100)],
  quarterlyDilutedEPS: [legacy('2026-09-30', 0.6)], EQ4P8_3M: [coded('2026-09-30', 0.5)],
});
s = await fetchStatements('X');
eq('the old name wins when populated', s.annual.TotalRevenue, [['2025-12-31', 99]]);
eq('EPS: the old name wins when populated', (await fetchEpsHistory('X')).qe, [['2026-09-30', 0.6]]);

console.log(fails ? `${fails} failure(s)` : 'Yahoo coded fields are read correctly.');
process.exit(fails ? 1 : 0);
