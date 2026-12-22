const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

test('desk-charms.js loads charm-striking-clocks.js lazily', () => {
  const charms = fs.readFileSync(path.join(__dirname, '../site/desk-charms.js'), 'utf8');
  assert.match(charms, /import\(['"]\.\/charm-striking-clocks\.js\?v=\d+['"]\)/);
});

test('shelf-clock kinematics count 1..12 strikes, swing hammer smoothly, and settle at rest', async () => {
  const {
    HAMMER_REST, STRIKE_STEP, STRIKE_IMPACT, STRIKE_TAIL,
    hourStrikes, msUntilNextHour, strikePose, clockHands, applyStrike, setClock
  } = await import(pathToFileURL('site/shelf-clock.js').href + '?t=1');

  assert.equal(hourStrikes(new Date(2026, 11, 8, 0, 5)), 12);
  assert.equal(hourStrikes(new Date(2026, 11, 8, 1, 0)), 1);
  assert.equal(hourStrikes(new Date(2026, 11, 8, 12, 30)), 12);
  assert.equal(hourStrikes(new Date(2026, 11, 8, 13, 0)), 1);
  assert.equal(hourStrikes(new Date(2026, 11, 8, 23, 59)), 11);

  const ms = msUntilNextHour(new Date(2026, 11, 8, 23, 30, 0, 0));
  assert.equal(ms, 30 * 60 * 1000 + 50, 'schedules directly to next local hour rollover');

  // Verify wind-up -> impact -> bounce -> settle across 4 strikes.
  const start = strikePose(0, 4);
  assert.equal(start.hammer, HAMMER_REST);
  assert.equal(start.hitIndex, -1);
  assert.equal(start.done, false);

  const cocked = strikePose(STRIKE_IMPACT * 0.68, 4);
  assert.ok(cocked.hammer < HAMMER_REST - 0.5, 'hammer pulls back before striking');

  const impact = strikePose(STRIKE_IMPACT, 4);
  assert.ok(impact.hammer > 0.3, 'hammer strikes forward onto brass dome');
  assert.equal(impact.hitIndex, 0);

  const seenHits = new Set();
  for (let msTime = 0; msTime < 4 * STRIKE_STEP + STRIKE_TAIL; msTime += 16) {
    const pose = strikePose(msTime, 4);
    if (pose.hitIndex >= 0) seenHits.add(pose.hitIndex);
  }
  assert.deepEqual([...seenHits], [0, 1, 2, 3], 'fires each beat index 0..3 once');

  const end = strikePose(3 * STRIKE_STEP + STRIKE_IMPACT + STRIKE_TAIL + 5, 4);
  assert.equal(end.done, true);
  assert.equal(end.hammer, HAMMER_REST);
  assert.equal(end.tremor, 0);

  // clockHands finds hour, minute, second and hammer.
  const nodes = [
    { userData: { shelfPart: 'clock-hand-hour' }, rotation: { z: 0 } },
    { userData: { shelfPart: 'clock-hand-minute' }, rotation: { z: 0 } },
    { userData: { shelfPart: 'clock-hand-second' }, rotation: { z: 0 } },
    { userData: { shelfPart: 'clock-hammer' }, rotation: { z: HAMMER_REST } },
  ];
  const hands = clockHands({ traverse(fn) { nodes.forEach(fn); } });
  assert.ok(hands.hour && hands.minute && hands.second && hands.hammer);
  setClock(hands, new Date(2026, 11, 8, 3, 0, 0));
  applyStrike(hands, { hammer: 0.34, tremor: 0.03 });
  assert.equal(hands.hammer.rotation.z, 0.34);
  assert.ok(Math.abs(hands.second.rotation.z - 0.03) < 1e-6);
});

test('charm-striking-clocks waits with one hour timer, never wakes when off-screen, and strikes visibly with optional stage._sound', async () => {
  const { default: strikingClocks } = await import(pathToFileURL('site/charm-striking-clocks.js').href + '?t=1');
  const { HAMMER_REST, STRIKE_STEP, STRIKE_IMPACT, STRIKE_TAIL } = await import(pathToFileURL('site/shelf-clock.js').href + '?t=2');

  const scheduled = [];
  const origSetTimeout = global.setTimeout;
  const origClearTimeout = global.clearTimeout;
  let nextId = 1;
  global.setTimeout = (fn, delay) => {
    const entry = { id: nextId++, fn, delay, cleared: false };
    scheduled.push(entry);
    return entry.id;
  };
  global.clearTimeout = id => {
    const entry = scheduled.find(e => e.id === id);
    if (entry) entry.cleared = true;
  };

  try {
    const makeHands = () => ({
      hour: { rotation: { z: 0 } },
      minute: { rotation: { z: 0 } },
      second: { rotation: { z: 0 } },
      hammer: { rotation: { z: HAMMER_REST } },
    });
    const clockBtn = { hidden: true };
    let redraws = 0;
    const sounds = [];
    const hands = makeHands();
    const stage = {
      querySelector(sel) { return sel === '[data-object="prop-calibration-clock"]' ? clockBtn : null; },
      _sound: undefined,
    };
    const desk = {
      stage,
      model: { roomClocks: new Map([['prop-calibration-clock', hands]]) },
      redraw() { redraws++; },
      watching: () => true,
      reduced: () => false,
    };

    const charm = strikingClocks(desk);
    assert.equal(scheduled.length, 1, 'arms exactly one setTimeout to the next hour');
    assert.ok(scheduled[0].delay >= 200 && scheduled[0].delay <= 3600050);

    // Case 1: hour arrives while clock is off-screen -> resting desk MUST NOT wake.
    scheduled[0].fn();
    assert.equal(redraws, 0, 'off-screen clock does not wake a resting desk');
    assert.equal(charm.frame(performance.now()), false);

    // Case 2: clock is in view, sound OFF -> visible strike runs and stops cleanly.
    clockBtn.hidden = false;
    const activeTimer = scheduled.findLast(e => !e.cleared);
    activeTimer.fn();
    assert.equal(redraws, 1, 'visible clock wakes the desk on the hour');
    const t0 = performance.now();
    assert.equal(charm.frame(t0 + STRIKE_IMPACT), true, 'actively striking on beat 1');
    assert.ok(hands.hammer.rotation.z > 0.2, 'hammer visibly moves onto bell dome');
    assert.equal(sounds.length, 0, 'silent when stage._sound is unset');
    // Jump past max 12-strike end -> settles cleanly to rest.
    assert.equal(charm.frame(t0 + 12 * STRIKE_STEP + STRIKE_TAIL + 100), false, 'returns to rest after striking');
    assert.equal(hands.hammer.rotation.z, HAMMER_REST, 'hammer returns to rest angle');

    // Case 3: clock is in view, sound ON -> chimes strictly through stage._sound.
    stage._sound = (...args) => sounds.push(args);
    const activeTimer2 = scheduled.findLast(e => !e.cleared);
    activeTimer2.fn();
    const t1 = performance.now();
    charm.frame(t1 + STRIKE_IMPACT);
    assert.ok(sounds.length >= 2 && sounds.every(s => s[0] === 'tone'), 'bell chimes route through stage._sound tone');

    charm.dispose();
    assert.equal(hands.hammer.rotation.z, HAMMER_REST);
    assert.ok(scheduled.every(e => e.cleared || e.fn !== undefined));
  } finally {
    global.setTimeout = origSetTimeout;
    global.clearTimeout = origClearTimeout;
  }
});

test('inspected clock strikes local hour, animates hammer, and cancels on stop', async () => {
  const { shelfGems } = await import(pathToFileURL('site/shelf-gems.js').href + '?t=3');
  const { HAMMER_REST, STRIKE_STEP, STRIKE_IMPACT, STRIKE_TAIL, hourStrikes } = await import(pathToFileURL('site/shelf-clock.js').href + '?t=3');

  const html = fs.readFileSync('site/index.html', 'utf8');
  const { window } = new JSDOM(html, { url: 'https://itsdavis.com/' });
  const prev = { window: global.window, document: global.document, localStorage: global.localStorage };
  const calls = [];
  const stage = window.document.querySelector('.desktop-picture');
  stage.dataset.soundMode = 'on';
  stage._sound = (...args) => calls.push(args);
  Object.assign(global, { window, document: window.document, localStorage: window.localStorage });

  try {
    const hammer = { userData: { shelfPart: 'clock-hammer' }, rotation: { z: HAMMER_REST } };
    const nodes = [
      { userData: { shelfPart: 'clock-hand-hour' }, rotation: { z: 0 } },
      { userData: { shelfPart: 'clock-hand-minute' }, rotation: { z: 0 } },
      { userData: { shelfPart: 'clock-hand-second' }, rotation: { z: 0 } },
      hammer,
    ];
    const copy = { userData: { shelfKind: 'dial', dialLabel: 'Hall clock' }, traverse(fn) { nodes.forEach(fn); } };
    const gem = shelfGems(copy, new Map());
    assert.equal(gem.primary, 'dial-face');

    const expected = hourStrikes(new Date());
    assert.equal(gem.activate('clock-hammer', false), true, 'hammer control also activates strike');
    const t0 = performance.now();
    let beatCalls = 0;
    for (let ms = 0; ms <= expected * STRIKE_STEP + STRIKE_TAIL + 50; ms += 40) {
      const before = calls.length;
      const running = gem.paint(t0 + ms, 0.04, null, false);
      if (calls.length > before) beatCalls++;
      if (!running) break;
    }
    assert.equal(beatCalls, expected, 'rings once per local hour strike');
    assert.equal(hammer.rotation.z, HAMMER_REST, 'hammer returns cleanly to rest');

    // Reduced motion returns false from paint (no continuous loop) and cancels cleanly on stop().
    assert.equal(gem.activate('dial-face', true), true);
    assert.equal(gem.paint(performance.now(), 0.016, null, true), false);
    gem.stop();
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete global[k];
      else global[k] = v;
    }
    window.close();
  }
});

test('thinShelves pins both room clocks without increasing ledge item count', () => {
  const src = fs.readFileSync('site/room-objects.js', 'utf8');
  assert.match(src, /const isClock=row=>row\[2\]==='dial'&&row\[0\]\.endsWith\('-clock'\)/);
  assert.match(src, /slice\(0,Math\.floor\(rows\.length\/2\)\)/);
});

test('postcard postmark carries local date and almanac notes without location', () => {
  const html = fs.readFileSync('site/index.html', 'utf8');
  const studioSource = fs.readFileSync('site/studio.js', 'utf8')
    .replace(/import\(['"]\.\/desk-moths\.js\?v=\d+['"]\)/, 'Promise.resolve()')
    .replace("import('./desk-sound.js?v=2')", 'Promise.resolve({createDeskSound:()=>({setEnabled(){}})})');

  const checkDate = (isoDate, expectMatch) => {
    const fixed = new Date(isoDate);
    const { window } = new JSDOM(html, {
      url: 'https://itsdavis.com/',
      runScripts: 'dangerously',
      beforeParse(win) {
        const RealDate = win.Date;
        class FixedDate extends RealDate {
          constructor(...args) { super(...(args.length ? args : [fixed.getTime()])); }
          static now() { return fixed.getTime(); }
        }
        win.Date = FixedDate;
        win.matchMedia = () => ({ matches: false, addEventListener() {} });
        win.IntersectionObserver = class { observe() {} };
        win.ResizeObserver = class { observe() {} };
        win.fetch = () => Promise.resolve({ ok: false });
      }
    });
    window.eval(studioSource);
    const drawer = window.document.querySelector('[data-object="drawer"]');
    const keepsake = window.document.querySelector('[data-object="keepsake"]');
    const post = window.document.querySelector('.drawer-post');
    post.showModal = () => { post.open = true; };
    drawer.click();
    keepsake.click();
    const text = window.document.querySelector('.postmark').textContent;
    assert.match(text, expectMatch, `postmark "${text}" matches ${expectMatch}`);
    window.close();
  };

  checkDate('2026-03-14T11:00:00', /Mar 14.*Pi Day · 3\.14159/);
  checkDate('2026-11-13T14:00:00', /Nov 13.*Friday the 13th/);
  checkDate('2026-12-08T10:00:00', /Dec 8.*paper edition/);
});
