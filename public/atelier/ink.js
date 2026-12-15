// Vector cels. Coordinates here never touch the face, the torso or a neighbour.
// An open eye and an open mouth have their own apertures, not a shared warp.
export const resting={eyeL:1,eyeR:1,smile:0,mouth:0,blush:0,tears:0,lookX:0,lookY:0,iris:1};
export const facial=d=>d?{L:[458,273],R:[579,272],lip:[521,382,38]}:
  {L:[447,274.5],R:[575,274.5],lip:[512,389.5,44]};
const sat=n=>Math.max(0,Math.min(1,n));
const lerp=(a,b,t)=>a+(b-a)*t;
const curve=(a,b,t)=>{const s=sat((t-a)/(b-a));return s*s*(3-2*s)};
export function wash(c,x,y,x2,y2,list){
 const f=c.createLinearGradient(x,y,x2,y2);
 list.forEach((v,i)=>f.addColorStop(i/(list.length-1),v));
 return f;
}
export function haze(c,x,y,w,h,start,end){
 c.save();c.translate(x,y);c.scale(w,h);
 const g=c.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,start);g.addColorStop(1,end);
 c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}
const paint=(c,color)=>{c.fillStyle=color;c.fill()};
const stroke=(c,color,w)=>{c.strokeStyle=color;c.lineWidth=w;c.stroke()};
const line=(c,x,y)=>{c.beginPath();c.moveTo(x,y)};
// Blink and smile share the same lid path. Blend back to the painted lash
// only for a relaxed blink. A smile keeps the raised, arched silhouette.
export function restingLash(p,side){
 const cheek=sat((p['squint'+side]||0)*.77+.59*Math.max(0,p.smile));
 return (1-curve(.009,.24,p['eye'+side]))*(1-curve(.28,.82,cheek));
}
function lens(d,p,side){
 const open=Math.min(1.35,Math.max(0,p['eye'+side]));
 const amount=Math.min(1,open),extra=Math.max(0,open-1);
 const cheek=sat(p['squint'+side]||0),smile=curve(.28,.96,p.smile);
 const aim=(p.lookY||0)*amount;
 const arc=6.4-smile*9.1-cheek*4.7;
 const u=lerp(arc,(d?-9.8:-10.7)+cheek*1.5,amount)-extra*10+aim*2.46;
 const v=lerp(u,(d?9.3:11)-cheek*6.8+aim*1.5,amount)+extra*4.4;
 return {open,u,v,a:(d?4.1:6.1)-cheek*1.7,b:(d?-3.9:-1.4)-cheek*.7+smile*2.6,width:d?30.4:31.4};
}
function upper(c,m){
 const {width:w,u,a,b}=m;line(c,-w,a);
 c.bezierCurveTo(-w*.6,u+.7,w*.45,u-1.3,w,b);
}
function lower(c,m){
 const {width:w,v,a,b}=m;
 c.bezierCurveTo(w*.52,v+2,-w*.59,v-.69,-w,a);
}
function startEye(c,d,side){
 c.translate(...facial(d)[side]);c.scale(side==='L'?-1:1,1);
}
export function aperture(c,d,p,side){
 const m=lens(d,p,side);const trans=c.getTransform();
 startEye(c,d,side);upper(c,m);lower(c,m);c.closePath();c.clip();c.setTransform(trans);
}
export function eye(c,d,p,s,part){
 startEye(c,d,s);
 const m=lens(d,p,s),{open,u,a,b,width:w}=m;
 const shape=d?'#210e1e':'#4e271f';
 const lash=d?'#130b19':'#45221d';
 const close=restingLash(p,s);
 const t=curve(.06,.92,open);
 c.lineCap='round';c.lineJoin='round';
 if(part==='makeup'){
   haze(c,1,-3,46,24,d?'#76263470':'#a352356b','#b4553e00');
   haze(c,21,2,26,16,d?'#772b4b65':'#bb654144','#ab574600');
   haze(c,-12,-7,26,10,'#fff5cf4c','#fff4d600');
 }else if(part==='socket'){
   if(open<=.01)return;
   upper(c,m);lower(c,m);c.closePath();
   paint(c,wash(c,0,-9,1,11,d?['#6d536c','#d4cfe3','#fcefed']:['#8b6a72','#e5dcee','#fff4ee']));
   c.clip();haze(c,31,2,18,18,'#722e33cc','#93465000');
   haze(c,-32,5,13,12,'#ab514bdc','#97423d00');
 }else if(part==='shade'){
   if(open<=.01)return;
   upper(c,m);lower(c,m);c.clip();
   upper(c,m);stroke(c,d?'#2a09294d':'#4a223333',9);
   upper(c,m);stroke(c,d?'#1700166d':'#2e091e5b',4);
 }else if(part==='fold'){
   c.globalAlpha*=.58+.42*t;
   line(c,-30,a-4.4);c.bezierCurveTo(-15,u-6.7,15,u-6.2,31,b-4.6);
   c.bezierCurveTo(13,u-4.5,-13,u-4.2,-30,a-4.4);
   paint(c,wash(c,-30,0,32,0,['#6b282805','#784138a3','#66222fbd','#7c322604']));
   line(c,-21,a-8);c.bezierCurveTo(-10,u-7,5,u-7,21,b-8);
   stroke(c,'#fff0db55',.85);
 }else if(part==='lashes'){
   c.globalAlpha*=1-close;
   c.shadowColor=d?'#391327bd':'#78341990';c.shadowBlur=2.1;
   upper(c,m);
   c.quadraticCurveTo(w+4,b-1,w+9.2,b-4.9);
   c.bezierCurveTo(w-2,b-3.4,23,u-6,-1,u-4.1);
   c.bezierCurveTo(-18,u-2.6,-23,a-7,-w,a);
   paint(c,wash(c,-w,0,w,0,[d?'#581f28':'#a4563f',shape,lash,lash]));
   upper(c,m);stroke(c,lash,d?1.57:1.05);
 }else if(part==='lashTips'){
   c.globalAlpha*=1-close;
   const count=d?10:8;
   for(let i=0;i<count;i++){
    const f=(i+1)/(count+1),x=-15+f*48;
    const y=(Math.max(0,x)/32)**2*(b-u)+u-1+(x<0?1.8:0);
    const z=1.1+f*f*3.5;
    line(c,x-1.2,y);c.quadraticCurveTo(x+1,y-1,x+z+1.37,y-z-.94);
    c.quadraticCurveTo(x+1.28,y-.12,x+.36,y+.54);paint(c,i%3===1?shape:lash);
   }
 }else if(part==='water'){
   c.globalAlpha*=curve(.084,.49,open);
   line(c,w,b);lower(c,m);
   stroke(c,wash(c,-w,0,w,0,['#8e43397a','#9942494f','#9f484aa1',shape]),1.37);
   line(c,w,b+.7);lower(c,m);
   stroke(c,'#fff2e045',.63);
 }else if(part==='lower'){
   c.globalAlpha*=curve(.084,.49,open);
   for(let i=0;i<9;i++){
     const x=-4+i*4.1;
     const y=m.v-.3-(m.v-b)*Math.pow(Math.max(0,x)/w,2.05);
     line(c,x-.56,y-1);c.quadraticCurveTo(x+.08,y+1,x+1.4+i*.19,y+1.68+i*.15);
     c.quadraticCurveTo(x+1,y+.13,x+.6,y-1.4);
     paint(c,d?'#421521c4':'#79392c94');
   }
 }else if(part==='gloss'){
   c.globalAlpha*=t;
   line(c,-11,m.v-3.2);c.quadraticCurveTo(-5,m.v-2.3,0,m.v-2.8);stroke(c,'#fff7e491',.52);
   line(c,-29.4,a-.16);c.lineTo(-25.5,a-.8);stroke(c,'#fff7e4a7',.73);
 }
}

export function lipData(d,p){
 const [x,y,r]=facial(d).lip;
 const smile=p.smile,op=sat(p.mouth),press=sat(p.press||0);
 const round=sat(p.pucker||0)*(1-press*.79),wide=sat(p.wide||0)*(1-round);
 const w=r*(1+.056*smile-.10*op-.39*round+.13*wide-.04*press);
 const lift=(d?1.48:-1.31)-(smile>0?7.7:6.1)*smile;
 const corner=s=>lerp(lift-6.6*(p['corner'+s]||0),1.54,round*.72)+press*.76;
 const top=-op*(6.6+3.4*round-1.3*wide),bot=op*(12.3+4.7*round-2.1*wide);
 const dip=2.4-2*round+press*.4;
 return {x,y,op,w,left:corner('L'),right:corner('R'),top,bot,dip,round,press};
}
function bite(c,m,lower=false){
 const {w,left,right,top,bot,dip,round}=m;
 const h=lower?bot:top;
 line(c,-w,left);
 c.bezierCurveTo(-w*(.60+.23*round),left*.92+h*.87,-w*.36,h-dip,0,h+.15);
 c.bezierCurveTo(w*.34,h-dip,w*(.62+.23*round),right*.95+h*.88,w,right);
}
function gap(c,m){
 const {w,left,right,bot,dip,round}=m;bite(c,m);
 c.bezierCurveTo(w*(.62+.23*round),right*.95+bot*.88,w*.34,bot-dip,0,bot+.15);
 c.bezierCurveTo(-w*.36,bot-dip,-w*(.60+.23*round),left*.92+bot*.87,-w,left);
 c.closePath();
}
export function lips(c,d,p,part){
 const m=lipData(d,p),{x,y,op,w,left,right,top,bot,round,press}=m;
 c.translate(x,y);c.lineJoin='round';c.lineCap='round';
 if(part==='inner'){
   gap(c,m);paint(c,wash(c,0,top,0,bot+.1,['#371a24','#77313e','#471722']));
 }else if(part==='tongue'||part==='teeth'){
   if(op<.033)return;
   gap(c,m);c.clip();
   if(part==='tongue'){
     c.globalAlpha*=curve(.09,.5,op);
     c.beginPath();c.ellipse(0,bot+1.5,w*.65,op*7,.05,0,Math.PI*2);
     paint(c,wash(c,0,bot-op*7,0,bot,['#d67774','#974251']));
   }else{
     c.globalAlpha*=curve(.11,.53,op)*(1-.91*round);
     line(c,-w*.82,top-1);c.quadraticCurveTo(0,top+6.6*op,w*.82,top-1);
     c.lineTo(w*.82,top-6);c.lineTo(-w*.82,top-6);
     paint(c,wash(c,0,top-1,0,top+4,['#c79d9a','#f4dbcd','#ffede5']));
   }
 }else if(part==='upper'){
   bite(c,m);
   c.bezierCurveTo(w*.56,right*.52+top-2,w*.33,top-13+press*4,w*.06,top-8.14);
   c.quadraticCurveTo(0,top-6.97,-w*.06,top-8.14);
   c.bezierCurveTo(-w*.33,top-13+press*4,-w*.56,left*.52+top-2,-w,left);
   paint(c,wash(c,0,top-11,0,top+1,d?['#a34c4b00','#b25c579f','#944146ba']:['#dc796d10','#d96a5d73','#bc594bba']));
   bite(c,m);stroke(c,'#9140375e',2.1);
   bite(c,m);stroke(c,d?'#51141f':'#6f251d',1.24);
 }else if(part==='lower'){
   bite(c,m,true);
   c.bezierCurveTo(w*.53,right*.33+bot+18-press*4,-w*.45,left*.33+bot+18-press*4,-w,left);
   paint(c,wash(c,0,bot,0,bot+15,d?['#9e454ca8','#d1767a82','#b4676e00']:['#c95852ac','#ea8d847f','#dd888300']));
   bite(c,m,true);stroke(c,d?'#51131a8c':'#87291da3',.88);
 }else if(part==='corners'){
   for(const sign of [-1,1]){
     const lift=sign<0?left:right;
     haze(c,sign*w,lift,6.1,3.4,d?'#652329c9':'#7d2d21b1','#85212300');
     line(c,sign*(w-3),lift+.2);c.lineTo(sign*(w+.45),lift-.61);stroke(c,d?'#461320':'#6a231a',1.44);
   }
 }else if(part==='shine'){
   for(const [a,b,r] of [[-.25,6,1],[-.13,6.35,1.6],[.03,7,.51],[.21,6,2.3],[.33,5.6,.72]]){
     haze(c,a*w,bot+b-press*1.4+(right-left)*a*.3,r*1.9,1.29,'#fffde6e8','#fff5ea00');
   }
 }else if(part==='chin'){
   haze(c,0,bot+17,d?22:23,6.8,d?'#7d37389b':'#b9674c5f','#bd665300');
 }
}
