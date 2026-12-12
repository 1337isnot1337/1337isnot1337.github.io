const test = require('node:test');
const assert = require('node:assert/strict');

test('cached desk bevels preserve rounded-box geometry and texture coordinates', async () => {
  const { deskBox } = await import('../site/desk-box.js');
  const { RoundedBoxGeometry } = await import('../site/vendor/three/RoundedBoxGeometry.js');
  for (const [w,h,d,r] of [[1,1,1,.125], [4,.09,.2,.045], [.02,2,1,.002], [.04,.04,.04,.02]]) {
    const expected = new RoundedBoxGeometry(w,h,d,1,r);
    const actual = deskBox(w,h,d,r);
    assert.deepEqual(actual.groups, expected.groups);
    assert.ok(actual.getAttribute('position').count < expected.getAttribute('position').count/3);
    const expanded=actual.toNonIndexed();
    for (const name of ['position','normal','uv']) {
      const reference = expected.getAttribute(name).array;
      const values = expanded.getAttribute(name).array;
      assert.equal(values.length, reference.length);
      assert.ok(values.every((value,i) => Math.abs(value-reference[i])<1e-6), name);
    }
  }
});

test('square corners use the original face order and independent buffers', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { deskBox } = await import('../site/desk-box.js');
  const reference = new T.BoxGeometry(.14,2.33,.03);
  const a = deskBox(.14,2.33,.03,0), b = deskBox(.14,2.33,.03,0);
  a.translate(1,2,3);
  a.index.setX(0,19);
  a.attributes.uv.setX(0,-1);
  assert.deepEqual(b.groups, reference.groups);
  assert.deepEqual(b.index.array, reference.index.array);
  for (const name of ['position','normal','uv'])
    assert.deepEqual(b.attributes[name].array, reference.attributes[name].array);
});

test('desk cylinders share cap centers without changing triangles, normals or the UV seam', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { deskCylinder } = await import('../site/desk-box.js');
  for (const [top,bottom,h,n] of [[.2,.2,.4,12], [.1,.3,.01,12], [.45,.05,1,5], [1,1,.2,48], [0,.1,.2,6], [.1,0,.2,6]]) {
    const reference = new T.CylinderGeometry(top,bottom,h,n);
    const actual = deskCylinder(top,bottom,h,n);
    assert.deepEqual(actual.groups, reference.groups);
    if (top && bottom) assert.ok(actual.attributes.position.count < reference.attributes.position.count);
    const before = reference.toNonIndexed(), after = actual.toNonIndexed();
    for (const name of ['position','normal','uv']) {
      assert.deepEqual(after.attributes[name].array, before.attributes[name].array, name);
    }
  }
});
