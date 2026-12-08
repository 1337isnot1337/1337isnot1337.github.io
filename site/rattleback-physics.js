// Coupled 3-DOF rattleback dynamics with skewed principal axes and curvature anisotropy.
// Mechanical energy E is positive-definite and strictly dissipated by damping:
//   dE/dt = -cw*omega^2 - coulomb*omega*tanh(4*omega) - cp*pitchV^2 - cr*rollV^2 <= 0.
const P={
  Iz:.14,Ip:.16,Ir:.032,
  kp:76,kr:135,kpr:46,
  cp:.24,cr:.44,cw:.145,
  mu:.66,chi:.51,coulomb:.085,
};

const clamp=(value,low,high)=>Math.min(high,Math.max(low,value));

export function createRattleback(yaw=0){
  return {yaw,omega:0,pitch:0,pitchV:0,roll:0,rollV:0};
}

export function rattlebackEnergy(state){
  const {omega,pitch,pitchV,roll,rollV}=state;
  return .5*(P.Iz*omega*omega+P.Ip*pitchV*pitchV+P.Ir*rollV*rollV+P.kp*pitch*pitch+P.kr*roll*roll)+P.kpr*pitch*roll;
}

function deriv(omega,pitch,pitchV,roll,rollV){
  const pitchA=(-P.kp*pitch-P.kpr*roll-P.cp*pitchV+(P.mu+P.chi)*omega*rollV)/P.Ip;
  const rollA=(-P.kr*roll-P.kpr*pitch-P.cr*rollV-(P.mu-P.chi)*omega*pitchV)/P.Ir;
  const drag=P.cw*omega+P.coulomb*Math.tanh(omega*4);
  const alpha=(-drag-2*P.chi*pitchV*rollV)/P.Iz;
  return [omega,alpha,pitchV,pitchA,rollV,rollA];
}

function rk4(state,h){
  const {omega,pitch,pitchV,roll,rollV}=state;
  const k1=deriv(omega,pitch,pitchV,roll,rollV);
  const k2=deriv(omega+k1[1]*h*.5,pitch+k1[2]*h*.5,pitchV+k1[3]*h*.5,roll+k1[4]*h*.5,rollV+k1[5]*h*.5);
  const k3=deriv(omega+k2[1]*h*.5,pitch+k2[2]*h*.5,pitchV+k2[3]*h*.5,roll+k2[4]*h*.5,rollV+k2[5]*h*.5);
  const k4=deriv(omega+k3[1]*h,pitch+k3[2]*h,pitchV+k3[3]*h,roll+k3[4]*h,rollV+k3[5]*h);
  const step=h/6;
  state.yaw+=step*(k1[0]+2*k2[0]+2*k3[0]+k4[0]);
  state.omega+=step*(k1[1]+2*k2[1]+2*k3[1]+k4[1]);
  state.pitch+=step*(k1[2]+2*k2[2]+2*k3[2]+k4[2]);
  state.pitchV+=step*(k1[3]+2*k2[3]+2*k3[3]+k4[3]);
  state.roll+=step*(k1[4]+2*k2[4]+2*k3[4]+k4[4]);
  state.rollV+=step*(k1[5]+2*k2[5]+2*k3[5]+k4[5]);
}

export function flickRattleback(state,targetOmega){
  state.omega=clamp(targetOmega,-15,15);
  // Real finger flicks are never planar to machine precision; a tiny seed lets the chiral mode grow.
  if(Math.abs(state.pitchV)<.35&&Math.abs(state.pitch)<.02)state.pitchV=.45;
}

export function tapRattleback(state){
  state.pitchV=clamp(state.pitchV+4.2,-5.5,5.5);
}

export function stepRattleback(state,dt){
  const span=clamp(dt,0,.06);
  if(!span)return false;
  const sub=Math.max(4,Math.ceil(span/.005));
  const h=span/sub;
  for(let i=0;i<sub;i++)rk4(state,h);
  const resting=Math.abs(state.omega)<.035&&Math.abs(state.pitch)<.003&&
    Math.abs(state.pitchV)<.035&&Math.abs(state.roll)<.003&&Math.abs(state.rollV)<.035;
  if(resting){
    state.omega=state.pitch=state.pitchV=state.roll=state.rollV=0;
    return false;
  }
  return true;
}

// Support height of an ellipsoid with semi-axes (a, c, b) under YXZ rotation (roll on X, pitch on Z).
export function contactLift(pitch,roll,a,b,c){
  const cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);
  const nx=-cr*sp,ny=cr*cp,nz=sr;
  return Math.hypot(a*nx,c*ny,b*nz);
}
