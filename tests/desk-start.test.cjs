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
  // The stage comes first so its shaders can compile while the furniture arrives.
  const stage = graph(entries.filter(address => address.includes('desk-stage')));
  assert.deepEqual(new Set(listed.slice(0, stage.size)), stage);
});

test('sky preparation follows the view through the window across phone and desktop proportions', async () => {
  const { compactDesk, openingShowsSky } = await import('../site/desk-stage.js');
  function showsSky(width, height, touch) {
    return openingShowsSky(width, height, compactDesk(width, height, touch));
  }
  assert.equal(showsSky(390, 844, true), true);
  assert.equal(showsSky(375, 667, true), false);
  assert.equal(showsSky(960, 680, false), false);
  assert.equal(showsSky(970, 800, false), true);
  assert.equal(showsSky(970, 800, true), false);
});

test('the reflections are preloaded the way the stage loads them', () => {
  const [, attributes] = studio.match(/const reflections=document\.createElement\('link'\);\s*([^\n]+)\n\s*reflections\.href='\/assets\/furniture\/workshop-light\.webp';/);
  // The renderer loads this picture with CORS; a preload in another mode would be fetched twice.
  assert.match(attributes, /reflections\.rel='preload';reflections\.as='image';reflections\.crossOrigin='anonymous';/);
  assert.ok(fs.readFileSync('site/desk-stage.js', 'utf8').includes("new T.TextureLoader().load('assets/furniture/workshop-light.webp'"));
});

test('the room shares one tick across visible clocks and cancels it when the camera turns away', async t => {
  const { roomClockTimer } = await import('../site/furniture.js');
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1570 });
  let ticks = 0;
  const show = roomClockTimer(() => ticks++);
  show(true);
  t.mock.timers.tick(429);
  show(false);
  t.mock.timers.tick(1000);
  assert.equal(ticks, 0, 'no late redraw during the next turn');
  show(true);
  show(true);
  t.mock.timers.tick(8);
  assert.equal(ticks, 1, 'ticks stay aligned to the next second');
  show(true);
  t.mock.timers.tick(1000);
  assert.equal(ticks, 2, 'a visible clock continues to advance');
});

test('the opening waits only for visible pictures, including shared sources, and skips failed requests', async t => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { deskPictures } = await import('../site/desk-model.js');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const requests = {}, events = [];
  const { load, waitForPictures } = deskPictures({
    load(name, success, progress, error) {
      requests[name] = { success, error };
      return new T.Texture();
    }
  }, () => events.push('paint'));
  const wood = new T.Texture(), floor = wood.clone();
  load('grain', () => events.push('wood'), wood);
  const missing = load('missing'), poster = load('poster');
  const opening = Promise.resolve(waitForPictures(new Set([null, floor, missing]))).then(() => events.push('open'));
  requests.missing.error();
  await new Promise(setImmediate);
  assert.deepEqual(events, [], 'the floor still needs the image being loaded for the desk');
  requests.grain.success();
  await opening;
  assert.deepEqual(events, ['wood', 'paint', 'open'], 'a failed picture and an unseen poster do not delay drawing');

  const turn = waitForPictures([poster]);
  t.mock.timers.tick(1200);
  await turn;
  requests.poster.success();
  assert.deepEqual(events, ['wood', 'paint', 'open', 'paint'], 'a picture that outlasts the timeout still repaints');
});

test('a hidden desk keeps work for only its latest layout and resumes it in order', async () => {
  const { restingWork } = await import('../site/desk-stage.js');
  const work = restingWork({ isContextLost: () => false }, () => true);
  const visited = [];
  const step = name => () => { visited.push(name); return false; };
  work.setVisible(false);
  work.replace([step('old layout')]);
  const done = new Promise(resolve => {
    work.replace([step('room'), step('objects'), resolve]);
  });
  work.add(step('new texture'), step('repaint'));
  assert.equal(work.busy(), false);
  assert.deepEqual(visited, []);
  work.setVisible(true);
  await done;
  assert.deepEqual(visited, ['new texture', 'repaint', 'room', 'objects']);
});

test('a second drag keeps details paused through a layout change until the desk is visible and quiet', async t => {
  const { restingWork } = await import('../site/desk-stage.js');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let quiet = true;
  const work = restingWork({ isContextLost: () => false }, () => quiet);
  assert.equal(work.afterTurn(), undefined);
  const visited = [];
  quiet = false;
  const first = work.afterTurn().then(() => visited.push('import'));
  work.replace([() => { visited.push('old layout'); }]);
  work.setVisible(false);
  work.replace([]);
  quiet = true;
  t.mock.timers.runAll();
  await new Promise(setImmediate);
  assert.deepEqual(visited, []);
  quiet = false;
  work.setVisible(true);
  const second = work.afterTurn().then(() => visited.push('mount'));
  t.mock.timers.runAll();
  await new Promise(setImmediate);
  assert.deepEqual(visited, []);
  quiet = true;
  t.mock.timers.runAll();
  await Promise.all([first,second]);
  assert.deepEqual(visited, ['import', 'mount']);
  t.mock.timers.runAll();
  await new Promise(setImmediate);
  assert.equal(work.busy(), false);
});

test('the desk can build a shelf during startup without sending the next job to a busy driver', async t => {
  const { restingWork } = await import('../site/desk-stage.js');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const visited = [];
  const shelf = () => { visited.push('shelf'); return false; };
  let ready = false;
  const work = restingWork({ isContextLost: () => false }, next => ready || next === shelf);
  work.replace([shelf, () => { visited.push('texture'); return false; }]);
  assert.deepEqual(visited, ['shelf']);
  ready = true;
  t.mock.timers.runAll();
  await new Promise(setImmediate);
  assert.deepEqual(visited, ['shelf', 'texture']);
  t.mock.timers.runAll();
});

test('software shading shares a program without tinting labels or changing the two faces of a poster', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { shadeLambert } = await import('../site/desk-surfaces.js');
  const picture = new T.Texture();
  const paint = shadeLambert(new T.MeshLambertMaterial({ vertexColors: true }));
  const label = shadeLambert(new T.MeshLambertMaterial({ map: picture }));
  assert.equal(paint.customProgramCacheKey(), label.customProgramCacheKey());
  assert.deepEqual([...paint.map.image.data], [255,255,255,255]);
  assert.equal(label.map, picture);
  for (const [material, tinted] of [[paint,true],[label,false]]) {
    const shader = { ...T.ShaderLib.lambert, uniforms: {} };
    material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.deskVertexColors.value, tinted);
    assert.ok(!shader.vertexShader.includes('deskFinish'));
  }

  // Inspection finds the ink by its map, then copies that material for the full-resolution print.
  const front = shadeLambert(new T.MeshLambertMaterial({ map: picture }), true);
  const back = shadeLambert(new T.MeshLambertMaterial({ side: T.BackSide }), true);
  assert.equal(back.map, null);
  assert.equal(front.clone().vertexColors, false);

  const cutout = alphaTest => new T.MeshLambertMaterial({ map: picture, side: T.DoubleSide, alphaTest });
  const leaf = shadeLambert(cutout(.5)), print = shadeLambert(cutout(.28), true);
  assert.equal(leaf.customProgramCacheKey(), print.customProgramCacheKey());
  assert.equal(leaf.vertexColors, print.vertexColors);
  assert.equal(leaf.alphaTest, .5);
});

test('the reading shade shares the two-sided program while keeping its glow textured', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { shadeLambert, shareDeskSurfacePrograms } = await import('../site/desk-surfaces.js');
  const weave = new T.Texture(), light = new T.Texture();
  for (const software of [false, true]) {
    const Material = software ? T.MeshLambertMaterial : T.MeshStandardMaterial;
    const make = emissiveMap => {
      const mat = new Material({ side: T.DoubleSide, map: weave, emissiveMap });
      if (software) shadeLambert(mat);
      else shareDeskSurfacePrograms(new T.Mesh(undefined, mat), new Map());
      const shader = { ...T.ShaderLib[software ? 'lambert' : 'standard'], uniforms: {} };
      mat.onBeforeCompile(shader);
      return { mat, shader };
    };
    const plain = make(null), shade = make(weave), separate = make(light);
    assert.equal(shade.mat.map, weave);
    assert.equal(shade.mat.emissiveMap, null);
    assert.equal(shade.shader.fragmentShader, plain.shader.fragmentShader);
    assert.equal(shade.shader.uniforms.deskEmissiveWeave.value, true);
    assert.equal(plain.shader.uniforms.deskEmissiveWeave.value, false);
    assert.equal(separate.mat.emissiveMap, light);
  }
});

test('inspection prepares the lifted parts, including unmerged shelf copies, without the furniture behind them', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { inspectionMeshes } = await import('../site/desk-inspect.js');
  const frame = new T.Mesh(), door = new T.Mesh(), paper = new T.Mesh(), copy = new T.Mesh();
  frame.userData.roomPoster = true;
  const holder = new T.Group(), airplane = new T.Mesh(), volume = new T.Mesh();
  holder.add(airplane, new T.Mesh());
  const prop = new T.Group();
  prop.userData.roomProp = 'Desk clock';
  const targets = new Map([
    ['plane', { root: holder }], ['proof', { root: new T.Mesh() }],
    ['study-door', { root: door }], ['room-print', { root: frame }],
    ['prop-clock', { root: prop, preview: copy }],
  ]);
  const details = new Map([['airframe', airplane], ['proof-volume', volume], ['drawer-note', paper]]);
  assert.deepEqual(new Set(inspectionMeshes({ targets, details })), new Set([airplane, volume, paper, frame, copy]));
});

test('nothing of the 3D desk is fetched before the page knows it can draw it', () => {
  for (const address of ['/', '/#about', '/boring/']) {
    const { window } = new JSDOM(html, { url: 'https://itsdavis.com' + address, runScripts: 'dangerously',
      beforeParse(window) { window.matchMedia = () => ({ matches: false, addEventListener() {} }); } });
    const links = [...window.document.head.querySelectorAll('link[rel="modulepreload"], link[rel="preload"]')];
    // The desk document can start its title before checking the graphics context.
    assert.deepEqual(links.map(link => link.getAttribute('href')), ['/assets/fonts/bricolage-title.woff2'], address);
  }
});

test('a sheet opened by its address lets the desk follow once the page is quiet, if hardware can draw it', () => {
  for (const [name, { address = '/#about', view = 'desk', hardware = true, saveData = false }] of Object.entries({
    sheet: {}, desk: { address: '/' }, shelf: { view: 'shelf', address: '/boring/#about' },
    software: { hardware: false }, 'save-data': { saveData: true },
  })) {
    const { window } = new JSDOM(html, { url: 'https://itsdavis.com' + address, runScripts: 'outside-only' });
    const doc = window.document, timers = [];
    doc.documentElement.dataset.view = view;
    window.matchMedia = () => ({ matches: false, addEventListener() {} });
    window.scrollTo = window.HTMLElement.prototype.scrollIntoView = () => {};
    window.IntersectionObserver = class { observe() {} };
    window.requestModule = () => new Promise(() => {});
    window.requestIdleCallback = work => work();
    window.setTimeout = (work, wait) => { timers.push({ work, wait }); return timers.length; };
    if (saveData) window.navigator.connection = { saveData: true };
    window.HTMLCanvasElement.prototype.getContext = (type, options) =>
      type === 'webgl2' && (hardware || !options.failIfMajorPerformanceCaveat) ? { getExtension: () => null } : null;
    const fetched = () => doc.querySelectorAll('link[rel="modulepreload"]').length;
    window.eval(studio.replaceAll('import(', 'window.requestModule('));
    window.dispatchEvent(new window.Event('load'));
    assert.equal(fetched(), 0, name + ' waits for a quiet page');
    for (const timer of timers.filter(timer => timer.wait === 1500)) timer.work();
    assert.equal(fetched() > 0, name === 'sheet', name);
    window.close();
  }
});

test('desk modules can travel during renderer setup, with images and mounting gated on the final context', () => {
  for (const mode of ['unavailable', 'save-data', 'software', 'lost', 'hardware']) {
    const { window } = new JSDOM(html, { url: 'https://itsdavis.com/', runScripts: 'outside-only' });
    const doc = window.document, contexts = [], imports = [];
    doc.documentElement.dataset.view = 'desk';
    window.matchMedia = () => ({ matches: false, addEventListener() {} });
    window.scrollTo = () => {};
    if (mode === 'save-data') window.navigator.connection = { saveData: true };
    const preloaded = () => Boolean(doc.querySelector('link[rel="modulepreload"]'));
    window.HTMLCanvasElement.prototype.getContext = (type, options) => {
      if (type !== 'webgl2') return null;
      contexts.push(preloaded());
      if (mode === 'unavailable') return null;
      if (mode === 'lost' && !options.antialias) throw Error('Replacement context unavailable');
      return {
        getExtension: () => null, getContextAttributes: () => options,
        getParameter: () => mode === 'hardware' ? 'GPU' : 'SwiftShader',
      };
    };
    window.requestModule = url => {
      if (/desk-stage|furniture/.test(url)) imports.push(url);
      return new Promise(() => {});
    };
    window.eval(studio.replaceAll('import(', 'window.requestModule('));
    const ready = mode === 'hardware' || mode === 'software';
    assert.deepEqual(contexts, {
      unavailable: [false, false], 'save-data': [], software: [false, true], lost: [false, true], hardware: [false],
    }[mode], mode);
    assert.equal(preloaded(), ready || mode === 'lost', mode);
    assert.equal(imports.length, ready ? 2 : 0, mode);
    assert.equal(Boolean(doc.querySelector('link[href$="workshop-light.webp"]')), mode === 'hardware', mode);
    if (mode === 'unavailable' || mode === 'lost') {
      assert.equal(doc.documentElement.dataset.view, 'shelf');
      assert.equal(doc.querySelector('.mode-switch').getAttribute('aria-label'), 'Retry 3D desk');
      assert.equal(doc.querySelector('.paper-drawer').hidden, false);
      assert.ok(doc.querySelector('.paper-drawer [data-object="pencil"]'));
      window.dispatchEvent(new window.Event('hashchange'));
      assert.equal(doc.documentElement.dataset.view, 'shelf', 'Back cannot restore a broken desk');
      window.HTMLElement.prototype.scrollIntoView = window.scrollTo = () => {};
      window.HTMLElement.prototype.animate = () => {};
      const tray = doc.querySelector('.paper-drawer');
      tray.open = true;
      const note = tray.querySelector('[data-object="journal"]');
      note.click();
      assert.equal(doc.querySelector('#journal').hidden, false);
      assert.equal(doc.querySelector('.notebook-tabs [aria-current]').hash, '#journal');
      const turn = doc.querySelector('#journal input');
      turn.focus();
      turn.dispatchEvent(new window.KeyboardEvent('keydown', {key:'Escape', bubbles:true}));
      assert.equal(doc.activeElement, note);
      assert.equal(window.location.href, 'https://itsdavis.com/');
      assert.equal(doc.documentElement.dataset.view, 'shelf');
    } else {
      assert.equal(doc.documentElement.dataset.view, 'desk');
    }
    window.close();
  }
});
