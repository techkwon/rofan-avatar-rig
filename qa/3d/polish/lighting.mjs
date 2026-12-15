// Measure the rotation of the actual face surface and the separately smoothed
// lighting normals. A rigid head turn cancels, so use centimetres in bind space.
import assert from 'node:assert/strict';
import {Atelier,stride} from '../../../public/royal/atelier.js';
import {cross,norm,sub,dot,clamp} from '../../../public/royal/math.js';
import {sculpt,lipLine,lipForm} from '../../../public/royal/sculpt.js';

const angle=(a,b)=>Math.acos(clamp(dot(norm(a),norm(b)),-1,1))*180/Math.PI;
const quantile=(values,f)=>values.sort((a,b)=>a-b)[Math.floor(values.length*f)];
for(const duke of [false,true]){
  const mesh=new Atelier();
  mesh.texture('portrait',{width:1800,height:800});
  sculpt(mesh,duke);
  const {vertices:v,batches,indices,facialNormals}=mesh.finish();
  const head=batches.find(b=>b.map==='portrait');
  const first=indices[head.start],row=indices[head.start+2]-first;
  assert.ok(row>32);
  function surface(i,open,smile,form=0){
    function position(j){
      const a=j*stride;
      if(v[a+15]!==8)return [v[a],v[a+1],v[a+2]];
      const [dx,dz]=lipForm(v[a],v[a+1]);
      return [v[a]+form*dx,v[a+1]+open*v[a+17]+smile*v[a+18],v[a+2]+open*v[a+19]+.15*smile*v[a+18]+form*dz];
    }
    return norm(cross(sub(position(i+1),position(i-1)),sub(position(i+row),position(i-row))));
  }
  for(const [mouth,smile,form=0] of [[.36,0],[.6,0],[1,0],[0,1],[0,-1],[.65,.55],[0,0,1],[.48,0,1],[.48,.4,-.55]]){
    const expected=[],actual=[],err=[];
    for(let i=first+row;i<v.length/stride;i++){
      const a=i*stride;
      if(v[a+15]!==8)continue;
      const lip=lipLine(v[a],duke);
      const neutral=[v[a+3],v[a+4],v[a+5]];
      const k=(i-(facialNormals?.first??0))*9;
      const moved=neutral.map((n,c)=>n+(facialNormals&&!process.argv.includes('--baseline')?
        (mouth*facialNormals.data[k+c]+smile*facialNormals.data[k+3+c]+form*facialNormals.data[k+6+c])/127:0));
      assert.ok(Number.isFinite(moved[2])&&Math.hypot(...moved)>.55,'nonzero lighting normal');
      if(lip.r>1.22||Math.abs(v[a+1]-lip.y)>1.04)continue;
      const rest=surface(i,0,0),deformed=surface(i,mouth,smile,form);
      const exact=angle(rest,deformed),measured=angle(neutral,moved);
      expected.push(exact);actual.push(measured);err.push(Math.abs(measured-exact));
    }
    assert.ok(expected.length>350);
    const reference=quantile(expected,.95),light=quantile(actual,.95),error=quantile(err,.95);
    console.log(JSON.stringify({role:duke?'duke':'prince',mouth,smile,form,samples:actual.length,surfaceP95:reference,lightingP95:light,absoluteErrorP95:error},(_,n)=>typeof n==='number'?+n.toFixed(3):n));
    if(!process.argv.includes('--baseline')){
      assert.ok(light>reference*.45&&light<reference*1.66,'lighting must follow movement');
      assert.ok(error<reference*.65,'keep angular change close to surface');
    }
  }
}
