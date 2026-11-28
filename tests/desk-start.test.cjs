const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync('site/index.html', 'utf8');

// Follow static imports the way a browser does: a module is its whole address, version included.
function importsOf(address) {
  const source = fs.readFileSync(path.join('site', new URL(address, 'https://itsdavis.com').pathname), 'utf8');
  return [...source.matchAll(/(?:^|[\s;}])import\s*(?:[^'"()]*?from\s*)?['"](\.{0,2}\/[^'"]+)['"]/g)]
    .map(match => { const url = new URL(match[1], 'https://itsdavis.com' + address); return url.pathname + url.search; });
}
function graph(entries) {
  const seen = new Set();
  const visit = address => { if (!seen.has(address)) { seen.add(address); importsOf(address).forEach(visit); } };
  entries.forEach(visit);
  return seen;
}
function arrive(address, setup = () => {}) {
  const { window } = new JSDOM(html, { url: 'https://itsdavis.com' + address, runScripts: 'dangerously',
    beforeParse(window) { window.matchMedia = () => ({ matches: false, addEventListener() {} }); setup(window); } });
  const links = rel => [...window.document.head.querySelectorAll('link[rel="' + rel + '"]')];
  return { modules: links('modulepreload').map(link => link.getAttribute('href')), preloads: links('preload') };
}

test('the page lists each desk module once, at the version every importer uses', () => {
  const listed = JSON.parse(new JSDOM(html).window.document.getElementById('desk-modules').textContent);
  const studio = fs.readFileSync('site/studio.js', 'utf8');
  const entries = [...studio.matchAll(/import\("\.(\/desk-stage\.js\?v=\d+|\/furniture\.js\?v=\d+)"\)/g)].map(match => match[1]);
  assert.equal(entries.length, 2, 'the page starts the stage and the furniture');
  const needed = graph(entries);
  assert.deepEqual([...listed].sort(), [...needed].sort());
  assert.equal(new Set(listed).size, listed.length);
  // Two versions of one file would be two modules, each with its own state.
  const files = listed.map(address => address.split('?')[0]);
  assert.equal(new Set(files).size, files.length);
  // The stage is listed first: shaders start compiling as soon as its three imports arrive.
  const stage = graph(entries.filter(address => address.includes('desk-stage')));
  assert.deepEqual(new Set(listed.slice(0, stage.size)), stage);
});

test('arriving at the desk fetches its modules with the page', () => {
  const listed = JSON.parse(new JSDOM(html).window.document.getElementById('desk-modules').textContent);
  const desk = arrive('/');
  assert.deepEqual(desk.modules, listed);
  const [reflections] = desk.preloads;
  assert.equal(desk.preloads.length, 1);
  assert.equal(reflections.getAttribute('href'), '/assets/furniture/workshop-light.webp');
  assert.equal(reflections.as, 'image');
  // The renderer loads this picture with CORS; a preload in another mode would be fetched twice.
  assert.equal(reflections.getAttribute('crossorigin'), 'anonymous');
  assert.ok(fs.readFileSync('site/desk-stage.js', 'utf8').includes("load('assets/furniture/workshop-light.webp'"));

  const quick = arrive('/', window => window.localStorage.setItem('desk-performance-mode', 'on'));
  assert.deepEqual(quick.modules, listed);
  assert.deepEqual(quick.preloads, [], 'performance mode has no reflections to wait for');
});

test('visitors who will not see the desk at once do not download it', () => {
  for (const connection of [{ saveData: true, effectiveType: '4g' }, { saveData: false, effectiveType: '2g' }]) {
    const saver = arrive('/', window => Object.defineProperty(window.navigator, 'connection', { value: connection }));
    assert.deepEqual(saver.modules, []);
    assert.deepEqual(saver.preloads, []);
  }
  const reducedData = arrive('/', window => { window.matchMedia = query => ({ matches: query.includes('prefers-reduced-data') }); });
  assert.deepEqual(reducedData.modules, []);
  for (const address of ['/#about', '/#catalogue', '/boring/', '/#flyover']) {
    assert.deepEqual(arrive(address).modules, [], address);
  }
  const shelf = arrive('/boring/');
  assert.deepEqual(shelf.preloads.map(link => [link.getAttribute('href'), link.as, link.getAttribute('type'), link.getAttribute('crossorigin')]),
    [['/assets/fonts/bricolage.woff2', 'font', 'font/woff2', 'anonymous']]);
});
