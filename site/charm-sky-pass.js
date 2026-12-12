// Two rare ambient sky events loaded lazily through desk-charms.js:
// a sunlit low-orbit satellite fading into Earth's shadow across the night window,
// and an afternoon cumulus cloud softening and warming back the desk's sun patch.
import { skyState } from './room-window-view.js?v=11';

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const smoothstep=(e0,e1,v)=>{
  const t=clamp((v-e0)/(e1-e0),0,1);
  return t*t*(3-2*t);
};
const randRange=([lo,hi])=>lo+Math.random()*(hi-lo);

// Inclined great-circle arcs on the R=26.2 sky dome (az, el in radians).
// Each enters near one casing, crosses the vertical mullion, and reaches Earth's
// shadow in clear night sky inside the far pane.
const SKY_RADIUS=26.2, SKY_ORIGIN_Y=3.0;
export const SATELLITE_TRACKS=[
  {a:[-.58,.33],b:[.22,.43]}, // SW to NE climbing
  {a:[-.56,.43],b:[.22,.34]}, // WNW to ESE descending
  {a:[.42,.34],b:[-.38,.43]}, // E to NW climbing
  {a:[.42,.43],b:[-.36,.34]}, // ENE to WSW descending
];

const FIRST_WAIT=[75000,150000];
const PASS_GAP=[180000,300000];
const SAT_DURATION=[22000,38000];
const CLOUD_DURATION=[11000,13500];

function skyDir(az,el){
  const ce=Math.cos(el);
  return [Math.sin(az)*ce,Math.sin(el),-Math.cos(az)*ce];
}

// Great-circle slerp between two unit directions on the sky dome, with gentle
// culmination foreshortening like a circular low-Earth orbit.
export function satellitePoint(trackIndex,u){
  const {a,b}=SATELLITE_TRACKS[((trackIndex%SATELLITE_TRACKS.length)+SATELLITE_TRACKS.length)%SATELLITE_TRACKS.length];
  const p0=skyDir(a[0],a[1]), p1=skyDir(b[0],b[1]);
  const dot=clamp(p0[0]*p1[0]+p0[1]*p1[1]+p0[2]*p1[2],-1,1);
  const omega=Math.acos(dot);
  const s=clamp(u+.032*Math.sin(2*Math.PI*u),0,1);
  let x,y,z;
  if(omega<1e-4){
    x=p0[0]+(p1[0]-p0[0])*s;
    y=p0[1]+(p1[1]-p0[1])*s;
    z=p0[2]+(p1[2]-p0[2])*s;
  }else{
    const sinO=Math.sin(omega);
    const w0=Math.sin((1-s)*omega)/sinO, w1=Math.sin(s*omega)/sinO;
    x=p0[0]*w0+p1[0]*w1;
    y=p0[1]*w0+p1[1]*w1;
    z=p0[2]*w0+p1[2]*w1;
  }
  return [x*SKY_RADIUS,SKY_ORIGIN_Y+y*SKY_RADIUS,z*SKY_RADIUS];
}

// Steady sunlit cruise (no blinking) followed by smooth penumbral reddening into umbra.
export function satelliteState(u){
  const entry=smoothstep(0,.04,u);
  const steady=.86+.14*Math.sin(clamp(u,0,1)*Math.PI*.85);
  const eclipse=smoothstep(.76,1,u);
  const umbra=Math.pow(1-eclipse,1.8);
  return {
    opacity:entry*steady*umbra,
    redden:clamp(eclipse*1.15,0,1),
    scale:.86+.20*steady*(.4+.6*umbra),
  };
}

// Organic cumulus cloud shadow envelope: zero with flat slope at 0 and 1,
// lingering gently through mid-pass before warming back.
export function cloudEnvelope(u){
  if(u<=0||u>=1)return 0;
  const s=Math.sin(Math.PI*u);
  return clamp(s*s*(.82+.18*s+.06*Math.sin(2*Math.PI*u)),0,1);
}

export function skyEligibility(sky,{lampOn=false,night=0,windowVisible=false,drapeCover=0}={}){
  const open=drapeCover<.85;
  return {
    satellite:sky.darkness>=.85 && windowVisible && open,
    cloud:sky.sunHeight>.08 && sky.darkness<.15 && !lampOn && night<.05 && open,
  };
}

function makeSatelliteTexture(T){
  const size=64, canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d');
  const c=size/2;
  const grad=ctx.createRadialGradient(c,c,0,c,c,c-2);
  grad.addColorStop(0,'rgba(255,255,255,1)');
  grad.addColorStop(.16,'rgba(255,255,255,.98)');
  grad.addColorStop(.26,'rgba(255,255,255,.36)');
  grad.addColorStop(.44,'rgba(255,255,255,.11)');
  grad.addColorStop(.72,'rgba(255,255,255,.02)');
  grad.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=grad;
  ctx.fillRect(0,0,size,size);
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;
  return tex;
}

export default function skyPassCharm(desk){
  const {T,scene,camera,model}=desk;
  const outdoors=model?.outdoors;
  const sun=scene?.children.find(c=>c.isDirectionalLight && c.castShadow);
  const fill=scene?.children.find(c=>c.isDirectionalLight && !c.castShadow);
  const skyLight=scene?.children.find(c=>c.isHemisphereLight);
  if(!outdoors||!sun||!skyLight)return {};

  const daySunColor=sun.color.clone();
  const cloudSunColor=new T.Color(0xd2e2f4);
  const cloudSkyColor=new T.Color(0xe2ecf6);
  const sunlitSatColor=new T.Color(0xf6f6ee);
  const penumbraColor=new T.Color(0xc98456);
  const camWorld=new T.Vector3();

  // Matches desk-surfaces.js opening[6] glow program so zero new shaders compile.
  const satTex=makeSatelliteTexture(T);
  const satGeo=new T.PlaneGeometry(.32,.32);
  const satMat=new T.MeshBasicMaterial({
    map:satTex,
    transparent:true,
    depthWrite:false,
    toneMapped:false,
    opacity:0,
  });
  const satMesh=new T.Mesh(satGeo,satMat);
  satMesh.visible=false;
  satMesh.renderOrder=1;
  satMesh.castShadow=satMesh.receiveShadow=false;
  outdoors.add(satMesh);

  const drapes=model.targets?.get('window-drapes')?.root.children.filter(c=>c.userData.liveCloth)||[];
  const drapeCover=()=>drapes.reduce((max,c)=>Math.max(max,c.morphTargetInfluences?.[0]||0),0);

  let active=null;
  let trackCursor=Math.floor(Math.random()*SATELLITE_TRACKS.length);
  const born=performance.now();
  let nextSat=born+randRange(FIRST_WAIT);
  let nextCloud=born+randRange(FIRST_WAIT);

  function clearActive(){
    if(!active)return;
    active=null;
    satMesh.visible=false;
    satMat.opacity=0;
    sun.color.copy(daySunColor);
  }

  function startSatellite(now,{duration=randRange(SAT_DURATION),track=trackCursor++,progress=0,forced=false}={}){
    if(desk.reduced())return false;
    clearActive();
    const u=clamp(progress,0,.995);
    active={kind:'satellite',start:now-u*duration,duration,track,forced};
    if(!forced)nextSat=now+duration+randRange(PASS_GAP);
    satMesh.visible=true;
    desk.redraw();
    return true;
  }

  function startCloud(now,{duration=randRange(CLOUD_DURATION),progress=0,forced=false}={}){
    if(desk.reduced())return false;
    clearActive();
    const u=clamp(progress,0,.995);
    active={kind:'cloud',start:now-u*duration,duration,forced};
    if(!forced)nextCloud=now+duration+randRange(PASS_GAP);
    desk.redraw();
    return true;
  }

  desk.every(20000,35000,()=>{
    if(active||desk.reduced()||!desk.watching())return;
    const now=performance.now();
    const eligible=skyEligibility(skyState(new Date()),{
      lampOn:desk.lampOn(),
      night:desk.night(),
      windowVisible:Boolean(outdoors.visible),
      drapeCover:drapeCover(),
    });
    if(eligible.satellite && now>=nextSat){
      startSatellite(now);
      return;
    }
    if(eligible.cloud && now>=nextCloud){
      startCloud(now);
    }
  });

  // Review hook for the desk harness to force either rare event on demand.
  function trigger(kind,opts={}){
    if(!kind){
      const sky=skyState(new Date());
      return {
        active:active?.kind||null,
        skyDarkness:sky.darkness,
        sunHeight:sky.sunHeight,
        windowVisible:Boolean(outdoors.visible),
        drapeCover:drapeCover(),
      };
    }
    if(kind==='stop'){clearActive();desk.redraw();return true;}
    const now=performance.now();
    if(kind==='satellite')return startSatellite(now,{...opts,forced:true});
    if(kind==='cloud')return startCloud(now,{...opts,forced:true});
    return false;
  }
  window.__skyPass=trigger;

  return {
    frame(time){
      if(!active)return false;
      if(desk.reduced() || !desk.watching()){
        clearActive();
        return false;
      }
      const u=(time-active.start)/active.duration;
      if(u>=1){
        clearActive();
        return false;
      }
      if(active.kind==='satellite'){
        if(!active.forced && (!outdoors.visible || drapeCover()>=.92)){
          clearActive();
          return false;
        }
        const [x,y,z]=satellitePoint(active.track,u);
        const state=satelliteState(u);
        satMesh.position.set(x,y,z);
        camera.getWorldPosition(camWorld);
        satMesh.lookAt(camWorld);
        satMesh.scale.setScalar(state.scale);
        satMat.color.lerpColors(sunlitSatColor,penumbraColor,state.redden);
        satMat.opacity=state.opacity;
        satMesh.visible=state.opacity>.002;
        // A point of light beyond the glass, and below it a change of light: neither moves a shadow.
        return 'unshadowed';
      }
      const night=desk.night();
      if(night>=.98){
        clearActive();
        return false;
      }
      const cover=cloudEnvelope(u)*(1-night);
      sun.intensity*=1-.68*cover;
      sun.color.lerpColors(daySunColor,cloudSunColor,.56*cover);
      skyLight.intensity+=.14*cover;
      skyLight.color.lerp(cloudSkyColor,.30*cover);
      if(fill)fill.intensity*=1-.16*cover;
      return 'unshadowed';
    },
    dispose(){
      if(window.__skyPass===trigger)delete window.__skyPass;
      clearActive();
      satMesh.removeFromParent();
      satGeo.dispose();
      satMat.dispose();
      satTex.dispose();
    },
  };
}
