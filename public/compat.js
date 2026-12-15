// Canvas 2D renderer for displays without a usable WebGL context. The tiles,
// portrait coordinates and pointer targets are shared with the classic rig.
import {headFrame} from './head.js';

export const pieces=[
  [0,'망토 안감'],[1,'제복과 망토'],[2,'왼쪽 다리'],[3,'오른쪽 다리'],
  [4,'왼쪽 아래팔'],[5,'오른쪽 아래팔'],[6,'머리와 얼굴'],[7,'귀걸이'],[8,'가슴에 얹은 팔'],
  [14,'앞머리'],[19,'왼쪽 부츠'],[20,'오른쪽 부츠'],[21,'왼쪽 장갑'],[22,'오른쪽 장갑'],[23,'귀걸이 드롭']
];
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const mix=(a,b,t)=>a+(b-a)*t;
function smooth(a,b,x){const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
function surface(w,h){
  const el=document.createElement('canvas');
  el.width=w;el.height=h;
  return el.getContext('2d');
}
function pivot(c,x,y,angle){
  c.translate(x,y);c.rotate(angle);c.translate(-x,-y);
}
function crop(c,tile,y,end){
  const {source,x,w}=tile;
  c.drawImage(source,0,y-tile.y,w,end-y,x,y,w,end-y);
}
// Map continuous horizontal bands between anchors. Restrict this to
// clothing, legs and the crown, leaving the entire face on one rigid plane.
function bands(c,tile,begin,end,point,tilt=0,size=38){
  let [x,y]=point(begin);
  for(let a=begin;a<end;a+=size){
    const b=Math.min(a+size,end),[u,v]=point(b);
    const height=b-a+(b<end?.9:0);
    c.save();c.transform(1,tilt,(u-x)/(b-a),(v-y)/(b-a),x,y);
    c.drawImage(tile.source,0,a-tile.y,tile.w,height,0,0,tile.w,height);
    c.restore();x=u;y=v;
  }
}

// Feather the embroidered area from the larger portrait into the coat.
function embroidery({portrait,name,spec}){
  const duke=name==='duke',[cx,cy]=spec.collar;
  const sx=duke?.46:.445,sy=duke?.457:.439;
  const c=surface(380,328);
  c.setTransform(sx,0,0,sy,190-(duke?523:516)*sx,cy-207-(duke?630:605)*sy);
  c.drawImage(portrait,0,0);
  c.setTransform(1,0,0,1,0,0);
  c.globalCompositeOperation='destination-in';
  for(const g of [c.createLinearGradient(0,0,380,0),c.createLinearGradient(0,0,0,328)]){
    g.addColorStop(0,'transparent');g.addColorStop(.13,'white');
    g.addColorStop(.84,'white');g.addColorStop(1,'transparent');
    c.fillStyle=g;c.fillRect(0,0,380,328);
  }
  return {source:c.canvas,x:cx-190,y:207,w:380,h:328};
}

// Retain the painter's lashes, iris highlights and lip colour. Only local
// apertures and brow contours are resampled, always from the untouched tile.
function expression(head,{name,spec}){
  const duke=name==='duke',c=surface(head.w,head.h);
  c.drawImage(head.source,0,0);
  let image;
  try{image=c.getImageData(0,0,head.w,head.h)}
  catch{return ()=>head} // Restricted canvas readback still permits drawing.
  const out=image.data,src=out.slice(),row=4*head.w;
  const offset=(x,y)=>(y-head.y)*row+(x-head.x)*4;
  if(!src[offset(spec.lip[0],spec.lip[1])+3])return ()=>head;
  function sample(k,x,y){
    const i=offset(Math.floor(x),Math.floor(y)),u=x-Math.floor(x),v=y-Math.floor(y);
    for(let l=0;l<3;l++){
      const j=i+l;
      out[k+l]=mix(mix(src[j],src[j+4],u),mix(src[j+row],src[j+row+4],u),v);
    }
  }
  function tint(k,t,r,g,b){
    out[k]=mix(out[k],r,t);out[k+1]=mix(out[k+1],g,t);out[k+2]=mix(out[k+2],b,t);
  }
  const tile={...head,source:c.canvas};
  return p=>{
    const [lx,ly,width]=spec.lip;
    for(const s of [-1,1]){
      const [left,right,cy]=spec.eyes,cx=s<0?left:right;
      const opening=s<0?p.eyeL:p.eyeR,brow=s<0?p.browL:p.browR;
      const iris=clamp(1+.72*(p.iris-1),.75,1.25);
      const gazeActive=iris!==1||p.lookX!==0||p.lookY!==0;
      for(let dx=-42;dx<=42;dx++){
        const x=cx+dx,outer=s*dx,arc=clamp(1-(outer/(duke?28.7:30))**2);
        const mid=(duke?.45:1)-(duke?.16:.104)*outer;
        const upper=mid-(duke?6.25:6.4)*arc,lower=mid+6.15*arc;
        const closed=.66*mid+mix(6.25,-4.7,smooth(.57,.92,p.smile))*arc*(1-.007*outer);
        const lid=mix(closed,upper,opening),bottom=mix(closed,lower,Math.min(opening,1));
        const edge=smooth(37,27,Math.abs(dx)),inner=smooth(27,18,Math.abs(dx));
        const tilt=clamp(4.7*brow-.198*outer*p.browAngle,-6.4,6.4)*smooth(42,23,Math.abs(dx));
        for(let dy=-46;dy<=24;dy++){
          const y=cy+dy,k=offset(x,y),line=dy-lid;
          const mask=edge*smooth(21,14,Math.abs(dy-mid));
          const fold=tilt*smooth(14,3,Math.abs(dy+(duke?21:23)+.19*outer));
          const shut=smooth(.39,.095,opening)*mask*smooth(19,9,Math.abs(dy-mid));
          let u=x,v=y-fold;
          if(line>0&&dy<bottom){
            u+=inner*((dx-6.4*p.lookX)/iris-dx);
            const gaze=gazeActive?clamp((dy-1.75*p.lookY)/iris,mid-5.52*arc,mid+5.23*arc):dy;
            v+=inner*(gaze-dy);
          }else{
            v-=mask*(line<=0?(lid-upper)*smooth(-15,-6,dy-upper):(bottom-lower)*smooth(13,0,dy-bottom));
          }
          sample(k,u,v);
          if(shut>.001){
            const skin=offset(Math.round(cx+.81*dx),Math.round(cy+23-.069*outer));
            tint(k,shut,src[skin],src[skin+1],src[skin+2]);
            const wing=smooth(6,30,outer),ink=(.3+1.2*arc+1.55*wing)*smooth(36,24,Math.abs(dx));
            const stroke=Math.abs(line+3.55*smooth(22,36,outer));
            tint(k,.21*shut*arc*Math.exp(-((line+3)**2)/64),113,42,39);
            tint(k,shut*smooth(ink+.85,ink-.8,stroke),duke?27:57,19,18);
          }
        }
      }
    }
    for(let dx=-60;dx<=60;dx++){
      const dist=Math.abs(dx)/(width*(1+.054*p.smile)),ends=smooth(1.27,.91,dist);
      const arch=(Math.min(1,dist*dist)*8.6-1.8)*p.smile;
      const gap=p.mouth*8.45*clamp(1-dist*dist)**1.32;
      const seam=duke?-1.45+2.55*dist*dist:.95-2.4*dist*dist;
      for(let dy=-30;dy<=30;dy++){
        const k=offset(lx+dx,ly+dy),mask=ends*smooth(30,7,Math.abs(dy));
        const line=dy+arch-seam-.4*gap;
        sample(k,lx+dx*(1-.054*mask*p.smile),ly+dy+mask*(arch-clamp(line,-gap,gap)-.4*gap));
        if(gap>.01&&Math.abs(line)<gap+.6){
          const t=clamp(.5+.5*line/gap),a=smooth(-.46,.82,gap-Math.abs(line))*smooth(0,.85,gap);
          const f=smooth(.45,1.04,t);
          tint(k,a,62+125*f,17+60*f,24+60*f);
          tint(k,a*.86*smooth(.26,.112,t)*smooth(3,6,gap),250,220,207);
        }
      }
    }
    c.putImageData(image,0,0,399-head.x,222,228,202);
    return tile;
  };
}

function head(c,tiles,spec,frame,p,hidden,paint){
  const [a,b,x,y]=frame.basis;
  c.save();c.transform(a,b,-b,a,x,y);
  if(!hidden.has(6)){
    const face=paint(p);
    bands(c,face,0,203,v=>[face.x+smooth(203,62,v)*(7*p.hair+9*p.wind+4*(p.lockL+p.lockR)),v],0,24);
    crop(c,face,202,face.h);
    for(const s of [-1,1]){
      const [l,r,cy]=spec.eyes,cx=s<0?l:r;
      if(p.blush>.01){
        c.save();c.translate(cx,cy+37);c.scale(1,.57);
        const g=c.createRadialGradient(0,0,0,0,0,39);
        g.addColorStop(0,'rgba(248,95,109,'+p.blush*.34+')');g.addColorStop(1,'transparent');
        c.fillStyle=g;c.fillRect(-39,-39,78,78);c.restore();
      }
      if(p.tears>.01){
        const h=(p.time*24+s*32+80)%80;
        c.save();c.globalAlpha=p.tears*smooth(4,13,h)*smooth(80,68,h);
        c.fillStyle='#dbf5ffad';c.beginPath();c.ellipse(cx+s*(19-.056*h),cy+h,2.8,4.5,0,0,Math.PI*2);c.fill();
        c.restore();
      }
    }
    if(!hidden.has(14)){
      const t=tiles[10];
      c.save();pivot(c,501,226,-.075*p.fringe-.021*p.hair-.03*p.wind);
      c.drawImage(t.source,t.x,t.y);c.restore();
    }
  }
  if(!hidden.has(7)){
    const [ex,ey]=spec.ear,[first,second,joint]=frame.links,t=tiles[7];
    pivot(c,ex,ey,first);crop(c,t,t.y,joint+.6);
    if(!hidden.has(23)){pivot(c,ex,joint,second-first);crop(c,t,joint,t.y+t.h)}
  }
  c.restore();
}

export function renderer(canvas){
  const c=canvas.getContext('2d',{alpha:true});
  if(!c)throw Error('Canvas 2D를 초기화할 수 없습니다.');
  const cache=new WeakMap();
  return (model,p,w,h,zoom,shift,hidden,_wire,reserve=0)=>{
    if(!cache.has(model)){
      const tiles=Object.fromEntries(model.parts.map(t=>[t.type,t]));
      cache.set(model,{tiles,paint:expression(tiles[6],model),detail:embroidery(model)});
    }
    const {tiles,paint,detail}=cache.get(model),{spec}=model;
    const frame=headFrame(spec,p),[mx,oy,ux,ratio]=spec.origin,[fx,fy]=frame.map(ux,282);
    const full=Math.min(Math.max(h*.39,h-105-reserve)/1810,w/1040);
    const mid=Math.min((h-56)/605,w/480),close=Math.min((h-44)/324,w/292);
    const scale=zoom<=1?mix(full,mid,zoom):mix(mid,close,zoom-1);
    const cy=zoom<1?mix(Math.max(27,(h-83-reserve-full*1774)/2),h*.067,zoom):h*(.067-(zoom-1)*.048);
    const follow=smooth(1.1,1.9,zoom),dx=(fx-mx)*scale,room=Math.max(6,w*.5-115*scale);
    const cx=w*.5+shift.x-follow*Math.sign(dx)*Math.max(0,Math.abs(dx)-room);
    const y=cy+clamp(161*scale-cy+Math.max(14,26*scale),0,161*scale)*p.jump-Math.max(0,zoom-.45)*scale*36*p.bow;
    const faceY=y+fy*scale;
    const top=y+shift.y+follow*(Math.max(0,h*.30-faceY)-Math.max(0,faceY-h*.54));
    const tilt=.102*p.bodyX+.023*p.twist+.025*(p.shoulderR-p.shoulderL);
    function body(x,v){
      const chest=smooth(810,330,v),weight=smooth(1640,755,v);
      const shrug=(6*(p.shoulderL+p.shoulderR)+3*p.fluff)*Math.exp(-(((v-335)/137)**2));
      return [x+chest*30*p.twist+p.bodyX*(745-v)*.123*weight+p.sway*89*(.48+.52*weight),
        v+tilt*(x-440)+shrug+137*p.bow*smooth(812,30,v)+p.bodyY*48*weight-6*p.breath*chest-161*p.jump];
    }
    c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,canvas.width,canvas.height);
    c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    c.translate(cx-mx*scale,top);c.scale(scale,scale);
    for(const tile of [tiles[0],tiles[1],detail]){
      if(hidden.has(tile===detail?1:tile.type))continue;
      const swing=tile===detail?.018*(p.chainR-p.chainL)+.01*(p.jewelR-p.jewelL):0;
      bands(c,tile,tile.y,tile.y+tile.h,v=>{
        const [x,z]=body(tile.x,v);
        if(tile===detail){
          const b=Math.exp(-(((v-spec.collar[1])/50)**2));
          const move=3*p.jewel+2*(p.chainL+p.chainR);
          return [x+8*b*p.brooch+6*(1-b)*p.chain,z+3*b*p.brooch+move*(1-b)-190*swing];
        }
        const wave=smooth(670,1500,v);
        return [x+wave*(32*p.cape+29*p.wind+7*p.wind*Math.sin(v*.016-3*p.time)),z];
      },tilt+swing);
    }
    for(let i=0;i<2;i++){
      const s=i?1:-1,side=i?'R':'L',leg=tiles[2+i],arm=tiles[4+i];
      const knee=p['knee'+side],step=p['step'+side],foot=p['foot'+side];
      if(!hidden.has(2+i))bands(c,leg,leg.y,hidden.has(19+i)?1300:leg.y+leg.h,v=>{
        const [x,z]=body(leg.x,v),hip=smooth(824,1180,v),shin=smooth(1160,1650,v);
        return [x+s*(hip*(37*step+20*knee)+foot*shin*(v-1615)*.24),
          z+33*step*hip-knee*(48*hip*Math.exp(-(((v-1160)/200)**2))+109*shin)];
      },tilt);
      const [ex,ey,wx,wy]=spec.pivots[i],[x,z]=body(ex,ey);
      const bend=i||!tiles[8]||hidden.has(8)?0:p.salute;
      const angle=p['arm'+side],wrist=p['wrist'+side],swap=smooth(.01,.13,bend);
      if(!hidden.has(4+i)&&swap<1){
        c.save();c.globalAlpha=1-swap;c.translate(x-ex,z-ey);
        pivot(c,ex,ey,tilt-s*(.35*angle+.28*Math.max(0,angle))-2.29*bend);
        crop(c,arm,arm.y,wy+3);
        if(!hidden.has(21+i)){pivot(c,wx,wy,.46*wrist);crop(c,arm,wy,arm.y+arm.h)}
        c.restore();
      }
      if(swap){
        const duke=model.name==='duke';
        c.save();c.globalAlpha=swap;c.translate(x+9*bend,z-12*bend);
        c.rotate(1.63-2.29*bend+.045*wrist);c.scale(.373,.343);
        c.drawImage(tiles[8].source,duke?-102:-128,duke?-192:-190);c.restore();
      }
    }
    if(!hidden.has(6)){
      const [nx,ny]=body(mx,oy+400*ratio),t=tiles[9];
      c.save();c.translate(nx,ny);c.rotate(tilt);c.scale(ratio,ratio);
      c.drawImage(t.source,t.x-ux,t.y-400);c.restore();
    }
    head(c,tiles,spec,frame,p,hidden,paint);
    c.setTransform(1,0,0,1,0,0);
    const project=(pt,r)=>({x:cx+(pt[0]-mx)*scale,y:top+pt[1]*scale,r:r*scale});
    const face=project([fx,fy],78),earring=hidden.has(7)||hidden.has(23)?null:project(frame.tip,6);
    const gems=hidden.has(1)?[]:spec.jewels.map(([u,v],i)=>project(body(u+(i?0:8*p.brooch),v),i?8:13));
    if(earring)gems.push(earring);
    return {face,earring,gems,scale,cx,top,jump:p.jump};
  };
}
