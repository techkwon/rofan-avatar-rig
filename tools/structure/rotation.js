// Feed exact poses to the same WebGL study that runs in the standalone reader.
// Capture its three live buffers immediately after each requested pose is ready.
import {download} from '../../public/capture.js';
import {smooth} from '../../public/royal/math.js';

const frame=document.querySelector('iframe');
const canvas=document.querySelector('canvas'),c=canvas.getContext('2d',{alpha:false});
const status=document.querySelector('output'),button=document.querySelector('button');
const fps=30,duration=11,half=duration*fps,total=2*half;
const next=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve()));
const gold='#f1ce94',ivory='#fff4dd',dim='#c3bfd0';
const serif='"KoPubWorldBatang","AppleMyungjo",Batang,serif';
const sans='"Pretendard","Apple SD Gothic Neo",sans-serif';
let page,crest;

function pose(i){
  const f=i%half,duke=i>=half;
  const yaw=Math.min(45,Math.max(0,f-15))+Math.min(45,Math.max(0,f-89))-Math.min(90,Math.max(0,f-215));
  const angle=duke?-yaw:yaw;
  const mouth=Math.round(100*smooth(148,168,f)*smooth(208,188,f));
  const opacity=Math.round(46-39*smooth(59,73,f)*smooth(93,78,f)-25*smooth(220,246,f)*smooth(299,263,f));
  return {f,actor:duke?'duke':'prince',angle,mouth,opacity};
}
const byId=id=>page.getElementById(id);
async function setPose(p){
  const {actor,angle,mouth,opacity}=p;
  if(page.querySelector('[data-actor="'+actor+'"]').getAttribute('aria-pressed')!=='true')
    page.querySelector('[data-actor="'+actor+'"]').click();
  for(const [id,value] of Object.entries({angle,mouth,opacity})){
    const input=byId(id);
    if(input.valueAsNumber!==value){
      input.valueAsNumber=value;
      input.dispatchEvent(new Event('input',{bubbles:true}));
    }
  }
  const target=[actor,angle,mouth,'blend'].join('|');
  const start=performance.now();
  do{
    // Join the child frame after its draw callback, including opacity-only changes.
    await new Promise(resolve=>frame.contentWindow.requestAnimationFrame(()=>resolve()));
    // A background tab may suspend both frame callbacks. If the requested
    // pose is already drawn on return, the elapsed wall time is irrelevant.
    if(page.body.dataset.error||(page.body.dataset.render!==target&&performance.now()-start>30000))
      throw Error(page.body.dataset.error||'골격 응답 지연 '+target);
  }while(page.body.dataset.render!==target);
}
function line(x,y,x2,y2,tint,width=1){
  c.strokeStyle=tint;c.lineWidth=width;
  c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke();
}
/** @param {CanvasTextAlign} [align] */
function drawText(s,x,y,size,tint=ivory,align='center',family=serif){
  c.font=size+'px '+family;c.fillStyle=tint;c.textAlign=align;c.textBaseline='middle';c.fillText(s,x,y);
}
function dot(x,y,r,tint){
  c.fillStyle=tint;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
}
function composite({actor,angle,mouth,f}){
  const duke=actor==='duke',accent=duke?'#c8ddff':gold;
  const bg=c.createRadialGradient(960,466,60,960,466,1130);
  bg.addColorStop(0,duke?'#353747':'#423b41');bg.addColorStop(.62,'#1e2130');bg.addColorStop(1,'#10111c');
  c.fillStyle=bg;c.fillRect(0,0,1920,1080);
  c.drawImage(crest,57,47,54,54);
  drawText('Rêverie',130,79,47,gold,'left','Georgia,serif');
  drawText(duke?'북부대공   카시안':'황태자   카이엘',960,77,55,ivory);
  drawText((angle===0?'정면':(angle>0?'왼쪽 ':'오른쪽 ')+Math.abs(angle)+'°'),1856,79,41,accent,'right',sans);
  line(64,144,1856,144,'#ffffff35');
  for(const [k,key] of ['bone','blend','skin'].entries()){
    const x=34+k*630,y=213,w=592,h=630;
    const base=c.createRadialGradient(x+296,547,117,x+296,547,395);
    base.addColorStop(0,duke?'#535d76':'#695f62');base.addColorStop(1,'#292b3c');
    c.fillStyle=base;c.fillRect(x,y,w,h);
    c.drawImage(byId(key),x,y,w,h);
    if(k===0&&!byId('joint').hidden){
      const j=byId('joint'),u=x+parseFloat(j.style.left)*w/100,v=y+parseFloat(j.style.top)*h/100;
      c.save();c.globalAlpha=smooth(36,45,Math.abs(angle));
      dot(u,v,16+mouth*.038,'#ffbb4359');dot(u,v,10,ivory);dot(u,v,6.5,'#df9936');
      const sign=angle>0?1:-1;
      line(u,v+13,u,v+71,gold,2);line(u,v+71,u+sign*40,v+71,gold,2);
      drawText('턱관절',u+sign*49,v+71,25,gold,sign>0?'left':'right',sans);c.restore();
    }
    drawText(['두개골','골격과 피부','무대 얼굴'][k],x+296,181,30,accent);
  }
  const side=Math.abs(angle),note=f<59?'이마에서 눈썹과 콧대로 이어지는 곡선':
    f<134?'눈확의 가장자리와 광대 위의 볼륨':
    f<215?'귀 앞의 관절을 축으로 움직이는 아래턱':
    '턱끝에서 귀 아래로 이어지는 윤곽';
  drawText(note,960,924,41,ivory);
  const x=356,y=1012,w=1208;
  line(x,y,x+w,y,'#ffffff40',2);line(x,y,x+w*side/90,y,accent,3);
  for(let i=0;i<=6;i++)dot(x+w*i/6,y,i%3?2.5:5,i*15<=side?accent:'#8d8ca0');
  dot(x+w*side/90,y,9,accent);
  drawText('정면',x-32,y,26,dim,'right',sans);drawText('옆면',x+w+32,y,26,dim,'left',sans);
}
async function shoot(i){
  const p=pose(i);
  await setPose(p);
  composite(p);return p;
}
/** @param {(frame: number) => Promise<unknown>} renderFrame */
export async function encode(renderFrame=shoot){
  const chunks=[];let failed,drawn=0;
  const update=()=>{status.value='그리기 '+drawn+' / '+total+' · 인코딩 '+chunks.length+' / '+total};
  const encoder=new VideoEncoder({
    output:packet=>{
      const data=new Uint8Array(packet.byteLength);packet.copyTo(data);chunks.push(data);
      if(chunks.length%10===0)update();
    },
    error:e=>{failed=e}
  });
  try{
    encoder.configure({codec:'avc1.640028',width:canvas.width,height:canvas.height,
      bitrate:17e6,framerate:fps,avc:{format:'annexb'},latencyMode:'realtime'});
    for(let i=0;i<total;i++){
      if(failed)throw failed;
      await renderFrame(i);
      const frame=new VideoFrame(canvas,{timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)});
      encoder.encode(frame,{keyFrame:i%half===0||i%60===0});frame.close();
      drawn=i+1;
      if(drawn%10===0)update();
      // Bound the time spent finalising the entire movie in a single flush.
      if(drawn%60===0)await encoder.flush();
    }
    if(chunks.length!==total)await encoder.flush();
    if(chunks.length!==total)throw Error('손실 프레임 수 '+(total-chunks.length));
    const data=new Blob(chunks,{type:'video/h264'});
    status.value='완료 · '+total+'프레임';
    return data;
  }finally{if(encoder.state!=='closed')encoder.close()}
}
function fail(e){status.value='제작 실패 · '+String(e);document.body.dataset.error=String(e)}
async function init(){
  if(!frame.contentDocument.getElementById('geometry')&&!frame.contentDocument.getElementById('panels'))
    await new Promise(resolve=>frame.addEventListener('load',resolve,{once:true}));
  page=frame.contentDocument;
  const start=performance.now();
  while(!page.body.dataset.render){
    if(page.body.dataset.error||performance.now()-start>30000)throw Error('3D 골격을 열 수 없습니다');
    await next();
  }
  crest=/** @type {HTMLImageElement} */(page.querySelector('.brand img'));await crest.decode();
  await shoot(123);
  globalThis.capturePose=shoot;
  button.disabled=false;status.value='준비 완료';
  button.onclick=async()=>{
    button.disabled=true;
    try{download(await encode(),'Reverie-Structure.h264')}catch(e){fail(e)}
    finally{button.disabled=false}
  };
}
if(frame)init().catch(fail);
