import {clamp,smooth,mix} from './math.js';
const beat=(t,a,b,c,d)=>smooth(a,b,t)*(1-smooth(c,d,t));
const pulse=(t,a,r)=>smooth(0,1,1-Math.abs(t-a)/r);
const wave=(t,period,offset=0)=>Math.sin(2*Math.PI*(t-offset)/period);

// Each hand anticipates a lift. On the way back the little finger folds
// first and the index is the last one to release the gesture.
function hand(p,s,t,a,b,c,d,amount,settle=.28){
 for(let i=0;i<5;i++){
   const delay=[.071,0,.058,.122,.183][i],lead=[.11,.17,.104,.05,0][i];
   const reach=beat(t,a+delay,b+delay,c+lead,d+lead);
   const gather=pulse(t,a+.08+delay,.26)+.88*pulse(t,d+.06+lead,.27);
   p['finger'+s+i]=gather*settle-reach*amount*(.52+.1*i)+.045*wave(t,1.15,delay)*reach;
 }
 return p;
}

// Transfer weight to the supporting leg before moving the other boot.
// The step curve is flat throughout contact. A pivot can lift the heel
// without translating the toe or changing either leg's illustrated length.
function place(p,s,t,a,b,c,d,x,height){
 const air=(u,v)=>beat(t,u,u+(v-u)*.39,u+.62*(v-u),v);
 const travel=beat(t,a+.11,b-.11,c+.11,d-.11),rise=air(a,b)+air(c,d);
 p['step'+s]=(p['step'+s]||0)+x*travel;
 p['knee'+s]=(p['knee'+s]||0)+height*rise;
 p['heel'+s]=(p['heel'+s]||0)+.49*(pulse(t,a+.09,.21)+pulse(t,c+.08,.2));
 p['foot'+s]=(p['foot'+s]||0)+.42*rise*wave(t-a,(b-a)*1.23,.08);
 return p;
}
export function movement(id,t,duke){
 const weight=duke?.85:1;
 const p={};
 if(id===4){
   const down=beat(t,.65,1.77,2.24,3.52);
   const pledge=beat(t,.07,.98,2.89,4.01);
   const eyes=beat(t,.84,1.26,2.41,2.98);
   const prepare=pulse(t,.44,.4),up=pulse(t,3.08,.59);
   Object.assign(p,{salute:pledge,bow:down,pitch:.85*down-.26*prepare-.19*up,
     roll:-.24*down,eyeL:-eyes,eyeR:-eyes,bodyY:.68*down-.12*prepare,
     bodyX:-.29*down,sway:.33*down,twist:-.32*down,armR:.31*down,
     elbowL:.12*prepare,elbowR:.12*down,shoulderR:-.34*down,shoulderL:.17*pledge,
     wristR:.37*down,wristL:.32*down-.25*up,lookY:.22*down-.26*up,
     jewel:.24*wave(t,1.62,.35),smile:duke?.11:.39,neckwear:.38*down});
   place(p,'R',t,.21,.91,2.75,3.62,-.35,.34);
   return hand(p,'L',t,.33,.87,3.12,3.68,.53);
 }
 if(id===5){
   const reach=beat(t,.22,1.16,2.16,3.03);
   const left=pulse(t,.37,.34)+.85*pulse(t,2.42,.36);
   const load=pulse(t,1.18,.43)+.68*pulse(t,2.86,.27);
   const swing=beat(t,.23,1.05,2.17,2.91);
   Object.assign(p,{sway:.39*left-.68*reach,bodyY:-.28*left+.36*load,
     bodyX:.17*reach-.18*left,twist:-.82*reach,pitch:.24*load-.123*left,
     yaw:.29*reach,roll:.09*reach,lookX:-.13*reach,
     armL:-.32*swing,armR:.64*swing,shoulderL:.18*swing,shoulderR:-.22*swing,
     elbowL:.18*swing,elbowR:.22*reach,wristR:-.55*swing,wristL:.19*swing,
     heelR:.56*reach,cape:.39*wave(t,2.43,.51),wind:.23*left});
   place(p,'L',t,.27,1.06,2.21,2.97,.97,.86);
   hand(p,'R',t,.48,.93,1.75,2.6,.37);
   return hand(p,'L',t,.52,1.2,2.1,2.84,-.43);
 }
 if(id===6){
   // Two waltz phrases. Lead, collect, change feet, then settle.
   const open=beat(t,.12,1.21,2.51,3.54),second=beat(t,2.73,3.89,5.15,6.27);
   const right=beat(t,.24,1.21,1.51,2.27),left=beat(t,2.28,3.1,3.63,4.54);
   const finish=beat(t,4.55,5.13,5.42,6.22);
   const sway=.86*right-.79*left+.57*finish-.18*pulse(t,.27,.24);
   const spin=wave(t,3.23,.11),rise=wave(t,1.62,.28);
   const frame=beat(t,.12,1.05,5.27,6.49);
   const curtsy=beat(t,4.59,5.18,5.62,6.39);
   Object.assign(p,{sway,bodyX:.52*spin+.06*sway,twist:-.87*wave(t,3.23,.34),
     bodyY:.42*rise-.063*frame,roll:-.39*wave(t,3.23,.17),yaw:-.58*wave(t,3.23,-.14),
     pitch:.24*rise-.16*frame+.33*curtsy,lookX:-.32*wave(t,3.23,-.38),lookY:.21*curtsy,
     smile:.29*frame,bow:.39*curtsy,wind:.17*frame+.18*Math.abs(spin),
     armR:.29*frame+.37*open+.32*second,armL:.31*frame+.44*second+.15*open,
     shoulderL:.43*second-.21*spin,shoulderR:.59*open+.21*spin,
     elbowL:weight*(.36*frame+.64*second-.17*spin),elbowR:.55*open+.81*second,
     invite:.99*open,salute:.91*curtsy,wristL:-.44*spin+.37*curtsy,
     wristR:.57*wave(t,3.23,.23)+.28*open,cape:-.68*wave(t,3.23,.53),
     neckwear:.25*rise,jewel:.34*wave(t,1.615,.32)});
   place(p,'R',t,.19,.99,2.51,3.31,.88,.64);
   place(p,'L',t,1.42,2.09,2.21,2.88,-.57,.48);
   place(p,'L',t,3.43,4.19,5.06,5.78,.77,.66);
   place(p,'R',t,4.28,4.95,5.78,6.46,-.5,.37);
   hand(p,'R',t,.47,1.06,2.61,3.43,.92,.33);
   hand(p,'L',t,2.6,3.44,5.14,5.94,.73);
   return p;
 }
 if(id===7){
   const flight=clamp(1-((t-.93)/.43)**2);
   const prepare=pulse(t,.319,.293),land=pulse(t,1.45,.24);
   const bend=.92*prepare+.73*land;
   const lift=beat(t,.35,.75,1.1,1.46);
   const post=pulse(t,1.76,.31);
   Object.assign(p,{jump:flight,bodyY:bend-.24*post,kneeL:.42*bend+.63*flight,kneeR:.42*bend+.97*flight,
     armL:.99*lift-.17*bend,armR:.89*lift-.16*bend,shoulderL:.69*lift-.3*bend,shoulderR:.52*lift-.27*bend,
     elbowL:-.28*lift+.23*bend,elbowR:-.35*lift+.27*bend,wristL:.55*lift,wristR:-.72*lift,
     footL:.67*flight,footR:.91*flight,heelL:.55*lift,heelR:.43*lift,
     pitch:.64*bend-.49*flight,roll:.29*flight,bodyX:.17*flight,twist:-.38*lift,
     hair:-.55*land,wind:.61*pulse(t,1.37,.64),cape:.63*flight,mouth:.35*lift,
     eyeL:-.83*land,eyeR:-.87*land,browL:-.5*flight,browR:-.45*lift});
   for(const side of ['L','R'])hand(p,side,t,.25,.76,1.2,1.55,.97,.71);
   return p;
 }
 if(id===8){
   const pledge=beat(t,.17,1.13,3.32,4.21),rise=beat(t,1.34,2.24,3.16,4.1);
   const inhale=pulse(t,1.52,.83),wait=pulse(t,.54,.38);
   Object.assign(p,{salute:pledge,twist:.44*pledge,browAngle:.34*pledge,
     pitch:.61*pledge-.96*rise,lookY:-.18*rise+.41*wait,bow:.5*(pledge-rise),
     eyeL:-.79*inhale,eyeR:-.72*inhale,sway:-.35*pledge,bodyY:.29*inhale,
     shoulderL:.41*pledge,shoulderR:.24*inhale-.21*rise,wristL:.22*pledge-.21*rise,
     wristR:-.32*rise,elbowL:.11*wait,elbowR:.12*pledge,breath:.48*inhale,
     wind:.51*rise,armR:.29*rise,jewel:.29*wave(t,1.73),smile:duke?-.24:.16,press:.43*inhale});
   place(p,'L',t,.1,.78,3.37,4.13,.47,.38);
   hand(p,'R',t,.83,1.52,3.12,3.8,-.71);
   return hand(p,'L',t,.35,1.05,3.27,3.78,.68);
 }
 if(id===9){
   const reach=beat(t,.41,1.7,3.2,4.57),dip=beat(t,.78,1.68,2.11,3.4);
   const turn=pulse(t,2.84,.89),gaze=beat(t,.15,.72,2.69,4.1);
   Object.assign(p,{invite:reach,armR:.82*reach,elbowR:.77*reach,shoulderR:.69*reach,
     wristR:-.64*reach+.83*turn,armL:.29*dip,elbowL:.22*reach,wristL:.25*dip,
     bodyX:.34*reach-.47*dip,sway:.49*reach,bodyY:.62*dip,twist:-.71*reach,
     yaw:-.34*gaze,roll:.32*turn,pitch:.83*dip-.23*turn,bow:.78*dip,
     smile:.47*reach,lookY:.53*dip-.29*turn,lookX:-.27*gaze,wind:.32*turn,
     eyeL:-.46*dip,eyeR:-.4*dip,browL:-.4*turn,cornerL:.39*turn});
   place(p,'R',t,.21,1.16,3.45,4.33,.74,.56);
   return hand(p,'R',t,.8,1.65,3.52,4.23,1,.63);
 }
 if(id===10){
   const greet=beat(t,.067,1.04,3.34,4.4),lift=beat(t,.155,1.28,3.11,4.26);
   const swing=wave(t,.87,1.31)*beat(t,1.07,1.46,3,3.39);
   Object.assign(p,{armR:.69*greet+.036*swing,shoulderR:.77*greet,elbowR:-.98*lift-.039*swing,
     wave:beat(t,.186,1.303,3.14,4.315),wristR:.19*lift+.80*swing-.133*pulse(t,.61,.3),
     bodyX:-.34*greet,sway:-.5*greet,roll:-.35*greet,twist:.29*greet,armL:.18*greet,
     wristL:.17*greet,pitch:.24*pulse(t,1.55,.48),smile:.69*greet,lookX:.22*greet,cornerR:.3*greet,blush:.16*greet,
     eyeR:duke?-.19*greet:-.99*pulse(t,2.12,.36),squintL:.35*greet});
   place(p,'L',t,.08,.85,3.27,4.09,.43,.35);
   return hand(p,'R',t,.4,.94,3.24,3.99,.91,.41);
 }
 if(id===11){
   const inhale=beat(t,.05,1.13,1.46,2.17),sigh=beat(t,1.16,2.18,2.65,4.28);
   const eyes=beat(t,.93,1.44,2.55,3.39),exhale=beat(t,1.22,1.69,2.31,2.94);
   Object.assign(p,{breath:inhale-.95*sigh,bodyY:-.33*inhale+.66*sigh,shoulderL:.93*inhale-.77*sigh,
     shoulderR:.82*inhale-.85*sigh,pitch:.83*sigh-.45*inhale,roll:-.32*sigh,bodyX:-.25*sigh,
     armL:-.31*sigh,armR:.21*inhale,elbowR:.37*sigh,bow:.39*sigh,eyeL:-eyes,eyeR:-eyes,
     pucker:.85*exhale,mouth:.54*exhale,lookY:.49*sigh,lookX:-.41*inhale,wristR:-.61*sigh,
     browAngle:-.73*sigh,smile:-.38*sigh,neckwear:.29*sigh});
   return hand(p,'R',t,1.42,2.31,3.14,3.99,.57,.17);
 }
 return p;
}

export function nuance(id,t,duke){
 const slow=wave(t,duke?4.94:4.15),shift=beat(t%5.19,.61,1.41,2.74,3.52);
 const dear=duke?.81:1;
 switch(id){
   case 1:return {squintL:.45+.14*slow,squintR:.49+.13*slow,cornerL:.48,cornerR:.19+.25*shift,
     wide:.33,archL:-.14,archR:.11,elbowL:.083,elbowR:.12};
   case 2:return {cornerL:.23,cornerR:.12,pucker:.17+.26*shift,squintR:.23,archL:-.33,
     shoulderL:.16+.23*shift,shoulderR:.18*shift,wristL:-.25*shift,press:.76*shift};
   case 3:return {cornerL:-.53,cornerR:.21,press:.37+.22*shift,squintL:.61,squintR:.35,archL:.27,archR:-.19,
     shoulderL:.27,shoulderR:-.27,wristL:.28,elbowR:.29,elbowL:.15,bodyX:.08*slow};
   case 4:return {squintL:.31,squintR:.2,cornerL:-.31+.13*wave(t,.32),cornerR:-.52,archR:-.35,
     shoulderL:-.18-.23*shift,shoulderR:-.17-.28*shift,pucker:.22,press:.51*shift,elbowL:.13};
   case 5:return {cornerR:.71,cornerL:.12,squintL:.37,squintR:.6,wide:.33,archR:-.36};
   case 6:return {pucker:.49+.19*slow,cornerL:-.24,cornerR:-.11,archL:-.36,archR:-.15,shoulderL:.42,shoulderR:.54,elbowL:.14,elbowR:.18};
   case 7:return {pucker:.36,cornerR:-.22,archL:-.13,shoulderL:-.51,shoulderR:-.32};
   case 8:return {squintR:.42,squintL:.16,archL:.32,archR:-.27,cornerL:-.33,cornerR:.87,shoulderR:.27,elbowR:.19};
   case 9:return {eyeL:-.93-.07*slow,eyeR:-.95-.05*slow,squintL:.92,squintR:.87,browL:-.51,browR:-.43,
    browAngle:-.37,smile:1,cornerL:.73,cornerR:.84,blush:.67*dear,mouth:.19+.089*slow,
    wide:.48,pitch:.18*slow,roll:.23+.083*slow,shoulderL:.17,shoulderR:.24,bodyY:-.14*slow};
   case 10:return {eyeL:-.42,eyeR:-.21,squintL:.65,squintR:.19,browAngle:.46,browR:-.62,browL:.37,
    archR:-.17,archL:.37,cornerL:-.86,cornerR:.99,smile:.28+.12*slow,pitch:-.58,yaw:.36,lookY:.49,
    lookX:-.35+.21*shift,roll:-.31,twist:.41,iris:-.09,armL:.13,elbowL:.27,shoulderL:.23};
   case 11:return {eyeL:.08,eyeR:.11,browAngle:-.79,archL:-.4,browL:-.18,browR:-.14,
    iris:.17,tears:.46+.26*shift,lookY:-.55+.081*slow,lookX:.23*shift,
    pucker:.31,mouth:.13+.07*wave(t,.67),smile:-.31,cornerL:-.45,cornerR:-.17,
    pitch:.46,roll:-.22,bow:.29,bodyY:.27,armL:-.27,armR:-.18,elbowR:.23,elbowL:.32,blush:.33};
   default:return {};
 }
}

export function timing(t,d,pose,beatIndex,duke){
 const body={};
 const speak=beat(t,.16,.68,d-.72,d-.08);
 const accent=pulse(t,d*.32,.82)+.6*pulse(t,d*.71,.56);
 const inhale=pulse(t,.32,.35),end=pulse(t,d-.48,.47);
 const sign=(beatIndex===1?-1:1)*(duke?-1:1);
 Object.assign(body,{breath:.56*inhale-.39*end,shoulderL:.29*inhale-.17*end,shoulderR:.22*inhale+.19*accent,
   elbowR:.11*accent,wristL:.15*accent,bodyX:.113*sign*accent,roll:.083*sign*accent,
   yaw:.11*sign*wave(t,d,.2),lookX:.093*sign*pulse(t,d*.17,.22),
   cornerL:.16*sign*accent,archR:-.19*accent,neckwear:.22*sign*accent});
 for(const side of ['L','R']){
   const stride=pose['step'+side]||0;
   if(stride)place(body,side,t,.09,.89,d-.87,d-.04,stride,.46);
   const open=side==='R'?pose.invite:pose.salute;
   if(open){
     const key=side==='R'?'invite':'salute';
     body[key]=open*beat(t,.11,1.09,d-.91,d-.04);
     body['elbow'+side]=.57*speak+.21*accent;
     body['shoulder'+side]=.29*speak+.33*accent;
     hand(body,side,t,.38,1.09,d-.93,d-.46,.86);
   }else hand(body,side,t,.27,.88,d-1.31,d-.75,.19+.16*accent);
 }
 return body;
}

