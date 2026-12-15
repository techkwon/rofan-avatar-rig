// node qa/3d/audio-check.mjs [55s demo.mp4] [recording of the prince's first scene]
// Use - in place of the film to check a browser take in isolation.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {scenes} from '../../public/choreography.js';
import {actLength,cue,period} from '../../public/performance.js';
globalThis.document={querySelectorAll:()=>[]};
const {articulation}=await import('../../public/royal/speech.js');
const manifest=JSON.parse(readFileSync('qa/3d/results/voices.json','utf8'));
const rate=12000;
function decode(path){
  const data=execFileSync('ffmpeg',['-v','error','-i',path,'-vn','-ac','1','-ar',String(rate),'-f','f32le','pipe:1'],{maxBuffer:16*1024*1024});
  return new Float32Array(data.buffer,data.byteOffset,data.length/4);
}
function envelope(samples){
  const step=rate/100,values=[];
  for(let i=0;i+step<=samples.length;i+=step){
    let value=0;
    for(let j=i;j<i+step;j++)value+=samples[j]**2;
    values.push(Math.sqrt(value/step));
  }
  return values;
}
const files=new Map();
for(const row of manifest.rows){
  const {key,text,slot,seconds,fileHash}=row;
  const [who,part,i]=key.split('-'),line=scenes[who][part].lines[i];
  assert.equal(line.text,text);assert.equal(line.duration,slot);
  const path='public/voices/'+key+'.mp3';
  assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'),fileHash,key);
  const pcm=decode(path);
  assert(Math.abs(pcm.length/rate-seconds)<.005&&seconds<slot,key);
  const opening=articulation(pcm,rate);
  assert(opening(0)<.01&&opening(seconds+.01)===0,key);
  let max=0;
  for(let t=0;t<slot;t+=.01){
    const value=opening(t);assert(value>=0&&value<=.811,key);max=Math.max(max,value);
  }
  assert(max>.66,key);
  files.set(key,envelope(pcm));
}
assert.equal(files.size,Object.values(scenes).flatMap(parts=>parts.flatMap(x=>x.lines)).length);
console.log('Verified clips, cue lengths and lip movement:',files.size);
function correlate(reference,observed,start){
  let xy=0,yy=0,xx=0;
  for(let i=0;i<reference.length;i++){
    const x=reference[i],y=observed[start+i]||0;
    xy+=x*y;xx+=x*x;yy+=y*y;
  }
  return xy/(Math.sqrt(xx*yy)||1);
}
function checkRecording(path,film){
  const detail=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_type,duration:format=duration','-of','json',path]));
  const {streams}=detail;
  assert.equal(streams.length,2);
  const duration=kind=>Number(streams.find(s=>s.codec_type===kind).duration||detail.format.duration);
  const video=duration('video'),audio=duration('audio');
  if(film)assert(Math.abs(video-period)<.05);
  console.log(path,{video,audio});
  assert(Math.abs(audio-video)<.35,'Silent gaps missing from audio or video');
  const recorded=envelope(decode(path));
  for(const [i,who] of (film?['prince','duke']:['prince']).entries()){
    let expected=film?i*actLength-cue(i*actLength).sceneTime:0;
    for(const [beat,line] of scenes[who][0].lines.entries()){
      const key=who+'-0-'+beat,clip=files.get(key);
      let best=0,delay=0;
      for(let d=-50;d<=50;d++){
        const score=correlate(clip,recorded,Math.round(expected*100)+d);
        if(score>best){best=score;delay=d*10}
      }
      console.log(key,expected.toFixed(2)+'s',delay+'ms',best.toFixed(3));
      assert(best>.84&&Math.abs(delay)<(film?45:185),'Audio timing mismatch: '+key);
      expected+=line.duration;
    }
  }
}
const [film,take]=process.argv.slice(2);
if(film&&film!=='-')checkRecording(film,true);
if(take)checkRecording(take,false);
