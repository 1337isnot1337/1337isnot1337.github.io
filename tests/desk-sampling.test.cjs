const { test } = require('node:test');
const assert = require('node:assert/strict');

test('a fast turn adapts within two consecutive missed refreshes',async()=>{
  const {motionSampler}=await import('../site/furniture.js');
  for(const [software,performanceMode,gap] of [[false,false,1000/30],[false,true,1000/30],[true,false,1000/15]]){
    const sampling=motionSampler(software,performanceMode);
    let time=100;
    sampling.frame(time);
    sampling.frame(time+=gap);
    assert.equal(sampling.scale,1);
    sampling.pause();
    sampling.frame(time+=5000);
    sampling.frame(time+=gap);
    assert.equal(sampling.scale,1,'a second gesture starts its own measurement');
    sampling.frame(time+=gap);
    assert.ok(sampling.scale<1,'a short, clearly overloaded turn adapts before it is over');
  }
});

test('motion sampling responds to alternating missed refreshes and recovers after steady frames',async()=>{
  const {motionSampler}=await import('../site/furniture.js');
  for(const [software,performanceMode,refresh] of [[false,false,1000/60],[false,true,1000/60],[true,false,1000/30]]){
    const sampling=motionSampler(software,performanceMode);
    let time=100;
    const tick=gap=>sampling.frame(time+=gap);
    sampling.frame(time);
    for(const gap of [refresh,refresh,200,refresh,refresh,refresh])tick(gap);
    assert.equal(sampling.scale,1,'one isolated stall keeps the current resolution');
    for(let i=0;i<12;i++)tick(i%2===0?refresh:2*refresh);
    assert.ok(sampling.scale<1,'alternating missed refreshes lower the moving resolution');
    const reduced=sampling.scale;
    sampling.pause();
    tick(2000);
    assert.equal(sampling.scale,reduced,'a pause is excluded from motion timing');
    for(let i=0;i<90;i++)tick(1000/60);
    assert.equal(sampling.scale,1,'sustained headroom restores the moving resolution');
  }
  // Normal mode leaves steady 48-50 Hz panels at full resolution.
  const normal=motionSampler(false,false);
  let time=100;
  normal.frame(time);
  for(let i=0;i<24;i++)normal.frame(time+=1000/48);
  assert.equal(normal.scale,1,'steady 48 Hz frames stay at full resolution in normal mode');
});

test('normal mode matches d8d7ce6 pixel-ratio policies for Firefox and non-Firefox while performance and software modes keep their limits',async()=>{
  const {deskPixelRatio}=await import('../site/desk-stage.js');
  const previous=globalThis.devicePixelRatio;
  try{
    const base={width:1536,height:1024,software:false,performanceMode:false,coarsePointer:false,grid:true};
    globalThis.devicePixelRatio=1.25;
    // Firefox-like canvas pixel sampling (grid query matching vs not matching).
    const firefox={...base,canvasGrid:true};
    assert.equal(deskPixelRatio(firefox),.79,'Firefox normal mode rests at 0.79 while pixel-grid matches');
    assert.equal(deskPixelRatio({...firefox,moving:true,scale:1}),.79,'Firefox camera travel starts at resting 0.79');
    assert.equal(deskPixelRatio({...firefox,moving:true,scale:.76}),.79*.76,'Firefox slow travel steps down only once sampled slow');
    assert.equal(deskPixelRatio({...firefox,grid:false}),1.25,'Firefox uses native resolution up to 1.4 when pixel-grid does not match');
    assert.equal(deskPixelRatio({...firefox,grid:false,moving:true,scale:.76}),1.25,'Firefox does not downscale motion when pixel-grid does not match');
    // Non-Firefox (Chromium/WebKit SVG grid).
    const chromium={...base,canvasGrid:false};
    assert.equal(deskPixelRatio(chromium),1.25,'non-Firefox normal mode keeps native pixels up to 1.4 at rest');
    assert.equal(deskPixelRatio({...chromium,moving:true,scale:1}),1.25,'non-Firefox camera travel starts at full resolution');
    assert.equal(deskPixelRatio({...chromium,moving:true,scale:.76}),1.25*.76,'non-Firefox slow travel steps down once sampled slow');
    assert.equal(deskPixelRatio({...chromium,grid:false,moving:true,scale:.76}),1.25,'non-Firefox does not downscale motion when pixel-grid does not match');
    globalThis.devicePixelRatio=2;
    assert.equal(deskPixelRatio(firefox),.79,'high-DPI Firefox still rests at 0.79 while pixel-grid matches');
    assert.equal(deskPixelRatio({...firefox,grid:false}),1.4,'high-DPI Firefox caps at 1.4 when pixel-grid does not match');
    assert.equal(deskPixelRatio(chromium),1.4,'high-DPI non-Firefox normal mode caps resting pixel ratio at 1.4');
    assert.equal(deskPixelRatio({...chromium,grid:false}),1.4,'high-DPI non-Firefox caps at 1.4 when pixel-grid does not match');
    // Performance mode and software rendering keep head limits regardless of canvasGrid.
    for(const canvasGrid of [false,true]){
      assert.equal(deskPixelRatio({...base,canvasGrid,performanceMode:true}),Math.sqrt(800000/(1536*1024)),'performance mode keeps its resting pixel limit');
      assert.equal(deskPixelRatio({...base,canvasGrid,performanceMode:true,moving:true,scale:1}),Math.sqrt(260000/(1536*1024)),'performance mode keeps its moving pixel limit');
      assert.equal(deskPixelRatio({...base,canvasGrid,software:true}),Math.sqrt(720000/(1536*1024)),'software mode keeps its resting pixel limit');
      assert.equal(deskPixelRatio({...base,canvasGrid,software:true,moving:true,scale:1}),Math.sqrt(140000/(1536*1024)),'software mode keeps its moving pixel limit');
    }
  }finally{
    if(previous===undefined)delete globalThis.devicePixelRatio;
    else globalThis.devicePixelRatio=previous;
  }
});
