import {bodyDrive} from './body-track.js';
import {clamp,mix,smooth} from './royal/math.js';

const degree=Math.PI/180;
const signed=v=>clamp(v,-1,1);
const dead=(v,width)=>Math.sign(v)*Math.max(0,Math.abs(v)-width);
const valid=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y);

// Project into an eye-aligned frame. Landmarks are used only during this
// call. Distances and angles in the result are independent of camera zoom.
function geometry(points,aspect){
  if(!points)return null;
  const point=i=>valid(points[i])?[points[i].x*aspect,points[i].y]:null;
  const mid=(a,b)=>a&&b?[(a[0]+b[0])/2,(a[1]+b[1])/2]:null;
  const outerA=point(33),outerB=point(263);
  const a=mid(outerA,point(133))??outerA,b=mid(outerB,point(362))??outerB;
  if(!a||!b||b[0]<=a[0])return null;
  const centre=mid(a,b),dx=b[0]-a[0],dy=b[1]-a[1],size=dx*dx+dy*dy;
  if(size<1e-5)return null;
  const at=i=>{
    const p=point(i);
    if(!p)return null;
    const x=p[0]-centre[0],y=p[1]-centre[1];
    return [(x*dx+y*dy)/size,(y*dx-x*dy)/size];
  };
  function depthAngle(i,j){
    if(!Number.isFinite(points[i]?.z)||!Number.isFinite(points[j]?.z)||!point(i)||!point(j))return null;
    const delta=(points[j].z-points[i].z)*aspect;
    const l=point(i),r=point(j);
    const span=Math.hypot(l[0]-r[0],l[1]-r[1]);
    return span>.001&&Math.abs(delta)>.008*span?Math.atan2(delta,span):null;
  }
  const nose=at(1)??at(4),corners=mid(at(61),at(291));
  const yaw=nose?Math.atan2(nose[0],.45):0;
  const pitch=nose&&corners?.[1]>.2?Math.atan2(nose[1]/corners[1]-.54,.38):0;
  const measured={
    yaw:mix(yaw,depthAngle(33,263)??yaw,.73),
    pitch:mix(pitch,depthAngle(10,152)??pitch,.34),
    roll:Math.atan2(dy,dx),mouth:0,smile:0,lookX:0,lookY:0,browAngle:0
  };
  let gaze=0;
  for(const [side,inner,outer,top,bottom,iris,brow,inside,outside] of [
    ['L',362,263,386,374,473,334,336,300],
    ['R',133,33,159,145,468,105,107,70]
  ]){
    const l=at(inner),r=at(outer),u=at(top),d=at(bottom),p=at(iris);
    if(!l||!r)continue;
    const width=Math.abs(l[0]-r[0]),eye=mid(l,r);
    if(width<.08)continue;
    if(u&&d){
      const gap=Math.max(0,d[1]-u[1])/width;
      measured['eye'+side]=smooth(.044,.225,gap)-1+.32*smooth(.34,.50,gap);
      if(p&&gap>.12&&Math.abs(p[0]-eye[0])<width*.43){
        measured.lookX+=(p[0]-eye[0])/width*6.3;
        measured.lookY+=(p[1]-(u[1]+d[1])*.5)/width*8.3;
        gaze++;
      }
    }
    if(at(brow))measured['brow'+side]=signed((.49-(eye[1]-at(brow)[1])/width)*2.52);
    if(at(inside)&&at(outside))measured.browAngle+=(at(inside)[1]-at(outside)[1])/width*1.25;
  }
  if(gaze){measured.lookX/=gaze;measured.lookY/=gaze}
  if(corners&&at(13)&&at(14)){
    const width=Math.max(.18,at(291)[0]-at(61)[0]);
    const gap=Math.max(0,at(14)[1]-at(13)[1])/width;
    measured.mouth=clamp((gap-.022)*2.03);
    const curve=(mid(at(13),at(14))[1]-corners[1])/width-.22*gap;
    measured.smile=signed(dead(curve,.018)*6.2);
  }
  return measured;
}

// Keep anatomical left and right here. Mirroring is done after calibration,
// so switching the preview never changes the actor's neutral expression.
function faceDrive(face,aspect){
  const geo=geometry(face?.faceLandmarks?.[0],aspect);
  const m=face?.facialTransformationMatrixes?.[0]?.data;
  const matrix=m?.length>=11&&[m[1],m[5],m[8],m[9],m[10]].every(Number.isFinite)&&Math.hypot(m[8],m[9],m[10])>.1;
  const scores=Object.create(null);
  for(const {categoryName,score} of face?.faceBlendshapes?.[0]?.categories??[]){
    if(categoryName&&Number.isFinite(score))scores[categoryName]=clamp(score);
  }
  if(!geo&&!matrix&&!Object.keys(scores).length)return null;
  const get=key=>scores[key]??0;
  const mean=key=>(get(key+'Left')+get(key+'Right'))*.5;
  const names=Object.keys(scores);
  const has=prefix=>names.some(key=>key.startsWith(prefix));
  const raw={
    yaw:matrix?Math.atan2(m[8],m[10]):geo?.yaw??0,
    pitch:matrix?Math.asin(signed(-m[9]/Math.hypot(m[8],m[9],m[10])))-2*degree:geo?.pitch??0,
    roll:matrix?-Math.atan2(m[1],m[5]):geo?.roll??0
  };
  const inner=get('browInnerUp');
  for(const name of ['Left','Right']){
    const side=name[0],blink=scores['eyeBlink'+name];
    const wide=get('eyeWide'+name),squint=get('eyeSquint'+name);
    const closed=smooth(.085,.72,blink??0);
    raw['eye'+side]=blink===undefined?(geo?.['eye'+side]??0):
      clamp(-closed+(1-closed)*(.38*wide-.21*squint),-1,.35);
    raw['brow'+side]=has('brow')?
      signed(get('browDown'+name)*1.18-get('browOuterUp'+name)*.85-.74*inner):geo?.['brow'+side]??0;
  }
  raw.browAngle=has('brow') ? .72*mean('browDown')+.48*mean('browOuterUp')-1.13*inner : geo?.browAngle??0;
  const gazeX=get('eyeLookOutLeft')+get('eyeLookInRight')-get('eyeLookInLeft')-get('eyeLookOutRight');
  const gazeY=mean('eyeLookDown')-mean('eyeLookUp');
  raw.lookX=has('eyeLook')?gazeX*.93:geo?.lookX??0;
  raw.lookY=has('eyeLook')?gazeY*1.88:geo?.lookY??0;
  raw.mouth=scores.jawOpen==null?geo?.mouth??0:clamp((get('jawOpen')-.36*get('mouthClose')-.018)*1.76);
  // Puckering moves the corners together independently of the jaw.
  // Use the stronger rounding cue, as a funnel often also drives pucker.
  raw.round=signed(Math.max(1.19*get('mouthPucker'),1.33*get('mouthFunnel'))-1.57*mean('mouthStretch'));
  raw.smile=has('mouthSmile')||has('mouthFrown')?
    signed(mean('mouthSmile')*1.3-mean('mouthFrown')*1.66-.17*get('mouthPucker')):geo?.smile??0;
  return raw;
}

function expression(raw,reference,mirror,body){
  const delta=key=>raw[key]-(reference[key]??0);
  const sign=mirror?-1:1;
  // The head is parented to the chest. Subtract its rotation from the
  // observed world-space angle to avoid counting a lean or bow twice.
  const out={
    yaw:signed(sign*dead(delta('yaw'),degree)/(30*degree)-.82*(body.twist??0)),
    pitch:signed(dead(delta('pitch'),2.2*degree)/(25*degree)-1.42*(body.bow??0)+.09*(body.bodyY??0)),
    roll:signed(sign*dead(delta('roll'),.8*degree)/(15*degree)-.62*(body.bodyX??0)+.076*(body.sway??0)),
    lookX:signed(sign*dead(delta('lookX'),.058)),lookY:signed(dead(delta('lookY'),.065)),
    browAngle:signed(dead(delta('browAngle'),.047)),mouth:clamp(delta('mouth')),
    smile:signed(dead(delta('smile'),.036)),round:signed(dead(delta('round'),.068))
  };
  for(const side of ['L','R']){
    const from=mirror?side:side==='L'?'R':'L';
    out['eye'+side]=clamp(delta('eye'+from),-1,.35);
    out['brow'+side]=signed(dead(delta('brow'+from),.052));
  }
  return out;
}

function ease(state,target,dt,rate){
  for(const k in target)state[k]??=0;
  for(const k in state){
    const speed=!target?10:(k==='mouth'||k==='round')?54:k==='eyeL'||k==='eyeR'?59:rate;
    const next=mix(state[k],target?.[k]??0,1-Math.exp(-speed*dt));
    state[k]=Math.abs(next)<.0001?0:next;
  }
}

export function createTracking(){
  let active,mirror,time,face,body,faceUntil,bodyUntil,held,restFace,restBody,bodyMirror;
  let faceValues,bodyValues,armValues,waitFace,waitBody;
  function reset(){
    active=false;mirror=true;time=faceUntil=bodyUntil=-Infinity;
    waitFace=waitBody=false;
    face=body=null;held={eyeL:-Infinity,eyeR:-Infinity};
    faceValues={};bodyValues={};armValues={};restFace={};restBody={};bodyMirror=true;
  }
  reset();
  function reference(){
    if(waitFace&&face&&time<=faceUntil){
      restFace={...face};
      // A blink, broad grin or spoken syllable is not a neutral bias.
      for(const k of ['eyeL','eyeR','mouth'])if(Math.abs(restFace[k])>.16)restFace[k]=0;
      for(const k of ['browL','browR','browAngle','smile','round'])if(Math.abs(restFace[k])>.45)restFace[k]=0;
      waitFace=false;
    }
    if(waitBody&&body&&time<=bodyUntil){
      bodyMirror=mirror;
      for(const k of ['bodyX','bodyY','twist','sway','bow'])restBody[k]=body.offset[k];
      waitBody=false;
    }
  }
  function calibrate(){
    waitFace=waitBody=true;
    reference();
  }
  function input(frame){
    if(!Number.isFinite(frame?.now))return;
    active=true;mirror=frame.mirror!==false;time=frame.now;
    const aspect=frame.aspect>0&&Number.isFinite(frame.aspect)?frame.aspect:4/3;
    // Undefined is an unsampled detector in the alternating CPU fallback.
    // An explicit empty result starts a short grace period for a missed frame.
    if(frame.face!==undefined){
      const raw=faceDrive(frame.face,aspect);
      if(raw){
        face=raw;faceUntil=time+580;
        for(const k of ['eyeL','eyeR'])if(raw[k]<-.79)held[k]=time+145;
      }else faceUntil=Math.min(faceUntil,time+85);
    }
    if(frame.pose!==undefined){
      const raw=bodyDrive(frame.pose?.landmarks?.[0],frame.pose?.worldLandmarks?.[0],aspect,mirror);
      if(raw){body=raw;bodyUntil=time+580}
      else bodyUntil=Math.min(bodyUntil,time+110);
    }
    if(waitFace||waitBody)reference();
  }
  function sample(now,dt,strength=1){
    if(!active)return null;
    time=now;dt=clamp(Number.isFinite(dt)?dt:1/60,0,.5);
    const liveBody=body&&now<=bodyUntil,faceValid=!!face&&now<=faceUntil;
    const posture=liveBody?{...body.offset}:null;
    if(posture)for(const k in restBody){
      const flip=mirror!==bodyMirror&&['bodyX','sway','twist'].includes(k);
      posture[k]=signed(posture[k]+(flip?1:-1)*restBody[k]);
    }
    ease(bodyValues,posture,dt,26);
    ease(armValues,liveBody?body.arms:null,dt,19);
    const goal=faceValid?expression(face,restFace,mirror,bodyValues):null;
    if(goal)for(const side of ['L','R']){
      const from=mirror?side:side==='L'?'R':'L';
      if(now<held['eye'+from])goal['eye'+side]=-1;
    }
    // Amplify offsets from the calibrated expression. Keep the original
    // gaze, head angle and body scale even at zero expression strength.
    if(goal&&strength!==1){
      const gain=Number.isFinite(strength)?clamp(strength,0,2):1;
      for(const k of ['eyeL','eyeR'])goal[k]=clamp(gain*goal[k],-1,.35);
      for(const k of ['smile','round','browL','browR','browAngle'])goal[k]=signed(gain*goal[k]);
      goal.mouth=clamp(gain*goal.mouth);
    }
    ease(faceValues,goal,dt,32);
    return {offset:{...bodyValues,...faceValues},arms:{...armValues},faceValid};
  }
  return {input,sample,calibrate,reset};
}
