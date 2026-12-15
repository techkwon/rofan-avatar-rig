import {randomStream} from '../../public/royal/math.js';
import {period} from '../../public/performance.js';
import {production} from './scene.js';
import {download} from '../../public/capture.js';

Math.random=randomStream(4051);
const out=document.querySelector('canvas');
const button=document.querySelector('button'),status=document.querySelector('output');
const fps=30,total=fps*period;
const options=new URLSearchParams(location.search);
if(options.has('small')){out.width=992;out.height=558}

async function encode(shoot){
  const start=performance.now();
  const chunks=[];
  let failed,drawn=0;
  const report=()=>{
    globalThis.progress={frames:chunks.length,drawn,total,elapsed:performance.now()-start};
    status.value='그리기 '+drawn+' / '+total+' · 인코딩 '+chunks.length+' / '+total;
  };
  const encoder=new VideoEncoder({
    output:chunk=>{
      const bytes=new Uint8Array(chunk.byteLength);chunk.copyTo(bytes);chunks.push(bytes);
      if(chunks.length%10===0)report();
    },
    error:error=>{failed=error}
  });
  const shots=[];
  try{
    encoder.configure({codec:'avc1.640028',width:out.width,height:out.height,bitrate:19e6,
      framerate:fps,avc:{format:'annexb'},latencyMode:'realtime'});
    report();
    for(let i=0;i<total;i++){
      if(failed)throw failed;
      const result=shoot(i/fps);
      const frame=new VideoFrame(out,{timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)});
      try{encoder.encode(frame,{keyFrame:i%60===0||i===total/2})}finally{frame.close()}
      drawn=i+1;
      if(i%fps===0)shots.push({...result,i});
      if(drawn%10===0)report();
      // Keep at most one keyframe interval in flight, including the final partial group.
      if(drawn%60===0||drawn===total)await encoder.flush();
    }
  }finally{if(encoder.state!=='closed')encoder.close()}
  if(chunks.length!==total)throw Error('인코딩 프레임 누락 '+chunks.length);
  globalThis.video=new Blob(chunks,{type:'video/h264'});
  globalThis.progress={frames:total,total,size:globalThis.video.size,shots,elapsed:performance.now()-start};
  status.value='렌더링 완료';
}
function halt(error){status.value=String(error);globalThis.failure=String(error)+error.stack}
production(out,options.has('small')?1.12:1.36).then(shoot=>{
  globalThis.shoot=shoot;
  status.value='준비 완료';button.disabled=false;
  button.onclick=async()=>{
    button.disabled=true;
    try{await encode(shoot);download(globalThis.video,'Reverie.h264')}
    catch(e){halt(e)}
    finally{button.disabled=false}
  };
  globalThis.encodeFilm=()=>encode(shoot).catch(halt);
  shoot(1.42);
}).catch(halt);
