// Vercel serverless function: the newsletter. POST only, JSON in and out.
//
//   { action: 'subscribe', email }          mails a confirmation link
//   { action: 'confirm', token }            adds the address (double opt-in)
//   { action: 'feedback', issue, rating, note }   mails it to the site's mailbox
//   { action: 'send' }                      hands the latest issue to Resend
//
// Addresses live only in Resend, the email service: never in this repo, never in
// a log line. Unsubscribe links and the list itself are Resend's. The one secret
// is RESEND_API_KEY, which Vercel holds.
//
// 'send' is accepted only from this repo's weekly-send workflow on main, proven
// by GitHub's signed identity token, so there is no password to store or leak.
// It is safe to call twice: an issue that has gone out is not sent again.
import { createHash, createHmac, createPublicKey, timingSafeEqual, verify } from 'node:crypto';
import { hit } from './_guard.js';

const SITE = 'https://www.siberforge.xyz';
const FROM = 'Siberforge Weekly <weekly@siberforge.xyz>', MAILBOX = 'siberforge@gmail.com';
const SEGMENTS = { everyone: 'Siberforge Weekly', test: 'Siberforge Weekly test' };
const DAY = 86400000;

class Fail extends Error { constructor(status, message) { super(message); this.status = status; } }
const wait = msec => new Promise(r => setTimeout(r, msec));

// One retry when Resend is busy: it allows only a few requests a second. Nothing
// that writes is repeated after a server error, so no issue can go out twice.
async function resend(method, path, body, headers = {}, again = true) {
  const r = await fetch('https://api.resend.com' + path, {
    method, headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'User-Agent': 'siberforge-weekly/1', ...headers },
    body: body && JSON.stringify(body), signal: AbortSignal.timeout(8000),
  });
  if (again && (r.status === 429 || (r.status >= 500 && method === 'GET'))) { await wait(1100); return resend(method, path, body, headers, false); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Fail(502, `email service: ${data.name || r.status}`), { code: r.status });
  return data;
}

async function segment(kind) {
  const all = (await resend('GET', '/segments?limit=100')).data || [], found = all.find(s => s.name === SEGMENTS[kind]);
  return (found || await resend('POST', '/segments', { name: SEGMENTS[kind] })).id;
}
async function enlist(email, segmentId) {
  try { await resend('POST', '/contacts', { email, unsubscribed: false, segments: [{ id: segmentId }] }); }
  catch (err) { if (err.code === 401 || err.code === 403) throw err; }
  // Someone who left and comes back already exists: switch them on again.
  await resend('PATCH', `/contacts/${encodeURIComponent(email)}`, { unsubscribed: false });
  await resend('POST', `/contacts/${encodeURIComponent(email)}/segments/${segmentId}`).catch(err => { if (err.code !== 409 && err.code !== 422) throw err; });
}

// ---- confirmation link: the address and a date, signed. Nothing is stored before the click.
const sign = s => createHmac('sha256', process.env.RESEND_API_KEY).update('weekly-confirm|' + s).digest('base64url');
export const makeToken = (email, now = Date.now()) => { const s = Buffer.from(JSON.stringify([email, now + 7 * DAY])).toString('base64url'); return `${s}.${sign(s)}`; };
export function readToken(token, now = Date.now()) {
  const [s, mac] = String(token || '').split('.'), good = Buffer.from(sign(s || '')), got = Buffer.from(mac || '');
  if (!s || good.length !== got.length || !timingSafeEqual(good, got)) throw new Fail(400, 'That link is not valid. Sign up again to get a new one.');
  const [email, until] = JSON.parse(Buffer.from(s, 'base64url').toString());
  if (now > until) throw new Fail(400, 'That link has expired. Sign up again to get a new one.');
  return email;
}
export const cleanEmail = s => { const e = String(s || '').trim().toLowerCase(); return e.length <= 254 && /^[^\s@<>"',;:()[\]\\]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(e) ? e : null; };

async function subscribe({ email, website }) {
  const to = cleanEmail(email);
  if (!to) throw new Fail(400, 'That does not look like an email address.');
  if (website) return {};                                            // a hidden field only bots fill in
  const link = `${SITE}/weekly/confirm/#${makeToken(to)}`, font = "font-family:'Segoe UI',Helvetica,Arial,sans-serif;color:#131a22";
  await resend('POST', '/emails', {
    from: FROM, to: [to], reply_to: MAILBOX, subject: 'Confirm your sign-up to Siberforge Weekly',
    text: `Press the link to start getting Siberforge Weekly, every Monday morning:\n\n${link}\n\nThe link works for seven days. If you did not ask for this, ignore it and nothing will be sent.\n`,
    html: `<div style="max-width:520px;margin:0 auto;padding:28px 18px;${font}"><p style="font-size:18px;font-weight:bold;margin:0 0 14px">One step left</p><p style="font-size:16px;line-height:1.5;margin:0 0 20px">Confirm this address and Siberforge Weekly will arrive every Monday morning.</p><p style="margin:0 0 22px"><a href="${link}" style="display:inline-block;padding:12px 22px;background:#1a5391;color:#ffffff;font-size:16px;font-weight:bold;text-decoration:none;border-radius:4px">Confirm my address</a></p><p style="font-size:13px;line-height:1.5;color:#56616e;margin:0">The link works for seven days. If you did not ask for this, ignore it and nothing will be sent.</p></div>`,
  }, { 'Idempotency-Key': 'confirm-' + createHash('sha256').update(to + new Date().toISOString().slice(0, 13)).digest('hex').slice(0, 40) })
    // A second request within the hour carries a new link under the same key: the first email still stands.
    .catch(err => { if (err.code === 429) throw new Fail(429, 'Sign-ups are full for today. Try again tomorrow, or write to siberforge@gmail.com.'); if (err.code !== 409) throw err; });
  return {};
}

async function confirm({ token }) { await enlist(readToken(token), await segment('everyone')); return {}; }

async function feedback({ issue, rating, note }) {
  if (!/^\d{4}-\d\d-\d\d$/.test(issue || '') || !['yes', 'partly', 'no'].includes(rating)) throw new Fail(400, 'Open this page from the link in the email.');
  await resend('POST', '/emails', { from: FROM, to: [MAILBOX], subject: `[Weekly feedback] ${issue}: ${rating}`, text: String(note || '').slice(0, 1500) || '(no comment)' });
  return {};
}

// ---- who may send
const part = s => JSON.parse(Buffer.from(s, 'base64url').toString());
export function checkIdentity(token, keys, now = Date.now()) {
  const [h, p, s] = String(token || '').split('.'); if (!s) throw new Fail(401, 'no identity token');
  const head = part(h), claims = part(p), jwk = keys.find(k => k.kid === head.kid);
  if (head.alg !== 'RS256' || !jwk || !verify('RSA-SHA256', Buffer.from(`${h}.${p}`), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(s, 'base64url'))) throw new Fail(401, 'identity token is not from GitHub');
  const want = { iss: 'https://token.actions.githubusercontent.com', aud: 'siberforge-weekly', repository: 'pk-claude/siberforge.xyz', ref: 'refs/heads/main', workflow_ref: 'pk-claude/siberforge.xyz/.github/workflows/weekly-send.yml@refs/heads/main' };
  for (const [k, v] of Object.entries(want)) if (claims[k] !== v) throw new Fail(403, `identity token has the wrong ${k}`);
  if (!(now < claims.exp * 1000)) throw new Fail(401, 'identity token has expired');
}

// 7:30 in the morning in New York on that date, as a UTC time.
export function sendTime(date) {
  const noon = new Date(`${date}T12:00:00Z`), ny = Number(noon.toLocaleString('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/New_York' }));
  return new Date(Date.parse(`${date}T07:30:00Z`) + (12 - ny) * 3600000);
}

async function send(req) {
  const keys = (await (await fetch('https://token.actions.githubusercontent.com/.well-known/jwks', { signal: AbortSignal.timeout(5000) })).json()).keys;
  checkIdentity(String(req.headers.authorization || '').replace(/^Bearer /, ''), keys);
  const get = async p => { const r = await fetch(`${SITE}/weekly/${p}`, { cache: 'no-store', signal: AbortSignal.timeout(5000) }); if (!r.ok) throw new Fail(502, `${p}: ${r.status}`); return r.text(); };
  const issue = JSON.parse(await get('latest.json')), kind = issue.audience === 'everyone' ? 'everyone' : 'test';
  if (!/^\d{4}-\d\d-\d\d$/.test(issue.date)) throw new Fail(500, 'latest.json has no date');
  const at = sendTime(issue.date), now = Date.now();
  // Readers never get an old issue: after Monday noon it is too late for this one.
  if (kind === 'everyone' && now > at.getTime() + 4.5 * 3600000) return { status: 'too late', issue: issue.date };
  const [html, text] = await Promise.all([get(`${issue.date}/email.html`), get(`${issue.date}/email.txt`)]);
  if (!html.includes('{{{RESEND_UNSUBSCRIBE_URL}}}')) throw new Fail(500, 'the email has no unsubscribe link');
  const name = kind === 'everyone' ? `Weekly ${issue.date}` : `Weekly ${issue.date} test ${createHash('sha256').update(html).digest('hex').slice(0, 8)}`;
  const old = ((await resend('GET', '/broadcasts?limit=100')).data || []).find(b => b.name === name && b.status !== 'draft');
  if (old) return { status: 'already ' + old.status, issue: issue.date, audience: kind };
  const segmentId = await segment(kind);
  if (kind === 'test') await enlist(MAILBOX, segmentId);
  const later = kind === 'everyone' && at.getTime() > now + 60000;
  await resend('POST', '/broadcasts', { name, segment_id: segmentId, from: FROM, reply_to: MAILBOX, subject: (kind === 'test' ? '[Test] ' : '') + issue.subject, preview_text: issue.preheader, html, text, send: true, ...(later ? { scheduled_at: at.toISOString() } : {}) });
  return { status: later ? `scheduled for ${at.toISOString()}` : 'sent', issue: issue.date, audience: kind };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const body = req.body && typeof req.body === 'object' ? req.body : {}, act = { subscribe, confirm, feedback }[body.action];
  try {
    if (!process.env.RESEND_API_KEY) throw new Fail(503, 'Sign-up is not open yet. Write to siberforge@gmail.com to be added.');
    if (body.action === 'send') return res.status(200).json({ ok: true, ...(await send(req)) });
    if (!act) throw new Fail(400, 'unknown action');
    if (!hit(req, 30).ok)                                             // an office shares one address
      throw new Fail(429, 'Too many tries. Wait a minute, then try again.');
    return res.status(200).json({ ok: true, ...(await act(body)) });
  } catch (err) {
    console.error('weekly', body.action, err.message);                // never the address
    return res.status(err.status || 500).json({ error: err.status && (err.status < 500 || err.status === 503) ? err.message : 'Something went wrong on our side. Try again in a minute, or write to siberforge@gmail.com.', ...(body.action === 'send' ? { detail: err.message } : {}) });
  }
}
