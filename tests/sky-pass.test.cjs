const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

test('desk-charms.js loads charm-sky-pass.js lazily', () => {
  const charms = readFileSync(join(__dirname, '../site/desk-charms.js'), 'utf8');
  assert.match(charms, /import\(['"]\.\/charm-sky-pass\.js\?v=\d+['"]\)/);
});

test('satellite and cloud eligibility strictly follow the real sky and never overlap', async () => {
  const { skyState } = await import('../site/room-window-view.js');
  const { skyEligibility } = await import('../site/charm-sky-pass.js');
  const local = (hour, minute = 0) => new Date(2026, 11, 8, hour, minute, 0);

  const nightSky = skyState(local(1, 30));
  const daySky = skyState(local(13, 30));

  assert.deepEqual(
    skyEligibility(nightSky, { lampOn: false, night: 0, windowVisible: true, drapeCover: 0 }),
    { satellite: true, cloud: false },
    'real dark sky with visible window allows satellite only'
  );
  assert.deepEqual(
    skyEligibility(nightSky, { lampOn: true, night: 1, windowVisible: false, drapeCover: 0 }),
    { satellite: false, cloud: false },
    'off-screen window never triggers a satellite'
  );
  assert.deepEqual(
    skyEligibility(nightSky, { lampOn: false, night: 0, windowVisible: true, drapeCover: .95 }),
    { satellite: false, cloud: false },
    'closed drapes suppress satellite'
  );

  assert.deepEqual(
    skyEligibility(daySky, { lampOn: false, night: 0, windowVisible: false, drapeCover: 0 }),
    { satellite: false, cloud: true },
    'real daylight allows cloud even when looking down at the desk'
  );
  assert.deepEqual(
    skyEligibility(daySky, { lampOn: true, night: 1, windowVisible: true, drapeCover: 0 }),
    { satellite: false, cloud: false },
    'daytime lamp-on mode suppresses both cloud and satellite'
  );

  for (let h = 0; h < 24; h++) {
    for (const m of [0, 30]) {
      const e = skyEligibility(skyState(local(h, m)), { lampOn: false, night: 0, windowVisible: true, drapeCover: 0 });
      assert.ok(!(e.satellite && e.cloud), `never both eligible at ${h}:${m}`);
    }
  }
});

test('satellite arcs stay in the upper window sky, never blink, and fade into shadow', async () => {
  const { SATELLITE_TRACKS, satellitePoint, satelliteState } = await import('../site/charm-sky-pass.js');
  assert.ok(SATELLITE_TRACKS.length >= 3);

  for (let i = 0; i < SATELLITE_TRACKS.length; i++) {
    const start = satellitePoint(i, 0);
    const mid = satellitePoint(i, .5);
    const end = satellitePoint(i, 1);
    assert.ok(start[0] * end[0] < 0, `track ${i} crosses between the two window panes`);
    for (const pt of [start, mid, end]) {
      const r = Math.hypot(pt[0], pt[1] - 3.0, pt[2]);
      assert.ok(Math.abs(r - 26.2) < 1e-4, `track ${i} stays on the sky dome`);
      assert.ok(pt[1] > 11 && pt[1] < 15.5, `track ${i} stays inside upper window sky`);
      assert.ok(pt[2] < -18, `track ${i} stays behind foreground conifers`);
    }
  }

  assert.equal(satelliteState(0).opacity, 0);
  // Steady sunlit cruise without blinking.
  for (let u = .08; u <= .74; u += .06) {
    const s = satelliteState(u);
    assert.ok(s.opacity > .85 && s.opacity <= 1, `steady sunlit brightness at u=${u.toFixed(2)}`);
    assert.equal(s.redden, 0, 'no penumbral reddening before shadow entry');
  }
  // Monotonic dimming and reddening through Earth's shadow.
  let prevOpacity = satelliteState(.76).opacity;
  let prevRed = 0;
  for (let u = .80; u <= 1.0001; u += .04) {
    const s = satelliteState(Math.min(1, u));
    assert.ok(s.opacity < prevOpacity, `dimming into umbra at u=${u.toFixed(2)}`);
    assert.ok(s.redden >= prevRed, `reddening in penumbra at u=${u.toFixed(2)}`);
    prevOpacity = s.opacity;
    prevRed = s.redden;
  }
  assert.equal(satelliteState(1).opacity, 0, 'extinguished in Earth shadow by u=1');
});

test('cloud shadow envelope eases smoothly from 0 to peak and back to 0', async () => {
  const { cloudEnvelope } = await import('../site/charm-sky-pass.js');
  assert.equal(cloudEnvelope(0), 0);
  assert.equal(cloudEnvelope(1), 0);
  assert.equal(cloudEnvelope(-.1), 0);
  assert.equal(cloudEnvelope(1.1), 0);

  let peak = 0, peakU = 0;
  for (let i = 1; i < 100; i++) {
    const u = i / 100;
    const v = cloudEnvelope(u);
    assert.ok(v > 0 && v <= 1);
    if (v > peak) { peak = v; peakU = u; }
  }
  assert.ok(peak > .95, 'cloud reaches substantial cover at peak');
  assert.ok(peakU > .40 && peakU < .56, 'peak sits near mid-pass');
});
