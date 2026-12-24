// Dates that FRED's release calendar does not carry, or does not carry yet.
//
// FOMC_DECISIONS: second day of each meeting, statement at 2:00 pm ET. Source:
// the Fed's 2027 schedule, press release of September 5, 2025, checked
// 2026-12-23: https://www.federalreserve.gov/newsevents/pressreleases/monetary20250905a.htm
export const FOMC_DECISIONS = [
  { date: '2026-12-09', sep: true },
  { date: '2027-01-27', sep: false },
  { date: '2027-03-17', sep: true },
  { date: '2027-04-28', sep: false },
  { date: '2027-06-09', sep: true },
  { date: '2027-07-28', sep: false },
  { date: '2027-09-15', sep: true },
  { date: '2027-10-27', sep: false },
  { date: '2027-12-08', sep: true },
];

// FRED lists some releases only a week or two ahead. These fill the gap from
// the agencies' own 2027 schedules (BLS, BEA, Census, and the Fed's G.17;
// checked 2026-12-24) and give way as soon as FRED lists the same release
// (lib/calendar.js). GSCPI: the New York Fed publishes on the fourth business
// day of the month.
const Q1_2027 = {
  Employment: ['01-08', '02-05', '03-05'], CPI: ['01-13', '02-11', '03-10'], 'Ind. Production': ['01-15', '02-17', '03-15'],
  'Housing Starts': ['01-20', '02-18', '03-17'], 'New Home Sales': ['01-27', '02-24', '03-23'], GDP: ['01-28'], PCE: ['01-28', '02-25', '03-31'],
  JOLTS: ['01-05', '02-02', '03-09'], PPI: ['01-14', '02-12', '03-12'], Trade: ['01-07', '02-04', '03-09'], Inventories: ['01-15', '02-17', '03-16'], Construction: ['01-04', '02-01', '03-01'], 'E-commerce': ['02-19'], GSCPI: ['01-07', '02-04', '03-04'],
};
export const SCHEDULED = Object.entries(Q1_2027).flatMap(([short, days]) => days.map(d => ({ date: '2027-' + d, short })));

export function fomcBetween(fromIso, toIso) {
  return FOMC_DECISIONS.filter(m => m.date >= fromIso && m.date <= toIso).map(m => ({
    date: m.date,
    short: 'Fed decision',
    name: 'FOMC rate decision, 2:00 pm ET' + (m.sep ? ', with new economic projections' : ''),
    scheduled: true,
  }));
}
