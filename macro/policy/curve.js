// The Treasury yield curve today, three months ago and a year ago, as a chart
// spec for lib/desk.js. Shared by the Fed and rates page and the Bonds page.
import { F } from '/lib/metrics.js';
import { last, at, addDays, change } from '/lib/sf-kit.js';

const MATS = [['DGS1MO', '1M'], ['DGS3MO', '3M'], ['DGS6MO', '6M'], ['DGS1', '1Y'], ['DGS2', '2Y'], ['DGS3', '3Y'], ['DGS5', '5Y'], ['DGS7', '7Y'], ['DGS10', '10Y'], ['DGS20', '20Y'], ['DGS30', '30Y']];
export const CURVE_IDS = MATS.map(m => m[0]);

export function curveChart(d) {
  const ref = last(d.DGS10).date, snap = dt => MATS.map(([id]) => at(d[id], dt)?.value ?? NaN);
  const d2 = change(d.DGS2, 91, 'diff') * 100, d10 = change(d.DGS10, 91, 'diff') * 100;
  const shape = Math.abs(d10 - d2) < 10 ? `Both ends ${d2 + d10 > 0 ? 'rose' : 'fell'} by similar amounts over three months` : `It is ${d10 > d2 ? 'steeper' : 'flatter'} than three months ago`;
  return { title: 'Yield curve', unit: 'Treasury yields by maturity, %', f: F.pct(2), suf: '%', cats: MATS.map(m => m[1]), focus: 8,
    series: [{ name: 'Today', data: snap(ref), c: 1 }, { name: '3 months ago', data: snap(addDays(ref, -91)), c: 4 }, { name: 'A year ago', data: snap(addDays(ref, -365)), c: 'ref' }],
    note: `${shape}: the 2-year moved ${F.sbp(d2 / 100)} and the 10-year ${F.sbp(d10 / 100)}.`, src: 'Treasury' };
}
