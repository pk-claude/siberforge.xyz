// scripts/refresh-supply.mjs
// Supply-chain refresh, Tuesdays and Fridays. Pulls from each source, writes per-series
// CSVs, builds snapshot.json and bundle.zip.
//
// Run locally:        node scripts/refresh-supply.mjs
// Run dry (no write): node scripts/refresh-supply.mjs --dry-run
//
// Requires env: FRED_API_KEY, EIA_API_KEY, optional: BLS_API_KEY, CENSUS_API_KEY

import fs from 'node:fs/promises';
import path from 'node:path';
import url from 'node:url';
import { fileURLToPath } from 'node:url';

import { writeHistoryCsv, readHistoryCsv } from './lib/csv.mjs';
import { buildSnapshot, writeSnapshot } from './lib/snapshot.mjs';
import { readManifest, writeManifest, recordSeriesResult, recordSourceResult } from './lib/manifest.mjs';

import * as fredSrc from './sources/fred.mjs';
import * as eiaSrc from './sources/eia.mjs';
import * as yahooSrc from './sources/yahoo.mjs';
import * as gscpiSrc from './sources/nyfed-gscpi.mjs';
import * as cassSrc from './sources/cass.mjs';
import * as bunkerSrc from './sources/shipbunker.mjs';
import * as btsBordersSrc from './sources/bts-borders.mjs';
import * as reshoringSrc from './sources/reshoring.mjs';
import * as portWatchSrc from './sources/imf-portwatch.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(REPO_ROOT, 'supply', 'data');
const HISTORY_DIR = path.join(DATA_DIR, 'history');
const SNAPSHOT_PATH = path.join(DATA_DIR, 'snapshot.json');
const MANIFEST_PATH = path.join(DATA_DIR, 'manifest.json');

const SOURCE_MODULES = {
  'fred': fredSrc,
  'eia': eiaSrc,
  'yahoo': yahooSrc,
  'scrape:nyfed-gscpi': gscpiSrc,
  'scrape:cass': cassSrc,
  'scrape:shipbunker': bunkerSrc,
  'scrape:bts-borders': btsBordersSrc,
  'scrape:reshoring': reshoringSrc,
  'scrape:imf-portwatch': portWatchSrc,
};

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  if (dryRun) console.log('[refresh-supply] DRY RUN');

  const { INDICATORS, INDICATORS_BY_SOURCE } = await import(url.pathToFileURL(path.join(REPO_ROOT, 'supply/indicators.js')).toString());
  await fs.mkdir(HISTORY_DIR, { recursive: true });
  await fs.mkdir(path.join(DATA_DIR, 'raw'), { recursive: true });

  const manifest = await readManifest(MANIFEST_PATH);
  manifest.sources = manifest.sources || {};
  manifest.series = manifest.series || {};
  // Forget series and sources that are no longer collected.
  const ids = new Set(INDICATORS.map(i => i.id));
  for (const k of Object.keys(manifest.series)) if (!ids.has(k)) delete manifest.series[k];
  for (const k of Object.keys(manifest.sources)) if (!INDICATORS_BY_SOURCE[k]) delete manifest.sources[k];

  for (const [source, entries] of Object.entries(INDICATORS_BY_SOURCE)) {
    if (source === 'derived') continue;
    const mod = SOURCE_MODULES[source];
    if (!mod || !mod.fetch) {
      console.warn(`[refresh-supply] no module for source=${source}`);
      for (const e of entries) recordSeriesResult(manifest, e.id, { ok: false, error: `no module for ${source}` });
      recordSourceResult(manifest, source, { successCount: 0, errorCount: entries.length });
      continue;
    }
    console.log(`[refresh-supply] source=${source} entries=${entries.length}`);
    let res;
    try {
      res = await mod.fetch({ entries, env: process.env, dataDir: DATA_DIR });
    } catch (err) {
      console.error(`[refresh-supply] ${source} threw:`, err.message);
      for (const e of entries) recordSeriesResult(manifest, e.id, { ok: false, error: `module ${source} threw: ${err.message}` });
      recordSourceResult(manifest, source, { successCount: 0, errorCount: entries.length });
      continue;
    }
    let succ = 0, errs = 0;
    for (const e of entries) {
      const r = res?.results?.[e.id];
      if (!r) { recordSeriesResult(manifest, e.id, { ok: false, error: `${source}: no result for ${e.id}` }); errs++; continue; }
      if (r.observations && r.observations.length > 0 && !dryRun) {
        await writeHistoryCsv(path.join(HISTORY_DIR, `${e.id}.csv`), r.observations, { label: e.label, source });
      }
      recordSeriesResult(manifest, e.id, { ok: !!r.ok, error: r.error });
      if (r.ok) succ++; else errs++;
    }
    recordSourceResult(manifest, source, { successCount: succ, errorCount: errs });
    console.log(`[refresh-supply]   -> ok=${succ} err=${errs}`);
  }

  await computeDerivedSeries(INDICATORS, manifest, dryRun);

  const snapshot = await buildSnapshot({ dataDir: DATA_DIR, indicators: INDICATORS, manifest });
  if (!dryRun) await writeSnapshot(SNAPSHOT_PATH, snapshot, INDICATORS);
  if (!dryRun) await writeManifest(MANIFEST_PATH, manifest);

  if (!dryRun) await writeBundle();

  const summary = Object.entries(manifest.sources)
    .map(([k, v]) => `${k}: ok=${v.successCount || 0} err=${v.errorCount || 0}`)
    .join('  |  ');
  console.log(`[refresh-supply] done. ${summary}`);
}

async function computeDerivedSeries(indicators, manifest, dryRun) {
  for (const ind of indicators) {
    if (ind.source !== 'derived' || !ind.composite) continue;
    try {
      const deps = {};
      for (const dep of ind.composite.dependsOn) {
        deps[dep] = await readHistoryCsv(path.join(HISTORY_DIR, `${dep}.csv`));
      }
      let observations = [];
      switch (ind.composite.compute) {
        case 'yoy':              observations = deriveYoy(deps[ind.composite.dependsOn[0]]); break;
        case 'spread_bps':       observations = deriveSpreadBps(deps[ind.composite.dependsOn[0]], deps[ind.composite.dependsOn[1]]); break;
        default:                 throw new Error(`unknown compute ${ind.composite.compute}`);
      }
      if (observations.length > 0 && !dryRun) {
        await writeHistoryCsv(path.join(HISTORY_DIR, `${ind.id}.csv`), observations, { label: ind.label, source: 'derived' });
      }
      recordSeriesResult(manifest, ind.id, { ok: observations.length > 0, error: observations.length === 0 ? 'no rows' : null });
    } catch (err) {
      recordSeriesResult(manifest, ind.id, { ok: false, error: `derive: ${err.message}` });
    }
  }
}

const round3 = v => Math.round(v * 1000) / 1000;

function deriveYoy(obs) {
  if (!obs || obs.length < 13) return [];
  const out = [];
  for (let i = 0; i < obs.length; i++) {
    const target = new Date(obs[i].date); target.setUTCFullYear(target.getUTCFullYear() - 1);
    const cutoff = target.toISOString().slice(0, 10);
    let prev = null;
    for (let j = i - 1; j >= 0; j--) if (obs[j].date <= cutoff) { prev = obs[j]; break; }
    if (prev && prev.value !== 0) out.push({ date: obs[i].date, value: round3(((obs[i].value - prev.value) / prev.value) * 100) });
  }
  return out;
}

function deriveSpreadBps(a, b) {
  if (!a?.length || !b?.length) return [];
  const m = new Map(b.map(o => [o.date, o.value]));
  const out = [];
  for (const o of a) if (m.has(o.date)) out.push({ date: o.date, value: round3((o.value - m.get(o.date)) * 100) });
  return out;
}

async function writeBundle() {
  const { default: archiver } = await import('archiver');
  const { createWriteStream } = await import('node:fs');
  const out = createWriteStream(path.join(DATA_DIR, 'bundle.zip'));
  const archive = archiver('zip', { zlib: { level: 9 } });
  await new Promise((resolve, reject) => {
    archive.pipe(out);
    archive.on('error', reject);
    out.on('close', resolve);
    out.on('error', reject);
    archive.directory(HISTORY_DIR, 'history');
    archive.file(SNAPSHOT_PATH, { name: 'snapshot.json' });
    archive.file(path.join(DATA_DIR, 'history.json'), { name: 'history.json' });
    archive.file(MANIFEST_PATH, { name: 'manifest.json' });
    archive.finalize();
  });
}

main().catch(err => { console.error(err); process.exit(1); });
