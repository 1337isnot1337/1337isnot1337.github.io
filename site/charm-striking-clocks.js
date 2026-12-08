// Room clocks strike the local hour on the hour using one setTimeout to the next hour,
// waking only when a clock is in view and routing optional bell tones strictly through stage._sound.
import { applyStrike, HAMMER_REST, hourStrikes, msUntilNextHour, setClock, STRIKE_STEP, strikePose } from './shelf-clock.js?v=2';

export function ringClock(stage,id){
  const sound=stage?._sound;
  if(typeof sound!=='function')return false;
  const root=id==='prop-hall-clock'?493.88:523.25;
  sound('tone',root,{duration:.60,volume:.058});
  sound('tone',root*2,{duration:.22,volume:.018});
  sound('tone',root*2.76,{duration:.12,volume:.009});
  return true;
}

export default function strikingClocksCharm(desk){
  let hourTimer=0,quietTimer=0,quietLeft=0,quietIds=[],striking=null,alive=true;

  function visibleClocks(){
    const clocks=desk.model?.roomClocks;
    if(!clocks||!clocks.size)return [];
    const shown=[];
    for(const [id,hands] of clocks){
      const button=desk.stage.querySelector('[data-object="'+id+'"]');
      if(button&&!button.hidden)shown.push([id,hands]);
    }
    return shown;
  }

  function resetHammers(ids){
    const clocks=desk.model?.roomClocks;
    if(!clocks)return;
    for(const [id,hands] of clocks){
      if(ids&&!ids.includes(id))continue;
      if(hands.hammer)hands.hammer.rotation.z=HAMMER_REST;
    }
  }

  function stopQuiet(){
    clearTimeout(quietTimer);quietTimer=0;quietLeft=0;quietIds=[];
  }

  function stopStrike(){
    if(striking){
      const ids=striking.ids;
      striking=null;
      resetHammers(ids);
    }
    stopQuiet();
  }

  function scheduleQuiet(){
    clearTimeout(quietTimer);quietTimer=0;
    if(!alive||quietLeft<=0)return;
    quietTimer=setTimeout(()=>{
      quietTimer=0;
      if(!alive||quietLeft<=0||!desk.watching()){stopQuiet();return;}
      const liveIds=visibleClocks().map(([id])=>id).filter(id=>quietIds.includes(id));
      if(!liveIds.length){stopQuiet();return;}
      for(const id of liveIds)ringClock(desk.stage,id);
      quietLeft--;
      if(quietLeft>0)scheduleQuiet();
    },STRIKE_STEP);
  }

  function triggerHour(now=new Date()){
    if(!alive||!desk.watching())return false;
    const shown=visibleClocks();
    if(!shown.length)return false;
    stopStrike();
    const count=hourStrikes(now);
    const ids=shown.map(([id])=>id);
    if(desk.reduced()){
      // Reduced motion skips hammer travel and plays quiet chimes only if sound is switched on.
      if(typeof desk.stage._sound==='function'){
        for(const id of ids)ringClock(desk.stage,id);
        quietLeft=count-1;quietIds=ids;
        if(quietLeft>0)scheduleQuiet();
      }
      return true;
    }
    striking={started:performance.now(),count,lastHit:-1,ids};
    desk.redraw();
    return true;
  }

  function scheduleNextHour(){
    clearTimeout(hourTimer);
    if(!alive)return;
    const now=new Date();
    hourTimer=setTimeout(()=>{
      hourTimer=0;
      if(!alive)return;
      const arrived=new Date();
      // Guard against early timer wakeups a few milliseconds before :00.
      if(arrived.getMinutes()===59&&arrived.getSeconds()>=58){
        const wait=Math.max(25,60050-arrived.getSeconds()*1000-arrived.getMilliseconds());
        hourTimer=setTimeout(()=>{
          hourTimer=0;
          if(!alive)return;
          const exact=new Date();
          scheduleNextHour();
          triggerHour(exact);
        },wait);
        return;
      }
      scheduleNextHour();
      triggerHour(arrived);
    },msUntilNextHour(now));
  }

  scheduleNextHour();

  return {
    frame(time){
      if(!striking)return false;
      if(!desk.watching()||desk.reduced()){stopStrike();return false;}
      const clocks=desk.model?.roomClocks;
      if(!clocks){stopStrike();return false;}
      const shown=visibleClocks().filter(([id])=>striking.ids.includes(id));
      if(!shown.length){stopStrike();return false;}
      const pose=strikePose(Math.max(0,time-striking.started),striking.count);
      if(pose.hitIndex>striking.lastHit){
        striking.lastHit=pose.hitIndex;
        for(const [id] of shown)ringClock(desk.stage,id);
      }
      const now=new Date();
      for(const [,hands] of shown){
        setClock(hands,now);
        applyStrike(hands,pose);
      }
      if(pose.done){
        const ids=striking.ids;
        striking=null;
        resetHammers(ids);
        return false;
      }
      return true;
    },
    dispose(){
      alive=false;
      clearTimeout(hourTimer);hourTimer=0;
      stopStrike();
      resetHammers();
    },
  };
}
