// The renderer, the room's lights and their shader programs do not depend on the furniture.
// Opening them first lets the graphics driver compile while the room is still being built.
import * as T from './vendor/three/three.module.min.js';
import { makeDeskShadow } from './desk-lighting.js?v=2';
import { windowBounds } from './room-window-view.js?v=11';
import { deskOrigin, deskScale, warmDeskSurfaces } from './desk-surfaces.js?v=8';

// The same breakpoints choose the narrow desk and the programs compiled for it.
export function compactDesk(width,height,coarsePointer){
  return width<=660 || width/height<=1.2 || (coarsePointer && height<=900);
}

export function setDeskLens(camera,w,h,narrow){
  camera.aspect=w/h;
  camera.fov=narrow?Math.min(73,Math.max(49,2*Math.atan(.355/camera.aspect)*180/Math.PI)):
    Math.max(43,2*Math.atan(Math.tan(T.MathUtils.degToRad(21.5))*1.60/camera.aspect)*180/Math.PI);
  camera.updateProjectionMatrix();
}
export function seatAtDesk(eye,aim,phone,drawerAmount){
  eye.set(phone?.22:.70, (phone?4.19:4.06)+drawerAmount*.12, (phone?6.13:6.72)+drawerAmount*1.52);
  aim.set(phone?0:.025,(phone?.40:.96)-drawerAmount*.53,.21+drawerAmount*.77);
}

// The window can peek above the hutch on tall phones and some tablets.
// Check the opening view without moving the live camera during a resize.
export function openingShowsSky(width,height,narrow){
  const camera=new T.PerspectiveCamera(43,1,.10,62),aim=new T.Vector3();
  setDeskLens(camera,width,height,narrow);
  seatAtDesk(camera.position,aim,narrow,0);
  camera.position.multiplyScalar(deskScale).add(deskOrigin);
  aim.multiplyScalar(deskScale).add(deskOrigin);
  camera.lookAt(aim);
  camera.updateMatrixWorld();
  const view=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  return new T.Frustum().setFromProjectionMatrix(view).intersectsBox(windowBounds);
}

// Sample the canvas once, in WebGL. DOM text and hit targets stay at native resolution.
export const pixelGridQuery='(forced-colors: none) and (prefers-contrast: no-preference)';
export function deskPixelRatio({width,height,software,performanceMode,coarsePointer,grid,canvasGrid=false,moving=false,scale=1}){
  if(!performanceMode && !software){
    const still=canvasGrid && grid ? .79 : 1.4;
    const ceiling=Math.min(devicePixelRatio,still);
    const floor=(coarsePointer ? 360 : 540)/Math.max(1,width,height);
    return moving && grid ? Math.min(ceiling,Math.max(floor,ceiling*scale)) : ceiling;
  }
  const still=performanceMode ? (software ? .62 : .78) : grid ? .79 : .85;
  const sampleMotion=moving && grid;
  const motionLimit=performanceMode ? (software ? .28 : .52) : .36;
  const maxPixels=performanceMode
    ? (software ? (sampleMotion ? 80000 : 400000) : (sampleMotion ? 260000 : 800000))
    : (sampleMotion ? 140000 : 720000);
  const sizeLimit=Math.sqrt(maxPixels/Math.max(1,width*height));
  const ceiling=Math.min(devicePixelRatio,sampleMotion?motionLimit:still,sizeLimit);
  const floor=(performanceMode ? 200 : 240)/Math.max(1,width,height);
  return sampleMotion ? Math.min(ceiling,Math.max(floor,ceiling*scale)) : ceiling;
}

// Resolve once the driver has run everything submitted so far. Linking one of the room's
// programs can take a tenth of a second, and asking for its result any sooner stalls the page.
export function driverIdle(gl){
  const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0),patience=performance.now()+20000;
  gl.flush();
  return new Promise(resolve=>{
    (function poll(){
      // A driver that never answers is asked directly in the end, as every driver once was.
      if(gl.isContextLost() || gl.getSyncParameter(fence,gl.SYNC_STATUS)===gl.SIGNALED || performance.now()>patience){
        gl.deleteSync(fence);resolve();
      }else setTimeout(poll,8);
    })();
  });
}

// Work for views not yet seen: the far walls, an object in the hand. Each step is a function
// that returns true when it gave the driver a program to link or a first draw to finish.
// Check each step before running it, with a pause between driver jobs.
export function restingWork(gl,canRun){
  let steps=[],running=false,visible=true;
  const waiting=[];
  const pause=time=>new Promise(resolve=>setTimeout(resolve,time));
  async function run(){
    if(running || !visible || (!steps.length && !waiting.length))return;
    running=true;
    while(visible && (steps.length || waiting.length) && !gl.isContextLost()){
      if(waiting.length && canRun()){
        for(const done of waiting)done();
        waiting.length=0;
        await pause(0);
        continue;
      }
      const started=performance.now();
      let linking=false,blocked=!steps.length;
      while(steps.length && !linking && performance.now()-started<4){
        if(!canRun(steps.at(-1))){blocked=true;break;}
        linking=steps.pop()();
      }
      if(linking)await driverIdle(gl);
      await pause(blocked?150:linking?30:0);
    }
    if(gl.isContextLost())steps=[];
    running=false;
  }
  return {
    // Leave the queue intact while the desk is out of sight. Its visibility
    // events can wake us without a timer running behind another tab or the shelf.
    setVisible(shown){
      visible=shown;
      if(visible)run();
    },
    // Later steps are for a room that is gone once the layout or the lighting changes.
    replace(next){
      steps=next.reverse();
      run();
    },
    add(...next){
      steps.push(...next.reverse());
      run();
    },
    // A new layout replaces the driver jobs. Let paused details wake to
    // check their own layout before they touch the room.
    afterTurn(){
      if(visible && canRun())return;
      return new Promise(done=>{waiting.push(done);run();});
    },
    busy(){return running;},
  };
}

function openDeskStage(canvas,{context,software,performanceMode}){
  const engine=new T.WebGLRenderer({canvas,context});
  // Drivers can specialize a program on its first draw, including the sample
  // count. Ask for the canvas setting before the driver starts compiling.
  // Three r180 uses RGBA8 for the multisample buffer of a screen target.
  // Its resolve texture must match, even when the shader outputs sRGB.
  const sample=new T.WebGLRenderTarget(1,1,{
    samples:context.getParameter(context.SAMPLES),colorSpace:engine.outputColorSpace,internalFormat:'RGBA8',
  });
  // Three r180 applies the canvas tone mapping and output encoding only to
  // screen targets. A linear intermediate would use a different program.
  sample.isXRRenderTarget=true;
  const coarsePointer=matchMedia('(pointer: coarse)').matches;
  const smallGraphics=software || coarsePointer;
  // Use the renderer's own sampling where SVG tiling would run in software.
  const canvasGrid=CSS.supports('-moz-appearance','none');
  if(software)engine.setOpaqueSort((a,b)=>a.groupOrder-b.groupOrder || a.renderOrder-b.renderOrder || a.z-b.z || a.id-b.id);
  engine.shadowMap.type=software ? T.BasicShadowMap : T.PCFSoftShadowMap;
  engine.shadowMap.autoUpdate=false;
  engine.toneMapping=T.ACESFilmicToneMapping;engine.toneMappingExposure=1.03;
  // Questions to the driver wait their turn behind compiling shaders. Ask these now: the
  // filtering limit, and the one the first mark on any 2D canvas asks before the labels are painted.
  engine.capabilities.getMaxAnisotropy();
  document.createElement('canvas').getContext('2d')?.fillRect(0,0,1,1);
  const scene=new T.Scene();scene.matrixAutoUpdate=false;scene.background=new T.Color(0xc7bc9e);
  const camera=new T.PerspectiveCamera(43,1,.10,62);
  const daySky=1.68;
  const sky=new T.HemisphereLight(0xf3f0e5,0xc6ae9d,daySky);scene.add(sky);
  const sun=new T.DirectionalLight(0xffebd2,2.16);
  sun.position.set(-4.7,7.7,4.6);sun.target.position.set(0,.6,-.3);sun.castShadow=true;
  sun.shadow.mapSize.setScalar(smallGraphics?512:1024);
  Object.assign(sun.shadow.camera,{left:-6.7,right:6.7,top:4.8,bottom:-4.8,near:.3,far:19});
  sun.shadow.bias=-.00025;sun.shadow.normalBias=.012;sun.shadow.radius=2;
  scene.add(sun,sun.target);
  const fill=new T.DirectionalLight(0xcce2ef,.74);fill.position.set(5.4,6.2,-8);scene.add(fill);
  const bulb=new T.PointLight(0xffce8a,0,8,2);
  const beam=new T.SpotLight(0xffd39a,0,8,.72,.85,1.9);
  const readingLight=new T.SpotLight(0xffd19a,0,5.7,.79,.76,1.75);
  // Keep the light count stable. A lamp crossing the pointer during a turn
  // would otherwise relink the whole room. The shader skips lights at zero.
  readingLight.target.position.set(-7.21,-2.3,7.60);
  scene.add(bulb,beam,beam.target,readingLight,readingLight.target);
  const shadowDepth=software?null:makeDeskShadow(sun.shadow);
  const fallbackWash=[];
  if(software)for(const [x,color] of [[-7.8,0xffb283],[7.8,0xc3a9ff]]){
    const reflection=new T.PointLight(color,.35,0,1.15);
    reflection.position.set(x,5.95,2.1);scene.add(reflection);fallbackWash.push(reflection);
  }
  // The workshop panorama is already convolved for each roughness level.
  // The atlas stores linear radiance / 16 encoded as sRGB, with row zero at the bottom.
  let atlasRequested=false, reflectionAtlas=null, layout=null, release=null, warmed='';
  const size=new T.Vector2();
  const stage={
    canvas,engine,scene,camera,sample,daySky,sky,sun,fill,bulb,beam,readingLight,shadowDepth,fallbackWash,
    coarsePointer,smallGraphics,canvasGrid,performanceMode,atlasReady:false,claimed:false,
    // Called when the reflections arrive and the room can be drawn.
    lit(){},
    light(mode=stage.performanceMode){
      stage.performanceMode=mode;
      const fullLighting=!software && !mode;
      engine.shadowMap.enabled=fullLighting;
      engine.shadowMap.needsUpdate=fullLighting;
      scene.environment=fullLighting ? reflectionAtlas : null;
      if(!fullLighting || atlasRequested)return;
      atlasRequested=true;
      new T.TextureLoader().load('assets/furniture/workshop-light.webp', atlas=>{
        atlas.mapping=T.CubeUVReflectionMapping;atlas.colorSpace=T.SRGBColorSpace;
        atlas.flipY=false;atlas.generateMipmaps=false;atlas.minFilter=T.LinearFilter;
        reflectionAtlas=atlas;scene.environmentRotation.y=1.20;
        if(!stage.performanceMode)scene.environment=atlas;
        arrived();
      },undefined,arrived);
    },
    // Changing the canvas size also waits for the driver, so the opening size is set
    // before the driver is given anything to compile.
    frame(width,height,grid){
      const ratio=deskPixelRatio({width,height,software,performanceMode:stage.performanceMode,coarsePointer,grid,canvasGrid});
      // The stage and the furniture can both ask for the opening size. Even an
      // identical canvas width assignment clears the buffer and resets its state.
      engine.getSize(size);
      if(size.x!==width || size.y!==height || engine.getPixelRatio()!==ratio)
        engine.setDrawingBufferSize(width,height,ratio);
      return ratio;
    },
    // Compile the programs of the opening view for this layout. Reflections are part of
    // every lit program, so this waits for them unless performance mode leaves them out.
    warm(width,height){
      if(context.isContextLost())return;
      if(!software && !stage.performanceMode && !stage.atlasReady){
        layout=[width,height];return;
      }
      layout=null;
      const narrow=compactDesk(width,height,coarsePointer);
      const skyVisible=openingShowsSky(width,height,narrow);
      const lighting=narrow+'/'+stage.performanceMode+'/'+skyVisible;
      if(release && warmed===lighting)return;
      warmed=lighting;
      // Hold the new set before letting go of the last, so shared programs survive a change of layout.
      const previous=release;
      release=warmDeskSurfaces(engine,scene,camera,{shadowDepth,narrow,software,skyVisible});
      previous?.();
    },
    // The furniture now holds the programs it uses.
    settle(){release?.();release=null;},
  };
  function arrived(){
    stage.atlasReady=true;
    if(layout!==null)stage.warm(...layout);
    stage.lit();
  }
  stage.light();
  return stage;
}

// A page that is about to show the desk can open its stage before the furniture has downloaded.
// One canvas has one stage, whichever of the two asks first.
const stages=new WeakMap();
function stageOf(canvas,options){
  if(!stages.has(canvas))stages.set(canvas,openDeskStage(canvas,options));
  return stages.get(canvas);
}
export function prepareDeskStage(canvas,options){
  const stage=stageOf(canvas,options),picture=canvas.parentElement;
  const width=picture.clientWidth,height=picture.clientHeight;
  if(stage.claimed || width<2 || height<2)return;
  stage.frame(width,height,matchMedia(pixelGridQuery).matches);
  stage.warm(width,height);
}
export function claimDeskStage(canvas,options){
  const stage=stageOf(canvas,options);
  stage.claimed=true;
  if(stage.performanceMode!==options.performanceMode)stage.light(options.performanceMode);
  return stage;
}
