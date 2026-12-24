// The newsletter: the copy checks refuse what they should, the endpoint adds
// nobody without a signed link and sends for nobody but our own workflow, and
// published issues are complete.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createSign, generateKeyPairSync } from 'node:crypto';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';

const R = process.cwd(), errors = [];
const t = async (l, f) => { try { await f(); console.log('  PASS', l); } catch (e) { console.log('  FAIL', l, '--', e.message); errors.push(l); } };
const is = (a, b, m = '') => { if (a !== b) throw new Error(`${m} got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
const throwsWith = (f, re) => { try { f(); } catch (e) { if (re.test(e.message)) return; throw new Error('wrong error: ' + e.message); } throw new Error('did not throw'); };

// ---- copy checks, on a made-up issue
const { facts } = await import('../weekly/data.mjs'), { CORE, tagOf } = await import('../weekly/core.mjs');
const { email, textMail, web } = await import('../weekly/render.mjs'), { check } = await import('../weekly/check.mjs');
const f = await facts('2027-01-04');
const issue = () => ({
  no: 1, date: '2027-01-04', subject: 'A test', preheader: 'A test.', title: 'A test', lead: [`Unemployment is ${f.now('unrate')}.`],
  week: [1, 2, 3].map(() => ({ head: 'One thing.', text: 'It happened last week.' })), core: Object.fromEntries(CORE.map(c => [c.id, 'Nothing unusual here.'])),
  aisle: { title: 'Homes', alt: 'Chart: homes.', caption: 'Source: Census Bureau.', points: [1, 2, 3].map(() => ({ head: 'One thing.', text: 'People paint before they sell.' })), chart: { from: '2020-01-01', panels: [{ f: String, series: [{ name: 'a', data: f.series('stores') }] }] } },
  dive: { topic: 'test', title: 'Why', alt: 'Chart: why.', caption: 'Source: BLS.', takeaway: 'it depends on hiring.', paras: ['A short paragraph about hiring.'], chart: { from: '2020-01-01', panels: [{ f: String, series: [{ name: 'a', data: f.series('unrate') }] }] } },
  ahead: [{ date: '2027-01-05', what: 'Job openings', why: 'How many jobs are open.' }, { date: '2027-01-08', what: 'Jobs report', why: 'Hiring in December.' }],
  later: [{ date: '2027-01-13', what: 'Consumer prices', why: 'Inflation in December.' }, { date: '2027-01-27', what: 'Fed decision', why: 'Rates.' }],
});
const run = (change, extra = {}) => { const i = issue(); change?.(i); return check(i, { html: email(i, f), text: textMail(i, f), manifestAt: '2027-01-03T12:00:00Z', ...extra }).problems.join(' | '); };
const refuses = (l, change, re, extra) => t('refuses ' + l, () => { const p = run(change, extra); if (!re.test(p)) throw new Error('said: ' + (p || 'nothing')); });

await t('a clean issue passes', () => is(run(), ''));
await refuses('a number typed by hand', i => { i.lead[0] = 'Unemployment is 4.0%.'; }, /typed by hand/);
await refuses('an untested comparison', i => { i.lead[0] = 'Rates are the highest in years.'; }, /needs f\.claim/);
await refuses('an em dash', i => { i.lead[0] = 'Rates rose \u2014 again.'; }, /dash/);
await refuses('hype', i => { i.lead[0] = 'Rates are soaring.'; }, /hype/);
await refuses('advice', i => { i.lead[0] = 'You should buy bonds.'; }, /advice/);
await refuses('a used topic', null, /was used on/, { past: [{ no: 1, date: '2026-12-28', topic: 'test' }] });
await refuses('stale data', null, /too old/, { manifestAt: '2026-12-30T12:00:00Z' });
await refuses('a date outside the week', i => { i.ahead[1].date = '2027-01-12'; }, /outside/);
await refuses('a missing card', i => { delete i.core.spx; }, /core spx: is empty/);
await t('a false claim stops the build', () => throwsWith(() => f.claim('the highest ever', false), /no longer supports/));
await t('every label is one of the four words', () => { for (const c of CORE) if (!['Normal', 'Changed', 'Watch', 'Risk'].includes(tagOf(c, f))) throw new Error(c.id); });
await t('web edition names all eight and explains their labels', () => { const d = new JSDOM(web(issue(), f)).window.document; is(d.querySelectorAll('.wk-card').length, 8); is(d.querySelectorAll('#rules li').length, 8); is(new Set([...d.querySelectorAll('clipPath')].map(x => x.id)).size, 2, 'plot ids'); });

// ---- the endpoint, with the network replaced
process.env.RESEND_API_KEY = 'test-key';
const { default: handler, makeToken, readToken, checkIdentity, sendTime } = await import('../../api/weekly.js');
const mkRes = () => ({ headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(o) { this.body = o; return this; } });
let ip = 0; const call = async (body, headers = {}) => { const res = mkRes(); const log = console.error; console.error = () => {}; await handler({ method: 'POST', headers: { 'x-forwarded-for': '10.0.0.' + ++ip, ...headers }, body }, res); console.error = log; return res; };
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 }), keys = [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1' }];
const good = { iss: 'https://token.actions.githubusercontent.com', aud: 'siberforge-weekly', repository: 'pk-claude/siberforge.xyz', ref: 'refs/heads/main', workflow_ref: 'pk-claude/siberforge.xyz/.github/workflows/weekly-send.yml@refs/heads/main', exp: Date.now() / 1000 + 300 };
const idToken = (claims, key = privateKey) => { const s = [{ alg: 'RS256', kid: 'k1' }, claims].map(o => Buffer.from(JSON.stringify(o)).toString('base64url')).join('.'); return s + '.' + createSign('RSA-SHA256').update(s).sign(key, 'base64url'); };
let sent = [], live = {}, broadcasts = [];
globalThis.fetch = async (url, o = {}) => {
  const u = String(url), m = o.method || 'GET', ok = (b, status = 200) => ({ ok: status < 400, status, json: async () => b, text: async () => (typeof b === 'string' ? b : JSON.stringify(b)) });
  if (u.endsWith('/.well-known/jwks')) return ok({ keys });
  if (u.startsWith('https://www.siberforge.xyz/weekly/')) return u.endsWith('latest.json') ? ok(live) : ok('<p>hello</p>{{{RESEND_UNSUBSCRIBE_URL}}}');
  if (!u.startsWith('https://api.resend.com')) throw new Error('unexpected request to ' + u);
  const p = u.slice(22); if (m !== 'GET') sent.push({ m, p, body: o.body && JSON.parse(o.body) });
  if (p.startsWith('/segments')) return ok(m === 'GET' ? { data: [{ id: 'all', name: 'Siberforge Weekly' }] } : { id: 'new' });
  if (p.startsWith('/broadcasts')) { if (m === 'GET') return ok({ data: broadcasts }); const b = JSON.parse(o.body); broadcasts.push({ name: b.name, status: b.scheduled_at ? 'queued' : 'sent' }); return ok({ id: 'b' }); }
  return ok({ id: 'x' });
};

await t('sign-up only mails a link, it adds nobody', async () => { sent = []; const r = await call({ action: 'subscribe', email: 'Reader@Example.com' }); is(r.code, 200); is(sent.length, 1); is(sent[0].p, '/emails'); is(sent[0].body.to[0], 'reader@example.com'); });
await t('a bot that fills the hidden field gets no mail', async () => { sent = []; is((await call({ action: 'subscribe', email: 'a@b.co', website: 'x' })).code, 200); is(sent.length, 0); });
await t('nonsense is not an address', async () => is((await call({ action: 'subscribe', email: 'nope' })).code, 400));
await t('the signed link adds that address', async () => { sent = []; is((await call({ action: 'confirm', token: makeToken('reader@example.com') })).code, 200); is(sent[0].p, '/contacts'); is(sent[0].body.email, 'reader@example.com'); is(sent[0].body.segments[0].id, 'all'); });
await t('a changed or old link does not', () => { const k = makeToken('a@b.co'), [, mac] = k.split('.'); throwsWith(() => readToken(Buffer.from('["evil@b.co",9999999999999]').toString('base64url') + '.' + mac), /not valid/); throwsWith(() => readToken(k, Date.now() + 8 * 86400000), /expired/); });
await t('only our workflow on main may send', () => {
  checkIdentity(idToken(good), keys);
  for (const [k, v] of [['repository', 'evil/repo'], ['ref', 'refs/heads/x'], ['aud', 'other'], ['workflow_ref', 'pk-claude/siberforge.xyz/.github/workflows/ci.yml@refs/heads/main']]) throwsWith(() => checkIdentity(idToken({ ...good, [k]: v }), keys), new RegExp('wrong ' + k));
  throwsWith(() => checkIdentity(idToken({ ...good, exp: 1 }), keys), /expired/);
  throwsWith(() => checkIdentity(idToken(good, generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey), keys), /not from GitHub/);
});
await t('a stranger cannot send', async () => { sent = []; is((await call({ action: 'send' })).code, 401); is(sent.length, 0); });
const auth = { authorization: 'Bearer ' + idToken(good) }, day = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
await t('an issue is scheduled for 7:30 once, and never twice', async () => {
  live = { date: day(2), subject: 'S', preheader: 'P', audience: 'everyone' }; sent = []; broadcasts = [];
  const a = await call({ action: 'send' }, auth), b = await call({ action: 'send' }, auth);
  if (!/^scheduled for/.test(a.body.status)) throw new Error(JSON.stringify(a.body)); is(b.body.status, 'already queued'); is(sent.filter(s => s.p === '/broadcasts').length, 1); is(sent[0].body.segment_id, 'all'); is(sent[0].body.scheduled_at, sendTime(day(2)).toISOString());
});
await t('an old issue is not sent', async () => { live.date = day(-3); sent = []; is((await call({ action: 'send' }, auth)).body.status, 'too late'); is(sent.length, 0); });
await t('test mode reaches the site mailbox only', async () => { live.audience = 'test'; sent = []; broadcasts = []; const r = await call({ action: 'send' }, auth); is(r.body.audience, 'test'); const b = sent.find(s => s.p === '/broadcasts').body; is(b.segment_id, 'new'); if (!b.subject.startsWith('[Test]')) throw new Error(b.subject); is(sent.find(s => s.p === '/contacts').body.email, 'siberforge@gmail.com'); });
await t('7:30 in New York, winter and summer', () => { is(sendTime('2027-01-04').toISOString(), '2027-01-04T12:30:00.000Z'); is(sendTime('2027-07-05').toISOString(), '2027-07-05T11:30:00.000Z'); });
await t('without the email service it says so and does nothing', async () => { delete process.env.RESEND_API_KEY; const r = await call({ action: 'subscribe', email: 'a@b.co' }); is(r.code, 503); });

// ---- what is published
const issues = JSON.parse(readFileSync(join(R, 'weekly/issues.json'), 'utf8'));
await t('every listed issue is complete', () => { for (const i of issues) for (const x of ['index.html', 'email.html', 'email.txt', 'img/dive.png', 'img/aisle.png', ...CORE.map(c => `img/${c.id}.png`)]) if (!existsSync(join(R, 'weekly', i.date, x))) throw new Error(`${i.date}/${x}`); });
await t('no email address but the site\u2019s own is in the newsletter files', () => {
  const walk = d => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : /\.(png)$/.test(n) ? [] : [p]; });
  for (const p of [...walk(join(R, 'weekly')), ...walk(join(R, 'scripts/weekly')), ...walk(join(R, 'docs/weekly'))]) for (const a of readFileSync(p, 'utf8').match(/[\w.+-]+@[\w-]+\.[a-z]{2,}/gi) || []) if (!['siberforge@gmail.com', 'you@example.com'].includes(a)) throw new Error(`${a} in ${p}`);
});
await t('sign-up box: bad address is caught, good one is answered', async () => {
  const dom = new JSDOM(`<style>${readFileSync(join(R, 'weekly/weekly.css'), 'utf8')}</style><div data-weekly-signup></div>`, { runScripts: 'outside-only', url: 'https://www.siberforge.xyz/weekly/' }), w = dom.window; let asked = 0;
  w.fetch = async () => { asked++; return { ok: true, json: async () => ({ ok: true }) }; };
  w.eval(readFileSync(join(R, 'weekly/weekly.js'), 'utf8'));
  const form = w.document.querySelector('form'), go = async v => { form.elements.email.value = v; form.dispatchEvent(new w.Event('submit', { cancelable: true })); await new Promise(r => setTimeout(r, 10)); };
  await go('nope'); is(asked, 0); await go('a@b.co'); is(asked, 1); is(w.getComputedStyle(form).display, 'none', 'form after sign-up'); if (!/Check your inbox/.test(w.document.querySelector('.wk-said').textContent)) throw new Error('no answer shown');
});
console.log(errors.length ? `${errors.length} newsletter failure(s)` : 'newsletter: all passed.');
process.exit(errors.length ? 1 : 0);
