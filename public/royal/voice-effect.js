// Self-contained so the same DSP can run inside a Blob worklet and the
// main-thread fallback, including from a bundled, offline HTML file.
function pitchShift(rate,semitones){
  const ratio=Math.pow(2,semitones/12),delta=1-ratio;
  const low=.010*rate,high=.031*rate,up=ratio>1;
  const minLag=Math.ceil(.0065*rate),maxLag=Math.floor(high-low),target=Math.round(.013*rate);
  const past=Math.round(.004*rate),future=Math.round(.0076*rate);
  const coarse=Math.max(1,Math.round(rate/6000)),fine=Math.max(1,Math.round(rate/22050));
  let size=1;
  while(size<.05*rate)size*=2;
  const left=new Float32Array(size),right=new Float32Array(size),mask=size-1;
  const fade=new Float32Array(Math.round(.0065*rate));
  for(let i=0;i<fade.length;i++)fade[i]=.5-.5*Math.cos(Math.PI*i/(fade.length-1));
  let write=0,delay=.020*rate*ratio,blend=-1,offset=0;

  // The read heads travel at the requested pitch ratio. Before one reaches
  // the end of the delay range, find the closest matching speech period for
  // the next head. One joint stereo decision keeps the channels in phase.
  function score(start,lag,step){
    const next=start+(up?-lag:lag);
    let energy=1e-12,correlation=0;
    for(let n=-past;n<=future;n+=step){
      const a=(start+n)&mask,b=(next+n)&mask;
      const x=left[a],y=right[a],u=left[b],v=right[b];
      correlation+=x*u+y*v;
      energy+=x*x+y*y+u*u+v*v;
    }
    const distance=(lag-target)/rate;
    return 2*correlation/energy-95*distance*distance;
  }
  function handoff(start){
    // Reserve dense sampling for the winning neighbourhood. The worklet
    // must finish its whole search inside a single audio render quantum.
    let lag=target,best=score(start,lag,coarse);
    for(let i=minLag;i<=maxLag;i+=coarse){
      const value=score(start,i,coarse);
      if(value>best){best=value;lag=i}
    }
    const lo=Math.max(minLag,lag-coarse),hi=Math.min(maxLag,lag+coarse);
    best=-Infinity;
    for(let i=lo;i<=hi;i++){
      const value=score(start,i,fine);
      if(value>best){best=value;lag=i}
    }
    // Fractional period refinement avoids a tiny click on exposed vowels.
    if(lag>minLag&&lag<maxLag){
      const a=score(start,lag-1,fine),b=score(start,lag+1,fine),curve=a+b-2*best;
      if(curve< -1e-12)lag+=Math.max(-.5,Math.min(.5,.5*(a-b)/curve));
    }
    return up?-lag:lag;
  }
  function sample(data,position){
    const i=Math.floor(position),t=position-i;
    const a=data[(i-1)&mask],b=data[i&mask],c=data[(i+1)&mask],d=data[(i+2)&mask];
    return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
  }
  return function render(x,y,outL,outR){
    for(let i=0;i<outL.length;i++){
      left[write]=x[i];right[write]=y[i];
      const pos=write-delay;
      if(blend<0&&(up?delay<=low:delay>=high)){
        offset=handoff(Math.floor(pos));blend=0;
      }
      let a=sample(left,pos),b=sample(right,pos);
      if(blend>=0){
        const weight=fade[blend++];
        a+=(sample(left,pos+offset)-a)*weight;
        b+=(sample(right,pos+offset)-b)*weight;
        if(blend===fade.length){delay-=offset;blend=-1}
      }
      outL[i]=a;
      if(outR)outR[i]=b;
      write=(write+1)&mask;delay+=delta;
    }
  };
}

const modules=new WeakMap();
const processor='regalia-voice-pitch';
async function install(context){
  const source=`const makePitch=${pitchShift.toString()};
    registerProcessor('${processor}',class extends AudioWorkletProcessor{
      constructor(options){
        super();
        this.render=makePitch(sampleRate,options.processorOptions.semitones);
        this.active=true;
        this.port.onmessage=()=>{this.active=false};
      }
      process(inputs,outputs){
        if(!this.active)return false;
        const x=inputs[0],y=outputs[0];
        if(x[0]&&y[0])this.render(x[0],x[1]||x[0],y[0],y[1]);
        return true;
      }
    });`;
  const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
  try{await context.audioWorklet.addModule(url)}
  finally{URL.revokeObjectURL(url)}
}

async function makePitchNode(context,semitones,failed){
  if(context.audioWorklet&&typeof AudioWorkletNode==='function'){
    try{
      if(!modules.has(context))modules.set(context,install(context));
      await modules.get(context);
      const node=new AudioWorkletNode(context,processor,{
        numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],
        channelCount:2,channelCountMode:'clamped-max',processorOptions:{semitones}
      });
      node.onprocessorerror=failed;
      return {node,stop(){
        node.onprocessorerror=null;
        node.port.postMessage('stop');node.port.close();
      }};
    }catch{
      // Some local-file or CSP configurations reject Blob audio modules.
      // Only the same pitch shifter is an acceptable fallback, never dry audio.
    }
  }
  if(typeof context.createScriptProcessor!=='function')throw Error('이 환경에서는 음성 변조를 사용할 수 없습니다.');
  const render=pitchShift(context.sampleRate,semitones);
  const node=context.createScriptProcessor(1024,2,2);
  node.onaudioprocess=({inputBuffer:x,outputBuffer:y})=>{
    try{
      const left=x.getChannelData(0);
      render(left,x.numberOfChannels>1?x.getChannelData(1):left,y.getChannelData(0),
        y.numberOfChannels>1?y.getChannelData(1):null);
    }catch{failed()}
  };
  return {node,stop(){node.onaudioprocess=null}};
}

// The caller owns the microphone, recording destination and context lifetime.
// The only path between the returned nodes passes through the pitch shifter.
export async function createVoiceEffect(context,preset,onFailure=()=>{}){
  if(preset!=='prince'&&preset!=='duke')throw Error('변조할 배역을 선택해 주세요.');
  if(!context||context.state==='closed'||!Number.isFinite(context.sampleRate)||context.sampleRate<=0)
    throw Error('오디오 장치를 초기화할 수 없습니다.');
  const prince=preset==='prince';
  const pitch=await makePitchNode(context,prince?1.6:-2.5,failed);
  const nodes=[pitch.node];
  let released=false;
  function release(){
    if(released)return;
    released=true;
    pitch.stop();
    for(const node of nodes)node.disconnect();
  }
  function failed(){
    if(released)return;
    // A failed processor outputs silence indefinitely. Stop this graph and
    // notify the recorder without ever reconnecting the microphone directly.
    try{release()}finally{onFailure()}
  }
  function filter(type,frequency,gain,q=.707){
    const node=context.createBiquadFilter();
    nodes.push(node);
    node.type=type;
    node.frequency.value=frequency;
    node.gain.value=gain;
    node.Q.value=q;
    return node;
  }
  try{
    const input=filter('highpass',prince?82:68,0,-3);
    const warmth=filter('lowshelf',215,prince?-1.1:2.2);
    const clarity=filter('peaking',prince?3100:2550,prince?2.1:.85,.88);
    const air=filter('highshelf',5250,prince?1.05:-1.55);
    const output=context.createDynamicsCompressor();
    nodes.push(output);
    output.threshold.value=-15;
    output.knee.value=12;
    output.ratio.value=2.8;
    output.attack.value=.005;
    output.release.value=.14;
    input.connect(pitch.node);
    pitch.node.connect(warmth);
    warmth.connect(clarity);
    clarity.connect(air);
    air.connect(output);
    return {input,output,release};
  }catch(error){
    release();
    throw error;
  }
}
