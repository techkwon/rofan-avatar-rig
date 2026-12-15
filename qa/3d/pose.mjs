// Run from regalia/ with node qa/3d/pose.mjs. The test evaluates the same
// numerical pose code used by the shaders, without a GPU, clock or network.
import assert from 'node:assert/strict';
import {pose3D} from '../../public/royal/pose.js';
import {smooth,tau,sub,cross,dot,transform,randomStream} from '../../public/royal/math.js';
import {sample,scenes,expressions,motions} from '../../public/choreography.js';

globalThis.document={querySelectorAll:()=>[]};
const {params,manual,groups}=await import('../../public/controls.js');
const {poseSolver}=await import('../../public/physics.js');
const rest={turn:0,time:0,motion:-1,motionTime:0};
for(const [,,items] of groups)for(const [k,,min=-1,max=1,value=0] of items){
  params[k]={rest:value,min,max};
  rest[k]=manual[k]=value;
}
const rand=randomStream(20261214);
const sides=[['L',-1],['R',1]],axes=[[1,0,0],[0,1,0],[0,0,1]];
const distance=(a,b)=>Math.hypot(...sub(a,b));
const global=(b,key,pos)=>transform(b[key],pos);
const rotateVector=(m,v)=>transform(m,v,0);
const trace=(a,b)=>axes.reduce((sum,v)=>sum+dot(rotateVector(a,v),rotateVector(b,v)),0);
function toChest(b,key,p){
  const relative=sub(global(b,key,p),global(b,'chest',[0,0,0]));
  return axes.map(v=>dot(relative,rotateVector(b.chest,v)));
}

let frames=0,matrices=0,maxJointGap=0,maxRigidError=0,maxToeSlip=0,minSeparation=Infinity;
let maxPlantDrift=0,minGloveGap=Infinity;
const poseKeys=Object.keys(pose3D(rest,false));
assert.equal(poseKeys.length,33);
function check(p,duke,label){
  const b=pose3D(p,duke);
  frames++;
  for(const key of poseKeys){
    const m=b[key];
    assert(m.length===16&&m.every(Number.isFinite),label+' '+key+' invalid transform');
    assert(m[3]===0&&m[7]===0&&m[11]===0&&m[15]===1,label+' '+key+' not affine');
    const [x,y,z]=axes.map(v=>rotateVector(m,v));
    const err=Math.max(Math.abs(1-dot(x,x)),Math.abs(1-dot(y,y)),Math.abs(1-dot(z,z)),
      Math.abs(dot(x,y)),Math.abs(dot(y,z)),Math.abs(dot(z,x)),Math.abs(dot(cross(x,y),z)-1));
    assert(err<1e-5,label+' '+key+' not a rigid rotation');
    maxRigidError=Math.max(maxRigidError,err);matrices++;
  }
  for(const [side,s] of sides){
    for(const [a,c,pt] of [
      ['shoulder'+side,'upperArm'+side,[s*18.6,157,0]],
      ['upperArm'+side,'elbow'+side,[s*21,125,0]],
      ['elbow'+side,'forearm'+side,[s*21,125,0]],
      ['forearm'+side,'hand'+side,[s*21.8,98,2.7]],
      ['hand'+side,'fingers'+side,[s*21.8,90.5,4]],
      ['hand'+side,'thumb'+side,[s*21,95,6.4]],
      ['hips','thigh'+side,[s*8,102,0]],
      ['thigh'+side,'shin'+side,[s*9,55,1.1]],
      ['shin'+side,'foot'+side,[s*10,9,0]]
    ]){
      const delta=distance(global(b,a,pt),global(b,c,pt));
      assert(delta<.0001,label+' gap '+a+' -> '+c+'='+delta);
      maxJointGap=Math.max(maxJointGap,delta);
    }
    const elbow=b['elbow'+side];
    const half1=trace(b['upperArm'+side],elbow),half2=trace(elbow,b['forearm'+side]);
    assert(half1>1.5&&Math.abs(half1-half2)<.00001,label+' sleeve rotation');
    const sole=[[-5.8,0],[1.4,0],[6,0],[17.2,0],[19.1,1.3]]
      .map(([z,y])=>global(b,'foot'+side,[s*10,y,z])[1]);
    assert(Math.min(...sole)>=17*p.jump-.0001,label+' sole underground');
    if(!p.dance&&!p['knee'+side]&&!p['stride'+side]&&![4,5,6,8].includes(p.motion)&&p.jump===0)
      assert(Math.abs(Math.min(...sole))<.0001,label+' floating foot');
  }
  return b;
}
function checkContact(b,last,p,label){
  let floor=Infinity;
  for(const [side,s] of sides){
    const foot='foot'+side;
    for(const z of [-5.8,17.2]){
      const sole=[s*10,0,z],pt=global(b,foot,sole);
      floor=Math.min(floor,pt[1]);
      if(!last||pt[1]>.001)continue;
      const prev=global(last,foot,sole);
      if(prev[1]<.001)
        maxPlantDrift=Math.max(maxPlantDrift,Math.hypot(pt[0]-prev[0],pt[2]-prev[2]));
    }
    // Look for a fingertip inside the thigh as the lead knee comes up.
    const thigh=b['thigh'+side],hip=transform(thigh,[s*8,101,.67]);
    for(const [x,y,z] of [[18.2,84,1.05],[18.6,82,3],[19,82,5],[19.15,83,7]]){
      const point=sub(global(b,'fingers'+side,[s*x,y,z]),hip);
      const [u,v,w]=axes.map(axis=>dot(point,rotateVector(thigh,axis)));
      if(v<0&&v>-26)minGloveGap=Math.min(minGloveGap,Math.hypot(u/.93,w)-7.72);
    }
  }
  if(p.jump<1e-6)assert(Math.abs(floor)<.001,label+' no supporting foot');
}
for(const character of ['prince','duke']){
  const duke=character==='duke';
  const solve=poseSolver();
  const tracks=[...motions.map((_,motion)=>({motion})),...expressions.map((_,emotion)=>({emotion})),
    ...scenes[character].map((_,scene)=>({scene}))];
  for(const track of tracks){
    const id=JSON.stringify(track);
    let last;
    for(let i=0;i<60*20;i++){
      const time=i/60,act=sample({character,...track,time,sceneTime:time,motionTime:time});
      if(act.sceneDone||act.motionDone||('emotion' in track&&time>=4.3))break;
      const p=solve(time,1/60,act.pose,{pointer:{x:0,y:0},tracking:false,blink:false,breathe:true,idle:true,physics:true});
      p.motion=track.motion??-1;p.motionTime=time;
      p.turn=p.motion===6?tau*smooth(.85,5.75,time):0;
      const lines=scenes[character][track.scene]?.lines;
      for(const key of ['L','R'])
        p['stride'+key]=lines?.[act.beat]?.pose?.['step'+key]??lines?.[act.beat-1]?.pose?.['step'+key];
      const label=character+' '+id+' frame '+i;
      const b=check(p,duke,label);
      checkContact(b,last,p,label);
      if(p.motion===5&&time>1.2&&time<2.05)
        assert(rotateVector(b.handR,[-1,0,0])[1]>.5,label+' invitation palm facing down');
      if(p.motion===6&&time>1&&time<5.64){
        const left=toChest(b,'handL',[-21.8,93.5,3.56]);
        const right=toChest(b,'handR',[21.8,93.5,3.56]);
        assert(left[0]>-28&&left[0]<-12&&left[1]>126&&left[2]>30,label+' supporting hand');
        assert(right[0]>31&&right[1]>136&&right[1]<160&&right[2]>30,label+' leading hand');
      }
      last=b;
    }
  }
  // A salute has to pass above the jacket and touch the heart, independent
  // of leaning, bowing, turning or which character is wearing the gloves.
  for(const bow of [0,1])for(const twist of [-1,0,1])for(const turn of [0,1.1,3.14]){
    const p={...rest,turn,bow,twist,bodyX:.68,armL:.45,salute:1};
    const b=check(p,duke,'oath');
    const [x,y,z]=toChest(b,'handL',[-21.8,93.5,3.56]);
    assert(Math.abs(x)<1.8&&y>143&&y<148&&z>(duke?14:17)&&z<20,'oath palm');
    const finger=toChest(b,'fingersL',[-19.4,81.5,5.1]);
    assert(finger[0]>9&&finger[1]>147&&finger[2]>(duke?10:12),'oath finger');
  }
  // The pose control can be scrubbed from any starting arm gesture. Check
  // the full path, especially the moment the palm turns toward the chest.
  for(const armL of [-1,-.23,0,.75,1])for(const bow of [0,.8]){
    let last;
    for(let i=0;i<=100;i++){
      const b=check({...rest,armL,wristL:armL,bow,salute:i/100},duke,'oath sweep');
      if(last){
        for(const key of ['upperArmL','elbowL','forearmL','handL','thumbL'])
          assert(trace(b[key],last[key])>2.98,'abrupt rotation at '+key+' '+i);
        const wrist=[-21.8,98,2.7];
        assert(distance(global(b,'handL',wrist),global(last,'handL',wrist))<1.1,'wrist jump');
      }
      assert(toChest(b,'elbowL',[-21,125,0])[2]>-1.5,'elbow inside mantle');
      last=b;
    }
  }
}
assert(maxPlantDrift<.08,'planted foot drift per frame '+maxPlantDrift);
assert(minGloveGap>0,'glove inside trousers '+minGloveGap);
// Probe all four combinations of turned and tilted head at a deep nod.
for(const pitch of [.6,.8,.96,1])for(const yaw of [-1,-.5,0,.5,1])for(const roll of [-1,-.3,0,.3,1]){
  const b=check({...rest,pitch,yaw,roll,bow:.65,twist:.6},false,'chin');
  for(const chin of [[0,167.27,7.16],[0,167.62,5.17],[.46,168.32,7.68]])
    assert(toChest(b,'head',chin)[1]>165.55,'chin intersects collar');
}
for(let i=0;i<1400;i++){
  const p={...rest,turn:tau*rand()};
  for(const [k,{min,max}] of Object.entries(params))p[k]=min+(max-min)*(i<350?Math.round(rand()):rand());
  check(p,i%2===0,'random '+i);
}
// The support foot is opposite the advancing foot on every count. Even while
// raising the heel, the ball of the support shoe must stay on the same spot.
for(let interval=0;interval<12;interval++){
  const [side,s]=sides[1-interval%2];
  let planted;
  for(let i=0;i<=20;i++){
    const turn=(interval+i/20)*tau/12;
    const p={...rest,motion:6,motionTime:3,turn,sway:.7*Math.sin(2*turn),bodyY:.4*Math.cos(4*turn)};
    const b=check(p,true,'turn '+interval+' frame '+i);
    const shoe=global(b,'foot'+side,[s*10,0,17.2]);
    planted??=shoe;
    maxToeSlip=Math.max(maxToeSlip,distance(shoe,planted));
    for(const z1 of [-5.8,0,5,10,15,19])for(const z2 of [-5.8,0,5,10,15,19]){
      minSeparation=Math.min(minSeparation,
        distance(global(b,'footL',[-10,0,z1]),global(b,'footR',[10,0,z2])));
    }
  }
}
assert(maxToeSlip<.0001,'support toe slipped '+maxToeSlip);
assert(minSeparation>9.3,'boots overlap '+minSeparation);
// Interrupting a turn transfers the same pose to the short return path,
// including when the signed return angle crosses the 180 degree boundary.
for(const motionTime of [.2,.35,.58,.77,1.2,2.8,3.3,4.55,5.1,5.95,6.14,6.32]){
  const turn=tau*smooth(.85,5.75,motionTime);
  const p={...rest,...sample({motion:6,motionTime,time:motionTime}).pose,motion:6,motionTime,turn};
  const before=check(p,false,'turn');
  const dance=smooth(0,.85,motionTime)*smooth(6.6,5.75,motionTime);
  const after=check({...p,motion:-1,dance,turn:turn>Math.PI?turn-tau:turn},false,'turn interrupted');
  for(const [side,s] of sides)for(const z of [-5.8,17.2]){
    const point=[s*10,0,z];
    assert(distance(global(before,'foot'+side,point),global(after,'foot'+side,point))<.0001,'turn snap');
  }
}
const neutral=pose3D(rest,false);
assert(distance(global(neutral,'head',[0,176.7,8]),global(pose3D({...rest,yaw:1},false),'head',[0,176.7,8]))>3);
for(const [key,bone,v] of [
  ['armL','handL',[-21.8,93.5,3.6]],['wristR','fingersR',[21,83,5]],['kneeR','shinR',[9,55,1]],
  ['stepL','footL',[-10,9,0]],['brooch','clasp',[2.5,157.8,10]],['jewel','pendant',[0,151,11]],
  ['jewelL','tasselL',[-13,145,10]],['chainR','chainR',[5,149,11]],['cape','capeHem',[0,26,-21]]
]){
  assert(distance(global(neutral,bone,v),global(pose3D({...rest,[key]:1},false),bone,v))>.18,key+' inactive');
}
console.log({frames,matrices,maxJointGap,maxRigidError,maxToeSlip,maxPlantDrift,minSeparation,minGloveGap,units:'cm'});
