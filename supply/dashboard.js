// The supply-chain pages. <body data-page> picks one: the overview, a topic
// (trucking and rail, warehousing, last mile, trade and ports, industrial
// property), or the table of all indicators. Every sentence is computed.
import { page, lede, kpis, table, fullTable, releases, charts, quotes } from '/lib/desk.js';
import { METRICS, F, reading, period, avg, lvl, yoyM, yoyQ } from '/lib/metrics.js';
import { el, last, at, addDays, prices, combine } from '/lib/sf-kit.js';
import { supply, TOPICS } from '/supply/metrics.js';

const pct = F.pct(1), usd = F.usd(2), k = F.k;
// Thousands of people, in words: 1,474 is "1.47 million".
const people = v => (v >= 1000 ? `${(v / 1000).toFixed(2)} million` : `${Math.round(v)},000`);
const up = (v, f = pct) => `${v >= 0 ? 'up' : 'down'} ${f(Math.abs(v))}`;
const more = (v, f = pct) => `${f(Math.abs(v))} ${v >= 0 ? 'more' : 'less'}`;
// One of three phrases: above the band, inside it, below it.
const say = (v, band, [hi, mid, lo]) => (v > band ? hi : v < -band ? lo : mid);
const growth = r => (r.last.value / r.yearAgo.value - 1) * 100;
const ago = (r, months) => at(r.series, addDays(r.last.date, -Math.round(months * 30.4))).value;
// ", the lowest since May 2022", when that is more than a year back.
function since(r, dir) {
  const a = r.series, v = r.last.value; let i = a.length - 2;
  while (i >= 0 && (dir < 0 ? a[i].value > v : a[i].value < v)) i--;
  return i >= 0 && a.length - i > 13 ? `, the ${dir < 0 ? 'lowest' : 'highest'} since ${period(r.metric.freq, a[i].date)}` : '';
}
const yoyChart = (title, series, x = {}) => ({ title, unit: '% change from a year ago', f: pct, suf: '%', series, ...x });
const mt = v => v.map(o => ({ date: o.date, value: o.value / 1e6 }));

const PAGES = {
  'supply-overview': {
    ids: Object.values(TOPICS).flatMap(t => t[2]), more: ['CPIAUCSL'],
    rel: ['GSCPI', 'Cass', 'Diesel', 'Trade', 'PPI', 'Inventories'],
    kpi: ['gscpi', 'linehaul', 'cassShip', 'diesel', 'invSales', 'imports'],
    text(d, R) {
      const rate = R('linehaul'), vol = last(yoyM(avg(d.CASS_SHIPMENTS, 3))).value, bill = R('cassSpend').last.value, dz = R('diesel'), inv = R('invSales'), g = R('gscpi'), v = rate.last.value, peak = g.series.reduce((a, o) => (o.value > a.value ? o : a));
      const cost = v > 5 ? 'costs much more than' : say(v, 1.5, ['costs more than', 'costs about the same as', 'costs less than']);
      return {
        lede: `Moving goods ${cost} a year ago, ${v > 1.5 && vol < -1.5 ? 'even though' : 'and'} freight volumes are ${say(vol, 1.5, ['growing', 'flat', 'shrinking'])}.`,
        body: `Truckload rates are <b>${up(v)}</b> from a year ago before fuel. Shippers&rsquo; total freight bill, which also reflects fuel and volume, is <b>${up(bill)}</b>. Diesel costs <b>${usd(dz.last.value)}</b> a gallon, against ${usd(dz.yearAgo.value)} a year ago and ${usd(ago(dz, 1))} a month ago. Businesses hold <b>${F.num(2)(inv.last.value)} months</b> of sales in stock, against ${F.num(2)(inv.yearAgo.value)} a year ago. The New York Fed&rsquo;s supply pressure index is <b>${F.num(2)(g.last.value)}</b>, where 0 is average; the peak was ${F.num(2)(peak.value)} in ${period('M', peak.date)}.`,
      };
    },
    charts: d => [
      { title: 'Supply pressure index', unit: 'Standard deviations from the average since 1998', f: F.num(2), refs: [{ v: 0, label: 'Average' }], trim: false, series: [{ name: 'Pressure', data: d.GSCPI }], note: 'Combines shipping costs with factory delivery times, backlogs and stocks in seven economies.', src: 'New York Fed' },
      yoyChart('Freight rates and volumes', [{ name: 'Truckload rates, before fuel', data: yoyM(d.CASS_LINEHAUL) }, { name: 'Shipments, all modes', data: yoyM(d.CASS_SHIPMENTS), c: 2 }], { trim: false, src: 'Cass Information Systems' }),
      { title: 'Fuel at the pump', unit: 'Dollars a gallon, US average', f: usd, pre: '$', series: [{ name: 'Diesel', data: d.GASDESW }, { name: 'Gasoline', data: d.GASREGW, c: 2 }], src: 'EIA' },
      { title: 'Inventories to sales', unit: 'Months of sales held in stock, all businesses', f: F.num(2), series: [{ name: 'Months', data: d.ISRATIO }], src: 'Census Bureau' },
      { title: 'Container imports', unit: 'Million metric tons a month, 3-month average, estimated from ship tracking', f: F.num(1, 'M'), suf: 'M', trim: false, series: [{ name: 'Los Angeles and Long Beach', data: mt(avg(d.PORT_LA_TEU, 3)) }, { name: 'New York and New Jersey', data: mt(avg(d.PORT_NYNJ_TEU, 3)), c: 2 }], src: 'IMF PortWatch' },
      yoyChart('Warehouse pay and inflation', [{ name: 'Hourly pay', data: yoyM(d.CES4300000008) }, { name: 'CPI inflation', data: yoyM(d.CPIAUCSL), c: 'ref' }], { note: 'Pay in transportation and warehousing, excluding managers.', src: 'BLS' }),
    ],
  },

  'supply-middle': {
    topic: 'truck', more: ['PCU484110484110'], rel: ['Cass', 'Diesel', 'PPI', 'Employment'], kpi: ['linehaul', 'truckPpi', 'cassShip', 'diesel', 'truckJobs', 'bigTrucks'],
    text(d, R) {
      const r = R('linehaul'), v = r.last.value, ship = R('cassShip').last.value, vol = last(yoyM(avg(d.CASS_SHIPMENTS, 3))).value, rail = R('railBox'), dz = R('diesel'), jobs = R('truckJobs'), big = R('bigTrucks');
      return {
        lede: `Truckload rates are ${v > 8 ? 'rising fast' : say(v, 1.5, ['rising', 'flat', 'falling'])}, and there is ${say(vol, 1.5, ['more', 'about as much', 'less'])} freight to move${Math.abs(vol) > 1.5 ? ' than a year ago' : ' as a year ago'}.`,
        body: `Per mile and before fuel, rates are <b>${up(v)}</b> from a year ago${since(r, 1).replace('highest', 'fastest rise')}. Shipments are <b>${up(ship)}</b>, and rail containers and trailers were ${up(rail.last.value)} in the three months to ${period('M', rail.last.date)}. Diesel costs <b>${usd(dz.last.value)}</b> a gallon, ${more(growth(dz))} than a year ago. Trucking companies employ <b>${people(jobs.last.value)}</b> people, ${up(jobs.last.value - jobs.yearAgo.value, people)} in a year. Heavy trucks are selling at a yearly rate of ${people(big.last.value)}, against ${people(big.yearAgo.value)} a year ago.`,
      };
    },
    charts: d => [
      yoyChart('Freight rates and volumes', [{ name: 'Truckload rates, before fuel', data: yoyM(d.CASS_LINEHAUL) }, { name: 'Shipments, all modes', data: yoyM(d.CASS_SHIPMENTS), c: 2 }], { trim: false, src: 'Cass Information Systems' }),
      yoyChart('Trucking prices', [{ name: 'Long haul', data: yoyM(d.PCU484121484121) }, { name: 'Local', data: yoyM(d.PCU484110484110), c: 2 }], { note: 'Producer price indexes: what trucking companies are paid.', src: 'BLS' }),
      { title: 'Diesel', unit: 'Dollars a gallon at the pump, US average', f: usd, pre: '$', series: [{ name: 'Diesel', data: d.GASDESW }], src: 'EIA' },
      yoyChart('Rail traffic', [{ name: 'Containers and trailers', data: yoyM(avg(d.RAILFRTINTERMODAL, 3)) }, { name: 'Carloads', data: yoyM(avg(d.RAILFRTCARLOADS, 3)), c: 2 }], { unit: '% change from a year ago, 3-month average', src: 'Bureau of Transportation Statistics' }),
      { title: 'Trucking jobs', unit: 'Thousands', f: k, suf: 'K', series: [{ name: 'Jobs', data: d.CES4348400001 }], src: 'BLS' },
      { title: 'Heavy truck sales', unit: 'Thousands, annual rate, 3-month average', f: k, suf: 'K', series: [{ name: 'Trucks', data: lvl(avg(d.HTRUCKSSAAR, 3), 1000) }], src: 'BEA' },
    ],
    stocks: ['Carriers', [['ODFL', 'Old Dominion'], ['XPO', 'XPO'], ['SAIA', 'Saia'], ['JBHT', 'J.B. Hunt'], ['KNX', 'Knight-Swift'], ['LSTR', 'Landstar'], ['UNP', 'Union Pacific'], ['CSX', 'CSX'], ['NSC', 'Norfolk Southern']]],
  },

  'supply-dc': {
    topic: 'wh', more: ['CPIAUCSL'], rel: ['Inventories', 'PPI', 'Employment', 'JOLTS'], kpi: ['invSales', 'whPrices', 'whPay', 'boxes', 'power', 'whJobs'],
    text(d, R) {
      const stock = last(yoyM(combine(combine(d.RETAILIMSA, d.WHLSLRIMSA, (a, b) => a + b), d.MNFCTRIMSA, (a, b) => a + b))).value, inv = R('invSales'), gap = inv.last.value - inv.yearAgo.value, wp = R('whPrices').last.value, wage = R('whWage'), pay = R('whPay').last.value, cpi = last(yoyM(d.CPIAUCSL)).value, box = R('boxes').last.value, pal = R('pallets').last.value, power = R('power'), jobs = R('whJobs'), dj = jobs.last.value - jobs.yearAgo.value;
      return {
        lede: `Businesses hold ${say(gap, 0.03, ['more stock', 'about as much stock', 'less stock'])} for each dollar of sales ${Math.abs(gap) > 0.03 ? 'than' : 'as'} a year ago, and warehousing costs ${Math.abs(wp) < 0.5 ? 'about the same' : more(wp)}.`,
        body: `Stocks cover <b>${F.num(2)(inv.last.value)} months</b> of sales, against ${F.num(2)(inv.yearAgo.value)} a year ago. ${stock > 0 && gap < 0 ? `Inventories are up ${pct(stock)}, but sales have grown faster. ` : ''}Hourly pay in transportation and warehousing is <b>${usd(wage.last.value)}</b>, ${up(pay)}, ${say(pay - cpi, 0.3, ['faster than', 'in line with', 'slower than'])} inflation at ${pct(cpi)}. Paper boxes cost <b>${more(box)}</b> than a year ago and pallets ${more(pal)}. Industrial electricity is ${up(growth(power))}. Warehouses employ <b>${people(jobs.last.value)}</b> people, ${Math.abs(dj) < 10 ? 'about the same as a year ago' : `${up(dj, people)} in a year`}.`,
      };
    },
    charts: d => [
      { title: 'Inventories to sales', unit: 'Months of sales held in stock, all businesses', f: F.num(2), series: [{ name: 'Months', data: d.ISRATIO }], note: 'A rising line means goods are piling up faster than they sell.', src: 'Census Bureau' },
      yoyChart('Inventories by type of business', [{ name: 'Retailers', data: yoyM(d.RETAILIMSA) }, { name: 'Wholesalers', data: yoyM(d.WHLSLRIMSA), c: 2 }, { name: 'Manufacturers', data: yoyM(d.MNFCTRIMSA), c: 3 }], { src: 'Census Bureau' }),
      yoyChart('Warehousing prices', [{ name: 'Warehousing and storage', data: yoyM(d.PCU493493.filter(o => o.date >= '2006-12-01')) }], { note: 'Producer price index: what warehouse operators charge.', src: 'BLS' }),
      yoyChart('Pay and inflation', [{ name: 'Hourly pay', data: yoyM(d.CES4300000008) }, { name: 'CPI inflation', data: yoyM(d.CPIAUCSL), c: 'ref' }], { note: 'Pay in transportation and warehousing, excluding managers.', src: 'BLS' }),
      yoyChart('Boxes and pallets', [{ name: 'Paper boxes', data: yoyM(d.WPU091503) }, { name: 'Wood pallets', data: yoyM(d.WPU0841), c: 2 }], { src: 'BLS' }),
      { title: 'Warehouse jobs', unit: 'Thousands', f: k, suf: 'K', series: [{ name: 'Jobs', data: d.CES4349300001 }], src: 'BLS' },
    ],
    stocks: ['Warehouse operators and equipment', [['GXO', 'GXO Logistics'], ['LINE', 'Lineage, cold storage'], ['COLD', 'Americold, cold storage'], ['SYM', 'Symbotic, automation'], ['HY', 'Hyster-Yale, lift trucks']]],
  },

  'supply-last': {
    topic: 'last', more: ['CES4349300001', 'RRSFS', 'GASDESW'], rel: ['E-commerce', 'PPI', 'Employment', 'Gasoline'], kpi: ['ecomShare', 'ecomGrow', 'parcel', 'localPpi', 'courier', 'gasoline'],
    text(d, R) {
      const g = R('ecomGrow'), s = R('ecomShare'), p = R('parcel'), l = R('localPpi').last.value, c = R('courier'), dc = c.last.value - c.yearAgo.value, gas = R('gasoline');
      return {
        lede: `Online sales are ${up(g.last.value)} from a year ago, and parcel delivery prices are ${up(p.last.value)}.`,
        body: `E-commerce took <b>${pct(s.last.value)}</b> of retail sales in ${period('Q', s.last.date)}, against ${pct(s.yearAgo.value)} a year earlier. Local trucking prices are <b>${up(l)}</b>. Courier companies employ <b>${people(c.last.value)}</b> people, ${up(dc, people)} in a year. Gasoline costs <b>${usd(gas.last.value)}</b> a gallon, ${more(growth(gas))} than a year ago.`,
      };
    },
    charts: d => [
      { title: 'E-commerce share', unit: '% of retail sales', f: pct, suf: '%', trim: false, series: [{ name: 'Online', data: d.ECOMPCTSA }], src: 'Census Bureau' },
      yoyChart('E-commerce sales', [{ name: 'Online sales', data: yoyQ(d.ECOMSA) }], { note: 'Before inflation.', src: 'Census Bureau' }),
      yoyChart('Delivery prices', [{ name: 'Parcel and courier', data: yoyM(d.PCU492492) }, { name: 'Local trucking', data: yoyM(d.PCU484110484110), c: 2 }], { note: 'Producer price indexes: what carriers are paid.', src: 'BLS' }),
      { title: 'Courier and warehouse jobs', unit: 'Thousands', f: k, suf: 'K', trim: false, series: [{ name: 'Couriers', data: d.CES4349200001 }, { name: 'Warehouses', data: d.CES4349300001, c: 2 }], src: 'BLS' },
      { title: 'Fuel at the pump', unit: 'Dollars a gallon, US average', f: usd, pre: '$', series: [{ name: 'Diesel', data: d.GASDESW }, { name: 'Gasoline', data: d.GASREGW, c: 2 }], src: 'EIA' },
      yoyChart('Real retail sales', [{ name: 'Retail sales', data: yoyM(d.RRSFS) }], { unit: '% change from a year ago, after inflation', note: 'A guide to how many goods there are to deliver.', src: 'St. Louis Fed' }),
    ],
    stocks: ['Carriers and retailers', [['UPS', 'UPS'], ['FDX', 'FedEx'], ['AMZN', 'Amazon'], ['WMT', 'Walmart'], ['TGT', 'Target'], ['HD', 'Home Depot'], ['LOW', 'Lowe\u2019s']]],
  },

  'supply-international': {
    topic: 'trade', rel: ['GSCPI', 'Trade', 'Ports'], kpi: ['gscpi', 'imports', 'portLA', 'suez', 'panama', 'mexTrucks'],
    text(d, R) {
      const g = R('gscpi'), v = g.last.value, m3 = v - ago(g, 3), im = R('imports'), ex = R('exports'), la = R('portLA'), sz = R('suez'), pa = R('panama'), s23 = sz.series.filter(o => o.date.startsWith('2023')), base = s23.reduce((a, o) => a + o.value, 0) / s23.length;
      return {
        lede: `Global supply chains are under ${v > 1.5 ? 'heavy strain' : say(v, 0.5, ['more strain than usual', 'about the usual strain', 'less strain than usual'])}, ${say(m3, 0.15, ['and the pressure is rising', 'little changed in three months', v > 0.5 ? 'though the pressure is easing' : 'and the pressure is easing'])}.`,
        body: `The New York Fed&rsquo;s index is <b>${F.num(2)(v)}</b>, against ${F.num(2)(ago(g, 3))} three months earlier; 0 is average. The US imported <b>${F.bn(1)(im.last.value)}</b> of goods in ${period('M', im.last.date)}, ${more(growth(im))} than a year earlier, and exported ${F.bn(1)(ex.last.value)}, ${more(growth(ex))}. Container imports through Los Angeles and Long Beach, by weight, were <b>${up(growth(la))}</b> in the three months to ${period('M', la.last.date)}. The Suez Canal carried <b>${F.comma(0)(sz.last.value)}</b> ships in ${period('M', sz.last.date)}, ${more((sz.last.value / base - 1) * 100, F.pct(0))} than the 2023 average, before ships began avoiding the Red Sea. The Panama Canal carried ${F.comma(0)(pa.last.value)}, ${more(growth(pa), F.pct(0))} than a year earlier.`,
      };
    },
    charts: d => [
      { title: 'Supply pressure index', unit: 'Standard deviations from the average since 1998', f: F.num(2), refs: [{ v: 0, label: 'Average' }], trim: false, series: [{ name: 'Pressure', data: d.GSCPI }], note: 'Combines shipping costs with factory delivery times, backlogs and stocks in seven economies.', src: 'New York Fed' },
      { title: 'Goods trade', unit: 'Billions of dollars a month', f: F.bn(0), pre: '$', suf: 'B', series: [{ name: 'Imports', data: lvl(d.BOPGIMP, 1e-3) }, { name: 'Exports', data: lvl(d.BOPGEXP, 1e-3), c: 2 }], src: 'BEA, Census Bureau' },
      { title: 'Container imports', unit: 'Million metric tons a month, 3-month average, estimated from ship tracking', f: F.num(1, 'M'), suf: 'M', trim: false, series: [{ name: 'Los Angeles and Long Beach', data: mt(avg(d.PORT_LA_TEU, 3)) }, { name: 'New York and New Jersey', data: mt(avg(d.PORT_NYNJ_TEU, 3)), c: 2 }], src: 'IMF PortWatch' },
      { title: 'Canal traffic', unit: 'Ships a month', f: F.comma(0), dec: 0, series: [{ name: 'Suez', data: d.SUEZ_TRANSITS }, { name: 'Panama', data: d.PANAMA_TRANSITS, c: 2 }], src: 'IMF PortWatch' },
      { title: 'Trucks entering from Mexico', unit: 'Thousands a month, 3-month average', f: k, suf: 'K', series: [{ name: 'Trucks', data: avg(d.BORDER_MX_TRUCKS, 3) }], src: 'Bureau of Transportation Statistics' },
      { title: 'Delivery delays', unit: '% of factories seeing slower deliveries minus % seeing faster, 3-month average', f: F.num(1), refs: [{ v: 0, label: 'No change' }], trim: false, series: [{ name: 'Delays', data: METRICS.delivery.build(d) }], note: 'Average of the New York, Philadelphia and Texas factory surveys.', src: 'New York, Philadelphia and Dallas Feds' },
    ],
    stocks: ['Shipping and forwarding', [['MATX', 'Matson, Pacific shipping'], ['ZIM', 'ZIM, container shipping'], ['DAC', 'Danaos, container ships'], ['EXPD', 'Expeditors, forwarding'], ['CHRW', 'C.H. Robinson, brokerage']]],
  },

  'supply-industrial': {
    topic: 'prop', rel: ['Construction', 'Ind. Production', 'CC Delinquency'], kpi: ['crePrices', 'creLate', 'reitYield', 'y10', 'factories', 'capUse'],
    text(d, R) {
      const p = R('crePrices'), late = R('creLate'), f = R('factories'), peak = f.series.reduce((a, o) => (o.value > a.value ? o : a)), y = R('reitYield'), gap = R('reitGap'), cap = R('capUse'), fg = growth(f);
      return {
        lede: `Commercial property prices are ${say(p.last.value, 1.5, ['rising', 'flat', 'falling'])}, ${say(fg, 3, ['and factory building is growing', 'and factory building is flat', p.last.value > 1.5 ? 'but factory building keeps shrinking' : 'and factory building is shrinking'])}.`,
        body: `Prices were <b>${up(p.last.value)}</b> from a year earlier in ${period('Q', p.last.date)}. Banks report <b>${F.pct(2)(late.last.value)}</b> of commercial property loans late, against ${F.pct(2)(late.yearAgo.value)} a year earlier. Factory construction runs at <b>${F.bn(0)(f.last.value)}</b> a year, ${up(fg)} from a year ago and ${F.pct(0)(Math.abs((f.last.value / peak.value - 1) * 100))} below its ${period('M', peak.date)} peak. The big warehouse owners pay an average dividend of <b>${F.pct(2)(y.last.value)}</b>, ${F.num(2)(Math.abs(gap.last.value))} points ${gap.last.value < 0 ? 'less' : 'more'} than the 10-year Treasury.`,
      };
    },
    async charts(d) {
      const px = await prices([...STOCKS.map(s => s[0]), 'SPY'], 5), own = OWNERS.map(s => px[s] || []);
      const basket = own.every(a => a.length) ? own.reduce((acc, a) => { const b = a[0].value, s = a.map(o => ({ date: o.date, value: o.value / b / own.length })); return acc ? combine(acc, s, (x, y) => x + y) : s; }, null) : [];
      this.px = px;
      return [
        { title: 'Warehouse owners and the stock market', unit: 'Share prices, start of the range = 100', f: F.num(0), dec: 0, rebase: true, series: [{ name: 'Six industrial REITs', data: basket }, { name: 'S&amp;P 500 (SPY)', data: px.SPY || [], c: 'ref' }], empty: 'Prices did not load. Try again in a few minutes.', note: 'Prologis, Rexford, First Industrial, STAG, EastGroup and Terreno, equal amounts in each at the start.', src: 'Yahoo Finance; Siberforge calculation' },
        { title: 'REIT dividends and the 10-year Treasury', unit: '%', f: F.pct(2), suf: '%', series: [{ name: 'REIT dividend yield', data: d.REIT_AVG_DIV_YIELD }, { name: '10-year Treasury', data: d.DGS10, c: 2 }], note: 'Average of the same six. Dividends of the past year over the price.', src: 'Yahoo Finance, Treasury' },
        yoyChart('Commercial property prices', [{ name: 'Prices', data: d.COMREPUSQ159N }], { note: 'All property types, not only warehouses.', src: 'BIS' }),
        { title: 'Late commercial property loans', unit: '% of bank loans 30+ days late', f: F.pct(2), suf: '%', series: [{ name: 'Late', data: d.DRCRELEXFACBS }], src: 'Federal Reserve' },
        { title: 'Factory construction', unit: 'Billions of dollars, annual rate', f: F.bn(0), pre: '$', suf: 'B', series: [{ name: 'Factories', data: lvl(d.TLMFGCONS, 1e-3) }], src: 'Census Bureau' },
        { title: 'Factory capacity in use', unit: '% of capacity', f: pct, suf: '%', series: [{ name: 'In use', data: d.MCUMFN }], src: 'Federal Reserve' },
      ];
    },
    get stocks() { return ['Industrial, cold-storage and self-storage REITs', STOCKS]; },
  },

  'supply-insights': {
    ids: Object.values(TOPICS).flatMap(t => t[2]),
    // Names what is near either end of its five-year range, so the table has a
    // starting point. The dollar wage is left out: it only ever rises.
    text(d) {
      const rows = this.ids.filter(id => id !== 'whWage').map(id => reading(id, d, { rangeYears: 5 })).filter(r => r && r.series.length > 24 && r.metric.page.startsWith('/supply/') && r.hi > r.lo);
      const place = r => (r.last.value - r.lo) / (r.hi - r.lo), top = rows.filter(r => place(r) >= 0.9), low = rows.filter(r => place(r) <= 0.1);
      const list = a => a.map(r => `<a href="#${r.metric.id}">${r.metric.name}</a> (${r.metric.f(r.last.value)})`).join(', ');
      return {
        lede: `${top.length} supply-chain indicators are near the top of their five-year range, and ${low.length} are near the bottom.`,
        body: `${top.length ? `<b>Near the top:</b> ${list(top)}. ` : ''}${low.length ? `<b>Near the bottom:</b> ${list(low)}.` : ''}`,
      };
    },
  },
};
const OWNERS = ['PLD', 'REXR', 'FR', 'STAG', 'EGP', 'TRNO'];
const STOCKS = [['PLD', 'Prologis'], ['EGP', 'EastGroup'], ['FR', 'First Industrial'], ['STAG', 'STAG Industrial'], ['TRNO', 'Terreno'], ['REXR', 'Rexford'], ['LINE', 'Lineage, cold storage'], ['COLD', 'Americold, cold storage'], ['PSA', 'Public Storage, self-storage'], ['EXR', 'Extra Space, self-storage'], ['CUBE', 'CubeSmart, self-storage']];

page(async () => {
  const id = document.body.dataset.page, P = PAGES[id], topic = P.topic && TOPICS[P.topic], ids = P.ids || topic[2];
  const [d, man] = await Promise.all([supply(ids, P.more), window.SF_FRED.manifest()]);
  lede(P.text(d, i => reading(i, d)));
  if (P.kpi) kpis('kpis', P.kpi, d);
  if (P.rel) await releases('releases', P.rel, d);
  if (id === 'supply-overview') {
    const short = { truck: ['linehaul', 'truckPpi', 'cassShip', 'diesel', 'truckJobs'], wh: ['invSales', 'whPrices', 'whPay', 'boxes', 'whJobs'], last: ['ecomShare', 'ecomGrow', 'parcel', 'localPpi', 'courier'], trade: ['imports', 'exports', 'portLA', 'suez', 'mexTrucks'], prop: ['crePrices', 'creLate', 'factories', 'capUse', 'reitYield'] };
    const boxes = [...Object.entries(short).map(([t, list]) => ({ title: TOPICS[t][0], href: TOPICS[t][1], ids: list })), { title: 'Pressure and fuel', href: '/supply/insights/', link: 'All indicators', ids: ['gscpi', 'delivery', 'gasoline', 'power', 'shipFuel'] }];
    el('board').innerHTML = `<div class="dk-bar"><h2>Key indicators</h2><a class="dk-bar-note" href="/supply/insights/">All ${ids.length} indicators</a></div><div class="dk-grid">${boxes.map((t, i) => `<div id="t${i}"></div>`).join('')}</div>`;
    boxes.forEach((t, i) => table('t' + i, t, d, man));
  }
  if (P.charts) await charts('charts', await P.charts(d));
  if (topic) {
    el('table').innerHTML = `<div class="dk-bar"><h2>All ${topic[0].toLowerCase()} indicators</h2><span class="dk-bar-note">Click a trend line for the full chart</span></div><div id="rows"></div>`;
    await fullTable('rows', [['<span class="sr-only">Indicator</span>', ids]], d, man);
  }
  if (id === 'supply-insights') {
    await fullTable('table', Object.values(TOPICS).map(t => [t[0], t[2]]), d, man);
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'center' });
  }
  if (P.stocks) await quotes('stocks', { title: P.stocks[0], items: [...P.stocks[1], ['SPY', 'S&amp;P 500 (SPY)']], data: P.px });
});
