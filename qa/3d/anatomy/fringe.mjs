// node qa/3d/anatomy/fringe.mjs [--lab] [--lite] [--glb]
// Sample moving fringe vertices in the head frame. Distances are along local
// +Z, not the surface normal. This does not test the interior of triangles.
import assert from 'node:assert/strict';
const folder=process.argv.includes('--lab')?'../portrait-lab/public/':'../../../public/';
const glb=process.argv.includes('--glb');
globalThis.regaliaLowMemory=process.argv.includes('--lite');
globalThis.document={querySelectorAll:()=>[]};
const {Atelier,stride,fabrics}=await import(folder+'royal/atelier.js');
const {hair}=await import(folder+'royal/hair.js');
const {zAt,forehead}=await import(folder+'royal/sculpt.js');
const {perform}=await import(folder+'royal/engine.js');
const {transform,lerp,sub,smooth,mix,clamp}=await import(folder+'royal/math.js');
const {scenes,sample}=await import(folder+'choreography.js');
const {groups,params,manual}=await import(folder+'controls.js');
for(const [,,rows] of groups)for(const [key,,min=-1,max=1,rest=0] of rows){
  params[key]={min,max,rest};manual[key]=rest;
}

function fringe(duke){
  const mesh=new Atelier();hair(mesh,duke);
  const {vertices,indices,batches,joints}=mesh.finish();
  const set=new Set();
  for(const b of batches)if(b.part==='fringe')
    for(let i=b.start;i<b.start+b.count;i++)set.add(indices[i]);
  assert(set.size>0);
  return Array.from(set,id=>{
    const v=vertices.subarray(stride*id,stride*(id+1));
    assert(v[15]===4&&joints[v[12]]==='head'&&joints[v[13]]==='fringe');
    if(!glb)assert(v[18]>.5);
    let weight=v[14];
    if(glb&&Math.abs(v[0])<4&&v[1]<182.3){
      const gap=v[2]-zAt(v[0],v[1],duke);
      weight=Math.min(weight,Math.max(0,(gap-.03)/1.5));
    }
    return {id,v,weight};
  });
}

// Texture coordinates contain a half-texel offset. Decoding the two RG8
// channels is linear, so decode each texel before bilinear interpolation.
function field({width,height,pixels}){
  assert(width===64&&height===160&&pixels.length===width*height*2);
  const at=(u,v)=>{
    const i=2*(v*width+u);
    return (pixels[i]+pixels[i+1]/255)/16;
  };
  return (x,y,z)=>{
    const q=Math.abs(x),h=y-172;
    const mask=(1-smooth(3.36,4.4,q))*smooth(.1,1.32,h)*(1-smooth(9.8,11.2,h));
    if(!mask)return z;
    const u=clamp(q*14,0,width-1),v=clamp(h*14,0,height-1);
    const a=Math.floor(u),b=Math.floor(v);
    const row=j=>mix(at(a,j),at(Math.min(a+1,width-1),j),u-a);
    const overlap=mix(row(b),row(Math.min(b+1,height-1)),v-b)+.095-z;
    return z+.5*mask*(overlap+Math.sqrt(overlap*overlap+.0064));
  };
}

// Match the wave=4 shader before blending the two matrices. Both matrices
// include the parent head motion, so undo it using its orthonormal basis.
function local(v,p,b,weight){
  const f=Math.sin(p.time*3.26+17*v[16]+.38*v[1]),w=glb?0:v[17];
  const wind=p.wind*(.57+.29*f)+.071*f;
  const point=[v[0]+w*(.29*p.hair+wind),v[1]+w*(.14*f+.21*p.wind),
    v[2]+w*(-.42*p.wind+.12*p.hair)];
  const h=b.head,d=sub(lerp(transform(h,point),transform(b.fringe,point),weight),h.subarray(12));
  return [0,4,8].map(i=>d[0]*h[i]+d[1]*h[i+1]+d[2]*h[i+2]);
}

async function trials(character){
  const idle=[],roles=[],extreme=[];
  if(glb){
    // Every exported key time. The GLB has the rig, not the vertex shader.
    const {takes,poseAt}=await import('../../../tools/glb/rig.js');
    const clips={};
    for(const take of takes){
      const n=Math.round(take.seconds*30);
      clips[take.name]=Array.from({length:n+1},(_,i)=>poseAt(character==='duke',take,i*take.seconds/n));
    }
    for(let i=-6;i<=6;i++)for(let j=-6;j<=6;j++)
      extreme.push({...manual,time:0,hair:i/6,fringe:j/6});
    return {...clips,extreme};
  }
  const phases=Array.from({length:12},(_,i)=>i*2*Math.PI/(3.26*12));
  for(const time of phases){
    idle.push({...manual,time});
    for(const wind of [0,1])for(const hair of [-1,0,1])for(const fringe of [-1,0,1]){
      if(!wind&&!hair&&!fringe)continue;
      extreme.push({...manual,wind,hair,fringe,time});
    }
  }
  // Exercise the actual role offsets and spring integration at 60 Hz.
  // Give each scene fresh spring state and sample 4 frames per second.
  for(const [scene,role] of scenes[character].entries()){
    const {poseSolver}=await import(folder+'physics.js?'+character+scene);
    const solve=poseSolver(),duration=role.lines.reduce((s,line)=>s+line.duration,0);
    for(let i=0;i<duration*60;i++){
      const time=i/60,{pose}=sample({time,character,scene,sceneTime:time});
      const p=solve(time,1/60,pose,{idle:true,breathe:true,physics:true});
      if(i%15===0)roles.push({...p,scene});
    }
  }
  return {idle,roles,extreme};
}

const round=x=>Math.round(10000*x)/10000;
let totalHits=0;
for(const character of ['prince','duke']){
  const duke=character==='duke',vertices=fringe(duke);
  const contact=glb?null:field(forehead(duke));
  console.log({character,glb,lite:globalThis.regaliaLowMemory,fringeVertices:vertices.length});
  for(const [name,poses] of Object.entries(await trials(character))){
    let tested=0,hits=0,framesHit=0,worstFrame=0,min=Infinity,worst;
    const kinds={hair:0,strand:0,tip:0};
    for(const p of poses){
      const b=perform(p,duke);let count=0;
      for(const {id,v,weight} of vertices){
        if(!v[14]&&!v[17])continue; // fixed roots
        const [x,y,raw]=local(v,p,b,weight);
        if(Math.abs(x)>3.2||y<173.5||y>181.7)continue;
        const z=glb?raw:contact(x,y,raw);
        const gap=z-zAt(x,y,duke);
        assert(Number.isFinite(gap));
        tested++;
        if(gap<0){
          count++;kinds[fabrics[v[11]]]++;
          if(v[7]>.9)kinds.tip++;
        }
        if(gap<min){
          min=gap;
          worst={id,kind:fabrics[v[11]],uvV:round(v[7]),xyz:[x,y,z].map(round),
            scene:p.scene,time:round(p.time),wind:round(p.wind),hair:round(p.hair),fringe:round(p.fringe)};
        }
      }
      hits+=count;if(count)framesHit++;worstFrame=Math.max(worstFrame,count);
    }
    assert(tested>0&&kinds.hair+kinds.strand===hits);
    totalHits+=hits;
    console.log(JSON.stringify({name,frames:poses.length,framesHit,tested,hits,kinds,worstFrame,minGapMm:round(min*10),worst}));
  }
}
assert.equal(totalHits,0,'moving fringe penetrates forehead or nasal bridge');
