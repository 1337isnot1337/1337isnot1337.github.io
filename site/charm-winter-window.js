// Northern-winter window frost and snowy conifers (December through February).
// Loads lazily through desk-charms.js only in winter months and never in performance or software mode.
const MW=192,MH=96,W=768,H=384,PW=W,PH=H;
const PAD_U=2/W,PAD_V=2/H;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));

function prng(seed){
  let s=seed>>>0;
  return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
}

// Curved, feathery ice plume: crisp bright crystal ribs and dense translucent lace over rime.
function drawFrostScroll(ctx,x0,y0,angle,length,curve,weight,rand){
  const steps=Math.max(10,Math.ceil(length/2.6));
  let x=x0,y=y0;
  ctx.save();
  ctx.lineCap='round';
  ctx.beginPath();
  ctx.moveTo(x0,y0);
  for(let i=1;i<=steps;i++){
    const t=i/steps,a=angle+curve*t*(.65+.55*t);
    x+=Math.cos(a)*(length/steps);
    y+=Math.sin(a)*(length/steps);
    ctx.lineTo(x,y);
  }
  // Keep the ink constant and vary its opacity without parsing a color for every rib.
  ctx.strokeStyle='#deeefc';
  ctx.globalAlpha=Math.round(120*weight)/1000;
  ctx.lineWidth=6.5*weight;
  ctx.stroke();

  x=x0;y=y0;
  for(let i=1;i<=steps;i++){
    const t=i/steps,a=angle+curve*t*(.65+.55*t),stepLen=length/steps;
    const nx=x+Math.cos(a)*stepLen,ny=y+Math.sin(a)*stepLen;
    const taper=1-t*.72,fade=taper*weight;
    ctx.strokeStyle='#fcfeff';
    ctx.globalAlpha=Math.round(1000*clamp(.68*fade,.08,.82))/1000;
    ctx.lineWidth=Math.max(.55,(1.45-t*.85)*weight);
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(nx,ny);ctx.stroke();
    if(t>.06 && t<.96){
      const profile=Math.sin(Math.pow(t,.66)*Math.PI);
      const frond=length*(.18+.14*rand())*profile*weight;
      if(frond>2.6){
        for(const side of [-1,1]){
          const fa=a+side*(.56+.24*rand())+curve*.12;
          const mx=nx+Math.cos(fa)*frond*.55,my=ny+Math.sin(fa)*frond*.55;
          const fx=nx+Math.cos(fa+side*.20)*frond,fy=ny+Math.sin(fa+side*.20)*frond;
          ctx.strokeStyle='#f4faff';
          ctx.globalAlpha=Math.round(1000*clamp(.52*fade,.06,.66))/1000;
          ctx.lineWidth=Math.max(.45,(1.0-t*.48)*weight);
          ctx.beginPath();ctx.moveTo(nx,ny);ctx.quadraticCurveTo(mx,my,fx,fy);ctx.stroke();
          if(frond>8.5){
            ctx.strokeStyle='#fafdff';
            ctx.globalAlpha=Math.round(1000*clamp(.40*fade,.05,.52))/1000;
            ctx.lineWidth=.5;
            ctx.beginPath();
            for(const st of [.35,.66]){
              const bx=nx+(fx-nx)*st,by=ny+(fy-ny)*st,sub=frond*(.34-.12*st);
              for(const s2 of [-1,1]){
                const sa=fa+s2*.64;
                ctx.moveTo(bx,by);ctx.lineTo(bx+Math.cos(sa)*sub,by+Math.sin(sa)*sub);
              }
            }
            ctx.stroke();
          }
        }
      }
    }
    x=nx;y=ny;
  }
  ctx.restore();
}

function paintPane(ctx,ox,oy,pw,ph,seed,isLower){
  const rand=prng(seed);
  ctx.save();
  ctx.beginPath();ctx.rect(ox,oy,pw,ph);ctx.clip();

  // Translucent rime beds in the corners (light enough that the crystal lace stays crisp).
  const corners=[
    [ox,oy,1,1,isLower?.42:.38,isLower?110:112,isLower?74:76],
    [ox+pw,oy,-1,1,isLower?.42:.38,isLower?110:112,isLower?74:76],
    [ox,oy+ph,1,-1,isLower?.60:.48,isLower?148:120,isLower?102:82],
    [ox+pw,oy+ph,-1,-1,isLower?.60:.48,isLower?148:120,isLower?102:82],
  ];
  for(const [cx,cy,sx,sy,alpha,rx,ry] of corners){
    for(const [oxf,oyf,sxf,syf,af] of [[0,0,1,1,1],[.26,.04,.74,.52,.52],[.04,.22,.54,.74,.48]]){
      ctx.save();
      ctx.translate(cx+sx*rx*oxf,cy+sy*ry*oyf);
      ctx.scale(rx*sxf,ry*syf);
      const grad=ctx.createRadialGradient(0,0,0,0,0,1);
      grad.addColorStop(0,'rgba(242,249,255,'+(alpha*af).toFixed(3)+')');
      grad.addColorStop(.40,'rgba(230,242,253,'+(alpha*af*.62).toFixed(3)+')');
      grad.addColorStop(.74,'rgba(220,236,250,'+(alpha*af*.20).toFixed(3)+')');
      grad.addColorStop(1,'rgba(215,233,248,0)');
      ctx.fillStyle=grad;
      ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.fill();
      ctx.restore();
    }

    // Sweeping curved frost feathers curling inward from each corner rabbet.
    const baseAngle=Math.atan2(sy,sx);
    const plumes=isLower && sy<0 ? 8 : 6;
    for(let i=0;i<plumes;i++){
      const spread=(i/(plumes-1)-.5)*1.32+(rand()-.5)*.11;
      const a=baseAngle+spread;
      const reach=isLower && sy<0 ? 60+rand()*56 : 40+rand()*44;
      const len=reach*(.72+.36*(1-Math.abs(spread)));
      const curve=(spread>=0?.48:-.48)+(rand()-.5)*.55;
      drawFrostScroll(ctx,cx+sx*(2+rand()*6),cy+sy*(2+rand()*5),a,len,curve,isLower && sy<0 ? 1.05 : .84,rand);
    }
  }

  // Soft feathery rime hugging the bottom rail (soft puffs, no hard cartoon wave edge).
  const sillH=isLower?22:12;
  const sillGrad=ctx.createLinearGradient(0,oy+ph-sillH,0,oy+ph);
  sillGrad.addColorStop(0,'rgba(225,240,252,0)');
  sillGrad.addColorStop(.55,'rgba(234,245,254,'+(isLower?.28:.18)+')');
  sillGrad.addColorStop(1,'rgba(246,251,255,'+(isLower?.62:.42)+')');
  ctx.fillStyle=sillGrad;
  ctx.fillRect(ox,oy+ph-sillH,pw,sillH);

  // Irregular soft frost puffs and low curling frost wisps along the cold sill.
  const puffs=isLower?11:7;
  for(let i=0;i<puffs;i++){
    const px=ox+(i+.2+rand()*.6)*(pw/puffs);
    const pr=(isLower?18:11)+rand()*(isLower?20:10);
    const py=oy+ph-2;
    ctx.save();ctx.translate(px,py);ctx.scale(pr*1.35,pr*.72);
    const g=ctx.createRadialGradient(0,0,0,0,0,1);
    const pa=(isLower?.30:.18)+rand()*.16;
    g.addColorStop(0,'rgba(244,250,255,'+pa.toFixed(3)+')');
    g.addColorStop(.55,'rgba(232,243,253,'+(pa*.45).toFixed(3)+')');
    g.addColorStop(1,'rgba(220,236,250,0)');
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.fill();
    ctx.restore();
    if(isLower && i%2===0){
      const dir=rand()>.5?1:-1;
      drawFrostScroll(ctx,px,py,-Math.PI/2+dir*(.78+rand()*.36),20+rand()*18,-dir*.72,.72,rand);
    }
  }

  // Thin condensation rim along the vertical stiles and top rail.
  for(const side of [0,1]){
    const gx=side?ox+pw:ox,dir=side?-1:1;
    const sideGrad=ctx.createLinearGradient(gx,0,gx+dir*18,0);
    sideGrad.addColorStop(0,'rgba(240,248,255,'+(isLower?.48:.34)+')');
    sideGrad.addColorStop(.5,'rgba(230,242,252,'+(isLower?.18:.12)+')');
    sideGrad.addColorStop(1,'rgba(225,240,252,0)');
    ctx.fillStyle=sideGrad;
    ctx.fillRect(side?ox+pw-18:ox,oy,18,ph);
  }
  const topGrad=ctx.createLinearGradient(0,oy,0,oy+12);
  topGrad.addColorStop(0,'rgba(238,247,255,'+(isLower?.36:.28)+')');
  topGrad.addColorStop(1,'rgba(225,240,252,0)');
  ctx.fillStyle=topGrad;
  ctx.fillRect(ox,oy,pw,12);

  // Fine ice-crystal grain woven through the frosted corners.
  const specks=isLower?420:280;
  ctx.fillStyle='#fcfeff';
  for(let i=0;i<specks;i++){
    const corner=corners[i%4];
    const r=Math.pow(rand(),1.35),theta=rand()*Math.PI*.5;
    const x=corner[0]+corner[2]*Math.cos(theta)*corner[5]*r*1.08;
    const y=corner[1]+corner[3]*Math.sin(theta)*corner[6]*r*1.08;
    if(x<ox||x>ox+pw||y<oy||y>oy+ph)continue;
    const a=(1-r)*(.16+rand()*.34);
    const sz=.8+rand()*1.6;
    ctx.globalAlpha=Math.round(1000*a)/1000;
    ctx.fillRect(x,y,sz,sz);
  }
  ctx.restore();
}

function pairGeometry(T,w,h,y,z,x0,x1,v0,v1){
  const hw=w/2,hh=h/2;
  const positions=[],normals=[],uvs=[],indices=[];
  const quads=[
    [x0,PAD_U,.5-PAD_U],
    [x1,.5+PAD_U,1-PAD_U],
  ];
  let base=0;
  for(const [cx,u0,u1] of quads){
    positions.push(
      cx-hw,y-hh,z, cx+hw,y-hh,z,
      cx+hw,y+hh,z, cx-hw,y+hh,z,
    );
    for(let i=0;i<4;i++)normals.push(0,0,1);
    uvs.push(u0,v0+PAD_V, u1,v0+PAD_V, u1,v1-PAD_V, u0,v1-PAD_V);
    indices.push(base,base+1,base+2, base,base+2,base+3);
    base+=4;
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function applyConiferSnow(T,outdoors){
  const needles=outdoors?.children.find(m=>
    m.isMesh && m.material?.isMeshStandardMaterial && m.material.side===T.DoubleSide && m.geometry.attributes.color
  );
  if(!needles)return ()=>{};
  const pos=needles.geometry.attributes.position;
  const col=needles.geometry.attributes.color;
  const orig=new Float32Array(col.array);
  const oldDeep=new T.Color(0x27483d),oldLight=new T.Color(0x90914b);
  // Keep deep spruce green underneath so sunlit snow caps on the upper tips have crisp contrast.
  const winDeep=new T.Color(0x16382b),winLight=new T.Color(0x3a6c52);
  // Outdoor trees sit behind the room's daylight mask; brighter snow values compensate so they read white, not grey.
  const snowR=1.35,snowG=1.42,snowB=1.50;
  const shade=new T.Color();
  const baseFactors=[.70,.91,1.16],snowWeights=[0,.20,.96],snowFactors=[.82,.95,1.04];
  const spanR=oldLight.r-oldDeep.r;
  for(let i=0;i+2<pos.count;i+=3){
    const ax=pos.getX(i),ay=pos.getY(i),az=pos.getZ(i);
    const by=pos.getY(i+1),cy=pos.getY(i+2);
    const ty=(ay+by+cy)/3;
    const bright=clamp((col.getX(i+1)/.91-oldDeep.r)/spanR,0,1);
    const h=Math.abs(Math.sin(ax*12.9898+ay*78.233+az*37.719)*43758.5453)%1;
    const isApex=Math.abs(by-ay)<.005 && cy-ay>.04;
    const isUpper=by-ay>.022;
    const heightBias=clamp((ty-1.35)/2.35,0,1);
    const amt=isApex
      ? .82+.14*h
      : isUpper && h>.26
        ? clamp(.45+.35*bright+.20*heightBias,0,.92)
        : 0;
    shade.copy(winDeep).lerp(winLight,bright);
    for(let k=0;k<3;k++){
      const w=amt*snowWeights[k],bf=baseFactors[k],sf=snowFactors[k];
      col.setXYZ(
        i+k,
        shade.r*bf*(1-w)+snowR*sf*w,
        shade.g*bf*(1-w)+snowG*sf*w,
        shade.b*bf*(1-w)+snowB*sf*w,
      );
    }
  }
  col.needsUpdate=true;
  return ()=>{col.array.set(orig);col.needsUpdate=true;};
}

// This module loads only in winter. Let input run between panes and reuse
// the unwiped glass when a change in layout rebuilds the desk.
const baseCanvas=typeof document==='undefined'?null:document.createElement('canvas');
if(baseCanvas){
  baseCanvas.width=W;baseCanvas.height=H;
  // Ask for CPU canvases at both ends of this copy so reading the wipe
  // mask can finish while the graphics driver draws the room.
  const ctx=baseCanvas.getContext('2d',{willReadFrequently:true});
  ctx.scale(W/PW,H/PH);
  const pw=PW/2,ph=PH/2;
  for(const [x,y,seed] of [[0,0,12071],[pw,0,12073],[0,ph,12079],[pw,ph,12083]]){
    paintPane(ctx,x,y,pw,ph,seed,y===ph);
    await (globalThis.scheduler?.yield?.() ?? new Promise(done=>setTimeout(done,0)));
  }
}

export default function(desk){
  const month=new Date().getMonth();
  if((month+1)%12>=3)return;
  const {T,model,stage,camera}=desk;
  const sash=model?.targets?.get('window-sash')?.root;
  const rear=sash?.parent;
  const pane=sash?.children.find(m=>m.isMesh && m.material?.transparent);
  if(!sash||!rear||!pane)return;

  const restoreConifers=applyConiferSnow(T,model.outdoors);

  // A clean mask for each new window.
  const liveCanvas=document.createElement('canvas');
  liveCanvas.width=W;liveCanvas.height=H;
  const liveCtx=liveCanvas.getContext('2d');
  liveCtx.drawImage(baseCanvas,0,0);

  const maskCanvas=document.createElement('canvas');
  maskCanvas.width=MW;maskCanvas.height=MH;
  const maskCtx=maskCanvas.getContext('2d',{willReadFrequently:true});
  maskCtx.drawImage(baseCanvas,0,0,MW,MH);
  const baseSample=maskCtx.getImageData(0,0,MW,MH).data;
  const baseAlpha=new Uint8Array(MW*MH);
  for(let i=0;i<MW*MH;i++)baseAlpha[i]=baseSample[i*4+3];
  maskCtx.clearRect(0,0,MW,MH);
  const maskImage=maskCtx.createImageData(MW,MH);
  const wipeAlpha=new Uint8Array(MW*MH);
  const grain=new Uint8Array(MW*MH);
  const gRand=prng(4099);
  for(let i=0;i<MW*MH;i++)grain[i]=(gRand()*26)|0;

  const frostTex=new T.CanvasTexture(liveCanvas);
  frostTex.colorSpace=T.SRGBColorSpace;
  frostTex.anisotropy=4;

  // Reuse the window glass's compiled room-lighting program (zero new shaders).
  const frostMat=pane.material.clone();
  frostMat.onBeforeCompile=pane.material.onBeforeCompile;
  frostMat.customProgramCacheKey=pane.material.customProgramCacheKey;
  frostMat.map=frostTex;
  frostMat.emissiveMap=frostTex;
  const dayColor=new T.Color(0xf4f9fd),nightColor=new T.Color(0xc5d6e8);
  const dayGlow=new T.Color(0xdcebf8),nightGlow=new T.Color(0x526e92);
  frostMat.color.copy(dayColor);
  frostMat.emissive.copy(dayGlow);
  frostMat.emissiveIntensity=.46;
  frostMat.roughness=.50;
  frostMat.metalness=.02;
  frostMat.transparent=true;
  frostMat.depthWrite=false;
  frostMat.opacity=1;

  const left=model.windowBounds.min.x,right=model.windowBounds.max.x;
  const bottom=model.windowBounds.min.y,top=model.windowBounds.max.y;
  const center=(left+right)/2,span=right-left,height=top-bottom,mid=(top+bottom)/2,lower=height/2;

  // Match the clear opening inside each wooden rail and muntin so frost hugs the frame tightly.
  const upperGeo=pairGeometry(T,span/2-.100,lower-.082,mid+height/4,-.092,center-span/4,center+span/4,.5,1);
  const lowerGeo=pairGeometry(T,span/2-.136,lower-.112,-lower*.49,.002,-(span/4-.026),span/4-.026,0,.5);

  const upperGroup=new T.Group();upperGroup.userData.detail='window-frost';
  const upperMesh=new T.Mesh(upperGeo,frostMat);
  upperMesh.castShadow=upperMesh.receiveShadow=false;upperMesh.renderOrder=2;
  upperGroup.add(upperMesh);rear.add(upperGroup);

  const lowerGroup=new T.Group();lowerGroup.userData.detail='window-frost';
  const lowerMesh=new T.Mesh(lowerGeo,frostMat);
  lowerMesh.castShadow=lowerMesh.receiveShadow=false;lowerMesh.renderOrder=3;
  lowerGroup.add(lowerMesh);sash.add(lowerGroup);
  upperGroup.updateMatrixWorld(true);
  lowerGroup.updateMatrixWorld(true);

  desk.touchable(upperGroup);
  desk.touchable(lowerGroup);

  const frostMeshes=[lowerMesh,upperMesh];
  const drapes=model.targets.get('window-drapes')?.root.children.filter(c=>c.userData.liveCloth)||[];
  const canvas=stage.querySelector('canvas');
  const ray=new T.Raycaster(),ndc=new T.Vector2(),hitPt=new T.Vector3();

  let sashLevel=1-clamp((sash.position.y-mid)/1.18,0,1);
  let lastNight=-1;
  frostMat.opacity=sashLevel;
  upperMesh.visible=lowerMesh.visible=sashLevel>.005;

  function syncLighting(){
    const n=desk.night();
    if(n===lastNight)return;
    lastNight=n;
    frostMat.color.lerpColors(dayColor,nightColor,n);
    frostMat.emissive.lerpColors(dayGlow,nightGlow,n);
    frostMat.emissiveIntensity=.46-.32*n;
  }
  syncLighting();

  let regrowTimer=0,regrowing=false,hasWipe=false,frostDirty=false;
  function compose(requestRedraw=true){
    frostDirty=false;
    const out=maskImage.data;
    for(let i=0;i<MW*MH;i++){
      const v=wipeAlpha[i];
      if(!v){out[i*4+3]=0;continue;}
      // Modulate partially regrown edges with crystalline noise so frost creeps back jaggedly.
      const edge=regrowing && v<215 ? Math.max(0,v-grain[i]) : v;
      out[i*4+3]=edge;
    }
    maskCtx.putImageData(maskImage,0,0);
    liveCtx.globalCompositeOperation='source-over';
    liveCtx.clearRect(0,0,W,H);
    liveCtx.drawImage(baseCanvas,0,0);
    liveCtx.globalCompositeOperation='destination-out';
    liveCtx.drawImage(maskCanvas,0,0,W,H);
    frostTex.needsUpdate=true;
    if(requestRedraw)desk.redraw();
  }

  function stepRegrow(){
    regrowTimer=0;
    if(!hasWipe)return;
    if(!desk.watching()){
      regrowTimer=setTimeout(stepRegrow,600);
      return;
    }
    if(desk.reduced()){
      wipeAlpha.fill(0);hasWipe=false;regrowing=false;
      if(model.outdoors.visible)compose();else frostDirty=true;
      return;
    }
    regrowing=true;
    let remaining=0;
    for(let i=0;i<MW*MH;i++){
      const v=wipeAlpha[i];
      if(!v)continue;
      const decay=baseAlpha[i]>110?4:3;
      const next=v>decay?v-decay:0;
      wipeAlpha[i]=next;
      if(next)remaining++;
    }
    if(!remaining){hasWipe=false;regrowing=false;}
    if(model.outdoors.visible)compose();
    else frostDirty=true;
    if(remaining)regrowTimer=setTimeout(stepRegrow,140);
  }

  function scheduleRegrow(){
    clearTimeout(regrowTimer);
    regrowing=false;
    regrowTimer=setTimeout(stepRegrow,desk.reduced()?7000:3200);
  }

  function hasFrostNear(u,v,pad=2){
    const cx=clamp(Math.round(u*(MW-1)),0,MW-1);
    const cy=clamp(Math.round((1-v)*(MH-1)),0,MH-1);
    const x0=Math.max(0,cx-pad),x1=Math.min(MW-1,cx+pad);
    const y0=Math.max(0,cy-pad),y1=Math.min(MH-1,cy+pad);
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(baseAlpha[y*MW+x]>10)return true;
    return false;
  }

  function stampWipe(u0,v0,u1,v1,radius,strength){
    const pane0=(u0>=.5?1:0)+(v0>=.5?2:0);
    const pane1=(u1>=.5?1:0)+(v1>=.5?2:0);
    let x0=u0*MW,y0=(1-v0)*MH,x1=u1*MW,y1=(1-v1)*MH;
    if(pane0!==pane1){x0=x1;y0=y1;}
    const dist=Math.hypot(x1-x0,y1-y0);
    const steps=Math.max(1,Math.ceil(dist/(radius*.3)));
    const r2=radius*radius;
    const minX=pane1&1?MW/2:0,maxX=(pane1&1?MW:MW/2)-1;
    const minY=pane1&2?0:MH/2,maxY=(pane1&2?MH/2:MH)-1;
    let changed=false;
    for(let s=0;s<=steps;s++){
      const t=s/steps,cx=x0+(x1-x0)*t,cy=y0+(y1-y0)*t;
      const sx0=Math.max(minX,Math.floor(cx-radius)),sx1=Math.min(maxX,Math.ceil(cx+radius));
      const sy0=Math.max(minY,Math.floor(cy-radius)),sy1=Math.min(maxY,Math.ceil(cy+radius));
      for(let y=sy0;y<=sy1;y++){
        const dy=y-cy,dy2=dy*dy;
        for(let x=sx0;x<=sx1;x++){
          const idx=y*MW+x;
          if(baseAlpha[idx]<=8)continue;
          const dx=x-cx,d2=dx*dx+dy2;
          if(d2>=r2)continue;
          // Broad clear core with a soft condensation edge like a real fingertip or sleeve wipe.
          const edge=1-Math.sqrt(d2)/radius;
          const soft=edge>=.38?1:(edge/.38)*(edge/.38)*(3-2*(edge/.38));
          const next=Math.min(255,Math.round(strength*soft));
          if(next>wipeAlpha[idx]){wipeAlpha[idx]=next;changed=true;}
        }
      }
    }
    if(!changed)return false;
    hasWipe=true;
    compose();
    scheduleRegrow();
    return true;
  }

  function hitFrost(clientX,clientY){
    if(!desk.watching() || !model.outdoors.visible || sashLevel<.08)return null;
    const r=canvas.getBoundingClientRect();
    if(clientX<r.left||clientX>=r.right||clientY<r.top||clientY>=r.bottom)return null;
    ndc.set((clientX-r.left)/r.width*2-1,1-(clientY-r.top)/r.height*2);
    ray.setFromCamera(ndc,camera);
    const hits=ray.intersectObjects(frostMeshes,false);
    if(!hits.length)return null;
    const hit=hits[0];
    for(const box of model.occluders){
      if(ray.ray.intersectBox(box,hitPt) && ray.ray.origin.distanceTo(hitPt)<hit.distance-.012)return null;
    }
    if(drapes.length){
      const clothHits=ray.intersectObjects(drapes,false);
      if(clothHits.length && clothHits[0].distance<hit.distance)return null;
    }
    return hit;
  }

  let dragActive=false,dragUv=null,hoverUv=null,tapUv=null,tapOnSash=false;
  function onDown(e){
    if(!e.isPrimary||e.button!==0)return;
    const hit=hitFrost(e.clientX,e.clientY);
    if(hit && hasFrostNear(hit.uv.x,hit.uv.y,6)){
      dragActive=true;dragUv=hit.uv.clone();tapUv=hit.uv.clone();tapOnSash=hit.object===lowerMesh;
    }else{
      dragActive=false;dragUv=null;tapUv=null;tapOnSash=false;
    }
  }
  function onMove(e){
    if(dragActive && (e.pointerType!=='mouse' || (e.buttons&1))){
      const hit=hitFrost(e.clientX,e.clientY);
      if(hit){
        stampWipe(dragUv.x,dragUv.y,hit.uv.x,hit.uv.y,11,255);
        dragUv.copy(hit.uv);
      }
      return;
    }
    if(e.pointerType!=='mouse' || e.buttons!==0)return;
    const hit=hitFrost(e.clientX,e.clientY);
    if(hit){
      if(hoverUv)stampWipe(hoverUv.x,hoverUv.y,hit.uv.x,hit.uv.y,7.2,240);
      else stampWipe(hit.uv.x,hit.uv.y,hit.uv.x,hit.uv.y,7.2,230);
      hoverUv=hit.uv.clone();
    }else hoverUv=null;
  }
  function onUp(){dragActive=false;dragUv=null;tapUv=null;tapOnSash=false;}
  function onLeave(){dragActive=false;dragUv=null;hoverUv=null;tapUv=null;tapOnSash=false;}

  stage.addEventListener('pointerdown',onDown,true);
  stage.addEventListener('pointermove',onMove,{passive:true});
  stage.addEventListener('pointerup',onUp,{passive:true});
  stage.addEventListener('pointercancel',onLeave,{passive:true});
  stage.addEventListener('pointerleave',onLeave,{passive:true});

  return {
    frame(time,dt){
      if(frostDirty&&model.outdoors.visible)compose(false);
      syncLighting();
      const open=clamp((sash.position.y-mid)/1.18,0,1);
      const goal=1-open;
      if(sashLevel!==goal){
        sashLevel=desk.reduced()||Math.abs(sashLevel-goal)<.005?goal:sashLevel+Math.sign(goal-sashLevel)*Math.min(dt*1.35,Math.abs(goal-sashLevel));
        frostMat.opacity=sashLevel;
        upperMesh.visible=lowerMesh.visible=sashLevel>.005;
      }
      return sashLevel!==goal;
    },
    drag(part){
      return part==='window-frost' && dragActive;
    },
    tap(part){
      if(part!=='window-frost' || !tapUv)return false;
      const onSash=tapOnSash;
      // Leave clicks on the sliding lower sash free to open the window.
      const used=!onSash && hasFrostNear(tapUv.x,tapUv.y,2) && stampWipe(tapUv.x,tapUv.y,tapUv.x,tapUv.y,7.5,250);
      tapUv=null;tapOnSash=false;
      return used;
    },
    dispose(){
      clearTimeout(regrowTimer);
      stage.removeEventListener('pointerdown',onDown,true);
      stage.removeEventListener('pointermove',onMove);
      stage.removeEventListener('pointerup',onUp);
      stage.removeEventListener('pointercancel',onLeave);
      stage.removeEventListener('pointerleave',onLeave);
      upperGroup.removeFromParent();
      lowerGroup.removeFromParent();
      upperGeo.dispose();
      lowerGeo.dispose();
      frostTex.dispose();
      frostMat.dispose();
      restoreConifers();
    },
  };
}
