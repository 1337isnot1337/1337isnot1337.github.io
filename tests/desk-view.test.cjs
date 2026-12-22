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

test('a late batch of pointer moves crosses the rear wall in several frames', async () => {
  const { deskView } = await viewModule;
  for (const direction of [1, -1]) {
    const view = deskView(), instant = deskView();
    for (const camera of [view, instant]) {
      camera.drag(1.97 * direction, 0);
      camera.step(1 / 60, true);
      camera.drag(.13 * direction, 0);
      camera.step(.017, false);
    }
    const start = view.step(0, false);
    // Six pointer samples arrived together after a missed frame.
    for (const camera of [view, instant]) camera.drag(.48 * direction, 0);
    const next = view.step(.048, false);
    const goal = instant.step(.048, true);
    assert.equal(goal.move, false);
    const delta = next.yaw - start.yaw;
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
    assert.ok(turn * direction < 0 && Math.abs(turn) < Math.PI / 6);
    for (let i = 0; i < 16; i++) view.step(1 / 60, false);
    assert.deepEqual(view.step(1 / 60, false), goal);
  }
});

test('repeated fast swipes keep their direction even if the camera falls behind', async () => {
  const { deskView } = await viewModule;
  const view = deskView();
  let yaw = 0, total = 0;
  for (let frame = 0; frame < 32; frame++) {
    if (frame < 8) view.drag(-.72, 0);
    const next = view.step(1 / 15, false);
    const turn = Math.atan2(Math.sin(next.yaw - yaw), Math.cos(next.yaw - yaw));
    assert.ok(turn >= 0 && turn < Math.PI / 2, 'no reversals or quarter-turn jumps');
    total += turn;
    yaw = next.yaw;
  }
  assert.ok(total > Math.PI * 2);
  assert.equal(view.step(1 / 15, false).move, false);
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

// Drag steadily across the desk, then let go `held` milliseconds after the last move.
function flick(view, held = 8, speed = -.024) {
  let time = 1000;
  for (let i = 0; i < 9; i++) {
    view.drag(speed, 0, time);
    view.step(1 / 120, false);
    time += 8;
  }
  return view.release(time - 8 + held);
}
function settle(view, reduced = false) {
  let pose, frames = 0;
  do pose = view.step(1 / 60, reduced); while (pose.move && ++frames < 400);
  return { pose, frames };
}

test('a flicked room coasts on briefly, in the same direction, and comes to rest', async () => {
  const { deskView } = await viewModule;
  const view = deskView(), held = deskView();
  assert.equal(flick(view), true);
  assert.equal(flick(held, 160), false, 'a pointer that pauses before letting go does not throw the room');
  let last = view.step(0, false).yaw;
  for (let i = 0; i < 10; i++) {
    const { yaw } = view.step(1 / 60, false);
    assert.ok(yaw >= last, 'the coast never reverses');
    last = yaw;
  }
  const coasted = settle(view), stopped = settle(held);
  assert.ok(coasted.pose.yaw > stopped.pose.yaw + .05);
  assert.ok(coasted.pose.yaw < stopped.pose.yaw + .6, 'the coast stays short');
  assert.ok(coasted.frames < 100, 'a resting desk still draws no frames');
  assert.equal(view.step(1 / 60, false).move, false);
});

test('pressing the desk catches a coasting room, and reduced motion never coasts', async () => {
  const { deskView } = await viewModule;
  const caught = deskView(), still = deskView();
  flick(caught);
  caught.step(1 / 60, false);
  caught.halt();
  const at = settle(caught).pose.yaw;
  assert.equal(caught.step(1 / 60, false).yaw, at);
  flick(still);
  const first = still.step(1 / 60, true);
  assert.equal(first.move, false);
  assert.equal(still.step(1 / 60, true).yaw, first.yaw);
});

test('facing the desk turns home smoothly from anywhere and yields to a new gesture', async () => {
  const { deskView } = await viewModule;
  assert.equal(deskView().face(), false, 'nothing to do when already facing the desk');
  for (const x of [-1.9, .4, 2.3]) {
    const view = deskView();
    view.drag(x, -.3);
    view.wheel(-300);
    const away = settle(view).pose;
    assert.equal(view.face(), true);
    const first = view.step(1 / 60, false);
    assert.ok(first.move && Math.abs(first.yaw - away.yaw) < .12, 'the turn starts gently');
    let last = Math.abs(first.yaw);
    for (let i = 0; i < 20; i++) {
      const distance = Math.abs(view.step(1 / 60, false).yaw);
      assert.ok(distance <= last + 1e-9, 'the turn goes straight home');
      last = distance;
    }
    const { pose, frames } = settle(view);
    assert.deepEqual([pose.yaw, pose.below, pose.zoom], [0, 0, 1]);
    assert.ok(frames < 80);
  }
  const instant = deskView();
  instant.drag(1.2, 0);
  settle(instant);
  instant.face();
  assert.equal(instant.step(1 / 60, true).yaw, 0, 'reduced motion arrives in one step');
  const interrupted = deskView();
  interrupted.drag(1.2, 0);
  settle(interrupted);
  interrupted.face();
  for (let i = 0; i < 6; i++) interrupted.step(1 / 60, false);
  interrupted.drag(.02, 0, 5000);
  assert.ok(Math.abs(settle(interrupted).pose.yaw) > .2, 'a drag takes the camera back');
});

// Every step of a movement, until the camera rests.
function steps(view, read, limit = 400) {
  const moves = [];
  let last = read(view.step(0, false)), pose;
  do {
    pose = view.step(1 / 60, false);
    moves.push(read(pose) - last);
    last = read(pose);
  } while (pose.move && moves.length < limit);
  return moves;
}

test('a coast and a turn home end without a twitch', async () => {
  const { deskView } = await viewModule;
  const view = deskView();
  flick(view);
  for (let i = 0; i < 6; i++) view.step(1 / 60, false);
  const coast = steps(view, pose => pose.yaw);
  for (let i = 1; i < coast.length; i++)
    assert.ok(coast[i] <= coast[i - 1] + .0005, 'step ' + i + ' of a coast is no longer than the one before');
  const away = deskView();
  away.drag(-1.6, -.3);
  settle(away);
  away.face();
  const home = steps(away, pose => pose.yaw).map(Math.abs);
  const peak = home.indexOf(Math.max(...home));
  for (let i = 1; i < home.length; i++) {
    const change = home[i] - home[i - 1];
    assert.ok(i <= peak ? change > -.0005 : change < .0005, 'the turn home speeds up once and slows down once');
  }
});

test('edge steering builds up and dies away', async () => {
  const { deskView } = await viewModule;
  const view = deskView();
  view.look(1, 0);
  let last = 0;
  const speeds = [];
  for (let i = 0; i < 60; i++) {
    const { yaw } = view.step(1 / 60, false);
    speeds.push(last - yaw);
    last = yaw;
  }
  const first = speeds.findIndex(speed => speed > 0), top = speeds.at(-1);
  assert.ok(speeds[first + 2] < top * .5 && speeds[first + 30] > top * .9);
  view.look(0, 0);
  const slowing = steps(view, pose => -pose.yaw);
  assert.ok(slowing[0] > top * .6, 'the room does not stop dead');
  assert.ok(slowing.length < 40, 'it stops soon');
  view.look(1, 0);
  for (let i = 0; i < 40; i++) view.step(1 / 60, false);
  view.look(0, 0);
  view.halt();
  assert.ok(steps(view, pose => pose.yaw).length < 14, 'a press stops it at once');
  const ceiling = deskView();
  ceiling.look(0, -1);
  for (let i = 0; i < 240; i++) ceiling.step(1 / 60, false);
  assert.equal(ceiling.step(1 / 60, false).move, false, 'a pointer left at the top edge lets the desk rest');
});

test('a notch of the wheel eases in as well as out, at any refresh rate', async () => {
  const { deskView } = await viewModule;
  const view = deskView();
  view.wheel(-120);
  const zoom = steps(view, pose => Math.log(pose.zoom));
  assert.ok(zoom[0] < Math.max(...zoom) * .6, 'the first frame is not the largest step');
  const after = [60, 144, 240].map(rate => {
    const screen = deskView();
    screen.step(1 / rate, false);
    screen.wheel(-120);
    screen.drag(.3, 0);
    // The first frame counts as one sixtieth of a second on every screen.
    screen.step(1 / 60, false);
    let pose;
    for (let i = 0; i < rate / 12; i++) pose = screen.step(1 / rate, false);
    return [pose.zoom, pose.yaw];
  });
  for (const [zoomed, turned] of after) {
    assert.ok(Math.abs(zoomed - after[0][0]) < .004);
    assert.ok(Math.abs(turned - after[0][1]) < .004);
  }
});

test('a steady hand turns the room steadily past the corner of the desk', async () => {
  const { deskView } = await viewModule;
  const view = deskView();
  const turns = [];
  let last = 0;
  for (let i = 0; i < 160; i++) {
    view.drag(-.006, 0);
    const { yaw } = view.step(1 / 60, false);
    turns.push(yaw - last);
    last = yaw;
  }
  for (let i = 12; i < turns.length; i++)
    assert.ok(Math.abs(turns[i] / turns[i - 1] - 1) < .03, 'no step in speed at frame ' + i);
});

test('letting go measures only the last moments of a movement', async () => {
  const { flickSpeed } = await viewModule;
  const samples = [{ x: 9, y: 0, time: 0 }, { x: 0, y: 0, time: 100 }, { x: .1, y: 0, time: 110 }, { x: .1, y: 0, time: 120 }];
  assert.equal(flickSpeed([], 0, 1, 5), null);
  assert.equal(flickSpeed(samples, 400, 1, 50), null, 'the hand had stopped');
  assert.ok(Math.abs(flickSpeed(samples, 120, 1, 50).x - 10) < 1e-9);
  assert.ok(Math.abs(flickSpeed(samples, 120, 1, 5).x - 5) < 1e-9, 'a wild flick is held back');
  assert.equal(flickSpeed(samples, 120, 11, 50), null);
});
