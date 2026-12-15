import {clamp, mix, smooth, norm, sub, dot} from './royal/math.js';

const valid=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y);
const dead=(x,band)=>Math.sign(x)*Math.max(0,Math.abs(x)-band);
const centre=(a,b)=>a.map((v,i)=>(v+b[i])*.5);
const magnitude=v=>Math.hypot(...v);

// PoseLandmarker can extrapolate wrists and legs well outside a webcam crop.
// Fade at the frame edges as well as at low detector confidence.
function quality(p){
  if(!valid(p))return 0;
  const visibility=Math.min(p.visibility??1,p.presence??1);
  if(!Number.isFinite(visibility))return 0;
  const edge=Math.min(p.x,1-p.x,p.y,1-p.y);
  return smooth(.36,.78,visibility)*smooth(-.015,.028,edge);
}

// Camera X is measured in image widths, Y in heights. Mesh space has +Y up
// and +Z toward the viewer. Use screen bearings for a close mirror match,
// with depth from the metric skeleton when available.
export function bodyDrive(landmarks,worldLandmarks,aspect=4/3,mirror=true){
  if(!landmarks)return null;
  if(!(aspect>0&&Number.isFinite(aspect)))aspect=4/3;
  const sign=mirror?-1:1;
  const left=mirror?11:12,right=mirror?12:11;
  const sides=[{side:'L',s:-1,i:left},{side:'R',s:1,i:right}];
  const point=i=>{
    const p=landmarks[i];
    return valid(p)?[(p.x-.5)*sign*aspect,-p.y,Number.isFinite(p.z)?-p.z*aspect:0]:[0,0,0];
  };
  const world=i=>{
    const p=worldLandmarks?.[i];
    return valid(p)&&Number.isFinite(p.z)?[sign*p.x,-p.y,-p.z]:null;
  };
  const confidence=(...ids)=>Math.min(...ids.map(i=>quality(landmarks[i])));
  const torso=confidence(left,right);
  if(!torso)return null;
  const a=point(left),b=point(right),span=Math.hypot(b[0]-a[0],b[1]-a[1]);
  if(span<.045||b[0]<=a[0])return null;

  function segment(i,j){
    const pixel=sub(point(j),point(i)),start=world(i),end=world(j);
    const metric=start&&end?sub(end,start):null;
    const depth=metric&&magnitude(metric)>.015?norm(metric)[2]:norm([pixel[0],pixel[1],.69*pixel[2]])[2];
    const z=clamp(dead(depth,.038)/.962,-1,1);
    const projected=Math.hypot(pixel[0],pixel[1]);
    const scale=Math.sqrt(1-z*z)/(projected||1);
    // Near end-on foreshortening can be real. Coincident 2D detections
    // without corroborating depth must never become a default raised arm.
    const score=confidence(i,j)*smooth(.035,.17,Math.max(projected/span,Math.abs(z)*.5));
    return {dir:[pixel[0]*scale,pixel[1]*scale,z],score};
  }

  const shoulders=centre(a,b),hips=centre(point(left+12),point(right+12));
  const hipsSeen=confidence(left+12,right+12)*smooth(.24,.78,(shoulders[1]-hips[1])/span);
  const rise=Math.max(.7*span,shoulders[1]-hips[1]);
  const slope=(a[1]-b[1])/span;
  const lean=mix(slope,(shoulders[0]-hips[0])/rise,.72*hipsSeen);
  const facing=segment(left,right).dir;
  const forward=(segment(left+12,left).dir[2]+segment(right+12,right).dir[2])*.5;
  const offset={
    bodyX:torso*clamp(dead(lean,.022)*5.4,-1,1),
    bodyY:0,
    sway:torso*clamp(dead(mix(shoulders[0],hips[0],hipsSeen)/span,.085)*1.48,-1,1),
    twist:torso*clamp(-dead(facing[2],.046)*2.65,-1,1),
    bow:torso*hipsSeen*clamp((forward-.125)*2.16)
  };
  const arms={legs:0};
  const knees=[];
  for(const {side,s,i} of sides){
    const upper=segment(i,i+2),lower=segment(i+2,i+4);
    const weight=Math.min(torso,upper.score,lower.score);
    arms['confidence'+side]=weight;
    for(const [k,axis] of ['X','Y','Z'].entries()){
      arms['upper'+axis+side]=upper.dir[k]*weight;
      arms['lower'+axis+side]=lower.dir[k]*weight;
    }
    const outward=Math.atan2(Math.max(0,s*upper.dir[0]),-upper.dir[1]);
    const raised=Math.max(smooth(.18,1.94,outward),.79*smooth(-1.13,.21,(point(i+4)[1]-point(i)[1])/span));
    offset['arm'+side]=weight*raised;
    offset['shoulder'+side]=clamp(s*torso*dead(slope-.73*lean,.018)*4.8-.63*weight*raised,-1,1);

    const fingers=segment(i+4,i+8);
    const cross=lower.dir[0]*fingers.dir[1]-lower.dir[1]*fingers.dir[0];
    // A fingertip behind the wrist often belongs to a folded or occluded
    // hand. Avoid a +/- pi switch when it crosses the forearm in projection.
    const aligned=smooth(-.18,.42,dot(lower.dir,fingers.dir));
    offset['wrist'+side]=weight*fingers.score*aligned*clamp(dead(cross,.08)*2.26*s,-1,1);

    const hip=i+12,knee=i+14,ankle=i+16;
    const thigh=segment(hip,knee),leg=segment(hip,ankle),foot=segment(i+18,i+20);
    const visible=Math.min(torso,hipsSeen,thigh.score);
    const shortening=1-(point(hip)[1]-point(knee)[1])/(.79*rise);
    const fold=Math.max(smooth(.12,.84,shortening),smooth(.24,.91,thigh.dir[2]));
    knees.push(visible*fold);
    arms.legs=Math.max(arms.legs,visible);
    offset['step'+side]=Math.min(visible,leg.score)*clamp(dead(leg.dir[2],.092)*3.9,-1,1);
    offset['foot'+side]=Math.min(visible,leg.score,foot.score)*clamp(-dead(foot.dir[1],.18)*1.8,-1,1);
  }
  // Bilateral compression is a crouch. Only a raised knee unloads its boot.
  offset.bodyY=Math.min(...knees);
  const feet=confidence(left+16,right+16);
  const height=(point(left+16)[1]-point(right+16)[1])/rise;
  offset.kneeL=clamp(knees[0]-knees[1])*mix(1,smooth(.024,.22,height),feet);
  offset.kneeR=clamp(knees[1]-knees[0])*mix(1,smooth(.024,.22,-height),feet);
  return {offset,arms};
}
