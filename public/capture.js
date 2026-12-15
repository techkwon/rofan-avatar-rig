// Video comes exclusively from the stage canvas. A caller may supply one
// already mixed audio track. Keep the initial aspect ratio when resizing.
export function download(blob,name){
  if(!blob||!blob.size)throw Error('파일이 비어 있습니다');
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);link.download=name;
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
const movieType=(sound=false)=>{
  try{
    const recorder=globalThis.MediaRecorder;
    if(!recorder?.isTypeSupported||!globalThis.HTMLCanvasElement?.prototype.captureStream)return '';
    const audio=sound?',mp4a.40.2':'',opus=sound?',opus':'';
    return ['video/mp4;codecs=avc1.42002a'+audio,'video/mp4;codecs=avc1'+audio,
      'video/webm;codecs=vp9'+opus,'video/webm;codecs=vp8'+opus,'video/webm'].find(t=>recorder.isTypeSupported(t))||'';
  }catch{return ''}
};
// Keep subtitles readable in both portrait and landscape recordings.
function subtitleLines(c,line,limit){
  const width=s=>c.measureText(s).width;
  if(width(line)<=limit)return [line];
  const chars=Array.from(line);
  let best=Infinity,lines=[line];
  for(let i=1;i<chars.length;i++){
    const a=chars.slice(0,i).join('').trim(),b=chars.slice(i).join('').trim();
    if(!a||!b)continue;
    const left=width(a),right=width(b);
    const cost=Math.max(left,right)+Math.abs(left-right)*.28+
      (/\s/.test(chars[i])?0:limit*.23)+Math.max(0,left-limit,right-limit)*3;
    if(cost<best){best=cost;lines=[a,b]}
  }
  return lines;
}
function subtitle(c,w,h,actor,line){
  const size=Math.max(11,Math.min(.041*h,.043*w));
  const x=w/2;
  c.save();c.textAlign='center';c.textBaseline='middle';
  c.fillStyle='#0c0c20c9';
  c.font='500 '+size+'px "AppleMyungjo","Batang",serif';
  const lines=subtitleLines(c,line,w*.823);
  const span=Math.min(w*.917,Math.max(size*6,...lines.map(t=>c.measureText(t).width+size*2.6)));
  const height=size*(2.04+lines.length*1.24),top=h*.975-height;
  c.beginPath();
  if(c.roundRect)c.roundRect(x-span/2,top,span,height,size*.34);
  else c.rect(x-span/2,top,span,height);
  c.fill();
  c.lineWidth=1.1;c.strokeStyle='#e1b87a8e';c.stroke();
  c.fillStyle='#fff9eb';
  lines.forEach((s,i)=>c.fillText(s,x,top+(2.18+i*1.24)*size,span-size*1.05));
  c.font='600 '+size*.78+'px "AppleMyungjo","Batang",serif';c.fillStyle='#ffda98';
  c.fillText(actor,x,top+.861*size);
  c.restore();
}
export function composite(){
  return function frame(c,{canvas,fx,back,bg,w,h,actor,line},movie=false){
    const width=c.canvas.width,height=c.canvas.height;
    c.clearRect(0,0,width,height);
    c.save();
    const ratio=Math.min(width/w,height/h);
    const left=(width-w*ratio)/2,top=(height-h*ratio)/2;
    if(back){
      c.drawImage(back,0,0,width,height);
    }else if(bg!=='clear'||movie){
      c.fillStyle=bg==='green'||bg==='clear'?'#00de55':'#181c2d';c.fillRect(0,0,width,height);
    }
    c.drawImage(canvas,left,top,w*ratio,h*ratio);
    if(back){
      c.drawImage(fx,left,top,w*ratio,h*ratio);
      const tint=c.createLinearGradient(0,0,0,height);
      tint.addColorStop(0,'#090e2412');tint.addColorStop(.72,'#070c2200');tint.addColorStop(1,'#070c227a');
      c.fillStyle=tint;c.fillRect(0,0,width,height);
    }
    if(movie&&line)subtitle(c,width,height,actor,line);
    c.restore();
  };
}

// Reading the timestamps of a video-only clone lets us wait for pending GPU
// frames before sealing the file. No samples are retained or sent anywhere.
const delay=ms=>new Promise(done=>setTimeout(done,ms));
function frameClock(track){
  let last=-1,zero,gap=0,dispose=()=>{},available=true;
  const observe=ms=>{
    zero??=ms;
    const next=ms-zero;
    if(last>=0)gap=Math.max(gap,next-last);
    last=next;
  };
  const Processor=globalThis.MediaStreamTrackProcessor;
  if(Processor&&track.clone){
    let copy;
    try{
      copy=track.clone();
      const reader=new Processor({track:copy}).readable.getReader();
      dispose=()=>{reader.cancel().catch(()=>{});copy.stop()};
      const observeFrames=async()=>{
        while(true){
          const {value,done}=await reader.read();
          if(done)return;
          observe(value.timestamp/1000);value.close();
        }
      };
      observeFrames().catch(()=>{available=false});
    }catch{copy?.stop();available=false}
  }else if(globalThis.HTMLVideoElement?.prototype.requestVideoFrameCallback&&globalThis.MediaStream){
    const preview=document.createElement('video');
    preview.muted=true;preview.playsInline=true;preview.srcObject=new MediaStream([track]);
    let callback;
    const listen=(_,data)=>{
      observe(data.mediaTime*1000);
      callback=preview.requestVideoFrameCallback(listen);
    };
    callback=preview.requestVideoFrameCallback(listen);
    preview.play()?.catch(()=>{available=false});
    dispose=()=>{preview.cancelVideoFrameCallback?.(callback);preview.pause();preview.srcObject=null};
  }else available=false;
  return {close:()=>dispose(),async drain(elapsed){
    const end=performance.now()+15000;
    while(available&&last<elapsed-78&&performance.now()<end)await delay(23);
    await delay(available?106:240);
    return available&&last<elapsed-180?'저장한 영상의 마지막 부분을 확인해 주세요':
      gap>500?'저장된 영상에 끊김이 감지됐습니다. 다른 작업을 줄이고 다시 녹화해 주세요.':'';
  }};
}
const timeLabel=sec=>String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');
export function recorder(button,toast,audioStream){
  let recording=null;
  button.hidden=!movieType();
  const status=active=>{
    button.disabled=false;
    const label=active?'녹화 마치고 저장':'영상 녹화';
    button.title=label;button.setAttribute('aria-label',label);
    button.setAttribute('aria-pressed',String(active));
    button.querySelector('span').textContent=active?'00:00':'';
  };
  const stop=async()=>{
    const take=recording;
    if(!take||take.finishing)return;
    const elapsed=performance.now()-take.started;
    take.finishing=true;
    button.disabled=true;
    button.title='영상 저장 중';button.setAttribute('aria-label',button.title);
    button.querySelector('span').textContent='저장 중';
    take.releaseAudio();
    for(const track of take.device.stream.getAudioTracks())track.stop();
    // Send one final image at the stop timestamp, then allow queued frames to drain.
    take.ctx.drawImage(take.ctx.canvas,0,0);
    take.video.requestFrame?.();
    take.delayed=await take.clock.drain(elapsed);
    if(take.device.state!=='inactive')take.device.stop();
  };
  function toggle(input,mix=audioStream){
    if(recording){stop();return}
    if(!input)return;
    const target=document.createElement('canvas'),canvas=input.canvas;
    const ratio=Math.min(1,1920/Math.max(canvas.width,canvas.height));
    const even=n=>2*Math.max(1,Math.floor(n*ratio/2));
    target.width=even(canvas.width);target.height=even(canvas.height);
    const ctx=target.getContext('2d',{alpha:false});
    const render=composite(),chunks=[];
    let destination,stream,clock,closed=false;
    function releaseAudio(){
      destination?.release();
      destination=null;
    }
    function release(){
      if(closed)return;
      closed=true;
      clock?.close();
      for(const track of stream?.getTracks()||[])track.stop();
      releaseAudio();
      status(false);recording=null;
    }
    try{
      stream=target.captureStream(30);
      const video=stream.getVideoTracks()[0];
      clock=frameClock(video);
      destination=mix();
      if(destination)stream.addTrack(destination.track);
      const mimeType=movieType(!!destination);
      const ext=mimeType.startsWith('video/mp4')?'mp4':'webm';
      const device=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:12e6});
      device.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
      device.onerror=()=>{release();toast('녹화를 마치지 못했습니다')};
      device.onstop=()=>{
        if(closed)return;
        const delayed=recording?.delayed;
        release();
        const file=new Blob(chunks,{type:mimeType});
        if(!file.size){toast('영상이 너무 짧습니다');return}
        try{download(file,'Reverie-'+Date.now()+'.'+ext)}
        catch{toast('영상을 저장하지 못했습니다');return}
        toast(delayed||'영상 저장 · '+ext.toUpperCase(),delayed?4800:2300);
      };
      const started=performance.now();
      device.start(1000);
      render(ctx,input,true);
      recording={device,video,clock,started,previous:started,render,ctx,releaseAudio,second:0,finishing:false,delayed:''};
      status(true);
      toast(input.bg==='clear'?'투명 배경은 영상에서 크로마키로 저장됩니다':'녹화 중 · 다시 누르면 저장됩니다');
    }catch(e){release();toast('이 브라우저에서 영상 녹화를 시작할 수 없습니다')}
  }
  function draw(input,now){
    if(!recording||recording.finishing||now-recording.previous<29)return;
    recording.previous=now;
    recording.render(recording.ctx,input,true);
    const sec=Math.floor((now-recording.started)*.001);
    if(sec!==recording.second){
      button.querySelector('span').textContent=timeLabel(sec);recording.second=sec;
    }
  }
  return {toggle,draw,stop,get active(){return !!recording}};
}
