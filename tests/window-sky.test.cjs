const { test } = require('node:test');
const assert = require('node:assert/strict');

test('lunar phase matches known December 2026 phases including the pre-new-moon crescent', async () => {
  const { lunarPhase } = await import('../site/room-window-view.js');

  const crescent = lunarPhase(new Date('2026-12-08T06:00:00Z'));
  assert.ok(crescent.fraction > .94 && crescent.fraction < .995, '8 Dec 2026 is a thin waning crescent');
  assert.ok(crescent.age > 27.8 && crescent.age < 29.4);
  assert.ok(crescent.illumination > 0 && crescent.illumination < .04);

  const newMoon = lunarPhase(new Date('2026-12-09T00:52:00Z'));
  assert.ok(newMoon.illumination < .005, 'new moon illumination drops near zero');

  const firstQuarter = lunarPhase(new Date('2026-12-17T05:43:00Z'));
  assert.ok(Math.abs(firstQuarter.fraction - .25) < .03);
  assert.ok(Math.abs(firstQuarter.illumination - .5) < .06);

  const fullMoon = lunarPhase(new Date('2026-12-24T01:28:00Z'));
  assert.ok(Math.abs(fullMoon.fraction - .5) < .02);
  assert.ok(fullMoon.illumination > .99, 'full moon is fully lit');

  const lastQuarter = lunarPhase(new Date('2026-12-01T15:09:00Z'));
  assert.ok(Math.abs(lastQuarter.fraction - .75) < .03);
  assert.ok(Math.abs(lastQuarter.illumination - .5) < .06);
});

test('sun height, moon arc, twilight and sun patch follow the visitor local clock', async () => {
  const { skyState } = await import('../site/room-window-view.js');
  const local = (year, month, day, hour, minute = 0) => new Date(year, month - 1, day, hour, minute, 0);

  const midnight = skyState(local(2026, 12, 8, 0, 0));
  const dawn = skyState(local(2026, 12, 8, 6, 0));
  const morning = skyState(local(2026, 12, 8, 9, 0));
  const noon = skyState(local(2026, 12, 8, 12, 0));
  const afternoon = skyState(local(2026, 12, 8, 15, 0));
  const dusk = skyState(local(2026, 12, 8, 18, 0));

  assert.ok(Math.abs(midnight.sunHeight + 1) < 1e-6);
  assert.ok(Math.abs(dawn.sunHeight) < 1e-6);
  assert.ok(Math.abs(noon.sunHeight - 1) < 1e-6);
  assert.ok(Math.abs(dusk.sunHeight) < 1e-6);

  assert.equal(midnight.darkness, 1);
  assert.equal(noon.darkness, 0);
  assert.ok(dawn.twilight > .8 && dusk.twilight > .8);
  assert.ok(dawn.morning > .9 && dusk.morning < .1);

  assert.ok(morning.sunPatch < -.5, 'morning sun patch sits to the left');
  assert.ok(Math.abs(noon.sunPatch) < 1e-6, 'noon sun patch is centered');
  assert.ok(afternoon.sunPatch > .5, 'afternoon sun patch moves across to the right');
  assert.equal(midnight.sunPatch, 0, 'nighttime daylight fallback keeps the centered sun patch');

  // On 8 December 2026 (waning crescent), the moon rises slightly ahead of the sun before dawn.
  const predawn = skyState(local(2026, 12, 8, 5, 45));
  assert.ok(predawn.moonHeight > predawn.sunHeight, 'waning crescent sits higher than the sun before dawn');
  assert.ok(predawn.moonHeight > 0, 'waning crescent is above the horizon before dawn');
  assert.ok(midnight.moonHeight < -.8, 'waning crescent is still below the horizon at midnight');

  // Near full moon (24 December 2026), the moon culminates around local midnight.
  const fullNight = skyState(local(2026, 12, 24, 0, 0));
  const fullNoon = skyState(local(2026, 12, 24, 12, 0));
  assert.ok(fullNight.moonHeight > .95);
  assert.ok(fullNoon.moonHeight < -.95);
  assert.equal(fullNight.season, 0, 'December selects the winter constellation');
});
