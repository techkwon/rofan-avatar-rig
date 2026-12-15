import {createVoiceEffect} from './voice-effect.js';
import {recordOutput} from '../music.js';

// The microphone graph terminates only at the recording destination.
// It is never monitored on the speakers or connected to the dialogue bus.
async function prepare(take,voice,onLost){
  const {mode,preset,audible}=take;
  if(mode==='mute'&&!audible)return;
  const ctx=take.ctx=voice.context();
  const resumed=ctx.resume().then(()=>true,()=>false);
  if(mode!=='mute'){
    if(!navigator.mediaDevices?.getUserMedia)throw Error('마이크를 사용할 수 없습니다. HTTPS 주소에서 열어 주세요.');
    let stream;
    try{
      stream=await navigator.mediaDevices.getUserMedia({video:false,audio:{
        echoCancellation:true,noiseSuppression:true,autoGainControl:true
      }});
    }catch(e){
      if(e?.name==='NotAllowedError'||e?.name==='SecurityError')
        throw Error('마이크 사용이 허용되지 않았습니다. 사이트 설정에서 허용하거나 마이크 끄기를 선택해 주세요.');
      if(e?.name==='NotFoundError')throw Error('연결된 마이크가 없습니다. 마이크 연결을 확인해 주세요.');
      throw Error('마이크를 열지 못했습니다. 기기 설정을 확인한 뒤 다시 시도해 주세요.');
    }
    for(const track of stream.getTracks()){
      if(take.closed)track.stop();
      else track.enabled=false;
    }
    if(take.closed)return;
    take.stream=stream;
    const mic=stream.getAudioTracks()[0];
    if(!mic||mic.readyState!=='live')throw Error('마이크가 연결되지 않았습니다.');
    mic.onended=()=>onLost('마이크 연결이 끊어졌습니다.','마이크 중단');
    if(mode==='change'){
      const effect=await createVoiceEffect(ctx,preset,()=>onLost(
        '음성 변조가 중단되었습니다. 원음으로 전환하지 않고 녹화를 멈췄습니다.','음성 변조 중단'));
      if(take.closed){effect.release();return}
      take.effect=effect;
    }
  }
  if(!await resumed||ctx.state!=='running')throw Error('소리를 준비하지 못했습니다. 다시 시도해 주세요.');
}

function mix(take,voice,release,onLost){
  if(!take.ctx)return null;
  const {ctx,audible,stream,effect}=take;
  const output=take.output=ctx.createMediaStreamDestination();
  if(audible){
    // A disconnected dialogue source leaves holes between lines. Some MP4
    // encoders concatenate packets across those holes, moving later lines
    // forward. Feed actual silence to the recording bus for the full take.
    const silence=take.silence=ctx.createConstantSource();
    silence.offset.value=0;
    silence.connect(output);
    silence.start();
    take.bus=voice.bus;
    take.bus.connect(output);
    const music=take.music=recordOutput();
    if(music){
      const background=ctx.createMediaStreamSource(new MediaStream([music.track]));
      const level=ctx.createGain();
      level.gain.value=stream?.53:.73;
      background.connect(level).connect(output);
      take.background=background;
    }
  }
  if(stream){
    const mic=stream.getAudioTracks()[0];
    if(mic.readyState!=='live'||take.mode==='change'&&!effect)throw Error('마이크 준비 실패');
    const source=take.source=ctx.createMediaStreamSource(stream);
    if(effect){source.connect(effect.input);effect.output.connect(output)}
    else source.connect(output);
    // A phone call or device interruption can mute a live track without
    // ending it. Ignore short interruptions and the intentionally disabled
    // microphone during the countdown.
    const muted=()=>{
      if(take.closed||take.muteTimer!=null)return;
      take.muteTimer=setTimeout(()=>{
        take.muteTimer=null;
        if(!take.closed&&mic.muted)onLost('마이크 입력이 3초 동안 끊겨 녹화를 멈췄습니다.','마이크 중단');
      },3000);
    };
    mic.onmute=muted;
    mic.onunmute=()=>{clearTimeout(take.muteTimer);take.muteTimer=null};
    mic.enabled=true;
    if(mic.muted)muted();
  }
  return {track:output.stream.getAudioTracks()[0],release};
}

function dispose(take){
  if(take.closed)return;
  take.closed=true;clearTimeout(take.timeout);clearTimeout(take.muteTimer);
  for(const track of take.stream?.getTracks()||[]){
    track.onended=track.onmute=track.onunmute=null;
    track.stop();
  }
  take.source?.disconnect();take.effect?.release();
  if(take.silence){take.silence.stop();take.silence.disconnect()}
  take.background?.disconnect();
  take.music?.release();take.music?.track.stop();
  if(take.bus)take.bus.disconnect(take.output);
  take.output?.stream.getTracks().forEach(track=>track.stop());
}

export function recordingPanel({movie,voice,countIn,toast,camera,frame,actor,replay}){
  const el=id=>document.getElementById(id);
  const dialog=/** @type {HTMLDialogElement} */(el('take')),form=dialog.querySelector('form');
  const button=el('record'),message=el('takeMessage'),badge=el('micState');
  const start=/** @type {HTMLButtonElement} */(el('takeStart')),fields=/** @type {HTMLFieldSetElement} */(el('takeInputs'));
  const stageSound=/** @type {HTMLInputElement} */(el('stageSound')),again=/** @type {HTMLInputElement} */(el('takeReplay'));
  const cameraButton=/** @type {HTMLButtonElement} */(el('mirror'));
  const modes=/** @type {RadioNodeList} */(form.elements.namedItem('voice'));
  const presets=/** @type {RadioNodeList} */(form.elements.namedItem('preset'));
  let task=null,play,held=false,alertTimer;
  const close=()=>{if(dialog.open&&dialog.close)dialog.close();else dialog.removeAttribute('open')};
  function unhold(){
    if(!held)return;
    held=false;
    voice.hold(false);
  }
  function clearBadge(){
    clearTimeout(alertTimer);badge.hidden=true;
  }
  function busy(active){
    fields.disabled=start.disabled=active;
    start.querySelector('span').textContent=active?'준비 중':'녹화 시작';
  }
  function release(take){
    if(task===take){
      task=null;busy(false);badge.hidden=true;
      cameraButton.disabled=false;
    }
    dispose(take);
  }
  function cancel(){
    if(task){
      if(task.counting)countIn.cancel();
      release(task);
    }
    close();unhold();
  }
  function update(){
    const mode=modes.value;
    el('characters').hidden=mode!=='change';
    message.hidden=true;message.textContent='';
    const info=mode==='mute'?'마이크를 사용하지 않습니다.':mode==='original'?
      '마이크 원음이 영상에 들어갑니다.':'음높이와 음색을 기기에서 바꿉니다. 변조된 소리만 녹음하며 원음은 따로 저장하지 않습니다.';
    el('takePrivacy').textContent=info+' 카메라 원본은 저장되지 않습니다.';
  }
  function open(){
    if(movie.active){movie.stop();return}
    if(task||countIn.active)return;
    if(camera.active&&!camera.ready){toast('카메라 준비가 끝난 뒤 녹화를 시작해 주세요.');return}
    clearBadge();
    modes.value='mute';presets.value=actor();
    play=replay();
    again.parentElement.hidden=!play;
    again.nextElementSibling.textContent=play?.title||'';again.checked=!!play;
    update();busy(false);
    if(dialog.showModal)dialog.showModal();else dialog.setAttribute('open','');
    // Hold scripted audio through the initial draw, until the recorder has
    // connected its bus and started. A live camera keeps tracking as usual.
    if(play){voice.hold(true);held=true}
  }
  function problem(take,text,label=''){
    if(take!==task)return;
    if(movie.active){
      movie.stop();toast(text,4300);
      // The save notification may replace the toast almost immediately.
      if(label){
        badge.textContent=label;badge.hidden=false;
        alertTimer=setTimeout(clearBadge,5200);
      }
      return;
    }
    if(take.counting)countIn.cancel();
    release(take);
    if(dialog.hasAttribute('open')){message.textContent=text;message.hidden=false}
    else{unhold();toast(text,4000)}
  }
  async function begin(e){
    e.preventDefault();
    if(task||movie.active||document.hidden||!frame())return;
    const take=task={mode:modes.value,preset:presets.value,
      audible:stageSound.checked,closed:false,fromCamera:camera.ready,counting:false,timeout:null,ctx:null,stream:null};
    busy(true);message.hidden=true;
    cameraButton.disabled=true;
    const lost=(text,label)=>problem(take,text,label);
    take.timeout=setTimeout(()=>problem(take,'소리 준비 시간이 초과됐습니다. 권한을 확인한 뒤 다시 시도해 주세요.'),60000);
    try{
      await prepare(take,voice,lost);
      if(task!==take)return;
      clearTimeout(take.timeout);
      close();take.counting=true;
      const ready=await countIn.start('녹화 시작');
      if(task!==take)return;
      take.counting=false;
      if(!ready||document.hidden||!frame()||(take.fromCamera&&!camera.ready)){release(take);unhold();return}
      try{
        if(play&&again.checked)play.start();
        const first=frame(!!play);
        if(task!==take)return;
        movie.toggle(first,()=>mix(take,voice,()=>release(take),lost));
      }finally{unhold()}
      if(!movie.active||!take.ctx){release(take);return}
      cameraButton.disabled=false;
      if(take.stream){
        badge.textContent=take.mode==='original'?'내 목소리':take.preset==='duke'?'변조 · 북부대공':'변조 · 황태자';
        badge.hidden=false;
      }
    }catch(error){
      problem(take,error?.message||'소리를 준비하지 못했습니다. 다시 시도해 주세요.');
    }
  }
  function background(){
    clearBadge();
    if(movie.active)movie.stop();
    else if(task||dialog.hasAttribute('open'))cancel();
    unhold();
  }
  el('takeClose').onclick=cancel;
  dialog.addEventListener('cancel',e=>{e.preventDefault();cancel()});
  dialog.addEventListener('click',e=>{if(e.target===dialog)cancel()});
  form.onchange=update;
  form.onsubmit=begin;
  button.setAttribute('aria-haspopup','dialog');
  button.onclick=open;
  document.addEventListener('visibilitychange',()=>{if(document.hidden)background()});
  document.addEventListener('freeze',background);
  window.addEventListener('pagehide',background);
  return {shutdown:background,get holding(){return !!play&&(dialog.hasAttribute('open')||!!task?.counting)}};
}
