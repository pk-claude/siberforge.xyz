// layout.js -- renders the shared page frame from nav-config.js: one header bar
// (logo, section tabs, search, data status, theme), one row of section pages,
// breadcrumbs on pages below that row, and global search.
//
// Each page declares its identity in <body>:
//   <body data-section="macro" data-page="cycle">
//   <body data-section="research" data-sub-section="plug" data-page="plug-cashflow">
//   <body data-section="research" data-sub-section="ai" data-page="ai-compute">
//
// Recognized data attrs:
//   data-section          Required. Top-level tab id (matches SECTIONS[].id).
//   data-sub-section      Optional. Picks PAGES["section:sub"] entry instead of
//                         PAGES["section"]. Used for deep sub-trees (Plug).
//   data-page             Optional. The active link id within section pages.
//                         MUST match a link id in PAGES or nothing highlights.
//   data-page-parent      Optional. For drill-down pages that are not nav
//                         entries themselves (indicator.html):
//                         the link id to highlight and crumb back to.
//   data-page-sub         Optional. Subtitle shown next to brand mark in header
//                         and used as the final breadcrumb on drill-downs.
//   data-page-status      Optional. "live" | "ready" | "error".
//   data-page-status-text Optional. Override status text default.
//   data-page-download    Optional. "true" to include #download-data button.
//   data-page-hub         Optional. "true" to append an auto-generated list of
//                         every view in this section at the end of <main>.

(function () {
  'use strict';

  // Vercel Web Analytics: every page loads layout.js, so the tracker is added here once.
  if (!document.querySelector('script[src="/_vercel/insights/script.js"]')) {
    var va = document.createElement('script');
    va.defer = true;
    va.src = '/_vercel/insights/script.js';
    document.head.appendChild(va);
  }

  function escape(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function brandSvg() {
    return (
      '<svg class="sf-brand-eyes" viewBox="0 0 320 140" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
        '<ellipse cx="100" cy="70" rx="60" ry="34" fill="var(--brand-ice)"/>' +
        '<circle cx="100" cy="70" r="22" fill="#0a0a0a"/>' +
        '<circle cx="108" cy="62" r="6" fill="#ffffff"/>' +
        '<ellipse cx="220" cy="70" rx="60" ry="34" fill="var(--brand-amber)"/>' +
        '<circle cx="220" cy="70" r="22" fill="#0a0a0a"/>' +
        '<circle cx="228" cy="62" r="6" fill="#ffffff"/>' +
      '</svg>'
    );
  }

  const ICO_SEARCH = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="M10.4 10.4 14 14"/></svg>';
  const ICO_THEME =
    '<svg class="ico-moon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><path d="M13.2 9.7A5.7 5.7 0 0 1 6.3 2.8a5.7 5.7 0 1 0 6.9 6.9Z"/></svg>' +
    '<svg class="ico-sun" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="2.8"/><path d="M8 1.4v1.6M8 13v1.6M1.4 8H3M13 8h1.6M3.3 3.3l1.2 1.2M11.5 11.5l1.2 1.2M12.7 3.3l-1.2 1.2M4.5 11.5l-1.2 1.2"/></svg>';

  // --------------------------------------------------------------------
  // Header bar: logo, section tabs, search, data status, theme
  // --------------------------------------------------------------------
  function buildHeader(opts) {
    const statusClass = opts.status === 'live' ? 'live' : (opts.status === 'error' ? 'error' : '');
    const downloadBtn = opts.download
      ? '<button id="download-data" class="download-data-btn" title="Download the data used on this page">Download data</button>'
      : '';
    return (
      '<header class="sf-top top"><div class="sf-top-in">' +
        '<a class="sf-mark" href="/" title="Siberforge overview">' + brandSvg() +
          '<span class="sf-siber">SIBER</span><span class="sf-forge">FORGE</span>' +
        '</a>' +
        buildTabs(opts.section) +
        '<div class="sf-status">' +
          '<span class="sf-status-text"><span id="refresh-indicator" class="sf-dot dot ' + statusClass + '"></span>' +
          '<span id="refresh-text">' + escape(opts.statusText) + '</span></span>' +
          downloadBtn +
          '<button id="sf-search-open" class="sf-search-btn" title="Search every page (press /)" aria-label="Search every page">' +
            ICO_SEARCH + '<span class="sf-search-text">Search</span><kbd>/</kbd>' +
          '</button>' +
          '<button id="theme-toggle" class="theme-toggle" type="button" title="Switch theme" aria-label="Switch theme">' + ICO_THEME + '</button>' +
        '</div>' +
      '</div></header>'
    );
  }

  // The overview (/) is a tab like any other, then one tab per section.
  function buildTabs(activeSection) {
    const cfg = window.SIBERFORGE_NAV;
    if (!cfg) return '';
    const isHome = location.pathname === '/' || location.pathname === '/index.html';
    const cur = ' aria-current="true"';
    return '<nav class="sf-nav-tabs" aria-label="Sections">' +
      '<span class="sf-tab-wrap"><a href="/" class="sf-nav-tab' + (isHome ? ' active"' + cur : '"') + '>Overview</a></span>' +
      cfg.SECTIONS.map(function (s) {
        const on = s.id === activeSection;
        return '<span class="sf-tab-wrap">' +
          '<a href="' + s.href + '" class="sf-nav-tab' + (on ? ' active"' + cur : '"') + '>' + escape(s.label) + '</a>' +
          buildTabMenu(s.id) +
        '</span>';
      }).join('') +
    '</nav>';
  }

  // --------------------------------------------------------------------
  // Tab dropdown menu -- lets you see any section's contents without
  // leaving the page you are on.
  // --------------------------------------------------------------------
  function buildTabMenu(sectionId) {
    const cfg = window.SIBERFORGE_NAV;
    const entry = cfg.PAGES[sectionId];
    if (!entry) return '';

    const groups = entry.groups.map(function (g) {
      const heading = g.label
        ? '<div class="sf-menu-heading">' + escape(g.label) + '</div>'
        : '';
      const links = g.links.map(function (l) {
        return '<a class="sf-menu-link" href="' + escape(l.href) + '">' +
          '<span class="sf-menu-name">' + escape(l.label) + '</span>' +
          (l.meta ? '<span class="sf-menu-meta">' + escape(l.meta) + '</span>' : '') +
        '</a>';
      }).join('');
      return '<div class="sf-menu-group">' + heading + links + '</div>';
    }).join('');

    return '<div class="sf-tab-menu' + (entry.groups.length === 1 ? ' sf-tab-menu--one' : '') + '">' + groups + '</div>';
  }

  // --------------------------------------------------------------------
  // Section pages: one row under the header
  // --------------------------------------------------------------------
  function buildNav(activeSection, pagesKey, activePage) {
    const cfg = window.SIBERFORGE_NAV;
    const pages = cfg && cfg.PAGES[pagesKey];
    if (!pages) return '';

    let row;
    if (pages.collapse) {
      // A long flat list (38 companies) is a picker, not a nav row.
      const opts = pages.groups.map(function (g) {
        return g.links.map(function (l) {
          return '<option value="' + escape(l.href) + '"' + (l.id === activePage ? ' selected' : '') + '>' + escape(l.label) + '</option>';
        }).join('');
      }).join('');
      const parentHref = (cfg.PAGES[activeSection] && cfg.PAGES[activeSection].groups[0].links[0].href) || '/';
      row =
        '<div class="sf-nav-pages sf-nav-pages--picker" id="sf-nav-pages">' +
          '<a class="sf-nav-link" href="' + escape(parentHref) + '">All ' + escape(pages.label.toLowerCase()) + '</a>' +
          '<label class="sf-nav-picker">Go to ' +
            '<select id="sf-nav-select" aria-label="Go to another ' + escape(pages.label.toLowerCase()) + ' page">' + opts + '</select>' +
          '</label>' +
        '</div>';
    } else {
      row = '<div class="sf-nav-pages" id="sf-nav-pages">' + pages.groups.map(function (g) {
        return '<div class="sf-nav-group">' +
          (g.label ? '<span class="sf-nav-section-label">' + escape(g.label) + '</span>' : '') +
          g.links.map(function (l) {
            const on = l.id === activePage;
            return '<a href="' + escape(l.href) + '" class="sf-nav-link' + (on ? ' active" aria-current="page"' : '"') + '>' + escape(l.label) + '</a>';
          }).join('') +
        '</div>';
      }).join('') + '</div>';
    }

    // On phones the row sits behind this button, which names where you are.
    const here = findLink(pagesKey, activePage);
    return (
      '<nav class="sf-nav" aria-label="' + escape(pages.label) + ' pages">' +
        '<button type="button" id="sf-nav-more" class="sf-nav-more" aria-expanded="false" aria-controls="sf-nav-pages">' +
          '<span>' + escape(pages.label) + (here ? ': ' + escape(here.label) : '') + '</span><span class="sf-nav-more-caret"></span>' +
        '</button>' +
        row +
      '</nav>'
    );
  }

  // --------------------------------------------------------------------
  // Breadcrumbs -- Home > Section > [sub-tree] > Page
  // --------------------------------------------------------------------
  function findLink(pagesKey, pageId) {
    const cfg = window.SIBERFORGE_NAV;
    const entry = cfg.PAGES[pagesKey];
    if (!entry || !pageId) return null;
    for (let i = 0; i < entry.groups.length; i++) {
      const links = entry.groups[i].links;
      for (let j = 0; j < links.length; j++) {
        if (links[j].id === pageId) return links[j];
      }
    }
    return null;
  }

  function buildCrumbs(opts) {
    const cfg = window.SIBERFORGE_NAV;
    if (!cfg) return '';

    const section = cfg.SECTIONS.filter(function (s) { return s.id === opts.section; })[0];
    if (!section) return '';

    const crumbs = [{ label: 'Overview', href: '/' }, { label: section.label, href: section.href }];

    // Sub-tree crumb (e.g. Markets > Plug Power - PLUG)
    let subLandingHref = null;
    if (opts.subSection) {
      const sub = cfg.PAGES[opts.section + ':' + opts.subSection];
      if (sub && sub.label) {
        const subFirst = sub.groups[0] && sub.groups[0].links[0];
        subLandingHref = subFirst ? subFirst.href : null;
        crumbs.push({ label: sub.label, href: subLandingHref });
      }
    }

    // The page itself, or its parent + a leaf crumb for drill-downs.
    // A link that IS the section landing is skipped: "Macro > Regime" when
    // Regime is /macro/regime/ just repeats the crumb before it.
    // The same applies one level down: on /research/plug/ the sub-tree crumb and
    // the page crumb both resolve to /research/plug/, which produced
    // "Markets > Plug Power - PLUG > Section overview" with the last two
    // pointing at the identical URL.
    const isSectionLanding = function (link) {
      if (!link) return false;
      return link.href === section.href || link.href === subLandingHref;
    };
    const parent = opts.pageParent ? findLink(opts.pagesKey, opts.pageParent) : null;
    if (parent) {
      if (!isSectionLanding(parent)) crumbs.push({ label: parent.label, href: parent.href });
      if (opts.pageSub) crumbs.push({ label: opts.pageSub, href: null });
    } else {
      const link = findLink(opts.pagesKey, opts.page);
      if (link && !isSectionLanding(link)) crumbs.push({ label: link.label, href: null });
      else if (!link && opts.pageSub) crumbs.push({ label: opts.pageSub, href: null });
    }

    // The header tab and the page row already say where a first-level page
    // sits; a trail is only worth a line for pages below them.
    if (!opts.subSection && !opts.pageParent) return '';
    if (crumbs.length < 3) return '';

    const html = crumbs.map(function (c, i) {
      const last = i === crumbs.length - 1;
      const sep = i > 0 ? '<span class="sf-crumb-sep">&rsaquo;</span>' : '';
      const body = (c.href && !last)
        ? '<a class="sf-crumb" href="' + escape(c.href) + '">' + escape(c.label) + '</a>'
        : '<span class="sf-crumb sf-crumb--current"' + (last ? ' aria-current="page"' : '') + '>' + escape(c.label) + '</span>';
      return sep + body;
    }).join('');

    return '<nav class="sf-crumbs" aria-label="Breadcrumb">' + html + '</nav>';
  }

  // --------------------------------------------------------------------
  // Global search overlay -- every view on the site, from any page.
  // --------------------------------------------------------------------
  function buildSearch() {
    return (
      '<div class="sf-search-overlay" id="sf-search-overlay" hidden>' +
        '<div class="sf-search-panel" role="dialog" aria-modal="true" aria-label="Search every page">' +
          '<input class="sf-search-input" id="sf-search-input" type="text" autocomplete="off" ' +
            'placeholder="Search a page, series or ticker" aria-label="Search every page" />' +
          '<div class="sf-search-results" id="sf-search-results"></div>' +
          '<div class="sf-search-foot">' +
            '<span><kbd>&uarr;</kbd><kbd>&darr;</kbd> move</span>' +
            '<span><kbd>Enter</kbd> open</span>' +
            '<span><kbd>Esc</kbd> close</span>' +
            '<a href="/tools/a-z/">Full A-Z index</a>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function wireSearch() {
    const cfg = window.SIBERFORGE_NAV;
    const overlay = document.getElementById('sf-search-overlay');
    const input = document.getElementById('sf-search-input');
    const results = document.getElementById('sf-search-results');
    const openBtn = document.getElementById('sf-search-open');
    if (!cfg || !overlay || !input || !results) return;

    const items = cfg.index();
    let active = 0;

    // Search had to be told the answer in its own words: "Labor", not
    // "unemployment". keywords[] carries the metric names a reader actually
    // types. Matching a keyword ranks above matching prose in meta.
    function score(item, q) {
      const label = item.label.toLowerCase();
      const keywords = (item.keywords || []).join(' ').toLowerCase();
      const meta = (item.meta + ' ' + item.section + ' ' + item.group).toLowerCase();
      if (label === q) return 0;
      if (label.indexOf(q) === 0) return 1;
      if (label.indexOf(q) !== -1) return 2;
      if (keywords.indexOf(q) !== -1) return 3;
      if (meta.indexOf(q) !== -1) return 4;
      return -1;
    }

    function render(q) {
      let list;
      if (!q) {
        list = items.slice(0, 12);
      } else {
        list = items
          .map(function (it) { return { it: it, s: score(it, q) }; })
          .filter(function (r) { return r.s >= 0; })
          .sort(function (a, b) { return a.s - b.s; })
          .slice(0, 40)
          .map(function (r) { return r.it; });
      }
      active = 0;
      if (!list.length) {
        results.innerHTML = '<div class="sf-search-empty">No view matches "' + escape(q) + '".</div>';
        return;
      }
      results.innerHTML = list.map(function (it, i) {
        return '<a class="sf-search-hit' + (i === 0 ? ' active' : '') + '" href="' + escape(it.href) + '">' +
          '<span class="sf-hit-section">' + escape(it.section) + '</span>' +
          '<span class="sf-hit-label">' + escape(it.label) + '</span>' +
          '<span class="sf-hit-meta">' + escape(it.meta) + '</span>' +
        '</a>';
      }).join('');
    }

    function move(delta) {
      const hits = results.querySelectorAll('.sf-search-hit');
      if (!hits.length) return;
      hits[active].classList.remove('active');
      active = (active + delta + hits.length) % hits.length;
      hits[active].classList.add('active');
      hits[active].scrollIntoView({ block: 'nearest' });
    }

    let lastFocus = null;

    function open() {
      lastFocus = document.activeElement;
      overlay.hidden = false;
      document.body.classList.add('sf-search-open');
      input.value = '';
      render('');
      input.focus();
    }
    function close() {
      overlay.hidden = true;
      document.body.classList.remove('sf-search-open');
      // Put the keyboard user back where they were, not at the top of the
      // document.
      if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
      lastFocus = null;
    }

    // Keep Tab inside the dialog while it is open -- it is aria-modal, so
    // letting focus walk into the page behind it is a lie to the AT.
    function trapTab(e) {
      const panel = overlay.querySelector('.sf-search-panel');
      if (!panel) return;
      const focusables = panel.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (!focusables.length) { e.preventDefault(); return; }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    if (openBtn) openBtn.addEventListener('click', open);
    input.addEventListener('input', function () { render(input.value.toLowerCase().trim()); });

    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) close();
    });

    document.addEventListener('keydown', function (e) {
      const tag = (e.target.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
      if (overlay.hidden) {
        if (e.key === '/' && !typing) { e.preventDefault(); open(); }
        if (e.key === 'k' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); open(); }
        return;
      }
      if (e.key === 'Tab') { trapTab(e); return; }
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); move(1); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); return; }
      if (e.key === 'Enter') {
        const hit = results.querySelector('.sf-search-hit.active');
        if (hit) { e.preventDefault(); window.location.href = hit.getAttribute('href'); }
      }
    });
  }

  // --------------------------------------------------------------------
  // Hub child list -- section landings enumerate their own children so the
  // path down does not depend on the nav row alone.
  // --------------------------------------------------------------------
  function renderHubChildren(pagesKey, activePage) {
    const cfg = window.SIBERFORGE_NAV;
    const entry = cfg && cfg.PAGES[pagesKey];
    if (!entry) return;
    const host = document.querySelector('main') || document.body;

    const groups = entry.groups.map(function (g) {
      const heading = g.label
        ? '<h3 class="sf-hub-heading">' + escape(g.label) + '</h3>'
        : '';
      const cards = g.links.filter(function (l) {
        return l.id !== activePage;
      }).map(function (l) {
        return '<a class="sf-hub-card" href="' + escape(l.href) + '">' +
          '<span class="sf-hub-name">' + escape(l.label) + '</span>' +
          (l.meta ? '<span class="sf-hub-meta">' + escape(l.meta) + '</span>' : '') +
        '</a>';
      }).join('');
      if (!cards) return '';
      return '<div class="sf-hub-group">' + heading + '<div class="sf-hub-grid">' + cards + '</div></div>';
    }).join('');

    if (!groups) return;

    const wrap = document.createElement('section');
    wrap.className = 'sf-hub-children';
    wrap.innerHTML = '<h2 class="sf-hub-title">Everything in ' + escape(entry.label) + '</h2>' + groups;
    host.appendChild(wrap);
  }

  // --------------------------------------------------------------------
  // "See also" -- curated cross-section links. The nav can only ever move a
  // reader within the section they are already in; these are the jumps the
  // nav structurally cannot make (Inflation -> regional CPI dispersion).
  // --------------------------------------------------------------------
  function renderSeeAlso(pagesKey, activePage) {
    const cfg = window.SIBERFORGE_NAV;
    if (!cfg || !activePage) return;
    const related = (cfg.RELATED && cfg.RELATED[activePage]) || [];
    if (!related.length) return;

    const index = cfg.index();
    const byId = Object.create(null);
    index.forEach(function (it) { byId[it.id] = it; });

    const cards = related.map(function (id) {
      const it = byId[id];
      if (!it) return '';
      return '<a class="sf-seealso-card" href="' + escape(it.href) + '" title="' + escape(it.meta) + '">' + escape(it.label) + '</a>';
    }).join('');
    if (!cards) return;

    const host = document.querySelector('main') || document.body;
    const wrap = document.createElement('section');
    wrap.className = 'sf-seealso';
    wrap.innerHTML = '<h2 class="sf-seealso-title">Related</h2>' + cards;
    host.appendChild(wrap);
  }

  // --------------------------------------------------------------------
  // Accessibility scaffolding applied at runtime so it lands on all ~55
  // pages without editing 55 files (and cannot drift back out of sync).
  //   - a main landmark, resolved from <main> or the first content block
  //   - a skip link as the first tab stop
  //   - an accessible name on every chart canvas, taken from its heading
  //   - scope="col" on header cells that never got one
  // --------------------------------------------------------------------
  // Every page gets exactly one <main>. Pages written without one have their
  // content (everything between the injected chrome and the footer) wrapped at
  // runtime, so injected blocks (hub list, See also, data-health banners that
  // look for <main>) land inside the content column instead of after the
  // footer or above the header.
  // One disclosure line at the foot of every page: not advice, the notice the
  // FRED API terms require, a link to the sources-and-method page, and the
  // contact address. Done here so no page can be published without it.
  function renderLegal() {
    if (document.querySelector('.sf-legal')) return;
    const div = document.createElement('div');
    div.className = 'sf-legal';
    div.innerHTML = 'For information only; not investment advice. Past base rates are not forecasts. ' +
      'This product uses the FRED&reg; API but is not endorsed or certified by the Federal Reserve Bank of St. Louis. ' +
      '<a href="/weekly/">Monday email</a> &middot; ' +
      '<a href="/about/">About, sources and method</a> &middot; ' +
      '<a href="mailto:siberforge@gmail.com">Contact</a>';
    const overlay = document.body.querySelector('.sf-search-overlay');
    document.body.insertBefore(div, overlay || null);
  }

  function ensureMain() {
    let main = document.querySelector('main');
    if (main) return main;
    const body = document.body;
    main = document.createElement('main');
    main.className = 'sf-main';
    const skip = function (el) {
      if (el.matches('header.sf-top, nav.sf-nav, nav.sf-crumbs, .sf-search-overlay, .sf-skip, footer, script, style, link, template')) return true;
      return false;
    };
    const kids = Array.prototype.slice.call(body.children);
    let firstFooter = null;
    kids.forEach(function (el) { if (!firstFooter && el.tagName.toLowerCase() === 'footer') firstFooter = el; });
    kids.forEach(function (el) {
      if (skip(el)) return;
      if (firstFooter && (firstFooter.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) return;
      main.appendChild(el);
    });
    if (firstFooter) body.insertBefore(main, firstFooter);
    else {
      const overlay = body.querySelector('.sf-search-overlay');
      body.insertBefore(main, overlay || null);
    }
    return main;
  }

  function resolveMain() {
    let main = document.querySelector('main');
    if (!main) {
      // First element after the injected chrome that is a plausible content
      // container. Deliberately conservative: only <section>/<div>.
      const kids = Array.prototype.slice.call(document.body.children);
      for (let i = 0; i < kids.length; i++) {
        const el = kids[i];
        const tag = el.tagName.toLowerCase();
        if (tag !== 'section' && tag !== 'div') continue;
        if (el.classList.contains('sf-search-overlay')) continue;
        if (el.closest('header, nav')) continue;
        main = el;
        break;
      }
    }
    if (!main) return null;
    if (main.tagName.toLowerCase() !== 'main') main.setAttribute('role', 'main');
    if (!main.id) main.id = 'sf-main';
    if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
    return main;
  }

  function addSkipLink(mainId) {
    if (document.querySelector('.sf-skip')) return;
    const a = document.createElement('a');
    a.className = 'sf-skip';
    a.href = '#' + mainId;
    a.textContent = 'Skip to content';
    document.body.insertBefore(a, document.body.firstChild);
  }

  function labelCharts() {
    const canvases = document.querySelectorAll('canvas:not([aria-label]):not([role="presentation"])');
    Array.prototype.forEach.call(canvases, function (c) {
      // Nearest preceding heading, walking up through wrappers.
      let name = '';
      let node = c;
      while (node && node !== document.body && !name) {
        let sib = node.previousElementSibling;
        while (sib && !name) {
          if (/^h[1-6]$/i.test(sib.tagName)) name = sib.textContent.trim();
          else {
            const h = sib.querySelector && sib.querySelector('h1,h2,h3,h4,h5,h6');
            if (h && sib.contains(c) === false) name = h.textContent.trim();
          }
          sib = sib.previousElementSibling;
        }
        node = node.parentElement;
      }
      if (!name) name = c.id ? c.id.replace(/[-_]+/g, ' ') : 'Chart';
      c.setAttribute('role', 'img');
      c.setAttribute('aria-label', name.replace(/\s+/g, ' ').slice(0, 140) + ' (chart)');
    });
  }

  function scopeTableHeaders() {
    const ths = document.querySelectorAll('th:not([scope])');
    Array.prototype.forEach.call(ths, function (th) {
      const inHead = !!th.closest('thead');
      th.setAttribute('scope', inHead ? 'col' : (th.parentElement && th.parentElement.firstElementChild === th ? 'row' : 'col'));
    });
  }

  function applyA11y() {
    const main = resolveMain();
    if (main) addSkipLink(main.id);
    labelCharts();
    scopeTableHeaders();
    // Charts and tables are usually painted after fetch; re-run once the
    // page has had a chance to render them.
    window.setTimeout(function () { labelCharts(); scopeTableHeaders(); }, 2500);
  }

  // --------------------------------------------------------------------
  function wireNavToggle() {
    const btn = document.getElementById('sf-nav-more');
    const nav = document.querySelector('nav.sf-nav');
    if (!btn || !nav) return;
    btn.addEventListener('click', function () {
      const open = nav.getAttribute('data-pages-open') === 'true';
      nav.setAttribute('data-pages-open', open ? 'false' : 'true');
      btn.setAttribute('aria-expanded', open ? 'false' : 'true');
    });
  }

  // In a window too narrow for the page row: bring the active link into view
  // and fade whichever edge still hides links. Same for the tabs on phones.
  function wireNavRow() {
    const tabs = document.querySelector('.sf-nav-tabs'), tab = tabs && tabs.querySelector('.active');
    if (tab && tabs.scrollWidth > tabs.clientWidth) tabs.scrollLeft = Math.max(0, tab.offsetLeft - 16);
    const row = document.getElementById('sf-nav-pages');
    if (!row || row.classList.contains('sf-nav-pages--picker')) return;
    const update = function () {
      const max = row.scrollWidth - row.clientWidth;
      if (max <= 2) { row.removeAttribute('data-fade'); return; }
      const atStart = row.scrollLeft <= 2, atEnd = row.scrollLeft >= max - 2;
      row.setAttribute('data-fade', atStart ? 'end' : atEnd ? 'start' : 'both');
    };
    const active = row.querySelector('.sf-nav-link.active');
    if (active && row.scrollWidth > row.clientWidth) {
      const at = active.getBoundingClientRect(), box = row.getBoundingClientRect();
      row.scrollLeft += at.left - box.left - (box.width - at.width) / 2;
    }
    row.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    // A vertical wheel over the row scrolls it sideways.
    row.addEventListener('wheel', function (e) {
      if (row.scrollWidth <= row.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      row.scrollLeft += e.deltaY; e.preventDefault();
    }, { passive: false });
    update();
  }

  function render() {
    const body = document.body;
    if (!body) return;
    // A page that renders its own chrome can opt out with class="landing-page"
    // (none currently do; the landing page uses the shared chrome).
    if (body.classList.contains('landing-page')) return;

    const section = body.dataset.section || '';
    const subSection = body.dataset.subSection || '';
    const page = body.dataset.page || '';
    const pageParent = body.dataset.pageParent || '';
    const pageSub = body.dataset.pageSub || '';
    const status = body.dataset.pageStatus || '';
    const statusText = body.dataset.pageStatusText || '';
    const download = body.dataset.pageDownload === 'true';
    const isHub = body.dataset.pageHub === 'true';

    const pagesKey = subSection ? section + ':' + subSection : section;
    const activePage = page || pageParent;

    const headerHtml = buildHeader({
      section: section,
      status: status,
      statusText: statusText,
      download: download
    });
    const navHtml = buildNav(section, pagesKey, activePage);
    const crumbHtml = buildCrumbs({
      section: section,
      subSection: subSection,
      pagesKey: pagesKey,
      page: page,
      pageParent: pageParent,
      pageSub: pageSub
    });

    // Remove any legacy or pre-existing injected header/nav.
    document.querySelectorAll('body > header.top, body > header.sf-top').forEach(function (el) {
      el.remove();
    });
    document.querySelectorAll('body > nav.deep-dive-nav, body > nav.sf-nav, body > nav.sf-crumbs').forEach(function (el) {
      el.remove();
    });

    // Build a temporary fragment, then insert header, nav, crumbs in order
    // at the very top of body (before any existing content).
    const tmp = document.createElement('div');
    tmp.innerHTML = headerHtml + navHtml + crumbHtml + buildSearch();
    const newHeader = tmp.querySelector('header.sf-top');
    const newNav = tmp.querySelector('nav.sf-nav');
    const newCrumbs = tmp.querySelector('nav.sf-crumbs');
    const newSearch = tmp.querySelector('.sf-search-overlay');

    if (newCrumbs) body.insertBefore(newCrumbs, body.firstChild);
    if (newNav)    body.insertBefore(newNav, body.firstChild);
    if (newHeader) body.insertBefore(newHeader, body.firstChild);
    if (newSearch) body.appendChild(newSearch);

    ensureMain();
    renderLegal();
    if (isHub) renderHubChildren(pagesKey, activePage);
    renderSeeAlso(pagesKey, activePage);

    const picker = document.getElementById('sf-nav-select');
    if (picker) picker.addEventListener('change', function () { window.location.href = picker.value; });
    wireNavRow();
    wireSearch();
    wireNavToggle();
    applyA11y();
    showDataTime(statusText);
  }

  // Header status: when the data on the page was last refreshed. Pages that
  // load their own data overwrite this with their own status.
  function showDataTime(statusText) {
    const tx = document.getElementById('refresh-text');
    if (statusText || !tx || !window.SF_FRED) return;
    window.SF_FRED.manifest().then(function (m) {
      if (!m || !m.generatedAt || tx.textContent) return;
      const dot = document.getElementById('refresh-indicator');
      if (dot) dot.classList.add('live');
      tx.textContent = window.SF_FRED.stamp(m.generatedAt);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', render);
  } else {
    render();
  }
})();
