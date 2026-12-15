import {expressions, motions, scenes, writePart} from './choreography.js';
import {$} from './controls.js';

const distances=['전신','상반신','얼굴'];
const actions=['호흡', ...motions];

function choice(root, name, labels, index, offset=0) {
  const label=document.createElement('label');
  label.textContent=name;
  const select=document.createElement('select');
  select.setAttribute('aria-label',(index+1)+'번 '+name);
  options(select,labels,offset);
  label.append(select);root.append(label);
  return select;
}

function options(select,labels,offset=0){
  if(select.options.length===labels.length)return;
  select.replaceChildren();
  labels.forEach((text,i)=>{
    const option=document.createElement('option');
    option.textContent=text;option.value=String(i+offset);select.append(option);
  });
}

function makeRow(_,index){
  const row=document.createElement('fieldset');
  row.innerHTML='<legend>대사 '+(index+1)+'</legend><input type="text" required maxlength="40" '+
    'aria-label="'+(index+1)+'번 대사" autocomplete="off" spellcheck="false"><div></div>';
  const text=row.querySelector('input'),rack=row.querySelector('div');
  const emotion=choice(rack,'표정',expressions,index);
  const motion=choice(rack,'모션',actions,index,-1);
  const zoom=choice(rack,'카메라',distances,index);
  text.oninput=()=>text.setCustomValidity?.(text.value.trim()?'':'대사를 입력해 주세요.');
  $('#sheet').append(row);
  return {
    set(line,action,library){
      options(emotion,library?.expressions||expressions);
      options(motion,library?['호흡',...library.motions]:actions,-1);
      text.value=line.text;text.setCustomValidity?.('');
      emotion.value=line.emotion;motion.value=line.motion??action;zoom.value=line.zoom;
    },
    get(){return {text:text.value,emotion:+emotion.value,motion:+motion.value,zoom:+zoom.value}}
  };
}

// Drafts are per character and exist only in this document's memory.
export function scriptbook({play,stop,getLibrary=()=>null}){
  const book=$('#scriptbook'),form=book.querySelector('form');
  const replay=$('#replay'),rows=Array.from({length:3},makeRow);
  const drafts=new Map();
  let actor,editing,overlay,library;
  const modal=typeof book.showModal==='function'&&typeof book.close==='function';
  if(!modal)book.hidden=true;
  function open(){
    if(modal&&!overlay){
      try{book.showModal();return}catch{}
    }
    // Embedded viewers may expose a dialog element without a modal API.
    if(!overlay){
      overlay=document.createElement('div');
      overlay.style.cssText='position:fixed;inset:0;z-index:100;display:grid;place-items:center;background:#070b16aa';
      document.body.append(overlay);overlay.append(book);
      book.setAttribute('role','dialog');book.setAttribute('aria-modal','true');
      book.style.cssText='display:block;position:relative;max-height:94vh;margin:auto';
    }
    overlay.hidden=false;book.hidden=false;book.setAttribute('open','');
    book.querySelector('input').focus();
  }
  function close(){
    if(!book.hasAttribute('open'))return;
    if(overlay){
      book.removeAttribute('open');overlay.hidden=true;
      $('#write').focus();
    }else book.close?.();
  }
  const show=(key,name)=>{
    actor=key;
    $('#byline').className='portrait '+key;
    $('#bookTitle span').textContent=name;
    replay.hidden=!drafts.has(key);
  };
  const active=on=>{
    replay.setAttribute('aria-pressed',String(on));
    replay.lastChild.textContent=on?'내 대본 정지':'내 대본 재생';
  };
  $('#write').onclick=()=>{
    if(!actor)return;
    stop();
    editing=actor;
    const part=drafts.get(actor)||scenes[actor][0];
    const moves=actor==='duke'?[8,1,0]:[4,1,0];
    library=getLibrary()||part.library;
    rows.forEach((row,i)=>row.set(part.lines[i],moves[i],library));
    open();
  };
  $('#shelve').onclick=close;
  replay.onclick=()=>{
    if(replay.getAttribute('aria-pressed')==='true')stop();
    else play(drafts.get(actor));
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const role=(library?.writePart||writePart)(rows.map(row=>row.get()));
    if(library)role.library=library;
    drafts.set(editing,role);
    close();
    if(actor===editing){replay.hidden=false;play(role)}
  };
  return {show,active,close};
}
