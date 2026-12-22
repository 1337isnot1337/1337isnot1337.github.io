import * as T from './vendor/three/three.module.min.js';
import { furnish } from './desk-model.js?v=87';
import { claimDeskStage, compactDesk, deskPixelRatio, driverIdle, pixelGridQuery, restingWork, seatAtDesk, setDeskLens } from './desk-stage.js?v=15';
import { deskOrigin } from './desk-surfaces.js?v=8';
import { blocks, includeBounds } from './desk-bounds.js?v=4';
import { posterPickLayer } from './desk-poster-batch.js?v=4';
import { inspectDeskObjects, inspectionMeshes } from './desk-inspect.js?v=26';

import { attachDeskPointer } from './desk-pointer.js?v=34';

import { deskLife } from './desk-life.js?v=23';
import { deskView } from './desk-view.js?v=18';
import { drawerTravel } from './desk-drawer.js?v=1';
import { setClock } from './shelf-clock.js?v=2';
import { bindRoomActions } from './room-actions.js?v=5';

// A 60 Hz display can alternate between 16 and 33 ms frames when overloaded.
// Measure a short window so a regular missed refresh counts and a lone stall does not.
export function motionSampler(software,performanceMode=false){
  const reduced=software || performanceMode;
  const budget=1000/(software?30:performanceMode?55:45);
  const slow=budget*(reduced?1.14:1.1);
  const step=reduced?.16:.12, floor=reduced?.52:.64, recover=reduced?6:4;
  let previous=0,frames=0,total=0,missed=0,fastWindows=0;
  return {
    scale:1,
    pause(){previous=frames=total=missed=fastWindows=0;},
    frame(time){
      const gap=time-previous,first=previous===0;
      previous=time;
      if(first)return;
      // A quick drag can be over in six frames. Respond sooner to consecutive
      // large misses, keeping the longer window for uneven frame pacing.
      missed=gap>budget*1.3?missed+1:0;
      total+=Math.min(gap,1.75*budget);
      if(++frames<6 && missed<2)return;
      const average=total/frames;
      const overloaded=missed>=2 || average>slow;
      frames=total=missed=0;
      fastWindows=!overloaded && average<budget*.95?fastWindows+1:0;
      if(overloaded)this.scale=Math.max(floor,this.scale-step);
      else if(fastWindows>=recover){this.scale=Math.min(1,this.scale+step);fastWindows=0;}
    }
  };
}

// A pending tick after turning away would redraw the entire desk,
// sometimes just as the next gesture starts.
export function roomClockTimer(tick){
  let timer=0;
  return shown=>{
    if(!shown){
      if(timer){clearTimeout(timer);timer=0;}
    }else if(!timer)timer=setTimeout(()=>{
      timer=0;tick();
    },1003-Date.now()%1000);
  };
}

export function mountFurniture(stage,showGraphicsFallback,reportProgress,{context,software,performanceMode,saveData=false}) {
  const canvas = stage.querySelector('canvas');
  const navigation=stage.querySelector('.desk-objects');
  if (!document.createElement('canvas').getContext('2d'))throw new Error('Canvas drawing unavailable');
  const desk=claimDeskStage(canvas,{context,software,performanceMode});
  const {engine,scene,camera,daySky,sky,sun,fill,bulb,beam,readingLight,shadowDepth,fallbackWash,coarsePointer,smallGraphics,canvasGrid}=desk;
  const warning=document.querySelector('#desk-guide .graphics-warning');
  const unavailable=warning.textContent;
  canvas.toggleAttribute('data-pixel-sampling',software||performanceMode||canvasGrid);
  const pixelGrid=matchMedia(pixelGridQuery);
  let sampling=motionSampler(software,performanceMode);
  let resolutionDirty=false, movingPixels=false;
  let settleTimer=0, lastMovement=0;
  function trackMotion(time,moving){
    if(!moving){
      sampling.pause();
      if(movingPixels){
        if(!software && !performanceMode){setResolution(false);return;}
        // A full software frame can keep the next flick waiting for several
        // hundred milliseconds. Sharpen a slow turn in two stages instead.
        const remaining=(software?620:140)-(time-lastMovement);
        if(remaining<=0)setResolution(false);
        else if(!settleTimer){
          if(software && sampling.scale<.78)setResolution(true,.78);
          settleTimer=setTimeout(()=>{settleTimer=0;redraw();},Math.ceil(remaining));
        }
      }
      return;
    }
    lastMovement=time;clearTimeout(settleTimer);settleTimer=0;
    sampling.frame(time);setResolution(true);
  }
  // A moving frame draws fewer pixels. Resizing the canvas for it would reallocate the drawing
  // buffer, and stall a frame, whenever motion starts, adapts or settles. So the canvas keeps
  // its resting size; a moving frame is drawn into its corner and enlarged pixel for pixel.
  let motionScale=1,drawGrid=false,inHand=false;
  function setResolution(moving=movingPixels,scale=sampling.scale){
    movingPixels=moving;
    if(!viewWidth)return;
    const grid=pixelGrid.matches;
    const ratio=desk.frame(viewWidth,viewHeight,grid);
    motionScale=moving?Math.min(1,deskPixelRatio({width:viewWidth,height:viewHeight,software,performanceMode,
      coarsePointer,grid,canvasGrid,moving,scale})/ratio):1;
    // Reproduce the screen's two-pixel SVG tile in the picture itself. This saves the browser several
    // full-size composites on every frame. The two match when the canvas has the screen's own pixels.
    // On a denser screen the browser enlarges the canvas its own way, so only a turn is drawn like this.
    const inline=grid && !canvasGrid && !software && !performanceMode && !inHand && (moving || ratio===devicePixelRatio);
    if(inline!==drawGrid){
      drawGrid=inline;
      canvas.toggleAttribute('data-moving-grid',inline);
    }
    const {outputSize,cell}=enlarger.material.uniforms;
    if(!inline){cell.value.x=0;return;}
    const d=devicePixelRatio;
    outputSize.value.set(Math.round(viewWidth*d),Math.round(viewHeight*d));
    // The offset, repeating tile and dot round differently at fractional zoom.
    cell.value.set(Math.round(d),Math.max(1,Math.floor(2*d)),Math.ceil(d));
  }
  const fullFrame=new T.Vector2(),copies=new Map();
  const area=new T.Vector4(),restored=new T.Vector4();
  function offscreen(target,work){
    if(!target)return work();
    engine.getCurrentViewport(area);
    engine.setRenderTarget(target);
    try{return work();}
    finally{
      // Three rounds a fractional viewport down on returning to the canvas,
      // whereas sizing it rounds to nearest. Keep the original picture exact.
      engine.setRenderTarget(null);
      if(!engine.getCurrentViewport(restored).equals(area))engine.setViewport(engine.getViewport(restored));
    }
  }
  const enlarger=makeEnlarger();
  function makeEnlarger(){
    const material=new T.ShaderMaterial({
      uniforms:{frame:{value:null},outputSize:{value:new T.Vector2()},cell:{value:new T.Vector3()}},
      vertexShader:'varying vec2 vFrame;void main(){vFrame=uv;gl_Position=vec4(position.xy,0.,1.);}',
      // The copied pixels are already toned and encoded for the screen.
      fragmentShader:`uniform sampler2D frame;
        uniform vec2 outputSize;
        uniform vec3 cell;
        varying vec2 vFrame;
        void main(){
          gl_FragColor=texture2D(frame,vFrame);
          if(cell.x>0.){
            vec2 pixel=floor(vec2(vFrame.x,1.-vFrame.y)*outputSize);
            vec2 tile=mod(pixel-cell.x,cell.y);
            vec2 offset=(1.-step(vec2(cell.z),tile))*vec2(-cell.x,cell.x)/outputSize;
            gl_FragColor=mix(gl_FragColor,texture2D(frame,vFrame+offset),.24);
          }
        }`,
      depthTest:false,depthWrite:false,
    });
    const quad=new T.Mesh(new T.PlaneGeometry(2,2),material);quad.frustumCulled=false;
    const view=new T.Scene();view.add(quad);
    return {material,quad,view,camera:new T.OrthographicCamera(-1,1,1,-1,0,1)};
  }
  function prepareEnlarger(){
    if(veil.ready)return false;
    offscreen(desk.sample,()=>{engine.render(enlarger.view,enlarger.camera);engine.render(veilView,enlarger.camera);});
    enlarger.ready=veil.ready=true;
    return true;
  }
  // Reuse one texture per size. The sampler steps through only a few.
  function frameCopy(width,height){
    if(copies.size>8){for(const texture of copies.values())texture.dispose();copies.clear();}
    const key=width+'x'+height;
    let texture=copies.get(key);
    if(!texture){
      texture=new T.FramebufferTexture(width,height);
      // The canvas has no alpha channel, and a copy can only keep channels its source has.
      texture.format=T.RGBFormat;texture.internalFormat='RGB8';
      const filter=software||performanceMode||canvasGrid?T.NearestFilter:T.LinearFilter;
      texture.minFilter=texture.magFilter=filter;
      copies.set(key,texture);
    }
    engine.copyFramebufferToTexture(texture);
    return texture;
  }
  function pixelViewport(width,height){
    const ratio=engine.getPixelRatio();
    // The renderer rounds this viewport but floors it after a shadow pass; a quarter pixel over agrees with both.
    engine.setViewport(0,0,(width+.25)/ratio,(height+.25)/ratio);
  }
  // Putting an object back changes the whole picture at once.
  // Keep the last one for a moment and let the room show through it.
  const veil=new T.Mesh(enlarger.quad.geometry,new T.ShaderMaterial({
    uniforms:{frame:{value:null},amount:{value:0}},vertexShader:enlarger.material.vertexShader,
    fragmentShader:'uniform sampler2D frame;uniform float amount;varying vec2 vFrame;void main(){gl_FragColor=vec4(texture2D(frame,vFrame).rgb,amount);}',
    transparent:true,depthTest:false,depthWrite:false,
  }));
  veil.frustumCulled=false;
  const veilView=new T.Scene();veilView.add(veil);
  let veilAge=0,veilTaken=0;
  function dropVeil(){
    veil.material.uniforms.frame.value?.dispose();veil.material.uniforms.frame.value=null;
  }
  function layVeil(texture){
    dropVeil();
    veil.material.uniforms.frame.value=texture;veilAge=0;veilTaken=performance.now();
  }
  function copyPicture(view,eye){
    if(flatPan()||motion.matches||contextLost||!visible||document.hidden||!veil.ready)return null;
    engine.render(view,eye);
    engine.getDrawingBufferSize(fullFrame);
    const texture=new T.FramebufferTexture(fullFrame.x,fullFrame.y);
    texture.format=T.RGBFormat;texture.internalFormat='RGB8';texture.minFilter=texture.magFilter=T.LinearFilter;
    engine.copyFramebufferToTexture(texture);
    return texture;
  }
  function drawVeil(){
    const {frame:kept,amount}=veil.material.uniforms;
    if(!kept.value)return;
    amount.value=(1-Math.min(1,veilAge/.15))**2;
    const clear=engine.autoClear;engine.autoClear=false;
    try{engine.render(veilView,enlarger.camera);}
    finally{engine.autoClear=clear;}
  }
  function renderRoom(){
    if(motionScale>=1 && !drawGrid){engine.render(scene,camera);drawVeil();return;}
    engine.getDrawingBufferSize(fullFrame);
    const width=Math.max(1,Math.round(fullFrame.x*motionScale)),height=Math.max(1,Math.round(fullFrame.y*motionScale));
    pixelViewport(width,height);
    engine.render(scene,camera);drawVeil();
    const texture=frameCopy(width,height);
    engine.setViewport(0,0,viewWidth,viewHeight);
    displayCopy(texture);
  }
  function displayCopy(texture){
    enlarger.material.uniforms.frame.value=texture;
    // The enlarged picture covers every pixel, so nothing needs clearing first.
    const clear=engine.autoClear;engine.autoClear=false;
    try{engine.render(enlarger.view,enlarger.camera);enlarger.ready=true;}
    finally{engine.autoClear=clear;}
  }
  const viewFrustum=new T.Frustum(),projectionView=new T.Matrix4();
  let shaderJob=null, shadersReady=false, shaderVersion=0;
  function invalidateShaders(){shaderVersion++;shadersReady=false;}
  const dayColor=sky.color.clone(),nightColor=new T.Color(0xa9bae9);
  const unlitLens=new T.Color(0x8c8478),coveTint=new T.Color();
  const washDefault=[0xffb283,0xc3a9ff],washElement=[0x76c482,0xf27348];
  let nightTravel=0;
  const section=stage.closest('.desk-overview');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let narrow=false,viewWidth=0,viewHeight=0,needsLayout=true;
  const links=new Map([...stage.querySelectorAll('[data-object]')].map(el=>[el.dataset.object,el]));
  const vector=new T.Vector3(), point=new T.Vector3(), aim=new T.Vector3();
  const deskRay=new T.Ray(),deskInverse=new T.Matrix4();
  const ray=new T.Raycaster(),mouse=new T.Vector2();
  let model,frame=0,visible=true,dirty=true,drawerAmount=0,opened='',fileAngle=0,bookAngle=0;
  let appliedModel=null,appliedTilt=0;
  const drawer=links.get('drawer'), posterSwitch=links.get('poster-switch');
  let posterMode='professional',posterWanted=false;
  const roomActions=bindRoomActions(links,redraw);
  const travel=drawerTravel(drawer.getAttribute('aria-expanded')==='true');
  ray.layers.enable(posterPickLayer);
  const hitGroups=new Map(),intersection=new T.Vector3();
  let lastTime=0,lampOn=false,lampSignal=null,mainsDip=0,lastClockSecond=-1;
  let contextLost=false;
  const view=deskView();
  let gazeX=0,gazeY=0,targetX=0,targetY=0;
  const flatPan=()=>software||performanceMode;
  let animating=false,wasCameraMoving=false;
  let lastYaw=0,lastBelow=0,lastZoom=1;
  const life=deskLife(stage,()=>model,redraw,motion,()=>performanceMode,software);
  const inspector=inspectDeskObjects(stage,engine,scene,camera,()=>model,redraw,life,motion,{copyPicture,layVeil});
  // Small details arrive once the desk is drawn and at rest; see desk-charms.js.
  let charms=null,charmsAsked=false;
  // A drag requests a frame before the camera actually starts moving.
  const deskBusy=()=>frame!==0 || movingPixels;
  function wakeCharms(){
    if(software||performanceMode||!model||!stage.classList.contains('is-rendered'))return;
    const rest=later.afterTurn();
    if(rest){rest.then(wakeCharms);return;}
    if(charms){charms.wake();return;}
    if(charmsAsked)return;
    charmsAsked=true;
    import('./desk-charms.js?v=12').then(module=>{
      charms=module.deskCharms({
        scene,camera,stage,redraw,
        afterTurn:later.afterTurn,
        model:()=>model,
        shadows(){engine.shadowMap.needsUpdate=true;},
        touchable(group){group.traverse(mesh=>{if(mesh.isMesh)extraMeshes.push(mesh);});},
        untouchable(group){group.traverse(mesh=>{const at=extraMeshes.indexOf(mesh);if(at>=0)extraMeshes.splice(at,1);});},
        reduced:()=>motion.matches,night:()=>nightTravel,lampOn:()=>lampOn,
        watching:()=>visible&&!document.hidden&&!opened&&!inspector.active()&&!paperDialogOpen(),
        pulledVolume:()=>({held:inspector.active(),opened,pickedUp,pickupTravel}),
        summonMoth:()=>life.summonMoth(),
        spinProp:dx=>{life.gestures.propeller(dx,0);redraw();},
        lampPulse:level=>{lampSignal=level;},
        mainsDip:level=>{mainsDip=level;},
        swingPrint:(id,kick)=>life.swingPrint(id,kick),
        slipPrint:()=>life.slipPrint(),
        brushVine:(name,dx,dy=0)=>{if(life.brushVine(name,dx,dy))redraw();},
        setPosters,
      });
      wakeCharms();
    },()=>{});
  }
  const dialogs=document.getElementsByTagName('dialog');
  let paperFrame=false;
  function paperDialogOpen(){
    for(const dialog of dialogs)if(dialog.open && !dialog.classList.contains('object-view'))return true;
    return false;
  }
  let ambientTimer=0,ambientAt=0,centerTimer=0;
  const scheduleClock=roomClockTimer(requestPaint);
  let clockPicture=null,clockSince=0;
  function setHands(){
    const second=Math.floor(Date.now()/1000);
    if(second===lastClockSecond)return;
    const currentTime=new Date(second*1000);
    for(const hands of model.roomClocks.values())setClock(hands,currentTime);
    lastClockSecond=second;
  }
  // A software redraw can block the next turn for hundreds of milliseconds.
  // Reuse the still picture between gestures. Redraw the scene inside each
  // clock's rectangle so the shelf and anything in front still cover the hands.
  const clockBox=new T.Box3();
  function drawClocks(){
    pixelViewport(clockPicture.image.width,clockPicture.image.height);
    displayCopy(clockPicture);
    engine.setViewport(0,0,viewWidth,viewHeight);
    engine.setScissorTest(true);
    try{
      for(const id of model.roomClocks.keys()){
        const bounds=model.roomProps.get(id).bounds;
        if(!viewFrustum.intersectsBox(bounds))continue;
        const {min,max}=clockBox.copy(bounds).applyMatrix4(projectionView);
        const w=viewWidth*.5,h=viewHeight*.5;
        engine.setScissor((1+min.x)*w-2,(1+min.y)*h-2,(max.x-min.x)*w+4,(max.y-min.y)*h+4);
        engine.render(scene,camera);
      }
    }finally{engine.setScissorTest(false);}
  }
  let lastPart='',lastPick='',pickedUp='',pickupTravel=0,centered='',centerUntil=0;
  let stirred=0;
  function redraw() {
    clockPicture=null;
    requestPaint();
  }
  function requestPaint() {
    dirty=true;stirred=performance.now();
    if(!paperDialogOpen())paperFrame=true;
    if (visible && !contextLost && !document.hidden && !frame) frame=requestAnimationFrame(renderFrame);
  }
  function renderFrame(time) {
    try { paint(time); }
    catch (error) { suspendDesk();console.error("Desk rendering failed",error); }
  }
  // Looking around the room or lifting an object for the first time needs programs and
  // textures the opening view did not. Prepare them between gestures instead of during one.
  // Wall assembly only builds geometry. Let it use the time spent waiting
  // for the driver and photos, without making the opening wait for a wall.
  const later=restingWork(engine.getContext(),next=>{
    if(shaderJob)return next===buildNextWall;
    // Leave a little more room between flicks before importing the details
    // than before sending a single batch of textures to the driver.
    const quiet=next?300:450;
    return !deskBusy() && stage.classList.contains('is-rendered') && performance.now()-stirred>quiet;
  });
  for(const type of ['pointermove','pointerdown','keydown','wheel','scroll','touchmove'])
    addEventListener(type,()=>{stirred=performance.now();},{capture:true,passive:true});
  // An object in hand is shown against a softened picture of the room, drawn off screen.
  const softened=!software && new T.WebGLRenderTarget(1,1);
  function addRoomPropButtons(entries){
    for(const [id,{root}] of entries){
      if(links.has(id))continue;
      const button=document.createElement('button');
      button.type='button';button.dataset.object=id;button.dataset.roomProp='';
      button.hidden=true;button.setAttribute('aria-label',root.userData.roomProp);
      button.addEventListener('click',()=>inspector.open(id,root.userData.roomProp));
      navigation.append(button);links.set(id,button);
    }
  }
  function mountDeferredWall({addedProps,created}){
    addRoomPropButtons(addedProps);
    for(const [,item] of addedProps)cacheRoomTransforms(item.root);
    for(const node of created)cacheRoomTransforms(node);
    for(const node of created){
      let owner=node.parent;
      while(owner && !owner.userData.pick)owner=owner.parent;
      if(owner){
        const id=owner.userData.pick;
        if(!hitGroups.has(id))hitGroups.set(id,{meshes:[],box:new T.Box3()});
        hitGroups.get(id).meshes.push(node);
        boundsVersion++;
      }
    }
    if(addedProps.some(([,item])=>viewFrustum.intersectsBox(item.bounds)))redraw();
  }
  // The same paint on a flexible sheet and a rigid piece needs two programs.
  function surfaceKind(mesh){
    return mesh.material.id+'/'+Boolean(mesh.geometry.morphAttributes.position);
  }
  function sampleSurface(mesh){
    const surface=new T.Mesh(mesh.geometry,mesh.material);
    surface.frustumCulled=false;
    return surface;
  }
  // Linking alone leaves shader checks and the driver's first draw on the
  // first turn. Some software renderers repeat that work for the canvas
  // even after drawing offscreen. Use one pixel while it is still hidden.
  function preview(surface){
    const world=model.world,visible=world.visible,shadow=engine.shadowMap.needsUpdate;
    const onCanvas=software&&!stage.classList.contains('is-rendered');
    scene.add(surface);
    world.visible=false;engine.shadowMap.needsUpdate=false;
    try{
      if(onCanvas){
        const pixel=1/engine.getPixelRatio();
        engine.getScissor(area);
        engine.setScissor(0,0,pixel,pixel);
        engine.setScissorTest(true);
      }
      offscreen(onCanvas?null:desk.sample,()=>engine.render(scene,camera));
    }
    finally{
      if(onCanvas){engine.setScissorTest(false);engine.setScissor(area);}
      scene.remove(surface);
      world.visible=visible;engine.shadowMap.needsUpdate=shadow;
    }
    return true;
  }
  function buildNextWall(){
    const finished=model.stepPendingWall();
    if(finished)mountDeferredWall(finished);
    return false;
  }
  function prepareLater(opening=new Set()){
    if(model.pendingWallCount()){
      const current=model;
      const steps=Array(current.pendingWallCount()).fill(buildNextWall);
      steps.push(()=>{if(model===current)prepareLater(opening);return false;});
      later.replace(steps);
      return;
    }
    const room=[],inView=[],textures=new Set();
    scene.traverse(node=>{
      if(!node.isMesh || !camera.layers.test(node.layers))return;
      room.push(node);
      if(node.material.map?.isCanvasTexture && shown(node))textures.add(node.material.map);
      if(!software && (!node.frustumCulled || viewFrustum.intersectsObject(node)))inView.push(node);
    });
    // Both passes over the softened room share programs. Queue a material once,
    // giving the part already in view the first turn.
    const backdrop=new Set();
    function compile(meshes,lights,done=new Set(),target=null){
      return meshes.filter(mesh=>{
        const kind=surfaceKind(mesh);
        if(done.has(kind))return false;
        done.add(kind);
        return true;
      }).map(mesh=>()=>{
        const known=engine.info.programs.length;
        // All room lights are on the stage. Keep the renderer from searching
        // through the entire furniture tree once for every material.
        const world=model.world,wasVisible=world.visible;
        if(lights===scene)world.visible=false;
        try{offscreen(target,()=>engine.compile(mesh,camera,lights));}
        finally{world.visible=wasVisible;}
        if(engine.info.programs.length===known)return false;
        if(lights===scene && !target)later.add(()=>preview(sampleSurface(mesh)));
        return true;
      });
    }
    for(const {material} of room)for(const texture of [material.map,material.bumpMap,material.roughnessMap,material.emissiveMap])
      if(texture)textures.add(texture);
    // JavaScript can submit every illustration in a few milliseconds while
    // the driver is still building mipmaps. Let it catch up between batches
    // so a new turn never waits behind the whole shelf.
    let queuedPixels=0;
    const steps=[
      // Upload the shelf illustrations before preparing hidden objects.
      ...Array.from(textures,texture=>()=>{
        if(!texture.isCanvasTexture && !texture.isDataTexture && !texture.image?.naturalWidth)return false;
        const loaded=engine.info.memory.textures;
        engine.initTexture(texture);
        if(engine.info.memory.textures>loaded){
          queuedPixels+=texture.image.width*texture.image.height;
          if(queuedPixels>=(software?128000:4000000)){queuedPixels=0;return true;}
        }
        return false;
      }),
      ()=>{
        upgradeFineTexture(model.fineWood);
        if(posterWanted)upgradeFineTexture(model.finePoster(posterMode));
        return false;
      },
      ...compile(room,scene,opening),
    ];
    if(!software){
      const held=inspector.lighting();
      steps.push(
        ...compile(inView,scene,backdrop,softened),
        ...compile(inspectionMeshes(model),held),
        ()=>{engine.compile(held,camera,held);return false;},
        ...compile(room,scene,backdrop,softened),
      );
    }
    steps.push(()=>{performance.mark('desk-prepared');return false;});
    later.replace(steps);
  }
  // Keep the standard prints ready for a turn. The larger sheet can wait until
  // we look around, while the grain on the desk can sharpen independently.
  const wantFineTextures=()=>!performanceMode && !software && !smallGraphics && !saveData;
  function decodeImage(url){
    const image=new Image();
    image.src=url;
    return image.decode().then(()=>image);
  }
  function swapTexture(targetModel,item,image){
    if(!wantFineTextures() || model!==targetModel || contextLost)return false;
    const [primary]=item.textures;
    if(primary.userData.fine)return false;
    // Disposing first drops the smaller immutable WebGL2 storage so initTexture allocates the full size.
    for(const texture of item.textures)texture.dispose();
    primary.userData.fine=true;
    primary.image=image;
    for(const texture of item.textures)texture.needsUpdate=true;
    engine.initTexture(primary);
    for(const texture of item.textures.slice(1))engine.initTexture(texture);
    return true;
  }
  function upgradeFineTexture(item){
    if(!item || !wantFineTextures())return;
    const targetModel=model;
    const state=item.textures[0].userData;
    if(state.fine || state.fineLoading)return;
    state.fineLoading=true;
    decodeImage(item.url).then(image=>{
      state.fineLoading=false;
      if(model!==targetModel || contextLost || !wantFineTextures())return;
      let swapped=false;
      later.add(
        ()=>swapped=swapTexture(targetModel,item,image),
        ()=>{if(swapped && model===targetModel && !contextLost)redraw();return false;}
      );
    },()=>{state.fineLoading=false;});
  }
  function requestFinePosters(){
    posterWanted=true;
    if(shadersReady)upgradeFineTexture(model.finePoster(posterMode));
  }
  let building=false,builtThin=false;
  function disposeRoom(room){
    room.contactMap.dispose();
    const textures=new Set(),materials=new Set(),geometries=new Set();
    const collect=m=>{if(m.isMesh){geometries.add(m.geometry);materials.add(m.material);for(const value of Object.values(m.material))if(value?.isTexture)textures.add(value);}};
    room.world.traverse(collect);
    for(const item of room.roomProps.values())item.preview.traverse(collect);
    textures.forEach(t=>t.dispose());materials.forEach(m=>m.dispose());geometries.forEach(g=>g.dispose());
  }
  // A replacement room can wait while the existing one is turning. Don't
  // depend on the old room's work queue, which stops on context loss.
  async function pauseForTurn(){
    while(lastMovement){
      const remaining=lastMovement+300-performance.now();
      if(remaining<=0)return;
      await new Promise(done=>setTimeout(done,remaining));
    }
  }
  async function rebuild(compact) {
    const initialPosters=posterMode,thin=software||performanceMode;
    const next=await furnish(compact,()=>{if(!building)redraw();},{
      software,posterMode:initialPosters,smallGraphics,shadowDepth,performanceMode,
      deferFarWalls:!software && !model,pauseForTurn:model && pauseForTurn,
    });
    const firstBuild=!model;
    let prepared;
    if(!firstBuild){
      // Resizing back across the breakpoint can make this entire layout obsolete.
      const obsolete=()=>compact!==compactDesk(stage.clientWidth,stage.clientHeight,coarsePointer);
      await pauseForTurn();
      if(shadersReady && !contextLost && !obsolete()){
        prepared=await prepareOpeningFrame(shaderVersion,next);
        await pauseForTurn();
      }
      if(obsolete()){disposeRoom(next);return;}
    }
    if(initialPosters!==posterMode)next.showPosters(posterMode);
    charms?.sleep();
    if(model){
      scene.remove(model.world);
      disposeRoom(model);
    }
    scene.add(next.world);
    later.replace([]);
    viewWidth=0;narrow=compact;builtThin=thin;model=next;hitGroups.clear();extraMeshes.length=0;
    cacheRoomTransforms(model.world);lastClockSecond=-1;
    for(const group of model.shelfGardens)group.visible=!performanceMode;
    readingLight.position.copy(model.readingBulb);
    roomActions.mount(model);
    model.posterCap.position.y=posterMode==='frivolous'?.034:.053;
    for(const [id,el] of links){
      if(el.hasAttribute('data-room-prop') && !model.roomProps.has(id)){el.remove();links.delete(id);}
    }
    addRoomPropButtons(model.roomProps);
    if(!links.has('shim')){
      const button=document.createElement('button');
      button.type='button';button.dataset.object='shim';button.dataset.roomFixture='';
      button.hidden=true;button.setAttribute('aria-label','Folded paper');button.setAttribute('aria-haspopup','dialog');
      button.addEventListener('click',()=>inspector.open('shim','Shims and other published equations',life.shimAction()));
      navigation.append(button);links.set('shim',button);
    }
    stage.closest('#studio').dispatchEvent(new Event('desk-sketch-request'));
    try{
      const destination=sessionStorage.getItem('desk-return');
      if(destination && model.targets.has(destination)){
        faceObject(destination);
        sessionStorage.removeItem('desk-return');
      }
    }catch{}
    model.world.traverse(mesh=>{
      if(!mesh.isMesh)return;
      let owner=mesh.parent;
      while(owner && !owner.userData.pick)owner=owner.parent;
      if(!owner){
        if(mesh.parent.userData.detail && !['wall','hutch-back','under-eye','pupil','brass-aside','moth'].includes(mesh.parent.userData.detail))extraMeshes.push(mesh);
        return;
      }
      const id=owner.userData.pick;
      if(!hitGroups.has(id))hitGroups.set(id,{meshes:[],box:new T.Box3()});
      hitGroups.get(id).meshes.push(mesh);
    });
    model.bulbGlass.emissiveIntensity=lampOn?2.2:.08;
    model.lamp.localToWorld(bulb.position.set(-.24,1.13,.24));engine.shadowMap.needsUpdate=true;
    if(firstBuild)reportProgress(4);
    else{
      wakeCharms();
      if(shadersReady)prepareLater(prepared);
    }
  }
  function layout() {
    if(!needsLayout)return !building || shadersReady;
    const w=stage.clientWidth,h=stage.clientHeight;
    // Some browsers briefly collapse a background or captured page to a 1px viewport.
    if(w<2 || h<2 || window.innerHeight<2)return false;
    const compact=compactDesk(w,h,coarsePointer);
    if(!building && (!model || narrow!==compact || (!software && builtThin && !performanceMode))){
      building=true;
      // The driver can compile this layout's programs while its furniture is built.
      if(!model)desk.frame(w,h,pixelGrid.matches);
      if(!shadersReady)desk.warm(w,h);
      rebuild(compact).catch(error=>{
        suspendDesk();console.error('Desk construction failed',error);
      }).finally(()=>{building=false;needsLayout=true;redraw();});
    }
    // While the new room is detached, keep drawing the old one at the new size.
    if(building && !shadersReady)return false;
    needsLayout=false;
    if(w===viewWidth && h===viewHeight)return true;
    viewWidth=w;viewHeight=h;targetStyles.clear();
    setResolution();setDeskLens(camera,w,h,narrow);return true;
  }
  // The assembled room keeps its joints for interactions. A camera turn alone
  // changes none of their local transforms. Three also calls updateMatrix for
  // localToWorld and picking, so detect edits at that same point.
  function cacheRoomTransforms(room){
    room.traverse(node=>{
      if(!node.matrixAutoUpdate)return;
      const position=node.position.clone(),rotation=node.quaternion.clone(),scale=node.scale.clone();
      node.updateMatrix();
      node.updateMatrix=function(){
        if(position.equals(this.position) && rotation.equals(this.quaternion) && scale.equals(this.scale))return;
        position.copy(this.position);rotation.copy(this.quaternion);scale.copy(this.scale);
        T.Object3D.prototype.updateMatrix.call(this);
      };
    });
  }
  const targetStyles=new Map(),projectedCamera=new T.Matrix4(),projectedLens=new T.Matrix4();
  const targetProperties=['--screen-x','--screen-y','--hit-width','--hit-height'];
  const onScreen=(depth,x,y)=>depth>camera.near&&x>=10&&x<=viewWidth-10&&y>=12&&y<=viewHeight-10;
  function placeTarget(el,rect,focused){
    const [x,y,w,h]=rect;
    if(focused){
      // Render keyboard labels at their natural font size on the focused target.
      for(let i=0;i<4;i++)el.style.setProperty(targetProperties[i],rect[i]+'px');
      el.style.transform='translate(-50%,-50%)';
    }else{
      el.style.transform='matrix('+w+',0,0,'+h+','+(x-w/2)+','+(y-h/2)+')';
    }
  }
  for(const type of ['focusin','focusout'])stage.addEventListener(type,event=>{
    const id=event.target.dataset.object;
    const state=targetStyles.get(id);
    if(state?.rect)placeTarget(event.target,state.rect,type==='focusin');
    const keyboard=!('pointerInput' in stage.dataset);
    if(id==='plant'&&!performanceMode&&!software){
      life.focusPlant(type==='focusin',keyboard);redraw();
    }
    const focusable=['file','letters','book','scope','journal','prop-clay-cat'].includes(id)||roomActions.handles(id);
    const next=type==='focusin'&&!performanceMode&&keyboard&&focusable?id:'';
    if(focused!==next){
      focused=next;
      if(focused&&!roomActions.handles(focused)&&!previews.has(focused))previews.set(focused,0);
      redraw();
    }
  });
  function projectTargets(travelling) {
    const lens=viewHeight*camera.zoom/(2*Math.tan(T.MathUtils.degToRad(camera.fov/2)));
    const moved=!projectedCamera.equals(camera.matrixWorld) || !projectedLens.equals(camera.projectionMatrix);
    projectedCamera.copy(camera.matrixWorld);projectedLens.copy(camera.projectionMatrix);
    const focused=document.activeElement,eye=camera.matrixWorldInverse.elements;
    // Moving every control on every frame costs more than the rest of the page's own work. While the
    // room moves by itself nobody is on one. A press may open its object, so it finds them in place.
    const turning=orbiting()||(travelling&&!pressing());
    for(const [id,{root,point:local,w,h}] of model.targets) {
      const el=links.get(id);
      if((root.userData.roomPoster&&!root.visible)||(el===posterSwitch&&drawerAmount<.54)||(id==='shim'&&lastBelow<.25&&drawerAmount<.54)){
        if(!el.hidden)el.hidden=true;
        targetStyles.delete(id);
        continue;
      }
      let state=targetStyles.get(id);
      const changed=!state || !state.matrix.equals(root.matrixWorld);
      const flush=state?.pending && !turning && !state.outside;
      if(!changed && !moved && !flush)continue;
      if(!state){
        state={matrix:new T.Matrix4(),world:new T.Vector3(),hideOutside:root.userData.roomPoster||root.userData.roomProp||el===posterSwitch||el.hasAttribute('data-room-fixture')};
        targetStyles.set(id,state);
      }
      if(changed){
        state.world.copy(local).applyMatrix4(root.matrixWorld);state.matrix.copy(root.matrixWorld);
        vector.setFromMatrixScale(root.matrixWorld);state.width=w*vector.x*.83;state.height=h*vector.y*.68;
      }
      point.copy(state.world);
      let depth=-(eye[2]*point.x+eye[6]*point.y+eye[10]*point.z+eye[14]);
      vector.copy(point).applyMatrix4(projectionView);
      let x=(vector.x+1)*.5*viewWidth,y=(1-vector.y)*.5*viewHeight;
      if(!onScreen(depth,x,y)&&root.userData.visibleAnchors){
        for(const anchor of root.userData.visibleAnchors){
          point.copy(anchor).applyMatrix4(root.matrixWorld);
          depth=-(eye[2]*point.x+eye[6]*point.y+eye[10]*point.z+eye[14]);
          vector.copy(point).applyMatrix4(projectionView);
          x=(vector.x+1)*.5*viewWidth;y=(1-vector.y)*.5*viewHeight;
          if(onScreen(depth,x,y))break;
        }
      }
      const outside=!onScreen(depth,x,y);
      if(state.outside!==outside){
        if(state.hideOutside)el.hidden=outside;
        el.toggleAttribute('data-outside',outside);state.outside=outside;
      }
      if(outside)continue;
      if(!posterWanted && root.userData.roomPoster)requestFinePosters();
      const px=lens/depth;
      x=Math.round(x*10)/10;y=Math.round(y*10)/10;
      const width=Math.round(Math.max(40,state.width*px)*10)/10;
      const height=Math.round(Math.max(37,state.height*px)*10)/10;
      const rect=state.rect??=[];
      if(!state.pending && x===rect[0] && y===rect[1] && width===rect[2] && height===rect[3])continue;
      rect[0]=x;rect[1]=y;rect[2]=width;rect[3]=height;
      // Keep focus and visibility current, then align the other controls
      // on the first frame after the room comes to rest.
      state.pending=turning && focused!==el;
      if(!state.pending)placeTarget(el,rect,focused===el);
    }
  }
  let boundedModel=null,hovered='',hoveredPart='',focused='',hoverWaiting='',hoverTimer=0;
  const previews=new Map();
  const hoverable=new Set([
    'plane','file','proof','archive','scope','book','journal','letters','tape','drawer','lamp','plant',
    'pencil','rose-pencil','cup','blotter','pinboard','robot-photo','epoch','prop-clay-cat',
  ]);
  const peek=id=>previews.get(id)||0;
  async function prepareOpeningFrame(version,room=model){
    const textures=new Set([scene.environment,room.contactMap]),materials=new Set(),opening=new T.Group();
    const turn=new T.Group();
    room.world.traverseVisible(node=>{
      if(!node.isMesh || !camera.layers.test(node.layers))return;
      // The replacement can open at any angle. Only cull the initial view.
      // The curtain panels share a shader but each uploads its own fold
      // positions on first draw. Sample both before grouping by material.
      if(room===model && node.frustumCulled && !viewFrustum.intersectsObject(node)){
        if(!node.morphTargetInfluences)return;
        if(software)turn.add(sampleSurface(node));
      }
      const kind=surfaceKind(node);
      if(materials.has(kind))return;
      materials.add(kind);
      opening.add(new T.Mesh(node.geometry,node.material));
      textures.add(node.material.map);textures.add(node.material.bumpMap);textures.add(node.material.roughnessMap);
      textures.add(node.material.emissiveMap);
    });
    // The first turn exposes the wall prints, window and little unlit
    // details like the rover light. Even a tiny light can stall an entire
    // frame if its program has to link during a drag. Keep these out of
    // the opening picture list so a slow download never holds up the desk.
    function addTurnSurface(mesh){
      if(!mesh.isMesh || !mesh.material.visible)return;
      const print=mesh.parent.userData.roomPoster && mesh.material.map;
      if(!print && !(mesh.material.isMeshBasicMaterial && camera.layers.test(mesh.layers)))return;
      const kind=surfaceKind(mesh);
      if(materials.has(kind))return;
      materials.add(kind);
      turn.add(sampleSurface(mesh));
    }
    room.world.traverseVisible(addTurnSurface);
    if(!room.outdoors.visible)room.outdoors.traverse(addTurnSurface);
    const current=()=>!contextLost && version===shaderVersion;
    const gl=engine.getContext(),known=engine.info.programs.length;
    // Most of these programs went to the driver before the furniture existed. Wait for it to
    // finish without asking: a busy driver holds up whatever is sent next, textures above all.
    const compiled=engine.compileAsync(opening,camera,scene);
    const late=engine.info.programs.length-known;
    desk.settle();
    performance.mark('desk-programs',{detail:{late,spare:known+late-engine.info.programs.length}});
    // A turn may start as soon as the desk appears. Link its scaling pass
    // alongside the opening work, before the first moving frame needs it.
    engine.compile(enlarger.view,enlarger.camera);
    if(turn.children.length)engine.compile(turn,camera,scene);
    await compiled;
    await driverIdle(gl);
    if(!current())return;
    // Three defers shader diagnostics and locations until first use. Collect
    // them together here while the driver is idle, before any draw calls.
    for(const program of engine.info.programs)program.getUniforms();
    await room.waitForPictures(textures);
    // Split texture uploads across tasks so the opening frame doesn't do them all at once.
    let start=performance.now();
    for(const texture of textures){
      if(room!==model)await pauseForTurn();
      if(!current())return;
      if(!texture || !(texture.isCanvasTexture || texture.isDataTexture || texture.image?.naturalWidth))continue;
      engine.initTexture(texture);
      if(performance.now()-start>5){
        await new Promise(resolve=>setTimeout(resolve,0));start=performance.now();
      }
    }
    if(current()){
      // These draw before the first shadow does. Without its map the browser refuses the ones that read it.
      if(shadowDepth)engine.initRenderTarget(sun.shadow.map);
      if(turn.children.length)preview(turn);
      await driverIdle(gl);
    }
    return materials;
  }
  function paint(time) {
    frame=0;
    if(!visible||contextLost||document.hidden||!dirty||shaderJob)return;
    const paperOpen=paperDialogOpen(),freezePaper=(performanceMode||software)&&paperOpen;
    // Keep the desk live behind translucent paper dialogs in normal mode; freeze after one transition frame otherwise.
    if(freezePaper && !paperFrame)return;
    if((performanceMode||software)&&opened&&!stage.classList.contains('is-rendered'))return;
    if(!layout() || (!performanceMode && !software && !desk.atlasReady))return;
    dirty=false;
    // Refresh the sky on the room's usual nine-second idle cadence.
    if(clockPicture && time-clockSince<9000){
      setHands();
      model.renderVisible(viewFrustum,engine.shadowMap,drawClocks);
      scheduleClock(true);
      return;
    }
    clockPicture=null;

    const elapsed=Math.max(.001,(time-lastTime)/1000);lastTime=time;
    const waking=!animating;animating=false;
    // Screens refresh up to 240 times a second. A higher floor would run every spring too fast on them.
    const dt=waking?.016:Math.min(.06,Math.max(.004,elapsed));
    const nightGoal=Number(lampOn);
    if(nightTravel!==nightGoal){
      const step=Math.min(.055,elapsed)/(motion.matches?.38:1.65);
      nightTravel=lampOn?Math.min(1,nightTravel+step):Math.max(0,nightTravel-step);
    }
    const night=T.MathUtils.smoothstep(nightTravel,0,1);
    model.night.value=night;
    model.details.get('lamp-switch').rotation.z=.15-night*.67;
    sky.color.lerpColors(dayColor,nightColor,night);
    sky.intensity=T.MathUtils.lerp(daySky,.56,night);
    sun.intensity=T.MathUtils.lerp(2.16,.12,night);
    fill.intensity=T.MathUtils.lerp(.74,.35,night);
    if(!software)scene.environmentIntensity=T.MathUtils.lerp(6.4,2.8,night);
    const amount=(motion.matches||software||performanceMode)?1:1-Math.exp(-dt*12);
    const target=(value,goal)=>Math.abs(value-goal)<.004?goal:T.MathUtils.lerp(value,goal,amount);
    const roomMotion=roomActions.paint({time,dt,night,nightGoal,reduced:motion.matches,simple:software||performanceMode,ease:target,hovered:(inspector.active()||opened||paperOpen)?'':hovered||focused});
    const {coveLevel,coveMode}=roomMotion;
    model.coveLevel.value=coveLevel;
    model.coveMode.value=coveMode;
    model.ceilingPlaster.emissiveIntensity=.17*coveLevel;
    sky.intensity*=T.MathUtils.lerp(T.MathUtils.lerp(.85,.45,night),1,coveLevel);
    fill.intensity*=T.MathUtils.lerp(T.MathUtils.lerp(.72,.35,night),1,coveLevel);
    if(!software)scene.environmentIntensity*=T.MathUtils.lerp(T.MathUtils.lerp(.86,.48,night),1,coveLevel);
    const litLens=T.MathUtils.lerp(.58+night*.83,.80+night*.61,coveMode);
    const offLens=T.MathUtils.lerp(.24,.06,night);
    for(const {lens,color,element} of model.coves){
      coveTint.copy(color).lerp(element,coveMode).multiplyScalar(litLens);
      lens.color.copy(unlitLens).multiplyScalar(offLens).lerp(coveTint,coveLevel);
    }
    fallbackWash.forEach((reflection,i)=>{
      reflection.intensity=(.35+night*4.2)*coveLevel;
      reflection.color.setHex(washDefault[i]).lerp(coveTint.setHex(washElement[i]),coveMode);
    });
    readingLight.intensity=roomMotion.readingLevel*25;
    sun.intensity*=1-roomMotion.drapes*.42;
    detailMoved ||= roomMotion.geometryMoved;
    const prevDrawer=drawerAmount,prevFile=fileAngle,prevBook=bookAngle;
    const held=inspector.active();
    setHands();
    const reading=held||opened||paperOpen;
    const preview=reading?'':hovered||focused;
    if(reading){view.look(0,0);view.halt();}
    let previewMoved=false,previewMoving=false;
    for(const [id,value] of previews){
      const goal=Number(preview===id),next=target(value,goal);
      previewMoved ||= next!==value;
      previewMoving ||= next!==goal;
      previews.set(id,next);
    }
    model.details.get('proof-volume').position.z=-1.56+peek('proof')*.102;
    model.details.get('archive-volume').position.z=-1.56+peek('archive')*.102;
    model.targets.get('journal').root.rotation.x=-peek('journal')*.23;
    model.scopeScreen.emissiveIntensity=.035+peek('scope')*.46;
    const drawerMotion=travel.step(dt,motion.matches||software||performanceMode);
    drawerAmount=drawerMotion.amount;
    if(prevDrawer!==drawerAmount)stage._sound?.('drawer',drawerAmount,(drawerAmount-prevDrawer)/dt,drawerMotion.moving);
    model.drawerInterior.visible=drawerAmount>0;
    life.drawerMomentum(drawerMotion.impulse);
    const activePart=preview===hovered?hoveredPart:'';
    const onBinder=preview==='file'&&['binder','binder-arm--1','binder-arm-1'].includes(activePart);
    const onRibbon=preview==='book'&&activePart==='ribbon';
    const folderGoal=Math.max(life.folderPose(opened==='catalogue'),onBinder?0:peek('file')*.23);
    const notebookGoal=Math.max(Number(opened==='about'),onRibbon?0:peek('book')*.16);
    fileAngle=target(fileAngle,folderGoal);bookAngle=target(bookAngle,notebookGoal);
    model.drawer.position.z=2.17+drawerAmount*1.53+(1-drawerAmount)*peek('drawer')*.043;
    model.flap.rotation.x=-fileAngle*1.22;model.cover.rotation.z=bookAngle*2.40;
    if((prevDrawer!==drawerAmount && (drawerAmount===0||drawerAmount===1)) ||
       (prevFile!==fileAngle && !previewMoving && fileAngle===folderGoal) || (previewMoved && !previewMoving) ||
       (prevBook!==bookAngle && (bookAngle===0||bookAngle===1)))engine.shadowMap.needsUpdate=true;
    const posture=view.step(elapsed,motion.matches);
    const cameraMoved=posture.yaw!==lastYaw || posture.below!==lastBelow || posture.zoom!==lastZoom;
    if(!posterWanted && cameraMoved)requestFinePosters();
    lastYaw=posture.yaw;lastBelow=posture.below;lastZoom=posture.zoom;
    // Edge steering keeps turning long after the pointer itself stops moving.
    const cameraTravel=(posture.move && cameraMoved) || drawerMotion.moving;
    const events=life.update(time,dt,drawerAmount,lampOn,held,posture,fileAngle,previews,bookAngle,activePart,software||performanceMode);
    if(events.tilt!==appliedTilt||appliedModel!==model){
      const tilt=events.tilt,pivot=model.endPost*.45,s=Math.sin(tilt),c=Math.cos(tilt);
      model.desk.rotation.z=tilt;
      model.desk.position.x=model.deskScale*(pivot*(1-c)-3.07*s);
      model.desk.position.y=deskOrigin.y+model.deskScale*(-pivot*s-3.07*(1-c));
      model.desk.updateMatrixWorld();
      model.deskTilt.value.set(tilt,pivot);
      if(appliedModel===model||tilt!==0)detailMoved=true;
      appliedModel=model;appliedTilt=tilt;
    }
    if(!software&&events.settled)engine.shadowMap.needsUpdate=true;
    const charmsMoving=charms?charms.frame(time,dt):false;
    detailMoved ||= charmsMoving===true;
    for(const [id,value] of previews){
      model.poseHover(id,value);
      charms?.hover(id,value);
      if(value===0 && preview!==id)previews.delete(id);
    }
    const shade=model.details.get('shade');
    shade.localToWorld(bulb.position.set(0,-.22,0));
    shade.localToWorld(beam.target.position.set(0,-2.8,0));
    beam.position.copy(bulb.position);
    const warmth=(lampSignal===null?night*events.warm:lampSignal)*(1-mainsDip);
    const lightScale=model.deskScale**2;
    bulb.intensity=(14*warmth+peek('lamp')*.40)*lightScale;
    beam.intensity=16*warmth*lightScale;
    model.bulbGlass.emissiveIntensity=.08+2.12*warmth+peek('lamp')*.31;
    if(veil.material.uniforms.frame.value){
      // The frame that changes the picture can take a while. Start fading on the one after it.
      if(veilAge===0 && time-veilTaken>400)dropVeil();
      else if((veilAge+=veilAge?elapsed:Math.min(dt,1/30))>=.15)dropVeil();
    }
    if(Boolean(held)!==inHand || (held && movingPixels)){inHand=Boolean(held);setResolution(held?false:movingPixels);}
    if(inspector.paint(time,dt,!software&&!performanceMode)){
      scheduleClock(model.roomClocks.has(held));
      animating=true;
      if((events.active || nightTravel!==nightGoal) && !document.hidden)redraw();
      return;
    }
    // A sun patch and the resting moth can advance without an idle render loop.
    if(!performanceMode&&!document.hidden&&!opened&&!paperOpen){
      const delay=Math.min(events.wakeAt ? Math.max(90,events.wakeAt-time) : Infinity,(motion.matches||software)?Infinity:9000);
      if(Number.isFinite(delay)){
        const nextAt=time+delay;
        if(!ambientTimer || nextAt<ambientAt-50){
          clearTimeout(ambientTimer);ambientAt=nextAt;
          ambientTimer=setTimeout(function wake(){
            // On a slow renderer a frame every nine seconds leaves no quiet moment to finish preparing the room, so drift waits for that.
            if(later.busy()){ambientTimer=setTimeout(wake,600);return;}
            ambientTimer=0;ambientAt=0;if(!opened&&!paperDialogOpen())redraw();
          },delay);
        }
      }
    }
    seatAtDesk(camera.position,aim,narrow,drawerAmount);
    const gazeEase=(motion.matches||flatPan())?1:1-Math.exp(-dt*18);
    gazeX=Math.abs(gazeX-targetX)<.0015?targetX:T.MathUtils.lerp(gazeX,targetX,gazeEase);
    gazeY=Math.abs(gazeY-targetY)<.0015?targetY:T.MathUtils.lerp(gazeY,targetY,gazeEase);
    camera.position.x+=gazeX*.30;camera.position.y-=gazeY*.17;
    aim.x+=gazeX*.125;aim.y-=gazeY*.065;
    const under=Math.max(0,posture.below),up=Math.max(0,-posture.below);
    const wallView=Math.sin(posture.yaw)**2;
    camera.position.y+=up*.5-under*5.88;
    aim.y+=-under*2.83+wallView*.85*(1-under);
    const offsetX=camera.position.x-aim.x;
    const offsetZ=camera.position.z-aim.z;
    if(up){
      const distance=Math.hypot(offsetX,offsetZ);
      const initialPitch=Math.atan2(aim.y-camera.position.y,distance);
      const elevation=T.MathUtils.lerp(initialPitch,Math.PI*.28,posture.above);
      aim.y=camera.position.y+Math.tan(elevation)*distance;
    }
    const sin=Math.sin(posture.yaw),cos=Math.cos(posture.yaw);
    // Orbit within the room in front of the desk. Past either side, look
    // outward toward the rest of the room from that same walkable arc.
    const walkSin=.95*sin,walkCos=Math.sqrt(1-walkSin*walkSin);
    camera.position.x=aim.x+offsetX*walkCos+offsetZ*walkSin;
    camera.position.z=aim.z+offsetZ*walkCos-offsetX*walkSin;
    aim.x=camera.position.x-offsetX*cos-offsetZ*sin;
    aim.z=camera.position.z-offsetZ*cos+offsetX*sin;
    camera.position.multiplyScalar(model.deskScale).add(deskOrigin);
    aim.multiplyScalar(model.deskScale).add(deskOrigin);
    const skyNow=model.updateSky(new Date(),night);
    const sunPatch=skyNow.sunPatch+events.drift;
    const sunChanged=Math.abs(sun.position.x+4.7-sunPatch)>.045||Math.abs(sun.position.y-skyNow.sunY)>.045;
    if(sunChanged){sun.position.x=-4.7+sunPatch;sun.position.y=skyNow.sunY;}
    model.daylight.value=sunPatch;
    const centeredObject=centerUntil>time&&model.targets.get(centered);
    clearTimeout(centerTimer);centerTimer=0;
    if(centeredObject){
      const focus=centeredObject.root.localToWorld(point.copy(centeredObject.point));
      const strength=motion.matches?1:T.MathUtils.smoothstep(centerUntil-time,0,740);
      aim.lerp(focus,strength);
      if(motion.matches && !document.hidden)
        centerTimer=setTimeout(()=>{centerTimer=0;redraw();},Math.ceil(centerUntil-time)+16);
    }
    if(!software&&(detailMoved||sunChanged))engine.shadowMap.needsUpdate=true;
    if(camera.zoom!==posture.zoom){camera.zoom=posture.zoom;camera.updateProjectionMatrix();}
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    viewFrustum.setFromProjectionMatrix(projectionView.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    model.outdoors.visible=viewFrustum.intersectsBox(model.windowBounds);
    model.cullPosters(viewFrustum);
    if(!shadersReady){
      const version=shaderVersion;
      const job=prepareOpeningFrame(version);
      shaderJob=job;
      if(model.pendingWallCount())later.replace(Array(model.pendingWallCount()).fill(buildNextWall));
      job.then(opening=>{
        if(shaderJob!==job)return;
        shaderJob=null;shadersReady=version===shaderVersion;redraw();
        if(shadersReady){prepareLater(opening);later.add(prepareEnlarger);}
      },error=>{
        if(shaderJob!==job)return;
        shaderJob=null;
        if(version===shaderVersion && !contextLost){suspendDesk();console.error('Desk shader preparation failed',error);}
        else redraw();
      });
      return;
    }
    if(resolutionDirty){setResolution();resolutionDirty=false;}
    const moving=performanceMode||software
      ? Boolean(posture.move||drawerMotion.moving||stage.classList.contains('looking-around'))
      : cameraTravel;
    trackMotion(time,moving);
    model.renderVisible(viewFrustum,engine.shadowMap,renderRoom);
    const gazeMoving=gazeX!==targetX||gazeY!==targetY;
    const cameraMoving=posture.move||gazeMoving;
    projectTargets(cameraMoving);
    if(veil.material.uniforms.frame.value && !document.hidden)redraw();
    paperFrame=false;
    let clockInView=false;
    if(!performanceMode && !(software && (opened || paperOpen))){
      for(const id of model.roomClocks.keys()){
        if(!links.get(id).hidden){clockInView=true;break;}
      }
    }
    scheduleClock(clockInView);
    if(!stage.classList.contains('is-rendered') || prevDrawer!==drawerAmount || prevFile!==fileAngle || prevBook!==bookAngle || model!==boundedModel || events.active || events.settled || detailMoved || previewMoved){
      detailMoved=false;
      boundsVersion++;
      boundedModel=model;
    }
    if(!stage.classList.contains('is-rendered')){
      reportProgress(5);
      stage.classList.remove('is-loading');stage.classList.add('is-rendered');
      if(software)warning.textContent='Software rendering is on.';
      warning.hidden=!software;
      lamp.hidden=false;links.get('plant').hidden=false;
      setTimeout(wakeCharms,900);
    }
    if(cameraMoving)refreshHover(time);
    else if(wasCameraMoving)refreshHover(time,true);
    wasCameraMoving=cameraMoving;
    if(!freezePaper && ((events.active && !document.hidden) || (centeredObject && !motion.matches) || posture.move || gazeMoving || drawerMotion.moving||fileAngle!==folderGoal||bookAngle!==notebookGoal||previewMoving||roomMotion.moving||nightTravel!==nightGoal||charmsMoving)){animating=true;redraw();}
    if(software && clockInView && !dirty && !movingPixels){
      engine.getDrawingBufferSize(fullFrame);
      clockPicture=frameCopy(fullFrame.x,fullFrame.y);
      clockSince=time;
    }
  }
  function faceObject(id){
    if(!model?.targets.has(id))return;
    view.faceFront();
    centered=id;
    centerUntil=performance.now()+3150;
    redraw();
  }
  document.addEventListener('desk-return-target',event=>{
    if(document.documentElement.dataset.view==='desk')faceObject(event.detail);
  });
  let detailMoved=false,boundsVersion=0;
  const extraMeshes=[];
  const shown=mesh=>{for(let n=mesh;n;n=n.parent)if(!n.visible)return false;return true;};
  const candidates=[],hits=[];
  const {leave:leaveDesk,refreshHover,orbiting,pressing}=attachDeskPointer(stage,{
    targets:links,
    hover(id){
      if(performanceMode)return;
      const part=id?lastPart:'';
      if(!software)life.aimPrint(id);
      if(part!==hoveredPart){
        hoveredPart=part;
        life.aimPart(software?'':part);
        if(hovered)redraw();
      }
      const next=hoverable.has(id)||id.endsWith('-print')||model?.targets.get(id)?.root.userData.roomPoster||roomActions.handles(id)?id:charms?.lifts(lastPart)?lastPart:'';
      // A hand never holds the pointer still, so the wait belongs to the prop, not to the pointer:
      // moving about on one prop must not start it again.
      if(next===hoverWaiting)return;
      clearTimeout(hoverTimer);hoverWaiting=next;
      if(next===hovered)return;
      if(hovered){hovered='';delete stage.dataset.lifted;redraw();}
      // Keep hit testing immediate. Lift a prop once the pointer has stayed on it, so a sweep across the desk lifts nothing.
      if(next)hoverTimer=setTimeout(()=>{
        hovered=stage.dataset.lifted=next;
        if(!roomActions.handles(next)&&!previews.has(next))previews.set(next,0);
        redraw();
      },80);
    },
    zoomBy(delta){view.wheel(delta);redraw();},
    stopLook(){view.look(0,0);},
    halt(){view.halt();},
    face(){
      if(!view.face())return false;
      centerUntil=0;redraw();
      return true;
    },
    track(x,y,overObject) {
      life.pointerMoved(x,y,performance.now());
      if(view.look(x,y,overObject)){
        centerUntil=0;
        redraw();
      }
      if(motion.matches){x=0;y=0;}
      if(flatPan()){
        // Small pointer movements shift the last frame and its hit areas together.
        // Edge steering, dragging and zoom still move the 3D camera.
        const transform=motion.matches?'':'scale(1.022) translate('+(x*.6)+'%,'+(y*.6)+'%)';
        canvas.style.transform=navigation.style.transform=transform;
      }else if(x!==targetX||y!==targetY){
        targetX=x;targetY=y;redraw();
      }
    },
    pick(x,y) {
      mouse.set(x*2-1,1-y*2);
      ray.setFromCamera(mouse,camera);
      candidates.length=0;hits.length=0;lastPart='';lastPick='';
      for(const [id,group] of hitGroups){
        if(links.get(id).hidden)continue;
        // A hidden wall can wait until it comes into view, even if a prop is moving.
        if(group.version!==boundsVersion){
          group.box.makeEmpty();
          for(const mesh of group.meshes)includeBounds(group.box,mesh.geometry.boundingBox,mesh.matrixWorld);
          group.version=boundsVersion;
        }
        if(!ray.ray.intersectsBox(group.box))continue;
        for(const mesh of group.meshes)if(shown(mesh))candidates.push(mesh);
      }
      for(const mesh of extraMeshes)if(shown(mesh))candidates.push(mesh);
      const [first]=ray.intersectObjects(candidates,false,hits);
      let nearest=first?.distance??Infinity, prop='';
      for(const [id,item] of model.roomProps){
        if(links.get(id).hidden||!ray.ray.intersectBox(item.bounds,intersection))continue;
        const distance=ray.ray.origin.distanceTo(intersection);
        if(distance<nearest){nearest=distance;prop=id;}
      }
      if(!Number.isFinite(nearest))return '';
      for(const box of model.occluders)if(blocks(box,ray.ray,nearest-.012))return '';
      if(model.deskOccluders.length){
        deskRay.copy(ray.ray).applyMatrix4(deskInverse.copy(model.desk.matrixWorld).invert());
        for(const box of model.deskOccluders)if(blocks(box,deskRay,(nearest-.012)/model.deskScale))return '';
      }
      if(prop)return prop;
      let owner=first.object;
      while(owner){
        lastPart ||= owner.userData.detail||'';
        if(owner.userData.pick){
          const id=owner.userData.pick;
          if(!lastPart&&id.endsWith('-print')){
            const local=owner.worldToLocal(point.copy(first.point));
            const {w,h}=model.targets.get(id);
            if(Math.abs(local.x)>.33*w&&local.y<-.29*h)lastPart='print-corner-'+id;
          }
          return lastPick=id;
        }
        owner=owner.parent;
      }
      return '';
    },
    part(){return lastPart;},
    brush(id,partName,dx,dy){
      if(performanceMode||software||inspector.active()||opened)return;
      if(id==='plant'&&life.hoverBrush(partName,dx,dy))redraw();
      else if(partName.startsWith('hutch-vine-')&&life.brushVine(partName,dx,dy))redraw();
    },
    touchPart(id,partName){
      if(performanceMode||software||inspector.active()||opened)return;
      if(id==='plant'&&life.hoverBrush(partName||'leaf-0-3',.008,.005))redraw();
    },
    tapPart(name){
      const labels={
        'drawer-note':'A complaint from the furniture',
        'crumb-plan':'The drawer’s structural plans',
        screw:'The spare screw', shim:'Shims and other published equations'
      };
      if(labels[name]){
        if(name==='drawer-note')life.pullComplaint(.08);
        if(name==='screw'){life.tap('screw');detailMoved=true;}
        inspector.open(name,labels[name],name==='shim'?life.shimAction():undefined);
        return true;
      }
      if(life.tap(name)){detailMoved=true;return true;}
      return Boolean(charms?.tap(name));
    },
    gesture(name,dx,dy,time,start){
      if(['glass-glare','scope-glow','scope-strip','scope-cursor'].includes(name))name='scope';
      else if(name==='proof-rear')name='proof-volume';
      else if(name==='archive-rear')name='archive-volume';
      // Covers and handles have a vertical grip. A sideways drag can pass
      // across them just like a drag that starts on the desk surface.
      if(start==='horizontal' && ['handle','scope','proof-volume','archive-volume','file','file-cover','book','tape','reel-0','reel-1'].includes(name))return false;
      if(start==='down' && (['scope','proof-volume','archive-volume','file','file-cover'].includes(name) || (['tape','reel-0','reel-1'].includes(name) && !life.tapeStanding())))return false;
      if(name==='handle'){
        travel.drag(dy,time);redraw();return true;
      }
      if(name==='drawer-note'){
        pickedUp=name;pickupTravel-=Math.abs(dx)*.45+Math.abs(dy);
        life.pullComplaint(-pickupTravel);
        detailMoved=true;redraw();return true;
      }
      if(['airframe','scope','proof-volume','archive-volume'].includes(name)){
        if(pickedUp!==name){pickedUp=name;pickupTravel=0;}
        pickupTravel+=dy;
        if(name!=='airframe'){if(name.endsWith('-volume'))redraw();return true;}
      }
      if(name?.endsWith('-print') && !name.startsWith('pin-clip-')){
        life.movePrint(name,dx,dy);detailMoved=true;redraw();return true;
      }
      if(name&&life.brushLeaf(name,dx*35,dy*35)){
        detailMoved=true;redraw();return true;
      }
      if(name?.startsWith('hutch-vine-')){
        if(!performanceMode&&!software&&life.brushVine(name,dx,dy))redraw();
        return false;
      }
      const gesture=life.gestures[name];
      if(!gesture){
        if(!name || !charms?.drag(name,dx,dy,time))return false;
        detailMoved=true;redraw();return true;
      }
      gesture(dx,dy,time);detailMoved=true;redraw();return true;
    },
    orbitBy(delta,vertical,time) {
      centerUntil=0;
      view.drag(-delta*.76,vertical,time);
      if(Math.abs(delta)+Math.abs(vertical)>.035)life.startleMoth(time);
      redraw();
    },
    endOrbit(time,cancelled) {
      life.releaseProps(cancelled);
      const drawerRelease=travel.release(time,cancelled);
      if(drawerRelease){
        stage.dispatchEvent(new CustomEvent('drawer-position',{detail:drawerRelease.target}));
        if(drawerRelease.target===0&&drawerRelease.hadTravel)
          life.drawerChange(false,drawerRelease.velocity,true);
      }
      if(cancelled){
        pickedUp='';pickupTravel=0;
        view.halt();
        redraw();return;
      }
      if(!software && !performanceMode && !motion.matches)view.release(time);
      if(pickedUp==='drawer-note'&&pickupTravel<-.038)inspector.open('drawer-note','A complaint from the furniture');
      if(pickupTravel<-.085){
        if(pickedUp==='airframe')inspector.open('plane','DOPPLERGEIST model airplane','Open DOPPLERGEIST');
        if(pickedUp==='scope')inspector.open('scope','Oscilloscope','Open the experiments');
        if(pickedUp==='proof-volume')inspector.open('proof','Solved conjectures','Open Solved Conjectures');
        if(pickedUp==='archive-volume')inspector.open('archive','Research notes','Open the research notes');
      }
      pickedUp='';pickupTravel=0;
      redraw();
    }
  });
  stage.addEventListener('pointerdown',e=>{
    const picked=lastPick;lastPick='';
    if(e.pointerType==='mouse'||performanceMode||software||!e.isPrimary||e.button!==0||opened||inspector.active()||!stage.classList.contains('is-rendered')||e.target.closest('.loose-file-slip'))return;
    let touched=Boolean(lastPart&&life.touchPart(lastPart));
    if(picked==='scope'){life.touchScope(lastPart);touched=true;}
    if(touched)redraw();
  });
  const lamp=links.get('lamp');
  lamp.addEventListener('click',()=>{
    lampOn=!lampOn;life.lampChange(lampOn);lamp.setAttribute('aria-pressed',String(lampOn));
    redraw();
  });
  stage.addEventListener('drawer-change',()=>{
    const open=drawer.getAttribute('aria-expanded')==='true';
    travel.toggle(open);
    life.drawerChange(open,open?1:-1,false);
    redraw();
  });
  function setPosters(mode){
    if(posterMode===mode || !model)return;
    posterMode=mode;
    const frivolous=mode==='frivolous';
    posterSwitch.setAttribute('aria-pressed',String(frivolous));
    model.showPosters(mode);
    model.posterCap.position.y=frivolous?.034:.053;
    targetStyles.clear();
    boundsVersion++;
    redraw();
    requestFinePosters();
  }
  posterSwitch.addEventListener('click',()=>{
    if(!posterSwitch.hidden)setPosters(posterMode==='professional'?'frivolous':'professional');
  });
  section.closest('#studio').addEventListener('desk-room',e=>{opened=e.detail||'';if(opened)leaveDesk();redraw();});
  function resized(){needsLayout=true;redraw();}
  function visibilityChanged(){
    const shown=visible && !document.hidden;
    later.setVisible(shown);
  }
  if('IntersectionObserver' in window)new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;if(visible)resized();else leaveDesk();
    visibilityChanged();
  }).observe(stage);
  // Lifting the cover removes its bottom padding without resizing the canvas.
  if('ResizeObserver' in window)new ResizeObserver(resized).observe(stage,{box:'border-box'});
  window.addEventListener('resize',resized);
  document.addEventListener('portfolio-view',resized);
  document.addEventListener('close',redraw,true);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)redraw();visibilityChanged();});
  motion.addEventListener('change',()=>{
    if(motion.matches){
      canvas.style.transform=navigation.style.transform='';
      gazeX=gazeY=targetX=targetY=0;
    }
    redraw();
  });
  pixelGrid.addEventListener('change',()=>{
    setResolution();redraw();
  });
  function suspendDesk() {
    contextLost=true;warning.textContent=unavailable;
    showGraphicsFallback();
    canvas.style.transform=navigation.style.transform='';
    gazeX=gazeY=targetX=targetY=0;
    leaveDesk();targetStyles.clear();
    links.forEach(el=>{
      el.removeAttribute('data-outside');el.style.removeProperty('transform');
      if(el.matches('[data-room-prop],[data-room-poster],[data-room-fixture]'))el.hidden=true;
    });
    inspector.close();lamp.hidden=true;links.get('plant').hidden=true;
    posterSwitch.hidden=true;
  }
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();suspendDesk();});
  canvas.addEventListener('webglcontextrestored',()=>{
    contextLost=false;shaderJob=null;enlarger.ready=veil.ready=false;
    invalidateShaders();engine.shadowMap.needsUpdate=true;redraw();
  });
  desk.lit=redraw;
  redraw();
  return enabled=>{
    performanceMode=enabled;paperFrame=true;
    desk.light(enabled);
    canvas.toggleAttribute('data-pixel-sampling',software||enabled||canvasGrid);
    if(!software)invalidateShaders();
    clearTimeout(ambientTimer);ambientTimer=0;ambientAt=0;
    scheduleClock(false);
    clearTimeout(settleTimer);settleTimer=0;
    clearTimeout(hoverTimer);hovered=hoverWaiting=hoveredPart=focused='';life.aimPart('');life.aimPrint('');delete stage.dataset.lifted;
    const needsRebuild=!software && model && builtThin && !enabled;
    if(enabled){charms?.sleep();life.calm();}else if(!needsRebuild)wakeCharms();
    if(needsRebuild)needsLayout=true;
    if(flatPan())gazeX=gazeY=targetX=targetY=0;
    else canvas.style.transform=navigation.style.transform='';
    if(model)for(const group of model.shelfGardens)group.visible=!enabled;
    for(const texture of copies.values())texture.dispose();copies.clear();
    sampling=motionSampler(software,enabled);
    movingPixels=false;motionScale=1;
    resolutionDirty=true;
    redraw();
  };
}
