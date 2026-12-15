import {drawRadiance} from './royal/radiance.js';

// Coordinates are in CSS pixels. Share the exact same stage artwork between
// playback, PNGs and the recorder so that the actor always stands on the floor.
function prepare(image,brightness){
  const out=document.createElement('canvas');
  out.width=image.width;out.height=image.height;
  const c=out.getContext('2d');
  if('filter' in c)c.filter='brightness('+brightness+') blur(1.5px)';
  c.drawImage(image,0,0);
  c.filter='none';
  const grad=c.createLinearGradient(0,0,0,out.height);
  grad.addColorStop(0,'#080e2626');grad.addColorStop(.68,'#10142b00');grad.addColorStop(1,'#17132633');
  c.fillStyle=grad;c.fillRect(0,0,out.width,out.height);
  return out;
}
// Keep the original sharp plate for long shots. A smaller prefiltered copy
// supplies both the out-of-focus plate and the rough reflection mip levels.
function studio(image,north){
  const soft=document.createElement('canvas');
  const factor=Math.min(1,640/image.width);
  soft.width=Math.round(image.width*factor);
  soft.height=Math.round(image.height*factor);
  const c=soft.getContext('2d');
  c.imageSmoothingQuality='high';
  if('filter' in c)c.filter='blur(2.7px)';
  c.drawImage(image,-6,-6,soft.width+12,soft.height+12);
  return {image:soft,tone:north?-1:1};
}
function shadowStamp(){
  const out=document.createElement('canvas');out.width=256;out.height=256;
  const c=out.getContext('2d'),color=c.createRadialGradient(128,128,0,128,128,128);
  color.addColorStop(0,'#030616');color.addColorStop(.35,'#08091e9d');color.addColorStop(1,'#07081a00');
  c.fillStyle=color;c.fillRect(0,0,256,256);return out;
}
function groundPlane(pose){
  if(pose.floor)return pose.floor;
  return {x:pose.cx,y:pose.top+1749*pose.scale,r:pose.scale*265};
}
export function drawBackdrop(c,plate,anchor,width,height,pose,zoom,dx,dy,shade,soft=null){
  const floor=groundPlane(pose);
  const k=(1+zoom*.035)*Math.max((width+Math.max(width*.072,22))/plate.width,(height+15)/plate.height);
  const dw=k*plate.width,dh=k*plate.height;
  const x=(width-dw)*.5+dx;
  // Keep the architectural horizon above the boots. Only the reflective
  // foreground is extended to fill space occupied by the dialogue.
  const natural=(height-dh)*.5+dy+anchor*dh;
  const seam=Math.min(natural,Math.max(height*.35,floor.y-.49*floor.r));
  const top=seam-dh*anchor;
  function drawImage(source){
    const cutoff=source.height*anchor;
    c.drawImage(source,x,top,dw,dh);
    if(top+dh<height+.5)c.drawImage(source,0,cutoff,source.width,source.height-cutoff,x,seam,dw,height-seam+1);
  }
  const focus=soft&&pose.camera?Math.min(1,Math.max(0,(zoom-.33)/1.37)):0;
  if(focus<1)drawImage(plate);
  if(focus>0){
    c.globalAlpha=focus*focus*(3-2*focus);
    drawImage(soft);
    c.globalAlpha=1;
  }
  if(pose.radiance?.power>0)drawRadiance(c,width,height,pose.radiance);
  if(floor.y>height+floor.r*.34)return;
  c.save();
  c.globalAlpha=.81-.55*(pose.jump||0);
  c.drawImage(shade,floor.x-floor.r*1.24,floor.y-floor.r*.179,floor.r*2.48,floor.r*.405);
  for(const [heel,toe,weight] of pose.contact||[]){
    if(weight<=.01)continue;
    const rx=Math.hypot(toe.x-heel.x,toe.y-heel.y)*.63+heel.r*.91;
    c.save();c.globalAlpha=.94*weight;
    c.translate((heel.x+toe.x)*.5,(heel.y+toe.y)*.5);
    c.rotate(Math.atan2(toe.y-heel.y,toe.x-heel.x));
    const ry=heel.r*(.48+.37*Math.min(1,Math.abs(toe.y-heel.y)/heel.r));
    c.drawImage(shade,-rx,-ry,2*rx,2*ry);
    c.restore();
  }
  c.restore();
}
export function scenery(canvas,images){
  const c=canvas.getContext('2d');
  const plates={},lights={},stamp=shadowStamp();
  function prime(key){
    for(const k of key?[key]:Object.keys(images)){
      if(!images[k])continue;
      plates[k]=prepare(images[k],k==='palace'?.81:.87);
      lights[k]=studio(plates[k],k==='north');
    }
  }
  function resize(w,h,dpr){
    const ratio=Math.min(dpr,1.6);
    canvas.width=Math.max(1,Math.round(w*ratio));
    canvas.height=Math.max(1,Math.round(h*ratio));
  }
  function draw(bg,w,h,pose,zoom,dx,dy){
    const plate=plates[bg];
    if(!plate){
      c.clearRect(0,0,canvas.width,canvas.height);return;
    }
    c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    drawBackdrop(c,plate,bg==='north'?.733:.814,w,h,pose,zoom,dx,dy,stamp,lights[bg]?.image);
  }
  return {prime,resize,draw,canvas,lights};
}
