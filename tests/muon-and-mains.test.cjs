const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

test('desk-charms.js loads charm-muon-and-mains.js lazily', () => {
  const charms = readFileSync(join(__dirname, '../site/desk-charms.js'), 'utf8');
  assert.match(charms, /import\(['"]\.\/charm-muon-and-mains\.js\?v=\d+['"]\)/);
});

test('mains dip lasts under a second, stays subtle, has a second inrush beat, and returns cleanly to zero', async () => {
  const { MAINS_DURATION, mainsDipCurve } = await import('../site/charm-muon-and-mains.js');
  assert.ok(MAINS_DURATION > 0.5 && MAINS_DURATION < 1.0, 'mains dip finishes under 1 second');
  assert.equal(mainsDipCurve(0), 0);
  assert.equal(mainsDipCurve(-0.1), 0);
  assert.equal(mainsDipCurve(MAINS_DURATION), 0);
  assert.equal(mainsDipCurve(MAINS_DURATION + 0.1), 0);

  const initialPeak = mainsDipCurve(0.065);
  const rebound = mainsDipCurve(0.155);
  const secondBeat = mainsDipCurve(0.225);
  const tail = mainsDipCurve(0.75);

  assert.ok(initialPeak >= 0.14 && initialPeak <= 0.20, `subtle peak dip (${initialPeak})`);
  assert.ok(rebound < initialPeak && rebound > 0.05, 'brief rebound after initial inrush');
  assert.ok(secondBeat > rebound && secondBeat < initialPeak, 'subtle second inrush beat');
  assert.ok(tail > 0 && tail < 0.04, 'smooth recovery near end');
});

test('brass shade thermal tick shudders gently by ~half a degree and settles to zero', async () => {
  const { THERMAL_DURATION, thermalTickAngle } = await import('../site/charm-muon-and-mains.js');
  assert.equal(thermalTickAngle(0), 0);
  assert.equal(thermalTickAngle(THERMAL_DURATION), 0);
  let maxAbs = 0, pos = 0, neg = 0;
  for (let i = 1; i < 100; i++) {
    const v = thermalTickAngle((i / 100) * THERMAL_DURATION);
    maxAbs = Math.max(maxAbs, Math.abs(v));
    if (v > 0) pos++;
    if (v < 0) neg++;
  }
  assert.ok(maxAbs > 0.005 && maxAbs < 0.014, `half-degree scale tick (${maxAbs} rad)`);
  assert.ok(pos > 5 && neg > 5, 'damped oscillation crosses zero');
});

test('cosmic-ray muon needle spikes sharply, decays smoothly, and diodes flash a coincidence cascade', async () => {
  const { MUON_DURATION, muonNeedleKick, muonDiodeLevels, sampleMuonDelay } = await import('../site/charm-muon-and-mains.js');
  assert.equal(muonNeedleKick(0), 0);
  assert.equal(muonNeedleKick(MUON_DURATION), 0);
  assert.ok(muonNeedleKick(0.052) > 0.95, 'sharp ballistic peak around 52 ms');
  assert.ok(muonNeedleKick(0.45) > 0.1 && muonNeedleKick(0.45) < 0.4, 'RC decay halfway through');
  assert.ok(muonNeedleKick(1.12) < 0.03, 'smoothly returns to rest');

  const early = muonDiodeLevels(0.025);
  assert.ok(early[1] > 0.8 && early[0] === 0 && early[2] === 0, 'center trigger lights before outer coincidence pair');
  const mid = muonDiodeLevels(0.115);
  assert.ok(mid[0] > 0.7 && mid[2] > 0.7, 'outer coincidence pair lights after center');
  assert.deepEqual(muonDiodeLevels(0), [0, 0, 0]);
  assert.deepEqual(muonDiodeLevels(0.65), [0, 0, 0]);

  const dLow = sampleMuonDelay(0.01);
  const dMid = sampleMuonDelay(0.5);
  const dHigh = sampleMuonDelay(0.99);
  assert.ok(dLow >= 18000 && dMid > dLow && dHigh <= 120000, 'honest bounded Poisson waiting times');
});

test('eligibility gates enforce reduced motion, visibility, and lamp-on state', async () => {
  const { muonEligibility, mainsEligibility } = await import('../site/charm-muon-and-mains.js');

  assert.equal(muonEligibility({ reduced: false, watching: true, active: false, chipVisible: true }), true);
  assert.equal(muonEligibility({ reduced: true, watching: true, active: false, chipVisible: true }), false);
  assert.equal(muonEligibility({ reduced: false, watching: false, active: false, chipVisible: true }), false);
  assert.equal(muonEligibility({ reduced: false, watching: true, active: false }), false, 'off-screen detectors never fire');

  assert.equal(mainsEligibility({ lampOn: true, night: 1, deskLampVisible: true }), true);
  assert.equal(mainsEligibility({ lampOn: false, night: 0, deskLampVisible: true }), false, 'lamp off never dips');
  assert.equal(mainsEligibility({ lampOn: true, night: 0.4, deskLampVisible: true }), false, 'mid-transition night never dips');
  assert.equal(mainsEligibility({ lampOn: true, night: 1, reduced: true, deskLampVisible: true }), false, 'reduced motion skips dip');
  assert.equal(mainsEligibility({ lampOn: true, night: 1, deskLampVisible: false, readingLampVisible: true, readingLampLit: false }), false);
  assert.equal(mainsEligibility({ lampOn: true, night: 1, deskLampVisible: false, readingLampVisible: true, readingLampLit: true }), true);
});

test('charm runtime cleanly applies, restores, and disposes both events without touching night sky or moth', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { default: muonAndMainsCharm, METER_REST_Z, MAINS_DURATION, MUON_DURATION } = await import('../site/charm-muon-and-mains.js');

  const scene = new T.Scene();
  const bulb = new T.PointLight(0xffce8a, 14, 8, 2);
  const beam = new T.SpotLight(0xffd39a, 16, 8, 0.72, 0.85, 1.9);
  const reading = new T.SpotLight(0xffd19a, 25, 5.7, 0.79, 0.76, 1.75);
  scene.add(bulb, beam, reading);

  const shade = new T.Group();
  const hinge = new T.Group();
  const readingShadeMat = new T.MeshStandardMaterial({ emissiveIntensity: 0.64 });
  const readingShade = new T.Group();
  readingShade.add(new T.Mesh(new T.BufferGeometry(), readingShadeMat));

  const needle = new T.Group();
  needle.rotation.z = METER_REST_Z;
  const chipDiode = new T.Group();
  chipDiode.visible = false;
  for (let i = 0; i < 3; i++) {
    chipDiode.add(new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: 0x93fb9c })));
  }

  const details = new Map([
    ['shade', shade],
    ['shade-hinge', hinge],
    ['reading-shade', readingShade],
    ['science-meter-needle', needle],
    ['science-chip-diode', chipDiode],
  ]);

  const fakeButtons = {
    lamp: { hidden: false, hasAttribute: () => false, getAttribute: () => 'true' },
    'reading-lamp': { hidden: true, hasAttribute: () => true, getAttribute: () => 'true' },
    'prop-meter-box': { hidden: false, hasAttribute: () => false },
    'prop-chip-cartridge': { hidden: false, hasAttribute: () => false },
    'prop-plug-board': { hidden: true, hasAttribute: () => true },
  };
  const stage = {
    querySelector: sel => {
      const m = sel.match(/data-object="([^"]+)"/);
      return m ? fakeButtons[m[1]] || null : null;
    },
  };

  globalThis.window = globalThis.window || {};
  let lampOn = true, nightVal = 1, reduced = false, watching = true;
  let lastDip = 0, redraws = 0;
  const scheduled = [];

  const charm = muonAndMainsCharm({
    T, scene, stage, model: { details },
    redraw: () => { redraws++; },
    reduced: () => reduced,
    night: () => nightVal,
    lampOn: () => lampOn,
    watching: () => watching,
    mainsDip: v => { lastDip = v; },
    every: (lo, hi, run) => { scheduled.push({ lo, hi, run }); },
  });

  assert.equal(scheduled.length, 2, 'registers both idle events with desk.every');
  assert.equal(charm.frame(1000), false, 'resting desk asks for zero frames');

  // Trigger mains dip and verify dimming + amber shift + clean return to rest.
  const t0 = performance.now();
  assert.equal(window.__muonMains('mains'), true);
  assert.equal(charm.frame(t0 + 65), true);
  assert.ok(lastDip > 0.14 && lastDip < 0.20, 'mainsDip applied at peak');
  assert.ok(bulb.color.g < 0.80, 'bulb color shifts warmer amber during dip');
  assert.ok(reading.intensity < 22, 'reading lamp dims in sync on same circuit');
  assert.ok(readingShadeMat.emissiveIntensity < 0.56);

  reading.intensity = 25;
  readingShadeMat.emissiveIntensity = 0.64;
  assert.equal(charm.frame(t0 + MAINS_DURATION * 1000 + 20), false, 'mains dip stops under 1 s');
  assert.equal(lastDip, 0, 'mainsDip restored to zero');
  assert.equal(bulb.color.getHex(), 0xffce8a, 'bulb color restored exactly');

  // Trigger muon spike and verify needle deflection, diode glow, and full return to rest.
  const t1 = performance.now();
  assert.equal(window.__muonMains('muon', { amp: 1.0 }), true);
  assert.equal(charm.frame(t1 + 52), true);
  assert.ok(needle.rotation.z < METER_REST_Z - 0.8, 'meter needle kicks clockwise');
  assert.equal(chipDiode.visible, true, 'chip diode group illuminates');
  assert.equal(chipDiode.children[1].visible, true, 'center coincidence bead lit');
  assert.equal(chipDiode.children[0].material.toneMapped, false, 'reuses unlit glow shader program');

  assert.equal(charm.frame(t1 + MUON_DURATION * 1000 + 20), false, 'muon event ends cleanly');
  assert.equal(needle.rotation.z, METER_REST_Z, 'needle returns to rest');
  assert.equal(chipDiode.visible, false, 'diodes hide at rest');

  // Reduced motion blocks both events.
  reduced = true;
  assert.equal(window.__muonMains('mains'), false);
  assert.equal(window.__muonMains('muon'), false);
  reduced = false;

  // Dispose restores active state cleanly.
  assert.equal(window.__muonMains('mains'), true);
  charm.frame(performance.now() + 65);
  charm.dispose();
  assert.equal(lastDip, 0);
  assert.equal(bulb.color.getHex(), 0xffce8a);
  assert.equal(window.__muonMains, undefined);
});
