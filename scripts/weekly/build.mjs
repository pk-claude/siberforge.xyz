// build.mjs -- turns one issue file into everything that is published.
//
//   node scripts/weekly/build.mjs 2026-12-28            check, then write
//   node scripts/weekly/build.mjs 2026-12-28 --draft    write even with problems, outside the site
//
// Writes weekly/<date>/ (index.html, email.html, email.txt, img/), adds the issue
// to weekly/issues.json, points weekly/latest.json at it and rebuilds the list on
// weekly/index.html. An issue whose date has passed is never rebuilt.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { ROOT } from '../lib/fred-local.mjs';
import { facts, plain } from './data.mjs';
import { mini, big, png } from './chart.mjs';
import { cards, email, textMail, web, tally, longDate } from './render.mjs';
import { check } from './check.mjs';

const [date, ...flags] = process.argv.slice(2), draft = flags.includes('--draft');
if (!/^\d{4}-\d\d-\d\d$/.test(date || '')) { console.error('usage: node scripts/weekly/build.mjs YYYY-MM-DD [--draft]'); process.exit(2); }
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
if (!draft && date < today) { console.error(`${date} has passed. A published issue is not changed.`); process.exit(1); }

const read = (p, or) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : or), json = (p, o) => fs.writeFileSync(p, JSON.stringify(o, null, 2) + '\n');
const DIR = path.join(ROOT, 'weekly'), file = path.join(ROOT, 'scripts', 'weekly', 'issues', `${date}.mjs`);
const f = await facts(date), issue = (await import(pathToFileURL(file).href)).default(f);
if (issue.date !== date) throw new Error(`${file} says ${issue.date}`);

const all = read(path.join(DIR, 'issues.json'), []), past = all.filter(p => p.date < date);
const html = email(issue, f), text = textMail(issue, f), list = cards(issue, f);
const result = check(issue, { html, text, manifestAt: f.man.generatedAt, past });
console.log(`No. ${issue.no}, ${date}: ${result.words} words, school grade ${result.grade}, email ${Math.round(Buffer.byteLength(html) / 1024)} KB, ${tally(list).map(([t, n]) => `${n} ${t}`).join(', ')}`);
if (result.problems.length) { console.log(result.problems.map(p => '  PROBLEM ' + p).join('\n')); if (!draft) process.exit(1); }

const out = draft ? path.join(ROOT, 'node_modules', '.weekly-draft', date) : path.join(DIR, date);
fs.mkdirSync(path.join(out, 'img'), { recursive: true });
const pic = (id, svg, w, bg) => fs.writeFileSync(path.join(out, 'img', `${id}.png`), png(svg, w, bg));
for (const c of list) pic(c.id, mini(c.spec), 264);
pic('aisle', big({ ...issue.aisle.chart, label: plain(issue.aisle.alt) }), 592);
pic('dive', big({ ...issue.dive.chart, label: plain(issue.dive.alt) }), 592, '#f6f7f9');
fs.writeFileSync(path.join(out, 'email.html'), html);
fs.writeFileSync(path.join(out, 'email.txt'), text);
fs.writeFileSync(path.join(out, 'index.html'), web(issue, f, past[past.length - 1]));

if (!draft) {
  const row = { no: issue.no, date, title: plain(issue.title), topic: issue.dive.topic, deeper: plain(issue.dive.title), words: result.words, grade: result.grade, labels: Object.fromEntries(list.map(c => [c.id, c.tag])) };
  const issues = [...past, row]; json(path.join(DIR, 'issues.json'), issues);
  json(path.join(DIR, 'latest.json'), { date, no: issue.no, subject: plain(issue.subject), preheader: plain(issue.preheader), audience: read(path.join(ROOT, 'scripts', 'weekly', 'settings.json')).audience });
  const home = path.join(DIR, 'index.html'), items = issues.slice().reverse().map(p => `<li><a href="/weekly/${p.date}/"><b>${p.title.replace(/&/g, '&amp;')}</b></a><span>No. ${p.no} | ${longDate(p.date)}</span><span>Deeper look: ${p.deeper.replace(/&/g, '&amp;')}</span></li>`).join('\n');
  fs.writeFileSync(home, fs.readFileSync(home, 'utf8').replace(/(<!-- issues -->)[\s\S]*?(<!-- \/issues -->)/, `$1\n${items}\n$2`));
}
if (!draft) execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'gen-sitemap.mjs')], { stdio: 'inherit' });
console.log('written to ' + path.relative(ROOT, out));
