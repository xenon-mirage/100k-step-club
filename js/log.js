/* ========================================================
   100K STEP CLUB — LOG MY STEPS
   Turns what somebody types on /log into an email to Graeme.
   The site saves nothing: their own mail app sends it, with
   the screenshot. The top half has no page in it, so the
   tests in tests/log.test.js can run it.
   ======================================================== */

(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.StepLog = api; if (root.document) api.start(root.document); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var TO = 'graeme@100kstepclub.com';
  var MOST = 300000;                       // past this, somebody's leaned on a key
  var TIERS = [
    { steps: 100000, key: '100K', name: 'Beat Midnight', look: 'w' },
    { steps: 75000,  key: '75K',  name: 'Enter Night',   look: 'p' },
    { steps: 50000,  key: '50K',  name: 'Heating Up',    look: 'o' },
    { steps: 35000,  key: '35K',  name: 'Realizing',     look: 'e' },
    { steps: 25000,  key: '25K',  name: 'In The Flow',   look: 'b' },
    { steps: 10000,  key: '10K',  name: 'First Light',   look: 'g' }
  ];

  function num(n) { return Number(n).toLocaleString('en-US'); }

  // Some keyboards type ２１４８０ or ٢١٤٨٠. Those are digits too: full-width, Arabic, Persian, Hindi, Bengali.
  var ZEROS = [0xff10, 0x0660, 0x06f0, 0x0966, 0x09e6];
  function plainDigits(text) {
    return String(text == null ? '' : text).replace(/[\uff10-\uff19\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u09e6-\u09ef]/g, function (d) {
      var at = d.charCodeAt(0);
      return String(at - ZEROS.filter(function (zero) { return at >= zero && at <= zero + 9; })[0]);
    });
  }

  // "21,480", "21 480" and "21480 steps" are all 21,480. Nothing else counts as a number.
  function readSteps(text) {
    var t = plainDigits(text).replace(/steps?/i, '').replace(/[\s,.'’\u066c]/g, '');
    return /^\d{1,9}$/.test(t) ? Number(t) : null;
  }

  // The thresholds are exact. 99,800 is Enter Night.
  function tierFor(steps) {
    for (var i = 0; i < TIERS.length; i++) if (steps >= TIERS[i].steps) return TIERS[i];
    return null;
  }

  // What the page says back while they type.
  function answer(steps) {
    if (!steps) return { text: 'Check your phone. Don’t round it.', look: '' };
    if (steps > MOST) return { text: 'Is there an extra digit in there?', look: '' };
    var tier = tierFor(steps), next = null;
    TIERS.forEach(function (t) { if (t.steps > steps) next = t; });
    var gap = next ? next.steps - steps : 0;
    if (next && gap <= 1500) return { text: (tier ? 'That’s ' + tier.name + ', and ' : 'You’re ') + num(gap) + ' short of ' + next.name + '. Is it midnight yet?', look: next.look };
    if (!tier) return { text: 'No badge under 10,000. Tell me anyway.', look: '' };
    return { text: tier.key + ' is ' + tier.name + '. That’s yours.', look: tier.look };
  }

  // One line of plain text: no line breaks, no odd characters, nothing endless.
  function clean(text, max) {
    return String(text == null ? '' : text).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 80);
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function fromIso(s) {
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''), d = m && new Date(+m[1], m[2] - 1, +m[3]);
    return d && iso(d) === s ? d : null;
  }
  function daysBefore(s, n) { var d = fromIso(s); d.setDate(d.getDate() - n); return iso(d); }
  function longDay(s) { return fromIso(s).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }); }

  // Somebody who finished at 11:50 is probably still up at 12:10, and means yesterday.
  function likelyDay(now) { var today = iso(now); return now.getHours() < 4 ? daysBefore(today, 1) : today; }

  function readTime(h, m) {
    var hours = plainDigits(h).trim(), mins = plainDigits(m).trim();
    if (!hours && !mins) return { empty: true };
    if (!/^\d{0,2}$/.test(hours) || !/^\d{0,2}$/.test(mins)) return null;       // 90 minutes is an answer too
    var total = (+hours) * 60 + (+mins);
    return total > 0 && total <= 24 * 60 ? { minutes: total } : null;
  }
  function sayTime(minutes) { return Math.floor(minutes / 60) + 'h ' + pad(minutes % 60) + 'm'; }

  // Looks at what they typed and either hands back a tidy walk or says what's missing.
  function check(raw, now) {
    var steps = readSteps(raw.steps), today = iso(now);
    if (!steps) return { error: 'How many steps? Just the number.', field: 'steps' };
    if (steps > MOST) return { error: 'Is there an extra digit in there?', field: 'steps' };
    if (!fromIso(raw.day)) return { error: 'Which day was it?', field: 'date' };
    if (raw.day > today) return { error: 'That day hasn’t happened yet.', field: 'date' };
    var name = clean(raw.name, 60);
    if (!name) return { error: 'Your name’s missing.', field: 'name' };
    var walk = { steps: steps, tier: tierFor(steps), day: raw.day, name: name, crew: clean(raw.crew, 40), board: !!raw.board };
    if (!walk.board) return { walk: walk };
    if (!walk.tier) return { error: 'The Claim Board starts at 10,000.', field: 'steps' };
    walk.city = clean(raw.city, 80);
    if (!walk.city) return { error: 'Which city gets lit?', field: 'city' };
    // The board can't hold a walk without a time, so a guess beats a blank.
    var time = readTime(raw.hours, raw.minutes);
    if (!time) return { error: 'I couldn’t read that time. Try 5 and 20.', field: 'hours' };
    if (time.empty) return { error: 'How long did it take? A best guess is fine.', field: 'hours' };
    walk.minutes = time.minutes;
    return { walk: walk };
  }

  // The email. Short lines, in the order they get typed onto the board.
  function letter(walk) {
    var lines = [
      num(walk.steps) + ' steps on ' + longDay(walk.day) + '.',
      '',
      'Name: ' + walk.name,
      'Tier: ' + (walk.tier ? walk.tier.key + ' ' + walk.tier.name : 'under 10,000')
    ];
    if (walk.board) {
      lines.push('City: ' + walk.city);
      lines.push('Time: ' + sayTime(walk.minutes) + ', first step to last');
    }
    if (walk.crew) lines.push('Crew: ' + walk.crew);
    // Under 10,000 nobody was asked, so don't answer for them.
    if (walk.tier) lines.push('Claim Board: ' + (walk.board ? 'yes please' : 'no, keep my name off it'));
    lines.push('');
    if (walk.board) lines.push('(Screenshot goes here, with the steps and the date showing.)', '');
    lines.push('Something good that happened out there: ');
    return { subject: 'My steps: ' + num(walk.steps) + ' on ' + longDay(walk.day), body: lines.join('\n') };
  }

  function mailto(l) { return 'mailto:' + TO + '?subject=' + encodeURIComponent(l.subject) + '&body=' + encodeURIComponent(l.body.replace(/\n/g, '\r\n')); }
  function gmail(l) { return 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(TO) + '&su=' + encodeURIComponent(l.subject) + '&body=' + encodeURIComponent(l.body); }
  function whatsapp(l) { return 'https://wa.me/?text=' + encodeURIComponent(l.body); }

  /* ---------- The page ---------- */

  function start(doc) {
    var form = doc.getElementById('log-form');
    if (!form) return;
    var $ = function (id) { return doc.getElementById(id); };
    var steps = $('steps'), say = $('steps-say'), err = $('log-error'), sent = $('log-sent');
    var FIELDS = ['steps', 'name', 'city', 'hours', 'minutes', 'crew'];
    var last = null, today = '', chose = false;

    /* The number: commas as they type, and the cursor stays where it was. */
    function tidy(e) {
      if (e && e.isComposing) return;               // a Japanese keyboard, halfway through a number
      var typed = plainDigits(steps.value), before = typed.slice(0, steps.selectionStart).replace(/\D/g, '').length, digits = typed.replace(/\D/g, '').slice(0, 9);
      steps.value = digits ? num(digits) : '';
      for (var i = 0, seen = 0; i < steps.value.length && seen < before; i++) if (/\d/.test(steps.value[i])) seen++;
      if (doc.activeElement === steps) steps.setSelectionRange(i, i);
      var a = answer(readSteps(steps.value));
      say.textContent = a.text;
      say.dataset.t = a.look;
    }

    function dayNow() { var on = form.querySelector('input[name="day"]:checked'); return on && on.value !== 'other' ? on.value : $('date').value; }
    // Under 10,000 there's no board to be on, so the question goes away.
    function low() { var n = readSteps(steps.value); return !!n && n < 10000; }
    function board() { return !low() && form.querySelector('input[name="board"]:checked').value === 'yes'; }
    function show() {
      $('other-day').hidden = !$('day-other').checked;
      $('board-ask').hidden = low();
      $('board-note').hidden = $('board-fields').hidden = !board();
    }

    /* The day. A phone keeps a tab open for days, so this runs again whenever the page
       comes back into view. A day they picked, or a number they've already typed, keeps its date. */
    function setDays(day) {
      var now = new Date(), keep = day || (today && (chose || steps.value) ? dayNow() : likelyDay(now));
      if (iso(now) === today) return;
      today = iso(now);
      $('date').max = today;
      $('date').value = keep;
      [['day-today', today], ['day-yesterday', daysBefore(today, 1)]].forEach(function (p) {
        $(p[0]).value = p[1];
        $(p[0]).nextElementSibling.querySelector('small').textContent = fromIso(p[1]).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        $(p[0]).checked = p[1] === keep;
      });
      if (!form.querySelector('input[name="day"]:checked')) $('day-other').checked = true;
      show();
    }

    /* One message at a time, right under the thing it's about. */
    function clearError() {
      err.hidden = true;
      form.querySelectorAll('[aria-invalid]').forEach(function (f) {
        f.removeAttribute('aria-invalid');
        if (f === steps) f.setAttribute('aria-describedby', 'steps-say');
        else f.removeAttribute('aria-describedby');
      });
    }
    function complain(text, field) {
      var f = $(field);
      f.closest('.form-group').appendChild(err);
      err.textContent = text;
      err.hidden = false;
      f.setAttribute('aria-invalid', 'true');
      f.setAttribute('aria-describedby', 'log-error');
      f.focus();
    }

    function typed() {
      var raw = { day: dayNow(), board: board() };
      FIELDS.forEach(function (id) { raw[id] = $(id).value; });
      return raw;
    }
    function showLetter(walk) {
      last = letter(walk);
      $('sent-shot').hidden = !walk.board;
      $('sent-letter').textContent = last.body;
      $('open-mail').href = mailto(last);
      $('open-gmail').href = gmail(last);
      $('open-whatsapp').href = whatsapp(last);
      form.hidden = true;
      sent.hidden = false;
      $('sent-title').focus({ preventScroll: true });
      sent.scrollIntoView({ block: 'start' });
    }

    /* Some apps' built-in browsers throw this page away to open the email. For half an hour,
       in this tab only, coming back finds the letter again and not an empty form. */
    function keep(raw) { try { sessionStorage.setItem('log', JSON.stringify({ at: Date.now(), raw: raw })); } catch (_e) { /* no storage, no harm */ } }
    function kept() {
      try {
        var k = JSON.parse(sessionStorage.getItem('log'));
        return k && Date.now() - k.at < 30 * 6e4 ? k.raw : null;
      } catch (_e) { return null; }
    }

    steps.addEventListener('input', tidy);
    steps.addEventListener('compositionend', function () { tidy(); });
    form.addEventListener('input', function () { clearError(); show(); });
    form.addEventListener('change', function (e) {
      if (e.target.name === 'day' || e.target.id === 'date') chose = true;
      show();
    });
    doc.addEventListener('visibilitychange', function () { if (!doc.hidden) setDays(); });
    window.addEventListener('pageshow', function () { setDays(); });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      clearError();
      var raw = typed(), got = check(raw, new Date());
      if (got.error) return complain(got.error, got.field);
      keep(raw);
      showLetter(got.walk);
      if (typeof countPage === 'function') countPage('/log-email-opened');
      location.href = mailto(last);
    });

    // copyText is in main.js, which every page has.
    $('copy-letter').addEventListener('click', function () {
      var said = $('copy-said');
      copyText('To: ' + TO + '\n\n' + last.body).then(function (ok) { said.textContent = ok ? 'Copied. Now paste it to me.' : 'That didn’t copy. Press and hold the words below instead.'; });
    });
    $('log-again').addEventListener('click', function () {
      sent.hidden = true;
      form.hidden = false;
      $('copy-said').textContent = '';
      steps.focus();
    });

    var back = kept(), again = back && check(back, new Date()).walk;
    if (again) {
      FIELDS.forEach(function (id) { $(id).value = back[id] || ''; });
      $(back.board || low() ? 'board-yes' : 'board-no').checked = chose = true;
    }
    setDays(again && again.day);
    tidy();
    show();
    if (again) showLetter(again);
  }

  return { TO: TO, TIERS: TIERS, readSteps: readSteps, tierFor: tierFor, answer: answer, clean: clean, iso: iso, likelyDay: likelyDay, readTime: readTime, check: check, letter: letter, mailto: mailto, gmail: gmail, whatsapp: whatsapp, start: start };
});
