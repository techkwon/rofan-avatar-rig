// ESBUILD_BINARY_PATH=/path/to/esbuild node tools/portable.mjs
// Without a local esbuild executable, use a self-contained browser import map.
import {cp,mkdir,readdir,readFile,writeFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {posix} from 'node:path';
import assert from 'node:assert/strict';

const root=new URL('../public/',import.meta.url);
const release=new URL('../release/',import.meta.url);
const out=new URL('../deliverables/',import.meta.url);
const read=(file,encoding='utf8')=>readFile(new URL(file,root),encoding);
const files=(await readdir(root,{recursive:true})).sort();
const media={'.webp':'image/webp','.svg':'image/svg+xml','.bin':'application/octet-stream',
  '.json':'application/json','.task':'application/octet-stream','.wasm':'application/wasm',
  '.js':'text/javascript','.mjs':'text/javascript','.mp3':'audio/mpeg'};

// Traverse application imports only. Never turn the vision runtime or its
// platform-specific loaders into members of the application module graph.
async function importMap(){
  const imports={},pending=new Set(['app.js']);
  for(const file of pending){
    const js=(await read(file))
      .replace(/\bimport\.meta\.url\b/g,()=> 'new URL('+JSON.stringify(file)+',document.baseURI).href')
      .replace(/(\b(?:from\s*|import\s*(?:\(\s*)?))(['"])(\.\.?\/[^'"]+\.m?js)\2/g,(_,prefix,q,path)=>{
        const dep=posix.join(posix.dirname(file),path);
        assert(files.includes(dep),'모듈을 찾을 수 없습니다. '+dep);
        if(dep.startsWith('vision/'))return prefix+q+dep+q;
        pending.add(dep);
        return prefix+q+'reverie/'+dep+q;
      });
    imports['reverie/'+file]='data:text/javascript;base64,'+Buffer.from(js).toString('base64');
  }
  imports['vision/']='./vision/';
  return {map:'<script type="importmap">'+JSON.stringify({imports})+'</script>\n',start:'import("reverie/app.js")'};
}
async function application(){
  const binary=process.env.ESBUILD_BINARY_PATH;
  if(!binary)return importMap();
  try{
    const {stdout}=await promisify(execFile)(binary,['app.js','--bundle','--format=iife','--platform=browser',
      '--target=es2020','--charset=utf8','--minify','--define:import.meta.url=document.baseURI',
      '--external:./vision/*','--external:*.map'],{cwd:root,maxBuffer:12*1024*1024});
    return {map:'',start:'Promise.resolve().then(()=>{\n'+stdout+'\n})'};
  }catch(error){
    if(error.code!=='ENOENT')throw error;
    console.warn('esbuild 실행 파일이 없어 import map으로 전환합니다.');
    return importMap();
  }
}

const assets=new Map(),svg=new Map(),vision=[],offlineArt=[];
function dataTag(group,key,file,raw){
  const name=key.replaceAll('&','&amp;').replaceAll('"','&quot;');
  return '<script type="application/octet-stream" data-'+group+'="'+name+
    '" data-mime="'+media[posix.extname(file)]+'">'+raw+'</script>\n';
}
for(const file of files){
  if(/^assets\/.+\.(webp|json|bin)$/.test(file)){
    const key=posix.basename(file,posix.extname(file));
    assert(!assets.has(key),'원화 키가 겹칩니다. '+key);
    assets.set(key,dataTag('artwork',key,file,await read(file,'base64')));
  }else if(/^atelier\/assets\/.+\.(webp|json)$/.test(file)){
    // Only the single-file edition needs both the tracking and 2.5D assets
    // embedded. Online sessions fetch this actor only when 2.5D is opened.
    const key=posix.basename(file,posix.extname(file));
    offlineArt.push(dataTag('artwork','stage25-'+key,file,await read(file,'base64')));
  }else if(/^voices\/(prince|duke)-[0-2]-[0-2]\.mp3$/.test(file)){
    const key='voice-'+posix.basename(file,'.mp3');
    assets.set(key,dataTag('artwork',key,file,await read(file,'base64')));
  }else if(/^assets\/.+\.svg$/.test(file)){
    svg.set(file,'data:image/svg+xml;base64,'+await read(file,'base64'));
  }else if(/^vision\/.+\.(m?js|wasm|task)$/.test(file)){
    vision.push(dataTag('vision',file.slice(7),file,await read(file,'base64')));
  }
}

const cssImages=new Set();
const attr=(tag,name)=>tag.match(new RegExp('\\s'+name+'\\s*=\\s*["\\x27]([^"\\x27]*)["\\x27]','i'))?.[1];
const relative=path=>path&&!/^(?:[a-z]+:|#|\/)/i.test(path);
async function inlineStyles(html){
  for(const [tag] of html.matchAll(/<link\b[^>]*>/gi)){
    const path=attr(tag,'href'),rel=attr(tag,'rel');
    if(!relative(path))continue;
    const file=posix.normalize(path.split(/[?#]/)[0]);
    if(rel==='preload'&&file.startsWith('assets/'))html=html.replace(tag,'');
    if(rel!=='stylesheet')continue;
    const css=(await read(file)).replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi,(url,_,address)=>{
      if(!relative(address))return url;
      const asset=posix.join(posix.dirname(file),address.trim().split(/[?#]/)[0]);
      if(svg.has(asset))return 'url("'+svg.get(asset)+'")';
      if(!asset.endsWith('.webp'))return url;
      const key=posix.basename(asset,'.webp');
      assert(assets.has(key),'스타일시트 원화가 없습니다. '+asset);
      cssImages.add(key);
      return 'var(--image-'+key+')';
    });
    const query=attr(tag,'media');
    html=html.replace(tag,()=>'<style'+(query?' media="'+query+'"':'')+'>\n'+css+'</style>');
  }
  return html.replace(/((?:href|src)=["'])(?:\.\/)?(assets\/[^"']+\.svg)(?=["'])/gi,
    (tag,prefix,file)=>svg.has(file)?prefix+svg.get(file):tag);
}

// This function runs in the page. Only CSS thumbnails and the selected rig
// need decoding at startup. Large model and WASM blocks remain inert text.
function prepare(cssKeys){
  function resource(node,blobs){
    let url;
    return ()=>{
      if(url)return url;
      const raw=atob(node.textContent),bytes=new Uint8Array(raw.length);
      for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
      const blob=new Blob([bytes],{type:node.dataset.mime});
      url=URL.createObjectURL(blob);
      blobs?.set(url,blob);
      node.remove();node=null;
      return url;
    };
  }
  const artwork=globalThis.artwork=Object.create(null);
  for(const node of document.querySelectorAll('script[data-artwork]')){
    Object.defineProperty(artwork,node.dataset.artwork,{enumerable:true,get:resource(node)});
  }
  for(const key of cssKeys)document.documentElement.style.setProperty('--image-'+key,'url("'+artwork[key]+'")');
  const sources=new Map(),blobs=new Map();
  for(const node of document.querySelectorAll('script[data-vision]'))sources.set(node.dataset.vision,resource(node,blobs));
  if(!sources.size)return;
  globalThis.visionAsset=path=>{
    const get=sources.get(path);
    if(!get)throw Error('카메라 리소스를 찾을 수 없습니다. '+path);
    return get();
  };
  globalThis.visionAsset.blobs=blobs;
}

const html=await inlineStyles(await read('index.html'));
const {map,start}=await application();
const entry=/\bimport\(\s*['"]\.\/app\.js['"]\s*\)/;
assert(entry.test(html),'index.html의 app.js 진입점을 확인해 주세요.');
function page(offline){
  // Keep the face texture, expression sheet and cue audio on the critical
  // path. Online, backgrounds and fallback artwork can use the browser cache.
  const embedded=offline?assets:new Map([...assets].filter(([key])=>
    key.endsWith('-turnaround')||key.endsWith('-expressions')||key.startsWith('voice-')));
  let markup=html;
  const keys=[];
  for(const key of cssImages){
    if(embedded.has(key))keys.push(key);
    else markup=markup.replaceAll('var(--image-'+key+')','url("assets/'+key+'.webp")');
  }
  const setup='<script>('+prepare.toString()+')('+JSON.stringify(keys)+');</script>\n';
  const art=[...embedded.values()].join('');
  return markup.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi,(tag,attrs,body)=>{
    if(!entry.test(body))return tag;
    // Place all large blocks after the stage markup and loading message.
    const opening=map?'<script'+attrs+'>':'<script>';
    return art+(offline?offlineArt.join('')+vision.join(''):'')+setup+map+opening+body.replace(entry,()=>start)+'</script>';
  });
}
await cp(root,release,{recursive:true});
await mkdir(out,{recursive:true});
for(const [path,folder,offline] of [['index.html',release,false],['Reverie-3D.html',out,true]]){
  const built=page(offline);
  await writeFile(new URL(path,folder),built);
  console.log({path,bundle:map?'importmap':'iife',artwork:(built.match(/ data-artwork="/g)||[]).length,vision:offline?vision.length:0,bytes:Buffer.byteLength(built)});
}
// Direct MP4 links from the README. Neither stage downloads the clips.
if(process.argv.includes('--videos')){
  await mkdir(new URL('watch/',release),{recursive:true});
  for(const name of ['3D','Faces','Structure']){
    await cp(new URL('Reverie-'+name+'-720p.mp4',out),new URL('watch/'+name+'.mp4',release));
  }
}
