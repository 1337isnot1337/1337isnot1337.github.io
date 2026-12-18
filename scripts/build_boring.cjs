const fs = require('node:fs');
const path = require('node:path');

const site = path.join(__dirname, '..', 'site');
const home = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
const [, slider] = home.match(/data-swiper-src="([^"]+)"/);
const shelf = home
  .replace('<html lang="en">', '<html lang="en" data-view="shelf">')
  .replace('fonts/bricolage-title.woff2', 'fonts/bricolage-common.woff2?v=2')
  .replace(/<link rel="stylesheet" href="\/pixelation\.css\?[^"]*">|<style data-desk-filter>[^<]*<\/style>/,
    '<link rel="preload" as="script" href="' + slider + '">')
  .replace(/(class="print print-flyover"[^]*?<img )loading="lazy"/, '$1fetchpriority="high"')
  .replace(/^\s*<canvas class="furniture-canvas"[^>]*><\/canvas>\n/m, '\n')
  .replace('class="mode-switch" href="/boring/" aria-label="Project shelf (Boring mode)" title="Project shelf (Boring mode)"',
    'class="mode-switch" href="/" aria-label="Back to the desk" title="Back to the desk"');

fs.mkdirSync(path.join(site, 'boring'), { recursive: true });
fs.writeFileSync(path.join(site, 'boring', 'index.html'), shelf);
