// All indicators: every headline series on one page, with its prior reading,
// its five-year range and its next release.
import { page, lede, fullTable, isOut, shortDay } from '/lib/desk.js';
import { METRICS, seriesOf } from '/lib/metrics.js';
import { fred, todayIso } from '/lib/sf-kit.js';
import { upcoming } from '/lib/calendar.js';

const GROUPS = [
  ['Growth', ['gdp', 'gdpnow', 'gdpYoy', 'cfnai', 'indpro', 'retail', 'empire']],
  ['Labor', ['payrolls', 'payrolls3', 'unrate', 'claims', 'openings', 'wages', 'realwages', 'particip', 'sahm']],
  ['Inflation', ['corepce', 'corepce3', 'pce', 'corecpi', 'cpi', 'shelter', 'sticky', 'mich', 'fwd5y5y']],
  ['Consumer', ['spending', 'income', 'saving', 'sentiment', 'ccdelinq', 'debtserv']],
  ['Housing', ['mortgage', 'permits', 'starts', 'newhomes', 'existing', 'supply', 'prices']],
  ['Rates and the Fed', ['fedfunds', 'y2', 'y10', 'y30', 'real10', 'curve210', 'curve310']],
  ['Credit and markets', ['baa', 'ig', 'hy', 'nfci', 'spx', 'vix', 'dollar', 'wti']],
];

page(async () => {
  const data = await fred(seriesOf(GROUPS.flatMap(g => g[1])), '1990-01-01'), man = await window.SF_FRED.manifest();
  const next = (await upcoming(30)).filter(i => !isOut(i.date, man)), first = next.filter(i => i.date === next[0]?.date), n = GROUPS.flatMap(g => g[1]).length;
  lede({
    lede: `${n} US indicators, with where each one stands and when it updates next.`,
    body: next.length ? `Next: ${first.map(i => i.name.toLowerCase().replace('cpi', 'CPI').replace('gdp', 'GDP').replace('fed ', 'Fed ')).join(' and ')} ${first[0].date === todayIso() ? 'today' : `on ${shortDay(first[0].date)}`}. Click a trend line for the full chart.` : 'Click a trend line for the full chart.',
  });
  await fullTable('table', GROUPS, data, man);
});
