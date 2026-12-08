const { test } = require('node:test');
const assert = require('node:assert/strict');

function makeBoardModel(T) {
  const initAngles = [.040, -.065, .032, -.022, .053, -.042];
  const ids = [
    'flyover-print',
    'factoring-print',
    'cpu-print',
    'schedule-print',
    'conway-print',
    'conjectures-print',
  ];
  const targets = new Map();
  const details = new Map();
  const r = .367;
  ids.forEach((id, i) => {
    const root = new T.Group();
    root.position.set((i - 2.5) * .646, .01, .084);
    root.rotation.z = initAngles[i];
    const pin = new T.Group();
    pin.position.set(0, r, .025);
    root.add(pin);
    const hole = new T.Group();
    hole.visible = false;
    targets.set(id, { root });
    details.set('pin-head-' + id, pin);
    details.set('pin-hole-' + id, hole);
  });
  return { targets, details, ids, initAngles, r };
}

function pinWorldPosition(T, root, r) {
  root.updateMatrix();
  return new T.Vector3(0, r, 0).applyMatrix4(root.matrix);
}

test('pinPivotOffset keeps the pushpin fixed in all three axes while swinging and fluttering', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { pinPivotOffset } = await import('../site/desk-prints.js');
  const r = .367;
  const basePos = new T.Vector3(.646, -.019, .084);
  const baseAngle = -.065;
  const baseRoot = new T.Group();
  baseRoot.position.copy(basePos);
  baseRoot.rotation.z = baseAngle;
  const anchor = pinWorldPosition(T, baseRoot, r);

  for (const [angle, tilt] of [[.22, 0], [-.19, .14], [.08, .25], [0, .09], [-.065, 0]]) {
    const off = pinPivotOffset(r, baseAngle, angle, tilt);
    const moved = new T.Group();
    moved.position.set(basePos.x + off.x, basePos.y + off.y, basePos.z + off.z);
    moved.rotation.set(-tilt, 0, angle);
    const pinNow = pinWorldPosition(T, moved, r);
    assert.ok(pinNow.distanceTo(anchor) < 1e-12, `pin drifted by ${pinNow.distanceTo(anchor)} for (${angle}, ${tilt})`);
  }
});

test('stepPinnedPrint rests cleanly, damps swings with overshoot, supports stick-slip, and snaps in quiet mode', async () => {
  const { createPrintState, stepPinnedPrint } = await import('../site/desk-prints.js');

  // Resting print asks for zero frames.
  const idle = createPrintState(.04, 0);
  assert.equal(stepPinnedPrint(idle, .016, false, false), false);
  assert.equal(idle.angle, .04);
  assert.equal(idle.omega, 0);

  // Kicked print swings out, overshoots past rest on return, and settles to exact restAngle.
  const swung = createPrintState(.04, 4);
  swung.omega = 2.25;
  swung.flutterVel = 1.65;
  let maxDelta = 0, minDelta = 0, maxFlutter = 0, moving = true;
  for (let i = 0; i < 240 && moving; i++) {
    moving = stepPinnedPrint(swung, .016, false, false);
    const d = swung.angle - swung.restAngle;
    maxDelta = Math.max(maxDelta, d);
    minDelta = Math.min(minDelta, d);
    maxFlutter = Math.max(maxFlutter, swung.flutter);
    assert.ok(swung.flutter >= 0, 'paper never penetrates behind the cork');
  }
  assert.equal(moving, false, 'swing must settle within ~3.8s');
  assert.ok(maxDelta > .18 && maxDelta < .30, `expected ~0.24 rad peak for 99 swing, got ${maxDelta}`);
  assert.ok(minDelta < -.03, `expected damped overshoot past rest, got ${minDelta}`);
  assert.ok(maxFlutter > .08 && maxFlutter < .20, `expected visible outward flutter, got ${maxFlutter}`);
  assert.equal(swung.angle, swung.restAngle);
  assert.equal(swung.omega, 0);
  assert.equal(swung.flutter, 0);

  // Stick-slip creeps subtly before breaking away and settling askew at from + delta.
  const slip = createPrintState(.03, 2);
  slip.slip = { elapsed: 0, creep: .22, from: .03, delta: .05 };
  for (let i = 0; i < 10; i++) stepPinnedPrint(slip, .016, false, false);
  assert.ok(slip.slip !== null, 'still creeping before 0.22s');
  assert.ok(slip.angle > .03 && slip.angle < .035, `expected subtle creep, got ${slip.angle}`);
  let peakAfterBreak = slip.angle;
  let slipMoving = true;
  for (let i = 0; i < 180 && slipMoving; i++) {
    slipMoving = stepPinnedPrint(slip, .016, false, false);
    peakAfterBreak = Math.max(peakAfterBreak, slip.angle);
  }
  assert.equal(slipMoving, false);
  assert.ok(peakAfterBreak > .08, `expected slight overshoot past 0.08, got ${peakAfterBreak}`);
  assert.ok(Math.abs(slip.angle - .08) < 1e-12);
  assert.ok(Math.abs(slip.restAngle - .08) < 1e-12);

  // Quiet mode (reduced/performance/software) completes slip immediately and asks for 0 frames.
  const quiet = createPrintState(-.02, 1);
  quiet.omega = 1.8;
  quiet.flutter = .12;
  quiet.peel = .5;
  quiet.slip = { elapsed: .05, creep: .22, from: -.02, delta: -.05 };
  assert.equal(stepPinnedPrint(quiet, .016, true, false), false);
  assert.equal(quiet.restAngle, -.07);
  assert.equal(quiet.angle, -.07);
  assert.equal(quiet.omega, 0);
  assert.equal(quiet.flutter, 0);
  assert.equal(quiet.peel, 0);
});

test('deskPrints handles brush, pin-carry lag, corner straightening, drawer shiver, 99 swing, and stick-slip', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { deskPrints } = await import('../site/desk-prints.js');
  const model = makeBoardModel(T);
  const prints = deskPrints();
  const previews = new Map();

  // Initial rest update does not move prints.
  assert.equal(prints.update(.016, false, model, previews).active, false);

  // Record exact initial pin anchor for flyover-print.
  const flyRoot = model.targets.get('flyover-print').root;
  const flyAnchor = pinWorldPosition(T, flyRoot, model.r);

  // Brushing onto flyover-print sets it swinging; tiny 1-2px resting jitter does not re-kick.
  prints.aim('flyover-print');
  assert.equal(prints.brush(.05, 0, false), true);
  assert.equal(prints.brush(.002, .001, false), false);
  let brushedPeak = 0;
  for (let i = 0; i < 160; i++) {
    const res = prints.update(.016, false, model, previews);
    brushedPeak = Math.max(brushedPeak, Math.abs(flyRoot.rotation.z - .040));
    const pinNow = pinWorldPosition(T, flyRoot, model.r);
    assert.ok(pinNow.distanceTo(flyAnchor) < 1e-12, 'pushpin stays anchored during brush swing');
    if (!res.active) break;
  }
  assert.ok(brushedPeak > .05 && brushedPeak < .15, `expected a few degrees brush swing, got ${brushedPeak}`);
  assert.equal(prints.update(.016, false, model, previews).active, false);
  assert.equal(model.details.get('pin-hole-flyover-print').visible, false);

  // Carrying pin-head right makes the hanging paper lag left (negative rotation delta),
  // lifts the print, reveals pin-hole past .025, and releasing swings it back onto its pin.
  prints.move('pin-head-factoring-print', .03, 0, model);
  prints.update(.016, false, model, previews);
  const facRoot = model.targets.get('factoring-print').root;
  assert.ok(facRoot.rotation.z < -.065, 'hanging paper lags behind rightward pin carry');
  assert.ok(model.details.get('pin-hole-factoring-print').visible, 'pin hole appears when carried past .025');
  assert.ok(model.details.get('pin-head-factoring-print').position.z > .025);
  prints.release(false);
  let res = { active: true };
  for (let i = 0; i < 180 && res.active; i++) res = prints.update(.016, false, model, previews);
  assert.equal(res.active, false);
  assert.equal(model.details.get('pin-head-factoring-print').position.z, .025);

  // Corner tug straightens a crooked print toward 0 and settles.
  prints.move('print-corner-cpu-print', 0, .03, model);
  prints.release(false);
  res = { active: true };
  for (let i = 0; i < 180 && res.active; i++) res = prints.update(.016, false, model, previews);
  assert.equal(res.active, false);
  assert.equal(model.targets.get('cpu-print').root.rotation.z, 0);

  // Drawer slam shivers all six prints with staggered phases and settles cleanly.
  assert.equal(prints.shiver(.85, false), true);
  prints.update(.016, false, model, previews);
  // First print (delay 0) starts moving immediately; delayed print (schedule-print, delay 0.038s) has not moved yet.
  assert.notEqual(model.targets.get('flyover-print').root.rotation.z, .040);
  assert.equal(model.targets.get('schedule-print').root.rotation.z, -.022);
  let scheduleMoved = false;
  res = { active: true };
  for (let i = 0; i < 180 && res.active; i++) {
    res = prints.update(.016, false, model, previews);
    if (Math.abs(model.targets.get('schedule-print').root.rotation.z + .022) > .01) scheduleMoved = true;
  }
  assert.equal(scheduleMoved, true, 'delayed prints also shiver once their phase arrives');
  assert.equal(res.active, false);

  // Keepsake put-back swings the print back onto its pin and settles.
  assert.equal(prints.land('conway-print', false), true);
  res = prints.update(.016, false, model, previews);
  assert.equal(res.active, true);
  for (let i = 0; i < 180 && res.active; i++) res = prints.update(.016, false, model, previews);
  assert.equal(res.active, false);

  // Stick-slip ignores moved/hovered prints and never exposes pin-hole.
  previews.set('conjectures-print', 1);
  prints.update(.016, false, model, previews);
  assert.equal(prints.slipRandom(false), true);
  res = { active: true };
  for (let i = 0; i < 200 && res.active; i++) res = prints.update(.016, false, model, previews);
  assert.equal(res.active, false);
  for (const id of model.ids) {
    if (id !== 'factoring-print') assert.equal(model.details.get('pin-hole-' + id).visible, false);
  }
});
