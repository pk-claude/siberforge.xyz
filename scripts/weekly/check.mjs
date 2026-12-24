// check.mjs -- what an issue must pass before it can be published. Returns
// { problems, words, grade }. Any problem stops the build.
import { CORE } from './core.mjs';
import { OPEN, CLOSE, plain, addDays } from './data.mjs';

const MARKED = new RegExp(`${OPEN}[^${CLOSE}]*${CLOSE}`, 'g');
// Digits that are names or calendar years, not data.
const NAMES = /\b(30-year|10-year|S&P 500|(19[5-9]|20[0-4])\ds?)\b|goal is 2%/g;
const COMPARE = /\b(highest|lowest|slowest|fastest|largest|smallest|biggest|strongest|weakest|worst|best|record|all-time|unprecedented)\b/i;
const HYPE = /\b(soar\w*|plung\w*|skyrocket\w*|crash\w*|collaps\w*|surg\w+|plummet\w*|meltdown|bloodbath|shocking|stunning|amazing|incredible|game.chang\w*|unleash\w*|dive in|buckle up|perfect storm|navigat\w+|landscape|headwinds?|tailwinds?|robust|resilien\w+)\b/i;
const JARGON = /\b(basis points?|bps|hawkish|dovish|yoy|y\/y|saar|annualized|seasonally adjusted|quantitative|terminal rate|soft landing|print)\b/i;
const ADVICE = /\b(you should (buy|sell|invest|refinance|lock)|buy (stocks|bonds|shares)|sell (stocks|bonds|shares)|refinance now|lock in (a|your) rate|good time to (buy|sell|invest))\b/i;
const ODD = /[\u2010-\u2015]|--|!|[\u2190-\u2BFF]|[\u{1F000}-\u{1FFFF}]/u;

const words = s => plain(s).replace(/\*\*|\]\([^)]*\)|\[/g, ' ').split(/\s+/).filter(w => /[a-z0-9]/i.test(w));
const syllables = w => { w = w.toLowerCase().replace(/[^a-z]/g, ''); return w ? Math.max(1, (w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '').match(/[aeiouy]{1,2}/g) || []).length) : 1; };
// Flesch-Kincaid school grade: 8 is a plain newspaper, 12 is a trade journal.
function gradeOf(texts) {
  const sentences = texts.flatMap(t => plain(t).replace(/(\d)\.(\d)/g, '$1$2').split(/[.?!:](?:\s|$)/)).filter(s => words(s).length > 2), w = sentences.flatMap(words);
  return 0.39 * (w.length / sentences.length) + 11.8 * (w.reduce((n, x) => n + syllables(x), 0) / w.length) - 15.59;
}

export function copyOf(issue) {
  const out = [], add = (where, s, max) => out.push({ where, s, max });
  add('subject', issue.subject); add('preheader', issue.preheader, 22); add('title', issue.title, 12);
  issue.lead.forEach((s, i) => add(`lead ${i + 1}`, s, 50));
  issue.week.forEach((x, i) => add(`week ${i + 1}`, `${x.head} ${x.text}`, 50));
  for (const c of CORE) add(`core ${c.id}`, issue.core[c.id] || '', 32);
  add('aisle title', issue.aisle.title, 12); add('aisle caption', issue.aisle.caption, 40); add('aisle alt', issue.aisle.alt);
  issue.aisle.points.forEach((x, i) => add(`aisle ${i + 1}`, `${x.head} ${x.text}`, 50));
  add('dive title', issue.dive.title, 14); add('dive caption', issue.dive.caption, 40); add('dive alt', issue.dive.alt); add('dive takeaway', issue.dive.takeaway, 35);
  issue.dive.paras.forEach((s, i) => add(`dive ${i + 1}`, s, 70));
  [...issue.ahead, ...issue.later].forEach(x => add(`date ${x.date}`, `${x.what}. ${x.why}`, 32));
  for (const k of ['aisle', 'dive']) for (const p of issue[k].chart.panels) { if (p.title) add(`${k} chart title`, p.title); for (const n of p.notes || []) add(`${k} chart note`, n.text.replace('\n', ' ')); }
  if (issue.lookback) { add('lookback said', issue.lookback.said, 40); add('lookback happened', issue.lookback.happened, 50); }
  return out;
}

export function check(issue, { html, text, manifestAt, past = [] }) {
  const problems = [], bad = (where, why) => problems.push(`${where}: ${why}`), copy = copyOf(issue);

  for (const { where, s, max } of copy) {
    if (!s) { bad(where, 'is empty'); continue; }
    const own = s.replace(MARKED, ' ').replace(/\]\([^)]*\)/g, ' ').replace(NAMES, ' ');
    if (/\d/.test(own)) bad(where, `number typed by hand: "${own.match(/\S*\d\S*/)[0]}"`);
    if (COMPARE.test(own)) bad(where, `"${own.match(COMPARE)[0]}" needs f.claim() or f.cite()`);
    for (const [re, why] of [[HYPE, 'hype or stock phrase'], [JARGON, 'jargon'], [ADVICE, 'reads as advice'], [ODD, 'dash, exclamation mark or symbol']]) { const m = plain(s).match(re); if (m) bad(where, `${why}: "${m[0]}"`); }
    if (max && words(s).length > max) bad(where, `${words(s).length} words, limit ${max}`);
  }
  if (plain(issue.subject).length > 60) bad('subject', 'over 60 characters');

  const total = copy.filter(c => !/alt|subject|preheader|chart/.test(c.where)).reduce((n, c) => n + words(c.s).length, 0);
  if (total > 900) bad('issue', `${total} words, limit 900`);
  const grade = gradeOf(copy.filter(c => /lead|week|core|aisle \d|dive \d|date|takeaway/.test(c.where)).map(c => c.s));
  if (grade > 9) bad('issue', `reads at school grade ${grade.toFixed(1)}, limit 9`);

  if (issue.week.length !== 3) bad('week', 'needs three items');
  if (issue.aisle.points.length !== 3) bad('aisle', 'needs three points');
  const day = iso => new Date(iso + 'T00:00:00Z').getUTCDay();
  if (day(issue.date) !== 1) bad('date', 'is not a Monday');
  const span = (list, name, from, to, lo, hi) => {
    if (list.length < lo || list.length > hi) bad(name, `needs ${lo} to ${hi} dates`);
    list.forEach((x, i) => { if (x.date < from || x.date > to) bad(name, `${x.date} is outside ${from} to ${to}`); if ([0, 6].includes(day(x.date))) bad(name, `${x.date} is a weekend`); if (i && x.date < list[i - 1].date) bad(name, 'is out of order'); });
  };
  span(issue.ahead, 'the week ahead', issue.date, addDays(issue.date, 6), 2, 5);
  span(issue.later, 'further out', addDays(issue.date, 7), addDays(issue.date, 60), 2, 4);

  const before = past.filter(p => p.date < issue.date), same = before.find(p => p.topic === issue.dive.topic);
  if (same) bad('dive', `topic "${issue.dive.topic}" was used on ${same.date}`);
  if (issue.no !== before.length + 1) bad('no', `should be ${before.length + 1}`);
  if (before.length && !issue.lookback) bad('lookback', 'is missing: say what last week\u2019s issue got right or wrong');
  if (manifestAt.slice(0, 10) < addDays(issue.date, -2)) bad('data', `snapshot is from ${manifestAt}, too old for ${issue.date}`);

  for (const [name, s] of [['email', html], ['text', text]]) { const m = s.match(/undefined|NaN|\[object|[\u0001\u0002]/); if (m) bad(name, `contains ${JSON.stringify(m[0])}`); if (!s.includes('{{{RESEND_UNSUBSCRIBE_URL}}}')) bad(name, 'has no unsubscribe link'); }
  if (Buffer.byteLength(html) > 100000) bad('email', `${Buffer.byteLength(html)} bytes: Gmail cuts messages at about 102,000`);
  if (/<img(?![^>]*alt="[^"]+")/.test(html)) bad('email', 'a picture has no alt text');
  return { problems, words: total, grade: Number(grade.toFixed(1)) };
}
