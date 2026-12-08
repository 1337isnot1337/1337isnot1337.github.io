export function bindRoomActions(links,redraw) {
  const hinges=[
    {id:'study-door',property:'rotation',axis:'y',travel:1.36},
    {id:'window-sash',property:'position',axis:'y',travel:1.18},
    {id:'cart-toolbox',part:'project-toolbox-lid',property:'rotation',axis:'x',travel:-.72,peek:.10},
    {id:'reading-book',part:'reading-book-cover',property:'rotation',axis:'z',travel:2.42,peek:.08},
    {id:'library-box',part:'library-box-tray',property:'position',axis:'z',travel:.405,peek:.12},
  ];
  const reactive=new Set(['cart-rover','reading-lamp','rubber-plant','cart-toolbox','reading-book','library-box']);
  for(const hinge of hinges){
    const button=links.get(hinge.id);
    button.addEventListener('click',()=>{
      hinge.open=!hinge.open;
      button.setAttribute('aria-pressed',String(hinge.open));
      redraw();
    });
  }

  const lamp=links.get('reading-lamp'), rover=links.get('cart-rover');
  const curtains=links.get('window-drapes'), wallSwitch=links.get('wall-switch');
  let drapesClosed=false, drapes=0, coverage=0, cloth, rings, ties;
  let covesOn=true, coveTravel=1, avatarCoves=false, coveModeTravel=0;
  let rocker, opal, rockerAngle=.22, switchFrom=.22, switchGoal=.22, switchStarted=-Infinity;
  const switchClicks=[];
  wallSwitch?.addEventListener('click',()=>{
    const now=performance.now();
    if(switchClicks.length&&now-switchClicks[switchClicks.length-1]>750)switchClicks.length=0;
    while(switchClicks.length&&now-switchClicks[0]>2200)switchClicks.shift();
    switchClicks.push(now);
    const wasOn=covesOn;
    if(switchClicks.length>=3){
      switchClicks.length=0;
      avatarCoves=!avatarCoves;
      covesOn=true;
    }else covesOn=!covesOn;
    wallSwitch.setAttribute('aria-pressed',String(covesOn));
    switchGoal=covesOn?.22:-.22;
    switchFrom=wasOn&&covesOn?-.08:rockerAngle;
    switchStarted=now;
    redraw();
  });
  curtains.addEventListener('click',()=>{
    drapesClosed=!drapesClosed;
    curtains.setAttribute('aria-pressed',String(drapesClosed));
    redraw();
  });
  const smooth=t=>t*t*(3-2*t);
  function setDrapes(amount){
    const release=smooth(Math.min(1,amount/.25));
    coverage=smooth(Math.max(0,(amount-.25)/.75));
    for(const tie of ties)tie.morphTargetInfluences[0]=release;
    for(const panel of cloth)panel.morphTargetInfluences[0]=coverage;
    for(const [ring,rest] of rings)ring.position.x=rest+(ring.userData.drapeEnd-rest)*coverage;
  }
  let lampOverride=null, lampLevel=0, lampStarted=-Infinity;
  let roverStarted=-Infinity, plantStarted=-Infinity, roverTimer;
  let hoveredId='', wheelSpin=0;
  let roverTickAt=-Infinity, roverCooldown=0;
  let chainSwingAt=-Infinity, chainCooldown=0;
  let plantHoverAt=-Infinity, plantCooldown=0;
  let chain, shade, stems, wheels, diode;
  lamp.addEventListener('click',()=>{
    lampOverride=lamp.getAttribute('aria-pressed')!=='true';
    lamp.setAttribute('aria-pressed',String(lampOverride));
    lampStarted=performance.now();
    redraw();
  });
  rover.addEventListener('click',()=>{
    const now=performance.now();
    roverStarted=now-roverStarted<2400?-Infinity:now;
    clearTimeout(roverTimer);
    if(roverStarted===now)roverTimer=setTimeout(redraw,2410);
    redraw();
  });
  links.get('rubber-plant').addEventListener('click',()=>{
    plantStarted=performance.now();
    redraw();
  });

  const goalFor=(hinge,quiet=false)=>hinge.home+(hinge.open?hinge.travel:!quiet&&hinge.peek&&hoveredId===hinge.id?hinge.travel*hinge.peek:0);
  return {
    handles:id=>reactive.has(id),
    mount(model){
      for(const hinge of hinges){
        const part=hinge.part?model.details.get(hinge.part):model.targets.get(hinge.id).root;
        hinge.joint=part[hinge.property];
        hinge.home=hinge.joint[hinge.axis];
        hinge.joint[hinge.axis]=goalFor(hinge);
      }
      chain=model.details.get('reading-chain');
      chain.rotation.set(0,0,0);
      shade=model.details.get('reading-shade').children[0].material;
      rocker=model.details.get('wall-switch-rocker');
      opal=model.details.get('ceiling-opal')?.children[0]?.material;
      if(rocker)rocker.rotation.x=rockerAngle;
      stems=model.details.get('rubber-plant-stems');
      // ZYX applies the axle spin around local Y before tilting the wheel upright by Z=pi/2.
      wheels=[0,1,2,3].map(i=>{
        const wheel=model.details.get('rover-wheel-'+i);
        wheel.rotation.order='ZYX';
        wheel.rotation.set(0,wheelSpin,Math.PI/2);
        return wheel;
      });
      diode=model.details.get('rover-diode').children[0].material;
      const drapeParts=model.targets.get('window-drapes').root.children;
      cloth=drapeParts.filter(part=>part.userData.liveCloth);
      rings=[...model.details].filter(([name])=>name.startsWith('drape-ring-')).map(([,ring])=>[ring,ring.position.x]);
      ties=drapeParts.filter(part=>part.userData.drapeCord);
      setDrapes(drapes);
    },
    paint({time,dt,night,nightGoal,reduced,simple=false,ease,hovered='',quiet=simple}){
      const notice=quiet?'':hovered;
      if(quiet){
        hoveredId='';roverTickAt=chainSwingAt=plantHoverAt=-Infinity;
      }else if(notice!==hoveredId){
        hoveredId=notice;
        if(!reduced){
          if(notice==='cart-rover'&&time>=roverCooldown&&time-roverStarted>=2400){roverTickAt=time;roverCooldown=time+900;}
          if(notice==='reading-lamp'&&time>=chainCooldown){chainSwingAt=time;chainCooldown=time+900;}
          if(notice==='rubber-plant'&&time>=plantCooldown&&time-plantStarted>=1000){plantHoverAt=time;plantCooldown=time+900;}
        }
      }
      let moving=false, geometryMoved=false;
      for(const hinge of hinges){
        const {joint,axis}=hinge, before=joint[axis], goal=goalFor(hinge,quiet);
        joint[axis]=ease(before,goal);
        geometryMoved ||= joint[axis]!==before;
        moving ||= joint[axis]!==goal;
      }

      const lampOn=lampOverride??Boolean(nightGoal);
      if((lamp.getAttribute('aria-pressed')==='true')!==lampOn)lamp.setAttribute('aria-pressed',String(lampOn));
      const lampGoal=Number(lampOn);
      if(lampOverride===null)lampLevel=night;
      else if(reduced||Math.abs(lampLevel-lampGoal)<.004)lampLevel=lampGoal;
      else lampLevel+=(lampGoal-lampLevel)*(1-Math.exp(-dt*13));
      moving ||= lampOverride!==null&&lampLevel!==Number(lampOn);
      shade.emissiveIntensity=.64*lampLevel;
      const pull=(time-lampStarted)/380;
      const chainY=3.58-(pull>=0&&pull<1&&!reduced ? .075*Math.sin(Math.PI*pull) : 0);
      const swing=(time-chainSwingAt)/1000;
      const swinging=!quiet&&!reduced&&swing>=0&&swing<1.35;
      const fade=swing>1.15?(1.35-swing)/.2:1;
      const decay=swinging?Math.exp(-swing*2.4)*fade:0;
      const chainX=swinging?decay*.24*Math.sin(swing*11.5):0;
      const chainZ=swinging?decay*.15*Math.sin(swing*8.6):0;
      geometryMoved ||= chain.position.y!==chainY||chain.rotation.z!==chainZ||chain.rotation.x!==chainX;
      moving ||= (pull<1&&!reduced)||swinging;
      chain.position.y=chainY;
      chain.rotation.z=chainZ;
      chain.rotation.x=chainX;

      const elapsed=time-roverStarted, running=elapsed<2400;
      if((rover.getAttribute('aria-pressed')==='true')!==running){
        rover.setAttribute('aria-pressed',String(running));
      }
      const tick=(time-roverTickAt)/440;
      const twitching=!quiet&&!reduced&&!running&&tick>=0&&tick<1;
      const twitch=twitching?.28*Math.sin(Math.PI*Math.pow(tick,.68))-.06*Math.sin(Math.PI*2*tick)*(1-tick):0;
      const diodeHex=(running||(twitching&&tick<.74)||(!quiet&&reduced&&hoveredId==='cart-rover'))?0xffbb4d:0x614634;
      if(diode.color.getHex()!==diodeHex)diode.color.setHex(diodeHex);
      if(running&&!reduced){
        const speed=Math.min(1,Math.max(0,elapsed)/310,(2400-elapsed)/500)*14;
        wheelSpin+=dt*speed;
      }
      const wheelAngle=wheelSpin+twitch;
      for(const wheel of wheels){
        if(wheel.rotation.y!==wheelAngle){
          wheel.rotation.y=wheelAngle;
          geometryMoved=true;
        }
      }
      moving ||= (running&&!reduced)||twitching;

      const rustle=Math.max(0,time-plantStarted)/(reduced?300:1000);
      const brush=(time-plantHoverAt)/860;
      const brushing=!quiet&&!reduced&&rustle>=1&&brush>=0&&brush<1;
      const sway=rustle<1 ? (reduced?.024:.16*(1-rustle)**2*Math.sin(rustle*18))
        : brushing ? .095*(1-brush)**2*Math.sin(brush*12.5)
        : (!quiet&&reduced&&hoveredId==='rubber-plant'?.020:0);
      geometryMoved ||= stems.rotation.z!==sway;
      moving ||= rustle<1||brushing;
      stems.rotation.z=sway;
      stems.rotation.x=-sway*.52;
      const curtainGoal=Number(drapesClosed);
      if(drapes!==curtainGoal){
        const step=reduced?1:dt*1.20;
        drapes+=Math.sign(curtainGoal-drapes)*Math.min(step,Math.abs(curtainGoal-drapes));
        setDrapes(drapes);
        geometryMoved=true;
        moving ||= drapes!==curtainGoal;
      }
      const snap=reduced||simple;
      const coveGoal=Number(covesOn);
      if(coveTravel!==coveGoal){
        if(snap)coveTravel=coveGoal;
        else{
          const step=dt/(covesOn?.34:.44);
          coveTravel=covesOn?Math.min(1,coveTravel+step):Math.max(0,coveTravel-step);
        }
        moving ||= coveTravel!==coveGoal;
      }
      const coveModeGoal=Number(avatarCoves);
      if(coveModeTravel!==coveModeGoal){
        if(snap)coveModeTravel=coveModeGoal;
        else{
          const step=dt/.56;
          coveModeTravel=avatarCoves?Math.min(1,coveModeTravel+step):Math.max(0,coveModeTravel-step);
        }
        moving ||= coveModeTravel!==coveModeGoal;
      }
      if(rocker){
        if(snap){
          rockerAngle=switchGoal;
          switchStarted=-Infinity;
        }else if(Number.isFinite(switchStarted)){
          const u=Math.min(1,Math.max(0,(time-switchStarted)/165));
          if(u>=1){rockerAngle=switchGoal;switchStarted=-Infinity;}
          else{
            rockerAngle=switchFrom+(switchGoal-switchFrom)*(1-Math.exp(-u*4.2)*Math.cos(u*Math.PI*1.5));
            moving=true;
          }
        }
        if(rocker.rotation.x!==rockerAngle){rocker.rotation.x=rockerAngle;geometryMoved=true;}
      }
      const coveLevel=smooth(coveTravel), coveMode=smooth(coveModeTravel);
      if(opal)opal.emissiveIntensity=(.28+night*.62)*coveLevel;
      return {moving,geometryMoved,readingLevel:lampLevel,drapes:coverage,coveLevel,coveMode};
    }
  };
}
