const test = require('node:test');
const assert = require('node:assert/strict');
const Log = require('../js/log.js');

const NOW = new Date(2027, 0, 4, 22, 30);
const RAW = { steps: '21,480', day: '2027-01-04', name: 'Morgana C.', crew: '', board: true, city: 'Toronto, Canada', hours: '5', minutes: '20' };
const walk = (change) => Log.check({ ...RAW, ...change }, NOW);

test('a step count reads the way people type it, and nothing else does', function () {
  [['21480', 21480], ['21,480', 21480], ['21 480', 21480], ['21.480', 21480], ['21480 steps', 21480], [' 9999 ', 9999], ['２１４８０', 21480], ['٢١٬٤٨٠', 21480], ['٢١٤٨٠', 21480], ['۲۱۴۸۰', 21480], ['२१४८०', 21480], ['২১৪৮০', 21480]].forEach(function (p) { assert.equal(Log.readSteps(p[0]), p[1], p[0]); });
  ['', 'lots', '-5000', '21k', '1e5', null, undefined, '12345678901'].forEach(function (t) { assert.equal(Log.readSteps(t), null, String(t)); });
});

test('the thresholds are exact', function () {
  [[9999, null], [10000, '10K'], [24999, '10K'], [25000, '25K'], [35000, '35K'], [50000, '50K'], [74999, '50K'], [75000, '75K'], [99800, '75K'], [100000, '100K'], [120000, '100K']].forEach(function (p) {
    const tier = Log.tierFor(p[0]);
    assert.equal(tier && tier.key, p[1], String(p[0]));
  });
  assert.match(Log.answer(99800).text, /Enter Night, and 200 short of Beat Midnight/);
  assert.match(Log.answer(4000).text, /No badge under 10,000/);
  assert.match(Log.answer(400000).text, /extra digit/);
});

test('just after midnight, the likely day is yesterday', function () {
  assert.equal(Log.likelyDay(new Date(2027, 0, 5, 0, 20)), '2027-01-04');
  assert.equal(Log.likelyDay(new Date(2027, 0, 1, 1, 0)), '2026-12-31');
  assert.equal(Log.likelyDay(NOW), '2027-01-04');
});

test('the email says everything the board needs, in one place', function () {
  const letter = Log.letter(walk({ crew: 'Night Shift' }).walk);
  assert.equal(letter.subject, 'My steps: 21,480 on Monday, January 4, 2027');
  ['21,480 steps on Monday, January 4, 2027.', 'Name: Morgana C.', 'Tier: 10K First Light', 'City: Toronto, Canada', 'Time: 5h 20m, first step to last', 'Crew: Night Shift', 'Claim Board: yes please', 'Screenshot goes here'].forEach(function (line) { assert.ok(letter.body.includes(line), line); });
});

test('keeping your name off the board needs no city, time or screenshot', function () {
  const letter = Log.letter(walk({ board: false, city: '', hours: '', minutes: '' }).walk);
  assert.ok(letter.body.includes('Claim Board: no, keep my name off it'));
  ['City:', 'Time:', 'Screenshot'].forEach(function (word) { assert.ok(!letter.body.includes(word), word); });
});

test('the board needs a time, and reads one however it is given', function () {
  [['17', '', '17h 00m'], ['', '90', '1h 30m'], ['5', '20', '5h 20m'], ['٥', '２０', '5h 20m'], ['24', '', '24h 00m']].forEach(function (t) {
    assert.ok(Log.letter(walk({ hours: t[0], minutes: t[1] }).walk).body.includes('Time: ' + t[2]), t.join(':'));
  });
  assert.match(walk({ hours: '', minutes: '' }).error, /best guess is fine/);
  [['25', ''], ['x', ''], ['-1', ''], ['0', '0']].forEach(function (t) { assert.equal(walk({ hours: t[0], minutes: t[1] }).field, 'hours', t.join(':')); });
});

test('under 10,000 there is no board, so the email does not answer for them', function () {
  const letter = Log.letter(walk({ steps: '8,200', board: false }).walk);
  assert.ok(letter.body.includes('Tier: under 10,000'));
  assert.ok(!letter.body.includes('Claim Board'));
});

test('it asks for what is missing, one thing at a time', function () {
  assert.equal(walk({ steps: '' }).field, 'steps');
  assert.equal(walk({ steps: '9999999' }).field, 'steps');
  assert.equal(walk({ day: '' }).field, 'date');
  assert.equal(walk({ day: '2027-02-31' }).field, 'date');
  assert.equal(walk({ day: '2027-01-05' }).field, 'date', 'a day that has not happened');
  assert.equal(walk({ name: '   ' }).field, 'name');
  assert.equal(walk({ city: '' }).field, 'city');
  assert.equal(walk({ steps: '8000' }).field, 'steps');
  assert.ok(walk({ steps: '8000', board: false }).walk);
});

test('nobody can slip extra lines or addresses into the email', function () {
  const letter = Log.letter(walk({ name: 'Sam\r\nBcc: someone@example.com', city: 'Oslo\u2028\u202eNorway', crew: '&to=x@example.com?subject=hi' }).walk);
  assert.ok(letter.body.includes('Name: Sam Bcc: someone@example.com\n'), 'stays on one line');
  const url = new URL(Log.mailto(letter));
  assert.equal(url.pathname, 'graeme@100kstepclub.com');
  assert.deepEqual([...url.searchParams.keys()], ['subject', 'body']);
  assert.equal(url.searchParams.get('body').replace(/\r\n/g, '\n'), letter.body);
  assert.deepEqual([...new URL(Log.gmail(letter)).searchParams.keys()], ['view', 'fs', 'to', 'su', 'body']);
  assert.equal(new URL(Log.whatsapp(letter)).searchParams.get('text'), letter.body);
});
