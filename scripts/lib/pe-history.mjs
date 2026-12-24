// Daily P/E of the S&P 500 and Nasdaq-100 from the per-company snapshots:
// total market value over total earnings, today's members, one row per day.
// Writes markets/valuation/data/history.json, which the valuation page draws.
//
// Run after every snapshot, or on its own: node scripts/lib/pe-history.mjs

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.join(path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url)))), 'markets', 'valuation');
const median = a => { const s = a.slice().sort((x, y) => x - y), n = s.length >> 1; return s.length % 2 ? s[n] : (s[n - 1] + s[n]) / 2; };
const round = v => Math.round(v * 100) / 100;

// The trading day a snapshot describes. The job is due after the close but
// can start hours late, past midnight UTC, so step back before taking the date.
export function tradingDay(capturedAt) {
  const d = new Date(Date.parse(capturedAt) - 21 * 36e5);
  while (d.getUTCDay() % 6 === 0) d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

// snapshots: [{ captured_at, rows: [{ t, mc, fpe, tpe }] }] in date order.
// companies: [{ t, n, sp, ndx }]. Companies with two share classes count once.
export function indexHistory(snapshots, companies) {
  const seen = new Set(), members = companies.filter(c => !seen.has(c.n) && seen.add(c.n));
  const days = snapshots.map(s => new Map(s.rows.map(r => [r.t, r])));
  // Implied earnings of one company on every day. A figure out of line with the
  // days before it and the days after it is a bad print (Progressive, Sep 2026:
  // 587 billion of forward profit). In the last few days there is no "after"
  // yet, so only a wild jump is held back: a real one may follow a report. Bad
  // or missing days take the last good figure.
  const off = (v, m, k) => Math.abs(v - m) > Math.max(5e9, Math.abs(m) * k), known = a => a.filter(x => x != null);
  const earnings = (t, k) => {
    const raw = days.map(d => { const r = d.get(t); return r && r.mc && r[k] ? r.mc / r[k] : null; }), good = [];
    raw.forEach((v, i) => {
      const before = known(good.slice(-4)), after = known(raw.slice(i + 1, i + 5));
      const bad = v == null || (before.length > 0 && (after.length < 4 ? off(v, median(before), 2) : off(v, median(before), 1 / 3) && off(v, median(after), 1 / 3)));
      good.push(bad ? good.at(-1) ?? null : v);
    });
    return good;
  };
  const book = members.map(c => { let cap = null; return { ...c, cap: days.map(d => (cap = d.get(c.t)?.mc || cap)), fpe: earnings(c.t, 'fpe'), tpe: earnings(c.t, 'tpe') }; });
  const total = (list, i, k) => { let cap = 0, e = 0; for (const c of list) if (c.cap[i] && c[k][i] != null) { cap += c.cap[i]; e += c[k][i]; } return round(cap / e); };
  const sp = book.filter(c => c.sp), ndx = book.filter(c => c.ndx), out = new Map();
  snapshots.forEach((s, i) => out.set(tradingDay(s.captured_at), {
    spf: total(sp, i, 'fpe'), spt: total(sp, i, 'tpe'), ndxf: total(ndx, i, 'fpe'), ndxt: total(ndx, i, 'tpe'),
    med: round(median(sp.map(c => c.cap[i] / c.fpe[i]).filter(v => v > 0 && Number.isFinite(v)))),
  }));
  return [...out].map(([d, v]) => ({ d, ...v }));
}

export async function writeHistory() {
  const read = async f => JSON.parse(await fs.readFile(f, 'utf-8')), dir = path.join(DIR, 'snapshots');
  const files = (await fs.readdir(dir)).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
  const days = indexHistory(await Promise.all(files.map(f => read(path.join(dir, f)))), await read(path.join(DIR, 'data', 'companies.json')));
  await fs.writeFile(path.join(DIR, 'data', 'history.json'), JSON.stringify({ latest: files.at(-1), days }));
  return days;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) { const d = await writeHistory(); console.log(`history.json: ${d.length} days, latest`, d.at(-1)); }
