const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

test('desk-charms.js loads charm-flyover.js lazily', () => {
  const charms = readFileSync(join(__dirname, '../site/desk-charms.js'), 'utf8');
  assert.match(charms, /import\(['"]\.\/charm-flyover\.js\?v=\d+['"]\)/);
});

test('dopplerFrequency follows f0 / (1 + (v/c) * (v*t) / sqrt(d^2 + (v*t)^2)) with realistic profiles', async () => {
  const {
    SPEED_OF_SOUND,
    FLYOVER_PROFILES,
    dopplerFrequency,
    dopplerAmplitude,
    dopplerCurve,
  } = await import('../site/charm-flyover.js');

  assert.equal(SPEED_OF_SOUND, 343);
  assert.ok(FLYOVER_PROFILES.length >= 2);

  for (const pass of FLYOVER_PROFILES) {
    // Believable light-aircraft pass: ~9 s duration, harmonics inside the Livermore 100–400 Hz band.
    assert.ok(pass.duration >= 8 && pass.duration <= 10, 'pass lasts around nine seconds');
    assert.ok(pass.v >= 45 && pass.v <= 90, 'believable light-aircraft speed in m/s');
    assert.ok(pass.d >= 60 && pass.d <= 220, 'believable closest slant distance in m');

    // Exact rest frequency at closest point of approach (t = 0).
    assert.equal(dopplerFrequency(0, pass), pass.f0);

    // Exact closed-form match across approaching, CPA, and receding instants.
    for (const t of [-4.5, -2.5, -1, 0, 1, 2.5, 4.5]) {
      const expected = pass.f0 / (1 + (pass.v / SPEED_OF_SOUND) * (pass.v * t) / Math.sqrt(pass.d * pass.d + (pass.v * t) ** 2));
      assert.ok(Math.abs(dopplerFrequency(t, pass) - expected) < 1e-12);
    }

    // Strictly decreasing S-curve over the pass, staying inside 100–400 Hz.
    const samples = dopplerCurve(pass, 90);
    for (let i = 1; i < samples.length; i++) {
      assert.ok(samples[i].freq < samples[i - 1].freq, 'pitch slides strictly downward');
      assert.ok(samples[i].freq >= 100 && samples[i].freq <= 400, 'tone stays in 100–400 Hz band');
    }

    // Acoustic Doppler asymmetry: approach shift above f0 exceeds recession drop below f0.
    const half = pass.duration / 2;
    const rise = dopplerFrequency(-half, pass) - pass.f0;
    const drop = pass.f0 - dopplerFrequency(half, pass);
    assert.ok(rise > drop, 'true acoustic 1/(1+v_r/c) curve rises more on approach than it falls receding');

    // Exact central derivative df/dt|_0 = -f0 * v^2 / (c * d).
    const eps = 1e-4;
    const numericSlope = (dopplerFrequency(eps, pass) - dopplerFrequency(-eps, pass)) / (2 * eps);
    const exactSlope = -(pass.f0 * pass.v * pass.v) / (SPEED_OF_SOUND * pass.d);
    assert.ok(Math.abs(numericSlope - exactSlope) / Math.abs(exactSlope) < 1e-6);

    // Amplitude envelope is 0 at boundaries and peaks cleanly at closest approach.
    assert.equal(dopplerAmplitude(-half, pass), 0);
    assert.equal(dopplerAmplitude(half, pass), 0);
    assert.ok(Math.abs(dopplerAmplitude(0, pass) - 1) < 1e-9);
    assert.ok(dopplerAmplitude(0, pass) > dopplerAmplitude(-half * .6, pass));
    assert.ok(dopplerAmplitude(0, pass) > dopplerAmplitude(half * .6, pass));
  }
});

test('propeller stir turns a few degrees through closest approach and settles cleanly', async () => {
  const { propellerStirAngle } = await import('../site/charm-flyover.js');

  assert.equal(propellerStirAngle(0, 1, 1).angle, 0);
  assert.equal(propellerStirAngle(.2, 1, 1).angle, 0);
  const mid = propellerStirAngle(.55, 1, 1);
  const end = propellerStirAngle(1, 1, 1);
  assert.ok(mid.angle > 0 && mid.angle < end.angle * 1.25, 'propeller turns smoothly across CPA');
  assert.ok(end.angle > .15 && end.angle < .35, 'settles a few degrees (~14°) turned');
  assert.equal(end.roll, 0, 'airframe roll returns to rest');
  assert.equal(end.angle, end.settled);

  // Open window produces a slightly stronger stir than closed window.
  assert.ok(Math.abs(propellerStirAngle(1, -1, 1.45).angle) > Math.abs(propellerStirAngle(1, -1, 1).angle));
  assert.ok(propellerStirAngle(1, -1, 1).angle < 0, 'direction sign matches pass heading');
});

test('three fast propeller flicks trigger a flyover while slow turns and tiny slips do not', async () => {
  const { createFlickDetector } = await import('../site/charm-flyover.js');
  const detector = createFlickDetector();

  // Slow deliberate turn and tiny accidental slip are ignored.
  assert.equal(detector.record({ peak: 3.5, travel: .08, rate: .14 }, 1000), false);
  assert.equal(detector.record({ peak: 18, travel: .01, rate: .9 }, 1100), false);
  assert.equal(detector.count(), 0);

  // Two fast flicks do not trigger yet.
  assert.equal(detector.record({ peak: 16, travel: .06, rate: .75 }, 2000), false);
  assert.equal(detector.record({ peak: 14, travel: .05, rate: .65 }, 2500), false);
  assert.equal(detector.count(), 2);

  // Third fast flick within the window calls the flyover in and resets the counter.
  assert.equal(detector.record({ peak: 19, travel: .07, rate: .85 }, 3100), true);
  assert.equal(detector.count(), 0);

  // Expired gap clears earlier flicks so three scattered flicks minutes apart do not trigger.
  assert.equal(detector.record({ peak: 18, travel: .07, rate: .8 }, 10000), false);
  assert.equal(detector.record({ peak: 18, travel: .07, rate: .8 }, 10600), false);
  assert.equal(detector.record({ peak: 18, travel: .07, rate: .8 }, 14000), false);
  assert.equal(detector.count(), 1);
});

test('desk-sound flyover voice stays silent when sound is off and tracks the Doppler curve when on', async () => {
  const html = readFileSync('site/index.html', 'utf8');
  const { window } = new JSDOM(html, { url: 'https://itsdavis.com/' });
  Object.defineProperty(window.document, 'hidden', { value: false, configurable: true });

  const oscillators = [], filters = [], panners = [];
  class FakeParam {
    constructor(v = 0) { this.value = v; this.targets = []; }
    setValueAtTime(v) { this.value = v; }
    exponentialRampToValueAtTime(v) { this.value = v; }
    linearRampToValueAtTime(v) { this.value = v; }
    setTargetAtTime(v) { this.value = v; this.targets.push(v); }
  }
  class FakeNode { connect(d) { return d; } disconnect() {} }
  class FakeAudioContext {
    constructor() {
      this.state = 'running'; this.currentTime = 0; this.sampleRate = 44100;
      this.destination = new FakeNode();
    }
    resume() { return Promise.resolve(); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
    createGain() { const n = new FakeNode(); n.gain = new FakeParam(1); return n; }
    createDynamicsCompressor() {
      const n = new FakeNode();
      n.threshold = new FakeParam(); n.knee = new FakeParam(); n.ratio = new FakeParam();
      n.attack = new FakeParam(); n.release = new FakeParam();
      return n;
    }
    createBiquadFilter() {
      const n = new FakeNode();
      n.type = 'lowpass'; n.frequency = new FakeParam(350); n.Q = new FakeParam(1);
      filters.push(n);
      return n;
    }
    createStereoPanner() { const n = new FakeNode(); n.pan = new FakeParam(0); panners.push(n); return n; }
    createBuffer(ch, len) { const d = new Float32Array(len); return { duration: len / this.sampleRate, getChannelData: () => d }; }
    createBufferSource() { const n = new FakeNode(); n.start = () => {}; n.stop = () => { n.stopped = true; }; return n; }
    createOscillator() {
      const n = new FakeNode();
      n.type = 'sine'; n.frequency = new FakeParam(440);
      n.start = () => {}; n.stop = () => { n.stopped = true; };
      oscillators.push(n);
      return n;
    }
  }

  window.AudioContext = FakeAudioContext;
  window.matchMedia = () => ({ matches: false, addEventListener() {} });
  const prev = {
    window: global.window, document: global.document,
    matchMedia: global.matchMedia, MutationObserver: global.MutationObserver,
  };
  Object.assign(global, {
    window, document: window.document,
    matchMedia: window.matchMedia, MutationObserver: window.MutationObserver,
  });

  try {
    const { createDeskSound } = await import(pathToFileURL('site/desk-sound.js').href + '?flyover-test=1');
    const { FLYOVER_PROFILES, dopplerFrequency } = await import('../site/charm-flyover.js');
    const stage = window.document.querySelector('.desktop-picture');
    const sound = createDeskSound(stage);

    // Off by default: no _sound hook, no AudioContext created.
    assert.equal(stage._sound, undefined);
    assert.equal(sound.hasContext(), false);

    // Enable sound and drive a pass using the shared Doppler curve.
    sound.setEnabled(true, true);
    const pass = FLYOVER_PROFILES[0];
    const fApproach = dopplerFrequency(-3, pass);
    const fCpa = dopplerFrequency(0, pass);
    const fRecede = dopplerFrequency(3, pass);

    stage._sound('flyover', { active: true, freq: fApproach, amp: .45, pan: -.4, windowOpen: false, drapes: 0 });
    stage._sound('flyover', { active: true, freq: fCpa, amp: 1, pan: 0, windowOpen: true, drapes: 0 });
    stage._sound('flyover', { active: true, freq: fRecede, amp: .45, pan: .4, windowOpen: true, drapes: 0 });

    assert.equal(oscillators.length, 3, 'fundamental, sub-harmonic, and 1.5x overtone share one voice');
    const fundTargets = oscillators[0].frequency.targets;
    assert.equal(fundTargets.length, 3);
    assert.ok(fundTargets[0] > fundTargets[1] && fundTargets[1] > fundTargets[2], 'drone pitch falls along Doppler curve');
    assert.ok(Math.abs(fundTargets[1] - pass.f0) < 1e-6);

    // Room lowpass opens up when window sash is open.
    const roomLp = filters.find(f => f.type === 'lowpass');
    assert.ok(roomLp.frequency.targets[1] > roomLp.frequency.targets[0], 'open window raises room lowpass cutoff');
    assert.ok(panners[0].pan.targets[0] < 0 && panners[0].pan.targets[2] > 0, 'drone pans across the study');

    // Stopping releases all oscillators cleanly.
    stage._sound('flyover', { active: false });
    assert.ok(oscillators.every(o => o.stopped), 'stopping flyover ends every oscillator');
    sound.setEnabled(false);
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete global[k];
      else global[k] = v;
    }
    window.close();
  }
});
