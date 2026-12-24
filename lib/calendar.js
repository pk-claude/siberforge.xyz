// calendar.js -- one list of upcoming releases: FRED's calendar, plus the
// dates in macro/this-week/schedule.js that FRED does not list yet.
import { addDays, daysBetween, todayIso } from './sf-kit.js';
import { SCHEDULED, fomcBetween } from '../macro/this-week/schedule.js';

// `short` in FRED's calendar -> what a reader calls it, and where it lives.
export const RELEASES = {
  Employment: ['Jobs report', '/macro/labor/', 'PAYEMS'], 'Jobless Claims': ['Jobless claims', '/macro/labor/', 'IC4WSA'],
  CPI: ['CPI', '/macro/inflation/', 'CPIAUCSL'], PCE: ['Income, spending and PCE prices', '/macro/inflation/', 'PCEPILFE'], 'Sticky CPI': ['Sticky-price CPI', '/macro/inflation/', 'CORESTICKM159SFRBATL'],
  GDP: ['GDP', '/macro/growth/', 'GDPC1'], 'Ind. Production': ['Industrial production', '/macro/growth/', 'INDPRO'], 'Retail Sales': ['Retail sales', '/macro/growth/', 'RRSFS'], 'Empire State': ['Empire State factory survey', '/macro/growth/', 'GACDISA066MSFRBNY'],
  'Housing Starts': ['Housing starts and permits', '/macro/housing/', 'HOUST'], 'New Home Sales': ['New home sales', '/macro/housing/', 'HSN1F'], 'Existing Sales': ['Existing home sales', '/macro/housing/', 'EXHOSLUSM495S'],
  'Mortgage Rates': ['Mortgage rates', '/macro/housing/', 'MORTGAGE30US'], 'Case-Shiller': ['Case-Shiller home prices', '/macro/housing/', 'CSUSHPISA'], 'CC Delinquency': ['Loan delinquencies', '/macro/consumer/', 'DRCCLACBS'],
  'Fed decision': ['Fed rate decision', '/macro/policy/', 'DFEDTARU'],
};

export async function upcoming(days = 45) {
  const from = todayIso(), to = addDays(from, days);
  let items = [];
  try { items = ((await (await fetch(`/api/releases?days=${days}`)).json()).releases || []); } catch (e) { /* the schedule below still shows */ }
  // The same release within 12 days is the same event: FRED's date wins.
  const extra = SCHEDULED.filter(s => !items.some(i => i.short === s.short && Math.abs(daysBetween(i.date, s.date)) <= 12));
  return [...items, ...extra, ...fomcBetween(from, to)].filter(i => i.date >= from && i.date <= to && RELEASES[i.short])
    .map(i => ({ date: i.date, short: i.short, name: RELEASES[i.short][0], href: RELEASES[i.short][1] })).sort((a, b) => a.date.localeCompare(b.date));
}
