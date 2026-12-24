# Chart and page style

The rules behind `lib/tokens.css`, `lib/desk.css`, `lib/desk.js` and `lib/chart-theme.js`.
A new page should need no colors, sizes or chart settings of its own.

## Pages

1. One sentence on top that answers "what is going on", then the numbers behind it.
2. A strip of up to six numbers: latest, prior, year ago, five-year line.
3. Release dates beside the headline: the period of the latest data, and the next date.
4. Charts, all on one time range. Scores come last, with their inputs and history.
5. Every number carries its date or period. Text is computed from the data at load, never typed in.
6. Plain words. No sentence repeats what a chart already shows.

## Charts

- **Open on five years.** 1Y, 3Y, 5Y, 10Y, 20Y and Max are one click away. A chart opens longer
  only when the length is its point (recession record, backtest).
- **One y axis**, on the right beside the latest value. Two units means two charts.
- **2020-21 is left off the scale** when it would flatten everything else, and the chart says so.
- Straight lines, 2px. No smoothing, no fill under a line, no 3D, no gradients, no glow.
- Hairline horizontal grid. No vertical grid. Labels never rotate.
- Recessions are grey bands. Every reference line has a name ("Fed goal 2%").
- The legend shows the latest value and becomes the readout under the cursor.
- Source under the chart. Every chart opens large, with its table and a CSV download.

## Color

| Token | Dark | Light | Use |
|---|---|---|---|
| `--c1` .. `--c5` | tokens.css | tokens.css | Series, always in this order |
| `--c-ref` | grey | grey | Comparison: prior year, average |
| `--green` / `--red` | | | Better / worse or up / down, always next to a sign or a word |

The five series colors are checked for color-blind separation and for contrast on the panel color of
both themes. Change one and check again. Colors belong to a series, not to its rank: hiding a line
never repaints the others. Text is never in a series color. Five lines is the limit.

## Older pages

Regional, supply chain, research and some tools pages still build their own Chart.js configs.
`lib/chart-theme.js` maps their old hex values to the tokens above, straightens lines and drops fills;
`lib/chart-range.js` gives them the five-year default and the range buttons.
`<canvas data-range="Max">` or `<body data-chart-range="Max">` overrides the default.
