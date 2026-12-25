const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const EVENT_DATE = '2027-01-04';
const EVENT_DAY = 'Monday';
const event = new Date(EVENT_DATE + 'T12:00:00Z');
const format = (options) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options }).format(event);
const EVENT_COPY = format({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
const EVENT_SHORT = format({ month: 'long', day: 'numeric' });

function read(file) {
  return fs.readFileSync(path.join(ROOT, file), 'utf8');
}

test('next event date falls on the announced weekday', function () {
  assert.equal(format({ weekday: 'long' }), EVENT_DAY);
});

test('landing metadata, schema, hero, and countdown share the locked event date', function () {
  const index = read('index.html');
  const main = read('js/main.js');
  assert.ok(index.includes(EVENT_COPY));
  assert.ok(index.includes('"startDate": "' + EVENT_DATE + '"'));
  assert.ok(index.includes('class="event-mo">' + format({ month: 'long' }) + '</span>'), 'the split visual month must match');
  assert.ok(index.includes('class="event-dy">' + event.getUTCDate() + '</span>'), 'the split visual day must match');
  assert.ok(index.includes('class="event-year">' + String(event.getUTCFullYear()).split('').join(' ') + '</p>'), 'the split visual year must match');
  assert.ok(main.includes("new Date('" + EVENT_DATE + "T00:00:00')"));
  ['Join me on ', 'Sign up for ', 'Join '].forEach(function (prefix) { assert.ok(index.includes(prefix + EVENT_SHORT)); });
});

test('all cross-page calls to action and support copy share the active event date', function () {
  ['tiers.html', 'leaderboard.html', 'support.html'].forEach(function (file) {
    assert.ok(read(file).includes(EVENT_COPY), file);
  });
  ['tiers.html', 'sun.html', 'leaderboard.html', 'css/style.css', 'CLAUDE.md'].forEach(function (file) {
    assert.ok(read(file).includes(EVENT_SHORT), file);
  });
});

test('active event surfaces contain no stale event date or unsupported event number', function () {
  [
    'index.html',
    'tiers.html',
    'sun.html',
    'leaderboard.html',
    'support.html',
    'safety.html',
    'log.html',
    'assets/january-4.ics',
    'js/main.js',
    'css/style.css',
    'CLAUDE.md'
  ].forEach(function (file) {
    const source = read(file);
    assert.doesNotMatch(source, /June 28|2026-06-28|September 2[68]|2026-09-2[68]|October 3\b|2026-10-03|November 14\b|2026-11-14/i, file);
    assert.doesNotMatch(source, /Global 100K Day(?:&nbsp;|\s)*#\d+/i, file);
  });
});

test('the share picture, the calendar and the message to a friend carry the active date', function () {
  const index = read('index.html');
  const compact = EVENT_DATE.replace(/-/g, '');
  const after = new Date(event.getTime() + 864e5).toISOString().slice(0, 10).replace(/-/g, '');
  assert.ok(index.includes('data-day="' + format({ weekday: 'long', month: 'long', day: 'numeric' }) + '"'), 'what the message says');
  assert.ok(index.includes('dates=' + compact + '/' + after), 'the Google Calendar link');
  const file = /href="(\/assets\/[^"]+\.ics)"/.exec(index)[1];
  const ics = read(file.slice(1));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:' + compact) && ics.includes('DTEND;VALUE=DATE:' + after), file);
  assert.ok(ics.split('\r\n').every(function (line) { return line.length <= 75; }), 'calendar lines are short, with the right endings');
  assert.ok(read('tools/share-picture.html').includes('>' + EVENT_COPY + '<'), 'the picture is made from this');
});
