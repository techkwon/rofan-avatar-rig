import {scenes} from '../choreography.js';
import {icon} from '../icons.js';
import {clamp,mix} from './math.js';

// Measured in 20 ms windows from the synthesized dialogue. Lead the
// articulation slightly to compensate for the spring on the jaw.
export function articulation(samples,rate){
  const step=Math.round(rate*.02),rms=[];
  for(let i=0;i<samples.length;i+=step){
    let energy=0;
    const end=Math.min(i+step,samples.length);
    for(let j=i;j<end;j++)energy+=samples[j]*samples[j];
    rms.push(Math.sqrt(energy/(end-i)));
  }
  const sorted=[...rms].sort((a,b)=>a-b);
  const peak=Math.max(.001,sorted[Math.floor(.956*sorted.length)]||0);
  const levels=rms.map((v,i)=>{
    const power=(.56*v+.23*(rms[i-1]||0)+.21*(rms[i+1]||0))/peak;
    return .81*clamp((power-.043)/.96)**.66;
  });
  return time=>{
    const x=(time+.039)*rate/step,i=Math.floor(x);
    return mix(levels[i]||0,levels[i+1]||0,x-i);
  };
}

export async function loadLine(context,key){
  const src=globalThis.artwork?.['voice-'+key]||new URL('../voices/'+key+'.mp3',import.meta.url).href;
  const res=await fetch(src);
  if(!res.ok)throw Error('대사 음성 '+res.status);
  const buffer=await context.decodeAudioData(await res.arrayBuffer());
  return {buffer,opening:articulation(buffer.getChannelData(0),buffer.sampleRate)};
}

// Only the six scripted roles have voice files. No typed lines, microphone
// data or face coordinates are used to construct a request.
export function dialogue(toast){
  const toggle=document.getElementById('spoken'),listen=document.getElementById('listen');
  const cache=new Map();
  let ctx,bus,source,playing='',enabled=true,requested=false,held=false,warmUntil=0;
  function context(){
    if(!ctx){
      ctx=new AudioContext();
      bus=ctx.createGain();bus.gain.value=.92;bus.connect(ctx.destination);
      ctx.onstatechange=update;
    }
    return ctx;
  }
  function update(){
    listen.hidden=!requested||!enabled||ctx?.state==='running';
  }
  function arm(){
    requested=true;
    if(!enabled)return;
    try{
      const audio=context();
      if(audio.state!=='running')audio.resume().catch(update);
      update();
    }catch{listen.hidden=true;toast('이 브라우저에서는 대사 음성을 재생할 수 없습니다.')}
  }
  function stop(){
    if(source){
      try{source.stop()}catch{ /* Already ended. */ }
      source.disconnect();source=null;
    }
    playing='';
  }
  function hold(active){
    held=active;
    if(held)stop();
  }
  function clear(){requested=false;warmUntil=0;update();stop()}
  function waiting(character,scene){
    // A cold decode can finish several frames after the user pressed play.
    // If audio is blocked or unavailable, continue on the subtitle clock.
    return enabled&&requested&&ctx?.state==='running'&&performance.now()<warmUntil&&
      cache.get(character+'-'+scene+'-0')===null;
  }
  function prepare(character,scene){
    if(!scenes[character]?.[scene])return;
    arm();
    try{context()}catch{return}
    warmUntil=performance.now()+1300;
    for(let i=0;i<3;i++){
      const key=character+'-'+scene+'-'+i;
      if(cache.has(key))continue;
      cache.set(key,null);
      loadLine(ctx,key).then(clip=>cache.set(key,clip)).catch(()=>{
        cache.delete(key);
        if(requested&&enabled&&i===0)toast('대사 음성을 열지 못해 자막으로 진행합니다.',3200);
      });
    }
  }
  function play(character,scene,act,time){
    const key=character+'-'+scene+'-'+act.beat;
    if(playing!==key)stop();
    const line=cache.get(key);
    if(!line||!requested||document.hidden)return;
    const lines=scenes[character][scene].lines;
    for(let i=0;i<act.beat;i++)time-=lines[i].duration;
    time=Math.max(0,time);
    act.pose.mouth=line.opening(time);
    if(held||!enabled||ctx.state!=='running'||playing===key||time>=line.buffer.duration)return;
    source=ctx.createBufferSource();
    source.buffer=line.buffer;source.connect(bus);
    source.start(0,time);playing=key;
  }
  listen.onclick=arm;
  toggle.onclick=()=>{
    enabled=!enabled;
    toggle.setAttribute('aria-pressed',String(enabled));
    toggle.title=enabled?'대사 음성 끄기':'대사 음성 켜기';
    toggle.innerHTML=icon(enabled?'sound':'mute')+'<span>음성</span>';
    if(!enabled)stop();
    else if(requested)arm();
    update();
    toast(enabled?'배역 대사 음성 켜짐':'배역 대사 음성 꺼짐');
  };
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)stop();
    else if(requested)arm();
  });
  window.addEventListener('pagehide',stop);
  return {prepare,waiting,clear,play,hold,context,get bus(){return bus},
    get audible(){return requested&&enabled&&!held&&ctx?.state==='running'}};
}
