// node qa/3d/features/verify.mjs — geometry in the full comparison tile.
// These are projected mesh extents, before hair occlusion or antialiasing.
import assert from 'node:assert/strict';
import {sample} from '../../../public/choreography.js';

globalThis.document={querySelectorAll:()=>[]};
const {groups}=await import('../../../public/controls.js');
const camera={w:540,h:510,zoom:3,target:[0,174.1,3],shift:{x:0,y:0}};
const time=1.6,defaults=Object.fromEntries(groups.flatMap(g=>g[2].map(([key,,,,rest=0])=>[key,rest])));
const lipSamples={upper:171.28,lower:170.49};
const deg=180/Math.PI;

// Use the actual midline vertices. zAt alone omits the rolled mandible
// and the aperture recess. In rest space 1 unit is 10 mm.
function profile({vertices},stride,fabrics){
  const line=[];
  for(let i=0;i<vertices.length;i+=stride){
    const [x,y,z]=vertices.subarray(i,i+3);
    if(fabrics[vertices[i+11]]==='face'&&x===0&&z>0&&y>=167.6&&y<=176.7)line.push({y,z});
  }
  assert(line.length>3&&line.every((p,i)=>!i||p.y>line[i-1].y),'ordered sagittal section');
  const bend=[],landmarks=[];
  for(let i=1;i<line.length-1;i++){
    const a=line[i-1],p=line[i],b=line[i+1];
    if(p.y>=170.72)break; // stop below the mouth seam
    const rise=p.z-a.z,run=b.z-p.z;
    if(rise*run<0)landmarks.push({yCm:p.y,zMm:10*p.z,peak:rise>0});
    bend.push(deg*Math.abs(Math.atan2(run,b.y-p.y)-Math.atan2(rise,p.y-a.y)));
  }
  assert.deepEqual(landmarks.map(p=>p.peak),[true,false,true],'chin, fold and lower lip');
  const [chin,fold,lowerLip]=landmarks;
  const f=(fold.yCm-chin.yCm)/(lowerLip.yCm-chin.yCm);
  const foldDepthMm=chin.zMm+f*(lowerLip.zMm-chin.zMm)-fold.zMm;
  return {chin,fold,lowerLip,foldDepthMm,maxTurnDeg:Math.max(...bend),
    nose:line.filter(p=>p.y>=173.3).map(p=>10*p.z)};
}

async function measure(dir,character){
  const [{Atelier,stride,fabrics},{expression},{perform},{stageCamera},{transform},{zAt,sculpt}]=
    await Promise.all(['atelier','expression','engine','camera','math','sculpt'].map(name=>import(dir+name+'.js')));
  const duke=character==='duke',mesh=new Atelier();
  expression(mesh,duke);
  const {vertices,joints}=mesh.finish();
  const pose={...defaults,time,motion:-1,motionTime:time,turn:0};
  const act=sample({character,time,emotion:0,motion:-1,motionTime:time});
  for(const key in act.pose)pose[key]+=act.pose[key];
  // At neutral the eye and brow waves in materials.js have zero displacement.
  assert.deepEqual([pose.eyeL,pose.eyeR,pose.browL,pose.browR,pose.browAngle],[1,1,0,0,0]);
  const bones=perform(pose,duke);
  function view(degrees){
    const side=Math.sign(degrees),{project}=stageCamera({...camera,angle:degrees*Math.PI/180},bones);
    const eye=[],lid=[],brow=[],rim=[];
    let tip;
    for(let i=0;i<vertices.length;i+=stride){
      const v=vertices.subarray(i,i+stride),kind=fabrics[v[11]];
      if(side*v[0]<=0||kind==='mouth')continue;
      assert(joints[v[12]]==='head'&&v[12]===v[13]);
      const {x,y,depth}=project(transform(bones.head,v));
      assert(depth>0&&x>0&&x<camera.w&&y>0&&y<camera.h);
      // Outwards is positive on either side. Include every lash so a
      // stray hair extending past the main upper line cannot go unnoticed.
      if(kind==='eye'){
        eye.push(side*x);
        // The top and bottom rows meet at the two anatomical corners.
        if(v[7]===0||v[7]===1)rim.push({u:v[6],v:v[7],x:side*x,y});
      }
      if(kind==='eyelid'){
        lid.push(side*x);
        // Interior v rows exclude individual lashes (two edge rows).
        // The upper band's tapered end is on the blink hinge at u=1.
        if(v[6]===1&&v[7]>0&&v[7]<1&&v[17]===0&&(!tip||side*x>tip.x))tip={x:side*x,y};
      }
      if(kind==='brow'&&v[7]===.5&&(v[6]===.125||v[6]===.75))brow.push({u:v[6],x:side*x,y});
    }
    assert.equal(brow.length,2);
    const [root,arch]=brow.sort((a,b)=>a.u-b.u);
    const slope=(a,b)=>deg*Math.atan2(a.y-b.y,b.x-a.x);
    const sampleAt=u=>{
      const pair=rim.filter(p=>p.u===u);
      assert.equal(pair.length,2);
      const [a,b]=pair.sort((a,b)=>a.v-b.v);
      return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,height:a.y-b.y};
    };
    const inner=sampleAt(0),center=sampleAt(.5),outer=sampleAt(1);
    assert(inner.height===0&&outer.height===0&&center.height>0);
    assert.equal(tip.x,Math.max(...lid),character+' outermost lash at '+degrees);
    const eyePx=Math.max(...eye)-Math.min(...eye),wingPx=tip.x-Math.max(...eye);
    const eyeDeg=slope(inner,outer),outerDeg=slope(center,outer),browDeg=slope(root,arch);
    assert(eyePx>0&&wingPx>0&&wingPx<eyePx&&browDeg>0&&browDeg<90);
    return {degrees,eyePx,heightPx:center.height,wingPx,eyeDeg,outerDeg,tipDeg:slope(center,tip),browDeg};
  }
  // Fixed points on the sculpt, 8 mm to either side of the lip centre.
  // Model units are centimetres (the GLB exporter multiplies by .01).
  const lips=Object.values(lipSamples).map(y=>[-.8,0,.8].map(x=>10*zAt(x,y,duke)));
  const head=new Atelier();
  sculpt(head,duke);
  return {views:[view(-45),view(45)],lips,profile:profile(head.finish(),stride,fabrics)};
}

// Emit all measurements even if a design goal fails. A no-op must not pass.
const results=[],failures=[];
function check(ok,reason){if(!ok)failures.push(reason)}
for(const character of ['prince','duke']){
  const before=await measure('./base/royal/',character);
  const after=await measure('../../../public/royal/',character);
  const views=after.views.map((now,i)=>{
    const old=before.views[i];
    const name=character+' '+now.degrees+'° ';
    check(now.outerDeg>0&&now.outerDeg<old.outerDeg,name+'outer eye slope');
    check(now.eyeDeg>0&&now.eyeDeg<=old.eyeDeg,name+'inner-to-outer slope');
    check(now.browDeg<old.browDeg,name+'brow slope');
    check(Math.round(now.wingPx)<=Math.round(old.wingPx),name+'wing at tile resolution');
    check(Math.abs(now.eyePx/old.eyePx-1)<.02,name+'eye width');
    return {before:old,after:now,wingReductionPct:100*(1-now.wingPx/old.wingPx)};
  });
  const lipAdvanceMm=Object.keys(lipSamples).map((part,i)=>{
    const [left,center,right]=after.lips[i].map((z,k)=>z-before.lips[i][k]);
    check(Math.abs(left-right)<1e-6,character+' '+part+' lip symmetry');
    if(character==='duke')check(left===0&&center===0&&right===0,'duke '+part+' lip');
    return {part,left,center,right};
  });
  const {nose:oldNose,...old}=before.profile,{nose:newNose,...now}=after.profile;
  assert(oldNose.length&&oldNose.length===newNose.length);
  const maxNoseDeltaMm=Math.max(...newNose.map((z,i)=>Math.abs(z-oldNose[i])));
  check(maxNoseDeltaMm===0,character+' nasal profile');
  const deltaZMm=Object.fromEntries(['lowerLip','fold','chin'].map(k=>[k,now[k].zMm-old[k].zMm]));
  if(character==='duke')assert.deepEqual(now,old,'duke lower face');
  else check(Object.values(deltaZMm).some(d=>d!==0),'prince lower face unchanged');
  results.push({character,views,lipAdvanceMm,maxNoseDeltaMm,profile:{before:old,after:now,deltaZMm}});
}
console.log(JSON.stringify({camera,time,results,failures},(_,n)=>typeof n==='number'?+n.toFixed(4):n,2));
if(failures.length)process.exitCode=1;
