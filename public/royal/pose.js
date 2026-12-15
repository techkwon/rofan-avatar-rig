// Rigid skin matrices from shared rest-space joints (centimetres, Y up).
// Pose evaluation is deterministic. Delayed drives arrive from physics.js.
import {
  PI, tau, clamp, mix, smooth, add, sub, mul, dot, norm, lerp, cross,
  matMul, transform, rotate
} from './math.js';

const sides=['L','R'];
const pelvis=[0,102,0];
const length=v=>Math.sqrt(dot(v,v));
const reject=(v,n)=>sub(v,mul(n,dot(n,v)));
const direction=(m,v)=>transform(m,v,0);

// Put the pivot at its new position without changing the 3x3 rotation.
function pin(m,from,to){
  const shift=sub(to,direction(m,from));
  m[12]=shift[0];m[13]=shift[1];m[14]=shift[2];
  return m;
}
function axisAngle(n,angle){
  const [x,y,z]=n,c=Math.cos(angle),s=Math.sin(angle),v=1-c;
  return [
    c+x*x*v,y*x*v+z*s,z*x*v-y*s,0,
    x*y*v-z*s,c+y*y*v,z*y*v+x*s,0,
    x*z*v+y*s,y*z*v-x*s,c+z*z*v,0,0,0,0,1
  ];
}
function aim(rotation,rest,target){
  const a=norm(direction(rotation,rest)),b=norm(target);
  const axis=cross(a,b),s=length(axis);
  if(s<1e-8)return rotation;
  return matMul(axisAngle(mul(axis,1/s),Math.atan2(s,dot(a,b))),rotation);
}
function twistTo(rotation,axis,toward,weight){
  const n=norm(axis),x=norm(reject(direction(rotation,[1,0,0]),n)),to=norm(reject(toward,n));
  const angle=Math.atan2(dot(cross(x,to),n),dot(x,to));
  return matMul(axisAngle(n,angle*weight),rotation);
}

// The sleeve ring at the elbow needs the half rotation about the actual
// hinge. Blending the two end matrices there would collapse its radius.
function elbowRotation(upper,lower){
  let axis=[0,0,0],trace=0;
  for(const unit of [[1,0,0],[0,1,0],[0,0,1]]){
    const u=direction(upper,unit),v=direction(lower,unit);
    axis=add(axis,cross(u,v));
    trace+=dot(u,v);
  }
  const angle=.5*Math.atan2(length(axis),trace-1);
  return matMul(axisAngle(norm(axis),angle),upper);
}

// The elbow or knee lies on a circle at the intersection of two spheres.
// 'pole' selects the anatomical bend plane rather than solving iteratively.
function hinge(start,end,upper,lower,pole){
  const path=sub(end,start),span=length(path),n=mul(path,1/span);
  const reach=.5*(span+(upper*upper-lower*lower)/span);
  const bend=Math.sqrt(Math.max(0,upper*upper-reach*reach));
  return add(add(start,mul(n,reach)),mul(norm(reject(pole,n)),bend));
}

const limbs=sides.map((side,i)=>{
  const s=i?1:-1;
  const shoulder=[18.6*s,157,0],elbow=[21*s,125,0],wrist=[21.8*s,98,2.7];
  const hip=[8*s,102,0],knee=[9*s,55,1.1],ankle=[10*s,9,0];
  const upper=sub(elbow,shoulder),fore=sub(wrist,elbow);
  const thigh=sub(knee,hip),shin=sub(ankle,knee);
  const gloveEdge=[
    ['fingers'+side,[18.2*s,84,1]],['fingers'+side,[18.5*s,82,3.2]],
    ['fingers'+side,[19*s,82,5]],['fingers'+side,[19.2*s,83,7.1]],
    ['thumb'+side,[18.1*s,88,7.7]],['hand'+side,[19.9*s,93.5,3.5]],
    ['forearm'+side,[17.7*s,102,2.4]]
  ];
  return {side,s,shoulder,elbow,wrist,upper,fore,hip,knee,ankle,thigh,shin,gloveEdge,
    a:length(upper),b:length(fore),c:length(thigh),d:length(shin)};
});

// In a full turn the supporting shoe stays fixed in world space for every
// other twelfth. The passing foot lands slightly ahead of the body's azimuth.
function turnStep(angle,side){
  const t=clamp(angle/tau)*12,i=Math.min(11,Math.floor(t)),u=t-i;
  const moving=i%2===Number(side==='R');
  const from=i<2?0:i-.5,to=i>9?12:i+1.5;
  const placed=moving?mix(from,to,smooth(0,1,u)):i===0?0:i===11?12:i+.5;
  return {yaw:(placed-t)*PI/6,lift:moving?Math.sin(PI*u)**2:0};
}

// Full travel in choreography.js for bow, forward step and pledge.
const strides={4:{R:-.38},5:{L:.96},8:{L:.39}};
function boot(p,limb,dance,turn){
  const {side,s,ankle}=limb,step=p['step'+side];
  // Filtered knee drives can overlap briefly when changing support legs.
  const tracked=clamp(p.trackedArms?.legs??0);
  const knee=p['knee'+side]-tracked*Math.min(p.kneeL,p.kneeR);
  const beat=turnStep(turn<0?turn+tau:turn,side);
  const jump=p.jump,support=p.motion===5&&s>0;
  // Derive the arc from the filtered stride, so each foot lifts before
  // travelling both on the way out and when returning to rest.
  const stride=strides[p.motion]?.[side]??p['stride'+side]??0;
  // Keep the original 2D side-step channel out of the shoes while the
  // filtered waltz pose settles, including a stop in the first half-beat.
  const turning=p.motion===6||(p.dance>0&&!stride&&p.motion!==7);
  const phase=stride?clamp(step/stride):0;
  const arc=Math.sin(PI*clamp((phase-.04)/.92))**2;
  const strideTravel=(p.motion===5?1.22:1)*stride*smooth(.065,.935,phase);
  const manualTravel=step*smooth(0,.32,Math.abs(step));
  const travel=(turning||support?0:stride?strideTravel:manualTravel)*(1-dance);
  // Keep both feet planted on the anticipation and landing of the jump.
  const fold=turning||support||p.motion===4?0:knee*(p.motion===7?jump:smooth(0,.23,knee));
  // A tracked march raises the boot with the knee. The existing ankle IK
  // still selects the knee pole and keeps the opposite sole grounded.
  const march=tracked*fold*(1-dance);
  const lift=mix(Math.max(10.5*fold,arc*(3.4+2.5*Math.abs(stride))),beat.lift*(5+2*knee),dance)+25*march;
  const rise=Math.max(0,-p.bodyY);
  const pitch=clamp(.35*p['foot'+side]+.24*rise+.3*jump+
    mix(.17*fold-.11*step*fold+.18*arc*(1-2*phase),.23*beat.lift,dance),-.36,.46);
  const yaw=beat.yaw*dance;
  const centre=transform(rotate(0,yaw),[
    ankle[0]+s*(1.4*Math.abs(travel)+2.7*dance*beat.lift),
    17*jump+lift,20*travel+(stride?0:4*fold*(1-dance))-10*jump*knee+19*march
  ]);
  // Pivot the sole on the toe or heel. Its lowest point cannot go below zero.
  const pivot=pitch>=0?17.2:-5.8,heading=yaw+s*(.18+.068*Math.abs(travel));
  const contact=add(centre,direction(rotate(0,heading),[0,0,pivot]));
  const foot=pin(rotate(pitch,heading),[ankle[0],0,pivot],contact);
  return {foot,target:transform(foot,ankle),heading,travel};
}

function lowerBody(p,bones,dance,turn){
  const shoes=limbs.map(limb=>boot(p,limb,dance,turn));
  const shift=(shoes[0].target[1]-shoes[1].target[1])*.35;
  const down=Math.max(0,p.bodyY),jump=p.jump;
  const centre=[
    p.sway*mix(8.4,3.2,dance)+3*p.bodyX+clamp(shift,-3,3),
    102+17*jump-5.6*p.bodyY-1.15*p.bow-.18*Math.abs(p.sway)-.12,
    (shoes[0].travel+shoes[1].travel)*7.45-4.8*p.bow-2.3*down
  ];
  const hipRot=rotate(.145*p.bow-.04*down,.105*p.twist,-.038*p.bodyX+.02*p.sway);
  // Lower the pelvis if a stance would require either leg to stretch.
  for(let i=0;i<2;i++){
    const {hip,c,d}=limbs[i],foot=shoes[i].target;
    const off=direction(hipRot,sub(hip,pelvis));
    const x=centre[0]+off[0]-foot[0],z=centre[2]+off[2]-foot[2];
    const height=Math.sqrt(Math.max(0,(c+d-.045)**2-x*x-z*z));
    centre[1]=Math.min(centre[1],foot[1]+height-off[1]);
  }
  bones.hips=pin(hipRot,pelvis,centre);
  for(let i=0;i<2;i++){
    const {side,hip,knee,thigh,shin,c,d}=limbs[i];
    const {foot,target,heading}=shoes[i],start=transform(bones.hips,hip);
    const yaw=rotate(0,.75*heading+.04*p.twist);
    const bend=hinge(start,target,c,d,direction(yaw,[0,0,1]));
    bones['thigh'+side]=pin(aim(yaw,thigh,sub(bend,start)),hip,start);
    bones['shin'+side]=pin(aim(yaw,shin,sub(target,bend)),knee,bend);
    bones['foot'+side]=foot;
  }
}

function upperBody(p,bones){
  const spine=pin(rotate(.49*p.bow-.016*p.breath,.328*p.twist,-.124*p.bodyX),
    [0,121,0],[0,121+.28*p.breath,.14*p.breath]);
  const chest=bones.chest=matMul(bones.hips,spine);
  // Neck protraction keeps the chin clear of the high standing collar.
  const down=Math.max(0,p.pitch),nod=p.pitch*25*PI/180;
  const neck=rotate(.34*nod,.28*p.yaw*PI/6,-.22*p.roll*PI/12,[0,162,0]);
  bones.neck=matMul(chest,neck);
  const pivot=[0,170,0];
  const lift=.74*down**3+.73*down*smooth(0,1,p.yaw*p.roll);
  const head=pin(rotate(.66*nod,.72*p.yaw*PI/6,-.78*p.roll*PI/12),
    pivot,[0,170+.62*down+lift,.61*down]);
  bones.head=matMul(bones.neck,head);
}

// Express a camera ray in a moving body frame. Ignoring translation avoids
// applying the tracked chest sway or shoulder rotation a second time.
function localRay(m,v){
  return [0,4,8].map(i=>m[i]*v[0]+m[i+1]*v[1]+m[i+2]*v[2]);
}
function trackedReach(track,limb,chest,start){
  const {side,s,upper,fore,b}=limb;
  const read=key=>norm(localRay(chest,['X','Y','Z'].map(axis=>track[key+axis+side])));
  const high=read('upper'),low=read('lower');
  const weight=clamp(track['confidence'+side]);
  if(length(high)<.01||length(low)<.01)return null;
  // Route vertical raises around the collar. When reaching across the body,
  // lead with the elbow in front of the jacket, never through the ribs.
  const lift=clamp(Math.atan2(Math.max(.082,s*high[0]),-high[1]),.08,2.84);
  const clearance=.095*smooth(.47,1.48,lift)+.29*smooth(1.74,2.81,lift)+
    .78*smooth(.06,.66,-s*high[0]);
  const swing=Math.asin(clamp(high[2],Math.min(.89,clearance),.985));
  const open=lift-Math.atan2(Math.abs(upper[0]),-upper[1]);
  const target=rotate(-swing,0,s*open);
  const elbow=add(start,direction(target,upper));
  const near=elbow[0]*s+Math.min(0,low[0]*s)*(b+12);
  const safe=mix(-.45,clamp((17.2-elbow[2])/(.88*b),-.48,.85),smooth(25,13,near));
  const z=Math.max(low[2],safe);
  const scale=Math.sqrt(Math.max(0,1-z*z))/(Math.hypot(low[0],low[1])||1);
  const ray=norm(localRay(target,[low[0]*scale,low[1]*scale,z]));
  // Rotate the forearm about its own elbow. A forward pole removes the
  // ambiguous hinge direction when an almost folded arm is seen head-on.
  const from=norm(fore),cosine=dot(from,ray);
  const pole=add(ray,[0,0,.65*smooth(-.79,-.99,cosine)]);
  const axis=cross(from,pole);
  const angle=Math.min(2.48,Math.acos(clamp(cosine,-1,1)));
  const flex=length(axis)>1e-6?axisAngle(norm(axis),angle*weight):rotate();
  return {weight,swing,open,flex};
}

function arm(p,bones,limb,duke,dance){
  const {side,s,shoulder,elbow,wrist,upper,fore,a,b}=limb;
  const oath=s<0?smooth(0,1,p.salute):0;
  const reach=p['arm'+side]*(1-oath),w=p['wrist'+side];
  const out=Math.max(0,reach),across=Math.max(0,-reach);
  const brace=.24*out+.64*oath;
  const start=add(shoulder,[0,-2.65*p['shoulder'+side]+brace,1.3*brace]);
  const parent=bones.chest;
  bones['shoulder'+side]=matMul(parent,pin(rotate(),shoulder,start));

  // Ballroom hold: the high hand receives the partner's hand, the other
  // curves inward. The duke bends his elbow more to clear the fur collar.
  const frame=dance*(1-oath)*(duke?.96:1),leap=p.jump*(1-oath);
  const offer=smooth(.2,.88,out)*(1-frame)*(1-leap);
  const swing=.38*out+.36*across+(duke?.37:.46)*p.bow-.17*leap+
    frame*(duke?.235-.215*out:.42-.18*out)+(duke?0:.18)*offer;
  const open=.37*out+.01*across+(duke?.085:0)*p.bow+(duke?.055:.4)*leap+
    frame*(duke?.35-.31*out:.61-.27*out);
  const fold=.70*out+.19*across+(duke?.495:.32)*offer+(duke?.43:.19)*leap+
    frame*((duke?1.43:1.03)*(s>0?.97:.91)-.39*out);
  const inward=frame*((s>0?.04:.50)+.18*out);
  const live=p.trackedArms?.['confidence'+side]>0?trackedReach(p.trackedArms,limb,parent,start):null;
  const weight=live?.weight??0,base=1-weight;
  let humerus=live?rotate(-mix(swing,live.swing,weight),0,s*mix(open,live.open,weight)):rotate(-swing,0,s*open);
  const flex=rotate(-fold*base,frame*.35*base,s*(.215*out-.33*across-inward)*base);
  let forearm=matMul(humerus,live?matMul(flex,live.flex):flex);
  let bend=add(start,direction(humerus,upper));
  let end=add(bend,direction(forearm,fore));
  // During an oath the wrist becomes a chest-space target.
  if(oath>0){
    const oldPole=norm(reject(sub(bend,start),norm(sub(end,start))));
    const goal=[-3.25+.36*w,142.6+.6*w,(duke?17.65:20.3)+.34*w*w];
    // The wrist initially travels forward, then up, keeping the elbow out
    // of the mantle. An already lifted arm needs a shallower swing.
    const dip=8.6*(1-oath)**4*(1-smooth(.1,.7,p.bow+across+out));
    end=add(lerp(end,goal,oath),mul([-3.3,-2.8-dip,12.5],Math.sin(oath*PI)));
    const plane=lerp(oldPole,[-.72,-.72,.13],smooth(0,.43,oath));
    bend=hinge(start,end,a,b,plane);
    humerus=aim(humerus,upper,sub(bend,start));
    forearm=aim(forearm,fore,sub(end,bend));
  }
  const line=norm(sub(end,bend));
  const supination=-s*((.79*out+.27*across+.17*w+frame*(.18-.41*out)+.76*offer)*base+
    weight*(.82*smooth(.05,.96,line[1])+.14*w))*(1-oath);
  forearm=matMul(axisAngle(line,supination),forearm);
  // Aim the hand at the chest through the thumb-up quadrant. A moving
  // reference stays clear of the forearm axis as it points at the camera.
  const toward=[1-smooth(.39,.93,oath),0,-oath];
  if(oath>0)forearm=twistTo(forearm,line,toward,oath);
  const palm=rotate(-.24*w-.24*out*base,s*(.39*out+.33*w)*base,s*(.19*w-.06*across+.21*w*weight));
  let hand=matMul(forearm,palm);
  if(oath>0){
    const rest=[0,-17,2.3],point=[15.2,8+.6*w,duke?-1.9:-3.9];
    const target=lerp(direction(hand,rest),point,oath);
    hand=twistTo(aim(hand,rest,target),target,toward,oath);
  }
  bones['upperArm'+side]=matMul(parent,pin(humerus,shoulder,start));
  bones['elbow'+side]=matMul(parent,pin(elbowRotation(humerus,forearm),elbow,bend));
  bones['forearm'+side]=matMul(parent,pin(forearm,elbow,bend));
  const glove=bones['hand'+side]=matMul(parent,pin(hand,wrist,end));
  const curl=clamp(.13+.23*across-.12*out+.27*w,0,.67)*(1-.88*oath);
  bones['fingers'+side]=matMul(glove,rotate(0,0,-s*curl,[21.8*s,90.5,4]));
  bones['thumb'+side]=matMul(glove,rotate(0,-s*(.12*oath+.65*curl),0,[21*s,95,6.4]));
  clearThigh(bones,limb,transform(parent,start));
}

// Test the glove against the near arc of the trouser leg in the thigh's
// rotating frame. Deflect the arm at its shoulder to preserve every joint.
function clearThigh(bones,{side,s,gloveEdge},pivot){
  const thigh=bones['thigh'+side],hip=transform(thigh,[s*8,101,.65]);
  const dx=direction(thigh,[s,0,0]),dy=direction(thigh,[0,1,0]),dz=direction(thigh,[0,0,1]);
  let roll=0;
  for(const [key,point] of gloveEdge){
    const delta=sub(transform(bones[key],point),hip);
    const near=8.58-.053*(dot(delta,dz)**2+Math.max(0,dot(delta,dy))**2);
    // Effective lever arm is slightly shorter than the straight reach.
    roll=Math.max(roll,(near-dot(delta,dx))/(144-point[1]));
  }
  if(roll<=0)return;
  const correction=pin(axisAngle(direction(bones.chest,[0,0,1]),s*roll),pivot,pivot);
  for(const key of ['upperArm','elbow','forearm','hand','fingers','thumb'])
    bones[key+side]=matMul(correction,bones[key+side]);
}

function accessories(p,bones,duke){
  const chest=bones.chest,wind=p.wind;
  const clasp=[0,duke?157.6:157.8,duke?9.25:9.9];
  bones.clasp=matMul(chest,rotate(-.05*Math.abs(p.brooch),.11*p.brooch,.14*p.brooch,clasp));
  bones.pendant=matMul(bones.clasp,rotate(-.27*p.bow-.1*wind,0,.27*p.jewel+.1*p.bodyX,[0,155,10]));
  for(const {s,side} of limbs){
    const anchor=[s*13.4,154,duke?11.2:10];
    const strand=p['chain'+side];
    const chain=rotate(-.12*p.bow-.024*wind,0,.078*p.chain,anchor);
    chain[13]+=.81*strand;
    chain[14]+=.19*Math.abs(strand);
    bones['chain'+side]=matMul(chest,chain);
    bones['tassel'+side]=matMul(chest,rotate(-.33*p.bow-.15*wind,0,.31*p['jewel'+side]+.06*p.chain,anchor));
  }

  // Cape articulation decouples the heavy hem from the spine as the actor
  // leans. Fine ripples are added on the GPU after these three fabric bands.
  const cape=p.cape,root=transform(bones.hips,pelvis);
  const high=add(transform(chest,[0,132,0]),[.8*cape,.22*wind,-.9*wind]);
  bones.capeTop=pin(rotate(.41*p.bow,.36*p.twist+.023*cape,-.097*p.bodyX),[0,132,0],high);
  const middle=add(root,[3.6*cape+wind,-14+wind,-2.6*p.bow-4.1*wind-1.4*Math.abs(cape)]);
  bones.capeMid=pin(rotate(.06*p.bow,.122*p.twist+.07*cape,.015*cape),[0,88,0],middle);
  const bottom=add(root,[10*cape+3.6*wind,-76+3.7*wind+1.7*Math.abs(cape),-10*wind-4.6*Math.abs(cape)]);
  bones.capeHem=pin(rotate(.027*wind,.15*cape-.06*p.twist,.045*cape),[0,26,0],bottom);
}

export function pose3D(p,duke){
  const turn=p.turn??0,at=p.motionTime??0;
  const dance=p.dance??(p.motion===6?smooth(0,.85,at)*smooth(6.6,5.75,at):0);
  /** @type {Record<string, Float32Array|number[]>} */
  const bones={};
  lowerBody(p,bones,dance,turn);
  upperBody(p,bones);
  for(const limb of limbs)arm(p,bones,limb,duke,dance);
  accessories(p,bones,duke);
  if(turn){
    const world=rotate(0,turn);
    for(const key in bones)bones[key]=matMul(world,bones[key]);
  }
  return bones;
}
