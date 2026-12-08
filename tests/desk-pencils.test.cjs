const test = require('node:test');
const assert = require('node:assert/strict');

function makeModel() {
  const mk = (x, y, z, ry) => ({
    position: { x, y, z, set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; } },
    rotation: { x: 0, y: ry, z: 0 },
  });
  const rose = mk(1.97, .071, .16, .14);
  const graphite = mk(2.11, .071, .27, .215);
  return {
    rose, graphite,
    pencilBounds: { book: 1.77, mat: 3.17 },
    targets: new Map([['rose-pencil', { root: rose }], ['pencil', { root: graphite }]]),
  };
}

test('pencils rock on a hexagonal corner ridge, tap a close neighbor and come to rest', async () => {
  const { deskPencils } = await import('../site/desk-pencils.js');
  const pencils = deskPencils();
  const model = makeModel();
  assert.equal(pencils.nudge('rose-pencil', 1, 1000, model), true);
  let maxRoll = 0, maxLift = 0, neighborMoved = false, settled = false;
  for (let i = 0; i < 60; i++) {
    const moving = pencils.update(1 / 60, false, model, () => {});
    maxRoll = Math.max(maxRoll, Math.abs(model.rose.rotation.z));
    maxLift = Math.max(maxLift, model.rose.position.y - .071);
    if (Math.abs(model.graphite.rotation.z) > .02) neighborMoved = true;
    if (i > 10 && !moving) { settled = true; break; }
  }
  assert.ok(maxRoll > .15 && maxRoll < Math.PI / 6, `bounded hex rock (${maxRoll})`);
  assert.ok(maxLift > .001 && maxLift <= .005, `geometric corner lift (${maxLift})`);
  assert.equal(neighborMoved, true, 'nudging toward the close neighbor passes a tap');
  assert.equal(settled, true, 'both pencils settle completely');
  assert.equal(model.rose.position.y, .071);
  assert.equal(model.graphite.position.y, .071);
  assert.equal(model.rose.rotation.z, 0);
  assert.equal(model.graphite.rotation.z, 0);
});

test('flicked pencils collide without overlapping, rebound off the notebook and settle flat', async () => {
  const { deskPencils } = await import('../site/desk-pencils.js');
  const pencils = deskPencils();
  const model = makeModel();
  let ribbonHits = 0;
  // Flick graphite leftward into rose-pencil, driving rose-pencil into the notebook spine.
  pencils.flick('pencil', -1, false);
  pencils.flick('pencil', -1, false);
  pencils.flick('pencil', -1, false);
  let minSep = Infinity, roseMovedLeft = false, rebounded = false, minRoseX = Infinity, settled = false;
  for (let i = 0; i < 180; i++) {
    const moving = pencils.update(1 / 60, false, model, () => { ribbonHits++; });
    minSep = Math.min(minSep, Math.abs(model.graphite.position.x - model.rose.position.x));
    if (model.rose.position.x < 1.90) roseMovedLeft = true;
    if (ribbonHits > 0 && model.rose.position.x > minRoseX + .005) rebounded = true;
    minRoseX = Math.min(minRoseX, model.rose.position.x);
    if (i > 10 && !moving) { settled = true; break; }
  }
  assert.equal(roseMovedLeft, true, 'graphite transfers momentum to rose-pencil');
  assert.ok(minSep >= .08, `pencils stay separated (${minSep})`);
  assert.ok(ribbonHits >= 1, 'hitting the notebook spine still flicks the ribbon');
  assert.equal(rebounded, true, 'rose-pencil rebounds softly off the notebook spine');
  assert.equal(settled, true, 'rolling pencils come to rest');
  const face = Math.PI / 3;
  for (const m of [model.rose, model.graphite]) {
    const rem = Math.abs((((m.rotation.z % face) + face + face / 2) % face) - face / 2);
    assert.ok(rem < 1e-6, `settles flat on a hexagonal facet (${rem})`);
    assert.ok(Math.abs(m.position.y - .071) < 1e-6, 'rests on desk with zero lift');
  }
});

test('a pencil put down after hover lands with a small roll and rock, and quiet mode skips sway', async () => {
  const { deskPencils } = await import('../site/desk-pencils.js');
  const pencils = deskPencils();
  const model = makeModel();
  assert.equal(pencils.land('pencil', -1, 1000, model), true);
  let movedX = 0, maxRoll = 0, settled = false;
  for (let i = 0; i < 90; i++) {
    const moving = pencils.update(1 / 60, false, model, () => {});
    movedX = Math.max(movedX, Math.abs(model.graphite.position.x - 2.11));
    maxRoll = Math.max(maxRoll, Math.abs(model.graphite.rotation.z));
    if (i > 10 && !moving) { settled = true; break; }
  }
  assert.ok(movedX > .03, `lands with a small roll (${movedX})`);
  assert.ok(maxRoll > .4, `rolls and rocks on landing (${maxRoll})`);
  assert.equal(settled, true, 'landing roll settles cleanly');
  const quietPencils = deskPencils();
  const quietModel = makeModel();
  quietPencils.nudge('pencil', -1, 1000, quietModel);
  assert.equal(quietPencils.update(1 / 60, true, quietModel, () => {}), false);
  assert.equal(quietModel.graphite.rotation.z, 0);
  assert.equal(quietModel.graphite.position.y, .071);
});
