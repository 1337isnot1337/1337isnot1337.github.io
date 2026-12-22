import { attachHeldArrows } from './desk-arrows.js?v=1';

// Keep the browser cursor at its real hotspot. Only an orbit owns the pointer.
export function attachDeskPointer(stage,{pick,track,hover=()=>{},brush=()=>{},touchPart=()=>{},stopLook=()=>{},halt=()=>{},face=()=>false,orbitBy,endOrbit,part=()=>'',gesture,tapPart,zoomBy,targets=new Map([...stage.querySelectorAll('[data-object]')].map(el=>[el.dataset.object,el]))}) {
  const canvas=stage.querySelector('canvas');
  const overview=stage.closest('.desk-overview');
  let press=null, frame=0, x=0, y=0, lastAimX=NaN, lastAimY=NaN, overControl=false, suppress=false;
  let clickTarget, pointerInside=false, nextCameraPick=0, steer=false, bareTap=null;
  const active=()=>stage.classList.contains('is-rendered') && !overview.inert;
  function menuOpen(){
    try{return Boolean(document.querySelector(':popover-open'));}catch{return false;}
  }
  function setAim(target){
    const aim=target?'object':'desk';
    if(stage.dataset.aim!==aim)stage.dataset.aim=aim;
  }
  function targetAt(clientX,clientY,r=canvas.getBoundingClientRect()){
    if(clientX<r.left||clientX>=r.right||clientY<r.top||clientY>=r.bottom)return null;
    const target=targets.get(pick((clientX-r.left)/r.width,(clientY-r.top)/r.height));
    return target && !target.hidden ? target : null;
  }
  function endPress(cancelled=false){
    const ended=press;
    press=null;stage.classList.remove('looking-around');
    if(ended && stage.hasPointerCapture(ended.id))stage.releasePointerCapture(ended.id);
    if(ended?.mode)endOrbit(performance.now(),cancelled);
  }
  function leave(){
    endPress(true);cancelAnimationFrame(frame);frame=0;
    pointerInside=false;clickTarget=undefined;lastAimX=lastAimY=NaN;
    stopLook();hover('');
    delete stage.dataset.aim;
  }
  function aim(e,allowSteering=true){
    if(e.pointerType!=='mouse')return;
    pointerInside=true;
    steer=allowSteering;
    x=e.clientX;y=e.clientY;
    overControl=Boolean(e.target.closest('[data-object]'));
    if(!frame)frame=requestAnimationFrame(()=>{
      frame=0;
      const enabled=active();
      const target=enabled && targetAt(x,y);
      if(enabled && !press && !document.querySelector('dialog[open]')){
        const r=stage.getBoundingClientRect();
        const hitPart=part();
        if(Number.isFinite(lastAimX)){
          const dx=(x-lastAimX)/r.width, dy=(y-lastAimY)/r.height;
          if(dx||dy)brush(target?.dataset.object||'',hitPart,dx,dy);
        }
        lastAimX=x;lastAimY=y;
        hover(target?.dataset.object||'');
        if(steer)track((x-r.left)/r.width*2-1,(y-r.top)/r.height*2-1,overControl||Boolean(target)||hitPart.startsWith('hutch-vine-'));
        nextCameraPick=performance.now()+100;
      }
      setAim(target);
    });
  }
  function refreshHover(time,force=false){
    if(!pointerInside || press || frame || (!force && time<nextCameraPick) || !active() || document.querySelector('dialog[open]'))return;
    nextCameraPick=time+100;
    const target=targetAt(x,y);
    hover(target?.dataset.object||'');
    setAim(target);
  }
  stage.addEventListener('pointerdown',e=>{
    if(!active()||!e.isPrimary||e.button!==0||e.target.closest('.loose-file-slip'))return;
    cancelAnimationFrame(frame);frame=0;lastAimX=lastAimY=NaN;stopLook();halt();hover('');
    suppress=false;clickTarget=undefined;
    const bounds=canvas.getBoundingClientRect();
    const target=targetAt(e.clientX,e.clientY,bounds);
    const hitPart=part();
    if(e.pointerType!=='mouse')touchPart(target?.dataset.object||'',hitPart);
    press={width:stage.clientWidth,height:stage.clientHeight,id:e.pointerId,lastX:e.clientX,lastY:e.clientY,mode:null,target,part:hitPart||target?.dataset.object};
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove',e=>{
    if(!active())return;
    if(press?.id===e.pointerId){
      if(!(e.buttons&1)){suppress=true;endPress(true);}
      else{
        const dx=e.clientX-press.lastX,dy=e.clientY-press.lastY;
        if(!press.mode && Math.hypot(dx,dy)<=7)return;
        const start=press.mode ? null : Math.abs(dx)>=Math.abs(dy) ? 'horizontal' : dy<0 ? 'up' : 'down';
        const moveX=dx/press.width,moveY=dy/press.height;
        const handled=press.mode!=='orbit' && gesture(press.part,moveX,moveY,e.timeStamp,start);
        if(!press.mode){
          press.mode=handled?'object':'orbit';
          stage.classList.add('looking-around');
        }
        if(press.mode==='orbit')orbitBy(moveX,moveY,e.timeStamp);
        press.lastX=e.clientX;press.lastY=e.clientY;return;
      }
    }
    aim(e);
  });
  // Claim a finger that is moving the room. Otherwise Chromium runs a hidden fling after a flick and drops the next tap.
  // Browsers without touch-action:pinch-zoom would also scroll the page.
  stage.addEventListener('touchmove',e=>{
    if(press?.mode && e.touches.length===1 && e.cancelable)e.preventDefault();
  },{passive:false});
  stage.addEventListener('wheel',e=>{
    if(!active() || e.ctrlKey || e.metaKey || !e.deltaY || document.querySelector('dialog[open]'))return;
    e.preventDefault();
    const unit=e.deltaMode===1?16:e.deltaMode===2?stage.clientHeight:1;
    zoomBy(e.deltaY*unit);
  },{passive:false});
  const stopArrows=attachHeldArrows(document,()=>active() && !press &&
    document.documentElement.dataset.view==='desk' && !document.querySelector('dialog[open]'),
  (x,y,time)=>{stopLook();orbitBy(x*1.25,y*.87,time);});
  // Escape puts things back everywhere else. With nothing in the hand it turns the room back to the desk.
  document.addEventListener('keydown',e=>{
    if((e.key!=='Escape' && e.key!=='Home') || e.defaultPrevented || e.repeat || !active() || press ||
        e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || document.documentElement.dataset.view!=='desk' ||
        document.querySelector('dialog[open]') || menuOpen() || e.target.closest?.('input, select, textarea, [contenteditable]'))return;
    if(face())e.preventDefault();
  });
  stage.addEventListener('pointerup',e=>{
    if(press?.id!==e.pointerId)return;
    clickTarget=press.target;
    const dragged=Boolean(press.mode);
    suppress=dragged || Boolean(press.part && tapPart(press.part));
    // Refresh the cursor, but wait for fresh movement before steering.
    // A drag can end near an edge after moving either the camera or a prop.
    endPress();if(active())aim(e,!dragged);
  });
  stage.addEventListener('pointercancel',e=>{if(press?.id===e.pointerId)leave();});
  stage.addEventListener('lostpointercapture',e=>{
    if(press?.id!==e.pointerId)return;
    suppress=true;
    endPress(true);
  });
  stage.addEventListener('pointerleave',()=>{if(!press)leave();});
  stage.addEventListener('dragstart',e=>{if(active())e.preventDefault();});
  stage.addEventListener('click',e=>{
    // Firefox activates <a> links on Enter with detail===1 and an empty pointerType.
    if(!active() || !e.detail || e.pointerType==='' || e.button!==0 || e.target.closest('.loose-file-slip'))return;
    const target=suppress ? null : clickTarget===undefined ? targetAt(e.clientX,e.clientY) : clickTarget;
    // Two quick taps on the bare room turn it back as well, for hands without an Escape key.
    const bare=!suppress && !target && !part(), last=bareTap;
    bareTap=bare ? {time:e.timeStamp,x:e.clientX,y:e.clientY} : null;
    if(bare && last && e.timeStamp-last.time<380 && Math.hypot(e.clientX-last.x,e.clientY-last.y)<28){bareTap=null;face();}
    suppress=false;clickTarget=undefined;
    if(target===e.target.closest('[data-object]') && target)return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!target)return;
    // A raycast lamp click only toggles the light. Tab still focuses its button.
    if (target.dataset.object !== 'lamp') target.focus({preventScroll:true});
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey){
      target.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,ctrlKey:e.ctrlKey,metaKey:e.metaKey,shiftKey:e.shiftKey,altKey:e.altKey}));
    } else target.click();
  },true);
  window.addEventListener('blur',leave);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();});
  document.addEventListener('pointerdown',()=>{stage.dataset.pointerInput='';},true);
  document.addEventListener('keydown',e=>{
    if(!e.altKey && !e.ctrlKey && !e.metaKey)delete stage.dataset.pointerInput;
    if(e.key==='Tab'||e.key==='Enter'||e.key===' '){
      cancelAnimationFrame(frame);frame=0;stopLook();
    }
  });
  document.addEventListener('portfolio-view',()=>{stopArrows();leave();});
  return {leave,refreshHover,orbiting:()=>press?.mode==='orbit',pressing:()=>press!==null};
}
