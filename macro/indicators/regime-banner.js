// Compute the current macro regime and stamp a banner at the top of /macro/indicators/.
//
// Uses the same classifier and inputs as /macro/regime/ — INDPRO + payrolls +
// real retail sales for growth, Core CPI for inflation, trailing 120-month
// z-window. Runs once at page load. The banner links to /macro/regime/ for the
// full regime trajectory + sector-returns view.

import { buildRegimeMap, regimeCall, REGIMES } from '/macro/regime/regimes.js';

async function fetchRaw(id, start) {
  const res = await fetch(`/api/fred?series=${id}&start=${start}`);
  if (!res.ok) throw new Error(`FRED ${id} ${res.status}`);
  const j = await res.json();
  return j.series[0]?.observations || [];
}

export async function renderRegimeBanner(targetSelector = '.eyebrow') {
  const target = document.querySelector(targetSelector);
  if (!target) return;

  // Inject placeholder pill so page doesn't reflow when banner data loads.
  const banner = document.createElement('a');
  banner.className = 'regime-banner-pill loading';
  banner.href = '/macro/regime/';
  banner.title = 'Open Regime & base rates for the trajectory and what historically came next';
  banner.innerHTML = '<span class="rbp-label">Regime</span> <span class="rbp-name">loading…</span>';
  target.parentElement.insertBefore(banner, target.nextSibling);

  try {
    const start = `${new Date().getFullYear() - 40}-01-01`;
    const [cpi, indpro, payems, rrsfs] = await Promise.all([
      fetchRaw('CPILFESL', start),
      fetchRaw('INDPRO',   start),
      fetchRaw('PAYEMS',   start),
      fetchRaw('RRSFS',    start),
    ]);
    const regimeMap = buildRegimeMap({ cpi, indpro, payems, rrsfs });
    const smoothed = regimeCall(regimeMap, 3);
    if (!smoothed) {
      banner.classList.remove('loading');
      banner.innerHTML = '<span class="rbp-label">Regime</span> <span class="rbp-name">unavailable</span>';
      return;
    }
    const meta = smoothed.regime ? REGIMES[smoothed.regime] : { label: 'No clear regime', color: '#8a94a3' };
    banner.classList.remove('loading');
    banner.style.setProperty('--rbp-color', meta.color);
    banner.innerHTML = `
      <span class="rbp-dot" style="background:${meta.color}"></span>
      <span class="rbp-label">Regime, 3-month read</span>
      <span class="rbp-name" style="color:${meta.color}">${meta.label}</span>
      <span class="rbp-arrow">→ regime &amp; base rates</span>
    `;
  } catch (err) {
    console.warn('regime banner fetch failed:', err);
    banner.classList.remove('loading');
    banner.innerHTML = '<span class="rbp-label">Regime</span> <span class="rbp-name">unavailable</span>';
  }
}

// Auto-init when imported as a module script.
renderRegimeBanner('.eyebrow').catch(e => console.warn(e));
