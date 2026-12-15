import {tau,mix,smooth,bell,clamp} from './math.js';
import {rim,grey,samples,tailoring,fold,badge} from './limb-detail.js';
import {limbTextiles} from './limb-textiles.js';
import {glove} from './limb-glove.js';
import {boots} from './limb-boot.js';

// Tailoring stations run from the wrist towards the shoulder. Concentrate
// vertices near the elbow where a full court bow folds the cloth back.
const arm=[
  [98.32,21.8,2.68,2.78,3.22],[101,21.72,2.48,3.17,3.59],
  [105.15,21.6,2.03,3.36,3.93],[106.72,21.56,1.89,3.56,4],
  [108.11,21.53,1.78,3.8,4.19],[111.82,21.39,1.55,4.05,4.68],
  [115.19,21.31,1.13,4.41,4.97],[117.4,21.24,.92,4.46,5.03],
  [119.19,21.17,.69,4.22,4.98],[120.46,21.14,.57,4.09,4.91],
  [121.8,21.12,.41,4.12,4.89],[123,21.08,.32,4.35,4.72],
  [124,21.04,.01,4.24,4.51],[125,21,-.03,4.21,4.42],
  [126,20.91,-.021,4.13,4.69],[127.2,20.78,.13,4.25,4.85],
  [128.59,20.68,.32,4.21,4.89],[130.14,20.55,.51,4.15,4.95],
  [131.98,20.41,.63,4.21,5.02],[134.2,20.24,.69,4.32,5.28],
  [139.1,20.04,.66,4.58,5.54],[143,19.88,.36,4.96,5.71],
  [147.3,19.75,.01,5.07,5.96],[151.1,19.51,-.34,5.22,6.49],
  [154.7,19.21,-.21,5.45,6.67],[156.72,18.8,-.1,5.42,6.31],
  [158.16,18.63,0,5.03,5.85],[159.62,18.61,0,3.86,4.61],
  [160.74,18.61,0,2.14,2.82],[161.16,18.61,0,.03,.04]
];
function sleeve(mesh,duke,s,side){
  const part='arm'+side,bone='upperArm'+side;
  const mat={part,bone,map:'arm-satin',type:duke?'velvet':'silk'};
  tailoring(mesh,s,mat,arm,40,3,([y,cx,cz,rx,rz],f,x,z)=>{
    // Share the 120-degree bend between two arcs to retain the elbow volume.
    const weight=2*smooth(118.75,131.25,y);
    const binding=y>150?[bone,'shoulder'+side,.94*smooth(150,160,y)]:
      weight<1?['forearm'+side,'elbow'+side,weight]:['elbow'+side,bone,weight-1];
    const drift=s*(.29+.37*x-.26*z);
    const tension=.29*fold((y-107.84+.66*x-.56*z)/.93)
      +.25*fold((y-121.43-2.12*x+1.27*z+drift)/1.32)
      +.34*fold((y-124.73+1.46*x-.43*z-drift)/1.21)
      +.26*fold((y-127.29+2.11*x-.55*z+drift)/1.37)
      +.16*fold((y-130.68-2.41*x-z-drift)/1.43)
      +.18*fold((y-148.61+1.31*x-1.81*z)/1.26);
    const ripple=.073*Math.sin(10*f*tau+y*.39+s)+.043*Math.cos(7*f*tau-.61*y);
    const ease=tension*(.87+.19*z)+ripple*smooth(103,110,y)*(1-smooth(146,158,y));
    const tone=.99+.22*tension-.146*bell((y-106.22)/.93)-.12*smooth(146.8,158,y)
      -.1*smooth(.4,.95,-x);
    return {p:[s*(cx+x*(rx+ease)),y,cz+z*(rz+ease)],
      bone:binding,c:grey(tone),uv:[f,clamp((162-y)/57)]};
  });
}

function gauntlet(mesh,duke,s,side){
  const part='arm'+side,bone='forearm'+side;
  const metal={bone,part,color:rim(duke),type:'metal'};
  const centre=y=>[21.8-.0296*(y-98),2.7-.1*(y-98)];
  const trim=(h,radius,rx,rz)=>{
    const [cx,cz]=centre(h);
    mesh.tube(samples(32,t=>[s*(cx+rx*Math.sin(t*tau)),h,cz+rz*Math.cos(t*tau)]),radius,metal,6);
  };
  const band=[
    [98.24,2.47,3.28],[98.16,3.61,4.11],[98.32,3.91,4.32],
    [98.57,3.93,4.33],[101.56,3.97,4.38],[104.95,4.06,4.46],
    [106.25,4.14,4.62],[106.46,4.01,4.52],[106.54,3.55,3.99]
  ];
  const inner=[
    [97.36,1.75,2.78],[97.31,3.05,3.72],[97.48,3.29,3.85],
    [98.11,3.29,3.89],[98.37,3.12,3.55]
  ];
  function ring([y,rx,rz],f,x,z){
    const [cx,cz]=centre(y);
    return {p:[s*(cx+x*rx),y,cz+z*rz],uv:[f,clamp((106.5-y)/8.3)],
      c:grey(y>98.22&&y<106.4?1:.78)};
  }
  tailoring(mesh,s,{part,bone,map:'arm-cuff',type:'silk'},band,32,1,ring);
  tailoring(mesh,s,{part,bone,type:'silk',color:duke?'#1d1926':'#ffefeb'},inner,32,1,ring);
  trim(98.46,.156,3.935,4.36);trim(106.25,.157,4.14,4.63);
  const a=.798,[cx,cz]=centre(102.39);
  badge(mesh,duke,part,bone,[s*(cx+Math.sin(a)*4),102.39,cz+4.42*Math.cos(a)],s*a,1);
}

// Extra ease over the knee and into the boot top creates a soft cloth
// silhouette. The separate hip yoke closes the centre above the inseam.
const leg=[
  [43.2,9.3,.64,4.03,4.53],[45.3,9.21,.71,4.39,4.91],
  [46.4,9.21,.73,4.67,5.02],[47.65,9.18,.8,4.83,5.18],
  [48.7,9.15,.87,4.86,5.28],[49.98,9.1,.95,4.98,5.19],
  [51.09,9.08,1.05,5.01,5.15],[52.3,9.05,1.04,5.18,5.44],
  [53.8,9.01,1.09,5.19,5.42],[55.02,9,1.12,5.21,5.4],
  [56.69,8.94,1.07,5.19,5.59],[58.22,8.81,1.06,5.19,5.73],
  [59.43,8.79,1.17,5.27,5.86],[61.1,8.76,1.14,5.52,5.96],
  [63.3,8.64,1.12,5.69,6.11],[66.3,8.55,1.1,5.87,6.39],
  [70.5,8.44,.92,6.31,6.7],[76.1,8.28,.8,6.64,7.03],
  [82.9,8.04,.7,7.03,7.61],[88.1,7.91,.62,7.29,8.04],
  [92.1,7.74,.31,7.33,8.23],[95,7.6,.18,7.35,8.35],
  [97.6,7.45,.11,7.4,8.3],[99.5,7.35,0,7.4,8.3],
  [101,7.31,0,7.28,8],[104,7.17,0,6.7,7.18],[107.45,7.13,0,5.6,6.28]
];
function breeches(mesh,duke,s,side){
  const part='leg'+side,bone='thigh'+side;
  const mat={part,bone,map:'arm-breeches',type:duke?'velvet':'silk'};
  tailoring(mesh,s,mat,leg,40,3,([y,cx,cz,rx,rz],f,x,z)=>{
    const calf=duke?1:smooth(51.49,53.11,y);
    const drift=s*(.31-.42*x+.22*z);
    const tension=calf*(.27*fold((y-48.58+1.15*x-.71*z)/1.19)
      +.25*fold((y-52.08-1.27*x+.53*z+drift)/1.26)
      +.21*fold((y-56.58-1.55*x-.59*z-drift)/1.23)
      +.23*fold((y-59.47+2.12*x+.14*z+drift)/1.47)
      +.148*fold((y-63.45+3.3*x+.7*z)/1.68))
      +.191*fold((y-92.08-3.93*x-1.39*z+drift)/1.78)
      +.187*fold((y-95.54-3.01*x-1.07*z)/1.32);
    const seat=duke?1:mix(.84,1,calf);
    const press=.144*bell(x/.149)*Math.max(0,z);
    const innerShadow=.11*smooth(.57,1,-x)*smooth(65,91,y);
    const tone=.99+.24*tension-innerShadow-.156*smooth(93.21,101,y);
    const binding=y>77?[bone,'hips',smooth(94,107,y)]:
      ['shin'+side,bone,smooth(49.86,60.32,y)];
    return {p:[s*(cx+x*(rx*seat+tension)),y,cz+z*(rz*seat+tension+press)],
      bone:binding,uv:[f,(108-y)/65],c:grey(tone)};
  });
  const yoke=[[98.35,.03,.91],[99.02,6.45,6.41],[100.86,13.65,8.77],
    [102.11,14.61,9.22],[105.5,14.57,9.27],[108.25,14.14,9.04]];
  // A half-panel per leg keeps visibility toggles consistent.
  mesh.grid(20,yoke.length-1,{...mat,bone:'hips'},(u,v)=>{
    const [y,rx,rz]=yoke[Math.round(v*(yoke.length-1))],a=(s>0?u:u-1)*Math.PI;
    const x=rx*Math.sin(a);
    return {p:[x,y,rz*Math.cos(a)],uv:[.5+.21*x/15,(108.25-y)/65],
      c:grey(.84-.142*bell(x/1.2)),bone:['hips',bone,.58*smooth(106,98,y)*smooth(0,6,Math.abs(x))]};
  });
}

export function limbs(mesh,duke){
  limbTextiles(mesh,duke);
  for(const sign of [-1,1]){
    const side=sign<0?'L':'R';
    sleeve(mesh,duke,sign,side);
    gauntlet(mesh,duke,sign,side);
    glove(mesh,duke,sign,side);
    breeches(mesh,duke,sign,side);
    boots(mesh,duke,sign,side);
  }
}
