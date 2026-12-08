// Bake rigid desk parts into their final buffers without copying a geometry for each mesh.
import * as T from './vendor/three/three.module.min.js';

export function batchDeskMeshes(meshes,parent,material){
  const first=meshes[0], combined=new T.BufferGeometry();
  let vertexCount=0,indexCount=0,indexed=false;
  for(const {geometry} of meshes){
    const count=geometry.attributes.position.count;
    vertexCount+=count;indexCount+=geometry.index?.count??count;
    indexed ||= Boolean(geometry.index);
  }
  const attrs=[];
  for(const [name,attribute] of Object.entries(first.geometry.attributes)){
    const {array,itemSize,normalized}=attribute;
    const out=new array.constructor(vertexCount*itemSize);
    combined.setAttribute(name,new T.BufferAttribute(out,itemSize,normalized));
    attrs.push([name,out,itemSize]);
  }
  let colors=null,finishes=null,indices=null;
  if(material!==first.material){
    colors=new Float32Array(vertexCount*3);
    combined.setAttribute('color',new T.BufferAttribute(colors,3));
  }
  if(material.userData.deskFinish){
    finishes=new Uint8Array(vertexCount*2);
    combined.setAttribute('deskFinish',new T.BufferAttribute(finishes,2,true));
  }
  if(indexed){
    const Index=vertexCount>65535?Uint32Array:Uint16Array;
    indices=new Index(indexCount);
    combined.setIndex(new T.BufferAttribute(indices,1));
  }

  const inverse=parent.matrixWorld.clone().invert(),matrix=new T.Matrix4(),normalMatrix=new T.Matrix3();
  const identity=new T.Matrix4();
  let vertex=0,index=0;
  for(const mesh of meshes){
    const {geometry}=mesh,count=geometry.attributes.position.count;
    if(mesh.parent===parent)matrix.copy(mesh.matrix);
    else matrix.multiplyMatrices(inverse,mesh.matrixWorld);
    const local=matrix.equals(identity),me=matrix.elements;
    let ne;
    if(!local){normalMatrix.getNormalMatrix(matrix);ne=normalMatrix.elements;}
    for(const [name,out,itemSize] of attrs){
      const src=geometry.attributes[name].array,start=vertex*itemSize;
      if(local || (name!=='position' && name!=='normal' && name!=='tangent')){
        out.set(src,start);continue;
      }
      if(name==='position'){
        const m0=me[0],m1=me[1],m2=me[2],m4=me[4],m5=me[5],m6=me[6],m8=me[8],m9=me[9],m10=me[10],m12=me[12],m13=me[13],m14=me[14];
        for(let i=0,d=start;i<src.length;i+=3,d+=3){
          const x=src[i],y=src[i+1],z=src[i+2];
          out[d]=m0*x+m4*y+m8*z+m12;out[d+1]=m1*x+m5*y+m9*z+m13;out[d+2]=m2*x+m6*y+m10*z+m14;
        }
      }else if(name==='normal'){
        const n0=ne[0],n1=ne[1],n2=ne[2],n3=ne[3],n4=ne[4],n5=ne[5],n6=ne[6],n7=ne[7],n8=ne[8];
        for(let i=0,d=start;i<src.length;i+=3,d+=3){
          const x=src[i],y=src[i+1],z=src[i+2];
          const nx=n0*x+n3*y+n6*z,ny=n1*x+n4*y+n7*z,nz=n2*x+n5*y+n8*z,inv=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1);
          out[d]=nx*inv;out[d+1]=ny*inv;out[d+2]=nz*inv;
        }
      }else{
        const m0=me[0],m1=me[1],m2=me[2],m4=me[4],m5=me[5],m6=me[6],m8=me[8],m9=me[9],m10=me[10];
        for(let i=0,d=start;i<src.length;i+=3,d+=3){
          const x=src[i],y=src[i+1],z=src[i+2];
          const tx=m0*x+m4*y+m8*z,ty=m1*x+m5*y+m9*z,tz=m2*x+m6*y+m10*z,inv=1/(Math.sqrt(tx*tx+ty*ty+tz*tz)||1);
          out[d]=tx*inv;out[d+1]=ty*inv;out[d+2]=tz*inv;
        }
      }
    }
    if(material!==mesh.material){
      const {r,g,b}=mesh.material.color;
      for(let n=3*vertex,end=3*(vertex+count);n<end;n+=3){colors[n]=r;colors[n+1]=g;colors[n+2]=b;}
      if(finishes){
        const rough=Math.round(255*mesh.material.roughness),metal=Math.round(255*mesh.material.metalness);
        for(let n=2*vertex,end=2*(vertex+count);n<end;n+=2){finishes[n]=rough;finishes[n+1]=metal;}
      }
    }
    if(indices){
      const original=geometry.index;
      if(original){
        const orig=original.array;
        for(let i=0;i<orig.length;i++)indices[index++]=vertex+orig[i];
      }else{
        for(let i=0;i<count;i++)indices[index++]=vertex+i;
      }
    }
    vertex+=count;
  }
  return combined;
}
