// Light/dark theme toggle. Reads localStorage on load, sets data-theme on
// <html>. Click any element with class="theme-toggle" to flip and persist.
//
// Why all .theme-toggle (not just id="theme-toggle"): some pages render
// the toggle in two places (header .status row + section-tabs nav) so a
// single id can only attach to one. Querying by class fixes both at once.
//
// Default: dark (matches the original design). User pref overrides default.

(function () {
  'use strict';
  const STORAGE_KEY = 'siberforge-theme';

  // The sun and moon icons are inline SVG from layout.js; layout.css shows the
  // one that fits the theme. Only the label changes here.
  function syncButtons(theme) {
    document.querySelectorAll('.theme-toggle').forEach((btn) => {
      btn.title = theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme';
      btn.setAttribute('aria-label', btn.title);
    });
  }

  function applyTheme(theme) {
    const root = document.documentElement;
    // Always set the attribute explicitly so JS that reads
    // getAttribute('data-theme') never returns null in dark mode.
    const next = theme === 'light' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    syncButtons(theme);
    // Anything that paints its own colours (canvas charts, in particular)
    // cannot see a CSS variable change. Tell it.
    try {
      document.dispatchEvent(new CustomEvent('siberforge:themechange', { detail: { theme: next } }));
    } catch (_) {}
  }

  // Read pref before paint to avoid FOUC.
  const stored = (() => {
    try { return localStorage.getItem(STORAGE_KEY); } catch (_) { return null; }
  })();
  applyTheme(stored === 'light' ? 'light' : 'dark');

  function wire() {
    const buttons = document.querySelectorAll('.theme-toggle');
    if (!buttons.length) return;
    const cur = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    syncButtons(cur);
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
        applyTheme(next);
        try { localStorage.setItem(STORAGE_KEY, next); } catch (_) {}
      });
    });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wire);
  } else {
    wire();
  }
})();
