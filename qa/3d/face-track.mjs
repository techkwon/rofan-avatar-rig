// Synthetic measurements only. Run from regalia with node qa/3d/face-track.mjs.
import assert from 'node:assert/strict';
import {createTracking} from '../../public/face-track.js';
import {matMul,rotate,randomStream} from '../../public/royal/math.js';

const rad=Math.PI/180;
function face({yaw=0,pitch=4,roll=0,scores={}}={}){
  const data=matMul(rotate(0,yaw*rad),matMul(rotate(pitch*rad),rotate(0,0,-roll*rad)));
  return {
    facialTransformationMatrixes:[{rows:4,columns:4,data}],
    faceBlendshapes:[{categories:Object.entries(scores).map(([categoryName,score])=>({categoryName,score}))}]
  };
}
function geometry({aspect=4/3,tilt=0,blink=false,smile=false,look=0,nose=0}={}){
  const points=[],c=Math.cos(tilt*rad),s=Math.sin(tilt*rad);
  const put=(i,x,y)=>{points[i]={x:.5+(x*c-y*s)/aspect,y:.42+x*s+y*c}};
  for(const [sign,outer,inner,top,bottom,iris,brow] of [[1,263,362,386,374,473,334],[-1,33,133,159,145,468,105]]){
    const x=.104*sign,gap=blink&&sign===1?.001:.012;
    put(outer,x+sign*.04,0);put(inner,x-sign*.04,0);
    put(top,x,-gap);put(bottom,x,gap);put(iris,x+look,0);put(brow,x,-.0392);
  }
  put(1,nose,.108);put(61,-.069,smile?.176:.20);put(291,.069,smile?.176:.20);
  put(13,0,.199);put(14,0,smile?.248:.201);
  return {faceLandmarks:[points]};
}
function pose(lean=0){
  const p=[];
  for(const [i,s] of [[11,1],[12,-1]]){
    p[i]={x:.5+.14*s+lean,y:.36};
    p[i+2]={x:.5+.28*s+lean,y:.40};
    p[i+4]={x:.5+.32*s+lean,y:.17};
    p[i+12]={x:.5+.07*s,y:.74};
  }
  return {landmarks:[p]};
}
const check=(v,w,tolerance=.015)=>assert(Math.abs(v-w)<tolerance,v+' != '+w);
let frames=0;
function sample(t,now,dt=1/60){
  frames++;
  const result=t.sample(now,dt);
  for(const value of [...Object.values(result.offset),...Object.values(result.arms)])
    assert(Number.isFinite(value)&&Math.abs(value)<=1.000001);
  return result;
}
function steady(input){
  const t=createTracking();assert.equal(t.sample(0,1/60),null);
  t.input({now:0,...input});
  return sample(t,300,.3);
}
const expression=face({yaw:-26.4,roll:8,pitch:18,scores:{
  eyeBlinkLeft:.92,eyeBlinkRight:.035,eyeWideRight:.75,eyeLookOutLeft:.39,eyeLookInRight:.38,
  eyeLookDownLeft:.29,eyeLookDownRight:.29,browOuterUpLeft:.64,browDownRight:.62,
  jawOpen:.4,mouthSmileLeft:.67,mouthSmileRight:.55,mouthFunnel:.43
}});
for(const mirror of [true,false]){
  const sign=mirror?-1:1,left=mirror?'L':'R',right=mirror?'R':'L';
  const {offset:o,faceValid}=steady({face:expression,mirror});
  assert(faceValid);
  check(o.yaw,sign*(-25.4/30));check(o.roll,sign*7.2/15);
  assert(o.pitch>.5&&o.pitch<.6);
  check(o['eye'+left],-1);assert(o['eye'+right]>.24);
  assert(o['brow'+left]<-.41&&o['brow'+right]>.5);
  assert(sign*o.lookX>.58&&o.lookY>.43);
  assert(o.mouth>.61&&o.smile>.66&&o.round>.49);
  for(const aspect of [4/3,16/9,9/16]){
    const raw=geometry({aspect,tilt:8,blink:true,look:.011,smile:true,nose:.026});
    const f=steady({face:raw,mirror,aspect});
    assert(f.faceValid);check(f.offset.roll,sign*7.2/15);
    assert(f.offset['eye'+left]<-.96&&Math.abs(f.offset['eye'+right])<.02);
    assert(sign*f.offset.lookX>.72&&sign*f.offset.yaw>.38);
    assert(f.offset.smile>.81&&f.offset.mouth>.58);
  }
}
for(const neutral of [face(),face({pitch:0}),geometry()]){
  const {offset,faceValid}=steady({face:neutral});
  assert(faceValid);for(const v of Object.values(offset))check(v,0);
}
// Expression gain must not change head pose, gaze or the body at either extreme.
for(const mirror of [false,true]){
  const measure=gain=>{
    const tracker=createTracking();
    tracker.input({now:0,face:expression,pose:pose(.04),mirror});
    return tracker.sample(300,.3,gain);
  };
  const full=measure(1);
  for(const [scale,gain] of [[0,0],[.5,.5],[2,2],[-1,0],[3,2],[NaN,1]]){
    const result=measure(scale);
    assert.deepEqual(result.arms,full.arms);
    for(const [key,value] of Object.entries(full.offset)){
      const eye=key==='eyeL'||key==='eyeR';
      const changes=eye||['mouth','round','smile','browL','browR','browAngle'].includes(key);
      const expected=changes?Math.max(-1,Math.min(eye?.35:1,value*gain)):value;
      check(result.offset[key],expected,.018);
    }
  }
}
for(const mirror of [true,false]){
  const lips=scores=>steady({face:face({scores}),mirror}).offset;
  const wide=lips({mouthStretchLeft:.62,mouthStretchRight:.7});
  const rounded=lips({mouthPucker:.93,mouthFunnel:.3});
  assert(wide.round<-.92&&rounded.round>.91);
  assert.equal(wide.mouth,0);assert.equal(rounded.mouth,0);
}
const frown=steady({face:face({scores:{mouthFrownLeft:.8,mouthFrownRight:.6,browInnerUp:.8}})});
assert(frown.offset.smile<-.9&&frown.offset.browAngle<-.8&&frown.offset.browR<-.5);

const t=createTracking();
t.input({face:face({yaw:15,pitch:15,roll:7,scores:{eyeLookOutLeft:.32}}),pose:pose(.053),now:0});
const before=sample(t,200,.2);
assert(before.offset.bodyX<-.25&&before.arms.confidenceR>.93);
t.calibrate();
const calibrated=sample(t,425,.225);
for(const key of ['yaw','pitch','roll','bodyX','lookX'])check(calibrated.offset[key],0);
assert(calibrated.arms.confidenceL>.97);
t.input({face:face({yaw:15,pitch:15,roll:7,scores:{eyeLookOutLeft:.32}}),pose:pose(.053),now:430,mirror:false});
const flipped=sample(t,635,.205);
for(const key of ['yaw','pitch','roll','bodyX','lookX'])check(flipped.offset[key],0);
t.reset();assert.equal(t.sample(650,.02),null);

// The user can request calibration before either detector returns.
t.calibrate();
t.input({now:651,face:face({yaw:15,roll:9})});
t.input({now:661,pose:pose(.046)});
const pending=sample(t,680,.03);
for(const key of ['yaw','roll','bodyX'])check(pending.offset[key],0);
t.reset();

// Alternating frames skip a detector. Empty packets mean detection failed.
t.input({now:700,face:expression});t.input({now:777,pose:pose()});
const both=sample(t,825,.125);
assert(both.faceValid&&both.arms.confidenceL>.86&&both.offset.eyeL<-.9);
t.input({now:835,face:{faceLandmarks:[]}});
const missing=sample(t,941,.016);
assert(!missing.faceValid&&missing.offset.eyeL<-.6&&missing.arms.confidenceL>.89);
t.input({now:975,pose:{landmarks:[]}});
const lost=sample(t,1430,.45);
assert(!lost.faceValid&&Math.abs(lost.offset.eyeL)<.02&&lost.arms.confidenceL<.02);
t.input({now:1700,face:expression,pose:pose()});
sample(t,1740,.04);
assert(!sample(t,2650,.49).faceValid);
t.reset();

// A one-frame wink must survive the renderer's second low-pass filter.
globalThis.document={querySelectorAll:()=>[]};
const {groups,manual,params}=await import('../../public/controls.js');
const {poseSolver}=await import('../../public/physics.js');
for(const [,,rows] of groups)for(const [key,,min=-1,max=1,value=0] of rows){
  params[key]={rest:value,min,max};manual[key]=value;
}
const solve=poseSolver();
let lowest=1,last;
for(let i=0;i<41;i++){
  const now=1000*i/60;
  if(i===2||i===5)t.input({now,face:face({scores:{eyeBlinkLeft:i===2?.98:0}})});
  const driven=t.sample(now,1/60);
  last=solve(now*.001,1/60,driven?.offset??{},{tracking:false,idle:false,blink:false,physics:true});
  lowest=Math.min(lowest,last.eyeL);
  assert(last.eyeR>.999);
}
assert(lowest<.10&&last.eyeL>.98);

// The tracker owns derived numbers only. Mutating the detector's reused
// objects after the call cannot change a pending sample.
const one=face({yaw:22}),two=geometry({blink:true});
t.reset();t.input({now:0,face:one});one.facialTransformationMatrixes[0].data.fill(0);
assert(sample(t,200,.2).offset.yaw<-.66);
t.input({now:250,face:two});two.faceLandmarks[0].length=0;
assert(sample(t,380,.13).offset.eyeL<-.96);
const random=randomStream(6622);
for(let i=0;i<450;i++){
  const now=400+20*i;
  const input=geometry({nose:random()-.5,tilt:35*random(),blink:i%8===0,smile:i%5===0});
  if(i%4===0)delete input.faceLandmarks[0][33];
  if(i%5===0)input.faceLandmarks[0][14].y=NaN;
  t.input({now,face:input,mirror:i%29<15,pose:i%3===0?pose(.08*random()):undefined});
  sample(t,now,.02);
}
console.log({frames,winkMinimum:lowest,afterWink:last.eyeL});
