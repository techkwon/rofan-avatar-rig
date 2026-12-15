// Right-handed directions in cm. Matrices are column-major, with points on the right.
export const PI=Math.PI, tau=2*PI;
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const mix=(a,b,t)=>a+(b-a)*t;
export function smooth(a,b,x){const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
export const bell=x=>Math.exp(-x*x);
export const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const lerp=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
export const norm=a=>mul(a,1/(Math.hypot(a[0],a[1],a[2])||1));
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function matMul(a,b){
  const out=new Float32Array(16);
  for(let j=0;j<16;j+=4)for(let i=0;i<4;i++)out[i+j]=a[i]*b[j]+a[i+4]*b[j+1]+a[i+8]*b[j+2]+a[i+12]*b[j+3];
  return out;
}
export function transform(m,p,w=1){
  const x=p[0],y=p[1],z=p[2];
  return [m[0]*x+m[4]*y+m[8]*z+m[12]*w,m[1]*x+m[5]*y+m[9]*z+m[13]*w,m[2]*x+m[6]*y+m[10]*z+m[14]*w];
}
export function rotate(x=0,y=0,z=0,pivot=[0,0,0]){
  const a=Math.cos(x),b=Math.sin(x),c=Math.cos(y),d=Math.sin(y),e=Math.cos(z),f=Math.sin(z);
  const m=[c*e,c*f,-d,0,b*d*e-a*f,b*d*f+a*e,b*c,0,a*d*e+b*f,a*d*f-b*e,a*c,0,0,0,0,1];
  const t=sub(pivot,transform(m,pivot));
  m[12]=t[0];m[13]=t[1];m[14]=t[2];
  return m;
}
export function curve(keys,t){
  const n=keys.length-1,x=clamp(t)*n,i=Math.min(n-1,Math.floor(x)),v=x-i;
  const a=keys[Math.max(0,i-1)],b=keys[i],c=keys[i+1],d=keys[Math.min(n,i+2)];
  return b.map((k,j)=>k+.5*v*((c[j]-a[j])+v*((2*a[j]-5*k+4*c[j]-d[j])+v*(3*(k-c[j])+d[j]-a[j]))));
}
export function randomStream(seed=3){
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};
}

export function profile(rows,y){
  let i=0;
  while(i<rows.length-2&&y>rows[i+1][0])i++;
  const a=rows[Math.max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[Math.min(rows.length-1,i+2)];
  const dy=c[0]-b[0],t=clamp((y-b[0])/dy);
  return b.slice(1).map((v,j)=>{
    const k=j+1,m=dy*(c[k]-a[k])/(c[0]-a[0]),n=dy*(d[k]-b[k])/(d[0]-b[0]);
    return mix(v,c[k],t*t*(3-2*t))+t*(1-t)*(m*(1-t)-n*t);
  });
}
