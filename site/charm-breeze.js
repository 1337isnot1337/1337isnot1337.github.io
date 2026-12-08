// One valley-breeze conductor for the open window: no new objects, zero frames when the
// sash is shut or between gusts, and a distance-ordered wave across the room when air enters.
import { BOARD_PRINTS } from './desk-prints.js?v=2';

const clamp=(value,low,high)=>Math.min(high,Math.max(low,value));

const DRAPE_START=0, DRAPE_DUR=2.45;
const PAPER_START=1.18, PAPER_DUR=2.05;
const TOTAL_DUR=PAPER_START+PAPER_DUR;

// Distance-ordered cues from the open window outward across the study (seconds).
export const WAVE_CUES=[
  {at:.14,kind:'prism',scale:1},
  {at:.42,kind:'vine',side:-1,scale:1},
  {at:.55,kind:'vine',side:1,scale:.92},
  {at:.62,kind:'prism',scale:.45},
  {at:.72,kind:'print',index:0,scale:.92},
  {at:.80,kind:'vine',side:-1,scale:.38},
  {at:.83,kind:'print',index:1,scale:1.0},
  {at:.92,kind:'vine',side:1,scale:.34},
  {at:.95,kind:'print',index:2,scale:1.05},
  {at:1.07,kind:'print',index:3,scale:.98},
  {at:1.19,kind:'print',index:4,scale:.94},
  {at:1.31,kind:'print',index:5,scale:.88},
  {at:1.48,kind:'calendar',scale:1},
  {at:1.80,kind:'calendar',scale:.48},
];

export function isWinter(now=new Date()){
  return (now.getMonth()+1)%12<3;
}

export function breezeIntervals(now=new Date()){
  // Winter gusts arrive less often while leaving winter window frost untouched.
  return isWinter(now)?[85000,145000]:[38000,72000];
}

// Smooth inward swell with a lingering ripple; zero with flat slope at both ends.
export function drapeEnvelope(u){
  if(u<=0||u>=1)return 0;
  const shape=Math.sin(Math.PI*Math.pow(u,.74));
  return shape*shape*(.84+.16*Math.sin(u*Math.PI*3.4));
}

// Smooth lift of a loose sheet's free corner with a faint flutter near the crest.
export function paperEnvelope(u){
  if(u<=0||u>=1)return 0;
  const shape=Math.sin(Math.PI*Math.pow(u,.80));
  return shape*shape*(.86+.14*Math.sin(u*Math.PI*5));
}

function copyUniformAttributes(T,fromGeo,toGeo){
  const count=toGeo.attributes.position.count;
  for(const name of ['color','deskFinish']){
    const src=fromGeo.attributes[name];
    if(!src)continue;
    const size=src.itemSize,data=new src.array.constructor(count*size);
    for(let i=0;i<count;i++)for(let j=0;j<size;j++)data[i*size+j]=src.array[j];
    toGeo.setAttribute(name,new T.BufferAttribute(data,size,src.normalized));
  }
}

export default function valleyBreeze(desk){
  const {T,model,stage}=desk;
  const sash=model?.targets?.get('window-sash')?.root;
  const rear=sash?.parent;
  if(!sash||!rear)return {};

  const sashButton=stage?.querySelector('[data-object="window-sash"]')||null;
  const mid=model.windowBounds?(model.windowBounds.min.y+model.windowBounds.max.y)/2:sash.position.y;
  const isSashOpen=()=>sashButton
    ? sashButton.getAttribute('aria-pressed')==='true'
    : (sash.position.y-mid)/1.18>.2;

  // Capture rest vertices of the two window drape panels so open drapes can belly inward
  // without detaching from their rod rings or tiebacks, and return cleanly to rest.
  const drapeRoot=model.targets?.get('window-drapes')?.root;
  const cloth=(drapeRoot?.children||[]).filter(part=>part.userData.liveCloth&&part.geometry?.attributes?.position&&part.geometry?.attributes?.uv).map(mesh=>{
    const pos=mesh.geometry.attributes.position;
    const norm=mesh.geometry.attributes.normal;
    const uv=mesh.geometry.attributes.uv;
    const restPos=new Float32Array(pos.array);
    const restNorm=norm?new Float32Array(norm.array):null;
    let rodY=-Infinity;
    for(let i=1;i<restPos.length;i+=3)if(restPos[i]>rodY)rodY=restPos[i];
    const sign=restPos[0]<0?-1:1;
    return {mesh,sign,rodY,pos,norm,uv,restPos,restNorm,dirty:false};
  });
  const drapeCover=()=>cloth.reduce((max,p)=>Math.max(max,p.mesh.morphTargetInfluences?.[0]||0),0);

  // Swap the loose scratch sheet onto subdivided geometries (same two meshes & materials,
  // zero extra draw calls) so its free front-right corner can curl cleanly off the blotter.
  const scratch=model.details?.get('scratch')||null;
  const flatSketch=model.details?.get('flat-sketch')||null;
  const foldedSketch=model.details?.get('folded-sketch')||null;
  let paper=null;
  if(flatSketch&&T?.BoxGeometry&&T?.PlaneGeometry){
    const meshes=flatSketch.children.filter(c=>c.isMesh);
    const sheetMesh=meshes.find(m=>Math.abs(m.rotation.x)<.2)||null;
    const inkMesh=meshes.find(m=>Math.abs(m.rotation.x+Math.PI/2)<.2)||null;
    if(sheetMesh&&inkMesh){
      const origSheetGeo=sheetMesh.geometry,origInkGeo=inkMesh.geometry;
      const curlSheetGeo=new T.BoxGeometry(.58,.012,.39,8,1,6);
      const curlInkGeo=new T.PlaneGeometry(.56,.37,8,6);
      copyUniformAttributes(T,origSheetGeo,curlSheetGeo);
      copyUniformAttributes(T,origInkGeo,curlInkGeo);
      curlSheetGeo.computeBoundingBox();curlSheetGeo.computeBoundingSphere();
      curlInkGeo.computeBoundingBox();curlInkGeo.computeBoundingSphere();
      sheetMesh.geometry=curlSheetGeo;
      inkMesh.geometry=curlInkGeo;
      paper={
        sheetMesh,inkMesh,origSheetGeo,origInkGeo,curlSheetGeo,curlInkGeo,
        sheetPos:curlSheetGeo.attributes.position,
        sheetNorm:curlSheetGeo.attributes.normal,
        sheetRestPos:new Float32Array(curlSheetGeo.attributes.position.array),
        sheetRestNorm:new Float32Array(curlSheetGeo.attributes.normal.array),
        inkPos:curlInkGeo.attributes.position,
        inkNorm:curlInkGeo.attributes.normal,
        inkRestPos:new Float32Array(curlInkGeo.attributes.position.array),
        inkRestNorm:new Float32Array(curlInkGeo.attributes.normal.array),
        dirty:false,
      };
    }
  }
  let gliderDirty=false;

  function restoreDrapes(){
    for(const p of cloth){
      if(!p.dirty)continue;
      p.pos.array.set(p.restPos);
      p.pos.needsUpdate=true;
      if(p.norm&&p.restNorm){p.norm.array.set(p.restNorm);p.norm.needsUpdate=true;}
      p.mesh.rotation.x=0;
      p.mesh.position.set(0,0,0);
      p.dirty=false;
    }
  }

  function applyDrapes(level,phase){
    if(level<=.0005){restoreDrapes();return;}
    for(let idx=0;idx<cloth.length;idx++){
      const p=cloth[idx];
      const cov=p.mesh.morphTargetInfluences?.[0]||0;
      if(cov<.995){
        const {pos,uv,restPos,sign}=p;
        const count=pos.count;
        for(let i=0;i<count;i++){
          const k=i*3;
          const u=uv.getX(i),v=uv.getY(i);
          const hang=Math.pow(v,1.25);
          const gather=Math.exp(-((v-.60)**2)/.020);
          const waistHold=1-.90*gather*(1-cov);
          const edgeCatch=1-.68*u;
          const amp=level*hang*waistHold*edgeCatch;
          if(amp<.0002){
            pos.array[k]=restPos[k];pos.array[k+1]=restPos[k+1];pos.array[k+2]=restPos[k+2];
            continue;
          }
          const ripple=.64+.36*Math.sin(v*5.2-phase*4.4+u*2.4+idx*1.15);
          const dz=amp*.21*ripple;
          const dx=-sign*amp*.095*(.5+.5*Math.sin(v*4.0-phase*3.6+idx*1.3));
          pos.array[k]=restPos[k]+dx;
          pos.array[k+1]=restPos[k+1];
          pos.array[k+2]=restPos[k+2]+dz;
        }
        pos.needsUpdate=true;
        p.mesh.geometry.computeVertexNormals();
      }
      // When closed, morph target 0 overrides base vertices; pivot gently from the curtain rod.
      if(cov>.02){
        const tilt=level*.045*cov*(.85+.15*Math.sin(phase*3.8+idx*1.2));
        p.mesh.rotation.x=-tilt;
        p.mesh.position.set(0,p.rodY*(1-Math.cos(tilt)),p.rodY*Math.sin(tilt));
      }else if(p.mesh.rotation.x!==0){
        p.mesh.rotation.x=0;
        p.mesh.position.set(0,0,0);
      }
      p.dirty=true;
    }
  }

  function restorePaper(){
    if(paper?.dirty){
      paper.sheetPos.array.set(paper.sheetRestPos);paper.sheetPos.needsUpdate=true;
      paper.sheetNorm.array.set(paper.sheetRestNorm);paper.sheetNorm.needsUpdate=true;
      paper.inkPos.array.set(paper.inkRestPos);paper.inkPos.needsUpdate=true;
      paper.inkNorm.array.set(paper.inkRestNorm);paper.inkNorm.needsUpdate=true;
      paper.dirty=false;
    }
    if(gliderDirty&&foldedSketch){
      foldedSketch.rotation.set(0,0,0);
      gliderDirty=false;
    }
  }

  function applyPaper(lift,phase,dir){
    if(lift<=.0005){restorePaper();return;}
    if(foldedSketch?.visible){
      if(paper?.dirty)restorePaper();
      foldedSketch.rotation.set(0,dir*.042*lift,dir*.058*lift);
      gliderDirty=true;
      return;
    }
    if(gliderDirty&&foldedSketch){foldedSketch.rotation.set(0,0,0);gliderDirty=false;}
    // Leave the sheet alone while the visitor is carrying it.
    if(!paper||!flatSketch?.visible||(scratch&&Math.abs(scratch.rotation.y-.14)>.02)){
      if(paper?.dirty)restorePaper();
      return;
    }
    const curlAt=(x,z)=>{
      const nx=(x+.29)/.58,nz=(z+.195)/.39;
      const s=clamp((nx+nz-1.02)/.98,0,1);
      if(s<=0)return null;
      const c=lift*s*s*(.88+.12*Math.sin(phase*7.5-s*2.2));
      return [-c*c*.028,c*.125,-c*c*.022];
    };
    const {sheetPos,sheetRestPos,inkPos,inkRestPos}=paper;
    for(let i=0;i<sheetPos.count;i++){
      const k=i*3,x0=sheetRestPos[k],y0=sheetRestPos[k+1],z0=sheetRestPos[k+2];
      const d=curlAt(x0,z0);
      sheetPos.array[k]=d?x0+d[0]:x0;
      sheetPos.array[k+1]=d?y0+d[1]:y0;
      sheetPos.array[k+2]=d?z0+d[2]:z0;
    }
    sheetPos.needsUpdate=true;
    paper.curlSheetGeo.computeVertexNormals();
    // inkMesh is rotated -PI/2 around X, so local (x, y, z) maps to sheet (x, +z, -y).
    for(let i=0;i<inkPos.count;i++){
      const k=i*3,x0=inkRestPos[k],y0=inkRestPos[k+1],z0=inkRestPos[k+2];
      const d=curlAt(x0,-y0);
      inkPos.array[k]=d?x0+d[0]:x0;
      inkPos.array[k+1]=d?y0-d[2]:y0;
      inkPos.array[k+2]=d?z0+d[1]:z0;
    }
    inkPos.needsUpdate=true;
    paper.curlInkGeo.computeVertexNormals();
    paper.dirty=true;
  }

  function fireCue(cue,gust){
    const cov=drapeCover();
    const roomDamp=1-.58*cov;
    const s=gust.strength*cue.scale*roomDamp;
    if(cue.kind==='prism'){
      const prism=rear.children.find(c=>c.userData.detail==='window-prism');
      const ps=gust.strength*cue.scale*(1-.45*cov)*(gust.opening&&cue.at<.2?.75:1);
      prism?.userData.draft?.(gust.dir*2.4*ps,.16*ps,gust.dir*.14*ps);
      return;
    }
    if(cue.kind==='vine'){
      const side=cue.side*gust.dir;
      const name=side<0?'hutch-vine--1':'hutch-vine-1';
      desk.brushVine?.(name,gust.dir*.0145*s,.014*s);
      return;
    }
    if(cue.kind==='print'){
      const idx=gust.dir>0?cue.index:BOARD_PRINTS.length-1-cue.index;
      const id=BOARD_PRINTS[idx];
      desk.swingPrint?.(id,{
        omega:gust.dir*(.62+(idx%2?.10:-.06))*s,
        flutterVel:(.76+(idx%3)*.08)*s,
      });
      return;
    }
    if(cue.kind==='calendar'){
      const cal=model.desk?.children.find(c=>c.userData.detail==='desk-calendar');
      cal?.userData.flutter?.(.74*s);
    }
  }

  let active=null,openTimer=0,lastGustAt=-Infinity,nextDir=1;

  function clearGust(){
    active=null;
    restoreDrapes();
    restorePaper();
  }

  function startGust(now,{opening=false,strength=null,dir=null}={}){
    if(desk.reduced()||!isSashOpen())return false;
    nextDir=-nextDir;
    active={
      start:now,
      dir:dir||nextDir,
      strength:strength??(.84+Math.random()*.24),
      opening,
      cursor:0,
      cutoffAt:0,
    };
    lastGustAt=now;
    desk.redraw();
    return true;
  }

  function onSashClick(){
    clearTimeout(openTimer);openTimer=0;
    if(isSashOpen()){
      if(desk.reduced())return;
      openTimer=setTimeout(()=>{
        openTimer=0;
        if(isSashOpen()&&!desk.reduced()&&desk.watching())startGust(performance.now(),{opening:true});
      },280);
    }else if(active&&!active.cutoffAt){
      active.cutoffAt=performance.now();
      desk.redraw();
    }
  }
  sashButton?.addEventListener('click',onSashClick);

  const [least,most]=breezeIntervals();
  desk.every(least,most,()=>{
    if(active||desk.reduced()||!isSashOpen())return;
    const now=performance.now();
    if(now-lastGustAt<15000)return;
    startGust(now);
  });

  return {
    frame(time){
      if(!active)return false;
      if(desk.reduced()){
        clearGust();
        return false;
      }
      if(!isSashOpen()&&!active.cutoffAt)active.cutoffAt=time;
      const elapsed=(time-active.start)/1000;
      const fade=active.cutoffAt?clamp(1-(time-active.cutoffAt)/350,0,1):1;
      if(fade<=0||elapsed>=TOTAL_DUR){
        clearGust();
        return false;
      }
      if(!active.cutoffAt){
        while(active.cursor<WAVE_CUES.length&&elapsed>=WAVE_CUES[active.cursor].at){
          fireCue(WAVE_CUES[active.cursor++],active);
        }
      }
      const dU=(elapsed-DRAPE_START)/DRAPE_DUR;
      const dLevel=drapeEnvelope(dU)*active.strength*fade;
      applyDrapes(dLevel,elapsed);

      const pU=(elapsed-PAPER_START)/PAPER_DUR;
      const pLevel=paperEnvelope(pU)*active.strength*(1-.58*drapeCover())*fade;
      applyPaper(pLevel,elapsed-PAPER_START,active.dir);
      return true;
    },
    dispose(){
      clearTimeout(openTimer);openTimer=0;
      sashButton?.removeEventListener('click',onSashClick);
      clearGust();
      if(paper){
        paper.sheetMesh.geometry=paper.origSheetGeo;
        paper.inkMesh.geometry=paper.origInkGeo;
        paper.curlSheetGeo.dispose();
        paper.curlInkGeo.dispose();
        paper=null;
      }
    },
  };
}
