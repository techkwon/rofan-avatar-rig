// Run with node qa/verify.mjs from regalia/. No DOM or third-party packages needed.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { sample, expressions, motions, scenes } from '../public/choreography.js';
import { channels, vert, frag } from '../public/shaders.js';
// No icons are mounted in the Node test.
globalThis.document={querySelectorAll:()=>[]};
const {groups,params,manual}=await import('../public/controls.js');
const {poseSolver}=await import('../public/physics.js');
const {pick}=await import('../public/gesture.js');
assert.equal(expressions.length,9);
assert.equal(motions.length,9);
const names=new Set();
for(const [, ,items] of groups)for(const [key,,min=-1,max=1,rest=0] of items){
  assert(!names.has(key));
  names.add(key);
  params[key]={min,max,rest};
  manual[key]=rest;
}
const headSource=await readFile('public/head.js','utf8');
for(const key of channels)if(key!=='time'){
  assert(names.has(key),key);
  const rendered=(vert+frag).split('p_'+key).length>=4;
  assert(rendered||headSource.includes('p.'+key),key);
}
const solve=poseSolver();
let tested=0;
for(const character of ['prince','duke']){
  const cases=[...motions.map((_,motion)=>({motion})),...expressions.map((_,emotion)=>({emotion})),...scenes[character].map((_,scene)=>({scene}))];
  for(const cfg of cases){
    const lines=new Set();
    let last=0,done=false;
    for(let f=0;f<960;f++){
      const t=f/60,act=sample({character,time:t,motionTime:t,sceneTime:t,...cfg});
      assert(act.progress>=last&&act.progress<=1);last=act.progress;
      if(act.text)lines.add(act.text);
      for(const [k,v] of Object.entries(act.pose))assert(names.has(k)&&Number.isFinite(v),k);
      const pose=solve(tested/60,1/60,act.pose,{pointer:{x:Math.sin(t),y:Math.cos(t)},tracking:true,blink:true,breathe:true,physics:true,idle:true});
      for(const key of names)assert(Number.isFinite(pose[key])&&pose[key]>=params[key].min&&pose[key]<=params[key].max,key+"="+pose[key]+" t="+t+" "+JSON.stringify(cfg));
      tested++;
      if(act.sceneDone||act.motionDone){done=true;break}
      if('emotion' in cfg&&t>6)break;
    }
    if(!('emotion' in cfg))assert(done);
    if('scene' in cfg)assert.equal(lines.size,3);
  }
  const pos={face:{x:440,y:130},cx:440,top:0,scale:1,earring:{x:494,y:201},gems:[{x:440,y:280}]};
  for(const [x,y,key] of [[494,183,'earring'],[440,280,'brooch'],[369,390,'chain'],[662,788,'armR'],[315,1200,'kneeL'],[682,1300,'cape']]){
    const hit=pick(x,y,pos,character);
    assert(key in hit.move(.6,-.5),key);
  }
}
console.log({tested,controls:names.size,scenes:scenes.prince.length+scenes.duke.length});
if(process.argv[2]){
  const url=new URL(process.argv[2]);
  const files=(await readdir('public',{recursive:true})).filter(f=>/\.(webp|svg|js|css|mjs|wasm|task|mp3)$/.test(f));
  for(let i=0;i<files.length;i+=5)await Promise.all(files.slice(i,i+5).map(async f=>{
    const r=await fetch(new URL(f,url));
    assert(r.ok,f+' '+r.status);
    assert((await readFile('public/'+f)).equals(Buffer.from(await r.arrayBuffer())),f);
  }));
  console.log('Remote assets match local files:',files.length);
}
