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

  // "21,480", "21 480" and "21480 steps" are all 21,480. Nothing else counts as a number.
  function readSteps(text) {
    var t = String(text == null ? '' : text).replace(/steps?/i, '').replace(/[\s,.'’]/g, '');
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
    if (!tier) return { text: 'No badge under 10,000. Log it anyway, because every step counts.', look: '' };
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
    var hours = String(h || '').trim(), mins = String(m || '').trim();
    if (!hours && !mins) return { empty: true };
    if (!/^\d{0,2}$/.test(hours) || !/^\d{0,2}$/.test(mins) || +mins > 59) return null;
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
    if (!walk.tier) return { error: 'The Claim Board starts at 10,000. Pick “No” and I’ll still count it.', field: 'board' };
    walk.city = clean(raw.city, 80);
    if (!walk.city) return { error: 'Which city gets lit?', field: 'city' };
    var time = readTime(raw.hours, raw.minutes);
    if (!time) return { error: 'I couldn’t read that time. Try 5 and 20.', field: 'hours' };
    if (time.minutes) walk.minutes = time.minutes;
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
      lines.push('Time: ' + (walk.minutes ? sayTime(walk.minutes) + ', first step to last' : 'not sure'));
    }
    if (walk.crew) lines.push('Crew: ' + walk.crew);
    lines.push('Claim Board: ' + (walk.board ? 'yes please' : 'no, keep my name off it'));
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
    var steps = $('steps'), say = $('steps-say'), err = $('log-error'), sent = $('log-sent'), now = new Date(), last = null;

    /* The number: commas as they type, and the cursor stays where it was. */
    function tidy() {
      var at = steps.selectionStart, before = steps.value.slice(0, at).replace(/\D/g, '').length, digits = steps.value.replace(/\D/g, '').slice(0, 9);
      steps.value = digits ? num(digits) : '';
      for (var i = 0, seen = 0; i < steps.value.length && seen < before; i++) if (/\d/.test(steps.value[i])) seen++;
      if (doc.activeElement === steps) steps.setSelectionRange(i, i);
      var a = answer(readSteps(steps.value));
      say.textContent = a.text;
      say.dataset.t = a.look;
    }
    steps.addEventListener('input', tidy);

    /* The day. */
    var today = iso(now), day = likelyDay(now), other = $('date');
    other.max = today;
    other.value = day;
    [['day-today', today], ['day-yesterday', daysBefore(today, 1)]].forEach(function (p) {
      $(p[0]).value = p[1];
      $(p[0]).nextElementSibling.querySelector('small').textContent = fromIso(p[1]).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
      $(p[0]).checked = p[1] === day;
    });
    function dayNow() { var on = form.querySelector('input[name="day"]:checked'); return on && on.value !== 'other' ? on.value : other.value; }
    // Under 10,000 there's no board to be on, so the question goes away.
    function low() { var n = readSteps(steps.value); return !!n && n < 10000; }
    function board() { return !low() && form.querySelector('input[name="board"]:checked').value === 'yes'; }
    function show() {
      $('other-day').hidden = !$('day-other').checked;
      $('board-ask').hidden = low();
      $('board-fields').hidden = !board();
    }
    form.addEventListener('change', show);
    form.addEventListener('input', clearError);
    steps.addEventListener('input', show);
    tidy();
    show();

    function clearError() {
      err.hidden = true;
      form.querySelectorAll('[aria-invalid]').forEach(function (f) { f.removeAttribute('aria-invalid'); f.removeAttribute('aria-describedby'); if (f === steps) f.setAttribute('aria-describedby', 'steps-say'); });
    }
    function complain(text, field) {
      var f = field === 'board' ? $('board-no') : $(field);
      err.textContent = text;
      err.hidden = false;
      if (!f) return;
      f.setAttribute('aria-invalid', 'true');
      f.setAttribute('aria-describedby', 'log-error');
      f.focus();
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      clearError();
      var got = check({ steps: steps.value, day: dayNow(), name: $('name').value, crew: $('crew').value, board: board(), city: $('city').value, hours: $('hours').value, minutes: $('minutes').value }, new Date());
      if (got.error) return complain(got.error, got.field);
      last = letter(got.walk);
      $('sent-shot').hidden = !got.walk.board;
      $('sent-letter').textContent = last.body;
      $('open-mail').href = mailto(last);
      $('open-gmail').href = gmail(last);
      $('open-whatsapp').href = whatsapp(last);
      form.hidden = true;
      sent.hidden = false;
      $('sent-title').focus();
      if (typeof countPage === 'function') countPage('/log-email-opened');
      location.href = mailto(last);
    });

    // copyText is in main.js, which every page has.
    $('copy-letter').addEventListener('click', function () {
      var said = $('copy-said');
      copyText('To: ' + TO + '\n\n' + last.body).then(function (ok) { said.textContent = ok ? 'Copied. Now paste it to me.' : 'That didn’t copy. Press and hold the text above instead.'; });
    });
    $('log-again').addEventListener('click', function () {
      sent.hidden = true;
      form.hidden = false;
      $('copy-said').textContent = '';
      steps.focus();
    });
  }

  return { TO: TO, TIERS: TIERS, readSteps: readSteps, tierFor: tierFor, answer: answer, clean: clean, iso: iso, likelyDay: likelyDay, readTime: readTime, check: check, letter: letter, mailto: mailto, gmail: gmail, whatsapp: whatsapp, start: start };
});
