const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');

const source = readFileSync(join(__dirname, '../site/desk-view.js'), 'utf8');
const viewModule = import('data:text/javascript,' + encodeURIComponent(source));

test('a quick drag eases from rest even after a long idle or a delayed frame', async () => {
  const { deskView } = await viewModule;
  const fresh = deskView(), idle = deskView(), reduced = deskView();
  for (const view of [fresh, idle, reduced]) {
    view.drag(.65, .25);
    view.wheel(-140);
  }
  const goal = reduced.step(1 / 60, true);
  const start = fresh.step(1 / 60, false);
  assert.deepEqual(idle.step(60, false), start, 'time before the drag cannot move the camera');
  const delayed = idle.step(.2, false);
  assert.ok(Math.abs(delayed.yaw) > Math.abs(start.yaw));
  assert.ok(Math.abs(delayed.yaw) < Math.abs(goal.yaw) * .95, 'a late frame still leaves a smooth finish');
  for (let i = 0; i < 24; i++) idle.step(1 / 60, false);
  assert.deepEqual(idle.step(1 / 60, false), goal, 'pitch, heading and zoom settle at the exact destination');
});

test('edge steering does not leap across a wall after a delayed frame', async () => {
  const { deskView } = await viewModule;
  const view = deskView();
  view.look(1, 0);
  let pose;
  for (let i = 0; i < 16; i++) pose = view.step(1 / 60, false);
  assert.ok(pose.move && pose.yaw < 0);
  const continued = view.step(.2, false);
  assert.ok(continued.yaw < pose.yaw);
  assert.ok(pose.yaw - continued.yaw < .09, 'one delayed update advances by less than six degrees');
});

test('a clickable object delays edge steering briefly and then the camera turns', async () => {
  const { deskView } = await viewModule;
  const empty = deskView();
  const occupied = deskView();
  assert.equal(empty.look(.9, 0), true);
  assert.equal(occupied.look(.9, 0, true), true);
  for (let i = 0; i < 12; i++) {
    empty.step(1 / 60, true);
    occupied.step(1 / 60, true);
  }
  assert.ok(Math.abs(empty.step(1 / 60, true).yaw) > 0);
  assert.equal(occupied.step(1 / 60, true).yaw, 0);

  for (let i = 0; i < 24; i++) occupied.step(1 / 60, true);
  const turned = occupied.step(1 / 60, true).yaw;
  assert.ok(Math.abs(turned) > .1);
  occupied.look(0, 0);
  assert.equal(occupied.step(1 / 60, true).yaw, turned);
});
