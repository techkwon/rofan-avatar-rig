import {direction} from '../performance.js';
import {$,mark} from '../controls.js';
import {clamp,mix,smooth,tau,PI} from './math.js';
import {spin} from './engine.js';

export const pieces=[
  ['hair','옆머리와 뒷머리'],['fringe','앞머리'],['head','얼굴과 귀'],['neck','목'],
  ['eyeL','왼쪽 눈'],['eyeR','오른쪽 눈'],['browL','왼쪽 눈썹'],['browR','오른쪽 눈썹'],
  ['mouth','입'],['earring','귀걸이'],['drop','귀걸이 드롭'],['collar','옷깃'],['jacket','제복'],
  ['belt','허리띠'],['clasp','브로치'],['pendant','펜던트'],['chain','가슴 사슬'],['epaulette','견장'],
  ['mantle','모피'],['tassel','견장 술'],['cape','망토'],['crest','문장'],
  ['armL','왼팔'],['armR','오른팔'],['gloveL','왼쪽 장갑'],['gloveR','오른쪽 장갑'],
  ['legL','왼쪽 다리'],['legR','오른쪽 다리'],['bootL','왼쪽 부츠'],['bootR','오른쪽 부츠']
];
const ids=Object.fromEntries(pieces);
const degrees=180/PI;
const wrap=a=>a-tau*Math.floor((a+PI)/tau);
const arc=(a,b,t)=>a+wrap(b-a)*t;

export function grip(x,y,state){
  const part=state.findPart(x,y);
  if(!part)return null;
  const side=/[LR]$/.test(part)?part.slice(-1):(x>state.at('chest',[0,148,10]).x?'R':'L');
  const dir=(side==='R'?1:-1)*(state.front?1:-1);
  const hit=move=>({title:ids[part],move});
  if(part==='hair'||part==='fringe')return hit((x,y)=>({hair:x,fringe:x,['lock'+side]:x,wind:.24*Math.abs(x),pitch:y*.25}));
  if(part==='earring'||part==='drop')return hit((x,y)=>({earring:x*1.8,jewel:x-y*.4}));
  if(part==='head'||part==='neck')return hit((x,y)=>({yaw:x,pitch:y,roll:.225*x}));
  if(part.startsWith('eye'))return hit((x,y)=>({[part]:-y*1.8,lookX:x}));
  if(part.startsWith('brow'))return hit((x,y)=>({[part]:y,browAngle:x}));
  if(part==='mouth')return hit((x,y)=>({mouth:clamp(y),smile:x}));
  if(part==='clasp'||part==='pendant')return hit((x,y)=>({brooch:x,jewel:x*1.8,chain:y*.7}));
  if(part==='chain')return hit((x,y)=>({chain:x,['chain'+side]:y,['jewel'+side]:x*1.34}));
  if(['mantle','tassel','epaulette'].includes(part))return hit((x,y)=>({['shoulder'+side]:y,fluff:x,twist:.37*x}));
  if(part==='armL'||part==='armR'||part==='gloveL'||part==='gloveR'){
    return hit((x,y)=>({['arm'+side]:x*dir*.8-y*.47,['wrist'+side]:-x*.84,salute:side==='L'?clamp(-y):0}));
  }
  if(part.startsWith('leg')||part.startsWith('boot'))return hit((x,y)=>({['step'+side]:x*dir,['knee'+side]:clamp(-y),['foot'+side]:-.78*x}));
  if(part==='cape'||part==='crest')return hit((x,y)=>({cape:x,wind:clamp(.49*Math.abs(x)-.3*y)}));
  return hit((x,y)=>({bodyX:x*.7,twist:x*.79,bow:clamp(y)}));
}

export function director(toast,manual){
  const range={azimuth:0,elevation:0,lightAngle:0,exposure:100,radiance:120};
  const lamps=document.querySelectorAll('#lamps button');
  let lamp='auto';
  function selectLight(name){
    lamp=name;
    lamps.forEach(button=>button.setAttribute('aria-pressed',String(button.getAttribute('data-lamp')===name)));
  }
  let angle=0,pitch=0,auto=false,parts=false,drag=null,turn=0,recover=null,origin=0;
  const set=(id,on)=>$('#'+id).setAttribute('aria-pressed',on);
  const show=(id,n)=>{
    const el=$('#'+id);
    mark(el,n,n+(id==='exposure'||id==='radiance'?'%':'°'));
  };
  function assign(id,value){range[id]=value;show(id,value)}
  function spinCamera(on){
    auto=on;set('orbit',on);
    const text=on?'자동 회전 정지':'자동 회전';
    $('#orbit').title=text;$('#orbit').setAttribute('aria-label',text);
  }
  function mode(on){
    parts=on;set('grab',on);set('rotate',!on);
    $('#player').dataset.action=on?'grab':'rotate';
  }
  function front(azimuth=0,elevation=0){
    spinCamera(false);assign('azimuth',azimuth);assign('elevation',elevation);
    drag=null;
  }
  function reset(){
    front();mode(false);assign('lightAngle',0);assign('exposure',100);
    selectLight('auto');assign('radiance',120);
    $('#shadowing').checked=true;
  }
  lamps.forEach(button=>button.addEventListener('click',()=>{
    selectLight(button.getAttribute('data-lamp'));
    if(!range.radiance)assign('radiance',120);
  }));
  for(const id in range){
    const el=$('#'+id);
    const initial=range[id];
    show(id,initial);
    el.oninput=()=>{
      if(id==='azimuth'||id==='elevation'){manual();spinCamera(false)}
      assign(id,el.valueAsNumber);
    };
    el.ondblclick=()=>{el.value=String(initial);el.dispatchEvent(new Event('input'))};
  }
  $('#front').onclick=()=>{manual();front()};
  $('#rotate').onclick=()=>{mode(false);toast('무대를 드래그해 시점을 바꿔 보세요')};
  $('#grab').onclick=()=>{manual(true);mode(true);spinCamera(false);toast('인물의 움직일 부위를 드래그하세요')};
  $('#orbit').onclick=()=>{manual();mode(false);spinCamera(!auto)};
  function start(e){
    spinCamera(false);
    drag={x:e.clientX,y:e.clientY,angle,pitch};
  }
  function move(e,width,height){
    if(!drag)return false;
    assign('azimuth',Math.round(degrees*wrap(drag.angle+(drag.x-e.clientX)*5/Math.max(290,width))));
    assign('elevation',Math.round(clamp(degrees*drag.pitch+(e.clientY-drag.y)*72/height,-24,31)));
    return true;
  }
  function changeMotion(time,motion,start){
    if(motion!==6)return;
    const t=time-start;
    recover={time,angle:wrap(turn),weight:smooth(0,.85,t)*smooth(6.6,5.75,t)};
  }
  function act(p,time,motion,start,lines,beat){
    p.motion=motion;p.motionTime=time-start;
    if(motion===6){
      turn=spin(p.motionTime);
      if(p.motionTime<.82&&recover){
        turn+=recover.angle*(1-smooth(0,.47,p.motionTime));
      }else recover=null;
    }else if(recover){
      const fade=1-smooth(0,.55,time-recover.time);
      turn=recover.angle*fade;
      p.dance=recover.weight*fade;
      if(fade===0)recover=null;
    }else turn=0;
    p.turn=turn;
    if(lines)for(const s of ['L','R'])p['stride'+s]=lines[beat]?.pose?.['step'+s]??lines[beat-1]?.pose?.['step'+s];
  }
  function camera(dt,demoTime,act,scene){
    if(auto)range.azimuth=wrap(range.azimuth/degrees+dt*.385)*degrees;
    const smoothing=1-Math.exp(-dt*(drag?26:13));
    if(demoTime!=null||scene>=0){
      const shot=direction(demoTime,act.progress,scene);
      range.azimuth=degrees*wrap(shot.angle);
      range.elevation=degrees*shot.pitch;
    }
    angle=arc(angle,range.azimuth/degrees,smoothing);
    pitch=mix(pitch,range.elevation/degrees,smoothing);
    if(Math.abs(angle)>tau*3)angle=wrap(angle);
    if(auto||demoTime!=null||scene>=0){
      show('azimuth',Math.round(range.azimuth));show('elevation',Math.round(range.elevation));
    }
    const readout=$('#compass');
    const value=Math.round(degrees*wrap(angle));
    if(value!==origin){readout.textContent=(value>0?'+':'')+value+'°';origin=value}
    return {angle,pitch,light:range.lightAngle/degrees,lighting:range.exposure/100,
      lamp,radiance:range.radiance/100,shade:$('#shadowing').checked};
  }
  return {front,reset,mode,start,move,release:()=>{drag=null},act,camera,changeMotion,
    get dragging(){return !!drag},get auto(){return auto},get grab(){return parts},
    get guide(){return parts?'얼굴·의상·장신구를 드래그해 조작':'드래그로 회전 · Shift와 드래그로 이동 · 휠로 확대'}};
}
