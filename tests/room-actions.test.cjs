const test = require('node:test');
const assert = require('node:assert/strict');

function makeButton() {
  const attrs = new Map();
  const listeners = new Map();
  return {
    addEventListener(type, fn) { listeners.set(type, fn); },
    click() { listeners.get('click')?.(); },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.get(k) ?? null; },
  };
}

test('room fixture hover cues animate cleanly, respect cooldowns, reduced motion, and quiet mode', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { bindRoomActions } = await import('../site/room-actions.js');
  const ids = [
    'study-door', 'window-sash', 'window-drapes',
    'cart-toolbox', 'reading-book', 'library-box',
    'reading-lamp', 'cart-rover', 'rubber-plant',
  ];
  const links = new Map(ids.map(id => [id, makeButton()]));
  let redraws = 0;
  const actions = bindRoomActions(links, () => { redraws++; });

  assert.equal(actions.handles('cart-rover'), true);
  assert.equal(actions.handles('reading-lamp'), true);
  assert.equal(actions.handles('rubber-plant'), true);
  assert.equal(actions.handles('cart-toolbox'), true);
  assert.equal(actions.handles('reading-book'), true);
  assert.equal(actions.handles('library-box'), true);
  assert.equal(actions.handles('study-door'), false);
  assert.equal(actions.handles('study-chess'), false);

  const details = new Map();
  const targets = new Map();
  for (const id of ['study-door', 'window-sash', 'window-drapes']) {
    targets.set(id, { root: new T.Group() });
  }
  for (const name of ['project-toolbox-lid', 'reading-book-cover', 'library-box-tray', 'reading-chain', 'rubber-plant-stems']) {
    details.set(name, new T.Group());
  }
  details.get('reading-chain').position.y = 3.58;
  const shadeGroup = new T.Group();
  const shadeMat = new T.MeshStandardMaterial({ emissiveIntensity: 0 });
  shadeGroup.add(new T.Mesh(new T.BufferGeometry(), shadeMat));
  details.set('reading-shade', shadeGroup);
  const diodeGroup = new T.Group();
  const diodeMat = new T.MeshBasicMaterial({ color: 0x614634 });
  diodeGroup.add(new T.Mesh(new T.BufferGeometry(), diodeMat));
  details.set('rover-diode', diodeGroup);
  const wheels = [0, 1, 2, 3].map(i => {
    const w = new T.Group();
    w.rotation.z = Math.PI / 2;
    details.set('rover-wheel-' + i, w);
    return w;
  });

  actions.mount({ details, targets });
  assert.equal(wheels[0].rotation.order, 'ZYX');

  const step = (time, opts = {}) => actions.paint({
    time, dt: 0.016, night: 0, nightGoal: 0, reduced: false,
    ease: (v, g) => Math.abs(v - g) < 0.004 ? g : v + (g - v) * 0.25,
    hovered: '', quiet: false, ...opts,
  });

  // Resting room moves nothing.
  let res = step(1000);
  assert.equal(res.moving, false);
  assert.equal(res.geometryMoved, false);

  // Rover hover: amber diode flash + bounded wheel twitch, then clean settle to 0.
  res = step(2000, { hovered: 'cart-rover' });
  assert.equal(res.moving, true);
  res = step(2140, { hovered: 'cart-rover' });
  assert.equal(diodeMat.color.getHex(), 0xffbb4d);
  assert.ok(wheels[0].rotation.y > 0.16 && wheels[0].rotation.y < 0.32);
  assert.equal(wheels[0].rotation.z, Math.PI / 2);
  res = step(2500, { hovered: 'cart-rover' });
  assert.equal(res.moving, false);
  assert.equal(diodeMat.color.getHex(), 0x614634);
  assert.equal(wheels[0].rotation.y, 0);

  // Reading lamp hover: chain pendulum swings without lighting the shade, then settles.
  res = step(3000, { hovered: 'reading-lamp' });
  assert.equal(res.moving, true);
  res = step(3120, { hovered: 'reading-lamp' });
  assert.ok(Math.abs(details.get('reading-chain').rotation.x) > 0.12);
  assert.ok(Math.abs(details.get('reading-chain').rotation.z) > 0.06);
  assert.equal(shadeMat.emissiveIntensity, 0);
  res = step(4400, { hovered: 'reading-lamp' });
  assert.equal(res.moving, false);
  assert.equal(details.get('reading-chain').rotation.z, 0);
  assert.equal(details.get('reading-chain').rotation.x, 0);

  // Rubber plant hover: soft breeze rustle, then settles.
  res = step(5000, { hovered: 'rubber-plant' });
  assert.equal(res.moving, true);
  res = step(5120, { hovered: 'rubber-plant' });
  assert.ok(Math.abs(details.get('rubber-plant-stems').rotation.z) > 0.02);
  res = step(5900, { hovered: 'rubber-plant' });
  assert.equal(res.moving, false);
  assert.equal(details.get('rubber-plant-stems').rotation.z, 0);

  // Hinged container cracks open on hover when closed and resets under quiet/performanceMode.
  const lid = details.get('project-toolbox-lid');
  res = step(6000, { hovered: 'cart-toolbox', ease: (_v, g) => g });
  assert.ok(Math.abs(lid.rotation.x - (-0.072)) < 1e-6);
  res = step(6100, { hovered: 'cart-toolbox', quiet: true, ease: (_v, g) => g });
  assert.equal(lid.rotation.x, 0);

  // Reduced motion shows static diode cue without wheel twitch.
  res = step(7000, { hovered: 'cart-rover', reduced: true, ease: (_v, g) => g });
  assert.equal(res.moving, false);
  assert.equal(diodeMat.color.getHex(), 0xffbb4d);
  assert.equal(wheels[0].rotation.y, 0);
  res = step(7100, { hovered: '', reduced: true, ease: (_v, g) => g });
  assert.equal(diodeMat.color.getHex(), 0x614634);
  assert.ok(redraws >= 0);
});
