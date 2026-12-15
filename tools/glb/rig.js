import {perform,spin} from '../../public/royal/engine.js';
import {pin,hinge} from '../../public/royal/earring.js';
import {cross,norm,matMul,smooth} from '../../public/royal/math.js';
import {sample} from '../../public/choreography.js';

// Bind frames are authored in the same world-space centimetres as the mesh.
// Point each bone's positive Y axis down the limb for editing in Blender.
function frames(duke){
  const joints=new Map();
  function bone(name,parent,pivot,direction=[0,1,0]){
    const y=norm(direction),x=norm(cross(y,Math.abs(y[2])>.95?[0,1,0]:[0,0,1])),z=cross(x,y);
    const bind=[...x,0,...y,0,...z,0,...pivot,1];
    joints.set(name,{name,parent,bind});
  }
  bone('hips',null,[0,102,0]);
  bone('chest','hips',[0,121,0]);
  bone('neck','chest',[0,162,0]);
  bone('head','neck',[0,170,0]);
  bone('fringe','head',[.54,185,6.8],[0,-1,.34]);
  bone('ear','head',pin,[0,-1,0]);
  bone('drop','ear',hinge,[0,-1,0]);
  bone('clasp','chest',[0,duke?157.6:157.8,duke?9.25:9.9],[0,-1,.4]);
  bone('pendant','clasp',[0,155,10],[0,-1,duke?.35:1.05]);
  bone('capeTop','chest',[0,149,-10],[0,-1,-.18]);
  bone('capeMid','capeTop',[0,109,-18],[0,-1,-.21]);
  bone('capeHem','capeMid',[0,64,-27],[0,-1,-.17]);
  for(const side of ['L','R']){
    const s=side==='L'?-1:1;
    bone('lock'+side,'head',[5*s,184,1],[s*.23,-1,0]);
    bone('shoulder'+side,'chest',[8.6*s,158,0],[10*s,-1,0]);
    bone('upperArm'+side,'shoulder'+side,[18.6*s,157,0],[2.4*s,-32,0]);
    bone('forearm'+side,'upperArm'+side,[21*s,125,0],[.8*s,-27,2.7]);
    // The elbow is a separate corrective joint, not an extra forearm link.
    bone('elbow'+side,'upperArm'+side,[21*s,125,0],[0,0,-1]);
    bone('hand'+side,'forearm'+side,[21.8*s,98,2.7],[0,-7.5,1.3]);
    bone('fingers'+side,'hand'+side,[21.8*s,90.5,4],[0,-1,.11]);
    bone('thumb'+side,'hand'+side,[21*s,95,6.4],[-.2*s,-1,.24]);
    bone('thigh'+side,'hips',[8*s,102,0],[s,-47,1.1]);
    bone('shin'+side,'thigh'+side,[9*s,55,1.1],[s,-46,-1.1]);
    bone('foot'+side,'shin'+side,[10*s,9,0],[0,-.28,1]);
    const anchor=[13.4*s,154,duke?11.2:10];
    bone('chain'+side,'chest',anchor,[-s,-1,.16]);
    bone('tassel'+side,'chest',anchor,[0,-1,0]);
  }
  return joints;
}

// Only rigid matrices occur on the stage. Transpose the rotation to invert.
function inverse(m){
  const [a,b,c,,d,e,f,,g,h,i,,x,y,z]=m;
  return [a,d,g,0,b,e,h,0,c,f,i,0,-a*x-b*y-c*z,-d*x-e*y-f*z,-g*x-h*y-i*z,1];
}
function quaternion(m){
  // Select the largest diagonal term, including rotations through 180°.
  const [a,b,c,,d,e,f,,g,h,i]=m;
  const q=a+e+i>0?[f-h,g-c,b-d,1+a+e+i]:
    a>e&&a>i?[1+a-e-i,b+d,c+g,f-h]:
    e>i?[b+d,1+e-a-i,f+h,g-c]:[c+g,f+h,1+i-a-e,b-d];
  const l=Math.hypot(...q);
  return q.map(v=>v/l);
}
function relative(world,parent){
  const local=parent?matMul(inverse(parent),world):world;
  return {translation:[local[12]*.01,local[13]*.01,local[14]*.01],rotation:quaternion(local)};
}
export function rig(file,model){
  const {nodes,skins,scenes}=file.json;
  const framesByName=frames(model.duke);
  const ordered=model.joints.map(name=>{
    const frame=framesByName.get(name);
    if(!frame)throw Error('GLB 관절 기준점 누락 '+name);
    const parent=frame.parent?framesByName.get(frame.parent).bind:null;
    frame.node=nodes.push({name,...relative(frame.bind,parent)})-1;
    return frame;
  });
  const ibm=new Float32Array(16*ordered.length);
  ordered.forEach(({node,parent,bind},i)=>{
    const m=inverse(bind);
    for(let j=12;j<=14;j++)m[j]*=.01;
    ibm.set(m,i*16);
    if(!parent)scenes[0].nodes.push(node);
    else (nodes[framesByName.get(parent).node].children??=[]).push(node);
  });
  skins.push({name:'Royal Rig',skeleton:framesByName.get('hips').node,
    joints:ordered.map(x=>x.node),inverseBindMatrices:file.accessor(ibm,'MAT4')});
  return ordered;
}

// Sample the stage's authored movement. The faint follow-through is a
// deterministic part of the exported take and fades to zero at loop seams.
export const takes=[{name:'Oath',motion:8,seconds:4.3},{name:'Waltz',motion:6,seconds:6.6}];
export function poseAt(duke,take,t){
  const {motion,seconds}=take;
  const character=duke?'duke':'prince';
  const {pose}=sample({character,time:t,motion,motionTime:t});
  const p={time:t,motion,motionTime:t,turn:motion===6?spin(t):0};
  const keys='bodyX bodyY twist sway breath bow salute jump yaw pitch roll wind hair cape jewel chain brooch earring fringe smile mouth browAngle';
  for(const name of keys.split(' '))p[name]=pose[name]??0;
  const envelope=smooth(0,.37,t)*smooth(seconds,seconds-.39,t);
  const lag=Math.sin(3.85*t-.23)*envelope,drift=Math.sin(2.8*t+.5)*envelope;
  const blink=1-smooth(.022,.15,Math.abs(t-(motion===8?1.28:4.94)));
  p.earring+=.21*lag+.18*p.jewel;
  p.fringe+=.18*lag+.34*p.wind;p.chain+=.16*drift;
  p.brooch+=.075*drift;p.breath+=.44*drift;
  for(const side of ['L','R']){
    for(const prefix of ['shoulder','arm','wrist','step','knee','foot','brow']){
      const key=prefix+side;p[key]=pose[key]??0;
    }
    const swing=side==='L'?lag:drift;
    p['eye'+side]=(1+(pose['eye'+side]??0))*(1-blink);
    p['jewel'+side]=swing*.28+.34*p.wind;
    p['lock'+side]=.21*swing+.15*p.wind;
    p['chain'+side]=.23*swing;
  }
  return p;
}
export function animate(file,duke,bones,morphs){
  const {nodes,animations}=file.json;
  for(const take of takes){
    const count=Math.round(take.seconds*30)+1;
    const times=Float32Array.from({length:count},(_,i)=>take.seconds*i/(count-1));
    const input=file.accessor(times,'SCALAR',undefined,true);
    const samplers=[],channels=[];
    const tracks=[];
    function track(node,path,width){
      const values=new Float32Array(count*width);
      tracks.push({node,path,width,values});
      return values;
    }
    const body=bones.map(bone=>({...bone,position:track(bone.node,'translation',3),q:track(bone.node,'rotation',4)}));
    const face=morphs.map(({node,keys})=>({keys,weights:track(node,'weights',keys.length)}));
    for(let i=0;i<count;i++){
      const pose=poseAt(duke,take,i*take.seconds/(count-1));
      const matrices=perform(pose,duke),world=new Map();
      for(const {name,bind} of body)world.set(name,matMul(matrices[name],bind));
      for(const {name,parent,position,q} of body){
        const {translation,rotation}=relative(world.get(name),world.get(parent));
        position.set(translation,3*i);
        // Keep successive quaternion signs on the same hemisphere.
        if(i&&rotation.reduce((sum,x,j)=>sum+x*q[(i-1)*4+j],0)<0){
          for(let j=0;j<4;j++)rotation[j]*=-1;
        }
        q.set(rotation,i*4);
      }
      for(const {keys,weights} of face)keys.forEach(({value},j)=>{weights[i*keys.length+j]=value(pose)});
    }
    for(const {node,path,width,values} of tracks){
      const rest=path==='weights'?nodes[node].weights:nodes[node][path];
      if(values.every((v,i)=>Math.abs(v-rest[i%width])<.000002))continue;
      const type=path==='weights'?'SCALAR':path==='rotation'?'VEC4':'VEC3';
      const output=file.accessor(values,type);
      const sampler=samplers.push({input,output,interpolation:'LINEAR'})-1;
      channels.push({sampler,target:{node,path}});
    }
    animations.push({name:take.name,channels,samplers});
  }
}
