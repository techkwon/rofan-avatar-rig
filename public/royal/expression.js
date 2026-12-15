import {bell,lerp,mix,smooth} from './math.js';
import {facePoint,zAt,gradient,lipLine} from './sculpt.js';

// Reserve the medial dip for the tear duct. The lid margins turn into
// it independently, instead of joining on the diagonal through the iris.
export function lidContour(t,duke){
  const arc=Math.max(0,1-t*t),duct=bell((t+1)/.231),corner=bell((t-.97)/.263);
  const base=176.67+(duke?.124:.087)*t-.014*arc-.168*duct+.021*corner;
  const upper=base+arc**(.736-.123*bell((t+.835)/.217))*((duke?.349:.416)-.018*t+.032*Math.sin(3.1*t)+.09*t*t-.051*bell((t-.672)/.349));
  const lower=base-arc**.93*((duke?.318:.355)+.09*t)-.077*arc*bell((t+.739)/.227)
    +.026*arc*bell((t+.477)/.275)-.011*arc*bell((t-.03)/.38);
  return {upper,lower,closed:base-.226*arc,arc};
}

// Parameterize each lid by its distance from the closed lash line.
// Blink, gaze, iris scale and the tilt of each brow remain independent.
function eye(mesh,duke,s){
  const side=s<0?'L':'R',a=duke?3.06:3.11;
  const mat={type:'eyelid',part:'eye'+side,bone:'head',wave:'blink'};
  const ink=duke?[.093,.043,.068]:[.204,.097,.076];
  const shadow=duke?[.346,.155,.186]:[.489,.239,.18];
  const rose=duke?[.656,.409,.421]:[.808,.549,.465];
  function lid(t){
    const x=s*(a+(duke?1.689:1.735)*t);
    return {x,...lidContour(t,duke)};
  }
  function at(t,y,base,dz,c,clearance=dz){
    const {x,closed,arc}=lid(t);
    const p=facePoint(x,y,dz,duke),spread=base-closed;
    // Give the relaxed and smiling lids their own contact depths. The
    // corneal dome flattens at closure, while each lash keeps its offset.
    const target=y-spread;
    const relaxed=zAt(x,target,duke)+clearance-p[2];
    const smiling=zAt(x,target+.41*arc,duke)+clearance-p[2];
    return {p,aux:[s,spread,relaxed,smiling],c};
  }
  mesh.grid(54,9,{...mat,type:'eye'},(u,v)=>{
    const t=u*2-1,{upper,lower}=lid(t);
    const y=mix(lower,upper,v);
    return at(t,y,y,.078+.038*(1-t*t)*Math.sin(Math.PI*v),[1,1,1],.078);
  });
  // The tear rim and lash roots share the same closure curve.
  mesh.grid(54,3,mat,(u,v)=>{
    const t=2*u-1,{lower,arc}=lid(t);
    const y=lower+(.012-v*(.056+.065*u))*arc**.39;
    const line=lerp(shadow,ink,.107+.171*smooth(.51,.99,u));
    const wet=.147*bell((u-.384)/.184)*bell((v-.346)/.272);
    return at(t,y,lower,.104,lerp(line,rose,.148+wet+.259*smooth(.258,.02,u)+.704*v**1.21));
  });
  mesh.grid(52,2,mat,(u,v)=>{
    const t=u*1.49-.88,{lower}=lid(t);
    const y=lower-(.095+.062*v)*Math.sin(Math.PI*u);
    return at(t,y,lower,.098,lerp(rose,[1,.902,.852],.082+.416*Math.sin(Math.PI*v)*bell((t+.46)/.505)));
  });
  mesh.grid(60,5,mat,(u,v)=>{
    const t=(duke?2.151:2.126)*u-1,{upper}=lid(t);
    const tail=smooth(.834,1,u);
    const f=smooth(0,.29,u)**.35*(1-tail);
    const y=upper-.031*f-.009*smooth(.43,0,u)+v*((duke?.159:.137)+.052*t+.021*Math.sin(4.8*u+.26))*f+.026*tail;
    const edge=.522*v**3+.829*smooth(.263,0,u)+.638*tail;
    return at(t,y,upper,.115+.053*f,lerp(ink,shadow,edge+.101*bell((t+.142)/.489)));
  });
  mesh.grid(46,3,mat,(u,v)=>{
    const t=1.855*u-.923,{upper,arc}=lid(t);
    const h=.102*arc+.198+.068*t;
    const y=upper+h+.047*(v-.5)*Math.sin(Math.PI*u)**.62;
    const fade=.273+.327*v+.317*(2*u-1)**2;
    return at(t,y,upper,.086,lerp(shadow,rose,fade));
  });
  // Fine lashes fan out in small groups with staggered ends. Leave the
  // tear line visible between groups, especially when the eyes close.
  for(let j=0;j<23;j++){
    const group=Math.floor(j/3),fibre=j%3;
    const t=-.593+group*.195+.029*fibre+.032*Math.sin(2.47*group);
    const length=(.086+.069*smooth(-.36,.7,t))*(1+.225*Math.sin(2.11*j));
    mesh.grid(6,1,mat,(u,v)=>{
      const curl=.043+.053*t+.015*Math.sin(j*2.71)+.022*(1-fibre);
      const edge=(v-.5)*(1-u),q=t+curl*u-.013*Math.sin(u*Math.PI)+edge*.013;
      const y=lid(t).lower-.029-u*length+edge*(.009+.39*curl);
      return at(q,y,lid(q).lower,.123,lerp(rose,ink,.544+.174*t-.358*u+.091*Math.cos(j*2.93)));
    });
  }
  for(let j=0;j<23;j++){
    const t=-.697+.074*j+.013*Math.cos(2.89*j);
    mesh.grid(6,1,mat,(u,v)=>{
      const q=t+(.052+.081*t+.014*Math.sin(j*2.73))*u,{upper}=lid(q);
      const y=upper+.059+(.078+.047*Math.cos(j*2.46))*u*u+.078*u+v*.036*(1-u);
      return at(q,y,upper,.147+.071*u,lerp(ink,shadow,.172+.696*u));
    });
  }

  const brow={part:'brow'+side,type:'brow',bone:'head',wave:'brow'};
  const hue=duke?[.133,.078,.104]:[.438,.269,.189];
  function browPoint(u,v,depth,c,coverage){
    const t=2*u-1;
    const x=s*(.895+4.314*u);
    // A fuller central arch leaves skin visible above the lid fold.
    // The two characters retain different brow weights and resting angles.
    const rise=(duke?.645:.358)*u+(duke?.145:.192)*Math.sin(2.96*u)-.147*smooth(.686,1,u);
    const width=(duke?.495:.423)*smooth(0,.149,u)**.307*(1+.063*u)*smooth(1,.668,u)**.388;
    const y=(duke?177.296:177.408)+rise+.089*smooth(0,.211,u)-.052*bell(u/.134)+width*(v-.5);
    return {p:facePoint(x,y,depth,duke),c,uv:[u,v],aux:[s,t,coverage,gradient(x,y,duke)]};
  }
  mesh.grid(56,8,brow,(u,v)=>{
    const fade=.347*smooth(.23,0,u)+.285*(2*v-1)**4+.203*smooth(.774,1,u);
    const fiber=.041*Math.sin(106*u-4*v+7*Math.sin(31*u+v));
    const coverage=(.156+.844*smooth(.01,.147,u)*smooth(1,.78,u))*(1-.843*(2*v-1)**4);
    return browPoint(u,v,.067,lerp(hue,rose,fade+fiber),coverage);
  });
  // Short upward hairs fan out at the root. Over the arch individual
  // strands turn along the grain and overlap instead of crossing the brow.
  for(let i=0;i<67;i++){
    const offset=.024+.0118*i+.009*Math.sin(i*2.14),lift=1-smooth(0,.483,offset);
    const reach=.173-.067*lift+.022*Math.cos(i*2.53);
    const start=.284+.271*Math.sin(i*8.35)-.089*lift;
    const hueShift=.21+.179*Math.sin(i*11);
    mesh.grid(7,1,brow,(u,v)=>{
      const q=offset+u*reach;
      const h=start+u*(.241+.332*lift+.171*Math.cos(i*1.67))+.123*Math.sin(u*Math.PI);
      const strand=lerp(hue,ink,hueShift);
      return browPoint(q,h+(v-.5)*.091*Math.sin(Math.PI*u),.084+.004*Math.cos(i),
        lerp(strand,rose,.093*lift+.113*u**3+.081*Math.sin(i*1.79)),.65-.33*u**3-.118*lift);
    });
  }
}
function lips(mesh,duke){
  const mat={part:'mouth',type:'mouth',bone:'head',wave:'lip'};
  mesh.grid(96,16,mat,(u,v)=>{
    const t=2*u-1,x=t*(duke?1.985:2.203);
    const {y,gap,crease,opening,smile}=lipLine(x,duke);
    const fold=Math.sin(Math.PI*v);
    const inside=crease*(.499+.143*fold)*opening;
    const depth=(.184+.044*fold)*opening-inside;
    const p=facePoint(x,y+(2*v-1)*gap,.011-inside,duke);
    const dy=(-.616+.856*v)*opening;
    return {p,aux:[0,dy,smile,.15*dy-depth],uv:[t,v]};
  });
}
export function expression(mesh,duke){
  eye(mesh,duke,-1);eye(mesh,duke,1);
  lips(mesh,duke);
}
