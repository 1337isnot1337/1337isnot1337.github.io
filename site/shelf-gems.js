import * as T from './vendor/three/three.module.min.js';
import { applyStrike, clockHands, HAMMER_REST, hourStrikes, setClock, STRIKE_STEP, strikePose } from './shelf-clock.js?v=2';

// Untouched visits keep shelf instruments audible on their own lazy context; once the corner
// switch has been used, 'on' routes notes through the shared limited bus and 'off' mutes all sound.
let audio;
function soundMode(stage){
  const mode=stage?.dataset?.soundMode;
  if(mode==='on'||mode==='off')return mode;
  try{
    const saved=localStorage.getItem('desk-sound-mode');
    if(saved==='on'||saved==='off')return saved;
  }catch{}
  return 'unset';
}
function tone(frequency,options={}){
  const stage=document.querySelector('.desktop-picture');
  const mode=soundMode(stage);
  if(mode==='off'){
    if(audio?.state==='running')audio.suspend().catch(()=>{});
    return;
  }
  // Until the shared engine has loaded (or if it never does), an instrument still sounds on its own.
  if(mode==='on'&&typeof stage?._sound==='function'){
    if(audio?.state==='running')audio.suspend().catch(()=>{});
    stage._sound('tone',frequency,options);
    return;
  }
  const {duration=.28,volume=.085,pan=0,shape='sine',at=0}=options;
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)return;
  audio??=new Audio();
  if(audio.state==='suspended')audio.resume().catch(()=>{});
  const note=audio.createOscillator(), gain=audio.createGain();
  const start=audio.currentTime+at;
  note.type=shape;
  note.frequency.value=frequency;
  gain.gain.setValueAtTime(.0001,start);
  gain.gain.exponentialRampToValueAtTime(volume,start+.017);
  gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
  note.connect(gain);
  if(pan && audio.createStereoPanner){
    const balance=audio.createStereoPanner();
    balance.pan.value=pan;gain.connect(balance).connect(audio.destination);
  }else gain.connect(audio.destination);
  note.start(start);note.stop(start+duration+.02);
}

function piano(parts) {
  const playing=new Map();
  const keyboard={a:60,w:61,s:62,e:63,d:64,f:65,t:66,g:67,y:68,h:69,u:70,j:71,k:72,o:73,l:74};
  function activate(id){
    if(!parts.has(id)||!id.startsWith('piano-'))return false;
    const frequency=440*2**((Number(id.slice(6))-69)/12);
    tone(frequency,{duration:.55,volume:.11,shape:'triangle'});
    tone(frequency*2,{duration:.12,volume:.025});
    playing.set(id,performance.now());
    return true;
  }
  return {primary:'piano-60',label:'play a note. The A through L keys play the white keys',
    activate,drag:()=>false,key(name){return keyboard[name]&&activate('piano-'+keyboard[name]);},
    paint(time,dt,pose,quiet){
      if(quiet){
        for(const id of playing.keys())parts.get(id).rotation.x=0;
        playing.clear();
        return false;
      }
      for(const [id,start] of playing){
        const release=Math.max(0,1-(time-start)/175);
        parts.get(id).rotation.x=release*.21;
        if(!release)playing.delete(id);
      }
      return playing.size>0;
    },
  };
}

function clockBell(isHall){
  const root=isHall?493.88:523.25;
  tone(root,{duration:.64,volume:.064});
  tone(root*2,{duration:.24,volume:.022});
  tone(root*2.76,{duration:.13,volume:.010});
}

function clock(copy,hands) {
  const isHall=copy?.userData?.dialLabel==='Hall clock';
  let striking=false,started=0,count=0,lastHit=-1,quietTimer=0,quietLeft=0;
  function clearQuiet(){clearTimeout(quietTimer);quietTimer=0;quietLeft=0;}
  function stop(){
    striking=false;clearQuiet();
    if(hands.hammer)hands.hammer.rotation.z=HAMMER_REST;
  }
  function scheduleQuiet(){
    clearTimeout(quietTimer);quietTimer=0;
    if(quietLeft<=0)return;
    quietTimer=setTimeout(()=>{
      quietTimer=0;
      if(quietLeft<=0)return;
      clockBell(isHall);quietLeft--;
      if(quietLeft>0)scheduleQuiet();
    },STRIKE_STEP);
  }
  return {primary:'dial-face',label:'strike the hour',drag:()=>false,stop,
    activate(part,quiet){
      if(part!=='dial-face'&&part!=='clock-hammer')return false;
      if(striking||quietLeft>0){stop();return true;}
      count=hourStrikes(new Date());
      if(quiet){
        clockBell(isHall);
        quietLeft=count-1;
        if(quietLeft>0)scheduleQuiet();
        return true;
      }
      striking=true;started=performance.now();lastHit=-1;
      return true;
    },
    paint(time,dt,pose,quiet){
      setClock(hands,new Date());
      if(!striking){
        if(hands.hammer)hands.hammer.rotation.z=HAMMER_REST;
        return false;
      }
      if(quiet){stop();return false;}
      const next=strikePose(Math.max(0,time-started),count);
      if(next.hitIndex>lastHit){
        lastHit=next.hitIndex;
        clockBell(isHall);
      }
      applyStrike(hands,next);
      if(next.done){striking=false;return false;}
      return true;
    },
  };
}

function movingControl(parts, primary, label, options) {
  const control=parts.get(primary);
  const {axis='z',property='rotation',distance=1,onToggle,pulse=false,drag=false}=options;
  const home=control[property][axis];
  let target=0,amount=0,tapped=-Infinity;
  return {primary,label,
    activate(part,quiet){
      if(part!==primary)return false;
      target=pulse?(quiet&&target?0:1):1-target;
      tapped=performance.now();
      onToggle?.(target);
      return true;
    },
    drag(part,x,y){
      if(!drag||part!==primary)return false;
      target=Math.min(1,Math.max(pulse?-1:0,target+(x-y)*1.6));
      if(pulse)tapped=performance.now();
      return true;
    },
    paint(time,dt,pose,quiet){
      const decay=pulse&&!quiet?Math.max(0,1-(time-tapped)/380):1;
      const goal=target*decay;
      if(pulse&&!quiet&&!decay)target=0;
      amount=quiet||Math.abs(amount-goal)<.005?goal:amount+(goal-amount)*(1-Math.exp(-dt*18));
      control[property][axis]=home+amount*distance;
      return !quiet&&(amount!==goal||(pulse&&goal!==0));
    },
  };
}

function rotation(parts, primary, label, axes, tune) {
  let turning=false;
  return {primary,label,drag:()=>false,
    activate(part,quiet){
      if(!axes.some(([id])=>id===part))return false;
      turning=!turning;
      if(turning){
        tune?.();
        if(quiet)for(const [id,axis,speed] of axes)parts.get(id).rotation[axis]+=.18*speed;
      }
      return true;
    },
    paint(time,dt,pose,quiet){
      if(!turning||quiet)return false;
      for(const [id,axis,speed] of axes)parts.get(id).rotation[axis]+=dt*speed;
      return true;
    },
  };
}

// Hinges and sliders each drive a part of the model around its own pivot.
const mechanisms={
  book:['book-cover','open the cover',{axis:'y',distance:-1.92,drag:true}],
  frame:['frame-print','slide the print out',{axis:'y',property:'position',distance:.22,drag:true}],
  chart:['chart-cursor','slide the reading cursor',{axis:'x',property:'position',distance:.35,drag:true}],
  botanical:['plant-glass','lift the glass',{axis:'y',distance:-1.72,drag:true}],
  swatch:['swatch-card','fan the samples',{distance:-.68,drag:true}],
  ticket:['ticket-stub','pull the ticket stub',{axis:'x',property:'position',distance:.17,drag:true}],
  packet:['packet-fold','open the folded flap',{axis:'x',distance:-2.26,drag:true}],
  envelope:['envelope-slip','pull the letter out',{axis:'y',property:'position',distance:.25,drag:true}],
  sprig:['sprig-stems','brush the stems',{distance:.16,pulse:true}],
  flask:['flask-cork','lift the cork',{axis:'y',property:'position',distance:.092,drag:true}],
  crystal:['crystal-sample','tilt the crystal faces',{axis:'y',distance:.81,drag:true}],
  key:['key-shaft','turn the key',{axis:'x',distance:Math.PI*.62,drag:true}],
  fabric:['fabric-fold','unfold the top layer',{axis:'x',distance:-2.76,drag:true}],
  tote:['tote-pocket','open the front pocket',{axis:'x',distance:.80,drag:true}],
  crate:['crate-lid','open the lid',{axis:'x',distance:-1.78,drag:true}],
  tube:['tube-cap','draw out the rolled print',{axis:'x',property:'position',distance:-.18,drag:true}],
  brush:['brush-bristles','flex the bristles',{axis:'x',distance:.55,pulse:true,drag:true}],
  cat:['cat-tail','pet the tiny cat',{axis:'y',distance:.44,pulse:true,
    onToggle:()=>{tone(466,{duration:.13,volume:.032,shape:'triangle'});tone(370,{at:.09,duration:.23,volume:.03});}}],
  bird:['bird-beak','hear a chirp',{distance:-.36,pulse:true,
    onToggle:()=>{tone(1450,{duration:.10,volume:.032});tone(1760,{at:.09,duration:.16,volume:.025});}}],
};

function toggle(parts, id, label, view) {
  let enabled=false;
  return {primary:id,label,drag:()=>false,paint:()=>false,
    activate(part){
      if(part!==id)return false;
      enabled=!enabled;
      parts.get(view).visible=enabled;
      return true;
    }};
}

function waveform(parts) {
  let selected=0;
  return {primary:'radio-knob',label:'change the test waveform',drag:()=>false,paint:()=>false,
    activate(part){
      if(part!=='radio-knob')return false;
      parts.get('radio-trace-'+selected).visible=false;
      selected=(selected+1)%3;
      parts.get('radio-trace-'+selected).visible=true;
      parts.get(part).rotation.z=-.74*selected;
      return true;
    }};
}

function meter(parts) {
  let measuring=false,started=0;
  return {primary:'meter-switch',label:'measure the test signal',drag:()=>false,
    activate(part){
      if(part!=='meter-switch')return false;
      measuring=!measuring;started=performance.now();
      parts.get(part).rotation.z=measuring?-Math.PI/2:0;
      return true;
    },
    paint(time,dt,pose,quiet){
      const seconds=Math.max(0,(time-started)/1000);
      const level=measuring?(quiet?.63:.54+.29*Math.sin(seconds*3.2)):0;
      parts.get('meter-needle').rotation.z=.76-level*1.55;
      return measuring&&!quiet;
    }};
}

function sampleRack(parts) {
  const tubes=[0,1,2,3].map(i=>parts.get('sample-tube-'+i));
  const layer=tubes.map(tube=>tube.position.y);
  let selected=null;
  function lift(id){
    if(!id?.startsWith('sample-tube-'))return false;
    const tube=parts.get(id);
    selected=selected===tube?null:tube;
    return true;
  }
  return {primary:'sample-tube-0',label:'lift a sample tube',activate:lift,drag:()=>false,
    paint(time,dt,pose,quiet){
      let moving=false;
      for(const [i,tube] of tubes.entries()){
        const target=layer[i]+(tube===selected?.20:0);
        const distance=target-tube.position.y;
        tube.position.y=quiet||Math.abs(distance)<.003?target:tube.position.y+distance*(1-Math.exp(-dt*17));
        moving ||= tube.position.y!==target;
      }
      return moving;
    }};
}

function water(parts) {
  let started=-Infinity;
  const drops=parts.get('water-drops'),spout=parts.get('can-spout');
  const home=drops.position.y;
  return {primary:'can-spout',label:'pour a little water',drag:()=>false,
    activate(part){
      if(part!=='can-spout')return false;
      started=performance.now();
      return true;
    },
    paint(time,dt,pose,quiet){
      const seconds=Math.max(0,(time-started)/1000);
      const pouring=seconds<.72;
      spout.rotation.z=pouring?.29:0;
      drops.visible=pouring;
      drops.position.y=home-(quiet?0:seconds%.18)*.35;
      return pouring;
    }};
}

function meterDial(copy,parts) {
  const needle=parts.get('dial-needle');
  if(copy.userData.dialLabel==='Cardinal dial'){
    const north=new T.Vector3(),inverse=new T.Quaternion();
    let offset=0;
    return {primary:'dial-needle',label:'check the compass bearing',drag:()=>false,
      activate(part){if(part!=='dial-needle'&&part!=='dial-face')return false;offset=.48;return true;},
      paint(time,dt,pose,quiet){
        north.set(0,0,-1).applyQuaternion(inverse.copy(pose).invert());
        if(Math.hypot(north.x,north.y)>.07)needle.rotation.z=Math.atan2(-north.x,north.y)+offset;
        if(quiet||offset<.006)offset=0;
        else offset*=Math.exp(-dt*9);
        return offset>0;
      }};
  }
  let counting=false,beatAt=0,beat=0,tickTimer=0;
  function stopTick(){clearTimeout(tickTimer);tickTimer=0;}
  function scheduleTick(){
    stopTick();
    if(!counting)return;
    const next=beatAt+(beat+1)*625-performance.now();
    tickTimer=setTimeout(()=>{
      tickTimer=0;
      if(!counting)return;
      beat++;
      tone(beat%4===0?880:549,{volume:.040,duration:.055});
      scheduleTick();
    },Math.max(16,next));
  }
  return {primary:'dial-needle',label:'start or stop the metronome',drag:()=>false,
    stop(){counting=false;stopTick();},
    activate(part,quiet){
      if(part!=='dial-needle'&&part!=='dial-face')return false;
      counting=!counting;beatAt=performance.now();beat=0;stopTick();
      if(counting){
        tone(880,{volume:.044,duration:.055});
        if(quiet)scheduleTick();
      }
      return true;
    },
    paint(time,dt,pose,quiet){
      if(!counting){stopTick();needle.rotation.z=0;return false;}
      if(quiet){
        needle.rotation.z=0;
        if(!tickTimer)scheduleTick();
        return false;
      }
      stopTick();
      const phase=Math.max(0,time-beatAt)/625;
      if(Math.floor(phase)!==beat){
        beat=Math.floor(phase);
        tone(beat%4===0?880:549,{volume:.040,duration:.055});
      }
      needle.rotation.z=Math.sin(phase*Math.PI)*.59;
      return true;
    }};
}

function starship(copy,parts) {
  const ship=parts.get('starship-upper'), headroom=copy.userData.inspectionHeadroom||.16;
  const home=ship.position.y;
  const ringGlow=parts.get('starship-ring-glow'), [ringFire,ringDome]=ringGlow.children;
  const plume=parts.get('starship-plume'), [sheath,core,throat]=plume.children;
  const aftL=parts.get('starship-aft-l'), aftR=parts.get('starship-aft-r');
  const fwdL=parts.get('starship-fwd-l'), fwdR=parts.get('starship-fwd-r');
  const fins=[0,1,2,3].map(i=>parts.get('starship-fin-'+i));
  const finSigns=[1,1,-1,-1];
  const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
  const smooth=(a,b,x)=>{const u=clamp((x-a)/(b-a),0,1);return u*u*(3-2*u);};
  const outBack=u=>{const t=u-1;return 1+2.2*t*t*t+1.2*t*t;};
  let mode='idle', started=0, lift=0, manual=0, quietOpen=false;
  ringGlow.visible=false;plume.visible=false;
  return {primary:'starship-upper',label:'hot-stage Starship from Super Heavy',
    activate(part,quiet){
      if(part!=='starship-upper'&&part!=='starship-ring')return false;
      if(quiet){
        quietOpen=mode==='manual'?manual<.5:!quietOpen;
        mode='quiet';manual=quietOpen?1:0;
        return true;
      }
      if(mode==='manual'&&manual>.08){manual=0;return true;}
      mode='stage';started=performance.now();manual=0;
      return true;
    },
    drag(part,x,y){
      if(part!=='starship-upper')return false;
      if(mode!=='manual')manual=lift;
      mode='manual';
      manual=clamp(manual+(x-y)*1.6,0,1);
      return true;
    },
    paint(time,dt,pose,quiet){
      let curLift=0, flap=0, fin=0, ringI=0, plumeI=0, shimmer=1, active=false;
      if(quiet){
        if(mode==='manual'){
          lift=manual;curLift=lift;
          flap=smooth(.45,.95,curLift);
          fin=smooth(.20,.85,curLift);
          ringI=smooth(.04,.18,curLift)*(1-smooth(.42,.68,curLift))*.82;
        }else{
          curLift=flap=fin=quietOpen?1:0;lift=curLift;
          ringI=quietOpen?.78:0;
        }
      }else if(mode==='stage'){
        const t=Math.max(0,(time-started)/1000);
        if(t>=4.0){mode='idle';lift=0;}
        else{
          curLift=t<2.95?smooth(.12,1.35,t):1-smooth(2.95,3.96,t);
          lift=curLift;
          const foldIn=clamp((t-1.12)/.66,0,1);
          flap=t<2.82?(foldIn>0?outBack(foldIn):0):1-smooth(2.82,3.44,t);
          fin=t<2.85?smooth(.55,1.35,t):1-smooth(2.85,3.50,t);
          ringI=smooth(0,.20,t)*(1-smooth(.78,1.50,t));
          plumeI=smooth(.14,.30,t)*(1-smooth(.92,1.32,t));
          shimmer=.94+.06*Math.sin(t*58);
          active=true;
        }
      }else if(mode==='manual'){
        const diff=manual-lift;
        lift=Math.abs(diff)<.004?manual:lift+diff*(1-Math.exp(-dt*15));
        curLift=lift;
        flap=smooth(.45,.95,curLift);
        fin=smooth(.20,.85,curLift);
        const band=smooth(.04,.18,curLift)*(1-smooth(.42,.68,curLift));
        ringI=band*.88;plumeI=band*.82;
        active=lift!==manual;
      }
      ship.position.y=home+curLift*headroom;
      ship.rotation.x=-.17*clamp(flap,0,1.1);
      const fold=flap*1.04;
      aftL.rotation.y=-fold;aftR.rotation.y=fold;
      fwdL.rotation.y=-fold;fwdR.rotation.y=fold;
      for(let i=0;i<4;i++)fins[i].rotation.z=finSigns[i]*fin*.44;
      ringGlow.visible=ringI>.01;
      if(ringGlow.visible){
        ringFire.material.opacity=ringI*.95*shimmer;
        ringDome.material.opacity=ringI*ringI*.90;
      }
      const gap=curLift*headroom;
      plume.visible=plumeI>.01&&gap>.006;
      if(plume.visible){
        plume.scale.set(.90+.10*shimmer,clamp(gap/.060,.16,1.10)*shimmer,.90+.10*shimmer);
        sheath.material.opacity=plumeI*.76;
        core.material.opacity=plumeI*.96;
        throat.material.opacity=plumeI*.92;
      }
      return active;
    }};
}

export function shelfGems(copy,parts) {
  const hands=clockHands(copy);
  if(hands)return clock(copy,hands);
  const kind=copy.userData.shelfKind;
  if(kind==='starship')return starship(copy,parts);
  if(kind==='keys')return piano(parts);
  if(kind==='record')return rotation(parts,'record-disc','spin the record',[['record-disc','z',-3.49]],()=>{
    for(const [i,note] of [392,440,523.25,493.88,392].entries())tone(note,{at:i*.22,duration:.32,volume:.058});
  });
  if(kind==='reel')return rotation(parts,'reel-core','start or stop the reel',[['reel-core','z',-6]]);
  if(kind==='cassette')return rotation(parts,'cassette-0','wind the cassette',[['cassette-0','z',5],['cassette-1','z',3.8]]);
  if(kind==='gramophone')return rotation(parts,'gramophone-disc','spin the turntable',[['gramophone-disc','y',-8.17]],()=>{
    for(const [i,note] of [293.66,349.23,392,523.25,440,392].entries())tone(note,{at:i*.22,shape:'triangle',volume:.058});
  });
  if(kind==='headphones')return movingControl(parts,'headphone-cup','test the left and right headphones',
    {axis:'y',distance:.24,pulse:true,onToggle:()=>{tone(349.23,{pan:-1});tone(440,{pan:1,at:.34});}});
  if(kind==='dial')return meterDial(copy,parts);
  if(kind==='spool')return rotation(parts,'spool-core','wind the spool',[['spool-core','z',-5]]);
  if(kind==='bowl')return movingControl(parts,'bowl-coins','rattle the loose pieces',
    {axis:'y',distance:2.55,pulse:true,onToggle:()=>tone(980,{duration:.11,volume:.025})});
  if(kind==='can')return parts.has('can-spout')?water(parts):
    movingControl(parts,'can-tool','lift what is inside',{axis:'y',property:'position',distance:.17,drag:true});
  if(kind==='radio')return waveform(parts);
  if(kind==='meter')return meter(parts);
  if(kind==='loupe')return toggle(parts,'loupe-lens','check the engraving under magnification','loupe-magnification');
  if(kind==='chip')return toggle(parts,'chip-power','power the chip carrier','chip-diode');
  if(kind==='rack')return sampleRack(parts);
  if(kind==='prism')return toggle(parts,'prism-optic','split a light beam','prism-spectrum');
  if(kind==='lantern')return toggle(parts,'lantern-glow','switch the lantern on or off','lantern-lit');
  if(kind==='star')return rotation(parts,'star-rotor','spin the ornament',[['star-rotor','z',4.9]]);
  if(mechanisms[kind])return movingControl(parts,...mechanisms[kind]);
  return null;
}
