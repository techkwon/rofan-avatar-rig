import {$,hidden,mark} from './controls.js';
import {icon} from './icons.js';
import {download} from '../capture.js';
const topGroups=['얼굴','눈동자','눈꺼풀','눈썹','입술','표정','앞머리','옆머리','잔머리','윗머리','겉머리','뒷머리','머리 바탕','귀걸이','목과 칼라','목장식','제복','팔','소매 장식','장갑','맹세 동작','초대 동작','손인사 동작','모피','견장과 어깨띠','브로치','사슬','벨트','제복 자락','망토 겉감','망토 안감','골반과 다리','부츠'];
const revealSet=new Set(['목장식','모피','견장과 어깨띠','사슬','브로치','망토 겉감','망토 안감','앞머리','옆머리','잔머리','귀걸이','윗머리','겉머리']);
const on=(el,v)=>el.setAttribute('aria-pressed',v?'true':'false');
export function inventory(toast){
 const grid=$('#inventory'),preview=$('#choice'),bar=$('#spread'),search=$('#findPart');
 let model,selected=null,exposed=false,stash=new Set();
 const groups=[],rows=new Map();
 function update(){
   if(!model)return;
   let num=0;
   for(const node of groups){
     let count=0;
     for(const row of node.list){
       row.switch.checked=!hidden.has(row.layer.id);
       if(row.switch.checked)count++;
     }
     node.input.indeterminate=count>0&&count<node.list.length;
     node.input.checked=count===node.list.length;
     node.count.textContent=count+'/'+node.list.length;
     num+=count;
   }
   $('#partStats').textContent=num+' / '+model.layers.length+'개 켜짐';
   on($('#reveal'),exposed);$('#reveal').textContent=exposed?'겉그림 복귀':'속그림 보기';
 }
 function thumbnail(target,l,limit){
   const {width,height}=target,c=target.getContext('2d');
   const ratio=Math.min((width*.91)/l.w,(height*.91)/l.h,limit);
   const w=l.w*ratio,h=l.h*ratio;
   c.clearRect(0,0,width,height);
   c.imageSmoothingQuality='high';
   c.drawImage(model.images[l.atlas],l.u,l.v,l.w,l.h,(width-w)/2,(height-h)/2,w,h);
 }
 function select(id,jump=false){
   if(selected)on(rows.get(selected.id)?.button||preview,false);
   selected=rows.get(id)?.layer||null;
   preview.hidden=!selected;
   if(!selected)return;
   const {button,layer:l,group}=rows.get(id);
   on(button,true);
   thumbnail($('#piece'),l,8);
   $('#pieceName').textContent=l.name;
   $('#pieceSize').textContent=l.w+' × '+l.h+' px';
   if(jump){
    search.value='';filter();
    group.el.open=true;
    if(matchMedia('(max-width:950px)').matches)$('#settings').scrollTop=54;
    else{
      const root=$('#layers');
      const aim=button.getBoundingClientRect().top-root.getBoundingClientRect().top-$('.partTools').offsetHeight-54;
      root.scrollTop+=aim;
    }
   }
 }
 function filter(){
   const query=search.value.toLowerCase().trim();
   for(const g of groups){
     let count=0;
     for(const row of g.list){
       const ok=!query||row.terms.includes(query);
       row.el.hidden=!ok;if(ok)count++;
     }
     g.el.hidden=!count;
     if(query)g.el.open=count>0;
   }
 }
 function groupToggle(group,checked){
   for(const row of group.list)if(!row.el.hidden){
     if(checked)hidden.delete(row.layer.id);else hidden.add(row.layer.id);
   }
   update();
 }
 function reset(){
   hidden.clear();exposed=false;stash.clear();
   bar.value=0;mark(bar,0,'0%');
   $('#wire').checked=false;
   search.value='';select(null);filter();update();
 }
 function load(input){
   if(model===input)return;
   model=input;selected=null;
   $('#partCount').textContent=String(model.layers.length);
   $('#partsMobile').setAttribute('aria-label','파츠 보기 '+model.layers.length+'개');
   groups.length=0;rows.clear();grid.replaceChildren();
   for(const name of topGroups){
     const list=model.layers.filter(l=>l.group===name);
     if(!list.length)continue;
     const el=document.createElement('details');
     el.innerHTML='<summary>'+icon('down')+'<span></span><small></small><input type="checkbox"></summary>';
     el.querySelector('span').textContent=name;
     const node={el,name,input:el.querySelector('input'),count:el.querySelector('small'),list:[]};
     node.input.setAttribute('aria-label',name+' 전체');
     node.input.onchange=e=>groupToggle(node,e.currentTarget.checked);
     node.input.onclick=e=>e.stopPropagation();
     groups.push(node);
     for(const l of list){
       const cell=document.createElement('div');cell.className='partRow';cell.dataset.part=l.id;
       cell.innerHTML='<button aria-pressed="false"></button><input type="checkbox">';
       const row={el:cell,layer:l,group:node,switch:cell.querySelector('input'),button:cell.querySelector('button'),terms:(l.name+' '+l.id+' '+name).toLowerCase()};
       row.button.textContent=l.name;row.button.title='원본 보기 · '+l.name;
       row.button.onclick=()=>select(selected?.id===l.id?null:l.id);
       row.switch.setAttribute('aria-label',l.name+' 표시');
       row.switch.onchange=()=>{if(row.switch.checked)hidden.delete(l.id);else hidden.add(l.id);update()};
       rows.set(l.id,row);node.list.push(row);el.append(cell);
     }
     // The atlas is already in memory. Only draw the preview tiles a user opens.
     function fillTiles(){
       if(!el.open||model!==input)return;
       el.removeEventListener('toggle',fillTiles);
       for(const row of node.list){
         const tile=document.createElement('canvas');
         tile.width=64;tile.height=58;tile.setAttribute('aria-hidden','true');
         thumbnail(tile,row.layer,4);
         row.button.prepend(tile);
       }
     }
     el.addEventListener('toggle',fillTiles);
     grid.append(el);
   }
   if(rows.size!==model.layers.length)throw Error('누락된 파츠 그룹이 있습니다.');
   reset();$('#layers').scrollTop=0;
 }
 bar.oninput=()=>mark(bar,+bar.value,bar.value+'%');
 search.oninput=filter;
 $('#unpick').onclick=()=>select(null);
 $('#restore').onclick=()=>{reset();toast('모든 파츠를 복원했습니다')};
 $('#reveal').onclick=()=>{
   if(exposed){hidden.clear();for(const id of stash)hidden.add(id)}
   else{stash=new Set(hidden);for(const l of model.layers)if(revealSet.has(l.group)||l.id==='cap')hidden.add(l.id)}
   exposed=!exposed;
   select(null);bar.value=0;mark(bar,0,'0%');update();
 };
 $('#exportPiece').onclick=()=>{
   if(!selected)return;
   const l=selected,out=document.createElement('canvas');
   out.width=l.w;out.height=l.h;
   out.getContext('2d').drawImage(model.images[l.atlas],l.u,l.v,l.w,l.h,0,0,l.w,l.h);
   const file=model.key+'-'+l.id+'.png';
   out.toBlob(blob=>{if(blob){download(blob,file);toast(l.name+' 저장')}});
 };
 return {load,reset,select,get selected(){return selected?.id},get spread(){return +bar.value}};
}
