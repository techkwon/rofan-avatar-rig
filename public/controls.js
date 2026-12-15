import {icon} from './icons.js';
export const groups=[
 ['머리 각도','head',[
   ['yaw','좌우 회전',-1,1,0,30],['pitch','위아래',-1,1,0,25],['roll','기울기',-1,1,0,15]]],
 ['눈과 시선','eye',[
   ['eyeL','왼눈 뜨기',0,1.35,1],['eyeR','오른눈 뜨기',0,1.35,1],['lookX','시선 좌우'],['lookY','시선 상하'],['iris','눈동자 크기',.65,1.35,1]]],
 ['눈썹과 입','smile',[
   ['browL','왼쪽 눈썹'],['browR','오른쪽 눈썹'],['browAngle','눈썹 각도'],['mouth','입 벌림',0],['round','입술 모으기'],['smile','미소'],['blush','볼 홍조',0],['tears','눈물',0]]],
 ['머리카락','wind',[
   ['fringe','앞머리'],['lockL','왼쪽 옆머리'],['lockR','오른쪽 옆머리'],['hair','머릿결'],['wind','바람 세기',0]]],
 ['장신구와 의상','diamond',[
   ['earring','귀걸이'],['brooch','브로치'],['chain','가슴 사슬'],['chainL','왼쪽 사슬'],['chainR','오른쪽 사슬'],['jewel','펜던트'],['jewelL','왼쪽 술 장식'],['jewelR','오른쪽 술 장식'],['glint','보석 광택',0,2,1],['fluff','견장 · 모피'],['cape','망토 자락']]],
 ['몸과 팔','body',[
   ['bodyX','몸 기울기'],['bodyY','높낮이'],['twist','몸 비틀기'],['sway','중심 이동'],['breath','호흡량'],
   ['bow','허리 숙이기',0],['salute','손 얹기',0],['shoulderL','왼쪽 어깨'],['shoulderR','오른쪽 어깨'],
   ['armL','왼팔'],['armR','오른팔'],['wristL','왼쪽 손목'],['wristR','오른쪽 손목']]],
 ['다리와 발','step',[
   ['stepL','왼발 앞뒤'],['stepR','오른발 앞뒤'],['kneeL','왼쪽 무릎',0],['kneeR','오른쪽 무릎',0],['footL','왼쪽 발목'],['footR','오른쪽 발목'],['jump','점프 높이',0]]],
 ['무대 효과','sparkle',[['intensity','입자 효과',0,2,1],['force','관성 세기',0,2,1]]]
];
export const params={},hidden=new Set(),manual={};
export const $=q=>document.querySelector(q);
export const $$=q=>[...document.querySelectorAll(q)];
export const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(v,b));
export function mark(input,value,display){
  const fill=((value-input.min)/(input.max-input.min))*100;
  input.style.setProperty('--v',fill+'%');
  if(input.valueAsNumber!==value)input.value=value;
  const out=input.nextElementSibling;
  if(out.textContent!==display)out.textContent=display;
}
export function setupControls(onEdit,pieces=null){
  for(const [i,[title,symbol,rows]] of groups.entries()){
    const group=document.createElement('details');
    group.open=i<3;
    group.innerHTML='<summary>'+icon(symbol)+title+icon('down')+'</summary>';
    for(const [key,name,min=-1,max=1,rest=0,deg] of rows){
      if(key==='round'&&!pieces)continue;
      const el=document.createElement('label');
      el.className='range';
      el.title=(key==='round'?'왼쪽은 입술 펴기, 오른쪽은 오므리기. ':'')+'두 번 클릭하면 이 값을 초기화합니다';
      el.innerHTML='<span>'+name+'</span><input type="range" aria-label="'+name+'" min="'+min+'" max="'+max+'" step="0.01" value="'+rest+'"><output></output>';
      const input=el.querySelector('input');
      params[key]={input,min,max,rest,deg,group};
      manual[key]=rest;
      input.oninput=()=>{manual[key]=input.valueAsNumber;onEdit(key)};
      input.ondblclick=()=>{manual[key]=rest;onEdit(key)};
      group.append(el);
    }
    $('#groups').append(group);
  }
  const layers=['망토 안감','제복과 망토','왼쪽 다리','오른쪽 다리','왼쪽 아래팔','오른쪽 아래팔','머리와 얼굴','귀걸이','가슴에 얹은 팔','왼쪽 눈','오른쪽 눈','왼쪽 눈썹','오른쪽 눈썹','입술','윗머리','브로치','중앙 펜던트','가슴 장식 부위','망토 양옆','왼쪽 부츠','오른쪽 부츠','왼쪽 장갑','오른쪽 장갑','귀걸이 드롭','메시 격자'];
  const items=pieces||layers.slice(0,-1).map((name,i)=>[i,name]);
  for(const [key,text] of [['wire','메시 격자'],...items]){
    const el=document.createElement('label');
    el.innerHTML=text+'<input type="checkbox" '+(key==='wire'?'id="wire"':'checked')+'>';
    el.dataset.part=String(key);
    const input=el.querySelector('input');
    if(key!=='wire')input.onchange=()=>input.checked?hidden.delete(key):hidden.add(key);
    $('#layers').append(el);
  }
  const note=document.createElement('p');
  note.textContent=pieces?'좌우는 정면에서 보는 기준입니다. 부위를 끄면 안쪽 구조가 드러납니다.':'좌우는 화면 기준입니다. 부위 스위치는 해당 영역의 렌더링을 켜거나 끕니다. 가슴에 얹은 팔은 인사와 맹세 동작에서 나타납니다.';
  $('#layers').append(note);
}
export function renderValues(p,force=false) {
  for(const [key,{input,deg,group}] of Object.entries(params)){
    if(!force&&(!group.open||document.activeElement===input&&input.matches(':active')))continue;
    const value=Math.round(p[key]*100)/100;
    mark(input,value,deg?(value*deg).toFixed(1)+'°':value.toFixed(2));
  }
}
