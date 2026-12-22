const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const groups = require('./public_projects.json');

const site = path.join(__dirname, '..', 'site');
const origin = 'https://itsdavis.com';
const attribution = {
  home: ['https://itsdavis.com/', `${origin}/`],
  github: ['GitHub', 'https://github.com/1337isnot1337'],
  x: ['X', 'https://x.com/1337isnot1337'],
};
const htmlLink = ([label, url]) => `<a href="${url.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}">${label}</a>`;
const markdownLink = ([label, url]) => `[${label}](${url})`;
const cite = link =>
  `OpenAI Codex helped me build and test the desk. If you use the site code, please credit OpenAI Codex and Cinna Davis. I’m 1337isnot1337 on ${link(attribution.github)} and ${link(attribution.x)}. If you use my work, please cite ${link(attribution.home)} and the page or repo you used. For a proof or experiment, please link to the original and credit the authors listed there.`;
const olderProjects = new Set(['brainfuck-interpreter', 'image-measurement', 'roulette-cli', 'refind-theme']);
const sourceCitations = {
  '/': ['Site source · OpenAI Codex and Cinna Davis', 'https://github.com/1337isnot1337/1337isnot1337.github.io'],
  'solved-conjectures': ['Solved Conjectures · OpenAI Codex and Cinna Davis', 'https://github.com/1337isnot1337/solved-conjectures'],
  'doubly-charged-higgs': ['IMSA abstract · Nathan Catlett and Cinna Davis', 'https://digitalcommons.imsa.edu/sir_presentations/2026/session2/5/'],
  'catalan-constant': ['Big O Speedrun verification · Sean Litsey’s construction with my choice of quadrature nodes', 'https://github.com/bigospeedrun/verifier/issues/87#issuecomment-6539242844'],
  'integer-multiplication-bounds': ['Frame 732 · I had substantial help from OpenAI Codex', 'https://github.com/CrocSwap/integer-mult-bounds/pull/4447'],
  'van-der-waerden-refinement': ['The bound for c = 1/9', 'https://github.com/rohanarun/van-der-waerden-refinement/pull/12'],
  'sextic-fourfold-atlas': ['Lean proof for crossed-ternary-asymmetric', 'https://github.com/hodge-computer/sextics/pull/149'],
  'big-o-verifier': ['My check of equation (12)', 'https://github.com/bigospeedrun/verifier/pull/23'],
  'alpoge-lean-archive': ['Levent Alpöge’s announcement', 'https://alpo.ge/remark.pdf'],
  'titan-robotics': ['Intake code · Titan Robotics, FIRST Team 2022', 'https://github.com/titan2022/FRC-2026-JAVA/pull/4'],
  'qbreader-contributions': ['My change to the QB Reader flashcards', 'https://github.com/qbreader/website/pull/356'],
  'epoch-website': ['Epoch classes and projects for 2026–27', 'https://github.com/epochml/epochml.github.io/pull/2'],
};

function citation(route) {
  const slug = route.split('/').filter(Boolean).at(-1) || '/';
  if (olderProjects.has(slug)) return null;
  return sourceCitations[slug] || ['Page link', origin + route];
}

function addCitation(html, note, tag = 'main') {
  if (!note || html.includes('data-citation-note')) return html;
  const close = `</${tag}>`;
  if (!html.includes(close)) throw new Error(`Citation placement missing for ${note[1]}`);
  const block = `<details class="page-width" data-citation-note><summary>Citation and sources</summary><p>${cite(htmlLink)}</p><p>${htmlLink(note)}</p></details>`;
  return html.replace(close, `${block}\n${close}`);
}

const pages = [
  ['/about/', 'About Cinna Davis'],
  ['/pgp/', 'Cinna Davis’s PGP public key'],
  ['/projects/', 'Software, mathematics, and research projects'],
  ['/projects/all/', 'Project and repository index'],
  ['/projects/integer-factoring/', 'Deterministic integer factoring'],
  ['/projects/hack-cpu/', 'Hack CPU and branch prediction'],
  ['/projects/conway-99/', 'Conway’s 99-graph'],
  ['/research-notes/', 'Research notes and verification records'],
  ['/imsa-map/', 'IMSA schedule map'],
  ['/solved-conjectures/', 'Solved Conjectures'],
  ...Object.values(groups).flat().filter(item => item.slug)
    .map(item => [`/projects/all/${item.slug}/`, item.name])
];

const index = ['# Cinna Davis', '',
  `Markdown copies of pages on [itsdavis.com](${origin}/)`,
  '', '## Citation and sources', '',
  `${cite(markdownLink)} [Citation details](${origin}/about/#citation).`,
  '', '## Portfolio'];

for (const [route, label] of pages) {
  const canonical = origin + route;
  const filename = path.join(site, route.slice(1), 'index.html');
  const markdownPath = `/plain${route.slice(0, -1)}.md`;
  const markdownFile = path.join(site, markdownPath.slice(1));
  const html = fs.readFileSync(filename, 'utf8');
  const dom = new JSDOM(html, { url: canonical });
  const doc = dom.window.document;
  const source = doc.querySelector('main') || doc.querySelector('body > header');
  const description = doc.querySelector('meta[name="description"]')?.content;
  if (doc.querySelector('link[rel="canonical"]')?.href !== canonical || !source?.querySelector('h1') || !description) {
    throw new Error(`Incomplete public source: ${canonical}`);
  }

  const authoredCitation = source.querySelector('details#citation');
  if (authoredCitation) {
    const heading = doc.createElement('h2');
    heading.textContent = authoredCitation.querySelector('summary').textContent;
    authoredCitation.querySelector('summary').replaceWith(heading);
  } else source.querySelector('[data-citation-note]')?.remove();
  source.querySelectorAll('nav, script, style, img[alt=""], [aria-hidden="true"], .eyebrow')
    .forEach(element => element.remove());
  for (const link of source.querySelectorAll('[href], [src]')) {
    const attribute = link.hasAttribute('href') ? 'href' : 'src';
    link.setAttribute(attribute, new URL(link.getAttribute(attribute), canonical).href);
  }
  for (const card of source.querySelectorAll('a.project-card')) {
    const heading = card.querySelector('h2');
    const link = doc.createElement('a');
    link.href = card.href;
    link.textContent = heading.textContent;
    heading.replaceChildren(link);
    card.replaceWith(...card.childNodes);
  }
  for (const links of source.querySelectorAll('.hero-actions, .related-links')) {
    const list = doc.createElement('ul');
    for (const link of links.querySelectorAll('a')) {
      const item = doc.createElement('li');
      item.append(link);
      list.append(item);
    }
    links.replaceWith(list);
  }

  // Snapshot notices and other meaningful markup may precede the authored H1.
  // Render the H1 independently so its placement in HTML is not a Markdown contract.
  const heading = source.querySelector('h1');
  if (!heading?.textContent.trim()) throw new Error(`Missing Markdown title: ${canonical}`);
  const title = doc.createElement('h1');
  title.innerHTML = heading.innerHTML;
  heading.remove();
  const convert = input => execFileSync('pandoc', [
    '--from=html', '--to=gfm-raw_html', '--wrap=none'
  ], { input, encoding: 'utf8' }).trim();
  const titleMarkdown = convert(title.outerHTML);
  if (!/^# [^\r\n]+$/.test(titleMarkdown)) {
    throw new Error(`Invalid Markdown title: ${canonical}: ${JSON.stringify(titleMarkdown.slice(0, 160))}`);
  }
  const bodyMarkdown = convert(source.innerHTML);
  const note = route === '/about/' ? null : citation(route);
  const citationMarkdown = note ? `\n\n## Citation and sources\n\n${cite(markdownLink)}\n\n${markdownLink(note)}` : '';
  fs.mkdirSync(path.dirname(markdownFile), { recursive: true });
  fs.writeFileSync(markdownFile, `${titleMarkdown}\n\n[Source page](${canonical})${bodyMarkdown ? `\n\n${bodyMarkdown}` : ''}${citationMarkdown}\n`);
  index.push(`- [${label}](${origin}${markdownPath}): ${description}`);

  const alternate = `  <link rel="alternate" type="text/markdown" href="${markdownPath}">`;
  const linkedHtml = html.includes(alternate) ? html : html.replace('</head>', `${alternate}\n</head>`);
  const output = addCitation(linkedHtml, note, source.localName);
  if (output !== html) fs.writeFileSync(filename, output);
  dom.window.close();
}

for (const name of ['index.html', 'boring/index.html']) {
  const filename = path.join(site, name);
  const html = fs.readFileSync(filename, 'utf8');
  fs.writeFileSync(filename, addCitation(html, citation('/')));
}

const collection = path.join(site, 'solved-conjectures');
const { pages: collectionPages } = JSON.parse(fs.readFileSync(path.join(collection, 'build-manifest.json'), 'utf8'));
for (const item of collectionPages) {
  if (item.noindex || !item.canonical?.startsWith(`${origin}/solved-conjectures/`) || item.file === 'index.html') continue;
  const route = new URL(item.canonical).pathname;
  const filename = path.join(collection, item.file);
  const html = fs.readFileSync(filename, 'utf8');
  fs.writeFileSync(filename, addCitation(html, citation(route)));
}

index.push('', '## Project documentation',
  `- [DOPPLERGEIST](${origin}/DOPPLERGEIST/llms.txt) · I tried to figure out [where the mic was](${origin}/DOPPLERGEIST/) when Praveen Pathak [recorded the plane in Livermore](${origin}/DOPPLERGEIST/examples.html#livermore).`,
  `- [Solved Conjectures](${origin}/solved-conjectures/) · I gave A eight cards, B eight and C seven. After 90 turns of War I got back the exact same deal. Here’s the [proof](https://github.com/1337isnot1337/solved-conjectures/blob/main/results/spivey-multiplayer-war/PROOF.md). If you use the collection, please cite [itsdavis.com](${origin}/) and the [repository](https://github.com/1337isnot1337/solved-conjectures) and credit OpenAI Codex and Cinna Davis.`,
  '- [I Was Here](https://riemannsolved.com/llms.txt) · The register for November 20, 2026.',
  '', '## Source repositories',
  '- [Cinna Davis on GitHub](https://github.com/1337isnot1337)', '');
fs.writeFileSync(path.join(site, 'llms.txt'), index.join('\n'));
