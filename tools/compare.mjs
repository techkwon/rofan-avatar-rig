// node tools/compare.mjs --web
// node tools/compare.mjs --revision study-d --out qa/3d/compare-study-d.html
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
import {parseArgs,promisify} from 'node:util';
import assert from 'node:assert/strict';
import {featureArt} from './feature-art.mjs';

const {values}=parseArgs({options:{
  revision:{type:'string',default:'after'},out:{type:'string'},web:{type:'boolean'}
}});
const revision=values.revision;
assert(!values.web||revision==='after','확정본만 웹 비교 화면으로 내보낼 수 있습니다.');
assert(/^[a-z0-9][a-z0-9_-]*$/i.test(revision)&&revision!=='before','수정본 이름을 확인하세요.');
const root=fileURLToPath(new URL('../',import.meta.url));
const official=resolve(root,'deliverables/Reverie-Compare.html');
const target=resolve(root,values.out??(revision==='after'?official:'qa/3d/compare-study.html'));
assert(target.endsWith('.html')&&target!==resolve(root,'tools/compare.html'),'출력 HTML 경로를 확인하세요.');
assert(revision==='after'||target!==official,'검토본과 최종본의 파일명을 구분해 주세요.');
const run=promisify(execFile);

// Compress the original pixels without cropping, compositing, colour loss
// or resampling. The drawing coordinates live in the comparison page.
async function embed(path,render){
  const file=resolve(root,path);
  const raw=await readFile(file);
  assert.equal(raw.subarray(0,8).toString('hex'),'89504e470d0a1a0a',path);
  if(render)assert.deepEqual([raw.readUInt32BE(16),raw.readUInt32BE(20)],[2160,2040],path);
  try{
    const {stdout}=await run('cwebp',['-quiet','-mt','-lossless','-exact',file,'-o','-'],
      {encoding:'buffer',maxBuffer:32*1024*1024});
    assert.equal(stdout.toString('ascii',8,12),'WEBP');
    if(stdout.length<raw.length)return 'data:image/webp;base64,'+stdout.toString('base64');
  }catch(error){
    if(error.code!=='ENOENT')throw error;
  }
  return 'data:image/png;base64,'+raw.toString('base64');
}
const portraits={};
for(const key of ['prince','duke']){
  const plate='qa/3d/mandible/'+key+'-';
  const [art,reverse,before,after]=await Promise.all([
    embed('art/'+key+'-turnaround.png',false),embed('art/'+key+'-reverse.png',false),
    embed(plate+'before.png',true),embed(plate+revision+'.png',true)
  ]);
  portraits[key]={art,reverse,before,after};
  // Historical study plates contain full portraits only. Never compare
  // one of those studies with detail images from the final edition.
  if(revision==='after'){
    const detail='qa/3d/features/'+key+'-';
    const [detailBefore,detailAfter]=await Promise.all([
      embed(detail+'before.png',true),embed(detail+'after.png',true)
    ]);
    Object.assign(portraits[key],{detailBefore,detailAfter});
    if(key==='prince')portraits[key].chin=await embed('deliverables/Kael-Chin.png',false);
  }
}
const template=await readFile(new URL('compare.html',import.meta.url),'utf8');
const crest=await readFile(resolve(root,'public/assets/crest.svg'),'base64');
const build=images=>template.replaceAll('__CREST__','data:image/svg+xml;base64,'+crest)
  .replace('__FEATURE_ART__',()=>featureArt.toString())
  .replace('__PORTRAITS__',()=>JSON.stringify(images));
const html=build(portraits).replace('__STRUCTURE__','Reverie-Structure.html');
assert(!html.includes('__PORTRAITS__')&&!html.includes('__FEATURE_ART__')&&html.includes(portraits.duke.after));
await mkdir(dirname(target),{recursive:true});
await writeFile(target,html);
console.log({target,revision,bytes:Buffer.byteLength(html)});
if(values.web){
  // Same pixels as the standalone page. Only load sheets for the selected
  // actor over HTTP and leave the main stage bundle unchanged.
  const web=resolve(root,'release/compare'),images={};
  await mkdir(web,{recursive:true});
  for(const [actor,parts] of Object.entries(portraits)){
    images[actor]={};
    for(const [key,data] of Object.entries(parts)){
      const [mime,raw]=data.split(',');
      const path=actor+'-'+key+(mime.includes('webp')?'.webp':'.png');
      await writeFile(resolve(web,path),Buffer.from(raw,'base64'));
      images[actor][key]=path;
    }
  }
  await writeFile(resolve(web,'index.html'),build(images).replace('img-src data:',"img-src 'self' data:")
    .replace('__STRUCTURE__','../structure/'));
  console.log('웹 비교 화면',web);
}
