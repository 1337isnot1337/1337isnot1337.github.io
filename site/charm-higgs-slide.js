// A glass microscope-style track slide beside Cinna's notebook: quiet frosted-end glass by
// daylight, with curved particle tracks catching the beam when the desk lamp is angled across
// it and a live glint that slides along the curves as the plate tilts under the pointer.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};

function findFinishMaterial(T,root){
  let found=null;
  root.traverse(node=>{
    if(found||!node.isMesh)return;
    const mat=node.material;
    if(mat?.isMeshStandardMaterial&&!mat.isMeshPhysicalMaterial&&!mat.bumpMap&&!mat.transparent
      &&mat.userData.deskFinish&&mat.vertexColors&&mat.side===T.FrontSide){
      found=mat;
    }
  });
  return found;
}

function findContactMaterial(T,root){
  let found=null;
  root.traverse(node=>{
    const m=node.material;
    if(!found&&node.isMesh&&m?.isMeshBasicMaterial&&m.transparent&&m.map&&
       !m.toneMapped&&!m.depthWrite&&m.blending===T.NormalBlending&&m.side===T.FrontSide&&
       m.opacity===1&&m.map.image?.width===64&&m.map.image?.height===64){
      found=m;
    }
  });
  return found;
}

// Build a single chamfered crown-glass slide slab carrying per-vertex color and finish
// (ground sea-glass bevel edges, bottle-glass sides, dark contact base) in one draw call.
function buildGlassBody(T,W,D,H){
  const pos=[],norm=[],uv=[],col=[],fin=[];
  const rgb=hex=>{const c=new T.Color(hex);return [c.r,c.g,c.b];};
  const baseCol=rgb(0x162424),sideCol=rgb(0x466b66),bevelCol=rgb(0x7ca29a),topCol=rgb(0x1d3431);
  const push=(x,y,z,nx,ny,nz,c,rough,metal)=>{
    pos.push(x,y,z);norm.push(nx,ny,nz);uv.push(0,0);
    col.push(c[0],c[1],c[2]);
    fin.push(Math.round(rough*255),Math.round(metal*255));
  };
  const quad=(a,b,c,d,nx,ny,nz,color,rough,metal)=>{
    const len=Math.hypot(nx,ny,nz)||1;
    nx/=len;ny/=len;nz/=len;
    push(...a,nx,ny,nz,color,rough,metal);
    push(...b,nx,ny,nz,color,rough,metal);
    push(...c,nx,ny,nz,color,rough,metal);
    push(...a,nx,ny,nz,color,rough,metal);
    push(...c,nx,ny,nz,color,rough,metal);
    push(...d,nx,ny,nz,color,rough,metal);
  };
  const hw=W/2,hd=D/2,bv=.011,sideH=H*.70,inW=hw-bv,inD=hd-bv,botW=hw-.004,botD=hd-.004;
  // Four rings from bottom contact edge up to the flat top face (CCW viewed from above).
  const ring=(rx,rz,y)=>[[-rx,y,rz],[rx,y,rz],[rx,y,-rz],[-rx,y,-rz]];
  const r0=ring(botW,botD,0);
  const r1=ring(hw,hd,.0025);
  const r2=ring(hw,hd,sideH);
  const r3=ring(inW,inD,H);
  const edgeNormals=[[0,0,1],[1,0,0],[0,0,-1],[-1,0,0]];
  for(let i=0;i<4;i++){
    const j=(i+1)%4,[ex,ey,ez]=edgeNormals[i];
    // Underside shadow lip.
    quad(r0[i],r0[j],r1[j],r1[i],ex,-.4,ez,baseCol,.42,.08);
    // Vertical ground-glass side walls.
    quad(r1[i],r1[j],r2[j],r2[i],ex,0,ez,sideCol,.20,.16);
    // 45-degree pale sea-glass chamfered top bevels catching desk light.
    quad(r2[i],r2[j],r3[j],r3[i],ex*.62,.78,ez*.62,bevelCol,.12,.18);
  }
  // Flat top core beneath the emulsion plane and flat underside.
  quad(r3[0],r3[1],r3[2],r3[3],0,1,0,topCol,.08,.18);
  quad(r0[3],r0[2],r0[1],r0[0],0,-1,0,baseCol,.5,.05);

  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
  geo.setAttribute('deskFinish',new T.Uint8BufferAttribute(fin,2,true));
  geo.computeBoundingBox();geo.computeBoundingSphere();
  return geo;
}

function bezierSample(p0,p1,p2,p3,s){
  const u=1-s,u2=u*u,s2=s*s;
  const x=u2*u*p0[0]+3*u2*s*p1[0]+3*u*s2*p2[0]+s2*s*p3[0];
  const y=u2*u*p0[1]+3*u2*s*p1[1]+3*u*s2*p2[1]+s2*s*p3[1];
  const dx=3*u2*(p1[0]-p0[0])+6*u*s*(p2[0]-p1[0])+3*s2*(p3[0]-p2[0]);
  const dy=3*u2*(p1[1]-p0[1])+6*u*s*(p2[1]-p1[1])+3*s2*(p3[1]-p2[1]);
  const len=Math.hypot(dx,dy)||1;
  return {x,y,tx:dx/len,ty:dy/len};
}

// Parametric curved particle tracks inside the cover-slip window (normalized 0..1).
// Echoes the notebook's particle-tracks illustration (opposite-curving gold & lilac arcs,
// fine radiating rays, and a curling low-momentum spiral), with no invented data plot.
function buildTracks(){
  const vx=.45,vy=.53;
  const primary=[
    {color:[255,234,154],width:3.6,pts:[[vx,vy],[.55,.29],[.73,.12],[.96,.10]]},
    {color:[236,192,248],width:3.4,pts:[[vx,vy],[.63,.43],[.82,.50],[.97,.68]]},
    {color:[228,184,242],width:3.2,pts:[[vx,vy],[.29,.60],[.14,.74],[.04,.94]]},
    {color:[250,224,154],width:2.3,pts:[[vx,vy],[.36,.35],[.22,.19],[.06,.13]]},
  ];
  const rays=[
    [vx,vy,.31,.35,.17,.26,.05,.22],
    [vx,vy,.33,.48,.20,.46,.06,.49],
    [vx,vy,.35,.59,.24,.68,.13,.82],
    [vx,vy,.47,.33,.52,.19,.60,.06],
    [vx,vy,.58,.59,.70,.73,.83,.90],
    [vx,vy,.46,.68,.49,.81,.56,.95],
    [vx,vy,.57,.38,.71,.28,.88,.23],
  ].map(([x0,y0,x1,y1,x2,y2,x3,y3])=>({
    color:[232,226,196],width:1.4,pts:[[x0,y0],[x1,y1],[x2,y2],[x3,y3]],ray:true,
  }));

  const sampled=[];
  for(const spec of [...primary,...rays]){
    const steps=spec.ray?14:26;
    const pts=[];
    for(let i=0;i<=steps;i++)pts.push(bezierSample(...spec.pts,i/steps));
    sampled.push({color:spec.color,width:spec.width,ray:Boolean(spec.ray),pts});
  }

  // Tightly curling low-momentum spiral beside the vertex.
  const spiralPts=[];
  const cx=.29,cy=.35,turns=1.45,steps=32;
  for(let i=0;i<=steps;i++){
    const t=i/steps;
    const a=.4+t*turns*Math.PI*2;
    const r=.105*(1-t*.76);
    const x=cx+Math.cos(a)*r*.78,y=cy+Math.sin(a)*r*1.12;
    const tx=-Math.sin(a)*.78,ty=Math.cos(a)*1.12;
    const len=Math.hypot(tx,ty)||1;
    spiralPts.push({x,y,tx:tx/len,ty:ty/len});
  }
  sampled.push({color:[200,242,236],width:2.0,ray:false,pts:spiralPts});

  const beads=[];
  for(let t=0;t<4;t++){
    const pts=sampled[t].pts;
    for(const idx of [6,12,18,23]){
      if(pts[idx])beads.push({x:pts[idx].x,y:pts[idx].y,color:sampled[t].color});
    }
  }
  return {vx,vy,tracks:sampled,beads};
}

// Paint the quiet daylight surface: sandblasted frosted-glass label end on the left,
// smoked crown-glass cover slip on the right with whisper-faint etched hairlines.
// Kept opaque across the plate so alphaTest=0.12 never clips thin text or dims emissive tracks.
function paintDaylight(ctx,W,H,scene){
  // Outer bevel margin matching the glass body.
  ctx.fillStyle='#244045';
  ctx.fillRect(0,0,W,H);

  // Left sandblasted frosted-glass end carrying only the public label from #about-physics.
  const fEnd=W*.265;
  const frost=ctx.createLinearGradient(0,0,fEnd,H);
  frost.addColorStop(0,'#c6d2cc');
  frost.addColorStop(.55,'#bccac4');
  frost.addColorStop(1,'#aebdb7');
  ctx.fillStyle=frost;
  ctx.fillRect(4,4,fEnd-6,H-8);
  let seed=31871;
  const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
  for(let i=0;i<520;i++){
    ctx.fillStyle=rand()>.5?'rgba(255,255,255,.16)':'rgba(48,66,64,.08)';
    ctx.fillRect(5+rand()*(fEnd-10),5+rand()*(H-10),1.5+rand()*2,1.5+rand()*2);
  }
  ctx.strokeStyle='rgba(78,104,100,.48)';ctx.lineWidth=2;
  ctx.strokeRect(4,4,fEnd-6,H-8);

  // Faint graphite/etched specimen label on the frosted end.
  const fx=fEnd*.51;
  ctx.save();
  ctx.fillStyle='rgba(34,46,44,.86)';
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='700 56px Georgia, serif';
  ctx.fillText('H',fx-24,H*.40);
  ctx.font='700 34px Georgia, serif';
  ctx.fillText('±±',fx+19,H*.29);
  ctx.strokeStyle='rgba(58,76,73,.52)';ctx.lineWidth=2.2;
  ctx.beginPath();ctx.moveTo(15,H*.56);ctx.lineTo(fEnd-15,H*.56);ctx.stroke();
  ctx.fillStyle='rgba(38,52,50,.82)';
  // The public page says "a search for a doubly charged Higgs boson": the label says search too.
  ctx.font='700 20px "IBM Plex Mono", monospace';
  ctx.fillText('SEARCH',fx,H*.68,fEnd-16);
  ctx.fillText('IMSA\u2013CMS',fx,H*.84,fEnd-16);
  ctx.restore();

  // Right smoked optical-glass viewing window + raised cover slip border.
  const wx=W*.285,wy=H*.055,ww=W*.695,wh=H*.89;
  const glass=ctx.createLinearGradient(wx,wy,wx+ww,wy+wh);
  glass.addColorStop(0,'#213935');
  glass.addColorStop(.52,'#1a302d');
  glass.addColorStop(1,'#1f3632');
  ctx.fillStyle=glass;
  ctx.fillRect(wx,wy,ww,wh);

  // Crisp pale sea-glass rim of the thin cover slip.
  ctx.strokeStyle='rgba(176,204,194,.42)';ctx.lineWidth=2.6;
  ctx.strokeRect(wx+1.5,wy+1.5,ww-3,wh-3);
  ctx.strokeStyle='rgba(216,236,228,.18)';ctx.lineWidth=1.2;
  ctx.strokeRect(wx+6,wy+6,ww-12,wh-12);

  // Subtle corner optical fiducial marks inside the cover slip.
  ctx.strokeStyle='rgba(156,192,186,.32)';ctx.lineWidth=1.5;
  const m=16,tick=13;
  for(const [cx,cy,sx,sy] of [[wx+m,wy+m,1,1],[wx+ww-m,wy+m,-1,1],[wx+m,wy+wh-m,1,-1],[wx+ww-m,wy+wh-m,-1,-1]]){
    ctx.beginPath();
    ctx.moveTo(cx,cy+sy*tick);ctx.lineTo(cx,cy);ctx.lineTo(cx+sx*tick,cy);
    ctx.stroke();
  }

  // Whisper-faint scratched hairlines in daylight so it reads as quiet glass until lit.
  ctx.save();
  ctx.beginPath();ctx.rect(wx+4,wy+4,ww-8,wh-8);ctx.clip();
  for(const tr of scene.tracks){
    ctx.strokeStyle=tr.ray?'rgba(164,196,192,.06)':'rgba(182,214,208,.11)';
    ctx.lineWidth=tr.width*.55;
    ctx.beginPath();
    for(let i=0;i<tr.pts.length;i++){
      const px=wx+tr.pts[i].x*ww,py=wy+tr.pts[i].y*wh;
      if(i)ctx.lineTo(px,py);else ctx.moveTo(px,py);
    }
    ctx.stroke();
  }
  // Subtle diagonal crown-glass surface reflection.
  const sheen=ctx.createLinearGradient(wx,wy,wx+ww*.85,wy+wh);
  sheen.addColorStop(0,'rgba(220,242,238,0)');
  sheen.addColorStop(.38,'rgba(220,242,238,0)');
  sheen.addColorStop(.47,'rgba(228,248,244,.16)');
  sheen.addColorStop(.54,'rgba(228,248,244,0)');
  sheen.addColorStop(1,'rgba(220,242,238,0)');
  ctx.fillStyle=sheen;ctx.fillRect(wx,wy,ww,wh);
  ctx.restore();
}

// Paint the lamplit emissive texture: black over the frosted label end, luminous curved
// tracks inside the glass window, and a live anisotropic specular glint sliding along them.
function paintEmissive(ctx,W,H,scene,trackGlow,glintPos,glintAngle,tiltMag){
  ctx.fillStyle='#000000';
  ctx.fillRect(0,0,W,H);
  const wx=W*.285,wy=H*.055,ww=W*.695,wh=H*.89;
  ctx.save();
  ctx.beginPath();ctx.rect(wx+3,wy+3,ww-6,wh-6);ctx.clip();

  // Soft sliding specular sheen across the cover slip when tilted or lamplit.
  const sheenAmt=clamp(trackGlow*.26+tiltMag*.52,0,.62);
  if(sheenAmt>.01){
    const ca=Math.cos(glintAngle),sa=Math.sin(glintAngle);
    const cx=wx+(.5+glintPos*.42)*ww,cy=wy+(.5-glintPos*.28)*wh;
    const span=ww*.34;
    const grad=ctx.createLinearGradient(cx-ca*span,cy-sa*span,cx+ca*span,cy+sa*span);
    grad.addColorStop(0,'rgba(255,244,218,0)');
    grad.addColorStop(.34,'rgba(255,244,218,0)');
    grad.addColorStop(.50,'rgba(255,248,230,'+(sheenAmt*.34).toFixed(3)+')');
    grad.addColorStop(.66,'rgba(255,244,218,0)');
    grad.addColorStop(1,'rgba(255,244,218,0)');
    ctx.fillStyle=grad;ctx.fillRect(wx,wy,ww,wh);
  }

  // Etched cover-slip edge catching the warm beam.
  if(trackGlow>.02){
    ctx.strokeStyle='rgba(244,234,202,'+(trackGlow*.36).toFixed(3)+')';
    ctx.lineWidth=2.4;
    ctx.strokeRect(wx+3,wy+3,ww-6,wh-6);
  }

  const hx=Math.cos(glintAngle),hy=Math.sin(glintAngle);
  const bandX=.5+glintPos*.48,bandY=.5-glintPos*.26;
  const baseVis=clamp(trackGlow,0,1);
  // Tilting in daylight catches a subtle cool glint along the etched grooves without lighting them up.
  const etchCatch=tiltMag*.32;

  if(baseVis>.01 || etchCatch>.01){
    ctx.lineCap='round';
    // Soft luminous bloom halo underneath the primary curved tracks when lamplit.
    if(baseVis>.05){
      for(const tr of scene.tracks){
        if(tr.ray)continue;
        const [r,g,b]=tr.color;
        ctx.strokeStyle=`rgba(${r},${g},${b},${(baseVis*.28).toFixed(3)})`;
        ctx.lineWidth=tr.width*2.6;
        ctx.beginPath();
        for(let i=0;i<tr.pts.length;i++){
          const px=wx+tr.pts[i].x*ww,py=wy+tr.pts[i].y*wh;
          if(i)ctx.lineTo(px,py);else ctx.moveTo(px,py);
        }
        ctx.stroke();
      }
    }

    // Per-segment anisotropic groove reflection so the glint travels along each curve as it tilts.
    for(const tr of scene.tracks){
      const [r,g,b]=tr.color;
      const pts=tr.pts;
      for(let i=0;i<pts.length-1;i++){
        const a=pts[i],bb=pts[i+1];
        const mx=(a.x+bb.x)*.5,my=(a.y+bb.y)*.5;
        const nx=-a.ty,ny=a.tx;
        const align=Math.abs(nx*hx+ny*hy);
        const dist=Math.abs((mx-bandX)*hx+(my-bandY)*hy);
        const band=Math.exp(-(dist*dist)/.042);
        const glint=band*(.30+.70*align*align);
        const segAlpha=clamp(baseVis*(tr.ray?.52:.86)+glint*(baseVis*.90+etchCatch),0,1);
        if(segAlpha<.015)continue;
        const hot=clamp(glint*(baseVis*.95+etchCatch*.85),0,1);
        const cr=Math.round(r+(255-r)*hot);
        const cg=Math.round(g+(252-g)*hot);
        const cb=Math.round(b+(236-b)*hot);
        ctx.strokeStyle=`rgba(${cr},${cg},${cb},${segAlpha.toFixed(3)})`;
        ctx.lineWidth=tr.width*(1+hot*.62);
        ctx.beginPath();
        ctx.moveTo(wx+a.x*ww,wy+a.y*wh);
        ctx.lineTo(wx+bb.x*ww,wy+bb.y*wh);
        ctx.stroke();
      }
    }

    // Small rose-cream collision vertex dot and ionization beads.
    const vx=wx+scene.vx*ww,vy=wy+scene.vy*wh;
    const vDist=Math.hypot(scene.vx-bandX,scene.vy-bandY);
    const vHot=Math.exp(-(vDist*vDist)/.06);
    const vAlpha=clamp(baseVis*.95+vHot*(baseVis*.5+etchCatch*.45),0,1);
    if(vAlpha>.02){
      const halo=ctx.createRadialGradient(vx,vy,0,vx,vy,15);
      halo.addColorStop(0,'rgba(252,196,214,'+(vAlpha*.90).toFixed(3)+')');
      halo.addColorStop(.45,'rgba(255,228,186,'+(vAlpha*.38).toFixed(3)+')');
      halo.addColorStop(1,'rgba(255,228,186,0)');
      ctx.fillStyle=halo;ctx.beginPath();ctx.arc(vx,vy,15,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='rgba(255,234,240,'+vAlpha.toFixed(3)+')';
      ctx.beginPath();ctx.arc(vx,vy,4.2,0,Math.PI*2);ctx.fill();
    }
    for(const bead of scene.beads){
      const bx=wx+bead.x*ww,by=wy+bead.y*wh;
      const dist=Math.abs((bead.x-bandX)*hx+(bead.y-bandY)*hy);
      const hot=Math.exp(-(dist*dist)/.038);
      const ba=clamp(baseVis*.64+hot*(baseVis*.65+etchCatch*.55),0,1);
      if(ba<.03)continue;
      const [r,g,b]=bead.color;
      ctx.fillStyle=`rgba(${Math.round(r+(255-r)*hot)},${Math.round(g+(252-g)*hot)},${Math.round(b+(238-b)*hot)},${ba.toFixed(3)})`;
      ctx.beginPath();ctx.arc(bx,by,2.1+hot*1.5,0,Math.PI*2);ctx.fill();
    }
  }
  ctx.restore();
}

export default function higgsSlide(desk){
  const {T,model,camera,stage}=desk;
  const finishMat=findFinishMaterial(T,model.desk);
  const scopeBase=model.scopeScreen;
  if(!finishMat || !scopeBase)return;

  const narrow=model.lamp.position.x<3;
  const W=.62,D=.28,H=.013,hw=W/2,hd=D/2;
  const bodyGeo=buildGlassBody(T,W,D,H);

  const trackScene=buildTracks();
  const CW=512,CH=256,PW=CW,PH=CH;
  const dayCanvas=document.createElement('canvas');dayCanvas.width=CW;dayCanvas.height=CH;
  const dayCtx=dayCanvas.getContext('2d');dayCtx.scale(CW/PW,CH/PH);
  paintDaylight(dayCtx,PW,PH,trackScene);
  const dayTex=new T.CanvasTexture(dayCanvas);
  dayTex.colorSpace=T.SRGBColorSpace;dayTex.anisotropy=4;

  const glowCanvas=document.createElement('canvas');glowCanvas.width=CW;glowCanvas.height=CH;
  const glowCtx=glowCanvas.getContext('2d');glowCtx.scale(CW/PW,CH/PH);
  paintEmissive(glowCtx,PW,PH,trackScene,0,0,.64,0);
  const glowTex=new T.CanvasTexture(glowCanvas);
  glowTex.colorSpace=T.SRGBColorSpace;glowTex.anisotropy=4;

  // Reuse the oscilloscope glass material's compiled transparent+emissive shader program.
  const topMat=scopeBase.clone();
  topMat.map=dayTex;
  topMat.emissive.set(0xfff2d8);
  topMat.emissiveMap=glowTex;
  topMat.emissiveIntensity=1.55;
  topMat.roughness=.15;
  topMat.metalness=.10;
  topMat.onBeforeCompile=scopeBase.onBeforeCompile;
  topMat.customProgramCacheKey=scopeBase.customProgramCacheKey;

  const topGeo=new T.PlaneGeometry(W-.022,D-.022);
  topGeo.rotateX(-Math.PI/2);

  const root=new T.Group();
  root.userData.detail='higgs-slide';
  // Rest flat on the green leather blotter beside Cinna's notebook: directly to its left on
  // wide screens, and in the clear space between notebook and letters on narrow screens.
  root.position.set(narrow?.64:.12,.0435,narrow?.56:-.36);
  root.rotation.y=narrow?.12:.19;
  if(narrow)root.scale.setScalar(.72);

  const plate=new T.Group();
  root.add(plate);
  const contactMat=findContactMaterial(T,model.world);
  const contactGeo=contactMat?new T.PlaneGeometry(W*1.16,D*1.38):null;
  const contact=contactGeo?new T.Mesh(contactGeo,contactMat):null;
  if(contact){
    contact.rotation.x=-Math.PI/2;
    contact.position.y=.0012;
    root.add(contact);
  }
  const bodyMesh=new T.Mesh(bodyGeo,finishMat);
  bodyMesh.castShadow=true;bodyMesh.receiveShadow=false;
  plate.add(bodyMesh);
  const topMesh=new T.Mesh(topGeo,topMat);
  topMesh.position.y=H+.0006;
  topMesh.castShadow=false;topMesh.receiveShadow=true;
  plate.add(topMesh);

  model.desk.add(root);
  desk.touchable(root);

  let hoverAmount=0,pointerOffX=0,pointerOffY=0;
  let tiltX=0,tiltZ=0,velX=0,velZ=0;
  let dragging=false,dragGoalX=0,dragGoalZ=0;
  let rockPhase=1,reducedCatch=false;
  let glow=0,lastPaintKey='',lastPaintTime=0,wasTilting=false;

  const lampOrigin=new T.Vector3(),lightAxis=new T.Vector3();
  const slidePos=new T.Vector3(),incident=new T.Vector3(),projected=new T.Vector3();

  function applyPose(){
    plate.rotation.set(tiltX,0,tiltZ);
    // Keep the lowest glass edge resting on the blotter so tilting never clips through it.
    plate.position.y=hw*Math.abs(Math.sin(tiltZ))+hd*Math.abs(Math.sin(tiltX));
    if(contact){
      contact.position.set(-tiltZ*hw*.22,.0012,tiltX*hd*.22);
      contact.scale.set(1+Math.abs(tiltZ)*.25,1+Math.abs(tiltX)*.25,1);
    }
  }

  function lampCatch(){
    const night=desk.night();
    if(night<=.002)return {goal:0,lampAngleOffset:0};
    const shade=model.details.get('shade');
    if(!shade)return {goal:0,lampAngleOffset:0};
    shade.getWorldPosition(lampOrigin);
    lightAxis.set(0,-1,0).transformDirection(shade.matrixWorld);
    root.getWorldPosition(slidePos);
    incident.copy(slidePos).sub(lampOrigin).normalize();
    const dot=lightAxis.dot(incident);
    // Wide default shade hits dot≈0.68 (peaks ~0.78); narrow hits ~0.76 (peaks ~0.97).
    const low=narrow?.785:.685,span=narrow?.110:.068;
    const beamHit=desk.lampOn() && lightAxis.x<-.38 ? smooth(low,low+span,dot) : 0;
    // Tilting the slide toward the right-rear lamp catches the beam even from its edge.
    const tiltBoost=desk.lampOn()?clamp((-tiltZ*1.6-tiltX*.9),0,.55):0;
    const goal=night*clamp(beamHit+tiltBoost,0,1);
    const lampAngleOffset=clamp((lightAxis.x+.50)*1.3,-.6,.6);
    return {goal,lampAngleOffset};
  }

  function repaintIfNeeded(time,lampAngleOffset,throttle=false){
    const tiltMag=clamp(Math.hypot(tiltX,tiltZ)/.22,0,1);
    const glintPos=clamp(-tiltZ*3.6+tiltX*2.2+lampAngleOffset*.65,-1.15,1.15);
    const glintAngle=.64+tiltZ*2.3-tiltX*1.8+lampAngleOffset*.45;
    const key=[
      Math.round(glow*40),
      Math.round(glintPos*28),
      Math.round(glintAngle*22),
      Math.round(tiltMag*24),
    ].join('/');
    if(key===lastPaintKey || (throttle && time-lastPaintTime<32))return false;
    lastPaintKey=key;lastPaintTime=time;
    paintEmissive(glowCtx,PW,PH,trackScene,glow,glintPos,glintAngle,tiltMag);
    glowTex.needsUpdate=true;
    return true;
  }

  function onPointerMove(e){
    if(desk.reduced() || hoverAmount<=0 || dragging || e.pointerType!=='mouse')return;
    const rect=stage.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    root.getWorldPosition(projected);
    projected.project(camera);
    const sx=(projected.x*.5+.5)*rect.width+rect.left;
    const sy=(-projected.y*.5+.5)*rect.height+rect.top;
    const nx=clamp((e.clientX-sx)/Math.max(24,rect.width*.042),-1,1);
    const ny=clamp((e.clientY-sy)/Math.max(18,rect.height*.032),-1,1);
    if(Math.abs(nx-pointerOffX)>.03 || Math.abs(ny-pointerOffY)>.03){
      pointerOffX=nx;pointerOffY=ny;
      desk.redraw();
    }
  }
  function onPointerEnd(){
    if(!dragging)return;
    dragging=false;
    dragGoalX=0;dragGoalZ=0;
    desk.redraw();
  }
  stage.addEventListener('pointermove',onPointerMove,{passive:true});
  window.addEventListener('pointerup',onPointerEnd,{passive:true});
  window.addEventListener('pointercancel',onPointerEnd,{passive:true});

  applyPose();
  desk.shadows();

  return {
    parts:['higgs-slide'],
    hover(id,amount){
      if(id!=='higgs-slide')return false;
      hoverAmount=amount;
      if(amount===0){pointerOffX=0;pointerOffY=0;}
      return false;
    },
    tap(part){
      if(part!=='higgs-slide')return false;
      dragging=false;
      if(desk.reduced()){
        reducedCatch=!reducedCatch;
        tiltX=reducedCatch?-.10:0;
        tiltZ=reducedCatch?-.16:0;
        velX=velZ=0;
        applyPose();
        const {goal,lampAngleOffset}=lampCatch();
        glow=goal;
        repaintIfNeeded(performance.now(),lampAngleOffset,false);
        desk.shadows();desk.redraw();
        return true;
      }
      rockPhase=0;
      desk.redraw();
      return true;
    },
    drag(part,dx,dy){
      if(part!=='higgs-slide')return false;
      rockPhase=1;
      if(desk.reduced()){
        reducedCatch=true;
        tiltZ=clamp(tiltZ-dx*3.2,-.24,.24);
        tiltX=clamp(tiltX+dy*3.2,-.24,.24);
        applyPose();
        const {goal,lampAngleOffset}=lampCatch();
        glow=goal;
        repaintIfNeeded(performance.now(),lampAngleOffset,false);
        return true;
      }
      dragging=true;
      dragGoalZ=clamp(dragGoalZ-dx*3.8,-.26,.26);
      dragGoalX=clamp(dragGoalX+dy*3.8,-.24,.24);
      return true;
    },
    frame(time,dt){
      let goalX=0,goalZ=0;
      const reduced=desk.reduced();
      if(reduced){
        if(reducedCatch && !dragging){goalX=-.10;goalZ=-.16;}
        else if(hoverAmount>0 && !dragging){goalX=-.06;goalZ=-.12;}
      }else if(dragging){
        goalX=dragGoalX;goalZ=dragGoalZ;
      }else if(rockPhase<1){
        rockPhase=Math.min(1,rockPhase+dt/1.08);
        const env=Math.sin(Math.PI*rockPhase);
        goalZ=-.18*env*Math.cos(Math.PI*rockPhase*1.35);
        goalX=-.12*env*Math.sin(Math.PI*rockPhase*1.15);
      }else if(hoverAmount>0){
        goalZ=hoverAmount*(-.08-pointerOffX*.13);
        goalX=hoverAmount*(-.04+pointerOffY*.12);
      }

      let tiltMoving=false;
      if(reduced){
        if(!dragging && (tiltX!==goalX || tiltZ!==goalZ)){
          tiltX=goalX;tiltZ=goalZ;velX=velZ=0;applyPose();
        }
      }else{
        const k=dragging?145:88,c=dragging?22:14.5;
        velX+=((goalX-tiltX)*k-velX*c)*dt;
        velZ+=((goalZ-tiltZ)*k-velZ*c)*dt;
        tiltX+=velX*dt;
        tiltZ+=velZ*dt;
        if(Math.abs(tiltX-goalX)<.0008 && Math.abs(velX)<.004 &&
           Math.abs(tiltZ-goalZ)<.0008 && Math.abs(velZ)<.004){
          tiltX=goalX;tiltZ=goalZ;velX=velZ=0;
        }else{
          tiltMoving=true;
        }
        applyPose();
      }

      const {goal,lampAngleOffset}=lampCatch();
      let glowMoving=false;
      if(reduced || Math.abs(glow-goal)<.004){
        glow=goal;
      }else{
        glow+=(goal-glow)*(1-Math.exp(-dt*9.5));
        glowMoving=true;
      }

      const moving=tiltMoving || glowMoving || rockPhase<1;
      repaintIfNeeded(time,lampAngleOffset,moving);
      if(!tiltMoving && wasTilting)desk.shadows();
      wasTilting=tiltMoving;
      return moving;
    },
    dispose(){
      stage.removeEventListener('pointermove',onPointerMove);
      window.removeEventListener('pointerup',onPointerEnd);
      window.removeEventListener('pointercancel',onPointerEnd);
      root.removeFromParent();
      bodyGeo.dispose();topGeo.dispose();contactGeo?.dispose();
      topMat.dispose();dayTex.dispose();glowTex.dispose();
    },
  };
}
