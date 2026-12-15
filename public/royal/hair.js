import {PI,tau,clamp,smooth,bell,mix,lerp,randomStream,curve,sub,add,mul,norm,cross,dot} from './math.js';
import {bangs,wisps,templeWaves} from './coiffure.js';
import {zAt} from './sculpt.js';
import {browDepth} from './cranium.js';

// Closed, tapered sweeps. Each control point carries position, width,
// thickness and roll. Transport the frame through curls and avoid flipping
// the ribbon on the return path of a hook.
function makeLock(mesh,duke){
  const random=randomStream(178),detail=randomStream(duke?9637:8129);
  const pale=duke?[.19,.173,.245]:[1.036,.90,.783];
  const dark=duke?[.051,.043,.082]:[.527,.313,.183];
  return function lock(path,brightness,bone='head',small=0,fly=0,combed=false){
    const lite=globalThis.regaliaLowMemory===true;
    const seed=random(),width=lite?(small===2?4:small?7:12):(small===2?5:small?9:17);
    const high=path.some(p=>p[2]>3.5);
    const intervals=high?(small?5:7.6):(small?3.44:5.75);
    const length=Math.max(12,Math.ceil((path.length-1)*intervals*(lite?.818:1)));
    const base=lerp(dark,pale,brightness);
    // Let a few of the fine temple strands brush the brow while the
    // larger waves clear the eye. Use one weight per lock and its fibres.
    const end=path[path.length-1];
    const wisp=small?smooth(3.1,4.2,Math.abs(end[0]))*smooth(5.9,4.8,Math.abs(end[0]))*
      smooth(176.28,177.12,end[1])*smooth(178.61,177.54,end[1]):0;
    const atPart=path[0][1]>181&&path[0][1]<185&&path[0][2]>5.3&&path[0][2]<8.2&&
      Math.abs(path[0][0]-(duke?1.51:.64))<.84;
    // Keep the fringe clear of the far iris. Move the control points
    // before frame transport to retain the direction of the fine strands.
    if(bone==='fringe')path=path.map(([x,y,z,w,d,r=0])=>{
      const tip=smooth(182,175,y),rise=Math.max(0,181.3-y);
      const fall=small===2?.18:small?.224:.314;
      const turn=smooth(178.62,175.06,y);
      return [x*(1-.345*tip),y+rise*(fall-(duke?.054:0)),z-.89*tip-.291*turn,
        w*(1-.396*tip),d*(1-.329*tip),r];
    });
    // Start the parted locks beneath the hairline. Shape the guide first
    // so that the cross sections and all of the fibres turn with the root.
    if(atPart)path=path.map(([x,y,z,w,d,r=0],i)=>{
      const f=1-smooth(0,1.43,i);
      return [x,y+.413*f,z-.594*f,w*(1-.83*f),d*(1-.844*f),r];
    });
    // Flow along the skull from the side part towards the nape. Apply
    // one continuous sweep to broad locks and their individual fibres.
    const frames=[];
    for(let i=0;i<=length;i++){
      const v=i/length,p=curve(path,v);
      const axis=norm(sub(curve(path,v+.002),curve(path,v-.002)));
      const out=norm([p[0],(p[1]-179)*.73,p[2]+.91]);
      let across=norm(cross(axis,out));
      if(i){
        const previous=frames[i-1].a;
        if(dot(across,previous)<0)across=mul(across,-1);
        const transported=norm(sub(previous,mul(axis,dot(axis,previous))));
        across=norm(lerp(transported,across,smooth(.18,.87,Math.abs(dot(across,transported)))*.81));
      }
      const normal=cross(across,axis);
      const w=smooth(.24,.997,v);
      frames.push({p,a:across,b:normal,w});
    }
    const part=bone==='fringe'?'fringe':'hair';
    const mat={bone:'head',part,type:small===2?'strand':'hair',wave:'hair',wrap:true};
    function point(v,j,offset,raised){
      const {p,a,b,w}=frames[Math.round(v*length)];
      const t=j+(p[5]||0),h=Math.cos(t);
      const width=Math.max(.005,p[3]),depth=Math.max(.007,p[4]);
      const grooves=1+.011*Math.sin(12*t+v*3+seed*tau)+.012*Math.sin(7*t-v*8);
      const x=Math.sin(t)*(width+offset),z=h*(depth*grooves+raised);
      const pos=add(p,add(mul(a,x),mul(b,z)));
      if(bone==='fringe'){
        // Pull the centre curl closer to the bridge without turning it into
        // a flat strip. Leave the ends free to arc away below the eyes.
        const curl=bell((pos[1]-176.78)/1.215)*smooth(2.84,.84,Math.abs(pos[0]));
        pos[0]+=curl*((duke?.376:.34)-(duke?.58:.498)*pos[0]);
        pos[2]-=curl*smooth(8.089,9.521,pos[2])*(duke?.511:.479);
      }
      // Comb the temple layers off the outer brow together. A continuous
      // field keeps the fine fibres attached as the lock clears the orbit.
      if(!combed&&(bone==='lockL'||bone==='lockR')){
        const side=Math.sign(pos[0]),q=Math.abs(pos[0]);
        const lift=(1-.856*wisp)*smooth(1.05,3.38,q)*smooth(3.44,7.74,pos[2])*
          smooth(175.32,178.91,pos[1])*smooth(185.41,181.38,pos[1]);
        pos[0]+=side*(lift*(duke?.37:.317)+wisp*w*(duke?.42:.31));
        pos[1]+=lift*(duke?.64:.466)-wisp*(duke?.237:.243)*w;
        pos[2]-=lift*(duke?.766:.54);
      }
      if(!combed&&pos[2]<6.75&&pos[1]>169.8){
        const x=pos[0]/.86,z=pos[2]+1.12;
        const side=smooth(1.16,6.59,Math.abs(x))*smooth(6.75,.05,pos[2]);
        const t=side*(.374-smooth(175.28,188.3,pos[1])*.982)*smooth(169.8,174.81,pos[1])*Math.sign(x);
        const c=Math.cos(t),s=Math.sin(t);
        pos[0]=.86*(x*c+z*s);
        pos[2]=z*c-x*s-1.12;
      }
      // Displace the roots with the forehead. Keep the swinging tips
      // slightly above the skin and leave the silhouette at the nape alone.
      if(pos[2]>4.3&&pos[1]>174.38){
        const dz=browDepth(pos[0],pos[1],duke);
        const front=smooth(4.3,7.1,pos[2]);
        const fringe=bone==='fringe'&&pos[1]<181.7;
        const lift=fringe?mix(.035,1,smooth(177.62,181.7,pos[1])):1;
        pos[2]+=front*dz*lift;
        if(fringe&&Math.abs(pos[0])<3.2&&pos[2]>6.6){
          const gap=zAt(pos[0],pos[1],duke)+.139-pos[2];
          pos[2]+=.5*(gap+Math.sqrt(gap*gap+.017))*smooth(3.2,2.45,Math.abs(pos[0]));
        }
      }
      const weight=(bone==='head'?.16:1)*w;
      return {p:pos,bone:['head',bone,w],aux:[seed,weight,bone==='fringe'?1:0,0]};
    }
    mesh.grid(width,length,mat,(u,v)=>{
      const angle=(u-.5)*tau;
      const d=point(v,angle,0,0);
      const light=(.782+.248*smooth(.016,.31,v)-.041*smooth(.77,1,v))*
          (.82+.146*Math.cos(angle)+.025*Math.sin(7*angle+v*4.6+seed*18));
      const root=atPart?.71+.29*smooth(.064,.329,v):1;
      return {...d,c:mul(base,root*(small===2?1.02:light))};
    });
    // Separate, tapered fibres lift from each wave. Follow the transported
    // frame so the highlight and the silhouettes turn with the lock.
    const count=small===2?0:lite?(high?(small?3:6):(small?1:2)):high?(small?5:9):(small?1:3);
    const steps=length;
    for(let j=0;j<count;j++){
      const offset=(2*(j+.21+.58*detail())/count-1)*1.8;
      const phase=tau*detail(),flight=(j%4?.096:duke?.76:.629)*detail();
      const distance=.092+.233*detail(),curl=detail()*.46-.23;
      const r=.009+detail()*.017,shine=detail();
      const tint=shine<.47?mul(base,.55+.38*shine):lerp(base,pale,.38+.58*shine);
      mesh.grid(1,steps,{...mat,wrap:false,type:'strand'},(u,v)=>{
        const a=offset+distance*Math.sin(v*5.3+phase)+curl*v;
        const h=Math.sin(v*PI),tip=smooth(.64,1,v);
        const lift=(.039+flight+.038*Math.sin(10*v+phase))*h+.014+tip*.19;
        const d=point(v,a,lift,lift),f=frames[Math.round(v*length)];
        const tangent=add(mul(f.a,Math.cos(a)),mul(f.b,-Math.sin(a)));
        const width=(2*u-1)*r*(.06+.94*h**.57);
        d.p=add(d.p,mul(tangent,width));
        d.p[1]+=.108*Math.sin(phase)*tip;
        return {...d,c:mul(tint,.77+.22*h+.05*Math.sin(phase+v*6.7))};
      });
    }
    for(let k=0;k<fly;k++){
      const edge=(k%2?1:-1);
      const a=edge*(.56+random()*.81),t=.23+random()*.38;
      const lift=(k%3===2?.68:.13)+random()*.226;
      const points=[],rad=[];
      for(let i=0;i<=length;i++){
        const v=i/length,h=Math.sin(PI*v);
        const angle=a+t*Math.sin(v*4.2+seed*5.4);
        const d=point(v,angle,lift*h,lift*h);
        points.push(d);rad.push(.002+(.014+(k%3===2?.001:.019))*h**.54);
      }
      mesh.tube(points,rad,{...mat,type:'strand',color:lerp(base,pale,k%3?.17:.71)},4);
    }
  };
}

function foundation(mesh,duke){
  const split=duke?1.47:.64;
  // Softly feathered roots in the gap between parted waves.
  const base=duke?[.903,.766,.746]:[.995,.885,.816];
  const roots=lerp(duke?[.075,.055,.085]:[.555,.316,.189],base,duke?.052:.121);
  mesh.grid(168,66,{part:'hair',type:'skin',bone:'head'},(u,v)=>{
    const t=2*u-1,x=split+t*3.16+.158*Math.sin(3.34*v);
    // Fan the roots away from a shared curved part. The short, fine
    // strokes follow the arch rather than crossing it in horizontal bands.
    const q=Math.abs(t),rise=v*5.64;
    const arch=Math.sqrt(q*q+.002)-.045;
    const arc=1-Math.exp(-4.81*arch);
    const flow=rise-arc*(1.58+.331*v)+.173*q+.06*Math.sin(14*t+3*v);
    const strokes=.087*Math.sin(27*flow+1.51*Math.sin(flow*4.4))+.046*Math.cos(44*flow-.4*t);
    const line=181.53+.313*arc+.043*Math.sin(t*9)+.031*Math.sin(31*t+v*5);
    const y=line+rise;
    const fall=.82*smooth(.23,.76,v)+1.378*smooth(.62,1,v);
    const swell=arc*.264+.028*Math.sin(9.47*flow)+.104*strokes;
    const top=7.917+swell-.069*x*x-fall+browDepth(x,y,duke);
    const z=mix(zAt(x,y,duke)-.136,top,smooth(.018,.224,v));
    const f=smooth(.093,.813,rise+.057*Math.sin(119*t)+.057*Math.cos(74*t));
    const glow=1.013+strokes+.084*bell(t/.023);
    const light=smooth(.015,.38,v)*(.19+.596*arc+.168*v);
    const tip=duke?[.202,.175,.262]:[.99,.803,.644];
    return {p:[x,y,z],c:lerp(base,mul(lerp(roots,tip,light),glow),f)};
  });
  const color=duke?'#221c33':'#b27752';
  mesh.grid(94,42,{part:'hair',type:'hair',bone:'head',color,wrap:true},(u,v)=>{
    const a=(u-.5)*tau,h=Math.cos(a),s=Math.sin(a);
    const front=smooth(-.21,.91,h);
    // Arch the root line over the helix so the ear stays clear as the
    // outer layers move independently of the skull.
    const rim=smooth(-.41,-.15,h)*smooth(.534,.293,h);
    const hairline=Math.max(171.9+6.75*rim,
      mix(171.9,182.13,front)-.117*bell((a-.07)/.15)-.76*bell((h-.16)/.23));
    const roll=Math.acos(clamp((hairline-179)/11,-1,1));
    const b=mix(.0001,roll+.064*smooth(.9,1,v),v);
    const curl=.114*Math.sin(a*13-1.62*v)+.065*Math.sin(22*a+3*v);
    const r=Math.sin(b)*(1-.15*smooth(.86,1,v));
    return {p:[(.18*(1-v)+s*r*(7.67+curl)),179+11*Math.cos(b),-.93+h*r*(9.72+curl)],
      c:[1,1,1],uv:[u*4,v],aux:[.531,0,0,0]};
  });
}
function back(lock,duke){
  const random=randomStream(duke?701:464);
  const at=(a,y,r,w,h,tilt=0)=>[Math.sin(a)*r*.846,y,-1.25+Math.cos(a)*r,w,h,tilt];
  // Nape, then broad layers falling away from an off-centre crown.
  for(let i=0;i<23;i++){
    const a=1.84+2.598*(i/22)+.05*random(),k=.097+.162*random();
    const b=i%2?1:-1,w=.82+random()*.38;
    const side=Math.abs(Math.sin(a));
    const height=166.63+random()*1.91+3.59*side**4;
    const tip=(duke?.42:0)+random()*.88,curl=.154*Math.sin(i*4.61+(duke?.676:0));
    const bone=Math.sin(a)<0?'lockL':'lockR';
    lock([at(a+k,181,7.6,w,.56),at(a+k*.51,177.1,8.97,w*1.33,.88),
      at(a,173.51,8.29,w,.81),at(a+curl*.63,mix(173.51,height,.52),7.02,.71,.49),
      at(a+curl*.27-k*.3,mix(173.51,height,.8),6.37+tip*.44,.35,.23),
      at(a-k*.71+b*.071,height,6.34+tip,.004,.003)],.28+random()*.33,bone,1,i%5===1?1:0);
  }
  for(let layer=0;layer<2;layer++){
    const count=layer?15:17;
    for(let i=0;i<count;i++){
      const a=1.601+3.081*(i/(count-1)),k=random()*.31+.14;
      const s=Math.sin(a)>.03?1:-1;
      const end=171.32+(layer?2.92:0)+3.86*random();
      const theta=.818*k;
      const sweep=s*(.086+.233*Math.sin(i*4.74+layer*5.13));
      const w=1.19+random()*.76,r=.63+random()*.5;
      const target=layer?10.23:8.74;
      const bone=s<0?'lockL':'lockR';
      lock([at(a+k,189.21,1.26,.48,.28),at(a+k,188.24,5.94,w*.88,.71),
        at(a+theta+sweep*.41,185.39,8.92,w,r+.087,.1),at(a+.09+sweep*.71,181.1,10.03,w*.94,r,-.14),
        at(a+sweep*.26,181.1+(end-181.1)*.46,10.09,w*.61,.58,.28),
        at(a-.091*s-sweep*.22,end+1.09,target+.14,.345,.25),
        at(a-.12*s-sweep*.57,end,target+random()*.812,.007,.007)],
        .4+.324*random()+(layer?.05:0),bone,layer?1:0,i%3===1?2:0);
    }
  }
}

export function hair(mesh,duke){
  foundation(mesh,duke);
  const lock=makeLock(mesh,duke);
  back(lock,duke);
  bangs(lock,duke);
  wisps(lock,duke);
  crown(lock,duke);
  templeWaves(lock,duke);
}

// Fine locks leave the part in staggered arcs. Both ends tuck beneath
// neighbouring sweeps so no flat strip is visible at the hairline.
function crown(lock,duke){
  const split=duke?1.47:.64;
  for(const s of [-1,1]){
    const bone=s<0?'lockL':'lockR';
    // Long waves turn into the fringe at different heights. The upper
    // pair meet the arcs from the crown so the hairline is continuous.
    for(let i=0;i<4;i++){
      const a=s<0?.193:-.072,r=split+s*.032+.089*Math.sin(3.61*i+s);
      const point=(x,y,z,w)=>[r+s*x*(1+.076*i),y+a+i*.797+.09*i*x,
        z-i*(.18+.038*i),w*(1+.156*i),w*.73];
      lock([point(-.07,181.9,7.31,.077),point(.081,182.737,8.011,.327),
        point(.618,183.442,8.442,.529),point(1.561,183.651,8.773,.681),
        point(2.7,182.748,8.823,.632),point(3.06,181.29,8.939,.406),
        point(2.964,180.1,8.71,.108),point(2.693,179.47,8.41,.005)],
      (duke?.347:.596)+.071*i+.072*s,bone,1);
    }
    // The crown rolls backward over the skull from a narrow, curved
    // part. Underlying locks bridge the valley as the fringe separates.
    for(let i=0;i<4;i++){
      const a=i*.716,root=split+.117*Math.sin(1.6*i+s),lift=(s<0?.192:-.089);
      lock([[root-.14*s,184.5+a,6.7-.41*a,.12,.089],
        [root+.076*s,186.04+a+lift,7.1-.649*a,.567,.468],
        [root+.799*s,187.31+a+lift,7.14-1.078*a,.792,.582],
        [root+2.31*s,187.78+a*.85+lift,6.581-1.443*a,.973,.61],
        [root+4.07*s,187.13+a*.59,6.739-1.351*a,.571,.351],
        [root+5.28*s,185.99+a*.531,6.253-1.323*a,.006,.004]],
      (duke?.387:.621)+.083*Math.sin(4*i+s),bone,1);
    }
  }
}
