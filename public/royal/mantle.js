// Rêverie mantle. Each cross-section runs from the spine around the upper arm
// to the opening. Bind the two lips of the cloth to the same joints as its shell.
import {add,sub,mul,norm,cross,mix,lerp,clamp,smooth,bell,curve,tau} from './math.js';
import {weave,heraldry} from './mantle-embroidery.js';
import {ermine,epaulette} from './mantle-shoulders.js';

// y, spine z, four intermediate x/z pairs, outer hem x/z.
// Both pins meet the breast chains at ±13.4,154. Let the sleeve emerge through
// the openings at the elbow, then keep the train behind the moving forearms.
const sections=[
  [161.8,-6.67,  5.5,-5.5,8.8,-2.4,10.65,1.8,11.9,6.49,13.4,9.5],
  [154.1,-11.9,  9.7,-11.3,18.2,-7.8,22.64,-1.5,21.6,6.8,13.1,10.4],
  [145.7,-13.9,  9.7,-13,19.8,-10,  26.6,-4.7, 27.4,5.2, 16.2,10.7],
  [136.9,-15.4, 10.3,-14,21.2,-11.7,28.3,-6.9, 29.5,2.1, 25.4,7.4],
  [125.5,-16.8, 10.6,-16,21.7,-13.9,29.2,-10.4,31.9,-6.4,27.7,-5.2],
  [107.2,-20.2, 11.1,-19,22.5,-16.8,30.3,-13.2,33.5,-8.1,27.1,-5.5],
  [86.7,-24.1,  12,-23,  25.5,-19.8,33.9,-14.8,36.6,-8.9,28.3,-6],
  [65.2,-27.7,  13.7,-26,27.2,-22.5,36.7,-16.3,40.7,-9.1,29,-5.4],
  [42.6,-30.1,  15.4,-29,29.7,-24.1,38.1,-17.4,43.7,-9.0,30,-4.3],
  [22.8,-33.2,  16,-32.7,31.3,-27.4,41.4,-20.1,45.8,-8.7,31.7,-3.1]
];

// Heights across each top rail form the saddle over the shoulder.
const shoulderY=[
  [161.8,161.8,161.8,161.58,159.12,154],
  [154.1,155.4,157.9,160.8,158.22,148.4],
  [145.7,145.7,146.7,151,151.7,143.8],
  ...sections.slice(3).map(q=>Array(6).fill(q[0]))
];
const cols=132,rows=54;
const gray=v=>[v,v,v];
const verticalUV=v=>(sections[0][0]-curve(sections,v)[0])/139;
function bind(t,x,y,side){
  // Keep both the upper fold over the deltoid and its lining on the same
  // joints as the sleeve. Let go near the elbow so the forearm is free.
  if(y>=116){
    const lift=smooth(.29,.51,t)*smooth(116,133,y)*smooth(10.4,17.2,x);
    if(y>150&&lift>.98)return ['upperArm'+side,'shoulder'+side,.94*smooth(150,160,y)];
    return ['chest',(y>=153?'shoulder':'upperArm')+side,lift];
  }
  if(y>108)return ['chest','capeTop',(116-y)/8];
  if(y>88)return ['capeTop','capeMid',(108-y)/20];
  return ['capeMid','capeHem',clamp((88-y)/62)];
}
function loom(duke){
  const cells=[];
  for(let j=0;j<=rows;j++){
    const v=j/rows,stops=curve(sections,v),y=stops[0];
    const height=curve(shoulderY,v).map(h=>[h]);
    const rail=[[0,stops[1]]];
    for(let k=2;k<stops.length;k+=2)rail.push(stops.slice(k,k+2));
    const line=[];
    for(let i=0;i<=cols;i++){
      const u=i/cols,s=u<.5?-1:1,a=Math.abs(2*u-1);
      // The prince's cloak runs diagonally from his right clasp to the left
      // shoulder blade. Its far edge reappears in the flare of the lower train.
      const opened=!duke&&s<0;
      const exposure=opened?.39+.11*smooth(.15,.6,v)+.23*smooth(.58,1,v):1;
      const t=a*exposure/(exposure+a*(1-exposure));
      let [x,z]=curve(rail,t);
      const [x1,z1]=curve(rail,t-.004),[x2,z2]=curve(rail,t+.004);
      const n=norm([z2-z1,0,x1-x2]);
      const pleat=a*mix(5.75,4.65,Number(opened))+.084*Math.sin(v*7+1.9*s)+.13*v*s;
      const wave=.76*Math.cos(tau*pleat)+.24*Math.cos(2*tau*pleat+.73)
        +.18*Math.sin(3*tau*pleat-.62*s)-.45*bell((a-.92)/.065);
      const mantle=smooth(.48,.85,t)*(1-smooth(.12,.46,v));
      const fan=Math.sin((1-t)*24+v*32+v*v*7)*mantle;
      const radial=(.36+1.75*smooth(0,1,v))*wave+.56*fan;
      const loosen=smooth(0,.15,v)+.26*(1-smooth(0,.15,v))*smooth(.2,.7,t)*(1-smooth(.85,1,t));
      const fullness=(!duke?1-.17*smooth(.31,.88,v):1);
      x=x*fullness+radial*n[0]*loosen*smooth(.0,.04,t);
      z+=radial*n[2]*loosen;
      const tuck=smooth(.61,.95,t)*smooth(0,.12,v)*(1-smooth(.1,.34,v));
      const pleats=.66*Math.sin((v+.6*t-.6)*69)*tuck;
      z+=.5*tuck+pleats;
      let h=curve(height,t)[0]+pleats*.48;
      h+=smooth(.72,1,v)*(1.48*wave+1.68*Math.cos(7*t)-.9-.7*s);
      // The prince's bare arm can swing without tugging at the back opening.
      const support=opened?t*smooth(135,153,h):t;
      const bone=bind(support,x,h,s<0?'L':'R');
      const tone=clamp(.92+.21*wave+.12*fan+.16*pleats-.13*(1-smooth(0,.27,v)),.53,1.15);
      line.push({p:[s*x,h,z],bone,tone,uv:[u,(sections[0][0]-y)/139]});
    }
    cells.push(line);
  }
  return cells.map((line,j)=>line.map((q,i)=>{
    const ax=sub(line[Math.min(i+1,cols)].p,line[Math.max(0,i-1)].p);
    const ay=sub(cells[Math.min(j+1,rows)][i].p,cells[Math.max(0,j-1)][i].p);
    return {...q,n:norm(cross(ax,ay))};
  }));
}

function facing(mesh,edge,velvet,braid){
  // Continue the embroidered band across the right shoulder. The outer edge
  // shares the velvet shell's vertices, right down to the breast pin.
  const collar=[
    [5.4,161.5,-4.6],[5.4,161.65,-3.2],[5.65,161.77,-1.65],
    [5.78,161.72,.6],[5.92,161.35,3.2],[6.3,160.5,5.72],
    [7.42,159.11,7.48],[9.32,157.19,8.44],[12.1,154.34,9.4]
  ];
  const width=52;
  const point=(u,v)=>{
    const q=edge[cols-width+Math.round(width*u)];
    const p=lerp(curve(collar,u),q.p,v);
    p[1]+=.23*Math.sin(Math.PI*v);
    const w=mix(.42*smooth(.7,1,u),q.bone[2],v);
    return {p,bone:['chest','shoulderR',w],uv:[.005+.055*v,.006+.169*u]};
  };
  mesh.grid(width,8,velvet,point);
  mesh.tube(Array.from({length:width+1},(_,i)=>point(i/width,0)),.16,braid,7);
}

function cloth(mesh,duke){
  const cloth=loom(duke);
  const outer={part:'cape',type:'velvet',map:'mantle-woven',wave:'cape',bone:'chest'};
  const inner={part:'cape',type:'silk',color:duke?'#771332':'#1f285d',wave:'cape',bone:'chest'};
  const braid={part:'cape',type:'metal',color:duke?'#bdb5bd':'#e6b665',wave:'cape',bone:'chest'};
  const seam={...braid,color:duke?'#746b7b':'#955920'};
  mesh.texture(outer.map,weave(duke));
  const at=(u,v)=>cloth[Math.round(v*rows)][Math.round(u*cols)];
  mesh.grid(cols,rows,outer,(u,v)=>{
    const q=at(u,v);
    return {...q,c:gray(q.tone)};
  });
  mesh.grid(cols,rows,inner,(u,v)=>{
    const q=at(1-u,v);
    const ao=.7+.29*v-.10*Math.sin(3*u*tau)+.12*(1-q.tone);
    return {p:add(q.p,mul(q.n,-.18)),bone:q.bone,c:gray(ao)};
  });
  // The fabric turns in beneath the gold cord and tucks under the jacket
  // collar, including at the raised shoulder and at the breast fastener.
  mesh.grid(cols,4,inner,(u,v)=>{
    const q=at(u,0),[x,y,z]=q.p;
    return {p:[x*(1-.21*v),y-3.25*v,z*(1-.38*v)],bone:q.bone,c:gray(.89-.4*v)};
  });
  if(!duke)facing(mesh,cloth[0],outer,braid);
  // Trace the complete perimeter, including a narrow selvedge at the shoulder.
  const hem=[...cloth[0],...cloth.slice(1).map(row=>row[cols]),...cloth[rows].slice(0,cols).reverse(),
    ...cloth.slice(0,rows).reverse().map(row=>row[0])];
  const neck=q=>q.uv[1]===0;
  const border=hem.map(q=>({p:add(q.p,mul(q.n,neck(q)?.066:-.09)),bone:q.bone}));
  mesh.tube(border,hem.map(q=>neck(q)?.209:.156),braid,7);
  for(const i of [2,cols-2]){
    const cord=cloth.map(row=>row[i]);
    mesh.tube(cord.map(q=>({p:add(q.p,mul(q.n,.055)),bone:q.bone})),.113,seam,5);
  }

  // The appliqué uses the exact vertices of the ground fabric. Preserve the
  // pleats under the crest even while the cape hem and shoulder are rotating.
  const width=38,first=8,last=28,top=verticalUV(first/rows),height=verticalUV(last/rows)-top;
  mesh.texture('mantle-crest',heraldry(duke));
  mesh.grid(width,last-first,{...braid,part:'crest',map:'mantle-crest',color:'#ffffff',cutout:true},(u,v)=>{
    const q=cloth[first+Math.round(v*(last-first))][(cols-width)/2+Math.round(u*width)];
    return {p:add(q.p,mul(q.n,.083)),bone:q.bone,c:gray(q.tone),uv:[u,(q.uv[1]-top)/height]};
  });
}

export function mantle(mesh,duke){
  cloth(mesh,duke);
  if(duke)ermine(mesh);
  else epaulette(mesh);
}
