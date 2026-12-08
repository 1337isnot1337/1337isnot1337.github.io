const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { JSDOM } = require('jsdom');

function makeNode(T, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  return g;
}

function makeDeskStub(T, reducedMatches = false) {
  const dom = new JSDOM('<div id="studio"><div class="stage"><button data-object="poster-switch" aria-pressed="false"></button></div><dialog class="drawer-post"></dialog></div>', { url: 'https://itsdavis.com/' });
  globalThis.document = dom.window.document;
  globalThis.CustomEvent = dom.window.CustomEvent;
  globalThis.Event = dom.window.Event;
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
  const targets = new Map();
  for (const id of ['keepsake','plant','pencil','rose-pencil','file','book','plane','letters','tape']) {
    targets.set(id, { root: makeNode(T) });
  }
  const desk = makeNode(T);
  const cover = makeNode(T);
  const lamp = makeNode(T, 3.9, 0.018, -0.85);
  const shadeHinge = details.get('shade-hinge');
  shadeHinge.position.set(-0.23, 1.58, 0.16);
  const shade = details.get('shade');
  shade.position.set(-0.01, -0.04, 0.02);
  shadeHinge.add(shade);
  lamp.add(shadeHinge);
  desk.add(lamp);

  const moth = details.get('moth');
  moth.add(details.get('moth-wing--1'), details.get('moth-wing-1'));
  desk.add(moth);
  desk.updateMatrixWorld(true);

  const model = {
    desk, details, targets, cover, lamp,
    pencilBounds: { book: 1.5, mat: 2.5 },
    sketchTexture: { image: null },
    tuneScope() {}, flexCable() {}, projectLampShadow() {}, titleLooseFile() {},
  };
  let redraws = 0;
  const stage = dom.window.document.querySelector('.stage');
  return { dom, stage, model, redraw: () => redraws++, getRedraws: () => redraws, reduced: { matches: reducedMatches } };
}

test('seasonal moth delay shortens in summer and lengthens in winter', async () => {
  const { seasonalMothDelay } = await import('../site/desk-life.js');
  assert.equal(seasonalMothDelay(new Date(2026, 6, 15)), 9000, 'July is summer (9 s)');
  assert.equal(seasonalMothDelay(new Date(2026, 4, 1)), 9000, 'May is summer (9 s)');
  assert.equal(seasonalMothDelay(new Date(2026, 8, 30)), 9000, 'September is summer (9 s)');
  assert.equal(seasonalMothDelay(new Date(2026, 3, 15)), 14000, 'April is spring (14 s)');
  assert.equal(seasonalMothDelay(new Date(2026, 9, 15)), 14000, 'October is autumn (14 s)');
  assert.equal(seasonalMothDelay(new Date(2026, 11, 8)), 14000, 'December keeps the usual 14 s');
  assert.equal(seasonalMothDelay(new Date(2026, 0, 20)), 14000, 'January keeps the usual 14 s');
  assert.equal(seasonalMothDelay(new Date(2026, 1, 10)), 14000, 'February keeps the usual 14 s');
});

test('lamp moth triggers, settles to zero frames, flees startle, and hides in performance mode', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { deskLife, seasonalMothDelay } = await import('../site/desk-life.js');
  const { dom, stage, model, redraw, reduced } = makeDeskStub(T);
  let perf = false;
  const life = deskLife(stage, () => model, redraw, reduced, () => perf);
  const posture = { yaw: 0, below: 0, rear: 0 };
  const previews = new Map();
  const delay = seasonalMothDelay();
  const moth = model.details.get('moth');

  // Lamp off: moth stays hidden and does not ask for wakeups.
  let now = performance.now();
  let ev = life.update(now, .016, 0, false, '', posture, 0, previews, 0, '', false);
  assert.equal(moth.visible, false);
  assert.equal(ev.wakeAt, 0);

  // Lamp on: schedules a wake at mothIdle + delay while remaining hidden before arrival.
  life.lampChange(true);
  now = performance.now() + 100;
  ev = life.update(now, .016, 0, true, '', posture, 0, previews, 0, '', false);
  assert.equal(moth.visible, false);
  assert.ok(ev.wakeAt > now && ev.wakeAt <= now + delay + 100);

  // Summoning brings the moth immediately in flight, then settles to 0 active frames after 8 s.
  life.summonMoth();
  now = performance.now() + 50;
  ev = life.update(now, .016, 0, true, '', posture, 0, previews, 0, '', false);
  assert.equal(moth.visible, true);
  assert.equal(moth.userData.mothState.flying, true);
  assert.equal(ev.active, true);

  ev = life.update(now + 8200, .016, 0, true, '', posture, 0, previews, 0, '', false);
  assert.equal(moth.visible, true);
  assert.equal(moth.userData.mothState.flying, false);

  // Startle sets retreat state and settles after 380 ms.
  const scareTime = now + 8500;
  life.startleMoth(scareTime);
  ev = life.update(scareTime + 100, .016, 0, true, '', posture, 0, previews, 0, '', false);
  assert.equal(moth.userData.mothState.rest, true);
  assert.equal(moth.userData.mothState.flying, true);
  ev = life.update(scareTime + 500, .016, 0, true, '', posture, 0, previews, 0, '', false);
  assert.equal(moth.userData.mothState.flying, false);

  // Performance mode hides the moth completely.
  perf = true;
  ev = life.update(scareTime + 600, .016, 0, true, '', posture, 0, previews, 0, '', true);
  assert.equal(moth.visible, false);
  dom.window.close();
});

test('charm-moth is registered in desk-charms and mounts, poses, and disposes cleanly', async () => {
  const charmsSrc = readFileSync(join(__dirname, '../site/desk-charms.js'), 'utf8');
  assert.match(charmsSrc, /charm-moth\.js\?v=\d+/, 'desk-charms.js lists charm-moth.js');

  const T = await import('../site/vendor/three/three.module.min.js');
  const { default: mothCharm } = await import('../site/charm-moth.js');
  const { dom, stage, model, redraw } = makeDeskStub(T);

  // Stub 2D canvas context for procedural wing texture in JSDOM.
  const noop = () => {};
  const grad = { addColorStop: noop };
  dom.window.HTMLCanvasElement.prototype.getContext = () => ({
    save: noop, restore: noop, beginPath: noop, rect: noop, clip: noop, translate: noop, rotate: noop,
    createLinearGradient: () => grad, createRadialGradient: () => grad,
    fillRect: noop, moveTo: noop, lineTo: noop, quadraticCurveTo: noop, stroke: noop,
    ellipse: noop, arc: noop, fill: noop,
  });

  // Provide matching FrontSide and DoubleSide deskFinish materials on model.desk.
  const frontMat = new T.MeshStandardMaterial({ side: T.FrontSide, vertexColors: true });
  frontMat.userData.deskFinish = true;
  frontMat.customProgramCacheKey = () => 'desk-room/desk-surface';
  const doubleMat = new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true });
  doubleMat.userData.deskFinish = true;
  doubleMat.customProgramCacheKey = () => 'desk-room/desk-surface';
  model.desk.add(new T.Mesh(new T.BoxGeometry(.1, .1, .1), frontMat));
  model.desk.add(new T.Mesh(new T.BoxGeometry(.1, .1, .1), doubleMat));

  const moth = model.details.get('moth');
  let isReduced = false, isLampOn = true;
  const charm = mothCharm({
    T, model, stage, redraw,
    reduced: () => isReduced,
    lampOn: () => isLampOn,
    every() {},
  });

  assert.equal(moth.userData.charmMoth, true);
  assert.equal(model.details.get('moth-wing-1').visible, false, 'legacy wing hidden while sculpted moth is active');

  // Settled on shade rim: 0 frames requested.
  moth.userData.mothState = {
    visible: true, elapsed: 29000, delay: 20000, rest: false, scared: 0,
    inHand: false, lampAngle: 0, lampPitch: 0, flying: false,
  };
  assert.equal(charm.frame(10000, .016), false);

  // Startle flight returns true while fleeing, then false once perched on the hutch.
  moth.userData.mothState = {
    visible: true, elapsed: 29100, delay: 20000, rest: true, scared: 10100,
    inHand: false, lampAngle: 0, lampPitch: 0, flying: true,
  };
  assert.equal(charm.frame(10200, .016), true);
  assert.equal(charm.frame(10700, .016), false);

  // Reduced motion snaps straight to rest with 0 frames.
  isReduced = true;
  moth.userData.mothState = {
    visible: true, elapsed: 20500, delay: 20000, rest: false, scared: 0,
    inHand: false, lampAngle: 0, lampPitch: 0, flying: true,
  };
  assert.equal(charm.frame(11000, .016), false);

  // Dispose restores legacy children and clears charmMoth flag.
  charm.dispose();
  assert.equal(moth.userData.charmMoth, undefined);
  assert.equal(model.details.get('moth-wing-1').visible, true);
  dom.window.close();
});
