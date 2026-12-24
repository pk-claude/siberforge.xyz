// render.mjs -- one issue in, three editions out: the email, its plain-text twin
// and the web page. The words come from issues/<date>.mjs, the numbers from
// data.mjs, the eight cards from core.mjs.
//
// Email rules: tables and inline styles only, every figure is live text (work
// mailboxes often block pictures), every picture has alt text, under 100 KB.
import { CORE, tagOf, changeLine, miniSpec } from './core.mjs';
import { METRICS, plain, period } from './data.mjs';
import { mini, big, THEME } from './chart.mjs';

export const SITE = 'https://www.siberforge.xyz';
export const NAME = 'Siberforge Weekly';
const NOTE = 'Siberforge is a personal project. It is not affiliated with, or endorsed by, any employer or company named here. It uses public data only and is not investment advice.';
const TAG = { Normal: ['#17784a', '#e6f4ec'], Changed: ['#1a5391', '#e8f0f9'], Watch: ['#7a4f00', '#fdf1d8'], Risk: ['#b02733', '#fdecee'] };
const C = { ink: '#131a22', mute: '#56616e', line: '#dde2e8', bg: '#eef1f5', soft: '#f6f7f9', dark: '#0e1217', link: '#1a5391' };
const SANS = "'Segoe UI',Helvetica,Arial,sans-serif", SERIF = "Georgia,'Times New Roman',serif";

const esc = s => plain(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// **bold** and [text](link). Links to this site may start with a slash.
const rich = (s, link) => esc(s).replace(/\b\d\d-year\b/g, '<span style="white-space:nowrap">$&</span>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[(.+?)\]\((.+?)\)/g, (_, t, u) => link(u.startsWith('/') ? SITE + u : u, t));
const flat = s => plain(s).replace(/\*\*/g, '').replace(/\[(.+?)\]\((.+?)\)/g, (_, t, u) => `${t} (${u.startsWith('/') ? SITE + u : u})`);
export const longDate = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const dayName = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).split(', ');

// What both editions show for one of the eight.
export function cards(issue, f) {
  return CORE.map(c => {
    const now = plain(f.now(c.id)), when = period(METRICS[c.id].freq, f.get(c.id).last.date).replace(/^Wk of /, ''), change = plain(changeLine(c, f)), spec = miniSpec(c, f);
    return { ...c, now, when, change, tag: tagOf(c, f), text: issue.core[c.id], link: METRICS[c.id].page || METRICS[c.id].href, spec: { ...spec, label: `Chart: ${c.name}, ${now} in ${when}, ${change}.` } };
  });
}
export const tally = list => ['Normal', 'Changed', 'Watch', 'Risk'].map(t => [t, list.filter(c => c.tag === t).length]);
const pairs = list => list.reduce((rows, c, i) => (i % 2 ? rows[rows.length - 1].push(c) : rows.push([c]), rows), []);

// ---------------------------------------------------------------- email
export function email(issue, f) {
  const list = cards(issue, f), url = `${SITE}/weekly/${issue.date}/`, img = id => `${url}img/${id}.png`;
  const link = (u, t) => `<a href="${u}" style="color:${C.link};text-decoration:underline">${t}</a>`, r = s => rich(s, link);
  const p = (s, x = '') => `<p style="margin:0 0 14px;font:16px/1.55 ${SANS};color:${C.ink};${x}">${r(s)}</p>`;
  const h2 = (s, sub) => `<h2 style="margin:0 0 ${sub ? 4 : 14}px;font:bold 22px/1.25 ${SERIF};color:${C.ink}">${esc(s)}</h2>${sub ? `<p style="margin:0 0 16px;font:14px/1.5 ${SANS};color:${C.mute}">${r(sub)}</p>` : ''}`;
  const section = (html, bg = '#ffffff', end = 28) => `<tr><td class="pad" bgcolor="${bg}" style="background:${bg};padding:28px 32px ${end}px;border-top:1px solid ${C.line}">${html}</td></tr>`;
  const pic = (id, alt, w) => `<img src="${img(id)}" width="${w}" alt="${esc(alt)}" style="display:block;width:100%;max-width:${w}px;height:auto;border:0;font:12px/1.4 ${SANS};color:${C.mute}">`;
  const pill = t => `<span style="display:inline-block;padding:2px 8px;font:bold 12px/1.4 ${SANS};color:${TAG[t][0]};background:${TAG[t][1]};border-radius:3px">${t}</span>`;
  const card = c => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="font:bold 15px/1.3 ${SANS};color:${C.ink}">${esc(c.name)}</td><td align="right" valign="top">${pill(c.tag)}</td></tr></table>
<p style="margin:2px 0 8px;font:12px/1.4 ${SANS};color:${C.mute}">${esc(c.what)}, ${esc(c.when)}</p>
<p style="margin:0 0 8px;font:13px/1.4 ${SANS};color:${C.mute}"><b style="font-size:26px;line-height:1.2;color:${C.ink}">${c.now}</b><br>${esc(c.change)}</p>
${pic(c.id, c.spec.label, 254)}
<p style="margin:10px 0 0;font:14px/1.5 ${SANS};color:${C.ink}">${r(c.text)}</p>`;
  const row = ([a, b]) => `<p style="margin:0 0 8px;font:bold 12px/1.4 ${SANS};color:${C.mute}">${esc(a.group)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px"><tr>
<td class="col" width="50%" valign="top" style="padding:14px 16px;border:1px solid ${C.line}">${card(a)}</td>
<td class="col" width="50%" valign="top" style="padding:14px 16px;border:1px solid ${C.line}">${card(b)}</td></tr></table>`;
  const point = (x, i) => `<tr><td width="30" valign="top" style="padding:0 0 14px;font:bold 20px/1.2 ${SERIF};color:${C.link}">${i + 1}</td><td valign="top" style="padding:0 0 14px;font:16px/1.5 ${SANS};color:${C.ink}"><b>${esc(x.head)}</b> ${r(x.text)}</td></tr>`;
  const points = a => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${a.map(point).join('')}</table>`;
  const day = x => { const [w, d] = dayName(x.date); return `<tr><td width="86" valign="top" style="padding:10px 0;border-top:1px solid ${C.line};font:14px/1.45 ${SANS};color:${C.mute}">${w}<br><b style="color:${C.ink}">${d}</b></td><td valign="top" style="padding:10px 0;border-top:1px solid ${C.line};font:15px/1.5 ${SANS};color:${C.ink}"><b>${esc(x.what)}</b><br>${r(x.why)}</td></tr>`; };
  const days = a => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${a.map(day).join('')}</table>`;
  const cap = s => `<p style="margin:8px 0 18px;font:12px/1.5 ${SANS};color:${C.mute}">${r(s)}</p>`;
  const vote = (t, v) => `<td width="33%" align="center" style="border:1px solid ${C.line};background:#ffffff"><a href="${SITE}/weekly/feedback/?issue=${issue.date}&amp;r=${v}" style="display:block;padding:11px 6px;font:bold 14px/1.3 ${SANS};color:${C.link};text-decoration:none">${t}</a></td>`;

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(issue.subject)}</title>
<style>:root{color-scheme:light}@media (max-width:600px){.pad{padding:24px 18px!important}.col{display:block!important;width:auto!important}.col+.col{border-top:0!important}.col img{max-width:none!important}.h1{font-size:27px!important}}</style></head>
<body style="margin:0;padding:0;background:${C.bg}">
<div style="display:none;max-height:0;overflow:hidden">${esc(issue.preheader)}${'&#8199;&#65279;&#847; '.repeat(40)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.bg}"><tr><td align="center">
<table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:640px;background:#ffffff">
<tr><td class="pad" bgcolor="${C.dark}" style="background:${C.dark};padding:18px 32px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="font:bold 18px/1.3 ${SANS};letter-spacing:.5px"><a href="${SITE}/" style="color:#e6eaef;text-decoration:none">SIBER<span style="color:#f0707a">FORGE</span></a></td><td align="right" style="font:13px/1.4 ${SANS};color:#9aa5b3">Weekly No. ${issue.no}<br>${longDate(issue.date)}</td></tr></table></td></tr>
<tr><td class="pad" style="padding:30px 32px 26px"><h1 class="h1" style="margin:0 0 14px;font:bold 32px/1.15 ${SERIF};color:${C.ink}">${esc(issue.title)}</h1>${issue.lead.map(s => p(s, 'font-size:17px')).join('')}<p style="margin:0;font:13px/1.5 ${SANS};color:${C.mute}">${link(url, 'Read it in your browser')}</p></td></tr>
${section(h2('Last week in three points') + points(issue.week), '#ffffff', 14)}
${section(h2('Eight numbers to know', `The same eight every week. This time: ${tally(list).filter(t => t[1]).map(([t, n]) => `${n} ${t}`).join(', ')}. Fixed rules set the labels: [see them](/weekly/${issue.date}/#rules).`) + pairs(list).map(row).join(''), '#ffffff', 10)}
${section(h2(issue.aisle.title) + pic('aisle', issue.aisle.alt, 576) + cap(issue.aisle.caption) + points(issue.aisle.points), '#ffffff', 14)}
${section(`<p style="margin:0 0 6px;font:bold 13px/1.4 ${SANS};color:${C.link}">This week\u2019s deeper look</p>` + h2(issue.dive.title) + p(issue.dive.paras[0]) + pic('dive', issue.dive.alt, 576) + cap(issue.dive.caption) + issue.dive.paras.slice(1).map(s => p(s)).join('') + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:14px 18px;background:#ffffff;border-left:4px solid ${C.link};font:16px/1.5 ${SANS};color:${C.ink}"><b>The takeaway:</b> ${r(issue.dive.takeaway)}</td></tr></table>`, C.soft)}
${section(h2('The week ahead') + days(issue.ahead) + `<h2 style="margin:22px 0 12px;font:bold 18px/1.3 ${SERIF};color:${C.ink}">Further out</h2>` + days(issue.later))}
${issue.lookback ? section(h2('Last week we said') + p(issue.lookback.said) + p(issue.lookback.happened, 'margin-bottom:0')) : ''}
${section(`<p style="margin:0 0 12px;font:bold 16px/1.4 ${SANS};color:${C.ink}" align="center">Was this issue worth your time?</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${vote('Yes', 'yes')}${vote('Partly', 'partly')}${vote('No', 'no')}</tr></table><p style="margin:16px 0 0;font:14px/1.5 ${SANS};color:${C.mute}" align="center">Every number here has a live page at ${link(SITE + '/', 'siberforge.xyz')}. Know someone who would read this? ${link(SITE + '/weekly/', 'They can sign up here')}.</p>`, C.soft)}
<tr><td class="pad" style="padding:22px 32px 30px;border-top:1px solid ${C.line};font:12px/1.6 ${SANS};color:${C.mute}">Data: ${esc(sourceLine(f))}${f.sources.length ? '. Also: ' + f.sources.map(s => link(s.url, esc(s.source))).join(', ') : ''}. Data as of ${longDate(f.man.generatedAt.slice(0, 10))}.<br><br>${NOTE}<br><br>You get this because you signed up at siberforge.xyz. ${link('{{{RESEND_UNSUBSCRIBE_URL}}}', 'Unsubscribe')} | ${link('mailto:siberforge@gmail.com', 'siberforge@gmail.com')}</td></tr>
</table></td></tr></table></body></html>`;
}
const sourceLine = f => [...f.used].join(', ') + ', through FRED';

// ---------------------------------------------------------------- plain text
export function textMail(issue, f) {
  const list = cards(issue, f), rule = '-'.repeat(60), out = [];
  out.push(`${NAME} No. ${issue.no} | ${longDate(issue.date)}`, `${SITE}/weekly/${issue.date}/`, '', issue.title.toUpperCase(), '', ...issue.lead.flatMap(s => [flat(s), '']));
  const block = (t, lines) => out.push(rule, t.toUpperCase(), '', ...lines, '');
  const pts = a => a.map((x, i) => `${i + 1}. ${flat(x.head)} ${flat(x.text)}`), ds = a => a.map(x => `${dayName(x.date).join(' ')}: ${flat(x.what)}. ${flat(x.why)}`);
  block('Last week in three points', pts(issue.week));
  block('Eight numbers to know', list.flatMap(c => [`${c.name}: ${c.now}, ${c.change} [${c.tag}]`, `  ${flat(c.text)}`]));
  block(issue.aisle.title, pts(issue.aisle.points));
  block('Deeper look: ' + issue.dive.title, [...issue.dive.paras.map(flat), 'The takeaway: ' + flat(issue.dive.takeaway)]);
  block('The week ahead', ds(issue.ahead)); block('Further out', ds(issue.later));
  if (issue.lookback) block('Last week we said', [flat(issue.lookback.said), flat(issue.lookback.happened)]);
  out.push(rule, NOTE, '', 'Unsubscribe: {{{RESEND_UNSUBSCRIBE_URL}}}');
  return out.join('\n') + '\n';
}

// ---------------------------------------------------------------- web page
export function web(issue, f, prev) {
  const list = cards(issue, f), r = s => rich(s, (u, t) => `<a href="${u.replace(SITE, '')}">${t}</a>`), url = `${SITE}/weekly/${issue.date}/`;
  const pts = a => `<ol class="wk-points">${a.map(x => `<li><b>${esc(x.head)}</b> ${r(x.text)}</li>`).join('')}</ol>`;
  const ds = a => `<dl class="wk-days">${a.map(x => `<div><dt>${dayName(x.date).join(', ')}</dt><dd><b>${esc(x.what)}</b> ${r(x.why)}</dd></div>`).join('')}</dl>`;
  const fig = (spec, label, cap) => `<figure class="wk-fig">${big({ ...spec, label: plain(label), w: 700 }, THEME)}<figcaption>${r(cap)}</figcaption></figure>`;
  const card = c => `<article class="wk-card"><header><h3><a href="${c.link}">${esc(c.name)}</a></h3><span class="wk-tag" data-tag="${c.tag}">${c.tag}</span></header><p class="wk-what">${esc(c.what)}, ${esc(c.when)}</p><p class="wk-now"><b>${c.now}</b> ${esc(c.change)}</p>${mini({ ...c.spec, w: 330, h: 124 }, THEME)}<p>${r(c.text)}</p></article>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(issue.title)} | ${NAME} No. ${issue.no}</title>
<meta name="description" content="${esc(issue.preheader)}" />
<link rel="canonical" href="${url}" />
<link rel="icon" href="/favicon.ico" sizes="any" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<link rel="stylesheet" href="/lib/tokens.css" />
<link rel="stylesheet" href="/lib/layout.css" />
<link rel="stylesheet" href="/lib/desk.css" />
<link rel="stylesheet" href="/lib/page.css" />
<link rel="stylesheet" href="/weekly/weekly.css" />
<script src="/lib/theme-toggle.js"></script>
<script src="/lib/nav-config.js"></script>
<script defer src="/lib/layout.js"></script>
<script defer src="/weekly/weekly.js"></script>
</head>
<body data-section="weekly" data-page-parent="weekly-hub">
<main class="wk">
<header class="wk-head">
<p class="wk-kicker"><a href="/weekly/">${NAME}</a> No. ${issue.no} | <time datetime="${issue.date}">${longDate(issue.date)}</time></p>
<h1>${esc(issue.title)}</h1>
${issue.lead.map(s => `<p class="wk-lead">${r(s)}</p>`).join('\n')}
</header>
<section><h2>Last week in three points</h2>${pts(issue.week)}</section>
<section><h2>Eight numbers to know</h2><p class="wk-sub">The same eight every week. This time: ${tally(list).filter(t => t[1]).map(([t, n]) => `${n} ${t}`).join(', ')}. <a href="#rules">How the labels are set</a></p>
${pairs(list).map(x => `<h3 class="wk-group">${esc(x[0].group)}</h3><div class="wk-pair">${x.map(card).join('')}</div>`).join('\n')}</section>
<section><h2>${esc(issue.aisle.title)}</h2>${fig(issue.aisle.chart, issue.aisle.alt, issue.aisle.caption)}${pts(issue.aisle.points)}</section>
<section class="wk-dive"><p class="wk-kicker">This week\u2019s deeper look</p><h2>${esc(issue.dive.title)}</h2><p>${r(issue.dive.paras[0])}</p>${fig(issue.dive.chart, issue.dive.alt, issue.dive.caption)}${issue.dive.paras.slice(1).map(s => `<p>${r(s)}</p>`).join('')}<p class="wk-take"><b>The takeaway:</b> ${r(issue.dive.takeaway)}</p></section>
<section><h2>The week ahead</h2>${ds(issue.ahead)}<h3>Further out</h3>${ds(issue.later)}</section>
${issue.lookback ? `<section><h2>Last week we said</h2><p>${r(issue.lookback.said)}</p><p>${r(issue.lookback.happened)}</p></section>` : ''}
<section class="wk-signup"><h2>Get it by email, Mondays</h2><div data-weekly-signup></div></section>
<details class="sf-method-block" id="rules"><summary>How the labels are set, and where the numbers come from</summary>
<p>Fixed rules set the labels, so they mean the same thing every week. <b>Risk</b> and <b>Watch</b> come from the lines below. <b>Changed</b> means the latest move was larger than nine in ten moves of the past ten years, 2020 and 2021 left out. <b>Normal</b> is everything else.</p>
<ul>${list.map(c => `<li><b>${esc(c.name)}:</b> ${esc(c.rule)}</li>`).join('')}</ul>
<p>Data: ${esc(sourceLine(f))}${f.sources.length ? '. Also: ' + f.sources.map(s => `<a href="${s.url}">${esc(s.source)}</a>`).join(', ') : ''}. Data as of ${longDate(f.man.generatedAt.slice(0, 10))}. An issue is not changed after it goes out, so these figures can differ from the live pages.</p><p>${NOTE}</p></details>
<nav class="wk-more">${prev ? `<a href="/weekly/${prev.date}/">Previous: ${esc(prev.title)}</a>` : '<span></span>'}<a href="/weekly/">All issues</a></nav>
</main>
</body>
</html>
`;
}
