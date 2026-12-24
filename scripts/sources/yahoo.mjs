// Yahoo Finance v8 chart endpoint — daily history for industrial REIT basket.
// Used by REIT_INDUSTRIAL_BASKET, REIT_AVG_DIV_YIELD, etc.
//
// Important: each entry that uses source==='yahoo' may carry an Array sourceId
// (a basket of tickers). The composite (equal-weight index, mean div yield)
// is computed here in the source module before being returned.

import { fetchWithRetry, pMapLimit } from '../lib/http.mjs';

const BASE = 'https://query1.finance.yahoo.com/v8/finance/chart';

export const id = 'yahoo';

export async function fetch({ entries }) {
  const results = {};

  for (const entry of entries) {
    try {
      if (entry.id === 'REIT_INDUSTRIAL_BASKET') {
        results[entry.id] = { ok: true, observations: await basketIndex(entry.sourceId) };
      } else if (entry.id === 'REIT_AVG_DIV_YIELD') {
        results[entry.id] = { ok: true, observations: await basketDivYield(entry.sourceId) };
      } else if (Array.isArray(entry.sourceId)) {
        // generic: equal-weight price index
        results[entry.id] = { ok: true, observations: await basketIndex(entry.sourceId) };
      } else {
        results[entry.id] = { ok: true, observations: await singleHistory(entry.sourceId) };
      }
    } catch (err) {
      results[entry.id] = { ok: false, error: String(err.message || err) };
    }
  }
  return { results };
}

async function singleHistory(ticker) {
  const url = new URL(`${BASE}/${encodeURIComponent(ticker)}`);
  url.searchParams.set('range', '10y');
  url.searchParams.set('interval', '1d');
  url.searchParams.set('events', 'div');
  const json = await fetchWithRetry(url.toString(), { expectJson: true, tries: 4 });
  const r = json?.chart?.result?.[0];
  if (!r) throw new Error(`Yahoo: no result for ${ticker}`);
  const ts = r.timestamp || [];
  const close = r.indicators?.adjclose?.[0]?.adjclose || r.indicators?.quote?.[0]?.close || [];
  const out = [];
  for (let i = 0; i < ts.length; i++) {
    const v = close[i];
    if (Number.isFinite(v)) {
      out.push({ date: tsToDate(ts[i]), value: v });
    }
  }
  out.sort((a, b) => a.date.localeCompare(b.date));
  return out;
}

async function basketIndex(tickers) {
  // Pull each ticker, equal-weight rebase to 100 at first common date.
  const series = await pMapLimit(tickers, 3, t => singleHistory(t));
  // Build map per ticker of date->value, then for dates present in ALL, compute equal-weight return.
  const byTicker = series.map(s => new Map(s.map(o => [o.date, o.value])));
  const allDates = new Set();
  for (const m of byTicker) for (const d of m.keys()) allDates.add(d);
  const sortedDates = [...allDates].sort();
  // Find first date that all tickers have
  let firstCommon = null;
  for (const d of sortedDates) {
    if (byTicker.every(m => m.has(d))) { firstCommon = d; break; }
  }
  if (!firstCommon) return [];
  const baseValues = byTicker.map(m => m.get(firstCommon));
  const out = [];
  let lastIndex = 100;
  for (const d of sortedDates) {
    if (d < firstCommon) continue;
    const ratios = byTicker.map((m, i) => {
      const v = m.get(d);
      return Number.isFinite(v) ? v / baseValues[i] : null;
    });
    const valid = ratios.filter(r => r !== null);
    if (valid.length < tickers.length) continue; // require all present
    const avg = valid.reduce((s, r) => s + r, 0) / valid.length;
    lastIndex = avg * 100;
    out.push({ date: d, value: round(lastIndex, 4) });
  }
  return out;
}

// Average trailing dividend yield of the basket. A year of dividends is what was
// paid in the 350 days up to the latest payment: four quarterly or twelve
// monthly ones. Counting back 365 days from each date instead sometimes caught
// a fifth quarterly payment and put false spikes in the series. The first
// year of history only fills the window, and a date counts only when every
// company has a figure, so the average never changes members.
async function basketDivYield(tickers) {
  const perTicker = await pMapLimit(tickers, 3, async t => {
    const url = new URL(`${BASE}/${encodeURIComponent(t)}`);
    url.searchParams.set('range', '10y');
    url.searchParams.set('interval', '1d');
    url.searchParams.set('events', 'div');
    const json = await fetchWithRetry(url.toString(), { expectJson: true, tries: 4 });
    const r = json?.chart?.result?.[0];
    if (!r) throw new Error(`Yahoo: no result for ${t}`);
    const days = (r.timestamp || []).map((ts, i) => ({ date: tsToDate(ts), value: r.indicators?.quote?.[0]?.close?.[i] }));
    const paid = Object.values(r.events?.dividends || {}).map(d => ({ date: tsToDate(d.date), amount: Number(d.amount) }));
    return new Map(trailingYield(days, paid).map(o => [o.date, o.value]));
  });
  return [...perTicker[0].keys()].filter(d => perTicker.every(m => m.has(d))).sort()
    .map(date => ({ date, value: round(perTicker.reduce((s, m) => s + m.get(date), 0) / perTicker.length, 3) }));
}

export function trailingYield(days, dividends) {
  const paid = dividends.filter(d => d.date && Number.isFinite(d.amount)).sort((a, b) => a.date.localeCompare(b.date));
  const out = []; if (!days.length) return out;
  const start = shift(days[0].date, 365);
  for (const { date, value } of days) {
    if (date < start || !(value > 0)) continue;
    const upTo = paid.filter(d => d.date <= date); if (!upTo.length) continue;
    const from = shift(upTo[upTo.length - 1].date, -350);
    out.push({ date, value: upTo.filter(d => d.date > from).reduce((s, d) => s + d.amount, 0) / value * 100 });
  }
  return out;
}

const shift = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
function tsToDate(ts) { return new Date(ts * 1000).toISOString().slice(0, 10); }
function round(v, d) { const m = 10 ** d; return Math.round(v * m) / m; }
