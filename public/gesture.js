// Hit-test the live model in neutral art coordinates, so touch works at every zoom.
import {clamp} from './controls.js';
export function pick(x,y,pose,character){
  const {scale,face,top,cx,gems}=pose;
  const fx=(x-face.x)/scale, fy=(y-face.y)/scale;
  const dx=(x-cx)/scale,dy=(y-top)/scale;
  const right=dx>0,side=right?'R':'L',sign=right?1:-1;
  const local=(title,move)=>({title,move});
  const reach=Math.max(22,18/scale);
  const {earring}=pose;
  const arm=character==='duke'?179:200;
  if(earring && Math.hypot(x-earring.x,y-earring.y+scale*18)<scale*reach*1.4)return local('귀걸이',x=>({earring:x*1.8}));
  if(gems[0]&&Math.hypot(gems[0].x-x,gems[0].y-y)<scale*Math.max(44,reach))
    return local('브로치 · 펜던트',(x,y)=>({brooch:x,jewel:x*1.55,chain:y*.65}));
  if(fy < -30 && fy > -142 && Math.abs(fx)<110)
    return local('머리카락',(x,y)=>({fringe:x,lockL:x,lockR:x,hair:x*.74,roll:x*.16,pitch:y*.33}));
  if(Math.hypot(fx,fy)<101)return null;
  if(dy>260&&dy<471&&Math.abs(dx)<147)
    return local('사슬 장식',(x,y)=>({chain:x,['chain'+side]:y,['jewel'+side]:x*1.32}));
  if(dy>254&&dy<515&&Math.abs(dx)<344)
    return local('어깨 · 견장',(x,y)=>({['shoulder'+side]:y,fluff:x,twist:.41*x}));
  if(dy>=513&&dy<980&&Math.abs(Math.abs(dx)-arm)<123)
    return local('팔 · 손목',(x,y)=>({['arm'+side]:x*sign*.76-y*.36,['wrist'+side]:-x*.62,
      ...(!right&&y<-.12?{salute:clamp(-y*.78)}:{})}));
  if(dy>=906&&dy<1800&&Math.abs(dx)<176)
    return local('다리 · 발목',(x,y)=>({['step'+side]:x*sign,['knee'+side]:clamp(-y),['foot'+side]:-.62*x}));
  if(dy>656&&dy<1580&&Math.abs(dx)<462)return local('망토',(x,y)=>({cape:x,wind:clamp(.55*Math.abs(x)-.16*y)}));
  if(dy>480&&dy<906&&Math.abs(dx)<120)return local('허리',(x,y)=>({bodyX:x*.75,twist:x*.55,bow:clamp(y)}));
  return null;
}
