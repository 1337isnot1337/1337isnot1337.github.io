// All desk bevels have one segment. Their normals and corner angles are identical
// at every size, so compute the rounded-box template once.
import * as T from './vendor/three/three.module.min.js';
import { RoundedBoxGeometry } from './vendor/three/RoundedBoxGeometry.js';

// RoundedBoxGeometry expands a box to triangles. Reuse the original face grid
// so adjacent triangles share their positions, normals and UVs.
const rounded=new RoundedBoxGeometry(1,1,1,1,.125);
const template=new T.BoxGeometry(1,1,1,3,3,3);
for(const [name,attribute] of Object.entries(template.attributes)){
  const source=rounded.getAttribute(name);
  for(let i=0;i<template.index.count;i++){
    const vertex=template.index.getX(i);
    for(let axis=0;axis<attribute.itemSize;axis++)
      attribute.setComponent(vertex,axis,source.getComponent(i,axis));
  }
}
const templateArc=arcFraction(1,.125);
function arcFraction(length,radius){
  const arc=Math.PI*radius/4;
  return arc/(2*arc+Math.max(0,length-2*radius));
}
function rescaleUV(uv,arc){
  return uv<.5 ? uv*arc/templateArc : 1-(1-uv)*arc/templateArc;
}

export function deskBox(w,h,d,radius){
  const geometry=new T.BufferGeometry().copy(template);
  const {position,normal,uv}=geometry.attributes;
  const half=[w/2-radius,h/2-radius,d/2-radius];
  const arcs=[arcFraction(w,radius),arcFraction(h,radius),arcFraction(d,radius)];
  const verticesPerFace=position.count/6;
  for(let i=0;i<position.count;i++){
    for(let axis=0;axis<3;axis++){
      const j=i*3+axis;
      position.array[j]=Math.sign(position.array[j])*half[axis]+normal.array[j]*radius;
    }
    // The pairs of faces normal to X, Y and Z use Z/Y, X/Z and X/Y UVs.
    const axis=Math.floor(i/(2*verticesPerFace));
    uv.setXY(i,rescaleUV(uv.getX(i),arcs[axis===0?2:0]),rescaleUV(uv.getY(i),arcs[axis===1?2:1]));
  }
  return geometry;
}

// Cylinders with the same number of sides share the same UVs and triangles.
// Each step along the rim has two wall vertices and two flat cap vertices.
// All triangles on a cap can use a single center.
const cylinders=new Map();
function cylinderPattern(n){
  const ring=[],wall=[],top=[],bottom=[],uv=[];
  const center=4*(n+1);
  for(let i=0;i<=n;i++){
    const u=i/n,angle=u*2*Math.PI,x=Math.sin(angle),z=Math.cos(angle);
    ring.push({x,z});
    uv.push(u,1,u,0,(1+z)/2,(1+x)/2,(1+z)/2,(1-x)/2);
    if(i===n)break;
    const j=4*i,next=j+4;
    wall.push(j,j+1,next,j+1,next+1,next);
    top.push(j+2,next+2,center);
    bottom.push(next+3,j+3,center+1);
  }
  uv.push(.5,.5,.5,.5);
  return {ring,center,index:new T.Uint16BufferAttribute([...wall,...top,...bottom],1),uv:new T.Float32BufferAttribute(uv,2)};
}

export function deskCylinder(top,bottom,h,n){
  // The tips of the pencils are cones, with just one cap.
  if(!top||!bottom)return new T.CylinderGeometry(top,bottom,h,n);
  if(!cylinders.has(n))cylinders.set(n,cylinderPattern(n));
  const {ring,center,index,uv}=cylinders.get(n);
  const geometry=new T.BufferGeometry(),slope=(bottom-top)/h,unit=new T.Vector3();
  const position=new T.BufferAttribute(new Float32Array((center+2)*3),3);
  const normal=new T.BufferAttribute(new Float32Array((center+2)*3),3);
  for(let i=0;i<=n;i++){
    const {x,z}=ring[i],j=i*4;
    position.setXYZ(j,x*top,h/2,z*top);position.setXYZ(j+1,x*bottom,-h/2,z*bottom);
    position.copyAt(j+2,position,j);position.copyAt(j+3,position,j+1);
    unit.set(x,slope,z).normalize();
    normal.setXYZ(j,unit.x,unit.y,unit.z);normal.copyAt(j+1,normal,j);
    normal.setY(j+2,1);normal.setY(j+3,-1);
  }
  position.setY(center,h/2);position.setY(center+1,-h/2);
  normal.setY(center,1);normal.setY(center+1,-1);
  geometry.setIndex(index.clone());
  geometry.setAttribute('position',position);
  geometry.setAttribute('normal',normal);
  geometry.setAttribute('uv',uv.clone());
  geometry.addGroup(0,6*n,0);geometry.addGroup(6*n,3*n,1);geometry.addGroup(9*n,3*n,2);
  return geometry;
}
