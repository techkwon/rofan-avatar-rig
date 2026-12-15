// node tools/compare.mjs --web
// node tools/compare.mjs --revision study-d --out qa/3d/compare-study-d.html
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {execFile,execFileSync} from 'node:child_process';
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
function sources(key){
  const plate='qa/3d/mandible/'+key+'-',detail='qa/3d/features/'+key+'-';
  const parts={art:'art/'+key+'-turnaround.png',reverse:'art/'+key+'-reverse.png',
    before:plate+'before.png',after:plate+revision+'.png'};
  // Historical studies contain full portraits only.
  if(revision==='after'){
    Object.assign(parts,{detailBefore:detail+'before.png',detailAfter:detail+'after.png'});
    if(key==='prince')parts.chin='deliverables/Kael-Chin.png';
  }
  return parts;
}
const portraits={};
for(const actor of ['prince','duke']){
  const entries=Object.entries(sources(actor));
  portraits[actor]=Object.fromEntries(await Promise.all(entries.map(async([key,path])=>
    [key,await embed(path,/before|after/i.test(key))])));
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
  // A web visit needs one painting and two renders. Keep the offline
  // sheets intact, splitting the web version only when cwebp is installed.
  const web=resolve(root,'release/compare'),images={};
  await mkdir(web,{recursive:true});
  async function tile(file,name,box,thumbnail=false){
    const args=['-quiet','-lossless','-exact','-crop',...box.map(String)];
    if(thumbnail)args.push('-resize','80','80');
    await run('cwebp',[...args,resolve(root,file),'-o',resolve(web,name)]);
    return name;
  }
  // Keeping the original x coordinate preserves fractional canvas sampling
  // at every zoom. The unused area compresses to a transparent margin.
  async function painting(file,stem){
    const png=await readFile(resolve(root,file));
    const w=png.readUInt32BE(16),h=png.readUInt32BE(20);
    return [0,540,1070].map((x,i)=>{
      const width=i===2?w-x:780,name=stem+'-'+i+'.webp';
      const filter='format=rgba,crop='+width+':'+h+':'+x+':0:exact=1,pad='+w+':'+h+':'+x+':0:color=black@0';
      const input=execFileSync('ffmpeg',['-v','error','-i',resolve(root,file),'-vf',filter,
        '-frames:v','1','-c:v','png','-f','image2pipe','-'],{maxBuffer:12*1024*1024});
      execFileSync('cwebp',['-quiet','-lossless','-exact','-o',resolve(web,name),'--','-'],{input});
      return name;
    });
  }
  const canSplit=await run('ffmpeg',['-version']).then(()=>true,()=>false);
  for(const [actor,parts] of Object.entries(portraits)){
    const files=sources(actor),set=images[actor]={};
    for(const [key,data] of Object.entries(parts)){
      const [mime,raw]=data.split(','),stem=actor+'-'+key;
      const isArt=key==='art'||key==='reverse';
      if(key==='chin'||!mime.includes('webp')||(isArt&&!canSplit)){
        const name=stem+(mime.includes('webp')?'.webp':'.png');
        await writeFile(resolve(web,name),Buffer.from(raw,'base64'));
        set[key]=name;
        continue;
      }
      const file=files[key];
      if(isArt){
        set[key]=await painting(file,stem);
        if(key==='art')set.avatar=await tile(file,actor+'-avatar.webp',
          actor==='prince'?[96,132,450,450]:[94,156,434,434],true);
      }else{
        // Compress at most one row at a time.
        set[key]=[];
        for(let first=0;first<14;first+=4){
          const row=Array.from({length:Math.min(4,14-first)},(_,j)=>{
            const box=[j*540,Math.floor(first/4)*510,540,510];
            return tile(file,stem+'-'+(first+j)+'.webp',box);
          });
          set[key].push(...await Promise.all(row));
        }
      }
    }
  }
  await writeFile(resolve(web,'index.html'),build(images).replace('img-src data:',"img-src 'self' data:")
    .replace('__STRUCTURE__','../structure/'));
  console.log('웹 비교 화면',web);
}
