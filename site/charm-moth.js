// Sculpted nocturnal moth that visits the lit desk lamp: erratic spiral approach,
// lamp-shade rim perching, occasional steps and quiet wing-tents, and startled flight.
import { batchDeskMeshes } from './desk-batch.js?v=2';

function makeRand(seed){
  let s=seed>>>0;
  return ()=>((s=(s*1664525+1013904223)>>>0)/4294967296);
}

function paintWings(canvas){
  const ctx=canvas.getContext('2d');
  const W=canvas.width,H=canvas.height,half=H/2;
  const rand=makeRand(70319);

  // Top half (y: 0..half, UV v: 0.5..1.0): forewing. x=0 root -> x=W outer termen; y=0 costa -> y=half dorsum.
  ctx.save();
  ctx.beginPath();ctx.rect(0,0,W,half);ctx.clip();
  const fg=ctx.createLinearGradient(0,0,W,half*.7);
  fg.addColorStop(0,'#9e8165');
  fg.addColorStop(.24,'#cbb08b');
  fg.addColorStop(.50,'#8d6f56');
  fg.addColorStop(.72,'#dec7a2');
  fg.addColorStop(.86,'#594235');
  fg.addColorStop(1,'#47342b');
  ctx.fillStyle=fg;ctx.fillRect(0,0,W,half);

  // Warm moonlit buff mottling along the leading edge so lamplight catches the folded triangle edges.
  for(const [cx,cy,rx,ry,a] of [[42,14,34,14,.55],[110,12,38,14,.62],[182,16,32,14,.66]]){
    const g=ctx.createRadialGradient(cx,cy,2,cx,cy,rx);
    g.addColorStop(0,`rgba(248,236,210,${a})`);
    g.addColorStop(1,'rgba(248,236,210,0)');
    ctx.fillStyle=g;
    ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,0,0,Math.PI*2);ctx.fill();
  }

  // Crisp antemedian and postmedian noctuid bands: dark umber lines framing warm parchment.
  const drawBand=(xBase,amp,freq,color,lw)=>{
    ctx.strokeStyle=color;ctx.lineWidth=lw;ctx.lineCap='round';
    ctx.beginPath();
    for(let y=2;y<=half-2;y+=4){
      const t=y/half;
      const x=xBase+Math.sin(t*freq+xBase*.04)*amp-t*22;
      if(y===2)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }
    ctx.stroke();
  };
  drawBand(72,7,14,'rgba(62,44,35,.82)',7);
  drawBand(82,7,14,'rgba(246,232,202,.76)',4.5);
  drawBand(168,9,16,'rgba(56,39,32,.88)',8);
  drawBand(182,9,16,'rgba(250,238,212,.90)',6);
  drawBand(196,7,16,'rgba(68,48,38,.78)',4.5);

  // Subtle radial wing veins.
  ctx.strokeStyle='rgba(52,37,30,.36)';ctx.lineWidth=1.8;
  for(const yEnd of [14,32,52,74,96,114]){
    ctx.beginPath();
    ctx.moveTo(4,half*.36);
    ctx.quadraticCurveTo(W*.48,yEnd*.82+6,W-10,yEnd);
    ctx.stroke();
  }

  // Bold noctuid reniform (moon-crescent) stigma and smaller orbicular dot.
  ctx.save();
  ctx.translate(132,48);ctx.rotate(-.24);
  ctx.fillStyle='#faf0d8';
  ctx.beginPath();ctx.ellipse(0,0,22,15,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#3c2a22';
  ctx.beginPath();ctx.ellipse(4,1,14,10,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#e4cba1';
  ctx.beginPath();ctx.ellipse(-6,-1,5.5,6.5,0,0,Math.PI*2);ctx.fill();
  ctx.restore();

  ctx.fillStyle='#f6e8cb';
  ctx.beginPath();ctx.ellipse(94,42,11,8.5,-.15,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#5c4437';
  ctx.beginPath();ctx.ellipse(94,42,6,4.8,-.15,0,Math.PI*2);ctx.fill();

  // Dark scalloped outer margin and bright cream fringe along the termen.
  ctx.fillStyle='#3d2c25';
  ctx.fillRect(W-34,0,20,half);
  ctx.fillStyle='#f4e7cd';
  for(let y=0;y<half;y+=12){
    ctx.beginPath();ctx.arc(W-7,y+6,8.5,Math.PI*.5,Math.PI*1.5);ctx.fill();
    ctx.fillStyle='#453229';
    ctx.beginPath();ctx.arc(W-16,y+6,4.6,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#f4e7cd';
  }
  ctx.fillRect(W-7,0,7,half);

  // Fine velvety scale grain.
  for(let i=0;i<360;i++){
    ctx.fillStyle=rand()>.45?'rgba(255,246,226,.15)':'rgba(46,33,26,.14)';
    ctx.fillRect(rand()*W,rand()*half,1.5+rand()*2.5,1+rand()*1.8);
  }
  ctx.restore();

  // Bottom half (y: half..H, UV v: 0..0.5): warm moonlight-cream hindwing with dark band.
  ctx.save();
  ctx.beginPath();ctx.rect(0,half,W,half);ctx.clip();
  ctx.translate(0,half);
  const hg=ctx.createLinearGradient(0,half*.2,W,half*.7);
  hg.addColorStop(0,'#f4e6c7');
  hg.addColorStop(.50,'#e7cea2');
  hg.addColorStop(.72,'#cfa97a');
  hg.addColorStop(.82,'#46332a');
  hg.addColorStop(.94,'#3a2922');
  hg.addColorStop(1,'#f6ebd4');
  ctx.fillStyle=hg;ctx.fillRect(0,0,W,half);

  ctx.strokeStyle='rgba(78,57,45,.28)';ctx.lineWidth=1.6;
  for(const yEnd of [18,42,66,90,112]){
    ctx.beginPath();
    ctx.moveTo(4,half*.45);
    ctx.quadraticCurveTo(W*.45,yEnd*.85+10,W-18,yEnd);
    ctx.stroke();
  }
  ctx.fillStyle='rgba(70,51,41,.55)';
  ctx.beginPath();ctx.ellipse(104,54,12,7.5,-.3,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#ebd5ae';
  ctx.beginPath();ctx.ellipse(107,54,7.5,4.8,-.3,0,Math.PI*2);ctx.fill();

  ctx.fillStyle='#f7ecd6';
  for(let y=0;y<half;y+=14){
    ctx.beginPath();ctx.arc(W-9,y+7,9.5,Math.PI*.5,Math.PI*1.5);ctx.fill();
  }
  ctx.fillRect(W-9,0,9,half);

  for(let i=0;i<220;i++){
    ctx.fillStyle=rand()>.48?'rgba(255,248,232,.14)':'rgba(54,39,31,.11)';
    ctx.fillRect(rand()*W,rand()*half,1.5+rand()*2.2,1+rand()*1.6);
  }
  ctx.restore();
}

function buildWingGeometry(T,sign,fore){
  const cols=fore?4:3,rows=2;
  // Crisp deltoid forewing contour (straight-ish arched costa to pointed apex, clean termen)
  // so folding backward forms an unmistakable noctuid resting triangle.
  const lead=fore
    ? [[0,0],[.032,.018],[.066,.028],[.098,.030],[.118,.020]]
    : [[0,0],[.028,.006],[.056,.003],[.074,-.006]];
  const trail=fore
    ? [[0,-.017],[.022,-.030],[.046,-.036],[.068,-.033],[.088,-.022]]
    : [[0,-.029],[.022,-.042],[.046,-.042],[.064,-.028]];

  const pos=[],uvs=[],colors=[],finishes=[],indices=[];
  const vMin=fore?.52:.03,vMax=fore?.98:.47;

  for(let iu=0;iu<=cols;iu++){
    const u=iu/cols;
    const [lx,lz]=lead[iu],[tx,tz]=trail[iu];
    for(let iv=0;iv<=rows;iv++){
      const v=iv/rows;
      const bow=u>.5&&iv===1?(fore?.005:.005)*((u-.5)*2):0;
      const x=(tx+(lx-tx)*v+bow)*sign;
      const z=tz+(lz-tz)*v;
      // Gentle convex camber along span without drooping the outer tips into the lamp shade.
      const y=(fore?.0055:.0032)*Math.sin(u*Math.PI)*(.4+.6*v);
      pos.push(x,y,z);
      uvs.push(.02+u*.96,vMin+v*(vMax-vMin));
      colors.push(1,1,1);
      finishes.push(222,8);
    }
  }
  const stride=rows+1;
  for(let iu=0;iu<cols;iu++){
    for(let iv=0;iv<rows;iv++){
      const a=iu*stride+iv,b=(iu+1)*stride+iv,c=(iu+1)*stride+iv+1,d=iu*stride+iv+1;
      if(sign>0){indices.push(a,b,c,a,c,d);}
      else{indices.push(a,c,b,a,d,c);}
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('deskFinish',new T.Uint8BufferAttribute(finishes,2,true));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function buildAntennaGeometry(T,sign){
  // Slender curved bronze-taupe filament arching gracefully forward and out.
  const pts=[
    [sign*.005,.014,.035,.0015],
    [sign*.012,.019,.049,.0015],
    [sign*.022,.022,.062,.0013],
    [sign*.031,.021,.072,.0009],
    [sign*.037,.018,.077,.0005],
  ];
  const sides=3;
  const pos=[],uvs=[],indices=[];
  const tang=new T.Vector3(),up=new T.Vector3(0,1,0),side=new T.Vector3(),binorm=new T.Vector3();
  for(let i=0;i<pts.length;i++){
    const p=pts[i];
    const prev=pts[Math.max(0,i-1)],next=pts[Math.min(pts.length-1,i+1)];
    tang.set(next[0]-prev[0],next[1]-prev[1],next[2]-prev[2]).normalize();
    side.crossVectors(tang,up).normalize();
    binorm.crossVectors(side,tang).normalize();
    const r=p[3];
    for(let k=0;k<sides;k++){
      const a=(k/sides)*Math.PI*2;
      const ca=Math.cos(a)*r,sa=Math.sin(a)*r;
      pos.push(p[0]+side.x*ca+binorm.x*sa,p[1]+side.y*ca+binorm.y*sa,p[2]+side.z*ca+binorm.z*sa);
      uvs.push(k/sides,i/(pts.length-1));
    }
  }
  for(let i=0;i<pts.length-1;i++){
    for(let k=0;k<sides;k++){
      const k1=(k+1)%sides;
      const a=i*sides+k,b=i*sides+k1,c=(i+1)*sides+k1,d=(i+1)*sides+k;
      indices.push(a,b,c,a,c,d);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildBodyGeometry(T,finishMat){
  const scratch=new T.Group(),parts=[],tempGeos=[];
  const sphereGeo=new T.SphereGeometry(1,8,6);
  const eyeGeo=new T.SphereGeometry(1,6,5);
  const boxGeo=new T.BoxGeometry(1,1,1);
  tempGeos.push(sphereGeo,eyeGeo,boxGeo);

  const add=(geo,color,roughness,metalness,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0)=>{
    const m=new T.Mesh(geo,{color:new T.Color(color),roughness,metalness});
    m.position.set(x,y,z);
    m.scale.set(sx,sy,sz);
    m.rotation.set(rx,ry,rz);
    scratch.add(m);parts.push(m);
  };

  // Furred thorax with warm buff dorsal collar and shoulder tegulae.
  add(sphereGeo,0x9d7f62,.96,0, 0,.013,.010, .0155,.013,.022);
  add(sphereGeo,0xd6bc98,.98,0, 0,.021,.019, .0155,.009,.011, .22,0,0);
  for(const s of [-1,1]){
    add(sphereGeo,0xbd9f7e,.98,0, s*.0095,.017,.009, .0095,.0078,.017, -.12,s*.16,0);
  }
  // Head, palps and glossy dark compound eyes.
  add(sphereGeo,0x6e5442,.92,0, 0,.011,.031, .011,.010,.010);
  for(const s of [-1,1]){
    add(eyeGeo,0x211815,.18,.16, s*.0084,.0125,.034, .0048,.005,.005);
    add(boxGeo,0x9d8165,.95,0, s*.0036,.0075,.039, .0028,.0032,.0085, .18,s*.14,0);
  }
  // Tapered segmented abdomen with pale anal tuft.
  add(sphereGeo,0x8b6f58,.95,0, 0,.0105,-.012, .013,.011,.018);
  add(sphereGeo,0x7c634e,.95,0, 0,.009,-.029, .010,.0085,.016);
  add(sphereGeo,0xb59c7d,.97,0, 0,.0075,-.044, .007,.0055,.012);
  // Four slender perched legs reaching cleanly down onto the enamel rim.
  for(const s of [-1,1]){
    add(boxGeo,0x4a382c,.88,0, s*.014,.001,.020, .0026,.018,.0026, .30,0,s*.68);
    add(boxGeo,0x4a382c,.88,0, s*.016,.001,-.002, .0026,.019,.0026, -.12,0,s*.74);
    const antGeo=buildAntennaGeometry(T,s);
    tempGeos.push(antGeo);
    add(antGeo,0xb59874,.84,0, 0,0,0, 1,1,1);
  }

  scratch.updateMatrixWorld(true);
  const combined=batchDeskMeshes(parts,scratch,finishMat);
  combined.computeBoundingBox();
  combined.computeBoundingSphere();
  for(const g of tempGeos)g.dispose();
  return combined;
}

export default function mothCharm(desk){
  const {T,model,stage}=desk;
  const moth=model.details.get('moth');
  const shade=model.details.get('shade');
  if(!moth||!shade)return {};

  // Reuse the desk's already-compiled front- and double-sided lit finish materials (0 new shaders).
  let finishMat=null,doubleFinishMat=null;
  model.desk.traverse(node=>{
    const mat=node.material;
    if(!node.isMesh||!mat?.isMeshStandardMaterial||mat.isMeshPhysicalMaterial)return;
    if(!finishMat&&mat.userData.deskFinish&&mat.side===T.FrontSide&&!mat.transparent)finishMat=mat;
    if(!doubleFinishMat&&mat.userData.deskFinish&&mat.side===T.DoubleSide&&!mat.transparent)doubleFinishMat=mat;
  });
  if(!finishMat||!doubleFinishMat)return {};

  // Hide the legacy 3-ellipsoid meshes while this sculpted actor is mounted.
  const legacy=[...moth.children];
  for(const child of legacy)child.visible=false;

  const wingCanvas=document.createElement('canvas');
  wingCanvas.width=wingCanvas.height=256;
  paintWings(wingCanvas);
  const wingTex=new T.CanvasTexture(wingCanvas);
  wingTex.colorSpace=T.SRGBColorSpace;
  wingTex.anisotropy=4;

  const wingMat=doubleFinishMat.clone();
  wingMat.map=wingTex;
  wingMat.color.setHex(0xffffff);
  wingMat.onBeforeCompile=doubleFinishMat.onBeforeCompile;
  wingMat.customProgramCacheKey=doubleFinishMat.customProgramCacheKey;

  const bodyGeo=buildBodyGeometry(T,finishMat);
  const bodyMesh=new T.Mesh(bodyGeo,finishMat);
  bodyMesh.castShadow=false;bodyMesh.receiveShadow=true;

  const rig=new T.Group();
  rig.add(bodyMesh);

  const narrow=model.targets.get('plant')?.root.position.x>-3;
  const mothScale=narrow?.92:1.14;
  rig.scale.setScalar(mothScale);

  const wingGeos=[];
  const wings={};
  for(const sign of [-1,1]){
    const forePivot=new T.Group();
    forePivot.position.set(sign*.009,.020,.016);
    forePivot.rotation.order='ZYX';
    const foreGeo=buildWingGeometry(T,sign,true);
    wingGeos.push(foreGeo);
    const foreMesh=new T.Mesh(foreGeo,wingMat);
    foreMesh.castShadow=false;foreMesh.receiveShadow=true;
    forePivot.add(foreMesh);
    rig.add(forePivot);

    const hindPivot=new T.Group();
    hindPivot.position.set(sign*.007,.015,.003);
    hindPivot.rotation.order='ZYX';
    const hindGeo=buildWingGeometry(T,sign,false);
    wingGeos.push(hindGeo);
    const hindMesh=new T.Mesh(hindGeo,wingMat);
    hindMesh.castShadow=false;hindMesh.receiveShadow=true;
    hindPivot.add(hindMesh);
    rig.add(hindPivot);

    wings[sign]={fore:forePivot,hind:hindPivot};
  }

  moth.add(rig);
  moth.userData.charmMoth=true;

  // Reusable math temporaries so frame() allocates nothing.
  const deskInv=new T.Matrix4(),shadeToDesk=new T.Matrix4();
  const perchPos=new T.Vector3(),perchNorm=new T.Vector3(),perchTan=new T.Vector3(),perchDown=new T.Vector3();
  const upVec=new T.Vector3(),fwdVec=new T.Vector3(),rightVec=new T.Vector3();
  const rotMat=new T.Matrix4(),perchQuat=new T.Quaternion(),flightQuat=new T.Quaternion();
  const pCur=new T.Vector3(),pNext=new T.Vector3(),vel=new T.Vector3(),worldUp=new T.Vector3(0,1,0);
  const fleeFrom=new T.Vector3(),fleeQuat=new T.Quaternion();
  const hutchPos=new T.Vector3(),hutchQuat=new T.Quaternion();

  // Perch on the flared enamel lip of the lamp shade (facing the camera in 3/4 view).
  let rimPhi=1.90;
  let rimFace=1;
  let lastLampAngle=null,lastLampPitch=null;
  let lastScared=0,wasVisible=false;
  let idleAction=null; // { kind: 'tent'|'step'|'balance', start, duration, fromPhi, toPhi, fromFace, toFace }
  let stepToggle=false;
  let lastFrivolous=null;

  const posterSwitch=stage.querySelector('[data-object="poster-switch"]');
  function syncTint(){
    const frivolous=posterSwitch?.getAttribute('aria-pressed')==='true';
    if(frivolous===lastFrivolous)return;
    lastFrivolous=frivolous;
    // Subtle dusty-violet Nocturnal sheen in frivolous poster mode; warm natural parchment otherwise.
    wingMat.color.setHex(frivolous?0xd9c6ec:0xffffff);
  }
  syncTint();

  function updateShadeMatrix(){
    shade.updateWorldMatrix(true,false);
    deskInv.copy(model.desk.matrixWorld).invert();
    shadeToDesk.multiplyMatrices(deskInv,shade.matrixWorld);
  }

  function computeRimPose(phi,faceDir,waddleYaw,bob,outPos,outQuat){
    // Lower flare shoulder of the shade lathe profile: (.37,-.235) to (.31,-.200).
    const r=.364,y=-.231;
    const c=Math.cos(phi),s=Math.sin(phi);
    const nr=.504,ny=.864;
    // Keep body slightly proud of the convex curve so perched feet touch and wing tips never clip.
    const lift=.010+bob;
    outPos.set((r+nr*lift)*c,y+ny*lift,(r+nr*lift)*s).applyMatrix4(shadeToDesk);
    perchNorm.set(nr*c,ny,nr*s).transformDirection(shadeToDesk).normalize();
    perchTan.set(-s,0,c).transformDirection(shadeToDesk).normalize();
    perchDown.set(ny*c,-nr,ny*s).transformDirection(shadeToDesk).normalize();
    // Angle slightly down toward the warm glowing rim edge so the full noctuid delta reads clearly.
    const angle=.56;
    fwdVec.copy(perchTan).multiplyScalar(Math.cos(angle)*faceDir)
      .addScaledVector(perchDown,Math.sin(angle)).normalize();
    if(waddleYaw){
      fwdVec.applyAxisAngle(perchNorm,waddleYaw).normalize();
    }
    rightVec.crossVectors(perchNorm,fwdVec).normalize();
    fwdVec.crossVectors(rightVec,perchNorm).normalize();
    rotMat.makeBasis(rightVec,perchNorm,fwdVec);
    outQuat.setFromRotationMatrix(rotMat);
  }

  function computeHutchPose(outPos,outQuat){
    const base=model.lamp.position.x;
    // Open wood lip of the upper hutch shelf between Epoch and the REEFSCAPE frame.
    outPos.set(base-(narrow?.42:.46),1.555,-1.242);
    upVec.set(0,1,0);
    fwdVec.set(.38,0,.92).normalize();
    rightVec.crossVectors(upVec,fwdVec).normalize();
    fwdVec.crossVectors(rightVec,upVec).normalize();
    rotMat.makeBasis(rightVec,upVec,fwdVec);
    outQuat.setFromRotationMatrix(rotMat);
  }

  function poseWings(foreSweep,foreZ,hindSweep,hindZ,pitch=0){
    for(const sign of [-1,1]){
      const {fore,hind}=wings[sign];
      fore.rotation.set(pitch,sign*foreSweep,sign*foreZ);
      hind.rotation.set(pitch*.6,sign*hindSweep,sign*hindZ);
    }
  }

  function poseRestingWings(tent=0,shiver=0){
    // Crisp noctuid resting triangle (shallow pitched roof clearing the convex shade) at tent=0;
    // lifts and parts smoothly during a quiet wing-tent to reveal the warm cream hindwings.
    const foreSweep=T.MathUtils.lerp(.74,.34,tent);
    const foreZ=T.MathUtils.lerp(-.09,.52,tent)+shiver;
    const hindSweep=T.MathUtils.lerp(.88,.50,tent);
    const hindZ=T.MathUtils.lerp(-.12,.26,tent)+shiver*.5;
    poseWings(foreSweep,foreZ,hindSweep,hindZ,tent*.10);
  }

  // Smooth erratic spiral path in desk coordinates for u in [0, 1], ending at perchPos.
  function sampleApproach(u,timeSec,target,out){
    const appear=T.MathUtils.smoothstep(u,0,.14);
    const tighten=1-T.MathUtils.smoothstep(u,.42,1);
    const env=Math.pow(tighten,1.45);
    const entry=Math.pow(1-T.MathUtils.smoothstep(u,0,.38),2);

    // Stay in the lit front-left airspace around the green shade, clear of the brass arm on the right.
    const turns=u*Math.PI*5.2;
    const radius=.30*appear*env;
    const wobbleX=Math.sin(turns+Math.sin(turns*.65)*.55)*radius+Math.sin(timeSec*7.9)*.028*appear*env;
    const wobbleZ=Math.cos(turns*.92)*radius*.78+Math.cos(timeSec*10.3)*.024*appear*env;
    const dip=-Math.sin(Math.PI*T.MathUtils.clamp((u-.22)/.56,0,1))*.18*env;
    const flutterY=(Math.sin(turns*1.9)*.09+Math.sin(timeSec*12.4)*.020)*appear*env;

    out.set(
      target.x+wobbleX-entry*.92-.38*env,
      target.y+dip+flutterY+entry*.44+.05*env,
      target.z+wobbleZ-entry*.45+.26*env
    );
  }

  // Rare quiet life while perched on the shade rim: alternating wing-tent and rim step.
  desk.every(17000,27000,()=>{
    if(desk.reduced()||!desk.lampOn())return;
    const state=moth.userData.mothState;
    if(!state||!state.visible||state.rest||state.inHand||state.flying||idleAction)return;
    const settled=state.elapsed>=state.delay+8000;
    if(!settled)return;
    const now=performance.now();
    stepToggle=!stepToggle;
    if(stepToggle){
      const dir=rimPhi>2.18?-1:rimPhi<1.66?1:(Math.random()>.5?1:-1);
      const nextPhi=T.MathUtils.clamp(rimPhi+dir*(.16+Math.random()*.08),1.58,2.28);
      idleAction={kind:'step',start:now,duration:920,fromPhi:rimPhi,toPhi:nextPhi,fromFace:rimFace,toFace:dir};
    }else{
      idleAction={kind:'tent',start:now,duration:1180};
    }
    desk.redraw();
  });

  return {
    frame(time){
      syncTint();
      const state=moth.userData.mothState;
      if(!state||!state.visible){
        wasVisible=false;idleAction=null;
        return false;
      }

      const reduced=desk.reduced();
      updateShadeMatrix();
      computeHutchPose(hutchPos,hutchQuat);

      if(!wasVisible){
        wasVisible=true;
        idleAction=null;
        lastLampAngle=state.lampAngle;
        lastLampPitch=state.lampPitch;
        if(!state.rest){
          rimPhi=1.90;rimFace=1;
        }
      }

      if(state.rest&&state.scared&&state.scared!==lastScared){
        lastScared=state.scared;
        idleAction=null;
        fleeFrom.copy(moth.position);
        fleeQuat.copy(moth.quaternion);
      }

      if(!state.rest&&!state.flying&&!reduced&&lastLampAngle!==null){
        const moved=Math.abs(state.lampAngle-lastLampAngle)+Math.abs(state.lampPitch-lastLampPitch);
        if(moved>.22&&(!idleAction||idleAction.kind!=='balance')){
          idleAction={kind:'balance',start:time,duration:640};
        }
      }
      lastLampAngle=state.lampAngle;
      lastLampPitch=state.lampPitch;

      if(reduced){
        idleAction=null;
        if(state.rest){
          moth.position.copy(hutchPos);
          moth.quaternion.copy(hutchQuat);
        }else{
          computeRimPose(rimPhi,rimFace,0,0,perchPos,perchQuat);
          moth.position.copy(perchPos);
          moth.quaternion.copy(perchQuat);
        }
        poseRestingWings(0,0);
        return false;
      }

      // 1. Startled retreat off the shade rim (or mid-air) to the shadowed hutch shelf edge.
      if(state.rest){
        const retreat=state.scared?T.MathUtils.clamp((time-state.scared)/480,0,1):1;
        if(retreat<1&&!state.inHand){
          const ease=1-Math.pow(1-retreat,2.4);
          const arc=Math.sin(Math.PI*retreat);
          moth.position.lerpVectors(fleeFrom,hutchPos,ease);
          moth.position.y+=arc*.26;
          moth.position.z-=arc*.10;
          vel.subVectors(hutchPos,fleeFrom);
          vel.y+=Math.cos(Math.PI*retreat)*.35;
          if(vel.lengthSq()>1e-6){
            vel.normalize();
            rightVec.crossVectors(worldUp,vel).normalize();
            upVec.crossVectors(vel,rightVec).normalize();
            rotMat.makeBasis(rightVec,upVec,vel);
            flightQuat.setFromRotationMatrix(rotMat);
            const settleBlend=T.MathUtils.smoothstep(retreat,.65,1);
            moth.quaternion.copy(flightQuat).slerp(hutchQuat,settleBlend);
          }else{
            moth.quaternion.copy(hutchQuat);
          }
          const flap=Math.sin(time*.16)*(1-T.MathUtils.smoothstep(retreat,.80,1));
          const fold=T.MathUtils.smoothstep(retreat,.72,1);
          poseWings(
            T.MathUtils.lerp(.12,.74,fold),
            T.MathUtils.lerp(flap*.92,-.09,fold),
            T.MathUtils.lerp(.24,.88,fold),
            T.MathUtils.lerp(Math.sin(time*.16-.38)*.74,-.12,fold),
            (1-fold)*flap*.14
          );
          return true;
        }
        moth.position.copy(hutchPos);
        moth.quaternion.copy(hutchQuat);
        poseRestingWings(0,0);
        return false;
      }

      // 2. Arrival visit: 0..0.86 erratic spiral approach & rim touchdown, 0.86..0.95 settling step, 0.95..1.00 tuck.
      const visitU=T.MathUtils.clamp((state.elapsed-state.delay)/8000,0,1);
      if(visitU<1&&!state.inHand){
        const stepStartPhi=1.76,stepEndPhi=1.90;
        if(visitU<.86){
          const u=visitU/.86;
          computeRimPose(stepStartPhi,1,0,0,perchPos,perchQuat);
          const timeSec=time/1000;
          sampleApproach(u,timeSec,perchPos,pCur);
          sampleApproach(Math.min(1,u+.012),timeSec+.08,perchPos,pNext);
          moth.position.copy(pCur);
          vel.subVectors(pNext,pCur);
          const speed=vel.length();
          if(speed>1e-5){
            vel.divideScalar(speed);
            const flare=T.MathUtils.smoothstep(u,.74,.96)*.34;
            vel.y=T.MathUtils.clamp(vel.y+flare,-.6,.75);
            vel.normalize();
            rightVec.crossVectors(worldUp,vel);
            if(rightVec.lengthSq()<1e-5)rightVec.set(1,0,0);
            else rightVec.normalize();
            const bank=T.MathUtils.clamp(Math.cos(u*Math.PI*5.2)*.42*(1-T.MathUtils.smoothstep(u,.72,1)),-.45,.45);
            upVec.crossVectors(vel,rightVec).normalize().applyAxisAngle(vel,bank);
            rightVec.crossVectors(upVec,vel).normalize();
            rotMat.makeBasis(rightVec,upVec,vel);
            flightQuat.setFromRotationMatrix(rotMat);
            const landBlend=T.MathUtils.smoothstep(u,.80,1);
            moth.quaternion.copy(flightQuat).slerp(perchQuat,landBlend);
          }else{
            moth.quaternion.copy(perchQuat);
          }
          const wingEnv=1-T.MathUtils.smoothstep(u,.92,1);
          const fold=T.MathUtils.smoothstep(u,.90,1);
          const beat=Math.sin(time*.142);
          const hindBeat=Math.sin(time*.142-.38);
          const amp=.86+.12*Math.sin(time*.019);
          poseWings(
            T.MathUtils.lerp(.14,.74,fold),
            T.MathUtils.lerp(beat*amp*wingEnv+.08,-.09,fold),
            T.MathUtils.lerp(.25,.88,fold),
            T.MathUtils.lerp(hindBeat*amp*.78*wingEnv,-.12,fold),
            (1-fold)*beat*.15
          );
        }else if(visitU<.95){
          const s=(visitU-.86)/.09;
          const ease=s*s*(3-2*s);
          const phi=T.MathUtils.lerp(stepStartPhi,stepEndPhi,ease);
          const steps=Math.sin(s*Math.PI*3);
          const waddle=steps*.065*(1-s*.35);
          const bob=Math.abs(steps)*.0045;
          rimPhi=phi;rimFace=1;
          computeRimPose(phi,1,waddle,bob,perchPos,perchQuat);
          moth.position.copy(perchPos);
          moth.quaternion.copy(perchQuat);
          poseRestingWings(.04*Math.sin(Math.PI*s),steps*.035);
        }else{
          const k=(visitU-.95)/.05;
          rimPhi=stepEndPhi;rimFace=1;
          computeRimPose(rimPhi,rimFace,0,0,perchPos,perchQuat);
          moth.position.copy(perchPos);
          moth.quaternion.copy(perchQuat);
          poseRestingWings((1-k)*.05,0);
        }
        return false;
      }

      // 3. Perched on the lit shade rim: 0 frames at rest, plus rare quiet wing-tent / step / balance.
      let moving=false;
      let phi=rimPhi,face=rimFace,waddle=0,bob=0,tent=0,shiver=0;

      if(idleAction){
        const p=(time-idleAction.start)/idleAction.duration;
        if(p>=1){
          if(idleAction.kind==='step'){
            rimPhi=idleAction.toPhi;
            rimFace=idleAction.toFace;
            phi=rimPhi;face=rimFace;
          }
          idleAction=null;
        }else{
          moving=true;
          if(idleAction.kind==='tent'){
            const up=T.MathUtils.smoothstep(p,0,.44);
            const down=1-T.MathUtils.smoothstep(p,.56,1);
            tent=Math.pow(up*down,.85);
            shiver=Math.sin(p*Math.PI*7)*.022*tent;
          }else if(idleAction.kind==='step'){
            const ease=p*p*(3-2*p);
            phi=T.MathUtils.lerp(idleAction.fromPhi,idleAction.toPhi,ease);
            face=idleAction.toFace;
            const gait=Math.sin(p*Math.PI*4);
            waddle=gait*.07*(1-p*.3);
            bob=Math.abs(gait)*.005;
            tent=.05*Math.sin(Math.PI*p);
            shiver=gait*.035;
          }else if(idleAction.kind==='balance'){
            const env=Math.sin(Math.PI*p);
            tent=.56*env;
            shiver=Math.sin(p*Math.PI*10)*.22*env;
            bob=.005*env;
          }
        }
      }

      computeRimPose(phi,face,waddle,bob,perchPos,perchQuat);
      moth.position.copy(perchPos);
      moth.quaternion.copy(perchQuat);
      poseRestingWings(tent,shiver);
      return moving;
    },
    dispose(){
      delete moth.userData.charmMoth;
      rig.removeFromParent();
      bodyGeo.dispose();
      for(const g of wingGeos)g.dispose();
      wingMat.dispose();
      wingTex.dispose();
      for(const child of legacy)child.visible=true;
    },
  };
}
