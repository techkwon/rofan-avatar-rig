// Run from regalia with node qa/geometry.mjs. This checks the head frame before
// eyelid and mouth painting. Browser close-ups are still needed for those details.
import assert from 'node:assert/strict';
import { rigs } from '../public/model.js';
import { channels } from '../public/shaders.js';
import { headFrame } from '../public/head.js';
import { expressions, motions, sample, scenes } from '../public/choreography.js';

const neutral = Object.fromEntries(channels.map(k => [k, ['eyeL','eyeR','iris'].includes(k) ? 1 : 0]));
const distance = ([x,y],[u,v]) => Math.hypot(x-u,y-v);
const area2 = ([x,y],[u,v],[a,b]) => (u-x)*(b-y)-(v-y)*(a-x);
let poses = 0, distances = 0, maxError = 0;

for (const [character,spec] of Object.entries(rigs)) {
  const [left,right,y] = spec.eyes;
  const [mouthX,mouthY,halfWidth] = spec.lip;
  const [,,x,scale] = spec.origin;
  const chinY = character === 'prince' ? 464 : 451;
  const noseY = character === 'prince' ? 354 : 347;
  const points = {
    eyeL:[left,y], eyeR:[right,y], nose:[x,noseY],
    lipL:[mouthX-halfWidth,mouthY], lipR:[mouthX+halfWidth,mouthY],
    mouth:[mouthX,mouthY], chin:[x,chinY],
    cheekL:[x-97,y+46], cheekR:[x+97,y+46], mid:[x,y+46],
    jawL:[x-56,chinY-42], jawR:[x+56,chinY-42],
  };
  // Preserve the small asymmetry of each drawing rather than mirroring an eye.
  const spans = [];
  for (const [i,a] of Object.keys(points).entries()) {
    for (const b of Object.keys(points).slice(i+1)) {
      spans.push([a,b,distance(points[a],points[b])*scale]);
    }
  }
  const area = area2(points.eyeL,points.eyeR,points.chin)*scale*scale;
  function check(pose, label) {
    const frame = headFrame(spec,pose);
    const q = {};
    for (const [key,[u,v]] of Object.entries(points)) q[key] = frame.map(u,v);
    for (const [a,b,expected] of spans) {
      const error = Math.abs(distance(q[a],q[b])-expected);
      assert(error < .001, character+' '+label+' '+a+' to '+b+' drift: '+error);
      maxError = Math.max(maxError,error);
      distances++;
    }
    const signedArea = area2(q.eyeL,q.eyeR,q.chin);
    assert(Math.abs(signedArea/area-1)<.00005, character+' '+label+' area or handedness');
    assert(q.eyeR[0]>q.eyeL[0] && q.chin[1]>q.nose[1], character+' '+label+' flipped');
    const midpoint = q.cheekL.map((v,i)=>(v+q.cheekR[i])/2);
    assert(distance(midpoint,q.mid)<.001, character+' '+label+' cheek midpoint');
    poses++;
    return q;
  }
  const base = check(neutral,'neutral');
  const noRoll = base.eyeR[1]-base.eyeL[1];
  for (const yaw of [-1,0,1]) for (const pitch of [-1,0,1]) for (const roll of [-1,0,1]) {
    for (const twist of [-1,1]) for (const bodyX of [-1,1]) for (const bow of [0,1]) {
      check({...neutral,yaw,pitch,roll,twist,bodyX,bow,wind:1,breath:twist,
        sway:-bodyX,jump:bow,bodyY:bodyX,mouth:1,smile:pitch,eyeL:0,eyeR:1.35,
        lockL:twist,lockR:-twist,hair:-roll,fringe:yaw,earring:roll,time:poses/60},
        'extreme '+[yaw,pitch,roll,twist,bodyX,bow].join('/'));
    }
  }
  // An entirely frozen face would also conserve every distance.
  for (const roll of [-1,1]) {
    const q = check({...neutral,roll},'roll '+roll);
    assert((q.eyeR[1]-q.eyeL[1]-noRoll)*roll>.1,character+' roll direction or frozen head');
  }
  const scripts = [
    ...expressions.map((_,emotion)=>({emotion})),
    ...motions.map((_,motion)=>({motion})),
    ...scenes[character].map((_,scene)=>({scene})),
  ];
  for (const script of scripts) {
    const beats = new Set();
    const id = JSON.stringify(script);
    for(let f=0;f<60*30;f++){
      const time=f/60;
      const act=sample({character,...script,time,sceneTime:time,motionTime:time});
      if(act.sceneDone||act.motionDone||('emotion' in script&&time>=6)) break;
      const pose={...neutral,time};
      for(const [key,value] of Object.entries(act.pose)) pose[key]+=value;
      check(pose,id+' frame '+f);
      if(act.text) beats.add(act.beat);
    }
    if('scene' in script)assert.equal(beats.size,scenes[character][script.scene].lines.length);
  }
}
console.log({poses,distances,maxError,units:'model px'});
