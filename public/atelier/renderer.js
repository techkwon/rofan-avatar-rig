import {point,inverse,solve,animate} from './skeleton.js';
import {eye,aperture,lips} from './ink.js';
import {clamp,mix,smooth} from './math.js';

export function asset(path){
 const key='stage25-'+path.split('.')[0];
 return globalThis.artwork?.[key]||new URL('atelier/assets/'+path,document.baseURI).href;
}
export async function loadModel(key){
 const data=globalThis.ATELIER_MODELS?.[key]||await (await fetch(asset(key+'.json'))).json();
 const originals=await Promise.all(data.atlas.map(async name=>{
   const img=new Image();img.src=asset(name);await img.decode();return img;
 }));
 const images=[],mask=originals.map(img=>{
   const page=document.createElement('canvas');
   page.width=img.width;page.height=img.height;
   const pen=page.getContext('2d');
   pen.drawImage(img,0,0);
   const pixels=pen.getImageData(0,0,img.width,img.height).data;
   const alpha=new Uint8Array(img.width*img.height);
   for(let n=0,j=3;j<pixels.length;j+=4,n++)alpha[n]=pixels[j];
   images.push(page);
   return alpha;
 });
 return {...data,images,mask};
}
export function stageCamera(model,state,p,{w,h,zoom,shift={x:0,y:0},bottom=0,dialogue=false,track=null,spread=0}){
 const base=model.center;
 const [hx,hy]=point(state.bones.head,base,113);
 const near=clamp(zoom-1),mid=clamp(zoom),extra=Math.max(0,zoom-2);
 const border=clamp(h*.055,11,52);
 const room=Math.max(h*.51,h-Math.max(10,bottom)-border-10);
 const high=dialogue?Math.max(h*.62,h-bottom+12):h;
 const wave=smooth(0,.92,p.wave||0);
 const lift=clamp(p.jump+.18*Math.max(p.kneeL,p.kneeR));
 const reach=Math.max(wave,p.reach?.weight||0,lift,smooth(.38,.97,Math.max(-(p.elbowL||0),-(p.elbowR||0))));
 const wide=Math.min(w/(1174+reach*224+lift*88),room/1771);
 const waist=Math.min(w/503,(high-border)/578);
 const face=Math.min(w/244,(high-border)/288);
 const scale=(zoom<1?mix(wide,waist,mid):mix(waist,face,near))*(1+extra*.91);
 const cx=base+(hx-base)*(.042+.32*mid+.47*near)+(1-mid)*wave*102;
 const follow=clamp(.43*mid+.17*near+.21*p.jump);
 const pan=(hy-113+141*p.jump)*follow;
 const top=border+shift.y+scale*(-pan+141*p.jump*(.58+.37*mid)-extra*105)
  +(1-mid)*(room-1771*wide)*.47;
 const left=w/2+shift.x-cx*scale;
 if(track){
   const {key,amount}=track;
   const manual=key.startsWith('@');
   let l=model.layers.find(item=>item.id===(manual?'glove'+key[1]:key));
   if(manual&&l&&!animate(l,model,state,p).alpha){
     l=model.layers.find(item=>item.id===(key[1]==='L'?'oathHand':(p.wave>=.52&&p.invite<.381?'wavePalm':'offerPalm')));
   }
   if(l){
     const {basis}=animate(l,model,state,p);
     const [offsetX,offsetY]=spread?displace(l,spread,model):[0,0];
     const [x,y]=point(basis,l.x+l.w*l.unit*.5,l.y+l.h*l.unit*.5);
     const subject=Math.max(l.w,l.h)*l.unit;
     const target=Math.min(w/Math.max(manual?310:217,subject*1.5),room/Math.max(manual?350:242,subject*1.43));
     const z=mix(scale,target,amount);
     const u=mix(left,w*.5-(x+offsetX)*target,amount);
     const v=mix(top,border+room*.5-(y+offsetY)*target,amount);
     return {scale:z,left:u,top:v,cx:u+base*z};
   }
 }
 return {scale,top,left,cx:left+base*scale};
}
function displace(l,amount,model){
 const center=model.center;
 const onFace=l.bone==='head';
 const sign=l.side?(l.side==='L'?-1:1):Math.sign(l.cx-center)||1;
 const t=amount/100;
 if(onFace){
   let a=0,b=0;
   if(l.mode==='hair'){
     a=sign*({top:18,fringe:61,crown:65,side:77,back:91}[l.zone]+l.order*1.12);
     b=({top:-40,fringe:-16,crown:-25,side:8,back:32}[l.zone]+l.order*.9);
   }else if(l.id==='cap'||l.id==='scalp'){a=l.id==='cap'?-93:98;b=-19}
   else if(l.mode==='jewel'){a=63+l.joint*6;b=l.joint*8}
   else if(l.id==='earL'||l.id==='earR'){a=sign*39;b=19}
   else if(l.mode==='brow'){a=sign*7;b=-17}
   else if(l.mode==='iris'){a=sign*18;b=24}
   else if(l.lip){b=21+(l.z-166)*5}
   else if(l.ink){a=sign*13;b=-2}
   return [t*a,t*b];
 }
 if(l.bone==='cape')return [t*sign*(160+Math.abs(l.index-4.5)*15),t*30];
 if(l.mode==='chain'||l.mode==='drop')return [0,t*(90+14*l.strand)];
 if(l.mode==='tie')return [t*sign*17,t*65*(l.gain||1)];
 if(l.group==='브로치')return [t*sign*(l.side?65:0),t*(l.mode==='pendant'?103:55)];
 if(l.group==='견장과 어깨띠'||l.group==='모피')return [t*sign*(111+(l.index||0)*5),t*-35];
 if(l.bone.startsWith('upper'))return [t*sign*75,t*11];
 if(l.bone.startsWith('fore'))return [t*sign*93,t*58];
 if(l.bone.startsWith('hand'))return [t*sign*111,t*123];
 if(l.group==='벨트')return [t*sign*23,t*82];
 if(l.group==='부츠')return [t*sign*95,t*32];
 if(l.group==='제복 자락')return [t*sign*104,t*97];
 if(l.group==='골반과 다리')return [t*sign*66,t*95];
 return [0,0];
}
// Downsample the cels individually. Shrinking a whole page would let pixels
// bleed from the neighbouring eye, lock of hair or chain at low zoom levels.
const reduced=new WeakMap();
function mip(model,level){
 if(!level)return null;
 let stack=reduced.get(model);
 if(!stack){stack=[];reduced.set(model,stack)}
 if(stack[level])return stack[level];
 const div=2**level,pad=2,width=Math.ceil(3968/div)+110;
 const order=model.layers.filter(l=>!l.ink&&!l.lip).sort((a,b)=>b.h-a.h);
 const tiles=new Map();
 let x=0,y=0,row=0;
 for(const l of order){
   const w=Math.max(2,Math.round(l.w/div)),h=Math.max(2,Math.round(l.h/div));
   if(x+w+pad*2>width){x=0;y+=row;row=0}
   tiles.set(l,{x:x+pad,y:y+pad,w,h});
   x+=w+pad*2;row=Math.max(row,h+pad*2);
 }
 const surface=document.createElement('canvas');
 surface.width=width;surface.height=y+row;
 const c=surface.getContext('2d');
 c.imageSmoothingQuality='high';
 const previous=mip(model,level-1);
 for(const [l,dst] of tiles){
   const src=previous?.tiles.get(l);
   if(src)c.drawImage(previous.surface,src.x,src.y,src.w,src.h,dst.x,dst.y,dst.w,dst.h);
   else c.drawImage(model.images[l.atlas],l.u,l.v,l.w,l.h,dst.x,dst.y,dst.w,dst.h);
 }
 return stack[level]={surface,tiles};
}
function sprite(c,model,l,zoom){
 const pixel=zoom*l.unit;
 const level=pixel<.06?4:pixel<.12?3:pixel<.24?2:pixel<.48?1:0;
 if(level){
   const page=mip(model,level),tile=page.tiles.get(l);
   c.drawImage(page.surface,tile.x,tile.y,tile.w,tile.h,l.x,l.y,l.unit*l.w,l.unit*l.h);
 }else c.drawImage(model.images[l.atlas],l.u,l.v,l.w,l.h,l.x,l.y,l.unit*l.w,l.unit*l.h);
}
function detail(c,model,l,p,spread,zoom){
 const {portrait:[a,x,x0,y]}=model;
 const d=model.key==='duke';
 c.translate(x,y);c.scale(a,a);c.translate(-x0,0);
 if(l.ink){eye(c,d,p,l.side,l.ink);return}
 if(l.lip){lips(c,d,p,l.lip);return}
 if(!spread)aperture(c,d,p,l.side);
 c.translate(x0,0);c.scale(1/a,1/a);c.translate(-x,-y);
 const f=l.id.startsWith('spark')||l.id.startsWith('reflection');
 const adj=f?(l.id.startsWith('spark')?.64:.79):1;
 const squint=p['squint'+l.side]||0;
 const radius=l.id.startsWith('pupil')?p.iris*(1+.061*p.blush-.054*squint):f?mix(1,p.iris,.53):p.iris;
 if(f)c.globalAlpha*=clamp(.87+.083*p.tears+.09*Math.cos((p.time||0)*2.4+(l.side==='L'?0:.34))+.05*p.glint);
 c.translate(l.cx+adj*(p.lookX*4.46+p.yaw*.55),l.cy+adj*(p.lookY*1.89+p.pitch*.22)-.27*squint);
 c.scale(radius,radius);c.translate(-l.cx,-l.cy);sprite(c,model,l,zoom);
}
export function backgroundRig(c,model,state,width){
 c.lineWidth=1.55/width;c.strokeStyle='#fff3b2c9';c.fillStyle='#9a7942';
 const {bones}=state;
 const joint=(ref,key)=>point(bones[key],...ref);
 for(const parts of ['L','R']){
  const j=model.joints[parts];
  const set=[[joint(j.shoulder,'upper'+parts),joint(j.elbow,'upper'+parts),joint(j.wrist,'fore'+parts)],
    [joint(j.hip,'thigh'+parts),joint(j.knee,'thigh'+parts),joint(j.ankle,'foot'+parts),joint(j.toe,'foot'+parts)],
    [joint(model.joints.neck,'head'),joint([model.center,model.hip],'pelvis')]];
  for(const points of set){
    c.beginPath();for(const [x,y] of points)c.lineTo(x,y);c.stroke();
    for(const [x,y] of points){c.beginPath();c.arc(x,y,4/width,0,2*Math.PI);c.fill();c.stroke()}
  }
 }
}
export function renderer(canvas){
 const c=canvas.getContext('2d',{alpha:true,desynchronized:false});
 return function render(model,p,view){
   const {w,h,hidden=new Set(),wire=false,spread=0,active=null}=view;
   const state=solve(model,p);
   const camera=stageCamera(model,state,p,view);
   const {scale,top,left}=camera,ratio=canvas.width/w;
   const total=scale*ratio,X=left*ratio,Y=top*ratio;
   const screen=([u,v],r=0)=>({x:left+u*scale,y:top+v*scale,r:r*scale});
   const layers=[];
   let focus=null;
   const gems=[];
   c.resetTransform();c.clearRect(0,0,canvas.width,canvas.height);
   c.imageSmoothingEnabled=true;c.imageSmoothingQuality=view.print?'high':'low';
   for(const l of model.layers){
     if(hidden.has(l.id))continue;
     const layer=animate(l,model,state,p);
     if(layer.alpha<.005)continue;
     let [a,b,x,y]=layer.basis;
     if(spread){
       const [dx,dy]=displace(l,spread,model);
       x+=dx;y+=dy;layer.basis=[a,b,x,y];
     }
     layers.push(layer);
     if(active===l.id)focus=layer;
     const vx=l.x+l.w*l.unit*.5,vy=l.y+l.h*l.unit*.5;
     const px=(vx*a-vy*b+x)*scale+left,py=(vy*a+vx*b+y)*scale+top;
     const radius=(l.w+l.h)*l.unit*scale*.51+44;
     if(px<-radius||px>w+radius||py<-radius||py>h+radius)continue;
     c.setTransform(total*a,total*b,-total*b,total*a,total*x+X,total*y+Y);
     c.globalAlpha=layer.alpha;
     if(l.ink||l.lip||l.mode==='iris'){
       c.save();detail(c,model,l,p,spread,view.print?Infinity:total);c.restore();
     }else sprite(c,model,l,view.print?Infinity:total);
     if(['ruby','pendant','earring4','pinGemL','pinGemR','beltGem'].includes(l.id)){
       gems.push({x:px,y:py,r:clamp(scale*(l.id==='ruby'?13:6)*p.glint,0,25)});
     }
   }
   c.globalAlpha=1;
   if(wire){
     c.setTransform(total,0,0,total,X,Y);
     backgroundRig(c,model,state,scale);
   }
   if(focus){
     const {basis:[a,b,x,y],layer:l}=focus;
     c.save();c.setTransform(total*a,total*b,-total*b,total*a,total*x+X,total*y+Y);
     const pad=3/scale;
     c.strokeStyle='#ffdea4';c.lineWidth=1.25/scale;
     c.strokeRect(l.x-pad,l.y-pad,l.w*l.unit+2*pad,l.h*l.unit+2*pad);
     c.fillStyle='#ffebc3';c.beginPath();c.arc(l.cx,l.cy,2.45/scale,0,2*Math.PI);c.fill();c.restore();
   }
   c.resetTransform();
   const face=screen(point(state.bones.head,model.center,133),79);
   const contact=Object.values(state.toes).map(({heel,toe,weight})=>[screen(heel,32),screen(toe,24),weight]);
   return {...camera,face,contact,gems,jump:p.jump,floor:screen([model.center+p.sway*66,1754],257),
      state,layers,model,pose:p};
 };
}
export function locate(view,x,y){
 const {scale,top,left,layers,model}=view;
 const vx=(x-left)/scale,vy=(y-top)/scale;
 for(let i=layers.length-1;i>=0;i--){
   const {layer:l,basis,alpha}=layers[i];
   if(alpha<.13||l.mode==='spark'||l.mode==='blushLight')continue;
   const [sx,sy]=inverse(basis,vx,vy);
   const u=Math.floor((sx-l.x)/l.unit),v=Math.floor((sy-l.y)/l.unit);
   if(u<0||v<0||u>=l.w||v>=l.h)continue;
   const a=model.mask[l.atlas][(l.v+v)*model.images[l.atlas].width+l.u+u];
   if(a>=32)return l;
 }
 return null;
}
export function pick(x,y,view){
 const l=locate(view,x,y);
 if(!l)return null;
 const s=l.side||(l.cx<view.model.center?'L':'R'),sign=s==='L'?-1:1;
 const result=(move,title=l.name)=>({title,move});
 // Local tugs keep the picked layer's identity after the pointer leaves it.
 // Nearby locks get only a small fraction of the pull and release separately.
 if(['hair','tassel','tie','fluff','ruff','sash','cape','tail'].includes(l.mode)){
   return result((x,y)=>({tug:{id:l.id,x:1.64*x,y:1.43*y}}));
 }
 if(l.mode==='chain'||l.mode==='drop')return result((x,y)=>({tug:{id:l.id,strand:l.strand,x:x*1.8,y:y*1.63}}));
 if(l.mode==='pendant')return result((x,y)=>({jewel:1.75*x,neckwear:.24*x-.21*y}));
 if(l.mode==='pin')return result((x,y)=>({['shoulder'+s]:-y*.81,['chain'+s]:x}));
 if(l.id==='cap'||l.id==='scalp')return result((x,y)=>({[l.zone==='fringe'?'fringe':'lock'+s]:1.75*x,hair:-y,wind:clamp(Math.abs(x)*.66)}));
 if(l.mode==='jewel')return result((x)=>({earring:2.2*x}));
 if(l.mode==='iris'||l.ink)return result((x,y)=>({lookX:2*x,lookY:2*y,['eye'+s]:-.4*y}),'눈동자와 시선');
 if(l.mode==='brow')return result((x,y)=>({['brow'+s]:y*2,browAngle:-sign*x}));
 if(l.lip)return result((x,y)=>({mouth:y*1.65,smile:-y+.42*x}),'입술과 미소');
 if(l.bone==='head')return result((x,y)=>({yaw:x,pitch:y,roll:x*.63,lookX:x*.44,lookY:y*.5}),'고개와 시선');
 if(l.group==='브로치')return result((x,y)=>({jewel:x*1.75,brooch:x+y*.5}));
 if(l.bone.startsWith('foot'))return result((x,y)=>({['foot'+s]:x*sign,['step'+s]:x*sign,['knee'+s]:-y*.62}));
 if(/^(thigh|shin)/.test(l.bone))return result((x,y)=>({['step'+s]:sign*x,['knee'+s]:-y}));
 if(l.digit!==undefined)return result((x,y)=>({['finger'+s+l.digit]:y+sign*x*1.48}));
 if(/^(hand|fore)/.test(l.bone)||['salute','offer','wave'].includes(l.mode)){
   const bones=view.state.bones,j=view.model.joints[s];
   const wrist=l.mode==='offer'?point(bones.offer,...view.model.joints.offer):
     l.mode==='salute'?point(bones.oath,...view.model.joints.palm):point(bones['fore'+s],...j.wrist);
   const handScale=clamp(view.scale*95,38,146)/view.scale;
   return result((x,y)=>({reach:{side:s,x:wrist[0]+x*handScale,y:wrist[1]+y*handScale},
     ['wrist'+s]:clamp(.19*sign*x-.16*y,-1,1)}),'손목으로 팔 이끌기');
 }
 if(l.bone.startsWith('upper'))return result((x,y)=>({['arm'+s]:x*sign-y*.4,['shoulder'+s]:-y*.47}));
 return result((x,y)=>({bodyX:x*.84,sway:x*.67,bodyY:y,twist:x*.34}),'몸통과 중심 이동');
}
