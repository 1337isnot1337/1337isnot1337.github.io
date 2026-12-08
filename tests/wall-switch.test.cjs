const assert = require('node:assert/strict');
const { test } = require('node:test');

function fakeButton(pressed = false) {
  const listeners = new Map();
  let state = String(pressed);
  return {
    addEventListener(type, fn) { listeners.set(type, fn); },
    getAttribute(name) { return name === 'aria-pressed' ? state : null; },
    setAttribute(name, value) { if (name === 'aria-pressed') state = String(value); },
    click() { listeners.get('click')?.(); },
  };
}

function fakeModel() {
  const euler = () => ({ x: 0, y: 0, z: 0, order: 'XYZ', set(x, y, z) { this.x = x; this.y = y; this.z = z; } });
  const zero = () => ({ position: { x: 0, y: 0, z: 0 }, rotation: euler() });
  const rocker = zero();
  const opalMat = { emissiveIntensity: 0 };
  let diodeHex = 0x614634;
  const details = new Map([
    ['project-toolbox-lid', zero()],
    ['reading-book-cover', zero()],
    ['library-box-tray', zero()],
    ['reading-chain', { position: { y: 3.58 }, rotation: euler() }],
    ['reading-shade', { children: [{ material: { emissiveIntensity: 0 } }] }],
    ['wall-switch-rocker', rocker],
    ['ceiling-opal', { children: [{ material: opalMat }] }],
    ['rubber-plant-stems', zero()],
    ['rover-wheel-0', { rotation: euler() }],
    ['rover-wheel-1', { rotation: euler() }],
    ['rover-wheel-2', { rotation: euler() }],
    ['rover-wheel-3', { rotation: euler() }],
    ['rover-diode', { children: [{ material: { color: { getHex: () => diodeHex, setHex(h) { diodeHex = h; } } } }] }],
  ]);
  const targets = new Map([
    ['study-door', { root: zero() }],
    ['window-sash', { root: zero() }],
    ['window-drapes', { root: { children: [] } }],
  ]);
  return { details, targets, rocker, opalMat };
}

function makeLinks() {
  return new Map([
    ['study-door', fakeButton()],
    ['window-sash', fakeButton()],
    ['cart-toolbox', fakeButton()],
    ['reading-book', fakeButton()],
    ['library-box', fakeButton()],
    ['reading-lamp', fakeButton()],
    ['cart-rover', fakeButton()],
    ['window-drapes', fakeButton()],
    ['rubber-plant', fakeButton()],
    ['wall-switch', fakeButton(true)],
  ]);
}

test('wall switch ramps overhead lights softly, toggles four-element coves on triple-flick, and stops at rest', async () => {
  const { bindRoomActions } = await import('../site/room-actions.js');
  const links = makeLinks();
  let redraws = 0;
  const actions = bindRoomActions(links, () => { redraws++; });
  const model = fakeModel();
  actions.mount(model);

  const ease = (value, goal) => goal;
  const realNow = performance.now.bind(performance);
  let clock = 1000;
  performance.now = () => clock;
  try {
    // Resting default state: lights ON, default coves, 0 moving frames.
    let frame = actions.paint({ time: clock, dt: 0.016, night: 0, nightGoal: 0, reduced: false, simple: false, ease });
    assert.equal(frame.moving, false);
    assert.equal(frame.coveLevel, 1);
    assert.equal(frame.coveMode, 0);
    assert.equal(model.rocker.rotation.x, 0.22);
    assert.ok(Math.abs(model.opalMat.emissiveIntensity - 0.28) < 1e-6);

    // Night mode with switch ON raises opal brightness without disturbing switch state.
    frame = actions.paint({ time: clock, dt: 0.016, night: 1, nightGoal: 1, reduced: false, simple: false, ease });
    assert.equal(frame.moving, false);
    assert.ok(Math.abs(model.opalMat.emissiveIntensity - 0.90) < 1e-6);

    // Single click dims overhead lights softly over ~440 ms, then settles to 0 frames.
    const button = links.get('wall-switch');
    button.click();
    assert.equal(button.getAttribute('aria-pressed'), 'false');
    assert.ok(redraws > 0);
    clock += 160;
    frame = actions.paint({ time: clock, dt: 0.16, night: 1, nightGoal: 1, reduced: false, simple: false, ease });
    assert.equal(frame.moving, true);
    assert.ok(frame.coveLevel > 0.1 && frame.coveLevel < 0.9, 'mid-ramp should be smooth');
    assert.ok(model.rocker.rotation.x < 0, 'rocker snaps past center');

    clock += 400;
    frame = actions.paint({ time: clock, dt: 0.40, night: 1, nightGoal: 1, reduced: false, simple: false, ease });
    assert.equal(frame.moving, false);
    assert.equal(frame.coveLevel, 0);
    assert.equal(model.rocker.rotation.x, -0.22);
    assert.equal(model.opalMat.emissiveIntensity, 0);

    // A slow pause (>750 ms) resets the rapid-flick sequence so a standalone click does not bleed into a triple-flick.
    clock = 2400;
    button.click();
    clock = 4000;
    button.click();
    clock += 200;
    button.click();
    clock += 200;
    button.click();
    assert.equal(button.getAttribute('aria-pressed'), 'true');
    clock += 200;
    frame = actions.paint({ time: clock, dt: 0.20, night: 1, nightGoal: 1, reduced: false, simple: false, ease });
    assert.equal(frame.moving, true);
    assert.ok(frame.coveMode > 0 && frame.coveMode < 1, 'four-element palette crossfades softly');

    clock += 500;
    frame = actions.paint({ time: clock, dt: 0.50, night: 1, nightGoal: 1, reduced: false, simple: false, ease });
    assert.equal(frame.moving, false);
    assert.equal(frame.coveLevel, 1);
    assert.equal(frame.coveMode, 1);

    // Single click turns lights OFF while retaining four-element palette; rebuild preserves state.
    clock = 8000;
    button.click();
    frame = actions.paint({ time: clock, dt: 0.016, night: 0, nightGoal: 0, reduced: true, simple: false, ease });
    assert.equal(frame.moving, false, 'reduced motion snaps in 1 frame');
    assert.equal(frame.coveLevel, 0);
    assert.equal(frame.coveMode, 1);
    assert.equal(model.rocker.rotation.x, -0.22);

    const rebuilt = fakeModel();
    actions.mount(rebuilt);
    assert.equal(rebuilt.rocker.rotation.x, -0.22, 'rebuild keeps rocker pose');

    // Simple (performance/software) mode also snaps triple-flick back to default in 1 frame.
    clock = 12000;
    button.click();
    clock += 150;
    button.click();
    clock += 150;
    button.click();
    frame = actions.paint({ time: clock, dt: 0.016, night: 0, nightGoal: 0, reduced: false, simple: true, ease });
    assert.equal(frame.moving, false);
    assert.equal(frame.coveLevel, 1);
    assert.equal(frame.coveMode, 0);
    assert.equal(rebuilt.rocker.rotation.x, 0.22);
  } finally {
    performance.now = realNow;
  }
});
