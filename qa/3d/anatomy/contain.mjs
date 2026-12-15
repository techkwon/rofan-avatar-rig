// Orthogonal ray test through each vertex of the registered study mesh.
import assert from 'node:assert/strict';
import {scan,split} from './register.mjs';
const folder=process.argv.includes('--lab')?'../portrait-lab/public/royal/':'../../../public/royal/';
const {sculpt}=await import(folder+'sculpt.js');
const {jawTravel,hinge}=await import(folder+'cranium.js');
const {Atelier,stride}=await import(folder+'atelier.js');
const bone=scan();
assert.deepEqual(bone.hinge,hinge);

function makeSkin(duke){
  const mesh=new Atelier();
  mesh.texture('portrait',{width:1896,height:830});
  sculpt(mesh,duke);
  return mesh.finish();
}
function intersections({vertices:v,indices,batches},open){
  const cell=y=>Math.floor(y*7);
  const table=new Map();
  const pos=i=>{
    const k=i*stride,amount=v[k+15]===8?open:0;
    return [v[k],v[k+1]+amount*v[k+17],v[k+2]+amount*v[k+19]];
  };
  for(const {start,count,part,map} of batches){
    if(part!=='neck'&&map!=='portrait')continue;
    for(let i=start;i<start+count;i+=3){
      const [x,y,z]=pos(indices[i]),a=pos(indices[i+1]),b=pos(indices[i+2]);
      const ax=a[0]-x,ay=a[1]-y,az=a[2]-z,bx=b[0]-x,by=b[1]-y,bz=b[2]-z;
      const denom=ay*bz-az*by;
      if(!denom)continue;
      const tri={x,y,z,ax,ay,az,bx,by,bz,denom};
      const ymax=cell(Math.max(y,a[1],b[1])),zmax=cell(Math.max(z,a[2],b[2]));
      for(let h=cell(Math.min(y,a[1],b[1]));h<=ymax;h++)
        for(let k=cell(Math.min(z,a[2],b[2]));k<=zmax;k++){
          const key=h*256+k;
          if(!table.has(key))table.set(key,[]);
          table.get(key).push(tri);
        }
    }
  }
  return (x,y,z)=>{
    let n=0,bound=-Infinity;
    for(const t of table.get(cell(y)*256+cell(z))||[]){
      const r=y-t.y,d=z-t.z;
      const a=(r*t.bz-d*t.by)/t.denom,b=(d*t.ay-r*t.az)/t.denom;
      if(a<0||b<0||a+b>1)continue;
      const at=t.x+t.ax*a+t.bx*b;
      if(at>x)n++;
      bound=Math.max(bound,at);
    }
    return n%2?null:bound;
  };
}
function inspect(skin,open){
  const test=intersections(skin,open),out={};
  let count=0;
  const p=bone.points;
  for(let i=0;i<p.length;i+=3){
    let x=p[i],y=p[i+1],z=p[i+2];
    if(i>=split*3){
      const [h,d]=jawTravel(y,z);
      y+=h*open;z+=d*open;
    }
    // Break ties where both triangles contain an exactly shared edge.
    const front=test(x,y+1.71e-8,z-3.13e-8);
    if(front===null)continue;
    if(count<4)console.log('check',x,y,z,front);
    count++;
    const key=Math.floor(y);
    const a=out[key]??={n:0,x:[9,0],z:[18,-18],worst:0};
    a.n++;
    a.x=[Math.min(a.x[0],Math.abs(x)),Math.max(a.x[1],Math.abs(x))];
    a.z=[Math.min(a.z[0],z),Math.max(a.z[1],z)];
    a.worst=Math.max(a.worst,Math.abs(x)-front);
  }
  if(count)console.log(JSON.stringify(out,(_,q)=>typeof q==='number'?+q.toFixed(2):q));
  return {vertices:p.length/3,open,outside:count};
}
let bad=0;
for(const duke of [false,true]){
  const skin=makeSkin(duke);
  for(const open of process.argv.includes('--probe')?[0]:[0,.5,1]){
    const result=inspect(skin,open);
    console.log({duke,...result});bad+=result.outside;
  }
  if(process.argv.includes('--probe'))break;
}
if(!process.argv.includes('--probe'))assert.equal(bad,0,'registered cranium crosses skin');
