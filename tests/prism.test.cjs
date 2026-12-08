const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');

test('window prism charm is registered and tracks the solar hour while hiding at night', async () => {
  const charms = readFileSync(join(__dirname, '../site/desk-charms.js'), 'utf8');
  assert.match(charms, /import\(['"]\.\/charm-prism\.js\?v=\d+['"]\)/, 'desk-charms.js lists charm-prism.js');

  const { prismCausticState } = await import('../site/charm-prism.js');
  const local = (hour, minute = 0) => new Date(2026, 5, 15, hour, minute, 0);

  for (const hour of [0, 4, 5, 19, 23]) {
    const night = prismCausticState(local(hour, 30), false);
    assert.equal(night.visibility, 0, `hour ${hour}:30 should hide the spectral sliver`);
  }

  const morning = prismCausticState(local(9, 0), false);
  const noon = prismCausticState(local(12, 0), false);
  const afternoon = prismCausticState(local(15, 0), false);
  const narrowMorning = prismCausticState(local(9, 0), true);

  assert.ok(morning.visibility > .95 && noon.visibility === 1 && afternoon.visibility > .95);
  assert.ok(morning.x > noon.x && noon.x > afternoon.x, 'sliver moves from right in morning through center at noon to left in afternoon');
  assert.ok(noon.z < morning.z && noon.z < afternoon.z, 'high noon sun casts steepest near the rear blotter');
  assert.ok(Math.abs(narrowMorning.x) < Math.abs(morning.x), 'narrow desk keeps the sliver within the narrower blotter');
});
