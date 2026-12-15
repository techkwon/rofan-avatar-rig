// Run with node qa/3d/performance.mjs. Build the real meshes, without
// rasterizing their texture maps or requiring a DOM, GPU or network.
import assert from 'node:assert/strict';
import {period,actLength,cue,direction,speechOverrun} from '../../public/performance.js';
import {sample,scenes,motions} from '../../public/choreography.js';
import {Atelier,stride} from '../../public/royal/atelier.js';
import {assemble} from '../../public/royal/model.js';
import {perform,spin} from '../../public/royal/engine.js';
import {stageCamera} from '../../public/royal/camera.js';
import {tau,transform,lerp} from '../../public/royal/math.js';

const noop=()=>{};
const fields=new Map();
globalThis.Path2D=class {};
globalThis.document={
  querySelectorAll:()=>[],
  querySelector(key){
    if(!fields.has(key))fields.set(key,{min:-180,max:180,style:{setProperty:noop},nextElementSibling:{}});
    return fields.get(key);
  },
  createElement(tag){
    assert.equal(tag,'canvas');
    const canvas={},gradient=()=>({addColorStop:noop});
    const ctx=new Proxy({canvas,createLinearGradient:gradient,createRadialGradient:gradient},
      {get:(o,key)=>o[key]??noop});
    canvas.getContext=()=>ctx;
    return canvas;
  }
};
const {groups,params,manual}=await import('../../public/controls.js');
const {poseSolver}=await import('../../public/physics.js');
const {director}=await import('../../public/royal/director.js');
for(const [,,rows] of groups)for(const [key,,min=-1,max=1,rest=0] of rows){
  params[key]={min,max,rest};
  manual[key]=rest;
}
const performers=['prince','duke'];
const near=(a,b,label)=>assert(Math.abs(a-b)<1e-8,label+' '+a+' ≠ '+b);
// A 1.19 s display stall crossed the prince's first spoken cue by 1.083 s.
// Mid-line stalls must keep tracking the audio that is already playing.
near(speechOverrun(cue(13.593).sceneTime,1.19,scenes.prince[0].lines),1.083,'opening line');
for(const scene of Object.values(scenes).flat()){
  near(speechOverrun(0,.32,scene.lines,true),.32,'first manual frame');
  near(speechOverrun(0,.32,scene.lines,false),0,'first frame already played');
  let t=0;
  for(const {duration} of scene.lines){
    near(speechOverrun(t-.01,.04,scene.lines),0,'normal playback');
    near(speechOverrun(t-.02,.35,scene.lines),.33,'stalled at cue');
    near(speechOverrun(t+.02,.44,scene.lines),0,'already playing');
    t+=duration;
  }
  near(speechOverrun(t-.02,.35,scene.lines),0,'end of scene');
}
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const dt=1/60,zero={x:0,y:0};
const opts={tracking:false,pointer:zero,blink:false,breathe:true,idle:true,physics:true};
function extend(intervals,i){
  if(intervals.at(-1)?.[1]!==i)intervals.push([i,i]);
  intervals.at(-1)[1]++;
}

// Sample halfway through every centisecond to disambiguate both inclusive
// and exclusive ends of the two authored wink intervals.
function checkDemo(){
  assert.equal(period,55);
  assert.equal(actLength,27.5);
  assert.deepEqual(cue(period),cue(0));
  const starts=[0,360,700,1370,2750,3110,3450,4120];
  const steps=[],winks=[],closed=[],lines=[new Map(),new Map()];
  const live=director(noop,noop),solve=poseSolver();
  let previous;
  for(let i=0;i<period*100;i++){
    const time=(i+.5)/100,block=cue(time),act=sample({time,...block});
    const step=starts.findLastIndex(t=>t<=i),actor=Number(i>=2750);
    assert.equal(block.step,step);
    assert.equal(block.index,step%4);
    assert.equal(block.character,performers[actor]);
    assert.equal(block.duke,Boolean(actor));
    assert.equal(block.motion,[1,3,6,-1,1,3,8,-1][step]);
    assert.equal(block.zoom,[1,2,0,0][block.index]);
    assert.equal(block.scene,block.index===3?0:-1);
    near(block.motionTime,time-starts[step]/100,'동작 시간');
    if(i===starts[step])steps.push(block.step);
    const shot=direction(time,act.progress,block.scene);
    const repeat=direction(time+period,act.progress,block.scene);
    near(shot.angle,repeat.angle,'반복 시점');
    near(shot.pitch,repeat.pitch,'반복 고도');
    // Let the live camera finish its easing and compare to the film cue.
    const camera=live.camera(3,time,act,block.scene);
    near(wrap(camera.angle-shot.angle),0,'라이브 시점');
    near(camera.pitch,shot.pitch,'라이브 고도');
    if(previous&&previous.step===step){
      assert(Math.abs(shot.angle-previous.angle)<.021,'카메라 각도 불연속 '+time);
      assert(Math.abs(shot.pitch-previous.pitch)<.002,'카메라 고도 불연속 '+time);
    }
    previous={step,...shot};
    if(block.scene===0){
      near(block.sceneTime,block.motionTime,'장면 시간');
      assert.deepEqual(shot,direction(null,act.progress,0));
      if(!act.sceneDone){
        const line=scenes[block.character][0].lines[act.beat];
        assert.equal(act.text,line.text);
        assert.equal(act.zoom,line.zoom);
        const seen=lines[actor];
        seen.set(act.text,(seen.get(act.text)??0)+1);
      }else assert.equal(act.text,'');
    }else assert.equal(act.beat,-1);
    if(act.emotion===5){
      assert.equal(block.character,'prince');
      assert.equal(manual.eyeR+act.pose.eyeR,0);
      assert(manual.eyeL+act.pose.eyeL>.5);
      extend(winks,i);
    }
    // Isolate the performed wink from the optional random blink. Smoothing
    // should neither lose nor prolong either one-eyed closure.
    const p=solve(time,.01,act.pose,opts);
    if(p.eyeR<.15&&p.eyeL>.5)extend(closed,i);
  }
  assert.deepEqual(steps,[0,1,2,3,4,5,6,7]);
  assert.deepEqual(winks,[[453,543],[2445,2538]]);
  assert.equal(closed.length,winks.length);
  for(const [i,[a,b]] of closed.entries()){
    const [start,end]=winks[i];
    assert(a>=start&&a-start<=12&&b>=end&&b-end<=12,'윙크 응답 시간');
    assert(b-a>=75&&b-a<=105,'윙크 눈 감김 길이');
  }
  for(const [n,name] of performers.entries()){
    const script=scenes[name][0].lines;
    assert.equal(script.length,3);
    assert.deepEqual([...lines[n]],script.map(l=>[l.text,Math.round(l.duration*100)]));
  }
  // The prince turns in the waltz. During the duke's pledge the camera
  // orbits him instead. Both turns finish before dialogue starts.
  near(spin(5.75)-spin(.85),tau,'황태자 왈츠');
  near(direction(41.15,0,-1).angle-direction(34.5,0,-1).angle,tau,'대공 회전');
  near(direction(0,0,-1).angle,-.804,'황태자 시작');
  near(direction(actLength,0,-1).angle,.804,'대공 시작');
  return winks.map(([a,b])=>(b-a)/100);
}

// Select six rest-space extrema for each part from actual indexed vertices.
// Keep both bone influences so a finger or lock of hair can move separately.
function landmarks(duke){
  const mesh=new Atelier();
  for(const map of ['portrait','full'])mesh.texture(map,{});
  const {batches,indices,vertices:v,joints}=assemble(mesh,duke);
  const marks=[];
  for(const part of ['head','hair','fringe','gloveL','gloveR','bootL','bootR']){
    const ends=Array(6).fill(null);
    for(const batch of batches)if(batch.part===part){
      for(let i=batch.start;i<batch.start+batch.count;i++){
        const base=indices[i]*stride;
        for(let k=0;k<3;k++){
          if(ends[k]===null||v[base+k]<v[ends[k]+k])ends[k]=base;
          if(ends[k+3]===null||v[base+k]>v[ends[k+3]+k])ends[k+3]=base;
        }
      }
    }
    assert(!ends.includes(null),'메시 누락 '+part);
    for(const j of new Set(ends)){
      const p=v.slice(j,j+3),a=joints[v[j+12]],b=joints[v[j+13]],weight=v[j+14];
      marks.push({part,at:bones=>lerp(transform(bones[a],p),transform(bones[b],p),weight)});
    }
  }
  return marks;
}

// Stage dimensions in CSS pixels. A narrow stage can still have the
// desktop controls. The last two columns are dialogue height and inset.
const screens=[
  [320,720,93,53],[390,469,71,53],[596,333,71,53],[392,243,93,53],
  [518,740,88,86],[768,360,88,86],[1080,592,102,86]
];
let frames=0,views=0,projections=0,maxPixelError=0;
const worst={frame:{px:Infinity},dialogue:{px:Infinity}};
function checkViews(bones,marks,label,role){
  const world=marks.map(m=>[m.part,m.at(bones)]);
  for(const [w,h,dialogue,inset] of screens)for(const degrees of [0,90,180]){
    const bottom=role?dialogue+inset:undefined;
    const camera=stageCamera({w,h,zoom:0,angle:degrees*tau/360,shift:zero,
      reserve:role?dialogue+9:0,bottom},bones);
    const m=camera.matrix;
    for(const [part,point] of world){
      const {x,y,depth}=camera.project(point);
      const gap=Math.min(x,w-x,y,h-y);
      assert(Number.isFinite(gap)&&depth>0,'유효하지 않은 투영 '+label+' '+part);
      // Check the shader's perspective divide independently of project().
      const [cx,cy,cz]=transform(m,point);
      const cw=m[3]*point[0]+m[7]*point[1]+m[11]*point[2]+m[15];
      assert(Math.abs(cz)<cw,'깊이 클리핑 '+label+' '+part);
      maxPixelError=Math.max(maxPixelError,Math.abs((1+cx/cw)*w/2-x),Math.abs((1-cy/cw)*h/2-y));
      const note=px=>({px,label,w,h,degrees,part,x,y,bottom});
      if(gap<worst.frame.px)worst.frame=note(gap);
      if(role&&h-bottom-y<worst.dialogue.px)worst.dialogue=note(h-bottom-y);
      projections++;
    }
    views++;
  }
  frames++;
}

const winks=checkDemo();
for(const character of performers){
  const duke=character==='duke',marks=landmarks(duke),live=director(noop,noop);
  const tracks=[...[4,5,6,7,8].map(motion=>({motion})),...scenes[character].map((_,scene)=>({scene}))];
  for(const track of tracks){
    const solve=poseSolver(),lines=scenes[character][track.scene]?.lines;
    const title=lines?scenes[character][track.scene].title:motions[track.motion];
    const beats=new Set();
    for(let i=0;i<60*20;i++){
      const time=i/60,act=sample({character,...track,time,motionTime:time,sceneTime:time});
      if(act.motionDone||act.sceneDone)break;
      const p=solve(time,dt,act.pose,opts);
      live.act(p,time,track.motion??-1,0,lines,act.beat);
      if(i%4!==0||(lines&&act.zoom!==0))continue;
      beats.add(act.beat);
      checkViews(perform(p,duke),marks,character+' '+title+' '+time.toFixed(3)+'s',Boolean(lines));
    }
    const expected=lines?lines.map((line,i)=>line.zoom===0?i:-1).filter(i=>i>=0):[-1];
    assert.deepEqual([...beats],expected,title+' 전신 장면 누락');
  }
}
for(const [key,value] of Object.entries(worst))
  assert(value.px>=0,key+' 경계 밖 '+JSON.stringify(value));
assert(maxPixelError<.002,'투영 행렬 불일치 '+maxPixelError);
console.log(JSON.stringify({duration:period,lines:6,winks,frames,views,projections,
  canvasMargin:+worst.frame.px.toFixed(2),dialogueMargin:+worst.dialogue.px.toFixed(2),
  maxPixelError:+maxPixelError.toFixed(6)}));
