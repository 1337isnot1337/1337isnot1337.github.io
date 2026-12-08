// Team 2022 (Titan Robotics) fabric-wrapped bumpers on the robotics cart rover,
// plus a quiet once-per-day 20:22 local-time bench pit check when the cart is in view.
import { deskBox } from './desk-box.js?v=2';

export const PIT_HOUR=20, PIT_MINUTE=22, PIT_DURATION=5.75;
const MODULE_ORDER=[0,1,3,2]; // FL -> FR -> RR -> RL around the chassis
const WAKE_END=.35, MODULE_SPAN=.80, MODULES_END=WAKE_END+MODULE_SPAN*4; // 3.55 s
const SWEEP_END=4.85; // 1.30 s indicator sweep, then 0.90 s settle to 5.75 s

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const quintic=t=>t*t*t*(t*(t*6-15)+10);

function lerpHex(a,b,t){
  const k=clamp(t,0,1);
  const ar=(a>>16)&255, ag=(a>>8)&255, ab=a&255;
  const br=(b>>16)&255, bg=(b>>8)&255, bb=b&255;
  return (Math.round(ar+(br-ar)*k)<<16)|(Math.round(ag+(bg-ag)*k)<<8)|Math.round(ab+(bb-ab)*k);
}

export function isPitMinute(date){
  return date.getHours()===PIT_HOUR && date.getMinutes()===PIT_MINUTE;
}

export function pitDayKey(date){
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function msUntilPitTransition(date){
  if(isPitMinute(date)){
    const end=new Date(date.getFullYear(),date.getMonth(),date.getDate(),PIT_HOUR,PIT_MINUTE+1,0,0);
    return {inWindow:true,delay:Math.max(100,end.getTime()-date.getTime())};
  }
  const next=new Date(date.getFullYear(),date.getMonth(),date.getDate(),PIT_HOUR,PIT_MINUTE,0,0);
  if(next.getTime()<=date.getTime())next.setDate(next.getDate()+1);
  return {inWindow:false,delay:Math.max(100,next.getTime()-date.getTime())};
}

// Single wheel module bench check: spin up 1.2 turns, brake, reverse 0.2 turns to zero index with damped detent.
function moduleAngle(u){
  if(u<=0)return 0;
  if(u>=1)return Math.PI*2;
  const peak=Math.PI*2.4;
  if(u<.50)return peak*quintic(u/.50);
  if(u<.58)return peak;
  if(u<.88){
    const s=(u-.58)/.30;
    return peak-(peak-Math.PI*2)*quintic(s);
  }
  const r=(u-.88)/.12;
  return Math.PI*2-Math.sin(r*Math.PI*1.5)*Math.exp(-r*3.8)*(1-r)*.075;
}

// Evaluate the 20:22 pit check at elapsed seconds t in [0, PIT_DURATION].
export function pitCheckSample(t){
  if(t>=PIT_DURATION){
    return {wheelOffsets:[Math.PI*2,Math.PI*2,Math.PI*2,Math.PI*2],diodeHex:0x614634,diodeGlow:0,chassisRoll:0,chassisPitch:0,done:true};
  }
  const clamped=Math.max(0,t);
  const wheelOffsets=[0,0,0,0];
  let diodeHex=0x4b8be8, diodeGlow=0, chassisRoll=0, chassisPitch=0;

  if(clamped<WAKE_END){
    const u=clamped/WAKE_END;
    const pulse=smooth(0,.35,u)*(1-.22*Math.sin(Math.PI*clamp((u-.35)/.65,0,1)));
    diodeHex=lerpHex(0x614634,0x4b8be8,smooth(0,.38,u));
    diodeGlow=pulse;
    chassisPitch=Math.sin(u*Math.PI*3)*Math.exp(-u*4.5)*.004;
  }else if(clamped<MODULES_END){
    const phase=clamped-WAKE_END;
    const activeSlot=Math.min(3,Math.floor(phase/MODULE_SPAN));
    for(let slot=0;slot<4;slot++){
      const wheelIdx=MODULE_ORDER[slot];
      const u=(phase-slot*MODULE_SPAN)/MODULE_SPAN;
      wheelOffsets[wheelIdx]=moduleAngle(u);
      if(slot===activeSlot){
        const local=clamp(u,0,1);
        const side=wheelIdx%2===0?-1:1;
        const kick=local<.50?Math.sin(local/.50*Math.PI)
          :local>.58&&local<.88?-Math.sin((local-.58)/.30*Math.PI)*.65:0;
        chassisPitch=kick*.0065;
        chassisRoll=side*kick*.0055;
        const beat=local<.86?1:1-.52*smooth(.86,1,local);
        diodeHex=lerpHex(0x2d5898,0x5da4ff,beat);
        diodeGlow=.45+.55*beat;
      }
    }
  }else if(clamped<SWEEP_END){
    for(let i=0;i<4;i++)wheelOffsets[i]=Math.PI*2;
    const u=(clamped-MODULES_END)/(SWEEP_END-MODULES_END);
    if(u<.29){
      const s=u/.29;
      diodeHex=lerpHex(0x4b8be8,0xffb344,smooth(0,.28,s));
      diodeGlow=.84+.16*Math.sin(s*Math.PI);
    }else if(u<.55){
      const s=(u-.29)/.26;
      diodeHex=lerpHex(0xffb344,0x4b8be8,smooth(0,.35,s));
      diodeGlow=.84+.16*Math.sin(s*Math.PI);
    }else if(u<.77){
      const s=(u-.55)/.22;
      diodeHex=lerpHex(0x4b8be8,0x7ee0f2,smooth(0,.35,s));
      diodeGlow=.88+.12*Math.sin(s*Math.PI);
    }else{
      const s=(u-.77)/.23;
      diodeHex=lerpHex(0x7ee0f2,0x64dc82,smooth(0,.32,s));
      diodeGlow=.90+.10*Math.sin(s*Math.PI);
    }
  }else{
    const u=(clamped-SWEEP_END)/(PIT_DURATION-SWEEP_END);
    // Synchronized four-wheel homing nudge and damped settle back to index.
    const nudge=u<.32?quintic(u/.32)*.26
      :u<.74?.26*(1-quintic((u-.32)/.42))
      :-Math.sin((u-.74)/.26*Math.PI*1.5)*Math.exp(-((u-.74)/.26)*3.6)*(1-(u-.74)/.26)*.032;
    for(let i=0;i<4;i++)wheelOffsets[i]=Math.PI*2+nudge;
    chassisPitch=u<.74?Math.sin(u/.74*Math.PI)*-.0045:0;
    const fade=smooth(.42,1,u);
    diodeHex=lerpHex(0x64dc82,0x614634,fade);
    diodeGlow=(1-fade)*.92;
  }

  return {wheelOffsets,diodeHex,diodeGlow,chassisRoll,chassisPitch,done:false};
}

// Athletic squared-with-rounded-corners numerals modeled after Team 2022's REEFSCAPE bumpers.
function drawAthleticDigit(ctx,digit,x,y,w,h,stroke){
  const r=Math.min(w,h)*.16;
  ctx.lineWidth=stroke;
  ctx.lineJoin='round';
  ctx.lineCap='round';
  ctx.beginPath();
  if(digit==='0'){
    ctx.roundRect(x+stroke/2,y+stroke/2,w-stroke,h-stroke,r);
    ctx.stroke();
    return;
  }
  // Bold geometric '2' matching FRC athletic block lettering.
  const l=x+stroke/2, right=x+w-stroke/2, t=y+stroke/2, b=y+h-stroke/2, mid=y+h*.52;
  ctx.moveTo(l,t+r*.9);
  ctx.quadraticCurveTo(l,t,l+r*1.1,t);
  ctx.lineTo(right-r*1.1,t);
  ctx.quadraticCurveTo(right,t,right,t+r*1.1);
  ctx.lineTo(right,mid-r*.9);
  ctx.quadraticCurveTo(right,mid,right-r*1.1,mid);
  ctx.lineTo(l+r*1.1,mid);
  ctx.quadraticCurveTo(l,mid,l,mid+r*1.1);
  ctx.lineTo(l,b);
  ctx.lineTo(right,b);
  ctx.stroke();
}

function paintCorduraStrip(ctx,x0,y0,w,h,seedStart){
  const grad=ctx.createLinearGradient(x0,y0,x0,y0+h);
  grad.addColorStop(0,'#305a94');
  grad.addColorStop(.18,'#264d84');
  grad.addColorStop(.82,'#1f4172');
  grad.addColorStop(1,'#18345c');
  ctx.fillStyle=grad;
  ctx.fillRect(x0,y0,w,h);

  // Subtle woven Cordura grain and corner wrap tension creases.
  let seed=seedStart;
  const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
  ctx.fillStyle='rgba(255,255,255,.038)';
  for(let y=y0;y<y0+h;y+=3)ctx.fillRect(x0,y,w,1);
  ctx.fillStyle='rgba(10,20,42,.048)';
  for(let x=x0;x<x0+w;x+=4)ctx.fillRect(x,y0,1,h);
  for(let i=0;i<260;i++){
    ctx.fillStyle=rand()>.5?'rgba(255,255,255,.04)':'rgba(10,20,44,.055)';
    ctx.fillRect(x0+rand()*w,y0+rand()*h,2+rand()*4,1.5);
  }
  // Vertical stitched hems near the corners of each rail.
  for(const sx of [x0+10,x0+w-10]){
    ctx.strokeStyle='rgba(12,24,48,.30)';
    ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(sx,y0+4);ctx.lineTo(sx,y0+h-4);ctx.stroke();
    ctx.strokeStyle='rgba(186,208,240,.16)';
    ctx.lineWidth=1;
    ctx.setLineDash([4,4]);
    ctx.beginPath();ctx.moveTo(sx+(sx<x0+w/2?4:-4),y0+8);ctx.lineTo(sx+(sx<x0+w/2?4:-4),y0+h-8);ctx.stroke();
    ctx.setLineDash([]);
  }
}

function makeBumperTexture(T){
  const W=512, H=256;
  const canvas=document.createElement('canvas');
  canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d');

  // Top strip (y 0..96, 5.33:1): side bumper outer faces (-X / +X) reading 2022.
  paintCorduraStrip(ctx,0,0,W,96,20221);
  // Middle strip (y 96..176, 6.40:1): front/rear bumper outer faces (+Z / -Z) reading 2022 at matching physical scale.
  paintCorduraStrip(ctx,0,96,W,80,20227);

  // Draw crisp warm-white heat-pressed 2022 on both strips so letter aspect matches on all four rails.
  for(const [y0,h,totalW,lift] of [[0,96,262,2.5],[96,80,244,2]]){
    const glyphH=h*.56, glyphW=totalW*.202, gap=totalW*.064, stroke=Math.max(6,glyphH*.205);
    const startX=(W-totalW)/2, startY=y0+(h-glyphH)/2-lift;
    const digits='2022';
    // Subtle dark press shadow under the vinyl numbers.
    ctx.strokeStyle='rgba(12,24,48,.32)';
    for(let i=0;i<4;i++)drawAthleticDigit(ctx,digits[i],startX+i*(glyphW+gap)+1.5,startY+2,glyphW,glyphH,stroke);
    ctx.strokeStyle='#ebeef2';
    for(let i=0;i<4;i++)drawAthleticDigit(ctx,digits[i],startX+i*(glyphW+gap),startY,glyphW,glyphH,stroke);
    // Whisper of weave over the white vinyl so it sits inside the fabric rather than floating above it.
    ctx.fillStyle='rgba(26,50,96,.08)';
    for(let y=startY;y<startY+glyphH;y+=3)ctx.fillRect(startX,y,totalW,1);
  }

  // Bottom-left swatch (y 176..256, x 0..384): plain blue Cordura fabric for top, bottom, inner and end caps.
  paintCorduraStrip(ctx,0,176,384,80,20229);
  // Bottom-right swatch (y 176..256, x 384..512): brushed dark steel for bumper mounting brackets.
  const steel=ctx.createLinearGradient(384,176,512,256);
  steel.addColorStop(0,'#7e8b8a');steel.addColorStop(.5,'#697675');steel.addColorStop(1,'#586564');
  ctx.fillStyle=steel;
  ctx.fillRect(384,176,128,80);

  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}

function makeHaloTexture(T){
  const size=64, canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'), c=size/2;
  const g=ctx.createRadialGradient(c,c,0,c,c,c-1);
  g.addColorStop(0,'rgba(255,255,255,.95)');
  g.addColorStop(.28,'rgba(255,255,255,.48)');
  g.addColorStop(.64,'rgba(255,255,255,.10)');
  g.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=g;
  ctx.fillRect(0,0,size,size);
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;
  return tex;
}

function findFabricBaseMaterial(T,root){
  let cloth=null, plain=null;
  root.traverse(node=>{
    if(!node.isMesh)return;
    const mat=node.material;
    if(!mat?.isMeshStandardMaterial||mat.isMeshPhysicalMaterial||mat.transparent||mat.side!==T.FrontSide)return;
    if(mat.userData.deskFinish||mat.userData.tintFamily||typeof mat.customProgramCacheKey!=='function')return;
    if(!cloth && mat.bumpMap?.isCanvasTexture && mat.map?.isTexture)cloth=mat;
    else if(!plain && !mat.bumpMap && mat.map?.isTexture)plain=mat;
  });
  return cloth||plain;
}

// Remap deskBox face UVs to a target [u0,u1]x[v0,v1] sub-rectangle (faceIndex 0..5: +X,-X,+Y,-Y,+Z,-Z).
function mapBoxUVs(geo,outerFace,outerRect,otherRect){
  const uv=geo.attributes.uv;
  const perFace=uv.count/6;
  for(let i=0;i<uv.count;i++){
    const face=Math.floor(i/perFace);
    const [u0,u1,v0,v1]=face===outerFace?outerRect:otherRect;
    uv.setXY(i,u0+uv.getX(i)*(u1-u0),v0+uv.getY(i)*(v1-v0));
  }
}

function mergeIndexed(T,parts){
  let vertTotal=0, idxTotal=0;
  for(const g of parts){
    vertTotal+=g.attributes.position.count;
    idxTotal+=g.index.count;
  }
  const pos=new Float32Array(vertTotal*3);
  const norm=new Float32Array(vertTotal*3);
  const uv=new Float32Array(vertTotal*2);
  const idx=new Uint16Array(idxTotal);
  let vOff=0, iOff=0;
  for(const g of parts){
    const p=g.attributes.position, n=g.attributes.normal, u=g.attributes.uv, ix=g.index;
    pos.set(p.array,vOff*3);
    norm.set(n.array,vOff*3);
    uv.set(u.array,vOff*2);
    for(let i=0;i<ix.count;i++)idx[iOff+i]=ix.getX(i)+vOff;
    vOff+=p.count;
    iOff+=ix.count;
    g.dispose();
  }
  const merged=new T.BufferGeometry();
  merged.setAttribute('position',new T.BufferAttribute(pos,3));
  merged.setAttribute('normal',new T.BufferAttribute(norm,3));
  merged.setAttribute('uv',new T.BufferAttribute(uv,2));
  merged.setIndex(new T.BufferAttribute(idx,1));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function buildBumperGeometry(T){
  const H=.112, TH=.060, R=.021, Y=.070;
  const HALF_X=.416, HALF_Z=.346;
  const INNER_X=HALF_X-TH, INNER_Z=HALF_Z-TH;
  // UV rects on 512x256 texture (v=1 is canvas top y=0).
  const SIDE_NUM=[.01,.99,160/256,256/256];
  const FRONT_NUM=[.01,.99,80/256,160/256];
  const BLUE_PLAIN=[.04,.70,8/256,72/256];
  const STEEL=[.78,.96,10/256,70/256];

  const parts=[];
  const addRail=(w,h,d,x,y,z,outerFace,outerRect)=>{
    const g=deskBox(w,h,d,R);
    mapBoxUVs(g,outerFace,outerRect,BLUE_PLAIN);
    g.translate(x,y,z);
    parts.push(g);
  };
  // Four padded perimeter rails clearing all four wheels (wheel lugs end at |x|=.349, |z|=.278).
  addRail(HALF_X*2,H,TH,0,Y,INNER_Z+TH/2,4,FRONT_NUM);    // front (+Z)
  addRail(HALF_X*2,H,TH,0,Y,-(INNER_Z+TH/2),5,FRONT_NUM); // rear (-Z)
  addRail(TH,H,INNER_Z*2,-(INNER_X+TH/2),Y,0,1,SIDE_NUM); // left (-X, faces camera)
  addRail(TH,H,INNER_Z*2,INNER_X+TH/2,Y,0,0,SIDE_NUM);    // right (+X)

  // Four steel L-brackets bolting the bumper rails to the rover chassis plate.
  for(const sx of [-1,1])for(const sz of [-1,1]){
    const g=new T.BoxGeometry(.044,.018,.048);
    mapBoxUVs(g,-1,STEEL,STEEL);
    g.translate(sx*.21,.108,sz*.268);
    parts.push(g);
  }
  return mergeIndexed(T,parts);
}

export default function rover2022Charm(desk){
  const {T,model,stage,camera}=desk;
  const roverRoot=model?.targets?.get('cart-rover')?.root;
  const wheels=[0,1,2,3].map(i=>model?.details?.get('rover-wheel-'+i));
  const diodeGroup=model?.details?.get('rover-diode');
  const diodeMat=diodeGroup?.children?.[0]?.material;
  const roverButton=stage?.querySelector('[data-object="cart-rover"]');
  if(!roverRoot||wheels.some(w=>!w)||!diodeGroup||!diodeMat)return {};

  const baseMat=findFabricBaseMaterial(T,model.world);
  if(!baseMat)return {};

  const bumperTex=makeBumperTexture(T);
  const bumperMat=baseMat.clone();
  bumperMat.color.setHex(0xffffff);
  bumperMat.map=bumperTex;
  if(bumperMat.bumpMap)bumperMat.bumpScale=.008;
  bumperMat.roughness=.94;
  bumperMat.metalness=0;
  bumperMat.onBeforeCompile=baseMat.onBeforeCompile;
  bumperMat.customProgramCacheKey=baseMat.customProgramCacheKey;

  const bumperGeo=buildBumperGeometry(T);
  const bumperGroup=new T.Group();
  bumperGroup.userData.detail='rover-bumpers';
  const bumperMesh=new T.Mesh(bumperGeo,bumperMat);
  bumperMesh.castShadow=true;
  bumperMesh.receiveShadow=true;
  bumperGroup.add(bumperMesh);
  roverRoot.add(bumperGroup);
  desk.touchable(bumperGroup);

  // Soft glow halo for the 20:22 indicator sweep; matches opening[6] glow program, 0 draws at rest.
  const haloTex=makeHaloTexture(T);
  const haloGeo=new T.PlaneGeometry(.095,.095);
  const haloMat=new T.MeshBasicMaterial({
    map:haloTex,
    color:0x4b8be8,
    transparent:true,
    depthWrite:false,
    toneMapped:false,
    opacity:0,
  });
  const haloMesh=new T.Mesh(haloGeo,haloMat);
  haloMesh.visible=false;
  haloMesh.castShadow=haloMesh.receiveShadow=false;
  diodeGroup.add(haloMesh);

  const baseYaw=roverRoot.rotation.y;
  const probe=new T.Vector3(), camWorld=new T.Vector3(), haloLocal=new T.Vector3();

  function placeHalo(hex,opacity){
    haloMat.color.setHex(hex);
    haloMat.opacity=opacity;
    haloMesh.visible=true;
    camera.getWorldPosition(camWorld);
    diodeGroup.worldToLocal(haloLocal.copy(camWorld));
    if(haloLocal.lengthSq()>1e-6)haloLocal.normalize().multiplyScalar(.028);
    haloMesh.position.copy(haloLocal);
    haloMesh.lookAt(camWorld);
  }

  let inWindow=false, windowDayKey='', ranKey='';
  let clockTimer=0, reducedTimer=0;
  let pit=null; // {start, forced, reducedHold}

  const manualRunning=()=>roverButton?.getAttribute('aria-pressed')==='true';

  function roverInView(){
    if(roverButton?.hidden)return false;
    roverRoot.getWorldPosition(probe).applyMatrix4(camera.matrixWorldInverse);
    if(probe.z>-.5)return false;
    probe.applyMatrix4(camera.projectionMatrix);
    return Math.abs(probe.x)<1.05 && Math.abs(probe.y)<1.05;
  }

  function clearPit(){
    if(reducedTimer){clearTimeout(reducedTimer);reducedTimer=0;}
    if(!pit)return;
    pit=null;
    roverRoot.rotation.set(0,baseYaw,0);
    haloMesh.visible=false;
    haloMat.opacity=0;
  }

  function startPitCheck({forced=false,progress=0}={}){
    if(manualRunning())return false;
    clearPit();
    const now=performance.now();
    if(desk.reduced()){
      pit={start:now,forced,reducedHold:true};
      reducedTimer=setTimeout(()=>{
        reducedTimer=0;
        clearPit();
        desk.redraw();
      },1800);
      desk.redraw();
      return true;
    }
    const p=clamp(progress,0,.995);
    pit={start:now-p*PIT_DURATION*1000,forced,reducedHold:false};
    desk.redraw();
    return true;
  }

  function clearClockTimer(){
    if(!clockTimer)return;
    clearTimeout(clockTimer);
    clockTimer=0;
  }

  function syncSchedule(){
    clearClockTimer();
    if(document.hidden)return;
    const now=new Date();
    const next=msUntilPitTransition(now);
    inWindow=next.inWindow;
    windowDayKey=inWindow?pitDayKey(now):'';
    clockTimer=setTimeout(()=>{
      clockTimer=0;
      syncSchedule();
    },next.delay);
    if(inWindow && ranKey!==windowDayKey && desk.watching() && !manualRunning() && roverInView()){
      ranKey=windowDayKey;
      startPitCheck();
    }
  }

  function onVisibility(){
    if(document.hidden){
      clearClockTimer();
      return;
    }
    syncSchedule();
  }
  document.addEventListener('visibilitychange',onVisibility);
  syncSchedule();

  // Review hook to inspect or trigger the 20:22 pit check on demand.
  function reviewHook(action,opts={}){
    if(!action){
      return {
        active:Boolean(pit),
        inWindow,
        inView:roverInView(),
        reduced:Boolean(desk.reduced()),
        ranKey,
        t:pit?(performance.now()-pit.start)/1000:0,
      };
    }
    if(action==='stop'){clearPit();desk.redraw();return true;}
    if(action==='reset'){ranKey='';return true;}
    if(action==='run')return startPitCheck({forced:true,progress:opts.progress||0});
    return false;
  }
  window.__roverPitCheck=reviewHook;

  return {
    frame(time){
      if(!pit && inWindow && ranKey!==windowDayKey && desk.watching() && !manualRunning() && roverInView()){
        const now=new Date();
        if(isPitMinute(now)){
          ranKey=pitDayKey(now);
          startPitCheck();
        }else{
          inWindow=false;
        }
      }
      if(!pit)return false;
      if(manualRunning() || (!pit.forced && !desk.watching())){
        clearPit();
        return false;
      }
      if(pit.reducedHold){
        diodeMat.color.setHex(0x4b8be8);
        placeHalo(0x4b8be8,.72);
        return false;
      }
      const t=(time-pit.start)/1000;
      const sample=pitCheckSample(t);
      if(sample.done){
        clearPit();
        return false;
      }
      // room-actions.js sets wheel.rotation.y = wheelSpin + twitch in ZYX order before charms.frame runs;
      // adding each module's 0..2*pi offset here layers cleanly and settles with zero jump when done.
      for(let i=0;i<4;i++){
        if(sample.wheelOffsets[i])wheels[i].rotation.y+=sample.wheelOffsets[i];
      }
      roverRoot.rotation.set(sample.chassisPitch,baseYaw,sample.chassisRoll);
      diodeMat.color.setHex(sample.diodeHex);
      if(sample.diodeGlow>.02)placeHalo(sample.diodeHex,sample.diodeGlow*.85);
      else haloMesh.visible=false;
      return true;
    },
    dispose(){
      if(window.__roverPitCheck===reviewHook)delete window.__roverPitCheck;
      document.removeEventListener('visibilitychange',onVisibility);
      clearClockTimer();
      clearPit();
      haloMesh.removeFromParent();
      haloGeo.dispose();
      haloMat.dispose();
      haloTex.dispose();
      bumperGroup.removeFromParent();
      bumperGeo.dispose();
      bumperMat.dispose();
      bumperTex.dispose();
    },
  };
}
