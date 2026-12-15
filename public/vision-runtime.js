// Resolve only local assets. In the standalone edition the page owns the
// object URLs, so stopping a session must not revoke them.
function asset(path){
  const href=globalThis.visionAsset?.(path)??new URL('vision/'+path,document.baseURI).href;
  const url=new URL(href);
  // File pages can report either "file://" or "null" for their opaque
  // origin. Their locally created object URLs can use the other spelling.
  if(location.protocol==='file:'&&(url.protocol==='file:'||url.protocol==='blob:'))return url.href;
  if(url.origin!==location.origin||!['https:','http:','blob:'].includes(url.protocol))
    throw Error('이 페이지와 같은 출처의 인식 모델만 열 수 있습니다.');
  return url.href;
}

// MediaPipe reports extrapolated shoulders even when only the face is in
// view. Use the same screen orientation and minimum span as bodyDrive.
export function visibleShoulders(pose,aspect=4/3){
  const points=pose?.landmarks?.[0];
  const l=points?.[11],r=points?.[12];
  const usable=p=>p&&p.x>0&&p.x<1&&p.y>0&&p.y<1&&Math.min(p.visibility??1,p.presence??1)>=.5;
  return !!(usable(l)&&usable(r)&&l.x>r.x&&Math.hypot((l.x-r.x)*aspect,l.y-r.y)>=.045);
}

// This function runs in either realm. Download the two models concurrently
// but initialize them in sequence: MediaPipe 0.10.17 clears self.ModuleFactory
// after each WASM instance. Overlapping factories can invalidate one another.
async function openTasks(files,progress,stopped,signal){
  if(stopped())return null;
  const model=async path=>{
    if(typeof fetch!=='function'||path.startsWith('file:'))return {modelAssetPath:path};
    const response=await fetch(path,{signal,redirect:'error'});
    if(!response.ok)throw Error('동작 인식 모델을 열 수 없습니다.');
    const modelAssetBuffer=new Uint8Array(await response.arrayBuffer());
    if(!modelAssetBuffer.length)throw Error('동작 인식 모델이 비어 있습니다.');
    return {modelAssetBuffer};
  };
  progress('표정과 전신 모델 불러오는 중');
  const [{FaceLandmarker,PoseLandmarker},faceModel,poseModel]=await Promise.all([
    import(files.bundle),model(files.face),model(files.pose)
  ]);
  const canvas=()=>{
    if(typeof document==='undefined')return new OffscreenCanvas(1,1);
    const c=document.createElement('canvas');c.width=c.height=1;
    return c;
  };
  const options=source=>({
    runningMode:'VIDEO',canvas:canvas(),baseOptions:{...source,delegate:'CPU'}
  });
  let face,pose;
  const close=()=>{
    for(const task of [face,pose]){
      try{task?.close()}catch{ /* Its WebGL context may already be gone. */ }
    }
    face=pose=null;
  };
  try{
    if(stopped())return null;
    progress('표정 모델 준비 중');
    face=await FaceLandmarker.createFromOptions(files.wasm,{
      ...options(faceModel),numFaces:1,outputFaceBlendshapes:true,outputFacialTransformationMatrixes:true
    });
    if(stopped()){close();return null}
    progress('전신 모델 준비 중');
    pose=await PoseLandmarker.createFromOptions(files.wasm,{
      ...options(poseModel),numPoses:1,outputSegmentationMasks:false
    });
    if(stopped()){close();return null}
    return {face,pose,close};
  }catch(error){
    close();throw error;
  }
}

// MediaPipe 0.10 uses importScripts for the WASM loader. A classic worker
// can still dynamically import the ES module that contains the task APIs.
function workerLoop(open,bodyInView){
  let tasks,lastBody=-Infinity,lastPose=-Infinity;
  self.onmessage=async({data})=>{
    const {files,bitmap,now,aspect}=data;
    try{
      if(files){
        // A file page and its worker can have distinct opaque origins.
        // Keep the page URLs for fallback. Worker URLs die with the worker.
        if(data.blobs)for(const group of [files,files.wasm]){
          for(const key of Object.keys(group)){
            const blob=data.blobs.get(group[key]);
            if(blob)group[key]=URL.createObjectURL(blob);
          }
        }
        tasks=await open(files,progress=>self.postMessage({progress}),()=>false);
        self.postMessage({ready:true});
      }else{
        const face=tasks.face.detectForVideo(bitmap,now);
        // A face-only crop still needs periodic probes for the return of
        // the body. Keep sampling every frame throughout the rig's grace period.
        let pose;
        if(!face?.faceLandmarks?.[0]?.length||now-lastBody<=580||now-lastPose>=180){
          pose=tasks.pose.detectForVideo(bitmap,now);lastPose=now;
          if(bodyInView(pose,aspect))lastBody=now;
        }
        self.postMessage({result:{face,pose,now,aspect}});
      }
    }catch(error){
      self.postMessage({failure:error?.message||'동작 인식에 실패했습니다.'});
    }finally{
      bitmap?.close();
    }
  };
}

// Serialize main-thread setup even if the user cancels and restarts while
// a previous createFromOptions call is still resolving.
let mainSetup=Promise.resolve();
const cancelled=()=>new DOMException('동작 인식이 중단되었습니다.','AbortError');
const asError=e=>e instanceof Error?e:Error(e?.message||'동작 인식 모듈을 열 수 없습니다.');

export async function loadTracker({onResult,onError,onProgress,signal}){
  if(signal?.aborted)throw cancelled();
  let worker,workerURL,tasks,files,timeout,rejectStart;
  let closed=false,busy=false,faceNext=true,last=-Infinity,lastVideoTime;
  const interrupted=new Promise((_,reject)=>{rejectStart=reject});
  const progress=text=>{if(!closed)onProgress?.(text)};
  function stopWorker(){
    clearTimeout(timeout);
    worker?.terminate();worker=null;
    if(workerURL)URL.revokeObjectURL(workerURL);
    workerURL=null;
  }
  function close(){
    if(closed)return;
    closed=true;
    signal?.removeEventListener('abort',close);
    rejectStart?.(cancelled());
    stopWorker();
    tasks?.close();tasks=null;
  }
  signal?.addEventListener('abort',close,{once:true});
  function fail(error){
    if(closed)return;
    close();onError?.(asError(error));
  }
  function finish(result){
    if(closed)return;
    clearTimeout(timeout);busy=false;
    try{onResult(result)}catch(error){fail(error)}
  }
  async function fallback(){
    stopWorker();
    if(closed)return;
    busy=true;
    progress('호환 모드 준비 중');
    const ready=mainSetup.then(()=>openTasks(files,progress,()=>closed,signal));
    mainSetup=ready.then(()=>{},()=>{});
    const local=await ready;
    if(closed){local?.close();return}
    tasks=local;
    busy=false;
  }
  function startWorker(){
    const code='('+workerLoop.toString()+')('+openTasks.toString()+','+visibleShoulders.toString()+');';
    workerURL=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
    worker=new Worker(workerURL,{name:'Reverie Vision'});
    const owner=worker;
    return new Promise((resolve,reject)=>{
      let started=false;
      function recover(){
        if(closed||owner!==worker)return;
        if(!started)reject(Error('작업 스레드를 시작하지 못했습니다.'));
        else fallback().catch(fail);
      }
      timeout=setTimeout(recover,30000);
      owner.onerror=e=>{e.preventDefault();recover()};
      owner.onmessageerror=recover;
      owner.onmessage=({data})=>{
        if(closed||owner!==worker)return;
        if(data.ready){clearTimeout(timeout);started=true;resolve(true)}
        else if(data.progress)progress(data.progress);
        else if(data.result)finish(data.result);
        else recover();
      };
      owner.postMessage({files,blobs:globalThis.visionAsset?.blobs});
    });
  }
  async function start(){
    if(typeof WebAssembly==='undefined')throw Error('동작 인식에는 WebAssembly 지원이 필요합니다.');
    progress('동작 인식 준비 중');
    const bundle=asset('vision_bundle.mjs');
    const {FilesetResolver}=await import(bundle);
    const simd=await FilesetResolver.isSimdSupported();
    if(closed)return;
    const path=simd?'wasm/vision_wasm_internal':'wasm/vision_wasm_nosimd_internal';
    files={bundle,wasm:{wasmLoaderPath:asset(path+'.js'),wasmBinaryPath:asset(path+'.wasm')},
      face:asset('face_landmarker.task'),pose:asset('pose_landmarker_lite.task')};
    if(typeof Worker==='function'&&typeof OffscreenCanvas==='function'&&typeof createImageBitmap==='function'){
      try{await startWorker();return}catch{ /* Try the page's WebGL canvas below. */ }
    }
    await fallback();
  }
  async function transfer(video,now,aspect){
    const owner=worker;
    let bitmap;
    try{
      bitmap=await createImageBitmap(video);
      if(closed||worker!==owner){bitmap.close();return}
      owner.postMessage({bitmap,now,aspect},[bitmap]);
    }catch{
      bitmap?.close();
      if(!closed&&worker===owner)fallback().catch(fail);
    }
  }
  function submit(video,now=performance.now()){
    if(closed||busy||!Number.isFinite(now)||now-last<(worker?30:55))return false;
    const w=video.videoWidth??video.width,h=video.videoHeight??video.height;
    if(!w||!h||video.readyState<2)return false;
    if(video.currentTime!=null&&video.currentTime===lastVideoTime)return false;
    lastVideoTime=video.currentTime;last=now;busy=true;
    const aspect=w/h;
    if(worker){
      timeout=setTimeout(()=>fallback().catch(fail),8000);
      transfer(video,now,aspect);
    }else{
      // Yield the current UI frame. Alternate tasks to limit work on the
      // main thread. Undefined means unsampled, an empty array means lost.
      timeout=setTimeout(()=>{
        if(closed)return;
        if(video.readyState<2){busy=false;return}
        try{
          const face=faceNext?tasks.face.detectForVideo(video,now):undefined;
          const pose=faceNext?undefined:tasks.pose.detectForVideo(video,now);
          faceNext=!faceNext;
          finish({face,pose,now,aspect});
        }catch(error){fail(error)}
      },0);
    }
    return true;
  }
  try{
    await Promise.race([start(),interrupted]);
    if(closed)throw cancelled();
    return {submit,close};
  }catch(error){
    close();throw asError(error);
  }finally{
    rejectStart=null;
  }
}
