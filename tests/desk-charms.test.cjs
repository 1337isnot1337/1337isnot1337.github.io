const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

test('each desk detail is listed once', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'site', 'desk-charms.js'), 'utf8');
  const modules = [...source.matchAll(/import\('\.\/(charm-[a-z0-9-]+\.js)\?v=\d+'\)/g)].map(match => match[1]);
  assert.ok(modules.length > 10, 'the details list was found');
  assert.deepEqual(modules.filter((name, index) => modules.indexOf(name) !== index), [], 'a detail listed twice is built twice on the desk');
});

test('deskCharms ignores empty tap and drag parts without throwing', async () => {
  const { deskCharms } = await import('../site/desk-charms.js');
  const charms = deskCharms({
    T: {}, scene: {}, camera: {}, stage: {}, model: () => ({}),
    redraw() {}, shadows() {}, touchable() {}, untouchable() {},
    reduced: () => false, night: () => 0, lampOn: () => false, watching: () => true,
  });
  assert.equal(charms.tap(undefined), false);
  assert.equal(charms.tap(''), false);
  assert.equal(charms.drag(undefined, 0.1, 0, 100), false);
  assert.equal(charms.drag('', 0.1, 0, 100), false);
});

test('a layout change during a turn cancels the waiting details', async () => {
  const { deskCharms } = await import('../site/desk-charms.js');
  let redraws = 0;
  const turn = Promise.withResolvers();
  const waiting = Promise.withResolvers();
  const charms = deskCharms({
    afterTurn() { waiting.resolve(); return turn.promise; },
    redraw() { redraws++; },
  });
  const opening = charms.wake();
  await waiting.promise;
  assert.equal(redraws, 0);
  charms.sleep();
  turn.resolve();
  await opening;
  assert.equal(redraws, 1, 'only putting the old desk to sleep requested a redraw');
});
