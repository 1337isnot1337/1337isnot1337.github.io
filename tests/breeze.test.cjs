const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

test('desk-charms.js loads charm-breeze.js lazily and forwards brushVine', () => {
  const charms = readFileSync(join(__dirname, '../site/desk-charms.js'), 'utf8');
  assert.match(charms, /import\(['"]\.\/charm-breeze\.js\?v=\d+['"]\)/);
  assert.match(charms, /brushVine\s*:\s*host\.brushVine/);
});

test('winter breezes arrive less often than warm-season breezes', async () => {
  const { isWinter, breezeIntervals } = await import('../site/charm-breeze.js');
  for (const month of [11, 0, 1]) {
    assert.equal(isWinter(new Date(2026, month, 15)), true);
  }
  for (const month of [2, 5, 8, 10]) {
    assert.equal(isWinter(new Date(2026, month, 15)), false);
  }
  const winter = breezeIntervals(new Date(2026, 11, 8));
  const summer = breezeIntervals(new Date(2026, 6, 15));
  assert.ok(winter[0] > summer[0], 'winter minimum gap exceeds non-winter');
  assert.ok(winter[1] > summer[1], 'winter maximum gap exceeds non-winter');
});

test('drape and paper envelopes stay zero at rest and peak smoothly mid-gust', async () => {
  const { drapeEnvelope, paperEnvelope, WAVE_CUES } = await import('../site/charm-breeze.js');
  for (const fn of [drapeEnvelope, paperEnvelope]) {
    assert.equal(fn(-0.1), 0);
    assert.equal(fn(0), 0);
    assert.equal(fn(1), 0);
    assert.equal(fn(1.2), 0);
    const mid = fn(0.4);
    assert.ok(mid > 0.5 && mid <= 1.05, `peak around u=0.4 (${mid})`);
  }
  const firstOf = kind => WAVE_CUES.find(c => c.kind === kind).at;
  assert.ok(firstOf('prism') < firstOf('vine'), 'prism turns before hutch ivy');
  assert.ok(firstOf('vine') < firstOf('print'), 'ivy lifts before corkboard prints');
  assert.ok(firstOf('print') < firstOf('calendar'), 'prints shiver before far-right calendar');
  const printTimes = WAVE_CUES.filter(c => c.kind === 'print').map(c => c.at);
  assert.equal(printTimes.length, 6);
  for (let i = 1; i < printTimes.length; i++) {
    assert.ok(printTimes[i] > printTimes[i - 1], 'prints shiver one after another');
  }
});

test('valley breeze sweeps open-sash responders in order, stays silent when shut or reduced, and disposes cleanly', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { default: valleyBreeze } = await import('../site/charm-breeze.js');

  function makeDrape(sign) {
    const geo = new T.PlaneGeometry(1, 2.8, 4, 8);
    // Remap UVs so v=0 at top (rod) and v=1 at bottom (hem), u=0 inner edge.
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      pos.setX(i, sign * (2.6 + (x + 0.5)));
      uv.setXY(i, x + 0.5, (1.4 - y) / 2.8);
    }
    geo.computeVertexNormals();
    const mesh = new T.Mesh(geo, new T.MeshBasicMaterial());
    mesh.userData.liveCloth = true;
    mesh.morphTargetInfluences = [0];
    return mesh;
  }

  const rear = new T.Group();
  const sash = new T.Group();
  sash.position.y = 3.5;
  rear.add(sash);

  const calls = [];
  const prism = new T.Group();
  prism.userData.detail = 'window-prism';
  prism.userData.draft = (spin, x, z) => calls.push({ kind: 'prism', spin, x, z });
  rear.add(prism);

  const drapesRoot = new T.Group();
  const leftDrape = makeDrape(-1), rightDrape = makeDrape(1);
  drapesRoot.add(leftDrape, rightDrape);
  rear.add(drapesRoot);

  const deskGroup = new T.Group();
  const cal = new T.Group();
  cal.userData.detail = 'desk-calendar';
  cal.userData.flutter = strength => calls.push({ kind: 'calendar', strength });
  deskGroup.add(cal);

  const scratch = new T.Group();
  scratch.rotation.y = 0.14;
  const flatSketch = new T.Group();
  const origSheetGeo = new T.BoxGeometry(0.58, 0.012, 0.39);
  const sheetCount = origSheetGeo.attributes.position.count;
  origSheetGeo.setAttribute('color', new T.BufferAttribute(new Float32Array(sheetCount * 3).fill(0.9), 3));
  origSheetGeo.setAttribute('deskFinish', new T.BufferAttribute(new Uint8Array(sheetCount * 2).fill(217), 2, true));
  const origInkGeo = new T.PlaneGeometry(0.56, 0.37);
  const sheetMesh = new T.Mesh(origSheetGeo, new T.MeshBasicMaterial());
  const inkMesh = new T.Mesh(origInkGeo, new T.MeshBasicMaterial());
  inkMesh.rotation.x = -Math.PI / 2;
  inkMesh.position.y = 0.007;
  flatSketch.add(sheetMesh, inkMesh);
  const foldedSketch = new T.Group();
  foldedSketch.visible = false;
  scratch.add(flatSketch, foldedSketch);
  deskGroup.add(scratch);

  let pressed = false;
  const listeners = new Map();
  const sashButton = {
    getAttribute: name => (name === 'aria-pressed' ? String(pressed) : null),
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: type => listeners.delete(type),
  };
  let periodic = null, redraws = 0, isReduced = false;
  const desk = {
    T,
    stage: { querySelector: sel => (sel === '[data-object="window-sash"]' ? sashButton : null) },
    model: {
      desk: deskGroup,
      windowBounds: { min: { y: 2.16 }, max: { y: 4.96 } },
      targets: new Map([
        ['window-sash', { root: sash }],
        ['window-drapes', { root: drapesRoot }],
      ]),
      details: new Map([
        ['scratch', scratch],
        ['flat-sketch', flatSketch],
        ['folded-sketch', foldedSketch],
      ]),
    },
    redraw: () => { redraws++; },
    reduced: () => isReduced,
    watching: () => true,
    brushVine: (name, dx, dy) => calls.push({ kind: 'vine', name, dx, dy }),
    swingPrint: (id, kick) => calls.push({ kind: 'print', id, kick }),
    every: (_least, _most, run) => { periodic = run; },
  };

  const charm = valleyBreeze(desk);
  const restDrapePos = new Float32Array(leftDrape.geometry.attributes.position.array);
  assert.ok(sheetMesh.geometry.attributes.color, 'subdivided sheet preserves vertex color attribute');
  assert.ok(sheetMesh.geometry.attributes.deskFinish, 'subdivided sheet preserves deskFinish attribute');
  assert.ok(sheetMesh.geometry.attributes.deskFinish.array instanceof Uint8Array, 'deskFinish stays Uint8Array');
  assert.equal(sheetMesh.geometry.attributes.deskFinish.normalized, true, 'deskFinish stays normalized');
  assert.equal(sheetMesh.geometry.attributes.deskFinish.array[0], 217);
  assert.ok(Math.abs(sheetMesh.geometry.attributes.color.array[0] - 0.9) < 1e-5);

  // 1. With sash shut, periodic timer does nothing and frame returns false.
  periodic();
  assert.equal(redraws, 0);
  assert.equal(charm.frame(1000, 0.016), false);
  assert.equal(calls.length, 0);

  // 2. Reduced motion: even with sash open, nothing moves.
  pressed = true;
  isReduced = true;
  periodic();
  assert.equal(redraws, 0);
  assert.equal(charm.frame(2000, 0.016), false);
  isReduced = false;

  // 3. Open sash + periodic gust crosses the room in distance order, lifts paper corner, and settles.
  periodic();
  assert.equal(redraws, 1);
  const t0 = performance.now();
  let maxDrapeZ = 0, maxCornerY = 0, maxBackLeftY = 0;
  let stillMoving = true;
  for (let ms = 0; ms <= 4000; ms += 50) {
    stillMoving = charm.frame(t0 + ms, 0.05);
    const dp = leftDrape.geometry.attributes.position;
    for (let i = 0; i < dp.count; i++) {
      maxDrapeZ = Math.max(maxDrapeZ, Math.abs(dp.getZ(i) - restDrapePos[i * 3 + 2]));
      // Top rod row (v === 0) must stay pinned.
      if (leftDrape.geometry.attributes.uv.getY(i) === 0) {
        assert.equal(dp.getZ(i), restDrapePos[i * 3 + 2]);
      }
    }
    const sp = sheetMesh.geometry.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i);
      if (x > 0.25 && z > 0.15) maxCornerY = Math.max(maxCornerY, y - 0.006);
      if (x < -0.25 && z < -0.15) maxBackLeftY = Math.max(maxBackLeftY, Math.abs(y) - 0.006);
    }
  }
  assert.equal(stillMoving, false, 'gust settles to 0 frames');
  assert.ok(maxDrapeZ > 0.06, `drapes belly inward (${maxDrapeZ})`);
  assert.ok(maxCornerY > 0.04, `scratch paper free corner lifts (${maxCornerY})`);
  assert.ok(maxBackLeftY < 1e-5, `opposite corner stays flat on blotter (${maxBackLeftY})`);
  // Drape vertices return identically to rest.
  assert.deepEqual(Array.from(leftDrape.geometry.attributes.position.array), Array.from(restDrapePos));

  const kinds = calls.map(c => c.kind);
  assert.equal(kinds[0], 'prism', 'prism turns first');
  assert.ok(kinds.indexOf('vine') > kinds.indexOf('prism'), 'ivy follows prism');
  assert.ok(kinds.indexOf('print') > kinds.indexOf('vine'), 'prints follow ivy');
  assert.ok(kinds.indexOf('calendar') > kinds.indexOf('print'), 'calendar follows prints');
  assert.equal(calls.filter(c => c.kind === 'print').length, 6, 'all six pinned prints shiver');
  assert.ok(calls.some(c => c.kind === 'vine' && c.name === 'hutch-vine--1'));
  assert.ok(calls.some(c => c.kind === 'vine' && c.name === 'hutch-vine-1'));

  // 4. Dispose restores original scratch geometries and removes click listener.
  charm.dispose();
  assert.equal(sheetMesh.geometry, origSheetGeo);
  assert.equal(inkMesh.geometry, origInkGeo);
  assert.equal(listeners.size, 0);
});
