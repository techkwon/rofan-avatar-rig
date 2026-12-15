import {motionReel} from './atelier/recital.js';
import {cue,speechOverrun} from './performance.js';
import {artwork,readImage} from './artwork.js';
import {pick as pickClassic} from './gesture.js';
import {icon} from './icons.js';

import {scenery} from './scenery.js';
import {createEffects} from './effects.js';
import {sample,scenes,motions,expressions} from './choreography.js';
import {scriptbook} from './scriptbook.js';
import {setSound,chime,recordOutput} from './music.js';
import {download,composite,recorder} from './capture.js';
import {poseSolver} from './physics.js';
import {mirrorMode} from './mirror.js';
import {createTracking} from './face-track.js';
import {dialogue} from './royal/speech.js';
import {countdown} from './royal/count-in.js';
import {recordingPanel} from './royal/take.js';
import * as primaryControls from './controls.js';
const {$,$$,setupControls,clamp,mark}=primaryControls;

const mode=new URLSearchParams(location.search).get('mode');
const safe=mode==='safe';
let royal=!safe&&mode!=='2d'&&mode!=='2.5d';
function media(query){
  try{return globalThis.matchMedia?.(query)}catch{return null}
}
globalThis.regaliaLowMemory=mode==='lite'||!!media('(pointer:coarse)')?.matches||
  ('deviceMemory' in navigator&&Number(navigator.deviceMemory)<=4);
let custom,renderer,loadModel,grip,pieces;
const cast={prince:['황태자','카이엘','KAEL'],duke:['북부대공','카시안','CASSIAN']};
const stage=$('#stage'),fx=$('#fx'),effects=createEffects(fx);
const pointer={x:0,y:0},shift={x:0,y:0};
let active=cache(),models=active.models,rig=poseSolver();
const tracking=createTracking();
const voice=!safe?dialogue(toast):null,countIn=!safe?countdown():null;
let mirror,takes;
const walls={};
const background=()=>walls[stage.dataset.bg];
const backdrop=scenery($('#scenery'),walls);
async function loadBackdrop(key){
  try{
    walls[key]=await readImage(key);
    backdrop.prime(key);
  }catch{
    // Each plate is optional. Keep the actor on the stage's solid colour.
    delete walls[key];
  }
}
const snapshot=composite();
const movie=recorder($('#record'),toast,recordOutput);
let framing=null,automaticBg=true;
let book,rehearsal=null,staging=null;
let freeView=false;
const sceneView=$('#sceneView');
let paint,model,character='prince',emotion=0,motion=-1,scene=-1,motionStart=0,sceneStart=0,
    zoom=1,targetZoom=1,demo=false,demoStart=0,demoStep=-1,sound=false,time=0,manualMode=false;
let w=0,h=0,lastTime=0,uiTime=-1,shownEmotion=-1,shownZoom=-1,toastTimer,spoken='',poseNow;
const verified=new Set();
let selection=0,pendingCast=null,firstFrame=true,failed=false,hasSalute=true,gl,lossTimer;
const pressed=(el,active)=>el.setAttribute('aria-pressed',String(active));
function select(q,active){$$(q).forEach((b,i)=>pressed(b,i===active))}
function toast(text,duration=1500){
  clearTimeout(toastTimer);$('#notice').textContent=text;$('#notice').classList.add('show');
  toastTimer=setTimeout(()=>$('#notice').classList.remove('show'),duration);
}
function animate(el,frames,duration){
  try{el.animate?.(frames,{duration})}catch{} // Cosmetic transitions are optional.
}
// Keep two render targets. A canvas cannot alternate WebGL and Canvas2D.
// Both stages use this controller's clock, capture pipeline and camera stream.
let ink=null,atelier=null,primary=null,changeId=0,requested=null,reel;
let canvas=$('#player'),displayed=canvas;
// Keep the last complete actor on stage while the next canvas is drawn off
// screen. Swap them as a single DOM operation to avoid double facial contours.
function presentSurface(){
  if(displayed===canvas)return;
  displayed.removeAttribute('id');
  canvas.id='player';
  displayed.replaceWith(canvas);
  displayed=canvas;
}
let {params,manual,renderValues,hidden}=primaryControls;
const royalTitle=document.title;
function chooseEngine(){
  for(const link of $$('#dimension a')){
    if(link.dataset.engine===(royal?'royal':'classic'))link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
}
function listMotions(){
  const symbols=['nod','tilt','chat','wind','bow','step','waltz','jump','heart'];
  buttons('#motions',ink?.motions||motions,(s,i)=>(ink?ink.motionIcon(i):icon(symbols[i]))+s,
    i=>{const repeat=motion===i;stop();if(!repeat)startMotion(i)});
  select('#motions button',motion);
}
async function openEngine(next,initial=false){
  const id=++changeId,nav=$('#dimension');
  if(!initial&&next===royal){nav.removeAttribute('aria-busy');return}
  nav.setAttribute('aria-busy','true');
  try{
    if(!next&&!atelier){
      const {createAtelier}=await import('./atelier/stage.js');
      if(id!==changeId)return;
      const view=createAtelier(primary.canvas,toast);
      atelier={...cache(),view,load:view.loadModel};
    }
    const target=next?primary:atelier;
    const desiredCast=()=>pendingCast?.key??character;
    let key=character;
    if(!initial){
      // The selected actor may still be loading on the previous stage.
      // Resolve that choice in the new engine without waiting for old textures.
      for(;;){
        key=desiredCast();
        await fetchActor(target,key);
        if(id!==changeId||failed)return;
        if(key===desiredCast())break;
      }
    }
    if(next&&(!primary.paint||primary.gl?.isContextLost())){
      primary.paint=renderer(primary.canvas);
      primary.gl=primary.canvas.getContext('webgl2');
      if(!primary.gl||primary.gl.isContextLost())throw Error('WebGL 2를 열 수 없습니다.');
    }
    if(id!==changeId)return;
    const previous=manual,carry=pendingCast;
    selection++;pendingCast=null;fingers.clear();drag=grab=null;pull={};
    custom?.release();ink?.leave();
    royal=next;ink=next?null:atelier.view;custom=next?primary.director:null;
    document.documentElement.dataset.render=royal?'royal':'classic';
    document.title=royal?royalTitle:'Rêverie · 로판 아바타 리그 2.5D';
    active=target;models=active.models;rig=ink?.rig||primary.rig;
    gl=royal?primary.gl:null;paint=ink?.paint||primary.paint;
    canvas=ink?.canvas||primary.canvas;
    if(initial)presentSurface();
    if(ink)ink.join(editControl);
    ({params,manual,renderValues,hidden}=ink?.controls||primaryControls);
    for(const k of Object.keys(params))if(k in previous)manual[k]=previous[k];
    listMotions();chooseEngine();shownEmotion=shownZoom=-1;uiTime=-1;
    if(!initial){
      const pan={...shift};
      size();Object.assign(shift,pan);
      poseNow=null;
      carry?.ready();
      if(model!==models[key])setCast(key);
      // Preserve a script, voice playback, gesture phase, camera and zoom.
      const url=new URL(location.href);
      if(royal)url.searchParams.delete('mode');else url.searchParams.set('mode','2d');
      url.hash=demo?'demo':reel?.active&&ink?'motion':character+(targetZoom>=1.6?'-face':targetZoom<=.4?'-full':'');
      try{history.replaceState(history.state,'',url.href)}catch{}
      const other=key==='duke'?'prince':'duke';
      if(!globalThis.regaliaLowMemory)fetchActor(target,other).catch(()=>{});
    }
  }catch(error){
    if(id!==changeId)return;
    if(initial||active===(next?primary:atelier))throw error;
    toast(next?'이 기기에서 3D를 열 수 없습니다. 2.5D 무대를 유지합니다.':'2.5D 원화를 불러오지 못했습니다. 다시 선택해 주세요.',3700);
  }finally{
    if(id===changeId)nav.removeAttribute('aria-busy');
  }
}
function cache(){return {models:{},loading:{}}}
function fetchActor(engine,key){
  if(engine.models[key])return Promise.resolve(engine.models[key]);
  return engine.loading[key]??=engine.load(key).then(model=>engine.models[key]=model)
    .finally(()=>delete engine.loading[key]);
}


function loadCast(key){return fetchActor(active,key)}
// A late download may fill the cache, but only the newest selection can
// change the visible actor. A failed background preload is retried on demand.
function withCast(key,ready){
  const ticket=++selection;
  pendingCast=models[key]?null:{key,ready};
  if(!pendingCast){ready();return}
  if(model)toast(cast[key][1]+' 준비 중');
  loadCast(key).then(()=>{
    if(failed||ticket!==selection)return;
    pendingCast=null;ready();
  }).catch(error=>{
    if(ticket!==selection)return;
    pendingCast=null;
    if(firstFrame){recover(error);return}
    stop();toast(cast[key][1]+'을 불러오지 못했습니다. 다시 선택해 주세요.',4000);
  });
}
function buttons(selector,labels,draw,handler){
  const root=$(selector);
  root.textContent='';
  labels.forEach((name,i)=>{
    const b=document.createElement('button');
    b.innerHTML=draw(name,i);b.onclick=()=>handler(i);b.setAttribute('aria-label',name);root.append(b);
  });
}
function setCast(key){
  character=key;model=models[key];stage.dataset.cast=key;
  if(automaticBg)chooseBg(key==='duke'?'north':'palace');
  const [rank,name,roman]=cast[key];
  const notice=$('#notice');
  if(Object.values(cast).some(([,actor])=>notice.textContent===actor+' 준비 중')){
    notice.classList.remove('show');notice.textContent='';
  }
  book.show(key,name);
  $('#rank').textContent=rank;$('#name').textContent=name;$('#roman').textContent=roman;
  select('#cast button',key==='prince'?0:1);
  if(royal){
    const available=new Set(model.batches.map(b=>b.part));
    for(const label of $$('#layers [data-part]'))label.hidden=label.dataset.part!=='wire'&&!available.has(label.dataset.part);
  }else if(ink){
    ink.setCast(model);
  }else{
    hasSalute=model.parts.some(part=>part.type===8);
    $('#layers [data-part="8"]').hidden=!hasSalute;
  }
  if(!ink)for(const sheet of royal?[key+'-expressions']:[key+'-emoji','extra'])
    $('#expressions').style.setProperty('--'+sheet,'url("'+artwork(sheet)+'")');
  buttons('#expressions',ink?.expressions||expressions,(label,i)=>{
    if(ink)return ink.emote(label,i);
    const sheet=royal?key+'-expressions':i<6?key+'-emoji':'extra';
    const row=royal?Math.floor(i/3)*50:i<6?Math.floor(i/3)*100:Number(key==='duke')*100;
    return '<span class="emote" style="--img:var(--'+sheet+');--x:'+i%3*50+'%;--y:'+row+'%"></span>'+label;
  },i=>{mirror.stop();stop();clearOffsets();emotion=i;chime('click');effects.burst(w*.5,h*.25,'touch')});
  buttons('#scenes',scenes[key].map(s=>s.title),(title,i)=>
    icon((key==='prince'?['waltz','letter','rose']:['letter','waltz','rose'])[i])+title+icon('play'),i=>{
      if(scene===i){stop();return}
      stop();clearOffsets();beginScene(i);
    });
  shownEmotion=-1;
}
function clearOffsets(){
  for(const [k,{rest}] of Object.entries(params))if(!['intensity','glint','force'].includes(k))manual[k]=rest;
  manualMode=false;
}
// A camera move is independent of the dialogue clock. A new scene returns
// to the authored shots, except when replaying a take with a chosen view.
function frameScene(distance=targetZoom){
  if(!royal||scene<0||demo)return;
  freeView=true;
  targetZoom=distance;
  sceneView.value=[0,1,2].includes(distance)?String(distance):'custom';
}
function beginScene(i,part=null,view=null){
  ink?.normal();ink?.show(false);
  mirror.stop();
  custom?.front(view?.azimuth,view?.elevation);
  freeView=false;sceneView.value='auto';sceneView.hidden=!royal||demo;
  if(!part)voice?.prepare(character,i);
  rehearsal=part;book.active(!!part);
  shift.x=shift.y=0;scene=i;sceneStart=time;motion=-1;spoken='';
  if(view)frameScene(view.zoom);
  select('#scenes button',i);select('#motions button',-1);
  effects.burst(w/2,h*.47,'scene');chime('scene');
}
function startMotion(i){
  ink?.resume();
  if(!model)return;
  mirror.stop();
  motion=i;motionStart=time;select('#motions button',i);
  if(i>=4){targetZoom=0;shift.x=shift.y=0}
  effects.burst(w/2,h*.6,'motion');chime('click');
}
function updateDemo(){
  $('#demo').innerHTML=icon(demo?'pause':'play')+'<span>'+(demo?'데모 정지':'라이브 데모')+'</span>';
  $('#demo').setAttribute('aria-label',demo?'데모 정지':'라이브 데모');pressed($('#demo'),demo);
}
function stop(){
  freeView=false;
  reel?.stop();ink?.resume();
  voice?.clear();
  if(model){selection++;pendingCast=null}
  if(demo){demo=false;updateDemo()}
  if(scene>=0){scene=-1;select('#scenes button',-1);$('#dialogue').hidden=true;$('.identity').hidden=false}
  if(staging)custom?.changeMotion(time,staging.motion,time-staging.motionTime);
  else custom?.changeMotion(time,motion,motionStart);
  rehearsal=staging=null;book?.active(false);
  motion=-1;select('#motions button',-1);
}
function reset(){
  mirror?.stop();
  stop();emotion=0;clearOffsets();targetZoom=1;shift.x=shift.y=pointer.x=pointer.y=0;
  custom?.reset();hidden.clear();ink?.reset();
  $$(ink?'.switches input':'#layers input,.switches input').forEach(input=>input.checked=input.id!=='wire');
  for(const [k,{rest}] of Object.entries(params))manual[k]=rest;
  $('#strength').value=100;mark($('#strength'),100,'100%');
  automaticBg=true;chooseBg(character==='duke'?'north':'palace');$('#params').scrollTop=0;
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
}
function startDemo(){
  reset();ink?.show(false);demo=true;demoStart=time;demoStep=-1;updateDemo();
  voice?.prepare('prince',0);
}
function playDemo(){
  if(pendingCast)return;
  const next=cue(time-demoStart);
  if(next.step===demoStep){if(next.index===1)emotion=next.emotion;return}
  if(!models[next.character]){
    const position=time-demoStart;
    withCast(next.character,()=>{demoStart=time-position});
    return;
  }
  if(next.index===0&&demoStep>=0)voice?.prepare(next.character,0);
  demoStep=next.step;
  if(next.index===0||character!==next.character){
    scene=-1;motion=-1;setCast(next.character);
    $('#dialogue').hidden=true;$('.identity').hidden=false;
    animate(canvas,[{opacity:.32},{opacity:1}],440);
  }
  emotion=next.emotion;
  if(next.scene>=0){beginScene(next.scene);sceneStart=time-next.sceneTime}
  else{targetZoom=next.zoom;startMotion(next.motion);motionStart=time-next.motionTime}
}
function chooseBg(bg){
  stage.dataset.bg=bg;$$('#backdrop button').forEach(b=>pressed(b,b.dataset.bg===bg));
}
function closeStudy(){
  const study=$('#study');
  if(!study.hasAttribute('open'))return;
  if(study.close)study.close();else study.removeAttribute('open');
}
function viewAngle(degrees,elevation=0){
  if(!royal)return;
  if(scene>=0&&!demo){frameScene();custom.front(degrees,elevation);return}
  closeStudy();mirror.stop();stop();clearOffsets();emotion=0;
  pointer.x=pointer.y=shift.x=shift.y=0;targetZoom=2;
  manualMode=true;$('#track').checked=false;
  custom.front(degrees,elevation);
}
function editControl(key){
mirror.stop();stop();emotion=0;manualMode=true;
    if(['yaw','pitch','roll','lookX','lookY'].includes(key))$('#track').checked=false;
    if(['stepL','stepR','kneeL','kneeR','footL','footR','jump','wristL','wristR','salute','armL','armR','cape','invite','wave','elbowL','elbowR','heelL','heelR'].includes(key))targetZoom=0;
    if(['mouth','round','smile','iris','browAngle','browL','browR','blush','tears','eyeL','eyeR','squintL','squintR','archL','archR','cornerL','cornerR','press','wide','pucker'].includes(key)&&targetZoom<1)targetZoom=1.75;
    if(key==='breath')$('#breathe').checked=false;
    if(key==='eyeL'||key==='eyeR')$('#blink').checked=false;
}
function setup(){
  document.body.dataset.pane='emote';
  const strength=$('#strength');
  let previous=100;
  function cameraStrength(active){
    if(safe)return;
    const slider=$('#mirrorStrength');
    if(active)previous=strength.valueAsNumber;
    strength.max=active?'200':'100';
    strength.step=active?'5':'1';
    strength.previousElementSibling.textContent=active?'카메라 강도':'표정 강도';
    const value=active?slider.valueAsNumber:previous;
    mark(strength,value,value+'%');
  }
  mirror=mirrorMode({
    countIn,onReady:stop,
    onStart(){
      ink?.normal();ink?.show(false);stop();clearOffsets();tracking.reset();emotion=0;custom?.front();
      cameraStrength(true);
      shift.x=shift.y=pointer.x=pointer.y=0;
    },
    onStop(){tracking.reset();cameraStrength(false)},
    onFrame:tracking.input,onCalibrate:tracking.calibrate
  });
  if(!safe){
    const setLevel=n=>{
      for(const slider of [strength,$('#mirrorStrength')])mark(slider,n,n+'%');
    };
    $('#mirrorStrength').oninput=e=>setLevel(e.target.valueAsNumber);
    $('#mirrorStrength').ondblclick=()=>setLevel(100);
    takes=recordingPanel({movie,voice,countIn,toast,camera:mirror,actor:()=>character,
      frame:refresh=>{
        if(refresh)draw(performance.now());
        return framing;
      },
      replay:()=>{
        if(demo)return {title:'라이브 데모 처음부터 녹화',start:startDemo};
        if(scene<0)return null;
        const key=character,index=scene,part=rehearsal;
        const view=freeView?{zoom:targetZoom,azimuth:$('#azimuth').valueAsNumber,
          elevation:$('#elevation').valueAsNumber}:null;
        return {title:'이 장면 처음부터 녹화',start:()=>{
          stop();setCast(key);clearOffsets();beginScene(index,part,view);
        }};
      }
    });
  }
  book=scriptbook({getLibrary:()=>ink?.library,stop:()=>{mirror.stop();stop()},play:part=>{
    stop();clearOffsets();beginScene(scenes[character].length,part);
  }});
  if(!safe){
    const study=$('#study');
    $('#portraits').onclick=()=>{
      mirror.stop();stop();
      $('#studyTitle').textContent=cast[character][1]+' · 각도별 원화';
      const local=location.protocol==='file:';
      const azimuth=$('#azimuth').valueAsNumber;
      const artView=azimuth===32&&$('#elevation').valueAsNumber===-7;
      const angle=artView?'art':clamp(15*Math.round(azimuth/15),-90,90);
      $('#compareFace').href=(local?'Reverie-Compare.html':'./compare/')+'?actor='+character+'&angle='+angle;
      const studyAngle=artView?'art':clamp(azimuth,-90,90);
      $('#inspectFace').href=(local?'Reverie-Structure.html':'./structure/')+'?angle='+studyAngle+'#'+character;
      study.style.setProperty('--drawing','url("'+artwork(character+'-turnaround')+'")');
      if(study.showModal)study.showModal();else study.setAttribute('open','');
    };
    $('#studyClose').onclick=closeStudy;
    study.onclick=e=>{if(e.target===study)closeStudy()};
    for(const b of $$('[data-angle]'))b.onclick=()=>viewAngle(Number(b.dataset.angle),Number(b.dataset.elevation||0));
  }
  const picker=$('#dimension');
  const narrow=media('(max-width:950px)');
  const movePicker=()=>(narrow?.matches??innerWidth<=950)?$('.stageTop').prepend(picker):$('#cast').after(picker);
  movePicker();
  if(narrow?.addEventListener)narrow.addEventListener('change',movePicker);
  else if(narrow?.addListener)narrow.addListener(movePicker);
  else addEventListener('resize',movePicker);
  chooseEngine();
  for(const link of $$('#dimension a'))link.onclick=e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    e.preventDefault();
    const next=link.dataset.engine==='royal';
    if(safe){
      location.href=location.pathname+(next?'':'?mode=2d')+'#'+character;
      return;
    }
    if(firstFrame){requested=next;navPending(next);return}
    openEngine(next).catch(recover);
  };
  function navPending(next){
    picker.toggleAttribute('aria-busy',next!==royal);
  }
  reel=motionReel(play=>{
    if(!model)return;
    mirror.stop();stop();
    if(!play)return;
    clearOffsets();shift.x=shift.y=pointer.x=pointer.y=0;
    emotion=0;ink?.show(false);zoom=targetZoom=0;
    return time;
  },next=>{
    withCast(next.character,()=>{
      if(character!==next.character)setCast(next.character);
      emotion=next.emotion;
      startMotion(next.motion);motionStart=time-next.offset;targetZoom=next.zoom;
    });
  });
  listMotions();
  setupControls(editControl,pieces);
  if(safe)$('#wire').closest('label').hidden=true;
  for(const b of $$('#cast button'))b.onclick=()=>{
    const key=b.dataset.cast;
    stop();
    withCast(key,()=>{
      clearOffsets();emotion=0;setCast(key);
      chime('switch');effects.burst(w/2,h*.45,'switch');
    });
  };
  for(const b of $$('#camera button'))b.onclick=()=>{
    if(reel.active||demo||(!royal&&scene>=0))stop();
    ink?.closeup();targetZoom=+b.dataset.zoom;shift.x=shift.y=0;chime('click');
    frameScene();
  };
  sceneView.onchange=()=>{
    shift.x=shift.y=0;
    if(sceneView.value==='auto'){freeView=false;custom.front()}
    else frameScene(Number(sceneView.value));
  };
  $$('#backdrop button').forEach(b=>b.onclick=()=>{automaticBg=false;chooseBg(b.dataset.bg)});
  $$('#mobile button').forEach((b,i)=>b.onclick=()=>{
    if(ink&&b.dataset.pane!=='settings')ink.show(false);
    document.body.dataset.pane=b.dataset.pane;select('#mobile button',i);$('#actions').scrollTop=0;
  });
  $$('#tabs button').forEach((b,i)=>b.onclick=()=>{
    ink?.inspect(!!i);$('#params').hidden=!!i;$('#layers').hidden=!i;select('#tabs button',i);
  });
  strength.oninput=e=>{
    if(demo||reel.active)stop();
    const n=e.target.valueAsNumber;mark(e.target,n,n+'%');
    if(!safe&&mirror.ready)mark($('#mirrorStrength'),n,n+'%');
  };
  mark($('#strength'),100,'100%');updateDemo();
  $('#demo').onclick=()=>{
    if(demo)stop();
    else if(model)startDemo();
    else withCast('prince',()=>{setCast('prince');startDemo()});
  };
  $('#endScene').onclick=stop;
  $('#reset').onclick=()=>{takes?.shutdown();reset();toast('처음 상태로 돌아왔습니다')};
  $('#sound').onclick=async e=>{
    const b=e.currentTarget;
    try{await setSound(!sound);sound=!sound;pressed(b,sound);
      b.innerHTML=icon(sound?'sound':'mute');b.title=sound?'음악 끄기':'음악 켜기';b.setAttribute('aria-label',b.title)
    }catch{toast('이 브라우저에서는 음악을 켤 수 없습니다')}
  };
  $('#focus').onclick=()=>{
    const clean=document.body.classList.toggle('clean');
    $('#focus').title=clean?'조작 화면 보기':'무대만 보기';
    $('#focus').setAttribute('aria-label',$('#focus').title);
    $('#focus').innerHTML=icon(clean?'collapse':'focus');
  };
  $('#fullscreen').onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{$('#focus').click()}
  };
  document.onfullscreenchange=()=>{
    const full=!!document.fullscreenElement;
    $('#fullscreen').innerHTML=icon(full?'collapse':'expand');
    $('#fullscreen').title=full?'전체 화면 종료':'전체 화면';
    $('#fullscreen').setAttribute('aria-label',$('#fullscreen').title);
  };
  $('#photo').onclick=saveShot;
  if(safe)$('#record').onclick=()=>movie.toggle(framing);
  addEventListener('keydown',e=>{
    if($('#take').hasAttribute('open')||countIn?.active)return;
    if($('#study').hasAttribute('open')){if(e.key==='Escape')closeStudy();return}
    if($('#scriptbook').hasAttribute('open')){if(e.key==='Escape')book.close();return}
    if(e.key==='Escape'){stop();if(document.body.classList.contains('clean'))$('#focus').click()}
    if(e.target instanceof Element&&e.target.matches('button,input,select,summary')||e.ctrlKey||e.metaKey||e.altKey)return;
    if(/^[1-9]$/.test(e.key))$$('#expressions button')[+e.key-1]?.click();
    if(e.key===' '){e.preventDefault();$('#demo').click()}
    if(royal&&e.key.toLowerCase()==='r')$('#front').click();
    if(royal&&e.key.toLowerCase()==='g')$(custom.grab?'#rotate':'#grab').click();
  });
}
async function saveShot(){
  if(!framing)return;
  const picture=document.createElement('canvas');
  picture.width=canvas.width;picture.height=canvas.height;
  try{
    snapshot(picture.getContext('2d'),framing);
    const blob=await new Promise(resolve=>picture.toBlob(resolve));
    download(blob,cast[character][1]+'-'+Date.now()+'.png');
    chime('photo');toast('PNG로 저장했습니다');
  }catch{toast('이미지를 저장하지 못했습니다')}
}
const fingers=new Map();let dist=0,drag=null,grab=null,pull={};
function aim(e){
  const r=canvas.getBoundingClientRect();
  pointer.x=clamp(2*(e.clientX-r.left)/w-1,-1,1);
  pointer.y=clamp(2*(e.clientY-r.top)/h-1,-1,1);
}
function pinch(){const [a,b]=fingers.values();return Math.hypot(a.x-b.x,a.y-b.y)}
canvas.onpointerdown=e=>{
  if(!model)return;
  if(demo||reel.active)stop();
  canvas.setPointerCapture?.(e.pointerId);fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(e.shiftKey||e.button===2)drag={x:e.clientX-shift.x,y:e.clientY-shift.y};
  if(fingers.size===2){if(scene>=0&&!royal)stop();dist=pinch();drag=grab=null;custom?.release();pull={};return}
  if(drag)return;
  effects.burst(e.offsetX,e.offsetY,'touch');
  if(ink&&poseNow&&ink.partAt(e.offsetX,e.offsetY,poseNow))return;
  if(royal&&scene>=0){
    if(custom.grab||e.altKey)stop();else frameScene();
  }
  const hit=scene<0&&poseNow&&(royal?((custom.grab||e.altKey)&&grip(e.offsetX,e.offsetY,poseNow)):
      (ink?.pick||pickClassic)(e.offsetX,e.offsetY,poseNow,character));
  if(hit){
    stop();
    pointer.x=pointer.y=0;
    grab={x:e.clientX,y:e.clientY,hit,scale:clamp(poseNow.scale*(royal?9:95),38,146)};
    toast(hit.title);
  }else if(royal){
    pointer.x=pointer.y=0;custom.start(e);
  }else{
    aim(e);
    if(scene<0&&motion<0&&poseNow&&Math.hypot(e.offsetX-poseNow.face.x,e.offsetY-poseNow.face.y)<poseNow.face.r*1.25)startMotion(0);
  }
};
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onpointermove=e=>{
  if(fingers.has(e.pointerId))fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(fingers.size===2){
    const n=pinch();targetZoom=clamp(targetZoom+(n-dist)/200,0,2.38);dist=n;
    frameScene();
  }else if(drag){
    shift.x=clamp(e.clientX-drag.x,-w*.38,w*.38);shift.y=clamp(e.clientY-drag.y,-h*.6,h*.55);
  }else if(grab){
    pull=grab.hit.move((e.clientX-grab.x)/grab.scale,(e.clientY-grab.y)/grab.scale);
  }else if(custom?.move(e,w,h))return;
  else if(!demo&&scene<0){
    aim(e);
    if(royal){canvas.title=custom.guide;return}
    const hit=poseNow&&(ink?.pick||pickClassic)(e.offsetX,e.offsetY,poseNow,character);
    canvas.title=hit?hit.title+' 드래그':'고개와 시선 조절 · 휠로 줌 · Shift와 드래그로 이동';
  }
};
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(!fingers.delete(e.pointerId))return;
  drag=grab=null;custom?.release();pull={};
};
canvas.ondblclick=()=>{if(royal)custom.front();ink?.closeup();shift.x=shift.y=0};
canvas.onpointerleave=()=>{if(!fingers.size)pointer.x=pointer.y=0};
canvas.onwheel=e=>{
  e.preventDefault();ink?.closeup();
  if(reel.active||demo||(!royal&&scene>=0))stop();
  targetZoom=clamp(targetZoom-e.deltaY*(e.deltaMode===1?.05:.002),0,2.38);
  frameScene();
};
function size(){
  w=stage.clientWidth;h=stage.clientHeight;
  if(!w||!h)return;
  const density=globalThis.devicePixelRatio||1;
  const dpr=Math.min(globalThis.regaliaLowMemory?1.5:2,!safe?Math.max(1.5,density):density,2100/Math.max(w,h));
  backdrop.resize(w,h,dpr);
  for(const c of [canvas,fx]){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr)}
  shift.x=shift.y=0;
}
// Freeze the clock while the tab is away, then resume the same performance.
document.addEventListener('visibilitychange',()=>{lastTime=performance.now()});
function run(now){
  if(failed)return;
  try{
    if(!w||!h)size();
    if(gl?.isContextLost?.())lost();
    if(!model||!w||!h||document.hidden||lossTimer||takes?.holding)lastTime=now;
    else{
      // Leave GPU time for the two detector contexts until their first result.
      // The countdown, performance and recorder run at their usual cadence.
      const interval=movie.active?30:royal&&mirror.warming?82:15;
      if(firstFrame||now-lastTime>=interval)draw(now);
    }
  }catch(error){recover(error);return}
  requestAnimationFrame(run);
}
function draw(now){
  // Match the recording cadence without blocking on a graphics-driver fence.
  // Keep recording time independent of corrections to the dialogue clock.
  const tick=firstFrame?1/60:(now-lastTime)*.001;
  const normal=scene>=0||demo||mirror.ready;
  const elapsed=tick*(ink&&!normal?ink.rate:1),dt=Math.min(.13,elapsed);
  if(elapsed>.1&&!rehearsal&&voice?.audible&&(scene>=0||demo)){
    const previous=demo?cue(time-demoStart):null;
    const lines=previous?scenes[previous.character][0].lines:scenes[character][scene].lines;
    const late=speechOverrun(previous?.sceneTime??time-sceneStart,elapsed,lines,!spoken);
    if(demo)demoStart+=late;
    if(scene>=0)sceneStart+=late;
  }
  if(ink)ink.lock(normal);
  lastTime=now;time+=elapsed;
  if(demo)playDemo();else reel.advance(time);
  if(scene>=0&&!demo&&!rehearsal&&voice?.waiting(character,scene))sceneStart=time;
  // Finish an extra 2.5D gesture on the shared face and limb channels.
  const perform=ink?.sample||rehearsal?.library?.sample||((emotion>=9||motion>=9)&&atelier?atelier.view.sample:sample);
  const act=perform({time,character,emotion,strength:+$('#strength').value/100,motion,motionTime:time-motionStart,scene,sceneTime:time-sceneStart,rehearsal});
  staging=act.staging;
  if(act.motionDone){motion=-1;select('#motions button',-1)}
  if(scene>=0&&act.sceneDone){scene=-1;freeView=false;rehearsal=null;voice?.clear();book.active(false);select('#scenes button',-1);$('#dialogue').hidden=true;$('.identity').hidden=false}
  if(scene>=0){
    if(spoken!==act.text){
      $('#dialogue').hidden=false;$('.identity').hidden=true;
      $('#actor').textContent=cast[character][1];$('#sceneName').textContent=(rehearsal||scenes[character][scene]).title;
      $('#line').textContent=spoken=act.text;
      animate($('#line'),[{opacity:.01,transform:'translateY(4px)'},{opacity:1,transform:'none'}],320);
    }
    if(!rehearsal)voice?.play(character,scene,act,time-sceneStart);
    $('.progress').style.transform='scaleX('+act.progress+')';
    if(!freeView)targetZoom=act.zoom;
  }
  const zoomRate=targetZoom===0?8.8:scene>=0?3.9:6.4;
  zoom+=(targetZoom-zoom)*(1-Math.exp(-elapsed*zoomRate));
  if(Math.abs(targetZoom-zoom)<.001)zoom=targetZoom;
  if(shownEmotion!==act.emotion){shownEmotion=act.emotion;select('#expressions button',shownEmotion)}
  const closest=ink?.focused?-1:Math.round(targetZoom);
  if(shownZoom!==closest){shownZoom=closest;select('#camera button',closest)}
  const follow=mirror.ready?tracking.sample(now,dt,!safe?$('#mirrorStrength').valueAsNumber/100:1):null;
  const p=ink?.frozen||rig(time,dt,{...act.pose,...follow?.offset,...pull},{pointer,tracking:!follow&&$('#track').checked&&!demo&&!reel.active&&scene<0&&!grab&&!custom?.dragging&&!custom?.auto&&!ink?.inspecting(),
    blink:!follow?.faceValid&&$('#blink').checked,breathe:$('#breathe').checked,physics:$('#physics').checked,idle:!manualMode&&!follow,model,arms:follow?.arms,acting:demo||scene>=0||motion>=0});
  if(follow)p.trackedArms=follow.arms;
  if(w>0&&h>0){
    const reserve=scene>=0?$('#dialogue').offsetHeight+9:0,wire=$('#wire').checked;
    if(royal){
      if(staging)custom.act(p,time,staging.motion,time-staging.motionTime,null,act.beat);
      else custom.act(p,time,motion,motionStart,scenes[character][scene]?.lines,act.beat);
      const cam=custom.camera(dt,demo?time-demoStart:null,act,freeView?-1:scene);
      const panel=scene>=0?$('#dialogue'):$('#dock');
      const bottom=panel.offsetHeight?h-panel.offsetTop:0;
      poseNow=paint(model,p,{w,h,zoom,shift,hidden,wire,bottom,...cam,environment:backdrop.lights[stage.dataset.bg]});
    }else if(ink){
      const panel=scene>=0?$('#dialogue'):$('#dock');
      const bottom=panel.offsetHeight?h-panel.offsetTop:0;
      poseNow=paint(model,p,{w,h,dt:tick,zoom,shift,wire,bottom,dialogue:scene>=0});
    }else{
      // Both classic renderers fade the original glove during this swap.
      if(!hasSalute||hidden.has(8))p.salute=0;
      poseNow=paint(model,p,w,h,zoom,shift,hidden,wire,reserve);
    }
    if(!verified.has(model)){
      if(gl?.isContextLost?.()){lost();return}
      if(!poseNow?.face||!Number.isFinite(poseNow.face.x+poseNow.face.y+poseNow.scale))
        throw Error('캐릭터 렌더링에 실패했습니다.');
      if(gl&&gl.getError()!==gl.NO_ERROR)throw Error('WebGL 렌더링에 실패했습니다.');
      verified.add(model);
    }
    const {face,gems}=poseNow;
    effects.draw({time,dt,width:w,height:h,character,wind:p.wind,intensity:background()?p.intensity:0,scene,emotion:act.emotion,progress:act.progress,face,gems});
    const theta=royal?poseNow.camera.angle:0;
    const dx=-p.yaw*9+Math.sin(theta)*w*.028,dy=-p.pitch*5;
    const bg=stage.dataset.bg;
    backdrop.draw(bg,w,h,poseNow,zoom,dx,dy);
    framing={canvas,fx,bg,back:background()?backdrop.canvas:null,w,h,actor:cast[character][1],line:act.text};
    ink?.illuminate(framing,poseNow,time);
    presentSurface();
    if(movie.active)movie.draw(framing,now);
    if(firstFrame){
      firstFrame=false;
      if(requested!==null){
        const target=requested;requested=null;
        queueMicrotask(()=>openEngine(target).catch(recover));
      }
      $('#loading').hidden=true;
      if(safe)toast('호환 모드로 열었습니다. 2D 캐릭터를 조작해 보세요.',5200);
      const other=character==='duke'?'prince':'duke';
      setTimeout(()=>{if(!failed)loadCast(other).catch(()=>{})},250);
    }
  }
  if(time-uiTime>.085){uiTime=time;renderValues(p)}
}
function openView(){
  closeStudy();book.close();reset();
  const view=location.hash,key=view.startsWith('#duke')?'duke':'prince';
  withCast(key,()=>{
    setCast(key);
    if(view.endsWith('-full'))zoom=targetZoom=0;
    if(view==='#prince-face'||view==='#duke-face')zoom=targetZoom=2;
    const portrait=/^#(?:prince|duke)-(right-)?(\d{1,2})$/.exec(view);
    if(portrait&&Number(portrait[2])<=90){
      zoom=targetZoom=2;viewAngle((portrait[1]?-1:1)*Number(portrait[2]));
    }
    if(royal&&(view==='#prince-art'||view==='#duke-art')){
      zoom=targetZoom=2;$('#artPose').click();
    }
    if(view==='#motion'){if(ink)reel.launch();else startDemo()}
    if(view==='#camera'||view.endsWith('-camera'))$('#mirror').click();
    if(view==='#demo')startDemo();
    const role=/^#(?:prince|duke)-scene-([1-3])(-face)?$/.exec(view);
    if(royal&&role){
      const close=role[2]?{zoom:2,azimuth:key==='prince'?27:-27,elevation:0}:null;
      if(close)zoom=close.zoom;
      beginScene(Number(role[1])-1,null,close);
    }
    if(ink){
      ink.show(view.endsWith('-parts'));
      if(view.endsWith('-wave')){zoom=targetZoom=0;startMotion(10)}
      if(view.endsWith('-dance')){zoom=targetZoom=0;startMotion(6)}
      if(view.endsWith('-smile')){zoom=targetZoom=2;emotion=9}
    }
  });
}
function prepareRenderer(){
  paint=renderer(canvas);
  if(!safe){
    gl=canvas.getContext('webgl2');
    if(!gl)throw Error('WebGL 2를 열 수 없습니다.');
  }
  if(royal&&primary){primary.paint=paint;primary.gl=gl}
  verified.clear();
}
async function init(){
  if(!safe){
    const [modelLib,graphics,controls]=await Promise.all([import('./royal/model.js'),import('./royal/engine.js'),import('./royal/director.js')]);
    loadModel=modelLib.loadModel;renderer=graphics.theatre;
    grip=controls.grip;pieces=controls.pieces;
    custom=controls.director(toast,parts=>{
      if(demo||(parts&&scene>=0))stop();else frameScene();
    });
    canvas.setAttribute('aria-label','3D 캐릭터 무대 · 드래그로 회전 · 휠로 확대 · G로 부위 조작 · R로 정면');
  }else{
    const [modelLib,graphics]=await Promise.all([import('./model.js'),safe?import('./compat.js'):import('./renderer.js')]);
    loadModel=modelLib.loadModel;renderer=graphics.renderer;
    if('pieces' in graphics)pieces=graphics.pieces;
    document.title=safe?'Rêverie · 2D 호환 모드':'Rêverie · 로판 아바타 리그 2.5D';
  }
  active.load=loadModel;
  primary=Object.assign(active,{canvas,rig,director:custom});
  setup();
  if(safe)prepareRenderer();else await openEngine(royal,true);
  size();
  try{new ResizeObserver(size).observe(stage)}
  catch{addEventListener('resize',size)}
  addEventListener('hashchange',openView);
  openView();
  for(const key of ['palace','north'])loadBackdrop(key);
  lastTime=performance.now();requestAnimationFrame(run);
}
function lost(){
  if(!royal||failed||lossTimer)return;
  takes?.shutdown();
  mirror?.stop();
  toast('그래픽 화면을 복구하고 있습니다');
  lossTimer=setTimeout(()=>recover(Error('WebGL 연결이 끊어졌습니다.')),3500);
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost()});
canvas.addEventListener('webglcontextrestored',()=>{
  if(!royal||failed){if(primary)primary.paint=null;return}
  clearTimeout(lossTimer);lossTimer=null;
  try{prepareRenderer()}catch(error){recover(error)}
});
function recover(error){
  if(failed)return;
  takes?.shutdown();
  mirror?.stop();
  failed=true;clearTimeout(lossTimer);
  const loading=$('#loading');
  loading.hidden=false;
  if(!safe){
    const url=new URL(location.href);
    url.searchParams.set('mode','safe');
    loading.textContent='2D 호환 모드로 전환 중입니다.';
    try{location.replace(url.href);return}catch{}
  }
  console.error(error);
  loading.textContent='무대 자료를 불러오지 못했습니다.';
  const reload=document.createElement('button');
  reload.textContent='다시 시도';reload.onclick=()=>location.reload();
  loading.append(reload);
}
init().catch(recover);
