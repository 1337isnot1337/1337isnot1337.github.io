const carousel = document.querySelector(".swiper");
const prints = [...carousel.querySelectorAll(".print")];
const openButton = document.querySelector("#open-print");
const actions = {
  flyover: "Listen to a flyover",
  conjectures: "Deal a round of War",
  factoring: "Split a number",
  cpu: "Train a branch predictor",
  schedule: "Try a schedule",
  conway: "Move a rook",
};
const deskActions = { flyover: "Play the flyover", conjectures: "Deal a round of War", cpu: "Flip address bits" };
const deskPanels = { flyover: "sound", conjectures: "cards", cpu: "bits" };
const dialog = document.querySelector(".open-project");
const slot = document.querySelector("#detail-slot");
const catalog = document.querySelector(".project-details");
const projectIndex = document.querySelector(".index");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const articles = new Map(
  [...catalog.children].map((article) => [article.id, article]),
);
const shop = document.querySelector(".shop");
let opener = null;
let activeArticle = null;
let returningToShelf = false;
let turnedBy = 0;

// Adapted from Swiper's Coverflow demo. Keep an ordinary scrollable shelf if
// the enhancement is unavailable, and keep every print addressable by a link.
let shelf = null;
let requestedShelf = false;
let coastFrame = 0;
let hoverFrame = 0;
let lastProject = '';
let shelfDistance = 0;
let previousSelection = null,lapStart=null,lapTimer=0;
let savedClips=[];
try{savedClips=JSON.parse(localStorage.getItem('shelf-paperclips')||'[]');}catch{}
const clipped=new Set(Array.isArray(savedClips)?savedClips:[]);
const boardObjects = {
  flyover:'flyover-print',conjectures:'conjectures-print',factoring:'factoring-print',
  cpu:'cpu-print',schedule:'schedule-print',conway:'conway-print'
};
function syncClip(project,on){
  if(on)clipped.add(project);else clipped.delete(project);
  try{localStorage.setItem('shelf-paperclips',JSON.stringify([...clipped]));}catch{}
  for(const print of carousel.querySelectorAll('.print'))
    if(print.dataset.project===project)print.toggleAttribute('data-clipped',on);
  for(const link of projectIndex.querySelectorAll('a[data-project]'))
    if(link.dataset.project===project)link.toggleAttribute('data-clipped',on);
  document.dispatchEvent(new CustomEvent('desk-clip',{detail:{id:boardObjects[project],on}}));
}
for(const link of projectIndex.querySelectorAll('a[data-project]'))
  link.toggleAttribute('data-clipped',clipped.has(link.dataset.project));
function buildReverseSlip(print){
  const id=boardObjects[print.dataset.project];
  const source=id&&document.getElementById('back-'+id);
  if(!source)return null;
  const slip=document.createElement('span');slip.className='reverse-peek';
  const heading=source.content.querySelector('small');
  const caption=source.content.querySelector('p');
  const mark=source.content.querySelector('b,img');
  if(heading)slip.append(heading.cloneNode(true));
  if(mark){
    const copy=mark.cloneNode(true);
    // Template images keep their address as data until they are shown.
    if(copy.dataset.src)copy.src=copy.dataset.src;
    slip.append(copy);
  }
  if(caption)slip.append(document.createTextNode(caption.textContent));
  return slip;
}
function closeReverseSlips(except=null){
  for(const open of carousel.querySelectorAll('.print.reverse-open')){
    if(open===except)continue;
    open.classList.remove('reverse-open');
    if(!open.classList.contains('paper-held'))open.querySelector('.reverse-peek')?.remove();
  }
}
function toggleReverseSlip(print){
  if(print.classList.contains('reverse-open')){
    print.classList.remove('reverse-open');
    print.querySelector('.reverse-peek')?.remove();
    return false;
  }
  closeReverseSlips(print);
  if(!print.querySelector('.reverse-peek')){
    const slip=buildReverseSlip(print);
    if(!slip)return false;
    print.querySelector('.print-sheet').after(slip);
  }
  print.classList.add('reverse-open');
  return true;
}
document.addEventListener('desk-project-selected',event=>{if(Object.hasOwn(boardObjects,event.detail))lastProject=event.detail;});
document.addEventListener('press-paperclip',event=>{
  const project=Object.keys(boardObjects).find(key=>boardObjects[key]===event.detail);
  if(project)syncClip(project,!clipped.has(project));
});
const ledge=shop.querySelector('.ledge');
function markLap(print){
  let mark=ledge.querySelector('.paper-lap-tick');
  if(!mark){
    mark=document.createElement('i');mark.className='paper-lap-tick';
    mark.setAttribute('aria-hidden','true');ledge.append(mark);
  }
  const board=ledge.getBoundingClientRect(),paper=print.getBoundingClientRect();
  const fraction=(paper.x+paper.width/2-board.x)/board.width;
  mark.style.left=Math.max(2,Math.min(98,fraction*100))+'%';
  clearTimeout(lapTimer);
  lapTimer=setTimeout(()=>mark.remove(),1850);
}

function stopHover() {
  cancelAnimationFrame(hoverFrame);
  hoverFrame = 0;
}
function stopShelfMotion() {
  stopHover();
  cancelAnimationFrame(coastFrame);
  coastFrame = 0;
}
function startShelf() {
  // A wide shelf shows five prints at once. A second run gives Swiper room to
  // move paper around the back without exposing an empty end of the ledge.
  const track = carousel.querySelector(".swiper-wrapper");
  const shadow = new Image();
  shadow.src = '/assets/prints/paper-shadow.png';
  shadow.decode?.().then(() => carousel.classList.add('shadow-ready'), () => {});
  for (const slide of [...track.children]) track.append(slide.cloneNode(true));
  for(const project of clipped)syncClip(project,true);
  let blurTimer;
  let suppressShelfClick = false;
  let selectedSlide = null;
  let hold=null,lastCorner=0,screwGrip=null,screwAngle=0;
  let priorCornerPrint=null;
  let hoverSlide, hoverTime, pointerX, pointerY;
  function canHover() {
    const focus=document.activeElement;
    return !reducedMotion.matches&&!document.hidden&&!dialog.open&&!projectIndex.open&&
      !hold&&!coastFrame&&!shelf.animating&&
      !(carousel.contains(focus)&&focus.matches(':focus-visible'));
  }
  function updateSelection(instance){
    const previous=instance.activeIndex;
    instance.updateActiveIndex();
    if(instance.activeIndex!==previous)instance.updateSlidesClasses();
  }
  function centerHoveredPrint(now) {
    if(!canHover())return stopHover();
    const position=shelf.slidesGrid[shelf.slides.indexOf(hoverSlide)];
    if(!Number.isFinite(position))return stopHover();
    const remaining=-position-shelf.translate;
    const dt=Math.min(45,Math.max(0,now-hoverTime));
    hoverTime=now;
    const step=Math.min(Math.abs(remaining)*(1-Math.exp(-dt/135)),dt*3.2);
    const arrived=Math.abs(remaining)<1.2;
    shelf.setTranslate(arrived?-position:shelf.translate+Math.sign(remaining)*step);
    updateSelection(shelf);
    if(arrived){
      shelf.loopFix({direction:remaining<0?'next':'prev',byMousewheel:true});
      shelf.updateActiveIndex();
      shelf.updateSlidesClasses();
      stopHover();
    }else hoverFrame=requestAnimationFrame(centerHoveredPrint);
  }
  carousel.addEventListener('pointermove',event=>{
    if(event.pointerType!=='mouse'||event.buttons||!canHover())return;
    if(pointerX!==undefined&&Math.hypot(event.clientX-pointerX,event.clientY-pointerY)<3)return;
    pointerX=event.clientX;pointerY=event.clientY;
    const slide=event.target.closest('.print')?.closest('.swiper-slide');
    if(!slide)return stopHover();
    if(hoverFrame&&slide===hoverSlide)return;
    stopHover();
    if(Math.abs(shelf.translate+shelf.slidesGrid[shelf.slides.indexOf(slide)])<1.2)return;
    hoverSlide=slide;hoverTime=performance.now();
    hoverFrame=requestAnimationFrame(centerHoveredPrint);
  });
  carousel.addEventListener('pointerleave',()=>{
    stopHover();
    pointerX=pointerY=undefined;
  });
  carousel.addEventListener('wheel',stopHover,{passive:true});
  window.addEventListener('blur',stopHover);
  const screw=document.createElement('i');
  screw.className='shelf-screw';screw.setAttribute('aria-hidden','true');
  const washer=document.createElement('i');
  washer.className='shelf-washer';washer.hidden=true;washer.textContent='shelf installed as requested';
  ledge.append(washer,screw);
  screw.addEventListener('pointerdown',event=>{
    if(event.button!==0||!event.isPrimary)return;
    const rect=screw.getBoundingClientRect();
    screwGrip={id:event.pointerId,x:rect.x+rect.width/2,y:rect.y+rect.height/2,startX:event.clientX,startY:event.clientY,initial:screwAngle};
    screw.setPointerCapture(event.pointerId);
  });
  screw.addEventListener('pointermove',event=>{
    if(screwGrip?.id!==event.pointerId||!event.buttons)return;
    const {x,y,startX,startY,initial}=screwGrip;
    const turn=Math.atan2(event.clientY-y,event.clientX-x)-Math.atan2(startY-y,startX-x);
    const change=Math.abs(event.clientX-startX)<3&&Math.abs(event.clientY-startY)<3?0:turn;
    screwAngle=initial+change;
    screw.style.setProperty('--turned',screwAngle+'rad');
    const raised=Math.max(0,Math.min(8,Math.abs(screwAngle)*3));
    screw.style.setProperty('--rise',raised+'px');
    if(Math.abs(screwAngle)>1.14)washer.hidden=false;
  });
  for(const event of ['pointerup','pointercancel'])screw.addEventListener(event,()=>{screwGrip=null;});
  carousel.addEventListener('pointerdown',event=>{
    stopHover();
    const print=event.target.closest('.print');
    if(!print||event.button!==0){closeReverseSlips();return;}
    const box=print.getBoundingClientRect();
    hold={print,x:event.clientX,y:event.clientY,id:event.pointerId,peek:false,corner:false,
      fold:event.clientX>box.right-36&&event.clientY<box.top+36,started:performance.now()};
    print.classList.add('paper-pressed');
    if(event.clientX<box.left+box.width*.14&&event.clientY<box.top+box.height*.16){
      hold.corner=true;
      const now=performance.now();
      if(now-lastCorner<400 && priorCornerPrint===print){
        syncClip(print.dataset.project,!clipped.has(print.dataset.project));
        suppressShelfClick=true;event.preventDefault();event.stopPropagation();hold=null;
      }
      lastCorner=now;priorCornerPrint=print;
    }
  },true);
  carousel.addEventListener('pointermove',event=>{
    if(!hold||hold.id!==event.pointerId||!event.buttons)return;
    const dx=event.clientX-hold.x,dy=event.clientY-hold.y;
    if(dy>-23||Math.abs(dx)>Math.abs(dy)*.6)return;
    hold.peek=true;suppressShelfClick=true;
    hold.print.classList.add('paper-held');
    hold.print.style.setProperty('--peek',Math.min(65,-dy*.6)+'deg');
    if(hold.print.querySelector('.reverse-peek'))return;
    const slip=buildReverseSlip(hold.print);
    if(slip)hold.print.querySelector('.print-sheet').after(slip);
  },true);
  function finishPeek(event){
    if(!hold)return;
    if(event.type==='pointerup'&&hold.corner&&hold.peek&&performance.now()-hold.started>430){
      const project=hold.print.dataset.project;
      syncClip(project,!clipped.has(project));
    }else if(event.type==='pointerup'&&hold.fold&&!hold.peek&&Math.hypot(event.clientX-hold.x,event.clientY-hold.y)<10){
      toggleReverseSlip(hold.print);
      suppressShelfClick=true;
    }
    hold.print.classList.remove('paper-held','paper-pressed');
    if(hold.peek&&!hold.print.classList.contains('reverse-open'))
      hold.print.querySelector('.reverse-peek')?.remove();
    hold=null;
  }
  for(const event of ['pointerup','pointercancel'])window.addEventListener(event,finishPeek);
  shop.addEventListener('pointerdown',event=>{if(!event.target.closest('.print'))closeReverseSlips();});
  function showMotion(duration) {
    if (!duration || reducedMotion.matches) return;
    carousel.classList.add("moving");
    clearTimeout(blurTimer);
    blurTimer = setTimeout(() => carousel.classList.remove("moving"), duration);
  }
  function coast(instance, event) {
    if (reducedMotion.matches || event.type.includes("cancel")) return;
    const samples = instance.touchEventsData.velocities;
    const last = samples.at(-1);
    if (!last || Date.now() - last.time > 100) return;
    const first = samples.find((sample) => last.time - sample.time <= 100);
    if (first.time === last.time) return;
    let speed = (last.position - first.position) / (last.time - first.time);
    speed = Math.max(-5, Math.min(5, speed));
    if (Math.abs(speed) < 0.08) return;
    const direction = speed < 0 ? "next" : "prev";
    let previous = performance.now(), checkedSlide=null;

    // Move the same looping track that the finger dragged. A single CSS
    // transition would hit the end of the physical slides during a long fling.
    function glide(now) {
      const decay = Math.exp(-Math.min(now - previous, 64) / 380);
      previous = now;
      instance.setTranslate(instance.translate + speed * 380 * (1 - decay));
      speed *= decay;
      updateSelection(instance);
      if(instance.slides[instance.activeIndex]!==checkedSlide){
        instance.loopFix({ direction, byMousewheel: true });
        instance.updateActiveIndex();
        instance.updateSlidesClasses();
        checkedSlide=instance.slides[instance.activeIndex];
      }
      if (Math.abs(speed) > 0.4) showMotion(75);
      coastFrame = Math.abs(speed) > 0.025 ? requestAnimationFrame(glide) : 0;
    }
    coastFrame = requestAnimationFrame(glide);
  }
  shelf = new Swiper(carousel, {
    effect: "coverflow",
    grabCursor: true,
    touchEventsTarget: "container",
    centeredSlides: true,
    slidesPerView: "auto",
    initialSlide: prints.findIndex(
      (print) => print.dataset.project === "flyover",
    ),
    loop: true,
    freeMode: {
      enabled: true,
      momentum: false,
      sticky: false,
    },
    mousewheel: {
      enabled: true,
      forceToAxis: true,
      eventsTarget: ".display-case",
    },
    a11y: { scrollOnFocus: false, slideLabelMessage: "" },
    spaceBetween: 0,
    breakpoints: { 900: { spaceBetween: 28 } },
    speed: reducedMotion.matches ? 0 : 380,
    coverflowEffect: {
      rotate: 13,
      stretch: -2,
      depth: 68,
      modifier: 1,
      slideShadows: false,
    },
    on: {
      touchStart(instance) {
        suppressShelfClick = Boolean(coastFrame);
        stopShelfMotion();
        instance.touchEventsData.velocities.length = 0;
      },
      beforeTransitionStart: stopShelfMotion,
      sliderMove() {
        showMotion(75);
      },
      scroll(instance) {
        stopShelfMotion();
        // Free scrolling can move slides around the loop after the wheel
        // module has already chosen a center print. Read its final position.
        updateSelection(instance);
        showMotion(70);
      },
      setTransition(instance, duration) {
        if (instance.initialized) showMotion(Math.min(duration * 0.55, 320));
      },
      sliderFirstMove() {
        suppressShelfClick = true;
        carousel.classList.add("handling");
      },
      touchEnd(instance, event) {
        if (carousel.classList.contains("handling")) {
          carousel.classList.remove("handling");
          coast(instance, event);
        }
      },
      slideChange(instance) {
        const print = prints[instance.realIndex % prints.length];
        const key = print.dataset.project;
        const activeSlide = instance.slides[instance.activeIndex];
        if (activeSlide === selectedSlide) return;
        closeReverseSlips();
        selectedSlide = activeSlide;
        const index=instance.realIndex%prints.length;
        if(lapStart===null)lapStart=index;
        if(previousSelection!==null){
          let step=(index-previousSelection+prints.length)%prints.length;
          if(step>prints.length/2)step-=prints.length;
          shelfDistance+=step;
          if(index===lapStart&&Math.abs(shelfDistance)>=prints.length){
            markLap(activeSlide.querySelector('.print'));
            shelfDistance=0;
          }
        }
        previousSelection=index;
        activeSlide.removeAttribute("aria-hidden");
        if (!carousel.classList.contains('handling') && carousel.contains(document.activeElement) && document.activeElement.matches(':focus-visible')) {
          activeSlide.querySelector(".print").focus({ preventScroll: true });
        }
        for (const [i, slide] of instance.slides.entries()) {
          const selected = i === instance.activeIndex;
          const hidden=String(!selected),tabIndex=selected ? "0" : "-1";
          if(slide.getAttribute("aria-hidden")!==hidden)slide.setAttribute("aria-hidden",hidden);
          const link=slide.querySelector(".print");
          if(link.getAttribute("tabindex")!==tabIndex)link.setAttribute("tabindex",tabIndex);
        }
        shop.dataset.selection = key;
        for (const link of projectIndex.querySelectorAll("a[data-project]")) {
          if (link.dataset.project === key)
            link.setAttribute("aria-current", "true");
          else link.removeAttribute("aria-current");
        }
        openButton.dataset.project = key;
        openButton.href = "#" + key;
        openButton.textContent = (typeof dialog.showModal === "function" &&
          document.querySelector(".workbench.desk-ready") && deskActions[key]) || actions[key];
        document.querySelector("#shelf-status").textContent =
          print.querySelector("strong").textContent;
      },
    },
  });
  shop.querySelector('.shelf-controls').hidden = false;
  // Consume the click generated on release after a drag or a tap that stops a glide.
  carousel.addEventListener("click", (event) => {
    if (suppressShelfClick && event.detail > 0) {
      event.preventDefault();
      event.stopPropagation();
      suppressShelfClick = false;
    }
  }, true);
  reducedMotion.addEventListener("change", () => {
    stopShelfMotion();
    shelf.params.speed = reducedMotion.matches ? 0 : 380;
  });
  document.addEventListener("visibilitychange", stopShelfMotion);
  function stepPrint(direction) {
    stopShelfMotion();
    const total = shelf.slides.length;
    shelf.slideToLoop((shelf.realIndex + direction + total) % total);
  }
  document
    .querySelector("#prev")
    .addEventListener("click", () => stepPrint(-1));
  document
    .querySelector("#next")
    .addEventListener("click", () => stepPrint(1));
  document.querySelector(".shop").addEventListener("keydown", (event) => {
    if (projectIndex.open || event.altKey || event.ctrlKey || event.metaKey)
      return;
    if ((event.key === "r" || event.key === "R") && event.target.classList.contains("print")) {
      event.preventDefault();
      toggleReverseSlip(event.target);
      return;
    }
    if (event.key === "Escape" && carousel.querySelector(".print.reverse-open")) {
      event.preventDefault();
      closeReverseSlips();
      return;
    }
    if (event.shiftKey || !["ArrowLeft", "ArrowRight"].includes(event.key))
      return;
    event.preventDefault();
    stepPrint(event.key === "ArrowLeft" ? -1 : 1);
    if (event.target.classList.contains("print"))
      shelf.slides[shelf.activeIndex]
        .querySelector(".print")
        .focus({ preventScroll: true });
  });
}
function showShelf() {
  if (document.documentElement.dataset.view === "desk") return;
  if (!window.Swiper) {
    if (!requestedShelf) {
      requestedShelf = true;
      const script = document.createElement('script');
      script.src = document.querySelector('script[data-swiper-src]').dataset.swiperSrc;
      script.addEventListener('load', showShelf, {once: true});
      document.head.append(script);
    }
    return;
  }
  if (shelf) shelf.update();
  else startShelf();
  const project = activeArticle?.id || lastProject;
  const i = prints.findIndex(print => print.dataset.project === project);
  if (i >= 0) shelf.slideToLoop(i, 0);
}
showShelf();
document.addEventListener("portfolio-view", () => {
  stopShelfMotion();
  showShelf();
});

function loadArticleMedia(article) {
  for (const media of article.querySelectorAll('audio[data-src]')) {
    media.src = media.dataset.src;
    media.hidden = false;
    delete media.dataset.src;
  }
}
function updateReaderScrollPadding() {
  if (dialog.open) {
    // Native hash navigation and focused elements must clear the sticky controls.
    dialog.style.scrollPaddingTop = dialog.querySelector('.modal-top').offsetHeight + 'px';
  }
}
// The reader opens out of whatever was picked up and closes back toward it.
function aimReader() {
  const from = opener?.getBoundingClientRect();
  const x = from ? from.x + from.width / 2 : innerWidth / 2, y = from ? from.y + from.height / 2 : innerHeight / 2;
  dialog.style.transformOrigin = (Math.max(0, Math.min(innerWidth, x)) - dialog.offsetLeft) + "px "
    + (Math.max(0, Math.min(innerHeight, y)) - dialog.offsetTop) + "px";
}
function displayFromHash() {
  returningToShelf = false;
  const article = articles.get(location.hash.slice(1));
  if (!article) {
    if (dialog.open) dialog.close();
    return;
  }
  const deskRecording = document.querySelector('#desk-audio');
  if (deskRecording && !deskRecording.paused) deskRecording.pause();
  if (activeArticle === article && dialog.open) return;
  closeReverseSlips();
  stopShelfMotion();
  const turning = dialog.open;
  if (activeArticle) {
    activeArticle.querySelector("audio")?.pause();
    catalog.append(activeArticle);
  }
  activeArticle = article;
  lastProject=article.id;
  const print = prints.find((link) => link.dataset.project === article.id);
  const index = prints.indexOf(print);
  if (shelf && shelf.realIndex % prints.length !== index) {
    // Pick the nearest occurrence, including when the reader crosses the seam.
    let offset = index - (shelf.realIndex % prints.length);
    if (Math.abs(offset) > prints.length / 2)
      offset -= Math.sign(offset) * prints.length;
    const total = shelf.slides.length;
    shelf.slideToLoop((shelf.realIndex + offset + total) % total, 0);
  }
  document.querySelector("#print-position").textContent =
    index + 1 + " / " + prints.length;
  const website=article.querySelector(".project-site");
  const mobileLink=document.querySelector("#reader-site");
  mobileLink.href=website.href;
  mobileLink.firstElementChild.textContent=website.firstChild.textContent.trim();
  const paperColor=getComputedStyle(print).getPropertyValue('--stock').trim();
  dialog.style.setProperty('--reader-stock',paperColor||'#f7e9d3');
  document.querySelector("#close-dialog").textContent = opener?.closest("#journal") ? "Back to journal"
    : opener?.closest("#studio, .desk-guide-toggle") ? "Back to desk" : "Back to shelf";
  loadArticleMedia(article);
  const recording = article.querySelector("audio");
  if (recording){
    recording.preload = "metadata";
    const requested=new URLSearchParams(location.search).get('t');
    const input=recording.dataset.deskCue??requested;
    if(input!==null&&Number.isFinite(Number(input))){
      const cue=Math.max(0,Math.min(85,Number(input)));
      const align=()=>{recording.currentTime=Math.min(recording.duration,cue);};
      if(recording.readyState)align();
      else recording.addEventListener('loadedmetadata',align,{once:true});
      delete recording.dataset.deskCue;
    }
  }
  const art = print.querySelector("img").cloneNode();
  // Beside the article the 4:5 print covers up to 222px across or
  // (90dvh - 62px) down. On phones the return link reuses the shelf image.
  art.sizes = "(width > 680px) max(222px, 72dvh - 49px), " + art.sizes;
  art.className = "detail-art";
  slot.replaceChildren(art, article);
  let deskReturn=article.querySelector('.reader-return');
  if(!opener && !deskReturn){
    deskReturn=document.createElement('a');
    deskReturn.className='reader-return inline-link';
    deskReturn.href='/#studio';
    const thumbnail=art.cloneNode();thumbnail.className='';thumbnail.alt='';
    deskReturn.append(thumbnail,'Find this on the desk');
    deskReturn.addEventListener('click',()=>{
      const prop=boardObjects[article.id];
      try{sessionStorage.setItem('desk-return',prop);}catch{}
      requestAnimationFrame(()=>document.dispatchEvent(new CustomEvent('desk-return-target',{detail:prop})));
    });
    article.querySelector('.detail-heading').append(deskReturn);
  }
  dialog.setAttribute("aria-labelledby", article.id + "-title");
  if (!dialog.open) {
    dialog.showModal();
    aimReader();
  }
  updateReaderScrollPadding();
  document.body.classList.add("modal-open");
  dialog.scrollTop = 0;
  if (!turning || !dialog.contains(document.activeElement))
    document.querySelector("#close-dialog").focus({ preventScroll: true });
  if (turning && !reducedMotion.matches) {
    slot.animate(
      [
        { opacity: 0.3, transform: "translateX(" + turnedBy * 28 + "px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 220, easing: "cubic-bezier(.2,.8,.3,1)" },
    );
  }
  turnedBy = 0;
}
function returnToShelf() {
  // Repeated Escape/clicks must not walk past our own history entry.
  if (returningToShelf) return;
  returningToShelf = true;
  if (history.state?.fromShelf) history.back();
  else {
    history.replaceState(
      null,
      "",
      "/boring/" + location.search,
    );
    window.dispatchEvent(new Event("hashchange"));
  }
}
if (typeof dialog.showModal === "function") {
  document.body.classList.add("enhanced");
  if (typeof ResizeObserver === 'function')
    new ResizeObserver(updateReaderScrollPadding).observe(dialog.querySelector('.modal-top'));
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[data-project]");
    if (
      !link || event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    )
      return;
    event.preventDefault();
    const desk = document.querySelector(".workbench.desk-ready");
    if (link === openButton && desk && deskPanels[link.dataset.project]) {
      desk.dispatchEvent(new CustomEvent("open-from-shelf", {detail: deskPanels[link.dataset.project]}));
      return;
    }
    opener = projectIndex.contains(link)
      ? projectIndex.querySelector("summary")
      : link.closest('#desk-guide') ? document.querySelector('.desk-guide-toggle')
      : link.dataset.originObject ? document.querySelector('[data-object="'+link.dataset.originObject+'"]') : link;
    projectIndex.open = false;
    const id = link.dataset.project;
    history.pushState({ fromShelf: true, view: document.documentElement.dataset.view }, "", "#" + id);
    displayFromHash();
  });
  let printReaderState = null;
  window.addEventListener('beforeprint', () => {
    if (!dialog.open || printReaderState) return;
    printReaderState = { focus: document.activeElement, scrollTop: dialog.scrollTop };
    // Top-layer dialogs can be clipped or painted blank by PDF renderers.
    // Use the same live article in normal document flow while printing.
    dialog.close();
    dialog.show();
  });
  window.addEventListener('afterprint', () => {
    if (!printReaderState) return;
    const state = printReaderState;
    printReaderState = null;
    dialog.close();
    dialog.showModal();
    state.focus?.focus({ preventScroll: true });
    dialog.scrollTop = state.scrollTop;
  });
  dialog.addEventListener("close", () => {
    // A new hash can reopen the reader before the queued close event fires.
    if (dialog.open) return;
    // Turning pages may have moved on to another print. Go back down toward that one.
    aimReader();
    if (activeArticle) {
      const article = activeArticle;
      activeArticle = null;
      article.querySelector("audio")?.pause();
      const putBack = () => { if (article !== activeArticle) catalog.append(article); };
      // Leave the words on the sheet while it goes back down.
      const leaving = dialog.getAnimations?.() || [];
      if (leaving.length) Promise.allSettled(leaving.map(motion => motion.finished)).then(putBack);
      else putBack();
    }
    document.body.classList.remove("modal-open");
    const focusTarget =
      opener?.classList.contains("print") && shelf
        ? shelf.slides[shelf.activeIndex].querySelector(".print")
        : opener || openButton;
    // Closing a modal already restores focus synchronously in some browsers.
    // The queued close event must not undo a Tab the visitor has pressed since.
    const focused=document.activeElement;
    if(focused===document.body||focused===opener||dialog.contains(focused))
      focusTarget.focus({ preventScroll: true });
  });
  function turnPrint(direction) {
    const current = prints.findIndex(
      (print) => print.dataset.project === activeArticle.id,
    );
    const next = prints[(current + direction + prints.length) % prints.length];
    if (opener?.classList.contains("print")) opener = next;
    turnedBy = direction;
    history.replaceState(history.state, "", "#" + next.dataset.project);
    displayFromHash();
  }
  document
    .querySelector("#previous-detail")
    .addEventListener("click", () => turnPrint(-1));
  document
    .querySelector("#next-detail")
    .addEventListener("click", () => turnPrint(1));
  dialog.addEventListener("keydown", (event) => {
    if (
      !["ArrowLeft", "ArrowRight"].includes(event.key) ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.target.closest("input, audio, .toy")
    )
      return;
    event.preventDefault();
    turnPrint(event.key === "ArrowLeft" ? -1 : 1);
  });
  // A sideways swipe turns the page. The sheet leans after the finger, and the browser keeps
  // vertical scrolling, pinching and anything that scrolls or slides by itself.
  let swipe = null;
  function takesDrag(target) {
    if (target.closest("input, audio, select, button, textarea, .toy, .spectrum, .numberline-strips")) return true;
    for (let part = target; part && part !== slot; part = part.parentElement) {
      const { touchAction, overflowX } = getComputedStyle(part);
      if (touchAction && touchAction !== "auto") return true;
      if (/auto|scroll/.test(overflowX) && part.scrollWidth > part.clientWidth + 1) return true;
    }
    return false;
  }
  function endSwipe(event) {
    if (swipe?.id !== event.pointerId) return;
    const { dx, time } = swipe;
    swipe = null;
    const far = Math.abs(dx) > Math.min(110, dialog.clientWidth * .28);
    const quick = Math.abs(dx) > 36 && event.timeStamp - time < 260;
    slot.style.transform = "";
    if (event.type === "pointerup" && (far || quick)) turnPrint(dx < 0 ? 1 : -1);
    else if (dx && !reducedMotion.matches) slot.animate(
      [{ transform: "translateX(" + dx * .3 + "px)" }, { transform: "none" }], { duration: 160, easing: "ease-out" });
  }
  slot.addEventListener("pointerdown", (event) => {
    swipe = event.pointerType !== "mouse" && event.isPrimary && !takesDrag(event.target)
      ? { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, time: event.timeStamp } : null;
  });
  slot.addEventListener("pointermove", (event) => {
    if (swipe?.id !== event.pointerId) return;
    const dx = event.clientX - swipe.x, dy = event.clientY - swipe.y;
    if (!swipe.dx && Math.hypot(dx, dy) < 10) return;
    if (!swipe.dx && Math.abs(dx) < Math.abs(dy) * 1.4) { swipe = null; return; }
    swipe.dx = dx || 1;
    if (!reducedMotion.matches) slot.style.transform = "translateX(" + dx * .3 + "px)";
  });
  for (const type of ["pointerup", "pointercancel"]) window.addEventListener(type, endSwipe);
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    returnToShelf();
  });
  document
    .querySelector("#close-dialog")
    .addEventListener("click", returnToShelf);
  window.addEventListener("popstate", displayFromHash);
  window.addEventListener("hashchange", displayFromHash);
  displayFromHash();
}
// Older browsers without modal support still read ordinary inline articles.
if (!document.body.classList.contains('enhanced')) {
  for (const article of articles.values()) loadArticleMedia(article);
}
document.addEventListener("click", (event) => {
  if (!projectIndex.contains(event.target)) projectIndex.open = false;
});
projectIndex.addEventListener("toggle", () => {
  if (projectIndex.open && matchMedia("(max-width: 680px)").matches) {
    projectIndex.querySelector("ul").scrollIntoView({block:"nearest", behavior:"instant"});
  }
});
projectIndex.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    projectIndex.open = false;
    projectIndex.querySelector("summary").focus();
  }
});
const audio = document.querySelector("#recording");
const head = document.querySelector(".playhead");
const seek = document.querySelector("#spectrum-seek");
const hint = document.querySelector(".seek-hint");
const timestamp = (time) =>
  Math.floor(time / 60) + ":" + String(Math.floor(time % 60)).padStart(2, "0");
const audioCues = document.querySelector('.audio-cues');
const audioStatus = document.querySelector('#audio-status');
audioCues.hidden = false;
let audioCueRequest = 0;
for (const cue of audioCues.querySelectorAll('button')) {
  cue.addEventListener('click', async () => {
    audioStatus.hidden = true;
    try {
      const requestedTime = Number(cue.dataset.audioCue);
      const request = ++audioCueRequest;
      const seekWhenReady = () => {
        if (request === audioCueRequest) audio.currentTime = requestedTime;
      };
      // A first click may precede metadata; do not let media initialization
      // discard the requested offset. Play now to preserve user activation.
      if (audio.readyState === 0)
        audio.addEventListener('loadedmetadata', seekWhenReady, { once: true });
      else seekWhenReady();
      await audio.play();
    } catch (error) {
      // Closing the reader or pausing cancels playback intentionally.
      if (error?.name === 'AbortError') return;
      audioStatus.hidden = false;
      audioStatus.textContent = 'The recording could not start. Try the audio player below.';
    }
  });
}
let seekableCopy = null;
function enableSeeking() {
  const ranges = audio.seekable;
  if (
    !Number.isFinite(audio.duration) ||
    !ranges.length ||
    ranges.end(ranges.length - 1) <= 0
  )
    return;
  seek.max = audio.duration;
  seek.hidden = false;
  seek.closest(".spectrum").classList.add("is-seekable");
  seek.setAttribute("aria-valuetext", timestamp(audio.currentTime));
}
audio.addEventListener("loadedmetadata", enableSeeking);
audio.addEventListener("canplay", async () => {
  enableSeeking();
  if (!seek.hidden || seekableCopy || !audio.paused) return;
  // A basic static preview server may send the MP3 without byte-range support.
  // In that case a local blob lets the browser seek the same complete recording.
  seekableCopy = fetch(audio.currentSrc)
    .then((response) => (response.ok ? response.blob() : null))
    .then((blob) => {
      if (blob && audio.paused) audio.src = URL.createObjectURL(blob);
    })
    .catch(() => {});
  await seekableCopy;
});
audio.addEventListener("timeupdate", () => {
  head.hidden = !audio.duration || audio.currentTime === 0;
  head.style.left =
    Math.min(99.8, (100 * audio.currentTime) / (audio.duration || 1)) + "%";
  seek.value = audio.currentTime;
  seek.setAttribute("aria-valuetext", timestamp(audio.currentTime));
});
function showSeekTime(fraction) {
  hint.textContent = timestamp(fraction * Number(seek.max));
  hint.style.left = "clamp(24px," + fraction * 100 + "%, calc(100% - 24px))";
}
seek.addEventListener("pointermove", (event) => {
  const rect = seek.getBoundingClientRect();
  showSeekTime(
    Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
  );
});
seek.addEventListener("focus", () =>
  showSeekTime(seek.valueAsNumber / Number(seek.max)),
);
seek.addEventListener("input", () => {
  audio.currentTime = seek.valueAsNumber;
  showSeekTime(seek.valueAsNumber / Number(seek.max));
});

document.querySelector("#factor-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.querySelector("#composite");
  const value = input.valueAsNumber;
  if (!input.checkValidity() || !Number.isSafeInteger(value)) {
    input.reportValidity();
    return;
  }
  let remainder = value;
  const factors = [];
  const steps = [];
  const trialDivisors=[];
  const ledger = document.querySelector('#factor-steps');
  ledger.replaceChildren();
  for (let divisor = 2; divisor * divisor <= remainder; divisor++) {
    if(trialDivisors.length<3)trialDivisors.push([remainder,divisor,remainder%divisor]);
    while (remainder % divisor === 0) {
      factors.push(divisor);
      steps.push([remainder, divisor, remainder / divisor]);
      remainder /= divisor;
    }
  }
  if (remainder > 1) factors.push(remainder);
  for (const [before, divisor, after] of steps) {
    const row = document.createElement('li');
    for (const [tag, value] of [['span', before], ['span', `÷ ${divisor} →`], ['strong', after]]) {
      const cell = document.createElement(tag);
      cell.textContent = value;
      row.append(cell);
    }
    ledger.append(row);
  }
  document.querySelector('#factor-ending').textContent =
    factors.length === 1 ? `${value} is already prime.` :
    remainder > 1 ? `${remainder} is prime, so it is the last factor.` : 'Nothing left to split.';
  const trialNote=document.querySelector('[data-factor-attempts]');
  if(trialNote)trialNote.remove();
  document.querySelector("#factors").dataset.attempts=trialDivisors.map(([n,d,rem])=>n+' ÷ '+d+' leaves '+rem).join(' · ');
  document.querySelector("#factors").value =
    factors.length === 1
      ? value + " is prime."
      : value + " = " + factors.join(" × ");
});
document.querySelector('#factors').addEventListener('dblclick',event=>{
  const field=event.currentTarget;
  if(!field.dataset.attempts)return;
  let note=document.querySelector('[data-factor-attempts]');
  if(note){note.remove();return;}
  note=document.createElement('small');note.dataset.factorAttempts='';note.className='found-paper';
  note.textContent=field.dataset.attempts;
  const first=document.querySelector('#factor-steps li');
  const [left,divisor,right]=first?[...first.children].map(element=>element.textContent):[];
  if(left&&divisor&&right){
    const circle=document.createElement('strong');circle.className='factor-pair-circle';
    circle.textContent=divisor.replace(/[^0-9]/g,'')+' × '+right+' = '+left;
    note.append(document.createTextNode(' '),circle);
  }
  const source=document.createElement('a');source.href='/projects/integer-factoring/#lean-verification';
  source.textContent='Lean statement';note.append(document.createTextNode(' '),source);
  field.after(note);
});
// One PHT entry in the Hack CPU starts at 01. It saturates at either end.
let counter = 1;
const predictions = [
  "Strongly predicts not taken.",
  "Weakly predicts not taken.",
  "Weakly predicts taken.",
  "Strongly predicts taken.",
];
const track = document.querySelector(".counter-track");
track.style.setProperty("--state", counter);
for (const button of document.querySelectorAll("[data-taken]")) {
  button.addEventListener("click", () => {
    const taken = button.dataset.taken === "true";
    const predictedTaken = counter >= 2;
    document.querySelector("#prediction-result").textContent =
      "Predicted " + (predictedTaken ? "taken" : "not taken") +
      "; actual jump " + (taken ? "taken" : "not taken") +
      ". " + (predictedTaken === taken ? "Correct." : "Missed this one.");
    counter = Math.max(0, Math.min(3, counter + (taken ? 1 : -1)));
    track.style.setProperty("--state", counter);
    document.querySelector("#forecast").textContent =
      counter.toString(2).padStart(2, "0") + " · " + predictions[counter];
  });
}

document.querySelector("#reset-predictor").addEventListener("click", () => {
  counter = 1;
  track.style.setProperty("--state", counter);
  document.querySelector("#forecast").textContent = "01 · " + predictions[counter];
  document.querySelector("#prediction-result").textContent =
    "Reset to 01.";
});

const board = document.querySelector("#rook-board");
const squares = ["A3", "B3", "C3", "A2", "B2", "C2", "A1", "B1", "C1"];
function placeRook(position) {
  const neighbors = [];
  for (const button of board.children) {
    const square = button.textContent;
    const reachable =
      square !== position &&
      (position[0] === square[0] || position[1] === square[1]);
    if (reachable) neighbors.push(square);
    button.classList.toggle("neighbor", reachable);
    button.setAttribute("aria-pressed", String(square === position));
  }
  document.querySelector("#rook-caption").value =
    "From " + position + " → " + neighbors.join(", ");
  board.dispatchEvent(new Event("rook-change"));
}
for (const square of squares) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = square;
  button.addEventListener("click", () => placeRook(square));
  board.append(button);
}
function compareRooks(first, second) {
  const shared = [];
  for (const button of board.children) {
    const square = button.textContent;
    const selected = square === first || square === second;
    const common = !selected && [first, second].every(position =>
      position[0] === square[0] || position[1] === square[1]);
    button.classList.toggle('neighbor', common);
    button.setAttribute('aria-pressed', String(selected));
    if (common) shared.push(square);
  }
  const adjacent = first[0] === second[0] || first[1] === second[1];
  document.querySelector('#rook-caption').value =
    `${first} + ${second} · ${adjacent ? 'Adjacent' : 'Nonadjacent'} · ` +
    `${shared.length} shared neighbor${shared.length === 1 ? '' : 's'}: ${shared.join(', ')}.`;
  board.dispatchEvent(new Event("rook-change"));
}
for (const button of document.querySelectorAll('[data-rook-pair]')) {
  button.addEventListener('click', () => compareRooks(...button.dataset.rookPair.split(',')));
}
placeRook("B2");

// Distinct ranks and descending collection order from the three-player War proof.
const initialHands = [
  [15, 7, 16, 8, 1, 22, 17, 9],
  [10, 2, 23, 18, 11, 19, 12, 3],
  [4, 20, 13, 5, 21, 14, 6],
];
const startingDeal = JSON.stringify(initialHands);
let hands = initialHands.map((hand) => [...hand]);
let turn = 0;
const cards = [...document.querySelectorAll(".war-hands b")];
const report = document.querySelector("#war-report");
function dealTurn() {
  const exposed = hands.map((hand) => hand.shift());
  const winner = exposed.indexOf(Math.max(...exposed));
  hands[winner].push(...exposed.sort((a, b) => b - a));
  turn++;
  return "ABC"[winner];
}
// Trace the same deterministic deal, independently of the visitor's current turn.
const cycleHands = initialHands.map(hand => [...hand]);
const cycleCounts = [cycleHands.map(hand => hand.length)];
for (let step = 0; step < 90; step++) {
  const exposed = cycleHands.map(hand => hand.shift());
  const winner = exposed.indexOf(Math.max(...exposed));
  cycleHands[winner].push(...exposed.sort((a,b) => b-a));
  cycleCounts.push(cycleHands.map(hand => hand.length));
}
for (let player = 0; player < 3; player++) {
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
  line.setAttribute('points', cycleCounts.map((counts, step) =>
    `${30 + step * 428 / 90},${108 - counts[player] * 7.5}`).join(' '));
  document.querySelector('#war-lines').append(line);
}
document.querySelector('.war-cycle').hidden = false;
const turnSlider = document.querySelector('#war-turn');
function inspectWarTurn(requested) {
  hands = initialHands.map(hand => [...hand]);
  turn = 0;
  let winner;
  while (turn < requested) winner = dealTurn();
  showDeal(winner);
}
turnSlider.addEventListener('input', () => inspectWarTurn(Number(turnSlider.value)));
for (const [id, requested] of [['war-compare-six', 6], ['war-compare-ninety', 90]]) {
  document.getElementById(id).addEventListener('click', () => inspectWarTurn(requested));
}
document.querySelector('.war-queue-tools').hidden = false;
function compareWarQueues() {
  const exact = JSON.stringify(hands) === startingDeal;
  const sameSizes = hands.every((hand,i) => hand.length === initialHands[i].length);
  return exact ? (turn ? 'Every card is back in its starting position. The full deal repeats.' : 'Starting deal: every position matches.')
    : sameSizes ? 'The hand sizes match the start, but the card order does not. This is not a repeated deal.'
    : 'The hand sizes and card order differ from the start.';
}
function showDeal(winner) {
  const cycleTurn = turn > 0 && turn % 90 === 0 ? 90 : turn % 90;
  turnSlider.value = cycleTurn;
  document.querySelector('#war-turn-label').textContent = cycleTurn;
  const x = 30 + cycleTurn * 428 / 90;
  document.querySelector('#war-cursor').setAttribute('d', `M${x} 14V113`);
  const queues = document.querySelector("#war-queues");
  queues.replaceChildren();
  document.querySelector('#war-queue-comparison').textContent = compareWarQueues();
  hands.forEach((hand, i) => {
    const player = 'ABC'[i];
    const group = document.createElement('section');
    group.className = 'war-queue-hand'; group.dataset.warPlayer = player;
    group.setAttribute('aria-label', `Player ${player} hand comparison`);
    const heading = document.createElement('h4');
    heading.textContent = `Player ${player} · ${hand.length} cards`;
    const direction = document.createElement('p'); direction.className = 'war-queue-direction';
    direction.textContent = 'Start above · Current below';
    const pairs = document.createElement('div'); pairs.className = 'war-queue-pairs';
    for(let position=0; position<Math.max(initialHands[i].length,hand.length); position++) {
      const original=initialHands[i][position], current=hand[position];
      const pair=document.createElement('div'); pair.className='war-queue-position';
      pair.dataset.position=position+1; pair.setAttribute('role','group');
      pair.setAttribute('aria-label',`Position ${position+1}`);
      const number=document.createElement('small');number.textContent=position+1;number.setAttribute('aria-hidden','true');
      pair.append(number);
      for(const [name,value] of [['start',original],['current',current]]) {
        const token=document.createElement('span');token.className='war-queue-token';token.dataset.queue=name;
        token.textContent=value===undefined?'none':String(value);
        token.classList.toggle('is-empty',value===undefined);
        token.classList.toggle('is-different',name==='current' && current!==original);
        token.setAttribute('role','img');
        token.setAttribute('aria-label',`${name==='start'?'Start':'Current'}: ${value===undefined?'no card':value}${name==='current' && current!==original?', differs from start':''}`);
        pair.append(token);
      }
      pairs.append(pair);
    }
    group.append(heading,direction,pairs);queues.append(group);
  });
  cards.forEach((card, i) => {
    card.textContent = hands[i][0];
    if (turn && !reducedMotion.matches)
      card.animate(
        [
          { transform: "translateY(-4px)", opacity: 0.25 },
          { transform: "translateY(0)", opacity: 1 },
        ],
        { duration: 160, delay: i * 28, fill: "backwards", easing: "ease-out" },
      );
  });
  if (!turn) {
    report.value = "Starting deal. The next three cards are face up.";
  } else if (JSON.stringify(hands) === startingDeal) {
    report.value =
      "Turn " +
      turn +
      ". All three hands are back in their original order. The game repeats.";
  } else {
    report.value =
      "Turn " +
      turn +
      ". Player " +
      winner +
      " won. " + (hands.every((hand,i)=>hand.length===initialHands[i].length)
        ? "The hand sizes match the start, but the card order does not."
        : "The cards above are up next.");
  }
}
document
  .querySelector("#deal-war")
  .addEventListener("click", () => showDeal(dealTurn()));
document.querySelector("#repeat-war").addEventListener("click", () => {
  // This exact published deal returns in 90 turns. Compare the entire queues.
  let winner;
  for (let step = 0; step < 90; step++) {
    winner = dealTurn();
    if (JSON.stringify(hands) === startingDeal) break;
  }
  showDeal(winner);
});
document.querySelector("#reset-war").addEventListener("click", () => {
  hands = initialHands.map((hand) => [...hand]);
  turn = 0;
  showDeal();
});

showDeal();

// Ignore accents and layout whitespace, so “erdos” and multi-word searches
// work just as well as the printed titles.
const searchText = (text) => text.normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const searchBox = document.querySelector("#find-project");
const filterBar = document.querySelector(".catalogue-filters");
const entries = [...document.querySelectorAll(".catalogue-list li")];
const catalogueText = new Map(entries.map(entry => [
  entry, searchText([entry.dataset.category, entry.dataset.terms, entry.textContent].join(" ")),
]));
const more = document.querySelector("#more-projects");
const count = document.querySelector("#result-count");
let category = "All";
let expanded = false;
let filePage = 0;
const filesPerPage = 6;
const filePager = document.querySelector(".file-pager");
for (const tab of filterBar.children) {
  tab.dataset.count = tab.textContent === "All" ? entries.length
    : entries.filter(entry => entry.dataset.category === tab.textContent).length;
}
function filterCatalogue() {
  const query = searchText(searchBox.value);
  const terms = query.split(" ").filter(Boolean);
  const filtered = entries.filter(
    (entry) =>
      (category === "All" || entry.dataset.category === category) &&
      terms.every((term) => catalogueText.get(entry).includes(term)),
  );
  const compact = !expanded && !query && category === "All";
  const pages = Math.ceil(filtered.length / filesPerPage);
  filePage = Math.max(0, Math.min(filePage, pages - 1));
  const start = filePage * filesPerPage;
  const visible = new Set(compact ? filtered.slice(start, start + filesPerPage) : filtered);
  entries.forEach((entry) => {
    entry.hidden = !visible.has(entry);
  });
  count.textContent = compact
    ? (filePage ? (start + 1) + "–" + (start + visible.size) : visible.size) + " of " + filtered.length + " projects"
    : filtered.length + (filtered.length === 1 ? " project" : " projects");
  more.hidden = !!query || category !== "All" || filtered.length <= 6;
  more.textContent = expanded ? "Show fewer" : "Show all " + entries.length;
  more.setAttribute("aria-expanded", String(expanded));
  document.querySelector("#no-projects").hidden = filtered.length !== 0;
  filePager.hidden = !compact || pages < 2;
  document.querySelector("#file-page").textContent = (pages ? filePage + 1 : 0) + " / " + pages;
  document.querySelector("#file-prev").disabled = filePage === 0;
  document.querySelector("#file-next").disabled = filePage + 1 >= pages;
}
filePager.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button || button.disabled) return;
  filePage += button.id === "file-next" ? 1 : -1;
  filterCatalogue();
  const visible = entries.find(entry => !entry.hidden).querySelector("a");
  visible.focus({ preventScroll: true });
  document.querySelector(".catalogue-filters").scrollIntoView({block:"start"});
});
searchBox.closest("label").hidden = false;
filterBar.hidden = false;
filterBar.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  category = button.textContent;
  filePage = 0;
  expanded = false;
  for (const tab of filterBar.children)
    tab.setAttribute("aria-pressed", String(tab === button));
  filterCatalogue();
});
more.addEventListener("click", () => {
  const firstNewProject = !expanded
    ? (entries[(filePage + 1) * filesPerPage] || entries[0]).querySelector("a")
    : null;
  expanded = !expanded;
  filePage = 0;
  filterCatalogue();
  // Continue reading where the compact list ended instead of leaving keyboard
  // focus below all 25 newly revealed links.
  if (firstNewProject) {
    firstNewProject.focus({ preventScroll: true });
    firstNewProject.scrollIntoView({ block: "nearest" });
  }
  if (!expanded)
    document
      .querySelector("#catalogue-title")
      .scrollIntoView({ block: "start" });
});
document.querySelector("#clear-projects").addEventListener("click", () => {
  searchBox.value = "";
  category = "All";
  filePage = 0;
  expanded = false;
  for (const tab of filterBar.children)
    tab.setAttribute("aria-pressed", String(tab.textContent === category));
  filterCatalogue();
  searchBox.focus();
});
searchBox.addEventListener("input", () => {
  filePage = 0;
  filterCatalogue();
});
filterCatalogue();
