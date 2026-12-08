// Scheduled events that FRED's release calendar does not carry.
//
// FOMC decision days (second day of each meeting, statement at 2:00 pm ET),
// from the Federal Reserve's published meeting calendar. These are typed in by
// hand, so the page labels them "scheduled". Extend the list when the Fed
// confirms later meetings: https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm
export const FOMC_DECISIONS = [
  { date: '2026-12-09', sep: true },
  { date: '2027-01-27', sep: false },
  { date: '2027-03-17', sep: true },
];

export function fomcBetween(fromIso, toIso) {
  return FOMC_DECISIONS.filter(m => m.date >= fromIso && m.date <= toIso).map(m => ({
    date: m.date,
    short: 'Fed decision',
    name: 'FOMC rate decision, 2:00 pm ET' + (m.sep ? ', with new economic projections' : ''),
    scheduled: true,
  }));
}
