const { test } = require('node:test');
const assert = require('node:assert/strict');

test('paired drawer marbles collide elastically, roll with unit quaternions, clear the postcard, and settle', async () => {
  const {
    MARBLE_BOUNDS, createMarbles, impulseMarbles, flickMarble, nudgeMarble, stepMarbles,
  } = await import('../site/desk-fidget-physics.js');

  const marbles = createMarbles();
  // Aim heavy teal marble directly into smaller plum marble.
  marbles[0].x = -.74; marbles[0].z = -.65; marbles[0].vx = -1.6; marbles[0].vz = 0;
  marbles[1].x = -.88; marbles[1].z = -.65; marbles[1].vx = 0; marbles[1].vz = 0;

  let sawCollision = false, peakLightSpeed = 0, last = { moving: true };
  for (let i = 0; i < 240; i++) {
    last = stepMarbles(marbles, MARBLE_BOUNDS, .016, false);
    if (last.collided) sawCollision = true;
    peakLightSpeed = Math.max(peakLightSpeed, Math.hypot(marbles[1].vx, marbles[1].vz));
    const dist = Math.hypot(marbles[0].x - marbles[1].x, marbles[0].z - marbles[1].z);
    assert.ok(dist >= marbles[0].r + marbles[1].r - 1e-4, `marbles overlapped: ${dist}`);
    for (const m of marbles) {
      assert.ok(m.x + m.r <= MARBLE_BOUNDS.maxX + 1e-6, `marble clipped right corral wall: ${m.x + m.r}`);
      assert.ok(m.x + m.r < -.592, 'marble must stay clear of rotated postcard edge');
      assert.ok(m.x - m.r >= MARBLE_BOUNDS.minX - 1e-6);
      assert.ok(m.z + m.r <= MARBLE_BOUNDS.maxZ + 1e-6);
      assert.ok(m.z - m.r >= MARBLE_BOUNDS.minZ - 1e-6);
      const qNorm = Math.hypot(...m.q);
      assert.ok(Math.abs(qNorm - 1) < 1e-5, `quaternion drifted from unit length: ${qNorm}`);
    }
    if (!last.moving) break;
  }
  assert.equal(sawCollision, true, 'expected elastic marble-on-marble collision');
  assert.ok(peakLightSpeed > 1.2, `lighter marble should recoil briskly, got ${peakLightSpeed}`);
  assert.equal(last.moving, false, 'marbles must come to rest');
  // Rolling along X must have turned the marble swirl quaternion away from identity.
  assert.ok(Math.abs(marbles[0].q[3]) < .99 && Math.abs(marbles[1].q[3]) < .99);

  // Diagonal rolling turns both X and Z quaternion components cleanly.
  const diag = [createMarbles()[0]];
  diag[0].x = -.85; diag[0].z = -.65;
  flickMarble(diag[0], .12, -.12);
  stepMarbles(diag, MARBLE_BOUNDS, .05, false);
  assert.ok(Math.abs(diag[0].q[0]) > .05 && Math.abs(diag[0].q[2]) > .05, 'diagonal roll turns both axes');

  // Drawer slam impulse throws both marbles, never clips postcard, and settles cleanly.
  const slam = createMarbles();
  assert.equal(impulseMarbles(slam, -2.2), true);
  let slamStep = { moving: true };
  for (let i = 0; i < 240 && slamStep.moving; i++) {
    slamStep = stepMarbles(slam, MARBLE_BOUNDS, .016, false);
    for (const m of slam) assert.ok(m.x + m.r <= MARBLE_BOUNDS.maxX + 1e-6);
  }
  assert.equal(slamStep.moving, false);

  // Tap nudge in quiet/reduced mode displaces in one step with zero rolling loop.
  const quietPair = createMarbles();
  assert.equal(nudgeMarble(quietPair, 0), true);
  const qRes = stepMarbles(quietPair, MARBLE_BOUNDS, .016, true);
  assert.equal(qRes.moving, false);
  assert.equal(quietPair[0].vx, 0);
  assert.equal(quietPair[0].vz, 0);
});

test('folded scratch-paper glider dips, flares, skids to rest inside desk bounds, avoids props, and re-throws', async () => {
  const {
    GLIDER_PAD, createGlider, dragGlider, releaseGlider, tossGlider, stepGlider, isClearOfObstacles,
  } = await import('../site/desk-fidget-physics.js');

  const bounds = {
    minX: -4.34, maxX: 4.34, minZ: -.86, maxZ: 1.84,
    blotter: { minX: -3.352, maxX: 3.272, minZ: -.96, maxZ: 1.88, y: .043 },
    woodY: -.010,
  };
  const obstacles = [
    { x: -.79, z: .61, rx: .65, rz: .46 }, // plane
    { x: 1.06, z: -.09, rx: .50, rz: .64 }, // book
    { x: .98, z: 1.49, rx: .52, rz: .35 }, // letters
    { x: -1.48, z: 1.59, rx: .38, rz: .24 }, // tape
    { x: -2.38, z: .47, rx: .70, rz: .48 }, // file
  ];

  // Flick launch across the desk: expect dip -> flare -> touchdown -> skid -> rest.
  const g = createGlider(-.22, 1.50);
  dragGlider(g, .03, -.02, 1000, bounds);
  dragGlider(g, .05, -.03, 1020, bounds);
  assert.equal(g.phase, 'held');
  assert.equal(releaseGlider(g, false, bounds, obstacles, false), true);
  assert.equal(g.phase, 'glide');

  let minYDuringDip = g.y, sawDip = false, sawFlare = false, sawSkid = false, settled = false;
  let last = { moving: true, settled: false };
  for (let i = 0; i < 240; i++) {
    const prevVy = g.vy;
    last = stepGlider(g, bounds, obstacles, .016, false);
    if (g.phase === 'glide') {
      if (g.y < minYDuringDip) { minYDuringDip = g.y; sawDip = true; }
      if (sawDip && g.vy > prevVy && g.pitch > .05) sawFlare = true;
    }
    if (g.phase === 'skid') sawSkid = true;
    assert.ok(g.x >= bounds.minX - 1e-6 && g.x <= bounds.maxX + 1e-6, `glider left X bounds: ${g.x}`);
    assert.ok(g.z >= bounds.minZ - 1e-6 && g.z <= bounds.maxZ + 1e-6, `glider left Z bounds: ${g.z}`);
    if (last.settled) { settled = true; break; }
  }
  assert.equal(sawDip, true, 'expected initial dip in flight');
  assert.equal(sawFlare, true, 'expected aerodynamic flare before descent');
  assert.equal(sawSkid, true, 'expected desktop skid phase');
  assert.equal(settled, true, 'glider must settle cleanly');
  assert.equal(last.moving, false);
  assert.equal(g.phase, 'rest');
  assert.equal(g.pitch, 0);
  assert.equal(g.roll, 0);
  assert.equal(isClearOfObstacles(g.x, g.z, bounds, obstacles, GLIDER_PAD), true, 'landing must not cover a prop hit area');

  // Pick up from landing spot and throw straight into the plane obstacle and far edge:
  // still stays inside desk top and clears every obstacle on settle.
  dragGlider(g, -.12, -.10, 2000, bounds);
  dragGlider(g, -.14, -.10, 2016, bounds);
  releaseGlider(g, false, bounds, obstacles, false);
  for (let i = 0; i < 260; i++) {
    last = stepGlider(g, bounds, obstacles, .016, false);
    assert.ok(g.x >= bounds.minX - 1e-6 && g.x <= bounds.maxX + 1e-6);
    assert.ok(g.z >= bounds.minZ - 1e-6 && g.z <= bounds.maxZ + 1e-6);
    if (!last.moving) break;
  }
  assert.equal(last.moving, false);
  assert.equal(g.phase, 'rest');
  assert.equal(isClearOfObstacles(g.x, g.z, bounds, obstacles, GLIDER_PAD), true, 're-throw landing must avoid obstacles');

  // Quiet / reduced-motion toss snaps straight to a clear resting spot in 0 frames.
  const q = createGlider(-.22, 1.50);
  assert.equal(tossGlider(q, bounds, obstacles, true), true);
  assert.equal(q.phase, 'rest');
  assert.equal(q.pitch, 0);
  assert.equal(q.roll, 0);
  assert.equal(isClearOfObstacles(q.x, q.z, bounds, obstacles, GLIDER_PAD), true);
  assert.equal(stepGlider(q, bounds, obstacles, .016, true).moving, false);
});
