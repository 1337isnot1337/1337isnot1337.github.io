import * as T from './vendor/three/three.module.min.js';

const SYNODIC=29.530588853;
const J2000=Date.UTC(2000,0,1,12,0);
const RAD=Math.PI/180;
const clamp=(value,low,high)=>Math.min(high,Math.max(low,value));
const smoothstep=(edge0,edge1,value)=>{
  const t=clamp((value-edge0)/(edge1-edge0),0,1);
  return t*t*(3-2*t);
};

// Low-precision Meeus elongation from J2000: keeps the moon phase accurate to
// a fraction of a degree with local time alone and no network.
export function lunarPhase(now=new Date()){
  const days=(now.getTime()-J2000)/86400000;
  const d=(297.8501921+12.19074912*days)*RAD;
  const m=(357.5291092+.98560028*days)*RAD;
  const mp=(134.9633964+13.06499295*days)*RAD;
  const elong=d+(6.289*Math.sin(mp)-2.100*Math.sin(m)+1.274*Math.sin(2*d-mp)+.658*Math.sin(2*d))*RAD;
  const fraction=((elong/(2*Math.PI))%1+1)%1;
  const angle=fraction*2*Math.PI;
  return {age:fraction*SYNODIC,fraction,angle,illumination:(1-Math.cos(angle))/2};
}

// Seven-star seasonal constellations in normalized sky offsets; negative z tints warm.
// Winter: Orion, Spring: Big Dipper, Summer: Cygnus, Autumn: Cassiopeia.
const CONSTELLATIONS=[
  [[-.32,.44,-.95],[.26,.36,.78],[-.10,.02,.82],[0,.06,.86],[.10,.10,.78],[-.24,-.40,.72],[.30,-.44,1]],
  [[-.48,.18,.84],[-.28,.26,.82],[-.12,.16,.88],[.06,.06,.68],[.10,-.18,.78],[.38,-.14,.80],[.42,.16,-.88]],
  [[.04,.44,.96],[0,.06,.84],[-.34,.14,.76],[.34,-.02,.74],[-.06,-.42,-.78],[-.48,.04,.62],[.46,-.14,.62]],
  [[-.42,.16,.82],[-.20,-.16,-.88],[.02,.04,.86],[.24,-.18,.78],[.44,.14,.72],[-.10,-.04,.42],[.14,-.08,.40]],
];
const skyUV=(azimuth,height)=>[.49+.22*azimuth,.66+.35*height];

export function skyState(now=new Date()){
  const hour=now.getHours()+now.getMinutes()/60+now.getSeconds()/3600;
  const sunAngle=(hour-12)*Math.PI/12;
  const sunHeight=Math.cos(sunAngle);
  const sunAzimuth=Math.sin(sunAngle);
  const moon=lunarPhase(now);
  // The moon lags east of the sun by its elongation, so full moon peaks near
  // midnight and a thin waning crescent rises shortly before dawn.
  const moonAngle=sunAngle-moon.angle;
  const moonHeight=Math.cos(moonAngle);
  const moonAzimuth=Math.sin(moonAngle);
  const darkness=smoothstep(.10,-.24,sunHeight);
  const twilight=Math.exp(-(((sunHeight-.02)/.22)**2));
  const morning=smoothstep(.25,-.25,sunAzimuth);
  const dayFactor=smoothstep(-.15,.15,sunHeight);
  const sunPatch=sunAzimuth*.85*dayFactor||0;
  const sunY=7.7+(6.0+2.1*Math.max(0,sunHeight)-7.7)*dayFactor;
  const sunPos=skyUV(sunAzimuth,sunHeight);
  const moonPos=skyUV(moonAzimuth,moonHeight);
  const nightMoonAngle=moonAngle+Math.PI;
  const nightMoonHeight=Math.cos(nightMoonAngle);
  const nightMoonPos=skyUV(Math.sin(nightMoonAngle),nightMoonHeight);
  const season=Math.floor(((now.getMonth()+1)%12)/3);
  return {
    hour,sunHeight,sunAzimuth,sunPos,
    moon,moonHeight,moonAzimuth,moonPos,nightMoonHeight,nightMoonPos,
    darkness,twilight,morning,sunPatch,sunY,season,
  };
}

export const backZ=-2.68, windowDrop=1.23;
export const opening={left:-2.97,right:2.75,bottom:3.39-windowDrop,top:6.19-windowDrop};
export const windowBounds=new T.Box3(
  new T.Vector3(opening.left,opening.bottom,backZ-.16),
  new T.Vector3(opening.right,opening.top,backZ+.16),
);

// Compile the same sky while the valley is in flight. If it never arrives,
// leave the pane in its original blue-grey.
export function windowSurface(night,map){
  const landscape=new T.MeshBasicMaterial({map,color:0xb8c4c5,side:T.BackSide,toneMapped:false});
  const uniforms={
    windowReady:{value:false},windowNight:night,
    windowSky:{value:new T.Vector4()},
    windowSun:{value:new T.Vector4()},
    windowMoonPos:{value:new T.Vector2()},
    windowMoonSun:{value:new T.Vector3(0,0,-1)},
    windowMoonOpt:{value:new T.Vector3()},
    windowStars:{value:Array.from({length:7},()=>new T.Vector3())},
  };
  landscape.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.fragmentShader=`uniform bool windowReady;
uniform float windowNight;
uniform vec4 windowSky, windowSun;
uniform vec2 windowMoonPos;
uniform vec3 windowMoonSun, windowMoonOpt;
uniform vec3 windowStars[7];\n`+shader.fragmentShader.replace('#include <map_fragment>',`
      if(windowReady){
        #include <map_fragment>
        vec2 sky=vMapUv;
        float skyNight=windowSky.x;
        float twilight=windowSky.y*(1.0-windowNight);
        float morning=windowSky.z;
        float sunHeight=windowSky.w;
        // The photo ends before the cylindrical backdrop does. Blend to
        // open sky before the top row can smear across steep sightlines.
        vec3 highSky=mix(vec3(.178,.344,.637),vec3(.330,.325,.490),smoothstep(.56,.96,sky.x));
        float abovePhoto=clamp(sky.y-1.0,0.0,1.0);
        highSky=mix(highSky,vec3(.072,.196,.409),abovePhoto*.7);
        vec3 twHigh=mix(
          mix(vec3(.80,.32,.14),vec3(.72,.40,.34),morning),
          mix(vec3(.12,.14,.32),vec3(.16,.24,.46),morning),
          smoothstep(.78,1.18,sky.y)
        );
        highSky=mix(highSky,twHigh,twilight*.72);
        diffuseColor.rgb=mix(diffuseColor.rgb,highSky,smoothstep(.87,1.0,sky.y));

        float upperSky=smoothstep(.60,.73,sky.y);
        float noon=smoothstep(.35,.85,sunHeight);
        vec3 dayCol=diffuseColor.rgb*mix(vec3(1.0),vec3(.93,.98,1.06),noon*upperSky*smoothstep(.45,.92,sky.x));
        if(twilight>.005){
          vec3 skyGrade=mix(vec3(1.14,.76,.54),vec3(1.08,.82,.80),morning);
          vec3 landGrade=mix(vec3(.88,.68,.58),vec3(.76,.74,.84),morning);
          dayCol*=mix(vec3(1.0),mix(landGrade,skyGrade,upperSky),twilight*.78);
          float horizonBand=exp(-pow((sky.y-.66)/.14,2.0));
          float sideGlow=.4+.6*exp(-pow((sky.x-windowSun.x)*2.2,2.0));
          dayCol+=mix(vec3(.55,.20,.06),vec3(.48,.22,.18),morning)*twilight*horizonBand*sideGlow*.42*upperSky;
        }
        if(skyNight>.001){
          float luminance=dot(dayCol,vec3(.2126,.7152,.0722));
          vec3 moonlit=vec3(.009,.017,.036)+vec3(.026,.047,.093)*luminance
            +dayCol*vec3(.049,.076,.132);
          if(twilight>.01){
            float duskBand=exp(-pow((sky.y-.66)/.16,2.0))*upperSky;
            moonlit+=mix(vec3(.24,.09,.06),vec3(.22,.12,.15),morning)*twilight*duskBand*.55;
          }
          diffuseColor.rgb=mix(dayCol,moonlit,skyNight);
        }else{
          diffuseColor.rgb=dayCol;
        }
        if(windowSun.z>.001){
          vec2 sunDelta=(sky-windowSun.xy)*vec2(1.86,1.0);
          float sd=length(sunDelta);
          float sunDisk=1.0-smoothstep(.008,.022,sd);
          float sunCorona=exp(-sd*16.0)*.58;
          float sunGlow=exp(-sd*4.2)*mix(.22,.38,windowSun.w);
          vec3 sunCol=mix(vec3(1.0,.97,.88),vec3(1.0,.62,.30),windowSun.w);
          diffuseColor.rgb+=sunCol*(sunDisk*.92+sunCorona+sunGlow)*windowSun.z*upperSky;
        }
        float moonOcc=0.0;
        if(windowMoonOpt.x>.001){
          vec2 moon=(sky-windowMoonPos)*vec2(1.86,1.0);
          float moonRadius=.019;
          float md=length(moon);
          float disk=1.0-smoothstep(moonRadius-.0022,moonRadius+.0012,md);
          moonOcc=disk*windowMoonOpt.x;
          vec2 m=moon/moonRadius;
          float tilt=-.18*sign(windowMoonSun.x);
          vec2 mr=vec2(m.x*cos(tilt)-m.y*sin(tilt),m.x*sin(tilt)+m.y*cos(tilt));
          float side=windowMoonSun.x<0.0?-1.0:1.0;
          float c=-windowMoonSun.z;
          // Keep a thin 1-day crescent legible against dark sky while exact new moon stays dark.
          float phaseVis=smoothstep(.02,.14,abs(windowMoonSun.x)+max(0.0,windowMoonSun.z));
          float effC=min(c,1.0-.16*phaseVis);
          float term=side*mr.x-effC*sqrt(max(0.0,1.0-mr.y*mr.y));
          float lit=smoothstep(-.04,.09,term+max(0.0,-c-.85)*1.2)*phaseVis;
          float earthshine=.062*windowMoonOpt.z;
          float face=max(lit,earthshine);
          float halo=(1.0-smoothstep(.010,.088,md))*(.022+.078*windowMoonOpt.y)*windowMoonOpt.z;
          vec3 moonCol=mix(vec3(.58,.68,.84),vec3(.96,.95,.89),lit);
          diffuseColor.rgb+=upperSky*windowMoonOpt.x*(moonCol*disk*face+vec3(.68,.76,.88)*halo);
        }
        float starVis=smoothstep(.32,.92,skyNight);
        if(starVis>.005){
          vec2 starGrid=sky*vec2(115.0,78.0);
          vec2 cell=floor(starGrid);
          float grain=fract(sin(dot(cell,vec2(21.19,56.43)))*4373.63);
          vec2 jitter=vec2(
            fract(sin(dot(cell,vec2(127.1,311.7)))*4375.5),
            fract(sin(dot(cell,vec2(269.5,183.3)))*4375.5)
          )*.56+.22;
          float star=(1.0-smoothstep(.022,.16,length(fract(starGrid)-jitter)))*step(.963,grain);
          float bright=.45+.55*fract(grain*97.3);
          vec3 stars=vec3(.56,.70,.90)*star*bright*.76;
          for(int i=0;i<7;i++){
            vec3 cs=windowStars[i];
            float cd=length((sky-cs.xy)*vec2(1.86,1.0));
            float pt=(1.0-smoothstep(.0009,.0028,cd))*abs(cs.z);
            stars+=(cs.z<0.0?vec3(1.0,.74,.50):vec3(.76,.86,1.0))*pt*.74;
          }
          diffuseColor.rgb+=stars*upperSky*starVis*(1.0-moonOcc);
        }
      }
    `);
  };
  return {landscape,uniforms};
}

export function buildWindowView(outdoors, {photo,cylinder,finish,night,smallGraphics}) {
  const valley=photo('/assets/furniture/window-valley.webp?v=2',()=>{
    uniforms.windowReady.value=true;
    landscape.color.set(0xffffff);
  });
  valley.magFilter=T.NearestFilter;
  valley.minFilter=T.NearestMipmapLinearFilter;
  valley.anisotropy=1;
  const {landscape,uniforms}=windowSurface(night,valley);

  // Every ray through the window meets this rear arc, even from the side of the desk.
  const curve=new T.CylinderGeometry(28,28,68,80,1,true,Math.PI/2,Math.PI);
  const uv=curve.attributes.uv, points=curve.attributes.position;
  // The extra height keeps steep sightlines covered. The edges clamp to sky and forest.
  const panoramaSpread=2.45;
  for(let i=0;i<uv.count;i++){
    const angle=1-2*uv.getX(i);
    const u=.5+.5*Math.tanh(angle*panoramaSpread)/Math.tanh(panoramaSpread);
    uv.setXY(i,u,.5+points.getY(i)/19);
  }
  const vista=new T.Mesh(curve,landscape);
  vista.position.y=5.8;
  outdoors.add(vista);

  // The nearest trees have real silhouettes and move against the distant valley.
  const layers=smallGraphics?10:15, twigs=smallGraphics?3:5;
  const trees=[
    [-4.8,-4.7,4.1,.88],[-3.5,-6.9,3.0,.68],[-6.1,-8.4,4.6,1.12],
    [4.6,-5.7,3.7,.83],[6.2,-7.8,4.2,1.08],[3.2,-9.6,2.8,.64],
    [-7.2,-11.7,3.9,1.02],[7.8,-11.2,4.3,1.00],
  ];
  const branches=Array.from({length:layers},(_,i)=>i/(layers-1)<.75?7:5);
  // Each branch has one base triangle and two per side of every twig, plus two tips per tree.
  const triangles=trees.length*(2+(1+4*twigs)*branches.reduce((a,b)=>a+b));
  const positions=new Float32Array(9*triangles),colors=new Float32Array(9*triangles);
  let at=0;
  const shade=new T.Color(), deep=new T.Color(0x27483d), light=new T.Color(0x90914b);
  let seed=19027;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
  const bark=finish(0x574934,.94);
  function triangle(a,b,c,brightness) {
    positions.set(a,at);positions.set(b,at+3);positions.set(c,at+6);
    shade.copy(deep).lerp(light,brightness);
    for(const factor of [.70,.91,1.16]){
      colors[at++]=shade.r*factor;colors[at++]=shade.g*factor;colors[at++]=shade.b*factor;
    }
  }

  for(const [x,z,height,width] of trees){
    cylinder(outdoors,.019,.083,height,bark,x,height*.5,z,9).castShadow=false;
    for(let layer=0;layer<layers;layer++){
      const age=layer/(layers-1), radius=width*(1-age*.94);
      const y=height*(.25+age*.73);
      const count=branches[layer];
      for(let branch=0;branch<count;branch++){
        const angle=(branch/count+layer*.231+random()*.09)*2*Math.PI;
        const dx=Math.cos(angle),dz=Math.sin(angle);
        const reach=radius*(.69+random()*.33), sweep=height*(.012+random()*.026);
        const tip=[x+dx*reach,y+sweep,z+dz*reach];
        const base=[x,y-height*.033,z];
        const shoulder=[x+dx*reach*.29,y+height*.036,z+dz*reach*.29];
        triangle(base,shoulder,tip,.28+dx*.14+random()*.13);
        for(let node=0;node<twigs;node++){
          const along=(node+1)/(twigs+1);
          const sx=x+dx*reach*along,sz=z+dz*reach*along;
          const sy=y+sweep*along, span=radius*(.23-.15*along);
          for(const side of [-1,1]){
            const needle=[sx+dx*span*.61-dz*span*side,sy+span*(.13+random()*.64),sz+dz*span*.61+dx*span*side];
            const root=[sx-dx*span*.47,sy-span*.28,sz-dz*span*.47];
            triangle(root,[sx+dx*span*.51,sy+span*.41,sz+dz*span*.51],needle,.38+dx*.16+random()*.28);
            triangle(root,[sx+dx*span*.49,sy-span*.25,sz+dz*span*.49],needle,.19+dx*.12+random()*.20);
          }
        }
      }
    }
    triangle([x-width*.16,height*.94,z],[x+width*.16,height*.94,z],[x,height*1.015,z],.54);
    triangle([x,height*.94,z-width*.16],[x,height*.94,z+width*.16],[x,height*1.015,z],.44);
  }
  const needles=new T.BufferGeometry();
  needles.setAttribute('position',new T.BufferAttribute(positions,3));
  needles.setAttribute('color',new T.BufferAttribute(colors,3));
  needles.computeVertexNormals();
  const conifers=new T.Mesh(needles,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.93}));
  outdoors.add(conifers);

  const dayNeedles=new T.Color(0xffffff), nightNeedles=new T.Color(0x28364d);
  function updateSky(now=new Date(),lampNight=0){
    const sky=skyState(now);
    const skyNight=Math.max(sky.darkness,lampNight);
    uniforms.windowSky.value.set(skyNight,sky.twilight,sky.morning,sky.sunHeight);
    const sunVis=smoothstep(-.04,.08,sky.sunHeight)*(1-lampNight);
    const sunWarmth=smoothstep(.55,0,sky.sunHeight);
    uniforms.windowSun.value.set(sky.sunPos[0],sky.sunPos[1],sunVis,sunWarmth);

    const useLampMoon=lampNight>.001 && sky.darkness<.5 && sky.moonHeight<.04;
    const [moonU,moonV]=useLampMoon?sky.nightMoonPos:sky.moonPos;
    const activeMoonHeight=useLampMoon?sky.nightMoonHeight:sky.moonHeight;
    const aboveRidge=smoothstep(-.08,.02,activeMoonHeight);
    const dayMoon=.18*sky.moon.illumination*smoothstep(.22,.55,sky.moon.illumination);
    const moonVis=aboveRidge*(useLampMoon?lampNight:Math.max(smoothstep(.05,.45,skyNight),dayMoon));
    uniforms.windowMoonPos.value.set(moonU,moonV);
    const sx=Math.sin(sky.moon.angle), sy=-.18*Math.abs(sx), sz=-Math.cos(sky.moon.angle);
    uniforms.windowMoonSun.value.set(sx,sy,sz).normalize();
    uniforms.windowMoonOpt.value.set(moonVis,sky.moon.illumination,skyNight);

    const pattern=CONSTELLATIONS[sky.season];
    let cx=.57-.06*Math.sin(sky.hour*Math.PI/12), cy=.94;
    if(moonVis>.2 && Math.hypot((moonU-cx)*1.86,moonV-cy)<.16)cx=.33;
    const stars=uniforms.windowStars.value;
    for(let i=0;i<7;i++)stars[i].set(cx+pattern[i][0]*.088,cy+pattern[i][1]*.162,pattern[i][2]);

    // When the room stays in daylight lighting at night, dim only the outdoor trees to match the sky.
    conifers.material.color.copy(dayNeedles).lerp(nightNeedles,sky.darkness*(1-lampNight));
    return sky;
  }
  updateSky(new Date(),night.value||0);
  return {updateSky};
}
