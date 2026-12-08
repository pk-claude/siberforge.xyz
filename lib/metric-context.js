// Curated educational + contextual content for the metric tiles on the
// deep-dive pages. Each tile in cycle/inflation/housing/consumer/credit/labor
// can be tagged with `data-tile-metric="<id>"` and the tile-tooltip module
// will read this catalog and surface what/why/recent-events/source links.
//
// Add new metrics by appending an entry. Keep `links` honest — only include
// authoritative sources (FRED, BLS, NBER, NY Fed, FT, Bloomberg, Reuters).
// "context" should be 1-3 sentences with concrete dates so the reader sees
// the metric tied to actual market history.
//
// CATALOG_AS_OF: when the context blurbs were last reviewed. Bump this when
// you do a content refresh so the footer line in the tooltip reflects it.

export const CATALOG_AS_OF = '2026-Q4';

// Quarters since CATALOG_AS_OF, computed at read time. The prose in `context`
// below is a fixed reference frame ("drifted to ~-0.5 by Q4 2024"); the number
// it sits next to on the tile is live. When those two drift far apart the
// context stops helping and starts misleading, so the tooltip says how far
// behind it is rather than printing a review date the reader has to date-math.
export function catalogAgeQuarters(asOf = CATALOG_AS_OF, now = new Date()) {
  const m = /^(\d{4})-Q([1-4])$/.exec(asOf);
  if (!m) return null;
  const y = Number(m[1]);
  const q = Number(m[2]);
  const nowQ = Math.floor(now.getUTCMonth() / 3) + 1;
  return (now.getUTCFullYear() - y) * 4 + (nowQ - q);
}

// Anything beyond this is flagged in the UI. The repo's own stated policy in
// core/lib/README.md is a quarterly review cadence; two quarters is one full
// miss plus grace.
export const CATALOG_STALE_AFTER_QUARTERS = 2;

export const METRIC_CONTEXT = {

  // =========================== LABOR ===========================
  UNRATE: {
    label: 'U.S. Unemployment Rate',
    unit: 'percent · monthly · BLS',
    what: 'Share of the civilian labor force that is unemployed and actively seeking work (U-3 measure).',
    why:  'Most-watched single labor stat. Lagging by construction — by the time UNRATE rises materially, the cycle has already turned. The trajectory matters more than the level.',
    context: 'Hit 3.4% in April 2023, the lowest since 1969, rose to 4.2% by July 2024 (triggering the Sahm rule without a recession following) and peaked at 4.5% in November 2025. BLS published no October 2025 figure because of the federal shutdown. A rise of 0.5pp from the cycle low has usually, not always, meant recession.',
    thresholds: '< 4.0% tight · 4.0–5.0% normal · > 5.0% weakening · > 6.0% recessionary',
    links: [
      { label: 'FRED · UNRATE',                            url: 'https://fred.stlouisfed.org/series/UNRATE' },
      { label: 'BLS · The Employment Situation (release)', url: 'https://www.bls.gov/news.release/empsit.toc.htm' },
      { label: 'NBER Recession Dating Procedure',          url: 'https://www.nber.org/research/business-cycle-dating' },
    ],
  },
  SAHM: {
    label: 'Sahm Rule',
    unit: 'percentage points · monthly · derived',
    what: 'Triggers when the 3-month moving average of UNRATE rises 0.50pp above its trailing 12-month low. Real-time recession indicator developed by Claudia Sahm.',
    why:  'Flagged every recession since 1970 within a few months of its start. It is coincident: it confirms a downturn rather than forecasting one, and its July 2024 trigger was not followed by a recession.',
    context: 'Triggered with the July 2024 jobs report (0.53pp) and reversed within months with no recession. Sahm argued that a surge in labor supply, not falling demand, pushed unemployment up.',
    thresholds: '0.0pp baseline · 0.4pp watch · 0.50pp trigger',
    links: [
      { label: 'FRED · SAHMCURRENT',                                         url: 'https://fred.stlouisfed.org/series/SAHMCURRENT' },
      { label: 'Sahm 2019 — original methodology (Hamilton Project, Brookings)',  url: 'https://www.hamiltonproject.org/papers/direct_stimulus_payments_to_individuals' },
      { label: 'Bloomberg · Why everyone is talking about the Sahm Rule',    url: 'https://www.bloomberg.com/news/articles/2024-08-02/what-is-the-sahm-rule-and-why-everyone-on-wall-street-is-talking-about-it' },
      { label: 'Claudia Sahm Substack · the 2024 trigger explained',         url: 'https://stayathomemacro.substack.com/' },
    ],
  },
  IC4WSA: {
    label: 'Initial Claims, 4-week MA',
    unit: 'thousands · weekly · DOL',
    what: 'Smoothed 4-week moving average of new applications for unemployment insurance. Highest-frequency labor signal published in macro.',
    why:  'Published every Thursday, so it is the fastest read on layoffs, and it usually turns up before the unemployment rate does. No fixed level marks a recession: the 4-week average was above 350K in about 4 of every 10 expansion weeks from 1967 to 2019. The rise from the recent low tells you more than the level.',
    context: 'Readings around 200-250K are typical of healthy expansions. Recession peaks for the 4-week average: about 660K in March 2009 and about 5.3M in April 2020.',
    thresholds: '2022 to late 2026 range: 194K to 251K · a rise of 50K or more above the 12-month low is worth attention',
    links: [
      { label: 'FRED · IC4WSA',                                       url: 'https://fred.stlouisfed.org/series/IC4WSA' },
      { label: 'DOL · UI weekly claims release',                      url: 'https://www.dol.gov/ui/data.pdf' },
      { label: 'St. Louis Fed · Reading Initial Claims',              url: 'https://www.stlouisfed.org/on-the-economy/2023/dec/initial-claims-recession-signals' },
    ],
  },
  PAYEMS_6M: {
    label: 'Nonfarm Payrolls, 6-month annualized',
    unit: 'percent · monthly · BLS',
    what: '6-month percent change in PAYEMS, annualized. Captures the momentum of hiring better than YoY (which lags 6+ months).',
    why:  'A pace under 1% used to be seen mostly in or around recessions. Slower labor-force growth since 2025 has lowered the pace needed to hold unemployment steady, so the same reading now means less. The direction matters more than the level.',
    context: 'Slowed from nearly 5% in early 2022 to about 1% by mid-2024 and 0.2% in June 2025. It then dipped slightly below zero from October 2025 to February 2026 with no recession declared. Before that, negative readings since 1950 had come only in or just after recessions and during the 1952 and 1956 steel strikes.',
    thresholds: '2015-19 average 1.6% · negative readings nearly always came with recessions; the dip of late 2025 is the exception so far',
    links: [
      { label: 'FRED · PAYEMS',                            url: 'https://fred.stlouisfed.org/series/PAYEMS' },
      { label: 'BLS · The Employment Situation (release)', url: 'https://www.bls.gov/news.release/empsit.toc.htm' },
    ],
  },
  AHE_YOY: {
    label: 'Average Hourly Earnings, YoY',
    unit: 'percent · monthly · BLS',
    what: 'Year-over-year change in average hourly earnings of private sector employees. Direct read on wage pressure.',
    why:  'Wages are the largest cost in services. A rough rule of thumb: wage growth of about 3-3.5% is consistent with 2% inflation if productivity grows about 1-1.5%. The Fed has no wage target. AHE is sensitive to the mix of who is employed; the Employment Cost Index is cleaner.',
    context: 'Peaked at 5.9% in March 2022 during the post-Covid wage spike, slowed to about 3.9% by mid-2024 and to about 3.0% in late 2026. The Employment Cost Index is the cleaner measure because average hourly earnings shift with the mix of who is employed.',
    thresholds: 'rule of thumb only: about 3 to 3.5% fits 2% inflation at normal productivity growth · peak 5.9% in March 2022',
    links: [
      { label: 'FRED · CES0500000003 (private AHE)',                                url: 'https://fred.stlouisfed.org/series/CES0500000003' },
      { label: 'BLS · Employment Cost Index (preferred Fed measure)',                url: 'https://www.bls.gov/eci/' },
      { label: 'Atlanta Fed · Wage Growth Tracker',                                  url: 'https://www.atlantafed.org/chcs/wage-growth-tracker' },
    ],
  },
  REAL_WAGES: {
    label: 'Real Wage Growth',
    unit: 'percentage points · monthly · derived',
    what: 'Average hourly earnings YoY minus headline CPI YoY (the deflator BLS uses for real earnings). The change in purchasing power of an hour of work.',
    why:  'When pay rises more slowly than prices, an hour of work buys less. That weighs on spending unless households save less or borrow more. It is one input to spending, not a timing signal.',
    context: 'Negative from April 2021 to April 2023 as inflation peaked, positive from May 2023, then negative again from April 2026 as headline CPI inflation rose back above wage growth.',
    thresholds: 'above +0.5pp pay is clearly outpacing prices · within 0.5pp roughly flat · below -0.5pp pay is falling behind',
    links: [
      { label: 'FRED · CES0500000003 (AHE)',     url: 'https://fred.stlouisfed.org/series/CES0500000003' },
      { label: 'FRED · CPIAUCSL (headline CPI)', url: 'https://fred.stlouisfed.org/series/CPIAUCSL' },
    ],
  },

  // =========================== CREDIT ===========================
  NFCI: {
    label: 'Chicago Fed National Financial Conditions Index',
    unit: 'index · weekly · Chicago Fed',
    what: 'Weighted average of 105 measures of risk, credit and leverage in money, debt and equity markets, scaled so that 0 is its average since 1971. Above 0 = tighter than average; below 0 = looser.',
    why:  'Captures funding stress not visible in spreads alone (commercial paper, repo, leverage). It is largely coincident: it tends to tighten as stress arrives rather than months ahead of it.',
    context: 'Its record high was above +5 in 1974. It peaked near +3 in late 2008 and at about +0.3 in April 2020. During the March 2023 bank failures it rose only to about -0.15, still looser than average. Readings of about -0.5 have been common in calm expansions.',
    thresholds: 'below 0 looser than the average since 1971 · above 0 tighter · above +1 was last seen in 2008-09 and before that in 1987',
    links: [
      { label: 'FRED · NFCI',                                     url: 'https://fred.stlouisfed.org/series/NFCI' },
      { label: 'Chicago Fed · NFCI methodology',                  url: 'https://www.chicagofed.org/publications/nfci/index' },
    ],
  },
  ANFCI: {
    label: 'Adjusted NFCI (cycle-controlled)',
    unit: 'index · weekly · Chicago Fed',
    what: 'NFCI residual after removing variation explained by current macro conditions. Isolates "tightness vs what the cycle would imply."',
    why:  'When ANFCI tightens while NFCI is flat, conditions are tightening for non-cyclical reasons — that\'s often the early-warning signal.',
    context: 'Tightened ahead of the broad NFCI in 2007. Treat it as a cross-check on NFCI rather than a stand-alone forecaster.',
    thresholds: 'Same scale as NFCI; diverge from NFCI = signal',
    links: [
      { label: 'FRED · ANFCI',                                    url: 'https://fred.stlouisfed.org/series/ANFCI' },
      { label: 'Chicago Fed · NFCI methodology',                  url: 'https://www.chicagofed.org/publications/nfci/index' },
    ],
  },
  HY_OAS: {
    label: 'High-Yield OAS (ICE BofA)',
    unit: 'basis points · daily · ICE BofA',
    what: 'Option-adjusted spread of US dollar high-yield corporate bonds vs Treasuries. Pure default-risk premium.',
    why:  'The market price of default risk for below-investment-grade companies. Widens with equity stress; the HY/IG ratio shows whether stress is concentrated or broad. Note: FRED now carries only about three years of ICE BofA OAS history, so long-run comparisons on this site use the Moody\'s Baa-10Y spread instead.',
    context: 'Peaked near 1,100bp in March 2020 and near 600bp in mid-2022. Readings below 300bp have historically signalled tight, complacent credit.',
    thresholds: '< 300bp tight · 300–500bp normal · 500–800bp elevated · > 800bp stress',
    links: [
      { label: 'FRED · BAMLH0A0HYM2',                              url: 'https://fred.stlouisfed.org/series/BAMLH0A0HYM2' },
      { label: 'ICE BofA US High Yield Index methodology',         url: 'https://indices.theice.com/' },
    ],
  },
  IG_OAS: {
    label: 'Investment-Grade OAS',
    unit: 'basis points · daily · ICE BofA',
    what: 'Option-adjusted spread of US dollar IG corporate bonds vs Treasuries.',
    why:  'The price of default risk for the strongest corporate borrowers. When high yield widens much faster than investment grade, stress is concentrated in weaker credits; when both widen together it is broad.',
    context: 'Crisis levels reach 350bp or more; the 2008 peak was above 600bp. Calm expansions typically sit around 80-120bp.',
    thresholds: '< 100bp loose · 100–150bp normal · 150–250bp elevated · > 250bp stress',
    links: [
      { label: 'FRED · BAMLC0A0CM',                                url: 'https://fred.stlouisfed.org/series/BAMLC0A0CM' },
    ],
  },
  HY_IG_RATIO: {
    label: 'HY / IG OAS Ratio',
    unit: 'multiple · daily · derived',
    what: 'High-yield OAS divided by IG OAS. Ratio captures the shape of the credit-risk curve.',
    why:  'When HY widens faster than IG (rising ratio), market is pricing distress at the bottom of the credit stack — early-cycle warning. Ratio below historical 4x mean = HY complacency relative to IG.',
    context: 'Typically 3-4x. A rising ratio means the bottom of the credit stack is being repriced faster than high-grade debt.',
    thresholds: '< 3.5x HY tight · 3.5–4.5x normal · > 5.0x stress concentrated in HY',
    links: [
      { label: 'St. Louis Fed Research · credit spread research', url: 'https://research.stlouisfed.org/' },
    ],
  },
  T10Y3M: {
    label: '10Y - 3M Treasury Curve',
    unit: 'basis points · daily · UST',
    what: 'Spread between the 10-year Treasury yield and the 3-month Treasury bill yield.',
    why:  'The input to the NY Fed\'s recession-probability model. Inversions preceded every US recession since 1968, with lags of roughly 6-18 months, but the 2022-2025 inversion was not followed by a recession (as of this review), so it is a warning, not a verdict.',
    context: 'Inverted from late October 2022 and stayed negative until mid-December 2024, the longest inversion on record, then re-inverted intermittently into 2025. No NBER recession followed through mid-2026.',
    thresholds: '> +150bp healthy · 0 to +150bp flat · 0 to -100bp inverted · < -100bp deeply inverted',
    links: [
      { label: 'FRED · T10Y3M',                                                  url: 'https://fred.stlouisfed.org/series/T10Y3M' },
      { label: 'NY Fed · Recession Probabilities Model',                          url: 'https://www.newyorkfed.org/research/capital_markets/ycfaq.html' },
      { label: 'Estrella & Mishkin 1996 · The Yield Curve as a Predictor',        url: 'https://www.newyorkfed.org/medialibrary/media/research/current_issues/ci2-7.pdf' },
    ],
  },
  T10Y2Y: {
    label: '10Y - 2Y Treasury Curve',
    unit: 'basis points · daily · UST',
    what: 'Spread between the 10-year Treasury yield and the 2-year Treasury yield. The financial-press favorite.',
    why:  'Less reliable than 10Y-3M (NY Fed prefers 10Y-3M for its model) but watched because it inverts earlier and is more sensitive to Fed policy expectations.',
    context: 'Inverted July 2022, deepened to -108bp in mid-2023, steepened back to +30bp by late 2024. The 2022-2024 inversion was the deepest since 1981.',
    thresholds: '> +100bp healthy · 0 to +100bp flat · negative inverted',
    links: [
      { label: 'FRED · T10Y2Y',                            url: 'https://fred.stlouisfed.org/series/T10Y2Y' },
    ],
  },
  DFII10: {
    label: '10-Year Real Yield (TIPS)',
    unit: 'percent · daily · UST',
    what: 'Yield on 10-year Treasury Inflation-Protected Securities. Compensation for lending real (inflation-adjusted) for 10 years.',
    why:  'A market measure of real borrowing costs and a gauge of how restrictive financial conditions are, compared with estimates of the neutral real rate (roughly 0.5-1.5%).',
    context: 'Negative through 2020-2021; reached 2.52% in October 2023, then the highest since late 2008, and went higher in 2026 (2.95% in October).',
    thresholds: '< 0% accommodative · 0–1% neutral · 1–2% restrictive · > 2% deeply restrictive',
    links: [
      { label: 'FRED · DFII10',                                                  url: 'https://fred.stlouisfed.org/series/DFII10' },
      { label: 'NY Fed · The Natural Rate of Interest (R-star)',                 url: 'https://www.newyorkfed.org/research/policy/rstar' },
    ],
  },

  // =========================== CYCLE ===========================
  RECPROB: {
    label: 'Recession probability, 12 months ahead (term-spread probit)',
    unit: 'percent · monthly · computed',
    what: 'Probability of a US recession within 12 months from a probit on the monthly-average 10Y-3M spread: P = Phi(-0.533 - 0.633 x spread). Same specification as the NY Fed\'s published model; computed on this site from FRED data.',
    why:  'A statistical translation of the yield-curve signal. Readings above about 30% preceded every recession since 1968, but the model read 50-70% through 2023 and no recession followed, so high readings are not deterministic.',
    context: 'Crossed 50% in January 2023 and stayed there, bar one month, until September 2024, peaking at 71% in May 2023; no recession followed. FRED\'s RECPROUSM156N is a different, coincident model (Chauvet-Piger) and is not used for this number.',
    thresholds: '< 10% low · 10–30% watch · 30–50% elevated · > 50% high (not a certainty: see 2023)',
    links: [
      { label: 'FRED · RECPROUSM156N',                                        url: 'https://fred.stlouisfed.org/series/RECPROUSM156N' },
      { label: 'NY Fed · Probability of Recession Model (FAQ)',               url: 'https://www.newyorkfed.org/research/capital_markets/ycfaq.html' },
    ],
  },

  // =========================== INFLATION ===========================
  CORE_CPI_YOY: {
    label: 'Core CPI, YoY',
    unit: 'percent · monthly · BLS',
    what: 'CPI excluding food and energy, year over year. The Fed\'s formal target is PCE inflation (it has preferred PCE since 2000), but core CPI is published first and most watched by markets.',
    why:  'Strips volatile food and energy. Core CPI ran above core PCE in about 85% of months from 1996 to 2025, by about 0.4 points on average, largely because shelter carries a much bigger weight in CPI. No October 2025 prices were collected during the federal shutdown, so year-over-year CPI figures that span that month may read low.',
    context: 'Peaked at 6.6% in September 2022, the highest since 1982, then decelerated through 2023-2024 as goods prices and later shelter cooled.',
    thresholds: 'the Fed goal is 2% on PCE, which is roughly 2.3 to 2.5% on core CPI · peak 6.6% in September 2022',
    links: [
      { label: 'FRED · CPILFESL',                          url: 'https://fred.stlouisfed.org/series/CPILFESL' },
      { label: 'BLS · CPI release',                        url: 'https://www.bls.gov/cpi/' },
    ],
  },
  STICKY_CPI: {
    label: 'Atlanta Fed Sticky-Price CPI',
    unit: 'percent · monthly · Atlanta Fed',
    what: 'Atlanta Fed split of the CPI by how often prices change. "Sticky" items (rent, medical care, education, insurance) change price less often than about every 4.3 months; this is the sticky measure excluding food and energy.',
    why:  'Sticky-price inflation moves slowly and embeds expectations, so it is a useful gauge of how persistent inflation is. It is not a Fed target.',
    context: 'Peaked at about 6.5% in late 2022 and decelerated slowly, which is part of why policy stayed restrictive after headline inflation fell.',
    thresholds: '< 2.5% target · 2.5–3.5% sticky · > 3.5% Fed-uncomfortable · > 4.5% persistent',
    links: [
      { label: 'FRED · CORESTICKM159SFRBATL',                                  url: 'https://fred.stlouisfed.org/series/CORESTICKM159SFRBATL' },
      { label: 'Atlanta Fed · Sticky-Price CPI methodology',                   url: 'https://www.atlantafed.org/research/inflationproject/stickyprice' },
    ],
  },
  T5YIE: {
    label: '5-Year Breakeven Inflation',
    unit: 'percent · daily · UST',
    what: 'Difference between 5-year nominal Treasury yield and 5-year TIPS yield. Market-implied average inflation expectation over the next 5 years.',
    why:  'Real-time market pricing of inflation compensation. TIPS pay out on CPI, which usually runs 0.3 to 0.4 points above PCE, and the figure also contains risk and liquidity premiums. It is not a pure forecast of the inflation the Fed targets.',
    context: 'Peaked at 3.59% in March 2022, averaged about 2.4% from 2025 on, and was near 2.1% in early December 2026.',
    thresholds: '2% on PCE is roughly 2.3 to 2.5% on this measure · well above that = markets expect inflation to stay high',
    links: [
      { label: 'FRED · T5YIE',                             url: 'https://fred.stlouisfed.org/series/T5YIE' },
    ],
  },
  T5YIFR: {
    label: '5Y5Y Forward Inflation',
    unit: 'percent · daily · UST',
    what: 'Market-implied average inflation rate for years 5 through 10. Strips out near-term inflation dynamics.',
    why:  'A market gauge of long-run inflation expectations. Sustained readings well above 2.5% would suggest expectations are drifting away from the Fed\'s target.',
    context: 'Stayed mostly between about 2.0% and 2.7% through the 2021-2022 inflation surge, peaking near 2.7% in April 2022: long-run expectations moved far less than realized inflation.',
    thresholds: '< 2.0% deflation risk · 2.0–2.4% anchored · 2.4–2.7% drifting · > 2.7% unanchored',
    links: [
      { label: 'FRED · T5YIFR',                            url: 'https://fred.stlouisfed.org/series/T5YIFR' },
    ],
  },
  MICH: {
    label: 'UMich 1Y Inflation Expectations',
    unit: 'percent · monthly · U. Michigan',
    what: 'Median 1-year-ahead inflation expectation from the University of Michigan Survey of Consumers.',
    why:  'Consumer expectations matter because they affect wage demands and spending. Tend to be volatile and reflect grocery/gas prices more than policy credibility.',
    context: 'Hit 5.4% in March-April 2022 with the gasoline spike, fell below 3% by 2024, then jumped to 6.6% in May 2025. It has stayed well above market-implied measures since.',
    thresholds: '< 3% anchored · 3–4% elevated · > 4% drifting',
    links: [
      { label: 'FRED · MICH',                                                 url: 'https://fred.stlouisfed.org/series/MICH' },
      { label: 'U. Michigan · Survey of Consumers',                            url: 'http://www.sca.isr.umich.edu/' },
    ],
  },
  SHELTER_CPI: {
    label: 'CPI Shelter, YoY',
    unit: 'percent · monthly · BLS',
    what: 'CPI shelter (rent, owners\' equivalent rent and lodging), year over year. About 35% of headline CPI and 44% of core CPI.',
    why:  'Shelter is the largest, most-lagged Core CPI component. BLS methodology lags actual rent by 6-12 months — when shelter is rolling over in the data, it\'s likely to keep rolling.',
    context: 'Peaked at about 8.2% in early 2023, the highest since 1982, and has decelerated since, with a long lag to market rents.',
    thresholds: '< 3% benign · 3–4% normal · > 5% structural pressure',
    links: [
      { label: 'FRED · CUSR0000SAH1',                                           url: 'https://fred.stlouisfed.org/series/CUSR0000SAH1' },
      { label: 'Cleveland Fed · New Tenant Rent Index (leading indicator)',     url: 'https://www.clevelandfed.org/indicators-and-data/new-tenant-repeat-rent-index' },
    ],
  },

  // =========================== HOUSING ===========================
  HOSSUPUSM673N: {
    label: 'Months Supply of Existing Homes',
    unit: 'months · monthly · NAR',
    what: 'Months it would take to sell current existing-home inventory at the current sales pace. NAR (resale) market, about 85% of US home sales. FRED carries only the latest 13 months of this series.',
    why:  'Cleanest single measure of resale-market balance. Existing-home turnover is what most households actually transact in; new-home supply (MSACSR) is the smaller builder-side complement. Below 4 months = sellers\' market, above 6 = balanced-to-soft, above 7 = buyers\' market.',
    context: 'Compressed to ~2 months during the 2021 demand surge (extreme sellers\' market). Drifted to 4–5 months by 2024 as rate-locked owners stayed put and inventory crept back.',
    thresholds: '< 4 months sellers\' · 4–6 months balanced · 6–7 months soft · > 7 months buyers\' · > 9 months distressed',
    links: [
      { label: 'FRED · HOSSUPUSM673N',                                url: 'https://fred.stlouisfed.org/series/HOSSUPUSM673N' },
      { label: 'NAR · Existing Home Sales release',                   url: 'https://www.nar.realtor/research-and-statistics/housing-statistics/existing-home-sales' },
    ],
  },
  MORTGAGE30US: {
    label: '30Y Fixed Mortgage Rate',
    unit: 'percent · weekly · Freddie Mac',
    what: '30-year fixed-rate mortgage average as published by Freddie Mac\'s Primary Mortgage Market Survey.',
    why:  'The single most consequential interest rate for the US consumer. Shapes housing demand, refi activity, and home-improvement timing.',
    context: 'Hit 7.79% in October 2023, the highest since 2000, versus under 3% in 2021. Most outstanding mortgages carry far lower rates, which locks owners in place.',
    thresholds: '< 4% expansionary · 4–5.5% normal · 5.5–7% restrictive · > 7% affordability stress',
    links: [
      { label: 'FRED · MORTGAGE30US',                                  url: 'https://fred.stlouisfed.org/series/MORTGAGE30US' },
      { label: 'Freddie Mac · Primary Mortgage Market Survey',         url: 'https://www.freddiemac.com/pmms' },
    ],
  },
  HOUST1F: {
    label: 'Single-Family Housing Starts',
    unit: 'thousands SAAR · monthly · Census',
    what: 'Annualized single-family housing starts (excluding multi-family/apartment construction).',
    why:  'Direct read on builder confidence. Single-family is more rate-sensitive than multi-family and tracks consumer mortgage demand.',
    context: 'Peaked at about 1.27M annualized in December 2020 and fell below 800K in late 2022 as mortgage rates jumped, then recovered toward 900K-1M.',
    thresholds: '< 700K weak · 700-1000K normal · > 1100K hot',
    links: [
      { label: 'FRED · HOUST1F',                                      url: 'https://fred.stlouisfed.org/series/HOUST1F' },
      { label: 'NAHB · Housing Market Index',                          url: 'https://www.nahb.org/news-and-economics/housing-economics/indices/housing-market-index' },
    ],
  },
  PERMIT: {
    label: 'Building Permits',
    unit: 'thousands SAAR · monthly · Census',
    what: 'Building permits issued for new privately-owned housing units.',
    why:  'Leads housing starts by 1-2 months and is one of the ten components of the Conference Board LEI. Builders pull permits when they intend to build — direct read on forward construction activity.',
    context: '2024 range ~1.4-1.5M units annualized — well below the 2021 peak of 1.9M but above the 2008-2011 trough of 500K.',
    thresholds: '< 1.0M weak · 1.0–1.6M normal · > 1.8M hot',
    links: [
      { label: 'FRED · PERMIT',                                       url: 'https://fred.stlouisfed.org/series/PERMIT' },
      { label: 'Conference Board · LEI components',                    url: 'https://www.conference-board.org/topics/us-leading-indicators' },
    ],
  },
  CSUSHPISA: {
    label: 'Case-Shiller National Home Price Index',
    unit: 'percent YoY · monthly · S&P Cotality',
    what: 'Repeat-sales national home price index, seasonally adjusted. Tracks price changes for the same homes over time.',
    why:  'Cleanest measure of home-price appreciation — repeat-sales methodology controls for compositional shifts. Lags by 2 months.',
    context: 'Peaked near 21% YoY in spring 2022, briefly turned negative in 2023, then resumed modest gains.',
    thresholds: '< 0% deflating · 0–4% normal · 4–8% strong · > 10% bubble territory',
    links: [
      { label: 'FRED · CSUSHPISA',                            url: 'https://fred.stlouisfed.org/series/CSUSHPISA' },
      { label: 'S&P · Case-Shiller methodology',              url: 'https://www.spglobal.com/spdji/en/indices/indicators/sp-corelogic-case-shiller-us-national-home-price-nsa-index/' },
    ],
  },
  DRSFRMACBS: {
    label: 'Single-Family Mortgage Delinquency Rate',
    unit: 'percent · quarterly · FRB',
    what: 'Percentage of single-family residential mortgages 30+ days past due, all commercial banks.',
    why:  'A lagging signal: borrowers fall behind after jobs and prices have already turned. From 1991 to 2006 it stayed between 1.4% and 3.3%. Every reading above 4% belongs to the housing bust and its long clean-up (2008 to 2016).',
    context: 'Hit 11.5% in early 2010, then fell steadily to a low of 1.7% in late 2023. It was 1.81% in Q3 2026, still very low by historical standards.',
    thresholds: '1991-2006 range 1.4 to 3.3% · above 4% has been seen only in 2008-2016',
    links: [
      { label: 'FRED · DRSFRMACBS',                                  url: 'https://fred.stlouisfed.org/series/DRSFRMACBS' },
      { label: 'FRB Senior Loan Officer Opinion Survey (SLOOS)',      url: 'https://www.federalreserve.gov/data/sloos.htm' },
    ],
  },
  HOUST5F: {
    label: 'Multi-Family Housing Starts (5+ units)',
    unit: 'thousands SAAR · monthly · Census',
    what: 'Annualized housing starts of buildings with 5 or more units (apartments and condos).',
    why:  'MF cycle is driven by rents and cap rates rather than mortgage rates. Tracks distinctly from single-family — frequently moves opposite direction.',
    context: 'Reached about 630K in late 2022 after the post-Covid rent surge, then averaged about 340K in 2024 as rents flattened and financing costs rose. Monthly readings swing widely (260K to 600K since 2023).',
    thresholds: '< 350K weak · 350-500K normal · > 550K hot',
    links: [
      { label: 'FRED · HOUST5F',                                  url: 'https://fred.stlouisfed.org/series/HOUST5F' },
    ],
  },
  COMPUTSA: {
    label: 'Housing Completions',
    unit: 'thousands SAAR · monthly · Census',
    what: 'Annualized housing completions — units brought to market, ready for sale or occupancy.',
    why:  'Lags starts by about 7 to 9 months for houses and by well over a year for apartment buildings. When completions rise while starts fall, supply keeps arriving even as new building slows.',
    context: 'Reached 1.73M annualized in August 2024, the fastest pace since early 2007, as the 2021-2022 wave of multifamily starts was delivered.',
    thresholds: 'follows starts with a lag: under a year for houses, longer for apartments',
    links: [
      { label: 'FRED · COMPUTSA',                                 url: 'https://fred.stlouisfed.org/series/COMPUTSA' },
    ],
  },
  HSN1F: {
    label: 'New Single-Family Home Sales',
    unit: 'thousands SAAR · monthly · Census',
    what: 'Sales of newly constructed single-family homes, counted when the contract is signed or a deposit taken (Census).',
    why:  'A direct read on builder demand. New homes are about 15% of home sales, but they are counted when the contract is signed, so they react to mortgage rates sooner than existing sales, which are counted at closing. Monthly figures have a wide margin of error and are often revised.',
    context: 'Peaked near 1.03M in October 2020, fell to 535K in July 2022, and has ranged from about 580K to 760K since 2023 as builders cut prices and bought down rates.',
    thresholds: '< 550K weak · 550-750K normal · > 850K strong',
    links: [
      { label: 'FRED · HSN1F',                                    url: 'https://fred.stlouisfed.org/series/HSN1F' },
      { label: 'Census · New Residential Sales release',          url: 'https://www.census.gov/construction/nrs/' },
    ],
  },
  EXHOSLUSM495S: {
    label: 'Existing Home Sales',
    unit: 'millions SAAR · monthly · NAR',
    what: 'Sales of previously occupied single-family homes, condos and co-ops (NAR), counted at closing. About 85% of US home sales; new homes are the rest.',
    why:  'The dominant volume metric. "Rate-lock" effect — owners with sub-3% mortgages won\'t sell — has compressed inventory and held volumes near 30-year lows.',
    context: 'Has run near 4M annualized since 2023, far below the 6M+ of 2021, as owners with low-rate mortgages stayed put. FRED carries only the latest 13 months of this series.',
    thresholds: '< 4.5M stress · 4.5-5.5M normal · > 5.5M hot',
    links: [
      { label: 'FRED · EXHOSLUSM495S',                              url: 'https://fred.stlouisfed.org/series/EXHOSLUSM495S' },
      { label: 'NAR · Existing Home Sales release',                 url: 'https://www.nar.realtor/research-and-statistics/housing-statistics/existing-home-sales' },
    ],
  },
  MSPUS: {
    label: 'Median Sales Price of Houses Sold',
    unit: 'USD · quarterly · Census',
    what: 'Median sales price of houses sold in the US (new home sales).',
    why:  'Compositional measure — affected by mix of homes sold (more luxury vs starter). Use alongside Case-Shiller (repeat-sales) for cleaner reading.',
    context: 'Median price of NEW houses sold (Census). Peaked at $443K in Q4 2022 and has drifted lower since as builders shifted to smaller, cheaper homes: $393K in Q3 2026.',
    thresholds: 'directional only (composition matters)',
    links: [
      { label: 'FRED · MSPUS',                                      url: 'https://fred.stlouisfed.org/series/MSPUS' },
    ],
  },
  MORTGAGE15US: {
    label: '15-Year Fixed Mortgage Rate',
    unit: 'percent · weekly · Freddie Mac',
    what: '15-year fixed-rate mortgage average. Refi target rate — typically ~75bp below the 30Y.',
    why:  'When the 15Y drops materially below the prevailing 30Y at origination, refi waves activate. The 15Y-30Y spread proxies the steepness of the mortgage curve.',
    context: 'Ranged 5.2-6.5% through 2024. Refi activity essentially dormant since 2022 because few existing mortgages are above 6%.',
    thresholds: '< 5% low · 5-6.5% middle · > 6.5% high',
    links: [
      { label: 'FRED · MORTGAGE15US',                                url: 'https://fred.stlouisfed.org/series/MORTGAGE15US' },
    ],
  },
  USCONS: {
    label: 'Construction Employment',
    unit: 'thousands · monthly · BLS',
    what: 'Total employees in the construction sector (residential + non-residential + heavy/civil).',
    why:  'Late-stage labor signal — construction layoffs follow housing starts by ~6 months. When YoY growth turns negative, recession is typically already underway.',
    context: 'Held up through the rate-hike cycle even as single-family starts fell, helped by multifamily and non-residential work.',
    thresholds: 'YoY > 2% expansion · 0-2% slowing · negative recessionary',
    links: [
      { label: 'FRED · USCONS',                               url: 'https://fred.stlouisfed.org/series/USCONS' },
    ],
  },
  WPU081: {
    label: 'PPI: Lumber & Wood Products',
    unit: 'index · monthly · BLS',
    what: 'Producer Price Index for the lumber and wood products subsector.',
    why:  'Direct read on lumber input costs to homebuilding. Lumber-price spikes compress builder margins; collapses widen them. Watched closely by Home Depot, Lowe\'s, and pure-play lumber distributors.',
    context: 'Spiked in 2021 (post-Covid renovation boom + supply constraints), collapsed through 2022, range-bound 2023-2024. Less volatility than the daily lumber futures contract.',
    thresholds: 'directional indicator',
    links: [
      { label: 'FRED · WPU081',                                       url: 'https://fred.stlouisfed.org/series/WPU081' },
      { label: 'CME · Lumber futures',                                 url: 'https://www.cmegroup.com/markets/agriculture/lumber-and-pulp/random-length-lumber.html' },
    ],
  },

  // =========================== CONSUMER / REAL-ECONOMY ===========================
  PSAVERT: {
    label: 'Personal Saving Rate',
    unit: 'percent · monthly · BEA',
    what: 'Personal saving as a percentage of disposable personal income. The buffer between income and spending.',
    why:  'A low saving rate means households have less room to keep spending if income slows. The rate is revised heavily, so treat small moves with caution.',
    context: 'Spiked above 30% in April 2020 on stimulus, fell back through 2022 and has run low by historical standards since.',
    thresholds: '> 5% comfortable · 3.5-5% thin cushion · < 3.5% very thin · 2015-19 average 6.1% · record low 1.4% in 2005',
    links: [
      { label: 'FRED · PSAVERT',                                     url: 'https://fred.stlouisfed.org/series/PSAVERT' },
      { label: 'BEA · Personal Income & Outlays release',             url: 'https://www.bea.gov/data/income-saving/personal-income' },
    ],
  },
  TDSP: {
    label: 'Household Debt Service Ratio',
    unit: 'percent · quarterly · FRB',
    what: 'Household required debt-service payments (mortgage + consumer debt) as a percentage of disposable personal income.',
    why:  'Cleanest measure of household leverage burden. Low and declining is constructive; rising is consumer-stress in slow motion.',
    context: 'Peaked at 15.8% in Q4 2007 before the financial crisis; low of 9.1% in Q1 2021. About 11.1% since 2024 as new mortgages and card balances carry higher rates. (FRED now publishes this series from 2005 on a revised basis.)',
    thresholds: '< 11.5% low for this series · 11.5-13.5% middle · > 13.5% high · range 9.1% (2021) to 15.8% (2007)',
    links: [
      { label: 'FRED · TDSP',                                        url: 'https://fred.stlouisfed.org/series/TDSP' },
      { label: 'FRB · Financial Obligations Ratio',                   url: 'https://www.federalreserve.gov/releases/housedebt/' },
    ],
  },
  DSPI: {
    label: 'Disposable Personal Income',
    unit: 'percent YoY · monthly · BEA',
    what: 'Personal income minus personal current taxes — the income available for spending or saving.',
    why:  'The denominator behind every consumer-spending decision. YoY growth must outpace inflation for real spending power to rise.',
    context: 'Real disposable income fell about 6% in 2022 as pandemic stimulus rolled off and prices rose, then turned positive in 2023 as inflation eased.',
    thresholds: 'real growth > 0 needed for real spending power',
    links: [
      { label: 'FRED · DSPI',                                        url: 'https://fred.stlouisfed.org/series/DSPI' },
    ],
  },
  PCE: {
    label: 'Personal Consumption Expenditures',
    unit: 'percent YoY, in dollars and adjusted for inflation · monthly · BEA',
    what: 'Total household spending on goods and services, about two thirds of US GDP. The published figure is in current dollars, so part of its growth is higher prices; dividing by the PCE price index gives real spending.',
    why:  'The largest component of GDP. Year-over-year declines in inflation-adjusted spending have been rare outside recessions and the months just after them. A slowdown alone does not mean a recession is coming.',
    context: 'Inflation-adjusted spending growth dipped to about 1.7% in early 2023 and otherwise ran at 2 to 3% through 2023-2024. In October 2026 spending was up 6.4% from a year earlier in dollars but 2.5% after inflation.',
    thresholds: 'adjusted for inflation: 2 to 3% is typical of expansions · below 0 has come with recessions',
    links: [
      { label: 'FRED · PCE',                                         url: 'https://fred.stlouisfed.org/series/PCE' },
    ],
  },
  DRCCLACBS: {
    label: 'Credit Card Delinquency Rate',
    unit: 'percent · quarterly · FRB',
    what: 'Percentage of credit card loans 30+ days past due, all commercial banks.',
    why:  'Credit cards are often the first debt households fall behind on when budgets tighten, so this tends to rise early in a consumer downturn. It also rises when lenders have loosened standards, without a downturn.',
    context: 'Bottomed near 1.5% in 2021 as stimulus paid down balances and rose through 2023-2024 to the highest since the early 2010s.',
    thresholds: '< 2.5% low · 2.5-4% middle · > 4% high · range 1.5% (2021) to 6.8% (2009)',
    links: [
      { label: 'FRED · DRCCLACBS',                                   url: 'https://fred.stlouisfed.org/series/DRCCLACBS' },
      { label: 'NY Fed · Quarterly Household Debt Report',            url: 'https://www.newyorkfed.org/microeconomics/hhdc' },
    ],
  },
  UMCSENT: {
    label: 'UMich Consumer Sentiment',
    unit: 'index · monthly · U. Michigan',
    what: 'Composite of consumer assessments of current conditions and future expectations from the U. Michigan Survey of Consumers.',
    why:  'Volatile, and since 2016 strongly split by political affiliation. Changes still correlate with discretionary spending, but levels have diverged from hard data.',
    context: 'Hit 50.0 in June 2022, then a record low, without a recession; fell further to 44.8 in May 2026. Sentiment has tracked the price level and politics more than spending since 2021.',
    thresholds: '> 80 near the average since 1978 (84) or better · 65-80 below average · < 65 very low (about one reading in eight since 1978)',
    links: [
      { label: 'FRED · UMCSENT',                                     url: 'https://fred.stlouisfed.org/series/UMCSENT' },
      { label: 'U. Michigan · Survey of Consumers',                  url: 'http://www.sca.isr.umich.edu/' },
    ],
  },

  // =========================== COMPOSITE-LEVEL (home page tiles) ===========================
  // The 6 composite scores on /macro/regime/. Each surfaces what the composite
  // is, what regime it drives, and links to its deep-dive page.
  CYCLE_COMPOSITE: {
    label: 'Cycle Risk Composite',
    unit: 'score 0-100 · monthly · Siberforge',
    what: 'Five signals, each scored as its percentile within its own last 20 years and weighted: term-spread probit (25%), Sahm rule real-time (25%), Baa-10Y spread (20%), NFCI (15%), jobless claims YoY (15%). Higher = more recession risk.',
    why:  'Single-number answer to "how late are we in the cycle?" — the question every multi-asset positioning decision hinges on. Phase boundaries map to defined positioning tilts (early-cycle pro-risk → contraction defensive).',
    context: 'Back-cast on today\'s data it read above 65 before the 2001 and 2008 recessions and near 85 in April 2020, but also near 70 in mid-2023 with no recession. Treat 65+ as a warning, not a forecast.',
    thresholds: 'Low / Below average / Average / Elevated / High = fifths of each score\'s own history, not fixed cuts of 0-100',
    links: [
      { label: 'Cycle deep-dive',                          url: '/macro/cycle/' },
      { label: 'NY Fed · Recession Probabilities',          url: 'https://www.newyorkfed.org/research/capital_markets/ycfaq.html' },
      { label: 'NBER Recession Dating',                     url: 'https://www.nber.org/research/business-cycle-dating' },
    ],
  },
  INFLATION_COMPOSITE: {
    label: 'Inflation Persistence Composite',
    unit: 'score 0-100 · monthly · Siberforge',
    what: 'Five signals scored as percentiles of their own last 20 years and weighted: sticky-price core CPI (30%), 5y5y breakeven (20%), core CPI 6m annualized (20%), wage growth (15%), shelter CPI (15%). Higher = more persistent inflation.',
    why:  'Distinguishes "transitory" inflation (flexible-price, energy-driven) from "sticky" structural inflation that requires sustained restrictive policy. Maps directly to Fed reaction-function expectations.',
    context: 'Because each input is scored against the last 20 years, the 2021-2023 surge sits in the top of every input\'s range; readings in the 60s mean inflation is still above most of the post-2006 experience.',
    thresholds: 'Low / Below average / Average / Elevated / High = fifths of each score\'s own history, not fixed cuts of 0-100',
    links: [
      { label: 'Inflation deep-dive',                      url: '/macro/inflation/' },
      { label: 'Atlanta Fed · Sticky-Price CPI',            url: 'https://www.atlantafed.org/research/inflationproject/stickyprice' },
      { label: 'Cleveland Fed · New Tenant Rent Index',     url: 'https://www.clevelandfed.org/indicators-and-data/new-tenant-repeat-rent-index' },
    ],
  },
  HOUSING_COMPOSITE: {
    label: 'Housing Cycle Composite',
    unit: 'score 0-100 · monthly · Siberforge',
    what: 'Seven signals scored as percentiles of their own last 20 years: new-home months supply, permits YoY, 30Y mortgage rate, single-family starts YoY, Case-Shiller YoY, mortgage delinquency, construction employment YoY.',
    why:  'Housing is the largest household balance-sheet exposure and one of the most rate-sensitive sectors. Cycle position drives builder profitability, building-materials demand, and household consumption.',
    context: 'High mortgage rates relative to the last 20 years keep this score elevated even when prices and delinquencies are benign: affordability, not credit, has been the constraint since 2022.',
    thresholds: 'Low / Below average / Average / Elevated / High = fifths of each score\'s own history, not fixed cuts of 0-100',
    links: [
      { label: 'Housing deep-dive',                                  url: '/macro/housing/' },
      { label: 'NAHB · Housing Market Index',                         url: 'https://www.nahb.org/news-and-economics/housing-economics/indices/housing-market-index' },
      { label: 'NY Fed · Quarterly Household Debt Report',            url: 'https://www.newyorkfed.org/microeconomics/hhdc' },
    ],
  },
  CONSUMER_COMPOSITE: {
    label: 'Consumer Stress Composite',
    unit: 'score 0-100 · monthly · Siberforge',
    what: 'Six signals scored as percentiles of their own last 20 years: real wage growth, saving rate, credit-card delinquency, jobless claims, UMich sentiment, debt-service ratio.',
    why:  'The household ability and willingness to keep spending. When this composite turns up, discretionary categories (durables, restaurants, big-box retail) show stress within 2 quarters.',
    context: 'Sentiment and a low saving rate have pushed this up since 2022 while claims and debt service stayed benign, so the score has read mixed rather than stressed.',
    thresholds: 'Low / Below average / Average / Elevated / High = fifths of each score\'s own history, not fixed cuts of 0-100',
    links: [
      { label: 'Consumer deep-dive',                                  url: '/macro/consumer/' },
      { label: 'NY Fed · Quarterly Household Debt Report',            url: 'https://www.newyorkfed.org/microeconomics/hhdc' },
      { label: 'BEA · Personal Income & Outlays',                      url: 'https://www.bea.gov/data/income-saving/personal-income' },
    ],
  },
  CREDIT_COMPOSITE: {
    label: 'Credit & Liquidity Composite',
    unit: 'score 0-100 · monthly · Siberforge',
    what: 'Six signals scored as percentiles of their own last 20 years: NFCI, adjusted NFCI, Baa-10Y spread, Aaa-10Y spread, 10Y-3M curve (inverted = tighter), 10Y real yield.',
    why:  'Credit is the bridge from policy to the real economy. Tight real yields with tight spreads is an unusual mix: policy restrictive, markets relaxed.',
    context: 'Spreads near 20-year lows pull this score down even when real yields are near 20-year highs.',
    thresholds: 'Low / Below average / Average / Elevated / High = fifths of each score\'s own history, not fixed cuts of 0-100',
    links: [
      { label: 'Credit & Liquidity deep-dive',                       url: '/macro/credit/' },
      { label: 'Chicago Fed · NFCI methodology',                      url: 'https://www.chicagofed.org/publications/nfci/index' },
      { label: 'NY Fed · Recession Probabilities',                    url: 'https://www.newyorkfed.org/research/capital_markets/ycfaq.html' },
    ],
  },
  LABOR_COMPOSITE: {
    label: 'Labor Market Composite',
    unit: 'score 0-100 · monthly · Siberforge',
    what: 'Five signals scored as percentiles of their own last 20 years: unemployment rate, Sahm rule (real-time), initial claims, payrolls 6m annualized, wage growth. Higher = weaker labor market.',
    why:  'Labor income drives consumption. The Sahm rule inside it has marked every recession since 1970, with one false positive in 2024.',
    context: 'Rose through 2024 as unemployment drifted up and hiring slowed, without reaching recession levels.',
    thresholds: 'Low / Below average / Average / Elevated / High = fifths of each score\'s own history, not fixed cuts of 0-100',
    links: [
      { label: 'Labor Market deep-dive',                              url: '/macro/labor/' },
      { label: 'Sahm 2019 · methodology',                             url: 'https://www.hamiltonproject.org/papers/direct_stimulus_payments_to_individuals' },
      { label: 'BLS · Employment Situation release',                  url: 'https://www.bls.gov/news.release/empsit.toc.htm' },
    ],
  },
};

// Helper used by tooltip — get an entry, fall back to null gracefully.
export function getMetricContext(id) {
  return METRIC_CONTEXT[id] || null;
}
