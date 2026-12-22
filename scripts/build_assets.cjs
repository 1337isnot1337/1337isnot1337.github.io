// Build an overlay for the Pages artifact. Keep the editable site directly servable.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');

const site = path.resolve(__dirname, '../site');
const read = name => fs.readFileSync(path.join(site, name), 'utf8');
// Resting the pointer on a link to another short page of this site fetches it early. The result
// collection is far larger, so it waits for a click.
const prefetch = '<script type="speculationrules">' + JSON.stringify({ prefetch: [{ eagerness: 'moderate', where: { and: [
  { href_matches: ['/', '/*/'] },
  { not: { href_matches: '/solved-conjectures/*' } },
  { not: { selector_matches: '[href^="#"], [target=_blank], [download]' } },
] } }] }) + '</script>';
const version = text => createHash('sha256').update(text).digest('hex').slice(0, 12);

// The desk asks for the year-round details together after the first frame.
// Pack those imports together, preserving their separate initializers. Leave
// shared helpers and the seasonal window to the normal split build.
async function packDetails() {
  const { outputFiles } = await esbuild.build({
    entryPoints: [path.join(site, 'desk-charms.js')],
    bundle: true, write: false, format: 'esm', target: 'es2022',
    plugins: [{
      name: 'shared-and-seasonal',
      setup(build) {
        build.onResolve({ filter: /^\.\// }, ({ path, kind }) => {
          if (kind === 'import-statement' || path.startsWith('./charm-winter-window.js'))
            return { path, external: true };
        });
      },
    }],
  });
  return {
    name: 'desk-details',
    setup(build) {
      build.onLoad({ filter: /[/\\]desk-charms\.js$/ }, () => ({ contents: outputFiles[0].text, resolveDir: site }));
    },
  };
}

async function buildDesk(outdir, controls) {
  // In the source tree the preload list names individual modules. In the published
  // loader use the bundle's graph, still behind the same WebGL and data saver checks.
  const contents = ['studio.js', ...controls].map(read).join('\n;\n').replace(/for\(const href of \[[^\]]+\]\)/,
    'for(const href of __DESK_PRELOADS__)');
  const { metafile } = await esbuild.build({
    stdin: { contents, sourcefile: 'studio.js', resolveDir: site },
    outdir, entryNames: 'studio', chunkNames: '[hash]/[name]',
    bundle: true, format: 'esm', splitting: true, metafile: true, minify: true, target: 'es2022',
    plugins: [await packDetails()],
  });
  const files = metafile.outputs;
  const entries = Object.keys(files);
  const loader = entries.find(file => path.basename(file) === 'studio.js');
  // The loader is a deferred classic script. Only its dynamic imports are modules.
  assert(files[loader].imports.every(edge => edge.kind === 'dynamic-import'));
  const opening = new Set();
  function visit(file) {
    if (opening.has(file)) return;
    for (const edge of files[file].imports) if (edge.kind === 'import-statement') visit(edge.path);
    opening.add(file);
  }
  for (const name of ['desk-stage.js', 'furniture.js']) visit(entries.find(file => path.basename(file) === name));
  const urls = [...opening].map(file => '/packed/' + path.relative(outdir, file));
  const source = fs.readFileSync(loader, 'utf8');
  assert(source.includes('__DESK_PRELOADS__'));
  const code = source.replace('__DESK_PRELOADS__', JSON.stringify(urls));
  fs.writeFileSync(loader, code);
  return '/packed/studio.js?v=' + version(code);
}

async function stylesheet(output, name, sources) {
  const { code } = await esbuild.transform(sources.join('\n'), { loader: 'css', minifyWhitespace: true });
  fs.writeFileSync(path.join(output, name), code);
  return '<link rel="stylesheet" href="/' + name + '?v=' + version(code) + '">';
}

// Keep the upstream bundle in the source site. The published carousel uses
// Swiper's core and the four modules configured in shelf.js.
async function buildSlider(packed) {
  const contents = `
    import Swiper from 'swiper';
    import { Mousewheel, A11y, FreeMode, EffectCoverflow } from 'swiper/modules';
    import 'swiper/css';
    import 'swiper/css/mousewheel';
    import 'swiper/css/a11y';
    import 'swiper/css/free-mode';
    import 'swiper/css/effect-coverflow';
    Swiper.use([Mousewheel, A11y, FreeMode, EffectCoverflow]);
    window.Swiper = Swiper;
  `;
  const { outputFiles } = await esbuild.build({
    stdin: { contents, resolveDir: site }, outfile: 'swiper-bundle.min.js',
    bundle: true, write: false, minify: true, format: 'iife', target: 'es2022',
    banner: { js: '/*! Swiper · https://swiperjs.com\n' + read('vendor/swiper-LICENSE.txt') + '\n*/' },
  });
  const js = outputFiles.find(file => file.path.endsWith('.js'));
  const css = outputFiles.find(file => file.path.endsWith('.css'));
  const folder = version(js.contents);
  fs.mkdirSync(path.join(packed, folder), { recursive: true });
  fs.writeFileSync(path.join(packed, folder, 'swiper-bundle.min.js'), js.contents);
  return { src: '/packed/' + folder + '/swiper-bundle.min.js', css: css.text };
}

// The schedule is the only page that uses its bindings. Include them in the
// module that starts the app while the browser fetches the preloaded binary.
async function buildSchedule(output, font, reading) {
  const page = read('imsa-map/index.html');
  const [script, contents] = page.match(/<script type="module">([\s\S]*?)<\/script>/);
  const { outputFiles } = await esbuild.build({
    stdin: { contents, resolveDir: path.join(site, 'imsa-map') },
    bundle: true, write: false, minify: true, format: 'esm', target: 'es2022',
  });
  const packed = page.replace(script, () => '<script type="module">' + outputFiles[0].text + '</script>')
    .replace(/<link rel="stylesheet" href="\.\.\/shelf\.css\?[^"]+"\s*\/>/, font + '\n    ' + reading);
  fs.mkdirSync(path.join(output, 'imsa-map'), { recursive: true });
  fs.writeFileSync(path.join(output, 'imsa-map/index.html'), packed);
}

async function buildAssets(output) {
  const packed = path.join(output, 'packed');
  fs.mkdirSync(packed, { recursive: true });
  // Reveal all the paper buttons together, even if the next download stalls.
  const controls = ['paper-turn.js', 'desk-keepsakes.js'];
  const studio = await buildDesk(packed, controls);
  const slider = await buildSlider(packed);
  let html = read('index.html').replace('/vendor/swiper-bundle.min.js', slider.src);

  // Inline the small desk filter so it costs no blocking request and the shelf
  // can still omit it. All other styles share the same root URL and cascade.
  const styles = [];
  html = html.replace(/<link rel="stylesheet" href="\/([^"?]+\.css)(?:\?[^"]+)?"\s*\/?>/g, (tag, file) => {
    if (file === 'pixelation.css') return '<style data-desk-filter>' + read(file) + '</style>';
    styles.push(file === 'vendor/swiper-bundle.min.css' ? slider.css : read(file));
    return styles.length === 1 ? '__STYLES__' : '';
  });
  html = html.replace('__STYLES__', await stylesheet(output, 'portfolio.css', styles));

  // Preserve independent error handling for the shelf, reader, workbench and graph.
  // Keep the remaining paper scripts in their original order.
  const paperScripts = ['internship-card.js', 'paper-dismiss.js', 'paper-swipe.js', 'desk-paper-extras.js', 'project-paper.js'];
  const paper = [];
  html = html.replace(/<script defer src="\/([\w-]+\.js)\?[^"]+"><\/script>/g, (tag, name) => {
    if (controls.includes(name)) return '';
    if (!paperScripts.includes(name)) return tag;
    paper.push(read(name));
    return paper.length === 1 ? '<script defer src="/paper.js?v=build"></script>' : '';
  });
  assert.equal(paper.length, paperScripts.length);
  for (const [, src, name] of html.matchAll(/<script defer src="(\/([\w-]+\.js)\?v=[\w-]+)"/g)) {
    if (name === 'studio.js') {
      html = html.replace(src, studio);
      continue;
    }
    const source = name === 'paper.js' ? paper.join('\n;\n') : read(name);
    const { code } = await esbuild.transform(source, { minify: true, target: 'es2022' });
    fs.writeFileSync(path.join(packed, name), code);
    html = html.replace(src, '/packed/' + name + '?v=' + version(code));
  }
  html = html.replace('</head>', prefetch + '\n</head>');
  fs.writeFileSync(path.join(output, 'index.html'), html);

  // The profile, directory and project articles use the same two stylesheets.
  // Let the heading font start alongside their shared stylesheet.
  const shared = read('shelf.css').replace(/\/\* shelf-only \*\/[\s\S]*?\/\* end shelf-only \*\//g, '');
  const reading = await stylesheet(output, 'reading.css', [shared, read('projects/project-pages.css')]);
  const font = html.match(/<link rel="preload" as="font"[^>]+>/)[0]
    .replace('fonts/bricolage-title.woff2', 'fonts/bricolage-common.woff2?v=2');
  await buildSchedule(output, font, reading);
  const pages = ['projects/**/index.html', 'about/index.html', 'pgp/index.html', 'privacy/index.html', 'research-notes/index.html'];
  for (const file of fs.globSync(pages, { cwd: site })) {
    const page = read(file);
    const packedPage = page.replace(/<link rel="stylesheet" href="\/shelf\.css\?[^"]+">\s*<link rel="stylesheet" href="\/projects\/project-pages\.css\?[^"]+">/,
      font + '\n  ' + reading);
    if (packedPage === page) continue;
    fs.mkdirSync(path.dirname(path.join(output, file)), { recursive: true });
    fs.writeFileSync(path.join(output, file), packedPage.replace('</head>', prefetch + '\n</head>'));
  }
}

module.exports = { buildAssets };
if (require.main === module) {
  const output = path.resolve(process.argv[2]);
  assert.notEqual(output, site, 'Build into a separate directory before staging the Pages artifact');
  buildAssets(output).catch(error => { console.error(error); process.exitCode = 1; });
}
