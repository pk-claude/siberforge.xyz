# Siberforge

Independent US macro, markets and supply-chain dashboards at https://www.siberforge.xyz.
Static HTML/JS (no build step) on Vercel, a few serverless proxies in `api/`, and
scheduled GitHub Actions that snapshot data into the repo.

## Site map

| Section | URL | What it answers |
|---|---|---|
| Overview | `/` | The dashboard: headline, market prices, 30 key indicators, nine charts, releases, where the cycle stands |
| Macro | `/macro/` | Cycle summary, This week, All indicators; Growth, Labor, Inflation, Consumer, Housing; Fed & rates, Liquidity & fiscal, Credit; Recession risk, Signal record, Regime |
| Markets | `/markets/` | US equities & sectors, Bonds, Global, FX & commodities, Valuation (P/E) |
| Regional | `/regional/` | Geography, regional inflation, affordability, new vs existing homes, channel mix, climate, demographics, migration |
| Supply Chain | `/supply/` | Overview, all indicators, trucking and rail, warehousing, last mile, trade and ports, industrial property, downloads |
| Research | `/research/` | Dated notes: 37 single-name deep dives (`/research/<ticker>/`), Plug Power (`/research/plug/`), AI beneficiaries (`/research/ai/`) |
| Newsletter | `/weekly/` | Siberforge Weekly: sign-up, archive, web edition of every issue. How it runs: `docs/weekly/` |
| Briefings | `/briefings/` | Talk companions, slide by slide |
| Tools & Data | `/tools/` | Pair explorer, compare, correlations, regime backtest, ticker lookup, data catalog, A-Z |

`lib/nav-config.js` is the single source of truth for navigation, search, the A-Z index and `sitemap.xml`. Old `/core/...` URLs 301 to the new ones
(`vercel.json`).

## Layout

```
index.html, home.js       front page (the dashboard)
lib/                      shared: layout (chrome), nav-config, tokens, desk.js + desk.css (page kit),
                          metrics.js (what each indicator is), calendar.js (release dates),
                          sf-kit.js (data), fred-snapshot.js (data shim), composite-scores.js
docs/chart-style.md       page and chart rules
macro/ markets/ regional/ supply/ research/ tools/    one folder per section
data/fred/                FRED snapshot (generated; do not hand-edit)
api/                      Vercel functions: fred, stocks, releases, bls, eia, edgar, weekly (+ _guard)
scripts/                  refresh/snapshot pipelines, audits, tests
```

## Data backbone

- **FRED**: `scripts/snapshot-fred.mjs` pulls every series in the `api/fred.js` CATALOG
  plus `scripts/fred-universe.json` (state, metro and regional-CPI families) into
  `data/fred/<ID>.json` (daily series split into `.hist.json` + current year) and
  `data/fred/manifest.json`. Runs twice each weekday and Sunday (`snapshot-fred.yml`).
  `lib/fred-snapshot.js` is the first script on every page: it serves `/api/fred?...`
  requests from the snapshot and only calls the live proxy for series the snapshot lacks.
  Reason: FRED's CDN blocks Vercel's shared IPs at times (seen 2026-09-26).
- **Market prices**: `/api/stocks?mode=board` (front-page prices, 5 min edge cache) and
  `mode=history` (Yahoo daily closes, 30 min edge cache).
- **Release dates**: FRED's calendar (`/api/releases`) plus `macro/this-week/schedule.js`, typed from the
  agencies' published schedules through 2027 (the supply-chain ones through March 2027). Add the next dates when
  they publish them, usually in the autumn.
- **Supply chain, P/E, single names**: their own workflows commit data under
  `supply/data`, `markets/valuation/data`, `research/data`.
- All data workflows share the concurrency group `data-commits` and `git pull --rebase`
  before pushing. Failures open a GitHub issue.

## Analytics conventions

- Composite scores (`lib/composite-scores.js`): each signal = percentile of its own trailing
  20 years, sign-aligned so 100 = most risk; weighted mean; point-in-time (an observation
  counts only after its typical release lag). One implementation used by every page.
- Regime: robust z (median/MAD, 120 months) of 6m-annualized growth and core inflation;
  regimes are paired with returns one month later (publication lag).
- Sector tilts are shown only when the 6m excess return vs SPY clears |t| >= 2 (Newey-West).
- Recession page reports each signal's hit rate and false alarms, computed on load.

- Missing months: BLS published no October 2025 CPI or household-survey data. `lib/fred-snapshot.js`
  fills a lone missing month by interpolation and flags it (`interpolated: true`), so positional
  math ("12 observations ago") stays a true year. `scripts/test/gap-fill-and-regime.mjs` guards it.
- Regime months are classified only when every growth input has reported; real wages use headline
  CPI; the Sahm rule, policy stance and composite synthesis each have one shared implementation
  (`lib/composite-scores.js`, `lib/sf-kit.js`).

## Front door, history and share card

- `macro/state-core.js` is the Cycle summary computation with no DOM. The page
  (`macro/state.js`), `scripts/build-state.mjs` and the share card all call it, so they cannot disagree.
- `scripts/build-state.mjs` runs in the `snapshot-fred` workflow after each snapshot and writes
  `data/macro/state.json` (today), `data/macro/state-history.json` (the same dials at every
  month-end since 1990, as they would have read then) and `share/macro.png`.
- `share/macro.png` is the Open Graph image for the landing page and every Macro page: regime,
  four key numbers and the regime map (`lib/quadrant.js`, the same SVG the page shows). It is
  rendered with `@resvg/resvg-js` and the Inter files in `scripts/assets/fonts` (SIL OFL), names
  the month rather than the day, and is rewritten only when something on it changes.
- "When did it last look like this?" (`macro/analog.js`) ranks past months by the gap between
  their dials and today's. Matches must be at least two years old and have 60% of each score's
  inputs; the text says resemblance, never forecast.
- Macro, Markets and front-page modules are built from `lib/desk.js`: headline (`lede`), number strip
  (`kpis`), charts on one time range (`charts`), tables (`table`, `quotes`) and the score block (`score`).

## Local preview

```
node scripts/dev-server.mjs 8790     # static files + /api/* forwarded to the live site
```

Head metadata (title, description, canonical, Open Graph) for the main pages is written by
`node scripts/set-head-meta.mjs`; add a row there when a page is added.

## Local check before pushing

```
npm ci
npm run check        # nav audit, link check, test suite
```

## Secrets

Vercel env and GitHub Actions secrets: `FRED_API_KEY`, `FINNHUB_API_KEY`, `EIA_API_KEY`,
`BLS_API_KEY`, `CENSUS_API_KEY`. Never print request URLs with keys; `scripts/lib/http.mjs`
redacts them.
