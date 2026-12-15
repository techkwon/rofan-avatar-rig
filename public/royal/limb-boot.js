import {tau,mix,smooth,bell} from './math.js';
import {rim,grey,samples,tailoring,fold,badge} from './limb-detail.js';

const round=(a,q)=>Math.sign(a)*Math.abs(a)**q;
const arch=z=>1.57*(1-smooth(1.4,6.6,z))+1.24*smooth(17.2,19.1,z);

// Foot-shaped last. The instep narrows at the inner arch and the widest
// point is behind the toes. Lifting only the toe preserves the heel contact.
function last(sign,sa,ca,rx,rz,cz,y){
  const z=cz+rz*round(ca,.82);
  const inside=sa<0?.183:.046;
  const width=rx*(1+.082*ca-inside*bell((z-3.25)/3.26));
  const x=10+round(sa,.75)*width-.25*smooth(8,19,z);
  return [sign*x,y+arch(z),z];
}
function sole(mesh,sign,mat,duke){
  const soleMat={...mat,type:'leather',color:duke?'#100f1a':'#302229',wrap:true};
  const bevel=[[0,.01],[0,.965],[.13,.998],[.6,1],[.83,.988],[.93,.969],[1,.92]];
  mesh.grid(36,bevel.length-1,soleMat,(u,v)=>{
    const a=(u-.5)*tau*sign,[y,r]=bevel[Math.round(v*(bevel.length-1))];
    return last(sign,Math.sin(a),Math.cos(a),4.72*r,12.45*r,6.65,y);
  });
  // Stacked heel left separate from the arch of the outsole.
  const block=[[0,.012],[0,.927],[.12,.965],[.28,.97],[1.39,1],[1.74,1],[1.8,.4]];
  mesh.grid(24,block.length-1,soleMat,(u,v)=>{
    const [y,r]=block[Math.round(v*(block.length-1))],a=(u-.5)*tau;
    return {p:[sign*10+round(Math.sin(a),.65)*3.24*r,y,-2.17+round(Math.cos(a),.72)*3.63*r],
      c:grey(.73+.07*Math.round(v*6))};
  });
  mesh.tube(samples(36,t=>last(sign,Math.sin(t*tau),Math.cos(t*tau),4.67,12.41,6.65,.78)),
    .092,{...mat,color:rim(duke),type:'metal'},5);
}

// The same horizontal rings run from welt to the top of the boot. The
// foot bone carries the vamp. The shin takes over across the ankle folds.
function bootProfile(top){
  return [
    [.82,10,6.65,4.51,12.16],[1.3,10,6.64,4.49,12.14],[1.93,10,6.5,4.39,12.08],
    [2.73,10,6.12,4.21,11.82],[3.62,10,5.74,4.07,11.06],[4.21,10,4.63,4.02,9.96],
    [5.32,10,3.28,3.85,8.61],[6.53,10,2.01,3.59,7.43],[7.71,10,1.03,3.39,6.36],
    [8.92,10,.23,3.31,5.58],[10.08,10,-.09,3.31,5.09],[11.38,10,-.19,3.49,4.78],
    [12.26,9.97,-.17,3.43,4.62],[13.47,9.94,-.1,3.53,4.43],
    [14.55,9.92,-.02,3.46,4.42],[15.46,9.9,.05,3.43,4.34],[16.5,9.86,.13,3.4,4.25],
    [18.9,9.82,.18,3.47,4.31],[23,9.77,.23,3.88,4.58],[29.4,9.67,.16,4.36,5.02],
    [34.8,9.53,-.031,4.77,5.54],[top-7.1,9.35,-.13,4.96,5.79],
    [top-3.36,9.21,.18,5.08,5.76],[top-1.8,9.17,.45,5.09,5.68],
    [top-.71,9.12,.62,5.19,5.74],[top-.33,9.12,.64,5.31,5.88],
    [top,9.12,.64,5.3,5.9],[top+.06,9.12,.64,4.75,5.26],
    [top-.65,9.12,.64,4.45,4.89]
  ];
}
function scallop(ca){
  return .91*Math.abs(ca)**.78-1.18*Math.max(0,ca)**15-.34;
}
function upper(row,sign,f,sa,ca,side,top){
  const [y,cx,cz,rx,rz]=row;
  const foot=1-smooth(2.71,10.22,y),edge=smooth(top-7.1,top-.76,y);
  const p=last(sign,sa,ca,rx,rz,cz,y),k=sa*ca;
  const crease=.19*fold((y-12.19+1.04*sa-ca)/.78)
    +.26*fold((y-14.22-.91*sa+.27*ca)/.79)
    +.13*fold((y-16.36+1.44*k)/.75);
  const lift=1-smooth(6.6,12.96,y);
  const bone=['shin'+side,'foot'+side,lift];
  const x=mix(sign*(cx+sa*(rx+crease)),p[0],foot);
  const z=mix(cz+ca*(rz+crease),p[2],foot);
  const y1=y+foot*arch(z)+edge*scallop(ca);
  const light=.974+.23*crease-.133*bell((y-.79)/.45)-.16*bell((top-y-1.15)/.39);
  return {p:[x,y1,z],bone,c:grey(light),uv:[f,(top-y1+.39)/44]};
}
export function boots(mesh,duke,sign,side){
  const part='boot'+side,bone='shin'+side,foot='foot'+side;
  const plum={bone,part,type:'leather',map:'arm-shaft'};
  const metal={part,bone,type:'metal',color:rim(duke)};
  const top=duke?46.18:51.43;
  sole(mesh,sign,{part,bone:foot},duke);
  tailoring(mesh,sign,plum,bootProfile(top),36,2,
    (row,f,sa,ca)=>upper(row,sign,f,sa,ca,side,top));
  for(const [height,r,rx,rz] of [[-.13,.147,5.3,5.91],[-.86,.063,5.17,5.76]]){
    mesh.tube(samples(36,t=>{
      const sn=Math.sin(t*tau),cs=Math.cos(t*tau);
      return [sign*(9.12+rx*sn),top+height+scallop(cs),.64+rz*cs];
    }),r,metal,6);
  }
  badge(mesh,duke,part,bone,[sign*9.21,top-3.39,5.97],0,duke?1.07:1.16);
  // A hand-tooled metal toe cap and the top seam of the heel counter.
  const toe={...metal,bone:foot};
  for(const k of [-1,1]){
    const vine=samples(14,t=>{
      const a=t*.64,sa=k*Math.sin(a),ca=Math.cos(a);
      const h=duke?1.39+1.1*Math.sin(Math.PI*t):1.27+.69*t;
      const y=h+.1*ca;
      return last(sign,sa,ca,4.51,12.17-.19*(y-1.3),6.63,y);
    });
    mesh.tube(vine,samples(14,t=>.026+.105*(1-t*t)),toe,6);
  }
  mesh.gem([sign*9.76,2.78,18.58],[.37,.45,.16],
    {...toe,color:duke?'#b79d9f':'#d6a74d'},4,[0,0,0]);
}
