import {icon} from './icons.js';
export const groups=[
 ['머리 각도','head',[
   ['yaw','좌우 시차',-1,1,0],['pitch','위아래',-1,1,0],['roll','기울기',-1,1,0,12.72]]],
 ['눈과 시선','eye',[
   ['eyeL','왼눈 뜨기',0,1.35,1],['eyeR','오른눈 뜨기',0,1.35,1],['lookX','시선 좌우'],['lookY','시선 상하'],['iris','눈동자 크기',.65,1.35,1]]],
 ['눈썹과 입','smile',[
   ['browL','왼쪽 눈썹'],['browR','오른쪽 눈썹'],['browAngle','눈썹 각도'],['mouth','입 벌림',0],['smile','미소'],['blush','볼 홍조',0],['tears','눈물',0]]],
 ['머리카락','wind',[
   ['fringe','앞머리'],['lockL','왼쪽 옆머리'],['lockR','오른쪽 옆머리'],['hair','머릿결'],['wind','바람 세기',0]]],
 ['장신구와 의상','diamond',[
   ['earring','귀걸이'],['neckwear','목장식'],['brooch','브로치'],['chain','가슴 사슬'],['chainL','왼쪽 사슬'],['chainR','오른쪽 사슬'],['jewel','펜던트'],['jewelL','왼쪽 술 장식'],['jewelR','오른쪽 술 장식'],['glint','보석 광택',0,2,1],['fluff','견장 · 모피'],['cape','망토 자락']]],
 ['몸과 팔','body',[
   ['bodyX','몸 기울기'],['bodyY','높낮이'],['twist','몸 비틀기'],['sway','중심 이동'],['breath','호흡량'],
   ['bow','허리 숙이기',0],['salute','손 얹기',0],['invite','손 내밀기',0],['wave','손바닥 펴기',0],['shoulderL','왼쪽 어깨'],['shoulderR','오른쪽 어깨'],
   ['armL','왼팔'],['armR','오른팔'],['elbowL','왼 팔꿈치'],['elbowR','오른 팔꿈치'],['wristL','왼쪽 손목'],['wristR','오른쪽 손목']]],
 ...['L','R'].map((side,i)=>[(i?'오른손':'왼손')+' 손가락','hand',
   ['엄지','검지','중지','약지','새끼손가락'].map((digit,k)=>['finger'+side+k,(i?'오른손 ':'왼손 ')+digit])]),
 ['다리와 발','step',[
   ['stepL','왼발 앞뒤'],['stepR','오른발 앞뒤'],['kneeL','왼쪽 무릎',0],['kneeR','오른쪽 무릎',0],['footL','왼쪽 발목'],['footR','오른쪽 발목'],['heelL','왼 뒤꿈치',0],['heelR','오른 뒤꿈치',0],['jump','점프 높이',0]]],
 ['눈가와 눈썹','eye',[
   ['squintL','왼 눈웃음',0],['squintR','오른 눈웃음',0],['archL','왼 눈썹 각도'],['archR','오른 눈썹 각도']]],
 ['입 모양','smile',[
   ['cornerL','왼 입꼬리'],['cornerR','오른 입꼬리'],['pucker','입술 모으기',0],['wide','입술 가로',0],['press','입술 다물기',0]]],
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
export function setupControls(onEdit){
  for(const [i,[title,symbol,rows]] of groups.entries()){
    const group=document.createElement('details');
    group.open=i<3;
    group.innerHTML='<summary>'+icon(symbol)+title+icon('down')+'</summary>';
    for(const [key,name,min=-1,max=1,rest=0,deg] of rows){
      const el=document.createElement('label');
      el.className='range';el.title='두 번 클릭하면 이 값을 초기화합니다';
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
}
export function renderValues(p,force=false) {
  for(const [key,{input,deg,group}] of Object.entries(params)){
    if(!force&&(!group.open||document.activeElement===input&&input.matches(':active')))continue;
    const value=Math.round(p[key]*100)/100;
    mark(input,value,deg?(value*deg).toFixed(1)+'°':value.toFixed(2));
  }
}
