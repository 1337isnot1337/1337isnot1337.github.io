// The front and side views move gently. Further travel continues around the
// back without switching to a separate camera angle.
const orbitTravel=2.48;
const frontGain=.87;
const sideGain=.56;
const frontLimit=.33;
const frontTravel=frontLimit/frontGain;
const rearAngle=Math.PI;
const rearGain=rearAngle-frontLimit-(orbitTravel-frontTravel)*sideGain;
const horizontalSteeringStart=.60;
const verticalSteeringStart=.40;
const upwardTravel=.68;
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const wrap=(value,limit)=>value>limit?value-2*limit:value< -limit?value+2*limit:value;
const edgeSpeed=(value,threshold)=>{
  const edge=clamp((Math.abs(value)-threshold)/(1-threshold),0,1);
  return Math.sign(value)*edge*(.25+.75*edge);
};

export function deskView(){
  let travel=0,depth=0,yaw=0,pitch=0,moving=false;
  let zoom=0, zoomTarget=0, lookX=0, lookY=0, lookDelay=0;

  function drag(x,y){
    travel-=x;
    // Cross the seam with the target. Picking the shortest arc instead
    // can reverse a fast swipe when several moves arrive in one frame.
    if(Math.abs(travel)>orbitTravel){
      const laps=Math.round(travel/(2*orbitTravel));
      travel-=laps*2*orbitTravel;
      yaw-=laps*2*Math.PI;
    }
    depth=clamp(depth+y*.98,-upwardTravel,1);
  }

  function look(x,y,overObject=false){
    const wasLooking=Boolean(lookX||lookY);
    lookX=edgeSpeed(x,horizontalSteeringStart);
    lookY=edgeSpeed(y,verticalSteeringStart);
    const looking=Boolean(lookX||lookY);
    if(!looking)lookDelay=0;
    else if(!wasLooking)lookDelay=overObject?.38:.16;
    return looking;
  }

  function wheel(delta){
    zoomTarget=clamp(zoomTarget-delta*.00115,Math.log(.72),Math.log(1.72));
  }

  function step(elapsed,reduced){
    // The desk stops drawing when it rests. Time before a gesture must not
    // advance it, and one missed frame should not skip the rest of a turn.
    const dt=Math.min(elapsed,moving?1/30:1/60);
    const lastTravel=travel,lastDepth=depth;
    // Give a passing pointer time to click an object near the edge.
    const waiting=lookDelay>0;
    const steerTime=Math.max(0,dt-lookDelay);
    lookDelay=Math.max(0,lookDelay-dt);
    const position=Math.abs(travel)/orbitTravel;
    // Match the angular speed near the front and the back despite the drag curve.
    const slope=(Math.abs(travel)<frontTravel?frontGain:sideGain)+4*rearGain/orbitTravel*position**3;
    drag(lookX*steerTime*1.60/slope,lookY*steerTime*.94);
    const distance=Math.abs(travel);
    const side=frontLimit+Math.max(0,distance-frontTravel)*sideGain;
    const angle=Math.sign(travel)*(Math.min(distance*frontGain,side)+rearGain*(distance/orbitTravel)**4);
    const blend=reduced?1:1-Math.exp(-dt*36);
    // Discard full laps queued while the browser was busy.
    const turn=(angle-yaw)%(2*Math.PI);
    // The curve is steepest at the back. Spread a large jump over several
    // frames, allowing longer steps if repeated swipes get far ahead.
    const limit=Math.max(.35,Math.abs(turn)*.28);
    yaw=reduced||Math.abs(turn)<.004?angle:angle-turn+clamp(turn*blend,-limit,limit);
    const heading=wrap(yaw,Math.PI);
    pitch=Math.abs(depth-pitch)<.005?depth:pitch+(depth-pitch)*blend;
    zoom=Math.abs(zoomTarget-zoom)<.002?zoomTarget:zoom+(zoomTarget-zoom)*blend;

    moving=waiting||travel!==lastTravel||depth!==lastDepth||Math.abs(yaw-angle)>.000001||pitch!==depth||zoom!==zoomTarget;
    return {
      yaw:heading, below:pitch, above:Math.max(0,-pitch)/upwardTravel, zoom:Math.exp(zoom), rear:Math.abs(heading)>2.24?Math.sign(heading):0,
      move:moving
    };
  }

  function faceFront(){
    travel=0;depth=0;yaw=0;pitch=0;moving=false;
    look(0,0);
  }
  return {drag,look,step,faceFront,wheel};
}
