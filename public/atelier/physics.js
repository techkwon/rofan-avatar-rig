import {params,manual} from './controls.js';
import {mix,smooth,clamp} from './math.js';
import {dynamics} from './dynamics.js';
const speed={
  yaw:10.8,pitch:10.5,roll:9.9,lookX:30,lookY:29,eyeL:28,eyeR:27,
  mouth:46,smile:15,wide:34,pucker:36,press:52,tears:4.7,blush:4.2,
  browL:19,browR:17,iris:11,bodyX:9.5,bodyY:17,sway:12,twist:10.6,
  stepL:27,stepR:27,footL:22,footR:22,heelL:22,heelR:22,kneeL:21,kneeR:21,jump:27,
  shoulderL:13,shoulderR:14,armL:13,armR:13,elbowL:13,elbowR:12.6,wristL:11,wristR:11,
  salute:10.6,invite:11.4,wave:16,cape:8.2,earring:17
};
const {sin,cos,exp}=Math;
const suspended=new Set(['earring','jewel','jewelL','jewelR','chain','chainL','chainR','cape','brooch','fringe','lockL','lockR','neckwear','hair']);
function lidPhase(elapsed,offset){
 const t=elapsed-offset;
 return smooth(0,.076,t)*(1-smooth(.101,.236,t));
}
function idleAim(t){
 // Short fixations separated by fast saccades. Head motion is much slower.
 const u=t%11.7;
 const beat=(a,b)=>smooth(a,a+.068,u)*(1-smooth(b,b+.09,u));
 const a=beat(.96,2.03),b=beat(3.74,4.58),c=beat(6.22,7.13),d=beat(8.92,10.41);
 return [.17*a-.12*b-.23*c+.115*d+.012*sin(9*t),.049*a+.13*b-.065*c+.071*d+.007*cos(t*8.1)];
}
export function poseSolver(){
 const springs=new Map(),secondary=dynamics();
 const pose={};
 let reach=null,lastActor,blinkAt=2.23,blinkIndex=0,start=-2;
 const gaps=[3.72,2.98,.33,4.9,3.57,4.18,2.3,3.66,5.12,.36];
 function follow(key,drive,rate,drag,dt){
   let s=springs.get(key);
   if(!s){s={x:0,v:0};springs.set(key,s)}
   const n=Math.ceil(dt*160);
   for(let i=0;i<n;i++){
     s.v+=((drive-s.x)*rate*rate-2*drag*rate*s.v)*dt/n;
     s.x+=s.v*dt/n;
   }
   return s.x;
 }
 return (t,dt,offset,opts)=>{
   const {pointer={x:0,y:0},tracking,blink,breathe,physics,idle,model,pull}=opts;
   dt=clamp(dt,.001,.13);
   const actor=model?.key??opts.character;
   if(actor!==lastActor){
     for(const name in pose)delete pose[name];
     springs.clear();reach=null;start=-2;blinkAt=t+(actor==='duke'?2.74:2.23);lastActor=actor;
   }
   const duke=actor==='duke',p={time:t};
   if(t>=blinkAt){
     start=t;blinkAt=t+gaps[blinkIndex++%gaps.length]*(duke?1.09:1);
   }
   const aim=tracking?pointer:{x:0,y:0},auto=idle?1:0;
   const small=auto*(1-clamp(Math.hypot(aim.x,aim.y)*2))*(opts.acting?.46:1);
   const [gazeX,gazeY]=idleAim(t+(duke?.3:0));
   const cycle=t*(duke?1.44:1.68);
   const air=breathe?.72*sin(cycle-.32)+.113*sin(cycle*2-.41)+.055*sin(.74*t):0;
   const exhale=breathe?.54*cos(cycle-.33)+.11*cos(cycle*2):0;
   const base=auto*(duke?.74:1)*(opts.acting?.55:1);
   const movement={
     lookX:.9*aim.x+gazeX*small,lookY:.83*aim.y+gazeY*small,
     yaw:.72*aim.x+.082*sin(t*1.11)*base+gazeX*.24*small,
     pitch:.69*aim.y+(.075*sin(t*1.57)+.046*air)*base,
     roll:.20*aim.x+(.076*sin(t*.99-.17)+.026*sin(t*2.12))*base,
     twist:.24*aim.x+.071*sin(t*.94-.11)*base,bodyX:.138*aim.x+.038*sin(t*1.07)*base,
     sway:.087*sin(t*.85-.63)*base,bodyY:-.042*air,breath:air,
     shoulderL:base*(.087*air+.044*exhale),shoulderR:base*(.081*air-.045*exhale),
     armL:base*(.036+.046*sin(t*1.59)),armR:base*(.034-.049*sin(t*1.4+.25)),
     elbowL:.048*base*(.7+sin(t*1.29-.33)),elbowR:.044*base*(.7+cos(t*1.11-.28)),
     wristL:base*.083*sin(t*1.64-.53),wristR:base*.078*sin(t*1.89-.43),
     iris:small*(.017*sin(.73*t)+.009*air),
     browL:base*.034*sin(t*1.93),browR:base*.027*sin(t*1.72+.4),
     eyeL:base*.025*sin(t*1.86),eyeR:base*.022*sin(t*1.86-.13)
   };
   for(const [k,def] of Object.entries(params)){
     let extra=movement[k]||0;
     const finger=k.startsWith('finger');
     if(finger){
       const i=+k[7],side=k[6],s=side==='L'?-1:1;
       const turn=pose['wrist'+side]||0,reach=pose['arm'+side]||0;
       extra=auto*(.059+.022*i+.079*sin(t*1.38-.34*i+s)+.093*turn*s-.09*reach)+
         (physics?.061*pulse(s*t-i*.47)*Math.abs(turn):0);
     }
     let goal=clamp(manual[k]+(offset[k]||0)+extra,def.min,def.max);
     const rate=finger?16-1.47*Number(k[7]):speed[k]??13;
     pose[k]=mix(pose[k]??def.rest,goal,1-exp(-dt*rate));
     if(suspended.has(k)){
       const v=follow(k,goal,k==='cape'?7.4:k==='neckwear'?12:15,.44,dt);
       p[k]=clamp(physics?mix(pose[k],v,.75):pose[k],def.min,def.max);
     }else p[k]=pose[k];
   }
   if(blink){
     const age=t-start;
     const opening=lidPhase(age,.006);
     const left=lidPhase(age,duke?.008:0),right=lidPhase(age,duke?0:.011);
     p.eyeL*=1-left;p.eyeR*=1-right;
     p.squintL=clamp(p.squintL+.105*left);p.squintR=clamp(p.squintR+.105*right);
     p.lookY=mix(p.lookY,.14,opening*.75);
   }
   const jaw=Math.max(0,p.mouth);
   p.mouth=clamp(jaw*(1-.994*p.press));
   p.lookY=clamp(p.lookY-.09*p.pitch*auto,-1,1);
   p.lookX=clamp(p.lookX-.073*p.yaw*auto,-1,1);
   if(opts.arms)p.trackedArms=opts.arms;
   const grip=offset.reach;
   if(grip){
     if(reach?.side!==grip.side)reach={...grip,weight:0};
     const k=1-exp(-dt*32);
     reach.x=mix(reach.x,grip.x,k);reach.y=mix(reach.y,grip.y,k);
   }
   if(reach){
     reach.weight=mix(reach.weight,grip?1:0,1-exp(-dt*(grip?21:9)));
     if(!grip&&reach.weight<.001)reach=null;
     else p.reach={...reach};
   }
   secondary(model,p,dt,physics,pull||offset.tug);
   return p;
 };
}
const pulse=v=>sin(2.1*v)+.26*sin(3.44*v);
