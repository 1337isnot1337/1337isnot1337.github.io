const { test } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');

function makeNode(T, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  return g;
}

function makeHarness(T, { reduced = false, perf = false, software = false } = {}) {
  const dom = new JSDOM(
    '<div id="studio"><div class="stage"><a data-object="plane" href="#flyover">DOPPLERGEIST</a></div><dialog class="drawer-post"></dialog></div>',
    { url: 'https://itsdavis.com/' }
  );
  globalThis.document = dom.window.document;
  globalThis.CustomEvent = dom.window.CustomEvent;
  globalThis.Event = dom.window.Event;
  globalThis.KeyboardEvent = dom.window.KeyboardEvent;
  globalThis.localStorage = dom.window.localStorage;
  globalThis.sessionStorage = dom.window.sessionStorage;

  const details = new Map();
  const detailNames = [
    'hutch-back','rear-screw','rear-pencil','reverse-plaque','screw','screw-socket','fitted-screw',
    'drawer-stamp','under-eye','pupil','drawer-note','liner','crumb-plan','marble','handle',
    'shade','shade-hinge','listen','lamplit-scratches','rabbit-shadow','pad-guide','pad-corner',
    'bookmark','ribbon','wax','split-wax','top-envelope','envelope-flap','contact-card','errata',
    'loose-sheet','scratch','flat-sketch','folded-sketch','moth','moth-wing--1','moth-wing-1',
    'propeller','airframe','flight-marker-track','flyover','glass-glare','service-flap','service-diagram',
    'tuner','gain','sweep','scope-strip','scope-cursor','scope-glow','cable','nibbled-leaf',
    'whole-leaf','bitten-leaf','caterpillar','fallen-leaf','pressed-leaf','dew','dew-track',
    'falling-dew','ripple','sprout','springtail','paper-star','binder','binder-arm--1','binder-arm-1',
    'folder-page-0','folder-page-1','folder-page-2','folder-page-3',
    'cup-pencil-0','cup-pencil-1','cup-pencil-2','cup-pencil-3',
    'proof-volume','archive-volume',
    'tape-back','stage-lights','tape-light-edge','reel-0','reel-1','eaten-tape','tape-pencil',
  ];
  for (const name of detailNames) details.set(name, makeNode(T));
  details.get('airframe').position.set(-.04, .58, -.15);
  details.get('airframe').rotation.set(-.065, -.59, -.045, 'YXZ');
  const targets = new Map();
  for (const id of ['keepsake','plant','pencil','rose-pencil','file','book','plane','letters','tape']) {
    targets.set(id, { root: makeNode(T) });
  }
  const cover = makeNode(T);
  const lamp = makeNode(T, 2, 0, -1);
  const model = {
    details, targets, cover, lamp,
    pencilBounds: { book: 1.5, mat: 2.5 },
    sketchTexture: { image: null },
    tuneScope() {}, flexCable() {}, projectLampShadow() {}, titleLooseFile() {},
  };
  let redraws = 0;
  let isPerf = perf;
  const stage = dom.window.document.querySelector('.stage');
  return {
    dom, stage, model,
    redraw: () => redraws++,
    getRedraws: () => redraws,
    reduced: { matches: reduced },
    isPerformance: () => isPerf,
    setPerformance: v => { isPerf = v; },
    software,
  };
}

test('the airframe shares corners without smearing paint across the panel seams', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { airframeGeometry } = await import('../site/model-plane.js');
  const { attributes, index } = airframeGeometry();
  assert.equal(index.count / 3, 3264);
  assert.ok(attributes.position.count < index.count / 3);
  const colors = new Set(), color = new T.Color();
  const paint = i => color.fromBufferAttribute(attributes.color, index.getX(i)).getHex();
  for (let i = 0; i < index.count; i += 3) {
    const face = paint(i);
    assert.equal(paint(i+1), face);
    assert.equal(paint(i+2), face);
    colors.add(face);
  }
  assert.deepEqual(colors, new Set([0xf3dfb4, 0xb94c40, 0x783e38, 0x426571]));
});

test('propeller flick kicks counter-torque roll and nose-up pitch, clears the base, and settles to zero active frames', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { deskLife } = await import('../site/desk-life.js');
  const { stage, model, redraw, reduced, isPerformance } = makeHarness(T);
  const life = deskLife(stage, () => model, redraw, reduced, isPerformance, false);
  const posture = { yaw: 0, below: 0, rear: 0 };
  const previews = new Map();
  let t = 1000;
  const step = (dt = .016, simple = false) =>
    life.update(t += dt * 1000, dt, 0, false, '', posture, 0, previews, 0, '', simple);

  assert.equal(step().active, false, 'resting plane starts inactive');
  const airframe = model.details.get('airframe');
  const prop = model.details.get('propeller');
  const restProp = prop.rotation.z;

  // Positive flick spins propeller +Z and recoils airframe negative in roll (Newton third law).
  life.gestures.propeller(.12, 0);
  let minRoll = 0, maxRoll = 0, minPitch = 0, maxPitch = -1, sawSettled = false;
  let last = { active: true };
  for (let i = 0; i < 320; i++) {
    last = step(.016);
    const roll = airframe.rotation.z + .045;
    const pitch = airframe.rotation.x + .065;
    minRoll = Math.min(minRoll, roll);
    maxRoll = Math.max(maxRoll, roll);
    minPitch = Math.min(minPitch, pitch);
    maxPitch = Math.max(maxPitch, pitch);
    if (last.settled) sawSettled = true;
    if (!last.active && i > 10) break;
  }
  assert.ok(prop.rotation.z > restProp + 4, 'propeller spun cleanly');
  assert.ok(minRoll < -.12, `expected clear negative counter-torque roll dip, got ${minRoll}`);
  assert.ok(maxRoll > .02, `expected underdamped positive rebound, got ${maxRoll}`);
  assert.ok(minPitch < -.015, `expected subtle nose-up pitch kick, got ${minPitch}`);
  assert.ok(maxPitch <= .0351, `nose-down pitch must stay inside collar stop, got ${maxPitch}`);
  assert.equal(last.active, false, 'plane settles to 0 active frames');
  assert.equal(sawSettled, true, 'settled flag fires when gimbal stops');
  assert.equal(airframe.rotation.order, 'YXZ');
  assert.ok(Math.abs(airframe.position.x + .04) < 1e-6);
  assert.ok(Math.abs(airframe.position.y - .58) < 1e-6);
  assert.ok(Math.abs(airframe.position.z + .15) < 1e-6);
  assert.ok(Math.abs(airframe.rotation.x + .065) < 1e-6);
  assert.ok(Math.abs(airframe.rotation.y + .59) < 1e-6);
  assert.ok(Math.abs(airframe.rotation.z + .045) < 1e-6);

  // Opposite flick recoils the opposite wing (+roll).
  life.gestures.propeller(-.12, 0);
  let oppMaxRoll = 0;
  for (let i = 0; i < 40; i++) {
    step(.016);
    oppMaxRoll = Math.max(oppMaxRoll, airframe.rotation.z + .045);
  }
  assert.ok(oppMaxRoll > .12, `expected opposite-wing positive roll on reverse flick, got ${oppMaxRoll}`);
});

test('lifted and twisted airframe drops under gravity, bounces on the brass post, overshoots yaw, and settles', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { deskLife } = await import('../site/desk-life.js');
  const { stage, model, redraw, reduced, isPerformance } = makeHarness(T);
  const life = deskLife(stage, () => model, redraw, reduced, isPerformance, false);
  const posture = { yaw: 0, below: 0, rear: 0 };
  const previews = new Map();
  let t = 1000;
  const step = (dt = .016) =>
    life.update(t += dt * 1000, dt, 0, false, '', posture, 0, previews, 0, '', false);

  step();
  const airframe = model.details.get('airframe');

  // Lift slightly (below inspection threshold) and twist right, then release.
  life.gestures.airframe(.08, -.05);
  step(.016);
  assert.ok(airframe.position.y > .75, 'airframe lifted while held');
  assert.ok(airframe.rotation.y > -.35, 'airframe yawed while held');
  life.releaseProps(false);

  let prevY = airframe.position.y - .58, fell = false, touchedSeat = false, bouncedUp = false, overshotYaw = false, seatRoll = 0;
  let last = { active: true };
  for (let i = 0; i < 200; i++) {
    last = step(.016);
    const y = airframe.position.y - .58;
    const yawOff = airframe.rotation.y + .59;
    if (y < prevY - .001) fell = true;
    if (y <= .015) touchedSeat = true;
    if (fell && touchedSeat && y > prevY + .001) bouncedUp = true;
    if (yawOff < -.02) overshotYaw = true;
    if (touchedSeat) seatRoll = Math.max(seatRoll, Math.abs(airframe.rotation.z + .045 - yawOff * .15));
    prevY = y;
    if (!last.active && i > 10) break;
  }
  assert.equal(touchedSeat, true, 'dropped onto the brass post');
  assert.equal(bouncedUp, true, 'rebounded slightly on seating');
  assert.equal(overshotYaw, true, 'torsional yaw spring overshot rest slightly');
  assert.ok(seatRoll > .03, `seating imparted visible gimbal wobble (${seatRoll})`);
  assert.equal(last.active, false, 'settled cleanly to rest');

  // Closing the 3D inspector also drops from .34 and wobbles onto the post.
  life.inspect('airframe', 'plane', {}, 'close');
  let maxDropWobble = 0;
  for (let i = 0; i < 160; i++) {
    last = step(.016);
    maxDropWobble = Math.max(maxDropWobble, Math.abs(airframe.rotation.z + .045));
    if (!last.active && i > 10) break;
  }
  assert.ok(maxDropWobble > .04, `inspector close drop wobbles on seat (${maxDropWobble})`);
  assert.equal(last.active, false, 'inspector close drop settles to rest');
});

test('keyboard P flicks the propeller with recoil in normal mode, snaps in reduced motion, and performance mode snaps mid-wobble', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { deskLife } = await import('../site/desk-life.js');

  // Normal mode P key + runtime performance-mode switch mid-wobble.
  {
    const { dom, stage, model, redraw, reduced, isPerformance, setPerformance } = makeHarness(T);
    const life = deskLife(stage, () => model, redraw, reduced, isPerformance, false);
    const posture = { yaw: 0, below: 0, rear: 0 };
    const previews = new Map();
    let t = 1000;
    const step = (simple = false) =>
      life.update(t += 16, .016, 0, false, '', posture, 0, previews, 0, '', simple);
    step();

    const planeLink = dom.window.document.querySelector('[data-object="plane"]');
    planeLink.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'p', bubbles: true, cancelable: true }));
    for (let i = 0; i < 10; i++) step(false);
    const airframe = model.details.get('airframe');
    assert.ok(airframe.rotation.z + .045 < -.10, 'P key triggers visible wing torque recoil');

    // Switching performance mode ON mid-wobble immediately levels the gimbal cleanly.
    setPerformance(true);
    life.calm();
    step(true);
    assert.ok(Math.abs(airframe.rotation.z + .045) < 1e-6, 'performance mode levels roll immediately');
    assert.ok(Math.abs(airframe.rotation.x + .065) < 1e-6, 'performance mode levels pitch immediately');
    assert.ok(Math.abs(airframe.position.x + .04) < 1e-6, 'performance mode restores exact pivot x');
  }

  // Reduced motion: P steps propeller angle immediately with zero gimbal wobble or active loop.
  {
    const { dom, stage, model, redraw, reduced, isPerformance } = makeHarness(T, { reduced: true });
    const life = deskLife(stage, () => model, redraw, reduced, isPerformance, false);
    const posture = { yaw: 0, below: 0, rear: 0 };
    const previews = new Map();
    let t = 1000;
    const step = () => life.update(t += 16, .016, 0, false, '', posture, 0, previews, 0, '', false);
    step();
    const prop = model.details.get('propeller');
    const airframe = model.details.get('airframe');
    const before = prop.rotation.z;

    const planeLink = dom.window.document.querySelector('[data-object="plane"]');
    planeLink.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'P', bubbles: true, cancelable: true }));
    const res = step();
    assert.ok(Math.abs(prop.rotation.z - before - Math.PI / 3) < 1e-6, 'reduced motion steps propeller directly');
    assert.ok(Math.abs(airframe.rotation.z + .045) < 1e-6, 'reduced motion skips gimbal recoil');
    assert.equal(res.active, false, 'reduced motion draws zero extra frames');
  }
});
