import {restingLash} from './ink.js';
import {thread,fitCord} from './links.js';
import {smooth,clamp,mix} from './math.js';

// Bones are elements of SE(2). A 2x2 matrix, a scale, a mesh or a shear
// cannot be supplied by an expression. Every pivot stays in the art plane.
const {sin,cos,hypot,atan2,min,max,acos,abs}=Math;
const angle=(a,b)=>atan2(b[1]-a[1],b[0]-a[0]);
const length=(a,b)=>hypot(b[0]-a[0],b[1]-a[1]);
export const move=(x,y)=>[1,0,x,y];
export const point=([a,b,x,y],u,v)=>[x+a*u-b*v,y+b*u+a*v];
export const inverse=([a,b,x,y],u,v)=>[a*(u-x)+b*(v-y),a*(v-y)-b*(u-x)];
export const turn=(x,y,t,dx=0,dy=0)=>{
 const a=cos(t),b=sin(t);
 return [a,b,x+dx-x*a+y*b,y+dy-x*b-y*a];
};
const composeTransform=([a,b,x,y],[c,d,u,v])=>[a*c-b*d,b*c+a*d,x+a*u-b*v,y+b*u+a*v];
const attach=(anchor,pos,angle)=>turn(...anchor,angle,pos[0]-anchor[0],pos[1]-anchor[1]);
const bend=(a,x,y,v,dx=0,dy=0)=>composeTransform(a,turn(x,y,v,dx,dy));
const tilt=t=>atan2(t[1],t[0]);
const sides=['L','R'];
const minus=s=>s==='L'?-1:1;
export const portraitPoint=({portrait:[r,ox,x0,oy]},x,y)=>[ox+(x-x0)*r,oy+y*r];

// Keep the foot in contact with the floor from heel strike through toe-off.
// The hidden hip socket absorbs a small amount of projected depth. There is
// no scaling on either segment and a planted boot never slides with the hip.
function legs(model,bones,p,lift){
 const toes={};
 for(const s of sides){
   const side=minus(s),knee=p['knee'+s],step=p['step'+s],foot=p['foot'+s],heel=p['heel'+s]||0;
   const {hip:H,knee:K,ankle:A,toe:T}=model.joints[s];
   const H1=point(bones.pelvis,...H),L1=length(H,K),L2=length(K,A);
   const toeTip=side*(.195*foot+.203*heel-.126*knee-.095*p.jump);
   const local=turn(...A,toeTip);
   const heelPoint=[A[0]-side*17,T[1]-5];
   const toeLocal=point(local,...T),heelLocal=point(local,...heelPoint);
   const tipY=max(toeLocal[1],heelLocal[1])-T[1];
   const pivot=mix(T[0]-toeLocal[0],heelPoint[0]-heelLocal[0],smooth(.01,.104,-toeTip*side));
   const dx=A[0]+side*step*79+pivot-H1[0];
   const floor=A[1]-lift-knee*(60-16*p.jump)-tipY;
   const reach=Math.sqrt(max(1,(L1+L2)**2-dx*dx));
   const compression=floor-H1[1]-reach;
   // Separate knee flexion from the lift of the whole figure. A shallow bend
   // only needs a few pixels of actual shortening in front projection.
   const fold=smooth(.01,.84,knee);
   const spare=max(0,-compression);
   H1[1]+=compression>=0?compression:-min(54,spare*(.92-.22*fold));
   const dy=min(reach,floor-H1[1]);
   const span=hypot(dx,dy),theta=atan2(dy,dx);
   const part=acos(clamp((L1*L1+span*span-L2*L2)/(2*L1*span),-1,1));
   const direction=theta-side*part;
   const kneePoint=[H1[0]+L1*cos(direction),H1[1]+L1*sin(direction)];
   const anklePoint=[H1[0]+dx,H1[1]+dy];
   bones['thigh'+s]=attach(H,H1,direction-angle(H,K));
   bones['shin'+s]=attach(K,kneePoint,angle(kneePoint,anklePoint)-angle(K,A));
   bones['foot'+s]=attach(A,anklePoint,toeTip);
   const toe=point(bones['foot'+s],...T),back=point(bones['foot'+s],...heelPoint);
   toes[s]={toe,weight:clamp(1-(T[1]-max(toe[1],back[1]))/45),heel:back};
 }
 return toes;
}

function trackedAngles(p,s,aim,lower){
 const m=p.trackedArms;
 if(!m)return [aim,lower];
 const side=minus(s);
 const direction=(bone,base,low,high)=>{
   const x=side*m[bone+'X'+s],y=-m[bone+'Y'+s];
   if(!Number.isFinite(x+y))return base;
   const reliability=smooth(.055,.39,hypot(x,y))*clamp(m['confidence'+s]||0);
   let t=atan2(x,y);
   if(t<-2.24&&bone==='upper')t+=Math.PI*2;
   const delta=atan2(sin(t-base),cos(t-base));
   return clamp(base+reliability*delta,low,high);
 };
 const a=direction('upper',aim,-.24,1.52);
 return [a,direction('lower',lower,max(-1.97,a-2.47),min(2.76,a+1.38))];
}
function arms(model,bones,p){
 const chest=bones.chest;
 for(const s of sides){
   const sign=minus(s),arm=p['arm'+s],shoulder=p['shoulder'+s],wrist=p['wrist'+s],fold=p['elbow'+s]||0;
   const {shoulder:joint,elbow,wrist:hand}=model.joints[s];
   const a=s==='L'?smooth(.02,1,p.salute):0;
   const extend=s==='R'?smooth(.02,1,p.invite):0;
   const ar=arm>=0?.81*arm:.235*arm;
   const active=max(a,extend);
   const upperRest=sign*(Math.PI*.5-angle(joint,elbow));
   const foreRest=sign*(Math.PI*.5-angle(elbow,hand));
   // A bent arm describes a rounded arc, leading with the elbow. The wrist
   // turns inward later than the shoulder, as the glove starts to open.
   const reach=ar+.108*shoulder-sign*.017*p.twist;
   let upper=mix(upperRest+reach,upperRest+.151+.22*ar+.057*shoulder,a);
   upper=mix(upper,upperRest+.417+.58*ar+.10*shoulder,extend);
   upper+=.16*sin(active*Math.PI);
   let low=foreRest+.68*ar-.13*wrist-1.39*fold;
   low=mix(low,-2.239+.074*p.bow+.068*wrist+.06*fold,a);
   low=mix(low,-1.57-.182*fold-.183*wrist+.22*arm,extend);
   const wave=s==='R'?smooth(0,.98,p.wave||0)*(1-extend):0;
   if(wave){
     // Carry the palm on an arc. Multiplying eased elbow and palm curves
     // used to concentrate almost all of the lift in five frames.
     const lifted=clamp(-fold);
     const arc=clamp(.56*p.wave+.44*lifted)*smooth(0,.23,lifted)*smooth(0,.27,p.wave);
     upper=mix(upper,.829+.046*wrist,arc);
     const turn=2.953+.11*wrist;
     low=mix(low,mix(foreRest+.14*ar,turn,arc),smooth(0,.31,arc));
   }
   [upper,low]=trackedAngles(p,s,upper,low);
   if(p.reach?.side===s){
     const target=inverse(chest,p.reach.x,p.reach.y);
     const x=sign*(target[0]-joint[0])-shoulder*5-arm*3.2;
     const y=target[1]-joint[1]+shoulder*14+4*p.breath+a*11+extend*11;
     const b=length(joint,elbow),c=length(elbow,hand);
     const r=clamp(hypot(x,y),abs(b-c)+44,b+c-.001);
     const aim=atan2(x,y),swing=acos(clamp((b*b+r*r-c*c)/(2*b*r),-1,1));
     const turn=acos(clamp((c*c+r*r-b*b)/(2*c*r),-1,1));
     // The elbow pole crosses a straightened arm continuously as the
     // target rises to the outside, without flipping at a quadrant boundary.
     const branch=1-2*smooth(.81,1.59,aim);
     const reachUpper=clamp(aim+branch*swing,-.255,1.52);
     const reachLow=clamp(aim-branch*turn,reachUpper-2.52,reachUpper+1.68);
     upper=mix(upper,reachUpper,p.reach.weight);
     low=mix(low,reachLow,p.reach.weight);
   }
   low=clamp(low,upper-2.59,upper+1.58+wave*.89);
   const u=-sign*(upper-upperRest);
   const bone=bend(chest,...joint,u,sign*(shoulder*5+arm*3.2),-shoulder*14-4*p.breath-a*11-extend*11);
   const currElbow=point(bone,...elbow);
   const direction=tilt(chest)+Math.PI*.5-sign*low;
   const fore=attach(elbow,currElbow,direction-angle(elbow,hand));
   bones['upper'+s]=bone;
   bones['fore'+s]=fore;
   bones['hand'+s]=bend(fore,...hand,-sign*(wrist*.36+.109*arm+.09*fold)*(1-.74*active));
   if(s==='R'&&model.joints.offer){
     bones.waveHand=bend(fore,...hand,Math.PI-.163*wave-.405*wrist);
     bones.offer=attach(elbow,currElbow,direction-angle(elbow,model.joints.offer));
     bones.offerHand=bend(bones.offer,...model.joints.offer,.19*wrist-.174*extend-.064*fold);
   }
   if(s==='L'){
     bones.oath=attach(elbow,currElbow,direction-angle(elbow,model.joints.palm));
     bones.oathHand=bend(bones.oath,...model.joints.palm,.217*wrist+.184*a);
   }
 }
}
export function trunk(model,p){
 const cx=model.center,hip=model.hip,lift=p.jump*141;
 const dx=p.sway*76+p.twist*5+(p.stepR-p.stepL)*7;
 const dy=-lift+max(-15,p.bodyY*33)+p.bow*21+min(p.kneeL,p.kneeR)*19;
 const pelvis=turn(cx,hip,.029*p.sway-.027*p.twist+.019*(p.kneeR-p.kneeL),dx,dy);
 const chest=bend(pelvis,cx,hip,.114*p.bodyX+.048*p.twist-.034*p.bow,p.twist*9-3*p.bow,-3.5*p.breath+p.bow*3);
 const cape=bend(chest,cx,300,-tilt(chest)*.8+p.cape*.031-p.wind*.021);
 const head=bend(chest,...model.joints.neck,.222*p.roll+.028*p.yaw-.025*p.bow,
    p.yaw*10+p.twist*3,-p.breath*1.4+p.pitch*9+11*p.bow);
 const waist=bend(pelvis,cx,hip,.52*(tilt(chest)-tilt(pelvis)),p.twist*3.8,-p.breath*1.25);
 return {pelvis,chest,cape,head,waist};
}

function pins(model,p){
 const out={};
 for(const s of sides){
   const sign=minus(s),shoulder=p['shoulder'+s],arm=p['arm'+s];
   const rise=shoulder*7+max(0,arm)*4+1.3*p.breath+(s==='L'?p.salute:p.invite)*3.5;
   out[s]=turn(...model.stones[s],.038*p['chain'+s]-.021*sign*arm,sign*2.4*shoulder,-rise);
   out['pad'+s]=turn(...model.stones[s],-sign*(.078*arm+.043*shoulder),sign*3*shoulder,-rise*1.22);
 }
 return out;
}
function cords(model,bones,joints,p){
 const chest=bones.chest;
 const angles=p.dynamics?.strings;
 const pin=([x,y])=>{
   if(abs(x-model.center)<45)return [x,y];
   return point(joints[x<model.center?'L':'R'],x,y);
 };
 return model.cords.map((cord,i)=>{
   const {depth,side,bias,spans,hang}=cord;
   const start=pin(cord.start),end=pin(cord.end);
   const q=side==='C'?p.chain:p['chain'+side],amp=(q+.37*p.chain)*.78;
   const {swing=0,flex=0,lift=0,kick=0,down=0}=angles?.[i]||{};
   if(hang){
     const a=-(.31*p['jewel'+side]+.094*p.wind+.14*amp)-tilt(chest)*.84+.29*swing-.23*kick;
     const tip=point(turn(...start,a),...end);
     return thread(start,tip,0,bias+q*2+3.8*flex+kick*2.2,spans,flex*1.25,down*1.8).points;
   }
   const span=depth*.065+3.8;
   const lean=bias+span*(amp+.91*swing+kick*.8)+.41*i*p.wind+depth*tilt(chest)*.41;
   return fitCord(cord,start,end,lean,span*(.19*flex+.068*down),span*(.31*lift+.15*down));
 });
}
export function solve(model,p){
 const bones=trunk(model,p);
 const toes=legs(model,bones,p,p.jump*141);
 arms(model,bones,p);
 const mounts=pins(model,p);
 return {bones,toes,mounts,wires:cords(model,bones,mounts,p)};
}

export function animate(layer,model,state,p){
 const {bones,wires,mounts}=state;
 const {id,side:s,mode,cx:x,cy:y,index:i=0,phase=0,zone,order=0,ink}=layer;
 const sign=minus(s);
 let basis=bones[layer.bone],alpha=1,tx=0,ty=0,r=0;
 const t=p.time,wind=p.wind,duke=model.key==='duke';
 // Swap the complete sleeve, cuff and hand on the same frame as the wrist
 // turns over. Cross-fading each piece makes the lining show through the arm.
 const oathCel=Number(p.salute>=.372),offerCel=Number(p.invite>=.381);
 const dynamic=p.dynamics;
 const fabric=dynamic?.bends;
 const pad=mode==='tassel'||id.startsWith('epaulette')?'L':mode==='sash'||id==='sashRuffle'?'R':(mode==='ruff'||mode==='fluff'?s:null);
 if(pad&&mounts)basis=composeTransform(basis,mounts['pad'+pad]);
 const waveCel=Number(!offerCel&&(p.wave||0)>=.52);
 const digit=layer.digit;
 const curl=digit===undefined?0:(p['finger'+s+digit]||0);
 switch(mode){
  case 'hair':{
    const high=zone==='top'||zone==='crown';
    const fringe=zone==='fringe';
    const hand=fringe?p.fringe:p['lock'+s];
    const drag=dynamic?0:wind*(.74+.28*sin(t*4.9+phase)+.19*sin(t*7.6+phase*.38));
    const power=high?.021:fringe?.086:.077;
    r=-power*((hand+.48*p.hair)*(1+.25*sin(phase))+drag*.81)*(layer.airy?1.63:1);
    r+=.009*p.pitch*sign;
    tx=(zone==='back'?-2.2:fringe?1.7:0)*p.yaw;
    ty=fringe?.7*p.pitch:0;
    break;
  }
  case 'iris':alpha=smooth(.04,.18,p['eye'+s]);break;
  case 'brow':
   r=-sign*(.212*p.browAngle+.044*p['brow'+s]+.154*(p['arch'+s]||0));
   ty=6.9*p['brow'+s]+1.27*p.browAngle-.4*(p['squint'+s]||0);
   break;
  case 'closed':alpha=restingLash(p,s);break;
  case 'jaw':tx=p.yaw*6;ty=p.pitch*5;break;
  case 'blush':alpha=p.blush;ty=-1.75*(p['squint'+s]||0);break;
  case 'blushLight':alpha=.23+.77*p.blush;ty=-1.54*(p['squint'+s]||0);break;
  case 'tear':alpha=p.tears*(.58+.17*sin(t*2.57+sign));ty=1.33*(1-p['eye'+s]);break;
  case 'tearDrop':{
    const age=(t*.39+(s==='L'?.1:.61))%1;
    alpha=.86*p.tears*smooth(0,.16,age)*(1-smooth(.55,.97,age));
    ty=age*age*31+1;tx=age*1.16*sign+ty*.77*tilt(bones.head);
    break;
  }
  case 'jewel':{
    const [h1,h2]=layer.line;
    const root=-.432*p.earring-.76*tilt(bones.head)+(dynamic?.stud||0);
    const turn1=-.156*p.earring-.03*p.jewel+(dynamic?.middle||0);
    const turn2=-.163*p.earring-.11*p.jewel+(dynamic?.stone||0);
    if(layer.joint>=1)basis=bend(basis,x,y,root);
    if(layer.joint>=2)basis=bend(basis,x,portraitPoint(model,0,h1)[1],turn1);
    if(layer.joint>=4)basis=bend(basis,x,portraitPoint(model,0,h2)[1],turn2);
    if(layer.joint===5)alpha=clamp(.05+.8*p.glint*(.5+.5*sin(t*2.3))**5);
    break;
  }
  case 'regular':case 'thumb':case 'fingers':
    alpha=1-(s==='L'?oathCel:offerCel||(layer.bone==='handR'?waveCel:0));
    if(mode!=='regular'){
      const thumb=mode==='thumb';
      const wrist=p['wrist'+s]+.52*p['arm'+s];
      const carry=sign*((thumb?.064:-.027)*wrist+(thumb?-.092:.069)*curl);
      basis=bend(basis,x,y,carry);
      if(layer.distal){
        const flex=sign*((thumb?-.136:.187)*curl-.017*wrist);
        basis=bend(basis,...layer.fold,flex);
      }
    }
    break;
  case 'wave':
    alpha=waveCel;
    if(digit!==undefined){
      const fan=(digit-2)*.032*curl+(digit===0?.076:0)*curl;
      for(let j=0;j<=layer.part;j++){
        const amount=j===0?fan:curl*(digit===0?-.099:.056+.011*digit);
        basis=bend(basis,...layer.hinges[j],amount+.009*sin(t*5-digit*.41)*p.wave);
      }
    }
    break;
  case 'offer':
    alpha=offerCel;
    if(digit!==undefined)r=(digit-2)*(.013*(1-p.invite)+.012*p.wristR)+(digit===0?-.15:.145)*curl;
    break;
  case 'salute':
    alpha=oathCel;
    if(digit!==undefined)r=(digit-2)*.026*(1-p.salute)+.023*(digit-2)*p.wristL+(digit===0?-.121:.092)*curl;
    break;
  case 'cape':{
    const fan=(i-4.5)/4.5;
    r=-fan*(.016*p.jump+.022*wind+.009*p.bow)-p.cape*.011*cos(i*.38)
      -.0032*wind*sin(t*3.6+i*.61);
    break;
  }
  case 'tail':
   r=-sign*(.056*p['step'+s]+.062*p['knee'+s])-.038*p.cape-.043*p.wind;
   ty=-4*p['knee'+s];break;
  case 'sash':r=-.091*p.armR-.035*p.cape-.029*wind;break;
  case 'tie':{
   const gain=layer.gain??1;
   const motion=p.neckwear*.11+.023*p.chain+.022*wind*(1+.3*sin(t*4+phase));
   r=(duke?sign:1)*-gain*motion;
   tx=duke?0:-.76*gain*wind;
   if(!duke&&gain>=.8)basis=bend(basis,434,269,-motion*.25+(fabric?.jabot||0));
   break;
  }
  case 'ruff':
   r=-sign*(.048*p['arm'+s]+.044*p.fluff);break;
  case 'fluff':{
   const q=duke?1:0;
   if(q)basis=bend(basis,s==='L'?324:564,310,-sign*(.048*p['arm'+s]+.044*p.fluff)+(fabric?.['ruff'+s]||0));
   r=-.037*wind*sin(t*4.6+i)-.044*p.fluff*cos(i);
   ty=-p.fluff*1.25;
   break;
  }
  case 'tassel':
   r=-.175*p.jewelL-.09*p.chainL+.067*p.armL-.076*wind*(.82+.44*sin(t*5+i*.67));
   r*=.87+.19*cos(i*2.3);
   if(!layer.tier)tx=3*p.jewelL-35*(fabric?.['fringe1_'+Math.round(i*13/11)]||0);
   break;
  case 'chain':{
   const path=wires[layer.strand],j=layer.segment;
   const start=path[j],end=path[j+1];
   r=angle(start,end)-layer.rest;tx=(start[0]+end[0])*.5-x;ty=(start[1]+end[1])*.5-y;
   break;
  }
  case 'drop':{
   const q=wires[layer.strand],last=q.at(-1);
   r=angle(q.at(-2),last)-Math.PI/2-.17*p['jewel'+model.cords[layer.strand].side];
   tx=last[0]-x;ty=last[1]-y;break;
  }
  case 'brooch':r=-.066*p.brooch;break;
  case 'pin':if(mounts)basis=composeTransform(basis,mounts[s]);break;
  case 'pendant':
   basis=bend(basis,x,y,-.35*p.jewel-tilt(bones.chest)*.65+(dynamic?.bail||0));
   if(layer.joint)basis=bend(basis,x,y+9,-.13*p.jewel+(dynamic?.drop||0));
   break;
  case 'spark':alpha=clamp(p.glint*(.4+.6*sin(t*2.86+phase+x))**4);break;
 }
 if(fabric&&fabric[id])r+=fabric[id];
 if(id==='earL'||id==='earR'||mode==='jewel')tx=-1.3*p.yaw;
 if(r||tx||ty)basis=bend(basis,x,y,r,tx,ty);
 return {basis,alpha,layer};
}
