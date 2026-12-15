// node qa/3d/voice-effect.mjs
// Exercise both render paths on generated waveforms without device access.
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {createVoiceEffect} from '../../public/royal/voice-effect.js';
import {recordingPanel} from '../../public/royal/take.js';

class MockNode {
  constructor(ctx,kind){
    this.kind=kind;this.links=[];this.disconnected=0;
    ctx.nodes.push(this);
  }
  connect(to){this.links.push(to)}
  disconnect(){this.disconnected++;this.links=[]}
}
class WorkletNode extends MockNode {
  constructor(ctx,name,options){
    super(ctx,'pitch');
    assert.equal(ctx.key,name);
    assert.deepEqual(options.outputChannelCount,[2]);
    this.engine=new ctx.Processor(options);
    this.port={
      postMessage:()=>this.engine.port.onmessage(),
      close:()=>{this.closed=true}
    };
  }
}
const urls=new Map();
const createURL=URL.createObjectURL,revokeURL=URL.revokeObjectURL,Worklet=globalThis.AudioWorkletNode;
URL.createObjectURL=blob=>{
  const id='blob:mock/'+urls.size;
  urls.set(id,blob);return id;
};
URL.revokeObjectURL=id=>assert(urls.delete(id));
globalThis.AudioWorkletNode=WorkletNode;

function context(sampleRate,mode){
  const ctx={
    sampleRate,nodes:[],installs:0,
    createBiquadFilter(){
      const node=new MockNode(ctx,'filter');
      return Object.assign(node,{gain:{},frequency:{},Q:{}});
    },
    createDynamicsCompressor(){
      const node=new MockNode(ctx,'compressor');
      return Object.assign(node,{threshold:{},ratio:{},knee:{},attack:{},release:{}});
    },
    createScriptProcessor(size,inputs,outputs){
      assert.deepEqual([size,inputs,outputs],[1024,2,2]);
      return new MockNode(ctx,'pitch');
    }
  };
  if(mode!=='legacy')ctx.audioWorklet={async addModule(id){
    ctx.installs++;
    if(mode==='blocked')throw Error('Blocked blob');
    const source=await urls.get(id).text();
    runInNewContext(source,{
      sampleRate,
      AudioWorkletProcessor:class{constructor(){this.port={}}},
      registerProcessor(key,Processor){ctx.key=key;ctx.Processor=Processor}
    });
  }};
  return ctx;
}

function render(node,input){
  const count=input[0].length,block=node.engine?128:1024;
  const output=[new Float32Array(count),new Float32Array(count)];
  const audio=channels=>({numberOfChannels:channels.length,getChannelData:i=>channels[i]});
  for(let i=0;i<count;i+=block){
    const x=input.map(c=>c.subarray(i,i+block)),y=output.map(c=>c.subarray(i,i+block));
    if(node.engine)assert(node.engine.process([x],[y]));
    else node.onaudioprocess({inputBuffer:audio(x),outputBuffer:audio(y)});
  }
  return output;
}

function measure(samples,rate){
  let last,first,n=0,largestJump=0;
  const start=Math.floor(rate*.1),end=samples.length-Math.floor(rate*.1);
  for(let i=start;i<end;i++){
    const a=samples[i-1],b=samples[i];
    assert(Number.isFinite(b));
    largestJump=Math.max(largestJump,Math.abs(a-b));
    if(a<=0&&b>0){
      last=i-b/(b-a);first??=last;n++;
    }
  }
  assert(n>12);
  return {frequency:(n-1)*rate/(last-first),largestJump};
}

// Four vowel-like harmonic bursts separated by exact rests. Check that
// the shifter changes the fundamental while keeping syllables on the beat.
function phrasing(node,rate,ratio){
  const steps=[91,127,193,259],period=.48,length=.27;
  const count=1024*Math.ceil(steps.length*period*rate/1024);
  const signal=new Float32Array(count);
  for(const [i,f] of steps.entries()){
    const start=Math.round((.08+i*period)*rate);
    for(let n=0;n<length*rate;n++){
      const t=n/rate,w=2*Math.PI*f*t;
      const env=Math.min(1,t/.012,(length-t)/.021);
      signal[start+n]=env*(.53*Math.sin(w)+.24*Math.sin(2*w+.22)+.11*Math.sin(4*w-.1)+.05*Math.sin(6*w));
    }
  }
  const [voice,silent]=render(node,[signal,new Float32Array(count)]);
  assert(silent.every(x=>x===0),'stereo crosstalk');
  for(const [i,f] of steps.entries()){
    const start=Math.round(i*period*rate),end=Math.round((i+1)*period*rate);
    const syllable=voice.subarray(start,end);
    const onset=syllable.findIndex(x=>Math.abs(x)>.04)/rate;
    const finish=syllable.findLastIndex(x=>Math.abs(x)>.04)/rate;
    assert(onset>.08&&onset<.12&&Math.abs(finish-onset-length)<.035,'syllable timing');
    let x=0,y=0,n=0;
    for(let k=Math.round(.145*rate);k<.31*rate;k++){
      const phase=2*Math.PI*f*ratio*k/rate;
      x+=syllable[k]*Math.cos(phase);y+=syllable[k]*Math.sin(phase);
      n++;
    }
    assert(2*Math.hypot(x,y)/n>.47,'weak fundamental at '+f+' Hz');
  }
}

function checkGraph(effect,prince){
  const {input,output}=effect;
  const sequence=[input];
  while(sequence.at(-1)!==output){
    const links=sequence.at(-1).links;
    assert.equal(links.length,1);
    assert(!sequence.includes(links[0]));
    sequence.push(links[0]);
  }
  assert.deepEqual(sequence.map(n=>n.kind),['filter','pitch','filter','filter','filter','compressor']);
  assert.equal(output.links.length,0);
  assert.equal(input.type,'highpass');
  assert.equal(sequence[2].type,'lowshelf');
  assert.equal(sequence[4].type,'highshelf');
  assert.equal(sequence[2].gain.value<0,prince);
  assert.equal(sequence[4].gain.value>0,prince);
  return sequence[1];
}

async function verify(rate,preset,mode){
  const ctx=context(rate,mode),prince=preset==='prince';
  const [effect,other]=await Promise.all([createVoiceEffect(ctx,preset),createVoiceEffect(ctx,preset)]);
  assert.equal(ctx.installs,mode==='legacy'?0:1);
  assert.equal(urls.size,0);
  const node=checkGraph(effect,prince),stereo=checkGraph(other,prince);
  assert.equal(!!node.engine,mode==='worklet');
  const count=1024*Math.ceil(1.8*rate/1024),f=183;
  const ratio=2**((prince?1.6:-2.5)/12);
  const tone=Float32Array.from({length:count},(_,i)=>.56*Math.sin(2*Math.PI*f*i/rate));
  const [a,b]=render(node,[tone]);
  assert.deepEqual(a,b);
  assert.equal(a.length,tone.length);
  const {frequency,largestJump}=measure(a,rate);
  assert(Math.abs(frequency-f*ratio)<.15,'pitch '+frequency);
  assert(largestJump<.035,'discontinuity '+largestJump);
  const latency=a.findIndex(x=>Math.abs(x)>.01)/rate*1000;
  assert(Math.abs(latency-20)<.2);
  const [l,r]=render(stereo,[tone,tone.map(x=>-.48*x)]);
  for(let i=0;i<count;i++)assert(Math.abs(l[i]*.48+r[i])<.00001,'stereo phase');
  const silence=new Float32Array(8192);
  const [tail]=render(node,[silence]);
  assert(tail.subarray(Math.ceil(.04*rate)).every(x=>x===0));
  phrasing(node,rate,ratio);
  for(const item of [effect,other]){item.release();item.release()}
  assert(ctx.nodes.every(n=>n.disconnected===1));
  if(node.engine){
    assert(node.closed);
    assert.equal(node.engine.process([],[]),false);
  }else assert.equal(node.onaudioprocess,null);
  console.log(preset,rate,mode,frequency.toFixed(2)+'Hz',latency.toFixed(2)+'ms');
  return a;
}

// The panel test uses a synthetic track and manually advanced timers. It
// cannot request a real device or start a browser download.
async function checkRecording(){
  const elements={},timers=new Map(),events=[],notices=[];
  const el=id=>elements[id]??={hidden:true,setAttribute(){},addEventListener(){},querySelector(){return {}}};
  const form={elements:{namedItem:el}},dialog=el('take'),badge=el('micState');
  dialog.querySelector=()=>form;
  dialog.hasAttribute=()=>dialog.open;
  dialog.showModal=()=>{dialog.open=true};dialog.close=()=>{dialog.open=false};
  Object.assign(el('takeReplay'),{parentElement:{},nextElementSibling:{}});
  const ctx=context(48000,'worklet');
  ctx.state='running';ctx.resume=async()=>{};
  ctx.createMediaStreamDestination=()=>({stream:{getAudioTracks:()=>[{}],getTracks:()=>[]}});
  ctx.createMediaStreamSource=()=>new MockNode(ctx,'source');
  let mic,deny=false,failStart=false,ready=true,scripted=true;
  const mock={
    document:{getElementById:el,addEventListener(){}},window:{addEventListener(){}},
    navigator:{mediaDevices:{async getUserMedia(){
      if(deny)throw {name:'NotAllowedError'};
      const track=mic={enabled:true,muted:false,readyState:'live',stop(){this.readyState='ended'}};
      return {getTracks:()=>[track],getAudioTracks:()=>[track]};
    }}},
    setTimeout(fn,ms){timers.set(fn,ms);return fn},
    clearTimeout(fn){timers.delete(fn)}
  };
  function expire(ms){
    for(const [fn,delay] of timers)if(ms===delay){timers.delete(fn);fn()}
  }
  const movie={
    active:false,
    toggle(first,mix){
      events.push('record');
      if(failStart)throw Error('encoder failed');
      this.done=mix()?.release;this.active=true;
    },
    stop(){this.active=false;this.done?.()}
  };
  const voice={context:()=>ctx,hold:on=>events.push(on)};
  const original=new Map();
  for(const [key,value] of Object.entries(mock)){
    original.set(key,Object.getOwnPropertyDescriptor(globalThis,key));
    Object.defineProperty(globalThis,key,{value,configurable:true});
  }
  try{
    const panel=recordingPanel({movie,voice,toast:text=>notices.push(text),camera:{},actor:()=>'duke',
      countIn:{start:async()=>ready,cancel(){}},frame:refresh=>{if(refresh)events.push('draw');return {}},
      replay:()=>scripted?{title:'Test',start(){events.push('replay')}}:null});
    async function begin(mode){
      events.length=0;
      el('record').onclick();
      assert.equal(panel.holding,scripted);
      el('voice').value=mode;
      await form.onsubmit({preventDefault(){}});
    }
    await begin('change');
    assert.deepEqual(events,[true,'replay','draw','record',false]);
    assert(movie.active&&mic.enabled&&!panel.holding);
    const pitch=ctx.nodes.find(n=>n.kind==='pitch');
    assert.equal(ctx.nodes.find(n=>n.kind==='source').links[0].kind,'filter');
    const processorError=pitch.onprocessorerror;
    processorError();
    assert(!movie.active&&pitch.closed&&mic.readyState==='ended');
    assert.equal(pitch.onprocessorerror,null);
    assert(!badge.hidden&&badge.textContent.includes('변조 중단'));
    assert.match(notices.at(-1),/변조/);
    await begin('original');
    processorError(); // A queued failure from the previous take is harmless.
    mic.muted=true;mic.onmute();
    mic.muted=false;mic.onunmute();
    expire(3000);
    assert(movie.active);
    mic.muted=true;mic.onmute();expire(3000);
    assert(!movie.active&&mic.readyState==='ended'&&!badge.hidden);
    assert.match(notices.at(-1),/마이크/);
    assert.equal(mic.onmute,null);assert.equal(mic.onunmute,null);
    expire(5200);assert(badge.hidden);
    await begin('original');
    mic.muted=true;mic.onmute();
    panel.shutdown();
    assert(!movie.active&&mic.readyState==='ended'&&badge.hidden);
    assert.equal(timers.size,0);
    ready=false;await begin('original');
    assert.deepEqual(events,[true,false]);assert.equal(mic.readyState,'ended');
    ready=true;failStart=true;await begin('original');
    assert.deepEqual(events,[true,'replay','draw','record',false]);
    assert(!movie.active&&mic.readyState==='ended');
    deny=true;await begin('original');panel.shutdown();
    assert.deepEqual(events,[true,false]);assert(!panel.holding);
    deny=false;failStart=false;
    const late=begin('original');
    panel.shutdown();await late;
    assert.equal(mic.readyState,'ended');assert.deepEqual(events,[true,false]);
    scripted=false;
    const previous=mic;
    await begin('mute');
    assert.equal(mic,previous);assert.deepEqual(events,['record']);
    panel.shutdown();assert(!movie.active);
    assert.equal(timers.size,0);
    console.log('recording panel · hold, mute, shutdown, processor and startup failure OK');
  }finally{
    for(const [key,descriptor] of original){
      if(descriptor)Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    }
  }
}

try{
  for(const rate of [44100,48000])for(const preset of ['prince','duke']){
    const a=await verify(rate,preset,'worklet');
    const b=await verify(rate,preset,'blocked');
    assert.deepEqual(a,b,'identical worklet and fallback samples');
  }
  await verify(48000,'duke','legacy');
  await checkRecording();
  let failures=0;
  const fallback=context(44100,'legacy');
  const effect=await createVoiceEffect(fallback,'prince',()=>failures++);
  fallback.nodes[0].onaudioprocess({inputBuffer:{getChannelData(){throw Error('lost')}}});
  effect.release();
  assert.equal(failures,1);assert(fallback.nodes.every(n=>n.disconnected===1));
  const blocked=context(48000,'blocked');
  delete blocked.createScriptProcessor;
  await assert.rejects(createVoiceEffect(blocked,'prince'),/변조/);
  await assert.rejects(createVoiceEffect(blocked,'dry'),/배역/);
  assert.equal(blocked.nodes.length,0);
  const broken=context(44100,'legacy');
  broken.createDynamicsCompressor=()=>{throw Error('compressor failed')};
  await assert.rejects(createVoiceEffect(broken,'duke'),/compressor failed/);
  assert(broken.nodes.every(n=>n.disconnected===1));
  assert.equal(urls.size,0);
}finally{
  URL.createObjectURL=createURL;URL.revokeObjectURL=revokeURL;
  if(Worklet===undefined)delete globalThis.AudioWorkletNode;
  else globalThis.AudioWorkletNode=Worklet;
}
