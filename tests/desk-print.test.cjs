const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

const homepage = fs.readFileSync('site/index.html', 'utf8');
const studioJs = fs.readFileSync('site/studio.js', 'utf8');
const studioCss = fs.readFileSync('site/studio.css', 'utf8');

function mountStudio(url = 'https://itsdavis.com/', seed) {
  const dom = new JSDOM(homepage, {
    url,
    runScripts: 'outside-only',
    beforeParse(window) {
      window.matchMedia = () => ({ matches: false, addEventListener() {} });
      window.scrollTo = () => {};
      window.HTMLElement.prototype.scrollIntoView = () => {};
    },
  });
  const { window } = dom;
  const doc = window.document;
  const shelfView = /^\/boring(?:\/|$)/.test(window.location.pathname);
  doc.documentElement.dataset.view = shelfView ? 'shelf' : 'desk';
  // Prevent showFurniture() from trying to import modules in JSDOM.
  doc.querySelector('.furniture-canvas')?.remove();
  seed?.(window, doc);
  window.eval(studioJs);
  return { dom, window, doc };
}

test('the postcard shows a stamp-sized preview and decodes originals for export', async t => {
  for (const [stop, selector] of [
    ['about-robotics', '#about-robotics .leaf-art img'],
    ['conway', '.print[data-project="conway"] img'],
    ['desk', '.postcard-front'],
  ]) {
    const { window, doc } = mountStudio(undefined, win => {
      win.sessionStorage.setItem('cinna-postcard', JSON.stringify([stop]));
      win.fetch = async () => ({ ok: false });
    });
    t.after(() => window.close());
    const decodes = [];
    doc.fonts = { ready: Promise.resolve() };
    window.HTMLImageElement.prototype.decode = function () {
      decodes.push([this.src, this.srcset]);
      return Promise.reject(new Error('offline'));
    };
    doc.querySelector('.drawer-post').showModal = () => {};
    doc.querySelector('[data-object="drawer"]').click();
    doc.querySelector('[data-object="keepsake"]').click();
    const stamp = doc.querySelector('.cat-stamp'), artwork = doc.querySelector(selector);
    assert.ok(stamp.srcset && stamp.sizes, stop);
    assert.equal(stamp.srcset, artwork.srcset);
    assert.equal(stamp.src, artwork.src);
    assert.equal(decodes.length, 0);
    doc.querySelector('#save-post').click();
    assert.deepEqual(decodes, [[doc.querySelector('.postcard-front').src, ''], [artwork.src, '']]);
    await new Promise(resolve => setImmediate(resolve));
    assert.match(doc.querySelector('#post-status').textContent, /try again/i);
    assert.equal(doc.querySelector('#save-post').disabled, false);
  }
});

test('printing the resting desk populates the archival inventory ledger and clears it afterward', () => {
  const { window, doc } = mountStudio('https://itsdavis.com/', (win, d) => {
    win.localStorage.setItem('shelf-paperclips', JSON.stringify(['flyover', 'conway']));
    win.sessionStorage.setItem('cinna-postcard', JSON.stringify(['desk', 'flyover']));
    d.querySelector('[data-object="lamp"]').setAttribute('aria-pressed', 'true');
    d.querySelector('[data-object="poster-switch"]').setAttribute('aria-pressed', 'true');
    const svg = d.querySelector('.sketch-paper');
    const ns = 'http://www.w3.org/2000/svg';
    const path = d.createElementNS(ns, 'path');
    path.setAttribute('d', 'M10,10L50,40');
    const dust = d.createElementNS(ns, 'circle');
    dust.classList.add('eraser-dust');
    svg.append(path, dust);
  });

  const ledger = doc.querySelector('.desk-print-ledger');
  assert.equal(ledger.hidden, true);
  assert.equal(ledger.childElementCount, 0);

  window.dispatchEvent(new window.Event('beforeprint'));
  assert.equal(ledger.hidden, false);
  assert.equal(ledger.querySelectorAll('.desk-print-prints li').length, 6);
  assert.equal(ledger.querySelectorAll('.desk-print-clip').length, 2);
  assert.match(ledger.textContent, /Lampon/);
  assert.match(ledger.textContent, /Wall postersfrivolous/);
  assert.match(ledger.textContent, /DOPPLERGEIST, Conway’s 99-graph/);
  assert.match(ledger.textContent, /The workbench → DOPPLERGEIST/);
  assert.equal(ledger.querySelectorAll('svg path').length, 1);
  assert.equal(ledger.querySelectorAll('.eraser-dust').length, 0);

  window.dispatchEvent(new window.Event('afterprint'));
  assert.equal(ledger.hidden, true);
  assert.equal(ledger.childElementCount, 0);
  window.close();
});

test('desk print ledger stays empty when a room, modal, research slip, or Boring mode is printing', () => {
  for (const [label, url, prepare] of [
    ['open room', 'https://itsdavis.com/#desk', () => {}],
    ['open project modal', 'https://itsdavis.com/', (_, d) => {
      d.body.classList.add('modal-open');
      d.querySelector('.open-project').setAttribute('open', '');
    }],
    ['research slip', 'https://itsdavis.com/', (_, d) => {
      d.body.dataset.printResearch = '';
    }],
    ['boring mode', 'https://itsdavis.com/boring/', () => {}],
  ]) {
    const { window, doc } = mountStudio(url, prepare);
    const ledger = doc.querySelector('.desk-print-ledger');
    window.dispatchEvent(new window.Event('beforeprint'));
    assert.equal(ledger.hidden, true, `${label}: ledger remains hidden`);
    assert.equal(ledger.childElementCount, 0, `${label}: ledger remains empty`);
    window.close();
  }
  // Keep desk print rules strictly scoped away from open modals, rooms, and research slips.
  assert.match(studioCss, /html\[data-view="desk"\] body:not\(\.modal-open\):not\(\[data-print-research\]\):not\(:has\(dialog\[open\]\)\) \.stationery:not\(\[data-open\]\)/);
});
