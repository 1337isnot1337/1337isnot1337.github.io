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

function makeDeskStub(T, { reducedMatches = false, perf = false, software = false } = {}) {
  const dom = new JSDOM(
    '<div id="studio"><div class="stage"><button data-object="plant"></button><button data-object="poster-switch" aria-pressed="false"></button></div><dialog class="drawer-post"></dialog></div>',
    { url: 'https://itsdavis.com/' }
  );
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
    'hutch-vine--1','hutch-vine-1','leaf-0-3','leaf-1-2','leaf-2-3','leaf-3-3',
  ];
  for (const name of detailNames) details.set(name, makeNode(T));
  const targets = new Map();
  for (const id of ['keepsake','plant','pencil','rose-pencil','file','book','plane','letters','tape']) {
    targets.set(id, { root: makeNode(T) });
  }
  const desk = makeNode(T);
  const cover = makeNode(T);
  const lamp = makeNode(T, 3.9, 0.018, -0.85);
  const plant = targets.get('plant').root;
  plant.position.set(-3.78, 1.53, -1.47);
  plant.add(details.get('sprout'), details.get('nibbled-leaf'), details.get('dew-track'), details.get('falling-dew'), details.get('ripple'), details.get('springtail'));
  const shadeHinge = details.get('shade-hinge');
  shadeHinge.position.set(-0.23, 1.58, 0.16);
  const shade = details.get('shade');
  shade.position.set(-0.01, -0.04, 0.02);
  shadeHinge.add(shade);
  lamp.add(shadeHinge);
  desk.add(lamp, plant, details.get('moth'), details.get('hutch-vine--1'), details.get('hutch-vine-1'));
  desk.updateMatrixWorld(true);

  const model = {
    desk, details, targets, cover, lamp,
    pencilBounds: { book: 1.5, mat: 2.5 },
    sketchTexture: { image: null },
    tuneScope() {}, flexCable() {}, projectLampShadow() {}, titleLooseFile() {},
  };
  const stage = dom.window.document.querySelector('.stage');
  const plantEl = stage.querySelector('[data-object="plant"]');
  const state = { perf };
  return { dom, stage, plantEl, model, reduced: { matches: reducedMatches }, isPerformance: () => state.perf, software, state };
}

test('desk-charms.js loads charm-hutch-dew.js lazily and dewdrop physics gather, fall, ripple and rest cleanly', async () => {
  const charmsSrc = readFileSync(join(__dirname, '..', 'site', 'desk-charms.js'), 'utf8');
  assert.match(charmsSrc, /import\('\.\/charm-hutch-dew\.js\?v=\d+'\)/);

  const T = await import('../site/vendor/three/three.module.min.js');
  const { default: hutchDewCharm, dewdropPose, GATHER_MS, FALL_MS, FLATTEN_MS, RIPPLE_MS } = await import('../site/charm-hutch-dew.js');

  const g0 = dewdropPose('gather', 0, 1.88, -0.01);
  const gMid = dewdropPose('gather', GATHER_MS * 0.5, 1.88, -0.01);
  const gEnd = dewdropPose('gather', GATHER_MS, 1.88, -0.01);
  assert.equal(g0.dropVisible, false);
  assert.equal(gMid.dropVisible, true);
  assert.equal(gMid.rippleVisible, false);
  assert.ok(gEnd.sy > gMid.sy, 'droplet elongates under gravity before detachment');

  const fStart = dewdropPose('fall', 0, 1.88, -0.01);
  const fHalf = dewdropPose('fall', FALL_MS * 0.5, 1.88, -0.01);
  const fEnd = dewdropPose('fall', FALL_MS, 1.88, -0.01);
  assert.ok(fHalf.y < fStart.y && fEnd.y < fHalf.y, 'drop falls monotonically');
  assert.ok((fStart.y - fHalf.y) < (fHalf.y - fEnd.y), 'fall accelerates quadratically under gravity');

  const sHit = dewdropPose('splash', 10, 1.88, -0.01);
  const sMid = dewdropPose('splash', RIPPLE_MS * 0.4, 1.88, -0.01);
  const sDone = dewdropPose('splash', RIPPLE_MS, 1.88, -0.01);
  assert.equal(sHit.dropVisible, true);
  assert.equal(sMid.dropVisible, false);
  assert.equal(sMid.rippleVisible, true);
  assert.ok(sMid.rippleScale > sHit.rippleScale);
  assert.equal(sDone.done, true);
  assert.equal(sDone.rippleVisible, false);
  assert.ok(FLATTEN_MS < RIPPLE_MS);

  // Mount charm on a minimal mock desk and verify rest -> gather -> recoil -> fall -> ripple -> rest & dispose.
  const dom = new JSDOM('<!doctype html>', { url: 'https://itsdavis.com/' });
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  dom.window.HTMLCanvasElement.prototype.getContext = () => ({
    createRadialGradient: () => ({ addColorStop() {} }),
    fillRect() {}, beginPath() {}, arc() {}, fill() {},
  });

  const deskGroup = new T.Group();
  const hutchGarden = new T.Group();
  const tendril = new T.Group();
  tendril.position.set(-4.5, 3.41, -1.01);
  const vineGeo = new T.BufferGeometry();
  vineGeo.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 0.29, -1.53, -0.035], 3));
  tendril.add(new T.Mesh(vineGeo, new T.MeshStandardMaterial()));
  hutchGarden.add(tendril);
  deskGroup.add(hutchGarden);

  const dewGroup = new T.Group();
  const waterMat = new T.MeshStandardMaterial();
  dewGroup.add(new T.Mesh(new T.BufferGeometry(), waterMat));
  const details = new Map([['hutch-vine--1', tendril], ['dew', dewGroup]]);
  const camera = new T.PerspectiveCamera(45, 1.5, 0.1, 50);
  camera.position.set(0, 3, 6);
  camera.lookAt(-3, 1.5, -1);
  camera.updateMatrixWorld(true);

  let reduced = false, vineBrushes = 0, redraws = 0;
  const charm = hutchDewCharm({
    T, camera, model: { desk: deskGroup, details, targets: new Map() },
    reduced: () => reduced, night: () => 0, watching: () => true,
    redraw: () => { redraws++; },
    brushVine: () => { vineBrushes++; },
    every() {},
  });

  // Two meshes added (drop + ripple), both hidden at rest (0 draw calls at rest).
  const added = deskGroup.children.filter(c => c.isMesh);
  assert.equal(added.length, 2);
  assert.equal(added.every(m => !m.visible), true);
  assert.equal(charm.frame(1000), false);

  // Reduced motion refuses to trigger.
  reduced = true;
  assert.equal(dom.window.__hutchDew('gather', 0), false);
  reduced = false;

  // Trigger a full cycle and verify detachment recoils the vine and returns cleanly to rest.
  const t0 = performance.now();
  assert.equal(dom.window.__hutchDew('gather', 0), true);
  assert.ok(redraws >= 1);
  assert.equal(charm.frame(t0 + GATHER_MS * 0.5), true);
  assert.equal(added[0].visible, true);
  assert.equal(added[1].visible, false);

  assert.equal(charm.frame(t0 + GATHER_MS + 10), true);
  assert.equal(vineBrushes, 1, 'detaching drop gives the ivy vine a light upward recoil');

  assert.equal(charm.frame(t0 + GATHER_MS + 10 + FALL_MS + 100), true);
  assert.equal(added[1].visible, true, 'impact shows expanding ripple');

  assert.equal(charm.frame(t0 + GATHER_MS + 10 + FALL_MS + RIPPLE_MS + 50), false, 'returns to 0 fps at rest');
  assert.equal(added.every(m => !m.visible), true, 'both meshes hidden again at rest');

  charm.dispose();
  assert.equal(dom.window.__hutchDew, undefined);
  assert.equal(deskGroup.children.filter(c => c.isMesh).length, 0);
});
