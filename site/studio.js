(() => {
  const studio = document.querySelector("#studio");
  const overview = studio.querySelector(".desk-overview");
  const rail = studio.querySelector(".desk-rail");
  const rooms = [...studio.querySelectorAll("[data-room]")];
  const workbench = studio.querySelector("#desk");
  const notebook = studio.querySelector("#about");
  const leaves = [...notebook.querySelectorAll("[data-leaf]")];
  const bookmarks = notebook.querySelector(".notebook-tabs");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const reader = studio.querySelector(".desk-reading");
  const stage = overview.querySelector(".desktop-picture");
  const objects = stage.querySelector(".desk-objects");
  const guide = document.querySelector("#desk-guide");
  const indexButton = document.querySelector(".desk-guide-toggle");
  const menuLinks = guide.querySelector(".desk-guide-links");
  for (const id of ["book", "file", "journal", "scope", "plane", "proof", "archive"]) {
    const object = objects.querySelector('[data-object="' + id + '"]');
    const link = document.createElement("a");
    link.href = object.getAttribute("href");
    if (object.dataset.project) link.dataset.project = object.dataset.project;
    link.dataset.item = id;
    link.textContent = object.textContent;
    menuLinks.append(link);
  }
  guide.addEventListener("click", event => {
    if (event.target.closest("a") && guide.hasAttribute("popover")) guide.hidePopover();
  });
  let sceneCanvas = stage.querySelector("canvas");
  const deskProgress = stage.querySelector(".desk-load-progress");
  const loadStatus = stage.querySelector(".desk-load-status");
  function setLoadStep(step) {
    deskProgress.value = step;
    loadStatus.style.setProperty("--load-fraction", String(deskProgress.position));
  }
  let opener = null;
  let returnY = null;
  const switcher=document.querySelector(".mode-switch");
  const page=document.documentElement;
  const modeAddress = view => (view === "shelf" ? "/boring/" : "/") + location.search;
  let sceneNearby=false, sceneStarted=false;
  function setView(view) {
    if (page.hasAttribute("data-paper")) view = "shelf";
    const changed=page.dataset.view!==view;
    page.dataset.view=view;
    const useMenu = view === "desk" && typeof guide.showPopover === "function";
    guide.toggleAttribute("popover", useMenu);
    indexButton.hidden = !useMenu;
    switcher.href = modeAddress(view === "desk" ? "shelf" : "desk");
    switcher.title = view === "desk" ? "Boring mode (project shelf)"
      : page.hasAttribute("data-paper") ? "Retry 3D desk" : "Back to the desk";
    switcher.setAttribute("aria-label",switcher.title);
    const back=rail.querySelector(".back-to-desk");
    back.hash=view==="desk" ? "#studio" : "#projects";
    back.querySelector("span").textContent=view==="desk" ? "Back" : "Back to shelf";
    if(changed){
      if(view==='shelf'){
        const audio=workbench.querySelector('audio');
        if(!audio.paused && audio.hasAttribute('data-desk-carry'))audio.pause();
      }
      document.dispatchEvent(new Event("portfolio-view"));
    }
  }
  setView(page.dataset.view||"desk");
  if (location.pathname === "/" && page.dataset.view === "shelf") {
    sceneCanvas?.remove();
    document.querySelector('link[href^="/pixelation.css"], style[data-desk-filter]')?.remove();
    const fragment=location.hash==="#projects" ? "" : location.hash;
    history.replaceState(history.state, "", modeAddress("shelf")+fragment);
  }
  const qualityButton=guide.querySelector('.desk-performance');
  const voiceButton=guide.querySelector('.desk-voice');
  let performanceMode=false, software=false, setPerformanceMode, soundMode='unset', deskSound=null, soundLoading=null;
  try{performanceMode=localStorage.getItem('desk-performance-mode')==='on';}catch{}
  try{
    const savedSound=localStorage.getItem('desk-sound-mode');
    if(savedSound==='on'||savedSound==='off')soundMode=savedSound;
  }catch{}
  qualityButton.setAttribute('aria-pressed',String(performanceMode));
  voiceButton.setAttribute('aria-pressed',String(soundMode==='on'));
  if(soundMode!=='unset')stage.dataset.soundMode=soundMode;
  function loadDeskSound(unlock){
    if(deskSound){deskSound.setEnabled(soundMode==='on',unlock);return;}
    soundLoading??=import('./desk-sound.js?v=2').then(module=>{
      deskSound=module.createDeskSound(stage);
      deskSound.setEnabled(soundMode==='on',unlock && soundMode==='on');
    },()=>{soundLoading=null;});
  }
  qualityButton.addEventListener('click',()=>{
    performanceMode=!performanceMode;
    qualityButton.setAttribute('aria-pressed',String(performanceMode));
    try{localStorage.setItem('desk-performance-mode',performanceMode?'on':'off');}catch{}
    setPerformanceMode?.(performanceMode);
    syncTab();
  });
  voiceButton.addEventListener('click',()=>{
    soundMode=soundMode==='on'?'off':'on';
    stage.dataset.soundMode=soundMode;
    voiceButton.setAttribute('aria-pressed',String(soundMode==='on'));
    try{localStorage.setItem('desk-sound-mode',soundMode);}catch{}
    if(soundMode==='on')loadDeskSound(true);
    else deskSound?.setEnabled(false);
  });
  const homeTitle=document.title;
  const lampButton=stage.querySelector('[data-object="lamp"]');
  const iconLink=document.querySelector('link[rel="icon"]');
  const dayIcon=iconLink?.getAttribute('href')||'/assets/prints/favicon.png';
  let nightIcon=null, paintingIcon=false;
  function paintNightIcon(){
    if(paintingIcon||nightIcon)return;
    paintingIcon=true;
    const img=new Image();
    img.onload=()=>{
      paintingIcon=false;
      try{
        const canvas=document.createElement('canvas');
        canvas.width=48;canvas.height=48;
        const ctx=canvas.getContext('2d');
        if(!ctx)return;
        // Drop the print's white side margins so the moonlit card floats on light and dark tabs alike.
        ctx.beginPath();ctx.rect(5,0,38,48);ctx.clip();
        ctx.drawImage(img,0,0,48,48);
        ctx.globalCompositeOperation='saturation';
        ctx.fillStyle='rgba(0,0,0,.72)';
        ctx.fillRect(5,0,38,48);
        ctx.globalCompositeOperation='multiply';
        ctx.fillStyle='#405b96';
        ctx.fillRect(5,0,38,48);
        ctx.globalCompositeOperation='screen';
        const glow=ctx.createRadialGradient(31,27,0,31,27,16);
        glow.addColorStop(0,'rgba(255,211,154,.88)');
        glow.addColorStop(.45,'rgba(255,211,154,.44)');
        glow.addColorStop(1,'rgba(255,211,154,0)');
        ctx.fillStyle=glow;
        ctx.fillRect(5,0,38,48);
        ctx.globalCompositeOperation='source-over';
        ctx.fillStyle='#d8e8fc';
        ctx.fillRect(11,6,2,2);ctx.fillRect(34,8,2,2);
        ctx.fillStyle='#c3d7f5';
        ctx.fillRect(24,4,1,1);
        nightIcon=canvas.toDataURL('image/png');
        syncTab();
      }catch{}
    };
    img.onerror=()=>{paintingIcon=false;};
    img.src=dayIcon;
  }
  function syncTab(){
    const lit=page.dataset.view==='desk'&&lampButton?.getAttribute('aria-pressed')==='true';
    const nextTitle=document.hidden&&lit ? 'Cinna Davis · (you left the lamp on)' : homeTitle;
    if(document.title!==nextTitle)document.title=nextTitle;
    if(!iconLink)return;
    if(!lit||performanceMode||software){
      if(iconLink.getAttribute('href')!==dayIcon)iconLink.href=dayIcon;
      return;
    }
    if(nightIcon){
      if(iconLink.getAttribute('href')!==nightIcon)iconLink.href=nightIcon;
    }else paintNightIcon();
  }
  if(lampButton)new MutationObserver(syncTab).observe(lampButton,{attributes:true,attributeFilter:['aria-pressed']});
  document.addEventListener('visibilitychange',syncTab);
  document.addEventListener('portfolio-view',syncTab);
  function showGraphicsFallback() {
    if (page.hasAttribute("data-paper")) return;
    const wasBrowsing = overview.contains(document.activeElement) || guide.contains(document.activeElement) || document.activeElement === indexButton;
    qualityButton.hidden=true;voiceButton.hidden=true;
    stage.classList.remove("is-loading","is-rendered");
    // Stay on the original URL. Reloading it can retry 3D, and Back never lands on a failed canvas.
    page.setAttribute("data-paper", "");
    switcher.querySelector("span.mode-shelf").textContent = "Retry 3D desk";
    const tray = document.querySelector(".paper-drawer");
    tray.hidden = false;
    tray.append(objects);
    setView("shelf");
    if (wasBrowsing) switcher.focus({preventScroll: true});
  }
  function deskIsReadyToMount() {
    return sceneCanvas?.isConnected && page.dataset.view==='desk' && sceneNearby && !studio.dataset.open && !document.querySelector('.open-project[open]');
  }
  const start3D=stage.querySelector('.desk-start-3d');
  const connection=navigator.connection;
  const saveData=connection?.saveData || ['slow-2g','2g'].includes(connection?.effectiveType) || matchMedia('(prefers-reduced-data: reduce)').matches;
  let request3D=!saveData;
  if(sceneCanvas?.isConnected && !request3D){start3D.hidden=false;stage.classList.remove("is-loading");}
  function fetchDesk() {
    for(const href of [
      '/vendor/three/three.core.min.js','/vendor/three/three.module.min.js','/desk-stage.js?v=15',
      '/desk-lighting.js?v=2','/room-window-view.js?v=11','/desk-surfaces.js?v=8','/furniture.js?v=132','/desk-model.js?v=87',
      '/desk-botany.js?v=1','/desk-lamp.js?v=1','/desk-scope.js?v=2','/model-plane.js?v=3','/desk-batch.js?v=2','/desk-bounds.js?v=4',
      '/desk-room.js?v=43','/room-objects.js?v=18','/room-print.js?v=2','/room-furnishings.js?v=5',
      '/room-shell.js?v=24','/room-posters.js?v=3','/shelf-clock.js?v=2',
      '/desk-finishes.js?v=2','/desk-poster-batch.js?v=4','/desk-box.js?v=4','/vendor/three/RoundedBoxGeometry.js',
      '/desk-inspect.js?v=25','/desk-arrows.js?v=1','/shelf-inspection.js?v=5','/shelf-gems.js?v=4',
      '/desk-pointer.js?v=33','/desk-life.js?v=23','/desk-fidget-physics.js?v=1','/desk-pencils.js?v=2','/desk-prints.js?v=2','/desk-view.js?v=17','/desk-drawer.js?v=1',
      '/room-actions.js?v=5']){
      const preload=document.createElement('link');
      preload.rel='modulepreload';preload.href=href;
      if(!document.querySelector('link[href="'+preload.getAttribute('href')+'"]'))document.head.append(preload);
    }
  }
  // Someone who came straight to a sheet will probably put it back. Once the page is quiet, and only
  // when graphics hardware is there to draw it, the desk's code can come ahead of them.
  function expectDesk() {
    if (sceneStarted || !request3D || page.dataset.view!=='desk' || !studio.dataset.open) return;
    try {
      const trial=document.createElement('canvas').getContext('webgl2',{failIfMajorPerformanceCaveat:true});
      if (!trial) return;
      trial.getExtension('WEBGL_lose_context')?.loseContext();
      fetchDesk();
    } catch {}
  }
  function showFurniture() {
    if (sceneStarted || !deskIsReadyToMount()) return;
    if(!request3D){start3D.hidden=false;stage.classList.remove("is-loading");return;}
    sceneStarted=true;
    let context=null;
    software=false;
    const options={alpha:false,powerPreference:'default'};
    try{
      // Antialiasing is fixed when the WebGL context opens; switching performance mode later keeps it.
      context=(!performanceMode && sceneCanvas.getContext('webgl2',{...options,antialias:true,failIfMajorPerformanceCaveat:true}))
        || sceneCanvas.getContext('webgl2',{...options,antialias:false});
    }catch{}
    if(!context){showGraphicsFallback();return;}
    // All renderers use these modules. Start them while we identify the
    // renderer and, on some software drivers, open a second context.
    fetchDesk();
    try{
      const info=context.getExtension('WEBGL_debug_renderer_info');
      const renderer=context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER);
      software=/swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render driver/i.test(renderer||'');
      if(software && context.getContextAttributes?.().antialias){
        // Some software renderers accept the antialiased request, and a canvas keeps its first context. They get a fresh canvas without it.
        const plain=sceneCanvas.cloneNode(false);
        context.getExtension('WEBGL_lose_context')?.loseContext?.();
        context=null;
        sceneCanvas.replaceWith(plain);sceneCanvas=plain;
        context=sceneCanvas.getContext('webgl2',{...options,antialias:false});
      }
    }catch{}
    if(!context){showGraphicsFallback();return;}
    if(software)syncTab();
    qualityButton.hidden=false;voiceButton.hidden=false;
    setLoadStep(2);
    // Every lit shader waits for the room's reflections, so they travel with the modules.
    if(!software && !performanceMode){
      const reflections=document.createElement('link');
      reflections.rel='preload';reflections.as='image';reflections.crossOrigin='anonymous';reflections.fetchPriority='high';
      reflections.href='/assets/furniture/workshop-light.webp';
      document.head.append(reflections);
    }
    // The stage needs only the renderer, so its shaders start compiling before the furniture arrives.
    import("./desk-stage.js?v=15").then(module=>module.prepareDeskStage(sceneCanvas,{context,software,performanceMode}),()=>{});
    import("./furniture.js?v=132").then(module => {
      if (!deskIsReadyToMount()) { sceneStarted=false; return; }
      setLoadStep(3);
      try {
        setPerformanceMode=module.mountFurniture(stage,showGraphicsFallback,step=>{
          setLoadStep(step);
          if(step===5){qualityButton.hidden=false;voiceButton.hidden=false;if(soundMode==='on')loadDeskSound(false);}
        },{context,software,performanceMode,saveData});
      }
      catch { showGraphicsFallback(); }
    }, showGraphicsFallback);
  }
  if (sceneCanvas?.isConnected) {
    start3D.addEventListener('click',()=>{
      const keyboard=start3D.matches(':focus-visible');
      request3D=true;start3D.hidden=true;setLoadStep(1);stage.classList.add("is-loading");
      if(keyboard)(indexButton.hidden ? objects.querySelector('a') : indexButton).focus({preventScroll:true});
      showFurniture();
    });
    import("./desk-moths.js?v=3").then(()=>{
      console.log("There are moths in the drawer. Type deskMoths() to play.");
    },()=>{});
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([entry]) => {
        sceneNearby=entry.isIntersecting;
        showFurniture();
      }, {rootMargin:"140px"}).observe(overview);
    } else {
      sceneNearby=true;
      showFurniture();
    }
    document.querySelector(".open-project")?.addEventListener("close",showFurniture);
    if (window.requestIdleCallback) window.addEventListener("load", () => setTimeout(() => requestIdleCallback(expectDesk), 1500));
    else window.addEventListener("load", () => setTimeout(expectDesk, 2500));
  }

  const stops = new Map([
    ["desk", "Experiments"], ["catalogue", "Projects"], ["about-robotics", "Robot code"],
    ["about-physics", "Particle physics"], ["about-teaching", "Teaching"], ["journal", "Notes"],
    ["off-the-clock", "Off the clock"], ["elsewhere", "Letters"],
    ["desk-numbers", "The number line"],
  ]);
  const stampImages = new Map();
  for (const link of document.querySelectorAll(".index a[data-project]")) {
    const id = link.dataset.project;
    stops.set(id, link.querySelector("strong").textContent.trim());
    const art = document.querySelector('.print[data-project="' + id + '"] img');
    if (art) stampImages.set(id, art);
  }
  for (const leaf of leaves) {
    const art = leaf.querySelector(".leaf-art img");
    if (art) stampImages.set(leaf.dataset.leaf, art);
  }
  const deskStops = {sound:"flyover", cards:"conjectures", bits:"cpu", numbers:"desk-numbers"};
  let route = [];
  try {
    const saved = JSON.parse(sessionStorage.getItem("cinna-postcard") || "[]");
    if (Array.isArray(saved)) route = saved.filter(id => stops.has(id)).slice(-5);
  } catch { /* A private window still gets a postcard for this visit. */ }

  const stamp = studio.querySelector(".cat-stamp");
  const nightMail = studio.querySelector(".postcard-front");
  function remember(id) {
    if (!stops.has(id) || route.at(-1) === id) return;
    route = [...route.filter(stop => stop !== id), id].slice(-5);
    try { sessionStorage.setItem("cinna-postcard", JSON.stringify(route)); } catch {}
  }
  function addressPostcard() {
    const list = studio.querySelector("#post-route");
    const labels=route.length ? route.map(id=>stops.get(id)) : ['The desk drawer'];
    list.replaceChildren(...labels.map(label => {
      const item = document.createElement("li");
      item.textContent = label;
      return item;
    }));
    const artwork = route.slice().reverse().find(id => stampImages.has(id));
    const image = stampImages.get(artwork) || nightMail;
    // The default stamp can reuse the picture on the front.
    stamp.sizes = image === nightMail ? image.sizes : "clamp(36px, 7vw, 95px)";
    stamp.srcset = image.srcset;
    stamp.src = image.src;
  }

  function selectLeaf(id) {
    const active = leaves.find(leaf => leaf.dataset.leaf === id) || leaves[0];
    const index = leaves.indexOf(active);
    const journal = active.id === "journal";
    notebook.querySelector("#notebook-title").textContent = journal ? "Notes" : "About me";
    notebook.querySelector(".notebook-heading p").hidden = journal;
    for (const leaf of leaves) leaf.hidden = leaf !== active;
    for (const link of bookmarks.querySelectorAll("a")) {
      if (link.hash === "#" + active.dataset.leaf) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    notebook.querySelector("#leaf-count").textContent = (index + 1) + " / " + leaves.length;
    notebook.querySelector("#leaf-prev").hash = leaves[(index + leaves.length - 1) % leaves.length].dataset.leaf;
    notebook.querySelector("#leaf-next").hash = leaves[(index + 1) % leaves.length].dataset.leaf;
    return active;
  }

  // A sheet rises from the object it belongs to and goes back down toward it.
  // Only the picture lingers: the address, focus and the desk are ready at once.
  let leaving = null;
  function canMove() {
    return !reducedMotion.matches && typeof reader.animate === "function";
  }
  function aimSheet(object) {
    const from = object?.getBoundingClientRect(), sheet = reader.getBoundingClientRect();
    const x = from ? from.x + from.width / 2 : innerWidth / 2, y = from ? from.y + from.height / 2 : innerHeight / 2;
    reader.style.transformOrigin = (Math.max(0, Math.min(innerWidth, x)) - sheet.x) + "px "
      + (Math.max(0, Math.min(innerHeight, y)) - sheet.y) + "px";
  }
  function clearSheet() {
    if (!leaving) return;
    const {panel, animation, held} = leaving;
    leaving = null;
    animation.cancel();
    for (const name of held) reader.style.removeProperty(name);
    reader.inert = false;
    if (panel !== current) panel.hidden = true;
    if (!current) reader.hidden = rail.hidden = true;
  }
  function lowerSheet(panel) {
    const box = reader.getBoundingClientRect();
    const held = {
      position:"fixed", top:box.y + "px", left:box.x + "px", width:box.width + "px", height:box.height + "px",
      margin:"0", "pointer-events":"none", "background-color":getComputedStyle(reader).backgroundColor,
    };
    aimSheet(opener);
    for (const [name, value] of Object.entries(held)) reader.style.setProperty(name, value);
    reader.inert = true;
    const animation = reader.animate([{opacity:1, transform:"none"}, {opacity:0, transform:"translateY(16px) scale(.93)"}],
      {duration:190, easing:"cubic-bezier(.4,0,.9,.6)", fill:"forwards"});
    leaving = {panel, animation, held:Object.keys(held)};
    animation.finished.then(clearSheet, () => {});
  }

  let current = null;
  function reveal(target, move = false) {
    const room = target.closest("[data-room]");
    const previous = current;
    const lastLeaf = leaves.findIndex(leaf => !leaf.hidden);
    // Back reports the same address twice. The second report must not cut the sheet short.
    if (room || previous) clearSheet();
    if (!room && previous && page.dataset.view === "desk" && canMove()) lowerSheet(previous);
    const activeLeaf = room === notebook ? selectLeaf(target.closest("[data-leaf]")?.dataset.leaf) : null;
    current = room;
    for (const panel of rooms) panel.hidden = panel !== room && panel !== leaving?.panel;
    reader.hidden = !room && !leaving;
    studio.querySelector(".put-down-surface").hidden = !room;
    overview.inert = Boolean(room);
    studio.dispatchEvent(new CustomEvent("desk-room", {detail: room?.id}));
    rail.hidden = reader.hidden;
    if (room) studio.dataset.open = room.id;
    else { delete studio.dataset.open; showFurniture(); }
    for (const link of rail.querySelectorAll("a")) {
      if (link.hash === "#" + room?.id) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    if (previous === workbench && room !== workbench) {
      const audio = workbench.querySelector("audio");
      if (!audio.paused && (room || !audio.hasAttribute('data-desk-carry'))) audio.pause();
    }
    if (room) {
      remember(activeLeaf?.dataset.leaf || deskStops[target.dataset.deskPanel] || room.id);

    }
    if (move) {
      const turning = activeLeaf && previous === notebook;
      const focus = turning ? activeLeaf.querySelector("h3") : room?.querySelector("h2")
        || opener || overview.querySelector("#studio-title");
      if (!focus.matches("a,button")) focus.tabIndex = -1;
      focus.focus({preventScroll:true});
      if (turning) {
        // Keep the page still while the bookmarks are in view. The pager at its foot returns to them.
        const top = bookmarks.getBoundingClientRect().top;
        if (top < 0 || top > innerHeight * .6) bookmarks.scrollIntoView({behavior:"instant",block:"start"});
      }
      else if (room) reader.scrollIntoView({behavior:"instant",block:"start"});
      else if (returnY !== null) window.scrollTo({top:returnY,behavior:"instant"});
      else overview.scrollIntoView({behavior:"instant"});
      if (!room) { opener = null; returnY = null; }
      if (room && canMove()) {
        const glide = {duration:240, easing:"cubic-bezier(.2,.8,.3,1)"};
        if (turning) {
          // The first and last pages meet, as they do under the arrows.
          let step = leaves.indexOf(activeLeaf) - lastLeaf;
          if (Math.abs(step) > leaves.length / 2) step = -step;
          if (step) activeLeaf.animate([
            {opacity:.3, transform:"perspective(1600px) translateX(" + Math.sign(step) * 30 + "px) rotateY(" + Math.sign(step) * -5 + "deg)"},
            {opacity:1, transform:"perspective(1600px)"}
          ], glide);
        } else if (previous && previous !== room) {
          const step = Math.sign(rooms.indexOf(room) - rooms.indexOf(previous));
          room.animate([{opacity:.2, transform:"translateX(" + step * 26 + "px)"}, {opacity:1, transform:"none"}], glide);
        } else if (!previous) {
          aimSheet(opener);
          reader.animate([{opacity:0, transform:"translateY(14px) scale(.95)"}, {opacity:1, transform:"none"}], glide);
        }
      }
    }
  }
  function readAddress(move) {
    const target = document.getElementById(location.hash.slice(1));
    if (!location.hash || location.hash === "#studio") {
      setView(/^\/boring(?:\/|$)/.test(location.pathname) ? "shelf" : "desk");
    }
    else if(location.hash==="#projects")setView("shelf");
    else if(history.state?.view)setView(history.state.view);
    if (target && studio.contains(target)) reveal(target, move);
    else if (!target || target.id === "projects") reveal(studio, Boolean(move && current && returnY !== null));
    // A project reader floats above the open object until its Back button is used.
  }
  document.addEventListener("click", event => {
    const link = event.target.closest("a");
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey
        || event.altKey || event.shiftKey || !link || link.origin!==location.origin
        || link.search!==location.search) return;
    if (link === switcher || !link.hash || link.pathname !== location.pathname) return;
    const target = document.getElementById(link.hash.slice(1));
    if(link.hash==="#projects" || link.hash==="#studio"){
      event.preventDefault();
      const view=link.hash==="#studio" ? "desk" : "shelf";
      const address = modeAddress(page.hasAttribute("data-paper") ? "desk" : view);
      if(page.dataset.view!==view){location.assign(address);return;}
      if (location.pathname + location.search + location.hash !== address) history.pushState(null, "", address);
      const returning = link.classList.contains("back-to-desk") && opener?.isConnected;
      const focus = returning ? opener : indexButton.hidden ? switcher : indexButton;
      const top = returning ? returnY ?? 0 : 0;
      reveal(studio);returnY=null;opener=null;
      window.scrollTo({top,behavior:"instant"});
      focus.focus({preventScroll:true});
      return;
    }
    if (!target || !studio.contains(target) || link.matches(".desk-permalink")) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState({view:page.dataset.view}, "", link.hash);
    if (objects.contains(link) || link.dataset.originObject || guide.contains(link) || link.closest(".welcome-note,.mast")) {
      returnY = window.scrollY;
      opener = guide.contains(link) ? indexButton
        : link.dataset.originObject ? objects.querySelector('[data-object="'+link.dataset.originObject+'"]') : link;
    }
    reveal(target, true);
  });
  document.addEventListener("keydown", event => {
    // The notebook turns under the arrow keys, as the project reader does. A photograph, slider or field keeps its own.
    if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && current === notebook && !event.defaultPrevented
        && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !document.querySelector("dialog[open]")
        && !(guide.hasAttribute("popover") && guide.matches(":popover-open"))
        && !event.target.closest?.("input, select, textarea, audio, [contenteditable]")) {
      event.preventDefault();
      notebook.querySelector(event.key === "ArrowLeft" ? "#leaf-prev" : "#leaf-next").click();
      return;
    }
    // Clicking or selecting text on a sheet moves focus to body; Escape still puts it back unless a dialog is above it.
    // A text field on the sheet keeps its own Escape, and browser chords are left alone.
    if (event.key === "Escape" && !event.altKey && !event.ctrlKey && !event.metaKey && current
        && !document.querySelector("dialog[open]") && !(guide.hasAttribute("popover") && guide.matches(":popover-open"))
        && (reader.contains(document.activeElement) || document.activeElement === document.body)
        && !event.target?.closest?.("input:not([type=checkbox]), textarea, select, [contenteditable]")) {
      event.preventDefault();rail.querySelector(".back-to-desk").click();
    }
  });
  window.addEventListener("popstate", () => readAddress(true));
  window.addEventListener("hashchange", () => readAddress(false));
  workbench.addEventListener("open-from-shelf", event => {
    reveal(workbench);
    remember(deskStops[event.detail]);
  }, true);
  workbench.querySelector(".desk-tabs").addEventListener("click", event => {
    const tab = event.target.closest("[data-desk]");
    if (tab) remember(deskStops[tab.dataset.desk]);
  });
  const dialog = document.querySelector(".open-project");
  if (dialog.open) remember(dialog.querySelector("article")?.id);
  new MutationObserver(() => {
    if (dialog.open) remember(dialog.querySelector("article")?.id);
  }).observe(dialog, {attributes:true, attributeFilter:["open", "aria-labelledby"]});

  const recipient=studio.querySelector('.post-recipient');
  const destination=studio.querySelector('.post-location');
  const postmark=studio.querySelector('.postmark');
  const device=studio.querySelector('.post-device');
  const network=studio.querySelector('.post-network');
  let routingLookup;
  async function lookupPostmark(){
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),3500);
    try{
      const response=await fetch('https://api.ipapi.is/',{
        credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal
      });
      if(!response.ok)return;
      const {city,region,country,asn,company}=await response.json();
      const place=[...new Set([city,region,country].filter(Boolean))].join(', ');
      const [,number,operator]=/^\s*(AS\d+)\b\s*(.*)$/i.exec(asn || '') || [];
      return {
        place:city ? 'Near '+place : place,
        route:[company || operator,number].filter(Boolean).join(' · ')
      };
    }catch{
      // The local clock and time zone are already on the paper.
    }finally{
      clearTimeout(timeout);
    }
  }
  function almanacNote(now){
    const m=now.getMonth()+1,d=now.getDate();
    if(now.getDay()===5&&d===13)return 'Friday the 13th';
    const notes={
      '2-4':'build table','3-14':'Pi Day · 3.14159','3-20':'equinox','3-26':'Erdős',
      '4-15':'IMSAloquium','4-24':'Hubble','6-21':'solstice','7-4':'125 GeV',
      '7-20':'Apollo 11','8-20':'Voyager 2','9-5':'Voyager 1','9-22':'equinox',
      '10-13':'tower catch','11-20':'RH witness','12-21':'solstice',
      '12-24':'Earthrise','12-25':'JWST','12-26':'Conway'
    };
    if(notes[m+'-'+d])return notes[m+'-'+d];
    const synodic=29.530588853;
    const age=(((now.getTime()-Date.UTC(2000,0,6,18,14))/86400000)%synodic+synodic)%synodic;
    return Math.abs(age-synodic/2)<.85 ? 'full moon' : '';
  }
  function addressVisitor(){
    const ua=navigator.userAgent;
    const browser=(/Edg(e|A|iOS)?\//.test(ua) && 'Edge') ||
      (/OPR\//.test(ua) && 'Opera') || (/SamsungBrowser\//.test(ua) && 'Samsung Internet') ||
      (/Firefox|FxiOS/.test(ua) && 'Firefox') || (/Chrome|CriOS/.test(ua) && 'Chrome') ||
      (/Safari/.test(ua) && 'Safari') || 'a mystery browser';
    const os=(/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints>1)) ? 'iPadOS' :
      (/iPhone|iPod/.test(ua) && 'iOS') || (/Android/.test(ua) && 'Android') || (/CrOS/.test(ua) && 'ChromeOS') ||
      navigator.userAgentData?.platform || (/Windows/.test(ua) && 'Windows') ||
      (/Mac/.test(ua) && 'macOS') || (/Linux/.test(ua) && 'Linux') || 'an unmarked machine';
    const now=new Date();
    const hourMinute=now.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
    recipient.textContent='To whoever opened this drawer at '+hourMinute;
    device.textContent=browser+' on '+os;
    const zone=Intl.DateTimeFormat().resolvedOptions().timeZone || 'local';
    destination.textContent=zone.split('/').pop().replaceAll('_',' ')+' time';
    const ink=stage.classList.contains('is-rendered') ? 'WebGL 2' : 'paper edition';
    const date=now.toLocaleDateString('en-US',{month:'short',day:'numeric'});
    const clock=now.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',timeZoneName:'short'});
    const note=almanacNote(now);
    postmark.textContent=[date,clock,note,ink].filter(Boolean).join(' · ');

    routingLookup??=lookupPostmark();
    routingLookup.then(address=>{
      if(address?.place)destination.textContent=address.place;
      if(address?.route){
        network.textContent='Via '+address.route;
        network.hidden=false;
      }
    });
  }
  const drawer=objects.querySelector('[data-object="drawer"]');
  const card=objects.querySelector('[data-object="keepsake"]');
  const post=studio.querySelector('.drawer-post');
  drawer.hidden=false;
  stage.addEventListener('drawer-position',event=>{
    const reachable=event.detail>=.54;
    drawer.setAttribute('aria-expanded',String(reachable));
    card.hidden=!reachable;
  });
  drawer.addEventListener('click',()=>{
    const open=drawer.getAttribute('aria-expanded')!=='true';
    drawer.setAttribute('aria-expanded',String(open));card.hidden=!open;
    stage.dispatchEvent(new Event('drawer-change'));
    if(open && drawer.matches(':focus-visible'))card.focus({preventScroll:true});
  });
  card.addEventListener('click',()=>{
    if(card.hidden || drawer.getAttribute('aria-expanded')!=='true')return;
    addressPostcard();addressVisitor();
    post.showModal();post.querySelector('.post-hand').focus({preventScroll:true});
  });
  window.addEventListener('hashchange',()=>{if(post.open)post.close();});
  const save = studio.querySelector("#save-post");
  save.addEventListener("click", async () => {
    save.disabled = true;
    const status = studio.querySelector("#post-status");
    status.textContent = "";
    try {
      addressPostcard();
      // Draw the originals even on small screens that display a smaller copy.
      const front = new Image(), seal = new Image();
      front.src = nightMail.src;
      seal.src = stamp.src;
      await Promise.all([front.decode(), seal.decode(), document.fonts.ready, routingLookup]);
      const canvas = document.createElement("canvas");
      canvas.width = 1200;
      canvas.height = 1600;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff5dd";
      ctx.fillRect(0, 0, 1200, 1600);
      ctx.drawImage(front, 18, 18, 1164, 764);
      ctx.strokeStyle = "#b6a084";
      ctx.setLineDash([8, 7]);
      ctx.beginPath(); ctx.moveTo(0, 800); ctx.lineTo(1200, 800); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(735, 866); ctx.lineTo(735, 1510); ctx.stroke();
      ctx.fillStyle = "#493644";
      ctx.font = '650 52px "Bricolage Grotesque", sans-serif';
      ctx.fillText("From Cinna’s desk", 64, 951);
      ctx.font = '24px "DM Sans", sans-serif';
      ctx.fillText("Your stops on this visit", 66, 1012);
      ctx.font = '36px "DM Sans", sans-serif';
      studio.querySelectorAll("#post-route li").forEach((item, index) => {
        const y = 1099 + index * 75;
        ctx.fillText(item.textContent, 66, y, 620);
        ctx.fillRect(66, y + 15, 590, 1);
      });
      const side = Math.min(seal.naturalWidth, seal.naturalHeight);
      ctx.drawImage(seal, (seal.naturalWidth-side)/2, (seal.naturalHeight-side)/2, side, side, 971, 864, 160, 160);
      // Lay out the same address as the paper, including wrapped place and carrier names.
      const lines=[];
      let baseline=0;
      for(const [field,fontSize,family] of [
        [recipient,38,'Bricolage Grotesque'],[device,24,'IBM Plex Mono'],
        [destination,30,'DM Sans'],[network,23,'IBM Plex Mono']
      ]){
        if(!field.textContent)continue;
        const font=fontSize+'px "'+family+'"';
        ctx.font=font;
        let line='';
        for(const word of field.textContent.split(/\s+/)){
          if(line && ctx.measureText(line+' '+word).width>360){
            baseline+=fontSize*1.25;
            lines.push({line,font,baseline});
            line='';
          }
          line=line ? line+' '+word : word;
        }
        baseline+=fontSize*1.25;
        lines.push({line,font,baseline});
        baseline+=10;
      }
      ctx.save();
      ctx.translate(786,1045);
      const scale=Math.min(1,405/baseline);
      ctx.scale(scale,scale);
      for(const row of lines){
        ctx.font=row.font;
        ctx.fillText(row.line,0,row.baseline,360);
      }
      ctx.restore();
      ctx.font='21px "IBM Plex Mono", monospace';
      ctx.fillText(postmark.textContent,786,1490,360);
      studio.dispatchEvent(new CustomEvent('desk-post-export',{detail:{ctx}}));
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("Image export failed");
      const url = URL.createObjectURL(blob);
      const download = document.createElement("a");
      download.href = url;
      download.download = "a-postcard-from-cinnas-desk.png";
      document.body.append(download);
      download.click();
      download.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      status.textContent = "Check your downloads.";
    } catch {
      status.textContent = "Couldn’t save the postcard. Try again.";
    } finally { save.disabled = false; }
  });

  // Populate the desk's archival ledger only for printing so normal DOM and screen readers never see it.
  const printLedger = overview.querySelector(".desk-print-ledger");
  const clearPrintLedger = () => {
    if (!printLedger) return;
    printLedger.replaceChildren();
    printLedger.hidden = true;
  };
  const buildPrintLedger = () => {
    if (!printLedger || page.dataset.view !== "desk" || current
        || document.body.classList.contains("modal-open")
        || document.body.hasAttribute("data-print-research")
        || document.querySelector("dialog[open]")) return;
    let clips = [];
    try {
      const saved = JSON.parse(localStorage.getItem("shelf-paperclips") || "[]");
      if (Array.isArray(saved)) clips = saved.filter(id => stops.has(id));
    } catch {}
    const clipped = new Set(clips);

    const printsSection = document.createElement("section");
    printsSection.className = "desk-print-prints";
    const printsHeading = document.createElement("h2");
    printsHeading.textContent = "02 · Pinned above the desk";
    const printsList = document.createElement("ol");
    for (const link of document.querySelectorAll(".index a[data-project]")) {
      const id = link.dataset.project;
      const item = document.createElement("li");
      const title = document.createElement("strong");
      title.textContent = link.querySelector("strong").textContent.trim();
      if (clipped.has(id)) {
        const mark = document.createElement("span");
        mark.className = "desk-print-clip";
        mark.textContent = " · clipped";
        title.append(mark);
      }
      const note = document.createElement("span");
      note.className = "desk-print-note";
      note.textContent = link.querySelector("small").textContent.trim();
      const addr = document.createElement("code");
      addr.textContent = "itsdavis.com/" + link.getAttribute("href");
      item.append(title, note, addr);
      printsList.append(item);
    }
    printsSection.append(printsHeading, printsList);

    const sessionSection = document.createElement("section");
    sessionSection.className = "desk-print-session";
    const sessionHeading = document.createElement("h2");
    sessionHeading.textContent = "03 · At time of printing";
    const rows = document.createElement("dl");
    const addRow = (label, value) => {
      const dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = label; dd.textContent = value;
      rows.append(dt, dd);
    };
    const lampOn = stage.querySelector('[data-object="lamp"]')?.getAttribute("aria-pressed") === "true";
    const frivolous = stage.querySelector('[data-object="poster-switch"]')?.getAttribute("aria-pressed") === "true";
    const rendered = stage.classList.contains("is-rendered");
    addRow("Lamp", lampOn ? "on" : "off");
    addRow("Wall posters", frivolous ? "frivolous" : "science");
    addRow("Paperclipped", clips.length ? clips.map(id => stops.get(id)).join(", ") : "none");
    addRow("Postcard stops", route.length ? route.map(id => stops.get(id)).join(" → ") : "none yet");
    addRow("Edition", rendered ? (performanceMode ? "3D study · performance mode" : "3D study") : "Paper edition");
    addRow("Flat shelf", "itsdavis.com/boring/");
    addRow("Profiles", "github.com/1337isnot1337 · linkedin.com/in/cinna-davis · x.com/1337isnot1337");

    const sketch = document.querySelector(".sketch-paper");
    if (sketch?.querySelector("path,image")) {
      sessionSection.classList.add("has-sketch");
      const figure = document.createElement("figure");
      figure.className = "desk-print-sketch-box";
      const copy = sketch.cloneNode(true);
      copy.removeAttribute("role");
      copy.setAttribute("aria-hidden", "true");
      copy.classList.remove("sketch-paper");
      copy.classList.add("desk-print-sketch");
      for (const dust of copy.querySelectorAll(".eraser-dust")) dust.remove();
      const caption = document.createElement("figcaption");
      caption.textContent = "Blotter sketch · from the drawing mat";
      figure.append(copy, caption);
      sessionSection.append(sessionHeading, rows, figure);
    } else {
      sessionSection.append(sessionHeading, rows);
    }

    printLedger.replaceChildren(printsSection, sessionSection);
    printLedger.hidden = false;
  };
  window.addEventListener("beforeprint", buildPrintLedger);
  window.addEventListener("afterprint", clearPrintLedger);
  const printMedia = matchMedia("print");
  printMedia.addEventListener?.("change", event => event.matches ? buildPrintLedger() : clearPrintLedger());

  bookmarks.hidden = false;
  notebook.querySelector(".leaf-pager").hidden = false;
  studio.querySelector(".post-controls").hidden = false;
  // Start from readable, ordinary anchor-linked sections if JS is unavailable.
  studio.classList.add("studio-ready");
  reveal(studio);
  readAddress(false);
})();
