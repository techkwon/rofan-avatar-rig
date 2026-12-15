// Run after `node tools/compare.mjs --web` with cwebp and FFmpeg available.
// Compare every decoded RGBA byte with the master plate, including alpha.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,statSync} from 'node:fs';
import {resolve} from 'node:path';

const dir='release/compare/';
const html=readFileSync(dir+'index.html','utf8');
const catalog=JSON.parse(html.match(/<script id="portraits" type="application\/json">(.*?)<\/script>/)[1]);
const bytes=name=>statSync(dir+name).size;
function decode(path){
  return execFileSync('ffmpeg',['-v','error','-i',resolve(path),'-frames:v','1',
    '-pix_fmt','rgba','-f','rawvideo','-'],{maxBuffer:24*1024*1024});
}
let tested=0;
function check(original,stride,name,left,top,width,height){
  const pixels=decode(dir+name);
  assert.equal(pixels.length,4*width*height,name);
  for(let i=0;i<height;i++){
    const start=4*(stride*(i+top)+left);
    assert.ok(original.subarray(start,start+width*4).equals(pixels.subarray(4*width*i,4*width*(i+1))),name+' row '+i);
  }
  tested++;
}

for(const actor of ['prince','duke']){
  const set=catalog[actor];
  assert.equal(decode(dir+set.avatar).length,4*80*80);
  for(const [part,side] of [['art','turnaround'],['reverse','reverse']]){
    const path='art/'+actor+'-'+side+'.png',png=readFileSync(path),image=decode(path);
    const w=png.readUInt32BE(16),h=png.readUInt32BE(20);
    assert.equal(set[part].length,3);
    for(const [i,x] of [0,540,1070].entries()){
      const plate=Buffer.alloc(image.length),width=i===2?w-x:780;
      for(let y=0;y<h;y++){
        const start=4*(y*w+x);
        image.copy(plate,start,start,start+4*width);
      }
      check(plate,w,set[part][i],0,0,w,h);
    }
  }
  for(const [folder,prefix] of [['mandible',''],['features','detail']]){
    for(const part of ['before','after']){
      const names=set[prefix?prefix+part[0].toUpperCase()+part.slice(1):part];
      const image=decode('qa/3d/'+folder+'/'+actor+'-'+part+'.png');
      assert.equal(names.length,14);
      names.forEach((name,i)=>check(image,2160,name,i%4*540,Math.floor(i/4)*510,540,510));
    }
  }
  const first=[catalog.prince.avatar,catalog.duke.avatar,set.art[1],set.before[9],set.after[9]];
  console.log(actor,'45 degrees',first.reduce((n,name)=>n+bytes(name),0),'image bytes');
}
assert.equal(tested,124);
console.log(tested,'lossless comparison tiles verified');
