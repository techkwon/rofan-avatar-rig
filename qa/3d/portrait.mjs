// node qa/3d/portrait.mjs — actual portrait meshes and bones, no rasterizer.
import assert from 'node:assert/strict';
import {Atelier,stride,fabrics} from '../../public/royal/atelier.js';
import {sculpt,lipLine,lipForm} from '../../public/royal/sculpt.js';
import {expression} from '../../public/royal/expression.js';
import {earring,pin,hinge,dropCenter} from '../../public/royal/earring.js';
import {perform} from '../../public/royal/engine.js';
import {stageCamera} from '../../public/royal/camera.js';
import {clamp,cross,dot,lerp,smooth,sub,transform} from '../../public/royal/math.js';
import {expressions,sample} from '../../public/choreography.js';

globalThis.document={querySelectorAll:()=>[]};
const {groups}=await import('../../public/controls.js');
const rest={time:0,motion:-1,motionTime:0};
for(const [,,rows] of groups)for(const [k,,,,value=0] of rows)rest[k]=value;
const distance=(a,b)=>Math.hypot(...sub(a,b));
const area=([a,b,c])=>cross(sub(b,a),sub(c,a));
const limits=[0,1].flatMap(mouth=>[-1,1].map(smile=>({mouth,smile})));

// Match waves 6–8 in materials.js before the two-bone skin transform.
function morph(v,p,round=false,duke=false){
  const left=v[16]<0;
  let dy=0;
  if(v[15]===6){
    const open=left?p.eyeL:p.eyeR,lift=smooth(.56,.94,p.smile);
    const t=(Math.abs(v[0])-(duke?3.06:3.11))/(duke?1.689:1.735);
    const spread=v[17]-.41*Math.max(0,1-t*t)*lift;
    const depth=v[18]+(v[19]-v[18])*lift;
    const dz=(1-open)*depth+Math.max(0,open-1)*spread*spread;
    const q=[v[0],v[1]+(open-1)*spread,v[2]+dz];
    return round?q.map(Math.fround):q;
  }
  if(v[15]===7)dy=clamp(-.29*(left?p.browL:p.browR)+p.browAngle*v[17]*.32,-.47,.51);
  if(v[15]===8)dy=v[17]*p.mouth+v[18]*p.smile;
  const dz=v[15]===8?v[19]*p.mouth+.15*v[18]*p.smile:dy*v[19];
  const q=[v[0],v[1]+dy,v[2]+dz];
  if(v[15]===8&&p.form){
    const [x,z]=lipForm(v[0],v[1]);
    q[0]+=x*p.form;q[2]+=z*p.form;
  }
  return round?q.map(Math.fround):q;
}

// Smile vectors are parallel, so signed area is affine in smile. On each
// smile boundary it is a quadratic in opening and lip form. Test all four
// corners, minima inside each edge, and the stationary point of a bowl.
// The frontal projection is bilinear: only its corners need checking.
const forms=[-.55,1];
const extremes=limits.flatMap(p=>forms.map(form=>({...p,form})));
function criticalPoses(tri,n){
  function edges(displace){
    const [a,b,c]=tri.map(v=>v[15]===8?displace(v):[0,0,0]);
    return [sub(b,a),sub(c,a)];
  }
  const [u,v]=edges(p=>[0,p[17],p[19]]);
  const [w,z]=edges(p=>{const [x,d]=lipForm(p[0],p[1]);return [x,0,d]});
  const signed=(x,y)=>dot(n,cross(x,y));
  const A=signed(u,v),B=signed(w,z),C=signed(u,z)+signed(w,v);
  if(A<=0&&B<=0)return extremes;
  const poses=extremes.slice(),det=4*A*B-C*C;
  for(const smile of [-1,1]){
    const [p,q,r]=tri.map(t=>morph(t,{mouth:0,smile}));
    const a=sub(q,p),b=sub(r,p),D=signed(u,b)+signed(a,v),E=signed(w,b)+signed(a,z);
    const add=(mouth,form)=>{
      if(mouth>=0&&mouth<=1&&form>=forms[0]&&form<=forms[1])poses.push({mouth,form,smile});
    };
    if(A>0)for(const f of forms)add(-(D+C*f)/(2*A),f);
    if(B>0)for(const m of [0,1])add(m,-(E+C*m)/(2*B));
    if(det>0&&A>0)add((C*E-2*B*D)/det,(C*D-2*A*E)/det);
  }
  return poses;
}

// Both ends are safe. At half opening the signed area falls to -1/32.
{
  const point=(y,z,dy,dz)=>Object.assign([0,y,z],{15:8,17:dy,18:0,19:dz});
  const tri=[point(0,0,0,0),point(-.5,.125,1,0),point(.25,-.5,0,1)];
  const signed=p=>area(tri.map(v=>morph(v,p)))[0];
  assert(limits.every(p=>signed(p)>0));
  assert.equal(Math.min(...criticalPoses(tri,area(tri)).map(signed)),-1/32);
}
function poses(character){
  const out=expressions.map((_,emotion)=>{
    const p={...rest};
    for(const [k,delta] of Object.entries(sample({character,emotion,time:.5}).pose))p[k]+=delta;
    return p;
  });
  const values=[-1,0,1];
  for(const yaw of values)for(const pitch of values)for(const roll of values)
    for(const {mouth,smile} of limits)out.push({...rest,yaw,pitch,roll,mouth,smile,
      eyeL:mouth*1.35,eyeR:smile<0?0:1.35,browL:smile,browR:-smile,browAngle:2*mouth-1,
      earring:smile,jewel:2*mouth-1});
  return out;
}

for(const duke of [false,true]){
  const character=duke?'duke':'prince',mesh=new Atelier();
  mesh.texture('portrait',duke?{width:1896,height:830}:{width:1881,height:836});
  sculpt(mesh,duke);expression(mesh,duke);earring(mesh,duke);
  const {vertices,indices,batches,joints}=mesh.finish();
  assert(vertices.every(Number.isFinite));
  const points=Array.from({length:vertices.length/stride},(_,i)=>vertices.subarray(i*stride,(i+1)*stride));
  const kind=v=>fabrics[v[11]],joint=v=>joints[v[12]];
  function panel(part){
    const {start,count}=batches.find(b=>b.part===part&&!b.map);
    return Array.from(new Set(indices.subarray(start,start+count)),i=>points[i]);
  }
  const neck=panel('neck').filter(v=>v[7]===1);
  const base=batches.find(b=>b.part==='head'&&b.map==='portrait').start;
  const seam=neck.map((v,i)=>[v,points[indices[base]+i]]);
  assert.equal(seam.length,257);
  for(const [a,b] of seam){
    assert.equal(kind(b),'face');
    for(const k of [0,1,2,3,4,5,8,9,10,12,13,14,15])assert.equal(a[k],b[k],character+' seam channel '+k);
    assert.equal(joint(a),'neck');
    assert.equal(joints[a[13]],'head');assert(a[14]>0&&a[14]<1);
    assert(Math.abs(Math.hypot(a[3],a[4],a[5])-1)<1e-6);
  }
  const ears=panel('head');
  assert(ears.some(v=>v[0]>0)&&ears.some(v=>v[0]<0));
  for(const v of ears){
    assert.equal(joint(v),'head');assert.equal(v[15],0);assert.equal(v[12],v[13]);
    for(const p of limits)assert.equal(distance(v,morph(v,p)),0);
  }

  let moving=0,oral=0,poles=0,critical=0,minArea=Infinity;
  for(let i=0;i<indices.length;i+=3){
    const tri=[points[indices[i]],points[indices[i+1]],points[indices[i+2]]];
    if(!tri.some(v=>v[15]===8))continue;
    const normal=area(tri),size=dot(normal,normal),where=character+' triangle '+i/3;
    assert(tri.every(v=>v[15]===0||(v[15]===8&&Number.isFinite(v[19]))),where+' invalid lip driver');
    const nearMouth=tri.every(v=>{
      const lip=lipLine(v[0],duke);
      return v[2]>6&&lip.r<1.55&&Math.abs(v[1]-lip.y)<1.3;
    });
    if(size===0){
      // Two vertices intentionally meet at each tapered end of the aperture.
      const ends=tri.filter(v=>Math.abs(v[6])===1);
      assert(tri.every(v=>kind(v)==='mouth')&&ends.length===2,where);
      for(const k of [0,1,2,15,17,18,19])assert(ends[0][k]===ends[1][k],where+' pole channel '+k);
      poles++;
    }else{moving++;if(nearMouth)oral++}
    const poses=criticalPoses(tri,normal);
    critical+=poses.length-extremes.length;
    for(const p of poses)for(const round of [false,true]){
      const shifted=area(tri.map(v=>morph(v,p,round)));
      if(!size){assert.equal(dot(shifted,shifted),0,where);continue}
      const ratio=dot(normal,shifted)/size;
      if(!(ratio>0)||nearMouth&&!(normal[2]>0&&shifted[2]>0)){
        const vertices=tri.map(v=>({rest:[...v.slice(0,3)],wave:v[15],driver:[...v.slice(17,20)],at:morph(v,p,round)}));
        assert.fail(where+(ratio>0?' frontal fold ':' reversed ')+JSON.stringify({p,round,ratio,normal,shifted,vertices}));
      }
      minArea=Math.min(minArea,ratio);
    }
  }
  assert.equal(poles,32);assert(moving>oral&&oral>0);

  const features=points.filter(v=>['eye','eyelid','brow','mouth'].includes(kind(v)));
  for(const k of ['eye','eyelid','brow','mouth'])assert(features.some(v=>kind(v)===k));
  for(const v of features)assert(joint(v)==='head'&&v[12]===v[13]);
  const mount=panel('earring'),drop=panel('drop');
  assert.deepEqual(new Set(mount.map(joint)),new Set(['head','ear']));
  assert.deepEqual(new Set(drop.map(joint)),new Set(['drop']));
  for(const v of [...mount,...drop])assert(v[12]===v[13]&&v[15]===0);
  const skull=points.filter(v=>kind(v)==='face');
  // Check the width of both exposed eye surfaces independent of hair and
  // stage lights. These limits guard the temporal return of the eye socket.
  for(const side of [-1,1]){
    const lid=features.filter(v=>kind(v)==='eye'&&Math.sign(v[0])===side);
    const projected=angle=>{
      const x=lid.map(v=>v[0]*Math.cos(angle)-v[2]*Math.sin(angle));
      return Math.max(...x)-Math.min(...x);
    };
    assert(projected(0)>3.3&&projected(0)<3.6,character+' frontal eye');
    assert(projected(-side*Math.PI/4)>1.18,character+' far eye at 45°');
    assert(projected(Math.PI/2)>1.45,character+' eye in profile');
  }
  for(const axis of [0,1,2])for(const sign of [-1,1])
    features.push(skull.reduce((a,c)=>sign*a[axis]>sign*c[axis]?a:c));
  features.push(...ears,...mount,...drop);
  const frames=poses(character),center=dropCenter(duke);
  let maxPivot=0,firstSwing=0,secondSwing=0,maxPixel=0;
  for(const p of frames){
    const b=perform(p,duke);
    assert.deepEqual(b.head,perform({...p,mouth:0,smile:0},duke).head);
    const skin=(v,normal)=>{
      const a=normal?v.subarray(3,6):morph(v,p,false,duke),w=normal?0:1;
      return lerp(transform(b[joint(v)],a,w),transform(b[joints[v[13]]],a,w),v[14]);
    };
    for(const [a,c] of seam)for(const normal of [false,true])
      assert.equal(distance(skin(a,normal),skin(c,normal)),0,character+' seam at '+a[6]);
    const stud=transform(b.head,pin),link=transform(b.ear,hinge),stone=transform(b.drop,center);
    maxPivot=Math.max(maxPivot,distance(stud,transform(b.ear,pin)),distance(link,transform(b.drop,hinge)));
    firstSwing=Math.max(firstSwing,distance(link,transform(b.head,hinge)));
    secondSwing=Math.max(secondSwing,distance(stone,transform(b.ear,center)));
    const w=390,h=447;
    const cameras=[-Math.PI/2,0,Math.PI/2].map(angle=>stageCamera({w,h,angle,zoom:2,shift:{x:0,y:0}},b));
    const world=[stud,link,stone,...features.map(v=>skin(v,false))];
    for(const {project,matrix:m} of cameras)for(const pt of world){
      const q=project(pt),clip=transform(m,pt),d=m[3]*pt[0]+m[7]*pt[1]+m[11]*pt[2]+m[15];
      assert(Number.isFinite(q.depth+q.r+d)&&q.depth>0&&q.r>0&&q.x>0&&q.x<w&&q.y>0&&q.y<h&&Math.abs(clip[2])<d);
      maxPixel=Math.max(maxPixel,Math.abs(q.x-w*.5*(1+clip[0]/d)),Math.abs(q.y-h*.5*(1-clip[1]/d)));
    }
  }
  assert(maxPivot<2**-16,'pivot drift exceeds one float32 step at ear height');
  assert(firstSwing>.01&&secondSwing>.01&&maxPixel<.001);
  console.log({character,frames:frames.length,seam:seam.length,ears:ears.length,moving,oral,poles,critical,minArea,maxPivot,maxPixel});
}
