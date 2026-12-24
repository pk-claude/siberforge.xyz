// supply/indicators.js -- every series the weekly supply-chain refresh collects
// (scripts/refresh-supply.mjs). One row is one file: data/history/<id>.csv.
// The downloads page lists them; the charts and tables are in metrics.js.
//
//   source    'fred' | 'eia' | 'yahoo' | 'derived' | 'scrape:...' (scripts/sources/)
//   sourceId  the publisher's own id, where there is one
//   unit      what one number means, in words
//   zeroBased an index centered on zero: percent changes are not computed
//   composite how a derived series is made from others

export const CATEGORIES = { 'middle-mile': 'Trucking and rail', dc: 'Warehousing', 'last-mile': 'Last mile', international: 'Trade and ports', 'industrial-re': 'Industrial property' };

export const INDICATORS = [
  { id: 'DIESEL_RETAIL', source: 'eia', sourceId: 'DIESEL_RETAIL', category: 'middle-mile', label: 'Diesel price', unit: 'dollars a gallon', decimals: 3, freq: 'weekly' },
  { id: 'GASOLINE_RETAIL', source: 'eia', sourceId: 'GASOLINE_RETAIL', category: 'middle-mile', label: 'Gasoline price, all grades', unit: 'dollars a gallon', decimals: 3, freq: 'weekly' },
  { id: 'CASS_SHIPMENTS', source: 'scrape:cass', category: 'middle-mile', label: 'Cass freight shipments', unit: 'index, Jan 1990 = 1', decimals: 3, freq: 'monthly' },
  { id: 'CASS_EXPENDITURES', source: 'scrape:cass', category: 'middle-mile', label: 'Cass freight expenditures', unit: 'index, Jan 1990 = 1', decimals: 3, freq: 'monthly' },
  { id: 'CASS_LINEHAUL', source: 'scrape:cass', category: 'middle-mile', label: 'Cass truckload linehaul rates', unit: 'index, Jan 2005 = 100', decimals: 1, freq: 'monthly' },
  { id: 'ATA_TONNAGE', source: 'fred', sourceId: 'TRUCKD11', category: 'middle-mile', label: 'Truck tonnage', unit: 'index, 2015 = 100', decimals: 1, freq: 'monthly' },
  { id: 'TRUCKING_EMP', source: 'fred', sourceId: 'CES4348400001', category: 'middle-mile', label: 'Trucking jobs', unit: 'thousands', decimals: 0, freq: 'monthly' },
  { id: 'AAR_CARLOADS', source: 'fred', sourceId: 'RAILFRTCARLOADS', category: 'middle-mile', label: 'Rail carloads', unit: 'carloads a month', decimals: 0, freq: 'monthly' },
  { id: 'AAR_INTERMODAL', source: 'fred', sourceId: 'RAILFRTINTERMODAL', category: 'middle-mile', label: 'Rail containers and trailers', unit: 'units a month', decimals: 0, freq: 'monthly' },
  { id: 'TSI_FREIGHT', source: 'fred', sourceId: 'TSIFRGHT', category: 'middle-mile', label: 'Freight transportation services', unit: 'index, 2000 = 100', decimals: 1, freq: 'monthly' },
  { id: 'HEAVY_TRUCK_SAAR', source: 'fred', sourceId: 'HTRUCKSSAAR', category: 'middle-mile', label: 'Heavy truck sales', unit: 'millions, annual rate', decimals: 3, freq: 'monthly' },
  { id: 'PPI_LONGHAUL_TL', source: 'fred', sourceId: 'PCU484121484121', category: 'middle-mile', label: 'Producer prices: long-haul truckload', unit: 'index, Dec 2003 = 100', decimals: 1, freq: 'monthly' },
  { id: 'WAREHOUSE_AHE', source: 'fred', sourceId: 'CES4300000008', category: 'dc', label: 'Hourly pay, transportation and warehousing', unit: 'dollars', decimals: 2, freq: 'monthly' },
  { id: 'WAREHOUSE_AHE_YOY', source: 'derived', category: 'dc', label: 'Hourly pay, change from a year ago', unit: '%', decimals: 1, freq: 'monthly', composite: { dependsOn: ['WAREHOUSE_AHE'], compute: 'yoy' } },
  { id: 'WAREHOUSE_EMP', source: 'fred', sourceId: 'CES4349300001', category: 'dc', label: 'Warehouse jobs', unit: 'thousands', decimals: 0, freq: 'monthly' },
  { id: 'JOLTS_TWU_OPENINGS', source: 'fred', sourceId: 'JTU480099JOL', category: 'dc', label: 'Job openings, transportation, warehousing and utilities', unit: 'thousands', decimals: 0, freq: 'monthly' },
  { id: 'JOLTS_TWU_QUITS', source: 'fred', sourceId: 'JTU480099QUR', category: 'dc', label: 'Quits rate, transportation, warehousing and utilities', unit: '% of jobs', decimals: 1, freq: 'monthly' },
  { id: 'JOLTS_TWU_LAYOFFS', source: 'fred', sourceId: 'JTU480099LDR', category: 'dc', label: 'Layoff rate, transportation, warehousing and utilities', unit: '% of jobs', decimals: 1, freq: 'monthly' },
  { id: 'PPI_CORRUGATED', source: 'fred', sourceId: 'WPU091503', category: 'dc', label: 'Producer prices: paper boxes and containers', unit: 'index, 1982 = 100', decimals: 1, freq: 'monthly' },
  { id: 'PPI_PALLETS', source: 'fred', sourceId: 'WPU0841', category: 'dc', label: 'Producer prices: wood pallets', unit: 'index, 1982 = 100', decimals: 1, freq: 'monthly' },
  { id: 'PPI_MAT_HANDLING', source: 'fred', sourceId: 'WPU1144', category: 'dc', label: 'Producer prices: material handling equipment', unit: 'index, 1982 = 100', decimals: 1, freq: 'monthly' },
  { id: 'PPI_WAREHOUSE_SVCS', source: 'fred', sourceId: 'PCU493493', category: 'dc', label: 'Producer prices: warehousing and storage', unit: 'index, Dec 2006 = 100', decimals: 1, freq: 'monthly' },
  { id: 'ELEC_INDUSTRIAL', source: 'eia', sourceId: 'ELEC_INDUSTRIAL', category: 'dc', label: 'Industrial electricity price', unit: 'cents a kWh', decimals: 2, freq: 'monthly' },
  { id: 'INVENTORIES_TO_SALES', source: 'fred', sourceId: 'ISRATIO', category: 'dc', label: 'Inventories to sales, all businesses', unit: 'months of sales', decimals: 2, freq: 'monthly' },
  { id: 'INV_MFG', source: 'fred', sourceId: 'MNFCTRIMSA', category: 'dc', label: 'Manufacturers\u2019 inventories', unit: '$ millions', decimals: 0, freq: 'monthly' },
  { id: 'INV_RETAIL', source: 'fred', sourceId: 'RETAILIMSA', category: 'dc', label: 'Retail inventories', unit: '$ millions', decimals: 0, freq: 'monthly' },
  { id: 'INV_WHOLESALE', source: 'fred', sourceId: 'WHLSLRIMSA', category: 'dc', label: 'Wholesale inventories', unit: '$ millions', decimals: 0, freq: 'monthly' },
  { id: 'PPI_PULP', source: 'fred', sourceId: 'WPU0911', category: 'dc', label: 'Producer prices: wood pulp', unit: 'index, 1982 = 100', decimals: 1, freq: 'monthly' },
  { id: 'COURIER_EMP', source: 'fred', sourceId: 'CES4349200001', category: 'last-mile', label: 'Courier jobs', unit: 'thousands', decimals: 0, freq: 'monthly' },
  { id: 'TRANSPORT_SUPPORT_EMP', source: 'fred', sourceId: 'CES4348800001', category: 'last-mile', label: 'Transportation support jobs', unit: 'thousands', decimals: 0, freq: 'monthly' },
  { id: 'ECOM_SHARE', source: 'fred', sourceId: 'ECOMPCTSA', category: 'last-mile', label: 'E-commerce share of retail sales', unit: '%', decimals: 1, freq: 'quarterly' },
  { id: 'ECOM_SALES', source: 'fred', sourceId: 'ECOMSA', category: 'last-mile', label: 'E-commerce sales', unit: '$ millions a quarter', decimals: 0, freq: 'quarterly' },
  { id: 'RETAIL_EMP', source: 'fred', sourceId: 'CEU4200000001', category: 'last-mile', label: 'Retail jobs, not seasonally adjusted', unit: 'thousands', decimals: 0, freq: 'monthly' },
  { id: 'LIGHT_TRUCK_SAAR', source: 'fred', sourceId: 'LTRUCKSA', category: 'last-mile', label: 'Light truck sales, SUVs included', unit: 'millions, annual rate', decimals: 3, freq: 'monthly' },
  { id: 'GASREG', source: 'fred', sourceId: 'GASREGW', category: 'last-mile', label: 'Gasoline price, regular', unit: 'dollars a gallon', decimals: 3, freq: 'weekly' },
  { id: 'PPI_COURIERS', source: 'fred', sourceId: 'PCU492492', category: 'last-mile', label: 'Producer prices: couriers', unit: 'index, Dec 2003 = 100', decimals: 1, freq: 'monthly' },
  { id: 'PPI_LOCAL_TRUCKING', source: 'fred', sourceId: 'PCU484110484110', category: 'last-mile', label: 'Producer prices: local trucking', unit: 'index, Dec 2003 = 100', decimals: 1, freq: 'monthly' },
  { id: 'GSCPI', source: 'scrape:nyfed-gscpi', category: 'international', label: 'New York Fed supply pressure index', unit: 'standard deviations', decimals: 2, freq: 'monthly', longTermNormYears: 25, zeroBased: true },
  { id: 'BUNKER_VLSFO_SIN', source: 'scrape:shipbunker', category: 'international', label: 'Ship fuel, Singapore', unit: 'dollars a metric ton', decimals: 1, freq: 'weekly', longTermNormYears: 5 },
  { id: 'BUNKER_VLSFO_RTM', source: 'scrape:shipbunker', category: 'international', label: 'Ship fuel, Rotterdam', unit: 'dollars a metric ton', decimals: 1, freq: 'weekly', longTermNormYears: 5 },
  { id: 'US_IMPORTS', source: 'fred', sourceId: 'BOPGIMP', category: 'international', label: 'Goods imports', unit: '$ millions a month', decimals: 0, freq: 'monthly' },
  { id: 'US_EXPORTS', source: 'fred', sourceId: 'BOPGEXP', category: 'international', label: 'Goods exports', unit: '$ millions a month', decimals: 0, freq: 'monthly' },
  { id: 'TWD_BROAD', source: 'fred', sourceId: 'DTWEXBGS', category: 'international', label: 'Broad dollar index', unit: 'index, 2006 = 100', decimals: 1, freq: 'daily' },
  { id: 'PORT_LA_TEU', source: 'scrape:imf-portwatch', sourceId: 'port664-imports', category: 'international', label: 'Los Angeles and Long Beach, container imports', unit: 'metric tons a month', decimals: 0, freq: 'monthly', longTermNormYears: 5 },
  { id: 'PORT_LB_TEU', source: 'scrape:imf-portwatch', sourceId: 'port664-calls', category: 'international', label: 'Los Angeles and Long Beach, container ship calls', unit: 'ships a month', decimals: 0, freq: 'monthly', longTermNormYears: 5 },
  { id: 'PORT_NYNJ_TEU', source: 'scrape:imf-portwatch', sourceId: 'port815-imports', category: 'international', label: 'New York and New Jersey, container imports', unit: 'metric tons a month', decimals: 0, freq: 'monthly', longTermNormYears: 5 },
  { id: 'AIR_TRANSP_EMP', source: 'fred', sourceId: 'CES4348100001', category: 'international', label: 'Air transportation jobs', unit: 'thousands', decimals: 0, freq: 'monthly' },
  { id: 'EMPIRE_DELIVERY', source: 'fred', sourceId: 'DTCDISA066MSFRBNY', category: 'international', label: 'Delivery times, New York factories', unit: '% slower minus % faster', decimals: 1, freq: 'monthly', zeroBased: true },
  { id: 'PHILLY_DELIVERY', source: 'fred', sourceId: 'DTCDFSA066MSFRBPHI', category: 'international', label: 'Delivery times, Philadelphia factories', unit: '% slower minus % faster', decimals: 1, freq: 'monthly', zeroBased: true },
  { id: 'DALLAS_DELIVERY', source: 'fred', sourceId: 'DTMSAMFRBDAL', category: 'international', label: 'Delivery times, Texas factories', unit: '% slower minus % faster', decimals: 1, freq: 'monthly', zeroBased: true },
  { id: 'BORDER_MX_TRUCKS', source: 'scrape:bts-borders', category: 'international', label: 'Trucks entering from Mexico', unit: 'thousands a month', decimals: 0, freq: 'monthly' },
  { id: 'SUEZ_TRANSITS', source: 'scrape:imf-portwatch', sourceId: 'chokepoint1', category: 'international', label: 'Suez Canal', unit: 'ships a month', decimals: 0, freq: 'monthly', longTermNormYears: 5 },
  { id: 'PANAMA_TRANSITS', source: 'scrape:imf-portwatch', sourceId: 'chokepoint2', category: 'international', label: 'Panama Canal', unit: 'ships a month', decimals: 0, freq: 'monthly', longTermNormYears: 5 },
  { id: 'RESHORING_COUNT', source: 'scrape:reshoring', category: 'international', label: 'Jobs announced by returning and foreign manufacturers, typed in from the Reshoring Initiative\u2019s annual report', unit: 'jobs a year', decimals: 0, freq: 'annual' },
  { id: 'CONSTR_PRIVATE', source: 'fred', sourceId: 'TLPRVCONS', category: 'industrial-re', label: 'Private construction spending', unit: '$ millions, annual rate', decimals: 0, freq: 'monthly' },
  { id: 'CONSTR_MANUF', source: 'fred', sourceId: 'TLMFGCONS', category: 'industrial-re', label: 'Factory construction spending', unit: '$ millions, annual rate', decimals: 0, freq: 'monthly' },
  { id: 'CRE_DELINQ', source: 'fred', sourceId: 'DRCRELEXFACBS', category: 'industrial-re', label: 'Late commercial property loans', unit: '% of loans', decimals: 2, freq: 'quarterly' },
  { id: 'CRE_PRICES', source: 'fred', sourceId: 'COMREPUSQ159N', category: 'industrial-re', label: 'Commercial property prices, change from a year ago', unit: '%', decimals: 1, freq: 'quarterly' },
  { id: 'REIT_INDUSTRIAL_BASKET', source: 'yahoo', sourceId: ['PLD', 'REXR', 'FR', 'STAG', 'EGP', 'TRNO'], category: 'industrial-re', label: 'Six industrial REITs, equal weights, total return', unit: 'index, first day = 100', decimals: 1, freq: 'daily', longTermNormYears: 5 },
  { id: 'REIT_AVG_DIV_YIELD', source: 'yahoo', sourceId: ['PLD', 'REXR', 'FR', 'STAG', 'EGP', 'TRNO'], category: 'industrial-re', label: 'Dividend yield, average of six industrial REITs', unit: '%', decimals: 2, freq: 'daily', longTermNormYears: 5 },
  { id: 'REIT_YIELD_SPREAD_10Y', source: 'derived', category: 'industrial-re', label: 'REIT dividend yield minus 10-year Treasury', unit: 'basis points', decimals: 0, freq: 'daily', composite: { dependsOn: ['REIT_AVG_DIV_YIELD', 'DGS10'], compute: 'spread_bps' } },
  { id: 'MFG_CAPACITY_UTIL', source: 'fred', sourceId: 'MCUMFN', category: 'industrial-re', label: 'Factory capacity in use', unit: '%', decimals: 1, freq: 'monthly' },
  { id: 'DGS10', source: 'fred', sourceId: 'DGS10', category: 'industrial-re', label: '10-year Treasury yield', unit: '%', decimals: 2, freq: 'daily' },
  { id: 'PLD', source: 'yahoo', sourceId: ['PLD'], category: 'industrial-re', label: 'Prologis, total return', unit: 'index, first day = 100', decimals: 2, freq: 'daily', longTermNormYears: 5 },
  { id: 'REXR', source: 'yahoo', sourceId: ['REXR'], category: 'industrial-re', label: 'Rexford, total return', unit: 'index, first day = 100', decimals: 2, freq: 'daily', longTermNormYears: 5 },
  { id: 'FR', source: 'yahoo', sourceId: ['FR'], category: 'industrial-re', label: 'First Industrial, total return', unit: 'index, first day = 100', decimals: 2, freq: 'daily', longTermNormYears: 5 },
  { id: 'STAG', source: 'yahoo', sourceId: ['STAG'], category: 'industrial-re', label: 'STAG Industrial, total return', unit: 'index, first day = 100', decimals: 2, freq: 'daily', longTermNormYears: 5 },
  { id: 'EGP', source: 'yahoo', sourceId: ['EGP'], category: 'industrial-re', label: 'EastGroup, total return', unit: 'index, first day = 100', decimals: 2, freq: 'daily', longTermNormYears: 5 },
  { id: 'TRNO', source: 'yahoo', sourceId: ['TRNO'], category: 'industrial-re', label: 'Terreno, total return', unit: 'index, first day = 100', decimals: 2, freq: 'daily', longTermNormYears: 5 },
  { id: 'COLD', source: 'yahoo', sourceId: ['COLD'], category: 'industrial-re', label: 'Americold, total return', unit: 'index, first day = 100', decimals: 2, freq: 'daily', longTermNormYears: 5 },
  { id: 'LINE', source: 'yahoo', sourceId: ['LINE'], category: 'industrial-re', label: 'Lineage, total return', unit: 'index, first day = 100', decimals: 2, freq: 'daily', longTermNormYears: 2 },
  { id: 'PSA', source: 'yahoo', sourceId: ['PSA'], category: 'industrial-re', label: 'Public Storage, total return', unit: 'index, first day = 100', decimals: 2, freq: 'daily' },
  { id: 'EXR', source: 'yahoo', sourceId: ['EXR'], category: 'industrial-re', label: 'Extra Space Storage, total return', unit: 'index, first day = 100', decimals: 2, freq: 'daily' },
  { id: 'CUBE', source: 'yahoo', sourceId: ['CUBE'], category: 'industrial-re', label: 'CubeSmart, total return', unit: 'index, first day = 100', decimals: 2, freq: 'daily' },
];

export const INDICATORS_BY_SOURCE = INDICATORS.reduce((acc, ind) => {
  (acc[ind.source] = acc[ind.source] || []).push(ind);
  return acc;
}, {});
