// node qa/3d/glb-check.mjs path/to/prince.glb path/to/duke.glb
// This independent decoder checks the subset of glTF written by the exporter,
// including reconstruction of animated world-space skin matrices.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {inflateSync} from 'node:zlib';
import {matMul} from '../../public/royal/math.js';
import {Atelier,fabrics,stride} from '../../public/royal/atelier.js';
import {sculpt,zAt,lipForm} from '../../public/royal/sculpt.js';
import {expression} from '../../public/royal/expression.js';
import {hair} from '../../public/royal/hair.js';
import {earring} from '../../public/royal/earring.js';
import {perform} from '../../public/royal/engine.js';
import {poseAt,takes} from '../../tools/glb/rig.js';

const elements={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
const arrays={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
function decode(bytes){
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u32=k=>data.getUint32(k,true);
  assert.equal(u32(0),0x46546c67);assert.equal(u32(4),2);assert.equal(u32(8),bytes.length);
  assert.equal(u32(16),0x4e4f534a);
  const end=20+u32(12);
  assert.equal(end%4,0);assert.equal(u32(end+4),0x004e4942);
  assert.equal(u32(end)+end+8,bytes.length);
  const doc=JSON.parse(new TextDecoder().decode(bytes.subarray(20,end)));
  assert.equal(doc.asset.version,'2.0');assert.equal(doc.buffers.length,1);
  const start=end+8,buffer=doc.buffers[0];
  assert(!buffer.uri);assert(u32(end)-buffer.byteLength>=0&&u32(end)-buffer.byteLength<4);
  const views=doc.bufferViews.map(v=>{
    assert.equal(v.buffer,0);assert.equal(v.byteOffset%4,0);assert(v.byteLength>0);
    assert(v.byteOffset+v.byteLength<=buffer.byteLength);
    return bytes.subarray(start+v.byteOffset,start+v.byteOffset+v.byteLength);
  });
  const accessors=doc.accessors.map(a=>{
    const view=views[a.bufferView],ArrayType=arrays[a.componentType],width=elements[a.type];
    assert(view&&width&&a.count>0&&ArrayType);
    assert.equal(view.byteLength,a.count*width*ArrayType.BYTES_PER_ELEMENT);
    const values=new ArrayType(view.buffer,view.byteOffset,width*a.count);
    if(a.componentType===5126)assert(values.every(Number.isFinite));
    if(a.min||a.max){
      const min=Array(width).fill(Infinity),max=Array(width).fill(-Infinity);
      for(let j=0;j<values.length;j++){
        min[j%width]=Math.min(min[j%width],values[j]);max[j%width]=Math.max(max[j%width],values[j]);
      }
      // JSON bounds normalize the signed zeros of resting morph channels.
      assert.deepEqual(min.map(n=>n+0),a.min);assert.deepEqual(max.map(n=>n+0),a.max);
    }
    return values;
  });
  return {doc,views,accessors};
}
function images({doc,views},checkContents){
  const dimensions={},names=new Set();
  for(const entry of doc.images){
    assert.equal(entry.mimeType,'image/png');assert(!entry.uri);
    const png=Buffer.from(views[entry.bufferView]);
    assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a');
    const w=png.readUInt32BE(16),h=png.readUInt32BE(20);
    assert(w>0&&h>0);
    const name=entry.name;
    assert(name&&!names.has(name),'missing or duplicated map '+name);
    dimensions[name]=[w,h];
    names.add(name);
    if(checkContents){
      assert(w>=64&&h>=64,name+' texture size');
      let end=false;
      const chunks=[];
      for(let k=8;k<png.length;){
        const len=png.readUInt32BE(k),type=png.toString('ascii',k+4,k+8);
        assert(k+len+12<=png.length);
        if(type==='IDAT')chunks.push(png.subarray(k+8,k+len+8));
        if(type==='IEND')end=true;
        k+=len+12;
      }
      assert(end&&chunks.length);
      const raw=inflateSync(Buffer.concat(chunks));
      assert(raw.length>=w*h);
      assert(raw.some(x=>x>20),name+' blank');
    }
  }
  for(const key of ['mouth','royal-jacquard','mantle-crest','face','eyeL','eyeR','hair'])assert(names.has(key),key);
  if(checkContents){
    assert.deepEqual(dimensions.face,[1536,768]);
    assert.deepEqual(dimensions.eyeL,[640,256]);
    assert.deepEqual(dimensions.eyeR,[640,256]);
  }
  const used=new Set();
  for(const mat of doc.materials){
    const p=mat.pbrMetallicRoughness;
    if(p.baseColorTexture){
      const tex=doc.textures[p.baseColorTexture.index];
      assert(doc.images[tex.source]&&doc.samplers[tex.sampler]);
      assert.equal(tex.name,doc.images[tex.source].name);
      used.add(tex.name);
    }
  }
  assert.deepEqual(used,names);
  return names.size;
}

function geometry({doc,accessors}){
  const skin=doc.skins[0],names=new Set(),used=new Set();
  let triangles=0,vertices=0,face=0,eyes=0,shapes=0,blended=0,minY=1,maxY=0,faceTriangles=0;
  for(const node of doc.nodes.filter(n=>n.mesh!==undefined)){
    assert.equal(node.skin,0);
    assert(doc.scenes[doc.scene].nodes.includes(doc.nodes.indexOf(node)));
    const mesh=doc.meshes[node.mesh],morphs=mesh.extras?.targetNames??[];
    assert(!names.has(mesh.name));names.add(mesh.name);
    assert.equal(morphs.length,node.weights?.length??0);shapes+=morphs.length;
    if(node.weights)assert(node.weights.every(w=>w===0));
    for(const primitive of mesh.primitives){
      const {POSITION,NORMAL,JOINTS_0,WEIGHTS_0,TEXCOORD_0,COLOR_0}=primitive.attributes;
      const positions=accessors[POSITION],normals=accessors[NORMAL],joints=accessors[JOINTS_0],weights=accessors[WEIGHTS_0];
      const uv=accessors[TEXCOORD_0],indices=accessors[primitive.indices],material=doc.materials[primitive.material];
      const isFace=material.name==='face';
      const isEye=material.name.startsWith('eye · ');
      const n=positions.length/3;
      const bounds=doc.accessors[POSITION];
      assert(bounds.min&&bounds.max);
      assert(Math.abs(bounds.max[0])<1&&Math.abs(bounds.min[0])<1);
      assert(Math.abs(bounds.max[2])<1&&Math.abs(bounds.min[2])<1);
      if(mesh.name.endsWith('L'))assert(bounds.max[0]<.001,mesh.name);
      if(mesh.name.endsWith('R'))assert(bounds.min[0]>-.001,mesh.name);
      if(mesh.name.startsWith('eye')||mesh.name==='mouth')assert(bounds.min[2]>.035,mesh.name);
      if(mesh.name.startsWith('boot'))assert(bounds.max[1]<.62,mesh.name);
      if(normals)assert.equal(normals.length,n*3);
      else assert.equal(material.name,'jewel');
      assert.equal(joints.length,n*4);assert.equal(weights.length,n*4);
      assert.equal(indices.length%3,0);assert(indices.every(x=>x<n));
      if(isFace||mesh.name.startsWith('eye')||mesh.name==='mouth'){
        // Winding should agree with the mean authored normal, even on the
        // mirrored eye. This catches an accidental single-sided mirror.
        for(let t=0;t<indices.length;t+=3){
          const a=3*indices[t],b=3*indices[t+1],c=3*indices[t+2];
          const x=positions[b]-positions[a],y=positions[b+1]-positions[a+1],z=positions[b+2]-positions[a+2];
          const u=positions[c]-positions[a],r=positions[c+1]-positions[a+1],s=positions[c+2]-positions[a+2];
          const component=j=>normals[a+j]+normals[b+j]+normals[c+j];
          assert((y*s-z*r)*component(0)+(z*u-x*s)*component(1)+(x*r-y*u)*component(2)>0,mesh.name);
          faceTriangles++;
        }
      }
      if(COLOR_0!==undefined){
        assert(doc.accessors[COLOR_0].normalized);
        assert.equal(accessors[COLOR_0].length,n*4);
      }
      if(material.pbrMetallicRoughness.baseColorTexture)assert.equal(uv.length,n*2);
      assert.equal(primitive.targets?.length??0,morphs.length);
      for(const target of primitive.targets??[]){
        const delta=accessors[target.POSITION];
        assert.equal(delta.length,n*3);
        const moving=mesh.name!=='head'||isFace;
        assert.equal(delta.some(x=>x!==0),moving,mesh.name+' '+material.name+' morph');
      }
      triangles+=indices.length/3;vertices+=n;
      for(let i=0;i<n;i++){
        const k=3*i,j=4*i,x=positions[k],y=positions[k+1],z=positions[k+2];
        minY=Math.min(y,minY);maxY=Math.max(y,maxY);
        const nz=normals?.[k+2];
        if(normals)assert(Math.abs(1-Math.hypot(normals[k],normals[k+1],nz))<.00002);
        if(isFace&&Math.abs(x)<.013&&Math.abs(y-1.767)<.015&&z>.04){
          assert(nz>.25,'front-facing skull normal');face++;
        }
        if(isEye){
          if(nz>.1)eyes++;
          assert(uv[2*i]>=0&&uv[2*i]<=1&&uv[2*i+1]>=0&&uv[2*i+1]<=1);
        }
        let total=0;
        for(let c=0;c<4;c++){
          assert(joints[j+c]<skin.joints.length&&weights[j+c]>=0);
          if(weights[j+c]>0)used.add(joints[j+c]);
          else assert.equal(joints[j+c],0);
          total+=weights[j+c];
        }
        if(weights[j+1]>0){assert.notEqual(joints[j],joints[j+1]);blended++}
        assert(Math.abs(total-1)<1e-6);
      }
    }
  }
  assert(minY>-.02&&minY<.02&&maxY>1.87&&maxY<1.97);
  assert(face>30&&eyes>950&&blended>1000);
  assert.equal(shapes,16);
  assert.equal(used.size,skin.joints.length);
  return {meshes:names.size,shapes,vertices,triangles,blended,faceTriangles,height:(maxY-minY).toFixed(4)};
}

// Rebuild only the sculpt, expression ribbons, hair and jewellery. This
// checks the actual source geometry without a canvas or network access.
const mouthTargets=['Open','Smile','Frown','Pucker','Wide'];
const targetNames={
  eyeL:['Blink.L'],eyeR:['Blink.R'],
  browL:['Raise.L','Angle.L'],browR:['Raise.R','Angle.R'],
  mouth:mouthTargets,head:mouthTargets
};
const surfaceMaps={face:'face',mouth:'mouth',hair:'hair',strand:'hair'};
function facialGeometry({doc,accessors},duke){
  const ref=new Atelier();
  ref.texture('portrait',duke?{width:1896,height:830}:{width:1881,height:836});
  for(const build of [sculpt,expression,hair,earring])build(ref,duke);
  const v=ref.vertices,joints=[...ref.bones.keys()];
  const bones=doc.skins[0].joints.map(node=>doc.nodes[node].name);
  let headVertices=0,lipVertices=0,morphChecks=0,maxMorphError=0,normalChecks=0;
  for(const {part:name,map:sourceMap,indices} of ref.groups.values()){
    const mesh=doc.meshes.find(item=>item.name===name);
    assert(mesh,'missing mesh '+name);
    const keys=targetNames[name]??[];
    assert.deepEqual(mesh.extras?.targetNames??[],keys);
    const groups=new Map();
    for(const id of [...new Set(indices)].sort((a,b)=>a-b)){
      const kind=fabrics[v[id*stride+11]];
      if(!groups.has(kind))groups.set(kind,[]);
      groups.get(kind).push(id);
    }
    for(const [kind,ids] of groups){
      const primitive=mesh.primitives.find(p=>doc.materials[p.material].name.split(' · ')[0]===kind);
      assert(primitive,'missing '+name+' '+kind);
      const mat=doc.materials[primitive.material].pbrMetallicRoughness;
      const texture=doc.textures[mat.baseColorTexture?.index]?.name;
      const map=kind==='eye'?name:surfaceMaps[kind];
      assert.equal(texture,map,kind);
      const {POSITION,TEXCOORD_0,WEIGHTS_0,JOINTS_0,COLOR_0}=primitive.attributes;
      if(!texture)assert(COLOR_0!==undefined,'unpainted '+kind);
      if(kind==='brow')assert.equal(doc.materials[primitive.material].alphaMode,'BLEND');
      const uv=accessors[TEXCOORD_0],pos=accessors[POSITION],weights=accessors[WEIGHTS_0],skin=accessors[JOINTS_0];
      assert.equal(pos.length,ids.length*3,name+' '+kind+' source vertex count');
      const targets=keys.map((_,j)=>accessors[primitive.targets[j].POSITION]);
      const lighting=kind==='face'?primitive.targets.map(t=>accessors[t.NORMAL]):null;
      if(lighting)assert(lighting.every(n=>n?.length===pos.length&&n.some(x=>x!==0)),'face normal morphs');
      for(const [index,id] of ids.entries()){
        const i=id*stride,a=joints[v[i+12]],b=joints[v[i+13]];
        if(kind==='brow')assert.equal(accessors[COLOR_0][4*index+3],Math.round(65535*v[i+18]),name+' feather');
        let t=v[i+14];
        if(b==='fringe'&&Math.abs(v[i])<4&&v[i+1]<182.3)
          t=Math.min(t,Math.max(0,(v[i+2]-zAt(v[i],v[i+1],duke)-.03)/1.5));
        for(let c=0;c<3;c++)assert(Math.abs(pos[3*index+c]-.01*v[i+c])<2e-7,kind+' position');
        for(let c=4*index;c<4*index+4;c++)if(weights[c]){
          const key=bones[skin[c]],expected=(key===a?1-t:0)+(key===b?t:0);
          assert(Math.abs(expected-weights[c])<1e-6,kind+' skin '+key);
        }
        if(uv){
          assert(Number.isFinite(uv[index*2])&&Number.isFinite(uv[index*2+1]));
          if(kind==='face'||kind==='eye'||kind==='mouth'){
            assert(uv[index*2]>=0&&uv[index*2]<=1&&uv[index*2+1]>=0&&uv[index*2+1]<=1,kind+' UV');
          }
        }
        if(keys.length){
          const lip=name==='head'&&sourceMap==='portrait'&&kind==='face'&&v[i+15]===8;
          if(lip)lipVertices++;
          const oral=lip||(name==='mouth'&&kind==='mouth'&&v[i+15]===8);
          const fixed=keys===mouthTargets&&!oral;
          const [dx,depth]=oral?lipForm(v[i],v[i+1]):[0,0];
          const dy=fixed?[0,0,0,0,0]:name.startsWith('eye')?[-v[i+17]]:name.startsWith('brow')?
            [.29,.32*v[i+17]]:[v[i+17],v[i+18],-v[i+18],0,0];
          for(let m=0;m<keys.length;m++){
            const delta=targets[m],j=3*index;
            const form=keys[m]==='Pucker'?1:keys[m]==='Wide'?-.55:0;
            if(lighting){
              // The GLB exporter may flip an entire patch to face outwards.
              const n=accessors[primitive.attributes.NORMAL];
              const sign=Math.sign(n[j]*v[i+3]+n[j+1]*v[i+4]+n[j+2]*v[i+5]);
              const {data,first}=ref.facialNormals;
              const at=9*(id-first)+(form?6:m?3:0);
              for(let c=0;c<3;c++){
                const expected=lip?sign*(form||(m===2?-1:1))*data[at+c]/127:0;
                assert(Math.abs(lighting[m][j+c]-expected)<1e-7,'lip lighting mismatch');
                if(expected)normalChecks++;
              }
            }
            if(fixed)assert(delta[j]===0&&delta[j+1]===0&&delta[j+2]===0,'head morph outside lips');
            const dz=form?form*depth:name.startsWith('eye')?v[i+18]:
              oral?(m===0?v[i+19]:.15*dy[m]):dy[m]*v[i+19];
            maxMorphError=Math.max(maxMorphError,Math.abs(delta[j]-.01*form*dx),
              Math.abs(delta[j+1]-.01*dy[m]),Math.abs(delta[j+2]-.01*dz));
            morphChecks++;
          }
        }
        headVertices++;
      }
    }
  }
  assert(lipVertices>0,'missing lip wave on portrait');
  assert(maxMorphError<1e-8,'morph displacement mismatch '+maxMorphError);
  assert(normalChecks>1000,'missing lighting motion');
  return {headVertices,lipVertices,morphChecks,maxMorphError,normalChecks};
}

function matrix(t,q){
  const [x,y,z,w]=q;
  return [
    1-2*y*y-2*z*z,2*x*y+2*z*w,2*x*z-2*y*w,0,
    2*x*y-2*z*w,1-2*x*x-2*z*z,2*y*z+2*x*w,0,
    2*x*z+2*y*w,2*y*z-2*x*w,1-2*x*x-2*y*y,0,...t,1
  ];
}
function animation({doc,accessors}){
  const skin=doc.skins[0],scene=doc.scenes[doc.scene];
  const duke=doc.images.some(i=>i.name==='mantle-fur');
  assert.equal(skin.joints.length,38);assert(scene.nodes.includes(skin.skeleton));
  const inverse=accessors[skin.inverseBindMatrices],seen=new Set();
  assert.equal(inverse.length,16*skin.joints.length);
  const parent=new Map();
  for(const id of skin.joints){
    assert(!seen.has(id));seen.add(id);
    const joint=doc.nodes[id];
    assert(Array.isArray(joint.translation)&&joint.translation.length===3);
    assert(Array.isArray(joint.rotation)&&joint.rotation.length===4);
    assert(Math.abs(Math.hypot(...joint.rotation)-1)<1e-5);
    for(const child of joint.children??[]){
      assert(!parent.has(child)&&skin.joints.includes(child));parent.set(child,id);
    }
  }
  assert.equal(parent.size,skin.joints.length-1);assert(!parent.has(skin.skeleton));
  let worst=0,samples=0;
  function compare(frames,expected){
    const globals=new Map();
    function world(i){
      if(globals.has(i))return globals.get(i);
      const {translation,rotation}=frames.get(i);
      const m=matrix(translation,rotation);
      const result=parent.has(i)?matMul(world(parent.get(i)),m):m;
      globals.set(i,result);
      return result;
    }
    skin.joints.forEach((id,i)=>{
      const result=matMul(world(id),inverse.subarray(i*16,i*16+16));
      const ref=expected?.[doc.nodes[id].name];
      for(let j=0;j<16;j++){
        const target=ref?ref[j]*(j>=12&&j<15?.01:1):Number(j%5===0);
        worst=Math.max(worst,Math.abs(target-result[j]));
      }
      samples++;
    });
  }
  const rest=()=>new Map(skin.joints.map(i=>[i,{...doc.nodes[i]}]));
  compare(rest(),null);
  assert.equal(doc.animations.length,takes.length);
  for(const clip of doc.animations){
    const take=takes.find(t=>t.name===clip.name);
    const targets=new Set(),count=Math.round(take.seconds*30)+1;
    const tracks=clip.channels.map(({sampler,target})=>{
      const {node,path}=target,key=node+' '+path;
      assert(!targets.has(key));targets.add(key);
      const s=clip.samplers[sampler],t=accessors[s.input],v=accessors[s.output];
      assert.equal(t.length,count);
      assert(t[0]===0&&Math.abs(t.at(-1)-take.seconds)<1e-5);
      assert(t.every((val,i)=>i===0||val>t[i-1]));
      const width=path==='weights'?doc.nodes[node].weights.length:path==='rotation'?4:3;
      assert.equal(v.length,count*width);
      if(path==='rotation'){
        for(let i=0;i<v.length;i+=4){
          const q=v.subarray(i,i+4);
          assert(Math.abs(Math.hypot(...q)-1)<1e-5);
          if(i)assert(q.reduce((sum,x,k)=>sum+x*v[i+k-4],0)>0);
        }
      }
      return {node,path,width,v};
    });
    for(let i=0;i<count;i++){
      const frames=rest();
      for(const {node,path,width,v} of tracks){
        if(path!=='weights')frames.get(node)[path]=v.subarray(i*width,i*width+width);
      }
      const pose=poseAt(duke,take,i*take.seconds/(count-1));
      compare(frames,perform(pose,duke));
      const expected={
        'Blink.L':1-pose.eyeL,'Blink.R':1-pose.eyeR,'Raise.L':-pose.browL,'Raise.R':-pose.browR,
        'Angle.L':pose.browAngle,'Angle.R':pose.browAngle,
        Open:pose.mouth,Smile:Math.max(0,pose.smile),Frown:Math.max(0,-pose.smile),
        Pucker:Math.max(0,pose.round??0),Wide:Math.max(0,-(pose.round??0))
      };
      for(const [part,keys] of Object.entries(targetNames)){
        const track=tracks.find(t=>t.path==='weights'&&doc.nodes[t.node].name===part);
        // A take may omit a channel that stays at rest for its entire duration.
        keys.forEach((k,j)=>assert(Math.abs((track?.v[i*keys.length+j]??0)-expected[k])<1e-6,part+' '+k));
      }
    }
  }
  assert(worst<.00002,'posed skin mismatch '+worst);
  return {joints:seen.size,matrixChecks:samples,maxError:worst};
}

export function verify(bytes,checkImages=true){
  const data=decode(bytes);
  const duke=data.doc.images.some(i=>i.name==='mantle-fur');
  return {bytes:bytes.length,png:images(data,checkImages),
    ...geometry(data),...animation(data),...facialGeometry(data,duke)};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  assert(process.argv.length>2,'GLB 파일 경로를 지정하세요.');
  for(const file of process.argv.slice(2))console.log(file,verify(await readFile(file)));
}
