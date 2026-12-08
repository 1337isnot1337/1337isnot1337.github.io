// Pure 2D drawer-marble physics and folded scratch-paper glider dynamics.
const clamp=(value,low,high)=>Math.min(high,Math.max(low,value));

export const MARBLE_BOUNDS={minX:-1.025,maxX:-.625,minZ:-1.041,maxZ:-.321};
export const MARBLE_FLOOR_Y=.0725;
export const GLIDER_PAD=.38;

export function createMarbles(){
  return [
    {id:'marble',r:.047,mass:.047**3,x:-.74,z:-.54,vx:0,vz:0,q:[0,0,0,1]},
    {id:'marble-b',r:.039,mass:.039**3,x:-.89,z:-.76,vx:0,vz:0,q:[0,0,0,1]},
  ];
}

function rollQuaternion(q,dx,dz,r){
  const ds=Math.hypot(dx,dz);
  if(ds<=1e-6)return;
  const half=ds/(2*r),s=Math.sin(half)/ds,c=Math.cos(half);
  const ax=dz*s,az=-dx*s,aw=c;
  const [bx,by,bz,bw]=q;
  const nx=aw*bx+ax*bw-az*by;
  const ny=aw*by-ax*bz+az*bx;
  const nz=aw*bz+ax*by+az*bw;
  const nw=aw*bw-ax*bx-az*bz;
  const inv=1/(Math.hypot(nx,ny,nz,nw)||1);
  q[0]=nx*inv;q[1]=ny*inv;q[2]=nz*inv;q[3]=nw*inv;
}

export function impulseMarbles(marbles,impulse){
  if(Math.abs(impulse)<=.05)return false;
  for(let i=0;i<marbles.length;i++){
    const m=marbles[i];
    m.vz=clamp(m.vz+impulse,-2.5,2.5);
    m.vx=clamp(m.vx+impulse*(i%2?.18:-.16),-2.0,2.0);
  }
  return true;
}

export function flickMarble(marble,dx,dy){
  marble.vx=clamp(dx*15,-2.4,2.4);
  marble.vz=clamp(dy*15,-2.4,2.4);
}

export function nudgeMarble(marbles,index){
  const m=marbles[index];
  if(!m)return false;
  const other=marbles.find((_,i)=>i!==index);
  let dx,dz;
  if(other){
    const ox=other.x-m.x,oz=other.z-m.z,d=Math.hypot(ox,oz)||1;
    // Slight cut angle turns a direct tap into an oblique carom.
    const c=Math.cos(.18),s=Math.sin(.18);
    dx=(ox*c-oz*s)/d;dz=(ox*s+oz*c)/d;
  }else{
    dx=(MARBLE_BOUNDS.minX+MARBLE_BOUNDS.maxX)/2-m.x;
    dz=(MARBLE_BOUNDS.minZ+MARBLE_BOUNDS.maxZ)/2-m.z;
    const d=Math.hypot(dx,dz)||1;
    dx/=d;dz/=d;
  }
  m.vx=clamp(m.vx+dx*1.15,-2.4,2.4);
  m.vz=clamp(m.vz+dz*1.15,-2.4,2.4);
  return true;
}

function separatePair(a,b,restitution){
  const dx=b.x-a.x,dz=b.z-a.z,dist=Math.hypot(dx,dz),minDist=a.r+b.r;
  if(dist>=minDist)return false;
  const nx=dist>1e-6?dx/dist:1,nz=dist>1e-6?dz/dist:0;
  const invA=1/a.mass,invB=1/b.mass,invSum=invA+invB;
  const overlap=minDist-dist;
  a.x-=nx*overlap*(invA/invSum);a.z-=nz*overlap*(invA/invSum);
  b.x+=nx*overlap*(invB/invSum);b.z+=nz*overlap*(invB/invSum);
  const vn=(b.vx-a.vx)*nx+(b.vz-a.vz)*nz;
  if(vn<0){
    const j=-(1+restitution)*vn/invSum;
    a.vx-=j*invA*nx;a.vz-=j*invA*nz;
    b.vx+=j*invB*nx;b.vz+=j*invB*nz;
  }
  return true;
}

function clampWall(m,bounds,restitution){
  const minX=bounds.minX+m.r,maxX=bounds.maxX-m.r;
  const minZ=bounds.minZ+m.r,maxZ=bounds.maxZ-m.r;
  if(m.x<minX){m.x=minX;if(m.vx<0)m.vx=-m.vx*restitution;}
  else if(m.x>maxX){m.x=maxX;if(m.vx>0)m.vx=-m.vx*restitution;}
  if(m.z<minZ){m.z=minZ;if(m.vz<0)m.vz=-m.vz*restitution;}
  else if(m.z>maxZ){m.z=maxZ;if(m.vz>0)m.vz=-m.vz*restitution;}
}

export function stepMarbles(marbles,bounds,dt,quiet=false){
  let collided=false;
  if(quiet){
    for(const m of marbles){
      const px=m.x,pz=m.z;
      m.x+=clamp(m.vx*.09,-.16,.16);m.z+=clamp(m.vz*.09,-.16,.16);
      clampWall(m,bounds,0);
      m.vx=0;m.vz=0;
      rollQuaternion(m.q,m.x-px,m.z-pz,m.r);
    }
    for(let i=0;i<marbles.length;i++)for(let j=i+1;j<marbles.length;j++){
      if(separatePair(marbles[i],marbles[j],0))collided=true;
    }
    for(const m of marbles)clampWall(m,bounds,0);
    return {moving:false,collided};
  }
  const steps=Math.max(1,Math.ceil(dt/.008)),h=dt/steps;
  const decay=Math.exp(-h*2.15);
  for(let s=0;s<steps;s++){
    const prev=marbles.map(m=>[m.x,m.z]);
    for(const m of marbles){m.x+=m.vx*h;m.z+=m.vz*h;}
    for(let i=0;i<marbles.length;i++)for(let j=i+1;j<marbles.length;j++){
      if(separatePair(marbles[i],marbles[j],.88))collided=true;
    }
    for(let i=0;i<marbles.length;i++){
      const m=marbles[i];
      clampWall(m,bounds,.56);
      m.vx*=decay;m.vz*=decay;
      const sp=Math.hypot(m.vx,m.vz);
      if(sp>0){
        const next=Math.max(0,sp-.14*h);
        m.vx*=next/sp;m.vz*=next/sp;
      }
      rollQuaternion(m.q,m.x-prev[i][0],m.z-prev[i][1],m.r);
    }
  }
  let moving=false;
  for(const m of marbles){
    if(Math.hypot(m.vx,m.vz)<.015){m.vx=0;m.vz=0;}
    else moving=true;
  }
  return {moving,collided};
}

function wrapAngle(a){
  while(a>Math.PI)a-=Math.PI*2;
  while(a<-Math.PI)a+=Math.PI*2;
  return a;
}

function stepAngle(current,target,t){
  return wrapAngle(current+wrapAngle(target-current)*t);
}

export function surfaceHeightAt(x,z,bounds){
  const b=bounds.blotter;
  return x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ ? b.y : bounds.woodY;
}

export function isClearOfObstacles(x,z,bounds,obstacles,padR=GLIDER_PAD){
  if(x<bounds.minX||x>bounds.maxX||z<bounds.minZ||z>bounds.maxZ)return false;
  for(const o of obstacles){
    if(Math.abs(x-o.x)<o.rx+padR && Math.abs(z-o.z)<o.rz+padR)return false;
  }
  return true;
}

export function findClearLanding(x,z,bounds,obstacles,padR=GLIDER_PAD,fallback=null){
  const cx=clamp(x,bounds.minX,bounds.maxX),cz=clamp(z,bounds.minZ,bounds.maxZ);
  if(isClearOfObstacles(cx,cz,bounds,obstacles,padR))return {x:cx,z:cz};
  for(const margin of [padR,padR*.65]){
    for(let r=.10;r<=3.4;r+=.12){
      let best=null,bestDist=Infinity;
      for(let k=0;k<16;k++){
        const a=k*Math.PI/8;
        const tx=cx+Math.cos(a)*r,tz=cz+Math.sin(a)*r;
        if(!isClearOfObstacles(tx,tz,bounds,obstacles,margin))continue;
        const d=Math.hypot(tx-cx,tz-cz);
        if(d<bestDist){bestDist=d;best={x:tx,z:tz};}
      }
      if(best)return best;
    }
  }
  const fx=clamp(fallback?.x??cx,bounds.minX,bounds.maxX);
  const fz=clamp(fallback?.z??cz,bounds.minZ,bounds.maxZ);
  return {x:fx,z:fz};
}

export function createGlider(homeX=-.22,homeZ=1.50){
  return {
    x:homeX,y:0,z:homeZ,vx:0,vy:0,vz:0,
    yaw:.14,pitch:0,roll:0,phase:'rest',bounced:false,
    turnRate:0,lastTime:0,clearX:homeX,clearZ:homeZ,homeX,homeZ,skidTime:0,
  };
}

export function dragGlider(g,dx,dy,time,bounds){
  const moveX=dx*7.2,moveZ=dy*5.2;
  const dt=clamp((time-g.lastTime)||16,12,70)/1000;
  g.lastTime=time;
  const rawVx=clamp(moveX/dt,-5.2,5.2),rawVz=clamp(moveZ/dt,-4.4,4.4);
  if(g.phase!=='held'){g.vx=rawVx;g.vz=rawVz;}
  else{g.vx=g.vx*.45+rawVx*.55;g.vz=g.vz*.45+rawVz*.55;}
  g.phase='held';
  g.x=clamp(g.x+moveX,bounds.minX,bounds.maxX);
  g.z=clamp(g.z+moveZ,bounds.minZ,bounds.maxZ);
  g.y=.22;
  if(Math.hypot(moveX,moveZ)>.003)g.yaw=stepAngle(g.yaw,Math.atan2(-moveZ,moveX),.42);
  g.pitch=.14;
  g.roll=clamp(-dx*4,-.28,.28);
}

function landImmediately(g,tx,tz,bounds,obstacles){
  const spot=findClearLanding(tx,tz,bounds,obstacles,GLIDER_PAD,{x:g.homeX,z:g.homeZ});
  g.x=spot.x;g.z=spot.z;
  g.y=surfaceHeightAt(g.x,g.z,bounds)-bounds.blotter.y;
  g.vx=0;g.vy=0;g.vz=0;g.pitch=0;g.roll=0;g.phase='rest';g.bounced=false;
}

export function releaseGlider(g,cancelled,bounds,obstacles,quiet=false){
  if(g.phase!=='held')return false;
  if(cancelled){
    landImmediately(g,g.x,g.z,bounds,obstacles);
    return true;
  }
  const speed=Math.hypot(g.vx,g.vz);
  if(quiet){
    let tx=g.x,tz=g.z;
    if(speed>.35){
      const reach=clamp(speed*.48,.55,1.9);
      tx+=g.vx/speed*reach;tz+=g.vz/speed*reach;
      g.yaw=Math.atan2(-g.vz,g.vx);
    }
    landImmediately(g,tx,tz,bounds,obstacles);
    return true;
  }
  if(speed>.35){
    const v0=clamp(speed*.88,1.55,3.6);
    const ux=g.vx/speed,uz=g.vz/speed;
    g.vx=ux*v0;g.vz=uz*v0;
    g.y=Math.max(g.y,.28);
    // Start with a slight downward dip so airspeed builds into an unmistakable paper flare.
    g.vy=clamp(-.22-(v0-1.55)*.08,-.38,-.16);
    g.yaw=Math.atan2(-g.vz,g.vx);
    const inward=uz*(0-g.x)-ux*(.3-g.z);
    g.turnRate=clamp(Math.sign(inward||1)*.26,-.32,.32);
    g.phase='glide';g.bounced=false;
    return true;
  }
  g.vx*=.25;g.vz*=.25;g.vy=-.35;g.turnRate=0;g.phase='glide';g.bounced=true;
  return true;
}

export function tossGlider(g,bounds,obstacles,quiet=false){
  const targetX=g.x<0?Math.min(bounds.maxX-.35,1.45):Math.max(bounds.minX+.35,-1.45);
  const targetZ=g.z>.7?.20:1.48;
  const dx=targetX-g.x,dz=targetZ-g.z,d=Math.hypot(dx,dz)||1;
  g.vx=dx/d*2.65;g.vz=dz/d*2.65;g.y=.28;g.phase='held';
  return releaseGlider(g,false,bounds,obstacles,quiet);
}

export function stepGlider(g,bounds,obstacles,dt,quiet=false){
  if(g.phase==='rest'||g.phase==='held')return {moving:false,settled:false};
  if(quiet){
    landImmediately(g,g.x,g.z,bounds,obstacles);
    return {moving:false,settled:true};
  }
  const steps=Math.max(1,Math.ceil(dt/.012)),h=dt/steps;
  for(let s=0;s<steps;s++){
    const floorY=surfaceHeightAt(g.x,g.z,bounds)-bounds.blotter.y;
    if(g.phase==='glide'){
      let v=Math.hypot(g.vx,g.vz);
      let omega=g.turnRate;
      // Bank gently inward when approaching a desktop edge or the hutch face.
      const edge=.52;
      if((g.x<bounds.minX+edge&&g.vx<0)||(g.x>bounds.maxX-edge&&g.vx>0)||
         (g.z<bounds.minZ+edge&&g.vz<0)||(g.z>bounds.maxZ-edge&&g.vz>0)){
        const cx=(bounds.minX+bounds.maxX)/2,cz=(bounds.minZ+bounds.maxZ)/2;
        const steer=g.vz*(cx-g.x)-g.vx*(cz-g.z);
        omega=clamp(Math.sign(steer||1)*1.65,-1.7,1.7);
      }
      const da=omega*h,cs=Math.cos(da),sn=Math.sin(da);
      const rvx=g.vx*cs+g.vz*sn,rvz=-g.vx*sn+g.vz*cs;
      g.vx=rvx;g.vz=rvz;
      v=Math.hypot(g.vx,g.vz);
      const vTrim=1.90,gAcc=2.65;
      const gamma=Math.atan2(g.vy,Math.max(v,.45));
      const aoaBoost=1+.65*Math.max(0,-gamma);
      const lift=gAcc*Math.min(1.38,(v/vTrim)**2*aoaBoost);
      const ay=lift-gAcc;
      const drag=Math.exp(-h*(.78+.24*v));
      g.vx*=drag;g.vz*=drag;
      if(v>.3){
        const shift=clamp(-g.vy*.42*h,-.35*h,.35*h);
        g.vx+=g.vx/v*shift;g.vz+=g.vz/v*shift;
      }
      g.vy+=ay*h;
      g.x+=g.vx*h;g.z+=g.vz*h;g.y+=g.vy*h;
      if(g.x<bounds.minX){g.x=bounds.minX;if(g.vx<0)g.vx=-g.vx*.30;}
      else if(g.x>bounds.maxX){g.x=bounds.maxX;if(g.vx>0)g.vx=-g.vx*.30;}
      if(g.z<bounds.minZ){g.z=bounds.minZ;if(g.vz<0)g.vz=-g.vz*.30;}
      else if(g.z>bounds.maxZ){g.z=bounds.maxZ;if(g.vz>0)g.vz=-g.vz*.30;}
      const vNext=Math.hypot(g.vx,g.vz);
      if(vNext>.08)g.yaw=stepAngle(g.yaw,Math.atan2(-g.vz,g.vx),1-Math.exp(-h*16));
      const targetPitch=clamp(Math.atan2(g.vy,Math.max(vNext,.45))+.09*clamp(vNext/vTrim,0,1.2),-.34,.36);
      const targetRoll=clamp(-omega*.26,-.44,.44);
      g.pitch+=(targetPitch-g.pitch)*(1-Math.exp(-h*13));
      g.roll+=(targetRoll-g.roll)*(1-Math.exp(-h*11));
      const touchFloor=surfaceHeightAt(g.x,g.z,bounds)-bounds.blotter.y;
      if(g.y<=touchFloor){
        g.y=touchFloor;
        if(!g.bounced&&g.vy<-.26){
          g.vy=-g.vy*.20;g.bounced=true;g.vx*=.88;g.vz*=.88;
        }else{
          g.vy=0;g.phase='skid';g.bounced=true;g.skidTime=0;
          const spot=findClearLanding(g.x+g.vx*.15,g.z+g.vz*.15,bounds,obstacles,GLIDER_PAD,{x:g.homeX,z:g.homeZ});
          g.clearX=spot.x;g.clearZ=spot.z;
        }
      }
    }else if(g.phase==='skid'){
      g.skidTime+=h;
      g.y+=(floorY-g.y)*Math.min(1,h*24);
      const onBlotter=floorY===0;
      const skidDecay=Math.exp(-h*(onBlotter?5.8:4.6));
      g.vx*=skidDecay;g.vz*=skidDecay;
      const sp=Math.hypot(g.vx,g.vz);
      if(sp>0){
        const next=Math.max(0,sp-.34*h);
        g.vx*=next/sp;g.vz*=next/sp;
      }
      g.x=clamp(g.x+g.vx*h,bounds.minX,bounds.maxX);
      g.z=clamp(g.z+g.vz*h,bounds.minZ,bounds.maxZ);
      if(!isClearOfObstacles(g.x,g.z,bounds,obstacles,GLIDER_PAD)){
        const dx=g.clearX-g.x,dz=g.clearZ-g.z,d=Math.hypot(dx,dz);
        if(d>1e-4){
          const step=Math.min(d,Math.max(.85,d*6)*h);
          g.x=clamp(g.x+dx/d*step,bounds.minX,bounds.maxX);
          g.z=clamp(g.z+dz/d*step,bounds.minZ,bounds.maxZ);
        }
      }
      g.pitch*=Math.exp(-h*18);g.roll*=Math.exp(-h*18);
    }
  }
  const endFloor=surfaceHeightAt(g.x,g.z,bounds)-bounds.blotter.y;
  const arrived=isClearOfObstacles(g.x,g.z,bounds,obstacles,GLIDER_PAD)||Math.hypot(g.clearX-g.x,g.clearZ-g.z)<.004||g.skidTime>1.8;
  if(g.phase==='skid'&&arrived&&
     Math.hypot(g.vx,g.vz)<.025&&Math.abs(g.pitch)<.004&&Math.abs(g.roll)<.004&&Math.abs(g.y-endFloor)<.002){
    g.vx=0;g.vy=0;g.vz=0;g.pitch=0;g.roll=0;g.y=endFloor;g.phase='rest';
    return {moving:false,settled:true};
  }
  if(g.phase==='skid'&&g.skidTime>1.8){
    landImmediately(g,g.clearX,g.clearZ,bounds,obstacles);
    return {moving:false,settled:true};
  }
  return {moving:true,settled:false};
}
