// A small ring-bound desk calendar on the right worktop showing the visitor's local date,
// with pencilled margin notes on dates that belong to this desk.
import { batchDeskMeshes } from './desk-batch.js?v=2';

const MONTHS=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
const DAYS=['SUN','MON','TUE','WED','THU','FRI','SAT'];
const SHORT_DAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const SHORT_MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

// Verified dates from this repository (build table, IMSAloquium, RH witness) and from
// mathematics, physics and spaceflight tied to objects in the study.
const MARGINALIA={
  '2-4':{note:'build table'},
  '2-6':{note:'Falcon Heavy'},
  '3-14':{note:'3.14159…'},
  '3-26':{note:'Erdős'},
  '4-15':{note:'IMSAloquium'},
  '4-24':{note:'Hubble'},
  '5-30':{note:'Demo-2'},
  '7-4':{note:'125 GeV',vertex:true},
  '7-20':{note:'Apollo 11'},
  '8-20':{note:'Voyager 2'},
  '9-5':{note:'Voyager 1'},
  '10-13':{note:'tower catch'},
  '11-20':{note:'RH witness'},
  '12-24':{note:'Earthrise'},
  '12-25':{note:'JWST'},
  '12-26':{note:'Conway'},
};

function calendarEntry(date){
  const key=(date.getMonth()+1)+'-'+date.getDate();
  const mark=MARGINALIA[key];
  return {
    header:DAYS[date.getDay()]+' · '+MONTHS[date.getMonth()],
    day:date.getDate(),
    label:SHORT_DAYS[date.getDay()]+', '+SHORT_MONTHS[date.getMonth()]+' '+date.getDate(),
    note:mark?.note||'',
    vertex:Boolean(mark?.vertex),
    friday13:date.getDay()===5 && date.getDate()===13,
  };
}

function paintCard(ctx,x,y,w,h,entry,seed){
  let s=seed>>>0;
  const rand=()=>((s=(s*1664525+1013904223)>>>0)/4294967296);
  ctx.save();
  ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  ctx.translate(x,y);
  const paper=ctx.createLinearGradient(0,0,0,h);
  paper.addColorStop(0,'#fbf3e3');paper.addColorStop(1,'#f1e3ca');
  ctx.fillStyle=paper;ctx.fillRect(0,0,w,h);
  for(let i=0;i<260;i++){
    ctx.fillStyle=rand()>.5?'rgba(126,102,84,.045)':'rgba(255,252,244,.12)';
    ctx.fillRect(rand()*w,rand()*h,1+rand()*2.5,1+rand()*1.5);
  }
  ctx.strokeStyle='#d7c7ae';ctx.lineWidth=2;ctx.strokeRect(5,5,w-10,h-10);
  const edge=ctx.createLinearGradient(0,h-14,0,h);
  edge.addColorStop(0,'rgba(78,56,42,0)');edge.addColorStop(1,'rgba(78,56,42,.13)');
  ctx.fillStyle=edge;ctx.fillRect(0,h-14,w,14);
  // Punched ring holes aligned with the 3D brass rings.
  for(const hx of [w*.25,w*.75]){
    ctx.fillStyle='#3b2d27';ctx.beginPath();ctx.arc(hx,15,8.5,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#b89e78';ctx.lineWidth=1.8;ctx.stroke();
  }
  // Berry header band carrying weekday and month in the site's body face.
  ctx.fillStyle='#7d3251';ctx.fillRect(14,34,w-28,48);
  ctx.fillStyle='#fffbf6';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='700 26px "DM Sans", Arial, sans-serif';
  ctx.fillText(entry.header,w/2,59,w-40);
  // Large date numeral in the site's headline face.
  const digits=String(entry.day);
  const numY=entry.note?168:186;
  ctx.fillStyle='#422c41';
  ctx.font='700 '+(digits.length>1?122:134)+'px "Bricolage Grotesque", "DM Sans", sans-serif';
  ctx.fillText(digits,w/2,numY);
  // Friday the 13th gets a pencilled double circle around the numeral.
  if(entry.friday13){
    ctx.save();ctx.strokeStyle='rgba(76,62,70,.82)';ctx.lineWidth=3.4;
    for(const [dx,dy,rot,rx,ry] of [[1,-1,-.09,72,60],[-2,2,.06,76,65]]){
      ctx.beginPath();ctx.ellipse(w/2+dx,numY-3+dy,rx,ry,rot,0,Math.PI*2);ctx.stroke();
    }
    ctx.restore();
  }
  // Ordinary days show only the date; noted dates get a pencilled margin line below.
  if(entry.note){
    ctx.strokeStyle='#cfc0aa';ctx.lineWidth=1.5;
    ctx.beginPath();ctx.moveTo(28,244);ctx.lineTo(w-28,244);ctx.stroke();
    ctx.save();
    ctx.translate(w/2-(entry.vertex?8:0),280);ctx.rotate(-.035);
    ctx.fillStyle='#4b3e46';ctx.font='italic 30px Georgia, "DM Sans", serif';
    ctx.fillText(entry.note,0,0,w-40);
    const half=Math.min(w/2-24,ctx.measureText(entry.note).width/2+5);
    ctx.strokeStyle='rgba(75,62,70,.62)';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(-half,16);ctx.quadraticCurveTo(0,13,half,17);ctx.stroke();
    if(entry.vertex){
      ctx.beginPath();
      ctx.moveTo(half+7,2);ctx.lineTo(half+20,-9);
      ctx.moveTo(half+7,2);ctx.lineTo(half+20,10);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

function paintSheet(ctx,today,tomorrow){
  const w=ctx.canvas.width,h=ctx.canvas.height;
  // Plain cream cardstock backing in the lower strip for the back and edges of the flipping leaf.
  ctx.fillStyle='#f3e5cc';ctx.fillRect(0,0,w,h);
  let s=44109;
  const rand=()=>((s=(s*1664525+1013904223)>>>0)/4294967296);
  for(let i=0;i<320;i++){
    ctx.fillStyle=rand()>.5?'rgba(126,102,84,.05)':'rgba(255,252,244,.14)';
    ctx.fillRect(rand()*w,320+rand()*(h-320),1+rand()*3,1+rand()*2);
  }
  paintCard(ctx,0,0,256,320,today,9101+today.day*31);
  paintCard(ctx,256,0,256,320,tomorrow,17413+tomorrow.day*31);
}

function findContactMaterial(T,root){
  let found=null;
  root.traverse(node=>{
    const m=node.material;
    if(!found&&node.isMesh&&m?.isMeshBasicMaterial&&m.transparent&&m.map&&
       !m.toneMapped&&!m.depthWrite&&m.blending===T.NormalBlending&&m.side===T.FrontSide&&
       m.opacity===1&&m.map.image?.width===64&&m.map.image?.height===64){
      found=m;
    }
  });
  return found;
}

export default function(desk){
  const {T,model}=desk;
  // Reuse the desk's existing compiled surface materials so no new shader program is built.
  let finishMat=null,cardBase=null;
  model.desk.traverse(node=>{
    const mat=node.material;
    if(!node.isMesh || !mat?.isMeshStandardMaterial || mat.isMeshPhysicalMaterial)return;
    if(!finishMat && mat.userData.deskFinish && mat.side===T.FrontSide && !mat.transparent)finishMat=mat;
    if(!cardBase && !mat.userData.deskFinish && !mat.bumpMap && !mat.transparent && !mat.alphaTest
      && mat.side===T.FrontSide && mat.map && !node.geometry.attributes.color
      && mat.customProgramCacheKey?.()==='desk-room/desk-surface')cardBase=mat;
  });
  if(!finishMat || !cardBase)return;

  const narrow=model.targets.get('plant').root.position.x>-3;
  const root=new T.Group();
  root.userData.detail='desk-calendar';
  const baseYaw=narrow?-.22:-.38;
  root.position.set(narrow?1.44:3.92,-.010,narrow?-1.12:.56);
  root.scale.setScalar(narrow?.66:.92);

  const W=.37,H=.462,EW=.43,EH=.52,frontTilt=.30,backTilt=.36;
  const ridgeY=EH*Math.cos(frontTilt),zFront=EH*Math.sin(frontTilt);
  const BH=ridgeY/Math.cos(backTilt),zBack=-BH*Math.sin(backTilt);

  // Build the static A-frame easel, card stack and brass rings into one batched draw call.
  const scratch=new T.Group(),parts=[],tempGeos=[];
  const part=(geo,color,roughness,metalness,x=0,y=0,z=0,rx=0,ry=0)=>{
    tempGeos.push(geo);
    const m=new T.Mesh(geo,{color:new T.Color(color),roughness,metalness});
    m.position.set(x,y,z);m.rotation.set(rx,ry,0);
    scratch.add(m);parts.push(m);
    return m;
  };
  const slope=new T.Group();
  slope.position.set(0,ridgeY,0);
  slope.rotation.x=-frontTilt;
  root.add(slope);
  part(new T.BoxGeometry(EW,EH,.014),0x7b5e49,.84,0,0,ridgeY/2,zFront/2,-frontTilt);
  part(new T.BoxGeometry(EW,BH,.014),0x684e3c,.86,0,0,ridgeY/2,zBack/2,backTilt);
  part(new T.BoxGeometry(EW-.02,.010,zFront-zBack),0x5c4536,.88,0,0,.005,(zFront+zBack)/2);
  const spine=part(new T.CylinderGeometry(.008,.008,EW,10),0x6e5340,.84,0,0,ridgeY,0);
  spine.rotation.z=Math.PI/2;
  const stackCenterY=ridgeY-.255*Math.cos(frontTilt)+.014*Math.sin(frontTilt);
  const stackCenterZ=.255*Math.sin(frontTilt)+.014*Math.cos(frontTilt);
  part(new T.BoxGeometry(W,H,.016),0xe5d6bc,.92,0,0,stackCenterY,stackCenterZ,-frontTilt);
  for(const rx of [-.092,.092]){
    const ringY=ridgeY-.016*Math.cos(frontTilt)+.004*Math.sin(frontTilt);
    const ringZ=.016*Math.sin(frontTilt)+.004*Math.cos(frontTilt);
    part(new T.TorusGeometry(.036,.0062,6,14),0xb68b53,.31,.76,rx,ringY,ringZ,0,Math.PI/2);
  }
  scratch.updateMatrixWorld(true);
  const standGeo=batchDeskMeshes(parts,scratch,finishMat);
  standGeo.computeBoundingBox();standGeo.computeBoundingSphere();
  for(const g of tempGeos)g.dispose();
  const standMesh=new T.Mesh(standGeo,finishMat);
  standMesh.castShadow=true;standMesh.receiveShadow=true;
  root.add(standMesh);
  const contactMat=findContactMaterial(T,model.world);
  const contactGeo=contactMat?new T.PlaneGeometry(EW*1.28,(zFront-zBack)*1.42):null;
  const contact=contactGeo?new T.Mesh(contactGeo,contactMat):null;
  if(contact){
    contact.rotation.x=-Math.PI/2;
    contact.position.set(0,.0016,(zFront+zBack)/2);
    root.add(contact);
  }

  // One 512x512 canvas holds today's card (left), tomorrow's card (right) and plain stock (bottom).
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d');
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  const cardMat=cardBase.clone();
  cardMat.color.set(0xffffff);cardMat.roughness=.92;cardMat.metalness=0;cardMat.polygonOffset=false;
  cardMat.map=texture;
  cardMat.onBeforeCompile=cardBase.onBeforeCompile;
  cardMat.customProgramCacheKey=cardBase.customProgramCacheKey;

  const vBottom=1-320/512;
  // Tomorrow's card sits on the stack, revealed when today's leaf flips over the rings.
  const tomorrowGeo=new T.PlaneGeometry(W,H);
  const tUV=tomorrowGeo.attributes.uv;
  for(let i=0;i<tUV.count;i++)tUV.setXY(i,.5+tUV.getX(i)*.5,vBottom+tUV.getY(i)*(1-vBottom));
  const tomorrowMesh=new T.Mesh(tomorrowGeo,cardMat);
  tomorrowMesh.position.set(0,-.255,.0235);
  tomorrowMesh.castShadow=false;tomorrowMesh.receiveShadow=true;
  tomorrowMesh.visible=false;
  slope.add(tomorrowMesh);

  // Today's hinged front leaf pivots around the brass ring axis and flips cleanly over the ridge.
  const leafPivot=new T.Group();
  leafPivot.position.set(0,.020,.028);
  slope.add(leafPivot);
  const leafGeo=new T.BoxGeometry(W,H,.0045);
  const lUV=leafGeo.attributes.uv,lNorm=leafGeo.attributes.normal;
  for(let i=0;i<lUV.count;i++){
    if(lNorm.getZ(i)>.5)lUV.setXY(i,lUV.getX(i)*.5,vBottom+lUV.getY(i)*(1-vBottom));
    else lUV.setXY(i,.05+lUV.getX(i)*.9,.04+lUV.getY(i)*(vBottom-.08));
  }
  const leafMesh=new T.Mesh(leafGeo,cardMat);
  leafMesh.position.set(0,-.275,0);
  leafMesh.castShadow=true;leafMesh.receiveShadow=true;
  leafPivot.add(leafMesh);

  let todayEntry,tomorrowEntry,midnightTimer=0,alive=true;
  let open=false,flip=0,flipVel=0,hoverLift=0;
  const openAngle=5.12;

  const nav=desk.stage.querySelector('.desk-objects');
  const button=document.createElement('button');
  button.type='button';button.dataset.object='desk-calendar';
  button.setAttribute('aria-expanded','false');
  button.style.pointerEvents='none';
  nav?.append(button);

  function syncLabel(){
    const shown=open?tomorrowEntry:todayEntry;
    const text='Desk calendar · '+shown.label+(shown.note?' · '+shown.note:'');
    button.setAttribute('aria-label',text);
    button.setAttribute('aria-expanded',String(open));
  }
  function paintDates(){
    const now=new Date();
    const next=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
    todayEntry=calendarEntry(now);
    tomorrowEntry=calendarEntry(next);
    root.rotation.y=baseYaw+(todayEntry.friday13?.08:0);
    paintSheet(ctx,todayEntry,tomorrowEntry);
    texture.needsUpdate=true;
    syncLabel();
    clearTimeout(midnightTimer);
    const ms=Math.max(1000,next.getTime()-now.getTime()+250);
    if(ms<86400000*2)midnightTimer=setTimeout(()=>{if(alive){paintDates();desk.redraw();}},ms);
  }
  paintDates();
  document.fonts?.ready.then(()=>{if(alive){paintSheet(ctx,todayEntry,tomorrowEntry);texture.needsUpdate=true;desk.redraw();}});

  const worldPos=new T.Vector3(),lastCam=new T.Matrix4();
  const placeButton=focused=>{
    const r=desk.stage.getBoundingClientRect();
    if(r.width<2 || r.height<2)return;
    root.updateWorldMatrix(true,false);
    root.localToWorld(worldPos.set(0,.25,.04));
    worldPos.project(desk.camera);
    const x=Math.round((worldPos.x+1)*.5*r.width*10)/10;
    const y=Math.round((1-worldPos.y)*.5*r.height*10)/10;
    const outside=worldPos.z>1 || x<10 || x>r.width-10 || y<12 || y>r.height-10;
    button.toggleAttribute('data-outside',outside);
    if(outside)return;
    const w=narrow?44:58,h=narrow?54:72;
    if(focused){
      button.style.setProperty('--screen-x',x+'px');
      button.style.setProperty('--screen-y',y+'px');
      button.style.setProperty('--hit-width',w+'px');
      button.style.setProperty('--hit-height',h+'px');
      button.style.transform='translate(-50%,-50%)';
    }else{
      button.style.transform='matrix('+w+',0,0,'+h+','+(x-w/2)+','+(y-h/2)+')';
    }
  };
  button.addEventListener('focus',()=>placeButton(true));
  button.addEventListener('blur',()=>placeButton(false));

  const restLift=()=>open?-hoverLift*.14:hoverLift*.18;
  function applyPose(){
    const settling=flip===(open?1:0) && flipVel===0;
    const angle=flip*openAngle+(settling?restLift():0);
    leafPivot.rotation.x=-angle;
    tomorrowMesh.visible=angle>.002;
  }
  function toggle(){
    // Fold any hover corner lift into flip so the sheet launches without a snap.
    if(flip===(open?1:0) && flipVel===0 && hoverLift){
      flip=Math.max(0,Math.min(1,flip+restLift()/openAngle));
      hoverLift=0;
    }
    open=!open;
    syncLabel();
    if(desk.reduced()){
      flip=open?1:0;flipVel=0;
      applyPose();desk.shadows();desk.redraw();
      return;
    }
    flipVel+=open?1.15:-1.15;
    desk.redraw();
  }
  button.addEventListener('click',toggle);
  root.userData.flutter=(strength=.36)=>{
    if(desk.reduced()||hoverLift>0)return;
    flipVel=open?Math.max(-.65,flipVel-strength*.65):Math.min(.85,flipVel+strength);
    desk.redraw();
  };

  model.desk.add(root);
  lastCam.copy(desk.camera.matrixWorld);
  placeButton(false);
  desk.touchable(root);
  desk.shadows();

  return {
    parts:['desk-calendar'],
    hover(id,amount){
      if(id!=='desk-calendar')return;
      if(hoverLift===amount)return;
      hoverLift=amount;
      applyPose();
    },
    tap(part){
      if(part!=='desk-calendar')return false;
      toggle();
      return true;
    },
    frame(_time,dt){
      if(!lastCam.equals(desk.camera.matrixWorld)){
        lastCam.copy(desk.camera.matrixWorld);
        placeButton(document.activeElement===button);
      }
      const goal=open?1:0;
      if(flip===goal && flipVel===0)return false;
      if(desk.reduced()){
        flip=goal;flipVel=0;applyPose();desk.shadows();
        return false;
      }
      const accel=(goal-flip)*76-flipVel*12;
      flipVel+=accel*dt;
      flip+=flipVel*dt;
      // The front stack stops the closing leaf with a small paper-tap bounce.
      if(flip<0){flip=0;flipVel=Math.abs(flipVel)>.18?-flipVel*.22:0;}
      // Keep the back overshoot gentle so the flipped card rests cleanly behind the easel.
      if(flip>1.045){flip=1.045;flipVel=Math.min(0,flipVel);}
      applyPose();
      if(Math.abs(flip-goal)<.0015 && Math.abs(flipVel)<.01){
        flip=goal;flipVel=0;applyPose();desk.shadows();
        return false;
      }
      return true;
    },
    dispose(){
      alive=false;
      clearTimeout(midnightTimer);
      button.remove();
      root.removeFromParent();
      standGeo.dispose();tomorrowGeo.dispose();leafGeo.dispose();contactGeo?.dispose();
      cardMat.dispose();texture.dispose();
    },
  };
}
