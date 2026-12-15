import {theatre,spin} from '../../public/royal/engine.js';
import {loadModel} from '../../public/royal/model.js';
import {groups,params,manual} from '../../public/controls.js';
import {poseSolver} from '../../public/physics.js';
import {sample,scenes} from '../../public/choreography.js';
import {createEffects} from '../../public/effects.js';
import {scenery} from '../../public/scenery.js';
import {direction,cue} from '../../public/performance.js';
import {mix,smooth} from '../../public/royal/math.js';
import {loadLine} from '../../public/royal/speech.js';
import {titles} from './titles.js';

async function readImage(file){
  const img=new Image();
  img.src=new URL('../../public/assets/'+file,import.meta.url).href;
  await img.decode();
  return img;
}
function plane(w,h,ratio=1){
  const el=document.createElement('canvas');
  el.width=Math.round(w*ratio);el.height=Math.round(h*ratio);return el;
}
function sampleShot(time){
  const block=cue(time);
  const act=sample({time,...block});
  const {t,duke,character}=block;
  const {angle,pitch}=direction(time,act.progress,block.scene);
  const part=scenes[character][0];
  const line=part.lines[act.beat];
  const local=block.sceneTime-part.lines.slice(0,act.beat).reduce((sum,s)=>sum+s.duration,0);
  const start=smooth(0,2.95,t),portrait=smooth(3.14,4.47,t),dance=smooth(6.47,7.98,t);
  let zoom=mix(mix(.974,1.199,start),2.007,portrait);
  zoom=mix(zoom,0,dance);
  if(t>13.7){
    const beat=part.lines[0].duration+13.7;
    const close=beat+part.lines[1].duration;
    zoom=mix(0,.995,smooth(beat-.44,beat+.86,t));
    zoom=mix(zoom,1.97,smooth(close-.38,close+.91,t));
  }
  const pan=(1-smooth(3.03,4.47,t))+smooth(12.45,14.11,t);
  const shift={x:(duke?-1:1)*pan*(.179+.011*Math.sin(t*1.18)),y:0};
  return {...block,act,angle,pitch,shift,zoom,part,local,duration:line?.duration||0,sceneTitle:part.title,text:act.text};
}

export async function production(out,ss=1.28){
  const w=out.width,h=out.height;
  const c=out.getContext('2d',{alpha:false});
  const gl=plane(w,h,ss),fx=plane(w,h),bg=plane(w,h);
  const paint=theatre(gl);
  const [crest,palace,north,prince,duke]=await Promise.all([readImage('crest.svg'),readImage('palace.webp'),
    readImage('north.webp'),loadModel('prince'),loadModel('duke')]);
  const models={prince,duke};
  // Decode the same local takes as the web player, even for muted renders.
  const decoder=new OfflineAudioContext(1,1,24000),voices={};
  await Promise.all(Object.keys(models).flatMap(character=>[0,1,2].map(async beat=>{
    const key=character+'-0-'+beat;
    voices[key]=await loadLine(decoder,key);
  })));
  const backdrop=scenery(bg,{palace,north});
  backdrop.prime();backdrop.resize(w,h,1);
  const effects=createEffects(fx);
  for(const [,,rows] of groups)for(const [key,,min=-1,max=1,rest=0] of rows){
    params[key]={min,max,rest};manual[key]=rest;
  }
  const solve=poseSolver(),off={x:0,y:0};
  const opts={tracking:false,pointer:off,blink:true,breathe:true,idle:true,physics:true};
  let prev=0;
  return function shoot(time,dt=1/30){
    const info=sampleShot(time);
    const {act,angle,pitch,zoom,shift,character,motion,motionTime,part,scene}=info;
    if(scene===0&&act.text){
      const line=voices[character+'-0-'+act.beat];
      act.pose.mouth=line.opening(info.local);
      act.pose.round=line.round(info.local);
    }
    const p=solve(time,dt,act.pose,opts);
    p.motion=motion;p.motionTime=motionTime;p.turn=motion===6?spin(motionTime):0;
    for(const side of ['L','R']){
      const step='step'+side;
      p['stride'+side]=part.lines[act.beat]?.pose?.[step]??part.lines[act.beat-1]?.pose?.[step];
    }
    const pose=paint(models[character],p,{w,h,zoom,angle,pitch,shift:{x:shift.x*w,y:h*.017},lighting:1.005,
      light:.246*Math.sin(time*.423),radiance:1.21+.177*Math.sin(time*.813)+.147*(motion===6?1:0),
      environment:backdrop.lights[info.duke?'north':'palace']});
    const dx=-p.yaw*9+Math.sin(angle)*w*.028,dy=-p.pitch*5;
    backdrop.draw(info.duke?'north':'palace',w,h,pose,zoom,dx,dy);
    const {face,gems}=pose;
    if(prev!==info.step&&(info.index===2||info.index===3)){
      effects.burst(w*(.5+shift.x),h*.52,info.index===2?'motion':'scene');
    }
    prev=info.step;
    effects.draw({time,dt,width:w,height:h,character,wind:p.wind,intensity:1.19,
      scene,emotion:act.emotion,progress:act.progress,face,gems});
    c.drawImage(bg,0,0);c.drawImage(gl,0,0,w,h);c.drawImage(fx,0,0);
    titles(c,info,crest);
    return {character,step:info.step,caption:info.text,angle,zoom};
  };
}
