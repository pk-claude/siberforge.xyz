// Siberforge Weekly No. 1
import { NAR_ANNUAL } from '../../../lib/nar-annual.js';

const HD = ['https://www.sec.gov/Archives/edgar/data/0000354950/000035495026000184/hd_exhibit991x11012026.htm', 'Home Depot third-quarter results'];
const NAR = ['https://www.nar.realtor/newsroom/existing-home-sales-decreased-6-2-percent-in-november', 'NAR, existing home sales for November'];
const CONF = ['https://www.prnewswire.com/news-releases/us-consumer-confidence-retreated-in-december-302973651.html', 'Conference Board, consumer confidence for December'];
const CUBA = ['https://www.nbcnews.com/world/latin-america/us-launches-military-strike-cuba-rcna616710', 'NBC News, US strike on Cuba'];
const EARLY = ['https://www.ksat.com/business/2026/12/28/asian-shares-and-us-futures-slip-while-oil-prices-rise-as-a-tumultuous-year-winds-down/', 'AP, markets early on December 28'];

export default f => {
  const avg = a => a.reduce((s, v) => s + v, 0) / a.length;
  const supply = f.series('supply').map(o => o.value), y10 = f.series('y10'), t10 = new Map(f.d.DGS10.map(o => [o.date, o.value]));
  const nar2010s = avg(Object.entries(NAR_ANNUAL).filter(([y]) => y >= '2010' && y < '2020').map(([, v]) => v));
  const margin2010s = avg(f.d.MORTGAGE30US.filter(o => o.date >= '2010' && o.date < '2020' && t10.has(o.date)).map(o => o.value - t10.get(o.date)));
  const margin = f.raw('mortgage') - f.get('y10').series.filter(o => o.date <= f.get('mortgage').last.date).pop().value;
  // December 17, 2026: the S&P 500 rose 3.2%, led by Nvidia and other chip makers.
  const px = d => f.series('spx').find(o => o.date === d).value, chipDay = (px('2026-12-17') - px('2026-12-16')) / (f.raw('spx') - f.get('spx').prior.value);
  const spxHigh = Math.max(...f.series('spx').map(o => o.value));
  const loan = 400000, more = f.payment(loan, f.raw('mortgage')) - f.payment(loan, f.get('mortgage').yearAgo.value);
  const newLow = f.series('newhomes').filter(o => o.date >= '2022-10-01').every(o => o.value >= f.raw('newhomes'));
  const before2026 = y10.filter(o => o.date < '2026-01-01' && o.value >= f.raw('y10')).pop().date;

  return {
    no: 1, date: '2026-12-28',
    subject: 'Growth held up. Housing did not.',
    preheader: 'Eight numbers in five minutes, and why six Fed cuts did not make a mortgage cheaper.',
    title: 'Growth held up. Housing did not.',
    lead: [
      `The economy grew at a ${f.now('gdp')} pace over the summer, and unemployment is ${f.now('unrate')}. Borrowing is the problem. Inflation is too high and the Fed is raising rates again. With mortgages at ${f.now('mortgage')}, home sales have dropped to ${f.cite('the slowest pace since 2010', ...NAR)}.`,
      'If your work depends on people moving house or fixing one, start with the last two numbers below.',
    ],

    week: [
      { head: 'Growth was strong, then slowed.', text: `The economy grew at a ${f.now('gdp')} yearly pace from July to September. The Atlanta Fed\u2019s running estimate for October to December is ${f.now('gdpnow')}. Households turned gloomier: the Conference Board\u2019s confidence index fell to ${f.cite('92.2', ...CONF)} this month from ${f.cite('102.4', ...CONF)}.` },
      { head: 'Prices are moving the wrong way.', text: `The Fed\u2019s preferred inflation gauge rose to ${f.now('corepce')} in November. Its goal is 2%, so it raised its rate this month, as it did in September.` },
      { head: 'Buyers stepped back from new homes.', text: `Sales fell to a yearly pace of ${f.num(f.raw('newhomes') * 1000, 'num0')}, ${f.claim('the slowest since September 2022', newLow)}. Builders have ${f.num(f.raw('supply'), 'num1')} months of homes to sell. The average since 1970 is ${f.num(avg(supply), 'num1')}.` },
    ],

    core: {
      gdp: `A strong summer. The label is Watch because the estimate for the current quarter is only ${f.now('gdpnow')}.`,
      unrate: `Few people are losing jobs, but few are being hired: ${f.num(avg(f.series('payrolls').slice(-3).map(o => o.value)) * 1000, 'num0')} new jobs a month over the past three.`,
      corepce: 'Well above the goal and rising. This is the number that decides what the Fed does next.',
      y10: `Before this autumn it was ${f.claim('last this high in 2007', before2026.startsWith('2007'))}. It steers the price of mortgages and company loans.`,
      retail: `Shoppers buy a little more than a year ago, after inflation. Cheaper gas helps: ${f.now('gas')} a gallon, from ${f.at('gas', '2026-09-15')} in mid-September.`,
      spx: `${f.claim('More than half of the rise came on one day', chipDay > 0.5)}, when makers of AI chips jumped. Still ${f.num((1 - f.raw('spx') / spxHigh) * 100, 'pct1')} below the October high.`,
      mortgage: `A year ago it was ${f.ago('mortgage')}. On a ${f.num(loan, 'usd0')} loan, the difference is ${f.num(more, 'usd0')} a month.`,
      existing: 'The bars are full years since 2000, the blue one is the November pace. Owners with an older, cheaper loan are staying put.',
    },

    aisle: {
      title: 'What slow home sales mean for home improvement',
      chart: { from: '2000-01-01', panels: [{ title: 'Building material and garden store sales, change from a year ago', f: f.METRICS.stores.f, axis: v => `${v}%`.replace('-', '\u2212'), step: 20, min: -40, max: 60, h: 200, series: [{ name: 'Sales', data: f.series('stores'), c: 3 }],
        notes: [{ date: '2009-08-01', text: 'Housing bust', above: false, dy: 14 }, { date: '2021-04-01', text: 'Pandemic projects', dy: 14 }] }] },
      alt: `Chart: sales at building material and garden stores, change from a year ago, since 2000. Latest: ${f.now('stores')} in ${f.when('stores')}.`,
      caption: `Latest: ${f.now('stores')} in ${f.when('stores')}. Not adjusted for inflation, and consumer prices rose ${f.at('cpi', '2026-10-01')} over the same year. Source: Census Bureau.`,
      points: [
        { head: 'A move starts projects.', text: `People repair before they sell and paint, floor and replace after they buy. Sales now run at ${f.now('existing').replace('M', ' million')} a year. In the 2010s it was about ${f.num(nar2010s, 'num1')} million.` },
        { head: 'People who stay still spend, on smaller jobs.', text: `Home Depot told investors in November that customers were taking on smaller repair and maintenance projects. Comparable sales, which leave out newly opened stores, rose ${f.cite('2.2%', ...HD)}, with ${f.cite('3.0%', ...HD)} more spent per purchase and ${f.cite('0.5%', ...HD)} fewer purchases.` },
        { head: 'What would change it.', text: 'Bigger projects usually need borrowed money or a new address. Both wait on lower mortgage rates, which is the subject below.' },
      ],
    },

    dive: {
      topic: 'mortgage-vs-fed',
      title: 'The Fed cut rates six times. Mortgages did not follow.',
      chart: { from: '2022-01-01', panels: [{ f: f.METRICS.y10.f, axis: v => `${v}%`, step: 2, min: 0, max: 10, h: 250,
        series: [{ name: '30-year mortgage', data: f.d.MORTGAGE30US, c: 2 }, { name: '10-year Treasury', data: f.d.DGS10, c: 1 }, { name: 'Fed\u2019s rate', data: f.d.DFEDTARU, c: 'ref' }],
        notes: [{ date: '2024-09-19', text: `First cut\nMortgage ${f.at('mortgage', '2024-09-19')}`, dy: 62 }, { date: '2025-12-11', text: `Sixth cut\nMortgage ${f.at('mortgage', '2025-12-11')}`, dy: 62 }] }] },
      alt: 'Chart: 30-year mortgage rate, 10-year Treasury yield and the Fed\u2019s rate since 2022. Mortgages follow the Treasury line, not the Fed\u2019s.',
      caption: 'Mortgages move with the Treasury line, not with the Fed\u2019s. The Fed\u2019s rate is the top of its target range. Sources: Freddie Mac, Federal Reserve.',
      paras: [
        `From September 2024 to December 2025 the Fed lowered its rate from ${f.num(5.5, 'pct2')} to ${f.num(f.d.DFEDTARU.filter(o => o.date <= '2025-12-31').pop().value, 'pct2')}. Over the same time the average 30-year mortgage went from ${f.at('mortgage', '2024-09-19')} to ${f.at('mortgage', '2025-12-11')}.`,
        'The Fed sets the price of borrowing overnight. A mortgage lasts for years, so lenders price it from the 10-year Treasury, the yield investors ask to lend to the government for ten years. That yield reflects what they expect from inflation, growth and government borrowing over all of that time.',
        `Lenders then add a margin for cost and risk. It is about ${f.num(margin, 'num1')} points today, against ${f.num(margin2010s, 'num1')} in the 2010s. So a cheaper mortgage needs a lower Treasury yield, a thinner margin, or both.`,
      ],
      takeaway: 'to judge where mortgage rates go next, watch the 10-year Treasury yield, not the Fed meeting.',
    },

    ahead: [
      { date: '2026-12-28', what: 'Markets after the Cuba strike', why: `${f.cite('The US struck', ...CUBA)} a military site in Havana overnight. ${f.cite('Early today', ...EARLY)} oil was little changed and stock futures slightly lower. Watch oil: gas prices follow it.` },
      { date: '2026-12-29', what: 'Home prices', why: `The Case-Shiller index for October. Prices were up ${f.at('prices', '2026-09-01')} in September, ${f.claim('less than inflation', f.get('prices').last.value < f.get('cpi').series.find(o => o.date === f.get('prices').last.date).value)}.` },
      { date: '2026-12-30', what: 'Fed meeting minutes', why: 'Look for how many officials already want another increase.' },
      { date: '2026-12-31', what: 'Jobless claims and mortgage rates', why: `Claims are the quickest sign of layoffs. The recent average is ${f.num(f.raw('claims') * 1000, 'num0')} a week.` },
    ],
    later: [
      { date: '2027-01-08', what: 'Jobs report', why: 'November showed a small loss. A second one would be a warning.' },
      { date: '2027-01-13', what: 'Consumer prices', why: 'The last reading before the Fed meets.' },
      { date: '2027-01-27', what: 'Fed decision', why: 'Another increase, or a pause.' },
      { date: '2027-01-28', what: 'Economic growth', why: 'The first official count for October to December.' },
    ],
  };
};
