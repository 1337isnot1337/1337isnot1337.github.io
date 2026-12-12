// Small details arrive after the desk has been drawn and has come to rest, so the opening pays nothing
// for them. Each lives in its own module, listed below one per line. Performance mode and software
// rendering never fetch them. A detail that throws is put away and the desk carries on without it.
//
// A detail module exports default function(desk){...}. It builds what it needs and may return any of:
//   parts            names of its own groups (userData.detail) that lift under the pointer like a prop
//   frame(time,dt)   called on every drawn frame; return true while still moving, to ask for the next
//                    (or 'unshadowed' if nothing that casts a shadow is moving: the next frame skips the shadow pass)
//   hover(id,amount) called on drawn frames while a prop or one of its parts is lifting; amount eases 0..1
//   tap(part)        a tap on a mesh whose group has userData.detail===part; return true if it was used
//   drag(part,dx,dy,time) the same for a drag, in fractions of the stage; return true if it was used
//   dispose()        take away what it added and free only what it made (the desk is rebuilt when the
//                    window turns narrow or wide, and put to sleep by performance mode)
// desk gives: T, scene, camera, stage, model (the furnished desk from desk-model.js), redraw(), shadows()
// (ask for one new shadow pass: dear, so only when something that casts has come to rest), touchable(group)
// (let the pointer find a new group), every(least,most,run) (run after a random pause, again and again,
// only while someone is looking at a resting desk: the way to start a rare idle event), reduced(), night()
// (0 day to 1 night), lampOn(), watching().
import * as T from './desk-detail-tools.js?v=1';

const details=[
  ()=>import('./charm-rattleback.js?v=3'),
  ()=>import('./charm-calendar.js?v=2'),
  ()=>(new Date().getMonth()+1)%12<3?import('./charm-winter-window.js?v=5'):{default(){}},
  ()=>import('./charm-words.js?v=3'),
  ()=>import('./charm-war-cards.js?v=2'),
  ()=>import('./charm-shelf-books.js?v=3'),
  ()=>import('./charm-erdos-coins.js?v=2'),
  ()=>import('./charm-study-rook.js?v=1'),
  ()=>import('./charm-higgs-slide.js?v=2'),
  ()=>import('./charm-pinned-prints.js?v=1'),
  ()=>import('./charm-sky-pass.js?v=4'),
  ()=>import('./charm-drawer-marbles.js?v=1'),
  ()=>import('./charm-prism.js?v=5'),
  ()=>import('./charm-moth.js?v=1'),
  ()=>import('./charm-hutch-dew.js?v=1'),
  ()=>import('./charm-striking-clocks.js?v=1'),
  ()=>import('./charm-rover-2022.js?v=3'),
  ()=>import('./charm-breeze.js?v=2'),
  ()=>import('./charm-flyover.js?v=2'),
  ()=>import('./charm-muon-and-mains.js?v=1'),
];

export function deskCharms(host){
  let live=[],waits=new Set(),touched=[],awake=false,generation=0,mounting=false,pendingShadows=false;
  const putAway=(charm,error)=>{
    console.error('A desk detail was put away',error);
    try{charm.dispose?.();}catch{}
    live=live.filter(item=>item!==charm);
  };
  const ask=(method,...args)=>{
    let any=false;
    for(const charm of live){
      if(!charm[method])continue;
      try{any=Boolean(charm[method](...args))||any;}
      catch(error){putAway(charm,error);}
    }
    return any;
  };
  const desk={
    T,scene:host.scene,camera:host.camera,stage:host.stage,
    get model(){return host.model();},
    redraw(){if(!mounting)host.redraw();},
    shadows(){if(mounting)pendingShadows=true;else host.shadows();},
    reduced:host.reduced,night:host.night,lampOn:host.lampOn,watching:host.watching,
    summonMoth:host.summonMoth,spinProp:host.spinProp,lampPulse:host.lampPulse,mainsDip:host.mainsDip,swingPrint:host.swingPrint,slipPrint:host.slipPrint,brushVine:host.brushVine,setPosters:host.setPosters,pulledVolume:host.pulledVolume,
    touchable(group){touched.push(group);host.touchable(group);},
    every(least,most,run){
      const wait={timer:0};
      const arm=()=>{
        wait.timer=setTimeout(()=>{
          if(!waits.has(wait))return;
          if(host.watching()){
            try{run();}
            catch(error){console.error('A desk detail stopped its idle event',error);waits.delete(wait);return;}
          }
          arm();
        },least+Math.random()*(most-least));
      };
      waits.add(wait);arm();
    },
  };
  return {
    async wake(){
      if(awake)return;
      awake=true;
      const mine=++generation;
      const loaded=await Promise.allSettled(details.map(load=>load()));
      if(mine!==generation)return;
      pendingShadows=false;
      let start=performance.now();
      for(const result of loaded){
        // The modules arrive together. Give a drag a chance to run between
        // details, and stop if the layout changed while we were waiting.
        if(performance.now()-start>=4){
          await (globalThis.scheduler?.yield?.() ?? new Promise(done=>setTimeout(done,0)));
          if(mine!==generation)return;
          start=performance.now();
        }
        // A turn can start during the download or between two details.
        const turn=host.afterTurn?.();
        if(turn){
          await turn;
          if(mine!==generation)return;
          start=performance.now();
        }
        if(result.status==='rejected'){console.error('A desk detail did not arrive',result.reason);continue;}
        mounting=true;
        try{live.push(result.value.default(desk)||{});}
        catch(error){console.error('A desk detail did not arrive',error);}
        finally{mounting=false;}
      }
      if(pendingShadows){pendingShadows=false;host.shadows();}
      host.redraw();
    },
    sleep(){
      if(!awake)return;
      awake=false;generation++;
      for(const wait of waits)clearTimeout(wait.timer);
      waits.clear();
      for(const charm of live)try{charm.dispose?.();}catch{}
      for(const group of touched)host.untouchable(group);
      live=[];touched=[];
      host.redraw();
    },
    lifts:part=>Boolean(part)&&live.some(charm=>charm.parts?.includes(part)),
    // A detail may answer 'unshadowed' while only a light, a screen or a few degrees are changing. The desk keeps
    // drawing and leaves the shadow map, the dear part of a frame, as it is.
    frame(time,dt){
      let moving=false,casting=false;
      for(const charm of live){
        if(!charm.frame)continue;
        try{const answer=charm.frame(time,dt);if(answer){moving=true;casting ||= answer!=='unshadowed';}}
        catch(error){putAway(charm,error);}
      }
      return casting||(moving&&'unshadowed');
    },
    hover:(id,amount)=>ask('hover',id,amount),
    tap:part=>Boolean(part)&&ask('tap',part),
    drag:(part,dx,dy,time)=>Boolean(part)&&ask('drag',part,dx,dy,time),
  };
}
