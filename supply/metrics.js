// supply/metrics.js -- the supply-chain indicators, defined once, in the
// format of lib/metrics.js. Every supply-chain page reads its numbers here.
import { m, addMetrics, F, seriesOf, lvl, avg, yoyM, yoyQ } from '/lib/metrics.js';
import { fred, combine } from '/lib/sf-kit.js';

const TRUCK = '/supply/middle-mile/', WH = '/supply/dc/', LAST = '/supply/last-mile/', TRADE = '/supply/international/', PROP = '/supply/dc/industrial-re.html';
const CB = 'Census Bureau', CASS = 'Cass Information Systems', IMF = 'IMF PortWatch', FED = 'Federal Reserve', YOY = '% change from a year ago';
const pct = F.pct(1), pp = F.pp(1);
const third = a => avg(a, 3);

addMetrics({
  // ---- pressure ----
  gscpi:     m('Supply pressure index', 'New York Fed; 0 = average since 1998, each point is one standard deviation', ['GSCPI'], d => lvl(d.GSCPI), F.num(2), F.chg(2), 'M', 'GSCPI', TRADE, 'New York Fed'),
  delivery:  m('Delivery delays', 'Factories in New York, Philadelphia and Texas: % seeing slower deliveries minus % seeing faster, 3-month average', ['DTCDISA066MSFRBNY', 'DTCDFSA066MSFRBPHI', 'DTMSAMFRBDAL'], d => third(combine(combine(d.DTCDISA066MSFRBNY || [], d.DTCDFSA066MSFRBPHI || [], (a, b) => a + b), d.DTMSAMFRBDAL || [], (a, b) => (a + b) / 3)), F.num(1), F.chg(1), 'M', null, TRADE, 'New York, Philadelphia and Dallas Feds'),
  // ---- trucking and rail ----
  linehaul:  m('Truckload rates', `${YOY}, per mile before fuel (Cass)`, ['CASS_LINEHAUL'], d => yoyM(d.CASS_LINEHAUL), pct, pp, 'M', 'Cass', TRUCK, CASS),
  truckPpi:  m('Long-haul trucking prices', `${YOY}, producer price index`, ['PCU484121484121'], d => yoyM(d.PCU484121484121), pct, pp, 'M', 'PPI', TRUCK, 'BLS'),
  cassShip:  m('Freight shipments', `${YOY}, all modes (Cass)`, ['CASS_SHIPMENTS'], d => yoyM(d.CASS_SHIPMENTS), pct, pp, 'M', 'Cass', TRUCK, CASS),
  cassSpend: m('Freight bills', `${YOY}, all modes, fuel included (Cass)`, ['CASS_EXPENDITURES'], d => yoyM(d.CASS_EXPENDITURES), pct, pp, 'M', 'Cass', TRUCK, CASS),
  tonnage:   m('Truck tonnage', `${YOY}, American Trucking Associations`, ['TRUCKD11'], d => yoyM(d.TRUCKD11), pct, pp, 'M', null, TRUCK, 'Bureau of Transportation Statistics'),
  railBox:   m('Rail containers and trailers', `${YOY}, 3-month average`, ['RAILFRTINTERMODAL'], d => yoyM(third(d.RAILFRTINTERMODAL)), pct, pp, 'M', null, TRUCK, 'Bureau of Transportation Statistics'),
  railCar:   m('Rail carloads', `${YOY}, 3-month average`, ['RAILFRTCARLOADS'], d => yoyM(third(d.RAILFRTCARLOADS)), pct, pp, 'M', null, TRUCK, 'Bureau of Transportation Statistics'),
  diesel:    m('Diesel', 'Dollars a gallon at the pump, US average', ['GASDESW'], d => lvl(d.GASDESW), F.usd(2), F.chg(2), 'W', 'Diesel', TRUCK, 'EIA'),
  truckJobs: m('Trucking jobs', 'Thousands', ['CES4348400001'], d => lvl(d.CES4348400001), F.k, F.sk, 'M', 'Employment', TRUCK, 'BLS'),
  bigTrucks: m('Heavy truck sales', 'Thousands, annual rate', ['HTRUCKSSAAR'], d => lvl(d.HTRUCKSSAAR, 1000), F.k, F.sk, 'M', null, TRUCK, 'BEA'),
  // ---- warehousing ----
  whPay:     m('Warehouse and transport pay', `${YOY}, hourly`, ['CES4300000008'], d => yoyM(d.CES4300000008), pct, pp, 'M', 'Employment', WH, 'BLS'),
  whWage:    m('Hourly pay', 'Dollars, non-managers in transportation and warehousing', ['CES4300000008'], d => lvl(d.CES4300000008), F.usd(2), F.chg(2), 'M', 'Employment', WH, 'BLS'),
  whJobs:    m('Warehouse jobs', 'Thousands', ['CES4349300001'], d => lvl(d.CES4349300001), F.k, F.sk, 'M', 'Employment', WH, 'BLS'),
  whOpen:    m('Unfilled jobs', 'Transportation, warehousing and utilities, thousands, 3-month average', ['JTU480099JOL'], d => third(d.JTU480099JOL), F.k, F.sk, 'M', 'JOLTS', WH, 'BLS'),
  whQuits:   m('Quits rate', '% of workers who quit in a month, 12-month average', ['JTU480099QUR'], d => avg(d.JTU480099QUR, 12), F.pct(1), F.pp(1), 'M', 'JOLTS', WH, 'BLS'),
  whPrices:  m('Warehousing prices', `${YOY}, producer price index`, ['PCU493493'], d => yoyM((d.PCU493493 || []).filter(o => o.date >= '2006-12-01')), pct, pp, 'M', 'PPI', WH, 'BLS'),
  boxes:     m('Paper boxes and containers', `${YOY}, producer price index`, ['WPU091503'], d => yoyM(d.WPU091503), pct, pp, 'M', 'PPI', WH, 'BLS'),
  pallets:   m('Wood pallets', `${YOY}, producer price index`, ['WPU0841'], d => yoyM(d.WPU0841), pct, pp, 'M', 'PPI', WH, 'BLS'),
  equipment: m('Material handling equipment', `${YOY}, producer price index`, ['WPU1144'], d => yoyM(d.WPU1144), pct, pp, 'M', 'PPI', WH, 'BLS'),
  power:     m('Industrial electricity', 'Cents a kilowatt-hour, US average', ['ELEC_INDUSTRIAL'], d => lvl(d.ELEC_INDUSTRIAL), F.num(2, '\u00a2'), F.chg(2), 'M', null, WH, 'EIA'),
  invSales:  m('Inventories to sales', 'Months of sales held in stock, all businesses', ['ISRATIO'], d => lvl(d.ISRATIO), F.num(2), F.chg(2), 'M', 'Inventories', WH, CB),
  invRetail: m('Retail inventories', YOY, ['RETAILIMSA'], d => yoyM(d.RETAILIMSA), pct, pp, 'M', 'Inventories', WH, CB),
  invWhole:  m('Wholesale inventories', YOY, ['WHLSLRIMSA'], d => yoyM(d.WHLSLRIMSA), pct, pp, 'M', 'Inventories', WH, CB),
  invMfg:    m('Manufacturers\u2019 inventories', YOY, ['MNFCTRIMSA'], d => yoyM(d.MNFCTRIMSA), pct, pp, 'M', 'Inventories', WH, CB),
  // ---- last mile ----
  ecomShare: m('E-commerce share', '% of retail sales', ['ECOMPCTSA'], d => lvl(d.ECOMPCTSA), pct, pp, 'Q', 'E-commerce', LAST, CB),
  ecomGrow:  m('E-commerce sales', YOY, ['ECOMSA'], d => yoyQ(d.ECOMSA), pct, pp, 'Q', 'E-commerce', LAST, CB),
  parcel:    m('Parcel delivery prices', `${YOY}, producer price index`, ['PCU492492'], d => yoyM(d.PCU492492), pct, pp, 'M', 'PPI', LAST, 'BLS'),
  localPpi:  m('Local trucking prices', `${YOY}, producer price index`, ['PCU484110484110'], d => yoyM(d.PCU484110484110), pct, pp, 'M', 'PPI', LAST, 'BLS'),
  courier:   m('Courier jobs', 'Thousands', ['CES4349200001'], d => lvl(d.CES4349200001), F.k, F.sk, 'M', 'Employment', LAST, 'BLS'),
  gasoline:  m('Gasoline', 'Dollars a gallon at the pump, regular, US average', ['GASREGW'], d => lvl(d.GASREGW), F.usd(2), F.chg(2), 'W', 'Gasoline', LAST, 'EIA'),
  // ---- trade and ports ----
  imports:   m('Goods imports', 'Billions of dollars a month', ['BOPGIMP'], d => lvl(d.BOPGIMP, 1e-3), F.bn(1), F.chg(1), 'M', 'Trade', TRADE, 'BEA'),
  exports:   m('Goods exports', 'Billions of dollars a month', ['BOPGEXP'], d => lvl(d.BOPGEXP, 1e-3), F.bn(1), F.chg(1), 'M', 'Trade', TRADE, 'BEA'),
  portLA:    m('LA and Long Beach', 'Container imports, million metric tons a month, 3-month average, estimated from ship tracking', ['PORT_LA_TEU'], d => lvl(third(d.PORT_LA_TEU), 1e-6), F.num(1, 'M t'), F.chg(1), 'M', null, TRADE, IMF),
  portNY:    m('New York and New Jersey', 'Container imports, million metric tons a month, 3-month average, estimated from ship tracking', ['PORT_NYNJ_TEU'], d => lvl(third(d.PORT_NYNJ_TEU), 1e-6), F.num(1, 'M t'), F.chg(1), 'M', null, TRADE, IMF),
  suez:      m('Suez Canal', 'Ships a month', ['SUEZ_TRANSITS'], d => lvl(d.SUEZ_TRANSITS), F.comma(0), F.chg(0), 'M', null, TRADE, IMF),
  panama:    m('Panama Canal', 'Ships a month', ['PANAMA_TRANSITS'], d => lvl(d.PANAMA_TRANSITS), F.comma(0), F.chg(0), 'M', null, TRADE, IMF),
  mexTrucks: m('Trucks from Mexico', 'Thousands a month', ['BORDER_MX_TRUCKS'], d => lvl(d.BORDER_MX_TRUCKS), F.k, F.sk, 'M', null, TRADE, 'Bureau of Transportation Statistics'),
  shipFuel:  m('Ship fuel', 'Dollars a metric ton in Singapore, very low sulfur; history starts April 2026', ['BUNKER_VLSFO_SIN'], d => lvl(d.BUNKER_VLSFO_SIN), F.usd(0), F.chg(0), 'W', null, TRADE, 'Ship & Bunker'),
  // ---- industrial property ----
  crePrices: m('Property prices', `${YOY}, all commercial property types`, ['COMREPUSQ159N'], d => lvl(d.COMREPUSQ159N), pct, pp, 'Q', null, PROP, 'BIS'),
  creLate:   m('Late property loans', '% of banks\u2019 commercial property loans 30+ days late', ['DRCRELEXFACBS'], d => lvl(d.DRCRELEXFACBS), F.pct(2), F.pp(2), 'Q', 'CC Delinquency', PROP, FED),
  factories: m('Factory construction', 'Billions of dollars, annual rate', ['TLMFGCONS'], d => lvl(d.TLMFGCONS, 1e-3), F.bn(1), F.chg(1), 'M', 'Construction', PROP, CB),
  capUse:    m('Factory capacity in use', '% of capacity', ['MCUMFN'], d => lvl(d.MCUMFN), pct, pp, 'M', 'Ind. Production', PROP, FED),
  reitYield: m('Warehouse REIT yield', 'Average dividend yield of six warehouse owners', ['REIT_AVG_DIV_YIELD'], d => lvl(d.REIT_AVG_DIV_YIELD), F.pct(2), F.sbp, 'D', null, PROP, 'Yahoo Finance; Siberforge calculation'),
  reitGap:   m('REIT yield minus 10-year Treasury', 'Average dividend yield of six warehouse owners', ['REIT_AVG_DIV_YIELD', 'DGS10'], d => combine(d.REIT_AVG_DIV_YIELD || [], d.DGS10 || [], (a, b) => a - b), F.bp, F.sbp, 'D', null, PROP, 'Yahoo Finance, Treasury; Siberforge calculation'),
}, {
  gscpi: '0 = average', delivery: 'Above 0 = slower', diesel: 'Dollars a gallon', gasoline: 'Dollars a gallon', truckJobs: 'Level', whJobs: 'Level', courier: 'Level',
  bigTrucks: 'Annual rate', whWage: 'Transport and warehouse', whOpen: 'Transport and warehouse', whQuits: 'Transport and warehouse', power: 'Cents a kWh', invSales: 'Months of sales', imports: 'A month', exports: 'A month',
  portLA: 'Container imports', portNY: 'Container imports', mexTrucks: 'A month', shipFuel: 'Singapore, a ton', creLate: '% of loans', factories: 'Annual rate', capUse: '% of capacity', reitYield: 'Six warehouse owners', reitGap: 'Six warehouse owners',
});

export const TOPICS = {
  truck: ['Trucking and rail', TRUCK, ['linehaul', 'truckPpi', 'cassShip', 'cassSpend', 'tonnage', 'railBox', 'railCar', 'diesel', 'truckJobs', 'bigTrucks']],
  wh:    ['Warehousing', WH, ['invSales', 'invRetail', 'invWhole', 'invMfg', 'whPrices', 'whPay', 'whWage', 'whJobs', 'whOpen', 'whQuits', 'boxes', 'pallets', 'equipment', 'power']],
  last:  ['Last mile', LAST, ['ecomShare', 'ecomGrow', 'parcel', 'localPpi', 'courier', 'gasoline']],
  trade: ['Trade and ports', TRADE, ['gscpi', 'delivery', 'imports', 'exports', 'portLA', 'portNY', 'suez', 'panama', 'mexTrucks', 'shipFuel', 'dollar']],
  prop:  ['Industrial property', PROP, ['crePrices', 'creLate', 'factories', 'capUse', 'reitYield', 'reitGap', 'y10']],
};

// Series FRED does not carry: supply/data/history/<id>.csv, from the weekly refresh.
const FILES = ['GSCPI', 'CASS_LINEHAUL', 'CASS_SHIPMENTS', 'CASS_EXPENDITURES', 'ELEC_INDUSTRIAL', 'PORT_LA_TEU', 'PORT_NYNJ_TEU', 'SUEZ_TRANSITS', 'PANAMA_TRANSITS', 'BORDER_MX_TRUCKS', 'BUNKER_VLSFO_SIN', 'REIT_AVG_DIV_YIELD'];
const file = async id => {
  const r = await fetch(`/supply/data/history/${id}.csv`); if (!r.ok) return [];
  return (await r.text()).split(/\r?\n/).filter(l => /^\d{4}-/.test(l)).map(l => l.split(',')).map(([date, v]) => ({ date, value: Number(v) })).filter(o => Number.isFinite(o.value));
};

// Data for these indicators, plus any further FRED series a page charts.
export async function supply(ids, more = []) {
  const need = [...new Set([...seriesOf(ids), ...more])], files = need.filter(i => FILES.includes(i));
  const [d, got] = await Promise.all([fred(need.filter(i => !FILES.includes(i)), '1990-01-01'), Promise.all(files.map(file))]);
  files.forEach((id, i) => { d[id] = got[i]; });
  // The weekly file is the fallback for diesel when FRED's copy does not load.
  if (need.includes('GASDESW') && !(d.GASDESW || []).length) d.GASDESW = await file('DIESEL_RETAIL');
  return d;
}
