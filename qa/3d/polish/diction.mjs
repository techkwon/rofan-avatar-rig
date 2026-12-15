// node qa/3d/polish/diction.mjs. Real, local MP3s; simulated Web Audio clock.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {scenes} from '../../../public/choreography.js';

const root=new URL('../../../public/voices/',import.meta.url);
const {rows}=JSON.parse(readFileSync(new URL('../results/voices.json',import.meta.url)));
const clips=new Map(),rate=24000,step=rate/50;
let starts=0,offset=-1;
globalThis.document={getElementById:()=>({}),querySelectorAll:()=>[],addEventListener(){}};
globalThis.window={addEventListener(){}};
const {articulation,dialogue,loadLine}=await import('../../../public/royal/speech.js');
// There is no network fallback. The test cannot request an arbitrary path.
globalThis.fetch=async url=>{
  assert(clips.has(url),'unexpected voice request');
  return {ok:true,arrayBuffer:async()=>clips.get(url)};
};
const buffer=pcm=>({duration:pcm.length/rate,sampleRate:rate,getChannelData:()=>pcm});
globalThis.AudioContext=class{
  state='running';
  createGain(){return {gain:{},connect(){}}}
  createBufferSource(){return {connect(){},stop(){},disconnect(){},start(when,t){starts++;offset=t}}}
  decodeAudioData(samples){return buffer(samples)}
};
const context=new AudioContext();
const player=dialogue(message=>assert.fail(message));
await assert.rejects(loadLine(context,'private-dialogue'),/등록되지 않은/);

// Acoustic probes in the original recordings, in 20 ms frames.
// One round, one spread and, where present, an internal pause. Two lines
// contain no ㅗ/ㅛ/ㅜ/ㅠ. Never demand a rounded peak just to fill a range.
const probes={
  prince:[[33,12,55],[86,23],[50,116,34],[72,52,37],[0,90],[44,28],[0,119,84],[99,17],[44,52]],
  duke:[[48,11],[134,143,96],[168,140,91],[66,73],[38,128,56],[46,71],[11,89],[45,77],[132,88,74]]
};
// Measure the two bands at the probes on decoded PCM, independently of
// the mouth animation. The app has no spectral analysis or ASR dependency.
function contrast(pcm,frame){
  let low=0,high=0;
  for(let hz=700;hz<=2750;hz+=50){
    let x=0,y=0;
    for(let i=0;i<step;i++){
      const w=.5-.5*Math.cos(2*Math.PI*i/(step-1)),a=2*Math.PI*hz*i/rate;
      const s=pcm[frame*step+i]*w;
      x+=s*Math.cos(a);y+=s*Math.sin(a);
    }
    if(hz<=1550)low+=x*x+y*y;else high+=x*x+y*y;
  }
  return 10*Math.log10(low/high);
}
let maxChange=0,rests=0,pairs=0,holds=0,probed=0;
const reports=[];
for(const {key,text,fileHash,seconds,slot} of rows){
  const url=new URL(key+'.mp3',root);
  assert.equal(createHash('sha256').update(readFileSync(url)).digest('hex'),fileHash,key);
  const raw=execFileSync('ffmpeg',['-v','error','-i',fileURLToPath(url),'-vn','-ac','1',
    '-ar',String(rate),'-f','f32le','pipe:1'],{maxBuffer:2e6});
  const pcm=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4);
  clips.set(url.href,pcm);
  const [actor,part,beat]=key.split('-'),line=scenes[actor][part].lines[beat];
  assert.equal(line.text,text,key);
  assert.equal(line.duration,slot,key);
  const {opening,round,buffer:clip}=await loadLine(context,key);
  assert(Math.abs(clip.duration-seconds)<.005&&clip.duration<slot,key);
  const original=articulation(pcm,rate);
  const [o,i,pause]=probes[actor][3*Number(part)+Number(beat)];
  const at=frame=>frame*.02-.039;
  assert(round(at(i))<-.45,key+' spread');
  if(o){
    assert(round(at(o))>.45,key+' round');
    assert(contrast(pcm,o)>contrast(pcm,i)+3,key+' acoustic contrast');
    pairs++;
  }
  if(pause){
    for(let frame=pause-3;frame<=pause+3;frame++){
      assert.equal(opening(at(frame)),0,key+' silent jaw');
      assert.equal(round(at(frame)),0,key+' silent lips');
    }
    rests++;
  }
  let lo=0,hi=0;
  for(let j=0;j<=slot*200;j++){
    const t=j/200,v=round(t);
    assert(v>=-1&&v<=1,key);
    assert.equal(opening(t),original(t),key+' jaw');
    if(t>=clip.duration)assert.equal(v,0,key+' subtitle hold');
    maxChange=Math.max(maxChange,Math.abs(v-round(t-.02)));
    lo=Math.min(lo,v);hi=Math.max(hi,v);
    probed++;
  }
  if(!o)assert(hi<.2,key+' false rounding');
  // Insert 260 ms of actual digital silence without changing the caption.
  // The visemes must move with the audio, including its natural pauses.
  const shifted=new Float32Array(pcm.length+13*step);
  shifted.set(pcm,13*step);
  const later=await loadLine({decodeAudioData:()=>buffer(shifted)},key);
  assert.equal(later.round(.25),0);
  for(const frame of [i,o,pause].filter(Boolean))
    assert(Math.abs(later.round(at(frame)+.26)-round(at(frame)))<.12,key+' padded onset');
  reports.push({key,lo,hi,hold:slot-clip.duration});
}
assert.equal(clips.size,18);assert.equal(pairs,16);assert.equal(rests,8);
assert(maxChange<.46,'rounding jumps');

// Enter each spoken line late. The source offset and both pose channels
// must use the same line-local clock. Its remaining caption is silent.
for(const [actor,parts] of Object.entries(scenes))for(const [part,scene] of parts.entries()){
  player.prepare(actor,part);
  await new Promise(resolve=>setImmediate(resolve));
  let elapsed=0;
  for(const [beat,line] of scene.lines.entries()){
    const key=[actor,part,beat].join('-'),clip=await loadLine(context,key);
    const frame=probes[actor][3*part+beat][1],local=frame*.02-.039;
    const act={beat,pose:{}};
    const before=starts;
    player.play(actor,part,act,elapsed+local);
    assert.equal(starts,before+1,key);
    assert(Math.abs(offset-local)<1e-6,key);
    assert(Math.abs(act.pose.mouth-clip.opening(local))<1e-6,key);
    assert(Math.abs(act.pose.round-clip.round(local))<1e-6,key);
    player.play(actor,part,act,elapsed+(line.duration+clip.buffer.duration)/2);
    assert.deepEqual(act.pose,{mouth:0,round:0},key);
    assert.equal(starts,before+1,key);
    holds++;elapsed+=line.duration;
  }
}
player.clear();
console.log(JSON.stringify({rate,probed,rests,pairs,holds,maxChange,reports},null,2));
