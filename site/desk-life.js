import { Box3, MathUtils, Matrix4, Vector3 } from './vendor/three/three.module.min.js';
import { leafPoint, caterpillarPoint, caterpillarRadii } from './desk-botany.js?v=1';
import { deskPencils } from './desk-pencils.js?v=2';
import { deskPrints } from './desk-prints.js?v=2';
import { MARBLE_BOUNDS, MARBLE_FLOOR_Y, createMarbles, impulseMarbles, flickMarble, nudgeMarble, stepMarbles, createGlider, dragGlider, releaseGlider, tossGlider, stepGlider, surfaceHeightAt } from './desk-fidget-physics.js?v=1';

const { clamp, lerp } = MathUtils;
const experiment = ['sound','cards','bits','numbers'];
// [azimuth, rest lean, length, outward rim clearance] matching cup-pencil-0..3 in desk-model.js.
const cupPencils=[[.32,.21,.675,.054],[1.85,.16,.727,.104],[3.36,.23,.644,.034],[5.03,.18,.707,.084]];
const leafDrift = new Vector3();
const shimTilt = .014;

export function seasonalMothDelay(date=new Date()){
  const m=date.getMonth();
  // Never later than the 14 s it has always taken; warm months bring it sooner.
  return m>=4&&m<=8?9000:14000;
}

export function deskLife(stage, getModel, redraw, reduced, isPerformance=()=>false, software=false) {
  const el = id => stage.querySelector('[data-object="'+id+'"]');
  const part = id => getModel().details.get(id);
  const object = id => getModel().targets.get(id)?.root;
  const home = new WeakMap();
  let drawerClaps=0,lastClose=0,drawerNote=false,complaintTravel=0,liner=false,linerLift=0;
  const marbles=createMarbles();
  let marbleRollUntil=0;
  const glider=createGlider(-.22,1.50);
  let gliderSettledPending=false;
  const obstacleBox=new Box3(),invDesk=new Matrix4();
  const skipObstacles=new Set(['blotter','drawer','keepsake','poster-switch','pinboard']);
  const isQuiet=()=>reduced.matches||software||isPerformance();
  const activeMarbles=()=>part('marble-b')?marbles:[marbles[0]];
  function gliderBounds(){
    const model=getModel(),narrow=(model?.lamp?.position.x??3)<3,half=narrow?2.8:4.8;
    const matWidth=half*2*(narrow?.75:.69);
    return {minX:-half+.46,maxX:half-.46,minZ:-.86,maxZ:1.84,blotter:{minX:-matWidth/2-.04,maxX:matWidth/2-.04,minZ:-.96,maxZ:1.88,y:.043},woodY:-.010};
  }
  function gliderObstacles(){
    const model=getModel();
    if(!model?.desk)return [];
    invDesk.copy(model.desk.matrixWorld).invert();
    const seen=new Set(),list=[];
    const collect=node=>{
      if(!node||!node.visible||seen.has(node)||node.position.y>.8)return;
      seen.add(node);
      obstacleBox.setFromObject(node);
      if(obstacleBox.isEmpty())return;
      obstacleBox.applyMatrix4(invDesk);
      if(obstacleBox.min.y>.7||obstacleBox.max.y<-.05||obstacleBox.max.z<-1.15)return;
      list.push({x:(obstacleBox.min.x+obstacleBox.max.x)/2,z:(obstacleBox.min.z+obstacleBox.max.z)/2,rx:(obstacleBox.max.x-obstacleBox.min.x)/2,rz:(obstacleBox.max.z-obstacleBox.min.z)/2});
    };
    for(const [id,{root}] of model.targets)if(!skipObstacles.has(id)&&root.parent===model.desk)collect(root);
    for(const child of model.desk.children)if(child.userData.detail&&child.userData.detail!=='scratch')collect(child);
    return list;
  }
  let handleStarted=0,handleSpring=0,stampBorrowed=false,postcardHeld=false;
  let potTurn=0,nibble=0,plantOpen=0,leafCut=false,leafSaved=false,fallStart=0,dew=0,dewFall=0,dewTilt=0,borrowedIndex=-1,hop=0;
  const leafBends=new Map(), dewStart=new Vector3(), fragmentStart=new Vector3();
  const frontLeaves=['leaf-0-3','leaf-2-3','leaf-3-3','nibbled-leaf'];
  const sproutKick=[0,0,0,0];
  const vines={'hutch-vine--1':{angle:0,vel:0},'hutch-vine-1':{angle:0,vel:0}};
  let dewQuiver=0,plantFocused=false,reducedLeafPose=false,lastPotAngle=0;
  const lampOrigin=new Vector3(), lightAxis=new Vector3(), incident=new Vector3();
  let sproutLean=0,sproutGoal=0,sproutTime=performance.now();
  let lampAngle=0,lampPitch=0,lampNod=0,lampNodVel=0,lampClicks=0,lampClickTime=0,lampLit=false,warmAt=0,mothDelay=seasonalMothDelay(),mothIdle=performance.now(),mothRest=false,mothScared=0;
  let pointerSample=null,pointerVx=0,pointerVy=0,pointerVelAt=0;
  let cupClinkAt=-Infinity,cupDir=0,cupClinkScale=1,cupWasActive=false,lastPerf=false;
  const prevPeek={pencil:0,'rose-pencil':0,cup:0},pencilDir={pencil:-1,'rose-pencil':1};
  let planeAngle=.62,planeSpeed=0,propTravel=0,noseDown=false,lift=0,aimOffset=0,planeGrab=false;
  const planeSpring={liftV:0,yawV:0,roll:0,rollV:0,pitch:0,pitchV:0,hoverSpin:0,wasMoving:false};
  function kickPlaneTorque(kick){
    if(isQuiet()||!kick)return;
    planeSpring.rollV=clamp(planeSpring.rollV-clamp(kick*.095,-2.8,2.8),-3.2,3.2);
    planeSpring.pitchV=clamp(planeSpring.pitchV-Math.min(.65,Math.abs(kick)*.022),-2.2,2.2);
  }
  let propFlickStart=0,propFlickEnd=0,propFlickTravel=0,propFlickPeak=0;
  let tuner=-1,previousTuner=-1,turningTuner=false,tunerAngle=-.75,afterglow=0,patchStarted=0,patched=false;
  let gain=0,sweep=0,settledGain=0,settledSweep=0,scopeModel=null;
  let scopePhase=0,scopeTick=0,settledPhase=0,settledHunt=0,settledLocked=0;
  let triggerHunt=0,scopeEngaged=false,touchFlash=0,scopeTouchPart='';
  const knobNudge={tuner:{angle:0,vel:0,goal:0},gain:{angle:0,vel:0,goal:0},sweep:{angle:0,vel:0,goal:0}};
  let probeHover=0,probeHoverVel=0;
  const probeRest=[.12,.032,1.13],probeJack=[.689,.252,.568];
  const probe=new Vector3(...probeRest);
  let cableGrip=false,cablePull=0,stickerLift=0;
  let guide=false,guideLift=0,bookmark=false,currentFile='',sleeve=false,wrote=false;
  const pencils=deskPencils();
  let ribbonAngle=0,ribbonVel=0,ribbonSlack=0,coverAngle=0,coverVel=0,aimedPart='',sheetHeld=false,sheetX=0,sheetZ=0,sheetHeight=0;
  let letterLift=0,letterLiftVel=0,sealHold=0,waxTug=0,waxHovered=false;
  const started=performance.now();
  let recording=null,chewed=false,tape=0,folded=false,unclipped=false,split=false,ribbonShift=0;
  let reelPreviewAngle=0;
  let envelopeLift=0,tapePencilSeated=false,tapePencilPull=0;
  let catFlickAt=-Infinity,catCooldown=0,catNoticed=false;
  let serviceOpened=false,deskLeafFile=null,drawnFile='',tapeUp=0,stowedScrew=false,lookedAtScrew=false;
  let shimRemoved=false,shimSlide=0,deskTilt=0,deskTiltVel=0,shimPending=false,shimPull=0,shimDragged=false;

  const reversedBooks=new Set();
  let peekFolder=0,folderHeld=false,clipCompression=0,clipVel=0,clipHeld=false;
  const sheetLag=[0,0,0,0];
  function stepSpring(value,vel,goal,k,c,dt){
    const steps=Math.ceil(dt/.016),h=dt/steps;
    for(let i=0;i<steps;i++){vel+=((goal-value)*k-c*vel)*h;value+=vel*h;}
    return [value,vel];
  }
  const pulledSlips=new Map(),slipHome=new WeakMap();
  const prints=deskPrints(),paperclips=new Map();
  let stripTime=null,liftedPrint='',pendingShiver=0,lastDrawerImpulse=0,prevDrawerAmount=0,drawerWasOpen=false;
  try{
    for(const project of JSON.parse(localStorage.getItem('shelf-paperclips')||'[]'))
      if(['flyover','cpu','schedule','conway','conjectures','factoring'].includes(project))paperclips.set(project+'-print',true);
  }catch{}
  let currentSketch=null;
  const drawing = stage.closest('#studio');
  try{currentFile=sessionStorage.getItem('desk-research-slip')||'';}catch{}
  function move(id,x,y,z) {
    const root=object(id);
    if(!root)return;
    if(!home.has(root))home.set(root,root.position.clone());
    root.position.copy(home.get(root)).add(leafDrift.set(x,y,z));
  }
  function onSketch(event) {
    currentSketch=event.detail;
    const texture=getModel()?.sketchTexture;
    if(!texture)return;
    const canvas=texture.image;
    const ctx=canvas.getContext('2d');
    ctx.resetTransform();
    ctx.clearRect(0,0,canvas.width,canvas.height);
    // The same ruled sheet stays on the blotter after the last mark is erased.
    ctx.strokeStyle='#8aa2aa80';ctx.lineWidth=Math.max(1,canvas.height/130);
    ctx.beginPath();
    for(let row=1;row<=6;row++){
      const y=canvas.height*(.10+row*.12);
      ctx.moveTo(canvas.width*.07,y);ctx.lineTo(canvas.width*.93,y);
    }
    ctx.stroke();
    wrote=Boolean(event.detail);
    if(wrote)ctx.drawImage(event.detail,0,0,canvas.width,canvas.height);
    texture.needsUpdate=true;redraw();
  }
  drawing.addEventListener('desk-sketch',onSketch);
  function touchScope(partName){
    scopeTouchPart=partName||'';touchFlash=1;
    if(!reduced.matches&&!software&&!isPerformance())triggerHunt=Math.max(triggerHunt,.55);
    redraw();
  }
  drawing.addEventListener('desk-fold',event=>{
    const next=Boolean(event.detail);
    if(next!==folded){
      const scratch=part('scratch'),base=scratch?(home.get(scratch)||scratch.position):{x:-.22,z:1.50};
      const bounds=gliderBounds();
      if(next){
        glider.x=clamp(base.x+sheetX,bounds.minX,bounds.maxX);
        glider.z=clamp(base.z+sheetZ,bounds.minZ,bounds.maxZ);
        glider.y=surfaceHeightAt(glider.x,glider.z,bounds)-bounds.blotter.y;
        glider.vx=0;glider.vy=0;glider.vz=0;glider.yaw=.14;glider.pitch=0;glider.roll=0;glider.phase='rest';
      }else{
        sheetX=clamp(glider.x-base.x,-1.65,1.67);
        sheetZ=clamp(glider.z-base.z,-1.74,0);
        sheetHeight=0;
        glider.vx=0;glider.vy=0;glider.vz=0;glider.pitch=0;glider.roll=0;glider.phase='rest';
      }
      gliderSettledPending=true;
    }
    folded=next;redraw();
  });
  el('blotter')?.addEventListener('keydown',event=>{
    if(!folded||event.altKey||event.ctrlKey||event.metaKey)return;
    if(event.key==='f'||event.key==='F'||(event.key==='Enter'&&event.shiftKey)){
      event.preventDefault();
      if(tossGlider(glider,gliderBounds(),gliderObstacles(),isQuiet())&&isQuiet())gliderSettledPending=true;
      redraw();
    }
  });
  el('plane')?.addEventListener('keydown',event=>{
    if(event.altKey||event.ctrlKey||event.metaKey)return;
    if(event.key!=='p'&&event.key!=='P')return;
    event.preventDefault();
    if(reduced.matches)planeAngle+=Math.PI/3;
    else{
      const kick=24;
      planeSpeed=clamp(planeSpeed*.35+kick,-35,35);
      kickPlaneTorque(kick);
    }
    redraw();
  });
  drawing.addEventListener('desk-file-out',event=>{deskLeafFile=event.detail;redraw();});
  document.addEventListener('desk-wave',event=>{
    stripTime=Number(event.detail);tuner=0;tunerAngle=-.75;afterglow=.34;redraw();
  });
  document.addEventListener('desk-clip',event=>{
    const {id,on}=event.detail;if(id)paperclips.set(id,on);redraw();
  });
  document.addEventListener('desk-tape',event=>{tape=clamp(tape+event.detail,-8,19);redraw();});
  drawing.querySelector('.drawer-post').addEventListener('beforetoggle',event=>{
    postcardHeld=event.newState==='open';
    redraw();
  });
  const quietPrints=()=>reduced.matches||isPerformance()||software;
  document.addEventListener('desk-pin',event=>{
    prints.setAngle(event.detail.id,event.detail.angle,quietPrints());redraw();
  });
  const pickupDialog=document.querySelector('.pickup');
  pickupDialog?.addEventListener('desk-pickup',event=>{
    liftedPrint=event.detail?.endsWith('-print')?event.detail:'';
  });
  pickupDialog?.addEventListener('close',()=>{
    if(!liftedPrint)return;
    const id=liftedPrint;liftedPrint='';
    if(prints.land(id,quietPrints()))redraw();
  });
  document.addEventListener('desk-bookmark',event=>{
    bookmark=event.detail==='notebook';redraw();
  });
  function trackRecording(audio){
    recording=audio;
    if(!recording.dataset.deskMarker){
      recording.dataset.deskMarker='';
      for(const action of ['timeupdate','seeked','pause','ended'])recording.addEventListener(action,redraw);
    }
    redraw();
  }
  document.addEventListener('play',event=>{
    if(['desk-audio','recording'].includes(event.target.id))trackRecording(event.target);
  },true);
  for(const audio of document.querySelectorAll('#desk-audio,#recording')){
    if(!audio.paused)trackRecording(audio);
  }
  function drawerChange(open,speed,direct){
    if(open){pendingShiver=0;return;}
    const time=performance.now();
    if(direct && speed>-1.35){
      pendingShiver=0;
      handleSpring=.14;handleStarted=time;
      return;
    }
    pendingShiver=direct?clamp(Math.abs(speed)/4.0,.65,1.25):.72;
    drawerClaps=time-lastClose<2600?drawerClaps+1:1;
    lastClose=time;
    if(drawerClaps>=(direct?3:5)){
      drawerNote=true;complaintTravel=0;
    }
    handleSpring=clamp(.10+Math.abs(speed)*.041,.10,.34);
    handleStarted=time;
  }
  function drawerMomentum(impulse){
    lastDrawerImpulse=impulse;
    impulseMarbles(activeMarbles(),impulse);
  }
  function pullComplaint(amount){
    complaintTravel=clamp(amount,0,.13);
  }
  function lampChange(on) {
    const time=performance.now();
    lampLit=on;
    lampClicks=time-lampClickTime<1000?lampClicks+1:1;
    lampClickTime=time;
    warmAt=on && lampClicks>=4?time+250:0;
    mothDelay=seasonalMothDelay();
    mothIdle=time;mothRest=false;mothScared=0;pointerSample=null;
  }
  function startleMoth(time){
    if(lampLit && !mothRest && time-mothIdle>=mothDelay){
      mothScared=time;mothRest=true;
      if(!reduced.matches)redraw();
    }
    mothIdle=time;
  }
  function aimPart(name){aimedPart=name||'';}
  function aimPrint(id){prints.aim(id||'');}
  function swingPrint(id,kick){if(prints.swing(id,kick,quietPrints()))redraw();}
  function slipPrint(){const started=prints.slipRandom(quietPrints());if(started)redraw();return started;}
  function touchPart(name){
    if(reduced.matches)return false;
    if(['binder','binder-arm--1','binder-arm-1'].includes(name)&&!unclipped){
      clipVel=Math.max(clipVel,3.4);return true;
    }
    if(name==='wax'&&!split){waxTug=1;return true;}
    if(name==='ribbon'){ribbonVel=clamp(ribbonVel+(ribbonAngle>0?-1.4:1.4),-2.5,2.5);return true;}
    return false;
  }
  function summonMoth(){
    mothDelay=seasonalMothDelay();
    mothIdle=performance.now()-mothDelay;mothRest=false;mothScared=0;redraw();
  }
  function pointerMoved(x,y,time) {
    if(pointerSample){
      const dx=x-pointerSample.x,dy=y-pointerSample.y;
      const distance=Math.hypot(dx,dy);
      const elapsed=time-pointerSample.time;
      if(elapsed>0&&elapsed<260&&distance>.002){pointerVx=(x-pointerSample.x)/elapsed;pointerVy=(y-pointerSample.y)/elapsed;pointerVelAt=time;}
      if(elapsed<130&&distance>.16)startleMoth(time);
      else if(distance>.025 && time-mothIdle<mothDelay)mothIdle=time;
      if(aimedPart==='ribbon'&&!reduced.matches&&distance>.0015){
        ribbonVel=clamp(ribbonVel+dx*64+dy*22,-3.2,3.2);
        redraw();
      }
      if(prints.brush(dx,dy,quietPrints()))redraw();
    }
    pointerSample={x,y,time};
  }
  stage.addEventListener('focusin',event=>{
    const id=event.target?.dataset?.object||'';
    if(!['pencil','rose-pencil','cup'].includes(id)||'pointerInput' in stage.dataset||isPerformance()||!getModel())return;
    if(reduced.matches||software)return;
    const now=performance.now();
    if(id==='cup'){cupClinkAt=now;cupDir=0;cupClinkScale=1;}
    else pencils.nudge(id,id==='pencil'?-1:1,now,getModel());
    redraw();
  });
  stage.addEventListener('keydown',event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||!getModel())return;
    if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
    const id=document.activeElement?.dataset?.object;
    if(id!=='pencil'&&id!=='rose-pencil')return;
    event.preventDefault();
    pencils.flick(id,event.key==='ArrowRight'?1:-1,reduced.matches||software||isPerformance());
    redraw();
  });
  stage.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||event.pointerType!=='touch'||isPerformance()||reduced.matches||software||!getModel())return;
    const id=event.target?.closest?.('[data-object]')?.dataset?.object;
    if(!['pencil','rose-pencil','cup'].includes(id))return;
    const now=performance.now();
    if(id==='cup'){cupClinkAt=now;cupDir=0;cupClinkScale=1;}
    else pencils.nudge(id,id==='pencil'?-1:1,now,getModel(),.85);
    redraw();
  });
  const gestures = {
    propeller(dx,dy,time){
      if(reduced.matches)planeAngle+=(dx-dy)*12;
      else{
        const kick=clamp((dx-dy)*190,-35,35);
        planeSpeed=clamp(planeSpeed*.35+kick,-35,35);
        kickPlaneTorque(kick);
      }
      if(time===undefined)return;
      if(!propFlickStart||time-propFlickEnd>400){propFlickStart=time;propFlickTravel=propFlickPeak=0;}
      propFlickEnd=time;
      propFlickTravel+=Math.abs(dx-dy);
      propFlickPeak=Math.max(propFlickPeak,reduced.matches?Math.abs(dx-dy)*190:Math.abs(planeSpeed));
    },

    airframe(dx,dy){
      planeGrab=true;
      planeSpring.liftV=0;
      lift=clamp(lift-dy*4.8,0,.65);
      aimOffset=clamp(aimOffset+dx*4,-1.2,1.2);
      if(!isQuiet()){
        planeSpring.yawV=clamp(dx*42,-4,4);
        planeSpring.rollV=clamp(planeSpring.rollV-dx*10,-2.2,2.2);
      }
    },
    shade(dx,dy){
      const direction=dx>0? .55-lampAngle : lampAngle+1.33;
      const resistance=.23+.77*clamp(direction/.42,0,1);
      lampAngle=clamp(lampAngle+dx*6*resistance,-1.33,.55);
      lampPitch=clamp(lampPitch+dy*5,-.88,.43);
    },
    'shade-hinge'(dx,dy){gestures.shade(dx,dy);},
    tuner(dx,dy){
      stripTime=null;turningTuner=true;
      tunerAngle=clamp(tunerAngle+(dx-dy)*9,-.82,.82);
      const next=clamp(Math.round((tunerAngle+.75)/.5),0,3);
      rewindGlow(next);
    },
    gain(dx,dy){gain=clamp(gain+(dx-dy)*5,-1,1);},
    sweep(dx,dy){sweep=clamp(sweep+(dx-dy)*5,-1,1);},
    cable(dx,dy){
      if(patched){
        cablePull+=Math.hypot(dx,dy);
        if(cablePull<.015)return;
        cablePull=0;
      }
      cableGrip=true;
      patched=false;
      probe.x=clamp(probe.x+dx*7.4,-.13,1.03);
      probe.y=clamp(probe.y-dy*5.5,.032,.61);
      probe.z=lerp(1.13,.58,clamp((probe.y-.032)/.22,0,1));
    },
    'cable-wire'(dx,dy){gestures.cable(dx,dy);},
    'probe-jack'(dx,dy){if(patched)gestures.cable(dx,dy);},
    'service-flap'(dx,dy){serviceOpened ||= Math.hypot(dx,dy)>.012;},
    letters(dx,dy){peelEnvelope(dx,dy);},
    'top-envelope'(dx,dy){peelEnvelope(dx,dy);},
    'envelope-flap'(dx,dy){peelEnvelope(dx,dy);},
    wax(dx,dy){peelEnvelope(dx,dy);},
    ribbon(dx){
      ribbonShift=clamp(ribbonShift+dx*7,-.22,.31);bookmark=true;
      const i=clamp(Math.round((ribbonShift+.22)/.17),0,3);
      document.dispatchEvent(new CustomEvent('desk-bookmark-leaf',{detail:i}));
    },
    binder(dx,dy){moveClip(dx,dy);},
    'binder-arm--1'(dx,dy){moveClip(dx,dy);},
    'binder-arm-1'(dx,dy){moveClip(dx,dy);},
    marble(dx,dy){flickMarble(marbles[0],dx,dy);},
    'marble-b'(dx,dy){if(part('marble-b'))flickMarble(marbles[1],dx,dy);},
    liner(){liner=true;},
    'nibbled-leaf'(dx,dy){brushLeaf('nibbled-leaf',dx*40,dy*40);},
    plant(dx){potTurn+=dx*3;},
    pencil(dx,dy,time){pencils.drag('pencil',dx,dy,time);},
    'rose-pencil'(dx,dy,time){pencils.drag('rose-pencil',dx,dy,time);},
    'flat-sketch'(dx,dy){carrySheet(dx,dy);},
    'folded-sketch'(dx,dy,time){dragGlider(glider,dx,dy,time,gliderBounds());},
    tape(dx,dy){tapeUp=clamp(tapeUp-dy*9,0,1.54);},
    'reel-0'(dx,dy){gestures.tape(dx,dy);},
    'reel-1'(dx,dy){gestures.tape(dx,dy);},
    'pad-corner'(){guide=true;},
    shim(dx,dy){
      if(shimDragged)return;
      shimPull+=Math.hypot(dx,dy);
      if(shimPull>.045){shimDragged=true;toggleShim();}
    },
    'file-cover'(dx,dy){liftFolder(dy);},
    file(dx,dy){liftFolder(dy);},
    book(dx,dy){if(Math.abs(dy)>.004)bookmark=true;}
  };
  function peelEnvelope(dx,dy){
    envelopeLift=clamp(envelopeLift-dy*7+Math.abs(dx)*1.8,0,1);
    if(envelopeLift>.15)split=true;
  }
  function windTape(part,dx,dy){
    if(part!=='tape-pencil'&&!part.startsWith('reel-'))return false;
    if(part==='tape-pencil'&&!tapePencilSeated){
      tapePencilPull=clamp(tapePencilPull+(Math.abs(dx)+Math.abs(dy))*.91,0,1);
      if(tapePencilPull>.51)tapePencilSeated=true;
      return true;
    }
    if(tapePencilSeated || part.startsWith('reel-')){
      document.dispatchEvent(new CustomEvent('desk-tape',{detail:(dx-dy)*.86}));
      return true;
    }
    return false;
  }
  function tapeStanding(){return tapeUp>0;}
  function moveClip(dx,dy){
    clipHeld=true;clipVel=0;
    clipCompression=clamp(clipCompression+Math.abs(dx)*7+Math.abs(dy)*7,0,1);
    if(clipCompression>.46)unclipped=true;
  }
  function liftFolder(dy){
    folderHeld=true;
    peekFolder=clamp(peekFolder-dy*4.5,0,.89);
    if(peekFolder>.56)sleeve=true;
  }
  function folderPose(full){
    return full?1:peekFolder;
  }
  function pullSlip(id,dx,dy,finished=false){
    if(!['research-question','research-erratum','proof-card'].includes(id))return false;
    const before=pulledSlips.get(id)||0;
    const distance=Math.hypot(dx,dy);
    const progress=clamp(before+distance*.82,0,1);
    if(finished){
      if(progress>.32){
        pulledSlips.set(id,1);
        document.dispatchEvent(new CustomEvent('desk-book-slip',{detail:id}));
      }else pulledSlips.set(id,0);
    }else pulledSlips.set(id,progress);
    return true;
  }
  function carrySheet(dx,dy){
    sheetHeld=true;
    sheetX=clamp(sheetX+dx*7.1,-1.65,1.67);
    sheetZ=clamp(sheetZ+dy*4.9,-1.74,0);
    sheetHeight=.047;
  }
  function dropSheet(cancelled){
    if(folded){
      if(releaseGlider(glider,cancelled,gliderBounds(),gliderObstacles(),isQuiet())&&isQuiet())gliderSettledPending=true;
      return;
    }
    if(!sheetHeld)return;
    sheetHeld=false;
    if(cancelled)return;
    const at=part('scratch').position;
    const near=(x,z,d)=>Math.hypot(at.x-x,at.z-z)<d;
    const book=object('book'),plane=object('plane');
    if(near(book.position.x,book.position.z,.58)){
      sheetHeight=.162;
      drawing.dispatchEvent(new CustomEvent('desk-rubbing',{detail:'Cinna’s notebook'}));
    }else if(near(plane.position.x,plane.position.z+.40,.50)){
      sheetHeight=.105;
      drawing.dispatchEvent(new CustomEvent('desk-rubbing',{detail:'DOPPLERGEIST'}));
    }else{
      sheetHeight=0;
      drawing.dispatchEvent(new CustomEvent('desk-rubbing',{detail:null}));
    }
  }
  function cupPencil(id){
    const previous=borrowedIndex;
    borrowedIndex=borrowedIndex===id?-1:id;
    if(borrowedIndex>=0){
      const lead=[0,2].includes(borrowedIndex)?'rose':'graphite';
      document.dispatchEvent(new CustomEvent('desk-borrow-lead',{detail:lead}));
    }
    return previous>=0&&borrowedIndex<0;
  }
  function cupAction(){
    return borrowedIndex>=0?'Return the pencil':'Borrow a pencil';
  }
  function shimAction(){
    return shimRemoved?'Slide it back under':'Pull it out anyway';
  }
  function toggleShim(){
    shimRemoved=!shimRemoved;
    shimPending=true;
    redraw();
  }
  function tap(name) {
    switch(name){
      case 'drawer-stamp':
        stampBorrowed=!stampBorrowed;
        drawing.dispatchEvent(new CustomEvent('drawer-stamp',{detail:stampBorrowed}));
        break;
      case 'liner': liner=!liner;break;
      case 'marble': nudgeMarble(activeMarbles(),0);break;
      case 'marble-b': if(!part('marble-b'))return false;nudgeMarble(activeMarbles(),1);break;
      case 'binder':
      case 'binder-arm--1':
      case 'binder-arm-1':
        if(!unclipped)return false;
        unclipped=false;clipCompression=1;break;
      case 'screw-socket':
        if(!lookedAtScrew)return false;
        stowedScrew=true;break;
      case 'screw': part('screw').rotation.y+=.84;break;
      case 'fallen-leaf':
        if(!fallStart)return false;
        leafSaved=true;bookmark=true;break;
      case 'contact-card':
        drawing.dispatchEvent(new Event('desk-contact-card'));break;
      case 'loose-sheet':
        if(!deskLeafFile?.href)return false;
        location.href=deskLeafFile.href;break;
      case 'errata':
        if(!currentFile.startsWith(location.origin+'/solved-conjectures/docs/'))return false;
        location.href=currentFile;break;
      case 'listen':
        if(!part('listen').visible)return false;
        document.dispatchEvent(new CustomEvent('desk-experiment',{detail:'sound'}));
        el('scope').click();break;
      case 'scope-strip':
      case 'scope-cursor':
        if(stripTime===null)return false;
        document.dispatchEvent(new CustomEvent('desk-experiment',{detail:'sound'}));
        el('scope').click();break;
      case 'gain': gain=gain>.62?-.58:gain+.35;redraw();return true;
      case 'sweep': sweep=sweep>.62?-.58:sweep+.35;redraw();return true;
      case 'tuner':
        if(tuner<0)return false;
        document.dispatchEvent(new CustomEvent('desk-experiment',{detail:experiment[tuner]}));
        return false;
      case 'flat-sketch':
      case 'folded-sketch':
        el('blotter').click();break;
      case 'pad-corner':
        if(!guide)return false;
        guide=false;break;
      case 'shim-gap':
        if(!shimRemoved)return false;
        toggleShim();break;
      default: return false;
    }
    redraw();return true;
  }
  function movePrint(target,dx,dy){
    prints.move(target,dx,dy,getModel());
  }
  function rewindGlow(next){
    if(next===tuner)return;
    previousTuner=tuner;
    tuner=next;
    afterglow=.42;
  }
  function releaseProps(cancelled){
    planeGrab=false;folderHeld=false;clipHeld=false;shimPull=0;shimDragged=false;
    if(cancelled)planeSpring.yawV=0;
    if(propFlickStart){
      if(!cancelled&&propFlickTravel>0){
        const duration=Math.max(16,propFlickEnd-propFlickStart);
        stage.dispatchEvent(new CustomEvent('desk-prop-flick',{detail:{peak:propFlickPeak,travel:propFlickTravel,duration,rate:propFlickTravel/(duration/1000)}}));
      }
      propFlickStart=propFlickEnd=propFlickTravel=propFlickPeak=0;
    }
    prints.release(cancelled);
    pencils.release(cancelled);dropSheet(cancelled);
    if(turningTuner){turningTuner=false;tunerAngle=-.75+.5*tuner;}
    if(cableGrip&&!cancelled){
      patched=Math.hypot(probe.x-probeJack[0],probe.y-probeJack[1],probe.z-probeJack[2])<.18;
      if(patched){patchStarted=performance.now();afterglow=.42;}
    }
    cableGrip=false;cablePull=0;
  }
  function stow(id,yaw){
    if(['proof','archive'].includes(id)){
      if(Math.cos(yaw)<0)reversedBooks.add(id);else reversedBooks.delete(id);
    }
  }
  function leafName(name){
    return name==='whole-leaf'||name==='bitten-leaf'||name==='caterpillar'||name==='dew' ? 'nibbled-leaf' : name;
  }
  function pushLeaf(name,dx,dy,scale=1){
    name=leafName(name);
    if(name!=='nibbled-leaf'&&!name.startsWith('leaf-'))return false;
    if(!part(name))return false;
    const s=leafBends.get(name)||[0,0,0,0];
    const ix=clamp(dx,-.75,.75)*scale, iy=clamp(dy,-.75,.75)*scale;
    s[0]=clamp(s[0]+iy*.45,-.48,.48);
    s[1]=clamp(s[1]+ix*.45,-.42,.42);
    s[2]=clamp(s[2]+iy*12,-5.5,5.5);
    s[3]=clamp(s[3]+ix*12,-5.5,5.5);
    leafBends.set(name,s);
    if(name==='nibbled-leaf'&&dew<1)dewQuiver=Math.min(1,dewQuiver+Math.hypot(ix,iy)*2.6);
    return true;
  }
  function brushLeaf(name,dx,dy){
    name=leafName(name);
    if(!pushLeaf(name,dx,dy,1))return false;
    const match=name==='nibbled-leaf'?[1,3]:name.match(/^leaf-(\d)-(\d)$/)?.slice(1).map(Number);
    if(match){
      const [j,k]=match;
      for(const nk of [k-1,k+1]){
        if(nk<0||nk>3)continue;
        pushLeaf(j===1&&nk===3?'nibbled-leaf':'leaf-'+j+'-'+nk,dx,dy,.55);
      }
    }
    if(reduced.matches)return true;
    sproutKick[2]=clamp(sproutKick[2]+clamp(dy,-.75,.75)*4,-3,3);
    sproutKick[3]=clamp(sproutKick[3]+clamp(dx,-.75,.75)*4,-3,3);
    return true;
  }
  function hoverBrush(name,dx,dy){
    if(reduced.matches)return false;
    const stepX=clamp(dx,-.05,.05)*34, stepY=clamp(dy,-.05,.05)*34;
    if(name==='sprout'){
      sproutKick[2]=clamp(sproutKick[2]+stepY*6,-3.5,3.5);
      sproutKick[3]=clamp(sproutKick[3]+stepX*6,-3.5,3.5);
      return true;
    }
    return brushLeaf(name,stepX,stepY);
  }
  function brushVine(name,dx,dy){
    if(reduced.matches)return false;
    const state=vines[name];
    if(!state||!part(name))return false;
    const side=name.endsWith('--1')?-1:1;
    const push=clamp(dx,-.05,.05)*85+(Math.abs(dy)>.002?-side*Math.min(Math.abs(dy),.05)*18:0);
    if(Math.abs(push)<.01)return false;
    state.vel=clamp(state.vel+push,-2.8,2.8);
    return true;
  }
  function focusPlant(focused,keyboard){
    plantFocused=focused;
    if(focused&&keyboard&&!reduced.matches){
      for(const [i,id] of frontLeaves.entries())brushLeaf(id,.38*(i%2?1:-1),.24);
      if(dew<1)dewQuiver=Math.min(1,dewQuiver+.65);
    }
  }
  function calm(){
    plantFocused=false;dewQuiver=0;sproutKick.fill(0);lastPotAngle=potTurn;catFlickAt=-Infinity;catNoticed=false;
    planeSpeed=propTravel=lift=aimOffset=handleSpring=triggerHunt=touchFlash=afterglow=0;
    planeSpring.liftV=planeSpring.yawV=planeSpring.roll=planeSpring.rollV=planeSpring.pitch=planeSpring.pitchV=planeSpring.hoverSpin=0;
    planeSpring.wasMoving=false;
    if(!getModel())return;
    part('desk-cat-tail')?.rotation.set(0,0,0);
    for(const id of leafBends.keys()){const blade=part(id);if(blade)blade.rotation.set(0,0,0);}
    leafBends.clear();
    if(reducedLeafPose){
      for(const id of frontLeaves){const blade=part(id);if(blade)blade.rotation.set(0,0,0);}
      reducedLeafPose=false;
    }
    const drop=part('dew');if(drop)drop.scale.set(1,1,1);
    for(const [name,state] of Object.entries(vines)){
      state.angle=state.vel=0;
      const tendril=part(name);if(tendril)tendril.rotation.set(0,0,0);
    }
  }
  function inspect(name,id,delta,event) {
    if(event==='open'&&id==='screw')lookedAtScrew=true;
    if(event==='close'&&id==='drawer-note')complaintTravel=.13;
    if(event==='hover'&&name==='springtail'&&!reduced.matches)hop=.22;
    if(event==='tap'&&(name==='service-label'||name==='service-flap'))serviceOpened=!serviceOpened;
    if(id==='plant'){
      if(event==='open')plantOpen=performance.now();
      if(event==='pose')dewTilt=clamp((Math.sin(delta.pitch)-.45)*2,0,1);
      if(event==='close')dewTilt=0;
    }
    if(id==='plane'){
      if(event==='open')noseDown=false;
      if(event==='close'&&!reduced.matches){lift=Math.max(lift,.34);planeSpring.liftV=0;}
      if(event==='pose'){
        if(delta.pitch<.30)noseDown=false;
        if(delta.pitch>.72&&!noseDown){
          noseDown=true;planeSpeed=0;
          if(reduced.matches)planeAngle+=Math.PI/2;
          else propTravel=2*Math.PI;
          stage._sound?.('prop-zip',reduced.matches);
        }
      }
    }
    if(id==='cup'){
      if(event==='use')return cupPencil(borrowedIndex<0?0:borrowedIndex);
      if(name?.startsWith('cup-pencil-')&&event==='tap')return cupPencil(Number(name.at(-1)));
      if(name==='paper-star'&&event==='tap'&&borrowedIndex>=0)return cupPencil(borrowedIndex);
    }
    if(id==='shim'&&event==='use'){toggleShim();return true;}
    if(event==='tap' && ['research-question','research-erratum','proof-card'].includes(name)){
      document.dispatchEvent(new CustomEvent('desk-book-slip',{detail:name}));
    }
    if(id==='tape'&&event==='pose'&&Math.sin(delta.pitch)*Math.cos(delta.yaw)<-.50){
      document.dispatchEvent(new Event('desk-cassette-side-b'));
    }
  }
  function updateInspection(copy) {
    copy?.traverse(node=>{
      if(node.parent===copy)return;
      const original=node.userData.detail && part(node.userData.detail);
      if(!original)return;
      node.visible=original.visible;
      node.position.copy(original.position);node.quaternion.copy(original.quaternion);
      node.scale.copy(original.scale);
    });
  }
  function update(time,dt,drawerAmount,lampOn,inHand,{yaw,below,rear},flap,previews,bookAngle=0,activePart='',simple=false) {
    const model=getModel(),motion=!reduced.matches,perf=isPerformance();
    simple ||= perf||software;
    const animate=motion&&!simple;
    if(perf&&!lastPerf){pencils.clearTilt();cupClinkAt=-Infinity;catFlickAt=-Infinity;}
    lastPerf=perf;
    const peek=id=>previews.get(id)||0;
    const planePreview=peek('plane'),tapePreview=peek('tape');
    const drift=motion?Math.sin((time-started)/90000)*.32:0;
    if(shimPending&&!inHand){
      shimPending=false;
      if(animate){
        deskTiltVel+=shimRemoved?.042:-.022;
        lampNodVel+=shimRemoved?1.15:-.65;
        planeSpeed=clamp(planeSpeed+(shimRemoved?1.35:-.85),-35,35);
        aimOffset=clamp(aimOffset+(shimRemoved?-.065:.04),-1.2,1.2);
        for(const m of activeMarbles()){
          m.vx=clamp(m.vx+(shimRemoved?-.72:.24),-2.3,2.3);
          if(shimRemoved)m.vz=clamp(m.vz+.08,-2.3,2.3);
        }
        marbleRollUntil=shimRemoved?time+2600:0;
        pencils.jolt(shimRemoved?-1.25:.22,false,model);
        handleSpring=Math.max(handleSpring,shimRemoved?.11:.06);handleStarted=time;
        brushLeaf('nibbled-leaf',shimRemoved?-.18:.10,shimRemoved?.14:-.08);
      }else{
        shimSlide=Number(shimRemoved);
        deskTilt=shimRemoved?shimTilt:0;deskTiltVel=0;
        lampNod=lampNodVel=0;
        if(shimRemoved)for(const m of activeMarbles()){m.x=MARBLE_BOUNDS.minX+m.r;m.vx=0;}
        pencils.jolt(shimRemoved?-1:.2,true,model);
      }
    }
    const shimGoal=Number(shimRemoved),tiltGoal=shimRemoved?shimTilt:0;
    shimSlide=!animate||Math.abs(shimSlide-shimGoal)<.006?shimGoal:lerp(shimSlide,shimGoal,Math.min(1,dt*16));
    if(!animate){
      deskTilt=tiltGoal;deskTiltVel=0;lampNod=lampNodVel=0;
      if(deskTilt>0)for(const m of activeMarbles())if(m.x>MARBLE_BOUNDS.minX+m.r){m.x=MARBLE_BOUNDS.minX+m.r;m.vx=0;}
    }else{
      if(deskTilt!==tiltGoal||deskTiltVel!==0){
        const stiffness=shimRemoved?210:175,damping=shimRemoved?19:24,h=dt*.5;
        for(let i=0;i<2;i++){
          deskTiltVel+=((tiltGoal-deskTilt)*stiffness-deskTiltVel*damping)*h;
          deskTilt+=deskTiltVel*h;
        }
        if(Math.abs(deskTilt-tiltGoal)<.00015&&Math.abs(deskTiltVel)<.0005){
          deskTilt=tiltGoal;deskTiltVel=0;
        }
      }
      if(lampNod!==0||lampNodVel!==0){
        const h=dt*.5;
        for(let i=0;i<2;i++){
          lampNodVel+=(-lampNod*78-lampNodVel*7.2)*h;
          lampNod+=lampNodVel*h;
        }
        if(Math.abs(lampNod)<.0015&&Math.abs(lampNodVel)<.004){lampNod=0;lampNodVel=0;}
      }
    }
    const shim=part('shim');
    if(shim){
      if(!home.has(shim))home.set(shim,shim.position.clone());
      const shimBase=home.get(shim);
      const sx=shimBase.x+shimSlide*.56,sz=shimBase.z+shimSlide*.38;
      const pivot=(model.endPost||4.52)*.45,sinT=Math.sin(deskTilt),cosT=Math.cos(deskTilt);
      const sy=(shimBase.y+(pivot-sx)*sinT+3.07*(1-cosT))/cosT;
      shim.position.set(sx,sy,sz);
      shim.rotation.set(0,.08+shimSlide*.46,-deskTilt);
    }
    const shimGap=part('shim-gap');
    if(shimGap)shimGap.visible=shimRemoved;
    if(wrote&&currentSketch&&model.sketchTexture.image!==currentSketch && !part('scratch').userData.drawn){
      part('scratch').userData.drawn=true;onSketch({detail:currentSketch});
    }
    const underBeam=below>.44;
    part('hutch-back').visible=underBeam;
    part('rear-screw').visible=underBeam;
    part('rear-pencil').visible=underBeam;
    part('reverse-plaque').visible=underBeam;
    part('screw').visible=!stowedScrew;
    part('screw-socket').visible=!stowedScrew&&below>.34;
    part('fitted-screw').visible=stowedScrew;
    part('drawer-stamp').visible=!stampBorrowed;
    object('keepsake').visible=!postcardHeld;

    part('under-eye').visible=below>.44;
    part('pupil').position.x=clamp(Math.sin(yaw)*.072,-.047,.047);
    const limit=Math.sqrt(Math.max(0,.05**2-part('pupil').position.x**2));
    part('pupil').position.y=-limit*(.55+below*.45);
    part('drawer-note').visible=drawerNote;
    part('drawer-note').rotation.x=lerp(-.48,-1.02,drawerAmount)+complaintTravel*3.2;
    part('drawer-note').position.z=.15+complaintTravel*.68;
    part('drawer-note').position.y=.385+complaintTravel*.48;
    const linerGoal=Number(liner);
    linerLift=!motion||Math.abs(linerLift-linerGoal)<.008?linerGoal:lerp(linerLift,linerGoal,dt*10);
    part('liner').rotation.x=lerp(-.06,-1.31,linerLift);part('crumb-plan').visible=linerLift>.30;
    const pair=activeMarbles();
    // For a moment after the desk drops onto its short leg the marbles run downhill; then friction and the wall keep them.
    if(animate&&deskTilt>0&&time<marbleRollUntil)for(const m of pair)
      if(m.x>MARBLE_BOUNDS.minX+m.r+.002)m.vx=clamp(m.vx-deskTilt*24*dt,-2.3,2.3);
    const struck=stage._sound&&animate?pair.map(m=>[m.vx,m.vz]):null;
    const {moving:marbleMoving}=stepMarbles(pair,MARBLE_BOUNDS,dt,!animate||drawerAmount===0);
    if(struck){
      // A marble that reverses along an axis within this step has struck wood or its neighbour.
      let hit=0;
      pair.forEach((m,i)=>{
        if(struck[i][0]*m.vx<0)hit=Math.max(hit,Math.abs(struck[i][0]));
        if(struck[i][1]*m.vz<0)hit=Math.max(hit,Math.abs(struck[i][1]));
      });
      if(hit>.14)stage._sound?.('marble',hit);
    }
    for(const m of pair){
      const node=part(m.id);
      if(!node)continue;
      node.position.set(m.x,MARBLE_FLOOR_Y+m.r,m.z);
      node.quaternion.set(m.q[0],m.q[1],m.q[2],m.q[3]);
    }
    const swing=clamp((time-handleStarted)/495,0,1);
    part('handle').rotation.x=motion?Math.sin(swing*Math.PI)*handleSpring*(1-swing):0;
    const shade=part('shade'),shadePitch=lampPitch+lampNod;
    part('shade-hinge').rotation.x=shadePitch*.27;
    shade.rotation.set(-.16+shadePitch*.73,lampAngle,-.36+lampAngle*.44);
    shade.updateWorldMatrix(true,false);
    shade.getWorldPosition(lampOrigin);
    lightAxis.set(0,-1,0).transformDirection(shade.matrixWorld);
    const inscription=part('listen');
    inscription.getWorldPosition(incident).sub(lampOrigin).normalize();
    inscription.visible=lampOn&&lightAxis.dot(incident)>.81&&lightAxis.x<-.42;
    const scratches=part('lamplit-scratches');
    scratches.getWorldPosition(incident).sub(lampOrigin).normalize();
    const hit=lightAxis.dot(incident);
    scratches.visible=lampOn&&hit>.72&&lightAxis.x<-.43;
    const projection=part('rabbit-shadow');
    projection.visible=lampOn&&Math.abs(lampAngle+.83)<.29&&Math.abs(lampPitch-.13)<.30;
    if(projection.visible)model.projectLampShadow(lampAngle,lampPitch,potTurn,aimOffset);
    const foldGoal=Number(guide);
    guideLift=!motion||Math.abs(guideLift-foldGoal)<.004?foldGoal:lerp(guideLift,foldGoal,dt*11);
    part('pad-guide').visible=guideLift>.11;
    part('pad-corner').rotation.x=-guideLift*1.36-peek('blotter')*.055;
    part('bookmark').visible=bookmark;
    part('wax').visible=!split;part('split-wax').visible=split;
    const letterPeek=peek('letters');
    const onWax=activePart==='wax'&&letterPeek>0;
    if(!split&&onWax&&!waxHovered&&animate)waxTug=1;
    waxHovered=onWax;
    const prevLetterLift=letterLift;
    let letterSettled=false;
    if(!animate){
      letterLift=letterPeek;letterLiftVel=0;sealHold=letterPeek>0?1:0;waxTug=0;
    }else{
      if(waxTug>0)waxTug=Math.max(0,waxTug-dt/.24);
      if(!split&&letterPeek>0){
        if(sealHold===0)waxTug=Math.max(waxTug,.75);
        sealHold=Math.min(1,sealHold+dt/.17);
      }else if(letterPeek===0){
        sealHold=0;
      }
      // Sealed wax holds the envelope back for a beat before yielding; cracked letters lift freely.
      const resisted=!split&&letterPeek>0&&sealHold<1;
      const letterGoal=resisted?letterPeek*(.16+.12*sealHold):letterPeek;
      if(letterLift!==letterGoal||letterLiftVel!==0){
        const [k,c]=letterGoal>letterLift?(split?[185,22]:[170,21]):[210,20];
        [letterLift,letterLiftVel]=stepSpring(letterLift,letterLiftVel,letterGoal,k,c,dt);
        if(letterLift<0){
          letterLift=0;
          letterLiftVel=Math.abs(letterLiftVel)>.35?-letterLiftVel*.22:0;
        }
        if(Math.abs(letterLift-letterGoal)<.002&&Math.abs(letterLiftVel)<.01){
          letterLift=letterGoal;letterLiftVel=0;
        }
      }
      if(prevLetterLift!==letterLift&&letterLift===letterGoal&&letterLiftVel===0&&!resisted)letterSettled=true;
    }
    part('split-wax').position.x=-.04-envelopeLift*.082-(split?letterLift*.014:0);
    part('split-wax').rotation.y=envelopeLift*.22+(split?letterLift*.08:0);
    part('top-envelope').rotation.x=-letterLift*.073;
    const peelFlap=Math.max(0,(envelopeLift-.15)/.85)*1.65;
    // Cap sealed flap flex under .032 rad so the paper point stays tucked beneath the wax rim.
    const hoverFlap=split?letterLift*.52:letterPeek*.022+(animate?Math.abs(Math.sin((1-waxTug)*Math.PI*2))*waxTug*.010:0);
    part('envelope-flap').rotation.x=-Math.max(peelFlap,hoverFlap);
    const visiting=part('contact-card');
    const cardPeek=split?Math.max(0,(letterLift-.34)/.66):0;
    visiting.visible=envelopeLift>.44||cardPeek>0;
    visiting.position.z=-.112+Math.max(Math.max(0,envelopeLift-.40)*.24,cardPeek*.085);
    const letterMoving=animate&&(waxTug>0||letterLift!==letterPeek||letterLiftVel!==0||(!split&&letterPeek>0&&sealHold<1));
    part('errata').visible=Boolean(currentFile);
    const fileSlip=part('loose-sheet');
    fileSlip.visible=Boolean(deskLeafFile);
    const token=deskLeafFile?.title||'';
    if(token&&(drawnFile!==token||!fileSlip.userData.titled)){
      model.titleLooseFile(token);
      fileSlip.userData.titled=true;drawnFile=token;
    }
    const scratch=part('scratch');
    if(!home.has(scratch))home.set(scratch,scratch.position.clone());
    const scrapBase=home.get(scratch);
    let gliderMoving=false,gliderSettled=gliderSettledPending;
    gliderSettledPending=false;
    if(folded){
      const bounds=gliderBounds();
      if(glider.phase==='glide'||glider.phase==='skid'){
        const step=stepGlider(glider,bounds,gliderObstacles(),dt,!animate);
        gliderMoving=step.moving;
        gliderSettled ||= step.settled;
      }else if(glider.phase==='rest'){
        glider.x=clamp(glider.x,bounds.minX,bounds.maxX);
        glider.z=clamp(glider.z,bounds.minZ,bounds.maxZ);
        glider.y=surfaceHeightAt(glider.x,glider.z,bounds)-bounds.blotter.y;
      }
      // Seat the paper keel cleanly on the blotter or bare oak while leaving room for nose pitch and bank.
      const clearance=Math.max(0,-Math.sin(glider.pitch)*.45)+Math.abs(Math.sin(glider.roll))*.22;
      scratch.position.set(glider.x,bounds.blotter.y+glider.y-.0724+clearance,glider.z);
      scratch.rotation.set(glider.roll,glider.yaw,glider.pitch,'YZX');
    }else{
      scratch.position.set(scrapBase.x+sheetX,scrapBase.y+sheetHeight,scrapBase.z+sheetZ);
      scratch.rotation.set(0,sheetHeld?.19:.14,0,'XYZ');
    }
    part('flat-sketch').visible=!folded;
    part('folded-sketch').visible=folded;
    const moth=part('moth');
    const elapsed=time-mothIdle;
    moth.visible=!perf && lampOn && (elapsed>=mothDelay||mothRest);
    const retreat=mothScared ? clamp((time-mothScared)/380,0,1) : 1;
    const arrival=clamp((elapsed-mothDelay)/1200,0,1);
    const settling=clamp((mothDelay+8000-elapsed)/1500,0,1);
    const flying=moth.visible && !inHand && motion && !simple && (mothRest?retreat<1:elapsed<mothDelay+8000);
    moth.userData.mothState={visible:moth.visible,elapsed,delay:mothDelay,rest:mothRest,scared:mothScared,inHand:Boolean(inHand),lampAngle,lampPitch,flying};
    if(!moth.userData.charmMoth){
      const amount=flying ? (mothRest?1-retreat:arrival*settling) : 0;
      const base=model.lamp.position.x;
      moth.position.set(
        lerp(base-.79,base-.42+Math.sin(time/635)*.24,amount),
        lerp(1.55,1.2+Math.sin(time/310)*.16,amount),
        lerp(-1.245,-.73+Math.cos(time/700)*.17,amount));
      moth.rotation.y=Math.sin(time/712)*amount*.72;
      for(const sign of [-1,1])part('moth-wing-'+sign).rotation.z=flying?sign*Math.sin(time/32)*.79:sign*.22;
    }
    if(motion){
      const remaining=Math.min(propTravel,dt*(4+propTravel*.95));
      propTravel-=remaining;
      planeAngle+=(planeSpeed+13*planePreview)*dt+remaining;
      planeSpeed*=Math.exp(-dt*1.52);
      if(Math.abs(planeSpeed)<.025)planeSpeed=0;
    }
    stage._sound?.('prop',motion?planeSpeed:0,planeGrab,aimOffset,dt,motion?0:planeAngle);
    part('propeller').rotation.z=planeAngle+(motion?0:planePreview*.52);
    let planeMoving=false,planeSettled=false;
    if(!animate){
      planeSpring.liftV=planeSpring.yawV=planeSpring.roll=planeSpring.rollV=planeSpring.pitch=planeSpring.pitchV=planeSpring.hoverSpin=0;
      planeSpring.wasMoving=false;
      if(!planeGrab){
        const blend=motion?1-Math.exp(-dt*12):1;
        lift=Math.abs(lift)<.003?0:lerp(lift,0,blend);
        aimOffset=Math.abs(aimOffset)<.003?0:lerp(aimOffset,0,blend);
      }
    }else{
      const hoverSpin=13*planePreview;
      const dHover=hoverSpin-planeSpring.hoverSpin;
      planeSpring.hoverSpin=hoverSpin;
      if(Math.abs(dHover)>.02)planeSpring.rollV=clamp(planeSpring.rollV-dHover*.022,-3.2,3.2);
      const totalSpin=planeSpeed+hoverSpin;
      const steps=Math.max(1,Math.ceil(dt/.012)),h=dt/steps;
      for(let s=0;s<steps;s++){
        if(!planeGrab){
          if(lift>0||planeSpring.liftV!==0){
            planeSpring.liftV-=6.2*h;
            lift+=planeSpring.liftV*h;
            if(lift<=0){
              lift=0;
              if(planeSpring.liftV<-.20){
                const impact=-planeSpring.liftV;
                planeSpring.liftV=impact*.28;
                const side=aimOffset?Math.sign(aimOffset):(planeSpring.roll>=0?1:-1);
                planeSpring.rollV=clamp(planeSpring.rollV+side*clamp(impact*.58+Math.abs(aimOffset)*.9,.35,1.5),-3.2,3.2);
                planeSpring.pitchV=clamp(planeSpring.pitchV-clamp(impact*.42,.16,.65),-2.2,2.2);
              }else planeSpring.liftV=0;
            }
          }
          if(aimOffset!==0||planeSpring.yawV!==0){
            const yawA=-62*aimOffset-8.4*planeSpring.yawV;
            planeSpring.yawV+=yawA*h;
            aimOffset=clamp(aimOffset+planeSpring.yawV*h,-1.35,1.35);
            planeSpring.rollV=clamp(planeSpring.rollV-clamp(yawA*.016,-2.5,2.5)*h,-3.2,3.2);
          }
        }
        // Aerodynamic drag leans the wings gently against sustained spin, while gyroscopic coupling feeds pitch.
        const rollA=-52*planeSpring.roll-5.2*planeSpring.rollV-totalSpin*.048;
        const gyroPitch=clamp(totalSpin*(planeSpring.yawV*.014+planeSpring.rollV*.010),-1.8,1.8);
        const pitchA=-68*planeSpring.pitch-6.8*planeSpring.pitchV+gyroPitch;
        planeSpring.rollV=clamp(planeSpring.rollV+rollA*h,-3.4,3.4);
        planeSpring.roll+=planeSpring.rollV*h;
        if(planeSpring.roll<-.28){planeSpring.roll=-.28;if(planeSpring.rollV<0)planeSpring.rollV*=-.15;}
        else if(planeSpring.roll>.28){planeSpring.roll=.28;if(planeSpring.rollV>0)planeSpring.rollV*=-.15;}
        planeSpring.pitchV=clamp(planeSpring.pitchV+pitchA*h,-2.4,2.4);
        planeSpring.pitch+=planeSpring.pitchV*h;
        // Keep nose-down pitch inside the brass collar stop so spinning blade tips always clear the wooden stand.
        if(planeSpring.pitch<-.16){planeSpring.pitch=-.16;if(planeSpring.pitchV<0)planeSpring.pitchV*=-.15;}
        else if(planeSpring.pitch>.035){planeSpring.pitch=.035;if(planeSpring.pitchV>0)planeSpring.pitchV*=-.15;}
      }
      const spinActive=Math.abs(totalSpin)>.025;
      if(!planeGrab&&lift===0&&Math.abs(planeSpring.liftV)<.01)planeSpring.liftV=0;
      if(!planeGrab&&Math.abs(aimOffset)<.0025&&Math.abs(planeSpring.yawV)<.01){aimOffset=0;planeSpring.yawV=0;}
      if(!spinActive&&Math.abs(planeSpring.roll)<.002&&Math.abs(planeSpring.rollV)<.01){planeSpring.roll=0;planeSpring.rollV=0;}
      if(!spinActive&&Math.abs(planeSpring.pitch)<.002&&Math.abs(planeSpring.pitchV)<.01){planeSpring.pitch=0;planeSpring.pitchV=0;}
      planeMoving=Boolean(
        (!planeGrab&&(lift>0||planeSpring.liftV!==0||aimOffset!==0||planeSpring.yawV!==0))||
        planeSpring.roll!==0||planeSpring.rollV!==0||planeSpring.pitch!==0||planeSpring.pitchV!==0
      );
      if(planeSpring.wasMoving&&!planeMoving&&!spinActive)planeSettled=true;
      planeSpring.wasMoving=planeMoving;
    }
    const airframe=part('airframe');
    if(!home.has(airframe))home.set(airframe,airframe.position.clone());
    const airBase=home.get(airframe);
    const yawAngle=-.59+aimOffset;
    const seat=clamp(1-lift/.08,0,1),arm=.095*seat;
    const dxPivot=-arm*Math.sin(planeSpring.roll),dzPivot=arm*Math.sin(planeSpring.pitch);
    const dyPivot=arm*(Math.cos(planeSpring.pitch)*Math.cos(planeSpring.roll)-1);
    const cosY=Math.cos(yawAngle),sinY=Math.sin(yawAngle);
    airframe.position.set(
      airBase.x+dxPivot*cosY+dzPivot*sinY,
      .58+lift+dyPivot,
      airBase.z-dxPivot*sinY+dzPivot*cosY);
    airframe.rotation.set(-.065+planeSpring.pitch,yawAngle,-.045+aimOffset*.15+planeSpring.roll,'YXZ');
    const playing=recording&&!recording.paused;
    part('flight-marker-track').visible=Boolean(playing);
    part('flyover').visible=Boolean(playing);
    if(playing)part('flyover').position.x=clamp(recording.currentTime/(recording.duration||85),0,1)*1.45-.72;
    const glass=part('glass-glare').children[0]?.material?.map;
    if(glass)glass.offset.x=clamp(Math.sin(yaw)*2.9,-1,1);
    const sticker=Number(serviceOpened);
    stickerLift=Math.abs(stickerLift-sticker)<.003||!motion?sticker:lerp(stickerLift,sticker,dt*12);
    part('service-flap').rotation.x=stickerLift*2.42;
    part('service-diagram').visible=stickerLift>.30;
    const scopePeek=perf?0:peek('scope');
    if(perf||inHand){touchFlash=0;scopeTouchPart='';}
    else if(touchFlash>0)touchFlash=Math.max(0,touchFlash-dt/.22);
    const canScan=tuner<0&&!Number.isFinite(stripTime);
    const engagedNow=scopePeek>.004;
    if(engagedNow&&!scopeEngaged&&animate&&canScan&&!patched)triggerHunt=1;
    scopeEngaged=engagedNow;
    if(!animate||!canScan||patched)triggerHunt=0;
    else if(triggerHunt>0)triggerHunt=Math.max(0,triggerHunt-dt/(engagedNow||touchFlash>0?.44:.20));
    const scopeGlow=perf?0:Math.max(scopePeek,touchFlash);
    const lockBloom=animate&&triggerHunt>0?Math.sin(Math.PI*Math.pow(triggerHunt,.72)):0;
    if(model.scopeScreen)model.scopeScreen.emissiveIntensity=.035+scopeGlow*(.46+.18*lockBloom);
    const scopePart=perf?'':scopePeek>0?activePart:touchFlash>0?scopeTouchPart:'';
    knobNudge.tuner.goal=!turningTuner&&scopePart==='tuner'?-.47:0;
    knobNudge.gain.goal=scopePart==='gain'?-.50:0;
    knobNudge.sweep.goal=scopePart==='sweep'?-.50:0;
    let knobMoving=false;
    for(const knob of Object.values(knobNudge)){
      if(!animate){knob.angle=knob.goal;knob.vel=0;}
      else if(knob.angle!==knob.goal||knob.vel!==0){
        [knob.angle,knob.vel]=stepSpring(knob.angle,knob.vel,knob.goal,360,24,dt);
        if(Math.abs(knob.angle-knob.goal)<.0015&&Math.abs(knob.vel)<.01){knob.angle=knob.goal;knob.vel=0;}
        else knobMoving=true;
      }
    }
    part('tuner').rotation.z=(tuner>=0?tunerAngle:0)+knobNudge.tuner.angle;
    part('gain').rotation.z=gain*-1.38+knobNudge.gain.angle;
    part('sweep').rotation.z=sweep*-1.38+knobNudge.sweep.angle;
    const nextGain=Math.round(gain*20),nextSweep=Math.round(sweep*20);
    const scanning=motion&&scopePeek>.004&&canScan;
    if(scanning)scopePhase=(scopePhase+dt*3.7)%(Math.PI*2);
    const hunting=animate&&triggerHunt>0&&canScan&&!patched;
    const targetLocked=scopeGlow>.02&&!hunting&&canScan&&!patched?1:0;
    const livePhase=scopePhase+(hunting?triggerHunt*triggerHunt*5.4*Math.sin(triggerHunt*16.5):0);
    const liveWave=scanning||hunting;
    if(scopeModel!==model||settledGain!==nextGain||settledSweep!==nextSweep||
       (liveWave&&time-scopeTick>=1000/30)||
       (!liveWave&&(settledHunt!==0||settledLocked!==targetLocked))){
      const nextPhase=liveWave?livePhase:scopePhase, nextHunt=hunting?triggerHunt:0, nextLocked=hunting?0:targetLocked;
      model.tuneScope(.26+nextGain*.0062,4.5+nextSweep*.118,nextPhase,nextHunt,nextLocked);
      scopeModel=model;settledGain=nextGain;settledSweep=nextSweep;
      settledPhase=nextPhase;settledHunt=nextHunt;settledLocked=nextLocked;scopeTick=time;
    }
    part('scope-strip').visible=Number.isFinite(stripTime);
    if(Number.isFinite(stripTime))part('scope-cursor').position.x=-.357+.714*clamp(stripTime/85,0,1);
    const resolution=patched ? clamp((time-patchStarted)/400,0,1):1;
    part('scope-glow').children.forEach((readout,i)=>{
      const latest=i===(patched?4:tuner);
      const lingering=afterglow>0&&i===previousTuner&&previousTuner!==tuner;
      readout.visible=latest||lingering;
      readout.position.z=latest?0:.009;
      for(const layer of readout.children)if(layer.material)layer.material.opacity=latest?resolution:afterglow*1.07;
    });
    afterglow=Math.max(0,afterglow-dt);
    const destination=patched?probeJack:probeRest;
    if(!cableGrip){
      const ease=motion?1-Math.exp(-dt*11):1;
      probe.x=lerp(probe.x,destination[0],ease);probe.y=lerp(probe.y,destination[1],ease);probe.z=lerp(probe.z,destination[2],ease);
    }
    const probeGoal=!cableGrip&&!patched&&(scopePart==='cable'?1:scopePart==='cable-wire'?.62:0)||0;
    if(cableGrip||patched||!animate){probeHover=probeGoal;probeHoverVel=0;}
    else if(probeHover!==probeGoal||probeHoverVel!==0){
      [probeHover,probeHoverVel]=stepSpring(probeHover,probeHoverVel,probeGoal,240,24,dt);
      if(Math.abs(probeHover-probeGoal)<.002&&Math.abs(probeHoverVel)<.01){probeHover=probeGoal;probeHoverVel=0;}
    }
    const cablePart=part('cable');
    cablePart.position.set(probe.x,probe.y+probeHover*.016,probe.z-probeHover*.005);
    cablePart.rotation.set(probeHover*.24,0,probeHover*.08);
    model.flexCable();
    const probeHoverMoving=probeHover!==probeGoal||probeHoverVel!==0;
    const cableMoving=!cableGrip&&Math.hypot(probe.x-destination[0],probe.y-destination[1],probe.z-destination[2])>.003;
    if(inHand==='plant'){
      nibble=clamp((time-plantOpen)/14500,0,1);
      for(let i=0;i<caterpillarRadii.length;i++){
        const segment=part('caterpillar-segment-'+i);
        segment.position.set(...caterpillarPoint(nibble,i,motion?time:0));
      }
    }
    const bitten=chewed ||= (inHand==='plant'&&nibble>.89);
    part('whole-leaf').visible=!bitten;
    part('bitten-leaf').visible=bitten;
    part('caterpillar').visible=inHand==='plant';
    const pot=object('plant');
    const potAngle=potTurn+peek('plant')*.23;
    pot.rotation.y=potAngle;
    const potDelta=potAngle-lastPotAngle;
    lastPotAngle=potAngle;
    if(animate&&Math.abs(potDelta)>.0005){
      // Leaves trail behind the turning pot and settle back on their springs.
      const lag=clamp(-potDelta*1.9,-.26,.26);
      for(let j=0;j<5;j++)for(let k=0;k<4;k++){
        pushLeaf(j===1&&k===3?'nibbled-leaf':'leaf-'+j+'-'+k,lag*(.65+.14*k),Math.abs(lag)*.12,.55);
      }
      sproutKick[3]=clamp(sproutKick[3]+lag*3.2,-3,3);
    }
    if(inHand==='plant'&&nibble>.95)leafCut=true;
    // Wait until the plant returns to the shelf so the leaf drops where the visitor can see it.
    if(leafCut&&inHand!=='plant'&&!fallStart){
      fallStart=time;
      part('nibbled-leaf').getWorldPosition(fragmentStart);
      fragmentStart.x+=.10;fragmentStart.z+=.085;fragmentStart.y-=.03;
    }
    const fragment=part('fallen-leaf');
    fragment.visible=Boolean(fallStart&&!leafSaved);
    part('pressed-leaf').visible=leafSaved;
    const falling=fallStart ? (motion ? clamp((time-fallStart)/780,0,1) : 1) : 1;
    if(fragment.visible){
      fragment.position.set(
        lerp(fragmentStart.x,pot.position.x+.43,falling),
        lerp(fragmentStart.y,1.53,falling*falling),
        lerp(fragmentStart.z,-1.46,falling));
      fragment.rotation.set(.8*(1-falling),.45+falling*.8,-.56*(1-falling));
    }
    const plantStatic=!motion&&!simple&&(peek('plant')>0||plantFocused);
    if(animate){
      if(reducedLeafPose){
        for(const id of frontLeaves){const blade=part(id);if(blade&&!leafBends.has(id))blade.rotation.set(0,0,0);}
        reducedLeafPose=false;
      }
      const sub=dt>.025?2:1, step=dt/sub;
      for(const [id,s] of leafBends){
        const blade=part(id);
        if(!blade){leafBends.delete(id);continue;}
        for(let n=0;n<sub;n++){
          s[2]+=(-62*s[0]-7.4*s[2])*step;
          s[3]+=(-62*s[1]-7.4*s[3])*step;
          s[0]=clamp(s[0]+s[2]*step,-.48,.48);
          s[1]=clamp(s[1]+s[3]*step,-.42,.42);
        }
        blade.rotation.set(s[0],s[1]*.58,-s[1]);
        if(Math.hypot(s[0],s[1])<.002&&Math.hypot(s[2],s[3])<.01){
          blade.rotation.set(0,0,0);leafBends.delete(id);
        }
      }
    }else{
      for(const [id,s] of leafBends){
        const blade=part(id);
        if(!blade){leafBends.delete(id);continue;}
        const decay=Math.exp(-dt*12);
        s[0]*=decay;s[1]*=decay;s[2]=0;s[3]=0;
        blade.rotation.set(s[0],s[1]*.58,-s[1]);
        if(Math.hypot(s[0],s[1])<.002){blade.rotation.set(0,0,0);leafBends.delete(id);}
      }
      if(plantStatic){
        for(const id of frontLeaves){const blade=part(id);if(blade&&!leafBends.has(id))blade.rotation.set(.16,.09,-.12);}
        reducedLeafPose=true;
      }else if(reducedLeafPose){
        for(const id of frontLeaves){const blade=part(id);if(blade&&!leafBends.has(id))blade.rotation.set(0,0,0);}
        reducedLeafPose=false;
      }
    }
    const drop=part('dew');
    if(dew<1&&inHand==='plant')dew=clamp(dew+dt*dewTilt*.69,0,1);
    drop.position.set(...leafPoint(.32+dew*.66,.025));
    drop.position.y-=.004;
    drop.visible=dew<1;
    if(animate&&dew<1&&dewQuiver>.005){
      const q=dewQuiver*Math.sin(time*.048);
      drop.scale.set(1+.24*q,1-.24*q,1+.15*q);
      dewQuiver*=Math.exp(-dt*6.5);
      if(dewQuiver<=.005){dewQuiver=0;drop.scale.set(1,1,1);}
    }else if(dewQuiver){
      dewQuiver=0;drop.scale.set(1,1,1);
    }
    if(!dewFall&&dew===1){
      part('dew-track').localToWorld(dewStart.copy(drop.position));
      pot.worldToLocal(dewStart);
      dewFall=time;
    }
    const fall=dewFall ? clamp((time-dewFall)/370,0,1) : 0;
    const freeDrop=part('falling-dew'),ripple=part('ripple');
    freeDrop.visible=fall>0&&fall<1;
    if(freeDrop.visible){
      freeDrop.position.set(lerp(dewStart.x,.181,fall),lerp(dewStart.y,.004,fall*fall),lerp(dewStart.z,.091,fall));
    }
    const rip=dewFall ? clamp((time-dewFall-370)/760,0,1) : 0;
    ripple.visible=fall>=1&&rip<1;
    if(ripple.visible){
      ripple.scale.setScalar(1+rip*2.3);
      for(const ring of ripple.children)if(ring.material)ring.material.opacity=(1-rip)*.66;
    }
    let sproutMoving=false;
    if(animate&&(Math.hypot(sproutKick[0],sproutKick[1])>=.002||Math.hypot(sproutKick[2],sproutKick[3])>=.01)){
      const sub=dt>.025?2:1, step=dt/sub;
      for(let n=0;n<sub;n++){
        sproutKick[2]+=(-110*sproutKick[0]-11*sproutKick[2])*step;
        sproutKick[3]+=(-110*sproutKick[1]-11*sproutKick[3])*step;
        sproutKick[0]=clamp(sproutKick[0]+sproutKick[2]*step,-.35,.35);
        sproutKick[1]=clamp(sproutKick[1]+sproutKick[3]*step,-.35,.35);
      }
      if(Math.hypot(sproutKick[0],sproutKick[1])<.002&&Math.hypot(sproutKick[2],sproutKick[3])<.01)sproutKick.fill(0);
      else sproutMoving=true;
    }else if(!animate)sproutKick.fill(0);
    const leanGoal=lampOn?.20:0;
    if(leanGoal!==sproutGoal){sproutGoal=leanGoal;sproutTime=time;}
    const sproutStep=Math.max(0,(time-sproutTime)/1000);
    sproutTime=time;
    if(!motion||simple)sproutLean=leanGoal;
    else if(sproutLean!==leanGoal){
      sproutLean=Math.abs(sproutLean-leanGoal)<.003?leanGoal:lerp(sproutLean,leanGoal,1-Math.exp(-sproutStep*.13));
    }
    const leaning=sproutLean!==leanGoal;
    const toward=Math.atan2(model.lamp.position.x-pot.position.x,model.lamp.position.z-pot.position.z)-potTurn;
    const staticSprout=plantStatic?.09:0;
    part('sprout').rotation.set(Math.cos(toward)*sproutLean+sproutKick[0]+staticSprout,0,-Math.sin(toward)*sproutLean-sproutKick[1]-staticSprout);
    let vineMoving=false;
    for(const [name,state] of Object.entries(vines)){
      const tendril=part(name);
      if(!tendril)continue;
      if(!animate){
        if(state.angle||state.vel){state.angle=state.vel=0;tendril.rotation.set(0,0,0);}
        continue;
      }
      if(Math.abs(state.angle)>=.002||Math.abs(state.vel)>=.01){
        const sub=dt>.025?2:1, step=dt/sub;
        for(let n=0;n<sub;n++){
          state.vel+=(-46*state.angle-4.6*state.vel)*step;
          state.angle=clamp(state.angle+state.vel*step,-.32,.32);
        }
        if(Math.abs(state.angle)<.002&&Math.abs(state.vel)<.01){
          state.angle=state.vel=0;tendril.rotation.set(0,0,0);
        }else{
          tendril.rotation.set(-Math.abs(state.angle)*.09,state.angle*.42,state.angle);
          vineMoving=true;
        }
      }
    }
    const springtail=part('springtail');
    hop=motion?Math.max(0,hop-dt):0;
    springtail.position.y=.011+Math.sin(Math.PI*(hop/.22))*.025;
    part('paper-star').visible=borrowedIndex>=0;
    for(let i=0;i<4;i++)part('cup-pencil-'+i).visible=i!==borrowedIndex;
    const cupPeek=peek('cup');
    if(animate){
      if(cupPeek>0&&prevPeek.cup===0){
        cupClinkAt=time;cupClinkScale=1;
        cupDir=time-pointerVelAt<350&&Math.hypot(pointerVx,pointerVy)>1e-5?Math.atan2(pointerVy,pointerVx):0;
      }else if(cupPeek===0&&prevPeek.cup>0){
        cupClinkAt=time;cupClinkScale=.58;
      }
    }
    prevPeek.cup=cupPeek;
    const cupClinking=animate&&Number.isFinite(cupClinkAt)&&time-cupClinkAt<620;
    const cupElapsed=cupClinking?Math.max(0,(time-cupClinkAt)/1000):0;
    const cupTilted=animate&&cupPeek>0;
    if(cupClinking||cupTilted||cupWasActive){
      const room=borrowedIndex>=0?1.30:1;
      for(let i=0;i<4;i++){
        const holder=part('cup-pencil-'+i);
        const [angle,lean,length,clear]=cupPencils[i];
        holder.rotation.order='YXZ';
        if((cupClinking||cupTilted)&&i!==borrowedIndex){
          let dLean=cupTilted?Math.min(lean-.02,.085*room*cupPeek):0;
          let dYaw=cupTilted?(i%2?1:-1)*.055*cupPeek:0;
          let dTan=cupTilted?(i%2?-1:1)*.032*cupPeek:0;
          if(cupClinking){
            const bias=.72+.28*Math.cos(angle-cupDir);
            const omega=15.5/Math.sqrt(length),decay=3.4/Math.sqrt(length);
            const env=cupClinkScale*Math.exp(-cupElapsed*decay)*Math.min(1,cupElapsed/.025)*Math.min(1,(.62-cupElapsed)/.11);
            dLean+=bias*room*.25*env*Math.sin(omega*cupElapsed+i*.9)+.05*env;
            dYaw+=bias*room*.15*env*Math.sin(omega*.72*cupElapsed+i*1.3);
            dTan+=bias*room*.085*env*Math.cos(omega*.85*cupElapsed+i*1.1);
          }
          holder.rotation.set(dTan,-angle+dYaw,clamp(dLean,-clear,lean-.015));
        }else{
          holder.rotation.set(0,-angle,0);
        }
      }
      cupWasActive=cupClinking||cupTilted;
    }
    for(const id of ['pencil','rose-pencil']){
      const nowPeek=peek(id);
      if(animate){
        if(nowPeek>0&&prevPeek[id]===0){
          const dir=time-pointerVelAt<350&&Math.abs(pointerVx)>1e-5?Math.sign(pointerVx):(id==='pencil'?-1:1);
          pencilDir[id]=dir;
          pencils.nudge(id,dir,time,model);
        }else if(nowPeek===0&&prevPeek[id]>0){
          pencils.land(id,pencilDir[id],time,model);
        }
      }
      prevPeek[id]=nowPeek;
    }
    const pencilMoving=pencils.update(dt,!animate,model,speed=>{
      if(animate)ribbonVel=clamp(ribbonVel+clamp((speed||.4)*1.3,-1.6,1.6),-2.5,2.5);
      stage._sound?.('pencil-bump',speed);
    },stage._sound,deskTilt);
    for(const id of ['pencil','rose-pencil']){
      const lift=peek(id);
      if(!lift)continue;
      const root=object(id);
      root.position.y+=lift*.035;
      if(animate)root.rotation.z-=lift*pencilDir[id]*.26;
    }
    const prevCover=coverAngle;
    let coverSettled=false;
    if(!animate){
      coverAngle=bookAngle;coverVel=0;
    }else if(coverAngle!==bookAngle||coverVel!==0){
      const [k,c]=bookAngle>=coverAngle?[110,17.5]:[92,14.5];
      [coverAngle,coverVel]=stepSpring(coverAngle,coverVel,bookAngle,k,c,dt);
      if(coverAngle<0){
        coverAngle=0;
        coverVel=Math.abs(coverVel)>.14?-coverVel*.16:0;
      }
      if(Math.abs(coverAngle-bookAngle)<.0015&&Math.abs(coverVel)<.008){
        coverAngle=bookAngle;coverVel=0;
      }
      if(coverAngle===bookAngle&&coverVel===0&&prevCover!==bookAngle)coverSettled=true;
    }
    model.cover.rotation.z=coverAngle*2.40;
    const prevSlack=ribbonSlack;
    const onRibbon=activePart==='ribbon'&&peek('book')>0;
    if(!animate){
      ribbonSlack=coverAngle;ribbonAngle=onRibbon?.10:0;ribbonVel=0;
    }else{
      const slackNext=lerp(ribbonSlack,coverAngle,1-Math.exp(-dt*9.2));
      ribbonSlack=Math.abs(slackNext-coverAngle)<.0015?coverAngle:slackNext;
      if(Math.abs(coverVel)>.06)ribbonVel=clamp(ribbonVel-coverVel*.32*dt,-2.5,2.5);
      if(ribbonAngle!==0||ribbonVel!==0){
        [ribbonAngle,ribbonVel]=stepSpring(ribbonAngle,ribbonVel,0,46,6.2,dt);
        ribbonAngle=clamp(ribbonAngle,-.46,.46);
        if(Math.abs(ribbonAngle)<.0025&&Math.abs(ribbonVel)<.012){ribbonAngle=0;ribbonVel=0;}
      }
    }
    const ribbon=part('ribbon');
    const ribbonYaw=ribbonAngle+ribbonSlack*.38;
    // Offset the ribbon by its page-edge exit so the tail swings from between the leaves.
    ribbon.position.set(
      .39+ribbonShift+.09*Math.sin(ribbonYaw),
      .07+Math.abs(ribbonAngle)*.018+ribbonSlack*.13,
      .88-ribbonSlack*.055-(1-Math.cos(ribbonYaw))*.09);
    ribbon.rotation.y=ribbonYaw;
    ribbon.rotation.x=-Math.abs(ribbonAngle)*.22-ribbonSlack*.18;
    const bookMoving=animate&&(coverAngle!==bookAngle||coverVel!==0||ribbonSlack!==coverAngle||ribbonAngle!==0||ribbonVel!==0);
    const ribbonSettled=!bookMoving&&prevSlack!==coverAngle&&ribbonSlack===coverAngle;
    object('file').rotation.y=-.14;
    if(!folderHeld){
      peekFolder=motion&&peekFolder>.003?peekFolder*Math.exp(-dt*12):0;
      if(peekFolder<.10)sleeve=false;
    }
    const onBinder=['binder','binder-arm--1','binder-arm-1'].includes(activePart);
    const clipGoal=unclipped?1:onBinder&&peek('file')>0?.46:0;
    const prevClip=clipCompression;
    if(!clipHeld){
      if(!animate){clipCompression=clipGoal;clipVel=0;}
      else if(clipCompression!==clipGoal||clipVel!==0){
        const [k,c]=clipGoal>0?[210,25]:[340,15.5];
        [clipCompression,clipVel]=stepSpring(clipCompression,clipVel,clipGoal,k,c,dt);
        if(Math.abs(clipCompression-clipGoal)<.002&&Math.abs(clipVel)<.01){
          clipCompression=clipGoal;clipVel=0;
        }
      }
    }
    for(const side of [-1,1]){
      const arm=part('binder-arm-'+side);
      arm.rotation.x=side*lerp(.28,.06,clipCompression);
    }
    part('binder').rotation.x=-.28*Math.max(-.08,clipCompression);
    const clipMoving=!clipHeld&&(clipCompression!==clipGoal||clipVel!==0);
    const clipSettled=prevClip!==clipGoal&&clipCompression===clipGoal&&clipVel===0;
    let sheetsMoving=false,sheetsMoved=false;
    for(let i=0;i<4;i++){
      const prev=sheetLag[i];
      if(!animate||i===0){sheetLag[i]=flap;}
      else{
        const rate=flap>=prev?3.4+i*2.0:11.2-i*2.0;
        const next=lerp(prev,flap,1-Math.exp(-dt*rate));
        const bounded=flap<prev?Math.min(next,flap+.15):next;
        sheetLag[i]=Math.abs(bounded-flap)<.002?flap:bounded;
      }
      if(sheetLag[i]!==flap)sheetsMoving=true;
      else if(i>0&&prev!==flap)sheetsMoved=true;
      const s=sheetLag[i];
      const stack=part('folder-page-'+i);
      stack.position.z=(s*.019+(unclipped||sleeve?.057:0))*i;
      stack.position.y=Math.sin(s*2)*.013*i;
      stack.rotation.x=Math.sin(s*1.6)*-.046*i;
    }
    const sheetsSettled=!sheetsMoving&&sheetsMoved;
    for(const [id,t] of pulledSlips){
      const slip=part(id);
      if(!slipHome.has(slip))slipHome.set(slip,{position:slip.position.clone(),rotation:slip.rotation.z});
      const base=slipHome.get(slip);
      slip.position.set(base.position.x+t*.083,base.position.y+t*.112,base.position.z+t*.062);
      slip.rotation.y=id==='proof-card'?t*Math.PI:0;
      slip.rotation.z=base.rotation-t*.23;
      if(!t)pulledSlips.delete(id);
    }
    for(const id of ['proof','archive'])part(id+'-volume').rotation.y=(id==='proof'?.14:-.12)+(reversedBooks.has(id)?Math.PI:0);
    const tapeRoot=object('tape');
    const cassetteTilt=tapeUp+tapePreview*.17;
    tapeRoot.rotation.x=-cassetteTilt;
    move('tape',0,Math.sin(cassetteTilt)*.32*tapeRoot.scale.y,0);
    part('tape-back').visible=tapeUp>.02||inHand==='tape';
    const stageLit=lampOn&&tapeUp>1.02&&lampAngle<-.22;
    part('stage-lights').visible=stageLit;
    part('tape-light-edge').visible=stageLit;
    const spinTape=motion&&!tapeRoot.userData.quiet;
    if(spinTape)reelPreviewAngle+=dt*10*tapePreview;
    const reelTurn=tape+reelPreviewAngle+(spinTape?0:tapePreview*.63);
    part('reel-0').rotation.y=reelTurn*1.2;part('reel-1').rotation.y=reelTurn*.82;
    const chewedTape=part('eaten-tape');
    const slack=clamp((-tape-3)/4,0,1);
    chewedTape.visible=slack>0;
    chewedTape.scale.set(1,1,.25+slack*.75);
    const handle=part('tape-pencil');
    handle.visible=inHand==='tape'&&borrowedIndex>=0;
    if(handle.visible){
      const intro=tapePencilSeated?1:tapePencilPull;
      handle.position.set(lerp(.43,.215,intro),lerp(.14,.135,intro),lerp(.08,-.018,intro));
      handle.rotation.set(0,tapePencilSeated?tape*.82:0,lerp(-.64,-.04,intro));
    }else if(borrowedIndex<0){tapePencilSeated=false;tapePencilPull=0;}
    for(const [id,on] of paperclips)part('pin-clip-'+id).visible=on;
    const printQuiet=!motion||simple;
    if(drawerAmount>.12)drawerWasOpen=true;
    if(drawerAmount<=.03){
      if(pendingShiver>0&&(prevDrawerAmount>.03||drawerWasOpen)){
        prints.shiver(pendingShiver,printQuiet);pendingShiver=0;drawerWasOpen=false;
      }else if(prevDrawerAmount>.03&&drawerWasOpen&&lastDrawerImpulse<-.75){
        prints.shiver(clamp(-lastDrawerImpulse/2.2,.5,1.1),printQuiet);drawerWasOpen=false;
      }
    }
    const catTail=part('desk-cat-tail');
    let catMoving=false;
    if(catTail){
      const noticed=!simple&&peek('prop-clay-cat')>0;
      if(noticed&&!catNoticed&&motion&&time>=catCooldown){
        catFlickAt=time;catCooldown=time+12000;
      }
      catNoticed=noticed;
      const flick=(time-catFlickAt)/720;
      if(simple){
        catFlickAt=-Infinity;catTail.rotation.set(0,0,0);
      }else if(!motion){
        catFlickAt=-Infinity;
        catTail.rotation.set(0,noticed?-.26:0,noticed?-.08:0);
      }else if(flick>=0&&flick<1){
        // Sweep out clear of the paw, linger a beat, then curl slowly back.
        const u=Math.pow(flick,.7);
        const arc=Math.sin(Math.PI*u)+.08*Math.sin(Math.PI*2*u)*(1-flick);
        catTail.rotation.set(0,-.48*arc,-.14*arc);
        catMoving=true;
      }else catTail.rotation.set(0,0,0);
    }
    prevDrawerAmount=drawerAmount;
    const printMotion=prints.update(dt,printQuiet,model,previews);
    const warm=warmAt ? clamp((time-warmAt)/750,0,1):1;
    const mothWake=!perf && lampOn && !moth.visible ? mothIdle+mothDelay : 0;
    const sproutWake=leaning ? time+250 : 0;
    const wakeAt=mothWake&&sproutWake ? Math.min(mothWake,sproutWake) : mothWake||sproutWake;
    return { drift, warm, tilt:deskTilt, settled: Boolean(letterSettled||coverSettled||ribbonSettled||clipSettled||sheetsSettled||printMotion.settled||gliderSettled||planeSettled), active: Boolean(
      (motion&&planePreview)||(spinTape&&tapePreview)||scanning||hunting||knobMoving||probeHoverMoving||touchFlash>0||Math.abs(planeSpeed)>.025||propTravel>0||planeMoving||(!planeGrab&&lift>.005)||(!planeGrab&&Math.abs(aimOffset)>.01)||marbleMoving||gliderMoving||(motion&&swing<1)||linerLift!==linerGoal||
      shimPending||shimSlide!==shimGoal||deskTilt!==tiltGoal||deskTiltVel!==0||lampNod!==0||lampNodVel!==0||
      afterglow>0||pencilMoving||cupClinking||bookMoving||letterMoving||clipMoving||sheetsMoving||printMotion.active||guideLift!==foldGoal||(!folderHeld&&peekFolder>0)||(inHand==='plant'&&time-plantOpen<15600)||(inHand==='plant'&&dewTilt>0&&dew<1)||freeDrop.visible||ripple.visible||hop>0||leafBends.size||dewQuiver>.005||sproutMoving||vineMoving||falling<1||cableMoving||resolution<1||stickerLift!==sticker||flying||catMoving||(lampOn&&warm<1)), wakeAt};
  }
  return {tap,gestures,movePrint,stow,drawerChange,drawerMomentum,pullComplaint,lampChange,brushLeaf,hoverBrush,brushVine,focusPlant,calm,cupAction,shimAction,aimPart,aimPrint,swingPrint,slipPrint,touchPart,touchScope,pointerMoved,startleMoth,summonMoth,inspect,folderPose,pullSlip,windTape,tapeStanding,releaseProps,updateInspection,update};
}
