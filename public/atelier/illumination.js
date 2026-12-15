// Use the director's light and clock. Only the two compositing planes are
// touched; the drawn character remains an unmodified source for part exports.
import {stageLight} from '../royal/lights.js';
import {drawRadiance} from '../royal/radiance.js';
import {locate} from './renderer.js';

const {sin,cos,min,max,abs,PI}=Math;
const image=(w,h,paint)=>{
  const out=document.createElement('canvas');
  out.width=w;out.height=h;
  paint(out.getContext('2d'));
  return out;
};
function ramp(gradient,color,stops){
  const rgb=color.map(n=>Math.round(255*n)).join(',');
  for(const [f,a] of stops)gradient.addColorStop(f,'rgba('+rgb+','+a+')');
  return gradient;
}
function glow(color){
  return image(192,192,c=>{
    c.fillStyle=ramp(c.createRadialGradient(96,96,0,96,96,96),color,
      [[0,1],[.1,.86],[.28,.54],[.51,.23],[.77,.054],[1,0]]);
    c.fillRect(0,0,192,192);
  });
}
function curtain(color,phase){
  // The folded lower edge of the northern lights has a narrow luminous lip.
  return image(640,192,c=>{
    for(let i=0;i<640;i++){
      const x=i/640;
      const y=103+25*sin(6*x+phase)+19*sin(14*x+sin(5*x)+phase)+6*sin(31*x+phase);
      const depth=85+24*sin(22*x+phase);
      c.globalAlpha=(.54+.24*cos(42*x+phase)+.09*sin(218*x)+.1*sin(347*x))*sin(PI*x);
      c.fillStyle=ramp(c.createLinearGradient(0,y-depth,0,y+19),color,
        [[0,0],[.5,.29],[.76,.79],[.82,1],[.89,.26],[1,0]]);
      c.fillRect(i,y-depth,1,depth+19);
    }
  });
}
function optics({color,accent,ice}){
  return {
    key:glow(color),fill:glow(accent),white:glow([1,.985,.956]),
    veil:ice&&curtain([.21,1,.82],.1),violet:ice&&curtain([.54,.53,1],1.7)
  };
}
function stamp(c,tex,x,y,rx,ry,alpha){
  if(alpha<.002)return;
  c.globalAlpha=min(1,alpha);
  c.drawImage(tex,x-rx,y-ry,rx*2,ry*2);
}
// The light field contains only soft, low-frequency features. Render these
// at a bounded size, then blend once over the full-resolution background.
function atmosphere(back,field,o,L,pose,w,h,north){
  const reduction=min(1,(globalThis.regaliaLowMemory?384:568)/max(w,h));
  const width=max(1,Math.round(w*reduction)),height=max(1,Math.round(h*reduction));
  if(field.width!==width||field.height!==height){field.width=width;field.height=height}
  const c=field.getContext('2d');
  c.clearRect(0,0,width,height);
  const {face,floor}=pose;
  const {time:t,power:k}=L;
  const x=w*L.x,y=h*L.y,d=min(w,h),drift=sin(t*.23);
  c.save();
  c.setTransform(c.canvas.width/w,0,0,c.canvas.height/h,0,0);
  c.globalCompositeOperation='screen';
  // Use the authored horizon as a reference. No actor-dependent shift in
  // the distant sky, even during a jump or a large head movement.
  if(north&&L.ice){
    stamp(c,o.violet,w*(.56+drift*.06),h*.105,w*.72,h*.23,.64*k);
    stamp(c,o.veil,w*(.46+sin(.19*t)*.08),h*(.148+.015*drift),w*.7,h*.24,.84*k);
  }
  const side=max(-1,min(1,(.5-L.x)*3));
  c.globalAlpha=1;
  drawRadiance(c,w,h,L);
  stamp(c,o.key,x,y,.21*d,.21*d,.32*k);
  stamp(c,o.white,x,y,.172*d,.004*d,.25*k);
  // Separate the hair and the trailing shoulder from the background.
  const radius=min(.58*d,max(.28*d,face.r*2.14));
  stamp(c,o.fill,face.x+side*.32*radius,face.y+.52*radius,radius,1.29*radius,.43*k);
  stamp(c,o.key,face.x-side*.47*radius,face.y+.34*radius,.9*radius,1.13*radius,.34*k);
  if(floor.y<h+floor.r*.2){
    const q=floor.r;
    stamp(c,o.key,floor.x-side*q*.92,floor.y-.17*q,2.55*q,.42*q,.48*k);
    stamp(c,o.fill,floor.x+side*q*.96,floor.y+.01*q,q*1.76,.27*q,.39*k);
    for(let i=0;i<6;i++){
      const v=sin(i*23.16+.12*t);
      stamp(c,i%3?o.key:o.white,floor.x-side*q*(1.29+v*.42),
        floor.y+q*(i*.13-.24),q*(.24+.26*abs(v)),q*.014,k*(.26-.023*i));
    }
  }
  c.restore();
  const dest=back.getContext('2d');
  dest.save();dest.resetTransform();
  dest.globalCompositeOperation='screen';
  dest.drawImage(field,0,0,back.width,back.height);
  dest.restore();
}
// Use alpha coverage as a silhouette. Subtract the shifted actor from
// itself to retain only the edge that faces the key light. No vertex moves.
function edgeLight(c,mask,alpha,actor,L,face,w,h){
  const down=min(1,(globalThis.regaliaLowMemory?410:680)/max(w,h));
  const width=max(1,Math.round(w*down)),height=max(1,Math.round(h*down));
  if(mask.width!==width||mask.height!==height){
    mask.width=alpha.width=width;mask.height=alpha.height=height;
  }
  // Sample the high-resolution actor once, regardless of how many edge
  // samples we need. Destination-out reads only the small alpha plane.
  const m=mask.getContext('2d'),silhouette=alpha.getContext('2d');
  silhouette.globalCompositeOperation='copy';
  silhouette.drawImage(actor,0,0,width,height);
  const distance=max(1.45,min(6,face.r*.047))*down;
  const dx=distance*(.5-L.x)*2.6,dy=distance*(1.17-L.y*2);
  m.globalCompositeOperation='copy';
  m.drawImage(alpha,0,0);
  m.globalCompositeOperation='destination-out';
  m.drawImage(alpha,dx,dy);
  // Taper the tint into fine hair and fur at the close-up zoom.
  m.globalAlpha=.66;
  m.drawImage(alpha,dx*.37,dy*.37);
  m.globalAlpha=1;
  // Do not pick up any translucent internal lines around brows, eyes or lips.
  const fx=face.x*width/w,fy=face.y*height/h,r=face.r*down;
  m.fillStyle=ramp(m.createRadialGradient(fx,fy,0,fx,fy,1.1*r),[0,0,0],[[0,1],[.77,1],[1,0]]);
  m.fillRect(fx-r*1.1,fy-r*1.1,2.2*r,2.2*r);
  m.globalCompositeOperation='source-in';
  m.fillStyle=ramp(m.createLinearGradient(0,0,0,height),L.color,[[0,1],[.44,.83],[.8,.53],[1,.17]]);
  m.fillRect(0,0,width,height);
  c.globalAlpha=min(.77,.52*L.power);
  c.drawImage(mask,0,0,w,h);
}

function crystal(c,o,x,y,r,angle,k){
  stamp(c,o.key,x,y,r*2.35,r*2.35,k*.38);
  stamp(c,o.white,x,y,r*.58,r*.58,k*.91);
  c.save();c.translate(x,y);c.rotate(angle);
  stamp(c,o.white,0,0,r*2.25,1.45,k*.82);
  stamp(c,o.white,0,0,1.32,r*1.24,k*.87);
  c.restore();
}
function jewellery(c,o,L,pose,w,h){
  const {layers,left,top,scale,face}=pose;
  const gain=pose.pose.glint*L.power;
  if(!gain)return;
  // Phase follows the real position of each link. A hand passing in front
  // occludes its reflection, and hidden pieces never generate a flare.
  const sweep=.5+.56*sin(L.time*1.15+L.x*3.3);
  for(const {layer:l,basis:[a,b,u,v],alpha} of layers){
    const chain=l.mode==='chain';
    if(!chain&&!/^(ruby|pendant|earring4|pinGem[LR]|beltGem|button\d+)$/.test(l.id))continue;
    const cx=l.x+.5*l.w*l.unit,cy=l.y+.5*l.h*l.unit;
    const x=left+scale*(a*cx-b*cy+u),y=top+scale*(b*cx+a*cy+v);
    if(x<0||x>w||y<0||y>h||Math.hypot(x-face.x,y-face.y)<face.r*.88)continue;
    const phase=(x-face.x+.29*(y-face.y))/max(1,face.r*7.6)+.41;
    const spec=1/(1+((phase-sweep)*(chain?55:18))**2);
    if(chain&&spec<.13)continue;
    const k=gain*alpha*(spec*.83+(chain?0:.05+.36*(.5+.5*sin(L.time*1.96+x*.019+y*.013))**6));
    if(k<.055||locate(pose,x,y)?.id!==l.id)continue;
    const r=min(34,max(5,scale*(chain?5:15)+4));
    if(chain)stamp(c,o.white,x,y,r,r,k);
    else crystal(c,o,x,y,r*(.46+.56*min(1,k)),.19*sin(L.time*.68+y*.01),k);
  }
}

export function stageLamps(){
  const $=q=>document.querySelector(q);
  const power=$('#radiance'),angle=$('#lightAngle'),lamps=$('#lamps');
  const title=Array.from($('#lighting summary').childNodes).find(n=>n.nodeType===3&&n.data.trim());
  const original=title?.data;
  const quiet=matchMedia('(prefers-reduced-motion: reduce)');
  const [mask,alpha,field]=Array.from({length:3},()=>document.createElement('canvas'));
  const cache=new Map();
  function render({canvas,fx,back,bg,w,h},pose,time){
    if(!back||!power.valueAsNumber||!['palace','north'].includes(bg))return;
    const lamp=lamps.querySelector('[aria-pressed=true]')?.dataset.lamp;
    const L=stageLight({lamp,light:angle.valueAsNumber*PI/180,radiance:power.valueAsNumber/100},bg==='north',quiet.matches?0:time);
    if(!cache.has(L.name))cache.set(L.name,optics(L));
    const o=cache.get(L.name);
    atmosphere(back,field,o,L,pose,w,h,bg==='north');
    const c=fx.getContext('2d');
    c.save();
    c.setTransform(fx.width/w,0,0,fx.height/h,0,0);
    c.globalCompositeOperation='source-over';
    edgeLight(c,mask,alpha,canvas,L,pose.face,w,h);
    jewellery(c,o,L,pose,w,h);
    c.restore();
  }
  function reset(){
    for(const el of [power,angle]){
      el.value=el.defaultValue;
      el.dispatchEvent(new Event('input'));
    }
    lamps.querySelector('[data-lamp=auto]').click();
  }
  return {render,reset,mode(active){if(title)title.data=active?'무대 조명':original}};
}
