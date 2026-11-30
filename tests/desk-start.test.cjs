const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync('site/index.html', 'utf8');
const studio = fs.readFileSync('site/studio.js', 'utf8');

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

test('the page preloads each desk module once, at the version every importer uses', () => {
  const listed = [...studio.match(/for\(const href of \[([^\]]+)\]\)\{\s+const preload=/)[1].matchAll(/'([^']+)'/g)].map(match => match[1]);
  const entries = [...studio.matchAll(/import\("\.(\/desk-stage\.js\?v=\d+|\/furniture\.js\?v=\d+)"\)/g)].map(match => match[1]);
  assert.equal(entries.length, 2, 'the page starts the stage and the furniture');
  const needed = graph(entries);
  assert.deepEqual([...listed].sort(), [...needed].sort());
  assert.equal(new Set(listed).size, listed.length);
  // Two versions of one file would be two modules, each with its own state.
  const files = listed.map(address => address.split('?')[0]);
  assert.equal(new Set(files).size, files.length);
  // The stage comes first: shaders start compiling as soon as its three imports arrive.
  const stage = graph(entries.filter(address => address.includes('desk-stage')));
  assert.deepEqual(new Set(listed.slice(0, stage.size)), stage);
});

test('the reflections are preloaded the way the stage loads them', () => {
  const [, attributes] = studio.match(/const reflections=document\.createElement\('link'\);\s*([^\n]+)\n\s*reflections\.href='\/assets\/furniture\/workshop-light\.webp';/);
  // The renderer loads this picture with CORS; a preload in another mode would be fetched twice.
  assert.match(attributes, /reflections\.rel='preload';reflections\.as='image';reflections\.crossOrigin='anonymous';/);
  assert.ok(fs.readFileSync('site/desk-stage.js', 'utf8').includes("new T.TextureLoader().load('assets/furniture/workshop-light.webp'"));
});

test('nothing of the 3D desk is fetched before the page knows it can draw it', () => {
  for (const address of ['/', '/#about', '/boring/']) {
    const { window } = new JSDOM(html, { url: 'https://itsdavis.com' + address, runScripts: 'dangerously',
      beforeParse(window) { window.matchMedia = () => ({ matches: false, addEventListener() {} }); } });
    const links = [...window.document.head.querySelectorAll('link[rel="modulepreload"], link[rel="preload"]')];
    // The headline face sets the opening title and the shelf greeting, so it is the one early request.
    assert.deepEqual(links.map(link => link.getAttribute('href')), ['/assets/fonts/bricolage.woff2'], address);
  }
  // The renderer, its modules and its pictures are requested only after a WebGL 2 context exists.
  const graphics = studio.indexOf("if(!context){showGraphicsFallback();return;}");
  assert.ok(graphics > 0 && graphics < studio.indexOf("preload.rel='modulepreload'"));
  assert.ok(graphics < studio.indexOf('import("./desk-stage.js') && graphics < studio.indexOf('import("./furniture.js'));
});
