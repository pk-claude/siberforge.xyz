// The growth and inflation map as a panel, for the Regime page, the Cycle
// summary and the front page.
import { monthName } from '/lib/sf-kit.js';
import { quadrantSvg } from '/lib/quadrant.js';
import { NEUTRAL_Z } from '/macro/regime/regimes.js';

const mon = ym => monthName(ym + '-01');
const pal = { text: 'var(--text)', muted: 'var(--muted)', line: 'var(--line)', panel: 'var(--panel)', accent: 'var(--c1)' };

export function quadrantPanel(regimeMap, call) {
  const months = [...regimeMap.keys()].sort().slice(-24);
  const trail = months.map(ym => { const m = regimeMap.get(ym); return { ym, g: m.growthZ, i: m.inflationZ, r: m.regime }; });
  return `<figure class="dk-panel dk-chart dk-quad"><div class="dk-chart-head"><h3>Growth and inflation together</h3></div><p class="dk-unit"><span>Standard deviations from the ten-year norm</span><time>${mon(months[months.length - 1])}</time></p>
    ${quadrantSvg(trail, { size: 420, call: call.regime, band: NEUTRAL_Z, avg: { g: call.g, i: call.i }, palette: pal })}
    <p class="dk-src">One dot a month since ${mon(months[0])}. The ring is the average of the last three; the grey bands count as normal.</p></figure>`;
}
