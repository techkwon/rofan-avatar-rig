import {clamp,params,manual} from './controls.js';
const springs={};
const suspended=new Set(['earring','jewel','jewelL','jewelR','chain','chainL','chainR','cape','brooch','fringe','lockL','lockR']);
const faceWeights={yaw:11,pitch:10,roll:9,lookX:21,lookY:21,eyeL:18,eyeR:18,mouth:36,round:36};
const lerp=(a,b,k)=>a+(b-a)*k;
function follow(key,drive,rate,drag,dt){
  const spring=springs[key]??={x:0,v:0};
  const n=Math.ceil(dt*100);
  for(let i=0;i<n;i++){
    spring.v+=((drive-spring.x)*rate*rate-2*drag*rate*spring.v)*dt/n;
    spring.x+=spring.v*dt/n;
  }
  return spring.x;
}
export function poseSolver(){
  let pose={},nextBlink=2.2,start=-1;
  return (t,dt,offset,opts)=>{
    const {pointer,tracking,blink,breathe,physics,idle}=opts;
    const p={time:t};
    if(t>=nextBlink){
      start=t;nextBlink=t+(Math.random()<.17?.34:2.5+Math.random()*3.2);
    }
    const age=t-start;
    const lid=blink&&age<.25?Math.sin(Math.PI*(age/.25)**.76)**2:0;
    const sin=Math.sin;
    const aim=tracking?pointer:{x:0,y:0};
    const auto=idle?1:0;
    const movement={
      lookX:.91*aim.x,lookY:.83*aim.y,yaw:.74*aim.x+.075*sin(t*1.13)*auto,
      pitch:.66*aim.y+.08*sin(t*1.96)*auto,roll:.20*aim.x+.07*sin(t*1.16)*auto,
      twist:.23*aim.x+.048*sin(t*1.29)*auto,bodyX:.13*aim.x+.033*sin(t*1.21)*auto,
      breath:breathe?sin(1.64*t-.32)*.78+sin(3.28*t)*.09:0,
      armL:auto*.052*sin(t*1.71),armR:-auto*.065*sin(t*1.62),
      wristL:auto*.08*sin(t*1.92),wristR:auto*.077*sin(t*2.21)
    };
    for(const [k,def] of Object.entries(params)){
      let target=manual[k]+(offset[k]||0)+(movement[k]||0);
      target=clamp(target,def.min,def.max);
      pose[k]=lerp(pose[k]??def.rest,target,1-Math.exp(-dt*(faceWeights[k]??12)));
      if(suspended.has(k)){
        const v=follow('pull-'+k,target,k==='cape'?7:14,.29,dt);
        p[k]=physics?clamp(.72*v+.28*pose[k],def.min,def.max):pose[k];
      }else p[k]=pose[k];
    }
    p.eyeL*=1-lid;p.eyeR*=1-lid;
    const drive=p.roll+p.yaw*.6+p.bodyX*.68+p.twist*.34+p.sway*.48;
    const lag=drive-follow('head',drive,8,.55,dt);
    const tail=p.sway+p.twist*.45+p.bodyX*.36;
    const skirt=follow('skirt',tail,4.1,.64,dt)-tail;
    const impulse=follow('gem',drive+.4*p.bow+.3*p.jump,7.8,.27,dt)-drive-.4*p.bow-.3*p.jump;
    const gain=physics?p.force:0;
    const wind=p.wind;
    const extra={
      lockL:follow('left',-lag*.95+.13*sin(t*2.15)+.19*wind*sin(t*4),9,.52,dt),
      lockR:follow('right',-lag*.89+.14*sin(t*2.6+.9)+.23*wind*sin(t*5),11,.45,dt),
      fringe:follow('fringe',-lag+.15*sin(t*2.6)+.5*wind,13,.46,dt),
      cape:skirt+.117*sin(t*1.7)+.22*wind*sin(t*3.9),
      jewel:impulse*.9+.17*sin(t*2.9)+.43*wind,
      earring:1.5*impulse+.15*sin(t*2.9)+.53*wind+.2*p.jewel,
      chain:follow('chain',-.85*lag+.24*sin(t*2.37)+.23*wind,7,.44,dt),
      chainL:follow('left-chain',.18*sin(t*2.74)+impulse*.43+.29*wind,8,.36,dt),
      chainR:follow('right-chain',-.20*sin(t*2.66)+impulse*.36-.26*wind,8.7,.36,dt),
      jewelL:follow('left-tassel',-lag+.21*sin(t*2.43)+.43*wind,10,.32,dt),
      jewelR:follow('right-tassel',-lag+.25*sin(t*2.82)+.48*wind,13,.36,dt),
      brooch:.34*impulse+.12*sin(t*1.89),fluff:skirt*.5+.18*sin(t*2.26)+.26*wind
    };
    for(const [k,v] of Object.entries(extra))p[k]=clamp(p[k]+gain*v,-1,1);
    return p;
  };
}
