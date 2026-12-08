// A second, slightly smaller plum-and-pearl glass marble sharing the drawer corral with
// the teal marble. Lives inside drawerInterior so the opening view pays zero draw calls.
import { batchDeskMeshes } from './desk-batch.js?v=2';
import { MARBLE_FLOOR_Y } from './desk-fidget-physics.js?v=1';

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

export default function drawerMarbles(desk){
  const {T,model}=desk;
  if(!model?.drawerInterior)return;
  const finishMat=findFinishMaterial(T,model.desk);
  if(!finishMat)return;

  const r=.039;
  const scratch=new T.Group(),parts=[],tempGeos=[];
  const add=(geo,color,roughness,metalness,rx=0,ry=0,rz=0)=>{
    tempGeos.push(geo);
    const m=new T.Mesh(geo,{color:new T.Color(color),roughness,metalness});
    m.rotation.set(rx,ry,rz);
    scratch.add(m);parts.push(m);
  };
  add(new T.SphereGeometry(r,16,12),0x8e3d5e,.10,.18);
  // Two tilted glass-ribbon bands hug the surface just proud so quaternion rolling is unmistakable.
  add(new T.TorusGeometry(r*.915,r*.105,6,16),0xf0b29a,.14,.12,.62,.25,.35);
  add(new T.TorusGeometry(r*.925,r*.090,6,16),0xf7e3c6,.12,.10,-1.05,.48,-.42);
  scratch.updateMatrixWorld(true);
  const geometry=batchDeskMeshes(parts,scratch,finishMat);
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  for(const g of tempGeos)g.dispose();

  const root=new T.Group();
  root.userData.detail='marble-b';
  root.position.set(-.89,MARBLE_FLOOR_Y+r,-.76);
  const mesh=new T.Mesh(geometry,finishMat);
  mesh.castShadow=true;mesh.receiveShadow=true;
  root.add(mesh);

  model.drawerInterior.add(root);
  model.details.set('marble-b',root);
  desk.touchable(root);

  return {
    dispose(){
      if(model.details.get('marble-b')===root)model.details.delete('marble-b');
      root.removeFromParent();
      geometry.dispose();
    },
  };
}
