const { test } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');

function makeNode(T, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  return g;
}

function makeHarness(T, reducedMatches = false) {
  const dom = new JSDOM('<div id="studio"><div class="stage"></div><dialog class="drawer-post"></dialog></div>', { url: 'https://itsdavis.com/' });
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
  const cover = makeNode(T);
  const lamp = makeNode(T, 2, 0, -1);
  const model = {
    details, targets, cover, lamp,
    pencilBounds: { book: 1.5, mat: 2.5 },
    sketchTexture: { image: null },
    tuneScope() {}, flexCable() {}, projectLampShadow() {}, titleLooseFile() {},
  };
  let redraws = 0;
  const stage = dom.window.document.querySelector('.stage');
  return { dom, stage, model, redraw: () => redraws++, getRedraws: () => redraws, reduced: { matches: reducedMatches } };
}

test('folder binder clip pinches and rebounds, and inner sheets stagger without clipping', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { deskLife } = await import('../site/desk-life.js');
  const { dom, stage, model, redraw, reduced } = makeHarness(T);
  const life = deskLife(stage, () => model, redraw, reduced);
  const posture = { yaw: 0, below: 0, rear: 0 };
  const previews = new Map();
  let t = 1000;
  const step = (flap, activePart = '', book = 0, simple = false) =>
    life.update(t += 16, .016, 0, false, '', posture, flap, previews, book, activePart, simple);

  // Rest settles immediately.
  assert.equal(step(0).active, false);

  // Hovering binder pinches brass arms inward without lifting pages.
  previews.set('file', 1);
  for (let i = 0; i < 20; i++) step(0, 'binder');
  const pinchedArm = model.details.get('binder-arm-1').rotation.x;
  assert.ok(pinchedArm < .22 && pinchedArm > .14, `pinched arm ${pinchedArm}`);
  assert.ok(model.details.get('binder').rotation.x < -.08);

  // Leaving binder snaps back with slight spring-steel overshoot past rest (.28) and settles to 0.
  previews.delete('file');
  let maxArm = pinchedArm;
  let last = { active: true };
  for (let i = 0; i < 50; i++) {
    last = step(0, '');
    maxArm = Math.max(maxArm, model.details.get('binder-arm-1').rotation.x);
  }
  assert.ok(maxArm > .285, `expected spring rebound past .28, got ${maxArm}`);
  assert.equal(model.details.get('binder-arm-1').rotation.x, .28);
  assert.equal(last.active, false);

  // Opening folder cover staggers sheets top-down and settles to exact end state.
  previews.set('file', 1);
  for (let i = 0; i < 6; i++) step(.23, 'file-cover');
  const p1 = model.details.get('folder-page-1').position.z / 1;
  const p2 = model.details.get('folder-page-2').position.z / 2;
  const p3 = model.details.get('folder-page-3').position.z / 3;
  assert.ok(p3 > p2 && p2 > p1, `expected top-to-bottom stagger: ${p3} > ${p2} > ${p1}`);
  for (let i = 0; i < 60; i++) last = step(.23, 'file-cover');
  assert.equal(last.active, false);
  assert.ok(Math.abs(model.details.get('folder-page-3').position.z - .23 * .019 * 3) < 1e-6);

  // Closing from full open keeps top sheet bounded below the closing cover and settles cleanly.
  for (let i = 0; i < 50; i++) step(1, '');
  step(0, '');
  const topAfterClose = model.details.get('folder-page-3').position.z / (.019 * 3);
  assert.ok(topAfterClose <= .221, `closing sheet must stay under cover: ${topAfterClose}`);
  for (let i = 0; i < 70; i++) last = step(0, '');
  assert.equal(last.active, false);
  dom.window.close();
});

test('wax seal resists before top envelope lifts, and cracked letters reveal contact card', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { deskLife } = await import('../site/desk-life.js');
  const { dom, stage, model, redraw, reduced } = makeHarness(T);
  const life = deskLife(stage, () => model, redraw, reduced);
  const posture = { yaw: 0, below: 0, rear: 0 };
  const previews = new Map([['letters', 1]]);
  let t = 1000;
  const step = (activePart = '', simple = false) =>
    life.update(t += 16, .016, 0, false, '', posture, 0, previews, 0, activePart, simple);

  // Initial beat: wax holds the envelope back while flap stays tucked below .032 rad.
  let maxFlapSealed = 0;
  for (let i = 0; i < 6; i++) {
    step('wax');
    maxFlapSealed = Math.max(maxFlapSealed, -model.details.get('envelope-flap').rotation.x);
  }
  const earlyLift = -model.details.get('top-envelope').rotation.x;
  assert.ok(earlyLift < .035, `seal should hold back early lift, got ${earlyLift}`);
  assert.ok(maxFlapSealed > .018 && maxFlapSealed < .032, `sealed flap flex ${maxFlapSealed}`);
  assert.equal(model.details.get('contact-card').visible, false);

  // After seal yields, envelope lifts to its full -.073 end state and settles.
  let last = { active: true };
  for (let i = 0; i < 60; i++) {
    last = step('wax');
    maxFlapSealed = Math.max(maxFlapSealed, -model.details.get('envelope-flap').rotation.x);
  }
  assert.ok(maxFlapSealed < .032, `sealed flap must never clip wax: ${maxFlapSealed}`);
  assert.ok(Math.abs(model.details.get('top-envelope').rotation.x + .073) < 1e-6);
  assert.equal(last.active, false);

  // Leave settles cleanly to 0 without dipping positive (clipping lower envelope).
  previews.delete('letters');
  for (let i = 0; i < 60; i++) {
    last = step('');
    assert.ok(model.details.get('top-envelope').rotation.x <= 0);
  }
  assert.equal(Math.abs(model.details.get('top-envelope').rotation.x), 0);
  assert.equal(last.active, false);

  // Crack the seal via drag gesture, then hover again: freer flap + contact card peeks out.
  life.gestures.wax(0, -.06);
  previews.set('letters', 1);
  for (let i = 0; i < 50; i++) last = step('letters');
  assert.ok(model.details.get('envelope-flap').rotation.x < -.25);
  assert.equal(model.details.get('contact-card').visible, true);
  assert.ok(model.details.get('contact-card').position.z > -.112 + .05);
  assert.equal(last.active, false);

  // Leaving hides the card again (since envelopeLift <= .44).
  previews.delete('letters');
  for (let i = 0; i < 60; i++) last = step('');
  assert.equal(model.details.get('contact-card').visible, false);
  assert.equal(last.active, false);
  dom.window.close();
});

test('notebook ribbon sways on brush, cover drapes with lag, and reduced/simple modes snap', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { deskLife } = await import('../site/desk-life.js');
  const { dom, stage, model, redraw, reduced } = makeHarness(T);
  const life = deskLife(stage, () => model, redraw, reduced);
  const posture = { yaw: 0, below: 0, rear: 0 };
  const previews = new Map();
  let t = 1000;
  const step = (book = 0, activePart = '', simple = false) =>
    life.update(t += 16, .016, 0, false, '', posture, 0, previews, book, activePart, simple);

  // Immediate brush across ribbon starts silk sway and settles to 0.
  life.aimPart('ribbon');
  life.pointerMoved(0, 0, t);
  life.pointerMoved(.04, 0, t + 16);
  let maxYaw = 0, minYaw = 0, last = { active: true };
  for (let i = 0; i < 120; i++) {
    last = step(0, 'ribbon');
    const y = model.details.get('ribbon').rotation.y;
    maxYaw = Math.max(maxYaw, y);
    minYaw = Math.min(minYaw, y);
    assert.ok(model.details.get('ribbon').rotation.x <= 0, 'ribbon tip must never dip below desk');
  }
  assert.ok(maxYaw > .12 && minYaw < -.02, `expected damped silk swing: [${minYaw}, ${maxYaw}]`);
  assert.equal(model.details.get('ribbon').rotation.y, 0);
  assert.equal(last.active, false);

  // Opening cover rises with lag to exact end state while ribbon trails behind.
  previews.set('book', 1);
  for (let i = 0; i < 6; i++) step(.16, 'book');
  const midCover = model.cover.rotation.z;
  assert.ok(midCover > .05 && midCover < .16 * 2.40 - .02, `expected lagged cover: ${midCover}`);
  for (let i = 0; i < 80; i++) last = step(.16, 'book');
  assert.ok(Math.abs(model.cover.rotation.z - .16 * 2.40) < 1e-5);
  assert.equal(last.active, false);

  // Closing cover never dips below 0 and settles cleanly.
  previews.delete('book');
  for (let i = 0; i < 80; i++) {
    last = step(0, '');
    assert.ok(model.cover.rotation.z >= 0);
  }
  assert.equal(model.cover.rotation.z, 0);
  assert.equal(last.active, false);

  // Simple mode (software/performance) snaps directly to end state with 0 extra frames.
  previews.set('book', 1);
  last = step(.16, 'book', true);
  assert.equal(model.cover.rotation.z, .16 * 2.40);
  assert.equal(last.active, false);
  dom.window.close();
});
