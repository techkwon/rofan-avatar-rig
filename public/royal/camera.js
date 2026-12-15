import {add,mul,norm,cross,transform,matMul,mix,smooth,dot} from './math.js';

// A telephoto orbit gives a gentle perspective in portraits. Zoom is a
// continuous blend of fields of view, so it never changes the model's scale.
function frame(eye,back,right,up){
  return [right[0],up[0],back[0],0,right[1],up[1],back[1],0,right[2],up[2],back[2],0,
    -dot(eye,right),-dot(eye,up),-dot(eye,back),1];
}
function easeView(full,half,portrait,z){
  return z<=1?mix(full,half,z):mix(half,portrait,z-1);
}
export function stageCamera({w,h,zoom,shift,reserve=0,bottom,angle=0,pitch=0,light=0,target=null},bones){
  // A wrapped subtitle can take more than a third of a short stage.
  // Ease back the lens and lift the shot, keeping the crown and lips in view.
  const crowd=target||!h?0:Math.max(0,(bottom??0)/h-.2);
  const half=Math.max(80,w?57*h/w:80),close=Math.max(36*(1+1.84*crowd),26*h/w);
  const head=transform(bones.head,[0,176.6,2]);
  let rise=Math.max(0,head[1]-176.6);
  // Hold a stable field of view through the turn. The hands travel on a
  // much wider radius than the shoulders when inviting a partner to dance.
  let reach=0;
  for(const s of [-1,1]){
    const [x,y,z]=transform(bones[s<0?'fingersL':'fingersR'],[s*21.8,82.2,4]);
    rise=Math.max(rise,y-191);
    reach=Math.max(reach,Math.hypot(x,z));
  }
  const width=109+45*smooth(34,60,reach)+Math.max(0,reach-69)*2.24;
  // The stage may be a narrow desktop column or a landscape phone. The
  // measured space includes the actual dock or wrapped line, whichever is higher.
  const base=bottom??((w<640?48:69)+reserve);
  const full=Math.max((213+rise)*h/Math.max(56,h-base),width*h/w);
  const span=1/easeView(1/full,1/half,1/close,zoom),scale=h/span;
  const radius=136+1.68*span;
  // Interpolate screen position together with magnification so the
  // crown stays in shot while going through intermediate zoom levels.
  const k=Math.min(zoom,2);
  const shotSpan=1/easeView(1/full,1/half,1/close,k);
  const track=(f,m,c)=>shotSpan*easeView(f/full,m/half,c/close,k);
  const follow=smooth(.15,1.86,zoom);
  const front=[Math.sin(angle),0,Math.cos(angle)],right=[front[2],0,-front[0]];
  const elevation=pitch+mix(.031,0,follow);
  const back=add(mul(front,Math.cos(elevation)),[0,Math.sin(elevation),0]);
  const up=cross(back,right);
  const chest=transform(bones.chest,[0,153,0]);
  const along=i=>track(0,mix(chest[i],head[i],.52),head[i]);
  const closeY=174.78+(head[1]-176.6)*.94+Math.max(0,zoom-2)*1.49;
  const center=target||[along(0),track(96+rise*.52,154.77+(chest[1]-153)*.78,closeY),along(2)];
  const eye=add(center,mul(back,radius)),view=frame(eye,back,right,up);
  const near=Math.max(4,radius-170),far=radius+190;
  const ph=radius*2/span;
  const lift=bottom==null?(w<640?23:34)+reserve*.48:Math.min(h-56,base)*.5;
  const y=shift.y-Math.max(0,track(1,0,0))*lift-.63*h*crowd*smooth(1,2,k);
  const projection=[ph*h/w,0,0,0,0,ph,0,0,-2*shift.x/w,2*y/h,-(far+near)/(far-near),-1,0,0,-2*far*near/(far-near),0];
  const matrix=matMul(projection,view);
  function project(p,r=1){
    const point=transform(view,p);
    const ratio=radius/Math.max(1,-point[2])*scale;
    return {x:w*.5+point[0]*ratio+shift.x,y:h*.5-point[1]*ratio+y,r:r*ratio,depth:-point[2]};
  }
  // A soft key just off the shoulder. It follows the orbit to illuminate
  // the back embroidery as deliberately as the face.
  const dir=angle+.53+light, sun=norm([Math.sin(dir),.88,Math.cos(dir)]);
  const sx=norm(cross([0,1,0],sun)),sy=cross(sun,sx);
  const shadowLook=frame(center,sun,sx,sy);
  const s=2/Math.max(42,span*1.16);
  const shadow=matMul([s,0,0,0, 0,s,0,0, 0,0,-1/170,0, 0,0,0,1],shadowLook);
  return {matrix,project,scale,angle,shadow,sun,eye,up,right,span};
}
