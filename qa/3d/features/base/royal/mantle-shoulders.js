// Black-fox stole and bullion epaulette. Build overlapping convex fur clumps
// with narrow guard hairs above the undercoat, not billboarded strips.
import {add,sub,mul,lerp,norm,cross,curve,mix,clamp,smooth,tau,randomStream} from './math.js';

// Each ring runs from the spine to the left/right pin, and each successive
// ring descends from the neck over the shoulder and down the outer sleeve.
const rings=[
  [[0,163,-6.1],[6.2,163,-4.1],[7,162,0],[7,161,3.5],[7.1,160,5.6]],
  [[0,169.3,-9.5],[8.15,170.1,-6.9],[12.3,167.6,0],[11.8,164.7,6],[9.7,160.4,7.9]],
  [[0,165.2,-14.9],[13,165.3,-11.9],[20.9,163.8,-.7],[18.9,161.6,7.8],[11,156.6,10.4]],
  [[0,157,-15.5],[18,156.9,-12.7],[27.2,157,0],[25.4,155.8,9.5],[13.8,153.2,10.5]],
  [[0,151,-14.1],[19.6,149.5,-10.8],[28.8,149,0],[26.5,147.7,8.55],[17,146.8,11]]
];
function furSurface(s,r){
  if(r>1)return lerp(furSurface(s,.8),furSurface(s,1),1+5*(r-1));
  return curve(rings.map(ring=>curve(ring,s)),r);
}
function pin(p){
  const [x,y,z]=p;
  // Keep the central parting and the two existing breast brooches visible.
  const inset=1-smooth(1.9,4.1,Math.hypot(x-13.4,y-154));
  // The stole is swept behind the neck. Lower its crest across the shoulders
  // so that the jaw and both joints of the earring clear the moving tips.
  const drape=4.76*smooth(-8.34,-1.24,z)*smooth(157.8,170.9,y);
  return [x,y-drape,mix(z,Math.min(z,10.1),inset)];
}
function furBind(x,y,side){
  if(x<9)return 'chest';
  if(y<154&&x>=18)return ['shoulder'+side,'upperArm'+side,smooth(154,145,y)*smooth(18,23,x)];
  return ['chest','shoulder'+side,smooth(9.8,18,x)];
}
function vertex(at,sign,intensity,phase){
  const [x,y,z]=pin(at);
  return {p:[x*sign,y,z],bone:furBind(x,y,sign<0?'L':'R'),
    c:[intensity,intensity,intensity],aux:[phase,0,0,0]};
}
function peltTexture(rnd){
  const tile=document.createElement('canvas');
  tile.width=384;tile.height=256;
  const c=tile.getContext('2d');
  const g=c.createLinearGradient(0,0,0,256);
  for(const [n,color] of ['#706979','#acabba','#fffaff','#d1c9d0','#ada1b4'].entries())g.addColorStop(n/4,color);
  c.fillStyle=g;c.fillRect(0,0,384,256);
  for(let i=0;i<790;i++){
    const x=rnd()*402-9,phase=rnd()*5,w=rnd();
    c.strokeStyle=w>.59?'rgba(246,239,246,.46)':'rgba(22,14,25,.31)';
    c.lineWidth=.46+1.47*rnd();c.beginPath();
    const offset=(y)=>x+8*Math.sin(y*.023+.012*x+phase*.23)+phase*y*.009;
    c.moveTo(offset(0),0);
    for(let y=4;y<=256;y+=4)c.lineTo(offset(y),y);
    c.stroke();
  }
  return tile;
}
// Several pointed guard hairs split from each thick lock. Their roots lie
// inside its curved surface and their tips curl apart beyond the undercoat.
function guardHairs(mesh,sign,strand,phase,mat){
  const count=globalThis.regaliaLowMemory===true?2:4;
  const rows=strand.length-1;
  for(let k=0;k<count;k++){
    const seed=phase+2.37*k,flare=Math.sin(seed);
    const angle=.29+2.41*(k+.5)/count+.16*flare;
    const breadth=.071+.047*Math.cos(seed+.53);
    mesh.grid(2,rows,{...mat,wrap:false,color:k%2?'#867c8d':'#a09aab'},(u,v)=>{
      const {p,n,f,width,shade}=strand[Math.round(v*rows)];
      const a=angle+.4*Math.sin(v*4+seed);
      const arc=Math.sin(Math.PI*v);
      const tip=smooth(.43,1,v);
      const lift=.58*arc+.17*arc*Math.cos(v*6+seed)+tip*(1.39+.74*flare);
      const taper=breadth*(.15+arc)*(.98-.87*v*v);
      const r=(u*2-1)*taper;
      const along=tip*(1.07+.83*Math.cos(seed));
      const x=(width+lift)*Math.cos(a)+r*Math.sin(a)+tip*flare;
      const z=(.43*width+lift)*Math.sin(a)-r*Math.cos(a)+taper*Math.sin(Math.PI*u);
      const q=add(add(p,mul(cross(n,f),along)),add(mul(f,x),mul(n,z)));
      const shine=(.54+.21*arc+.11*flare)*shade;
      return {...vertex(q,sign,shine,phase),uv:[.12+.19*k+.024*u,v]};
    });
  }
}
function lock(mesh,sign,s,r,size,span,drift,variant,rnd){
  const phase=rnd()*tau;
  const small=variant===2;
  const rows=(globalThis.regaliaLowMemory?[9,7,5]:[13,9,9])[variant],cols=[9,6,3][variant];
  const waver=(rnd()-.5)*size;
  const start=.64+rnd()*.4;
  const spring=(.7+rnd()*.7)*size;
  const strand=[];
  for(let j=0;j<=rows;j++){
    const t=j/rows,bend=Math.sin(Math.PI*t);
    const u=clamp(s+t*drift+.018*bend*Math.cos(phase+t*2.7));
    const v=r+t*span,at=furSurface(u,v);
    const across=norm(sub(furSurface(clamp(u+.01),v),furSurface(clamp(u-.01),v)));
    const down=norm(sub(furSurface(u,v+.01),furSurface(u,v-.01)));
    const n=norm(cross(across,down));
    const f=norm(cross(down,n));
    const curl=.43*Math.sin(phase+5*t)+waver*t*t;
    const loft=small?.74+(1.24+.71*Math.sin(phase))*t+.73*t*t:
      (variant===1?.58:-.3)+spring*(bend*.56+.25*t)+.43*Math.sin(phase*.56+4*t)*t;
    const p=add(add(at,mul(n,loft)),mul(f,curl));
    // Taper to a fine curved point while keeping the sweep tangent defined.
    const width=size*(.51+.49*Math.sin(Math.PI*(t+.08)))*(1-.97*t*t);
    strand.push({p,n,f,width,shade:start*(.72+.31*bend+.17*t)});
  }
  const color=small?'#958ba0':variant===1?'#62586c':'#50475b';
  const mat={part:'mantle',bone:'chest',map:'mantle-fur',type:'fur',color,wave:'fur',wrap:true};
  mesh.grid(cols,rows,mat,(u,v)=>{
    const {p,n,f,width,shade}=strand[Math.round(v*rows)];
    const a=u*tau+v*.67+.24*Math.sin(phase+v*6);
    const q=add(p,add(mul(f,width*Math.cos(a)),mul(n,width*(small?.67:.43)*Math.sin(a))));
    return {...vertex(q,sign,shade*(.89+.11*Math.sin(a)),phase),uv:[u,v]};
  });
  if(variant===0)guardHairs(mesh,sign,strand,phase,mat);
}

export function ermine(mesh){
  const rnd=randomStream(1675);
  mesh.texture('mantle-fur',peltTexture(rnd));
  for(const sign of [-1,1]){
    mesh.grid(30,14,{part:'mantle',bone:'chest',type:'fur',map:'mantle-fur',wave:'fur',color:'#302b42'},
      (u,v)=>vertex(furSurface(u,v),sign,.92,0));
    for(let layer=0;layer<5;layer++){
      const count=[11,14,17,21,23][layer];
      for(let k=0;k<count;k++){
        const s=(k+.66*rnd())/count,r=.007+layer*.165+rnd()*.08;
        const span=.255+rnd()*.13,wide=1.54+rnd()*.89;
        const drift=-.065+.13*rnd();
        lock(mesh,sign,s,r,wide,span,drift,0,rnd);
        lock(mesh,sign,clamp(s+.022),r+.03,wide*.53,span*1.04,drift-.032,1,rnd);
        lock(mesh,sign,clamp(s-.02),r+.018,.08+rnd()*.09,span*1.16,drift+.037,2,rnd);
      }
    }
  }
}

function loop(count,fn){
  return Array.from({length:count+1},(_,i)=>fn(tau*i/count));
}
function button(mesh,c,metal){
  const [x,y,z]=c;
  mesh.oval(c,[1.29,.31,1.36],metal,18,9);
  mesh.gem([x,y+.18,z],[.95,1,.44],{...metal,color:'#254acb'},9,[-Math.PI/2,0,0]);
  for(let i=0;i<12;i++){
    const t=i*tau/12;
    mesh.oval([x+1.11*Math.cos(t),y+.26,z+1.14*Math.sin(t)],[.135,.13,.135],metal,6,4);
  }
}
function epauletteBody(mesh,metal){
  const top={...metal,type:'velvet',color:'#1c225c'};
  const arc=a=>[Math.cos(a),Math.sin(a)];
  const center=[-18.65,162.22,0],rx=6.32,rz=6.15;
  const position=(a,rise=0,scale=1)=>{
    const [x,z]=arc(a);
    return [center[0]+x*rx*scale,center[1]+rise+x*1.19*scale,z*rz*scale];
  };
  mesh.oval(center,[6.56,1.32,6.35],metal,32,14,[0,0,.19]);
  mesh.oval([center[0],center[1]+.39,0],[5.87,1.01,5.68],top,34,12,[0,0,.19]);
  mesh.tube(loop(60,a=>position(a,.58,.96)),.36,metal,8);
  mesh.tube(loop(60,a=>position(a,1.03,.74)),.14,metal,7);
  // Two round threads wound in opposite phase round the shoulder board.
  for(const k of [0,Math.PI]){
    mesh.tube(loop(216,a=>position(a,.62+.24*Math.cos(30*a+k),.962+.039*Math.sin(30*a+k))),.115,
      {...metal,color:k?'#d59542':'#ffdb8e'},5);
  }
  for(let k=0;k<16;k++){
    const a=k*tau/16;
    const ray=[position(a,1.51,.19),position(a+.055,1.49,.34),position(a,1.42,.54),position(a-.05,1.24,k%2?.58:.72)];
    mesh.tube(ray,[.18,.26,.16,.015],metal,6);
    const bead=position(a+.09,1.31,.61);
    mesh.oval(bead,[.15,.12,.15],metal,6,4);
  }
  button(mesh,[center[0],center[1]+1.53,0],metal);
  // The shoulder board is sewn into a broad embroidered strap that turns
  // over the clavicle and terminates underneath the left breast pin.
  const inside=[
    [-5.46,159,-5.2],[-5.89,161.32,-2.6],[-5.96,161.67,.1],
    [-6.35,161.25,3.72],[-7.56,159.7,6.7],[-9.46,157.36,8.09],[-11.93,154.28,9.18]
  ];
  const outside=[
    [-15.6,156,-6.24],[-15.62,161.13,-3.8],[-15.72,162.63,0],
    [-15.8,161.74,4.47],[-15.69,159.36,6.63],[-14.86,156.92,8.26],[-13.54,154,9.49]
  ];
  const strap=(u,v)=>{
    const p=lerp(curve(inside,v),curve(outside,v),u);
    p[1]+=.37*Math.sin(Math.PI*u);
    const lift=mix(u,.42,smooth(.58,1,v));
    return {p,bone:['chest','shoulderL',lift],uv:[.004+u*.057,.004+.105*v]};
  };
  mesh.grid(12,24,{...top,map:'mantle-woven',color:'#ffffff'},strap);
  for(const u of [0,1]){
    const edge=Array.from({length:25},(_,j)=>strap(u,j/24));
    mesh.tube(edge,.16,metal,6);
    mesh.grid(3,24,top,(t,v)=>{
      const q=strap(u,v);
      return {...q,p:add(q.p,[t*(u?-1.4:.76),-3.7*t*(1-v*v),-3.1*v*t])};
    });
  }
  const seat=strap(.28,1/3);
  button(mesh,seat.p,{...metal,bone:seat.bone});
}
function tassels(mesh,metal){
  const rnd=randomStream(3321);
  const thread={...metal,part:'tassel',wave:'tassel'};
  const bind=y=>['upperArmL','shoulderL',.94*smooth(150,160,y)+.06*smooth(159,161,y)];
  for(let tier=0;tier<2;tier++){
    const count=tier?46:51;
    const arc=(i)=>.69+(tau-1.38)*i/(count-1);
    const height=(a,t)=>161.75+1.09*Math.cos(a)-(tier?14.3:8.2)*t+(.96+.52*tier)*Math.cos(a)*t;
    const core=(a,t)=>{
      // Match the oval sleeve through the deltoid, especially in a salute.
      // A deeper second row sits just beneath the short gold fringe.
      const y=height(a,t),flare=smooth(161.5,156.9,y);
      const rx=(tier?5.64:6.38)+.64*flare+.28*t+.46*t*t;
      const rz=(tier?5.63:6.28)+1.91*flare+.24*t;
      return [-18.62-.073*(160-y)+Math.cos(a)*rx,y,Math.sin(a)*rz-.24*flare];
    };
    // Rich backing fills the small gaps between bullion cords.
    mesh.grid(count-1,7,{...thread,type:'silk',color:'#9f6736'},(u,v)=>{
      const a=arc(u*(count-1)),p=core(a,v);
      p[0]-=.25*Math.cos(a);p[2]-=.25*Math.sin(a);
      return {p,bone:bind(p[1])};
    });
    for(let i=0;i<count;i++){
      const a=arc(i),roll=rnd()*tau,drop=rnd()*.45,curve=.36*rnd();
      const radii=[.227,.277,.27,.273,.296,.316,.311,.32,.266];
      const cord=Array.from({length:9},(_,j)=>{
        const t=j/8,p=core(a,t);
        p[0]+=.11*Math.cos(roll+t*8)*t-curve*t*t;
        p[1]+=drop*t;
        p[2]+=.13*Math.sin(roll+t*6)*t;
        const light=.88+.115*Math.sin(roll+8*t)+.04*(i%3);
        return {p,bone:bind(p[1]),c:[light,light,light]};
      });
      mesh.tube(cord,radii,{...thread,color:i%4===1?'#b8823f':'#e8b667'},6);
      const end=cord[8];
      mesh.oval(end.p,[.292,.18,.292],{...thread,bone:end.bone},6,4);
    }
  }
}
export function epaulette(mesh){
  const metal={part:'epaulette',bone:'shoulderL',type:'metal',color:'#e6b25c'};
  epauletteBody(mesh,metal);
  tassels(mesh,metal);
}
