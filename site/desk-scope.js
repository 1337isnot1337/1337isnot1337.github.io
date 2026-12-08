export function drawGraticule(c,w,h,gain=.26,cycles=4.5,phase=0,hunt=0,locked=0){
  const glass=c.createRadialGradient(w*.42,h*.47,0,w*.48,h*.47,w*.62);
  glass.addColorStop(0,'#20453b');glass.addColorStop(.72,'#102e2d');glass.addColorStop(1,'#061c20');
  c.fillStyle=glass;c.fillRect(0,0,w,h);c.strokeStyle='#345248';c.lineWidth=.003;
  for(let i=1;i<10;i++){c.beginPath();c.moveTo(w*i/10,0);c.lineTo(w*i/10,h);c.stroke();}
  for(let i=1;i<6;i++){c.beginPath();c.moveTo(0,h*i/6);c.lineTo(w,h*i/6);c.stroke();}
  c.strokeStyle='#73907a80';
  for(let i=1;i<40;i++){
    const x=w*i/40, tick=i%4===0?.015:.006;
    c.beginPath();c.moveTo(x,h*.5-tick);c.lineTo(x,h*.5+tick);c.stroke();
  }
  for(let i=1;i<25;i++){
    const y=h*i/25;
    c.beginPath();c.moveTo(w/2-.006,y);c.lineTo(w/2+.006,y);c.stroke();
  }
  const wave=(shift,amp=gain,jitter=0)=>{
    c.beginPath();
    for(let i=0;i<=190;i++){
      const u=i/190, x=u*w, y=h*(.50+jitter-amp*Math.sin((u-.5)*Math.PI*cycles+shift));
      if(i)c.lineTo(x,y);else c.moveTo(x,y);
    }
    c.stroke();
  };
  if(hunt>.02){
    // Faint persistence trails from unlocked sweeps converge as the trigger catches.
    c.save();
    c.strokeStyle='#7ee89b';c.lineWidth=.0065;c.shadowColor='#7ee37d';c.shadowBlur=4;
    c.globalAlpha=.46*hunt;wave(phase-hunt*1.25,gain*(1-.04*hunt),.010*hunt*Math.sin(hunt*31));
    c.globalAlpha=.24*hunt;wave(phase+hunt*.78,gain*(1+.03*hunt),-.007*hunt*Math.cos(hunt*23));
    c.restore();
  }
  c.shadowColor='#b8f796';c.shadowBlur=5+locked*3;
  c.strokeStyle=locked>.5?'#e4fbc3':'#d4f3a9';
  c.lineWidth=.007+locked*.0015;
  wave(phase);
  if(locked>.5){
    // Once the trigger catches, sharpen the live trace with a bright inner phosphor core.
    c.shadowBlur=2;c.strokeStyle='#f5ffe4';c.lineWidth=.003;
    wave(phase);
  }
  c.shadowBlur=0;
}

export function paintScope(ctx,width,height,mode){
  const phosphor='#d4f3a9';
  ctx.fillStyle='#122d29';ctx.fillRect(0,0,width,height);
  ctx.strokeStyle='#335146';ctx.lineWidth=.004;
  for(let i=1;i<10;i++){
    ctx.beginPath();ctx.moveTo(i*width/10,0);ctx.lineTo(i*width/10,height);ctx.stroke();
  }
  for(let i=1;i<6;i++){
    ctx.beginPath();ctx.moveTo(0,i*height/6);ctx.lineTo(width,i*height/6);ctx.stroke();
  }
  ctx.strokeStyle=ctx.fillStyle=phosphor;ctx.lineWidth=.008;
  ctx.shadowColor='#a8ee80';ctx.shadowBlur=4;
  const path=points=>{
    ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x*width,y*height):ctx.moveTo(x*width,y*height));ctx.stroke();
  };
  if(mode===0){
    path(Array.from({length:151},(_,i)=>{
      const t=i/150;
      return [t,.50+.25*Math.sin(19*t-6*t*t)*(1-.40*t)];
    }));
  }else if(mode===1){
    ctx.font='bold 0.13px monospace';ctx.textAlign='center';
    for(const [index,rank] of [15,10,4].entries()){
      const x=.105+index*.275;
      ctx.strokeRect(x*width,.21*height,.225*width,.56*height);
      ctx.fillText(rank,(x+.112)*width,height*.60);
    }
  }else if(mode===2){
    const bits=(42).toString(2).padStart(9,'0');
    const points=[];
    for(const [i,bit] of [...bits].entries()){
      const level=bit==='1'?.28:.71;
      points.push([.08+i*.092,level],[.08+(i+1)*.092,level]);
    }
    path(points);
    ctx.textAlign='right';ctx.font='0.062px monospace';
    ctx.fillText('@42',.93*width,.93*height);
  }else if(mode===3){
    path([[.06,.57],[.94,.57]]);
    for(let i=0;i<7;i++){
      const x=.085+i*.136;
      path([[x,.49],[x,.65]]);
      if(![0,1,4].includes(i))continue;
      ctx.beginPath();ctx.arc(x*width,.36*height,.025,0,Math.PI*2);ctx.fill();
    }
  }else{
    // The probe first picks up the pinboard frame; the six prints resolve in order.
    path([[.09,.25],[.90,.25],[.90,.79],[.09,.79],[.09,.25]]);
    for(let i=0;i<6;i++){
      const x=.14+i*.122;
      ctx.strokeRect(x*width,.34*height,.087*width,.34*height);
    }
    path([[.04,.12],[.19,.12],[.22,.06],[.25,.12],[.72,.12],[.76,.15],[.94,.15]]);
  }
  ctx.shadowBlur=0;
}

export function followProbe(wire,tip,rest){
  const geometry=wire.geometry;
  const position=geometry.attributes.position;
  const distance=geometry.attributes.uv;
  const base=position.array.slice();
  let previous='';
  return ()=>{
    const p=tip.position;
    const key=[p.x,p.y,p.z].map(v=>Math.round(v*1000)).join('/');
    if(previous===key)return;
    previous=key;
    for(let i=0;i<position.count;i++){
      const t=distance.getX(i), influence=t*t*(3-2*t);
      position.setXYZ(i,
        base[i*3]+(p.x-rest[0])*influence,
        base[i*3+1]+(p.y-rest[1])*influence,
        base[i*3+2]+(p.z-rest[2])*influence);
    }
    position.needsUpdate=true;
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  };
}
