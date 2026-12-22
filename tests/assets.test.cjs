const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { JSDOM } = require('jsdom');
const { buildAssets } = require('../scripts/build_assets.cjs');

test('every desk detail gets the Three.js tools it uses', async () => {
  const T = await import('../site/desk-detail-tools.js');
  for (const file of fs.readdirSync('site').filter(name => /^charm-.*\.js$/.test(name))) {
    const source = fs.readFileSync(path.join('site', file), 'utf8');
    for (const [, name] of source.matchAll(/\bT\.(\w+)/g)) {
      assert.ok(name in T, file + ' needs T.' + name);
    }
  }
});

test('the Pages build preserves content and preloads exactly the opening graph after WebGL succeeds', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'desk-build-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  await buildAssets(dir);
  const read = name => fs.readFileSync(path.join(dir, name), 'utf8');
  const html = read('index.html');
  for (const page of ['index.html', 'projects/index.html', 'projects/all/index.html', 'about/index.html', 'pgp/index.html', 'research-notes/index.html']) {
    const original = fs.readFileSync(path.join('site', page), 'utf8');
    const packed = read(page);
    assert.equal(packed.split('</head>')[1], original.split('</head>')[1], page);
    if (page !== 'index.html') assert.match(packed, /href="\/reading\.css\?v=/);
    const rules = [...new JSDOM(packed).window.document.querySelectorAll('head script[type="speculationrules"]')];
    assert.equal(rules.length, 1, page);
    assert.deepEqual(Object.keys(JSON.parse(rules[0].textContent)), ['prefetch'], 'pages are never run before a visit');
  }
  const reading = read('reading.css');
  assert.ok(!reading.includes('bricolage-title.woff2'));
  for (const sheet of [reading, read('portfolio.css')])
    assert.match(sheet, /@media\s*\(prefers-reduced-motion:\s*no-preference\)\s*\{\s*@view-transition/);
  const heading = 'assets/fonts/bricolage-common.woff2?v=2';
  assert.ok(reading.includes('url(' + heading + ')'));
  assert.ok(read('projects/index.html').includes('href="/' + heading + '"'));
  for (const selector of ['.project-page .hero', '.mast nav', '.skip:focus', 'details[data-citation-note]', 'prefers-reduced-motion'])
    assert.ok(reading.includes(selector), selector);
  for (const selector of ['.display-case', '.catalogue-list', '.war-cycle']) {
    assert.ok(!reading.includes(selector), selector);
    assert.ok(read('portfolio.css').includes(selector), selector);
  }
  const schedule = new JSDOM(read('imsa-map/index.html'));
  const app = schedule.window.document;
  assert.ok(app.querySelector('link[rel="stylesheet"][href^="/reading.css?"]'));
  const binary = app.querySelector('link[as="fetch"][crossorigin]').getAttribute('href');
  const boot = app.querySelector('script[type="module"]').textContent;
  assert.ok(boot.includes(binary) && boot.includes('WebAssembly.instantiateStreaming'));
  assert.ok(!boot.includes('schedule.js'), 'no second trip for the bindings');
  schedule.window.close();
  const dom = new JSDOM(html, { url: 'https://itsdavis.com/', runScripts: 'outside-only' });
  const { window } = dom;
  t.after(() => window.close());
  const doc = window.document;
  assert.equal(doc.querySelectorAll('link[rel="stylesheet"]').length, 1);
  assert.equal(doc.querySelector('style[data-desk-filter]').textContent, fs.readFileSync('site/pixelation.css', 'utf8'));
  for (const script of doc.querySelectorAll('script[src]')) {
    assert.ok(script.defer);
    assert.ok(read(new URL(script.src).pathname));
  }
  for (const file of ['studio', 'shelf']) assert.ok(doc.querySelector('script[src*="/' + file + '.js"][onerror]'));
  assert.ok(read('portfolio.css').includes('assets/fonts/bricolage-title.woff2'));
  const slider = doc.querySelector('script[data-swiper-src]').dataset.swiperSrc;
  window.eval(read(slider));
  const carousel = new window.Swiper('.swiper', { init: false });
  for (const option of ['coverflowEffect', 'freeMode', 'mousewheel', 'a11y'])
    assert.ok(carousel.params[option], option);

  doc.documentElement.dataset.view = 'desk';
  window.matchMedia = () => ({ matches: false, addEventListener() {} });
  let enter;
  window.IntersectionObserver = class {
    constructor(callback) { enter = () => callback([{ isIntersecting: true }]); }
    observe() {}
  };
  const canvas = doc.querySelector('.furniture-canvas');
  canvas.getContext = () => ({ getExtension: () => null, getParameter: () => 'GPU' });
  window.HTMLDialogElement.prototype.showModal = function () {};
  window.eval(read('packed/studio.js'));
  assert.deepEqual([...doc.querySelectorAll('[data-keepsake][hidden]')].map(button => button.dataset.object),
    ['plant'], 'the paper controls are available before any later script or 3D download');
  const preloads = () => [...doc.querySelectorAll('link[rel="modulepreload"]')].map(link => new URL(link.href).pathname);
  assert.deepEqual(preloads(), []);
  enter();
  const listed = preloads();
  const graph = new Set();
  function visit(file) {
    if (graph.has(file)) return;
    graph.add(file);
    for (const [, child] of read(file).matchAll(/\b(?:from|import)\s*["']([^"']+)["']/g)) {
      visit(path.posix.join(path.dirname(file), child));
    }
  }
  for (const name of ['desk-stage.js', 'furniture.js']) {
    const entry = listed.find(file => file.endsWith('/' + name));
    assert.ok(entry, name);
    visit(entry);
  }
  assert.deepEqual(listed.sort(), [...graph].sort());
  assert.ok(listed.length <= 7, 'share the desk helpers without one opening request per detail');
  assert.equal(listed.some(file => file.includes('charm')), false);
  const details = fs.globSync('packed/*/*charm*.js', { cwd: dir });
  assert.deepEqual(details.map(file => path.basename(file)).sort(), ['charm-winter-window.js', 'desk-charms.js']);
  const later = read(details.find(file => file.endsWith('/desk-charms.js')));
  assert.match(later, /import\("[^"]+\/charm-winter-window\.js"\)/, 'winter stays optional');
});

test('responsive prints, notebook photo and postcard declare their actual sizes and keep the originals', () => {
  for (const page of ['', 'projects/', 'projects/hack-cpu/', 'projects/integer-factoring/', 'projects/conway-99/']) {
    const dom = new JSDOM(fs.readFileSync('site/' + page + 'index.html', 'utf8'));
    const images = dom.window.document.querySelectorAll(
      '.print img, .project-card img, .hero-figure img, .notebook-robotics .leaf-art img, .postcard-front');
    assert.equal(images.length, page === '' ? 8 : page === 'projects/' ? 6 : 1);
    for (const image of images) {
      assert.ok(image.sizes);
      const candidates = image.srcset.split(',').map(candidate => candidate.trim().split(' '));
      assert.equal(candidates.at(-1)[0], image.src);
      const widths = image.src.endsWith('/reefscape.webp') ? [288, 448, 560, 672, 768, 960, 1152, 1440]
        : image.src.endsWith('/night-mail.webp') ? [432, 720, 936, 1200] : [280, 320, 420, 448, 504, 560, 640, 736, 800, 840];
      assert.deepEqual(candidates.map(([, width]) => width), widths.map(width => width + 'w'));
      for (const [file, size] of candidates) {
        const data = fs.readFileSync(path.join('site', file));
        // The print set uses lossy WebP, with a single VP8 frame after the RIFF header.
        assert.equal(data.toString('ascii', 8, 16), 'WEBPVP8 ', file);
        const width = data.readUInt16LE(26) & 0x3fff;
        assert.equal(width + 'w', size, file);
        assert.equal(data.readUInt16LE(28) & 0x3fff, width * image.height / image.width, file);
      }
    }
    dom.window.close();
  }
});

test('only the separate shelf prioritizes its opening print and carousel', () => {
  for (const [name, shelf] of [['site/index.html', false], ['site/boring/index.html', true]]) {
    const dom = new JSDOM(fs.readFileSync(name, 'utf8'));
    const doc = dom.window.document;
    const slider = doc.querySelector('script[data-swiper-src]').dataset.swiperSrc;
    const face = doc.querySelector('link[rel="preload"][as="font"]').getAttribute('href');
    assert.equal(face, '/assets/fonts/bricolage-' + (shelf ? 'common.woff2?v=2' : 'title.woff2'));
    assert.ok(fs.existsSync(path.join('site', new URL(face, 'https://itsdavis.com/').pathname)));
    assert.ok(fs.existsSync(path.join('site', slider)), slider);
    assert.equal(!!doc.querySelector('link[rel="preload"][href="' + slider + '"]'), shelf);
    assert.equal(!!doc.querySelector('.print-flyover img[fetchpriority="high"]:not([loading])'), shelf);
    assert.equal(doc.querySelectorAll('.print img[loading="lazy"]').length, shelf ? 5 : 6);
    dom.window.close();
  }
});
