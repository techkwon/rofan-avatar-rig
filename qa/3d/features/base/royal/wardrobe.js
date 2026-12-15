import {PI,tau,smooth,mix,bell,profile,curve,norm,sub,cross,add,mul} from './math.js';
import {cutCloth} from './uniform-textiles.js';
import {regalia} from './uniform-insignia.js';

// Unposed tailoring stations: height, half width, half depth, front offset.
// A slim waist opens into a bell skirt over the moving thighs.
const stations=[
  [95,17.25,11.78,-.10],[99,16.65,11.26,-.08],[105,15.7,10.48,-.12],
  [113,14.05,9.26,0],[119,12.56,8.4,0],[122,12.16,8.09,0],
  [125.4,12.42,8.3,0],[129,12.97,8.69,.03],[139,15.27,9.56,.08],
  [146,17.15,10.65,.08],[150,17.9,10.52,.05],[154,19.45,9.49,0],
  [156.9,19.57,8.57,0],[158.7,16.23,7.85,-.05],[160,11.77,7,-.13],
  [161,7.9,6.24,-.16],[162,4.91,5.25,-.13]
];
const section=y=>profile(stations,y);
const series=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
function binding(x,y){
  if(y<110.65)return ['hips',x<0?'thighL':'thighR',.84*smooth(110.65,95.8,y)*smooth(0,5.2,Math.abs(x))];
  if(y>145)return 'chest';
  return ['hips','chest',smooth(124,145,y)];
}
function hem(t,duke){
  const front=Math.max(0,Math.cos(t));
  return (duke?97.7:97.3)+(duke?.55:3.3)*front*front+
    (duke?2.72:1.9)*bell(t/.105)-1.3*bell((Math.abs(t)-PI)/1.1);
}
function surface(t,y,extra=0){
  const [rx,rz,cz]=section(y);
  const s=Math.sin(t),c=Math.cos(t),a=Math.abs(t);
  const dart=bell((a-.625)/.12)*.075;
  const lapels=bell((y-147)/6)*bell((a-.385)/.28)*.37;
  const below=bell((y-105)/9)*(.23*Math.cos(9*t+.17*y)+.10*Math.cos(14*t-.05*y));
  const tuck=bell((y-126)/3)*(.18*Math.sin(2.28*y+2*a)+
    .17*Math.cos(1.24*y+6*t)+.13*Math.sin(12*t-1.6*y));
  const ease=extra+below+tuck+lapels+dart;
  const p=[(rx+ease)*s,y,cz+(rz+ease)*c*(1+.135*s*s)];
  const shade=1-.11*bell((y-123.6)/1.8)-.095*bell((a-1.25)/.53)+.21*tuck+.1*below;
  return {p,c:[shade,shade,shade],bone:binding(p[0],y)};
}
function button(mesh,x,y,r,alloy,duke){
  const [rx]=section(y);
  const t=Math.asin(x/rx),ang=t*.64;
  const [cx,,z]=surface(t,y,.16).p;
  const mat={...alloy,bone:binding(cx,y)};
  mesh.oval([cx,y,z],[r,r,.29],mat,14,7,[0,ang,0]);
  const local=(a,b,depth)=>[cx+Math.cos(ang)*a+Math.sin(ang)*depth,y+b,z+Math.cos(ang)*depth-Math.sin(ang)*a];
  mesh.tube(series(16,u=>local(.84*r*Math.cos(tau*u),.84*r*Math.sin(tau*u),.19)),
    .056,{...mat,color:duke?'#f5e2df':'#fbe0a0'},5);
  mesh.tube(series(10,u=>{
    const rad=r*(.45+.16*Math.cos(5*tau*u));
    return local(rad*Math.sin(tau*u),rad*Math.cos(tau*u),.269);
  }),.068,{...mat,color:duke?'#7e7480':'#97602d'},4);
}
function tunic(mesh,duke,metal){
  const mat={part:'jacket',type:duke?'velvet':'silk',bone:'chest',map:'royal-jacquard',wrap:true};
  const alloy={part:'jacket',type:'metal',bone:'chest',color:metal};
  // More stations near the clavicles and throat than the straight body.
  mesh.grid(88,49,mat,(u,v)=>{
    const t=(u-.5)*tau;
    const y=mix(hem(t,duke),162,1-(1-v)**1.34);
    return {...surface(t,y),uv:[u,(162-y)/67]};
  });
  // Contrast facing and the turned metal cord run all the way around the hem.
  mesh.grid(88,2,{...mat,map:'',color:duke?'#110f1d':'#d69d52'},(u,v)=>{
    const t=(u-.5)*tau;
    return surface(t,hem(t,duke)+.66*v,.08);
  });
  mesh.tube(series(88,u=>{
    const t=(u-.5)*tau;return surface(t,hem(t,duke)+.32,.155);
  }),.116,alloy,6);
  for(const s of [-1,1]){
    const outer=duke?4.9:8.38;
    for(const t of [.033*s,outer*s/16])mesh.tube(series(36,v=>{
      const y=mix(hem(t,duke)+.39,158.8,v);
      return surface(t,y,.105);
    }),duke?.052:.071,alloy,5);
  }
  if(duke){
    for(const y of [126.7,133.15,139.6,146.05])button(mesh,1.97,y,.82,alloy,true);
  }else{
    for(const s of [-1,1])for(const y of [129,135.38,141.76])button(mesh,5.88*s,y,.93,alloy,false);
  }
}

function belt(mesh,duke,metal){
  const band={part:'belt',type:'leather',bone:'hips',color:duke?'#191723':'#232448',wrap:true};
  const hardware={part:'belt',type:'metal',bone:'hips',color:metal};
  function strap(t,h,r=.0){
    const y=122+(h-.5)*(duke?3.85:4.35);
    const s=Math.sin(t),c=Math.cos(t);
    const height=.24*(h-.5)**2+.09*Math.cos(PI*(h-.5));
    return [(12.95+r+height)*s,y,(8.92+r+height)*c*(1+.135*s*s)];
  }
  mesh.grid(72,5,{...band,color:'#ffffff',map:'royal-leather'},(u,v)=>strap((u-.5)*tau,v));
  for(const h of [0,1]){
    mesh.grid(72,1,band,(u,v)=>strap((u-.5)*tau,h,-v*.83));
    mesh.tube(series(72,u=>strap((u-.5)*tau,h,.014)),duke?.084:.112,hardware,5);
  }
  for(const s of [-1,1])for(const a of [.685,2.33]){
    const point=(u,v,r)=>strap(s*(a+(u-.5)*.134),1.128*v-.064,r);
    mesh.grid(6,4,{...hardware,color:duke?'#544857':'#b77934'},(u,v)=>point(u,v,.2+.21*Math.sin(PI*u)));
    for(const h of [0,1])mesh.tube(series(6,t=>point(t,h,.23+.21*Math.sin(PI*t))),.106,hardware,5);
    for(const u of [0,1])mesh.tube(series(6,t=>point(u,t,.23)),.091,hardware,5);
    mesh.tube(series(12,u=>point(.5+.29*Math.sin(tau*u),.5+.315*Math.cos(tau*u),.433)),.068,hardware,4);
    if(a<1){
      const jewel={...hardware,color:duke?'#921933':'#203e9c'};
      mesh.gem(point(.5,.5,.44),[.28,.48,.21],jewel,4,[0,s*.51,0]);
      for(const h of [.143,.857])mesh.oval(point(.5,h,.44),[.21,.21,.17],hardware,7,4);
    }
  }
}

// The vine follows the stand collar's curved surface. The two sides of
// each leaf rise towards the midrib, catching the light as the head turns.
function laurel(mesh,rim,alloy,duke){
  const vein={...alloy,color:duke?'#eadcdc':'#ffdb95'};
  const stem=[[.94,.85],[1.77,1.86],[2.09,3.1],[2.77,3.85],[4.18,4.23],
    [4.74,4.94],[4.43,5.36],[4.08,5.03]];
  const leaves=[
    [1.54,1.67,.86,3.33,.21,.36],[1.87,2.04,3.65,2.97,.32,.44],
    [2.08,2.77,1.62,4.78,.26,.43],[2.37,3.49,2.93,5.83,-.31,.45],
    [2.54,3.74,4.38,3.41,-.19,.41],[3.25,4.04,3.78,5.24,-.15,.29],
    [3.89,4.11,6.33,4.44,.36,.47],[4.64,4.59,5.56,5.73,.14,.32]
  ];
  for(const side of [-1,1]){
    const point=(q,d)=>rim(side<0?1-q[0]/39:q[0]/39,q[1]/6.68,d);
    mesh.tube(series(32,t=>point(curve(stem,t),.119)),.068,alloy,5);
    for(const [x,y,X,Y,bend,width] of leaves){
      const dx=X-x,dy=Y-y,l=Math.hypot(dx,dy);
      const leaf=(u,v)=>{
        const t=2*u-1,arc=Math.sin(PI*v);
        const r=arc*(bend+t*width*(1.21-.53*v))+.009*t;
        const h=.066+arc*(.068+.144*(1-Math.abs(t)));
        const c=.74+.29*arc+.092*t;
        return {p:point([x+v*dx-r*dy/l,y+v*dy+r*dx/l],h),c:[c,c,c]};
      };
      mesh.grid(4,8,alloy,leaf);
      mesh.tube(series(7,v=>leaf(.5,v*.89)),series(7,v=>.047-.031*v),vein,4);
    }
    for(const q of [[4.08,5.03],[1.15,3.86],[3.59,2.48]]){
      mesh.oval(point(q,.15),[.121,.122,.12],vein,7,4);
    }
  }
}

function collar(mesh,duke,metal){
  const metalEdge={part:'collar',type:'metal',bone:'chest',color:metal};
  const lining={part:'collar',type:'silk',bone:'chest',color:duke?'#2d2432':'#f9ede4'};
  const outside={part:'collar',type:'velvet',bone:'chest',map:'royal-standing'};
  function rim(u,h,d=0){
    const gape=(duke?.029:.061)+(duke?.131:.2)*(h*h*.79+h*.21);
    const t=mix(gape,tau-gape,u),s=Math.sin(t),c=Math.cos(t);
    const width=5.74+1.78*(1-h)**1.58;
    const depth=6.32+2.38*(1-h)**1.56;
    const y=mix(158.7,165.38,h)-.83*Math.max(0,c)**8-.24*(1-h)*c-.56*c*h;
    return [(width+d)*s,y,(depth+d)*c];
  }
  mesh.grid(60,11,outside,(u,v)=>({p:rim(u,v),uv:[u,1-v]}));
  mesh.grid(60,1,lining,(u,v)=>rim(u,1,-.95*v));
  mesh.grid(60,4,lining,(u,v)=>rim(u,v,-.22));
  mesh.tube(series(60,u=>rim(u,1,.028)),.133,metalEdge,6);
  mesh.tube(series(60,u=>rim(u,.045,.017)),.113,metalEdge,5);
  laurel(mesh,rim,metalEdge,duke);
  for(const edge of [0,1]){
    mesh.tube(series(10,v=>rim(edge,v,.045)),.128,metalEdge,6);
    mesh.grid(2,10,lining,(u,v)=>rim(edge,v,-.22*u));
  }
  // Tucked shirt peeks above the stand collar. Its front cut-out is shallower.
  mesh.grid(42,6,lining,(u,v)=>{
    const seam=.003+.083*v**2;
    const t=mix(seam,tau-seam,u),c=Math.cos(t);
    return [(5.13+.96*(1-v))*Math.sin(t),mix(159.2,165.61,v)-.57*c-1.31*v*Math.max(0,c)**24,(5.73+1.1*(1-v))*c];
  });
}
function sash(mesh,duke,metal){
  // The two flaps bridge the throat clasp and the cape fasteners.
  const trim={part:'collar',type:'metal',bone:'chest',color:metal};
  const cloth={part:'collar',type:duke?'velvet':'silk',bone:'chest',map:'royal-sash'};
  for(const side of [-1,1]){
    function panel(u,v){
      const b=4*u*(1-u);
      const x=side*(.46+u*13.2);
      const y=mix(157.73,154,u)+b*(duke?-.22:1.02)+(v-.5)*(duke?1.69:2.73);
      const z=mix(8.93,duke?11.3:10,u)+.19*b+.09*Math.cos(3*v*PI+1.4*u)-.71*(v-.5)
        +.21*b*Math.sin(v*PI);
      return {p:[x,y,z],uv:[u,v],bone:['chest',side<0?'shoulderL':'shoulderR',.42*u**2]};
    }
    mesh.grid(24,8,cloth,panel);
    for(const h of [0,1])mesh.tube(series(24,t=>panel(t,h)),duke?.089:.13,trim,6);
    if(duke){
      // The crimson ribbon lies over a second, steeper embroidered lapel.
      const revers=(u,v)=>{
        const x=side*(1.71+10.11*u),y=157.18-6.4*u+(v-.5)*1.83;
        const z=surface(Math.asin(x/section(y)[0]),y).p[2]+.32+.145*Math.sin(PI*v);
        return {p:[x,y,z],uv:[.565+.043*v,.1+.18*u]};
      };
      mesh.grid(26,6,{...cloth,map:'royal-jacquard'},revers);
      for(const h of [0,1])mesh.tube(series(26,t=>revers(t,h)),.085,trim,5);
    }
  }
}

function jabot(mesh){
  // A short fan, a diagonally gathered ruffle and a tapered tail. Constrain
  // the lateral wave to the local cloth width so the pleats never invert.
  const lace={part:'collar',type:'lace',bone:'chest',map:'royal-lace'};
  const edge={part:'collar',type:'silk',bone:'chest',color:'#fff8ef'};
  const tiers=[
    [157.7,150.85,7.88,.32,3.31,3.21,-.72,2.19,-.52],
    [156.43,145.35,7.64,1.27,2.64,3.64,-1.21,2.35,.25],
    [152.08,140.25,3.47,2.35,1.82,1.79,.9,2.72,.41]
  ];
  const count=globalThis.regaliaLowMemory===true?72:96;
  for(const [top,base,width,shift,lift,cycles,bias,rise,swing] of tiers){
    function fold(u,v){
      const radial=u*2-1,edgeWeight=radial**2;
      const phase=(cycles*u+.098*v)*tau+shift+.27*Math.sin(tau*u);
      const pleat=Math.cos(phase);
      const x=width*(1-.77*v)*(radial+.031*Math.sin(phase))+swing*(1-v)**2;
      const scallop=.105*Math.cos(tau*12*u)*(1-v)**4;
      const y=mix(base+rise*edgeWeight+.81*pleat*(1-.79*edgeWeight)-bias*radial,top,v)+scallop;
      const drape=(.91*pleat+lift+.218*Math.sin(2*phase))*(1-.8*v)+.235*bell(v/.13);
      const z0=surface(Math.asin(x/section(y)[0]),y).p[2]+.19+drape;
      // Tuck the gathers beneath the hinged sapphire, including its swing.
      const cap=mix(14,10,smooth(151.3,157.6,y));
      const z=z0-bell(x/1.79)*Math.max(0,z0-cap);
      const shade=.949+.104*pleat-.09*v-.052*edgeWeight;
      const bone=['chest','clasp',.23*smooth(158,148,y)];
      return {p:[x,y,z],uv:[u,1-v],c:[shade+.018,shade,shade+.012],bone};
    }
    mesh.grid(count,21,lace,fold);
    // Roll the scalloped edge underneath itself. The warm reflected light
    // on the inner return outlines each upturned fold in three-quarter view.
    mesh.grid(count,4,lace,(u,v)=>{
      const {p:[x,y,z],bone,c}=fold(u,0);
      const depth=.48*v+.11*Math.sin(PI*v);
      const shade=1-.28*Math.sin(.72*PI*v);
      return {p:[x*(1-.036*v),y+.53*v*v,z-depth],c:mul(c,shade),uv:[u,1-.055*v],bone};
    });
    mesh.tube(series(count,u=>fold(u,0)),.055,edge,5);
    mesh.tube(series(count,u=>fold(u,.061)),.036,edge,4);
  }
}

// A loop of gold bullion is anchored to the left epaulette brooch.
// Wind the individual strands in a frame perpendicular to the cord so the
// twist stays round even where the garment turns away from the camera.
function aiguillette(mesh){
  const path=[[-13.72,154,10.09],[-15.24,149.1,10.28],[-16.06,143.7,9.51],
    [-15.73,139.94,9.22],[-14.22,138.33,9.24],[-12.59,138.62,9.87],
    [-11.48,141.33,10.58],[-11.91,147.68,11.05],[-13.16,154,10.12]];
  const gold={part:'chain',type:'metal',bone:'chest',color:'#99602f'};
  const frames=series(globalThis.regaliaLowMemory===true?138:198,t=>{
    const p=curve(path,t),tangent=norm(sub(curve(path,t+.001),curve(path,t-.001)));
    const side=norm(cross([0,0,1],tangent)),front=cross(tangent,side);
    const shoulder=smooth(152,144,p[1])*smooth(11.5,17.2,-p[0]);
    const bone=p[1]>152?['chest','chainL',smooth(154,152,p[1])]:['chainL','upperArmL',.71*shoulder];
    return {p,bone,side,front,t};
  });
  mesh.tube(frames,.148,gold,6);
  for(const [k,color] of ['#d59a4f','#ffda87','#f0bb69'].entries()){
    const strand=frames.map(({p,bone,side,front,t})=>{
      const phase=(22*t+k/3)*tau;
      const r=add(mul(side,.152*Math.cos(phase)),mul(front,.152*Math.sin(phase)));
      return {p:add(p,r),bone};
    });
    mesh.tube(strand,.117,{...gold,color},5);
  }
}

export function uniform(mesh,duke){
  const metal=duke?'#c5b8be':'#e4b367';
  cutCloth(mesh,duke);
  tunic(mesh,duke,metal);
  belt(mesh,duke,metal);
  collar(mesh,duke,metal);
  sash(mesh,duke,metal);
  if(!duke){
    jabot(mesh);
    aiguillette(mesh);
  }
  regalia(mesh,duke,metal);
}
