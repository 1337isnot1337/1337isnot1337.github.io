const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const face=Math.PI/3;
const halfFace=Math.PI/6;
const cos30=Math.cos(halfFace);
const radius=.032;
// Keep clearance slightly wider than 2*radius so angled shafts never clip at their tips.
const minGap=radius*2+.02;

export function deskPencils(){
  const ids=['rose-pencil','pencil'];
  const states=new Map(ids.map(id=>[id,{
    x:0,y:0,vx:0,vy:0,roll:0,rock:0,rockV:0,yaw:0,vYaw:0,
    held:false,last:0,nudgeAt:-Infinity,tapDelay:0,tapDir:0,tapStrength:0
  }]));
  const origins=new WeakMap();

  function originOf(mesh){
    let origin=origins.get(mesh);
    if(!origin){
      origin={x:mesh.position.x,y:mesh.position.y,z:mesh.position.z,ry:mesh.rotation.y};
      origins.set(mesh,origin);
    }
    return origin;
  }

  function drag(id,dx,dy,time){
    const pencil=states.get(id);
    const distance=dx*5.9;
    const duration=Math.max(12,Math.min(70,time-pencil.last||16));
    pencil.last=time;
    pencil.held=true;
    pencil.rock=0;pencil.rockV=0;pencil.tapDelay=0;
    pencil.vx=clamp(distance*1000/duration,-3.3,3.3);
    pencil.x+=distance;
    pencil.y=clamp(pencil.y-dy*4.2,0,.42);
    pencil.roll-=distance/radius;
  }

  function release(cancelled){
    for(const pencil of states.values()){
      if(!pencil.held)continue;
      pencil.vx=cancelled?0:pencil.vx*.66;
      pencil.vy=0;
      pencil.held=false;
    }
  }

  function jolt(dvx,quiet,model){
    for(const [index,id] of ids.entries()){
      const pencil=states.get(id);
      if(pencil.held)continue;
      if(quiet){
        const mesh=model?.targets.get(id)?.root;
        if(mesh){
          const origin=originOf(mesh);
          const min=model.pencilBounds.book+index*minGap-origin.x;
          const max=model.pencilBounds.mat-origin.x;
          const next=dvx<0?min:clamp(pencil.x+.10,min,max);
          pencil.roll=Math.round((pencil.roll-(next-pencil.x)/radius)/face)*face;
          pencil.x=next;
        }
        pencil.vx=pencil.vy=pencil.y=pencil.rock=pencil.rockV=pencil.vYaw=pencil.tapDelay=0;
      }else{
        pencil.vx=clamp(pencil.vx+dvx*(id==='rose-pencil'?1:.88),-3.3,3.3);
      }
    }
  }

  function nudge(id,dir,time,model,strength=1){
    const pencil=states.get(id);
    if(!pencil||pencil.held||time-pencil.nudgeAt<220)return false;
    const sign=Math.sign(dir)||(id==='pencil'?-1:1);
    pencil.nudgeAt=time;
    pencil.rockV=clamp(pencil.rockV-sign*11.8*strength,-12.5,12.5);
    if(strength>=.7&&model){
      const otherId=id==='pencil'?'rose-pencil':'pencil';
      const other=states.get(otherId);
      const meshA=model.targets.get(id)?.root,meshB=model.targets.get(otherId)?.root;
      if(other&&!other.held&&meshA&&meshB){
        const sep=(originOf(meshB).x+other.x)-(originOf(meshA).x+pencil.x);
        if(Math.sign(sep)===sign&&Math.abs(sep)<.24){
          const close=Math.abs(sep)<.095;
          other.tapDelay=close?.025:.06;
          other.tapDir=sign;
          other.tapStrength=close?.65:.48;
        }
      }
    }
    return true;
  }

  function flick(id,dir,quiet){
    const pencil=states.get(id);
    if(!pencil||pencil.held)return false;
    const sign=Math.sign(dir)||1;
    if(quiet){
      pencil.x+=sign*.16;
      pencil.roll=Math.round((pencil.roll-sign*.16/radius)/face)*face;
      return true;
    }
    pencil.vx=clamp(pencil.vx+sign*1.45,-3.3,3.3);
    pencil.vYaw=clamp(pencil.vYaw+sign*.28,-.5,.5);
    return true;
  }

  function land(id,dir,time,model){
    const pencil=states.get(id);
    if(!pencil||pencil.held)return false;
    let sign=Math.sign(dir)||(id==='pencil'?-1:1);
    if(Math.abs(pencil.x)>.12&&Math.sign(pencil.x)===sign)sign=-sign;
    pencil.vx=clamp(pencil.vx+sign*.28,-3.3,3.3);
    pencil.nudgeAt=-Infinity;
    nudge(id,sign,time,model,1);
    return true;
  }

  function clearTilt(){
    for(const pencil of states.values()){
      pencil.rock=0;pencil.rockV=0;pencil.tapDelay=0;
    }
  }

  function update(dt,quiet,model,notify,sound,slope=0){
    let moving=false;
    const bookSide=model.pencilBounds.book;
    const sewnEdge=model.pencilBounds.mat;
    const entries=ids.map(id=>{
      const pencil=states.get(id);
      const mesh=model.targets.get(id).root;
      const origin=originOf(mesh);
      return {id,pencil,mesh,origin,min:bookSide-origin.x,max:sewnEdge-origin.x};
    });
    const atLeftStop=entry=>{
      if(entry.pencil.x<=entry.min+1e-4)return true;
      const other=entries[0]===entry?entries[1]:entries[0];
      return other.pencil.x<=other.min+1e-4&&Math.abs(entry.pencil.y-other.pencil.y)<radius*2&&
        (entry.origin.x+entry.pencil.x)-(other.origin.x+other.pencil.x)<=minGap+1e-3;
    };

    for(const entry of entries){
      const {pencil,max}=entry;
      if(quiet){
        pencil.y=0;pencil.vx=0;pencil.vy=0;pencil.rock=0;pencil.rockV=0;pencil.vYaw=0;pencil.tapDelay=0;
        continue;
      }
      if(!pencil.held){
        if(pencil.tapDelay>0){
          pencil.tapDelay-=dt;
          if(pencil.tapDelay<=0){
            pencil.tapDelay=0;
            pencil.rockV=clamp(pencil.rockV-pencil.tapDir*11.8*pencil.tapStrength,-12.5,12.5);
          }
        }
        if(slope>0&&!atLeftStop(entry))pencil.vx-=slope*28*dt;
        // Subtle stitched-hem ridge near the blotter's right border slows gentle rolls and hops brisk ones.
        if(pencil.y===0&&Math.abs(pencil.vx)>=.028){
          const u=(pencil.x-(max-.14))/.10;
          if(u>0&&u<1){
            pencil.vx-=1.5*Math.sin(Math.PI*2*u)*dt;
            if(u>.35&&u<.65&&Math.abs(pencil.vx)>.95)pencil.vy=Math.max(pencil.vy,Math.min(.22,Math.abs(pencil.vx)*.12));
          }
        }
        const dx=pencil.vx*dt,prevRoll=pencil.roll;
        pencil.x+=dx;
        pencil.roll-=dx/radius;
        if(sound&&Math.abs(pencil.vx)>.08&&Math.floor(prevRoll/face)!==Math.floor(pencil.roll/face))sound('pencil-roll',pencil.vx);
        pencil.vx*=Math.exp(-dt*4);
        if(pencil.y>0||pencil.vy>0){
          pencil.vy-=4.4*dt;
          pencil.y+=pencil.vy*dt;
          if(pencil.y<=0){
            if(sound&&Math.abs(pencil.vy)>.30)sound('pencil-drop',pencil.vy);
            pencil.y=0;
            pencil.vy=Math.abs(pencil.vy)>.30?-pencil.vy*.34:0;
          }
        }
        if(pencil.rock!==0||pencil.rockV!==0){
          // Sub-step so the cedar-on-oak rock spring stays equally damped on slow frames.
          const sub=dt>.02?3:1,h=dt/sub;
          for(let s=0;s<sub;s++){
            pencil.rockV+=(-310*pencil.rock-16*pencil.rockV)*h;
            pencil.rock=clamp(pencil.rock+pencil.rockV*h,-.47,.47);
          }
          if(Math.abs(pencil.rock)<.002&&Math.abs(pencil.rockV)<.02){pencil.rock=0;pencil.rockV=0;}
        }
      }
      if(pencil.vYaw!==0){
        pencil.yaw=clamp(pencil.yaw+pencil.vYaw*dt,-.08,.08);
        pencil.vYaw*=Math.exp(-dt*9);
        if(Math.abs(pencil.vYaw)<.01)pencil.vYaw=0;
      }
    }

    // Resolve wooden shaft-to-shaft collisions before clamping against the book and mat edge.
    const [a,b]=entries;
    const sep=(b.origin.x+b.pencil.x)-(a.origin.x+a.pencil.x);
    if(Math.abs(a.pencil.y-b.pencil.y)<radius*2&&Math.abs(sep)<minGap){
      const sign=sep===0?(b.origin.x>=a.origin.x?1:-1):Math.sign(sep);
      const push=minGap-Math.abs(sep);
      if(a.pencil.held&&!b.pencil.held)b.pencil.x+=sign*push;
      else if(b.pencil.held&&!a.pencil.held)a.pencil.x-=sign*push;
      else {a.pencil.x-=sign*push*.5;b.pencil.x+=sign*push*.5;}
      if(!quiet){
        const rel=(b.pencil.vx-a.pencil.vx)*sign;
        if(rel<0){
          if(a.pencil.held)b.pencil.vx=clamp(a.pencil.vx*.88,-3.3,3.3);
          else if(b.pencil.held)a.pencil.vx=clamp(b.pencil.vx*.88,-3.3,3.3);
          else {
            const j=-(1+.45)*rel*.5;
            a.pencil.vx-=j*sign;b.pencil.vx+=j*sign;
          }
          const twist=clamp(rel*.20,-.45,.45);
          a.pencil.vYaw-=twist;b.pencil.vYaw+=twist;
          const knock=clamp(-rel*1.3,0,3.2);
          a.pencil.rockV+=sign*knock;b.pencil.rockV-=sign*knock;
        }
      }
    }

    for(const {pencil,min,max} of entries){
      if(pencil.x<min){
        const impact=pencil.vx;
        pencil.x=min;
        if(pencil.held||Math.abs(impact)>.09)notify(impact);
        if(!pencil.held&&!quiet&&impact<-.18){
          pencil.vx=-impact*.26;
          pencil.vYaw=clamp(pencil.vYaw+impact*.22,-.4,.4);
        }else pencil.vx=0;
      }else if(pencil.x>max){
        const impact=pencil.vx;
        pencil.x=max;
        pencil.vx=!pencil.held&&!quiet&&impact>.22?-impact*.16:0;
      }
    }

    // Keep pinned pencils separated when one sits flush against the notebook spine or mat border.
    const sepAfter=(b.origin.x+b.pencil.x)-(a.origin.x+a.pencil.x);
    if(Math.abs(a.pencil.y-b.pencil.y)<radius*2&&Math.abs(sepAfter)<minGap){
      const sign=sepAfter===0?(b.origin.x>=a.origin.x?1:-1):Math.sign(sepAfter);
      const need=minGap-Math.abs(sepAfter);
      if(a.pencil.x<=a.min+1e-4||a.pencil.x>=a.max-1e-4)b.pencil.x=clamp(b.pencil.x+sign*need,b.min,b.max);
      else a.pencil.x=clamp(a.pencil.x-sign*need,a.min,a.max);
    }

    for(const entry of entries){
      const {pencil,mesh,origin}=entry;
      const rollingDown=!quiet&&slope>0&&!atLeftStop(entry);
      if(!rollingDown&&slope>0&&pencil.vx<0&&pencil.vx>-.18)pencil.vx=0;
      if(!rollingDown&&Math.abs(pencil.vx)<.028&&!pencil.held){
        pencil.vx=0;
        const flat=Math.round(pencil.roll/face)*face;
        pencil.roll=quiet||Math.abs(pencil.roll-flat)<.002?flat:pencil.roll+(flat-pencil.roll)*Math.min(1,dt*13);
        moving ||= pencil.roll!==flat;
      }
      const tilt=quiet?0:pencil.rock;
      const totalRoll=pencil.roll+tilt;
      const d=Math.abs((((totalRoll%face)+face+halfFace)%face)-halfFace);
      const hexLift=radius*(Math.cos(halfFace-d)-cos30);
      const s=Math.sign(tilt);
      const xEdge=-s*radius*.5*(1-Math.cos(tilt))-radius*cos30*Math.sin(tilt);
      const ry=origin.ry+pencil.yaw;
      mesh.position.set(origin.x+pencil.x+xEdge*Math.cos(ry),origin.y+pencil.y+hexLift,origin.z-xEdge*Math.sin(ry));
      mesh.rotation.y=ry;
      mesh.rotation.z=totalRoll;
      moving ||= !pencil.held&&(Math.abs(pencil.vx)>.028||pencil.vy!==0||pencil.y>0||pencil.rock!==0||pencil.rockV!==0||pencil.vYaw!==0||pencil.tapDelay>0||rollingDown);
    }
    return moving;
  }

  return {drag,release,jolt,nudge,land,flick,clearTilt,update};
}
