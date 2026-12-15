// Register both sides together, preserving the socket and TMJ on each side.
// All working values are in cm. These are artistic proportions, not CT data.
import fs from 'node:fs';
import {profile,smooth,mix} from '../../../public/royal/math.js';

const buffer=fs.readFileSync(new URL('study.bin',import.meta.url));
export const [count,triangles,split]=new Uint32Array(buffer.buffer,buffer.byteOffset,3);
const raw=new Int16Array(buffer.buffer,buffer.byteOffset+12,count*3);
export const index=new Uint32Array(buffer.buffer.slice(buffer.byteOffset+12+6*count),0,triangles*3);
// Reference height, scene height, facial breadth, sagittal and caudal scale.
// Register at the incisors, the infraorbital margins and the orbit centres.
// Compress the rear of the cranium to leave hair volume over the occiput.
const stations=[
  [0,167.76,.678,.853,.83],[1.06,168.53,.702,.844,.83],
  [2.16,169.48,.771,.831,.83],[4.09,170.97,.827,.815,.83],
  [5.35,171.87,.857,.817,.83],[7.1,173.34,.877,.826,.83],
  [8.58,174.69,.883,.815,.836],[9.32,175.36,.878,.805,.844],
  [10.8,176.7,.879,.805,.855],[11.62,177.5,.883,.814,.857],
  [12.56,178.36,.889,.835,.843],[13.8,179.47,.901,.874,.837],
  [15.33,180.84,.911,.916,.84],[17,182.45,.912,.909,.846],
  [18.62,184.05,.913,.909,.854],[20,185.59,.911,.889,.812],
  [21.44,187.51,.89,.822,.819]
];
function fit(x,h,z){
  const [base,width,front,back]=profile(stations,h);
  const ramus=smooth(5.4,1.45,h)*smooth(7.88,2.24,z);
  const t=smooth(-2,3,z);
  return [x*width,base+ramus*.735,z*mix(back,front,t)];
}
export function scan(){
  const points=new Float32Array(count*3);
  let k=0;const centre=[0,0,0];
  for(let i=0;i<count;i++){
    const x=raw[i*3]/1000,h=raw[i*3+1]/1000,z=raw[i*3+2]/1000;
    const p=fit(x,h,z);
    points.set(p,i*3);
    if(i>=split&&h>8.7&&z<1.5){
      k++;centre[0]+=Math.abs(p[0]);centre[1]+=p[1];centre[2]+=p[2];
    }
  }
  const hinge=centre.map(v=>+(v/k).toFixed(3));
  return {points,hinge};
}
export function samples(points){
  function surface(x,h,r=.157){
    let n=0,t=0,best=-20;
    for(let i=0;i<points.length;i+=3){
      const q=Math.abs(points[i]),y=points[i+1],z=points[i+2],d=(q-x)**2+(y-h)**2;
      if(d<r*r&&z>0)best=Math.max(best,z);
    }
    for(let i=0;i<points.length;i+=3){
      const q=Math.abs(points[i]),y=points[i+1],z=points[i+2],d=(q-x)**2+(y-h)**2;
      if(d>=r*r||z<best-.31||z<0)continue;
      const w=(1-d/r**2)**2;
      n+=w;t+=w*z;
    }
    return n?+(t/n).toFixed(3):null;
  }
  return [168.5,169.3,170.12,170.98,171.8,172.52,173.34,174.14,174.71,
    175.3,175.94,176.72,177.32,177.75,178.16,178.67,179.3,180.3,181.55,182.81,184.16,185.27,186.27]
    .map(y=>[y,...[.092,.491,.955,1.44,2.22,3.08,4.02,4.79,5.42].map(x=>surface(x,y,.206))]);
}
