import {scenes} from '../choreography.js';
import {icon} from '../icons.js';
import {clamp,mix,smooth} from './math.js';

const lead=.039;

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
    const x=(time+lead)*rate/step,i=Math.floor(x);
    return mix(levels[i]||0,levels[i+1]||0,x-i);
  };
}

// Vowel centres, in 20 ms frames from the first audible window of each MP3.
// Aligned offline with Korean wav2vec2 CTC, then adjusted against voiced
// peaks, including the quiet final syllables. Re-align after changing a take.
const nuclei={
  'prince-0-0':[5,13,26,31,70,75,83,88,93,101,107,118],
  'prince-0-1':[3,13,19,30,36,41,48,55,64,73,79],
  'prince-0-2':[3,9,43,49,54,69,77,88,94,101,109,120,125,134,140,151],
  'prince-1-0':[5,14,44,57,64,73,79,87,113,121,129,135,142,150,157,165],
  'prince-1-1':[4,13,23,28,35,43,48,58,63,70,77,84,91,103],
  'prince-1-2':[5,12,23,28,39,46,55,61,68,80,84,90,96,102,109,121],
  'prince-2-0':[3,8,15,25,30,37,46,101,110,123,132,137,145,151,167],
  'prince-2-1':[5,11,18,30,38,50,67,79,92,98,105,120],
  'prince-2-2':[4,9,17,26,31,37,45,53,59,69,75,86,91,99,108,115],
  'duke-0-0':[3,15,25,41,52,58,68,76,86,92,101,107,114,123,130],
  'duke-0-1':[5,16,23,29,35,46,51,61,70,109,119,127,135,145],
  'duke-0-2':[8,13,19,29,36,41,49,57,65,110,115,126,133,142,149,162],
  'duke-1-0':[4,10,17,27,39,49,59,66,72,85,94,102],
  'duke-1-1':[5,16,22,31,71,77,121,136,143],
  'duke-1-2':[3,7,13,23,30,39,47,57,65,74,80,93],
  'duke-2-0':[4,15,20,29,35,42,56,66,74,82,87,93,103],
  'duke-2-1':[5,11,16,27,32,38,44,56,62,71,77,91,99],
  'duke-2-2':[4,11,21,26,33,43,55,81,88,94,107,114,125,130,137]
};
// Hangul medials in Unicode order, ㅏ through ㅣ. Positive rounds, negative spreads.
const shape=[0,-.62,-.12,-.65,.08,-.66,.02,-.72,.94,.48,.22,.33,.95,1,.64,.32,.14,.98,-.18,-.41,-.96];
function lipShape(key,buffer,opening){
  const [role,part,beat]=key.split('-');
  const chars=scenes[role][part].lines[beat].text.match(/[가-힣]/g)||[];
  const ticks=nuclei[key];
  if(chars.length!==ticks.length)return ()=>0;
  const vowels=chars.map(c=>shape[Math.floor((c.charCodeAt(0)-0xac00)/28)%21]);
  const energy=Array.from({length:Math.ceil(buffer.duration*50)},(_,i)=>opening(i*.02-lead));
  const start=energy.findIndex(v=>v>.055);
  if(start<0)return ()=>0;
  // Share the jaw envelope, so a breath or a long subtitle hold cannot
  // stretch a vowel. Overlap neighbouring targets before the rig's spring.
  const levels=energy.map((v,i)=>{
    if(!v)return 0;
    let sum=0,weight=0;
    for(let j=0;j<ticks.length;j++){
      const w=smooth(6.75,0,Math.abs(i-start-ticks[j]));
      sum+=w*vowels[j];weight+=w;
    }
    return smooth(0,.15,v)*sum/Math.max(.8,weight);
  });
  const filtered=levels.map((v,i)=>(3*v+2*((levels[i-1]||0)+(levels[i+1]||0))+
    (levels[i-2]||0)+(levels[i+2]||0))/9);
  return time=>{
    if(time<0||time>=buffer.duration)return 0;
    const x=(time+lead)*50,i=Math.floor(x);
    return mix(filtered[i]||0,filtered[i+1]||0,x-i);
  };
}

export async function loadLine(context,key){
  if(!Object.prototype.hasOwnProperty.call(nuclei,key))throw Error('등록되지 않은 대사입니다.');
  const src=globalThis.artwork?.['voice-'+key]||new URL('../voices/'+key+'.mp3',import.meta.url).href;
  const res=await fetch(src);
  if(!res.ok)throw Error('대사 음성 '+res.status);
  const buffer=await context.decodeAudioData(await res.arrayBuffer());
  const opening=articulation(buffer.getChannelData(0),buffer.sampleRate);
  return {buffer,opening,round:lipShape(key,buffer,opening)};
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
    act.pose.round=line.round(time);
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
