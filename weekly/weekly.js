// weekly.js -- the newsletter's three small forms: sign up (any element with
// data-weekly-signup), confirm an address, rate an issue. All talk to /api/weekly.
(function () {
  'use strict';
  const $ = (s, el) => (el || document).querySelector(s);
  const DOWN = 'Something went wrong on our side. Try again in a minute, or write to siberforge@gmail.com.';

  async function post(body) {
    try {
      const r = await fetch('/api/weekly', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json();
      return r.ok ? null : d.error || DOWN;
    } catch (e) { return DOWN; }
  }
  function say(el, text) { el.textContent = text; el.hidden = false; }

  document.querySelectorAll('[data-weekly-signup]').forEach(function (box) {
    box.className = 'wk-box';
    box.innerHTML = '<p class="wk-said" role="status" hidden></p><form class="wk-form" novalidate>' +
      '<input type="email" name="email" autocomplete="email" placeholder="you@example.com" aria-label="Email address" required>' +
      '<input class="wk-trap" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<button class="wk-btn" type="submit">Sign up</button></form>' +
      '<p class="wk-fine">Free, one email a week. Your address is used for this and nothing else, and every issue has an unsubscribe link.</p>';
    const form = $('form', box), said = $('.wk-said', box), btn = $('button', box);
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      const email = form.elements.email.value.trim();
      if (!form.elements.email.checkValidity() || !email) { say(said, 'That does not look like an email address.'); form.elements.email.focus(); return; }
      btn.disabled = true;
      const err = await post({ action: 'subscribe', email: email, website: form.elements.website.value });
      btn.disabled = false;
      if (err) { say(said, err); return; }
      form.hidden = true;
      say(said, 'Check your inbox: we sent a link to ' + email + '. Press it to finish. If it is not there in a few minutes, look in the junk folder.');
    });
  });

  // The link in the confirmation email. A button, because mail scanners open links on their own.
  const confirm = $('#wk-confirm');
  if (confirm) {
    const said = $('.wk-said', confirm), btn = $('button', confirm), token = location.hash.slice(1);
    if (!token) { say(said, 'Open this page from the link in your confirmation email.'); btn.hidden = true; }
    btn.addEventListener('click', async function () {
      btn.disabled = true;
      const err = await post({ action: 'confirm', token: token });
      btn.disabled = false;
      if (err) { say(said, err); return; }
      btn.hidden = true; history.replaceState(null, '', location.pathname);
      $('h1').textContent = 'You are on the list';
      say(said, 'The next issue arrives Monday at 7:30 in the morning, Eastern time.');
    });
  }

  // The Yes / Partly / No links under each issue.
  const rate = $('#wk-rate');
  if (rate) {
    const q = new URLSearchParams(location.search), said = $('.wk-said', rate.parentNode), pick = $('input[value="' + (/^(yes|partly|no)$/.test(q.get('r')) ? q.get('r') : 'yes') + '"]', rate);
    if (q.get('r')) pick.checked = true;
    rate.addEventListener('submit', async function (e) {
      e.preventDefault();
      const chosen = $('input:checked', rate), btn = $('button', rate);
      if (!chosen) { say(said, 'Pick one of the three first.'); return; }
      btn.disabled = true;
      const err = await post({ action: 'feedback', issue: q.get('issue') || rate.dataset.issue, rating: chosen.value, note: rate.elements.note.value });
      btn.disabled = false;
      if (err) { say(said, err); return; }
      rate.hidden = true; say(said, 'Thank you. Every answer is read.');
    });
  }
})();
