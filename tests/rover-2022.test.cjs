const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');

test('desk-charms.js loads charm-rover-2022.js lazily', () => {
  const source = fs.readFileSync('site/desk-charms.js', 'utf8');
  assert.match(source, /import\('\.\/charm-rover-2022\.js\?v=\d+'\)/);
});

test('20:22 time window matches only local 20:22 and schedules one transition timer', async () => {
  const { isPitMinute, pitDayKey, msUntilPitTransition } = await import('../site/charm-rover-2022.js');

  assert.equal(isPitMinute(new Date(2026, 11, 8, 20, 21, 59, 999)), false);
  assert.equal(isPitMinute(new Date(2026, 11, 8, 20, 22, 0, 0)), true);
  assert.equal(isPitMinute(new Date(2026, 11, 8, 20, 22, 59, 999)), true);
  assert.equal(isPitMinute(new Date(2026, 11, 8, 20, 23, 0, 0)), false);
  assert.equal(isPitMinute(new Date(2026, 11, 8, 8, 22, 0, 0)), false);

  assert.equal(pitDayKey(new Date(2026, 11, 8, 20, 22, 10)), '2026-11-8');

  // Before 20:22 -> wait until today's 20:22:00.
  const before = new Date(2026, 11, 8, 20, 20, 30, 0);
  const untilStart = msUntilPitTransition(before);
  assert.equal(untilStart.inWindow, false);
  assert.equal(untilStart.delay, 90_000);

  // Inside 20:22 -> wait until 20:23:00.
  const during = new Date(2026, 11, 8, 20, 22, 15, 0);
  const untilEnd = msUntilPitTransition(during);
  assert.equal(untilEnd.inWindow, true);
  assert.equal(untilEnd.delay, 45_000);

  // After 20:22 -> wait until tomorrow's 20:22:00.
  const after = new Date(2026, 11, 8, 20, 23, 0, 0);
  const untilTomorrow = msUntilPitTransition(after);
  assert.equal(untilTomorrow.inWindow, false);
  assert.equal(untilTomorrow.delay, (23 * 60 + 59) * 60_000);
});

test('pit check runs each wheel module in turn, sweeps the indicator, and settles to rest', async () => {
  const { pitCheckSample, PIT_DURATION } = await import('../site/charm-rover-2022.js');

  // Wake beat: wheels still, indicator lights Titan blue.
  const wake = pitCheckSample(0.2);
  assert.equal(wake.done, false);
  assert.deepEqual(wake.wheelOffsets, [0, 0, 0, 0]);
  assert.ok(wake.diodeGlow > 0.5);

  // Four wheel modules in turn (order: 0, 1, 3, 2), each advancing while later modules wait at 0.
  const order = [0, 1, 3, 2];
  for (let slot = 0; slot < 4; slot++) {
    const mid = pitCheckSample(0.35 + slot * 0.80 + 0.35);
    const active = order[slot];
    assert.ok(mid.wheelOffsets[active] > Math.PI, `slot ${slot} wheel ${active} should spin`);
    for (let later = slot + 1; later < 4; later++) {
      assert.equal(mid.wheelOffsets[order[later]], 0, `slot ${slot} later wheel ${order[later]} stays still`);
    }
    for (let earlier = 0; earlier < slot; earlier++) {
      assert.ok(Math.abs(mid.wheelOffsets[order[earlier]] - Math.PI * 2) < 1e-6, `slot ${slot} earlier wheel homed`);
    }
  }

  // Indicator sweep: all four wheels hold at 2*pi while indicator transitions across distinct colors.
  const sweepAmber = pitCheckSample(3.75);
  const sweepBlue = pitCheckSample(4.08);
  const sweepGreen = pitCheckSample(4.78);
  for (const s of [sweepAmber, sweepBlue, sweepGreen]) {
    for (let i = 0; i < 4; i++) assert.ok(Math.abs(s.wheelOffsets[i] - Math.PI * 2) < 1e-6);
    assert.ok(s.diodeGlow > 0.7);
  }
  assert.notEqual(sweepAmber.diodeHex, sweepBlue.diodeHex);
  assert.notEqual(sweepBlue.diodeHex, sweepGreen.diodeHex);

  // Settle nudge moves all 4 wheels together, then finishes cleanly at PIT_DURATION.
  const nudge = pitCheckSample(5.12);
  for (let i = 0; i < 4; i++) assert.ok(nudge.wheelOffsets[i] > Math.PI * 2 + 0.15);

  const end = pitCheckSample(PIT_DURATION);
  assert.equal(end.done, true);
  assert.equal(end.diodeGlow, 0);
  assert.equal(end.chassisRoll, 0);
  assert.equal(end.chassisPitch, 0);
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(end.wheelOffsets[i] - Math.PI * 2) < 1e-6);
});
