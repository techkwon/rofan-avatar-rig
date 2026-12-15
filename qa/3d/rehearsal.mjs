import assert from 'node:assert/strict';
import {writePart, sample, scenes, motions} from '../../public/choreography.js';
const original=JSON.stringify(scenes);
const rows=[
  {text:' 제 손을 잡으시겠습니까? ',emotion:1,motion:6,zoom:0},
  {text:'하아아 아아아.',emotion:4,motion:1,zoom:1},
  {text:'잊지 않겠어.',emotion:8,motion:8,zoom:2}
];
const part=writePart(rows);
assert.equal(part.lines[0].text,rows[0].text.trim());
assert.throws(()=>writePart(rows.slice(0,2)));
assert.throws(()=>writePart([{...rows[0],text:' '},...rows.slice(1)]));
assert.throws(()=>writePart([{...rows[0],text:'가'.repeat(41)},...rows.slice(1)]));
const seen=new Set();
let frames=0,vowels=0;
for(const character of ['prince','duke']){
  for(let m=-1;m<motions.length;m++){
    const role=writePart(rows.map((r,i)=>({...r,motion:m,emotion:(Math.max(0,m)+i)%9})));
    const duration=role.lines.reduce((a,b)=>a+b.duration,0);
    let previous=0;
    for(let i=0;i<=Math.ceil(duration*60);i++){
      const time=i/60,act=sample({time,sceneTime:time,character,scene:3,rehearsal:role});
      assert(act.progress>=previous);previous=act.progress;
      if(act.sceneDone){assert(time>=duration-1e-5);continue}
      const line=role.lines[act.beat];
      seen.add(act.text);
      assert.equal(act.text,line.text);
      assert.equal(act.zoom,line.zoom);
      assert.equal(act.staging.motion,m);
      for (const x of Object.values(act.pose))assert(Number.isFinite(x));
      if(act.pose.mouth>.2)vowels++;
      frames++;
    }
    assert.equal(previous,1);
  }
}
assert.equal(seen.size,3);
assert(vowels>frames*.06);
assert.equal(JSON.stringify(scenes),original);
console.log({customFrames:frames,motions:motions.length,spokenFrames:vowels});
