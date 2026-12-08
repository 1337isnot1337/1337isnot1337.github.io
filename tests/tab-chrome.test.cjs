const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');

test('homepage source carries the specimen colophon while keeping its title and favicon',()=>{
  for(const file of ['site/index.html','site/boring/index.html']){
    const raw=fs.readFileSync(file,'utf8');
    assert.match(raw,/^<!doctype html>\n<!--[\s\S]*?Three\.js r180[\s\S]*?deskMoths\(\)[\s\S]*?-->\n<html\b/);
    const dom=new JSDOM(raw);
    assert.equal(dom.window.document.title,'Cinna Davis | Software, Mathematics & Research');
    assert.equal(dom.window.document.querySelector('link[rel="icon"]')?.getAttribute('href'),'/assets/prints/favicon.png');
    dom.window.close();
  }
});

test('studio updates the tab title only while hidden with the lamp lit and restores it exactly',()=>{
  const html=fs.readFileSync('site/index.html','utf8');
  const script=fs.readFileSync('site/studio.js','utf8');
  const dom=new JSDOM(html,{url:'https://itsdavis.com/',runScripts:'outside-only'});
  const {window}=dom;
  const {document}=window;
  document.documentElement.dataset.view='desk';
  window.matchMedia=()=>({matches:false,addEventListener(){}});
  let hidden=false;
  Object.defineProperty(document,'hidden',{configurable:true,get:()=>hidden});
  // Stub image decoding so the test does not hit the network.
  window.Image=class{set src(_){}};
  // Avoid triggering WebGL or dynamic imports during this unit check.
  document.querySelector('.furniture-canvas').remove();
  window.eval(script);

  const originalTitle='Cinna Davis | Software, Mathematics & Research';
  const lamp=document.querySelector('[data-object="lamp"]');
  assert.equal(document.title,originalTitle);

  lamp.setAttribute('aria-pressed','true');
  // Flush microtasks for MutationObserver.
  return Promise.resolve().then(()=>{
    assert.equal(document.title,originalTitle,'visible tab keeps the original title');
    hidden=true;
    document.dispatchEvent(new window.Event('visibilitychange'));
    assert.equal(document.title,'Cinna Davis · (you left the lamp on)');
    hidden=false;
    document.dispatchEvent(new window.Event('visibilitychange'));
    assert.equal(document.title,originalTitle,'returning restores the exact title');
    hidden=true;
    lamp.setAttribute('aria-pressed','false');
    return Promise.resolve();
  }).then(()=>{
    document.dispatchEvent(new window.Event('visibilitychange'));
    assert.equal(document.title,originalTitle,'hidden tab with lamp off keeps the original title');
    dom.window.close();
  });
});

test('paper-stock and technical selection ink rules are present in the stylesheets',()=>{
  const shelf=fs.readFileSync('site/shelf.css','utf8');
  const studio=fs.readFileSync('site/studio.css','utf8');
  assert.match(shelf,/\.open-project ::selection/);
  assert.match(shelf,/\.detail ::selection/);
  for(const id of ['#flyover','#factoring','#conway','#cpu','#schedule','#conjectures'])
    assert.ok(shelf.includes(id+' { --stock-selection:'),id+' selection stock');
  assert.match(shelf,/:is\(code, pre, math, \.print-equation, \.theorem-slip, #factor-steps, #desk-bit-sum, #binary-register\)::selection/);
  assert.match(studio,/\.notebook-page ::selection/);
});
