import {tau,clamp,mix,lerp,smooth,bell,sub,norm,cross} from './math.js';
import {rim,enamel,grey,section} from './limb-detail.js';
import {gloveDye} from './limb-textiles.js';

// The palm faces the hip, thumb forward. The dorsal plane is slightly
// squared off along the metacarpals. A gathered wrist sits inside the cuff.
const palm=[
  [91.72,21.8,4.09,1.29,3.93],[92.3,21.8,3.91,1.43,4.04],
  [93.5,21.8,3.65,1.63,3.98],[94.94,21.82,3.36,1.73,3.78],
  [95.98,21.83,3.12,1.8,3.62],[96.38,21.84,3.04,1.86,3.57],
  [96.72,21.83,2.98,1.83,3.5],[97.13,21.8,2.89,1.93,3.54],
  [97.5,21.83,2.82,1.96,3.45],
  [98.8,21.82,2.66,1.89,3.15],[99.38,21.76,2.61,1.74,2.98]
];
const power=(v,q)=>Math.sign(v)*Math.abs(v)**q;
function dorsal(row,sign,x,z){
  const [y,cx,cz,rx,rz]=row;
  const t=smooth(89.4,90.8,y)*(1-smooth(91.2,95.2,y));
  const zp=cz+power(z,.92)*rz;
  const tendon=.097*t*(.47+.53*Math.cos((zp-1.12)*3.2));
  const pad=.24*bell((y-93.57)/1.72)*bell((zp-5.83)/1.59);
  const xp=cx+power(x,.84)*(rx+(x>0?tendon:pad));
  const c=.98+tendon*.42+Math.min(0,x)*.085-.073*bell((y-96.72)/.22);
  return {p:[sign*xp,y,zp],c:grey(c)};
}

// Each ring is perpendicular to the local direction of its phalanx. Varying
// the radius at the knuckles leaves a narrow crease in the leather.
const rays=16;
function digitLoops(sign,rings){
  return rings.map((top,i)=>{
    const prev=rings[Math.max(0,i-1)],next=rings[Math.min(rings.length-1,i+1)];
    const tangent=norm(sub(next,prev)),axis=norm(cross(tangent,[0,0,1]));
    const normal=cross(axis,tangent);
    return Array.from({length:rays},(_,k)=>{
      const a=k/rays*tau,x=Math.sin(a)*top[3],z=Math.cos(a)*top[3]*.95;
      const p=[0,1,2].map(j=>top[j]+x*axis[j]+z*normal[j]);
      p[0]*=sign;
      return {p,c:grey(top[4]*(.95+.05*Math.sin(a)))};
    });
  });
}
function digit(mesh,sign,mat,bend,loops,weight){
  const count=loops.length-1;
  mesh.grid(rays,count,{...mat,wrap:true},(u,v)=>{
    const d=loops[Math.round(v*count)][Math.round((sign<0?1-u:u)*rays)%rays];
    return {...d,bone:[mat.bone,bend,weight(d.p[1])]};
  });
}

// z at the knuckle, knuckle height, length, knuckle radius, relaxed bend,
// lateral separation towards the tip, and depth across the knuckle arc.
const lengths=[
  [6.91,90.86,8.86,.976,1.88,.61,-.17],
  [4.96,90.57,9.51,1.005,2.48,.37,.09],
  [3.03,90.84,9.05,.967,2.89,.21,.04],
  [1.26,91.32,7.55,.84,3.31,.04,-.22]
];
const phalanges=[
  [.14,.99,1],[.28,.9,.98],
  [.4,.919,1.04],[.444,.9,1.02],[.473,.842,.87],[.501,.869,.99],
  [.613,.806,.97],[.701,.794,.98],[.735,.761,.91],[.769,.776,.99],
  [.872,.735,1],[.927,.72,1],[.961,.62,1.04],[.991,.37,.99],[1,.018,.93]
];
function fingerRows(dims){
  const [z,y,length,r,bend,spread,offset]=dims;
  return phalanges.map(([t,width,tone])=>{
    const flex=.32*t+.68*t*t*t;
    return [21.79+offset-bend*flex,y-length*t+.195*bend*t*t*t,
      z+spread*t-.21*flex,width*r,tone];
  }).reverse();
}

const curlWeight=y=>smooth(91.07,88.59,y);
function knuckles(mesh,sign,side,mat){
  const bend='fingers'+side;
  const fingers=lengths.map(dims=>digitLoops(sign,fingerRows(dims)));
  const ends=fingers.map(loops=>loops[loops.length-1]);
  // Share each web vertex between the two adjoining fingers. The perimeter
  // of their four base loops is also the first row of the palm, so even
  // under a full curl all five surfaces have identical positions and skin.
  for(let i=1;i<ends.length;i++){
    const a=ends[i-1][rays/2],b=ends[i][0];
    a.p=b.p=lerp(a.p,b.p,.5);
    a.c=b.c=grey(.86);
  }
  for(const loops of fingers)digit(mesh,sign,mat,bend,loops,curlWeight);
  const columns=rays*4,bridge=7,rows=(palm.length-1)*2+bridge;
  mesh.grid(columns,rows,{...mat,wrap:true,color:'#ffffff',map:'arm-glove'},(u,v)=>{
    const j=Math.round(v*rows),col=Math.round((sign<0?1-u:u)*columns);
    const k=Math.min(col,columns-col),i=Math.min(3,Math.floor(k/(rays/2)));
    const arc=k-i*(rays/2),front=col<=columns/2;
    const base=ends[i][(front?arc:rays-arc)%rays];
    const t=2*k/columns,z=mix(1-2*t,Math.cos(t*Math.PI),.32);
    const x=(front?1:-1)*Math.sqrt(Math.max(0,1-z*z));
    const row=section(palm,(j-bridge)/(rows-bridge)),upper=dorsal(row,sign,x,z);
    if(j<bridge){
      const f=j/bridge,s=smooth(0,1,f);
      const p=lerp(base.p,upper.p,s);
      p[1]=mix(base.p[1],upper.p[1],f);
      return {p,c:lerp(base.c,upper.c,s),uv:[col/columns,0],bone:[mat.bone,bend,curlWeight(p[1])]};
    }
    return {...upper,uv:[col/columns,clamp((row[0]-91.72)/5)],
      bone:[mat.bone,'forearm'+side,smooth(96.8,99.4,row[0])]};
  });
}

export function glove(mesh,duke,sign,side){
  const part='glove'+side,bone='hand'+side;
  const mat={bone,part,color:gloveDye(duke),type:duke?'leather':'silk'};
  knuckles(mesh,sign,side,mat);
  // The opposing thumb has its own pivot. Its inner pad overlaps the palm
  // throughout the bend, preventing the web between thumb and index opening.
  const thumb=[
    [18.22,87.86,7.51,.021,.89],[18.22,87.99,7.59,.49,.98],
    [18.21,88.26,7.72,.73,1.03],[18.21,88.81,7.84,.85,1.01],
    [18.33,89.47,7.86,.913,.989],[18.48,90.05,7.89,.917,.94],
    [18.56,90.28,7.83,.87,.88],[18.62,90.57,7.78,.96,1.035],
    [18.79,91.29,7.55,1.03,1],[19.05,92.18,7.24,1.15,.995],
    [19.52,93.08,6.96,1.27,1.03],[20.04,93.91,6.57,1.35,.99],
    [20.61,94.72,6.06,1.22,.94],[21.25,95.35,5.61,.85,.89],
    [21.54,95.84,5.32,.18,.87]
  ];
  digit(mesh,sign,mat,'thumb'+side,digitLoops(sign,thumb),y=>1-smooth(92,95.35,y));
  // Single signet ring on the visible oath hand.
  if(sign===-1){
    const ring=fingerRows(lengths[2]),r=ring[13];
    const base=mat.bone;
    const joint=[base,'fingers'+side,curlWeight(r[1])];
    const metal={part,bone:joint,type:'metal',color:rim(duke)};
    mesh.grid(16,4,{...metal,wrap:true},(u,v)=>{
      const a=tau*u,y=(v-.5)*.61,R=r[3]+.057+.06*Math.sin(v*Math.PI);
      return [sign*(r[0]+Math.sin(a)*R+y*.18),r[1]+y-.17*Math.sin(a),r[2]+R*.96*Math.cos(a)];
    });
    const outside=sign*(r[0]+r[3]);
    const pos=[outside,r[1]-.14,r[2]],rot=[0,sign*Math.PI*.5,0];
    mesh.oval(pos,[.55,.49,.24],metal,10,5,rot);
    mesh.gem([outside+sign*.18,pos[1],pos[2]],[.38,.32,.22],
      {...metal,color:enamel(duke)},8,rot);
  }
}
