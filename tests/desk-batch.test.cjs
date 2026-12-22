const test = require('node:test');
const assert = require('node:assert/strict');

test('rigid bounds and moving pick groups match the renderer through rotations and reflections', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { boundRigid, includeBounds } = await import('../site/desk-bounds.js');
  const actual = new T.Box3(), expected = new T.Box3();
  for (const g of [new T.ConeGeometry(.22,1,7),new T.TorusGeometry(.8,.18),new T.PlaneGeometry(1,2)]) {
    g.translate(.12,.3,-.26);
    const reference = g.clone();
    reference.computeBoundingBox();
    reference.computeBoundingSphere();
    boundRigid(g);
    assert.ok(g.boundingBox.equals(reference.boundingBox));
    assert.ok(g.boundingSphere.equals(reference.boundingSphere));
    for (const sign of [-1,1]) {
      const matrix = new T.Matrix4().makeRotationFromEuler(new T.Euler(.35,-1.46,sign*.85));
      matrix.scale(new T.Vector3(.87,1.7*sign,.24)).setPosition(-.13,sign,.74);
      includeBounds(actual,g.boundingBox,matrix);
      expected.union(reference.boundingBox.clone().applyMatrix4(matrix));
      assert.ok(actual.equals(expected));
    }
  }
});

test('only the part itself stands in front of a click, however it is turned', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { blocks, occluder } = await import('../site/desk-bounds.js');
  const rail = new T.BoxGeometry(2,.1,.05);
  rail.computeBoundingBox();
  const place = (angle, scale = 1) => new T.Matrix4().makeRotationY(angle).scale(new T.Vector3(scale,scale,scale)).setPosition(4,1,-2);
  // Looking along -z, level with the rail, from four units in front of its middle.
  const from = x => new T.Ray(new T.Vector3(4+x,1,2), new T.Vector3(0,0,-1));

  assert.equal(occluder(rail.boundingBox, place(Math.PI/2)).turned, undefined, 'a quarter turn needs no second box');
  const turned = occluder(rail.boundingBox, place(.6)), roomBox = new T.Box3().copy(turned), meeting = new T.Vector3();
  const near = from(.6), real = new T.Mesh(rail);
  real.matrixWorld.copy(place(.6));
  const [{ distance }] = new T.Raycaster(near.origin, near.direction).intersectObject(real);
  assert.ok(near.origin.distanceTo(near.intersectBox(roomBox, meeting)) < distance - .8, 'the rail is well behind the front of its room box');
  assert.equal(blocks(turned, near, distance - .01), false, 'something between the front of that box and the rail can be clicked');
  assert.equal(blocks(turned, near, distance + .01), true, 'something behind the rail cannot');
  assert.equal(blocks(turned, from(1.5), Infinity), false);
  assert.equal(blocks(occluder(rail.boundingBox, place(.6,.5)), from(0), 3.99), true, 'a smaller part keeps room distances');
  assert.equal(blocks(occluder(rail.boundingBox, place(.6,.5)), from(0), 3.97), false);
});

test('wide wall batches leave the view without losing shadows or changing picking', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { roomVisibility } = await import('../site/desk-bounds.js');
  const wall = new T.Group(), joint = new T.Group();
  const { boundBatch, renderVisible } = roomVisibility(new Set([wall]));
  const camera = new T.OrthographicCamera(-1,1,1,-1,.1,10);
  const view = new T.Frustum().setFromProjectionMatrix(camera.projectionMatrix);
  function panel(parent,x,material=new T.MeshStandardMaterial()) {
    const mesh = new T.Mesh(new T.BoxGeometry(.1,8,.1),material);
    mesh.position.set(x,0,-1);
    parent.add(mesh);
    parent.updateMatrixWorld();
    boundBatch(mesh);
    return mesh;
  }
  const shelf = panel(wall,3), hidden = panel(wall,3);
  const picture = panel(wall,0,new T.MeshStandardMaterial({transparent:true}));
  const handle = panel(joint,3);
  const book = new T.Group();
  book.userData.book = {};
  assert.equal(panel(book,0).renderOrder,shelf.renderOrder, 'books keep their order at the edge of a shelf');
  assert.ok(shelf.renderOrder>handle.renderOrder, 'the foreground can block expensive wall fragments');
  assert.equal(picture.renderOrder,0, 'the renderer still sorts translucent surfaces by depth');
  assert.equal(panel(wall,0,new T.MeshLambertMaterial()).renderOrder,0, 'keep the software depth order');
  hidden.visible = false;
  shelf.castShadow = true;
  assert.ok(view.intersectsObject(shelf), 'the broad sphere still touches the camera');
  const shadowMap = {enabled:true,needsUpdate:false};
  renderVisible(view,shadowMap,() => {
    assert.equal(shelf.visible,false);
    assert.ok(picture.visible && handle.visible);
  });
  assert.ok(shelf.visible && !hidden.visible);
  shadowMap.needsUpdate = true;
  renderVisible(view,shadowMap,() => assert.ok(shelf.visible));
  shadowMap.enabled = false;
  assert.throws(() => renderVisible(view,shadowMap,() => {
    assert.equal(shelf.visible,false);
    throw new Error('draw failed');
  }),/draw failed/);
  assert.ok(shelf.visible && !hidden.visible);
  wall.position.x = -3;
  wall.updateMatrixWorld();
  renderVisible(view,shadowMap,() => assert.ok(shelf.visible && !picture.visible && !hidden.visible));
});

test('rigid batches preserve indexed and unindexed triangle corners, normals, UVs and surface finishes', async () => {
  const T = await import('../site/vendor/three/three.module.min.js');
  const { batchDeskMeshes } = await import('../site/desk-batch.js');
  const parent = new T.Group(), joint = new T.Group();
  parent.position.set(1,2,-4);
  parent.rotation.x=.28;
  joint.scale.set(.7,2,1.3);
  joint.rotation.z=.6;
  parent.add(joint);
  const paint = new T.MeshStandardMaterial({color:0x61303f,roughness:.8});
  const brass = new T.MeshStandardMaterial({color:0xc09050,roughness:.3,metalness:.7});
  const base = new T.BoxGeometry(1,.2,.8);
  const knob = new T.Mesh(base,brass), face = new T.Mesh(base.toNonIndexed(),paint);
  knob.position.set(.4,.7,0);
  joint.add(knob);
  parent.add(face);
  parent.updateMatrixWorld(true);
  const shared = new T.MeshStandardMaterial({vertexColors:true});
  shared.userData.deskFinish=true;
  const merged = batchDeskMeshes([knob,face],parent,shared).toNonIndexed();
  let corner=0;
  for(const mesh of [knob,face]){
    const ref=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
    ref.applyMatrix4(parent.matrixWorld.clone().invert().multiply(mesh.matrixWorld));
    for(let i=0;i<ref.attributes.position.count;i++,corner++){
      for(const name of ['position','normal','uv']){
        const a=merged.attributes[name],b=ref.attributes[name];
        for(let j=0;j<b.itemSize;j++)
          assert.ok(Math.abs(a.getComponent(corner,j)-b.getComponent(i,j))<1e-5,name);
      }
      const {color,roughness,metalness}=mesh.material;
      assert.ok(Math.abs(merged.attributes.color.getX(corner)-color.r)<1e-6);
      assert.ok(Math.abs(merged.attributes.deskFinish.getX(corner)-roughness)<=1/255);
      assert.ok(Math.abs(merged.attributes.deskFinish.getY(corner)-metalness)<=1/255);
    }
  }
  assert.equal(corner,merged.attributes.position.count);
  assert.equal(base.getAttribute('color'),undefined);
});

test('wall sheets keep both print sets and release individual quads for inspection and hover', async () => {
  const T=await import('../site/vendor/three/three.module.min.js');
  const {batchWallPosters,posterPickLayer}=await import('../site/desk-poster-batch.js');
  const wall=new T.Group(),material=new T.MeshStandardMaterial(),targets=new Map();
  const paper=new T.MeshStandardMaterial({side:T.BackSide});
  for(const [index,id] of ['first','second','alternate'].entries()){
    const root=new T.Group(),face=new T.Mesh(new T.PlaneGeometry(2,1),material);
    root.position.x=index*3;root.userData.roomPoster=true;root.visible=id!=='alternate';
    root.add(face,new T.Mesh(face.geometry,paper));wall.add(root);targets.set(id,{root});
  }
  wall.updateMatrixWorld(true);
  const {sync,cull}=batchWallPosters(targets),sheet=wall.children.find(node=>node.isMesh);
  assert.equal(wall.children.filter(node=>node.isMesh).length,1,'only the fronts need a wall sheet');
  const back=targets.get('first').root.children[1];
  assert.equal(back.layers.isEnabled(0),false);
  assert.ok(back.layers.isEnabled(posterPickLayer));
  const copy=back.parent.clone(true);
  copy.traverse(node=>node.layers.enable(0));
  assert.ok(copy.children[1].layers.isEnabled(0));
  assert.equal(copy.children[1].material.side,T.BackSide);
  const indices=sheet.geometry.index.array;
  const painted=i=>new Set(indices.slice(i*6,i*6+6)).size>1;
  const face=targets.get('first').root.children[0];
  assert.deepEqual([0,1,2].map(painted),[true,true,false]);
  assert.equal(face.layers.isEnabled(0),false);
  assert.equal(face.layers.isEnabled(posterPickLayer),true);
  face.parent.userData.liftedPoster=true;sync(face.parent);
  assert.equal(painted(0),false);
  assert.equal(face.layers.isEnabled(0),true);
  face.parent.userData.liftedPoster=false;sync(face.parent);
  assert.equal(painted(0),true);
  for(const [id,{root}] of targets)root.visible=id==='alternate';
  sync();
  assert.deepEqual([0,1,2].map(painted),[false,false,true]);
  const last=targets.get('alternate').root;
  last.visible=false;sync(last);assert.equal(sheet.visible,false);
  last.visible=true;sync(last);assert.equal(sheet.visible,true);
  assert.deepEqual([0,1,2].map(painted),[false,false,true]);
  // A sheet is drawn only while one of the prints showing on it is in view.
  const camera=new T.PerspectiveCamera(30,1,.1,50),frustum=new T.Frustum();
  const look=x=>{
    camera.position.set(x,0,5);camera.lookAt(x,0,0);camera.updateMatrixWorld();
    cull(frustum.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)));
  };
  look(0);assert.equal(sheet.visible,false,'only prints that are put away are in view');
  look(6);assert.equal(sheet.visible,true);
  last.visible=false;sync(last);assert.equal(sheet.visible,false);
  targets.get('first').root.visible=true;sync();look(6);assert.equal(sheet.visible,false,'the print now showing is out of view');
  look(0);assert.equal(sheet.visible,true);
});
