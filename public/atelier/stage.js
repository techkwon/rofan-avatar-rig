// The stage owns the single clock, actor, zoom, camera input, script, voice,
// effects and capture pipeline. Only the artwork and its controls are swapped.
import {loadModel,renderer,locate,pick,asset} from './renderer.js';
import {stageLamps} from './illumination.js';
import {inventory} from './parts.js';
import {poseSolver} from './physics.js';
import {sample,expressions,motions,writePart} from './choreography.js';
import {icon} from './icons.js';
import * as controls from './controls.js';
const {$,$$,hidden}=controls;
const symbols=['nod','tilt','chat','wind','bow','step','waltz','jump','heart','invite','hand','sigh'];
const on=(el,v)=>el.setAttribute('aria-pressed',String(v));

export function createAtelier(primary,toast){
  const canvas=primary.cloneNode(false);
  canvas.setAttribute('aria-label','2.5D 캐릭터 무대 · 부위를 드래그해 조작 · 휠로 확대');
  canvas.removeAttribute('data-action');
  for(const prop of ['onpointerdown','onpointermove','onpointerup','onpointercancel','onlostpointercapture',
                     'onpointerleave','onwheel','oncontextmenu','ondblclick'])canvas[prop]=primary[prop];
  const draw=renderer(canvas),lights=stageLamps();
  const groups=$('#groups').cloneNode(false),panel=$('#layers').cloneNode(false);
  panel.append($('#partsTemplate').content.cloneNode(true));
  panel.querySelector('#unpick').innerHTML=icon('x');
  const tabs=$('#tabs [data-tab="layers"]'),original=tabs.innerHTML;
  const homes=[$('#groups'),$('#layers')];
  let parts,tracking=null,tracked=null,detail=0,clearance=null;
  let locked=false,rate=1,paused=false,frozen=null,last=null;
  const pause=$('#pause'),button=$('#partsMobile');
  const show=value=>{
    $('#params').hidden=value;panel.hidden=!value;
    $$('#tabs button').forEach((item,i)=>on(item,!!i===value));
    if(value&&matchMedia('(max-width:950px)').matches){
      document.body.dataset.pane='settings';
      $$('#mobile button').forEach(b=>on(b,b.dataset.pane==='settings'));
    }
    inspect(value);
  };
  const inspecting=()=>!panel.hidden&&!document.body.classList.contains('clean');
  function inspect(value){
    closeup();
    document.body.dataset.parts=String(value);on(button,value);
    if(!value)parts.select(null);
    else $('#settings').scrollTop=0;
  }
  function closeup(id=null){
    if(id===tracking)return;
    tracking=id;if(id)tracked=id;
    $('#stage').toggleAttribute('data-detail',!!id);
    const picked=!!id&&!id.startsWith('@');
    on($('#zoomPiece'),picked);
    $('#zoomPiece').textContent=picked?'복귀':'확대';
  }
  function speed(n){
    rate=n;
    $$('#tempo [data-speed]').forEach(b=>on(b,Number(b.dataset.speed)===rate));
  }
  function freeze(value){
    paused=value;frozen=value?last:null;
    on(pause,value);pause.innerHTML=icon(value?'play':'pause');
    pause.title=value?'동작 재생':'동작 멈춤';pause.setAttribute('aria-label',pause.title);
  }
  function join(onEdit){
    lights.mode(true);
    document.documentElement.dataset.atelier='on';
    homes[0].replaceWith(groups);panel.hidden=homes[1].hidden;homes[1].replaceWith(panel);
    tabs.innerHTML=icon('layers')+'파츠 <b id="partCount"></b>';
    if(!parts){
      controls.setupControls(key=>{
        onEdit(key);
        if(key.startsWith('finger'))closeup('@'+key[6]);
        else if(!/^(wrist|elbow|arm|salute|invite|wave)/.test(key))closeup();
      });
      parts=inventory(toast);
      $('#zoomPiece').onclick=()=>{
        if(tracking===parts.selected){closeup();return}
        const found=last?.layers.some(l=>l.layer.id===parts.selected);
        if(!found){toast('지금 무대에 보이는 파츠를 선택하세요');return}
        closeup(parts.selected);
      };
      button.onclick=()=>show(panel.hidden);
      pause.onclick=()=>freeze(!paused);
      for(const b of $$('#tempo [data-speed]'))b.onclick=()=>{freeze(false);speed(+b.dataset.speed)};
    }
    canvas.removeAttribute('data-action');inspect(!panel.hidden);
    freeze(false);speed(1);clearance=null;
  }
  function leave(){
    inspect(false);freeze(false);last=null;detail=0;
    tabs.innerHTML=original;
    groups.replaceWith(homes[0]);homes[1].hidden=panel.hidden;panel.replaceWith(homes[1]);
    lights.mode(false);
    document.documentElement.removeAttribute('data-atelier');
    delete document.body.dataset.parts;
  }
  function setCast(model){
    closeup();tracked=null;detail=0;freeze(false);
    parts.load(model);$('#partCount').textContent=String(model.layers.length);
    $('#expressions').style.setProperty('--faces','url("'+asset(model.key+'-faces.webp')+'")');
  }
  function emote(label,i){
    return '<span class="emote" style="--img:var(--faces);--x:'+i%4*100/3+'%;--y:'+Math.floor(i/4)*50+'%"></span>'+label;
  }
  function partAt(x,y,state){
    if(!inspecting())return false;
    const part=locate(state,x,y);
    parts.select(part?.id,true);
    if(part)toast(part.name);
    return true;
  }
  function paint(model,p,{dt,w,h,zoom,shift,bottom,dialogue,wire}){
    const guide=inspecting();
    if(tracking&&!tracking.startsWith('@')&&(!guide||parts.selected!==tracking||hidden.has(tracking)))closeup();
    detail+=(Number(!!tracking)-detail)*(1-Math.exp(-dt*10));
    if(Math.abs(detail-Number(!!tracking))<.001)detail=Number(!!tracking);
    const track=detail>0&&tracked?{key:tracked,amount:detail}:null;
    clearance=clearance==null?bottom:clearance+(bottom-clearance)*(1-Math.exp(-8.7*dt));
    last=draw(model,paused&&frozen?frozen.pose:p,{w,h,zoom,shift,bottom:clearance,dialogue,hidden,track,
      wire:guide&&wire,spread:guide?parts.spread:0,active:guide?parts.selected:null});
    return last;
  }
  return {
    library:{expressions,motions,writePart,sample},
    canvas,controls,loadModel,rig:poseSolver(),sample,expressions,motions,join,leave,inspect,inspecting,
    pick,closeup,partAt,show,setCast,paint,emote,motionIcon:i=>icon(symbols[i]),
    resume(){freeze(false);closeup()},
    illuminate(frame,pose,time){if(!inspecting())lights.render(frame,pose,time)},
    reset(){freeze(false);closeup();parts.reset();speed(1);lights.reset()},
    normal(){freeze(false);speed(1)},
    lock(value){
      if(value===locked)return;
      locked=value;
      const why=value?'대사와 카메라 사용 중에는 실제 속도로 재생합니다.':'';
      pause.hidden=value;
      for(const b of $$('#tempo [data-speed]')){b.disabled=value;b.title=why}
    },
    get rate(){return paused?0:rate},
    get frozen(){return paused&&frozen?.pose},
    get focused(){return !!tracking}
  };
}
