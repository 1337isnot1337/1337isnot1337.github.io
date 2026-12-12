// Every lit surface in the room compiles into one of a few shader programs. This module owns
// what decides which: the room lighting written into each program, the neutral texels that let
// different finishes share one, and the list of programs the opening view needs.
import * as T from './vendor/three/three.module.min.js';
import { windowSurface } from './room-window-view.js?v=11';
import { prepareDeskLighting } from './desk-lighting.js?v=2';

// The desk keeps its own units inside the room. These constants are compiled into its shaders.
export const deskScale=.70;
export const deskOrigin=new T.Vector3(0,-3.07*(1-deskScale),-1.02);
export const deskWidth=narrow=>narrow?5.6:9.6;

// A white texel and a white vertex tint are neutral. Use them to share programs
// without adding texture branches to the lighting calculations for each pixel.
let neutralTexel=null;
export function neutral(){
  if(!neutralTexel){
    neutralTexel=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);
    neutralTexel.needsUpdate=true;
  }
  return neutralTexel;
}
// Daylight through the window, the shelf recesses and the four ceiling coves fall across every
// surface in world space. The desktop and blotter also carry their baked contact shadows. They
// have relief, so every surface with relief runs that step; all but those two read a white texel.
export function lightRoomSurface(mat,room,worktop=false){
  const relief=Boolean(mat.bumpMap);
  // A program is reused by key alone, so every compiled constant belongs in it.
  const key=relief?'desk-relief/'+room.width:'desk-room';
  mat.customProgramCacheKey=()=>key;
  mat.onBeforeCompile=shader=>{
    prepareDeskLighting(shader,room.shadowDepth);
    if(relief){shader.uniforms.deskContact={value:worktop?room.contactMap:neutral()};shader.uniforms.deskTilt=room.deskTilt;}
    shader.uniforms.deskDaylight=room.daylight;
    shader.uniforms.deskNight=room.night;
    shader.uniforms.deskCoveLevel=room.coveLevel;
    shader.uniforms.deskCoveMode=room.coveMode;
    shader.vertexShader='varying vec3 vFurniturePosition;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n vFurniturePosition=(modelMatrix*vec4(transformed,1.0)).xyz;');
    shader.fragmentShader=(relief?'uniform sampler2D deskContact;\nuniform vec2 deskTilt;\n':'')+'uniform float deskDaylight, deskNight, deskCoveLevel, deskCoveMode;\nvarying vec3 vFurniturePosition;\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        vec3 onDesk=(vFurniturePosition-vec3(0.0,${deskOrigin.y.toFixed(3)},${deskOrigin.z.toFixed(3)}))/${deskScale.toFixed(2)};
        float u=dot(onDesk,vec3(.92,-.32,.40))-deskDaylight;
        float v=dot(onDesk,vec3(-.21,.61,1.0))-.37*deskDaylight;
        float glazing=(1.0-smoothstep(2.4,2.7,abs(u+1.46)))*(1.0-smoothstep(1.92,2.2,abs(v-.47)));
        float panes=smoothstep(.036,.12,abs(u+.91))*smoothstep(.035,.13,abs(v-.27));
        float daylight=mix(.31+.69*glazing*panes,1.0,deskNight);
        reflectedLight.directDiffuse*=daylight;
        reflectedLight.directSpecular*=daylight;
        // The rear of each shelf receives less skylight than its open lip.
        float recess=(1.0-smoothstep(-2.16,-1.15,onDesk.z));
        float rim=min(abs(onDesk.y-1.51),abs(onDesk.y-.06));
        float bounce=1.0-.27*recess-.15*recess*exp(-rim*3.0);
        reflectedLight.indirectDiffuse*=bounce;
        // A line source falls off across its wall and down into the room.
        float drop=6.51-vFurniturePosition.y;
        float roomHeight=1.0+.41*drop*drop;
        vec4 across=vec4(vFurniturePosition.x+9.38,9.38-vFurniturePosition.x,
          vFurniturePosition.z+2.51,10.48-vFurniturePosition.z);
        vec4 coveWash=1.0/(roomHeight+.65*across*across);
        vec3 baseCove=coveWash.x*vec3(1.0,.45,.23)+coveWash.y*vec3(.65,.48,1.0)
          +coveWash.z*vec3(1.0,.67,.40)+coveWash.w*vec3(.47,.45,1.0);
        vec3 elementCove=coveWash.x*vec3(.28,.82,.42)+coveWash.y*vec3(1.0,.30,.14)
          +coveWash.z*vec3(1.0,.86,.52)+coveWash.w*vec3(.24,.76,.98);
        vec3 cove=mix(baseCove,elementCove,deskCoveMode);
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*cove*mix(.13+.20*deskCoveMode,1.28,deskNight)*deskCoveLevel*bounce;
        ${relief?`float deskX=onDesk.x+3.07*deskTilt.x;
        float deskY=onDesk.y-(deskX-deskTilt.y)*deskTilt.x;
        if(deskY>-.02 && deskY<.046){
          vec2 deskUV=vec2(deskX/${room.width.toFixed(1)}+.5,onDesk.z/4.55+.5);
          float contact=texture2D(deskContact,deskUV).r;
          reflectedLight.indirectDiffuse*=contact;reflectedLight.directDiffuse*=mix(.48,1.,contact);
        }`:''}`);
  };
}

const colorVertex=T.ShaderChunk.color_vertex.replace('vColor *= color;', 'if(deskVertexColors)vColor *= color;');
// Blended fragments below this opacity change no 8-bit pixel, so discarding them is the same picture.
const unseen=1e-6;
// Merged parts that share a draw carry their finish beside their vertex color (userData.deskFinish),
// so paint and brass differ in data and not in program.
function shareDeskSurface(mat){
  // Opaque cutouts such as the chewed leaf already match the wall prints.
  if(mat.alphaTest && !mat.transparent)return;
  const colors=mat.vertexColors,finished=Boolean(mat.userData.deskFinish);
  mat.map??=neutral();mat.vertexColors=true;
  // Cloth and plaster have relief without a roughness scan. A white one leaves their
  // roughness as it is and puts them in the program the wood trim already uses.
  if(mat.bumpMap)mat.roughnessMap??=neutral();
  if(mat.transparent){
    // Labels, glass and the oscilloscope trace differ only in maps that multiply by one.
    mat.emissiveMap??=neutral();
    if(!mat.alphaTest && !mat.depthWrite && mat.blending===T.NormalBlending)mat.alphaTest=unseen;
  }
  // The reading lamp glows through the same weave that colors its shade.
  // Reuse that sample so turning toward it needs no separate program.
  const twoSided=mat.side===T.DoubleSide && !mat.bumpMap && !mat.transparent;
  const woven=twoSided && mat.emissiveMap===mat.map;
  if(woven)mat.emissiveMap=null;
  const original=mat.onBeforeCompile;
  const key=mat.customProgramCacheKey()+'/desk-surface';
  mat.customProgramCacheKey=()=>key;
  // Only the standard material uses a packed roughness and metalness finish.
  const plain=mat.isMeshStandardMaterial && !mat.bumpMap;
  mat.onBeforeCompile=function(shader,renderer){
    original.call(this,shader,renderer);
    shader.uniforms.deskVertexColors={value:colors};
    shader.vertexShader='uniform bool deskVertexColors;\n'+shader.vertexShader.replace('#include <color_vertex>',colorVertex);
    if(twoSided && !mat.emissiveMap){
      shader.uniforms.deskEmissiveWeave={value:woven};
      shader.fragmentShader='uniform bool deskEmissiveWeave;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',
        'if(deskEmissiveWeave)totalEmissiveRadiance*=sampledDiffuseColor.rgb;');
    }
    if(!plain)return;
    shader.uniforms.deskFinished={value:finished};
    shader.vertexShader='attribute vec2 deskFinish;\nvarying vec2 vDeskFinish;\n'+shader.vertexShader
      .replace(colorVertex,colorVertex+'\n vDeskFinish=deskFinish;');
    shader.fragmentShader='uniform bool deskFinished;\nvarying vec2 vDeskFinish;\n'+shader.fragmentShader
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n if(deskFinished){roughnessFactor=vDeskFinish.x; metalnessFactor=vDeskFinish.y;}');
  };
}

// The software renderer shades most pieces with Lambert materials. Use the same neutral
// texels and tints as the full desk, except on posters whose faces are copied for inspection.
const softwareLights=shader=>prepareDeskLighting(shader,null);
export function shadeLambert(mat,poster=false){
  mat.onBeforeCompile=softwareLights;
  if(!poster)shareDeskSurface(mat);
  return mat;
}
export function shareDeskSurfacePrograms(room,posters){
  // A wall print keeps its own material: holding one up copies it for the sharper picture,
  // and a copy would keep the vertex tint set here without the program that knows to skip it.
  const seen=new Set();
  for(const {root} of posters.values())if(root.userData.roomPoster)
    for(const face of root.children)seen.add(face.material);
  function share(mesh){
    const mat=mesh.material;
    if(!mat?.isMeshStandardMaterial || mat.isMeshPhysicalMaterial || seen.has(mat))return;
    seen.add(mat);
    shareDeskSurface(mat);
    // An early pickup may already have rendered this material before the last wall was built.
    mat.needsUpdate=true;
  }
  room.traverse(share);
  return share;
}

// The opening view needs these programs whatever it shows first. Listing them lets the driver
// compile while the furniture is still being built; a surface missing from the list still
// compiles when the room first draws it. Keep one entry for each kind of surface in that view.
// The wall prints are not in it, so they compile with the rest of the room once the desk rests.
const opening=[
  ['lit',{}],
  ['lit',{side:T.DoubleSide}],
  ['lit',{relief:true}],
  ['lit',{relief:true,side:T.DoubleSide,morph:true}],
  ['lit',{transparent:true,alphaTest:.12}],
  // The cove lenses and the shadows under the shelf props glow unlit.
  ['glow',{toneMapped:false}],
  ['glow',{inked:true,transparent:true,toneMapped:false}],
];
// The cup and the flexible sheet keep their original finishes on software renderers.
const softwareOpening=[
  ['lambert',{}],
  ['lambert',{side:T.DoubleSide}],
  ['lambert',{transparent:true,alphaTest:.12}],
  ['lit',{vertexColors:true,inked:true}],
  ['lit',{vertexColors:true}],
  ['lit',{transparent:true,alphaTest:.12,inked:true}],
  ['lit',{relief:true,inked:true,side:T.DoubleSide,morph:true}],
  ['glow',{toneMapped:false}],
];
function sample(morph){
  const geometry=new T.BufferGeometry();
  const corner=()=>new T.Float32BufferAttribute(9,3);
  geometry.setAttribute('position',corner());
  geometry.setAttribute('normal',corner());
  geometry.setAttribute('uv',new T.Float32BufferAttribute(6,2));
  if(morph){geometry.morphAttributes.position=[corner()];geometry.morphAttributes.normal=[corner()];}
  return geometry;
}
// Build one unseen surface of each kind with the room's own finishing steps and hand them to
// the renderer. Returns a function that lets them go once real furniture uses their programs.
export function warmDeskSurfaces(engine,scene,camera,{shadowDepth,narrow,software,skyVisible}){
  const room={shadowDepth,daylight:{value:0},night:{value:0},coveLevel:{value:1},coveMode:{value:0},deskTilt:{value:new T.Vector2()},contactMap:null,width:deskWidth(narrow)};
  const texel=neutral(),plain=sample(false),morphing=sample(true),samples=new T.Group();
  for(const [kind,{relief,morph,inked,...look}] of software?softwareOpening:opening){
    const mat=kind==='lit'?new T.MeshStandardMaterial(look):
      kind==='lambert'?shadeLambert(new T.MeshLambertMaterial(look)):new T.MeshBasicMaterial(look);
    if(inked)mat.map=texel;
    if(relief)mat.bumpMap=texel;
    if(kind==='lit'){
      lightRoomSurface(mat,room);
      if(!software)shareDeskSurface(mat);
    }
    samples.add(new T.Mesh(morph?morphing:plain,mat));
  }
  if(skyVisible)samples.add(new T.Mesh(plain,windowSurface(room.night,texel).landscape));
  engine.compile(samples,camera,scene);
  return ()=>{
    for(const {material} of samples.children)material.dispose();
    plain.dispose();morphing.dispose();
  };
}
