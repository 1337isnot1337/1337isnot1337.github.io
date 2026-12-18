const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

test('privacy page keeps legal copy verbatim and inspects every real browser storage key', () => {
  const html = fs.readFileSync('site/privacy/index.html', 'utf8');
  const jsFiles = fs.readdirSync('site').filter(name => name.endsWith('.js'));
  const foundKeys = new Set();
  for (const name of jsFiles) {
    const src = fs.readFileSync(path.join('site', name), 'utf8');
    for (const m of src.matchAll(/(?:localStorage|sessionStorage)\.(?:getItem|setItem|removeItem)\(\s*['"]([^'"]+)['"]/g))
      foundKeys.add(m[1]);
    for (const m of src.matchAll(/const\s+key\s*=\s*['"](desk-fold:)['"]/g))
      foundKeys.add(m[1] + '*');
  }
  for (const key of foundKeys)
    assert.ok(html.includes(key), 'privacy receipt must document real key ' + key);

  // Legal copy stays verbatim for OAuth verification.
  assert.ok(html.includes('Basic, cookieless usage statistics may be collected to understand how the site is used.'));
  assert.ok(html.includes('Google API Services User Data Policy</a>, including the Limited Use requirements.'));
  assert.ok(html.includes('https://myaccount.google.com/permissions'));

  const dom = new JSDOM(html, {
    url: 'https://itsdavis.com/privacy/',
    runScripts: 'dangerously',
    beforeParse(window) {
      window.localStorage.setItem('desk-performance-mode', 'on');
      window.localStorage.setItem('desk-sound-mode', 'on');
      window.localStorage.setItem('shelf-paperclips', JSON.stringify(['flyover', 'conway']));
      window.localStorage.setItem('desk-fold:proof-card', '1');
      window.localStorage.setItem('desk-fold:research-question', '1');
      window.localStorage.setItem('unrelated-note', 'keep');
      window.sessionStorage.setItem('cinna-postcard', JSON.stringify(['desk', 'flyover']));
      window.sessionStorage.setItem('desk-return', 'plane');
      window.sessionStorage.setItem('desk-research-slip', 'https://itsdavis.com/solved-conjectures/docs/line-size-candidates/');
    }
  });
  const doc = dom.window.document;
  assert.equal(doc.getElementById('receipt-stamp').textContent, 'Right now');
  assert.match(doc.getElementById('receipt-cookies').textContent, /^0\b/);
  assert.match(doc.getElementById('receipt-perf').textContent, /^On\b/);
  assert.match(doc.getElementById('receipt-sound').textContent, /^On\b/);
  assert.match(doc.getElementById('receipt-clips').textContent, /2 clipped prints: DOPPLERGEIST, Conway’s 99-graph/);
  assert.match(doc.getElementById('receipt-folds').textContent, /2 flattened slips: War card note, Research question/);
  assert.match(doc.getElementById('receipt-postcard').textContent, /2 stops in this tab: The workbench, DOPPLERGEIST/);
  assert.match(doc.getElementById('receipt-return').textContent, /plane/);
  assert.match(doc.getElementById('receipt-slip').textContent, /\/solved-conjectures\/docs\/line-size-candidates\//);
  const sweep = doc.getElementById('privacy-sweep');
  assert.equal(sweep.hidden, false);

  sweep.click();
  assert.equal(dom.window.localStorage.getItem('desk-performance-mode'), null);
  assert.equal(dom.window.localStorage.getItem('desk-sound-mode'), null);
  assert.equal(dom.window.localStorage.getItem('shelf-paperclips'), null);
  assert.equal(dom.window.localStorage.getItem('desk-fold:proof-card'), null);
  assert.equal(dom.window.localStorage.getItem('desk-fold:research-question'), null);
  assert.equal(dom.window.localStorage.getItem('unrelated-note'), 'keep', 'sweep only removes this site’s keys');
  assert.equal(dom.window.sessionStorage.getItem('cinna-postcard'), null);
  assert.equal(dom.window.sessionStorage.getItem('desk-return'), null);
  assert.equal(dom.window.sessionStorage.getItem('desk-research-slip'), null);
  assert.equal(sweep.hidden, true);
  assert.match(doc.getElementById('receipt-summary').textContent, /All clear/);
  assert.match(doc.getElementById('privacy-status').textContent, /Cleared local desk notes/);
  dom.window.close();
});

test('loading rule uses five assembly captions and keeps a stable progressbar name', () => {
  const html = fs.readFileSync('site/index.html', 'utf8');
  const css = fs.readFileSync('site/studio.css', 'utf8');
  const js = fs.readFileSync('site/studio.js', 'utf8');
  const dom = new JSDOM(html, { url: 'https://itsdavis.com/' });
  const doc = dom.window.document;
  const label = doc.getElementById('desk-load-label');
  const progress = doc.querySelector('.desk-load-progress');
  assert.equal(label.textContent, 'Opening the desk…');
  assert.equal(progress.getAttribute('aria-label'), 'Opening the desk…');
  assert.equal(progress.getAttribute('aria-describedby'), 'desk-load-label');
  assert.ok(progress.closest('.desk-load-rule'), 'progress bar sits inside the drafting rule track');
  for (const step of ['Opening the desk…', 'Warming the room’s light…', 'Cutting the wood and paper…', 'Pinning the six prints…', 'Ready.'])
    assert.ok(js.includes(step), 'missing load step caption: ' + step);
  assert.match(css, /\.desk-load-rule::before/);
  assert.match(css, /\.desk-load-rule::after/);
  assert.ok(doc.querySelector('.shop .paper-drawer[hidden]'), 'keepsakes stay on the desk until a graphics failure');
  dom.window.close();
});

test('boring mode shelf has editioned prints, keyboard reverse-slip toggle and clipped index badges', () => {
  const boring = fs.readFileSync('site/boring/index.html', 'utf8');
  const shelfScript = fs.readFileSync('site/shelf.js', 'utf8');
  const deskExtras = fs.readFileSync('site/desk-extras.css', 'utf8');

  const dom = new JSDOM(boring, {
    url: 'https://itsdavis.com/boring/',
    runScripts: 'outside-only',
    beforeParse(window) {
      window.matchMedia = () => ({ matches: false, addEventListener() {} });
      window.localStorage.setItem('shelf-paperclips', JSON.stringify(['flyover']));
      window.Swiper = class {
        constructor(el, opts) {
          this.el = el; this.params = opts; this.initialized = true;
          this.slides = [...el.querySelectorAll('.swiper-slide')];
          this.activeIndex = opts.initialSlide || 0; this.realIndex = this.activeIndex;
          this.slidesGrid = this.slides.map((_, i) => i * 260);
          this.translate = -this.slidesGrid[this.activeIndex];
          this.touchEventsData = { velocities: [] };
          opts.on?.slideChange?.(this);
        }
        update() {}
        updateActiveIndex() {}
        updateSlidesClasses() {}
        setTranslate(t) { this.translate = t; }
        loopFix() {}
        slideToLoop(i) { this.activeIndex = i; this.realIndex = i; this.params.on?.slideChange?.(this); }
      };
    }
  });
  const doc = dom.window.document;
  assert.equal(doc.querySelector('.shelf-edition')?.textContent, 'Flat paper edition');
  assert.deepEqual(
    [...doc.querySelectorAll('.print-type')].map(el => el.dataset.edition),
    ['01/06', '02/06', '03/06', '04/06', '05/06', '06/06']
  );

  dom.window.eval(shelfScript);
  assert.equal(doc.querySelector('.index a[data-project="flyover"]').hasAttribute('data-clipped'), true);
  assert.equal(doc.querySelector('.index a[data-project="conway"]').hasAttribute('data-clipped'), false);

  const flyoverPrint = doc.querySelector('.print[data-project="flyover"]');
  flyoverPrint.focus();
  flyoverPrint.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'r', bubbles: true }));
  assert.equal(flyoverPrint.classList.contains('reverse-open'), true);
  const slip = flyoverPrint.querySelector('.reverse-peek');
  assert.ok(slip, 'R opens the reverse slip');
  assert.match(slip.textContent, /DOPPLERGEIST · Livermore/);
  assert.match(slip.textContent, /One plane passing a microphone/);

  flyoverPrint.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(flyoverPrint.classList.contains('reverse-open'), false);
  assert.equal(flyoverPrint.querySelector('.reverse-peek'), null);
  dom.window.close();
});
