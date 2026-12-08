// Synthesised desk foley and propeller acoustics. Loaded lazily only after the visitor turns sound on.
const clamp=(v,low,high)=>Math.min(high,Math.max(low,v));
const noiseCache=new WeakMap();

// Deterministic pink-tinted noise shared across sounds on one context so nothing allocates per hit.
function noiseBuffer(ctx){
  let buffer=noiseCache.get(ctx);
  if(buffer)return buffer;
  const length=Math.round(ctx.sampleRate*2);
  buffer=ctx.createBuffer(1,length,ctx.sampleRate);
  const data=buffer.getChannelData(0);
  let seed=0x5f3759df,b0=0,b1=0,b2=0,peak=0;
  for(let i=0;i<length;i++){
    seed=(seed+0x6d2b79f5)|0;
    let t=Math.imul(seed^(seed>>>15),1|seed);
    t=(t+Math.imul(t^(t>>>7),61|t))^t;
    const white=(((t^(t>>>14))>>>0)/4294967296)*2-1;
    b0=0.99765*b0+white*0.099046;
    b1=0.96300*b1+white*0.2965164;
    b2=0.57000*b2+white*1.0526913;
    const sample=b0+b1+b2+white*0.1848;
    data[i]=sample;
    if(Math.abs(sample)>peak)peak=Math.abs(sample);
  }
  const scale=peak?0.85/peak:1;
  for(let i=0;i<length;i++)data[i]*=scale;
  noiseCache.set(ctx,buffer);
  return buffer;
}

const MASTER_GAIN=0.22;

// Soft-limit internal peaks first, then apply final output attenuation so nothing exceeds -18 dBFS.
function createBus(ctx){
  const input=ctx.createGain();
  const limiter=ctx.createDynamicsCompressor();
  limiter.threshold.value=-10;
  limiter.knee.value=8;
  limiter.ratio.value=12;
  limiter.attack.value=0.002;
  limiter.release.value=0.1;
  const master=ctx.createGain();
  master.gain.value=MASTER_GAIN;
  input.connect(limiter).connect(master).connect(ctx.destination);
  return {input,master};
}

function noiseBurst(ctx,dest,noise,{at=0,duration=0.02,gain=0.2,filter='bandpass',freq=1600,q=2,offset=0}){
  const src=ctx.createBufferSource();
  src.buffer=noise;
  const filt=ctx.createBiquadFilter();
  filt.type=filter;filt.frequency.setValueAtTime(freq,at);filt.Q.setValueAtTime(q,at);
  const env=ctx.createGain();
  env.gain.setValueAtTime(0.0001,at);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0002,gain),at+Math.min(0.002,duration*0.25));
  env.gain.exponentialRampToValueAtTime(0.0001,at+duration);
  src.connect(filt).connect(env).connect(dest);
  src.start(at,offset%(Math.max(0.1,noise.duration-duration-0.02)),duration+0.01);
  src.stop(at+duration+0.015);
}

function ping(ctx,dest,{at=0,duration=0.03,gain=0.2,freq=1000,endFreq=0,type='sine',pan=0}){
  const osc=ctx.createOscillator();
  osc.type=type;
  osc.frequency.setValueAtTime(freq,at);
  if(endFreq)osc.frequency.exponentialRampToValueAtTime(endFreq,at+duration);
  const env=ctx.createGain();
  env.gain.setValueAtTime(0.0001,at);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0002,gain),at+Math.min(0.003,duration*0.2));
  env.gain.exponentialRampToValueAtTime(0.0001,at+duration);
  osc.connect(env);
  if(pan && ctx.createStereoPanner){
    const panner=ctx.createStereoPanner();
    panner.pan.setValueAtTime(clamp(pan,-1,1),at);
    env.connect(panner).connect(dest);
  }else env.connect(dest);
  osc.start(at);osc.stop(at+duration+0.015);
}

const recipes={
  lamp(ctx,dest,noise,t,{on=true,warmHum=false}={}){
    noiseBurst(ctx,dest,noise,{at:t,duration:0.007,gain:0.20,filter:'highpass',freq:3200,q:0.7,offset:0.1});
    noiseBurst(ctx,dest,noise,{at:t+0.015,duration:0.024,gain:0.36,filter:'bandpass',freq:on?1950:1680,q:10,offset:0.4});
    ping(ctx,dest,{at:t+0.015,duration:0.018,gain:0.15,freq:on?2450:2100});
    ping(ctx,dest,{at:t+0.015,duration:0.015,gain:0.13,freq:on?440:370,type:'triangle'});
    if(on && warmHum){
      const start=t+0.25,dur=0.65;
      const lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.setValueAtTime(320,start);
      const env=ctx.createGain();
      env.gain.setValueAtTime(0.0001,start);
      env.gain.linearRampToValueAtTime(0.09,start+0.09);
      env.gain.exponentialRampToValueAtTime(0.0001,start+dur);
      lp.connect(env).connect(dest);
      for(const [freq,type,level] of [[120,'sine',1],[240,'triangle',0.3]]){
        const osc=ctx.createOscillator(),g=ctx.createGain();
        osc.type=type;osc.frequency.setValueAtTime(freq,start);g.gain.value=level;
        osc.connect(g).connect(lp);osc.start(start);osc.stop(start+dur+0.02);
      }
    }
  },
  'poster-switch'(ctx,dest,noise,t,{frivolous=true}={}){
    const pitch=frivolous?1.08:1;
    noiseBurst(ctx,dest,noise,{at:t,duration:0.006,gain:0.28,filter:'highpass',freq:2900,q:0.8,offset:0.2});
    ping(ctx,dest,{at:t+0.003,duration:0.016,gain:0.32,freq:1350*pitch});
    ping(ctx,dest,{at:t+0.010,duration:0.022,gain:0.24,freq:230*pitch,type:'triangle'});
  },
  'drawer-open'(ctx,dest,noise,t){
    ping(ctx,dest,{at:t,duration:0.052,gain:0.52,freq:148,endFreq:112});
    noiseBurst(ctx,dest,noise,{at:t,duration:0.034,gain:0.34,filter:'lowpass',freq:280,q:0.8,offset:0.5});
  },
  'drawer-close'(ctx,dest,noise,t,{speed=1.2}={}){
    const s=clamp(0.45+Math.abs(speed)*0.18,0.45,1);
    ping(ctx,dest,{at:t,duration:0.080,gain:0.78*s,freq:94,endFreq:74});
    ping(ctx,dest,{at:t,duration:0.052,gain:0.42*s,freq:192,endFreq:152,type:'triangle'});
    noiseBurst(ctx,dest,noise,{at:t,duration:0.024,gain:0.48*s,filter:'lowpass',freq:420,q:0.9,offset:0.7});
    if(s>0.52){
      ping(ctx,dest,{at:t+0.022,duration:0.048,gain:0.22*s,freq:3120});
      ping(ctx,dest,{at:t+0.022,duration:0.028,gain:0.10*s,freq:4680});
    }
  },
  marble(ctx,dest,noise,t,{speed=0.8}={}){
    const s=clamp((Math.abs(speed)-0.12)*0.55,0.22,1);
    ping(ctx,dest,{at:t,duration:0.018,gain:0.56*s,freq:2680});
    ping(ctx,dest,{at:t,duration:0.012,gain:0.28*s,freq:4220});
    ping(ctx,dest,{at:t,duration:0.020,gain:0.42*s,freq:590,type:'triangle'});
    noiseBurst(ctx,dest,noise,{at:t,duration:0.010,gain:0.34*s,filter:'bandpass',freq:1450,q:3,offset:0.9});
  },
  'pencil-drop'(ctx,dest,noise,t,{speed=1}={}){
    const s=clamp(Math.abs(speed)*0.45,0.25,1);
    ping(ctx,dest,{at:t,duration:0.022,gain:0.54*s,freq:720});
    ping(ctx,dest,{at:t,duration:0.014,gain:0.28*s,freq:1480});
    noiseBurst(ctx,dest,noise,{at:t,duration:0.010,gain:0.36*s,filter:'bandpass',freq:1800,q:4,offset:1.1});
    ping(ctx,dest,{at:t+0.018,duration:0.016,gain:0.28*s,freq:780});
    ping(ctx,dest,{at:t+0.018,duration:0.011,gain:0.14*s,freq:1560});
  },
  'pencil-roll'(ctx,dest,noise,t,{speed=0.7}={}){
    const s=clamp(Math.abs(speed)*0.36,0.28,0.9);
    ping(ctx,dest,{at:t,duration:0.018,gain:0.72*s,freq:860});
    noiseBurst(ctx,dest,noise,{at:t,duration:0.011,gain:0.54*s,filter:'bandpass',freq:2100,q:5,offset:1.3});
  },
  'pencil-bump'(ctx,dest,noise,t,{speed=0.8}={}){
    const s=clamp(0.35+Math.abs(speed)*0.28,0.35,0.9);
    ping(ctx,dest,{at:t,duration:0.048,gain:0.64*s,freq:138,endFreq:104});
    noiseBurst(ctx,dest,noise,{at:t,duration:0.020,gain:0.36*s,filter:'lowpass',freq:280,q:0.8,offset:1.5});
  },
  'prop-tick'(ctx,dest,_noise,t){
    ping(ctx,dest,{at:t,duration:0.014,gain:0.30,freq:2200});
    ping(ctx,dest,{at:t,duration:0.012,gain:0.18,freq:840,type:'triangle'});
  },
  'prop-flick'(ctx,dest,noise,t){
    ping(ctx,dest,{at:t,duration:0.036,gain:0.42,freq:390,endFreq:280,type:'triangle'});
    ping(ctx,dest,{at:t,duration:0.024,gain:0.20,freq:780});
    noiseBurst(ctx,dest,noise,{at:t,duration:0.016,gain:0.26,filter:'bandpass',freq:900,q:2.5,offset:0.3});
  },
  'prop-zip'(ctx,dest,noise,t){
    const lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.setValueAtTime(950,t);
    lp.connect(dest);
    ping(ctx,lp,{at:t,duration:0.31,gain:0.20,freq:880,endFreq:390,type:'triangle'});
    noiseBurst(ctx,lp,noise,{at:t,duration:0.22,gain:0.10,filter:'bandpass',freq:640,q:3,offset:0.6});
    ping(ctx,dest,{at:t+0.31,duration:0.012,gain:0.15,freq:2250});
  },
  tone(ctx,dest,_noise,t,{frequency=440,duration=0.28,volume=0.085,pan=0,shape='sine',at=0}={}){
    ping(ctx,dest,{
      at:t+clamp(at,0,2),duration:clamp(duration,0.03,1.2),
      gain:clamp(volume*3.6,0.02,0.45),freq:clamp(frequency,40,6000),type:shape,pan
    });
  }
};

function startDrawerSlide(ctx,dest,noise,t){
  const src=ctx.createBufferSource();
  src.buffer=noise;src.loop=true;
  const lp=ctx.createBiquadFilter();
  lp.type='lowpass';lp.frequency.value=260;lp.Q.value=0.8;
  const gain=ctx.createGain();
  gain.gain.value=0.0001;gain.gain.setValueAtTime(0.0001,t);
  src.connect(lp).connect(gain).connect(dest);
  src.start(t,0.15);
  return {
    update(velocity,now){
      const at=Math.max(now,t+0.001),speed=Math.min(4,Math.abs(velocity));
      lp.frequency.setTargetAtTime(220+speed*160,at,0.025);
      gain.gain.setTargetAtTime(clamp(speed*0.11,0.0001,0.24),at,0.025);
    },
    stop(now){
      gain.gain.setTargetAtTime(0.0001,now,0.012);
      try{src.stop(now+0.085);}catch{}
      if(typeof OfflineAudioContext==='undefined'||!(ctx instanceof OfflineAudioContext))
        setTimeout(()=>{try{src.disconnect();lp.disconnect();gain.disconnect();}catch{}},120);
    }
  };
}

function startPropVoice(ctx,dest,noise,t){
  const carrier=ctx.createOscillator(),overtone=ctx.createOscillator();
  carrier.type='triangle';carrier.frequency.value=340;
  overtone.type='sine';overtone.frequency.value=680;
  const overGain=ctx.createGain();overGain.gain.value=0.3;
  const air=ctx.createBufferSource();air.buffer=noise;air.loop=true;
  const airFilt=ctx.createBiquadFilter();airFilt.type='bandpass';airFilt.frequency.value=460;airFilt.Q.value=2.5;
  const airGain=ctx.createGain();airGain.gain.value=0.14;
  const lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=820;lp.Q.value=0.7;
  const modGain=ctx.createGain();modGain.gain.value=0.55;
  const lfo=ctx.createOscillator();lfo.type='sine';lfo.frequency.value=8;
  const lfoDepth=ctx.createGain();lfoDepth.gain.value=0.42;
  const out=ctx.createGain();out.gain.value=0.0001;out.gain.setValueAtTime(0.0001,t);
  carrier.connect(lp);overtone.connect(overGain).connect(lp);
  air.connect(airFilt).connect(airGain).connect(lp);
  lp.connect(modGain).connect(out).connect(dest);
  lfo.connect(lfoDepth).connect(modGain.gain);
  carrier.start(t);overtone.start(t);air.start(t,0.25);lfo.start(t);
  return {
    update(speed,now){
      const at=Math.max(now,t+0.001),mag=Math.abs(speed);
      const bpf=clamp(2*mag/(2*Math.PI),3.5,24);
      const base=305+bpf*3.5;
      carrier.frequency.setTargetAtTime(base,at,0.02);
      overtone.frequency.setTargetAtTime(base*2,at,0.02);
      lfo.frequency.setTargetAtTime(bpf,at,0.02);
      out.gain.setTargetAtTime(clamp(mag/22,0,1)*0.24,at,0.025);
    },
    stop(now){
      out.gain.setTargetAtTime(0.0001,now,0.012);
      for(const node of [carrier,overtone,air,lfo])try{node.stop(now+0.085);}catch{}
      if(typeof OfflineAudioContext==='undefined'||!(ctx instanceof OfflineAudioContext))
        setTimeout(()=>{for(const node of [carrier,overtone,overGain,air,airFilt,airGain,lp,modGain,lfo,lfoDepth,out])try{node.disconnect();}catch{}},120);
    }
  };
}

function startAirVoice(ctx,dest,noise,t){
  const src=ctx.createBufferSource();src.buffer=noise;src.loop=true;
  const bp=ctx.createBiquadFilter();bp.type='bandpass';bp.frequency.value=520;bp.Q.value=3.2;
  const gain=ctx.createGain();gain.gain.value=0.0001;gain.gain.setValueAtTime(0.0001,t);
  const panner=ctx.createStereoPanner?ctx.createStereoPanner():null;
  src.connect(bp).connect(gain);
  if(panner)gain.connect(panner).connect(dest);else gain.connect(dest);
  src.start(t,0.6);
  return {
    update(velocity,offset,now){
      const at=Math.max(now,t+0.001);
      const doppler=1/(1-clamp(velocity*0.045,-0.18,0.18));
      bp.frequency.setTargetAtTime(520*doppler,at,0.02);
      gain.gain.setTargetAtTime(clamp(Math.abs(velocity)*0.18,0.0001,0.40),at,0.025);
      if(panner)panner.pan.setTargetAtTime(clamp(offset*0.65,-0.75,0.75),at,0.025);
    },
    stop(now){
      gain.gain.setTargetAtTime(0.0001,now,0.012);
      try{src.stop(now+0.085);}catch{}
      if(typeof OfflineAudioContext==='undefined'||!(ctx instanceof OfflineAudioContext))
        setTimeout(()=>{for(const node of [src,bp,gain,panner])try{node?.disconnect();}catch{}},120);
    }
  };
}

function startFlyoverVoice(ctx,dest,noise,t){
  const fundamental=ctx.createOscillator(),sub=ctx.createOscillator(),harm=ctx.createOscillator();
  fundamental.type='sawtooth';fundamental.frequency.value=196;
  sub.type='triangle';sub.frequency.value=98;
  harm.type='sine';harm.frequency.value=294;
  const fundGain=ctx.createGain();fundGain.gain.value=0.38;
  const subGain=ctx.createGain();subGain.gain.value=0.46;
  const harmGain=ctx.createGain();harmGain.gain.value=0.14;
  const air=ctx.createBufferSource();air.buffer=noise;air.loop=true;
  const airFilt=ctx.createBiquadFilter();airFilt.type='bandpass';airFilt.frequency.value=420;airFilt.Q.value=1.5;
  const airGain=ctx.createGain();airGain.gain.value=0.12;
  const roomLp=ctx.createBiquadFilter();roomLp.type='lowpass';roomLp.frequency.value=410;roomLp.Q.value=0.65;
  const out=ctx.createGain();out.gain.value=0.0001;out.gain.setValueAtTime(0.0001,t);
  const panner=ctx.createStereoPanner?ctx.createStereoPanner():null;
  fundamental.connect(fundGain).connect(roomLp);
  sub.connect(subGain).connect(roomLp);
  harm.connect(harmGain).connect(roomLp);
  air.connect(airFilt).connect(airGain).connect(roomLp);
  roomLp.connect(out);
  if(panner)out.connect(panner).connect(dest);else out.connect(dest);
  fundamental.start(t);sub.start(t);harm.start(t);air.start(t,0.45);
  return {
    update({freq=196,amp=0,pan=0,windowOpen=false,drapes=0},now){
      const at=Math.max(now,t+0.001),f=clamp(freq,60,800);
      const drapeDamp=1-clamp(drapes,0,1)*0.45;
      const cutoff=(windowOpen?920:410)*drapeDamp;
      const presence=windowOpen?0.24:0.15;
      fundamental.frequency.setTargetAtTime(f,at,0.04);
      sub.frequency.setTargetAtTime(f*0.5,at,0.04);
      harm.frequency.setTargetAtTime(f*1.5,at,0.04);
      airFilt.frequency.setTargetAtTime(clamp(f*2.1,160,1400),at,0.05);
      roomLp.frequency.setTargetAtTime(cutoff,at,0.06);
      out.gain.setTargetAtTime(Math.max(0.0001,clamp(amp,0,1)*presence*drapeDamp),at,0.05);
      if(panner)panner.pan.setTargetAtTime(clamp(pan,-0.7,0.7),at,0.05);
    },
    stop(now){
      out.gain.setTargetAtTime(0.0001,now,0.03);
      for(const node of [fundamental,sub,harm,air])try{node.stop(now+0.14);}catch{}
      if(typeof OfflineAudioContext==='undefined'||!(ctx instanceof OfflineAudioContext))
        setTimeout(()=>{for(const node of [fundamental,sub,harm,fundGain,subGain,harmGain,air,airFilt,airGain,roomLp,out,panner])try{node?.disconnect();}catch{}},180);
    }
  };
}

export function createDeskSound(stage){
  let enabled=false,ducked=false,ctx=null,bus=null,master=null,noise=null;
  let idleTimer=0,slideVoice=null,slideWatch=0,propVoice=null,propWatch=0,airVoice=null,airWatch=0,flyoverVoice=null,flyoverWatch=0;
  let lampClicks=0,lampClickTime=0,lastDrawer=0,lastDrawerVel=0,lastAim=0,lastAngle=null;
  const cooldowns=new Map();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const mediaPlaying=()=>[...document.querySelectorAll('#desk-audio,#recording')].some(a=>a.paused===false);

  function ensureContext(){
    if(!enabled||ducked||document.hidden||mediaPlaying())return null;
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return null;
    if(!ctx){
      ctx=new Audio();
      const chain=createBus(ctx);
      bus=chain.input;master=chain.master;
      noise=noiseBuffer(ctx);
    }
    if(ctx.state==='suspended')ctx.resume().catch(()=>{});
    clearTimeout(idleTimer);
    idleTimer=setTimeout(()=>{
      if(!slideVoice&&!propVoice&&!airVoice&&!flyoverVoice&&ctx?.state==='running')ctx.suspend().catch(()=>{});
    },8000);
    return ctx;
  }

  function cool(key,ms){
    const now=performance.now();
    if(now-(cooldowns.get(key)||0)<ms)return true;
    cooldowns.set(key,now);
    return false;
  }

  function stopSlide(){
    clearTimeout(slideWatch);slideWatch=0;
    if(!slideVoice||!ctx)return;
    slideVoice.stop(ctx.currentTime);slideVoice=null;
  }
  function stopProp(tick){
    clearTimeout(propWatch);propWatch=0;
    if(!propVoice||!ctx)return;
    const now=ctx.currentTime;
    propVoice.stop(now);propVoice=null;
    if(tick)recipes['prop-tick'](ctx,bus,noise,now);
  }
  function stopAir(){
    clearTimeout(airWatch);airWatch=0;
    if(!airVoice||!ctx)return;
    airVoice.stop(ctx.currentTime);airVoice=null;
  }
  function stopFlyover(){
    clearTimeout(flyoverWatch);flyoverWatch=0;
    if(!flyoverVoice||!ctx)return;
    flyoverVoice.stop(ctx.currentTime);flyoverVoice=null;
  }
  function stopContinuous(){stopSlide();stopProp(false);stopAir();stopFlyover();}

  function fire(name,params,gap=0){
    if(gap && cool(name,gap))return;
    const c=ensureContext();
    if(!c)return;
    recipes[name](c,bus,noise,c.currentTime,params);
  }

  function handle(kind,a,b,c,d,e){
    if(!enabled||ducked||document.hidden)return;
    if(kind==='tone'){fire('tone',{frequency:a,...b});return;}
    if(kind==='marble'){fire('marble',{speed:a},45);return;}
    if(kind==='pencil-drop'){fire('pencil-drop',{speed:a},45);return;}
    if(kind==='pencil-roll'){fire('pencil-roll',{speed:a},55);return;}
    if(kind==='pencil-bump'){fire('pencil-bump',{speed:a},90);return;}
    if(kind==='prop-zip'){
      stopProp(false);
      fire(a?'prop-flick':'prop-zip',{},120);
      return;
    }
    if(kind==='drawer'){
      const amount=a,velocity=b,moving=c,delta=amount-lastDrawer,snapped=Math.abs(delta)>=0.85;
      if(!snapped&&Math.abs(velocity)>0.02)lastDrawerVel=velocity;
      if(amount===0&&lastDrawer>0){
        stopSlide();
        fire('drawer-close',{speed:snapped?1:lastDrawerVel},80);
      }else if(amount===1&&lastDrawer<1){
        stopSlide();
        fire('drawer-open',{},80);
      }else if(!reduced.matches&&!snapped&&Math.abs(velocity)>0.04){
        const ac=ensureContext();
        if(ac){
          slideVoice??=startDrawerSlide(ac,bus,noise,ac.currentTime);
          slideVoice.update(velocity,ac.currentTime);
          clearTimeout(slideWatch);
          slideWatch=setTimeout(stopSlide,moving?140:95);
        }
      }else if(!moving)stopSlide();
      lastDrawer=amount;
      return;
    }
    if(kind==='flyover'){
      if(!a||!a.active){stopFlyover();return;}
      const ac=ensureContext();
      if(!ac)return;
      flyoverVoice??=startFlyoverVoice(ac,bus,noise,ac.currentTime);
      flyoverVoice.update(a,ac.currentTime);
      clearTimeout(flyoverWatch);
      flyoverWatch=setTimeout(stopFlyover,300);
      return;
    }
    if(kind==='prop'){
      const speed=a,grab=b,aim=c,dt=d||0.016,reducedAngle=e;
      if(reducedAngle){
        if(lastAngle!==null&&Math.abs(reducedAngle-lastAngle)>0.05)fire('prop-flick',{},180);
        lastAngle=reducedAngle;
      }
      if(Math.abs(speed)>0.35){
        const ac=ensureContext();
        if(ac){
          propVoice??=startPropVoice(ac,bus,noise,ac.currentTime);
          propVoice.update(speed,ac.currentTime);
          clearTimeout(propWatch);
          propWatch=setTimeout(()=>stopProp(false),160);
        }
      }else if(propVoice)stopProp(true);
      if(grab){
        const velocity=(aim-lastAim)/Math.max(0.008,dt);
        if(Math.abs(velocity)>0.12){
          const ac=ensureContext();
          if(ac){
            airVoice??=startAirVoice(ac,bus,noise,ac.currentTime);
            airVoice.update(velocity,aim,ac.currentTime);
            clearTimeout(airWatch);
            airWatch=setTimeout(stopAir,140);
          }
        }
      }else if(airVoice)stopAir();
      lastAim=aim;
    }
  }

  // Watch the lamp and drawer poster switch through the aria-pressed attributes they already update.
  const lamp=stage.querySelector('[data-object="lamp"]');
  const posterSwitch=stage.querySelector('[data-object="poster-switch"]');
  const drawer=stage.querySelector('[data-object="drawer"]');
  lastDrawer=drawer?.getAttribute('aria-expanded')==='true'?1:0;
  const observer=new MutationObserver(records=>{
    if(!enabled)return;
    for(const record of records){
      if(record.target===lamp){
        const on=lamp.getAttribute('aria-pressed')==='true';
        const now=performance.now();
        lampClicks=now-lampClickTime<1000?lampClicks+1:1;
        lampClickTime=now;
        fire('lamp',{on,warmHum:on&&lampClicks>=4},35);
      }else if(record.target===posterSwitch){
        fire('poster-switch',{frivolous:posterSwitch.getAttribute('aria-pressed')==='true'},35);
      }
    }
  });
  for(const el of [lamp,posterSwitch])if(el)observer.observe(el,{attributes:true,attributeFilter:['aria-pressed']});

  function setDucked(next){
    ducked=next;
    if(ducked)stopContinuous();
    if(!ctx||!master)return;
    const now=ctx.currentTime;
    master.gain.setTargetAtTime(enabled&&!ducked?MASTER_GAIN:0,now,0.015);
  }
  document.addEventListener('play',e=>{
    if(['desk-audio','recording'].includes(e.target?.id))setDucked(true);
  },true);
  for(const type of ['pause','ended'])document.addEventListener(type,e=>{
    if(['desk-audio','recording'].includes(e.target?.id)&&!mediaPlaying())setDucked(false);
  },true);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){
      stopContinuous();
      if(ctx?.state==='running')ctx.suspend().catch(()=>{});
    }
  });
  stage.closest('#studio')?.addEventListener('desk-room',e=>{if(e.detail)stopContinuous();});

  return {
    setEnabled(next,unlock=false){
      enabled=Boolean(next);
      if(enabled){
        stage._sound=handle;
        ducked=mediaPlaying();
        if(unlock)ensureContext();
        if(ctx&&master&&!ducked)master.gain.setTargetAtTime(MASTER_GAIN,ctx.currentTime,0.015);
      }else{
        delete stage._sound;
        stopContinuous();
        clearTimeout(idleTimer);
        if(ctx&&master){
          const now=ctx.currentTime;
          master.gain.setTargetAtTime(0,now,0.012);
          const target=ctx;
          setTimeout(()=>{if(!enabled&&target.state==='running')target.suspend().catch(()=>{});},50);
        }
      }
    },
    hasContext:()=>Boolean(ctx),
    renderOffline,
  };
}

// Render any recipe (or continuous sweep) offline to inspect peak level and decay in tests.
export async function renderOffline(name,params={}){
  const rate=44100;
  const durations={
    lamp:params.warmHum?1.15:0.15,
    'poster-switch':0.12,
    'drawer-open':0.15,
    'drawer-close':0.22,
    'drawer-slide':0.55,
    marble:0.12,
    'pencil-drop':0.15,
    'pencil-roll':0.10,
    'pencil-bump':0.15,
    'prop-buzz':1.6,
    'prop-air':0.55,
    'prop-zip':0.50,
    'prop-flick':0.12,
    flyover:2.4,
    tone:0.65,
  };
  const length=Math.ceil(rate*(durations[name]||0.5));
  const ctx=new OfflineAudioContext(2,length,rate);
  const {input:bus}=createBus(ctx);
  const noise=noiseBuffer(ctx);
  const start=0.01;
  if(name==='drawer-slide'){
    const voice=startDrawerSlide(ctx,bus,noise,start);
    voice.update(2.2,start);
    voice.update(1.1,start+0.2);
    voice.stop(start+0.35);
  }else if(name==='prop-buzz'){
    const voice=startPropVoice(ctx,bus,noise,start);
    for(let i=0;i<=20;i++){
      const t=i*0.06;
      voice.update(22*Math.exp(-1.52*t),start+t);
    }
    voice.stop(start+1.25);
    recipes['prop-tick'](ctx,bus,noise,start+1.25);
  }else if(name==='prop-air'){
    const voice=startAirVoice(ctx,bus,noise,start);
    voice.update(2.4,-0.5,start);
    voice.update(2.4,0.5,start+0.18);
    voice.stop(start+0.36);
  }else if(name==='flyover'){
    const voice=startFlyoverVoice(ctx,bus,noise,start);
    const curve=params.curve||[{t:0,freq:220,amp:0.4,pan:-0.4},{t:1,freq:196,amp:1,pan:0},{t:2,freq:172,amp:0.4,pan:0.4}];
    for(const pt of curve)voice.update({...pt,windowOpen:Boolean(params.windowOpen)},start+pt.t);
    voice.stop(start+(curve.at(-1)?.t??2)+0.05);
  }else if(recipes[name]){
    recipes[name](ctx,bus,noise,start,params);
  }else throw new Error('Unknown sound recipe: '+name);
  const rendered=await ctx.startRendering();
  let peak=0,peakAt=0,sumSq=0,first=-1,last=-1,tailPeak=0;
  const tailStart=Math.floor(length*0.92);
  for(let ch=0;ch<rendered.numberOfChannels;ch++){
    const data=rendered.getChannelData(ch);
    for(let i=0;i<data.length;i++){
      const a=Math.abs(data[i]);
      if(a>peak){peak=a;peakAt=i;}
      sumSq+=data[i]*data[i];
      if(a>0.001){if(first<0||i<first)first=i;if(i>last)last=i;}
      if(i>=tailStart&&a>tailPeak)tailPeak=a;
    }
  }
  const rms=Math.sqrt(sumSq/(rendered.length*rendered.numberOfChannels));
  const toDb=v=>v>0?Math.round(20*Math.log10(v)*10)/10:-Infinity;
  return {
    name,
    peak:Math.round(peak*10000)/10000,
    peakDb:toDb(peak),
    rmsDb:toDb(rms),
    peakAtMs:Math.round((peakAt/rate)*1000),
    activeMs:first>=0?Math.round(((last-first)/rate)*1000):0,
    tailDb:toDb(tailPeak),
  };
}
