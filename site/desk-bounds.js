import * as T from './vendor/three/three.module.min.js';

// Rigid parts have tightly packed XYZ positions. The center of Three's culling
// sphere is the center of the same box we already need for picking.
export function boundRigid(geometry){
  const p=geometry.attributes.position.array;
  geometry.boundingBox??=new T.Box3().setFromArray(p);
  if(geometry.boundingSphere)return;
  const sphere=new T.Sphere();
  const {x,y,z}=geometry.boundingBox.getCenter(sphere.center);
  let radiusSq=0;
  for(let i=0;i<p.length;i+=3){
    const dx=p[i]-x,dy=p[i+1]-y,dz=p[i+2]-z;
    radiusSq=Math.max(radiusSq,dx*dx+dy*dy+dz*dz);
  }
  sphere.radius=Math.sqrt(radiusSq);
  geometry.boundingSphere=sphere;
}

// A shelf or wall can be well behind the camera while its sphere still
// fills the view. Test the boxes of large rigid batches before submitting them.
export function roomVisibility(roots){
  const batches=[],hidden=[],box=new T.Box3();
  function boundBatch(mesh){
    boundRigid(mesh.geometry);
    const radius=mesh.geometry.boundingSphere.radius,material=mesh.material;
    const fixed=roots.has(mesh.parent);
    const {book,pick}=mesh.parent.userData;
    // Let foreground objects write depth before shading the broad walls and desktop.
    // Keep books in the same pass as their shelves and table where the edges touch.
    const background=(fixed && radius>=3) || book || pick==='reading-book';
    if(background && material.isMeshStandardMaterial && !material.transparent && material.depthWrite && !mesh.renderOrder)
      mesh.renderOrder=1;
    if(fixed && radius>=.65)batches.push(mesh);
  }
  function renderVisible(view,shadows,draw){
    const shadowPass=shadows.enabled && shadows.needsUpdate;
    try{
      for(const mesh of batches){
        if(!mesh.visible || !mesh.frustumCulled || mesh.children.length || (shadowPass && mesh.castShadow))continue;
        includeBounds(box.makeEmpty(),mesh.geometry.boundingBox,mesh.matrixWorld);
        // Leave a margin for rounding at the edge of the viewport.
        if(view.intersectsBox(box.expandByScalar(.002)))continue;
        mesh.visible=false;hidden.push(mesh);
      }
      draw();
    }finally{
      // Picking, close inspection and other cameras use the complete room.
      for(const mesh of hidden)mesh.visible=true;
      hidden.length=0;
    }
  }
  return {boundBatch,renderVisible};
}

// Object matrices are affine. For each world axis the sign of each coefficient
// selects the extreme corner, so a moving joint needn't transform all eight.
export function includeBounds(box,local,matrix){
  if(local.isEmpty())return;
  const {min,max}=local,e=matrix.elements;
  for(let i=0;i<3;i++){
    const a=e[i],b=e[i+4],c=e[i+8],offset=e[i+12];
    const lo=a*(a<0?max.x:min.x)+b*(b<0?max.y:min.y)+c*(c<0?max.z:min.z)+offset;
    const hi=a*(a<0?min.x:max.x)+b*(b<0?min.y:max.y)+c*(c<0?min.z:max.z)+offset;
    box.min.setComponent(i,Math.min(box.min.getComponent(i),lo));
    box.max.setComponent(i,Math.max(box.max.getComponent(i),hi));
  }
}
