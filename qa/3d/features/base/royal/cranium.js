// Calibrated to the CC0 Blender Studio skull, fitted in character space (cm).
// See qa/3d/anatomy/register.mjs for registration and source measurements.
// The last offsets are art direction for the illustrated faces, not clinical data.
import {bell,smooth,mix,profile} from './math.js';

// y, depth of the nasal bones and frontal bone, overlying relief, existing
// centreline of the illustrated head. Preserve the authored nose tip.
const brow=[
  [175.94,7.917,.819,8.186],[176.72,7.570,.963,7.696],
  [177.32,7.386,1.238,7.668],[177.75,7.588,1.218,7.746],
  [178.16,7.816,1.132,7.813],[178.67,7.903,1.153,7.918],
  [179.30,7.938,1.161,8.038],[180.30,7.892,1.141,8.025],
  [181.55,7.734,1.062,7.640],[182.81,7.167,1.012,7.163],
  [184.16,6.154,.994,6.522],[185.27,4.853,1.142,5.698],
  [186.27,3.126,1.557,4.683]
];
export function browDepth(x,y,duke){
  if(y<=174.38||y>=186.27)return 0;
  const [bone,skin,base]=profile(brow,y);
  const high=smooth(176.84,179.18,y),q=Math.abs(x);
  const weight=mix(bell(q/1.056),bell(q/4.5),high);
  const t=(y-174.38)/1.56;
  const rise=y<175.94?t*t*(1.076-.526*t):bone+skin-base;
  const root=(duke?.151:.106)*bell((y-177.19)/1.01);
  const frontal=(duke?.183:.134)*bell((y-179.32)/1.915);
  const inner=(duke?.529:.476)*bell((q-1.503)/1.482)*bell((y-177.738)/.694)*smooth(0,.743,q);
  return (rise+(.098*bell((y-177.73)/2.81)+root+frontal)*smooth(174.38,175.94,y))*weight*(duke?.963:1)+inner;
}

// Paired maxillae, zygomatic arch, orbital floor, eye cavity, upper rim.
// Each column carries the sampled bone and the forward soft-tissue projection
// separately. The cornea spans the hollow, it never sinks to the bony floor.
const sides=[1.44,2.22,3.08,4.02,4.79,5.42];
const sockets=[
  [173.34,6.852,6.148,5.779,5.682,4.994,3.91, 1.72,1.82,1.73,1.18,1.09,.58],
  [174.14,6.962,6.412,6.336,6.274,5.447,4.109, 1.32,1.49,1.24,.86,.94,1.02],
  [174.71,7.083,6.629,6.399,6.28,5.617,4.598, .98,1.16,1.151,.89,.855,.742],
  [175.3,6.9,6.296,5.576,5.873,5.396,4.715, .919,1.28,1.72,1.03,.79,.523],
  [175.94,6.604,4.317,4.351,4.567,5.143,4.568, .852,2.97,2.79,2.06,.732,.386],
  [176.72,5.382,4.109,4.096,4.484,5.14,4.508, 1.81,3.029,2.921,1.94,.615,.324],
  [177.32,5.49,4.261,4.156,4.72,5.336,4.645, 1.958,3.063,2.956,1.867,.57,.332],
  [177.75,7.061,4.602,4.522,5.358,5.84,5.05, .87,3.19,2.963,1.611,.465,.354],
  [178.16,7.464,6.709,6.636,6.479,6.156,5.405, .81,1.38,1.217,.81,.545,.402],
  [178.67,7.842,7.428,7.156,6.84,6.27,2.302, .884,1.05,.91,.723,.571,3.732],
  [179.3,7.901,7.711,7.412,6.793,6.13,3.027, .956,.941,.821,.787,.754,3.082],
  [180.3,7.753,7.544,7.159,6.593,5.973,4.131, 1.058,1.017,.878,.708,.583,1.606]
].map(([y,...a])=>[y,...a.slice(0,6).map((v,k)=>v+a[k+6])]);
export function facialPlane(z,x,y,duke){
  const q=Math.abs(x);
  if(q<=1.05||q>=5.77||y<=173.34||y>=180.3)return z;
  const w=smooth(1.05,2.2,q)*smooth(5.77,4.7,q)*smooth(173.34,174.42,y)*smooth(180.3,179,y);
  const row=profile(sockets,y);
  const [face]=profile(sides.map((x,i)=>[x,row[i]]),q);
  // A shallow bowl under the rim, with a gradual return at the canthus.
  // Preserve both outer corners when the far lid rotates away.
  const eye=-(duke?.435:.357)*bell((q-3.04)/1.36)*bell((y-176.74)/1.42);
  const rim=(duke?.119:.189)*bell((q-4.535)/.87)*bell((y-176.735)/1.432);
  const temple=.227*bell((q-5.325)/.409)*bell((y-176.665)/1.128);
  return mix(z,face,duke?.58*w:.64*w)+w*(eye+rim)+
    temple*smooth(5.77,5.39,q)*smooth(173.34,174.71,y)*smooth(180.3,179.14,y);
}

// Midpoint of the paired mandibular condyles. Use the opening arc at full
// articulation as a morph target so WebGL, exports and recorded takes agree.
export const hinge=[4.757,175.021,.261],openAngle=.049;
export const jawLine={base:167.285,point:7.566,duke:.449,prince:.487,dukeBack:.682,princeBack:1.01};
export const jawHeight=(y,z,duke)=>y-jawLine.base+(duke?jawLine.duke:jawLine.prince)*(z-jawLine.point);
export const ramusDepth=(y,z,duke)=>z-(duke?jawLine.dukeBack:jawLine.princeBack)+.408*(y-170.19);
const c=Math.cos(openAngle)-1,s=Math.sin(openAngle);
export function jawTravel(y,z){
  const h=y-hinge[1],d=z-hinge[2];
  return [c*h-s*d,s*h+c*d];
}
