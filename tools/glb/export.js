import {fabrics,stride} from '../../public/royal/atelier.js';
import {loadModel} from '../../public/royal/model.js';
import {clamp} from '../../public/royal/math.js';
import {zAt,lipForm} from '../../public/royal/sculpt.js';
import {BinaryScene} from './binary.js';
import {rig,animate} from './rig.js';
import {bake} from './bake.js';

const ARRAY_BUFFER=34962,ELEMENT_ARRAY_BUFFER=34963;
const pbr={
  metal:[.62,.27],jewel:[.15,.16],leather:[.08,.45],velvet:[0,.87],silk:[.04,.58],
  skin:[0,.68],face:[0,.72],eye:[0,.29],hair:[.04,.46],strand:[.04,.43],fur:[0,.84]
};
function linear(value){
  const c=clamp(value);
  return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
}

// The single glTF blink per side uses the relaxed closure depth.
// Brows follow a surface slope. Mouth opening has its own
// sagittal displacement around the condyles, independent of smiling.
function expressions(part){
  const side=part.endsWith('L')?'L':'R';
  if(part==='eye'+side)return [
    {name:'Blink.'+side,dy:(v,i)=>-v[i+17],value:p=>1-p[part]}
  ];
  if(part==='brow'+side)return [
    {name:'Raise.'+side,dy:()=>.29,value:p=>-p[part]},
    {name:'Angle.'+side,dy:(v,i)=>v[i+17]*.32,value:p=>p.browAngle}
  ];
  // Offset selects the matching position and SNORM8 normal triplet.
  if(part==='mouth'||part==='head')return [
    {name:'Open',offset:0,scale:1,value:p=>p.mouth},
    {name:'Smile',offset:3,scale:1,value:p=>Math.max(0,p.smile)},
    {name:'Frown',offset:3,scale:-1,value:p=>Math.max(0,-p.smile)},
    {name:'Pucker',offset:6,scale:1,value:p=>Math.max(0,p.round??0)},
    {name:'Wide',offset:6,scale:-.55,value:p=>Math.max(0,-(p.round??0))}
  ];
  return [];
}

// Every Atelier patch is an indexed grid. A batch may contain opposite
// windings from mirrored sweeps. Orient each continuous patch separately.
function patches(model,batch){
  const {vertices:v,indices}=model,groups=new Map();
  const limit=batch.start+batch.count;
  for(let start=batch.start;start<limit;){
    const first=indices[start],w=indices[start+2]-first,step=6*(w-1);
    if(w<2||start+step>limit)throw Error('격자 인덱스 확인 필요 '+batch.part);
    let rows=1;
    while(start+step*rows<limit&&indices[start+step*rows]===first+w*rows)rows++;
    const end=start+step*rows,kind=fabrics[v[first*stride+11]];
    if(!groups.has(kind))groups.set(kind,[]);
    const target=groups.get(kind);
    let score=0;
    const middle=(first+Math.floor(rows/2)*w)*stride,seam=middle+(w-1)*stride;
    const wrapped=Math.hypot(v[middle]-v[seam],v[middle+1]-v[seam+1],v[middle+2]-v[seam+2])<.00001;
    const forward=['eye','eyelid','brow','mouth'].includes(kind)||batch.map==='royal-sash';
    for(let row=0;row<=rows;row++){
      const offset=(first+row*w)*stride;
      if(forward){
        for(let col=0;col<w;col++)score+=v[offset+col*stride+5];
      }else if(wrapped){
        let x=0,y=0,z=0;
        for(let col=0;col<w-1;col++){
          const i=offset+col*stride;
          x+=v[i];y+=v[i+1];z+=v[i+2];
        }
        x/=w-1;y/=w-1;z/=w-1;
        for(let col=0;col<w-1;col++){
          const i=offset+col*stride;
          score+=(v[i]-x)*v[i+3]+(v[i+1]-y)*v[i+4]+(v[i+2]-z)*v[i+5];
        }
      }
    }
    target.push({start,end,first,count:w*(rows+1),sign:score<0?-1:1});
    start=end;
  }
  return groups;
}

function primitive(file,model,batch,patches,kind,material,tex,keys){
  const {vertices:v,indices}=model,count=patches.reduce((n,p)=>n+p.count,0);
  const oral=batch.part==='head'||batch.part==='mouth',portrait=batch.map==='portrait'&&kind==='face';
  // glTF 2.0 §3.7.2.1 requires flat normals when NORMAL is absent. This
  // preserves the connected cut of each stone without splitting its facets.
  const position=new Float32Array(count*3),normal=kind==='jewel'?null:new Float32Array(count*3);
  const uv=tex?new Float32Array(count*2):null;
  const color=new Uint16Array(count*4),joints=new Uint8Array(count*4),weights=new Float32Array(count*4);
  const deltas=keys.map(()=>new Float32Array(count*3));
  const lighting=portrait&&model.facialNormals?keys.map(()=>new Float32Array(count*3)):null;
  const triangles=[];
  let cursor=0;
  for(const {start,end,first,count:n,sign} of patches){
    const offset=cursor-first;
    for(let index=first;index<first+n;index++,cursor++){
      const i=index*stride,j=cursor*3,k=cursor*4;
      const length=normal?Math.hypot(v[i+3],v[i+4],v[i+5]):0;
      const light=kind==='hair'||kind==='strand'?1.11:
        kind==='jewel'?1+.15*Math.cos(6*Math.PI*v[i+6]+4*v[i+7]):1;
      for(let c=0;c<3;c++){
        position[j+c]=v[i+c]*.01;
        if(normal)normal[j+c]=length?sign*v[i+3+c]/length:Number(c===2);
        color[k+c]=Math.round(65535*linear(tex?.white?1:light*v[i+8+c]));
      }
      color[k+3]=kind==='brow'?Math.round(65535*clamp(v[i+18])):65535;
      if(uv){
        const xy=tex.uv?tex.uv(index,v,i):[v[i+6],v[i+7]];
        uv.set(xy,2*cursor);
      }
      // Merge repeated influences and leave unused joint slots zeroed.
      const a=v[i+12],b=v[i+13];
      let t=a===b?0:clamp(v[i+14]);
      // A standard glTF skin has no stage vertex shader. Limit the influence
      // near contact, while allowing unconstrained motion at free ends.
      if(batch.part==='fringe'&&Math.abs(v[i])<4&&v[i+1]<182.3){
        const gap=v[i+2]-zAt(v[i],v[i+1],model.duke);
        t=Math.min(t,Math.max(0,(gap-.03)/1.5));
      }
      joints[k]=t===1?b:a;weights[k]=t===1?1:1-t;
      if(t>0&&t<1){joints[k+1]=b;weights[k+1]=t}
      // glTF requires the same target count on all primitives of a mesh.
      // Only the lip wave on the portrait moves. Keep ears, shading patches
      // and cheek projection coordinates at zero displacement.
      if(oral){
        if(v[i+15]!==8||(!portrait&&kind!=='mouth'))continue;
        const [dx,dz]=lipForm(v[i],v[i+1]);
        const moves=[0,v[i+17],v[i+19], 0,v[i+18],.15*v[i+18], dx,0,dz];
        keys.forEach(({offset,scale},m)=>{
          for(let c=0;c<3;c++){
            deltas[m][j+c]=.01*scale*moves[offset+c];
            if(lighting){
              const {first:faceStart,data}=model.facialNormals;
              lighting[m][j+c]=sign*scale*data[9*(index-faceStart)+offset+c]/127;
            }
          }
        });
        continue;
      }
      keys.forEach((key,m)=>{
        const dy=.01*key.dy(v,i);
        deltas[m][j+1]=dy;
        deltas[m][j+2]=v[i+15]===6?.01*v[i+18]:dy*v[i+19];
      });
    }
    for(let t=start;t<end;t+=3){
      const a=indices[t]+offset,b=indices[t+1]+offset,c=indices[t+2]+offset;
      const i=a*3,j=b*3,k=c*3;
      // Omit collapsed triangles at the poles of an oval or a closed lid.
      const x=position[j]-position[i],y=position[j+1]-position[i+1],z=position[j+2]-position[i+2];
      const u=position[k]-position[i],r=position[k+1]-position[i+1],s=position[k+2]-position[i+2];
      if((y*s-z*r)**2+(z*u-x*s)**2+(x*r-y*u)**2<1e-30)continue;
      triangles.push(a,sign>0?b:c,sign>0?c:b);
    }
  }
  const Index=count<65535?Uint16Array:Uint32Array;
  const attributes={
    POSITION:file.accessor(position,'VEC3',ARRAY_BUFFER,true),
    JOINTS_0:file.accessor(joints,'VEC4',ARRAY_BUFFER),
    WEIGHTS_0:file.accessor(weights,'VEC4',ARRAY_BUFFER)
  };
  if(normal)attributes.NORMAL=file.accessor(normal,'VEC3',ARRAY_BUFFER);
  if(uv)attributes.TEXCOORD_0=file.accessor(uv,'VEC2',ARRAY_BUFFER);
  if(!tex?.white)attributes.COLOR_0=file.accessor(color,'VEC4',ARRAY_BUFFER,false,true);
  const result={attributes,material,indices:file.accessor(new Index(triangles),'SCALAR',ELEMENT_ARRAY_BUFFER)};
  if(keys.length)result.targets=deltas.map((d,i)=>({
    POSITION:file.accessor(d,'VEC3',ARRAY_BUFFER,true),
    ...(lighting?{NORMAL:file.accessor(lighting[i],'VEC3',ARRAY_BUFFER)}:{})
  }));
  return result;
}

export async function exportScene(model){
  const {duke}=model;
  const file=new BinaryScene(duke?'Cassian':'Kael'),doc=file.json;
  const bones=rig(file,model),morphs=[],objects=new Map();
  const maps=bake(model),materials=new Map(),textures=new Map();
  for(const batch of model.batches){
    const {map,part}=batch;
    if(!objects.has(part)){
      const mesh={name:part,primitives:[]};
      const meshIndex=doc.meshes.push(mesh)-1;
      const node=doc.nodes.push({name:part,mesh:meshIndex,skin:0})-1;
      doc.scenes[0].nodes.push(node);
      const keys=expressions(part);
      if(keys.length){
        mesh.extras={targetNames:keys.map(k=>k.name)};
        doc.nodes[node].weights=keys.map(()=>0);
        morphs.push({node,keys});
      }
      objects.set(part,{mesh,keys});
    }
    const {mesh,keys}=objects.get(part);
    for(const [kind,group] of patches(model,batch)){
      const name=kind==='eye'?part:kind==='strand'?'hair':maps.has(kind)?kind:map;
      const baked=maps.get(name);
      const tex=name?{...baked,white:!!baked&&name!=='hair'}:null;
      if(name&&!textures.has(name)){
        const source=baked?.texture??model.textures.get(name);
        textures.set(name,await file.image(name,source));
      }
      const id=kind+(name&&name!==kind?' · '+name:'');
      if(!materials.has(id)){
        const [metallicFactor,roughnessFactor]=pbr[kind]??[0,.69];
        const base={metallicFactor,roughnessFactor};
        if(tex)base.baseColorTexture={index:textures.get(name)};
        const mat={name:id,pbrMetallicRoughness:base,doubleSided:true};
        if(kind==='brow')mat.alphaMode='BLEND';
        if(map==='mantle-crest')Object.assign(mat,{alphaMode:'MASK',alphaCutoff:.45});
        materials.set(id,doc.materials.push(mat)-1);
      }
      mesh.primitives.push(primitive(file,model,batch,group,kind,materials.get(id),tex,keys));
    }
  }
  animate(file,duke,bones,morphs);
  return file.finish();
}

export async function createGlb(key){
  if(key!=='prince'&&key!=='duke')throw Error('캐릭터를 선택해 주세요.');
  return exportScene(await loadModel(key));
}
