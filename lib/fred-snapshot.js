// fred-snapshot.js -- serve /api/fred requests from the static snapshot.
//
// Loaded as the first script on every page. It wraps window.fetch so the
// ~25 existing call sites (fetchFred, per-page fetchJSON('/api/fred?...'))
// get snapshot data without being rewritten one by one.
//
//   1. Read /data/fred/manifest.json once (written by scripts/snapshot-fred.mjs).
//   2. Every requested series that is in the snapshot is served from
//      /data/fred/<ID>.json (+ .hist.json for long daily series), sliced to
//      the request's ?start= (default 2010-01-01, same as the live proxy).
//   3. Only series missing from the snapshot go to the live proxy.
//   4. Vintage queries (realtime_start/end) and ?catalog always go live.
//
// The response has the live proxy's shape plus `source` and `snapshotAt`, and
// each series carries `asOf: {last, fetchedAt, source}`, so pages can show
// honest freshness. window.SF_FRED exposes the same data to new modules.
(function () {
  'use strict';
  if (window.SF_FRED) return;
  const ORIG = window.fetch.bind(window);
  const BASE = '/data/fred/';
  let manifestP = null;
  const cache = Object.create(null);

  function manifest() {
    if (!manifestP) {
      manifestP = ORIG(BASE + 'manifest.json', { cache: 'no-cache' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; });
    }
    return manifestP;
  }

  function loadFull(id, m) {
    if (cache[id]) return cache[id];
    const e = m && m.series && m.series[id];
    if (!e || !e.n) return Promise.resolve(null);
    const v = encodeURIComponent(e.last || '');
    const parts = [ORIG(BASE + id + '.json?v=' + v).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })];
    if (e.split) parts.unshift(ORIG(BASE + id + '.hist.json?v=' + encodeURIComponent(e.first || '')).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }));
    cache[id] = Promise.all(parts).then(function (docs) {
      const d = [], vals = [];
      docs.forEach(function (x) { Array.prototype.push.apply(d, x.d); Array.prototype.push.apply(vals, x.v); });
      const meta = docs[docs.length - 1].meta;
      const filled = fillMonthlyGaps(d, vals, meta && meta.freq);
      return { id: id, meta: meta, d: filled.d, v: filled.v, interp: filled.interp, last: e.last, fetchedAt: m.generatedAt };
    }).catch(function () { delete cache[id]; return null; });
    return cache[id];
  }

  // Monthly series with a hole (BLS never published October 2025 for the CPI
  // or the household survey: the federal shutdown stopped collection). Page
  // code counts back by position ("12 observations ago = a year ago"), so a
  // missing month silently turns every later year-over-year rate into a
  // 13-month change. Fill a single missing month by linear interpolation and
  // flag it, so positional math stays correct and pages can disclose it.
  // Only a lone hole inside an otherwise monthly run qualifies (the months on
  // both sides are consecutive), which leaves bimonthly regional CPIs and the
  // quarterly era of old surveys untouched.
  function fillMonthlyGaps(d, v, freq) {
    if ((freq && freq !== 'monthly') || d.length < 4) return { d: d, v: v, interp: null };
    const mIdx = function (s) { return Number(s.slice(0, 4)) * 12 + Number(s.slice(5, 7)) - 1; };
    const od = [], ov = [], interp = {};
    for (let i = 0; i < d.length; i++) {
      if (i >= 2 && i + 1 < d.length) {
        const a = mIdx(d[i - 1]), b = mIdx(d[i]);
        const va = v[i - 1], vb = v[i];
        if (b - a === 2 && a - mIdx(d[i - 2]) === 1 && mIdx(d[i + 1]) - b === 1 &&
            typeof va === 'number' && typeof vb === 'number' && isFinite(va) && isFinite(vb)) {
          const mi = a + 1;
          const date = Math.floor(mi / 12) + '-' + String(mi % 12 + 1).padStart(2, '0') + '-01';
          od.push(date); ov.push((va + vb) / 2); interp[date] = true;
        }
      }
      od.push(d[i]); ov.push(v[i]);
    }
    return { d: od, v: ov, interp: Object.keys(interp).length ? interp : null };
  }

  function slice(full, start) {
    const obs = [];
    for (let i = 0; i < full.d.length; i++) {
      if (full.d[i] < start) continue;
      const o = { date: full.d[i], value: full.v[i] };
      if (full.interp && full.interp[o.date]) o.interpolated = true;
      obs.push(o);
    }
    return {
      id: full.id, meta: full.meta, observations: obs,
      asOf: { last: full.last, fetchedAt: full.fetchedAt, source: 'snapshot' },
    };
  }

  async function serve(ids, start) {
    const m = await manifest();
    const got = await Promise.all(ids.map(function (id) { return loadFull(id, m); }));
    const series = [], missing = [], errors = [];
    ids.forEach(function (id, i) { if (got[i]) series.push(slice(got[i], start)); else missing.push(id); });
    if (missing.length) {
      try {
        const r = await ORIG('/api/fred?series=' + missing.map(encodeURIComponent).join(',') + '&start=' + start);
        const body = await r.json().catch(function () { return {}; });
        (body.series || []).forEach(function (s) { s.asOf = { source: 'live' }; series.push(s); });
        (body.errors || []).forEach(function (e) { errors.push(e); });
        if (!r.ok && !(body.errors || []).length) missing.forEach(function (id) { errors.push({ id: id, error: 'live HTTP ' + r.status }); });
      } catch (err) {
        missing.forEach(function (id) { errors.push({ id: id, error: String(err && err.message || err) }); });
      }
    }
    // Keep the caller's requested order.
    series.sort(function (a, b) { return ids.indexOf(a.id) - ids.indexOf(b.id); });
    return { series: series, errors: errors, source: 'snapshot', snapshotAt: m && m.generatedAt };
  }

  window.fetch = function (input, init) {
    let u;
    try { u = new URL(typeof input === 'string' ? input : (input && input.url) || String(input), location.href); }
    catch (e) { return ORIG(input, init); }
    const q = u.searchParams;
    // Release calendar: the snapshot first (60 days ahead, rewritten with every
    // FRED snapshot), the live endpoint only when the snapshot is missing or
    // more than 4 days old. Live-first cost every page that shows the calendar a
    // 10-second wait whenever the function timed out.
    if (u.origin === location.origin && u.pathname === '/api/releases') {
      const today = new Date().toISOString().slice(0, 10);
      const days = Number(q.get('days')) || 21;
      const horizon = new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
      const fromSnapshot = function (b) {
        b.releases = (b.releases || []).filter(function (x) { return x.date >= today && x.date <= horizon; })
          .map(function (x) { x.days_until = Math.round((new Date(x.date) - new Date(today)) / 864e5); return x; });
        b.source = 'snapshot';
        return new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } });
      };
      return ORIG(BASE + 'releases.json', { cache: 'no-cache' }).then(function (r) {
        if (!r.ok) throw new Error('no snapshot');
        return r.json();
      }).then(function (b) {
        const age = b.as_of ? (new Date(today) - new Date(b.as_of)) / 864e5 : 99;
        if (age > 4 || !(b.releases || []).length) throw new Error('stale snapshot');
        return fromSnapshot(b);
      }).catch(function () { return ORIG(input, init); });
    }
    if (u.origin !== location.origin || u.pathname !== '/api/fred' || !q.get('series') ||
        q.has('realtime_start') || q.has('realtime_end') || q.has('catalog')) {
      return ORIG(input, init);
    }
    const ids = q.get('series').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    const start = q.get('start') || '2010-01-01';
    return serve(ids, start).then(function (body) {
      const status = body.series.length ? 200 : 502;
      if (!body.series.length) body.error = 'all series failed';
      return new Response(JSON.stringify(body), { status: status, headers: { 'Content-Type': 'application/json' } });
    });
  };

  // Direct API for new modules: SF_FRED.get(['DGS10','DGS2'], '1990-01-01')
  // -> { DGS10: [{date, value}], ... } plus SF_FRED.info(id) -> manifest entry.
  window.SF_FRED = {
    manifest: manifest,
    // "Data updated Dec 23, 3:00 PM ET": the one wording for the snapshot time.
    stamp: function (iso) {
      return 'Data updated ' + new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) + ' ET';
    },
    get: async function (ids, start) {
      const body = await serve([].concat(ids), start || '1900-01-01');
      const out = {};
      body.series.forEach(function (s) { out[s.id] = s.observations; });
      return out;
    },
    info: async function (id) { const m = await manifest(); return m && m.series[id]; },
  };
})();
