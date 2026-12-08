// Three playing cards from the 23-card, 90-turn three-player War cycle, leaning beside Solved conjectures.
const INITIAL=[
  [15,7,16,8,1,22,17,9],
  [10,2,23,18,11,19,12,3],
  [4,20,13,5,21,14,6],
];
const PLAYERS=[
  {ink:'#862c40',pip:'diamond'},
  {ink:'#432a42',pip:'lozenge'},
  {ink:'#2c4b68',pip:'spade'},
];

function stateAt(target){
  const hands=INITIAL.map(hand=>[...hand]);
  let winner=-1;
  for(let step=0;step<target;step++){
    const top=hands.map(hand=>hand.shift());
    winner=top.indexOf(Math.max(...top));
    hands[winner].push(...top.sort((a,b)=>b-a));
  }
  return {hands,winner};
}

function findCardBaseMaterial(T,root){
  let found=null;
  root.traverse(node=>{
    if(found||!node.isMesh)return;
    const mat=node.material;
    if(mat?.isMeshStandardMaterial&&!mat.isMeshPhysicalMaterial&&!mat.bumpMap&&!mat.transparent&&!mat.userData.deskFinish&&mat.side===T.FrontSide&&mat.map?.isTexture&&typeof mat.customProgramCacheKey==='function'){
      found=mat;
    }
  });
  return found;
}

function drawPip(ctx,kind,x,y,size,ink){
  ctx.fillStyle=ink;
  ctx.beginPath();
  if(kind==='diamond'){
    ctx.moveTo(x,y-size);ctx.lineTo(x+size*.74,y);ctx.lineTo(x,y+size);ctx.lineTo(x-size*.74,y);ctx.closePath();ctx.fill();
  }else if(kind==='lozenge'){
    ctx.ellipse(x,y,size*.58,size*.92,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#f2e5cb';
    ctx.beginPath();ctx.ellipse(x,y,size*.24,size*.45,0,0,Math.PI*2);ctx.fill();
  }else{
    ctx.moveTo(x,y-size);
    ctx.bezierCurveTo(x+size*.86,y-size*.12,x+size*.78,y+size*.58,x+size*.18,y+size*.45);
    ctx.lineTo(x+size*.28,y+size*.94);ctx.lineTo(x-size*.28,y+size*.94);ctx.lineTo(x-size*.18,y+size*.45);
    ctx.bezierCurveTo(x-size*.78,y+size*.58,x-size*.86,y-size*.12,x,y-size);
    ctx.closePath();ctx.fill();
  }
}

function paintAtlas(canvas,hands,turn,winner){
  const ctx=canvas.getContext('2d');
  const W=canvas.width,H=canvas.height,slot=W/4;
  ctx.clearRect(0,0,W,H);
  const loop=turn===90,sameCounts=turn===6;
  for(let i=0;i<3;i++){
    const x0=i*slot,{ink,pip}=PLAYERS[i],rank=String(hands[i][0]);
    const won=winner===i&&turn>0&&!loop;
    ctx.save();ctx.translate(x0,0);
    const stock=ctx.createLinearGradient(0,0,slot,H);
    stock.addColorStop(0,won?'#fbf0d9':'#f4e7cd');
    stock.addColorStop(1,won?'#f2e2c2':'#ead9b9');
    ctx.fillStyle=stock;
    ctx.fillRect(0,0,slot,H);
    // Subtle outer paper border and slight shadow along overlapping edge so the 3 cards read distinctly.
    ctx.strokeStyle='#b9a282';ctx.lineWidth=3.5;
    ctx.strokeRect(2,2,slot-4,H-4);
    if(i>0){
      const edge=ctx.createLinearGradient(0,0,10,0);
      edge.addColorStop(0,'rgba(56,37,32,.18)');edge.addColorStop(1,'rgba(56,37,32,0)');
      ctx.fillStyle=edge;ctx.fillRect(2,2,10,H-4);
    }
    ctx.strokeStyle=loop?'#ad823e':ink;
    ctx.globalAlpha=loop?.88:won?.72:.46;
    ctx.lineWidth=loop?2.6:1.8;
    if(sameCounts)ctx.setLineDash([7,4]);
    ctx.strokeRect(10,10,slot-20,H-20);
    ctx.setLineDash([]);
    if(loop){ctx.lineWidth=1.3;ctx.strokeRect(15,15,slot-30,H-30);}
    ctx.globalAlpha=1;
    // Top-left and inverted bottom-right corner indices.
    ctx.fillStyle=ink;ctx.textAlign='center';ctx.textBaseline='top';
    ctx.font='bold 24px Georgia, serif';
    ctx.fillText(rank,25,16);
    drawPip(ctx,pip,25,47,8,ink);
    ctx.save();ctx.translate(slot-25,H-16);ctx.rotate(Math.PI);
    ctx.fillStyle=ink;ctx.font='bold 24px Georgia, serif';ctx.fillText(rank,0,0);
    drawPip(ctx,pip,0,31,8,ink);
    ctx.restore();
    // Crisp center numeral and flanking suit pips.
    ctx.fillStyle=ink;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold 66px Georgia, serif';
    ctx.fillText(rank,slot/2,H*.49);
    drawPip(ctx,pip,slot/2,H*.24,9.5,ink);
    drawPip(ctx,pip,slot/2,H*.74,9.5,ink);
    // Quiet turn stamp on the middle card; dashed box at turn 6 marks equal sizes with different queues.
    if(i===1){
      const label=turn+'/90';
      ctx.font='600 15px monospace';
      ctx.textBaseline='middle';
      if(sameCounts){
        ctx.strokeStyle='#432a42';ctx.lineWidth=1.6;ctx.setLineDash([4,2]);
        ctx.strokeRect(slot/2-28,H-38,56,20);ctx.setLineDash([]);
      }else if(loop){
        ctx.fillStyle='#ad823e';ctx.fillRect(slot/2-26,H-21,52,2.5);
      }
      ctx.fillStyle=loop?'#845d21':'#564354';
      ctx.fillText(label,slot/2,H-28);
    }
    ctx.restore();
  }
  // Slot 3: oxblood card back on left 96px, warm cardstock edge strip on right 32px.
  const backX=3*slot;
  ctx.fillStyle='#592a3c';ctx.fillRect(backX,0,96,H);
  ctx.strokeStyle='#c9a56b';ctx.lineWidth=2.5;ctx.strokeRect(backX+8,10,80,H-20);
  ctx.lineWidth=1.2;ctx.strokeRect(backX+14,16,68,H-32);
  ctx.beginPath();ctx.moveTo(backX+48,H*.34);ctx.lineTo(backX+66,H*.5);ctx.lineTo(backX+48,H*.66);ctx.lineTo(backX+30,H*.5);ctx.closePath();ctx.stroke();
  ctx.fillStyle='#d2be9e';ctx.fillRect(backX+96,0,32,H);
}

function buildCardTemplate(cardW,cardH,cardT){
  const hw=cardW/2,c=cardW*.095,ht=cardT/2;
  const ring=[
    [-hw+c,0],[hw-c,0],[hw,c],[hw,cardH-c],
    [hw-c,cardH],[-hw+c,cardH],[-hw,cardH-c],[-hw,c],
  ];
  const pos=[],norm=[],uv=[];
  const push=(x,y,z,nx,ny,nz,u,v)=>{pos.push(x,y,z);norm.push(nx,ny,nz);uv.push(u,v);};
  const faceUV=(x,y)=>[(x+hw)/cardW,y/cardH];
  for(let i=0;i<8;i++){
    const a=ring[i],b=ring[(i+1)%8];
    const [ua,va]=faceUV(a[0],a[1]),[ub,vb]=faceUV(b[0],b[1]);
    push(0,cardH/2,ht,0,0,1,.5,.5);
    push(a[0],a[1],ht,0,0,1,ua,va);
    push(b[0],b[1],ht,0,0,1,ub,vb);
  }
  for(let i=0;i<8;i++){
    const a=ring[i],b=ring[(i+1)%8];
    const [ua,va]=faceUV(a[0],a[1]),[ub,vb]=faceUV(b[0],b[1]);
    push(0,cardH/2,-ht,0,0,-1,-1.5,.5);
    push(b[0],b[1],-ht,0,0,-1,-1-ub,vb);
    push(a[0],a[1],-ht,0,0,-1,-1-ua,va);
  }
  for(let i=0;i<8;i++){
    const a=ring[i],b=ring[(i+1)%8];
    const ex=b[0]-a[0],ey=b[1]-a[1],len=Math.hypot(ex,ey)||1;
    const nx=ey/len,ny=-ex/len;
    push(a[0],a[1],ht,nx,ny,0,-3,.5);push(a[0],a[1],-ht,nx,ny,0,-3,.5);push(b[0],b[1],ht,nx,ny,0,-3,.5);
    push(b[0],b[1],ht,nx,ny,0,-3,.5);push(a[0],a[1],-ht,nx,ny,0,-3,.5);push(b[0],b[1],-ht,nx,ny,0,-3,.5);
  }
  return {pos:new Float32Array(pos),norm:new Float32Array(norm),uv:new Float32Array(uv),verts:pos.length/3};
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

export default function warCards(desk){
  const {T,model}=desk;
  const proofVolume=model.details.get('proof-volume');
  const baseMat=findCardBaseMaterial(T,proofVolume||model.desk);
  if(!baseMat)return;

  const narrow=model.lamp.position.x<3;
  const cardW=narrow?.154:.186,cardH=cardW*1.40,cardT=.0065;
  const tpl=buildCardTemplate(cardW,cardH,cardT);
  const totalVerts=tpl.verts*3;

  const positions=new Float32Array(totalVerts*3);
  const normals=new Float32Array(totalVerts*3);
  const uvs=new Float32Array(totalVerts*2);
  for(let card=0;card<3;card++){
    const u0=card*.25+.004,uSpan=.25-.008;
    for(let v=0;v<tpl.verts;v++){
      const rawU=tpl.uv[v*2],rawV=tpl.uv[v*2+1];
      let u,vv=rawV;
      if(rawU<-2){u=.965;vv=.5;}
      else if(rawU<0){u=.756+(-1-rawU)*.176;}
      else{u=u0+rawU*uSpan;}
      const out=(card*tpl.verts+v)*2;
      uvs[out]=u;uvs[out+1]=vv;
    }
  }

  const geometry=new T.BufferGeometry();
  const posAttr=new T.BufferAttribute(positions,3);
  const normAttr=new T.BufferAttribute(normals,3);
  geometry.setAttribute('position',posAttr);
  geometry.setAttribute('normal',normAttr);
  geometry.setAttribute('uv',new T.BufferAttribute(uvs,2));

  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=256;
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;

  const material=baseMat.clone();
  material.map=texture;
  material.color.set(0xffffff);
  material.roughness=.82;
  material.metalness=.02;
  material.onBeforeCompile=baseMat.onBeforeCompile;
  material.customProgramCacheKey=baseMat.customProgramCacheKey;

  const root=new T.Group();
  root.userData.detail='war-cards';
  // Lean beside the lower-right margin of Solved conjectures, clear of its gold frame and the clay cat.
  root.position.set(narrow?-.22:-.27,1.522,narrow?-1.31:-1.34);
  root.rotation.y=narrow?.08:.10;

  const mesh=new T.Mesh(geometry,material);
  mesh.castShadow=true;
  mesh.receiveShadow=true;
  root.add(mesh);
  const contactMat=findContactMaterial(T,model.world);
  const contactGeo=contactMat?new T.PlaneGeometry(cardW*2.75,.17):null;
  const contact=contactGeo?new T.Mesh(contactGeo,contactMat):null;
  if(contact){
    contact.rotation.x=-Math.PI/2;
    contact.position.set(0,.0015,.008);
    root.add(contact);
  }
  model.desk.add(root);
  desk.touchable(root);

  let turn=0,shownTurn=0,shownWinner=-1;
  let hands=INITIAL.map(hand=>[...hand]);
  let hoverAmount=0,dealProgress=1,dealWinner=-1,paintedFlip=true,dragCarry=0;

  const m4=new T.Matrix4(),rotM=new T.Matrix4(),euler=new T.Euler();
  const v3=new T.Vector3(),n3=new T.Vector3();

  function updateGeometry(bounds){
    const loop=shownTurn===90;
    const spread=(loop?.055:.175)+hoverAmount*.038;
    const stepX=(loop?.088:.122)+hoverAmount*.010;
    const p=dealProgress;
    // Quick rise to peak around p=0.36, then damped settle with a slight paper bounce.
    const arch=p<1?Math.sin(Math.PI*Math.min(1,p*1.12)):0;
    const settle=p<1&&p>.42?Math.exp(-(p-.42)*9)*Math.sin((p-.42)*22)*.015:0;
    for(let card=0;card<3;card++){
      const offset=card-1;
      const isWinner=p<1&&card===dealWinner;
      const lift=hoverAmount*.012+(isWinner?arch*.058:arch*.026)+Math.max(0,settle);
      const forward=(isWinner?arch*.046:-arch*.008);
      const cx=offset*stepX+(isWinner?offset*.009*arch:0);
      const cz=card*.010+forward;
      const rx=-.16-hoverAmount*.03+(isWinner?arch*.12:-arch*.04)+settle*2.2;
      const ry=isWinner?arch*.07*(offset||1):0;
      const rz=-offset*spread+(isWinner?arch*.065*(offset||-.8):0);
      euler.set(rx,ry,rz,'YXZ');
      rotM.makeRotationFromEuler(euler);
      m4.copy(rotM);
      m4.setPosition(cx,lift,cz);
      const start=card*tpl.verts;
      for(let v=0;v<tpl.verts;v++){
        const i3=v*3,o3=(start+v)*3;
        v3.set(tpl.pos[i3],tpl.pos[i3+1],tpl.pos[i3+2]).applyMatrix4(m4);
        positions[o3]=v3.x;positions[o3+1]=v3.y;positions[o3+2]=v3.z;
        n3.set(tpl.norm[i3],tpl.norm[i3+1],tpl.norm[i3+2]).applyMatrix4(rotM);
        normals[o3]=n3.x;normals[o3+1]=n3.y;normals[o3+2]=n3.z;
      }
    }
    posAttr.needsUpdate=true;
    normAttr.needsUpdate=true;
    if(bounds){geometry.computeBoundingBox();geometry.computeBoundingSphere();}
  }

  function repaint(){
    paintAtlas(canvas,hands,shownTurn,shownWinner);
    texture.needsUpdate=true;
  }

  function applyTurn(nextTurn,animate){
    turn=((nextTurn%91)+91)%91;
    const state=stateAt(turn);
    if(!animate||desk.reduced()){
      hands=state.hands;shownTurn=turn;shownWinner=state.winner;
      dealProgress=1;paintedFlip=true;
      repaint();updateGeometry(true);
      desk.shadows();desk.redraw();
      return;
    }
    dealWinner=state.winner>=0?state.winner:0;
    dealProgress=0;paintedFlip=false;
    desk.redraw();
  }

  // Sync with keyboard-accessible War controls in #conjectures and #desk-war when a sheet closes.
  function syncFromDom(){
    const slider=document.querySelector('#war-turn');
    const deskTurn=document.querySelector('#desk-turn');
    let domTurn=null;
    if(slider&&slider.closest('dialog')?.dataset.warTouched==='1')domTurn=Number(slider.value);
    else if(deskTurn){
      const m=deskTurn.textContent?.match(/Turn\s+(\d+)/);
      if(m&&Number(m[1])!==turn&&Number(m[1])>0)domTurn=Number(m[1]);
    }
    if(Number.isFinite(domTurn)&&domTurn>=0&&domTurn<=90&&domTurn!==turn){
      applyTurn(domTurn,false);
    }
  }
  function onWarControl(event){
    const el=event.target;
    if(el?.closest?.('#conjectures')){
      const slider=document.querySelector('#war-turn');
      if(slider)slider.closest('dialog').dataset.warTouched='1';
    }
  }
  document.addEventListener('click',onWarControl,true);
  document.addEventListener('input',onWarControl,true);
  document.addEventListener('close',syncFromDom,true);

  repaint();
  updateGeometry(true);
  desk.shadows();

  return {
    parts:['war-cards'],
    hover(id,amount){
      if(id!=='war-cards')return false;
      hoverAmount=amount;
      updateGeometry(amount===0||amount===1);
      return false;
    },
    tap(part){
      if(part!=='war-cards')return false;
      applyTurn(turn===90?1:turn+1,true);
      return true;
    },
    drag(part,dx){
      if(part!=='war-cards')return false;
      dragCarry+=dx;
      const step=.032;
      if(Math.abs(dragCarry)<step)return true;
      const delta=Math.trunc(dragCarry/step);
      dragCarry-=delta*step;
      const next=delta>0?(turn===90?1:Math.min(90,turn+delta)):Math.max(0,turn+delta);
      if(next!==turn)applyTurn(next,!desk.reduced());
      return true;
    },
    frame(time,dt){
      if(dealProgress>=1)return false;
      dealProgress=Math.min(1,dealProgress+dt/.40);
      if(!paintedFlip&&dealProgress>=.34){
        const state=stateAt(turn);
        hands=state.hands;shownTurn=turn;shownWinner=state.winner;
        paintedFlip=true;
        repaint();
      }
      const done=dealProgress>=1;
      updateGeometry(done);
      if(done)desk.shadows();
      return !done;
    },
    dispose(){
      document.removeEventListener('click',onWarControl,true);
      document.removeEventListener('input',onWarControl,true);
      document.removeEventListener('close',syncFromDom,true);
      root.removeFromParent();
      geometry.dispose();
      contactGeo?.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
