// Synchronized WebGL comparison. Each pose uses both real meshes. Only the
// illustrated reference stays still when the cameras orbit the models.
import {encode} from '../../../tools/structure/rotation.js';
import {download} from '../../../public/capture.js';
import {groups} from '../../../public/controls.js';
import {sample} from '../../../public/choreography.js';
import {smooth} from '../../../public/royal/math.js';

const screen=document.querySelector('canvas'),c=screen.getContext('2d',{alpha:false});
const button=document.querySelector('button'),status=document.querySelector('output');
const rest=Object.fromEntries(groups.flatMap(([,,rows])=>Array.isArray(rows)?rows.map(([key,,,,d=0])=>[key,d]):[]));
const w=540,h=510,half=330;
const origins={prince:[[902,317,.86],[1514,311,.83]],duke:[[884,327,.887],[1511,330,.848]]};
const letters='"AppleMyungjo","KoPubWorldBatang",serif',sans='"Apple SD Gothic Neo",sans-serif';
const cream='#fff4e2',gold='#efce96';
const getImage=async path=>{const img=new Image();img.src=path;await img.decode();return img};

async function camera(base){
  const modules=await Promise.all(['atelier','engine','wardrobe','limbs','mantle','sculpt','expression','hair','earring'].map(id=>import(base+id+'.js')));
  const [{Atelier},{theatre},...modules3D]=modules;
  const surface=document.createElement('canvas');
  surface.width=w*2.5;surface.height=h*2.5;
  const draw=theatre(surface),gl=surface.getContext('webgl2'),models=new Map();
  let previous='';
  return (role,texture,pose,angle,pitch)=>{
    if(!models.has(role)){
      const builder=new Atelier(),duke=role==='duke';
      builder.texture('portrait',texture);
      const parts=['uniform','limbs','mantle','sculpt','expression','hair','earring'];
      for(const [i,part] of parts.entries())modules3D[i][part](builder,duke);
      models.set(role,{duke,...builder.finish()});
    }
    const id=[role,angle,pitch].join('/');
    if(previous!==id){
      draw(models.get(role),pose,{w,h,zoom:3,target:[0,174.1,3],shift:{x:0,y:0},
        angle:angle*Math.PI/180,pitch:pitch*Math.PI/180,shade:true,lighting:1});
      if(gl.getError()||gl.isContextLost())throw Error('3D 그리기 오류 '+id);
      previous=id;
    }
    return surface;
  };
}
/** @param {CanvasTextAlign} [align] */
function label(text,x,y,size,color=cream,font=letters,align='center'){
  c.fillStyle=color;c.textBaseline='middle';c.textAlign=align;c.font=size+'px '+font;c.fillText(text,x,y);
}
function rule(x,y,x2,color,height=1){c.fillStyle=color;c.fillRect(x,y,x2-x,height)}

async function init(){
  const [crest,before,after]=await Promise.all([
    getImage('../../../public/assets/crest.svg'),camera('../features/base/royal/'),camera('../../../public/royal/')
  ]);
  const references={};
  for(const role of ['prince','duke']){
    const art=await getImage('../../../art/'+role+'-turnaround.png');
    const texture=await getImage('../../../public/assets/'+role+'-turnaround.webp');
    const pose={...rest,time:1.6,motion:-1,motionTime:1.6,turn:0};
    const {pose:change}=sample({character:role,emotion:0,motion:-1,time:1.6,motionTime:1.6});
    for(const [name,value] of Object.entries(change))pose[name]+=Number(value);
    references[role]={art,texture,pose};
  }
  c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
  const shoot=async i=>{
    const f=i%half,duke=i>=half,actor=duke?'duke':'prince';
    const {art,texture,pose}=references[actor];
    const rise=smooth(29,72,f),turn=smooth(201,272,f);
    const detail=smooth(60,98,f)*smooth(221,185,f),scaleUp=1+1.058*detail;
    const lower=smooth(125,161,f);
    const angle=32+13*rise+45*turn,pitch=-7*(1-rise);
    const side=angle>=67.5,accent=duke?'#b9d9ff':gold;
    const bg=c.createRadialGradient(930,460,60,930,460,1090);
    bg.addColorStop(0,duke?'#30384e':'#3b353e');bg.addColorStop(.74,'#1a1c2a');bg.addColorStop(1,'#10111b');
    c.fillStyle=bg;c.fillRect(0,0,1920,1080);
    c.drawImage(crest,52,51,54,54);
    label('Rêverie',124,81,47,gold,'Georgia,serif','left');
    label(duke?'북부대공   카시안':'황태자   카이엘',960,77,53);
    const height=pitch<-.5?'높이 −'+Math.round(-pitch)+'°':'눈높이';
    label(Math.round(angle)+'°  ·  '+height,1860,80,36,accent,sans,'right');
    rule(54,143,1866,'#ffffff36');
    const [cx,eyes,scale]=origins[actor][side?1:0],guide=188+15*rise;
    const views=[art,before(actor,texture,pose,angle,pitch),after(actor,texture,pose,angle,pitch)];
    const width=600,heightPx=width*h/w,y=232;
    for(const [k,image] of views.entries()){
      const x=36+624*k;
      label([side?'옆모습 원화':'사선 원화','수정 전','수정 후'][k],x+300,186,32,k===2?accent:cream);
      c.save();c.beginPath();c.roundRect(x,y,width,heightPx,12);c.clip();
      // Zoom the entire frame uniformly, using the same eye-height anchor
      // in both 3D takes. No local scaling of individual facial features.
      const sx=w/scaleUp,sy=h/scaleUp;
      const u=w/2-(k===0?17:48)*detail-sx/2;
      const v=h/2+(-31+(duke?51:129)*lower)*detail-sy/2;
      if(k===0)c.drawImage(image,cx+(u-w/2)/scale,eyes+(v-guide)/scale,sx/scale,sy/scale,x,y,width,heightPx);
      else{
        const back=c.createLinearGradient(0,y,0,y+heightPx);back.addColorStop(0,'#555870');back.addColorStop(1,'#28253b');
        c.fillStyle=back;c.fillRect(x,y,width,heightPx);
        const d=image.width/w;
        c.drawImage(image,d*u,d*v,d*sx,d*sy,x,y,width,heightPx);
      }
      c.restore();c.lineWidth=k===2?2:1;c.strokeStyle=k===2?accent:'#ffffff36';c.stroke();
    }
    const note=f<76?'사선에서 본 눈썹의 곡선과 눈꼬리':f<145?'눈썹 앞머리의 결, 한층 부드러운 눈매':
      f<229?(duke?'눈빛과 어우러지는 차분한 입매':'아랫입술에서 턱끝까지 이어지는 곡선'):'옆에서 본 콧대와 입술, 턱끝의 깊이';
    label(note,960,892,43);
    const x=198,end=1722,here=x+(end-x)*(angle-32)/58;
    rule(x,976,end,'#ffffff45',2);rule(x,976,here,accent,3);
    for(const a of [32,45,90]){
      const at=x+(end-x)*(a-32)/58;
      c.fillStyle=accent;c.beginPath();c.arc(at,977,5,0,Math.PI*2);c.fill();
      label(a===32?'원화 구도':a+'°',at,1025,28,'#d6d3df',sans);
    }
    c.fillStyle=accent;c.beginPath();c.arc(here,977,10,0,Math.PI*2);c.fill();
    return {actor,angle,pitch};
  };
  const render=()=>encode(shoot);
  await shoot(110);
  globalThis.capturePose=shoot;globalThis.renderComparison=render;
  button.disabled=false;status.value='준비 완료';
  button.onclick=async()=>{
    button.disabled=true;
    try{download(await render(),'Reverie-Faces.h264')}catch(e){fail(e)}
    finally{button.disabled=false}
  };
}
function fail(e){status.value='영상 제작 오류 · '+String(e);document.body.dataset.error=String(e)}
init().catch(fail);
