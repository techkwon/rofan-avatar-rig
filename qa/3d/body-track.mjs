// Synthetic webcam coordinates in metres. No camera, detector or DOM required.
import assert from 'node:assert/strict';
import {bodyDrive} from '../../public/body-track.js';
import {pose3D} from '../../public/royal/pose.js';
import {transform,sub,dot,randomStream} from '../../public/royal/math.js';
globalThis.document={querySelectorAll:()=>[]};
const {groups,params,manual}=await import('../../public/controls.js');
const {poseSolver}=await import('../../public/physics.js');
const rest={motion:-1,turn:0,motionTime:0};
for(const [,,rows] of groups)for(const [name,,min=-1,max=1,value=0] of rows){
  rest[name]=manual[name]=value;
  params[name]={rest:value,min,max};
}
const sides=[{s:-1,side:'L',i:11},{s:1,side:'R',i:12}];
function subject(){
  const q=[];
  for(const {s,i} of sides){
    q[i]=[s*.18,1.57,0];
    q[i+2]=[s*.21,1.25,.01];
    q[i+4]=[s*.22,.98,.025];
    q[i+12]=[s*.085,1.02,0];
    q[i+14]=[s*.09,.55,.01];
    q[i+16]=[s*.1,.09,0];
    q[i+18]=[s*.1,.03,-.045];
    q[i+20]=[s*.1,.03,.16];
  }
  return q;
}
function capture(q,aspect=4/3){
  const world=q.map(([x,y,z])=>({x:-x,y:1.02-y,z:-z,visibility:1}));
  const pixels=world.map(({x,y,z,visibility})=>({x:.5+x/(2.5*aspect),y:.52+y/2.5,z:z/(2.5*aspect),visibility}));
  return {pixels,world};
}
function drive(q,mirror=true,metric=true,aspect=4/3){
  const {pixels,world}=capture(q,aspect);
  return bodyDrive(pixels,metric?world:undefined,aspect,mirror);
}
const neutral=drive(subject());
const armKeys=Object.keys(neutral.arms),controlKeys=Object.keys(neutral.offset);
assert.equal(armKeys.length,15);
for(const key of controlKeys)assert.ok(key in params,key);
const dist=(a,b)=>Math.hypot(...sub(a,b));
let frames=0,maxGap=0,maxStretch=0,maxRelease=0;
function evaluate(d,duke=false){
  assert.deepEqual(Object.keys(d.arms),armKeys);
  assert.deepEqual(Object.keys(d.offset),controlKeys);
  for(const v of [...Object.values(d.offset),...Object.values(d.arms)])assert(Math.abs(v)<=1.000001);
  const bones=pose3D({...rest,...d.offset,trackedArms:d.arms},duke);
  const result={};
  for(const {s,side} of sides){
    const at=(key,point)=>transform(bones[key+side],point);
    const shoulder=[s*18.6,157,0],elbow=[s*21,125,0],wrist=[s*21.8,98,2.7];
    const hip=[8*s,102,0],knee=[s*9,55,1.1],ankle=[s*10,9,0];
    const join=(a,b,pt)=>dist(at(a,pt),at(b,pt));
    maxGap=Math.max(maxGap,join('shoulder','upperArm',shoulder),join('upperArm','elbow',elbow),
      join('elbow','forearm',elbow),join('forearm','hand',wrist),join('thigh','shin',knee),
      join('shin','foot',ankle),dist(transform(bones.hips,hip),at('thigh',hip)));
    for(const [bone,a,b] of [['upperArm',shoulder,elbow],['forearm',elbow,wrist],['thigh',hip,knee],['shin',knee,ankle]]){
      maxStretch=Math.max(maxStretch,Math.abs(dist(at(bone,a),at(bone,b))-dist(a,b)));
    }
    for(const key of ['upperArm','elbow','forearm','hand']){
      const m=bones[key+side],axis=[0,4,8].map(i=>m.slice(i,i+3));
      for(const v of axis)assert(Math.abs(1-dot(v,v))<.00001);
      assert(Math.abs(dot(axis[0],axis[1]))<.00001);
    }
    result[side]={hand:at('hand',wrist),elbow:at('elbow',elbow),knee:at('shin',knee),
      floor:Math.min(...[-5.8,0,17.2].map(z=>at('foot',[s*10,0,z])[1]))};
  }
  assert(maxGap<.0001&&maxStretch<.0001,'joint gap or stretch');
  assert(Math.min(result.L.floor,result.R.floor)>-.0001,'foot below stage');
  result.head=transform(bones.head,[0,176,0]);
  frames++;
  return result;
}
const zero=obj=>Object.fromEntries(Object.keys(obj).map(k=>[k,0]));
assert.equal(bodyDrive(),null);
assert.equal(bodyDrive([]),null);
assert.equal(bodyDrive(Array(33).fill({x:.5,y:.5})),null);
assert(Object.values(neutral.offset).every(v=>v===0));
const faded=zero(neutral.arms);
const manualPose={...rest,salute:.46,armR:.62,twist:-.36,kneeL:.82};
assert.deepEqual(pose3D({...manualPose,trackedArms:faded},false),pose3D(manualPose,false));

const raised=subject(),spread=subject(),wave=subject();
for(const {s,i} of sides){
  raised[i+2]=[s*.22,1.88,0];raised[i+4]=[s*.22,2.15,0];
  spread[i+2]=[s*.50,1.57,0];spread[i+4]=[s*.77,1.57,0];
}
wave[13]=[-.46,1.49,.03];wave[15]=[-.48,1.76,.06];
for(const duke of [false,true])for(const metric of [false,true]){
  const high=evaluate(drive(raised,true,metric),duke);
  assert(high.L.hand[1]>207&&high.R.hand[1]>207);
  const wide=evaluate(drive(spread,true,metric),duke);
  assert(wide.L.hand[0]<-75&&wide.R.hand[0]>75);
  for(const mirror of [true,false]){
    const moving=mirror?'L':'R',still=mirror?'R':'L';
    const pose=evaluate(drive(wave,mirror,metric),duke);
    assert(pose[moving].hand[1]>172&&pose[still].hand[1]<101);
    for(const aspect of [1,16/9,9/16]){
      const same=evaluate(drive(wave,mirror,metric,aspect),duke);
      assert(dist(pose[moving].hand,same[moving].hand)<.001,'camera aspect');
    }
  }
}
const forward=subject();
forward[13]=[-.19,1.55,.32];forward[15]=[-.2,1.53,.59];
assert(evaluate(drive(forward)).L.hand[2]>54,'foreshortened hand');
const across=subject();
across[13]=[-.21,1.29,.13];across[15]=[.012,1.45,.2];
assert(evaluate(drive(across)).L.hand[2]>17,'hand inside chest');
const lean=subject();
lean[11]=[-.07,1.61,.035];lean[12]=[.29,1.53,-.035];
assert(evaluate(drive(lean)).head[0]>8);
assert(drive(lean).offset.twist>0&&drive(lean,false).offset.twist<0);
const march=subject();
march[25]=[-.09,.99,.47];march[27]=[-.1,.56,.2];
for(const metric of [true,false]){
  const pose=evaluate(drive(march,true,metric));
  assert(pose.L.knee[1]>84&&pose.L.floor>33&&Math.abs(pose.R.floor)<.001);
}
const step=subject();
step[25]=[-.09,.64,.23];step[27]=[-.1,.09,.43];
const grounded=drive(step);
assert(grounded.offset.stepL>.7&&grounded.offset.kneeL===0);
assert(Math.abs(evaluate(grounded).L.floor)<.001);
for(let i=0;i<=60;i++){
  const pose=evaluate({...neutral,offset:{...neutral.offset,kneeL:i/60,kneeR:1-i/60}});
  assert(Math.abs(Math.min(pose.L.floor,pose.R.floor))<.001,'both feet airborne');
}
const squat=subject();
for(const {s,i} of sides)squat[i+14]=[s*.09,.75,.34];
const crouch=drive(squat);
assert(crouch.offset.bodyY>.5&&crouch.offset.kneeL===0&&crouch.offset.kneeR===0);
assert(Math.abs(evaluate(crouch).L.floor)<.001);

// Cropped and low-confidence limbs must release without contaminating the
// pose with the extrapolated landmark coordinates. Keep the visible arm live.
for(const change of [{visibility:.11},{presence:.12},{x:1.23},{y:-.15},{x:NaN}]){
  const {pixels,world}=capture(raised);
  Object.assign(pixels[15],change);
  const d=bodyDrive(pixels,world);
  assert.equal(d.arms.confidenceL,0);assert.equal(d.arms.confidenceR,1);
  assert(d.offset.armL===0&&d.offset.wristL===0);
  const pose=evaluate(d);
  assert(pose.L.hand[1]<101&&pose.R.hand[1]>207);
}
const sparse=capture(wave).pixels;
sparse.length=17;
const cropped=bodyDrive(sparse);
assert(cropped.arms.legs===0&&cropped.offset.kneeL===0&&cropped.offset.stepR===0);
assert(evaluate(cropped).L.hand[1]>172);

// An occluded finger can circle behind the elbow without a wrist flip.
let previousWrist=0;
for(let i=0;i<=360;i++){
  const t=i*Math.PI/180;
  const q=wave.slice();
  q[19]=[-.48+.095*Math.sin(t),1.76+.095*Math.cos(t),.06];
  const {wristL}=drive(q).offset;
  if(i)assert(Math.abs(wristL-previousWrist)<.06,'wrist direction wrapped');
  previousWrist=wristL;
}

for(const source of [wave,raised,spread,across,march]){
  const d=drive(source);
  let previous;
  for(let i=100;i>=0;i--){
    const fade=obj=>Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,v*i/100]));
    const pose=evaluate({offset:fade(d.offset),arms:fade(d.arms)});
    if(previous)maxRelease=Math.max(maxRelease,dist(pose.L.hand,previous.L.hand),dist(pose.R.hand,previous.R.hand));
    previous=pose;
  }
}
assert(maxRelease<2.35,'abrupt tracking release '+maxRelease);

// Exercise the real physics stage plus arbitrary rotations, crops and gaps.
const rnd=randomStream(963),solve=poseSolver();
for(let frame=0;frame<520;frame++){
  const q=subject();
  for(const {s,i} of sides){
    q[i+2]=[s*.18+.67*(rnd()-.5),1.56+.64*(rnd()-.5),rnd()*.47-.12];
    q[i+4]=[s*.2+.91*(rnd()-.5),1.52+1.21*(rnd()-.5),rnd()*.7-.13];
    q[i+14]=[s*.09,.55+.5*rnd(),.41*rnd()];
    if(rnd()<.08)delete q[i+4];
  }
  const d=drive(q,frame%2===0,frame%3===0);
  const pose=solve(frame/60,1/60,d.offset,{tracking:false,physics:true,blink:false,idle:false});
  const offset=Object.fromEntries(controlKeys.map(k=>[k,pose[k]]));
  evaluate({offset,arms:d.arms},frame%2===0);
}
console.log({frames,maxGap,maxStretch,maxRelease,units:'cm'});
