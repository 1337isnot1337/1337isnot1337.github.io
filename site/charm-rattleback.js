// A carved basalt rattleback on the front-left margin of the leather blotter.
// Spun counter-clockwise it glides to rest; spun clockwise it rocks, stalls, and reverses.
import { createRattleback, flickRattleback, tapRattleback, stepRattleback, contactLift } from './rattleback-physics.js?v=1';

const A=.27,B=.098,C=.054,TOP=.022,BLOTTER_Y=.043;
const BASE_YAW=.22;

function findFinishMaterial(root){
  let found=null;
  root.traverse(node=>{
    if(!found&&node.isMesh&&node.material?.isMeshStandardMaterial&&
       node.material.userData?.deskFinish&&node.material.side===0){
      found=node.material;
    }
  });
  return found;
}

function findContactMaterial(root,T){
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

function buildRattlebackGeometry(T){
  const segU=36,rings=[-1,-.84,-.62,-.34,-.08,.12,.36,.66,.88,1];
  const positions=[],uvs=[],colors=[],finishes=[],indices=[];
  const tint=new T.Color();
  const pushVertex=(x,y,z,u,v,hex,rough,metal)=>{
    positions.push(x,y,z);
    uvs.push(u,v);
    tint.setHex(hex);
    colors.push(tint.r,tint.g,tint.b);
    finishes.push(Math.round(rough*255),Math.round(metal*255));
  };
  for(let r=0;r<rings.length;r++){
    const s=rings[r];
    const phi=s*Math.PI*.5;
    const radial=Math.cos(phi);
    const y=s<=0?C*Math.sin(phi):TOP*Math.pow(Math.sin(phi),.52);
    // Slight keel twist below the waterline hints at the skewed principal axes.
    const twist=s<0?-.09*(-s):0;
    const hex=s<-.55?0x25282c:s<.06?0x353a3f:s<.42?0x484f55:0x34393e;
    const rough=s<.06?.25:s<.42?.20:.23;
    const metal=s<.06?.06:.09;
    for(let i=0;i<segU;i++){
      const u=i/segU*Math.PI*2;
      const cu=Math.cos(u),su=Math.sin(u);
      const pinch=1-.14*cu*cu;
      let x=A*radial*cu;
      let z=B*radial*su*pinch;
      if(twist){
        const ct=Math.cos(twist),st=Math.sin(twist);
        const rx=x*ct-z*st,rz=x*st+z*ct;
        x=rx;z=rz;
      }
      pushVertex(x,y,z,i/segU,(s+1)*.5,hex,rough,metal);
    }
  }
  for(let r=0;r<rings.length-1;r++){
    for(let i=0;i<segU;i++){
      const next=(i+1)%segU;
      const a=r*segU+i,b=r*segU+next,c=(r+1)*segU+i,d=(r+1)*segU+next;
      if(r>0)indices.push(a,d,b);
      if(r<rings.length-2)indices.push(a,c,d);
    }
  }
  // Slightly proud beveled brass inlay line, skewed 7 deg off-axis to echo the hidden inertia axis.
  const inlayStart=positions.length/3;
  const skew=.12,cs=Math.cos(skew),ss=Math.sin(skew),steps=10,halfLen=.172,halfW=.011;
  const deckY=(x,z)=>{
    const r2=Math.min(.96,(x/A)**2+(z/B)**2);
    return TOP*Math.pow(Math.max(0,1-r2),.26);
  };
  const profile=[[-1,-.0005,0x8f6b3c,.36,.68],[-.62,.0034,0xc89a5a,.27,.78],[.62,.0034,0xc89a5a,.27,.78],[1,-.0005,0x8f6b3c,.36,.68]];
  for(let i=0;i<=steps;i++){
    const t=i/steps*2-1;
    const lx=t*halfLen;
    const taper=1-.78*t*t;
    const w=halfW*taper;
    const hScale=.35+.65*(1-t*t);
    for(const [side,dy,hex,rough,metal] of profile){
      const lz=side*w;
      const x=lx*cs-lz*ss,z=lx*ss+lz*cs;
      pushVertex(x,deckY(x,z)+dy*hScale,z,.5,.5,hex,rough,metal);
    }
  }
  for(let i=0;i<steps;i++){
    for(let j=0;j<3;j++){
      const a=inlayStart+i*4+j,b=a+1,c=a+4,d=c+1;
      indices.push(a,b,d,a,d,c);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('deskFinish',new T.BufferAttribute(new Uint8Array(finishes),2,true));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normal=geometry.attributes.normal;
  for(let i=0;i<segU;i++){
    normal.setXYZ(i,0,-1,0);
    normal.setXYZ((rings.length-1)*segU+i,0,1,0);
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export default function(desk){
  const {T,model}=desk;
  const narrow=model.pencilBounds.mat<2.5;
  const scale=narrow?.80:1;
  const a=A*scale,b=B*scale,c=C*scale;
  const baseX=narrow?-1.78:-2.96;
  const baseZ=narrow?1.16:1.54;

  const shared=findFinishMaterial(model.desk);
  const ownedMaterial=shared?null:new T.MeshStandardMaterial({vertexColors:true,roughness:.24,metalness:.1});
  const geometry=buildRattlebackGeometry(T);
  const stone=new T.Mesh(geometry,shared||ownedMaterial);
  stone.castShadow=true;
  stone.receiveShadow=true;

  const group=new T.Group();
  group.userData.detail='rattleback';
  group.scale.setScalar(scale);
  group.add(stone);
  model.desk.add(group);
  desk.touchable(group);

  const contactMat=findContactMaterial(model.world,T);
  const contactGeo=contactMat?new T.PlaneGeometry(a*2.1,b*2.4):null;
  const contact=contactGeo?new T.Mesh(contactGeo,contactMat):null;
  if(contact){
    contact.rotation.order='YXZ';
    contact.rotation.x=-Math.PI/2;
    model.desk.add(contact);
  }

  const state=createRattleback(BASE_YAW);
  let moving=false,hoverAmount=0,lastDrag=0;

  function applyPose(){
    const lean=moving||desk.reduced()?0:hoverAmount*.048;
    const pitch=state.pitch+lean;
    const roll=state.roll;
    const lift=contactLift(pitch,roll,a,b,c);
    group.position.set(baseX,BLOTTER_Y+lift,baseZ);
    group.rotation.set(roll,state.yaw,pitch,'YXZ');
    if(contact){
      const shift=-pitch*a*.55;
      const cy=Math.cos(state.yaw),sy=Math.sin(state.yaw);
      contact.position.set(baseX+shift*cy,BLOTTER_Y+.0012,baseZ-shift*sy);
      contact.rotation.y=state.yaw;
      const spread=1+(lift-c)*6;
      contact.scale.set(1/spread,1,1);
    }
  }

  applyPose();
  desk.shadows();

  return {
    parts:['rattleback'],
    hover(id,amount){
      if(id!=='rattleback')return false;
      hoverAmount=amount;
      if(!moving)applyPose();
      return false;
    },
    tap(part){
      if(part!=='rattleback')return false;
      if(desk.reduced()){
        state.yaw+=.52;
        applyPose();
        desk.shadows();
        desk.redraw();
        return true;
      }
      tapRattleback(state);
      moving=true;
      stone.castShadow=false;
      desk.redraw();
      return true;
    },
    drag(part,dx,dy,time){
      if(part!=='rattleback')return false;
      const impulse=dx-dy*.45;
      if(desk.reduced()){
        state.yaw+=Math.max(-.8,Math.min(.8,impulse*6));
        applyPose();
        desk.shadows();
        desk.redraw();
        return true;
      }
      const gap=Math.max(12,Math.min(70,time-lastDrag||16));
      lastDrag=time;
      const target=impulse/(gap/1000)*34;
      flickRattleback(state,moving?state.omega*.45+target*.55:target);
      moving=true;
      stone.castShadow=false;
      desk.redraw();
      return true;
    },
    frame(time,dt){
      if(!moving)return false;
      const still=stepRattleback(state,dt);
      applyPose();
      if(!still){
        moving=false;
        stone.castShadow=true;
        applyPose();
        desk.shadows();
      }
      return still;
    },
    dispose(){
      group.removeFromParent();
      contact?.removeFromParent();
      geometry.dispose();
      contactGeo?.dispose();
      ownedMaterial?.dispose();
      desk.shadows();
    },
  };
}
