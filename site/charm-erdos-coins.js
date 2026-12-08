// Seven equal brass coins beside the deskside tray in the 6-around-1 minimum-diameter hexagonal packing
// (six unit equilateral triangles around the center, illustrating Erdős Problem 99).
const COUNT=7,SEGMENTS=14;

function findFinishMaterial(T,root){
  let found=null;
  root.traverse(node=>{
    if(found||!node.isMesh)return;
    const mat=node.material;
    if(mat?.isMeshStandardMaterial&&!mat.isMeshPhysicalMaterial&&!mat.bumpMap&&!mat.transparent&&mat.userData.deskFinish&&mat.vertexColors&&mat.side===T.FrontSide){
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

function buildCoinTemplate(T,radius,height){
  const pos=[],norm=[],col=[],fin=[];
  const rgb=hex=>{const c=new T.Color(hex);return [c.r,c.g,c.b];};
  const reedLight=rgb(0xb69054),reedDark=rgb(0x98743e);
  const crest=rgb(0xdcb76e),step=rgb(0x9b7742);
  const field=rgb(0xc39a55),ring=rgb(0xd4ae66),hub=rgb(0xc79f59);
  const push=(x,y,z,nx,ny,nz,c,rough,metal)=>{
    pos.push(x,y,z);norm.push(nx,ny,nz);col.push(c[0],c[1],c[2]);
    fin.push(Math.round(rough*255),Math.round(metal*255));
  };
  const rimInner=radius*.82,medallion=radius*.48;
  const rimTop=height,fieldY=height*.80,ringY=height*.87,centerY=height*.84;
  const bevelSlope=Math.hypot(radius-rimInner,rimTop-fieldY)||1;
  const bnr=-(rimTop-fieldY)/bevelSlope,bny=(radius-rimInner)/bevelSlope;
  for(let i=0;i<SEGMENTS;i++){
    const a0=i*Math.PI*2/SEGMENTS,a1=(i+1)*Math.PI*2/SEGMENTS;
    const c0=Math.cos(a0),s0=Math.sin(a0),c1=Math.cos(a1),s1=Math.sin(a1);
    const xm=Math.cos((a0+a1)/2),zm=Math.sin((a0+a1)/2);
    // Reeded outer cylinder edge with alternating warm brass facets (CCW outward).
    const reed=i%2?reedLight:reedDark;
    push(radius*c0,0,radius*s0,xm,0,zm,reed,.38,.76);
    push(radius*c0,rimTop,radius*s0,xm,0,zm,reed,.38,.76);
    push(radius*c1,0,radius*s1,xm,0,zm,reed,.38,.76);
    push(radius*c0,rimTop,radius*s0,xm,0,zm,reed,.38,.76);
    push(radius*c1,rimTop,radius*s1,xm,0,zm,reed,.38,.76);
    push(radius*c1,0,radius*s1,xm,0,zm,reed,.38,.76);
    // Raised burnished rim sloping into the recessed inner field (CCW upward).
    const n0x=bnr*c0,n0z=bnr*s0,n1x=bnr*c1,n1z=bnr*s1;
    push(radius*c0,rimTop,radius*s0,n0x,bny,n0z,crest,.24,.86);
    push(rimInner*c0,fieldY,rimInner*s0,n0x,bny,n0z,step,.44,.72);
    push(radius*c1,rimTop,radius*s1,n1x,bny,n1z,crest,.24,.86);
    push(rimInner*c0,fieldY,rimInner*s0,n0x,bny,n0z,step,.44,.72);
    push(rimInner*c1,fieldY,rimInner*s1,n1x,bny,n1z,step,.44,.72);
    push(radius*c1,rimTop,radius*s1,n1x,bny,n1z,crest,.24,.86);
    // Outer recessed field rising slightly to a subtle minted inner ring.
    push(rimInner*c0,fieldY,rimInner*s0,0,1,0,field,.34,.78);
    push(medallion*c0,ringY,medallion*s0,0,1,0,ring,.28,.83);
    push(rimInner*c1,fieldY,rimInner*s1,0,1,0,field,.34,.78);
    push(medallion*c0,ringY,medallion*s0,0,1,0,ring,.28,.83);
    push(medallion*c1,ringY,medallion*s1,0,1,0,ring,.28,.83);
    push(rimInner*c1,fieldY,rimInner*s1,0,1,0,field,.34,.78);
    // Inner minted center face.
    push(0,centerY,0,0,1,0,hub,.32,.80);
    push(medallion*c1,ringY,medallion*s1,0,1,0,ring,.28,.83);
    push(medallion*c0,ringY,medallion*s0,0,1,0,ring,.28,.83);
  }
  return {
    pos:new Float32Array(pos),norm:new Float32Array(norm),
    col:new Float32Array(col),fin:new Uint8Array(fin),
    verts:pos.length/3,
  };
}

export default function erdosCoins(desk){
  const {T,model}=desk;
  const material=findFinishMaterial(T,model.desk);
  if(!material)return;

  const narrow=model.lamp.position.x<3;
  const radius=narrow?.056:.072,height=narrow?.012:.015;
  const spacing=radius*2+.0008;
  const maxReach=radius*3.5;
  const tpl=buildCoinTemplate(T,radius,height);
  const totalVerts=tpl.verts*COUNT;

  const positions=new Float32Array(totalVerts*3);
  const normals=new Float32Array(totalVerts*3);
  const uvs=new Float32Array(totalVerts*2);
  const colors=new Float32Array(totalVerts*3);
  const finishes=new Uint8Array(totalVerts*2);

  // Give each coin a slight circulated patina while keeping identical diameter.
  const patinas=[1.01,.97,1.03,.96,1.00,.98,1.02];
  for(let c=0;c<COUNT;c++){
    const tint=patinas[c],baseV=c*tpl.verts;
    for(let v=0;v<tpl.verts;v++){
      const s3=v*3,d3=(baseV+v)*3;
      colors[d3]=Math.min(1,tpl.col[s3]*tint);
      colors[d3+1]=Math.min(1,tpl.col[s3+1]*tint);
      colors[d3+2]=Math.min(1,tpl.col[s3+2]*(2-tint)*.5+tpl.col[s3+2]*.5);
      const s2=v*2,d2=(baseV+v)*2;
      finishes[d2]=tpl.fin[s2];finishes[d2+1]=tpl.fin[s2+1];
    }
  }

  const geometry=new T.BufferGeometry();
  const posAttr=new T.BufferAttribute(positions,3);
  const normAttr=new T.BufferAttribute(normals,3);
  geometry.setAttribute('position',posAttr);
  geometry.setAttribute('normal',normAttr);
  geometry.setAttribute('uv',new T.BufferAttribute(uvs,2));
  geometry.setAttribute('color',new T.BufferAttribute(colors,3));
  geometry.setAttribute('deskFinish',new T.BufferAttribute(finishes,2,true));

  const root=new T.Group();
  root.userData.detail='erdos-coins';
  // Rest on the green leather blotter right beside the loose-change tray.
  root.position.set(narrow?1.66:2.42,.0435,narrow?1.36:1.20);

  const contactMat=findContactMaterial(T,model.world);
  const contactGeo=contactMat?new T.PlaneGeometry(radius*7.4,radius*7.4):null;
  const contact=contactGeo?new T.Mesh(contactGeo,contactMat):null;
  if(contact){
    contact.rotation.x=-Math.PI/2;
    contact.position.y=.0012;
    root.add(contact);
  }

  const mesh=new T.Mesh(geometry,material);
  mesh.castShadow=true;
  mesh.receiveShadow=true;
  root.add(mesh);
  model.desk.add(root);
  desk.touchable(root);

  let hexAngle=.28,hoverAmount=0,freeTime=0,active=false,tapIndex=0,dragCoin=-1;
  const coins=Array.from({length:COUNT},()=>({x:0,z:0,vx:0,vz:0,tx:0,tz:0,lift:0,tiltX:0,tiltZ:0}));

  function setHexTargets(angle){
    coins[0].tx=0;coins[0].tz=0;
    for(let k=1;k<COUNT;k++){
      const a=angle+(k-1)*Math.PI/3;
      coins[k].tx=Math.cos(a)*spacing;
      coins[k].tz=Math.sin(a)*spacing;
    }
  }
  function snapPacked(){
    setHexTargets(hexAngle);
    for(const coin of coins){
      coin.x=coin.tx;coin.z=coin.tz;coin.vx=coin.vz=coin.lift=coin.tiltX=coin.tiltZ=0;
    }
  }

  function updateGeometry(bounds){
    for(let c=0;c<COUNT;c++){
      const coin=coins[c];
      const breathe=c>0?hoverAmount*.006:0;
      const dist=Math.hypot(coin.x,coin.z)||1;
      const ox=coin.x+(c>0?coin.x/dist*breathe:0);
      const oz=coin.z+(c>0?coin.z/dist*breathe:0);
      const oy=coin.lift+(c===0?hoverAmount*.003:hoverAmount*.005);
      const tx=coin.tiltX+(c>0?-coin.z/dist*hoverAmount*.035:0);
      const tz=coin.tiltZ+(c>0?coin.x/dist*hoverAmount*.035:0);
      const start=c*tpl.verts;
      for(let v=0;v<tpl.verts;v++){
        const s3=v*3,d3=(start+v)*3;
        const px=tpl.pos[s3],py=tpl.pos[s3+1],pz=tpl.pos[s3+2];
        // Small-angle coin tilt keeps heavy brass edges crisp without full matrix overhead.
        positions[d3]=ox+px-py*tz;
        positions[d3+1]=oy+py+pz*tx+px*tz;
        positions[d3+2]=oz+pz-py*tx;
        const nx=tpl.norm[s3],ny=tpl.norm[s3+1],nz=tpl.norm[s3+2];
        normals[d3]=nx-ny*tz;
        normals[d3+1]=ny+nz*tx+nx*tz;
        normals[d3+2]=nz-ny*tx;
      }
    }
    posAttr.needsUpdate=true;
    normAttr.needsUpdate=true;
    if(contact){
      let cx=0,cz=0,spread=0;
      for(const coin of coins){cx+=coin.x;cz+=coin.z;spread=Math.max(spread,Math.hypot(coin.x,coin.z));}
      contact.position.set(cx/COUNT,.0012,cz/COUNT);
      contact.scale.setScalar(Math.max(1,(spread+radius)/(spacing+radius)+hoverAmount*.04));
    }
    if(bounds){geometry.computeBoundingBox();geometry.computeBoundingSphere();}
  }

  function resolveCollisions(){
    for(let pass=0;pass<2;pass++){
      for(let i=0;i<COUNT;i++){
        for(let j=i+1;j<COUNT;j++){
          const a=coins[i],b=coins[j];
          const dx=b.x-a.x,dz=b.z-a.z,dist=Math.hypot(dx,dz);
          if(dist>=spacing)continue;
          const nx=dist>1e-5?dx/dist:1,nz=dist>1e-5?dz/dist:0;
          const overlap=(spacing-dist)*.5;
          a.x-=nx*overlap;a.z-=nz*overlap;
          b.x+=nx*overlap;b.z+=nz*overlap;
          const rvx=b.vx-a.vx,rvz=b.vz-a.vz,closing=rvx*nx+rvz*nz;
          if(closing<0){
            const impulse=closing*.68;
            a.vx+=nx*impulse;a.vz+=nz*impulse;
            b.vx-=nx*impulse;b.vz-=nz*impulse;
          }
        }
      }
      for(const coin of coins){
        const r=Math.hypot(coin.x,coin.z);
        if(r>maxReach){coin.x*=maxReach/r;coin.z*=maxReach/r;}
      }
    }
  }

  snapPacked();
  updateGeometry(true);
  desk.shadows();

  return {
    parts:['erdos-coins'],
    hover(id,amount){
      if(id!=='erdos-coins')return false;
      hoverAmount=amount;
      if(!active)updateGeometry(amount===0||amount===1);
      return false;
    },
    tap(part){
      if(part!=='erdos-coins')return false;
      dragCoin=-1;
      if(desk.reduced()){
        hexAngle+=Math.PI/6;
        snapPacked();updateGeometry(true);
        desk.shadows();desk.redraw();
        return true;
      }
      const idx=1+(tapIndex++%6);
      const a=hexAngle+(idx-1)*Math.PI/3;
      const rx=Math.cos(a),rz=Math.sin(a);
      coins[idx].vx+=rx*.72-rz*.16;
      coins[idx].vz+=rz*.72+rx*.16;
      coins[idx].lift=.008;
      // Neighboring coins take a small recoil so the packing opens organically before re-settling.
      const prev=idx===1?6:idx-1,next=idx===6?1:idx+1;
      coins[prev].vx-=rz*.18+rx*.06;coins[prev].vz+=rx*.18-rz*.06;
      coins[next].vx+=rz*.18-rx*.06;coins[next].vz-=rx*.18-rz*.06;
      coins[0].vx-=rx*.10;coins[0].vz-=rz*.10;
      hexAngle+=Math.PI/12;
      setHexTargets(hexAngle);
      freeTime=.24;active=true;
      desk.redraw();
      return true;
    },
    drag(part,dx,dy){
      if(part!=='erdos-coins')return false;
      if(desk.reduced()){
        hexAngle+=Math.PI/6;snapPacked();updateGeometry(true);desk.shadows();return true;
      }
      const wx=dx*1.75,wz=dy*1.75;
      if(dragCoin<0||freeTime<=.02){
        let best=1,bestDot=-Infinity;
        for(let k=1;k<COUNT;k++){
          const dot=coins[k].x*wx+coins[k].z*wz;
          if(dot>bestDot){bestDot=dot;best=k;}
        }
        dragCoin=best;
      }
      const coin=coins[dragCoin];
      coin.x+=wx;coin.z+=wz;
      coin.vx=wx*18;coin.vz=wz*18;
      resolveCollisions();
      freeTime=.18;active=true;
      updateGeometry(false);
      return true;
    },
    frame(time,dt){
      if(!active)return false;
      const sub=2,h=dt/sub;
      for(let s=0;s<sub;s++){
        if(freeTime>0){
          freeTime=Math.max(0,freeTime-h);
          const drag=Math.exp(-h*5.4);
          for(const coin of coins){
            coin.x+=coin.vx*h;coin.z+=coin.vz*h;
            coin.vx*=drag;coin.vz*=drag;
            coin.lift=Math.max(0,coin.lift-h*.045);
          }
        }else{
          dragCoin=-1;
          for(const coin of coins){
            const ax=(coin.tx-coin.x)*30-coin.vx*8.8;
            const az=(coin.tz-coin.z)*30-coin.vz*8.8;
            coin.vx+=ax*h;coin.vz+=az*h;
            coin.x+=coin.vx*h;coin.z+=coin.vz*h;
            coin.lift=Math.max(0,coin.lift-h*.055);
            coin.tiltX=T.MathUtils.clamp(-az*.035,-.06,.06);
            coin.tiltZ=T.MathUtils.clamp(ax*.035,-.06,.06);
          }
        }
        resolveCollisions();
      }
      let settled=freeTime<=0;
      if(settled){
        for(const coin of coins){
          if(Math.hypot(coin.tx-coin.x,coin.tz-coin.z)>.0006||Math.hypot(coin.vx,coin.vz)>.0025||coin.lift>0){
            settled=false;break;
          }
        }
      }
      if(settled){
        snapPacked();active=false;
        updateGeometry(true);
        desk.shadows();
        return false;
      }
      updateGeometry(false);
      return true;
    },
    dispose(){
      root.removeFromParent();
      geometry.dispose();
      contactGeo?.dispose();
    },
  };
}
