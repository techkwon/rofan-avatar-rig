// The same mesh builders, pose, face textures and shader as the stage.
// The study mesh is only decoded on this page.
import {Atelier,stride} from '../../public/royal/atelier.js';
import {sculpt} from '../../public/royal/sculpt.js';
import {hair} from '../../public/royal/hair.js';
import {expression} from '../../public/royal/expression.js';
import {earring} from '../../public/royal/earring.js';
import {jawTravel,hinge} from '../../public/royal/cranium.js';
import {theatre} from '../../public/royal/engine.js';
import {groups} from '../../public/controls.js';

const $=key=>document.getElementById(key);
const input=id=>/** @type {HTMLInputElement} */($(id));
const link=id=>/** @type {HTMLAnchorElement} */($(id));
const all=key=>[...document.querySelectorAll(key)];
const choose=(key,value)=>all('[data-'+key+']').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset[key]===value)));
const mobile=matchMedia('(max-width: 770px)');
const models=new Map();
const initial=new URLSearchParams(location.search).get('angle');
const artView=initial==='art';
const theta=artView?32:initial&&/^-?\d{1,2}$/.test(initial)&&Math.abs(+initial)<=90?+initial:68;
const state={actor:location.hash==='#duke'?'duke':'prince',mode:'blend',turning:false,theta,artView,open:0};
const canvas=document.createElement('canvas');
const layers=['bone','blend','skin'].map(key=>/** @type {HTMLCanvasElement} */($(key)).getContext('2d'));
const render=Object.fromEntries(groups.flatMap(g=>Array.isArray(g[2])?g[2].map(([key,,,,rest=0])=>[key,rest]):[]));
const still={...render,time:1.6,motion:-1,motionTime:0};
let stage,skull,pending=false;

async function bones(){
  const data=$('geometry');
  const bytes=Uint8Array.from(atob(data.textContent.trim()),c=>c.charCodeAt(0));
  data.remove();
  const flow=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const raw=await new Response(flow).arrayBuffer();
  const [n,triangles,split]=new Uint32Array(raw,0,3);
  const source=new Float32Array(raw,12,n*3),indices=new Uint32Array(raw,12+n*12,triangles*3);
  const sky=new Uint8Array(raw,12+12*(n+triangles),n);
  const vertices=new Float32Array(n*stride);
  for(let i=0;i<n;i++){
    const k=i*stride,lower=i>=split;
    const x=source[3*i],y=source[3*i+1],z=source[3*i+2];
    vertices[k]=x;vertices[k+1]=y;vertices[k+2]=z;
    const teeth=y>169.75&&y<172.25&&Math.abs(x)<2.74&&z>3;
    const ivory=teeth?[.996,.935,.851]:lower?[.964,.682,.369]:[.92,.867,.79];
    const ao=.39+.61*(sky[i]/255)**.69;
    vertices[k+8]=ivory[0]*ao;vertices[k+9]=ivory[1]*ao;vertices[k+10]=ivory[2]*ao;
    if(lower){
      const [dy,dz]=jawTravel(y,z);
      vertices[k+15]=8;vertices[k+17]=dy;vertices[k+19]=dz;
    }
  }
  // Recompute area-weighted normals after the non-uniform fit.
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*stride,b=indices[i+1]*stride,c=indices[i+2]*stride;
    const x=vertices[b]-vertices[a],y=vertices[b+1]-vertices[a+1],z=vertices[b+2]-vertices[a+2];
    const u=vertices[c]-vertices[a],v=vertices[c+1]-vertices[a+1],w=vertices[c+2]-vertices[a+2];
    for(let j=i;j<i+3;j++){
      const k=indices[j]*stride;
      vertices[k+3]+=y*w-z*v;vertices[k+4]+=z*u-x*w;vertices[k+5]+=x*v-y*u;
    }
  }
  for(let k=0;k<vertices.length;k+=stride){
    const len=Math.hypot(vertices[k+3],vertices[k+4],vertices[k+5])||1;
    for(let j=3;j<=5;j++)vertices[k+j]/=len;
  }
  return {vertices,indices,batches:[{map:'',part:'cranium',start:0,count:indices.length}],
    joints:['head'],textures:new Map(),duke:false};
}
async function prepare(who){
  const duke=who==='duke';
  const img=/** @type {HTMLImageElement} */($(who+'Art'));
  await img.decode();
  const mesh=new Atelier();
  mesh.texture('portrait',img);
  for(const build of [sculpt,expression,hair,earring])build(mesh,duke);
  return {duke,...mesh.finish()};
}
function put(context,source,alpha=1,clear=true){
  const view=context.canvas;
  if(view.width!==canvas.width||view.height!==canvas.height){view.width=canvas.width;view.height=canvas.height}
  if(clear)context.clearRect(0,0,view.width,view.height);
  context.globalAlpha=alpha;context.drawImage(source,0,0);context.globalAlpha=1;
}
function draw(){
  const model=models.get(state.actor);
  if(!model||!skull)return;
  const [bone,blend,skin]=layers;
  const small=mobile.matches,active=state.turning||drag;
  const w=active?small?420:464:small?790:914,h=Math.round(w*1.064);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const pose={...still,mouth:state.open};
  const opts={w,h,angle:Math.PI/180*state.theta,shift:{x:0,y:0},target:[0,177.64,.22],
    pitch:state.artView?-7*Math.PI/180:0,zoom:2.412,shade:!active,light:.076,radiance:0};
  if(!small||state.mode!=='skin'){
    const frame=stage(skull,pose,opts);
    put(bone,canvas);
    const joint=frame.at('head',[state.theta<0?-hinge[0]:hinge[0],hinge[1],hinge[2]]);
    const marker=$('joint');
    marker.style.left=100*joint.x/w+'%';marker.style.top=100*joint.y/h+'%';
    marker.hidden=Math.abs(state.theta)<36;
  }
  if(!small||state.mode==='blend'){
    stage(model,pose,{...opts,hidden:new Set(['hair','fringe','earring','drop'])});
    put(blend,canvas);
    put(blend,bone.canvas,Number(input('opacity').value)/100,false);
  }
  if(!small||state.mode==='skin'){
    stage(model,pose,{...opts,radiance:.49});
    put(skin,canvas);
  }
  const error=canvas.getContext('webgl2').getError();
  if(error)throw Error('WebGL '+error);
  document.body.dataset.render=state.actor+'|'+state.theta+'|'+Math.round(state.open*100)+'|'+state.mode;
}
function failed(err){
  state.turning=false;
  console.error(err);
  const note=$('status');note.hidden=false;
  note.textContent='골격을 그릴 수 없습니다. WebGL 2가 지원되는 최신 브라우저로 열거나 원화 비교 화면을 이용해 주세요.';
  document.body.dataset.error=String(err);
}
function refresh(){
  if(pending)return;
  pending=true;
  requestAnimationFrame(()=>{pending=false;try{draw()}catch(e){failed(e)}});
}

function report(){
  const val=state.theta;
  input('angle').valueAsNumber=val;
  $('degrees').textContent=state.artView?'32° · −7°':val+'°';
  $('heading').textContent=state.artView?'원화 사선':!val?'정면':(val>0?'왼쪽 ':'오른쪽 ')+Math.abs(val)+'°';
  input('mouth').valueAsNumber=Math.round(100*state.open);
  $('opening').textContent=input('mouth').value+'%';
  $('density').textContent=input('opacity').value+'%';
  choose('theta',state.artView?'art':String(val));
  const stageAngle=state.artView?'art':(val<0?'right-':'')+Math.abs(val);
  const plateAngle=state.artView?'art':15*Math.round(val/15);
  link('stage').hash=state.actor+'-'+stageAngle;
  link('angles').search='actor='+state.actor+'&angle='+plateAngle;
  refresh();
}
const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve()));
let job=0;
async function select(actor){
  const ticket=++job;
  state.actor=actor;choose('actor',actor);
  if(!models.has(actor)){
    $('status').hidden=false;
    $('status').textContent='얼굴과 골격을 맞추고 있습니다';
    await nextFrame();
    if(ticket!==job)return;
    models.set(actor,await prepare(actor));
  }
  if(ticket===job){
    $('status').hidden=true;
    report();
  }
}
let drag=null,playback=0;
function play(on){
  state.turning=on;
  $('play').setAttribute('aria-pressed',String(on));
  $('play').textContent=on?'일시 정지':'자동 회전';
  cancelAnimationFrame(playback);
  if(!on){refresh();return}
  state.artView=false;
  const phase=Math.asin(state.theta/90);
  const start=performance.now();
  function frame(now){
    if(!state.turning)return;
    const t=(now-start)/1000;
    state.theta=Math.round(90*Math.sin(phase+t*.562));
    report();
    playback=requestAnimationFrame(frame);
  }
  playback=requestAnimationFrame(frame);
}
const turn=val=>{
  play(false);
  state.artView=val==='art';
  state.theta=state.artView?32:Math.max(-90,Math.min(90,Math.round(val)));
  report();
};
const mode=key=>{
  state.mode=key;
  $('panels').dataset.view=key;
  choose('mode',key);
  refresh();
};
async function init(){
  globalThis.regaliaLowMemory=mobile.matches;
  stage=theatre(canvas);
  skull=await bones();
  $('play').onclick=()=>play(!state.turning);
  input('angle').oninput=()=>turn(input('angle').valueAsNumber);
  input('mouth').oninput=()=>{state.open=input('mouth').valueAsNumber/100;report()};
  input('opacity').oninput=()=>{if(mobile.matches)mode('blend');report()};
  $('reset').onclick=()=>{
    state.open=0;input('opacity').valueAsNumber=44;mode('blend');turn(68);
  };
  for(const b of all('[data-actor]'))b.onclick=()=>select(b.dataset.actor).catch(failed);
  for(const b of all('[data-theta]'))b.onclick=()=>turn(b.dataset.theta);
  for(const b of all('[data-mode]'))b.onclick=()=>mode(b.dataset.mode);
  const panels=$('panels');
  panels.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    play(false);
    drag={id:e.pointerId,x:e.clientX,angle:state.theta};
    panels.setPointerCapture(e.pointerId);
  };
  panels.onpointermove=e=>{
    if(e.pointerId!==drag?.id)return;
    turn(drag.angle+(drag.x-e.clientX)*134/(panels.querySelector('figure:not([hidden])')?.clientWidth||panels.clientWidth));
  };
  panels.onlostpointercapture=()=>{drag=null;refresh()};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)play(false)});
  mobile.addEventListener('change',refresh);
  mode('blend');
  await select(state.actor);
}
init().catch(failed);
