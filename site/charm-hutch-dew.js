// A quiet dewdrop that occasionally gathers at the lowest leaf tip of the hanging
// hutch ivy, swells until gravity breaks surface tension, drops onto the wood below
// with a light vine recoil, and spreads into a fading ripple before returning to rest.

export const GATHER_MS=2200, FALL_MS=480, FLATTEN_MS=65, RIPPLE_MS=1250;
const DROP_HEIGHT=.058, WOOD_Y=-.010;

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const smoothstep=(e0,e1,v)=>{
  const t=clamp((v-e0)/(e1-e0),0,1);
  return t*t*(3-2*t);
};

// Pure phase geometry for the droplet and ripple so the motion is directly testable.
export function dewdropPose(phase,elapsed,startY,landY){
  if(phase==='gather'){
    const u=clamp(elapsed/GATHER_MS,0,1);
    const swell=1-Math.pow(1-Math.min(1,u/.74),2.2);
    const hang=smoothstep(.62,1,u);
    const quiver=hang*.055*Math.sin(elapsed*.038);
    const sx=swell*(1-.14*hang)*(1+quiver);
    const sy=swell*(1+.46*hang)*(1-quiver);
    return {dropVisible:swell>.01,y:startY,sx,sy,sz:sx,rippleVisible:false,rippleScale:.16,rippleOpacity:0,done:false};
  }
  if(phase==='fall'){
    const u=clamp(elapsed/FALL_MS,0,1);
    const sy=lerp(1.38,1.72,u);
    const sx=lerp(.88,.72,u);
    const y=lerp(startY,landY+DROP_HEIGHT*sy,u*u);
    return {dropVisible:true,y,sx,sy,sz:sx,rippleVisible:false,rippleScale:.16,rippleOpacity:0,done:false};
  }
  const f=clamp(elapsed/FLATTEN_MS,0,1);
  const r=clamp(elapsed/RIPPLE_MS,0,1);
  const sy=lerp(1,.14,f);
  const sx=lerp(.85,1.55,f);
  const rippleScale=.16+.84*(1-Math.pow(1-r,2.3));
  const rippleOpacity=smoothstep(0,.07,r)*Math.pow(1-r,1.75)*.68;
  return {
    dropVisible:f<1,y:landY+DROP_HEIGHT*sy,sx,sy,sz:sx,
    rippleVisible:r<1&&rippleOpacity>.003,rippleScale,rippleOpacity,done:r>=1,
  };
}

function makeDropGeometry(T){
  // LatheGeometry requires bottom-to-top order for outward-facing normals.
  const profile=[
    [0,-DROP_HEIGHT],[.009,-.056],[.016,-.051],[.019,-.043],
    [.017,-.033],[.012,-.022],[.0065,-.012],[.0028,-.004],[0,0],
  ];
  const geo=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),14);
  geo.computeVertexNormals();
  const pos=geo.attributes.position, count=pos.count;
  const colors=new Float32Array(count*3), finishes=new Uint8Array(count*2);
  const topTint=new T.Color(0x8fb888), midTint=new T.Color(0xc4e0c6), rimTint=new T.Color(0xe6f3e4), c=new T.Color();
  for(let i=0;i<count;i++){
    const t=clamp(-pos.getY(i)/DROP_HEIGHT,0,1);
    if(t<.5)c.lerpColors(topTint,midTint,t*2);
    else c.lerpColors(midTint,rimTint,(t-.5)*2);
    colors[i*3]=c.r;colors[i*3+1]=c.g;colors[i*3+2]=c.b;
    finishes[i*2]=Math.round((.09-.03*t)*255);
    finishes[i*2+1]=Math.round((.52-.12*t)*255);
  }
  geo.setAttribute('color',new T.BufferAttribute(colors,3));
  geo.setAttribute('deskFinish',new T.BufferAttribute(finishes,2,true));
  return geo;
}

function makeRippleTexture(T){
  const size=96, canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'), c=size/2;
  const sheen=ctx.createRadialGradient(c,c,0,c,c,c*.88);
  sheen.addColorStop(0,'rgba(244,250,240,.14)');
  sheen.addColorStop(.55,'rgba(244,250,240,.06)');
  sheen.addColorStop(1,'rgba(244,250,240,0)');
  ctx.fillStyle=sheen;ctx.fillRect(0,0,size,size);

  const ring=(radius,width,alpha)=>{
    const g=ctx.createRadialGradient(c,c,Math.max(0,radius-width),c,c,radius+width);
    g.addColorStop(0,'rgba(255,255,255,0)');
    g.addColorStop(.45,`rgba(255,255,255,${alpha})`);
    g.addColorStop(.62,`rgba(255,255,255,${alpha*.85})`);
    g.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=g;
    ctx.beginPath();ctx.arc(c,c,radius+width,0,Math.PI*2);ctx.fill();
  };
  ring(c*.78,4.2,.92);
  ring(c*.48,3.0,.42);

  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;
  return tex;
}

function findLowestTip(T,root){
  root.updateMatrixWorld(true);
  const invRoot=new T.Matrix4().copy(root.matrixWorld).invert();
  const toRoot=new T.Matrix4(), v=new T.Vector3();
  let best=null;
  root.traverse(node=>{
    if(!node.isMesh||!node.geometry?.attributes?.position)return;
    toRoot.multiplyMatrices(invRoot,node.matrixWorld);
    const pos=node.geometry.attributes.position;
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(toRoot);
      if(!best||v.y<best.y)best=v.clone();
    }
  });
  return best;
}

function findLandingY(T,model,x,z){
  const scope=model.targets?.get('scope')?.root;
  if(!scope)return WOOD_Y;
  model.desk.updateWorldMatrix(true,false);
  scope.updateWorldMatrix(true,true);
  const box=new T.Box3().setFromObject(scope);
  if(box.isEmpty())return WOOD_Y;
  box.applyMatrix4(new T.Matrix4().copy(model.desk.matrixWorld).invert());
  if(x>=box.min.x-.06&&x<=box.max.x+.06&&z>=box.min.z-.06&&z<=box.max.z+.06)return box.max.y+.002;
  return WOOD_Y;
}

export default function hutchDewCharm(desk){
  const {T,camera,model}=desk;
  const tendril=model?.details?.get('hutch-vine--1');
  const waterMat=model?.details?.get('dew')?.children?.[0]?.material;
  if(!tendril||!waterMat||!model.desk)return {};

  const localTip=findLowestTip(T,tendril);
  if(!localTip)return {};

  // Reuse the cutting's room-lit water material (opening[0]) and unlit texture glow (opening[6]) so 0 new shaders compile.
  const dropGeo=makeDropGeometry(T);
  const dropMesh=new T.Mesh(dropGeo,waterMat);
  dropMesh.visible=false;
  dropMesh.castShadow=dropMesh.receiveShadow=false;
  model.desk.add(dropMesh);

  const rippleTex=makeRippleTexture(T);
  const rippleGeo=new T.PlaneGeometry(.40,.40);
  const rippleMat=new T.MeshBasicMaterial({
    map:rippleTex,transparent:true,depthWrite:false,toneMapped:false,
    polygonOffset:true,polygonOffsetFactor:-2,opacity:0,
  });
  const rippleMesh=new T.Mesh(rippleGeo,rippleMat);
  rippleMesh.rotation.x=-Math.PI/2;
  rippleMesh.visible=false;
  rippleMesh.castShadow=rippleMesh.receiveShadow=false;
  model.desk.add(rippleMesh);

  const dayTint=new T.Color(0xf4f7ef), nightTint=new T.Color(0xcab894);
  const tipWorld=new T.Vector3(), tipDesk=new T.Vector3(), invDesk=new T.Matrix4();
  let active=null;

  function updateTipInDesk(){
    tendril.updateWorldMatrix(true,false);
    model.desk.updateWorldMatrix(true,false);
    tipWorld.copy(localTip).applyMatrix4(tendril.matrixWorld);
    tipDesk.copy(tipWorld).applyMatrix4(invDesk.copy(model.desk.matrixWorld).invert());
  }

  function tipOnScreen(){
    if(!tendril.visible||!tendril.parent?.visible)return false;
    tendril.updateWorldMatrix(true,false);
    tipWorld.copy(localTip).applyMatrix4(tendril.matrixWorld).project(camera);
    return Math.abs(tipWorld.x)<=1.05&&Math.abs(tipWorld.y)<=1.05&&tipWorld.z>=-1&&tipWorld.z<=1;
  }

  function clearActive(){
    active=null;
    dropMesh.visible=false;
    rippleMesh.visible=false;
    rippleMat.opacity=0;
  }

  function start(now,{phase='gather',elapsed=0,forced=false}={}){
    if(desk.reduced())return false;
    if(!forced&&!tipOnScreen())return false;
    updateTipInDesk();
    const landY=findLandingY(T,model,tipDesk.x,tipDesk.z);
    active={
      phase,start:now-elapsed,
      x:tipDesk.x,y:tipDesk.y,z:tipDesk.z,landY,
      forced,
    };
    desk.redraw();
    return true;
  }

  desk.every(65000,115000,()=>{
    if(active||desk.reduced()||!desk.watching())return;
    start(performance.now());
  });

  // Review hook for the desk harness to inspect gather, fall and splash on demand.
  function trigger(phase='gather',elapsed=0){
    if(phase==='stop'){clearActive();desk.redraw();return true;}
    if(phase==='status'){
      updateTipInDesk();
      return {active:active?.phase||null,tip:tipDesk.toArray(),onScreen:tipOnScreen()};
    }
    return start(performance.now(),{phase,elapsed,forced:true});
  }
  window.__hutchDew=trigger;

  return {
    frame(time){
      if(!active)return false;
      if(desk.reduced()||!desk.watching()||!tendril.parent?.visible){
        clearActive();return false;
      }
      if(active.phase==='gather'){
        updateTipInDesk();
        active.x=tipDesk.x;active.y=tipDesk.y+.005;active.z=tipDesk.z;
        const elapsed=time-active.start;
        const shaken=!active.forced&&elapsed>=GATHER_MS*.38&&Math.abs(tendril.rotation.z)>.045;
        if(elapsed>=GATHER_MS||shaken){
          active.phase='fall';
          active.start=time;
          active.landY=findLandingY(T,model,active.x,active.z);
          if(!shaken)desk.brushVine?.('hutch-vine--1',.0045,-.010);
        }
      }
      if(active.phase==='fall'&&time-active.start>=FALL_MS){
        active.phase='splash';
        active.start+=FALL_MS;
      }
      const pose=dewdropPose(active.phase,Math.max(0,time-active.start),active.y,active.landY);
      if(pose.done){clearActive();return false;}
      dropMesh.visible=pose.dropVisible;
      if(pose.dropVisible){
        dropMesh.position.set(active.x,pose.y,active.z);
        dropMesh.scale.set(pose.sx,pose.sy,pose.sz);
      }
      rippleMesh.visible=pose.rippleVisible;
      if(pose.rippleVisible){
        rippleMesh.position.set(active.x,active.landY+.003,active.z);
        rippleMesh.scale.setScalar(pose.rippleScale);
        rippleMat.color.lerpColors(dayTint,nightTint,desk.night());
        rippleMat.opacity=pose.rippleOpacity;
      }
      return true;
    },
    dispose(){
      if(window.__hutchDew===trigger)delete window.__hutchDew;
      clearActive();
      dropMesh.removeFromParent();
      rippleMesh.removeFromParent();
      dropGeo.dispose();
      rippleGeo.dispose();
      rippleMat.dispose();
      rippleTex.dispose();
    },
  };
}
