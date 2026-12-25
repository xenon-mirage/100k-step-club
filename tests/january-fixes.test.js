const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const PAGES = fs.readdirSync(ROOT).filter((f) => f.endsWith('.html')).concat('journey/index.html');
const SHARED = ['index.html', 'tiers.html', 'sun.html', 'leaderboard.html', 'world-map.html', 'log.html', 'safety.html', 'journey/index.html'];

// Every const and function in a plain script, in a room of its own.
function run(source, names, extra) {
  const room = vm.createContext(Object.assign({ window: {}, console: console }, extra));
  vm.runInContext(source + '\n;this.out = { ' + names.join(', ') + ' };', room);
  return room.out;
}
const map = run(read('map/data.js'), ['SEED', 'buildIndex', 'esc']);
const board = (function () {
  const html = read('leaderboard.html');
  const from = html.indexOf('const TWEAK_DEFAULS'), to = html.indexOf('/* ============================================================\n   BACKGROUND STARS');
  return run(html.slice(from, to), ['SEED', 'buildIndex', 'activeData', 'HERO_COPY']);
})();

test('every page with a menu leads to the log and the safety page', function () {
  ['index.html', 'tiers.html', 'sun.html', 'terms.html', 'privacy.html', 'confirm.html', 'delete-account.html', 'log.html', 'safety.html', 'leaderboard.html', 'journey/components.jsx'].forEach(function (file) {
    const source = read(file);
    assert.ok((source.match(/href="\/log"/g) || []).length >= 2, file + ' links to the log twice');
    assert.ok(source.includes('href="/safety"'), file + ' links to safety');
  });
  const rewrites = JSON.parse(read('vercel.json')).rewrites;
  ['/log', '/safety'].forEach(function (route) {
    const to = rewrites.find((r) => r.source === route);
    assert.ok(to && fs.existsSync(path.join(ROOT, to.destination)), route);
  });
});

test('no button on the Journey page does nothing', function () {
  ['journey/components.jsx', 'journey/journey.jsx', 'journey/app.jsx'].forEach(function (file) {
    const source = read(file);
    assert.doesNotMatch(source, /href="#log"/, file);
    (source.match(/<button[\s\S]*?>/g) || []).forEach(function (tag, i) {
      const at = source.indexOf(tag);
      assert.match(source.slice(at, at + 700), /onClick=/, file + ' button ' + i);
    });
  });
});

test('names and cities are cleaned before the board and the map print them', function () {
  assert.equal(map.esc('<img src=x onerror="a()">&\'`'), '&#60;img src=x onerror=&#34;a()&#34;&#62;&#38;&#39;&#96;');
  ['leaderboard-app.js', 'map/world-map.js'].forEach(function (file) {
    const raw = read(file).match(/\$\{(?:co|ct|c|cl|sub|leader|claim|a|h)(?:\.\w+)*\.(?:holder|city|country|state|name|sub)\}/g);
    assert.equal(raw, null, file + ' prints ' + raw);
  });
});

test('the stand-in walks are the same real ones everywhere, and nothing is padded', function () {
  const seen = (claims) => claims.map((c) => [c.holder, c.city, c.tier, c.date, c.steps].join('|')).sort().join('\n');
  const list = (function () { const room = vm.createContext({ window: {} }); vm.runInContext(read('journey/data.js'), room); return room.window.VERIFIED; })();
  assert.equal(seen(board.SEED.claims), seen(map.SEED.claims));
  assert.equal(list.length, map.SEED.claims.length);
  const total = map.SEED.claims.reduce((n, c) => n + c.steps, 0);
  assert.equal(list.reduce((n, w) => n + w.steps, 0), total);
  assert.ok(read('index.html').includes('data-live="steps">' + total.toLocaleString('en-US') + '<'));
  assert.ok(read('index.html').includes('data-live="walkers">' + list.length + '<'));
  assert.ok(read('journey/app.jsx').includes('ACTUAL_CURRENT = ' + total.toLocaleString('en-US').replace(/,/g, '_') + ';'));
  assert.equal(list.filter((w) => w.first).length, new Set(list.map((w) => w.name)).size, 'one first walk each');
  assert.doesNotMatch(read('leaderboard-app.js'), /\+ ?136/);
});

test('the board and the map count people, and only countries somebody has walked in', function () {
  [board, map].forEach(function (page) {
    const stats = page.buildIndex(page.SEED).stats, claims = page.SEED.claims;
    assert.equal(stats.totalWalkers, new Set(claims.map((c) => c.holder)).size);
    assert.equal(stats.claimedCities, new Set(claims.map((c) => c.city + c.state + c.country)).size);
    assert.equal(stats.claimedCountries || stats.countryCount, new Set(claims.map((c) => c.country)).size);
  });
  const twice = map.buildIndex({ claims: map.SEED.claims.filter((c) => c.country === 'Japan'), signup_only: [] });
  assert.equal(twice.stats.totalWalkers, 1, 'three walks by one person is one walker');
  assert.equal(board.activeData().claims.length, board.SEED.claims.length, 'the stand-in shows every walk');
});

test('the lines that were not true are gone', function () {
  const gone = [/once a month, the club picks/i, /doing this every month/i, /app is in development/i, /in development right now/i, /collective walk to the Moon/i, /five holders/i, /this month, these/i, /8_000_000/, /come back next month/i, /Six cities claimed/, /Twenty-five cities lit/, /This tier is one month old/, /when the beta opens/i];
  PAGES.concat('leaderboard-app.js', 'journey/app.jsx', 'journey/components.jsx', 'journey/journey.jsx').forEach(function (file) {
    gone.forEach(function (line) { assert.doesNotMatch(read(file), line, file); });
  });
  assert.ok(read('leaderboard.html').includes('A city can have six holders.'));
  assert.ok(read('index.html').includes('Every city has six spots to claim.'));
});

test('a shared link has a picture, small enough for WhatsApp', function () {
  SHARED.forEach(function (file) {
    const source = read(file);
    ['og:title', 'og:description', 'og:image"', 'og:image:alt', 'twitter:card'].forEach(function (tag) { assert.equal(source.split(tag).length, 2, file + ' has one ' + tag); });
    assert.ok(source.includes('https://www.100kstepclub.com/img/share.jpg'), file);
  });
  const jpg = fs.readFileSync(path.join(ROOT, 'img/share.jpg'));
  assert.ok(jpg.length < 300 * 1024, 'under 300 KB');
  let at = 2;
  while (!(jpg[at] === 0xff && [0xc0, 0xc2].includes(jpg[at + 1]))) at += 2 + jpg.readUInt16BE(at + 2);
  assert.deepEqual([jpg.readUInt16BE(at + 7), jpg.readUInt16BE(at + 5)], [1200, 630]);
});

test('every page counts visits once, except the one with a sign-in code in its address', function () {
  PAGES.forEach(function (file) { assert.equal(read(file).split('/js/count.js').length - 1, file === 'confirm.html' ? 0 : 1, file); });
  assert.match(read('privacy.html'), /Vercel Web Analytics/);
  assert.match(read('privacy.html'), /Logging a walk on this website/);
});

test('signing up ends with something to send, and a way to log the walk', function () {
  const source = read('index.html');
  const done = source.slice(source.indexOf('id="form-success"'), source.indexOf('<!-- ===== FAQ'));
  ['id="share-whatsapp"', 'id="share-copy"', '/assets/january-4.ics', 'calendar.google.com', 'href="/log"'].forEach(function (part) { assert.ok(done.includes(part), part); });
  assert.ok(source.slice(source.indexOf('id="signup-form"'), source.indexOf('id="form-success"')).includes('href="/safety"'), 'the safety line sits beside the form');
});
