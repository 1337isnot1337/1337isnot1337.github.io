// A faceted glass prism hung on a fine thread in the upper window pane, throwing a narrow
// additive sliver of spectrum across the desk that tracks the visitor's real solar hour.
import { batchDeskMeshes } from './desk-batch.js?v=2';
import { skyState } from './room-window-view.js?v=10';

const clamp=(value,low,high)=>Math.min(high,Math.max(low,value));
const smoothstep=(edge0,edge1,value)=>{
  const t=clamp((value-edge0)/(edge1-edge0),0,1);
  return t*t*(3-2*t);
};

// Wavelength stops in physical dispersion order: violet (more deviated, window side) to red.
// Balanced for additive light over green leather so both red-orange and violet tails stay legible.
const SPECTRUM=[
  [.14,186,108,255],
  [.26,86,152,255],
  [.38,62,212,236],
  [.50,92,198,116],
  [.63,242,210,84],
  [.75,255,130,48],
  [.88,255,64,56],
];

function sampleSpectrum(u){
  if(u<=SPECTRUM[0][0])return SPECTRUM[0].slice(1);
  const last=SPECTRUM[SPECTRUM.length-1];
  if(u>=last[0])return last.slice(1);
  for(let i=0;i<SPECTRUM.length-1;i++){
    const a=SPECTRUM[i],b=SPECTRUM[i+1];
    if(u<=b[0]){
      const t=smoothstep(a[0],b[0],u);
      return [
        a[1]+(b[1]-a[1])*t,
        a[2]+(b[2]-a[2])*t,
        a[3]+(b[3]-a[3])*t,
      ];
    }
  }
  return last.slice(1);
}

// Compute the solar visibility and desk landing point from the real window sun.
// Morning sun on the left of the window casts rightward; noon lands steeper near the rear center;
// afternoon sun on the right casts leftward. Absent once the sun drops below the ridge.
export function prismCausticState(now=new Date(),narrow=false){
  const sky=skyState(now);
  const visibility=smoothstep(.05,.26,sky.sunHeight);
  const elevation=clamp(sky.sunHeight,0,1);
  const x=(narrow?.05:.08)-sky.sunAzimuth*(narrow?1.58:2.75);
  const z=-.76+(1-elevation)*(narrow?.52:.62);
  const warmth=smoothstep(.55,.10,sky.sunHeight);
  return {visibility,x,z,warmth,sky};
}

function paintCausticTexture(T){
  const W=256,H=64;
  const canvas=document.createElement('canvas');
  canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d');
  const img=ctx.createImageData(W,H);
  const data=img.data;
  for(let y=0;y<H;y++){
    const v=(y+.5)/H;
    for(let x=0;x<W;x++){
      const u=(x+.5)/W;
      // Subtle slant along the facet slit; broad plateau keeps red and violet tails clear.
      const su=clamp(u+(v-.5)*.10,0,1);
      const envU=smoothstep(.03,.21,su)*smoothstep(.97,.79,su);
      const sigma=.155+.048*Math.sin(Math.PI*su);
      const dv=(v-.5)/sigma;
      const edgeV=smoothstep(.50,.30,Math.abs(v-.5));
      const envV=Math.exp(-.5*dv*dv)*edgeV;
      const intensity=envU*envV;
      const k=(y*W+x)*4;
      if(intensity<.001){
        data[k]=data[k+1]=data[k+2]=data[k+3]=0;
        continue;
      }
      const [r,g,b]=sampleSpectrum(su);
      // Slight sunlit overlap in the core keeps it reading as refracted daylight rather than paint.
      const core=intensity*envV*.12;
      const root=Math.sqrt(intensity);
      data[k]=Math.min(255,Math.round((r+255*core)*root));
      data[k+1]=Math.min(255,Math.round((g+244*core)*root));
      data[k+2]=Math.min(255,Math.round((b+218*core)*root));
      data[k+3]=Math.min(255,Math.round(255*root));
    }
  }
  ctx.putImageData(img,0,0);
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}

// Non-indexed 6-sided faceted crystal drop: sharp flat facet normals without enabling flatShading
// so it compiles into the window glass's existing shader program.
function buildCrystalGeometry(T){
  const sides=6;
  const ring=(r,y,phase)=>Array.from({length:sides},(_,i)=>{
    const a=i*Math.PI*2/sides+phase;
    return [Math.cos(a)*r,y,Math.sin(a)*r];
  });
  const top=[0,0,0];
  const r1=ring(.046,-.034,0);
  const r2=ring(.076,-.088,Math.PI/sides);
  const r3=ring(.065,-.216,Math.PI/sides);
  const tip=[0,-.292,0];
  const pos=[],uv=[];
  // Map each facet triangle across the facet texture so its outer edges catch bevel glints.
  const tri=(a,b,c,ua=[.5,.96],ub=[.06,.08],uc=[.94,.08])=>{
    pos.push(a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2]);
    uv.push(ua[0],ua[1],ub[0],ub[1],uc[0],uc[1]);
  };
  for(let i=0;i<sides;i++){
    const j=(i+1)%sides;
    tri(top,r1[j],r1[i],[.5,.96],[.10,.12],[.90,.12]);
    tri(r1[i],r1[j],r2[i],[.08,.92],[.92,.92],[.50,.08]);
    tri(r1[j],r2[j],r2[i],[.92,.92],[.92,.08],[.08,.08]);
    tri(r2[i],r2[j],r3[i],[.08,.94],[.92,.94],[.08,.06]);
    tri(r2[j],r3[j],r3[i],[.92,.94],[.92,.06],[.08,.06]);
    tri(r3[i],r3[j],tip,[.10,.90],[.90,.90],[.50,.04]);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

// Subtle cut-glass facet texture: translucent clear center, crisp bevel edge highlights and
// a faint internal prismatic glint so the hanging crystal reads as faceted glass against sky.
function paintCrystalTexture(T){
  const S=64;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=S;
  const ctx=canvas.getContext('2d');
  const bg=ctx.createLinearGradient(0,0,S,S);
  bg.addColorStop(0,'#8fb0c9');
  bg.addColorStop(.45,'#5c7c96');
  bg.addColorStop(.82,'#7ea2bd');
  bg.addColorStop(1,'#c6dfee');
  ctx.fillStyle=bg;
  ctx.fillRect(0,0,S,S);
  // Whisper of internal refraction along the lower facet corner.
  const prism=ctx.createLinearGradient(S*.18,S*.15,S*.85,S*.78);
  prism.addColorStop(0,'rgba(145,195,255,.18)');
  prism.addColorStop(.45,'rgba(255,248,220,.14)');
  prism.addColorStop(.85,'rgba(255,196,158,.18)');
  prism.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=prism;
  ctx.fillRect(4,4,S-8,S-8);
  // Crisp bright cut-glass facet edges.
  ctx.strokeStyle='rgba(252,254,255,.88)';
  ctx.lineWidth=3;
  ctx.strokeRect(1.5,1.5,S-3,S-3);
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}

function findFinishMaterial(T,root){
  let found=null;
  root.traverse(node=>{
    if(found||!node.isMesh)return;
    const mat=node.material;
    if(mat?.isMeshStandardMaterial&&!mat.isMeshPhysicalMaterial&&!mat.bumpMap&&!mat.transparent&&mat.userData.deskFinish&&mat.vertexColors&&mat.side===T.FrontSide){
      found=mat;
    }
  });
  return found;
}

export default function windowPrism(desk){
  const {T,model,stage,camera,scene}=desk;
  const sash=model?.targets?.get('window-sash')?.root;
  const rear=sash?.parent;
  const pane=sash?.children.find(m=>m.isMesh&&m.material?.transparent);
  const finishMat=model?.desk&&findFinishMaterial(T,model.desk);
  if(!sash||!rear||!pane||!finishMat)return;

  const narrow=model.targets.get('plant').root.position.x>-3;
  const deskW=narrow?5.6:9.6;
  const matW=deskW*(narrow?.75:.69);
  const matLeft=-matW/2-.04,matRight=matW/2-.04;
  const matFar=-.96,matNear=1.88;

  const left=model.windowBounds.min.x,right=model.windowBounds.max.x;
  const top=model.windowBounds.max.y;
  const center=(left+right)/2;
  // Hang in the right upper pane, clear of the center mullion, open drapes and sliding sash.
  const anchorX=center+.68;
  const anchorY=top-.035;
  const anchorZ=.205;
  const threadLen=.72;

  // Tiny static brass standoff hook anchored into the window head casing.
  const hookScratch=new T.Group(),hookParts=[],hookTemp=[];
  const addPart=(parent,list,temps,geo,color,roughness,metalness,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>{
    temps.push(geo);
    const m=new T.Mesh(geo,{color:new T.Color(color),roughness,metalness});
    m.position.set(x,y,z);m.rotation.set(rx,ry,rz);
    parent.add(m);list.push(m);
    return m;
  };
  addPart(hookScratch,hookParts,hookTemp,new T.CylinderGeometry(.016,.016,.012,10),0xb68b53,.32,.78,anchorX,anchorY+.012,.088,Math.PI/2);
  addPart(hookScratch,hookParts,hookTemp,new T.CylinderGeometry(.0055,.0055,.120,8),0xb68b53,.30,.80,anchorX,anchorY+.012,.146,Math.PI/2);
  addPart(hookScratch,hookParts,hookTemp,new T.TorusGeometry(.013,.004,6,12),0xc49a5d,.28,.82,anchorX,anchorY+.001,anchorZ,0,Math.PI/2);
  hookScratch.updateMatrixWorld(true);
  const hookGeo=batchDeskMeshes(hookParts,hookScratch,finishMat);
  hookGeo.computeBoundingBox();hookGeo.computeBoundingSphere();
  for(const g of hookTemp)g.dispose();
  const hookMesh=new T.Mesh(hookGeo,finishMat);
  hookMesh.castShadow=hookMesh.receiveShadow=false;
  rear.add(hookMesh);

  // Swinging pendulum and twisting thread/prism assembly.
  const pendulum=new T.Group();
  pendulum.userData.detail='window-prism';
  pendulum.position.set(anchorX,anchorY,anchorZ);
  rear.add(pendulum);

  const spinner=new T.Group();
  pendulum.add(spinner);

  // Thread, jump ring and faceted brass bail batched into one finish draw call.
  const cordScratch=new T.Group(),cordParts=[],cordTemp=[];
  addPart(cordScratch,cordParts,cordTemp,new T.CylinderGeometry(.0042,.0042,threadLen,6),0xd8d1c4,.78,.06,0,-threadLen/2,0);
  addPart(cordScratch,cordParts,cordTemp,new T.TorusGeometry(.016,.0036,6,12),0xc89f62,.28,.82,0,-threadLen+.012,0,0,Math.PI/2);
  addPart(cordScratch,cordParts,cordTemp,new T.CylinderGeometry(.011,.028,.030,6),0xc4995c,.30,.80,0,-threadLen-.011,0);
  cordScratch.updateMatrixWorld(true);
  const cordGeo=batchDeskMeshes(cordParts,cordScratch,finishMat);
  cordGeo.computeBoundingBox();cordGeo.computeBoundingSphere();
  for(const g of cordTemp)g.dispose();
  const cordMesh=new T.Mesh(cordGeo,finishMat);
  cordMesh.castShadow=cordMesh.receiveShadow=false;
  spinner.add(cordMesh);

  // Crystal prism reusing the window glass shader program (zero new shaders).
  const prismGeo=buildCrystalGeometry(T);
  const prismTex=paintCrystalTexture(T);
  const prismMat=pane.material.clone();
  prismMat.onBeforeCompile=pane.material.onBeforeCompile;
  prismMat.customProgramCacheKey=pane.material.customProgramCacheKey;
  prismMat.map=prismTex;
  prismMat.emissiveMap=prismTex;
  const crystalDay=new T.Color(0xdceefa),crystalNight=new T.Color(0x6e88a6);
  const glowDay=new T.Color(0xcce6ff),glowWarm=new T.Color(0xffe1be),glowNight=new T.Color(0x3a567a);
  prismMat.color.copy(crystalDay);
  prismMat.emissive.copy(glowDay);
  prismMat.emissiveIntensity=.14;
  prismMat.roughness=.05;
  prismMat.metalness=.76;
  prismMat.transparent=true;
  prismMat.depthWrite=false;
  prismMat.opacity=.50;

  const prismMesh=new T.Mesh(prismGeo,prismMat);
  prismMesh.position.set(0,-threadLen-.012,0);
  prismMesh.castShadow=prismMesh.receiveShadow=false;
  prismMesh.renderOrder=4;
  spinner.add(prismMesh);
  pendulum.updateMatrixWorld(true);
  desk.touchable(pendulum);

  // Additive spectral caustic sliver draped onto the desk surfaces (reuses opening[6] glow program).
  const SEG_U=12,SEG_V=3;
  const causticGeo=new T.PlaneGeometry(1,1,SEG_U,SEG_V);
  const causticPos=causticGeo.attributes.position;
  const causticUV=causticGeo.attributes.uv;
  const causticTex=paintCausticTexture(T);
  const causticMat=new T.MeshBasicMaterial({
    map:causticTex,
    transparent:true,
    depthWrite:false,
    toneMapped:false,
    blending:T.AdditiveBlending,
    polygonOffset:true,
    polygonOffsetFactor:-3,
    polygonOffsetUnits:-3,
    opacity:0,
  });
  const causticMesh=new T.Mesh(causticGeo,causticMat);
  causticMesh.castShadow=causticMesh.receiveShadow=false;
  causticMesh.renderOrder=3;
  causticMesh.visible=false;
  model.desk.add(causticMesh);

  const drapeCloth=model.targets.get('window-drapes')?.root.children.find(c=>c.userData.liveCloth)||null;
  const sunLight=scene.children.find(c=>c.isDirectionalLight&&c.castShadow)||null;
  const bookRoot=model.targets.get('book')?.root||null;
  const fileRoot=model.targets.get('file')?.root||null;
  const prismDeskX=anchorX/model.deskScale;
  const prismDeskZ=(-2.68+anchorZ+1.02)/model.deskScale;

  // Surface height lookup so the light sliver drapes cleanly across leather, wood, notebook and folder.
  function surfaceHeight(x,z,bookClosed,fileClosed){
    let y=x>=matLeft&&x<=matRight&&z>=matFar&&z<=matNear?.0455:-.0075;
    if(bookClosed&&bookRoot){
      const dx=x-bookRoot.position.x,dz=z-bookRoot.position.z;
      const c=Math.cos(-bookRoot.rotation.y),s=Math.sin(-bookRoot.rotation.y);
      const inv=1/bookRoot.scale.x;
      const lx=(dx*c-dz*s)*inv,lz=(dx*s+dz*c)*inv;
      if(Math.abs(lx)<=.635&&Math.abs(lz)<=.83){
        y=Math.max(y,bookRoot.position.y+bookRoot.scale.y*.220);
      }
    }
    if(fileClosed&&fileRoot){
      const dx=x-fileRoot.position.x,dz=z-fileRoot.position.z;
      const c=Math.cos(-fileRoot.rotation.y),s=Math.sin(-fileRoot.rotation.y);
      const inv=1/fileRoot.scale.x;
      const lx=(dx*c-dz*s)*inv,lz=(dx*s+dz*c)*inv;
      if(Math.abs(lx)<=.98&&Math.abs(lz)<=.68){
        y=Math.max(y,fileRoot.position.y+fileRoot.scale.y*.156);
      }
    }
    return y;
  }

  function drapeSliver(cx,cz,ux,uz,len,wid){
    // Cross product (+u) x (+v) must point +Y so the strip faces upward toward the camera.
    const wx=uz,wz=-ux;
    const bookClosed=Math.abs(model.cover?.rotation.z||0)<.08;
    const fileClosed=Math.abs(model.flap?.rotation.x||0)<.08;
    const halfX=deskW/2-.06;
    for(let i=0;i<causticPos.count;i++){
      const u=causticUV.getX(i)-.5,v=causticUV.getY(i)-.5;
      const px=clamp(cx+ux*(u*len)+wx*(v*wid),-halfX,halfX);
      const pz=clamp(cz+uz*(u*len)+wz*(v*wid),-1.18,2.10);
      const y=surfaceHeight(px,pz,bookClosed,fileClosed);
      causticPos.setXYZ(i,px,y,pz);
    }
    causticPos.needsUpdate=true;
    causticGeo.computeBoundingBox();
    causticGeo.computeBoundingSphere();
  }

  // Hidden keyboard target that surfaces only when the visitor tilts up to the window.
  const nav=stage.querySelector('.desk-objects');
  const button=document.createElement('button');
  button.type='button';
  button.dataset.object='window-prism';
  button.dataset.roomFixture='';
  button.setAttribute('aria-label','Window prism');
  button.hidden=true;
  button.style.pointerEvents='none';
  nav?.append(button);

  const worldPos=new T.Vector3(),lastCam=new T.Matrix4();
  function placeButton(focused){
    const drapes=drapeCloth?.morphTargetInfluences?.[0]||0;
    const r=stage.getBoundingClientRect();
    if(r.width<2||r.height<2||drapes>.65){button.hidden=true;return;}
    prismMesh.updateWorldMatrix(true,false);
    prismMesh.localToWorld(worldPos.set(0,-.14,0));
    worldPos.project(camera);
    const x=Math.round((worldPos.x+1)*.5*r.width*10)/10;
    const y=Math.round((1-worldPos.y)*.5*r.height*10)/10;
    const outside=worldPos.z>1||x<12||x>r.width-12||y<12||y>r.height-12;
    button.hidden=outside;
    button.toggleAttribute('data-outside',outside);
    if(outside)return;
    const w=44,h=68;
    if(focused){
      button.style.setProperty('--screen-x',x+'px');
      button.style.setProperty('--screen-y',y+'px');
      button.style.setProperty('--hit-width',w+'px');
      button.style.setProperty('--hit-height',h+'px');
      button.style.transform='translate(-50%,-50%)';
    }else{
      button.style.transform='matrix('+w+',0,0,'+h+','+(x-w/2)+','+(y-h/2)+')';
    }
  }
  button.addEventListener('focus',()=>placeButton(true));
  button.addEventListener('blur',()=>placeButton(false));

  let restSpin=.24,spin=restSpin,spinVel=0;
  let swingX=0,swingZ=0,swingVx=0,swingVz=0;
  let moving=false,kickDir=1,lastHover=0,lastBrushAt=0;
  let prevSashY=sash.position.y;
  let lastKey='';

  function impulse(spinKick,xKick,zKick){
    if(desk.reduced()){
      restSpin=(restSpin+.42)%(Math.PI*2);
      spin=restSpin;spinVel=swingX=swingZ=swingVx=swingVz=0;
      moving=false;
      syncVisuals(true);
      desk.redraw();
      return;
    }
    spinVel=clamp(spinVel+spinKick,-14,14);
    swingVx=clamp(swingVx+xKick,-1.8,1.8);
    swingVz=clamp(swingVz+zKick,-1.8,1.8);
    moving=true;
    desk.redraw();
  }
  pendulum.userData.draft=(spinKick,xKick,zKick)=>{if(!desk.reduced())impulse(spinKick,xKick,zKick);};

  function kick(){
    const dir=Math.abs(swingVz)>.08?Math.sign(swingVz):(kickDir=-kickDir);
    impulse(dir*9.6,.42,dir*1.32);
  }
  button.addEventListener('click',kick);

  function syncVisuals(force=false){
    const now=new Date();
    const state=prismCausticState(now,narrow);
    const night=desk.night();
    const drapes=drapeCloth?.morphTargetInfluences?.[0]||0;
    const sunFactor=sunLight?clamp((sunLight.intensity/2.16-.12)/.88,0,1):1;
    const drapeClear=1-smoothstep(.24,.64,drapes);
    const bookClosed=Math.abs(model.cover?.rotation.z||0)<.08?1:0;
    const fileClosed=Math.abs(model.flap?.rotation.x||0)<.08?1:0;

    // Quantize slow solar changes to ~15s buckets when still so rest stays deterministic.
    const hourBucket=Math.round(state.sky.hour*240);
    const key=[
      hourBucket,Math.round(night*100),Math.round(drapes*100),Math.round(sunFactor*100),
      Math.round(swingX*400),Math.round(swingZ*400),Math.round(spin*250),bookClosed,fileClosed,
    ].join('/');
    if(!force&&key===lastKey)return;
    lastKey=key;

    pendulum.rotation.set(swingX,0,swingZ);
    spinner.rotation.y=spin;

    // Crystal appearance shifts quietly with sun elevation, night lighting and facet turn.
    const dayVis=state.visibility*(1-night)*drapeClear*sunFactor;
    const facetFlash=.5+.5*Math.cos((spin-restSpin)*6);
    prismMat.color.copy(crystalDay).lerp(crystalNight,night);
    prismMat.emissive.copy(glowDay).lerp(glowWarm,state.warmth*.65).lerp(glowNight,night);
    prismMat.emissiveIntensity=.03+dayVis*(.14+.22*facetFlash*(moving?1:.25));
    prismMat.opacity=.40+.14*(1-night);

    const deltaSpin=spin-restSpin;
    const facetWindow=moving?.74+.26*Math.cos(deltaSpin*6):1;
    const opacity=dayVis*facetWindow*.27;
    causticMat.opacity=opacity;
    causticMesh.visible=opacity>.004;
    if(!causticMesh.visible)return;

    // Swinging and turning the prism sweeps the refracted sliver smoothly across the desk.
    const sweepX=Math.sin(swingZ)*1.65+Math.sin(deltaSpin)*.55;
    const sweepZ=Math.sin(swingX)*.85+(1-Math.cos(deltaSpin))*.16;
    const cx=state.x+sweepX;
    const cz=state.z+sweepZ;
    const baseAngle=Math.atan2(cx-prismDeskX,cz-prismDeskZ);
    const angle=baseAngle+swingZ*.35+Math.sin(deltaSpin)*.26;
    const ux=Math.sin(angle),uz=Math.cos(angle);
    const len=(narrow?.60:.78)*(1+.15*(1-clamp(state.sky.sunHeight,0,1)));
    const wid=narrow?.16:.19;
    drapeSliver(cx,cz,ux,uz,len,wid);
  }

  // Light mouse brush directly over the hanging prism while the window is in view.
  const canvas=stage.querySelector('canvas');
  const ray=new T.Raycaster(),ndc=new T.Vector2();
  let lastPointerX=0,insidePrism=false;
  function onMove(e){
    if(e.pointerType!=='mouse'||e.buttons!==0||!model.outdoors.visible||!desk.watching())return;
    if((drapeCloth?.morphTargetInfluences?.[0]||0)>.62){insidePrism=false;return;}
    const r=canvas.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom){insidePrism=false;return;}
    ndc.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);
    ray.setFromCamera(ndc,camera);
    const hit=ray.intersectObject(prismMesh,false).length>0;
    if(hit&&!insidePrism){
      const now=performance.now();
      if(now-lastBrushAt>280){
        lastBrushAt=now;
        const dir=e.clientX-lastPointerX>=0?1:-1;
        impulse(dir*3.6,.12,dir*.26);
      }
    }
    insidePrism=hit;
    lastPointerX=e.clientX;
  }
  stage.addEventListener('pointermove',onMove,{passive:true});

  // Advance slowly with the real solar hour if the visitor leaves the desk open.
  const hourTimer=setInterval(()=>{
    if(!desk.watching()||desk.lampOn())return;
    if(prismCausticState(new Date(),narrow).visibility>.004)desk.redraw();
  },120000);

  syncVisuals(true);
  lastCam.copy(camera.matrixWorld);
  placeButton(false);

  return {
    parts:['window-prism'],
    hover(id,amount){
      if(id!=='window-prism')return false;
      if(amount>0&&lastHover===0){
        const now=performance.now();
        if(now-lastBrushAt>280){
          lastBrushAt=now;
          kickDir=-kickDir;
          impulse(kickDir*2.8,.09,kickDir*.18);
        }
      }
      lastHover=amount;
      return false;
    },
    tap(part){
      if(part!=='window-prism')return false;
      kick();
      return true;
    },
    drag(part,dx,dy){
      if(part!=='window-prism')return false;
      if(desk.reduced()){
        impulse(0,0,0);
        return true;
      }
      impulse(dx*34,dy*2.4,dx*3.8);
      return true;
    },
    frame(_time,dt){
      if(!lastCam.equals(camera.matrixWorld)){
        lastCam.copy(camera.matrixWorld);
        placeButton(document.activeElement===button);
      }
      // Opening or closing the window sash sends a soft breeze across the hanging crystal.
      const sashDelta=sash.position.y-prevSashY;
      prevSashY=sash.position.y;
      if(Math.abs(sashDelta)>.002&&!desk.reduced()){
        const sign=Math.sign(sashDelta);
        spinVel=clamp(spinVel+sign*1.2,-10,10);
        swingVx=clamp(swingVx+sign*.16,-1.0,1.0);
        swingVz=clamp(swingVz+.08,-1.0,1.0);
        moving=true;
      }
      if(moving){
        if(desk.reduced()){
          spin=restSpin;spinVel=swingX=swingZ=swingVx=swingVz=0;
          moving=false;
        }else{
          const sub=2,h=dt/sub;
          for(let s=0;s<sub;s++){
            const ax=-19*swingX-2.5*swingVx;
            const az=-19*swingZ-2.5*swingVz;
            swingVx+=ax*h;swingVz+=az*h;
            swingX=clamp(swingX+swingVx*h,-.26,.26);
            swingZ=clamp(swingZ+swingVz*h,-.26,.26);
            const aspin=-9.2*(spin-restSpin)-2.75*spinVel;
            spinVel+=aspin*h;
            spin+=spinVel*h;
          }
          if(Math.abs(swingX)<.002&&Math.abs(swingZ)<.002&&Math.abs(swingVx)<.014&&Math.abs(swingVz)<.014&&
             Math.abs(spin-restSpin)<.008&&Math.abs(spinVel)<.025){
            swingX=swingZ=swingVx=swingVz=spinVel=0;
            spin=restSpin;
            moving=false;
          }
        }
      }
      syncVisuals(false);
      return moving;
    },
    dispose(){
      clearInterval(hourTimer);
      stage.removeEventListener('pointermove',onMove);
      button.remove();
      hookMesh.removeFromParent();
      pendulum.removeFromParent();
      causticMesh.removeFromParent();
      hookGeo.dispose();
      cordGeo.dispose();
      prismGeo.dispose();
      prismTex.dispose();
      prismMat.dispose();
      causticGeo.dispose();
      causticMat.dispose();
      causticTex.dispose();
    },
  };
}
