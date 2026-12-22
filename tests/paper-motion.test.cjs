const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync('site/index.html', 'utf8');
const source = name => fs.readFileSync('site/' + name, 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));

// jsdom has no Web Animations. Each motion here ends only when the test says so.
function recordMotion(window) {
  const motions = [];
  window.Element.prototype.animate = function (frames, timing) {
    const motion = { element: this, frames, timing, playState: 'running' };
    motion.finished = new Promise((resolve, reject) => {
      motion.finish = () => { motion.playState = 'finished'; resolve(motion); };
      motion.cancel = () => { if (motion.playState === 'running') reject(new Error('cancelled')); motion.playState = 'idle'; };
    });
    motion.finished.catch(() => {});
    motions.push(motion);
    return motion;
  };
  window.Element.prototype.getAnimations = function () {
    return motions.filter(motion => motion.element === this && motion.playState === 'running');
  };
  return motions;
}
function open(t, { url = 'https://itsdavis.com/', reduced = false, small = false, scripts }) {
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom, doc = window.document;
  t.after(() => window.close());
  window.matchMedia = query => ({ matches: (reduced && query.includes('reduce')) || (small && query.includes('max-width: 680px')), addEventListener() {} });
  window.scrollTo = window.HTMLElement.prototype.scrollIntoView = () => {};
  // Browsers reflect this one. JSDOM does not.
  Object.defineProperty(window.HTMLElement.prototype, 'inert', {
    get() { return this.hasAttribute('inert'); }, set(value) { this.toggleAttribute('inert', Boolean(value)); } });
  window.visualViewport = Object.assign(new window.EventTarget(), { scale: 1 });
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false;
    window.setTimeout(() => this.dispatchEvent(new window.Event('close')), 0);
  };
  window.HTMLMediaElement.prototype.pause = () => {};
  window.HTMLCanvasElement.prototype.getContext = type => type === 'webgl2'
    ? { getExtension: () => null, getContextAttributes: () => ({}), getParameter: () => 'GPU' } : null;
  window.requestModule = () => new Promise(() => {});
  const motions = recordMotion(window);
  return { window, doc, motions, run() {
    for (const name of scripts) window.eval(source(name).replaceAll('import(', 'window.requestModule('));
  } };
}
function desk(t, options) {
  const page = open(t, { scripts: ['studio.js'], ...options });
  page.doc.documentElement.dataset.view = 'desk';
  page.run();
  page.reader = page.doc.querySelector('.desk-reading');
  return page;
}
const wait = (window, ms = 20) => new Promise(resolve => window.setTimeout(resolve, ms));

test('a sheet goes back down while the desk is already in use', async t => {
  const { doc, motions, reader } = desk(t);
  const book = doc.querySelector('[data-object="book"]');
  book.click();
  assert.equal(reader.hidden, false);
  assert.equal(motions.at(-1).element, reader);
  doc.querySelector('.back-to-desk').click();
  const lowering = motions.at(-1);
  assert.equal(lowering.element, reader);
  assert.equal(lowering.frames.at(-1).opacity, 0);
  assert.equal(doc.activeElement, book, 'focus is back at once');
  assert.equal(doc.querySelector('.put-down-surface').hidden, true);
  assert.equal(reader.hidden, false, 'the picture lingers');
  assert.equal(reader.inert, true);
  assert.equal(reader.style.position, 'fixed');
  lowering.finish();
  await settle();
  assert.equal(reader.hidden, true);
  assert.equal(reader.inert, false);
  assert.equal(reader.style.position, '');
  assert.equal(doc.querySelector('#about').hidden, true);
});

test('opening another sheet replaces one that is still going down', async t => {
  const { doc, motions, reader } = desk(t);
  doc.querySelector('[data-object="book"]').click();
  doc.querySelector('.back-to-desk').click();
  const lowering = motions.at(-1);
  doc.querySelector('.desk-objects a[href="#elsewhere"]').click();
  await settle();
  assert.notEqual(lowering.playState, 'running');
  assert.equal(reader.hidden, false);
  assert.equal(reader.inert, false);
  assert.equal(reader.style.position, '');
  assert.equal(doc.querySelector('#elsewhere').hidden, false);
  assert.equal(doc.querySelector('#about').hidden, true);
});

test('the browser Back button lowers the sheet once, though it reports the address twice', async t => {
  const { window, doc, motions, reader } = desk(t);
  doc.querySelector('[data-object="book"]').click();
  window.history.back();
  await wait(window);
  assert.equal(window.location.hash, '');
  window.dispatchEvent(new window.Event('hashchange'));
  const lowering = motions.at(-1);
  assert.equal(lowering.element, reader);
  assert.equal(lowering.playState, 'running');
  assert.equal(reader.hidden, false);
  lowering.finish();
  await settle();
  assert.equal(reader.hidden, true);
});

test('notebook pages and rooms move the way the reader is going', t => {
  const { doc, motions } = desk(t);
  doc.querySelector('[data-object="book"]').click();
  const sideways = () => Number(/translateX\((-?[\d.]+)px\)/.exec(motions.at(-1).frames[0].transform)[1]);
  doc.querySelector('#leaf-next').click();
  assert.ok(sideways() > 0, 'next comes from the right');
  doc.querySelector('#leaf-prev').click();
  assert.ok(sideways() < 0, 'previous comes from the left');
  doc.querySelector('#leaf-prev').click();
  assert.ok(sideways() < 0, 'the first page still turns back to the last');
  doc.querySelector('.desk-rail a[href="#elsewhere"]').click();
  assert.ok(sideways() > 0);
  doc.querySelector('.desk-rail a[href="#desk"]').click();
  assert.ok(sideways() < 0);
});

test('reduced motion opens and closes sheets at once', t => {
  const { doc, motions, reader } = desk(t, { reduced: true });
  doc.querySelector('[data-object="book"]').click();
  doc.querySelector('.back-to-desk').click();
  assert.equal(reader.hidden, true);
  assert.equal(motions.length, 0);
});

test('a closed dialog keeps its picture for one motion, and reopening clears it', async t => {
  for (const reduced of [false, true]) {
    const { doc, motions, run } = open(t, { reduced, scripts: ['paper-dismiss.js'] });
    run();
    const dialog = doc.querySelector('.pickup');
    dialog.open = true;
    await settle();
    dialog.open = false;
    await settle();
    assert.equal(dialog.classList.contains('laid-down'), !reduced);
    if (reduced) { assert.equal(motions.length, 0); continue; }
    dialog.open = true;
    await settle();
    assert.equal(dialog.classList.contains('laid-down'), false, 'reopened');
    dialog.open = false;
    await settle();
    motions.at(-1).finish();
    await settle();
    assert.equal(dialog.classList.contains('laid-down'), false, 'finished');
  }
});

// Each touch step takes 80 ms unless a test asks for a slower hand.
function hand(window, surface) {
  let clock = 0;
  Object.defineProperty(surface, 'clientWidth', { value: 390, configurable: true });
  const point = (type, x, y, target, pointerType) => {
    const event = new window.MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
    Object.defineProperties(event, { pointerId: { value: 7 }, isPrimary: { value: true },
      pointerType: { value: pointerType }, timeStamp: { value: clock += 80 } });
    target.dispatchEvent(event);
  };
  return (dx, dy = 0, target = surface, pointerType = 'touch', held = 0, midway = () => {}) => {
    point('pointerdown', 200, 200, target, pointerType);
    clock += held;
    point('pointermove', 200 + dx / 2, 200 + dy / 2, target, pointerType);
    point('pointermove', 200 + dx, 200 + dy, target, pointerType);
    midway();
    point('pointerup', 200 + dx, 200 + dy, target, pointerType);
  };
}

test('the arrow keys turn the notebook, and leave a photograph and other sheets alone', t => {
  const { window, doc } = desk(t);
  const press = (key, target = doc.body, options = {}) =>
    !target.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options }));
  assert.equal(press('ArrowRight'), false, 'a closed notebook');
  doc.querySelector('[data-object="book"]').click();
  const shown = () => doc.querySelector('.notebook-spread [data-leaf]:not([hidden])').dataset.leaf;
  const first = shown();
  assert.equal(press('ArrowRight'), true);
  const second = shown();
  assert.notEqual(second, first);
  assert.equal(press('ArrowLeft'), true);
  assert.equal(shown(), first);
  assert.equal(press('ArrowRight', doc.body, { altKey: true }), false, 'the browser keeps its own Back and Forward keys');
  const photograph = doc.querySelector('.notebook-spread').appendChild(doc.createElement('div'));
  photograph.addEventListener('keydown', event => event.preventDefault());
  press('ArrowRight', photograph);
  assert.equal(shown(), first, 'a control that used the key');
});

test('a sideways swipe turns a notebook page, unless its corner is already in the hand', t => {
  const { window, doc } = desk(t, { scripts: ['studio.js', 'paper-swipe.js'] });
  doc.querySelector('[data-object="book"]').click();
  const spread = doc.querySelector('.notebook-spread'), swipe = hand(window, spread);
  const shown = () => spread.querySelector('[data-leaf]:not([hidden])').dataset.leaf;
  const first = shown();
  swipe(-140);
  const second = shown();
  assert.notEqual(second, first);
  swipe(140);
  assert.equal(shown(), first);
  const leaf = spread.querySelector('[data-leaf]:not([hidden])');
  leaf.dataset.pageCurl = '';
  swipe(-140);
  assert.equal(shown(), first);
  assert.equal(spread.style.transform, '');
});

async function reader(t, options) {
  const page = open(t, { url: 'https://itsdavis.com/boring/', ...options, scripts: ['paper-dismiss.js', 'paper-swipe.js', 'shelf.js'] });
  page.window.history.replaceState(null, '', '/boring/#conway');
  page.run();
  page.slot = page.doc.querySelector('#detail-slot');
  page.shown = () => page.slot.querySelector('article')?.id;
  await settle();
  return page;
}

test('a closing reader keeps its words until it is down, even when another project opens first', async t => {
  const { window, doc, motions, slot, shown } = await reader(t);
  const catalogue = doc.querySelector('.project-details'), dialog = doc.querySelector('.open-project');
  assert.equal(shown(), 'conway');
  dialog.close();
  await wait(window);
  assert.equal(shown(), 'conway');
  motions.filter(motion => motion.element === dialog).at(-1).finish();
  await settle();
  assert.equal(shown(), undefined);
  assert.ok(catalogue.querySelector('#conway'));

  window.location.hash = '#cpu';
  await wait(window);
  dialog.close();
  await wait(window);
  window.location.hash = '#conway';
  await wait(window);
  assert.equal(shown(), 'conway');
  assert.equal(slot.querySelectorAll('article').length, 1);
  assert.ok(catalogue.querySelector('#cpu'), 'the first project went back to the catalogue');
});

test('a page turn claims the finger, and a scroll does not', async t => {
  const { window, slot } = await reader(t);
  const point = (type, x, y) => {
    const event = new window.MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
    Object.defineProperties(event, { pointerId: { value: 7 }, isPrimary: { value: true }, pointerType: { value: 'touch' } });
    slot.dispatchEvent(event);
  };
  const claimed = () => !slot.dispatchEvent(new window.Event('touchmove', { bubbles: true, cancelable: true }));
  point('pointerdown', 200, 200);
  assert.equal(claimed(), false, 'before it is clear which way the finger goes');
  point('pointermove', 202, 240);
  assert.equal(claimed(), false, 'a scroll');
  point('pointerup', 202, 240);
  point('pointerdown', 200, 200);
  point('pointermove', 170, 202);
  assert.equal(claimed(), true, 'a page turn');
  point('pointerup', 170, 202);
  assert.equal(claimed(), false, 'after letting go');
});

test('pulling the reader down by its top bar puts it back; a short pull or a scrolled page does not', async t => {
  const { window, doc } = await reader(t);
  const dialog = doc.querySelector('.open-project');
  hand(window, doc.querySelector('.modal-top'))(0, 160);
  await wait(window);
  assert.equal(dialog.open, true, 'a wide screen keeps its reader');

  const small = await reader(t, { small: true });
  const sheet = small.doc.querySelector('.open-project'), top = small.doc.querySelector('.modal-top');
  const pull = hand(small.window, top);
  pull(0, 30);
  assert.equal(sheet.open, true);
  assert.equal(sheet.style.transform, '', 'a short pull settles back');
  pull(60, 20);
  assert.equal(sheet.open, true, 'a sideways move');
  sheet.scrollTop = 40;
  pull(0, 160);
  await wait(small.window);
  assert.equal(sheet.open, true, 'a scrolled page');
  sheet.scrollTop = 0;
  pull(0, 160);
  await wait(small.window);
  assert.equal(sheet.open, false);
  assert.equal(sheet.style.transform, '');
  assert.equal(small.motions.filter(motion => motion.element === sheet).at(-1).frames[0].transform, 'translateY(160px)');
});

test('a dialog on its way down has let go of the keyboard', async t => {
  const { window, doc, shown } = await reader(t);
  const dialog = doc.querySelector('.open-project'), next = doc.querySelector('#next-detail');
  next.focus();
  assert.equal(doc.activeElement, next);
  dialog.close();
  await settle();
  assert.equal(dialog.classList.contains('laid-down'), true);
  assert.equal(dialog.contains(doc.activeElement), false);
  await wait(window);
  assert.equal(shown(), 'conway');
});

test('a finger still on paper that has been put away does nothing', async t => {
  const book = desk(t, { scripts: ['studio.js', 'paper-swipe.js'] });
  book.doc.querySelector('[data-object="book"]').click();
  const spread = book.doc.querySelector('.notebook-spread');
  hand(book.window, spread)(-140, 0, spread, 'touch', 0, () => book.doc.querySelector('.back-to-desk').click());
  assert.equal(book.doc.querySelector('.stationery').dataset.open, undefined, 'the notebook stays closed');
  assert.equal(spread.style.transform, '');

  for (const part of ['#detail-slot', '.modal-top']) {
    const { window, doc } = await reader(t, { small: true });
    const dialog = doc.querySelector('.open-project'), surface = doc.querySelector(part), address = window.location.href;
    let pressed = 0;
    for (const id of ['#next-detail', '#close-dialog']) doc.querySelector(id).addEventListener('click', () => pressed++);
    const move = part === '.modal-top' ? [0, 160] : [-140, 0];
    hand(window, surface)(...move, surface, 'touch', 0, () => dialog.close());
    await wait(window);
    assert.equal(pressed, 0, part);
    assert.equal(dialog.open, false, part);
    assert.equal(window.location.href, address, part);
    assert.equal(surface.style.transform, '', part);
  }
});

test('an experiment claims a sideways drag and leaves scrolling alone', async t => {
  const { window, doc } = await reader(t);
  const cards = doc.querySelector('.desk-playing-cards');
  const touch = (type, x, y) => cards.dispatchEvent(Object.assign(
    new window.Event(type, { bubbles: true, cancelable: true }), { touches: [{ clientX: x, clientY: y }] }));
  touch('touchstart', 200, 200);
  assert.equal(touch('touchmove', 204, 230), true, 'a scroll');
  touch('touchstart', 200, 200);
  assert.equal(touch('touchmove', 170, 204), false, 'a drag');
});

test('a sideways swipe turns the project page; scrolling, short drags and controls do not', async t => {
  const { window, slot, shown } = await reader(t);
  const move = hand(window, slot), swipe = (...step) => { move(...step); return shown(); };
  assert.equal(swipe(-6, 120), 'conway', 'vertical scroll');
  assert.equal(swipe(-24, 0), 'conway', 'short drag');
  assert.equal(slot.style.transform, '');
  assert.equal(swipe(-140, 0, slot, 'mouse'), 'conway', 'mouse text selection');
  assert.equal(swipe(-140, 0, slot.querySelector('.toy, button, input')), 'conway', 'a control keeps its drag');
  assert.equal(swipe(-140, 0, slot, 'touch', 600), 'conway', 'selecting words after a long press');
  const view = window.visualViewport;
  view.scale = 2;
  view.dispatchEvent(new window.Event('resize'));
  assert.equal(slot.style.touchAction, 'auto', 'a zoomed page pans sideways');
  assert.equal(swipe(-140), 'conway', 'panning a zoomed page');
  view.scale = 1;
  view.dispatchEvent(new window.Event('resize'));
  assert.equal(slot.style.touchAction, '');
  const next = swipe(-140, 6);
  assert.notEqual(next, 'conway');
  assert.equal(slot.style.transform, '');
  assert.equal(swipe(140, 6), 'conway', 'and back again');
});
