import {tau,clamp,mix,bell} from './math.js';

export const rim=duke=>duke?'#c6b9bc':'#e0b56e';
export const enamel=duke=>duke?'#c60b35':'#1a42ad';
export const grey=k=>[k,k,k];
export const samples=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));

// Each profile is an ordered series of [height, centre x, centre z,
// half width, half depth]. Extra channels describe local surface detail.
// Linear height avoids overshoot when a tightly bevelled rim meets a shaft.
export function section(rows,v){
  const x=clamp(v)*(rows.length-1),i=Math.min(rows.length-2,Math.floor(x)),t=x-i;
  const a=rows[Math.max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[Math.min(rows.length-1,i+2)];
  return b.map((k,j)=>{
    if(!j)return mix(k,c[j],t);
    const q=k+.5*t*((c[j]-a[j])+t*(2*a[j]-5*k+4*c[j]-d[j]+t*(3*(k-c[j])+d[j]-a[j])));
    return clamp(q,Math.min(k,c[j]),Math.max(k,c[j]));
  });
}

// The angular seam is at the back. Mirroring the UV while keeping positive
// winding gives the same outboard placement on both arms and legs.
export function tailoring(mesh,sign,material,profile,columns,density,build){
  let lastV,row;
  mesh.grid(columns,(profile.length-1)*density,{...material,wrap:true},(u,v)=>{
    if(v!==lastV){row=section(profile,v);lastV=v}
    const f=sign>0?u:1-u,a=(f-.5)*tau;
    return build(row,f,Math.sin(a),Math.cos(a));
  });
}

// A fold has a dark valley, a rounded return and a soft secondary ridge.
export function fold(d){
  return .78*bell(d-.99)-bell(d*1.38)+.27*bell(d+1.24);
}

// Prong setting in the local tangent plane, raised off the cloth. The
// ruby is cut like a marquise, the sapphire has a scalloped oval bezel.
export function badge(mesh,duke,part,bone,centre,angle,scale){
  const mat={type:'metal',color:rim(duke),part,bone};
  const c=Math.cos(angle),s=Math.sin(angle);
  const point=(x,y,z)=>[centre[0]+scale*(x*c+z*s),centre[1]+scale*y,centre[2]+scale*(z*c-x*s)];
  const rotation=[0,angle,0],size=r=>r.map(n=>n*scale);
  const outline=duke?4:14;
  const stone={...mat,type:'jewel',color:enamel(duke)};
  mesh.oval(point(0,0,.08),size([1.25,1.61,.31]),mat,outline,6,rotation);
  const wire=samples(outline,t=>point(Math.sin(t*tau)*.96,Math.cos(t*tau)*1.26,.36));
  mesh.tube(wire,.115*scale,mat,6);
  mesh.gem(point(0,0,.42),size([.8,1.08,.52]),stone,duke?4:10,rotation);
  for(let i=0;i<4;i++){
    const dx=Math.sin(i*tau/4),dy=Math.cos(i*tau/4);
    const pin=point(dx*1.01,dy*1.29,.37);
    mesh.oval(pin,size([.19,.19,.18]),mat,7,4,rotation);
  }
  for(const side of [-1,1]){
    const fillet=point(0,1.91*side,.09);
    mesh.oval(fillet,size([.4,.49,.21]),mat,8,4,rotation);
    mesh.gem(point(0,1.91*side,.27),size([.235,.32,.14]),stone,6,rotation);
  }
}
