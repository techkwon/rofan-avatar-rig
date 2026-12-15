// Check both sides of the generated blink mesh, in centimetres before skinning.
import assert from 'node:assert/strict';
import {Atelier,fabrics,stride} from '../../../public/royal/atelier.js';
import {expression,lidContour} from '../../../public/royal/expression.js';
import {mix,smooth} from '../../../public/royal/math.js';
import {zAt} from '../../../public/royal/sculpt.js';

for(const duke of [false,true]){
  const role=duke?'duke':'prince',mesh=new Atelier();
  expression(mesh,duke);
  const {vertices}=mesh.finish();
  const points=[];
  for(let i=0;i<vertices.length;i+=stride){
    const v=vertices.subarray(i,i+stride);
    if(!['eye','eyelid'].includes(fabrics[v[11]]))continue;
    assert.equal(v[15],6);
    assert.equal(v[16],Math.sign(v[0]));
    points.push(v);
  }
  for(const side of [-1,1]){
    const eye=points.filter(v=>v[16]===side);
    let gap=0,minClearance=Infinity;
    for(const smile of [0,.75,.82,1])for(const open of [0,.25,.5,1,1.35]){
      const columns=new Map(),lift=smooth(.56,.94,smile);
      for(const v of eye){
        const x=v[0],t=(Math.abs(x)-(duke?3.06:3.11))/(duke?1.689:1.735);
        const arc=Math.max(0,1-t*t);
        const spread=v[17]-.41*arc*lift;
        const y=v[1]+(open-1)*spread;
        const z=v[2]+(1-open)*mix(v[18],v[19],lift)+Math.max(0,open-1)*spread*spread;
        minClearance=Math.min(minClearance,z-zAt(x,y,duke));
        if(fabrics[v[11]]!=='eye')continue;
        const u=v[6],lid=lidContour(2*u-1,duke);
        const rest=mix(lid.lower,lid.upper,v[7]);
        const closed=lid.closed+.41*lid.arc*lift;
        assert.ok(Math.abs(y-mix(closed,rest,open))<2**-16,role+' aperture');
        if(open===0){
          if(!columns.has(u))columns.set(u,z);
          gap=Math.max(gap,Math.abs(z-columns.get(u)));
        }
      }
      if(open===0)assert.ok(columns.size>2&&columns.has(0)&&columns.has(1));
    }
    console.log({role,side,maxClosedGapMm:10*gap,minClearanceMm:10*minClearance});
    assert.ok(gap<2**-18,role+' visible cornea when closed');
    assert.ok(minClearance>0,role+' eyelid under skin');
  }
}
