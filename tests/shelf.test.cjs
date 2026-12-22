const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync('site/index.html', 'utf8');
const script = fs.readFileSync('site/shelf.js', 'utf8');
function page(setup = () => {}) {
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'https://itsdavis.com/', pretendToBeVisual: true });
  dom.window.matchMedia = () => ({ matches: true, addEventListener() {} });
  dom.window.HTMLElement.prototype.scrollIntoView = () => {};
  setup(dom.window);
  dom.window.eval(script);
  const d = dom.window.document;
  return { dom, d, click: id => d.querySelector(id).click(), input(id, value) {
    d.querySelector(id).value = value;
    d.querySelector(id).dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  }};
}
test('all local resources and project anchors resolve', () => {
  const d = new JSDOM(html).window.document;
  const ids = [...d.querySelectorAll('[id]')].map(e => e.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate IDs');
  for (const el of d.querySelectorAll('[src], [data-src], link[href]')) {
    const url = el.getAttribute('src') || el.getAttribute('data-src') || el.getAttribute('href');
    if (!url.startsWith('https:')) assert.ok(fs.existsSync('site/' + url.split('?')[0]), url);
  }
  for (const el of d.querySelectorAll('a[href^="#"]')) assert.ok(d.getElementById(el.hash.slice(1)), el.hash);
});
test('a linked reader shares responsive artwork with its return thumbnail', t => {
  const { dom, d } = page(window => {
    window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    window.history.replaceState(null, '', '/boring/#conway');
  });
  t.after(() => dom.window.close());
  const print = d.querySelector('.print[data-project="conway"] img');
  const cover = d.querySelector('#detail-slot .detail-art');
  const thumbnail = d.querySelector('#detail-slot .reader-return img');
  assert.ok(cover.sizes && cover.sizes !== print.sizes, 'the tall crop has its own sizing rule');
  for (const image of [cover, thumbnail]) {
    assert.equal(image.src, print.src);
    assert.equal(image.srcset, print.srcset);
    assert.equal(image.sizes, cover.sizes);
  }
});
test('templates hold image addresses as data until they are shown', () => {
  // Firefox's preload scanner fetches an image's src even inside a template. A closed panel would
  // then download its figure on every visit.
  const d = new JSDOM(html).window.document;
  const pictures = [...d.querySelectorAll('template')].flatMap(template => [...template.content.querySelectorAll('img, source')]);
  assert.equal(pictures.length, 4);
  for (const picture of pictures) {
    assert.equal(picture.getAttribute('src'), null, picture.outerHTML.slice(0, 90));
    assert.equal(picture.getAttribute('srcset'), null, picture.outerHTML.slice(0, 90));
    const addresses = [picture.dataset.src, ...(picture.dataset.srcset || '').split(',').map(candidate => candidate.trim().split(' ')[0])];
    for (const address of addresses.filter(Boolean)) assert.ok(fs.existsSync('site' + address), address);
  }
});
test('the desk orbits continuously around the back and reverses through the same angles', () => {
  const { window } = new JSDOM('', { runScripts: 'outside-only' });
  const source = fs.readFileSync('site/desk-view.js', 'utf8').replaceAll('export function','function');
  window.eval(source);
  const camera = window.deskView();
  const angles = [0];
  for (let step = 0; step < 248; step++) {
    camera.drag(-.01, 0);
    angles.push(camera.step(1/60, true).yaw);
  }
  assert.ok(angles.at(-1) > 2.9, 'the back is still accessible');
  assert.ok(angles.slice(1).every((angle, index) => angle > angles[index] && angle - angles[index] < .06));
  for (let step = 247; step >= 0; step--) {
    camera.drag(.01, 0);
    assert.ok(Math.abs(camera.step(1/60, true).yaw - angles[step]) < .00001);
  }
  window.close();
});
test('mouse steering takes the long way around and stops in the middle of the stage', () => {
  const { window } = new JSDOM('', { runScripts: 'outside-only' });
  window.eval(fs.readFileSync('site/desk-view.js', 'utf8').replaceAll('export function','function'));
  const camera = window.deskView();
  assert.equal(camera.look(.599,-.399), false);
  assert.equal(camera.step(1/60,true).yaw, 0);
  camera.look(-1,0);
  assert.equal(camera.step(1/60,true).yaw,0,'a passing pointer can still click near the edge');
  let previous = 0, rotation = 0;
  for(let frame=0;frame<270;frame++){
    const pose=camera.step(1/60,true);
    const change=Math.atan2(Math.sin(pose.yaw-previous),Math.cos(pose.yaw-previous));
    assert.ok(change>=0 && change<.08, 'each frame stays continuous through the rear angle');
    assert.equal(pose.move,true);
    rotation+=change;previous=pose.yaw;
  }
  assert.ok(rotation>2*Math.PI);
  camera.look(0,0);
  assert.equal(camera.step(1/60,true).yaw, previous);
  assert.equal(camera.step(1/60,true).move,false);
  camera.look(0,-1);
  for(let frame=0;frame<90;frame++)camera.step(1/60,true);
  assert.equal(camera.step(1/60,true).below,-.68);
  window.close();
});
test('steering begins in the wider edge zones and speeds up toward each edge', () => {
  const { window } = new JSDOM('', { runScripts: 'outside-only' });
  window.eval(fs.readFileSync('site/desk-view.js', 'utf8').replaceAll('export function','function'));
  function movement(x,y){
    const camera=window.deskView();
    assert.equal(camera.look(x,y),true);
    let pose;
    for(let frame=0;frame<24;frame++)pose=camera.step(1/60,true);
    return pose;
  }
  const nearSide=movement(.61,0).yaw;
  const middleSide=movement(.80,0).yaw;
  const edgeSide=movement(1,0).yaw;
  assert.ok(nearSide<0 && nearSide>middleSide && middleSide>edgeSide);
  assert.ok(Math.abs(middleSide)<Math.abs(edgeSide)/2);
  const nearTop=movement(0,-.41).below;
  const middleTop=movement(0,-.70).below;
  const edgeTop=movement(0,-1).below;
  assert.ok(nearTop<0 && nearTop>middleTop && middleTop>edgeTop);
  assert.ok(Math.abs(middleTop)<Math.abs(edgeTop)/2);
  window.close();
});
test('desk controls preserve keyboard focus, browser zoom, and shelf arrow keys', () => {
  const dom = new JSDOM(`
    <button id="start">Start</button>
    <div class="desk-overview"><div class="is-rendered"><canvas></canvas>
      <button data-object="lamp">Lamp</button><a data-object="file" href="#catalogue">Files</a>
    </div></div>`, { runScripts: 'outside-only' });
  const { document, MouseEvent, WheelEvent, KeyboardEvent } = dom.window;
  let nextFrame;
  dom.window.requestAnimationFrame = frame => { nextFrame=frame; return 1; };
  dom.window.cancelAnimationFrame = () => { nextFrame=null; };
  const arrows = fs.readFileSync('site/desk-arrows.js', 'utf8').replaceAll('export function','function');
  dom.window.eval(arrows);
  const source = fs.readFileSync('site/desk-pointer.js', 'utf8')
    .replace(/^import[^\n]*\n/,'').replaceAll('export function','function');
  dom.window.eval(source);
  const stage = document.querySelector('.is-rendered');
  const canvas = stage.querySelector('canvas');
  const lamp = stage.querySelector('[data-object="lamp"]');
  stage.getBoundingClientRect = canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100 });
  const zoomDeltas = [];
  const cameraMoves = [];
  const overObject = [];
  let pickedObject = 'lamp';
  const pointer = dom.window.attachDeskPointer(stage, {
    pick: () => pickedObject, track: (x,y,blocked) => overObject.push(blocked),
    zoomBy: delta => zoomDeltas.push(delta),
    orbitBy: (x, y) => cameraMoves.push([x,y]), endOrbit() {}, gesture: part => part === 'lamp'
  });
  let activations = 0;
  lamp.addEventListener('click', () => activations++);
  const start = document.querySelector('#start');
  start.focus();
  canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: 50, clientY: 50 }));
  assert.equal(activations, 1);
  assert.equal(document.activeElement, start);
  const file = stage.querySelector('[data-object="file"]');
  let fileActivations = 0;
  file.addEventListener('click', e => { e.preventDefault(); fileActivations++; });
  pickedObject = null;
  const enterLink = new dom.window.PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, pointerType: '' });
  file.dispatchEvent(enterLink);
  assert.equal(fileActivations, 1, 'Firefox Enter on desk links (detail:1, empty pointerType) is not swallowed');
  for(const el of [lamp,canvas]){
    el.dispatchEvent(new dom.window.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: 90, clientY: 50 }));
    nextFrame();
  }
  assert.deepEqual(overObject,[true,false],'projected controls pause steering even when the ray misses the mesh');
  lamp.focus();
  assert.equal(document.activeElement, lamp);
  const wheel = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -3, deltaMode: 1 });
  canvas.dispatchEvent(wheel);
  assert.equal(wheel.defaultPrevented, true);
  assert.deepEqual(zoomDeltas, [-48]);
  const browserZoom = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 200, ctrlKey: true });
  canvas.dispatchEvent(browserZoom);
  assert.equal(browserZoom.defaultPrevented, false);
  assert.deepEqual(zoomDeltas, [-48]);
  function arrow(key) {
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key });
    lamp.dispatchEvent(event);
    return event.defaultPrevented;
  }
  document.documentElement.dataset.view = 'desk';
  assert.equal(arrow('ArrowRight'), true);
  assert.equal(arrow('ArrowUp'), true);
  assert.ok(cameraMoves[0][0] > 0 && cameraMoves[1][1] < 0);
  nextFrame(dom.window.performance.now()+18);
  nextFrame(dom.window.performance.now()+36);
  assert.equal(cameraMoves.length,4,'held arrows move between key repeat events');
  for(const key of ['ArrowRight','ArrowUp'])dom.window.dispatchEvent(new KeyboardEvent('keyup',{key}));
  assert.equal(nextFrame,null,'keyup stops the animation');
  document.documentElement.dataset.view = 'shelf';
  assert.equal(arrow('ArrowRight'), false);
  assert.equal(cameraMoves.length,4);
  document.documentElement.dataset.view = 'desk';
  Object.defineProperties(stage, { clientWidth: {value:100}, clientHeight: {value:100} });
  stage.setPointerCapture = () => {};
  stage.hasPointerCapture = () => false;
  function mouse(type,clientX,buttons) {
    canvas.dispatchEvent(new dom.window.PointerEvent(type, {
      bubbles:true, pointerId:1, pointerType:'mouse', isPrimary:true, clientX, clientY:50, buttons
    }));
  }
  mouse('pointerdown',90,1);
  assert.equal(pointer.orbiting(),false,'a press can still be a click');
  mouse('pointermove',4,1);
  assert.equal(pointer.orbiting(),true,'a captured turn can defer positioning other controls');
  mouse('pointerup',4,0);
  assert.equal(pointer.orbiting(),false,'release restores the controls even without another move');
  nextFrame();
  assert.deepEqual(cameraMoves.at(-1),[-.86,0]);
  assert.equal(overObject.length,2,'releasing a drag near the edge cannot steer back across the room');
  mouse('pointermove',2,0);
  nextFrame();
  assert.equal(overObject.length,3,'the next pointer movement can steer normally');
  pickedObject = 'lamp';
  const before = cameraMoves.length;
  mouse('pointerdown',90,1);
  mouse('pointermove',4,1);
  assert.equal(pointer.orbiting(),false,'an object drag needs its current pickup position');
  mouse('pointerup',4,0);
  nextFrame();
  assert.equal(cameraMoves.length,before,'moving an object leaves the camera in place');
  assert.equal(overObject.length,3,'releasing the object near the edge must not turn the camera');
  mouse('pointermove',2,0);
  nextFrame();
  assert.equal(overObject.length,4,'steering resumes when the pointer moves again');
  pickedObject = null;
  mouse('pointerdown',90,1);
  mouse('pointermove',4,1);
  mouse('pointercancel',4,0);
  assert.equal(pointer.orbiting(),false,'a cancelled turn also releases the controls');
  dom.window.close();
});
test('Escape, Home or two quick taps on the bare room turn it back to the desk', () => {
  const dom = new JSDOM(`<html data-view="desk"><body><input>
    <div class="desk-overview"><div class="is-rendered"><canvas></canvas><button data-object="lamp">Lamp</button></div></div>
    <dialog></dialog></body></html>`, { runScripts: 'outside-only' });
  const { document, MouseEvent, KeyboardEvent, PointerEvent } = dom.window;
  dom.window.requestAnimationFrame = () => 1;
  dom.window.cancelAnimationFrame = () => {};
  dom.window.eval(fs.readFileSync('site/desk-arrows.js', 'utf8').replaceAll('export function','function'));
  dom.window.eval(fs.readFileSync('site/desk-pointer.js', 'utf8').replace(/^import[^\n]*\n/, '').replaceAll('export function','function'));
  const stage = document.querySelector('.is-rendered'), canvas = stage.querySelector('canvas');
  stage.setPointerCapture = () => {};
  stage.hasPointerCapture = () => false;
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100 });
  let picked = null, away = true, turns = 0, catches = 0;
  dom.window.attachDeskPointer(stage, {
    pick: () => picked, track() {}, zoomBy() {}, orbitBy() {}, endOrbit() {}, gesture: () => false,
    halt: () => catches++, face() { if (away) turns++; return away; }
  });
  function key(name, target = document.body, options = {}) {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...options });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  }
  assert.equal(key('Escape'), true);
  assert.equal(key('Home'), true);
  assert.equal(turns, 2);
  away = false;
  assert.equal(key('Escape'), false, 'the key keeps its usual meaning when the desk is already in front');
  away = true;
  key('Home', document.querySelector('input'));
  key('Escape', document.body, { ctrlKey: true });
  document.querySelector('dialog').setAttribute('open', '');
  key('Escape');
  document.querySelector('dialog').removeAttribute('open');
  document.querySelector('.desk-overview').inert = true;
  key('Escape');
  document.querySelector('.desk-overview').inert = false;
  assert.equal(turns, 2, 'text fields, browser chords, dialogs and open sheets keep the key');

  function tap(x) {
    canvas.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true, button: 0, clientX: x, clientY: 50 }));
    canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: x, clientY: 50 }));
  }
  tap(20);
  assert.equal(turns, 2, 'one tap leaves the camera alone');
  tap(24);
  assert.equal(turns, 3);
  tap(24); tap(80);
  assert.equal(turns, 3, 'taps in two places are not a pair');
  picked = 'lamp';
  tap(80); tap(80);
  assert.equal(turns, 3, 'tapping an object twice only uses the object');
  assert.equal(catches, 6, 'every press catches a coasting room');
  dom.window.close();
});
test('catalogue matches accents, case, and whitespace; empty search can recover', () => {
  const p = page();
  assert.equal(p.d.querySelector('#result-count').textContent, '6 of 31 projects');
  p.input('#find-project', 'ERDOS');
  assert.equal(p.d.querySelector('#result-count').textContent, '1 project');
  p.input('#find-project', 'matrix    multiplication');
  assert.equal(p.d.querySelector('#result-count').textContent, '1 project');
  p.input('#find-project', 'nothing-matches');
  assert.equal(p.d.querySelector('#no-projects').hidden, false);
  p.click('#clear-projects');
  assert.equal(p.d.querySelector('#no-projects').hidden, true);
  assert.equal(p.d.activeElement.id, 'find-project');
  p.click('#more-projects');
  assert.equal(p.d.querySelectorAll('.catalogue-list li:not([hidden])').length, 31);
  p.dom.window.close();
});
test('the catalogue finds a subject, an object on the desk, or a team abbreviation', () => {
  const p = page();
  for (const [query, title] of [
    ['physics', 'Doubly charged Higgs search'],
    ['particle   CMS', 'Doubly charged Higgs search'],
    ['plane', 'DOPPLERGEIST'],
    ['microphone', 'DOPPLERGEIST'],
    ['FRC', 'Titan Robotics'],
    ['Java', 'Titan Robotics'],
    ['SystemVerilog', 'The Hack CPU'],
    ['WebAssembly', 'IMSA schedule map'],
    ['lonely runner', 'Solved conjectures'],
    ['buzzpoint', 'QB Reader'],
    ['Hodge', 'The sextic fourfold atlas'],
    ['math', 'Solved conjectures'],
  ]) {
    p.input('#find-project', query);
    assert.equal(p.d.querySelector('.catalogue-list li:not([hidden]) strong')?.textContent, title, query);
  }
  p.input('#find-project', 'half-planes');
  assert.equal(p.d.querySelector('.catalogue-list li:not([hidden]) strong').textContent, 'Zero-free half-planes');
  p.dom.window.close();
});
test('the War demo repeats the entire deal, not just the exposed cards', () => {
  const p = page();
  const initial = p.d.querySelector('#war-queues').textContent;
  p.click('#deal-war');
  assert.match(p.d.querySelector('#war-report').value, /Turn 1. Player A won/);
  assert.notEqual(p.d.querySelector('#war-queues').textContent, initial);
  p.click('#repeat-war');
  assert.match(p.d.querySelector('#war-report').value, /Turn 90.*game repeats/);
  assert.equal(p.d.querySelector('#war-queues').textContent, initial);
  p.click('#repeat-war');
  assert.match(p.d.querySelector('#war-report').value, /Turn 180.*game repeats/);
  p.click('#reset-war');
  assert.equal(p.d.querySelector('#war-queues').textContent, initial);
  p.dom.window.close();
});
test('branch predictor reports its pre-update guess and saturates at both ends', () => {
  const p = page();
  p.click('[data-taken="true"]');
  assert.match(p.d.querySelector('#prediction-result').textContent, /Predicted not taken.*Missed/);
  assert.match(p.d.querySelector('#forecast').textContent, /^10/);
  for (let i = 0; i < 8; i++) p.click('[data-taken="true"]');
  assert.match(p.d.querySelector('#forecast').textContent, /^11/);
  for (let i = 0; i < 8; i++) p.click('[data-taken="false"]');
  assert.match(p.d.querySelector('#forecast').textContent, /^00/);
  p.click('#reset-predictor');
  assert.match(p.d.querySelector('#forecast').textContent, /^01/);
  p.dom.window.close();
});
test('factorization and rook neighbors handle boundaries', () => {
  const p = page();
  for (const [n, result] of [[2, '2 is prime.'], [221, '221 = 13 × 17'], [999999, '999999 = 3 × 3 × 3 × 7 × 11 × 13 × 37']]) {
    p.input('#composite', n); p.click('#factor-form button');
    assert.equal(p.d.querySelector('#factors').value, result);
  }
  for (const square of p.d.querySelectorAll('#rook-board button')) {
    square.click();
    assert.equal(p.d.querySelectorAll('#rook-board .neighbor').length, 4);
    assert.equal(p.d.querySelectorAll('#rook-board [aria-pressed="true"]').length, 1);
  }
  p.dom.window.close();
});
test('missing-page recovery and schedule loading work before JavaScript', () => {
  const missing = new JSDOM(fs.readFileSync('site/404.html', 'utf8')).window.document;
  assert.equal(missing.querySelector('meta[name="robots"]').content, 'noindex');
  assert.ok(missing.querySelector('a[href="/"]'));
  const schedule = new JSDOM(fs.readFileSync('site/imsa-map/index.html', 'utf8')).window.document;
  assert.equal(schedule.querySelector('h1').textContent, 'IMSA schedule map');
  assert.ok(schedule.querySelector('#schedule-loading[role="status"]'));
  assert.ok(schedule.querySelector('noscript'));
});

test('illustrated contents explains each experiment without JavaScript', () => {
  const d = new JSDOM(html).window.document;
  const entries = [...d.querySelectorAll('.index a[data-project]')];
  assert.equal(entries.length, 6);
  for (const entry of entries) {
    assert.ok(entry.querySelector('strong').textContent.length > 3);
    assert.ok(entry.querySelector('small').textContent.length > 12);
    assert.equal(entry.querySelector('img').alt, '');
    assert.ok(fs.existsSync('site/' + entry.querySelector('img').getAttribute('src')));
  }
});

test('War cycle chart and scrubber track the real 23-card deal', () => {
  const p=page();
  const initial=p.d.querySelector('#war-queues').textContent;
  const traces=[...p.d.querySelectorAll('#war-lines polyline')].map(line => line.getAttribute('points').split(' '));
  assert.equal(traces.length,3);
  for (const trace of traces) assert.equal(trace.length,91);
  for (let step=0;step<=90;step++) {
    const counts=traces.map(trace => (108-Number(trace[step].split(',')[1]))/7.5);
    assert.equal(counts.reduce((a,b)=>a+b),23);
    assert.ok(counts.every(n=>n>0 && n<=12));
  }
  for (let step=6;step<=90;step++) {
    for (const trace of traces) assert.equal(trace[step].split(',')[1],trace[step%6].split(',')[1]);
  }
  p.input('#war-turn',45);
  assert.match(p.d.querySelector('#war-report').value,/Turn 45/);
  assert.notEqual(p.d.querySelector('#war-queues').textContent,initial);
  p.input('#war-turn',90);
  assert.equal(p.d.querySelector('#war-queues').textContent,initial);
  assert.match(p.d.querySelector('#war-report').value,/game repeats/);
  p.click('#deal-war');
  assert.equal(p.d.querySelector('#war-turn').value,'1');
  p.click('#reset-war');
  assert.equal(p.d.querySelector('#war-turn').value,'0');
  p.dom.window.close();
});

test('rook comparisons show the actual common-neighbor counts', () => {
  const p=page();
  p.click('[data-rook-pair="A1,B1"]');
  assert.deepEqual([...p.d.querySelectorAll('#rook-board .neighbor')].map(e=>e.textContent),['C1']);
  assert.match(p.d.querySelector('#rook-caption').value,/Adjacent.*1 shared neighbor/);
  p.click('[data-rook-pair="A1,B2"]');
  assert.deepEqual([...p.d.querySelectorAll('#rook-board .neighbor')].map(e=>e.textContent),['A2','B1']);
  assert.match(p.d.querySelector('#rook-caption').value,/Nonadjacent.*2 shared neighbors/);
  assert.equal(p.d.querySelectorAll('#rook-board [aria-pressed="true"]').length,2);
  p.d.querySelector('#rook-board button').click();
  assert.equal(p.d.querySelectorAll('#rook-board .neighbor').length,4);
  assert.equal(p.d.querySelectorAll('#rook-board [aria-pressed="true"]').length,1);
  p.dom.window.close();
});

test('audio comparison seeks explicitly and explains playback failures', async () => {
  const p=page();
  const audio=p.d.querySelector('#recording');
  let starts=0;
  Object.defineProperty(audio,'readyState',{value:1,configurable:true});
  audio.play=async () => {starts++;};
  p.click('[data-audio-cue="70"]');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(audio.currentTime,70);
  assert.equal(starts,1);
  assert.equal(p.d.querySelector('#audio-status').hidden,true);
  Object.defineProperty(audio,'readyState',{value:0,configurable:true});
  audio.currentTime=0;
  p.click('[data-audio-cue="70"]');
  assert.equal(audio.currentTime,0);
  audio.dispatchEvent(new p.dom.window.Event('loadedmetadata'));
  assert.equal(audio.currentTime,70);
  Object.defineProperty(audio,'readyState',{value:1,configurable:true});
  audio.play=async () => {throw new Error('Unavailable');};
  p.click('[data-audio-cue="10"]');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(audio.currentTime,10);
  assert.equal(p.d.querySelector('#audio-status').hidden,false);
  assert.match(p.d.querySelector('#audio-status').textContent,/Try the audio player/);
  audio.play=async () => {throw new p.dom.window.DOMException('Paused', 'AbortError');};
  p.click('[data-audio-cue="10"]');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(p.d.querySelector('#audio-status').hidden,true);
  p.dom.window.close();
});

test('shelf arrows preserve modified browser shortcuts and still turn plain arrows', () => {
  let shelf;
  const p = page(window => {
    window.Swiper = class {
      constructor(carousel, options) {
        this.slides = [...carousel.querySelectorAll('.swiper-slide')];
        this.realIndex = options.initialSlide;
        this.activeIndex = options.initialSlide;
        shelf = this;
      }
      slideToLoop(index) { this.realIndex = this.activeIndex = index; }
    };
  });
  const target = p.d.querySelector('#next');
  const initial = shelf.realIndex;
  for (const modifier of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey']) {
    for (const key of ['ArrowLeft', 'ArrowRight']) {
      const event = new p.dom.window.KeyboardEvent('keydown', {
        key, [modifier]: true, bubbles: true, cancelable: true,
      });
      target.dispatchEvent(event);
      assert.equal(event.defaultPrevented, false, `${modifier}+${key} must retain native behavior`);
      assert.equal(shelf.realIndex, initial, `${modifier}+${key} must not rotate the shelf`);
    }
  }
  for (const [key, index] of [['ArrowRight', initial + 1], ['ArrowLeft', initial]]) {
    const event = new p.dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    assert.equal(event.defaultPrevented, true);
    assert.equal(shelf.realIndex, index);
  }
  p.dom.window.close();
});

test('factor ledger shows actual divisions and clears old workings', () => {
  const p=page();
  for (const n of [221,64,30030,999999,97,2]) {
    p.input('#composite',n);p.click('#factor-form button');
    let remainder=n;
    for (const row of p.d.querySelectorAll('#factor-steps li')) {
      const [a,op,b]=[...row.children].map(e=>e.textContent);
      const divisor=Number(op.match(/\d+/)[0]);
      assert.equal(Number(a),remainder);
      assert.equal(Number(a)/divisor,Number(b));
      remainder=Number(b);
    }
    if (n===97 || n===2) {
      assert.equal(p.d.querySelectorAll('#factor-steps li').length,0);
      assert.match(p.d.querySelector('#factor-ending').textContent,/already prime/);
    }
  }
  p.dom.window.close();
});

test('predictor announces the outcome and next state together without nested live regions', () => {
  const p = page();
  const status = p.d.querySelector('#prediction-status');
  assert.equal(status.getAttribute('role'), 'status');
  assert.equal(status.getAttribute('aria-live'), 'polite');
  assert.equal(status.getAttribute('aria-atomic'), 'true');
  assert.equal(status.querySelectorAll('output, [role="status"], [aria-live]').length, 0);
  p.click('[data-taken="true"]');
  assert.match(status.textContent, /10 · Weakly predicts taken/);
  assert.match(status.textContent, /Predicted not taken; actual jump taken.*Missed this one/s);
  p.click('[data-taken="true"]');
  assert.match(status.textContent, /11 · Strongly predicts taken/);
  assert.match(status.textContent, /Predicted taken; actual jump taken.*Correct/s);
  p.click('#reset-predictor');
  assert.match(status.textContent, /01 · Weakly predicts not taken/);
  assert.match(status.textContent, /Reset to 01/);
  assert.doesNotMatch(status.textContent, /Correct|Missed/);
  p.dom.window.close();
});


test('shared pages request the same version of the shelf stylesheet', () => {
  const stylesheet = path => {
    const dom=new JSDOM(fs.readFileSync('site/'+path,'utf8'),{url:'https://itsdavis.com/'+path});
    const href=[...dom.window.document.querySelectorAll('link[rel="stylesheet"]')].find(link=>link.href.includes('/shelf.css')).href;
    dom.window.close();
    return href;
  };
  const expected=stylesheet('index.html');
  assert.ok(new URL(expected).searchParams.get('v'));
  assert.equal(stylesheet('imsa-map/index.html'),expected);
});

test('schedule examples share the tool canonical and explain local processing', () => {
  const d=new JSDOM(fs.readFileSync('site/imsa-map/index.html','utf8')).window.document;
  assert.equal(d.querySelector('link[rel="canonical"]').href,'https://itsdavis.com/imsa-map/');
  assert.match(d.querySelector('meta[name="description"]').content,/five-day room lists.*nothing uploaded or saved/);
});

test('rook project names its specific result without claiming the open problem is solved', () => {
  const d=new JSDOM(html).window.document;
  const article=d.querySelector('#conway');
  assert.match(article.textContent,/Whether it exists is still open/);
  assert.match(article.textContent,/any such graph contains\s+at most 120/);
  assert.equal(article.querySelector('a[href$="grid_intersections.md"]').textContent,'at most 120 induced 3 × 3 rook grids');
});


test('expanding the catalogue continues at the first newly revealed project', () => {
  const p = page();
  const entries = [...p.d.querySelectorAll('.catalogue-list li')];
  const firstNewProject = entries.find(entry => entry.hidden).querySelector('a');
  p.d.querySelector('#more-projects').focus();
  p.click('#more-projects');
  assert.equal(p.d.activeElement, firstNewProject);
  assert.equal(firstNewProject.closest('li').hidden, false);
  assert.equal(p.d.querySelector('#more-projects').getAttribute('aria-expanded'), 'true');
  p.click('#more-projects');
  assert.equal(entries.filter(entry => !entry.hidden).length, 6);
  p.click('#more-projects');
  assert.equal(p.d.activeElement, firstNewProject);
  p.dom.window.close();
});
test('research readers state the actual bound and recording prerequisites with scoped sources', () => {
  const d = new JSDOM(html).window.document;
  assert.match(d.querySelector('#flyover > p').textContent, /justified UTC start time or a bounded time window/);
  assert.match(d.querySelector('#factoring > p').textContent, /smallest prime factor/);
  const bound=d.querySelector('#factoring .research-bound');
  assert.equal(bound.querySelector('math').namespaceURI,'http://www.w3.org/1998/Math/MathML');
  assert.equal(bound.querySelector('mfrac > mi').textContent,'n');
  assert.equal(bound.querySelector('msqrt').textContent,'logn');
  assert.match(bound.querySelector('figcaption').textContent,/Asymptotic worst-case time, not a measured speedup/);
  assert.ok(bound.querySelector('a').href.includes('/44b2624874b99164269ddd155ac591d0ec83645a/README.md'));
  assert.equal(d.querySelector('.notebook-season a').href,'https://titanrobotics2022.com/robot/current-season/');
  assert.equal(d.querySelectorAll('img[src*="titanrobotics2022.com"]').length,0,'official robot photo is linked, not republished');
});

test('firmware case note is discoverable without overstating the experimental workaround',()=>{
 const p=page(),note=p.d.querySelector('.firmware-note');
 assert.equal(p.d.querySelectorAll('.catalogue-list > li').length,31);
 assert.equal(note.closest('li').hidden,false);
 assert.equal(note.open,false);
 assert.match(note.textContent,/GBAP.*stays serialized/s);
 assert.match(note.textContent,/round-trip byte for byte/);
 assert.match(note.textContent,/Linux initrd.*didn’t flash the BIOS/s);
 assert.match(note.textContent,/script on GitHub.*Local1.*can’t tell you I’ve booted what’s on GitHub.*booted the one with Local0/s);
 assert.match(note.textContent,/One suspend and resume.*don’t know if it’ll hang again/s);
 assert.deepEqual([...note.querySelectorAll('.firmware-source')].map(link=>link.href),[
  'https://github.com/1337isnot1337/hp-acpi-lock-order-fix/blob/0b3ce30fb568bc28e9dd84e7994e32bb977e8b25/docs/AUDIT.md#first-physical-boot-2026-11-16',
  'https://github.com/1337isnot1337/hp-acpi-lock-order-fix/blob/0b3ce30fb568bc28e9dd84e7994e32bb977e8b25/README.md'
 ]);
 assert.deepEqual([...note.querySelectorAll('.firmware-order > div > code')].map(el=>el.textContent),['Acquire ECMX → call GBAP','Call GBAP → acquire ECMX']);
 p.input('#find-project','deadlock');
 assert.deepEqual([...p.d.querySelectorAll('.catalogue-list li:not([hidden]) strong')].map(n=>n.textContent),['HP firmware workaround','IncidentMesh']);
 p.input('#find-project','battery deadlock');assert.equal(p.d.querySelector('#result-count').textContent,'1 project');assert.equal(note.closest('li').hidden,false);
 p.click('#clear-projects');assert.equal(p.d.querySelector('#result-count').textContent,'6 of 31 projects');
 p.dom.window.close();
});

test('War comparison distinguishes matching sizes from the full ordered state', () => {
 const p=page();
 const read=name=>[...p.d.querySelectorAll('.war-queue-hand')].map(group=>[...group.querySelectorAll(`[data-queue="${name}"]:not(.is-empty)`)].map(el=>Number(el.textContent)));
 const initial=[[15,7,16,8,1,22,17,9],[10,2,23,18,11,19,12,3],[4,20,13,5,21,14,6]];
 assert.deepEqual(read('start'),initial);
 assert.equal(p.d.querySelector('#war-turn-label').tagName,'SPAN');
 assert.ok([...new JSDOM(html).window.document.querySelectorAll('.war-queue-token')].every(token=>token.getAttribute('role')==='img'));
 p.click('#war-compare-six');
 assert.equal(p.d.querySelector('#war-turn').value,'6');
 assert.deepEqual(read('current'),[[17,9,15,10,4,22,19,14],[12,3,23,16,13,18,8,5],[6,20,7,2,21,11,1]]);
 assert.match(p.d.querySelector('#war-queue-comparison').textContent,/sizes match.*order does not/);
 assert.match(p.d.querySelector('#war-report').value,/sizes match.*order does not/);
 assert.ok(p.d.querySelectorAll('.war-queue-token.is-different').length>0);
 for(let turn=0;turn<=90;turn++){
  p.input('#war-turn',turn);
  const actual=read('current');
  if(turn===1)assert.deepEqual(actual[0].slice(-4),[9,15,10,4]);
  if(turn===8)assert.deepEqual(actual.map(hand=>hand[0]),[15,23,7]);
  assert.deepEqual(actual.flat().sort((a,b)=>a-b),Array.from({length:23},(_,i)=>i+1));
  assert.deepEqual(read('start'),initial);
  assert.equal(JSON.stringify(actual)===JSON.stringify(initial),turn===0||turn===90,`first repeat at 90, not ${turn}`);
  for(const group of p.d.querySelectorAll('.war-queue-hand')) for(const pair of group.querySelectorAll('.war-queue-position')){
   const start=pair.querySelector('[data-queue="start"]'),current=pair.querySelector('[data-queue="current"]');
   assert.equal(current.classList.contains('is-different'),current.textContent!==start.textContent);
   assert.equal(start.classList.contains('is-different'),false);
  }
 }
 p.click('#war-compare-ninety');
 assert.equal(p.d.querySelectorAll('.is-different').length,0);
 assert.match(p.d.querySelector('#war-queue-comparison').textContent,/full deal repeats/);
 p.click('#deal-war');assert.equal(p.d.querySelector('#war-turn').value,'1');
 p.click('#war-compare-six');assert.equal(p.d.querySelector('#war-turn').value,'6');
 p.click('#reset-war');assert.deepEqual(read('current'),initial);
 p.dom.window.close();
});
