import {icon} from './icons.js';
import {loadTracker,visibleShoulders} from './vision-runtime.js';

function advice(error){
  switch(error?.name){
    case 'NotAllowedError':case 'SecurityError':
      return '사이트 설정에서 카메라 사용을 허용해 주세요. 앱 안에서 열었다면 Safari나 Chrome에서 다시 열어 주세요.';
    case 'NotFoundError':case 'OverconstrainedError':
      return '사용할 수 있는 카메라가 없습니다. 기기의 카메라 연결과 설정을 확인해 주세요.';
    case 'NotReadableError':case 'AbortError':
      return '카메라를 사용하는 다른 앱이나 탭을 닫고 다시 시도해 주세요.';
    default:
      return '카메라를 열지 못했습니다. 기기의 카메라 권한을 확인하거나 다른 브라우저에서 열어 주세요.';
  }
}
const modelError='동작 인식을 준비하지 못해 카메라를 껐습니다. 인터넷 연결과 브라우저의 그래픽 설정을 확인해 주세요.';
const disconnected='카메라 연결이 끊겼습니다. 기기 연결을 확인한 뒤 다시 시작해 주세요.';
const pressed=(button,on)=>button.setAttribute('aria-pressed',String(on));
const stopTracks=stream=>stream?.getTracks().forEach(track=>track.stop());

export function mirrorMode({onStart,onStop,onFrame,onCalibrate,onReady,countIn=null}){
  const toggle=document.getElementById('mirror');
  const panel=document.createElement('section');
  panel.id='mirrorPanel';panel.hidden=true;panel.setAttribute('aria-label','카메라 모드');
  panel.innerHTML=
    '<div id="mirrorGuide">'+
      '<div class="mirror-heading"><h2 id="mirrorTitle" tabindex="-1">'+icon('motion')+'카메라로 연기하기</h2>'+
        '<button id="mirrorClose" aria-label="안내 닫기">'+icon('x')+'</button></div>'+
      '<p id="mirrorMessage" role="status"></p>'+
      '<p id="mirrorPrivacy" class="mirror-privacy">영상은 이 기기에서만 처리하며 저장하거나 전송하지 않습니다. 앱에서 찍은 사진과 녹화에도 카메라 영상은 담기지 않습니다. '+(countIn?'마이크는 녹화할 때 따로 선택할 수 있습니다.':'마이크는 사용하지 않습니다.')+'</p>'+
      '<button id="mirrorStart" aria-describedby="mirrorMessage mirrorPrivacy"></button>'+
    '</div>'+
    '<div id="mirrorSession" hidden>'+
      '<div class="mirror-status"><span id="mirrorStatus" role="status"></span>'+
        '<button id="mirrorStop" aria-label="카메라 중지"><b></b><span>중지</span></button></div>'+
      '<div id="mirrorControls" hidden>'+
        '<button id="mirrorCalibrate" title="현재 자세를 기준으로 설정" aria-label="기준 자세 재설정">'+icon('axis')+'<span>기준 자세</span></button>'+
        '<button id="mirrorFlip" title="거울 모드" aria-label="거울 모드"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M9 5l-6 5v9h6ZM15 5l6 5v9h-6Z"/></svg><span>거울</span></button>'+
        '<button id="mirrorPreview" title="내 카메라 영상 미리보기" aria-label="카메라 미리보기">'+icon('eye')+'<span>미리보기</span></button>'+
      '</div>'+
      (countIn?'<label id="mirrorLevel" hidden><span>표정 강도</span><input id="mirrorStrength" aria-label="카메라 표정 강도" type="range" min="0" max="200" step="5" value="100"><output>100%</output></label>':'')+
    '</div>';
  document.getElementById('stage').append(panel);
  const el=name=>document.getElementById('mirror'+name);
  const start=el('Start'),end=el('Stop'),live=el('Session'),controls=el('Controls'),status=el('Status');
  const flip=el('Flip'),preview=el('Preview');
  let session=null,mirror=true;
  toggle.setAttribute('aria-controls',panel.id);
  function show(state){
    panel.dataset.state=state;panel.hidden=!state;
    toggle.setAttribute('aria-expanded',String(!panel.hidden));
    toggle.title=session?'카메라 중지':'카메라 모드';
    pressed(toggle,!!session);
    el('Guide').hidden=!!session;live.hidden=!session;
    controls.hidden=state!=='running';
    if(countIn)el('Level').hidden=controls.hidden;
  }
  function guide(message=''){
    el('Message').textContent=message||(countIn?'정면을 보고 시작하세요. 준비가 끝나고 3초가 지나면 연기가 시작됩니다. 카메라 옆에서 표정 강도를 조절할 수 있습니다.':'정면을 보고 시작하세요. 얼굴 표정부터 팔과 다리까지 화면에 보이는 움직임을 캐릭터가 따라 합니다.');
    start.textContent=message?'다시 시도':'카메라 시작';
    show(message?'error':'guide');
  }
  function stop(){
    const s=session;session=null;
    show('');
    if(!s)return;
    if(s.counting)countIn?.cancel();
    clearTimeout(s.timeout);clearTimeout(s.muteTimer);
    cancelAnimationFrame(s.frame);
    if(s.track){
      s.stream.removeEventListener('inactive',s.track.onended);
      s.track.onended=s.track.onmute=s.track.onunmute=null;
    }
    stopTracks(s.stream);
    if(s.video){
      s.video.onerror=null;s.video.pause();s.video.srcObject=null;s.video.remove();
    }
    // A ready worker can be reloading both models on the main thread.
    // Abort any in-flight transfers as well as closing the running tasks.
    s.controller?.abort();
    s.tracker?.close();
    if(s.started)onStop?.();
  }
  function fail(s,message){
    if(s!==session)return;
    stop();guide(message);
  }
  function progress(s,text,timeout=60000,message=modelError){
    if(s!==session)return;
    s.loading=true;status.textContent=text;
    clearTimeout(s.timeout);
    s.timeout=setTimeout(()=>fail(s,message),timeout);
  }
  function indicator(s,now){
    if(!s.started)return;
    const face=now<s.faceUntil,pose=now<s.poseUntil;
    const text=now<s.hint?'기준 설정':face&&pose?'얼굴 · 몸':face?'얼굴 인식':pose?'몸 인식':'찾는 중';
    if(status.textContent!==text)status.textContent=text;
  }
  function perform(s){
    s.started=true;s.counting=false;
    show('running');indicator(s,performance.now());
    onStart?.();
  }
  function result(s,data){
    if(s!==session)return;
    clearTimeout(s.timeout);s.loading=false;
    // The source timestamp orders MediaPipe frames. The rig's 580 ms hold
    // must instead begin on delivery, even when inference itself took longer.
    const now=s.last=performance.now();
    if(data.face!==undefined)s.faceUntil=data.face?.faceLandmarks?.[0]?.length?now+580:Math.min(s.faceUntil,now+85);
    if(data.pose!==undefined)s.poseUntil=visibleShoulders(data.pose,data.aspect)?now+580:-Infinity;
    // Warm up the actual detector before counting. Startup time and the
    // first expensive inference never consume the performer's three beats.
    if(!s.started){
      if(!s.counting&&countIn){
        onReady?.();
        s.counting=true;status.textContent='연기 준비';
        countIn.start('연기 시작').then(completed=>{
          if(s!==session)return;
          if(!completed){stop();return}
          perform(s);
        }).catch(()=>fail(s,modelError));
      }
      return;
    }
    indicator(s,now);
    try{onFrame?.({...data,capturedAt:data.now,now,mirror})}catch{fail(s,modelError)}
  }
  function submit(s){
    if(session!==s)return;
    const now=performance.now();
    if(now-s.last>20000||s.stream.active===false||s.track.readyState==='ended'){
      fail(s,disconnected);return;
    }
    if(!s.loading)indicator(s,now);
    try{s.tracker.submit(s.video,now)}catch{fail(s,modelError);return}
    if(s===session)s.frame=requestAnimationFrame(()=>submit(s));
  }
  function switches(){
    panel.dataset.mirror=String(mirror);
    panel.dataset.preview=String(!!session?.preview);
    pressed(flip,mirror);pressed(preview,!!session?.preview);
  }
  async function prepareTracker(s){
    try{
      if(globalThis.AbortController)s.controller=new AbortController();
      const tracker=await loadTracker({
        signal:s.controller?.signal,
        onProgress:text=>{
          s.last=performance.now();s.phase=text;
          if(s.playing)progress(s,text);
        },
        onResult:data=>result(s,data),
        onError:()=>fail(s,modelError)
      });
      if(s===session)s.tracker=tracker;
      else tracker.close();
    }catch{fail(s,modelError)}
  }
  async function begin(){
    if(session||panel.hidden||document.hidden)return;
    const s={started:false,faceUntil:-Infinity,poseUntil:-Infinity,hint:0,preview:false,phase:'동작 인식 준비 중'};
    session=s;
    show('loading');switches();end.focus();
    progress(s,'권한 대기 중',60000,'카메라 사용 요청이 만료되었습니다. 권한을 확인하고 다시 시도해 주세요.');
    try{
      if(globalThis.isSecureContext===false){
        fail(s,'보안 연결이 필요합니다. HTTPS 주소로 이 페이지를 열어 주세요.');return;
      }
      if(!navigator.mediaDevices?.getUserMedia){
        fail(s,'이 창에서는 카메라를 사용할 수 없습니다. Safari나 Chrome에서 직접 열어 주세요.');return;
      }
      // Permission prompts cannot be aborted. A late grant belongs only to
      // the session that requested it, even when a retry is already running.
      const stream=await navigator.mediaDevices.getUserMedia({
        audio:false,video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:24}}
      });
      if(s!==session){stopTracks(stream);return}
      s.stream=stream;
      const track=s.track=stream.getVideoTracks()[0];
      if(!track||track.readyState==='ended'){fail(s,disconnected);return}
      const lost=()=>fail(s,disconnected);
      stream.addEventListener('inactive',lost);
      track.onended=lost;
      track.onmute=()=>{clearTimeout(s.muteTimer);if(s===session)s.muteTimer=setTimeout(lost,5000)};
      track.onunmute=()=>clearTimeout(s.muteTimer);
      const video=s.video=document.createElement('video');
      video.muted=true;video.playsInline=true;video.disablePictureInPicture=true;video.disableRemotePlayback=true;
      video.setAttribute('aria-hidden','true');video.onerror=lost;
      live.append(video);video.srcObject=stream;
      progress(s,'카메라 준비 중',15000,'카메라 영상이 도착하지 않았습니다. 카메라를 사용하는 다른 앱을 닫고 다시 시도해 주세요.');
      // Only start the local models after permission. Let them warm up
      // while the camera delivers its first frame, with independent cancellation.
      const playing=video.play(),ready=prepareTracker(s);
      await playing;
      if(s!==session)return;
      s.playing=true;
      progress(s,s.phase);
      await ready;
      if(s!==session)return;
    }catch(error){fail(s,advice(error));return}
    try{
      s.loading=false;s.last=performance.now();
      clearTimeout(s.timeout);
      if(countIn)status.textContent='화면 확인 중';
      else perform(s);
      submit(s);
    }catch{fail(s,modelError)}
  }
  toggle.onclick=()=>{
    if(!panel.hidden){stop();return}
    guide();el('Title').focus();
  };
  start.onclick=begin;
  end.onclick=el('Close').onclick=()=>{stop();toggle.focus()};
  flip.onclick=()=>{mirror=!mirror;switches()};
  preview.onclick=()=>{if(session?.started){session.preview=!session.preview;switches()}};
  el('Calibrate').onclick=()=>{
    if(!session?.started)return;
    session.hint=performance.now()+1300;
    onCalibrate?.();
  };
  document.addEventListener('pointerdown',e=>{
    if(panel.hidden||session||!(e.target instanceof Node))return;
    if(!panel.contains(e.target)&&!toggle.contains(e.target))stop();
  });
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||panel.hidden||document.querySelector('#scriptbook[open],#take[open]'))return;
    e.stopPropagation();stop();toggle.focus();
  },true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  document.addEventListener('freeze',stop);
  window.addEventListener('pagehide',stop);
  show('');
  return {stop,
    get active(){return !!session},
    get warming(){return !!session?.stream&&!session.counting&&!session.started},
    get ready(){return !!session?.started}
  };
}
