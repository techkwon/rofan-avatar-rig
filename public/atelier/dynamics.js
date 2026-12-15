// Each key owns a damped angular degree of freedom. Motions are driven by
// translation of the attachment point, relative rotation, gravity and wind.
import {clamp,mix} from './math.js';
import {trunk,point} from './skeleton.js';
const {sin,cos,abs,atan2}=Math;
const angle=bone=>atan2(bone[1],bone[0]);
const sideSign=s=>s==='L'?-1:1;
const profiles=new WeakMap();
function profile(model){
 if(profiles.has(model))return profiles.get(model);
 const cells=[];
 for(const l of model.layers){
   const {id,mode,side,zone,phase=0,index=0,order=0}=l;
   if(!['hair','cape','tail','tie','tassel','fluff','sash','ruff'].includes(mode))continue;
   const h=l.h*l.unit,sign=sideSign(side),n=clamp((l.cx-model.center)/230,-1,1);
   const seed=phase+.63*index+.72*order+sign*.91+l.cx*.037+l.cy*.027;
   const k=sin(seed),tension=.5+.5*cos(seed*1.73);
   const airy=!!l.airy,top=zone==='top'||zone==='crown';
   // The root is stiffer for short locks and for the silk closest to its clasp.
   let rate,damp,limit;
   if(mode==='hair'){
     rate=clamp(22-h*.116+2.9*k+(airy?-1:1.4),9,26);
     damp=(airy?.39:.53)+.09*tension;limit=(top?.054:.136)*(airy?1.57:1);
   }else if(mode==='cape'){
     rate=4.45+.8*abs(n)+.14*k;damp=.61+.035*k;limit=.041;
   }else if(mode==='tail'){
     rate=7.5+.85*k;damp=.54;limit=.105;
   }else if(mode==='tassel'){
     rate=(l.tier?13.3:9.1)+1.5*k+.095*index;damp=.33+.13*tension;limit=.245;
   }else if(mode==='tie'){
     rate=14.5-3.85*l.gain+2.05*k;damp=.48+.14*tension;limit=.125;
   }else{
     rate=mode==='sash'?7.6:mode==='ruff'?10.4:14.3+4*k;
     damp=mode==='sash'?.67:.51+.16*tension;limit=mode==='sash'?.058:.129;
   }
   cells.push({id,mode,side,sign,n,zone,top,airy,phase:seed,k,tension,rate,damp,limit,
     tier:l.tier,index,order,gain:l.gain??1,root:[l.cx,l.cy]});
 }
 profiles.set(model,cells);
 return cells;
}
export function dynamics(){
 const bank=new Map(),anchors=new Map();
 let actor,previous=-1;
 function spring(id,drive,w,z,dt){
   let state=bank.get(id);
   if(!state){state={x:0,v:0};bank.set(id,state)}
   // Substep with the force sampled across the frame, including at 24 Hz.
   const steps=Math.max(1,Math.ceil(dt*160)),h=dt/steps;
   const past=state.goal??drive;
   for(let i=1;i<=steps;i++){
     state.v+=((mix(past,drive,i/steps)-state.x)*w*w-2*z*w*state.v)*h;
     state.x+=state.v*h;
   }
   state.goal=drive;return state.x;
 }
 function acceleration(id,[x,y],dt){
   let s=anchors.get(id);
   if(!s){s={x,y,vx:0,vy:0,ax:0,ay:0};anchors.set(id,s)}
   const k=1-Math.exp(-dt*21);
   const vx=mix(s.vx,clamp((x-s.x)/dt,-800,800),k);
   const vy=mix(s.vy,clamp((y-s.y)/dt,-800,800),k);
   s.ax=mix(s.ax,(vx-s.vx)/dt,k);s.ay=mix(s.ay,(vy-s.vy)/dt,k);
   s.x=x;s.y=y;s.vx=vx;s.vy=vy;
   return {x:Math.tanh(s.ax/1500),y:Math.tanh(s.ay/1550),drift:Math.tanh(vx/210),rise:Math.tanh(vy/170)};
 }
 return (model,p,dt,enabled,pull)=>{
   if(!model)return;
   const t=p.time;
   if(model!==actor||t<previous||t-previous>.32){bank.clear();anchors.clear();actor=model}
   previous=t;
   dt=clamp(dt,.001,.13);
   const {head,chest,pelvis}=trunk(model,p);
   const skull=acceleration('skull',point(head,model.center,95),dt);
   const trunkA=acceleration('sternum',point(chest,...model.joints.sternum),dt);
   const hip=acceleration('hip',point(pelvis,model.center,model.hip),dt);
   const ear=acceleration('ear',point(head,model.center+55,160),dt);
   const g=enabled?p.force:0;
   const ducal=model.key==='duke',air=p.wind;
   const headTurn=angle(head),chestTurn=angle(chest);
   const windAt=(distance,speed)=>air*(.74+.29*sin(4.1*t-distance)+.18*sin(6.2*t-distance*1.63)+.07*sin(speed*t-distance*.37));
   const breeze=windAt(.1,8.3);
   const airHead=skull.x+.39*skull.drift;
   const chestA=trunkA.x+.46*trunkA.drift;
   const cells=profile(model);
   const bends=Object.create(null);
   const focus=pull?cells.find(c=>c.id===pull.id):null;
   for(const cell of cells){
     const {id,mode,zone,k,top,sign,side,airy,phase,n,limit,index,tier,gain,rate,damp}=cell;
     const local=windAt(n*1.2+.14*k,8.4+k*.8);
     let drive=0;
     if(mode==='hair'){
       const rootLine=top?.032:zone==='back'?.072:.104;
       const lift=-sign*(skull.y*.65+skull.rise*.44);
       const torque=airHead*.91+lift-.92*headTurn-.97*local;
       const soft=(.041+.095*air)*sin((2.22+.34*k)*t+phase);
       const f=(zone==='back'?1.14:zone==='side'?.89:.98)*(airy?1.59:1);
       drive=rootLine*f*((.85+.15*k)*torque+soft);
     }else if(mode==='cape'){
       const fan=clamp((index-4.5)/4.5,-1,1);
       const drag=.61*hip.drift+.39*trunkA.drift+.47*chestA;
       const fall=hip.y*.48+hip.rise*.41;
       drive=.024*drag-.016*local-.008*fan*fall+.0027*air*sin(t*3.77-index*.46)+.0019*sin(t*1.52-n);
     }else if(mode==='tail'){
       drive=.061*(hip.x+.85*hip.drift-.63*local+sign*hip.y*.32)-.024*chestTurn;
     }else if(mode==='tie'){
       const ripple=sin(t*(3.6+k*.35)+phase)*(.035+air*.33);
       drive=gain*(.063*(chestA-.74*local)+sign*.046*trunkA.y+.034*ripple-.19*chestTurn);
       if(ducal)drive+=sign*.026*trunkA.rise;
     }else if(mode==='tassel'){
       const tangential=chestA-.73*local-.71*chestTurn+(.33+.08*k)*trunkA.y;
       drive=(tier?.131:.209)*(tangential+.13*sin(t*2.17+index*.15)+.055*sin(t*(3.85+.17*k)+phase));
     }else if(mode==='sash'){
       drive=.039*(chestA-.93*local)-.01*trunkA.y;
     }else{
       drive=(mode==='ruff'?.033:.092)*(chestA*.68-.72*local-.62*sign*trunkA.y+
         (.055+local*.13)*sin(t*(3.9+.71*k)+phase));
     }
     // A tug on one lock can pull its immediate neighbours, never the whole wig.
     let touch=0;
     if(focus&&focus.mode===mode){
       const dist=Math.hypot(cell.root[0]-focus.root[0],cell.root[1]-focus.root[1]);
       const weight=focus===cell?1:.34*Math.exp(-dist/(mode==='cape'?61:16));
       touch=-weight*(pull.x-.36*sign*pull.y)*limit*1.45;
     }
     const force=clamp((drive*g+touch),-limit*1.45,limit*1.45);
     const v=spring(id,force,rate,damp,dt);
     bends[id]=clamp(enabled?v:touch,-limit*1.55,limit*1.55);
   }
   function pendulum(key,force,rate,damp,max){
     const v=spring('j:'+key,force,rate,damp,dt);
     return clamp(v*g,-max,max);
   }
   // Relative angles in a serial pendulum. The terminal jewel responds to
   // the swinging connector and never separates from its actual pivot.
   const driving=ear.x+.17*ear.drift-.57*breeze;
   const stud=pendulum('stud',.246*driving-.16*headTurn,ducal?12.2:13.8,.37,.43);
   const middle=pendulum('middle',.145*driving-.27*stud-.045*ear.y,10.6,.34,.31);
   const stone=pendulum('stone',.112*driving+.52*middle-.31*stud,8.3,.28,.29);
   const bail=pendulum('bail',.196*chestA-.086*breeze-.31*chestTurn,12.6,.4,.34);
   const drop=pendulum('drop',.135*chestA-.21*bail-.058*breeze,9.5,.29,.25);
   const strings=model.cords.map((c,i)=>{
     const span=Math.hypot(c.start[0]-c.end[0],c.start[1]-c.end[1])+c.depth;
     const speed=clamp(16-span*.023,6.1,16)+.19*i;
     const ripple=.21*sin(t*(2.2+.04*i)+.72*i)*air;
     const side=sideSign(c.side);
     const pullWeight=pull?.strand===i?1:0;
     const kick=(pullWeight?pull.x:0),down=(pullWeight?pull.y:0);
     const swing=pendulum('line'+i,.78*chestA-.38*localAir(i)-chestTurn+ripple+.084*side*p.breath,speed,.4,1.25);
     const lift=pendulum('lift'+i,.44*trunkA.y-.19*trunkA.rise+.18*ripple,speed*1.28,.47,.91);
     const flex=pendulum('flex'+i,.54*swing+.22*chestA+kick*.54,speed*.78,.35,1.08);
     return {swing,flex,lift,kick:spring('tug'+i,clamp(kick,-1,1),17,.43,dt),
       down:spring('down'+i,clamp(down,-1,1),17,.43,dt)};
   });
   function localAir(i){return windAt(i*.49,7.3+.21*i)}
   p.dynamics={bends,stud,middle,stone,bail,drop,strings};
 };
}
