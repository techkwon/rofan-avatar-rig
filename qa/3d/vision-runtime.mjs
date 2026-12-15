// Synthetic camera and local in-memory model bytes only. Run with
// node qa/3d/vision-runtime.mjs from the project directory.
import assert from 'node:assert/strict';
import {resolveObjectURL} from 'node:buffer';
import {setImmediate as tick} from 'node:timers/promises';
import {loadTracker,visibleShoulders} from '../../public/vision-runtime.js';
import {createTracking} from '../../public/face-track.js';

const state=globalThis.visionTest??={clock:1000,loads:[],init:[],closes:[],face:0,pose:0,delay:0};
function shoulders(change={}){
  const points=[];
  points[11]={x:.68,y:.45,visibility:.95,...change};
  points[12]={x:.32,y:.48,visibility:.91};
  return {landmarks:[points]};
}
const portrait={faceLandmarks:[[{x:.52,y:.33}]],faceBlendshapes:[{categories:[{categoryName:'jawOpen',score:.63}]}]};

// The actual generated worker dynamically imports this module with ?fixture.
// Reproduce MediaPipe's single global factory lock and per-detector samples.
export const FilesetResolver={isSimdSupported:async()=>true};
function detector(kind,byte){
  return {async createFromOptions(wasm,options){
    assert(!state.lock,'overlapping WASM factories');
    assert.equal(options.runningMode,'VIDEO');
    assert.match(wasm.wasmBinaryPath,/vision_wasm_internal.wasm$/);
    assert.equal(options.baseOptions.delegate,'CPU');
    assert.deepEqual(options.baseOptions.modelAssetBuffer,Uint8Array.of(byte));
    state.lock=true;state.init.push(kind);await tick();state.lock=false;
    return {
      detectForVideo(_,stamp){
        assert(Number.isFinite(stamp));
        state[kind]++;
        state.clock+=state.delay;state.delay=0;
        if(kind==='face')return state.noFace?{faceLandmarks:[]}:portrait;
        return state.shoulders;
      },
      close(){state.closes.push(kind)}
    };
  }};
}
export const FaceLandmarker=detector('face',1),PoseLandmarker=detector('pose',2);
function latch(){
  let release;
  const promise=new Promise(resolve=>{release=resolve});
  return {promise,release};
}
async function until(test){
  const end=Date.now()+3000;
  while(!test()){assert(Date.now()<end,'unexpected missing callback');await tick()}
}
class WorkerMock{
  constructor(url){
    state.worker=this;
    this.ready=resolveObjectURL(url).text().then(code=>{
      const self=this.scope={postMessage:data=>{if(!this.dead)this.onmessage({data})}};
      // Run the worker string produced by the shipping module, without a DOM.
      new Function('self','document',code)(self,undefined);
    });
  }
  async postMessage(data){
    await this.ready;
    await this.scope.onmessage({data:data.files?structuredClone(data):data});
  }
  terminate(){this.dead=true;state.terminated=true}
}
function cameraUI(permission,playback){
  const ids=new Map();
  const element=()=>({
    dataset:{},textContent:'',setAttribute(){},focus(){},remove(){},pause(){},
    append(child){if(child.id)ids.set(child.id,child)},
    set innerHTML(html){for(const [,id] of html.matchAll(/id="([^"]+)"/g))ids.set(id,element())}
  });
  const video={...element(),videoWidth:640,videoHeight:480,readyState:4,currentTime:0,play:()=>playback.promise};
  const track={readyState:'live',stop(){this.readyState='ended'}};
  const stream=Object.assign(new EventTarget(),{getTracks:()=>[track],getVideoTracks:()=>[track]});
  ids.set('stage',element());ids.set('mirror',element());
  globalThis.window=new EventTarget();
  globalThis.document=Object.assign(new EventTarget(),{
    createElement:name=>name==='video'?video:element(),getElementById:id=>ids.get(id),querySelectorAll:()=>[]
  });
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{
    async getUserMedia({audio}){assert.equal(audio,false);await permission.promise;return stream}
  }}});
  globalThis.requestAnimationFrame=fn=>{state.next=fn;return 1};
  globalThis.cancelAnimationFrame=()=>{state.next=null};
  return {el:key=>ids.get('mirror'+key),video,track};
}

async function run(){
  for(const invalid of [{x:-.02},{y:1.04},{visibility:.2},{presence:.31},{x:NaN},{x:.32,y:.48}])
    assert(!visibleShoulders(shoulders(invalid)),JSON.stringify(invalid));
  assert(!visibleShoulders({landmarks:[]}));assert(visibleShoulders(shoulders()));
  const permission=latch(),playback=latch();
  const {el,video,track}=cameraUI(permission,playback);
  performance.now=()=>state.clock;
  globalThis.location={protocol:'file:',origin:'null'};
  globalThis.visionAsset=path=>path==='vision_bundle.mjs'?new URL('?fixture',import.meta.url).href:'blob:null/'+path;
  // A file page and its worker have distinct opaque origins. Give the
  // worker the model blobs while the page keeps its own fallback URLs.
  globalThis.visionAsset.blobs=new Map([
    ['blob:null/face_landmarker.task',new Blob([Uint8Array.of(1)])],
    ['blob:null/pose_landmarker_lite.task',new Blob([Uint8Array.of(2)])]
  ]);
  globalThis.Worker=WorkerMock;
  globalThis.OffscreenCanvas=class{};
  globalThis.createImageBitmap=async()=>({close(){}});
  let models=latch();
  globalThis.fetch=async(url,{signal})=>{
    const local=resolveObjectURL(url);
    if(!local)assert.match(url,/^blob:null\/(face_landmarker|pose_landmarker_lite)\.task$/);
    state.loads.push({url,signal});
    await models.promise;
    signal?.throwIfAborted();
    return {ok:true,arrayBuffer:async()=>local?local.arrayBuffer():Uint8Array.of(url.includes('face_')?1:2).buffer};
  };
  const {mirrorMode}=await import('../../public/mirror.js');
  const rig=createTracking(),frames=[];
  const mirror=mirrorMode({onStart:()=>rig.reset(),onFrame:frame=>{rig.input(frame);frames.push(frame)}});
  el('').onclick();
  const starting=el('Start').onclick();
  await tick();assert.equal(state.loads.length,0);
  assert.equal(mirror.warming,false,'waiting for permission must not limit the stage');
  permission.release();await until(()=>state.loads.length===2);
  assert.equal(mirror.warming,true,'reserve graphics time for the detectors');
  assert.deepEqual(state.init,[]);assert.equal(new Set(state.loads.map(x=>x.url)).size,2);
  assert(state.loads.every(x=>resolveObjectURL(x.url)),'file worker fetched opaque page URLs');
  models.release();await until(()=>state.init.length===2);
  assert.equal(frames.length,0);assert.equal(el('Panel').dataset.state,'loading');
  assert.deepEqual(state.init,['face','pose']);
  state.delay=760;state.shoulders=shoulders({y:1.21});
  playback.release();await starting;await until(()=>frames.length===1);
  assert.equal(mirror.warming,false,'the live performer must use the full frame rate');
  assert.equal(frames[0].now-frames[0].capturedAt,760);
  assert(rig.sample(state.clock,1/60).faceValid,'first slow frame expired before display');
  assert.equal(el('Status').textContent,'얼굴 인식');

  async function frame(){
    const count=frames.length;
    state.clock+=30;video.currentTime+=.03;state.next();
    await until(()=>frames.length>count);
  }
  const sequence=async n=>{for(let i=0;i<n;i++)await frame()};
  state.shoulders=shoulders({visibility:.1});
  await sequence(31);
  assert.equal(el('Status').textContent,'얼굴 인식');
  assert.equal(state.face,32);assert.equal(state.pose,7);
  assert(frames.some(f=>f.pose===undefined&&f.face));
  state.shoulders=shoulders();await sequence(6);
  assert.equal(el('Status').textContent,'얼굴 · 몸');
  const before=state.pose;
  await sequence(12);
  assert.equal(state.pose,before+12,'visible body skipped');
  state.shoulders=shoulders({presence:.1});await sequence(19);
  assert.equal(state.pose,before+31,'pose checks slowed during the 580ms hold');
  assert.equal(el('Status').textContent,'얼굴 인식');
  state.noFace=true;state.shoulders=shoulders();await frame();
  assert.equal(state.pose,before+32,'missing face should probe body immediately');
  await sequence(3);assert.equal(el('Status').textContent,'몸 인식');
  models=latch();
  state.worker.onmessage({data:{failure:'simulated worker loss'}});
  await until(()=>state.loads.length===4);
  assert(state.loads.slice(2).every(x=>x.url.startsWith('blob:null/')),'fallback lost page URLs');
  for(const {url} of state.loads.slice(0,2))URL.revokeObjectURL(url);
  mirror.stop();
  assert.equal(mirror.warming,false);
  assert.equal(track.readyState,'ended');assert(state.terminated);assert(!state.next);
  assert(state.loads.slice(2).every(x=>x.signal.aborted));models.release();

  // A cancelled fallback must not initialize either factory or block a retry.
  globalThis.Worker=undefined;
  models=latch();state.loads.length=0;
  const cancel=new AbortController();
  const waiting=loadTracker({signal:cancel.signal});
  await until(()=>state.loads.length===2);cancel.abort();
  await assert.rejects(waiting,{name:'AbortError'});
  assert(state.loads.every(x=>x.signal.aborted));models.release();
  const results=[];
  const fallback=await loadTracker({onResult:r=>results.push(r)});
  assert.deepEqual(state.init,['face','pose','face','pose']);
  for(let i=1;i<=2;i++){
    video.currentTime+=.1;assert(fallback.submit(video,state.clock+=100));
    await until(()=>results.length===i);
  }
  assert(results[0].face&&results[0].pose===undefined);
  assert(results[1].pose&&results[1].face===undefined);
  fallback.close();fallback.close();
  assert.deepEqual(state.closes,['face','pose']);
  assert(!fallback.submit(video,state.clock+120));
  const count=latch(),allowed=latch(),playing=latch();
  const second=cameraUI(allowed,playing);
  const take=mirrorMode({countIn:{start:()=>count.promise,cancel(){}}});
  second.el('').onclick();allowed.release();playing.release();
  const begin=second.el('Start').onclick();
  await until(()=>take.warming);
  await begin;
  assert(take.warming,'keep graphics time available through the first detection');
  await until(()=>!take.warming);
  assert(!take.ready,'restore stage cadence before the 3-2-1 count ends');
  count.release(true);await tick();assert(take.ready);
  take.stop();assert(!take.warming&&!take.ready);
  console.log('Camera checks passed: parallel local reads, cancellation, serial factories, delayed frames, visibility, worker cadence and CPU fallback.');
}
if(!import.meta.url.endsWith('?fixture'))await run();
