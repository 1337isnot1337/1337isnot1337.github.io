const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');

const source = readFileSync(join(__dirname, '../site/rattleback-physics.js'), 'utf8');
const mod = import('data:text/javascript,' + encodeURIComponent(source));

test('clockwise spin shudders, stalls, reverses counter-clockwise, and settles to rest', async () => {
  const { createRattleback, flickRattleback, stepRattleback, rattlebackEnergy } = await mod;
  const state = createRattleback();
  flickRattleback(state, -12);

  let reversedAt = null, maxPitch = 0, peakPositive = 0, prevEnergy = rattlebackEnergy(state);
  let moving = true, steps = 0;
  while (moving && steps < 360) {
    moving = stepRattleback(state, 1 / 60);
    steps++;
    const energy = rattlebackEnergy(state);
    assert.ok(energy <= prevEnergy + 1e-7, 'energy must not increase');
    prevEnergy = energy;
    maxPitch = Math.max(maxPitch, Math.abs(state.pitch));
    peakPositive = Math.max(peakPositive, state.omega);
    if (reversedAt === null && state.omega > 0) reversedAt = steps / 60;
  }

  assert.equal(moving, false, 'rattleback must come to rest and stop asking for frames');
  assert.ok(reversedAt !== null && reversedAt < 1.2, `expected reversal within 1.2s, got ${reversedAt}`);
  assert.ok(maxPitch > .12, `expected visible pitching rock, got ${maxPitch}`);
  assert.ok(peakPositive > 2.5, `expected strong reversed spin, got ${peakPositive}`);
  assert.equal(state.omega, 0);
  assert.equal(state.pitch, 0);
  assert.equal(state.roll, 0);
});

test('counter-clockwise spin glides smoothly without reversing and comes to rest', async () => {
  const { createRattleback, flickRattleback, stepRattleback } = await mod;
  const state = createRattleback();
  flickRattleback(state, 12);

  let minOmega = state.omega, maxPitch = 0, moving = true, steps = 0;
  while (moving && steps < 360) {
    moving = stepRattleback(state, 1 / 60);
    steps++;
    minOmega = Math.min(minOmega, state.omega);
    maxPitch = Math.max(maxPitch, Math.abs(state.pitch));
  }

  assert.equal(moving, false, 'smooth spin must come to rest');
  assert.ok(minOmega >= 0, `preferred spin must not reverse, dipped to ${minOmega}`);
  assert.ok(maxPitch < .03, `preferred spin must stay nearly flat, pitched to ${maxPitch}`);
  assert.ok(state.yaw > 5, `preferred spin should travel smoothly, yaw=${state.yaw}`);
});

test('tapping at rest rocks the stone and converts pitch into counter-clockwise spin', async () => {
  const { createRattleback, tapRattleback, stepRattleback } = await mod;
  const state = createRattleback();
  tapRattleback(state);
  assert.equal(state.omega, 0);

  let peakOmega = 0, maxPitch = 0, moving = true, steps = 0;
  while (moving && steps < 300) {
    moving = stepRattleback(state, 1 / 60);
    steps++;
    peakOmega = Math.max(peakOmega, state.omega);
    maxPitch = Math.max(maxPitch, Math.abs(state.pitch));
  }

  assert.equal(moving, false, 'tap-rock must settle to rest');
  assert.ok(maxPitch > .12, `tap must rock visibly, got ${maxPitch}`);
  assert.ok(peakOmega > 1.5, `tap rock must spin up counter-clockwise, got ${peakOmega}`);
  assert.ok(state.yaw > 1.0, `tap should leave noticeable net turn, yaw=${state.yaw}`);
});

test('coarse frame steps preserve energy dissipation and exact ellipsoid contact lift', async () => {
  const { createRattleback, flickRattleback, stepRattleback, rattlebackEnergy, contactLift } = await mod;
  const state = createRattleback();
  flickRattleback(state, -15);
  let prevEnergy = rattlebackEnergy(state);
  for (let i = 0; i < 80; i++) {
    stepRattleback(state, .06);
    const energy = rattlebackEnergy(state);
    assert.ok(energy <= prevEnergy + 1e-6);
    prevEnergy = energy;
  }
  assert.equal(contactLift(0, 0, .265, .094, .056), .056);
  assert.ok(contactLift(.25, 0, .265, .094, .056) > .056);
});
