// Browser checks run against site/. CI runs this after the research catalogue build.
const engines = require('playwright');
const engineName = process.env.BROWSER || 'chromium';
if (!['chromium','webkit','firefox'].includes(engineName)) throw new Error('BROWSER must be chromium, webkit, or firefox');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve('site');
const types = { '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.json':'application/json', '.pdf':'application/pdf', '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.wasm':'application/wasm', '.webp':'image/webp', '.woff2':'font/woff2', '.mp3':'audio/mpeg' };
const server = http.createServer((req,res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  // On the live domain this project comes from its own repository. Chromium fetches the link early when
  // the pointer rests on it, and reports net::ERR_FAILED if a 404's headers arrive before its body.
  if (pathname === '/DOPPLERGEIST/' && req.headers['sec-purpose']?.startsWith('prefetch')) {
    res.writeHead(200,{'Content-Type':'text/html'}).end();
    return;
  }
  let file = path.resolve(root, '.' + pathname);
  if (!file.startsWith(root + path.sep) && file !== root) { res.writeHead(403).end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file,'index.html');
  if (!fs.existsSync(file)) {res.writeHead(404, {'Content-Type':'text/html'});fs.createReadStream(path.join(root,'404.html')).pipe(res);return;}
  res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
  const size = fs.statSync(file).size;
  res.setHeader('Accept-Ranges', 'bytes');
  // Match Pages' byte-range behavior so media seeking is tested realistically.
  const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
  if (range) {
    const start=Number(range[1]);
    const end=range[2] ? Math.min(Number(range[2]),size-1) : size-1;
    if (start>end || start>=size) {res.writeHead(416,{'Content-Range':`bytes */${size}`}).end();return;}
    res.writeHead(206,{'Content-Range':`bytes ${start}-${end}/${size}`,'Content-Length':end-start+1});
    fs.createReadStream(file,{start,end}).pipe(res);
    return;
  }
  res.setHeader('Content-Length',size);
  fs.createReadStream(file).pipe(res);
});
async function switchView(page) {
 const menu = page.locator('.desk-guide-toggle');
 if (await menu.isVisible()) await menu.click();
 await page.locator('.mode-switch').click();
}
async function enterDeskRoom(page) {
 await page.locator('.desktop-picture.is-rendered, .graphics-warning:visible').first().waitFor();
}
// Paper grows a little as it is picked up. Measure it once it is at rest.
async function settle(page, selector) {
 await page.locator(selector).evaluate(element => Promise.allSettled(element.getAnimations().map(motion => motion.finished)));
}
// Closing a dialog drops the browser's modal layout. Its picture must stay where the open sheet was.
async function assertLowersInPlace(page, selector) {
 await settle(page, selector);
 const {open,closed,shade,paper} = await page.locator(selector).evaluate(async dialog => {
  const box = () => {const r=dialog.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round);};
  const open = box();
  dialog.close();
  await Promise.resolve();
  const lowering = dialog.getAnimations().at(-1);
  lowering.pause();lowering.currentTime=0;
  const closed = box(), style = getComputedStyle(dialog), shade = style.boxShadow, paper = style.backgroundColor;
  lowering.finish();
  return {open,closed,shade,paper};
 });
 assert.deepEqual(closed,open,`${selector} goes down from where it was`);
 assert.notEqual(shade,'none',`${selector} keeps the room dimmed as it goes down`);
 assert.notEqual(paper,'rgba(0, 0, 0, 0)',`${selector} leaves no bright gap in the dimming`);
}
(async () => {
 await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
 const base = `http://127.0.0.1:${server.address().port}`;
 const partial=await fetch(base + '/assets/livermore.mp3',{headers:{Range:'bytes=0-9'}});
 assert.equal(partial.status,206);
 assert.equal((await partial.arrayBuffer()).byteLength,10);
 fs.mkdirSync('test-results', {recursive:true});
 // Each check opens its own pages, so checks can run in any order and beside each other.
 // The seconds are what a check took on a hosted runner. They only balance the parts.
 const sections = [];
 const section = (name, seconds, run, {catalogue=false, ...launch} = {}) => sections.push({name, seconds, run, catalogue, launch});
  const viewports = [['desktop',1440,1000,33],['tablet',900,1000,18],['mobile',390,844,15],['small-mobile',320,740,15]];
  async function watchedPage(browser,name,width,height) {
   const page = await browser.newPage({viewport:{width,height}, reducedMotion:name === 'desktop' ? 'no-preference' : 'reduce'});
   const errors=[];
   page.on('pageerror', e=>errors.push(e.message));
   page.on('response', response => {
    if (response.url().startsWith(base) && response.status() >= 400 &&
        !response.url().endsWith('/a-missing-page-for-testing'))
      errors.push(`HTTP ${response.status()} ${response.url()}`);
   });
   page.on('requestfailed', request => {
    // Leaving a page cancels what it was still fetching: Chromium calls that net::ERR_ABORTED, Firefox NS_BINDING_ABORTED.
    if (request.url().startsWith(base) && !['net::ERR_ABORTED','NS_BINDING_ABORTED'].includes(request.failure()?.errorText))
      errors.push(`Failed resource ${request.url()}: ${request.failure()?.errorText}`);
   });
   return {page,errors};
  }
  // The desk's own controls take as long as the rest of the desktop page, so they get a page to themselves.
  for (const [name,width,height,seconds,room] of [...viewports,['desktop',1440,1000,24,true]]) section(room ? 'desktop room' : name, seconds, async browser => {
   const {page,errors} = await watchedPage(browser,name,width,height);
   const mediaRequests=[];
   const mapRequests=[];
   page.on('request',request=>{if(request.url().includes('/assets/livermore-automatic-mp3'))mapRequests.push(request.url());});
   page.on('request',request=>{if (/\/assets\/livermore\.(mp3|webp)(?:[?#]|$)/.test(request.url())) mediaRequests.push(request.url());});
   let postLookups=0;
   await page.route('https://api.ipapi.is/',route=>{
     postLookups++;
     const routing={city:'Montréal',region:'Québec',country:'Canada',asn:'AS64501 Example Transit',company:null};
     return route.fulfill({status:name==='tablet' ? 429 : 200,json:routing});
   });
   await page.goto(base);
   await enterDeskRoom(page);
   assert.equal(await page.locator('html').getAttribute('data-view'),'desk');
   assert.equal(await page.locator('.shop').isVisible(),false);
   assert.deepEqual(mediaRequests,[],'the opening desk leaves the flyover recording and spectrum for their reader');
   assert.equal(await page.locator('.mast').isVisible(),false);
   assert.equal(await page.locator('script[src$="/swiper-bundle.min.js"]').count(),0,
     'the desk does not request the carousel library');
   const guide=page.locator('.desk-guide-toggle');
   const menu=page.locator('#desk-guide');
   assert.equal(await guide.isVisible(),true);
   assert.equal(await menu.isVisible(),false);
   assert.equal(await page.locator('.mode-switch:visible, .desk-profiles:visible, .desk-corner-tools:visible, .desk-hint:visible').count(),0);
   await guide.click();
   assert.equal(await page.locator('.mode-switch span:visible').innerText(),'Boring mode');
   assert.ok(await page.locator('#desk-guide [href="#journal"]').isVisible());
   assert.equal(await page.locator('#desk-guide [href="#flyover"]').textContent(),'DOPPLERGEIST');
   assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement,'::after').backdropFilter||'none'),
     'none','the desk treats the canvas and the page separately');
   const social=page.locator('.desk-profiles a:visible');
   assert.deepEqual(await social.evaluateAll(links=>links.map(a=>[a.getAttribute('aria-label'),a.textContent.trim()])),
     [['GitHub',''],['LinkedIn',''],['X','']]);
   assert.equal(await page.locator('svg use[href^="#brand-"]').count(),3);
   assert.equal(await page.locator('.profile-byline').isVisible(),false);
   await page.keyboard.press('Escape');
   await menu.waitFor({state:'hidden'});
   if(room){
    if(!await page.locator('.is-rendered').count()){
     const webgl = await page.evaluate(()=>{
      const gl=document.createElement('canvas').getContext('webgl2');
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      return Boolean(gl);
     });
     assert.equal(webgl,false,'a browser with WebGL2 renders the desk instead of falling back');
    }
    if(await page.locator('.is-rendered').count()){
     if(!await page.locator('#desk-guide .graphics-warning').evaluate(el=>el.hidden)){
      const programs=await page.evaluate(()=>performance.getEntriesByName('desk-programs')[0].detail);
      assert.ok(programs.late<=1,'software rendering starts its desk programs while building the furniture');
     }
     assert.equal(await page.locator('.desk-load-progress').getAttribute('value'),'5');
     assert.equal(await page.locator('.desk-load-progress').isVisible(),false);
     // The title page lifts off the first frame, then leaves the room to the pointer.
     await page.waitForFunction(()=>{const cover=document.querySelector('.desk-cover');return getComputedStyle(cover).opacity==='0' && !cover.getAnimations().length;});
     assert.equal(await page.locator('.desk-cover').evaluate(cover=>getComputedStyle(cover).pointerEvents),'none');
     assert.equal(await page.locator('#studio-title .desk-cover-name').textContent(),'Cinna Davis');
     const paper=page.getByRole('dialog',{name:'Scratch paper',exact:true});
     const sheet=page.locator('[data-object="blotter"]');
     await guide.click();
     assert.equal(await page.locator('.desk-corner-tools button:visible').count(),2);
     const voice=page.getByRole('button',{name:'Desk sound',exact:true});
     assert.equal(await voice.getAttribute('aria-pressed'),'false','desk sound starts off');
     assert.ok(await voice.evaluate(el=>el.getBoundingClientRect().height>=44));
     await page.keyboard.press('Escape');
     await sheet.press('Enter');
     await paper.getByRole('button',{name:'Stamp a doodle'}).click();
     await paper.getByRole('button',{name:'Put back'}).click();
     await paper.waitFor({state:'hidden'});
     // A hand never holds a pointer still. A prop lifts once the pointer has stayed on it, moving or not.
     const stageLift=()=>page.locator('.desktop-picture').getAttribute('data-lifted');
     const planeArea=await page.locator('[data-object="plane"]').boundingBox();
     const wander=async()=>{
      for(let step=0;step<14;step++){
       await page.mouse.move(planeArea.x+planeArea.width/2+(step%2?2:-2),planeArea.y+planeArea.height/2+(step%3?1:-1));
       await page.waitForTimeout(40);
      }
     };
     await wander();
     assert.equal(await stageLift(),'plane','a prop lifts under a pointer that keeps moving on it');
     await page.mouse.move(width/2,height/2);
     await page.waitForFunction(()=>document.querySelector('.desktop-picture').dataset.lifted!=='plane');
     const quality=page.getByRole('button',{name:'Performance mode',exact:true});
     const canvas=page.locator('.furniture-canvas');
     const normalWidth=await canvas.evaluate(el=>el.width);
     await guide.click();
     assert.ok(await quality.evaluate(el=>el.getBoundingClientRect().height>=44));
     const qualityState=()=>quality.evaluate(el=>getComputedStyle(el,'::after').content);
     const boltFill=()=>quality.evaluate(el=>getComputedStyle(el.querySelector('path')).fill);
     assert.equal(await quality.getAttribute('aria-pressed'),'false');
     assert.equal(await qualityState(),'"Off"');
     assert.equal(await boltFill(),'none','the bolt is an outline while the mode is off');
     await quality.press('Space');
     assert.equal(await quality.getAttribute('aria-pressed'),'true');
     assert.equal(await qualityState(),'"On"');
     assert.notEqual(await boltFill(),'none','the bolt fills in while the mode is on');
     await page.keyboard.press('Escape');
     await page.waitForFunction(width=>document.querySelector('.furniture-canvas').width<width,normalWidth);
     await sheet.click();
     assert.equal(await paper.locator('.sketch-paper image').count(),1,'the sheet keeps its drawing between visits');
     await paper.getByRole('button',{name:'Undo'}).click();
     await paper.getByRole('button',{name:'Put back'}).click();
     await sheet.click();
     await paper.waitFor();
     assert.equal(await paper.locator('.sketch-paper image').count(),0,'the blank sheet can still be picked up');
     await page.keyboard.press('Escape');
     await guide.click();
     await quality.press('Enter');
     assert.equal(await quality.getAttribute('aria-pressed'),'false');
     await page.keyboard.press('Escape');
     await page.waitForFunction(width=>document.querySelector('.furniture-canvas').width===width,normalWidth);
     const stage=page.locator('.desktop-picture'),lamp=page.locator('[data-object="lamp"]');
     const r=await lamp.boundingBox();
     await page.mouse.move(r.x+r.width*.5,r.y+r.height*.95);
     await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
     const heldPan=await stage.locator('canvas').evaluate(el=>getComputedStyle(el).transform);
     if(heldPan!=='none'){
      assert.notEqual(await page.evaluate(t=>new DOMMatrix(t).m41,heldPan),0);
      await page.evaluate(()=>document.addEventListener('pointerup',()=>{
       window.panAtLampRelease=getComputedStyle(document.querySelector('.furniture-canvas')).transform;
      },{once:true}));
      await page.mouse.down();await page.mouse.up();
      assert.equal(await page.evaluate(()=>window.panAtLampRelease),heldPan,'lamp click keeps the current viewing angle');
     }
     await page.locator('[data-object="plant"]').focus();await page.keyboard.press('Enter');
     await page.locator('.object-view[open]').waitFor();
     await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
     const view=page.locator('.furniture-canvas'),first=await view.screenshot();
     await page.locator('.turn-surface').press('ArrowRight');
     await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
     assert.ok(!first.equals(await view.screenshot()),'rotating changes the rendered 3D plant');
     await page.evaluate(()=>{
       document.querySelector('.object-view').close();
       document.querySelector('[data-object="cup"]').click();
     });
     await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
     assert.equal(await page.locator('.object-view[open]').getAttribute('aria-label'),'The pencil cup');
     assert.ok(await stage.evaluate(el=>el.classList.contains('inspecting')),'a late close cannot put down the newly held object');
     await page.keyboard.press('Escape');
    }
    assert.deepEqual(errors,[],'desktop room: uncaught browser errors');
    await page.close();
    return;
   }
   await switchView(page);
   await page.locator('.swiper-initialized').waitFor();
   assert.equal(new URL(page.url()).pathname, '/boring/');
   assert.equal(await page.locator('.furniture-canvas, link[href^="/pixelation.css"], style[data-desk-filter]').count(),0,
     `${name}: switching to Boring mode releases the 3D desk`);
   assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').some(r=>/\/vendor\/three\/|\/furniture\.js/.test(r.name))),false,
     `${name}: Boring mode does not request the renderer`);
   if(name==='mobile'){
     const source = await page.locator('.swiper-slide-active .print img').evaluate(async img=>{
       await img.decode();return img.currentSrc;
     });
     assert.match(source,/\/assets\/prints\/shelf\//,'a narrow shelf selects the responsive print');
   }
   assert.equal(await page.locator('.desktop-picture').isVisible(),false);
   // The shelf is a page: its switch and profile links are part of it and never float over the prints.
   assert.equal(await page.locator('.mode-switch').evaluate(el=>getComputedStyle(el).position),'absolute');
   assert.equal(await page.locator('.desk-profiles').evaluate(el=>getComputedStyle(el).position),'static');
   assert.ok(await page.evaluate(()=>document.querySelector('.desk-profiles').getBoundingClientRect().top>=document.querySelector('.shop').getBoundingClientRect().bottom-1),
     `${name}: the profile links follow the shelf`);
   await page.evaluate(() => Promise.all(["DM Sans", "Bricolage Grotesque"].map(family=>document.fonts.load("600 16px '"+family+"'", "Erdős · François · Łukasz"))));
   await page.evaluate(() => document.fonts.ready);
   assert.ok(await page.evaluate(()=>(()=>{const faces=[...document.fonts].filter(font=>font.family.includes('DM Sans'));return faces.length===4 && faces.every(font=>font.weight==='100 1000' && font.status==='loaded');})()), 'DM Sans uses real variable weights');
   assert.ok(await page.evaluate(()=>{const faces=[...document.fonts].filter(font=>font.family.includes('Bricolage'));return faces.length===4 && faces.every(font=>font.weight==='200 800' && font.status==='loaded');}), 'headline glyphs load in the correct family');
   await page.screenshot({path:`test-results/${name}-shelf.png`,fullPage:true});
   assert.deepEqual(mediaRequests.filter(url=>url.includes(".mp3")),[],`${name}: unopened flyover must not download audio`);
   assert.equal(await page.locator("#desk-audio").getAttribute("src"),null);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), `${name}: horizontal page overflow`);
   assert.deepEqual(mapRequests,[],`${name}: closed map must not request image`);
   await switchView(page);
   await page.waitForURL(base + '/');
   assert.equal(await page.locator('.furniture-canvas').count(),1,`${name}: the desk returns with its canvas`);
   await page.locator('.object-scope').click();
   await page.locator('#desk-map summary').click();
   await page.waitForFunction(()=>{const img=document.querySelector('#desk-map-image img');return img?.complete && img.naturalWidth>0;});
   assert.equal(mapRequests.length,1,`${name}: one responsive map image`);
   assert.equal(await page.locator('#desk-audio').getAttribute('src'),null);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.locator('#desk-map').screenshot({path:`test-results/${name}-location-search.png`});
   assert.equal(await page.locator('#desk-map a').first().getAttribute('href'),'/assets/livermore-automatic-mp3.webp');
   await page.locator('#desk-map summary').click();
   await page.locator('.desk-rail [href="#catalogue"]').click();
   assert.ok(await page.locator('.firmware-project').isVisible());
   await page.locator('.firmware-note summary').click();
   assert.match(await page.locator('.firmware-checks').textContent(),/can’t tell you I’ve booted what’s on GitHub/);
   assert.match(await page.locator('.firmware-limit').textContent(),/don’t know if it’ll hang again/);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.locator('.firmware-note').screenshot({path:`test-results/${name}-firmware-note.png`});
   await page.locator('.firmware-note summary').click();
   const incidentSummary=page.locator('.incident-note summary');
   await incidentSummary.focus();
   await incidentSummary.press('Enter');
   assert.equal(await page.locator('.incident-note').getAttribute('open'),'');
   assert.equal(await page.locator('.incident-lane').count(),2);
   assert.match(await page.locator('.incident-scope').textContent(),/no production changes/);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), `${name}: incident case-note overflow`);
   await page.locator('.incident-note').screenshot({path:`test-results/${name}-incident-note.png`});
   if(width>680) {
    const widths=await page.locator('.catalogue-list').evaluate(list=>({list:list.clientWidth - parseFloat(getComputedStyle(list).paddingLeft) - parseFloat(getComputedStyle(list).paddingRight), notes:[...list.querySelectorAll('li')].filter(li=>li.querySelector('.firmware-note,.incident-note')).map(li=>li.getBoundingClientRect().width)}));
    assert.ok(widths.notes.every(w=>Math.abs(w-widths.list)<2),`${name}: expanded engineering notes leave no half-row hole`);
   }
   await page.locator('#catalogue').screenshot({path:`test-results/${name}-catalogue-expanded.png`});

   await incidentSummary.press('Enter');
   assert.equal(await page.locator('.incident-note').getAttribute('open'),null);
   await switchView(page);
   await page.locator('.index summary').click();
   await page.locator('.index[open]').waitFor();
   assert.equal(await page.locator('.index a img').count(),6);
   assert.ok(await page.locator('.index ul').evaluate(el => {
    const r=el.getBoundingClientRect(); return r.left>=0 && r.right<=innerWidth && r.bottom<=innerHeight;
   }), `${name}: print index escapes viewport`);
   await page.screenshot({path:`test-results/${name}-index.png`,fullPage:true});
   await page.locator('.index summary').press('Escape');
   assert.equal(await page.locator('.index').getAttribute('open'),null);
   // Cross the loop seam in both directions, including normal-motion desktop.
   const printOrder = ['schedule','conway','conjectures','flyover','factoring','cpu'];
   let printIndex = 3;
   for (const direction of ['#next','#prev']) {
    for (let i=0;i<7;i++) {
     printIndex = (printIndex + (direction === '#next' ? 1 : -1) + printOrder.length) % printOrder.length;
     await page.locator(direction).click();
     // Swiper schedules loop moves on a frame even at reduced-motion speed 0.
     // Wait for the requested visible state, not merely an idle animation flag.
     await page.waitForFunction(href => document.querySelector('#open-print').getAttribute('href') === href, '#' + printOrder[printIndex]);
     await page.waitForFunction(() => !document.querySelector('.swiper').swiper.animating);
     const mapped={flyover:'sound',conjectures:'cards',cpu:'bits'}[printOrder[printIndex]];
     if(direction==='#next' && mapped){
      await page.locator('#open-print').click();
      assert.equal(await page.locator('dialog[open]').count(),0);
      assert.equal(await page.locator(`[data-desk="${mapped}"]`).getAttribute('aria-pressed'),'true');
      assert.equal(await page.evaluate(name=>document.activeElement===document.querySelector(`[data-desk-panel="${name}"] h3`),mapped),true);
      await page.keyboard.press('Tab');
      const firstControl={sound:'#desk-play-recording',cards:'#desk-deal-one',bits:'.desk-bit-row button[data-bit="14"]'}[mapped];
      assert.equal(await page.locator(firstControl).evaluate(el=>el===document.activeElement),true, 'heading leads directly into the experiment by keyboard');
     }
    }
   }
   assert.equal(await page.locator('#open-print').getAttribute('href'),'#flyover');
   await page.locator('#open-print').click();
   assert.equal(await page.locator('dialog[open]').count(),0, 'shelf try-action opens the desk, not a competing reader');
   assert.ok(page.url().endsWith('#desk-sound'));
   assert.equal(await page.locator('[data-desk="sound"]').getAttribute('aria-pressed'),'true');
   assert.equal(await page.evaluate(()=>document.activeElement===document.querySelector('[data-desk-panel="sound"] h3')),true);
   await page.locator('[data-desk-panel="sound"] .desk-project').click();
   await page.locator('dialog[open]').waitFor();
   if(width<=680) {
    const sheet=await page.locator('dialog[open]').boundingBox();
    assert.ok(Math.abs(sheet.x)<1 && sheet.y>=32 && sheet.y<=49, `${name}: phone reader leaves a tappable strip above the sheet`);
    assert.ok(Math.abs(sheet.width-width)<1 && Math.abs(sheet.y+sheet.height-height)<1, `${name}: reader uses the available phone width and height`);
    for(const id of ['close-dialog','previous-detail','next-detail']) {
     const control=await page.locator('#'+id).boundingBox();
     // Firefox reports a 44px box on a fractional offset as 43.999996.
     assert.ok(control.height>=43.99 && control.width>=43.99, `${name}: ${id} is a 44px touch target`);
    }
    assert.ok(await page.locator('#detail-slot > .detail').evaluate(el=>el.clientWidth>=innerWidth-1), `${name}: article retains full sheet width`);
   }
   // Reader navigation must not swallow browser shortcuts or text selection.
   for (const modifier of ['altKey','ctrlKey','metaKey','shiftKey']) {
    for (const key of ['ArrowLeft','ArrowRight']) {
     const prevented = await page.locator('#close-dialog').evaluate((button, detail) => {
      const event = new KeyboardEvent('keydown', {key: detail.key, [detail.modifier]: true, bubbles: true, cancelable: true});
      button.dispatchEvent(event);
      return event.defaultPrevented;
     }, {modifier,key});
     assert.equal(prevented,false, `${modifier}+${key}: reader retains native behavior`);
     assert.ok(page.url().endsWith('#flyover'));
    }
   }
   await page.locator('#close-dialog').press('ArrowRight');
   await page.locator('dialog #factoring').waitFor();
   await page.locator('#close-dialog').press('ArrowLeft');
   await page.locator('dialog #flyover').waitFor();
   await page.locator('[data-audio-cue="70"]').click();
   try {
    await page.waitForFunction(() => {
     const audio=document.querySelector('#recording');
     return !audio.paused && audio.currentTime >= 70 && Number.isFinite(audio.duration);
    });
   } catch (error) {
    console.error(`${name}: media state`, await page.locator('#recording').evaluate(audio => ({
      currentTime:audio.currentTime,duration:audio.duration,paused:audio.paused,
      readyState:audio.readyState,networkState:audio.networkState,currentSrc:audio.currentSrc,
      error:audio.error?.message,seekable:Array.from({length:audio.seekable.length},(_,i)=>[audio.seekable.start(i),audio.seekable.end(i)]),
      notice:document.querySelector('#audio-status').textContent
    })));
    await page.screenshot({path:`test-results/${name}-audio-failure.png`,fullPage:true});
    throw error;
   }
   assert.ok(await page.locator('#recording').evaluate(el => Math.abs(el.duration - 85.23) < 1));
   await page.locator('.player').screenshot({path:`test-results/${name}-audio.png`});
   await page.locator('#previous-detail').click();
   await page.locator('#repeat-war').click();
   assert.match(await page.locator('#war-report').textContent(), /Turn 90.*game repeats/);
   await page.getByText('Compare every card with the start',{exact:true}).click();
   await page.screenshot({path:`test-results/${name}-war.png`,fullPage:true});
   await page.locator('#war-compare-six').click();
   assert.match(await page.locator('#war-queue-comparison').textContent(),/sizes match.*order does not/);
   assert.equal(await page.locator('.war-queue-token[data-queue="current"]:not(.is-empty)').count(),23);
   assert.ok(await page.locator('#war-queues').evaluate(el=>el.scrollWidth<=el.clientWidth),`${name}: paired queues wrap without horizontal scrolling`);
   await page.locator('.war-queue-hand').first().screenshot({path:`test-results/${name}-war-compare-six.png`});
   await page.locator('#war-compare-ninety').click();
   assert.equal(await page.locator('.war-queue-token.is-different').count(),0);
   await page.locator('.war-queue-hand').first().screenshot({path:`test-results/${name}-war-compare-ninety.png`});

   await page.locator('#war-turn').press('Home');
   await page.locator('#war-turn').press('ArrowRight');
   assert.match(await page.locator('#war-report').textContent(), /Turn 1/);
   await page.locator('#war-turn').press('End');
   assert.match(await page.locator('#war-report').textContent(), /Turn 90.*game repeats/);
   await page.locator('.war-cycle').screenshot({path:`test-results/${name}-cycle.png`});
   await page.locator('#close-dialog').click();
   await page.locator('.open-project').waitFor({state:'hidden'});
   await page.goForward();
   await page.locator('dialog[open]').waitFor();
   assert.deepEqual(await page.locator('.open-project').evaluate(el=>[
     getComputedStyle(el).filter,getComputedStyle(el,'::after').backdropFilter||'none'
   ]),['none','none'],'project text stays crisp when the reader opens');
   await page.keyboard.press('Escape');
   await page.locator('.open-project').waitFor({state:'hidden'});
   // Native dialog close events are queued after the open attribute clears.
   await page.waitForFunction(() => !document.body.classList.contains('modal-open'));
   await page.locator('#desk-play-recording').click();
   await page.waitForFunction(()=>{const a=document.querySelector('#desk-audio');return !a.paused&&a.currentTime>0&&Number.isFinite(a.duration);});
   await page.locator('#desk-audio').evaluate(a=>{a.currentTime=40;});
   await page.waitForFunction(()=>parseFloat(document.querySelector('.desk-playhead').style.left)>45);
   assert.equal(await page.locator('.desk-listen').isVisible(),false,'native controls replace initial play button');
   await page.locator('.desk-recording').screenshot({path:`test-results/${name}-desk-playing.png`});
   await page.locator('[data-desk="cards"]').click();
   assert.equal(await page.locator('#desk-audio').evaluate(a=>a.paused),true,'leaving sound sheet pauses its recording');
   await page.locator('#desk-deal-cycle').click();
   assert.equal(await page.locator('#desk-turn').textContent(),'Turn 90 / 90');
   assert.match(await page.locator('#desk-deal-status').textContent(),/Exactly the original card order/);
   await page.screenshot({path:`test-results/${name}-desk-cards.png`});
   await page.locator('[data-desk="bits"]').click();
   await page.locator('.desk-bit-row [data-bit="14"]').click();
   assert.equal(await page.locator('#desk-address-value').textContent(),'16426');
   await page.locator('.desk-register-reset').click();
   assert.equal(await page.locator('#desk-address-value').textContent(),'42');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name}: workbench fits`);
   await page.screenshot({path:`test-results/${name}-desk-bits.png`});
   await page.locator('[data-desk="numbers"]').click();
   assert.equal(await page.locator('#desk-number-density').textContent(),'3/7');
   if(width<=680){
    for(const sheet of ['sound','cards','bits','numbers']){
     await page.locator(`[data-desk="${sheet}"]`).click();
     const positions=await page.locator(`[data-desk-panel="${sheet}"]`).evaluate(panel=>({artifact:panel.querySelector('.desk-artifact').getBoundingClientRect().top,explanation:panel.querySelector('.desk-copy').getBoundingClientRect().top,desk:document.querySelector('#desk').getBoundingClientRect().top}));
     assert.ok(positions.artifact<positions.explanation,`${name}: experiment comes before explanation`);
     assert.ok(positions.artifact-positions.desk<600,`${name}: experiment is not buried below introductory prose`);
    }
    await page.locator('[data-desk="numbers"]').click();
   }
   await page.locator('[data-residue="5"]').click();
   assert.match(await page.locator('#desk-number-explanation').textContent(),/5 and 7 are 2 apart/);
   assert.equal(await page.locator('#desk-number-status').getAttribute('data-valid'),'false');
   await page.locator('[data-desk-panel="numbers"]').screenshot({path:`test-results/${name}-numberline-conflict.png`});
   await page.locator('#desk-number-reset').click();
   assert.equal(await page.locator('#desk-number-status').getAttribute('data-valid'),'true');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name}: fourth workbench tab and numberline fit`);
   await page.locator('[data-desk-panel="numbers"]').screenshot({path:`test-results/${name}-numberline.png`});
   await page.locator('[data-desk="sound"]').click();
   await page.screenshot({path:`test-results/${name}-desk-sound.png`});
   await page.locator('.desk-rail [href="#catalogue"]').click();
   const catalogueLinks = page.locator('.catalogue-list > li > a');
   await page.locator('#file-next').click();
   assert.match(await page.locator('#result-count').innerText(), /^7–12 of /);
   assert.ok(await catalogueLinks.nth(6).isVisible());
   await page.locator('#file-prev').click();
   assert.ok(await catalogueLinks.first().isVisible());
   await page.locator('#more-projects').focus();
   await page.locator('#more-projects').press('Enter');
   assert.equal(await catalogueLinks.nth(6).evaluate(el => el === document.activeElement),true,
     `${name}: expansion continues at first new project`);
   assert.ok(await catalogueLinks.nth(6).evaluate(el => {
    const r=el.getBoundingClientRect(); return r.top>=0 && r.bottom<=innerHeight;
   }), `${name}: newly focused project is visible`);
   await page.keyboard.press('Tab');
   assert.equal(await catalogueLinks.nth(7).evaluate(el => el === document.activeElement),true,
     `${name}: Tab continues through expanded projects`);
   await page.screenshot({path:`test-results/${name}-catalogue-expanded.png`});
   await page.locator('#more-projects').click();
   await page.locator('#find-project').fill('erdos');
   assert.equal(await page.locator('#result-count').textContent(),'1 project');
   await page.locator('#find-project').fill('not-a-project');
   await page.locator('#clear-projects').click();
   assert.equal(await page.locator('#find-project').inputValue(),'');
   await page.locator('.desk-rail [href="#about"]').click();
   assert.ok(await page.locator('#about-physics').isVisible());
   assert.equal(await page.locator('.notebook-tabs [aria-current="page"]').getAttribute('href'),'#about-physics');
   assert.equal(await page.locator('#leaf-count').textContent(),'1 / 5');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name}: notebook fits page`);
   assert.equal(await page.locator('#about .favorites a').count(),4);
   await page.locator('#about').screenshot({path:`test-results/${name}-notebook.png`});
   await page.locator('#leaf-next').click();
   assert.ok(await page.locator('#about-robotics .notebook-season a').isVisible());
   assert.ok(page.url().endsWith('#about-robotics'));
   await page.locator('.notebook-tabs [href="#journal"]').click();
   const score=page.locator('#journal figcaption strong');
   assert.equal(await score.innerText(),'3 in a row');
   await page.locator('#journal input').check();
   assert.equal(await score.innerText(),'4 in a row');
   assert.ok(await page.locator('#journal use.turn').isVisible());
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name}: journal fits page`);
   await page.locator('.back-to-desk').click();
   if(await page.locator('html').getAttribute('data-view')==='shelf')await switchView(page);
   await page.locator('.object-letters').click();
   assert.equal(await page.locator('.address-links a:visible').count(),4);
   assert.equal(await page.locator('#flip-post').isVisible(),false);
   const sheetMargin=(await page.locator('.desk-reading').boundingBox()).x/2;
   await page.mouse.move(sheetMargin,120);await page.mouse.down();
   await page.mouse.move(sheetMargin,166,{steps:4});await page.mouse.up();
   assert.equal(await page.locator('#elsewhere').isVisible(),true,'dragging across the desk keeps the reader open');
   await page.mouse.click(sheetMargin,120);
   await page.locator('.desk-reading').waitFor({state:'hidden'});
   assert.equal(await page.evaluate(()=>document.activeElement.dataset.object),'letters');
   const deskDrawer=page.locator('.object-drawer');
   await deskDrawer.waitFor();
   await deskDrawer.press('Enter');
   assert.equal(await page.evaluate(()=>document.pointerLockElement),null);
   assert.equal(postLookups,0,'the network lookup waits until the postcard is picked up');
   const keepsake=page.locator('.postcat');
   await keepsake.waitFor();
   await keepsake.press('Enter');
   await page.locator('.drawer-post[open]').waitFor();
   await settle(page,'.drawer-post[open]');
   const postal=await page.locator('.post-hand').boundingBox();
   const px=postal.x+postal.width*.12,py=postal.y+postal.height*.50;
   await page.mouse.move(px,py);await page.mouse.down();
   await page.mouse.move(px+postal.width*.72,py,{steps:9});await page.mouse.up();
   assert.equal(await page.locator('.postcard-back').getAttribute('aria-hidden'),'false');
   if(name==='tablet'){
     assert.match(await page.locator('.post-location').innerText(),/ time$/);
     assert.ok(await page.locator('.post-network').isHidden());
   }else{
     await page.waitForFunction(()=>document.querySelector('.post-location').textContent==='Near Montréal, Québec, Canada');
     assert.equal(await page.locator('.post-network').innerText(),'Via Example Transit · AS64501');
   }
   assert.match(await page.locator('#post-route').innerText(),/Particle physics/);
   assert.ok(await page.locator('.postcard-back').evaluate(back =>
     back.offsetWidth <= back.parentElement.clientWidth && document.documentElement.scrollWidth <= innerWidth
   ), `${name}: postcard reverse stays on its paper and fits the viewport`);
   const downloaded = page.waitForEvent('download');
   await page.locator('#save-post').click();
   assert.equal((await downloaded).suggestedFilename(),'a-postcard-from-cinnas-desk.png');
   assert.equal(postLookups,1,'saving uses the same postmark');
   await page.locator('.return-post').click();
   assert.ok(await page.locator('.desktop-picture').isVisible());
   await page.goto(base + '/#cpu');
   await page.locator('dialog[open]').waitFor();
   await page.locator('[data-taken="true"]').click();
   assert.match(await page.locator('#prediction-result').textContent(),/Predicted not taken.*Missed/);
   assert.equal(await page.locator('#prediction-status').getAttribute('role'),'status');
   assert.equal(await page.locator('#prediction-status').getAttribute('aria-atomic'),'true');
   assert.match(await page.locator('#prediction-status').textContent(),/10.*Weakly predicts taken[\s\S]*Predicted not taken/);
   await page.locator('#reset-predictor').click();
   assert.match(await page.locator('#forecast').textContent(),/^01/);
   await page.screenshot({path:`test-results/${name}-predictor.png`,fullPage:true});
   await page.locator('#trace-next').click();
   await page.locator('#trace-next').click();
   assert.equal(await page.locator('#cpu-trace').getAttribute('data-time'),'190');
   assert.match(await page.locator('#trace-prediction').textContent(),/Predicted next: 5 · Actual next: 7/);
   await page.locator('#cpu-trace').screenshot({path:`test-results/${name}-cpu-mispredict.png`});
   await page.locator('#trace-next').click();
   assert.match(await page.locator('#trace-execute-address').textContent(),/Bubble/);
   assert.equal(await page.locator('#trace-register-d').textContent(),'0');
   await page.locator('#trace-next').click();
   assert.equal(await page.locator('#trace-next').isDisabled(),true);
   await page.locator('#trace-reset').click();
   assert.equal(await page.locator('#cpu-trace').getAttribute('data-time'),'170');
   await page.goto(base + '/#factoring');
   await page.locator('dialog[open]').waitFor();
   await page.locator('#composite').fill('30030');
   await page.getByRole('button',{name:'Factor it',exact:true}).click();
   await page.getByText('See the divisions',{exact:true}).click();
   assert.equal(await page.locator('#factor-steps li').count(),5);
   assert.match(await page.locator('#factor-ending').textContent(),/13 is prime/);
   await page.locator('#factor-form').screenshot({path:`test-results/${name}-factoring.png`});
   assert.equal(await page.locator('#factoring .research-bound math').count(),1);
   assert.ok(await page.locator('#factoring').evaluate(el=>el.scrollWidth<=el.clientWidth+1),`${name}: native factoring bound fits reader`);
   await page.locator('#factoring .research-bound').screenshot({path:`test-results/${name}-factoring-bound.png`});
   await page.goto(base + '/#conway');
   await page.locator('dialog[open]').waitFor();
   await page.evaluate(() => document.fonts.ready);
   assert.ok(await page.locator('#conway-title').evaluate(title=>title.getBoundingClientRect().top >= document.querySelector('.modal-top').getBoundingClientRect().bottom-1), `${name}: deep-linked heading clears sticky reader controls`);
   await page.screenshot({path:`test-results/${name}-rook-reader.png`});
   assert.equal(await page.locator('.rook-graph-frame').getAttribute('data-view'),'graph');
   assert.equal(await page.locator('.rook-graph-edges path').count(),18);
   assert.ok(await page.locator('.rook-graph-frame').evaluate(frame=>{
    const svg=frame.querySelector('svg'),matrix=svg.getScreenCTM();
    const nodes=[...frame.querySelectorAll('button')].map(button=>({name:button.textContent,rect:button.getBoundingClientRect()}));
    return [...svg.querySelectorAll('path')].every(path=>{
     const length=path.getTotalLength();
     for(let i=0;i<=200;i++){
      const point=path.getPointAtLength(length*i/200),x=point.x*matrix.a+point.y*matrix.c+matrix.e,y=point.x*matrix.b+point.y*matrix.d+matrix.f;
      for(const node of nodes){if(node.name===path.dataset.from||node.name===path.dataset.to)continue;
       if(Math.hypot(x-node.rect.x-node.rect.width/2,y-node.rect.y-node.rect.height/2)<=node.rect.width/2+1.2)return false;
      }
     }return true;
    });
   }),`${name}: edges clear nonendpoint vertices`);
   await page.locator('[data-rook-pair="A1,B1"]').click();
   assert.match(await page.locator('#rook-caption').textContent(), /1 shared neighbor: C1/);
   await page.locator('[data-rook-pair="A1,B2"]').click();
   assert.match(await page.locator('#rook-caption').textContent(), /2 shared neighbors: A2, B1/);
   assert.equal(await page.locator('.rook-graph-edges .is-incident').count(),8);
   await page.locator('.rook-graph-frame').screenshot({path:`test-results/${name}-rook-graph.png`});
   await page.locator('[data-rook-view="board"]').click();
   assert.equal(await page.locator('.rook-graph-edges').isVisible(),false);
   assert.equal(await page.locator('#rook-board [aria-pressed="true"]').count(),2);
   await page.locator('.rook-graph-frame').screenshot({path:`test-results/${name}-rook-board.png`});
   await page.locator('[data-rook-view="graph"]').click();
   await page.locator('#conway .toy').screenshot({path:`test-results/${name}-rook.png`});
   await page.goto(base + '/#schedule');
   await page.getByRole('heading',{name:'Schedule map',exact:true}).waitFor();
   const scheduleExample = page.locator('.schedule-example');
   assert.ok(await scheduleExample.isVisible());
   assert.equal(await scheduleExample.locator('[data-example-day]').count(),5);
   assert.match(await scheduleExample.locator('.schedule-example-scope').innerText(),/\bsample schedule\b/i);
   assert.ok(await scheduleExample.evaluate(node => node.scrollWidth <= node.clientWidth), `${name}: schedule example overflow`);
   await scheduleExample.screenshot({path:`test-results/${name}-schedule-example.png`});
   await scheduleExample.locator(".schedule-example-input").screenshot({path:`test-results/${name}-schedule-input.png`});
   await scheduleExample.locator(".schedule-example-output").screenshot({path:`test-results/${name}-schedule-output.png`});
   const missing = await page.goto(base + '/a-missing-page-for-testing');
   assert.equal(missing.status(),404);
   await page.getByRole('heading',{name:'Page not found'}).waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), `${name}: 404 overflow`);
   await page.screenshot({path:`test-results/${name}-404.png`,fullPage:true});
   const drawer = page.locator('.lost-drawer');
   assert.equal(await drawer.getByText('All projects').isVisible(), false);
   await drawer.locator('summary').press('Enter');
   await drawer.getByText('All projects').waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), `${name}: open 404 drawer overflow`);
   if (name === 'desktop' || name === 'mobile') {
    await page.screenshot({path:`test-results/${name}-404-drawer.png`,fullPage:true});
   }
   await page.getByRole('link',{name:'Browse the shelf'}).click();
   assert.equal(new URL(page.url()).pathname, '/boring/');
   await page.locator('.swiper-initialized').waitFor();
   assert.equal(await page.locator('.desktop-picture').isVisible(), false);
   await page.goto(base + '/imsa-map/?example=1');
   await page.getByRole('heading',{name:'S1 room list'}).waitFor();
   await page.evaluate(() => document.fonts.ready);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), `${name}: schedule overflow`);
   await page.screenshot({path:`test-results/${name}-schedule.png`,fullPage:true});
   const row = (period,term,room) => `${period}\t${term}\tMath\tMath\tExample\t${room}\tstart\tend`;
   const field = page.getByRole('textbox',{name:'PowerSchool schedule'});
   await field.fill('Schedule\nHeader\n' + row('2-4(A,C-D)','S1','A113') + '\n' + row('3(A)','S2','B204') + '\n' + row('1(A)','S2',''));
   await page.getByRole('button',{name:'Submit',exact:true}).click();
   await page.getByRole('heading',{name:'S2 room list'}).waitFor();
   const terms = page.locator('.schedule-results > section');
   assert.equal(await terms.count(),2);
   assert.deepEqual(await terms.nth(0).locator('h3').allTextContents(),['A day','B day','I day','C day','D day']);
   assert.deepEqual((await terms.nth(0).locator('ol').first().locator('li').allTextContents()).slice(1,4),['A113','A113','A113']);
   assert.equal((await terms.nth(1).locator('ol').first().locator('li').allTextContents())[2],'B204');
   assert.equal((await terms.nth(1).locator('ol').first().locator('li').allTextContents())[0],'Room not listed');
   if (name === 'desktop') {
    await page.setViewportSize({width:816,height:1056});
    await page.emulateMedia({media:'print'});
    assert.equal(await field.isVisible(),false,'printed room list omits pasted source');
    assert.equal(await page.getByRole('button',{name:'Submit',exact:true}).isVisible(),false);
    assert.equal(await page.locator('.schedule-days:visible').count(),2);
    const positions = await terms.nth(0).locator('.schedule-days > section').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().top));
    assert.equal(new Set(positions).size,1,'all five day cards share one print row');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'printed schedule fits the page');
    await page.screenshot({path:'test-results/schedule-print.png',fullPage:true});
    if (engineName === 'chromium') await page.pdf({path:'test-results/schedule-print.pdf',format:'Letter'});
    await page.emulateMedia({media:'screen'});
    await page.setViewportSize({width,height});
   }
   await field.fill('Schedule\nHeader\n' + row('4-2(A)','S1','A113'));
   await page.getByRole('button',{name:'Submit',exact:true}).click();
   await page.getByRole('alert').waitFor();
   assert.equal(await terms.count(),0);
   await field.fill(row('1(I)','S2','C105'));
   await page.getByRole('button',{name:'Submit',exact:true}).click();
   await page.getByRole('heading',{name:'S2 room list'}).waitFor();
   assert.equal(await page.getByRole('alert').count(),0);
   assert.deepEqual(errors,[],`${name}: uncaught browser errors`);
   await page.close();
   console.log(`${name}: layout and interactions passed`);
  });
  for (const [name,width,height] of viewports) section(`catalogue ${name}`, 4, async browser => {
   const {page,errors} = await watchedPage(browser,name,width,height);
   if (fs.existsSync(path.join(root,'solved-conjectures/index.html'))) {
    const collection = await page.goto(base + '/solved-conjectures/');
    assert.equal(collection.status(),200);
    assert.ok(await page.locator('h1').count());
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.locator('.brand img').evaluate(image=>image.complete && image.naturalWidth>0),'catalogue brand asset decodes');
    const provenanceFile = path.join(root,'solved-conjectures/catalogue-provenance.json');
    if (fs.existsSync(provenanceFile)) {
     const provenance = JSON.parse(fs.readFileSync(provenanceFile,'utf8'));
     if (provenance.mode === 'snapshot') {
      await page.locator('.catalogue-snapshot').waitFor();
      assert.ok((await page.locator('.catalogue-snapshot').textContent()).includes(provenance.rendered_source.commit.slice(0,7)));
      assert.ok((await page.title()).startsWith('Snapshot '));
      assert.ok((await page.locator('meta[name="description"]').getAttribute('content')).startsWith('Catalogue snapshot ('));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name}: snapshot notice fits viewport`);
      await page.screenshot({path:`test-results/${name}-catalogue-snapshot.png`});
      await page.goto(base + '/solved-conjectures/results/frankl-generator-families/');
      await page.evaluate(() => document.fonts.ready);
      await page.locator('.catalogue-snapshot').waitFor();
      const sourceLink=page.getByRole('link',{name:'View source',exact:true});
      assert.ok((await sourceLink.getAttribute('href')).includes('/blob/' + provenance.rendered_source.commit + '/'));
      await page.screenshot({path:`test-results/${name}-snapshot-result.png`});
     } else {
      assert.equal(await page.locator('.catalogue-snapshot').count(),0);
     }
     assert.ok(provenance.website_reader,'catalogue release identifies its website reader stylesheet');
     if(provenance.website_reader){
      await page.goto(base + '/solved-conjectures/results/haralambis-three-differences/proof/');
      await page.evaluate(()=>document.fonts.ready);
      assert.equal(await page.locator('#website-reader-style').count(),1);
      assert.ok((await page.locator('#website-reader-style').getAttribute('href')).endsWith(provenance.website_reader.asset));
      assert.ok(await page.locator('.prose').evaluate(el=>getComputedStyle(el).fontFamily.includes('Newsreader')));
      assert.ok(await page.locator('math').count()>10,'native mathematical notation remains present');
      assert.equal(await page.locator('.prose').evaluate(el=>getComputedStyle(el).color),'rgb(66, 44, 65)');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name}: proof reader fits viewport`);
      assert.ok(await page.locator('.prose p').evaluateAll(paragraphs=>paragraphs.filter(p=>p.scrollWidth>p.clientWidth+1).every(p=>{p.scrollLeft=p.scrollWidth;const reachable=p.scrollLeft>0;p.scrollLeft=0;return reachable;})), 'wide equations remain horizontally reachable, not clipped');
      if(width<=720) assert.equal(await page.locator('.article-nav ul').evaluate(el=>getComputedStyle(el).display),'flex');
      if(provenance.mode==='snapshot') assert.ok(await page.locator('.catalogue-snapshot').isVisible());
      await page.screenshot({path:`test-results/${name}-research-reader-top.png`});
      await page.locator('.prose').scrollIntoViewIfNeeded();
      await page.screenshot({path:`test-results/${name}-research-reader-body.png`});
      await page.goto(base + '/solved-conjectures/results/nonmixed-gap-packing/proof/');
      await page.evaluate(()=>document.fonts.ready);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name}: inline list equations stay within page`);
      assert.ok(await page.locator('.prose ul,.prose ol').evaluateAll(lists=>lists.filter(el=>el.scrollWidth>el.clientWidth+1).every(el=>{el.scrollLeft=el.scrollWidth;const reachable=el.scrollLeft>0;el.scrollLeft=0;return reachable;})),'wide list equations remain reachable');
     }
    }
   }
   assert.deepEqual(errors,[],`${name}: uncaught browser errors`);
   await page.close();
  }, {catalogue:true});
  // Hold both stages of a cold start so an early fallback cannot flash between paints.
  section('cold start', 3, async browser => {
  const cold=await browser.newPage({hasTouch:true,viewport:{width:1280,height:960}});
  let releaseStudio,releaseRenderer;
  const gate=new Promise(resolve=>releaseStudio=resolve);
  const renderer=new Promise(resolve=>releaseRenderer=resolve);
  await cold.route('**/studio.js?*',async route=>{await gate;await route.continue();});
  await cold.route('**/furniture.js*',async route=>{await renderer;await route.abort();});
  await cold.addInitScript(()=>{
    localStorage.setItem('desk-render-mode','illustrated');
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      if(type==='webgl2')return {getExtension:()=>({UNMASKED_RENDERER_WEBGL:1}),getParameter:()=>'SwiftShader'};
      return original.call(this,type,...args);
    };
  });
  const previews=[];
  cold.on('request',r=>{if(r.url().includes('/assets/furniture/opening-'))previews.push(r.url());});
  const rendererRequested=cold.waitForRequest('**/furniture.js*');
  await cold.goto(base,{waitUntil:'commit'});
  await cold.locator('.desk-load-status').waitFor();
  assert.ok(await cold.locator('#studio-title .desk-cover-name').isVisible(),'the desk opens on its title');
  assert.equal(await cold.locator('.furniture-canvas').evaluate(canvas=>getComputedStyle(canvas).pointerEvents),'none','the undrawn canvas leaves the title page to the pointer');
  const progress=cold.getByRole('progressbar',{name:'Loading the desk'});
  assert.equal(await progress.getAttribute('value'),'1');
  const coldFallback=cold.locator('.desk-objects,.graphics-warning');
  assert.equal(await coldFallback.evaluateAll(elements=>elements.filter(el=>el.getClientRects().length).length),0,'static desk stays hidden before deferred startup');
  releaseStudio();await rendererRequested;
  assert.equal(await cold.getByRole('button',{name:'Illustrated desk',exact:true}).count(),0);
  assert.equal(await cold.locator('.desk-start-3d').isVisible(),false,'a saved illustrated desk preference cannot prevent automatic WebGL startup');
  assert.equal(await progress.getAttribute('value'),'2');
  assert.equal(await cold.locator('.desk-corner-tools').isVisible(),false);
  const coldMenu=cold.locator('.desk-guide-toggle');
  for(const [width,height] of [[1280,960],[390,844],[844,390]]){
    await cold.setViewportSize({width,height});
    assert.equal(await cold.locator('.desk-objects a:visible').count(),0);
    await coldMenu.click();
    assert.deepEqual(await cold.locator('.desk-guide-links a:visible').evaluateAll(links=>links.map(link=>link.dataset.item)),
      ['book','file','journal','scope','plane','proof','archive']);
    await cold.locator('#desk-guide [href="#catalogue"]').click();
    await cold.locator('#catalogue:visible').waitFor();
    await cold.locator('.back-to-desk').click();
    await coldMenu.waitFor();
    assert.ok(await coldMenu.evaluate(menu=>document.activeElement===menu));
  }
  assert.deepEqual(previews,[]);
  releaseRenderer();
  await cold.locator('html[data-paper] .paper-drawer summary').click();
  await cold.locator('.desk-objects a:visible').first().waitFor();
  assert.equal(await cold.locator('.desk-load-status').isVisible(),false);
  const plane=cold.locator('.object-plane');
  await plane.focus();await cold.keyboard.press('Enter');
  await cold.locator('.open-project[open] #flyover').waitFor();
  assert.equal(await cold.locator('#reader-site').getAttribute('href'),base+'/DOPPLERGEIST/');
  await cold.keyboard.press('Escape');
  await cold.waitForFunction(()=>document.activeElement.dataset.object==='plane');
  for(const next of ['proof','archive','scope']){
    await cold.keyboard.press('Tab');
    assert.equal(await cold.evaluate(()=>document.activeElement.dataset.object),next);
  }
  await cold.close();
  });
  section('data saver', 2, async browser => {
  const saver=await browser.newPage({hasTouch:true,viewport:{width:390,height:844}});
  await saver.addInitScript(()=>Object.defineProperty(navigator,'connection',{value:{saveData:true,effectiveType:'4g'}}));
  const sceneRequests=[];
  saver.on('request',req=>{if(/\/(?:furniture\.js|vendor\/three\/)/.test(req.url()))sceneRequests.push(req.url());});
  await saver.route('**/furniture.js*',route=>route.abort());
  await saver.goto(base);
  await saver.locator('.desk-start-3d').waitFor();
  assert.equal(await saver.locator('.desk-load-status').isVisible(),false);
  assert.equal(await saver.locator('.desk-corner-tools button:visible').count(),0,'the data-saving desk has no corner controls');
  await saver.locator('[data-object="blotter"]').tap();
  await saver.getByRole('dialog',{name:'Scratch paper'}).getByRole('button',{name:'Put back'}).tap();
  await saver.locator('.object-file').tap();
  await saver.locator('#catalogue:visible').waitFor();
  await saver.locator('.back-to-desk').tap();
  assert.deepEqual(sceneRequests,[],'the data-saving desk can open projects without downloading WebGL');
  await saver.locator('.desk-start-3d').press('Enter');
  await saver.locator('html[data-paper] .shop').waitFor();
  if(!sceneRequests.some(url=>url.includes('furniture.js'))){
    assert.equal(await saver.evaluate(()=>Boolean(document.querySelector('.furniture-canvas').getContext('webgl2'))),false,
      'a browser without WebGL shows the native desk without downloading the renderer');
  }
  assert.equal(await saver.locator('.desk-start-3d').isVisible(),false);
  await saver.close();
  });
  section('no WebGL', 1, async browser => {
  const withoutWebgl=await browser.newPage({viewport:{width:1280,height:900}});
  const rendererRequests=[];
  withoutWebgl.on('request',req=>{if(/\/(?:furniture\.js|desk-stage\.js|vendor\/three\/|assets\/furniture\/workshop-light)/.test(req.url()))rendererRequests.push(req.url());});
  await withoutWebgl.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2' ? null : original.call(this,type,...args);};
  });
  await withoutWebgl.goto(base);
  await withoutWebgl.locator('html[data-paper] .swiper-initialized').waitFor();
  assert.equal(await withoutWebgl.locator('.mode-switch').getAttribute('href'),'/');
  assert.equal(await withoutWebgl.locator('.mode-switch span:visible').innerText(),'Retry 3D desk');
  assert.ok(await withoutWebgl.locator('.shelf-greeting').isVisible());
  await withoutWebgl.locator('.paper-drawer summary').click();
  await withoutWebgl.locator('.desk-objects a:visible').first().waitFor();
  assert.deepEqual(rendererRequests,[],'a browser without WebGL shows the illustrated shelf without downloading the renderer');
  await withoutWebgl.close();
  });
  // A software renderer gets the desk's simpler materials. Mask its name once so the full
  // materials, the programs they share and the list compiled ahead of the furniture run too.
  // The full desk antialiases at full resolution and eases between pointer events, which a software
  // renderer draws at about a frame a second: a smaller window and a short drag keep this pass quick.
  // With BROWSER_MESA, Chromium draws it through Mesa's software driver, which is about three times
  // faster than its own. Without that driver Chromium falls back to its own.
  section('full desk materials', 20, async browser => {
  const accelerated=await browser.newPage({viewport:{width:960,height:680}});
  const acceleratedErrors=[];
  const finePosters='/assets/furniture/room-atlas-professional-fine.webp';
  const posterRequests=[];
  accelerated.on('request',request=>{if(request.url().endsWith(finePosters))posterRequests.push(request.url());});
  accelerated.on('pageerror',e=>acceleratedErrors.push(e.message));
  // A detail that throws is put away with a console error, and the desk carries on without it.
  accelerated.on('console',message=>{if(message.type()==='error' && /desk detail/i.test(message.text()))acceleratedErrors.push(message.text());});
  await accelerated.addInitScript(()=>{
    const original=WebGL2RenderingContext.prototype.getParameter;
    WebGL2RenderingContext.prototype.getParameter=function(name){
      return name===0x9246 || name===this.RENDERER ? 'Accelerated test renderer' : original.call(this,name);
    };
  });
  await accelerated.goto(base);
  await accelerated.locator('.desktop-picture.is-rendered, .graphics-warning:visible').first().waitFor({timeout:120000});
  if(await accelerated.locator('.is-rendered').count()){
    assert.equal(await accelerated.locator('#desk-guide .graphics-warning').evaluate(el=>el.hidden),true,'the full desk does not report software rendering');
    assert.deepEqual(await accelerated.evaluate(()=>performance.getEntriesByName('desk-programs')[0].detail),{late:0,spare:0},
      'the opening view uses every program compiled ahead of the furniture, and needs no other');
    await accelerated.waitForFunction(()=>performance.getEntriesByName('desk-prepared').length>0,null,{timeout:120000});
    assert.deepEqual(posterRequests,[],'the desk needs no high-resolution wall prints at rest');
    await accelerated.locator('[data-object="plant"]').evaluate(button=>button.click());
    await accelerated.getByRole('dialog',{name:'The windowsill cutting'}).waitFor();
    await accelerated.keyboard.press('Escape');
    await accelerated.waitForFunction(()=>!document.querySelector('.object-view').open);
    // Motion draws fewer pixels without resizing the canvas: a resize stalls a frame.
    const deskCanvas=accelerated.locator('.furniture-canvas');
    const resting=await deskCanvas.evaluate(el=>{
      globalThis.__canvasSizes=new Set();
      for(const key of ['width','height']){
        const own=Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype,key);
        Object.defineProperty(el,key,{get(){return own.get.call(this);},set(v){globalThis.__canvasSizes.add(key+'='+v);own.set.call(this,v);},configurable:true});
      }
      return el.width+'x'+el.height;
    });
    await accelerated.mouse.move(480,380);await accelerated.mouse.down();
    for(let i=1;i<=8;i++)await accelerated.mouse.move(480-i*24,380);
    await accelerated.mouse.up();
    await accelerated.waitForTimeout(400);
    assert.deepEqual(await accelerated.evaluate(()=>[...globalThis.__canvasSizes]),[],'turning the view keeps the canvas size');
    await accelerated.waitForFunction(path=>performance.getEntriesByType('resource').some(r=>r.name.endsWith(path)),finePosters);
    assert.equal(posterRequests.length,1,'turning starts one download of the sharper wall prints');
    assert.equal(await deskCanvas.evaluate(el=>el.width+'x'+el.height),resting);
    // A drag that starts on the bare hutch back names no part; the details must let it pass.
    await accelerated.locator('[data-object="desk-calendar"]').waitFor({state:'attached',timeout:120000});
    await accelerated.mouse.move(620,250);await accelerated.mouse.down();
    for(let i=1;i<=3;i++)await accelerated.mouse.move(620-i*24,250);
    await accelerated.mouse.up();
    await accelerated.waitForTimeout(400);
  }
  assert.deepEqual(acceleratedErrors,[]);
  await accelerated.close();
  }, process.env.BROWSER_MESA && engineName === 'chromium' ? {
   args:['--use-gl=angle','--use-angle=gl-egl','--ignore-gpu-blocklist','--disable-gpu-compositing'],
   env:{...process.env,EGL_PLATFORM:'surfaceless',LIBGL_ALWAYS_SOFTWARE:'1'},
  } : {});
  section('late photos', 2, async browser => {
  const photos=await browser.newPage();
  let releasePhoto;
  const pending=new Promise(resolve=>releasePhoto=resolve);
  await photos.route('**/assets/prints/conway.webp',async route=>{await pending;await route.continue();});
  await photos.goto(base,{waitUntil:'domcontentloaded'});
  const held=photos.locator('.pickup .photo-front img');
  async function pickPrint(id){
    await photos.locator('[data-object="'+id+'"]').evaluate(button=>button.click());
    await photos.locator('.pickup[open]').waitFor();
  }
  await pickPrint('robot-photo');
  await photos.waitForFunction(()=>document.querySelector('.photo-front img')?.naturalWidth===1440);
  await photos.locator('.put-down').click();
  await pickPrint('conway-print');
  await held.evaluate(img=>img.decode());
  assert.ok((await held.getAttribute('src')).endsWith('/furniture/prints/conway.webp'),'the second print has its own preview while its full image is pending');
  await photos.locator('.put-down').click();
  await pickPrint('flyover-print');
  const graphResponse=photos.waitForResponse('**/assets/prints/conway.webp');
  releasePhoto();await (await graphResponse).finished();
  await photos.waitForFunction(()=>document.querySelector('.photo-front img')?.naturalWidth===840);
  assert.ok((await held.getAttribute('src')).endsWith('/prints/flyover.webp'),'a late download cannot replace the active selection');
  await photos.locator('.put-down').click();
  await pickPrint('conway-print');
  const reverse=photos.locator('.photo-back');
  for(let turn=0;turn<12;turn++)await photos.keyboard.press('ArrowRight');
  assert.equal(await reverse.getAttribute('aria-hidden'),'false');
  assert.equal(await reverse.locator('.thread-diagram').count(),0,'a normal look at the back has no cue');
  for(let turn=0;turn<3;turn++)await photos.keyboard.press('ArrowRight');
  await reverse.locator('.thread-diagram').waitFor();
  assert.equal(await reverse.locator('.thread-diagram polygon').count(),7);
  await photos.close();
  });
  section('mouse on the shelf', 14, async browser => {
  const shelfMouse=await browser.newPage({viewport:{width:1280,height:850}});
  await shelfMouse.addInitScript(()=>{
    const getContext=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...rest){
      return type.includes('webgl') ? null : getContext.call(this,type,...rest);
    };
  });
  await shelfMouse.goto(base+'/#projects');
  assert.equal(new URL(shelfMouse.url()).pathname, '/boring/');
  const centerPrint=shelfMouse.locator('.swiper-slide-active .print');
  await centerPrint.scrollIntoViewIfNeeded();
  const paper=await centerPrint.boundingBox();
  await centerPrint.hover();
  await shelfMouse.waitForTimeout(250);
  assert.deepEqual(await centerPrint.boundingBox(),paper,'hover leaves the centered print in place');
  const neighbor=shelfMouse.locator('.swiper-slide-next .print');
  const target=await neighbor.getAttribute('data-project');
  const sidePrint=await neighbor.boundingBox();
  await shelfMouse.mouse.move(sidePrint.x+sidePrint.width/2,sidePrint.y+sidePrint.height/2);
  await shelfMouse.waitForFunction(project=>{
    const shelf=document.querySelector('.swiper').swiper;
    return shelf.slides[shelf.activeIndex].querySelector('.print').dataset.project===project &&
      Math.abs(shelf.translate+shelf.slidesGrid[shelf.activeIndex])<1.2;
  },target);
  await shelfMouse.waitForTimeout(200);
  assert.equal(await centerPrint.getAttribute('data-project'),target,'hover settles on the intended side print');
  assert.equal(await shelfMouse.locator('dialog[open]').count(),0,'hover does not open the reader');
  await shelfMouse.locator('#prev').click();
  await shelfMouse.waitForFunction(()=>!document.querySelector('.swiper').swiper.animating&&
    document.querySelector('.swiper-slide-active .print').dataset.project==='flyover');
  await centerPrint.scrollIntoViewIfNeeded();
  const dragPaper=await centerPrint.boundingBox();
  const row=Math.round(dragPaper.y+dragPaper.height/2);
  await shelfMouse.mouse.move(930,row);
  await shelfMouse.mouse.down();
  await shelfMouse.mouse.move(260,row,{steps:18});
  await shelfMouse.mouse.up();
  assert.notEqual(await centerPrint.getAttribute('data-project'),'flyover','mouse drag moves through the shelf');
  assert.equal(await shelfMouse.locator('dialog[open]').count(),0,'releasing a drag keeps the reader closed');
  assert.equal(await shelfMouse.locator('.furniture-canvas, link[href^="/pixelation.css"], style[data-desk-filter]').count(),0,
    'Boring mode ships neither a desk canvas nor its pixel filter');
  await switchView(shelfMouse);
  await shelfMouse.locator('html[data-paper] .paper-drawer summary').click();
  const pickup=shelfMouse.locator('.pickup');
  for(const [object,caption] of [['robot-photo','Before the bumpers'],['flyover-print','pitch drops'],['conway-print','fourteen neighbors'],['pinboard','pitch drops'],['factoring-print','robotics team number'],['cpu-print','A register'],['schedule-print','Room numbers'],['conjectures-print','90 turns']]){
    await shelfMouse.locator('[data-object="'+object+'"]').click();
    const hand=pickup.locator('.photo-hand'),print=pickup.locator('.photo-print'),back=pickup.locator('.photo-back');
    await pickup.locator('.photo-front img').evaluate(img=>img.decode());
    assert.equal(await back.getAttribute('aria-hidden'),'true');
    await settle(shelfMouse,'.pickup[open]');
    const box=await print.boundingBox(),x=box.x+box.width*.10,y=box.y+box.height*.52;
    await shelfMouse.mouse.move(x,y);await shelfMouse.mouse.down();
    await shelfMouse.mouse.move(x+box.width*.17,y-6,{steps:3});
    const angle=await print.evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).m11);
    assert.ok(angle>.1 && angle<.99,'the paper follows a partial drag before turning over');
    await shelfMouse.mouse.move(x+box.width*.75,y,{steps:8});await shelfMouse.mouse.up();
    assert.equal(await back.getAttribute('aria-hidden'),'false');
    assert.ok((await back.innerText()).includes(caption));
    if(await back.locator('img').count())await back.locator('img').evaluate(img=>img.decode());
    if(object==='robot-photo'){
     for(let i=0;i<3;i++)await hand.press('ArrowRight');
     for(let i=0;i<3;i++)await hand.press('ArrowLeft');
     const pair=back.locator('.build-comparison');
     const contact=await pair.boundingBox();
     const y=contact.y+contact.height/2;
     await shelfMouse.mouse.move(contact.x+contact.width*.2,y);
     await shelfMouse.mouse.down();
     await shelfMouse.mouse.move(contact.x+contact.width*.8,y,{steps:5});
     await shelfMouse.mouse.up();
     assert.match(await pair.locator('svg').first().getAttribute('aria-label'),/12\.6 V/);
     assert.match(await pair.locator('svg').last().getAttribute('aria-label'),/green and yellow wires/);
    }
    for(let i=0;i<8;i++)await hand.press('ArrowLeft');
    assert.equal(await back.getAttribute('aria-hidden'),'true','arrow keys turn the same sheet');
    await shelfMouse.mouse.click(5,5);
    await pickup.waitFor({state:'hidden'});
  }
  // Include the instrument cable and open flap in the clearance test at every degree of travel.
  const clearance=await shelfMouse.evaluate(async()=>{
    const T=await import('/vendor/three/three.module.min.js');
    const {furnish}=await import('/desk-model.js');
    const {shelfInspection}=await import('/shelf-inspection.js');
    const layouts=await Promise.all([false,true].map(async narrow=>{
      const model=await furnish(narrow,()=>{});
      const props=[...model.roomProps];
      const missingActions=props.filter(([,item])=>!shelfInspection(item.preview.clone(true))?.primary).map(([id])=>id);
      const overlaps=[];
      for(let index=0;index<props.length;index++){
        const [id,{bounds}]=props[index];
        for(const [neighbor,{bounds:other}] of props.slice(index+1)){
          if(['x','y','z'].every(axis=>Math.min(bounds.max[axis],other.max[axis])-
            Math.max(bounds.min[axis],other.min[axis])>.008))overlaps.push([id,neighbor]);
        }
      }
      const scope=new T.Box3().setFromObject(model.targets.get('scope').root,true);
      let flapClearsScope=true;
      for(let step=0;step<=70;step++){
        model.flap.rotation.x=-step*Math.PI/180;
        if(new T.Box3().setFromObject(model.flap,true).intersectsBox(scope)){
          flapClearsScope=false;break;
        }
      }
      return {propCount:props.length,flapClearsScope,overlaps,missingActions};
    }));
    const thinned=await furnish(false,()=>{},{performanceMode:true});
    return {layouts,thinnedPropCount:thinned.roomProps.size};
  });
  for(const layout of clearance.layouts){
    assert.equal(layout.flapClearsScope,true,'folder clears the entire oscilloscope');
    assert.equal(layout.propCount,100,'the room displays all hundred small props in normal mode');
    assert.deepEqual(layout.overlaps,[],'shuffled props have clearance in both layouts');
    assert.deepEqual(layout.missingActions,[],'every shelf prop has a working inspection control');
  }
  assert.equal(clearance.thinnedPropCount,49,'performance mode keeps the thinned selection of small props');
  await shelfMouse.locator('[data-object="robot-photo"]').click();
  await pickup.locator('.photo-link').click();
  await shelfMouse.locator('#about-robotics:visible').waitFor();
  assert.equal(await shelfMouse.locator('.desk-overview').evaluate(el=>el.inert),true);
  await shelfMouse.locator('.back-to-desk').click();
  assert.equal(await shelfMouse.evaluate(()=>document.activeElement.dataset.object),'robot-photo');
  await shelfMouse.locator('[data-object="rose-pencil"]').click();
  assert.equal(await pickup.locator('[data-lead="rose"]').getAttribute('aria-pressed'),'true');
  await settle(shelfMouse,'.pickup[open]');
  const pad=await pickup.locator('.sketch-paper').boundingBox();
  await shelfMouse.mouse.move(pad.x+35,pad.y+35);await shelfMouse.mouse.down();
  await shelfMouse.mouse.move(pad.x+85,pad.y+70,{steps:4});await shelfMouse.mouse.up();
  assert.equal(await pickup.locator('.sketch-paper path').count(),1);
  await shelfMouse.keyboard.press('Escape');
  await shelfMouse.locator('[data-object="blotter"]').click();
  await pickup.locator('.stamp-sketch').click();await pickup.locator('.undo-sketch').click();
  assert.equal(await pickup.locator('.sketch-paper path').count(),1,'putting down a pencil preserves the drawing');
  await pickup.locator('.undo-sketch').click();
  assert.equal(await pickup.locator('.undo-sketch').isDisabled(),true);
  await pickup.locator('.put-down').click();
  await shelfMouse.locator('.object-file').click();
  await shelfMouse.locator('#catalogue:visible').waitFor();
  await shelfMouse.goto(base+'/#elsewhere');
  await shelfMouse.evaluate(()=>sessionStorage.setItem('cinna-postcard',JSON.stringify(['catalogue','desk','flyover','conjectures'])));
  await shelfMouse.reload();
  assert.equal(await shelfMouse.locator('.drawer-post').isVisible(),false);
  await shelfMouse.locator('.back-to-desk').click();
  await shelfMouse.locator('html[data-paper] .paper-drawer summary').click();
  await shelfMouse.locator('[data-object="drawer"]').click();
  await shelfMouse.locator('[data-object="keepsake"]').click();
  const postalHand=shelfMouse.locator('.post-hand');
  for(let i=0;i<12;i++)await postalHand.press('ArrowRight');
  assert.equal(await shelfMouse.locator('.postcard-back').getAttribute('aria-hidden'),'false');
  assert.deepEqual(await shelfMouse.locator('#post-route li').allTextContents(),
    ['Projects','Experiments','DOPPLERGEIST','Solved conjectures','Letters'],
    'saved visits use the project titles on the postcard');
  await shelfMouse.close();
  });

  // Playwright exposes real touch-drag injection through Chromium's CDP only.
  // Every project reader exposes its live site before any scrolling.
  const destinations = {
   conjectures:'/solved-conjectures/',flyover:'/DOPPLERGEIST/',cpu:'/projects/hack-cpu/',
   factoring:'/projects/integer-factoring/',conway:'/projects/conway-99/',schedule:'/imsa-map/'
  };
  for(const width of [320, 1280]) section(`project sites ${width}`, 1, async browser => {
   const reader=await browser.newPage({viewport:{width,height:650},reducedMotion:'reduce'});
   await reader.goto(base+'/#conjectures');
   for(let step=0;step<6;step++) {
    const button=reader.locator('.open-project[open] .project-site:visible');
    const id=await reader.locator('#detail-slot article').getAttribute('id');
    assert.equal(await button.evaluate(el=>el.pathname),destinations[id]);
    assert.match(await reader.locator('#detail-slot .project-source').getAttribute('href'),/^https:\/\/github\.com\/1337isnot1337\//);
    assert.ok(await button.evaluate(el=>{
     const r=el.getBoundingClientRect();
     return el.closest('dialog').scrollTop===0 && r.top>=0 && r.bottom<=innerHeight && r.height>=44
       && el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
    }), id+' site is immediately available at '+width+'px');
    await reader.locator('#next-detail').click();
   }
   await reader.close();
  });
  section('desk links', 1, async browser => {
  const linkedDesk=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  for(const [id,name] of [['desk-sound','sound'],['desk-war','cards'],['desk-bits','bits'],['desk-numbers','numbers']]){
   await linkedDesk.goto(base+'/#'+id);
   await linkedDesk.locator('.desk-ready').waitFor();
   assert.equal(await linkedDesk.locator(`[data-desk="${name}"]`).getAttribute('aria-pressed'),'true');
   assert.ok(await linkedDesk.locator('#'+id).isVisible());
   assert.equal(await linkedDesk.locator('#desk-audio').getAttribute('src'),null);
   assert.equal(await linkedDesk.locator('dialog[open]').count(),0);
  }
  await linkedDesk.locator('[data-desk="cards"]').click();
  assert.ok(linkedDesk.url().endsWith('#desk-war'));
  await linkedDesk.locator('[data-desk="bits"]').click();
  await linkedDesk.goBack();
  await linkedDesk.waitForFunction(()=>document.querySelector('[data-desk="cards"]').getAttribute('aria-pressed')==='true');
  await linkedDesk.goBack();
  await linkedDesk.waitForFunction(()=>document.querySelector('[data-desk="numbers"]').getAttribute('aria-pressed')==='true');
  await linkedDesk.goForward();
  await linkedDesk.locator('#desk-war .desk-project').click();
  await linkedDesk.locator('dialog[open] #conjectures').waitFor();
  await linkedDesk.locator('#close-dialog').click();
  await linkedDesk.waitForFunction(()=>!document.querySelector('.open-project').open);
  assert.ok(linkedDesk.url().endsWith('#desk-war'));
  assert.ok(await linkedDesk.locator('#desk-war').isVisible());
  await linkedDesk.reload();
  assert.equal(await linkedDesk.locator('[data-desk="cards"]').getAttribute('aria-pressed'),'true');
  await linkedDesk.screenshot({path:'test-results/direct-desk-link.png'});
  await linkedDesk.close();
  console.log('desk links: direct loads, reloads, history and reader return passed');
  });

  if (engineName === 'chromium') {
  section('sound recovery', 1, async browser => {
  const soundRecovery = await browser.newPage();
  await soundRecovery.route('**/assets/livermore.mp3',route=>route.abort());
  await soundRecovery.goto(base+'/#desk');
  await soundRecovery.locator('#desk-play-recording').click();
  await soundRecovery.locator('#desk-audio-status').waitFor({state:'visible'});
  assert.match(await soundRecovery.locator('#desk-audio-status').textContent(),/Try again/);
  await soundRecovery.unroute('**/assets/livermore.mp3');
  await soundRecovery.locator('#desk-play-recording').click();
  await soundRecovery.waitForFunction(()=>{const a=document.querySelector('#desk-audio');return !a.paused&&a.currentTime>0;});
  assert.equal(await soundRecovery.locator('#desk-audio-status').isVisible(),false);
  await soundRecovery.locator('.desk-sound .desk-project').click();
  await soundRecovery.locator('dialog[open]').waitFor();
  assert.equal(await soundRecovery.locator('#desk-audio').evaluate(a=>a.paused),true,'opening recording notes stops the inline player');
  await soundRecovery.close();
  });
  section('sound history', 1, async browser => {
  const historySound = await browser.newPage();
  await historySound.goto(base+'/#desk');
  await historySound.locator('[data-desk-panel="sound"] .desk-project').click();
  await historySound.locator('dialog[open]').waitFor();
  await historySound.locator('#close-dialog').click();
  await historySound.locator('.open-project').waitFor({state:'hidden'});
  await historySound.locator('#desk-play-recording').click();
  await historySound.waitForFunction(()=>!document.querySelector('#desk-audio').paused);
  await historySound.goForward();
  await historySound.locator('dialog[open]').waitFor();
  assert.equal(await historySound.locator('#desk-audio').evaluate(a=>a.paused),true,'history opening a reader pauses inline audio');
  await historySound.close();
  });
  // Printing an open reader must not superimpose it on the underlying shelf.
  section('printed readers', 4, async browser => {
  const printable = await browser.newPage({viewport:{width:900,height:800}});
  for (const [project,printWidth] of [...['conway','conjectures','flyover','factoring','cpu','schedule'].map(id=>[id,900]),['cpu',390]]) {
   await printable.setViewportSize({width:printWidth,height:800});
   await printable.goto(base + '/#' + project);
   await printable.locator('dialog[open]').waitFor();
   await printable.locator('dialog .outbound').focus();
   await printable.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
   await printable.emulateMedia({media:'print'});
   assert.equal(await printable.locator('body > main').isVisible(),false,'printed reader omits background page');
   assert.equal(await printable.locator('.modal-top').isVisible(),false,'printed reader omits navigation');
   assert.ok(await printable.locator('.open-project').evaluate(el=>{
    const style=getComputedStyle(el);
    return style.animationName==='none' && style.opacity==='1' && style.transform==='none';
   }),`${project}: printing cannot catch the opening fade`);
   assert.ok(await printable.locator('.open-project').evaluate(el=>el.scrollHeight<=el.clientHeight+1),`${project}: print reader is not clipped`);
   if (engineName === 'chromium') await printable.pdf({path:`test-results/project-${project}-${printWidth}-print.pdf`,format:'Letter'});
   await printable.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
   await printable.emulateMedia({media:'screen'});
   assert.equal(await printable.locator('.open-project').evaluate(el=>el.matches(':modal')),true,'reader returns to modal after printing');
   assert.equal(await printable.locator('dialog .outbound').evaluate(el=>el===document.activeElement),true,'printing preserves reader focus');
   if(printWidth===390) {
    await settle(printable,'.open-project[open]');
    const restored=await printable.locator('.open-project').boundingBox();
    assert.ok(Math.abs(restored.width-390)<1 && restored.y>=32 && Math.abs(restored.y+restored.height-800)<1,'phone reader restores the visible desk margin after printing');
   }
  }
  await printable.close();
  });
  section('touch', 9, async browser => {
  const touch = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2,reducedMotion:'no-preference'});
  const touchErrors=[];
  touch.on('pageerror',error=>touchErrors.push(error.message));
  await touch.goto(base+'/#projects');
  await touch.locator('.swiper-initialized').waitFor();
  const cdp=await touch.context().newCDPSession(touch);
  const box=await touch.locator('.swiper').boundingBox();
  const y=Math.round(box.y+box.height*.45);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:310,y,id:1}]});
  for(let step=1;step<=8;step++) {
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:310-step*30,y,id:1}]});
    await new Promise(resolve=>setTimeout(resolve,40));
  }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await touch.waitForFunction(()=>document.querySelector('#open-print').dataset.project!=='flyover');
  assert.equal(await touch.locator('dialog[open]').count(),0,'swiping must not open a print');
  await touch.screenshot({path:'test-results/touch-shelf.png',fullPage:true});
  const touchedProject=await touch.locator('#open-print').getAttribute('data-project');
  await touch.locator('#open-print').tap();
  const deskPanel={flyover:'sound',conjectures:'cards',cpu:'bits'}[touchedProject];
  if(deskPanel){
    await touch.waitForFunction(name=>document.querySelector(`[data-desk="${name}"]`).getAttribute('aria-pressed')==='true',deskPanel);
    assert.equal(await touch.locator('dialog[open]').count(),0);
    await touch.locator(`[data-desk-panel="${deskPanel}"] .desk-project`).tap();
  }
  await touch.locator('dialog[open]').waitFor();
  await settle(touch,'.open-project[open]');
  async function swipeLeft(level){
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:310,y:level,id:1}]});
    for(let step=1;step<=6;step++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:310-step*35,y:level,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  const firstProject=await touch.locator('.open-project').getAttribute('aria-labelledby');
  const words=await touch.locator('#detail-slot .detail-heading').boundingBox();
  const level=Math.round(words.y+words.height/2);
  await swipeLeft(level);
  await touch.waitForFunction(id=>document.querySelector('.open-project').getAttribute('aria-labelledby')!==id,firstProject);
  assert.equal(await touch.locator('dialog[open]').count(),1,'a swipe turns the page and keeps the reader open');
  // The next tap counts at once: a turned page must not leave a fling running that swallows it.
  assert.deepEqual(touchErrors,[]);
  await touch.locator('#close-dialog').tap();
  await touch.waitForFunction(()=>!document.body.classList.contains('modal-open'));
  await touch.goto(base+'/boring/#conway');
  await touch.locator('.open-project[open]').waitFor();
  await assertLowersInPlace(touch,'.open-project');
  await touch.goto(base+'/boring/#conway');
  await touch.locator('.open-project[open]').waitFor();
  await settle(touch,'.open-project');
  const topBar=await touch.locator('.modal-top').boundingBox();
  const grip={x:topBar.x+topBar.width/2,y:topBar.y+topBar.height/2,id:1};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[grip]});
  for(let step=1;step<=6;step++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...grip,y:grip.y+step*30}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await touch.waitForFunction(()=>!document.querySelector('.open-project').open);
  assert.equal(await touch.locator('.open-project').evaluate(sheet=>sheet.style.transform),'','a pulled reader leaves nothing behind');
  // Chromium can run a hidden fling after a quick sideways drag and drop the next tap.
  for(const [address,toy] of [['#desk-sound','.desk-spectrum'],['#desk-war','.desk-playing-cards > div']]){
    await touch.goto('about:blank');
    await touch.goto(base+'/boring/'+address);
    await touch.locator(toy).first().scrollIntoViewIfNeeded();
    const drag=await touch.locator(toy).first().boundingBox(),y=Math.round(drag.y+drag.height/2);
    await touch.evaluate(()=>{window.taps=0;addEventListener('click',event=>{window.taps++;event.preventDefault();event.stopImmediatePropagation();},true);});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:drag.x+drag.width*.8,y,id:1}]});
    for(let step=1;step<=6;step++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:drag.x+drag.width*(.8-step*.1),y,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await touch.evaluate(()=>{window.taps=0;});
    await touch.touchscreen.tap(195,Math.max(8,drag.y-30));
    await touch.waitForFunction(()=>window.taps===1,null,{timeout:3000});
  }
  // Leave the page whose clicks were only counted.
  await touch.goto('about:blank');
  await touch.goto(base+'/boring/#about');
  const story=touch.locator('#physics-story-title');
  await story.scrollIntoViewIfNeeded();
  const line=await story.boundingBox();
  await swipeLeft(Math.round(line.y+line.height/2));
  await touch.locator('#about-robotics').waitFor();
  assert.ok(touch.url().endsWith('#about-robotics'),'a swipe turns the notebook page');
  assert.equal(await story.isVisible(),false);
  await touch.goto(base);
  await enterDeskRoom(touch);
  const pen=await touch.locator('[data-object="pencil"]').boundingBox();
  await touch.touchscreen.tap(pen.x+pen.width/2,pen.y+pen.height/2);
  if(await touch.locator('.object-view').isVisible())await touch.locator('.use-object').tap();
  await settle(touch,'.pickup[open]');
  const sheet=await touch.locator('.pickup[open] .sketch-paper').boundingBox();
  const strokeStart={x:sheet.x+35,y:sheet.y+36,id:1};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[strokeStart]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...strokeStart,x:strokeStart.x+36,y:strokeStart.y+18}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.equal(await touch.locator('.sketch-paper path').count(),1);
  await touch.locator('.pickup .put-down').tap();
  await touch.locator('.pickup').waitFor({state:'hidden'});
  await touch.locator('[data-object="robot-photo"]').focus();
  await touch.keyboard.press('Enter');
  await settle(touch,'.pickup[open]');
  const photo=await touch.locator('.photo-print').boundingBox();
  const finger={x:photo.x+photo.width*.12,y:photo.y+photo.height*.5,id:1};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[finger]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...finger,x:finger.x+photo.width*.7}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.equal(await touch.locator('.photo-back').getAttribute('aria-hidden'),'false','touch turns the print');
  await assertLowersInPlace(touch,'.pickup');
  await touch.locator('.pickup').waitFor({state:'hidden'});
  await touch.close();
  console.log('touch-enabled mobile: swipe, momentum and deliberate tap passed');
  });
  section('research notes', 1, async browser => {
  const notes=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await notes.goto(base+'/research-notes/');
  // The checked-in page is a short stand-in. The published one is generated and has the filter.
  if(await notes.locator('.notes-tools').count()){
    const all=await notes.locator('.notes-list li:visible').count();
    await notes.locator('.notes-tools [type=search]').fill('lean');
    const some=await notes.locator('.notes-list li:visible').count();
    assert.ok(some>0 && some<all,'the notes filter narrows the list');
    assert.ok(await notes.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),'research notes overflow');
    await notes.screenshot({path:'test-results/research-notes-filter.png'});
  }
  await notes.close();
  }, {catalogue:true});
  } else console.log(`${engineName}: native touch-drag injection and PDF export not exercised`);

  // WCAG text-spacing overrides: content may grow vertically, never disappear.
  section('text spacing', 2, async browser => {
  const spaced = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await spaced.goto(base);
  await spaced.addStyleTag({content:`
    * {line-height:1.5 !important;letter-spacing:.12em !important;word-spacing:.16em !important;}
    p {margin-bottom:2em !important;}
  `});
  assert.ok(await spaced.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), 'text spacing: homepage overflow');
  await spaced.screenshot({path:'test-results/text-spacing-home.png',fullPage:true});
  for (const id of ['conjectures','flyover','factoring','cpu','schedule','conway']) {
    await spaced.evaluate(id=>{location.hash=id;},id);
    await spaced.locator('dialog[open]').waitFor();
    await spaced.locator(`dialog #${id}`).waitFor();
    assert.ok(await spaced.locator('.open-project').evaluate(el=>el.scrollWidth <= el.clientWidth+1), `text spacing: ${id} reader overflow`);
    assert.ok(await spaced.locator('.turn-prints').evaluate(el=>{
      const [previous,count,next]=[...el.children].map(node=>node.getBoundingClientRect());
      return previous.width>=40 && next.width>=40 && count.left-previous.right>=7 && next.left-count.right>=7;
    }), 'reader arrows retain room for focus rings and page counter');
    await spaced.locator('#close-dialog').focus();
    await spaced.keyboard.press('Tab');
    assert.ok(await spaced.evaluate(()=>document.querySelector('.open-project').contains(document.activeElement)), 'keyboard focus must remain in modal');
  }
  await spaced.screenshot({path:'test-results/text-spacing-reader.png',fullPage:true});
  await spaced.close();
  console.log('increased text spacing: all project readers reflow without horizontal overflow');
  });

  section('no JavaScript', 2, async browser => {
  const plain = await browser.newPage({viewport:{width:390,height:844},javaScriptEnabled:false});
  await plain.goto(base);
  assert.ok(await plain.locator('noscript .graphics-warning').isVisible());
  await plain.locator('#desk-map summary').click();
  assert.ok(await plain.locator('#desk-map .desk-map-links a').first().isVisible());
  assert.match(await plain.locator('#desk-map').textContent(),/inconclusive/);
  assert.equal(await plain.locator('#desk-map-image img').count(),0);
  await plain.locator('#desk-map summary').click();
  await plain.locator('.firmware-note summary').click();
  assert.ok(await plain.locator('.firmware-order').isVisible());
  assert.match(await plain.locator('.firmware-limit').textContent(),/didn’t flash the BIOS/);
  await plain.locator('.firmware-note summary').click();
  await plain.locator('.incident-note summary').click();
  assert.ok(await plain.locator('.incident-ledger').isVisible());
  assert.match(await plain.locator('.incident-scope').textContent(),/proposal.only/);
  await plain.locator('.incident-note summary').click();
  assert.equal(await plain.locator('.catalogue-list li:visible').count(),31);
  assert.equal(await plain.locator('.project-details .detail:visible').count(),6);
  assert.equal(await plain.locator('.shelf-controls').isVisible(),false);
  assert.equal(await plain.locator('#factor-form').isVisible(),false);
  await plain.locator('.index summary').click();
  await plain.locator('.index a[data-project="conway"]').click();
  await plain.locator('#conway-title').waitFor();
  assert.ok(plain.url().endsWith('#conway'));
  await plain.locator('#conway').screenshot({path:'test-results/no-script-reading.png'});
  await plain.goto(base + '/#schedule');
  assert.ok(await plain.locator('.schedule-example').isVisible(),'the synthetic schedule preview works without JavaScript');
  await plain.goto(base + '/#cpu');
  assert.equal(await plain.locator('#cpu-trace').getAttribute('data-time'),'190');
  assert.ok(await plain.locator('#cpu-trace').isVisible(),'static processor trace remains visible without JavaScript');
  assert.equal(await plain.locator('.trace-controls').isVisible(),false);
  assert.match(await plain.locator('#trace-summary').textContent(),/195 ns/);
  await plain.goto(base + '/#flyover');
  // Navigation waits for load; direct evaluation also works with Firefox's disabled-JS context.
  assert.ok(await plain.locator('#flyover .spectrum img').evaluateAll(images=>images.some(image=>!image.hidden && image.naturalWidth>0)), 'no-script spectrogram is loaded');
  assert.equal(await plain.locator('#flyover .spectrum img:visible').count(),1);
  assert.equal(await plain.locator('#flyover audio:visible').count(),1);
  assert.ok((await plain.locator('#flyover audio:visible').getAttribute('src')).endsWith('livermore.mp3'));
  await plain.locator('#flyover .player').screenshot({path:'test-results/no-script-flyover.png'});
  await plain.goto(base+'/#desk-numbers');
  assert.ok(await plain.locator('#desk-numbers').isVisible());
  assert.equal(await plain.locator('#desk-numbers .desk-permalink').getAttribute('href'),'#desk-numbers');
  await plain.goto(base+'/boring/');
  assert.ok(await plain.locator('#projects').isVisible());
  assert.equal(await plain.locator('.desktop-picture').isVisible(), false);
  assert.equal(await plain.locator('.mode-switch').getAttribute('href'), '/');
  await plain.close();
  console.log('no JavaScript: catalogue and project reading passed');
  });

  section('no graph script', 1, async browser => {
  const graphFallback=await browser.newPage({viewport:{width:320,height:740},reducedMotion:'reduce'});
  await graphFallback.route('**/rook-graph.js*',route=>route.abort());
  await graphFallback.goto(base+'/#conway');
  await graphFallback.locator('dialog[open]').waitFor();
  assert.equal(await graphFallback.locator('.rook-view-controls').isVisible(),false);
  assert.equal(await graphFallback.locator('#rook-board button').count(),9);
  await graphFallback.locator('#rook-board button').first().click();
  assert.equal(await graphFallback.locator('#rook-board .neighbor').count(),4);
  await graphFallback.close();
  });
  section('no carousel', 1, async browser => {
  const fallback = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await fallback.route('**/swiper-bundle.min.js',route=>route.abort());
  const fallbackErrors=[];
  fallback.on('pageerror',error=>fallbackErrors.push(error.message));
  await fallback.goto(base + '/#factoring');
  await fallback.locator('dialog[open]').waitFor();
  await fallback.locator('#composite').fill('221');
  await fallback.getByRole('button',{name:'Factor it',exact:true}).click();
  assert.equal(await fallback.locator('#factors').textContent(),'221 = 13 × 17');
  await fallback.locator('#close-dialog').click();
  await fallback.waitForFunction(()=>!document.body.classList.contains('modal-open'));
  assert.equal(await fallback.locator('.shelf-controls').isVisible(),false);
  assert.equal(await fallback.locator('.swiper-initialized').count(),0);
  assert.deepEqual(fallbackErrors,[]);
  await fallback.screenshot({path:'test-results/no-carousel-library.png',fullPage:true});
  await fallback.close();
  console.log('missing carousel library: native shelf and experiments passed');
  });

  section('no workbench', 1, async browser => {
  const noDesk=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await noDesk.route('**/workbench.js*',route=>route.abort());
  await noDesk.goto(base+'/#desk');
  assert.equal(await noDesk.locator('.desk-tabs').isVisible(),false);
  assert.equal(await noDesk.locator('[data-desk-panel]:visible').count(),4);
  assert.equal(await noDesk.locator('#open-print').textContent(),'Listen to a flyover');
  await switchView(noDesk);
  await noDesk.locator('#open-print').click();
  await noDesk.locator('dialog[open] #flyover').waitFor();
  await noDesk.close();
  console.log('missing workbench enhancement: original shelf reader remains available');
  });

  section('no shelf script', 1, async browser => {
  const reading = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await reading.route('**/shelf.js*',route=>route.abort());
  const readingErrors=[];
  reading.on('pageerror',error=>readingErrors.push(error.message));
  await reading.goto(base + '/#flyover');
  await reading.locator('html.script-unavailable').waitFor();
  assert.equal(await reading.locator('.shelf-heading p').textContent(),'The shelf didn’t load. The project notes are still here.');
  assert.equal(await reading.locator('.project-details .detail:visible').count(),6);
  assert.equal(await reading.locator('.shelf-controls').isVisible(),false);
  assert.equal(await reading.locator('#factor-form').isVisible(),false);
  assert.equal(await reading.locator('#cpu .predictor:visible').count(),0);
  assert.ok(await reading.locator('#cpu-trace').isVisible(),'independent processor trace remains available when main enhancement fails');
  assert.equal(await reading.locator('#flyover audio:visible').count(),1);
  assert.ok((await reading.locator('#recording').getAttribute('src')).endsWith('livermore.mp3'));
  await reading.locator('#recording').click({position:{x:20,y:16}});
  await reading.waitForFunction(()=>{const audio=document.querySelector('#recording');return !audio.paused && audio.currentTime>0;});
  await reading.waitForFunction(()=>document.querySelector('#flyover .spectrum img').naturalWidth>0);
  assert.equal(await reading.locator('#flyover .spectrum img:visible').count(),1);
  await reading.locator('#flyover .player').screenshot({path:'test-results/main-script-unavailable.png'});
  await reading.locator('.index summary').click();
  await reading.locator('.index a[data-project="cpu"]').click();
  assert.ok(reading.url().endsWith('#cpu'));
  assert.deepEqual(readingErrors,[]);
  await reading.close();
  console.log('missing main enhancement: native reading, links and media passed');
  });
 // BROWSER_CHECKS=portfolio leaves out the checks that need the research catalogue; =catalogue runs only those.
 // BROWSER_PART=2/3 runs the second of three parts. Every check falls in exactly one part.
 // BROWSER_JOBS=2 runs two checks at a time, each in a browser of its own.
 const {BROWSER_CHECKS:group, BROWSER_PART:share='1/1', BROWSER_JOBS:jobs='1'} = process.env;
 assert.ok([undefined,'portfolio','catalogue'].includes(group),'BROWSER_CHECKS must be portfolio or catalogue');
 if (group === 'catalogue') assert.ok(fs.existsSync(path.join(root,'solved-conjectures/index.html')),'the catalogue has been built');
 const [part,parts] = share.split('/').map(Number);
 assert.ok(part >= 1 && part <= parts,'BROWSER_PART must look like 2/3');
 const loads = Array(parts).fill(0);
 const queue = sections.filter(({catalogue}) => !group || catalogue === (group === 'catalogue'))
  .sort((a,b) => b.seconds-a.seconds)
  .filter(({seconds}) => {
   const lightest = loads.indexOf(Math.min(...loads));
   loads[lightest] += seconds;
   return lightest === part-1;
  });
 assert.ok(queue.length,'this part has something to check');
 console.log(`${queue.length} of ${sections.length} checks: ${queue.map(({name}) => name).join(', ')}`);
 let passed = 0;
 const total = queue.length;
 async function work() {
  for (let next; next = queue.shift();) {
   const started = performance.now();
   try {
    const browser = await engines[engineName].launch({...(process.env.BROWSER_EXECUTABLE && {executablePath:process.env.BROWSER_EXECUTABLE}), ...next.launch});
    try {await next.run(browser);} finally {await browser.close();}
    passed++;
    console.log(`${next.name}: passed in ${((performance.now()-started)/1000).toFixed(1)}s`);
   } catch (error) {
    process.exitCode = 1;
    console.error(`${next.name}: failed after ${((performance.now()-started)/1000).toFixed(1)}s\n`, error);
   }
  }
 }
 await Promise.all(Array.from({length:Number(jobs)}, work));
 assert.equal(passed,total,`${total-passed} of ${total} checks failed`);
 server.close();
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
