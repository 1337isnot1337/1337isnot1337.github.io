// Two rare idle events loaded lazily through desk-charms.js:
// a stray cosmic-ray muon registering on the science-wall bench instruments,
// and a brief mains voltage dip (plus one warm-up shade tick) while the desk lamp is lit.

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const smoothstep=(e0,e1,v)=>{
  const t=clamp((v-e0)/(e1-e0),0,1);
  return t*t*(3-2*t);
};

export const MAINS_DURATION=.86;
export const THERMAL_DURATION=.28;
export const MUON_DURATION=1.18;
export const METER_REST_Z=.76;

// Brief inductive sag (~17.5% peak, second inrush beat, smooth recovery under 1 s).
export function mainsDipCurve(t){
  if(t<=0||t>=MAINS_DURATION)return 0;
  let dip;
  if(t<.065){
    dip=.175*smoothstep(0,.065,t);
  }else if(t<.155){
    dip=.175-.080*smoothstep(.065,.155,t);
  }else if(t<.225){
    dip=.095+.045*smoothstep(.155,.225,t);
  }else{
    const d=t-.225;
    dip=.140*Math.exp(-d/.20)*(1-smoothstep(.68,MAINS_DURATION,t));
  }
  return clamp(dip,0,.20);
}

// Single damped half-degree thermal expansion tick on the brass shade collar.
export function thermalTickAngle(t){
  if(t<=0||t>=THERMAL_DURATION)return 0;
  return .011*Math.exp(-t*14)*Math.sin(t*62)*(1-smoothstep(.21,THERMAL_DURATION,t));
}

// Ballistic detector pulse rise (~52 ms) followed by RC-integrator decay with slight needle ring.
export function muonNeedleKick(t){
  if(t<=0||t>=MUON_DURATION)return 0;
  if(t<.052){
    const u=t/.052;
    return 1-(1-u)*(1-u);
  }
  const d=t-.052;
  const decay=Math.exp(-d/.24)*(1+.065*Math.sin(d*29));
  return Math.max(0,decay*(1-smoothstep(.95,MUON_DURATION,t)));
}

function diodePulse(t,start,peak,end){
  if(t<=start||t>=end)return 0;
  if(t<peak)return smoothstep(start,peak,t);
  const u=(t-peak)/(end-peak);
  return (1-u)*(1-u);
}

// Three-diode coincidence readout: center trigger first, outer pair latching cleanly after.
export function muonDiodeLevels(t){
  if(t<=0||t>=.64)return [0,0,0];
  return [
    diodePulse(t,.075,.098,.60),
    diodePulse(t,0,.020,.32),
    diodePulse(t,.090,.114,.62),
  ];
}

// Sea-level flux is ~1 muon/cm^2/min; a small ~1.3 cm^2 bench detector averages ~46 s between hits.
export function sampleMuonDelay(u=Math.random()){
  const x=clamp(u,1e-6,1-1e-6);
  return clamp(-Math.log(1-x)*46000,18000,120000);
}

export function muonEligibility({reduced=false,watching=true,active=false,meterVisible=false,chipVisible=false,boardVisible=false}={}){
  return Boolean(!reduced&&watching&&!active&&(meterVisible||chipVisible||boardVisible));
}

export function mainsEligibility({reduced=false,watching=true,active=false,lampOn=false,night=0,deskLampVisible=false,readingLampVisible=false,readingLampLit=false}={}){
  return Boolean(!reduced&&watching&&!active&&lampOn&&night>=.95&&(deskLampVisible||(readingLampVisible&&readingLampLit)));
}

export default function muonAndMainsCharm(desk){
  const {T,scene,stage,model}=desk;
  if(!scene||!stage||!model)return {};

  const bulb=scene.children.find(c=>c.isPointLight)||null;
  const beam=scene.children.find(c=>c.isSpotLight&&c.distance>7)||null;
  const readingLight=scene.children.find(c=>c.isSpotLight&&c.distance<7)||null;

  const baseBulbColor=bulb?.color.clone()||null;
  const baseBeamColor=beam?.color.clone()||null;
  const baseReadingColor=readingLight?.color.clone()||null;
  const warmBulbColor=new T.Color(0xffa650);
  const warmBeamColor=new T.Color(0xffac5a);
  const warmReadingColor=new T.Color(0xffa854);
  const diodeOffColor=new T.Color(0x162b1b);
  const diodeOnColor=new T.Color(0xa6ffad);
  const diodeRestColor=new T.Color(0x93fb9c);

  const isOnScreen=id=>{
    const el=stage.querySelector(`[data-object="${id}"]`);
    return Boolean(el&&!el.hidden&&!el.hasAttribute('data-outside'));
  };
  const readingLampLit=()=>stage.querySelector('[data-object="reading-lamp"]')?.getAttribute('aria-pressed')==='true';

  const getNeedle=()=>model.details.get('science-meter-needle')||null;
  const getDiode=key=>model.details.get(key)||null;
  const preparedDiodes=new WeakSet();

  // Share the opening unlit glow program (toneMapped: false) so diodes compile zero new shaders.
  function prepareDiode(diode){
    if(!diode||preparedDiodes.has(diode))return;
    preparedDiodes.add(diode);
    for(const bead of diode.children){
      if(bead.material&&bead.material.toneMapped!==false){
        bead.material.toneMapped=false;
        bead.material.needsUpdate=true;
      }
    }
  }

  function resetDiode(diode){
    if(!diode)return;
    diode.visible=false;
    for(const bead of diode.children){
      bead.visible=true;
      bead.material?.color?.copy(diodeRestColor);
    }
  }

  let mains=null;   // { start, forced }
  let thermal=null; // { start, forced }
  let muon=null;    // { start, amp, meter, chip, board, forced }

  const born=performance.now();
  let wasLampOn=Boolean(desk.lampOn());
  let lampOnAt=wasLampOn?born:0;
  let thermalDone=wasLampOn;
  let thermalAt=0;
  let nextMainsAt=wasLampOn?born+60000+Math.random()*50000:Infinity;
  let nextMuonAt=0;

  function restoreMains(){
    desk.mainsDip?.(0);
    if(bulb&&baseBulbColor)bulb.color.copy(baseBulbColor);
    if(beam&&baseBeamColor)beam.color.copy(baseBeamColor);
    if(readingLight&&baseReadingColor)readingLight.color.copy(baseReadingColor);
  }

  function clearMains(){
    if(!mains)return;
    mains=null;
    restoreMains();
  }

  function clearThermal(){
    thermal=null;
  }

  function clearMuon(){
    if(!muon)return;
    muon=null;
    const needle=getNeedle();
    if(needle)needle.rotation.z=METER_REST_Z;
    resetDiode(getDiode('science-chip-diode'));
    resetDiode(getDiode('science-board-diode'));
  }

  function onLampState(on){
    if(on===wasLampOn)return;
    wasLampOn=on;
    if(on){
      const now=performance.now();
      lampOnAt=now;
      thermalDone=false;
      thermalAt=now+24000+Math.random()*12000;
      nextMainsAt=now+58000+Math.random()*48000;
    }else{
      lampOnAt=0;
      thermalDone=true;
      nextMainsAt=Infinity;
      clearMains();
      clearThermal();
    }
  }

  const lampEl=stage.querySelector('[data-object="lamp"]');
  const observer=lampEl&&typeof MutationObserver!=='undefined'?new MutationObserver(()=>{
    onLampState(lampEl.getAttribute('aria-pressed')==='true');
  }):null;
  observer?.observe(lampEl,{attributes:true,attributeFilter:['aria-pressed']});

  function startMains(now,{offset=0,forced=false}={}){
    if(desk.reduced()||!desk.lampOn())return false;
    clearMains();
    mains={start:now-offset*1000,forced};
    if(!forced)nextMainsAt=now+65000+Math.random()*55000;
    desk.redraw();
    return true;
  }

  function startThermal(now,{offset=0,forced=false}={}){
    if(desk.reduced()||!desk.lampOn())return false;
    thermal={start:now-offset*1000,forced};
    if(!forced)thermalDone=true;
    desk.redraw();
    return true;
  }

  function startMuon(now,{offset=0,amp=.88+Math.random()*.36,meter,chip,board,forced=false}={}){
    if(desk.reduced())return false;
    const hasMeter=Boolean(getNeedle());
    const hasChip=Boolean(getDiode('science-chip-diode'));
    const hasBoard=Boolean(getDiode('science-board-diode'));
    const useMeter=meter!==undefined?Boolean(meter&&hasMeter):(isOnScreen('prop-meter-box')&&hasMeter);
    const useChip=chip!==undefined?Boolean(chip&&hasChip):(isOnScreen('prop-chip-cartridge')&&hasChip);
    const useBoard=board!==undefined?Boolean(board&&hasBoard):(isOnScreen('prop-plug-board')&&hasBoard);
    if(!useMeter&&!useChip&&!useBoard)return false;
    clearMuon();
    muon={start:now-offset*1000,amp:clamp(amp,.4,1.35),meter:useMeter,chip:useChip,board:useBoard,forced};
    if(!forced)nextMuonAt=now+sampleMuonDelay();
    desk.redraw();
    return true;
  }

  // Schedule rare mains dips and the single post-warm-up brass shade tick while the lamp is lit.
  desk.every(8000,14000,()=>{
    onLampState(Boolean(desk.lampOn()));
    if(desk.reduced()||!desk.watching()||!desk.lampOn()||desk.night()<.95)return;
    const now=performance.now();
    const deskLampVisible=isOnScreen('lamp');
    if(!thermalDone&&!thermal&&!mains&&lampOnAt&&now>=thermalAt&&deskLampVisible){
      startThermal(now);
      return;
    }
    if(now<nextMainsAt)return;
    if(mainsEligibility({
      reduced:desk.reduced(),
      watching:desk.watching(),
      active:Boolean(mains||thermal),
      lampOn:desk.lampOn(),
      night:desk.night(),
      deskLampVisible,
      readingLampVisible:isOnScreen('reading-lamp'),
      readingLampLit:readingLampLit(),
    })){
      startMains(now);
    }
  });

  // Schedule rare sea-level cosmic-ray muon events only while science-wall detectors are in view.
  desk.every(14000,24000,()=>{
    if(desk.reduced()||!desk.watching()||muon)return;
    const meterVisible=isOnScreen('prop-meter-box')&&Boolean(getNeedle());
    const chipVisible=isOnScreen('prop-chip-cartridge')&&Boolean(getDiode('science-chip-diode'));
    const boardVisible=isOnScreen('prop-plug-board')&&Boolean(getDiode('science-board-diode'));
    if(!muonEligibility({reduced:desk.reduced(),watching:desk.watching(),active:Boolean(muon),meterVisible,chipVisible,boardVisible})){
      nextMuonAt=0;
      return;
    }
    const now=performance.now();
    if(!nextMuonAt){
      nextMuonAt=now+sampleMuonDelay()*.45;
      return;
    }
    if(now<nextMuonAt)return;
    startMuon(now,{meter:meterVisible,chip:chipVisible,board:boardVisible});
  });

  function applyDiode(diode,levels){
    if(!diode)return;
    prepareDiode(diode);
    let any=false;
    for(let i=0;i<3&&i<diode.children.length;i++){
      const bead=diode.children[i],level=levels[i];
      const on=level>.02;
      bead.visible=on;
      if(on)bead.material?.color?.lerpColors(diodeOffColor,diodeOnColor,level);
      any ||= on;
    }
    diode.visible=any;
  }

  // Review hook for the desk harness to trigger or inspect either rare event on demand.
  function trigger(kind,opts={}){
    if(!kind){
      return {
        mains:Boolean(mains),
        thermal:Boolean(thermal),
        muon:Boolean(muon),
        lampOn:Boolean(desk.lampOn()),
        night:desk.night(),
        deskLampVisible:isOnScreen('lamp'),
        readingLampVisible:isOnScreen('reading-lamp'),
        meterVisible:isOnScreen('prop-meter-box')&&Boolean(getNeedle()),
        chipVisible:isOnScreen('prop-chip-cartridge')&&Boolean(getDiode('science-chip-diode')),
        boardVisible:isOnScreen('prop-plug-board')&&Boolean(getDiode('science-board-diode')),
        hasMeter:Boolean(getNeedle()),
        hasChip:Boolean(getDiode('science-chip-diode')),
        hasBoard:Boolean(getDiode('science-board-diode')),
      };
    }
    if(kind==='stop'){clearMains();clearThermal();clearMuon();desk.redraw();return true;}
    const now=performance.now();
    if(kind==='mains')return startMains(now,{...opts,forced:true});
    if(kind==='thermal')return startThermal(now,{...opts,forced:true});
    if(kind==='muon')return startMuon(now,{...opts,forced:true});
    return false;
  }
  window.__muonMains=trigger;

  return {
    frame(time){
      if(!mains&&!thermal&&!muon)return false;
      if(desk.reduced()||!desk.watching()){
        clearMains();clearThermal();clearMuon();
        return false;
      }
      let moving=false;

      if(mains){
        if(!desk.lampOn()){
          clearMains();
        }else{
          const t=(time-mains.start)/1000;
          if(t>=MAINS_DURATION){
            clearMains();
          }else{
            const dip=mainsDipCurve(t);
            desk.mainsDip?.(dip);
            const shift=Math.min(1,dip*2.4);
            if(bulb&&baseBulbColor)bulb.color.lerpColors(baseBulbColor,warmBulbColor,shift);
            if(beam&&baseBeamColor)beam.color.lerpColors(baseBeamColor,warmBeamColor,shift);
            if(readingLight&&baseReadingColor&&readingLight.intensity>0){
              readingLight.intensity*=1-dip;
              readingLight.color.lerpColors(baseReadingColor,warmReadingColor,shift);
            }
            const readingShade=model.details.get('reading-shade')?.children[0]?.material;
            if(readingShade&&readingShade.emissiveIntensity>0)readingShade.emissiveIntensity*=1-dip;
            moving=true;
          }
        }
      }

      if(thermal){
        if(!desk.lampOn()){
          clearThermal();
        }else{
          const t=(time-thermal.start)/1000;
          if(t>=THERMAL_DURATION){
            clearThermal();
          }else{
            const tick=thermalTickAngle(t);
            const shade=model.details.get('shade');
            const hinge=model.details.get('shade-hinge');
            if(shade){
              shade.rotation.z+=tick;
              if(hinge)hinge.rotation.x+=tick*.4;
              shade.updateWorldMatrix(true,false);
            }
            moving=true;
          }
        }
      }

      if(muon){
        const t=(time-muon.start)/1000;
        if(t>=MUON_DURATION){
          clearMuon();
        }else{
          if(muon.meter){
            const needle=getNeedle();
            if(needle)needle.rotation.z=METER_REST_Z-muon.amp*muonNeedleKick(t);
          }
          if(muon.chip||muon.board){
            const levels=muonDiodeLevels(t);
            if(muon.chip)applyDiode(getDiode('science-chip-diode'),levels);
            if(muon.board)applyDiode(getDiode('science-board-diode'),levels);
          }
          moving=true;
        }
      }

      return moving;
    },
    dispose(){
      observer?.disconnect();
      if(window.__muonMains===trigger)delete window.__muonMains;
      clearMains();
      clearThermal();
      clearMuon();
      restoreMains();
    },
  };
}
