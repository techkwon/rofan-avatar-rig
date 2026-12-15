// ESBUILD_BINARY_PATH=/path/to/esbuild node tools/structure/build.mjs --web
// The inspection model is never an import of the main stage.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {scan,count,triangles,split,index} from '../../qa/3d/anatomy/register.mjs';
import {hinge} from '../../public/royal/cranium.js';

const root=new URL('../../',import.meta.url);
const read=(file,enc='utf8')=>readFile(new URL(file,root),enc);
const {points,hinge:centre}=scan();
assert.deepEqual(centre,hinge);
// Directional accessibility in the fitted reference mesh. Bake this in the
// inspection copy only, so the orbital rims and zygoma read in profile.
function accessibility(){
  const samples=62,sky=new Float32Array(count),depth=new Float32Array(256*256);
  const pixel=new Int32Array(count),travel=new Float32Array(count);
  for(let k=0;k<samples;k++){
    const angle=2.3999632297*k,y=2*(k+.5)/samples-1;
    const r=Math.sqrt(1-y*y),s=Math.sin(angle),c=Math.cos(angle);
    depth.fill(-20);
    for(let i=0;i<count;i++){
      const x=points[3*i],h=points[3*i+1]-177.2,z=points[3*i+2];
      const across=c*x-s*z,forward=s*x+c*z;
      const u=Math.round(128+9*across),v=Math.round(128+9*(r*h-y*forward));
      const p=pixel[i]=u+v*256,d=travel[i]=r*forward+y*h;
      if(d>depth[p])depth[p]=d;
    }
    for(let i=0;i<count;i++){
      const p=pixel[i];
      const near=Math.max(depth[p],depth[p+1],depth[p-1],depth[p+256],depth[p-256]);
      if(near-travel[i]<.216)sky[i]++;
    }
  }
  for(let pass=0;pass<3;pass++){
    const sum=new Float32Array(count),weight=new Float32Array(count);
    for(let i=0;i<index.length;i+=3){
      const total=sky[index[i]]+sky[index[i+1]]+sky[index[i+2]];
      for(let j=i;j<i+3;j++){sum[index[j]]+=total;weight[index[j]]+=3}
    }
    for(let i=0;i<count;i++)if(weight[i])sky[i]=sum[i]/weight[i];
  }
  return Buffer.from(Uint8Array.from(sky,l=>Math.round(255*Math.min(1,l/(.41*samples)))));
}
const archive=Buffer.concat([Buffer.from(new Uint32Array([count,triangles,split]).buffer),
  Buffer.from(points.buffer),Buffer.from(index.buffer),accessibility()]);
const skeleton=gzipSync(archive,{level:9}).toString('base64');
const {stdout:script}=await promisify(execFile)(process.env.ESBUILD_BINARY_PATH||'esbuild',
  ['tools/structure/study.js','--bundle','--format=iife','--platform=browser','--target=es2022','--minify'],
  {cwd:fileURLToPath(root),maxBuffer:1024*1024});
const base=(await read('tools/structure/view.html'))
  .replaceAll('__CREST__','data:image/svg+xml;base64,'+await read('public/assets/crest.svg','base64'))
  .replace('__STUDY__',()=>skeleton)
  .replace('__SCRIPT__',()=>script.replaceAll('</script','<\\/script'));
let page=base;
for(const who of ['prince','duke']){
  const uri=await read('public/assets/'+who+'-turnaround.webp','base64');
  page=page.replace('__'+who+'__','data:image/webp;base64,'+uri);
}
const edition=(angles,stage)=>page.replaceAll('__COMPARE__',angles).replaceAll('__STAGE__',stage);
await mkdir(new URL('deliverables/',root),{recursive:true});
const offline=edition('Reverie-Compare.html','Reverie-3D.html');
await writeFile(new URL('deliverables/Reverie-Structure.html',root),offline);
if(process.argv.includes('--web')){
  await mkdir(new URL('release/structure/',root),{recursive:true});
  await writeFile(new URL('release/structure/index.html',root),edition('../compare/','../'));
}
console.log('골격 비교', {vertices:count,triangles,hinge,bytes:Buffer.byteLength(offline)});
