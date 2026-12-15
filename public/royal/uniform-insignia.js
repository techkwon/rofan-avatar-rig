import {PI,tau,smooth,mix,sub,norm,cross,lerp} from './math.js';

const arc=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n));
const gemColor=duke=>duke?'#ce1235':'#224fc9';
const bright=duke=>duke?'#ffede6':'#ffdaa0';
const dark=duke=>duke?'#887683':'#935226';

// Each badge is constructed around its own tangent plane, so the setting,
// pierced wirework and stones lie against the chest, shoulder or belt.
function badge(mesh,duke,mat,at,scale,yaw,pitch,width,depth,detail){
  const [x,y,z]=at;
  const rot=[-pitch,yaw,0],c=Math.cos(yaw),s=Math.sin(yaw);
  const local=(a,b,d)=>{
    const vy=Math.cos(pitch)*b+Math.sin(pitch)*d;
    const vz=-Math.sin(pitch)*b+Math.cos(pitch)*d;
    return [x+scale*(a*c+vz*s),y+scale*vy,z+scale*(vz*c-a*s)];
  };
  const stone={...mat,type:'jewel',color:gemColor(duke)};
  const rim={...mat,color:bright(duke)};
  const patina={...mat,color:dark(duke)};
  const rx=detail?(duke?1.31:1.12):.95,ry=detail?(duke?1.78:1.52):1.18;
  mesh.oval(at,[(rx+.28)*scale,(ry+.29)*scale,.49*scale],patina,16,7,rot);
  mesh.gem(local(0,0,.47),[rx*scale,ry*scale,.96*scale],stone,detail?14:10,rot);
  for(const [r,d] of [[.035,.54],[.27,.31]]){
    mesh.tube(arc(24,t=>local((rx+r)*Math.sin(tau*t),(ry+r)*Math.cos(tau*t),d)),.108*scale,rim,6);
  }
  // The folded edge of the diamond links the eight openwork petals.
  // Raised points catch light, recessed ones reveal the oxidised backing.
  const buckle=mat.part==='belt';
  if(detail||buckle){
    for(const offset of [-1,1]){
      mesh.tube(arc(48,u=>{
        const a=tau*u,dx=Math.sin(a),dy=Math.cos(a);
        const f=(.855+.037*offset)/(Math.abs(dx)+Math.abs(dy));
        return local(width*dx*f,depth*dy*f,.23+.088*offset*Math.cos(16*a));
      }),.067*scale,offset<0?patina:rim,5);
    }
  }
  for(let k=0;k<8;k++){
    const a=k*PI/4,dx=Math.sin(a),dy=Math.cos(a);
    const radius=Math.hypot((rx+.2)*dx,(ry+.2)*dy);
    const reach=Math.hypot(width*dx,depth*dy)*(k%2?.71:1);
    const spoke=(r,l,h)=>local(dx*r+dy*l,dy*r-dx*l,h);
    // A hammered leaf with a raised central ridge forms each point.
    mesh.grid(4,5,mat,(u,v)=>{
      const l=(2*u-1)*(.036+Math.sin(PI*v)*(.63-.28*v));
      const h=.12+.17*Math.cos(l*5.4)+.034*Math.cos(3*PI*v);
      return spoke(mix(radius-.08,reach,v),l,h);
    });
    mesh.tube(arc(8,t=>spoke(mix(radius,reach,t),0,.34)),
      arc(8,t=>scale*(.084-.057*t)),rim,4);
    const axis=a+PI/8;
    const end=Math.hypot(width*Math.sin(axis),depth*Math.cos(axis))*.78;
    // Rounded open-work links between the spear points.
    mesh.tube(arc(detail?15:10,t=>{
      const a=axis+.216*Math.sin(t*tau);
      const r=mix(radius-.19,end,.5-.5*Math.cos(t*tau));
      return local(r*Math.sin(a),r*Math.cos(a),.03+.189*Math.cos(2*t*tau));
    }),.079*scale,mat,5);
    if(k%2===0){
      const pos=spoke(mix(radius,reach,.48),0,.36);
      mesh.oval(pos,[.42*scale,.42*scale,.18*scale],rim,8,4,rot);
      mesh.gem(spoke(mix(radius,reach,.48),0,.52),[.29*scale,.34*scale,.21*scale],stone,6,rot);
      // Paired scrolls open towards the large stone, framing a smaller one.
      if(detail||buckle)for(const sign of [-1,1]){
        mesh.tube(arc(12,t=>{
          const a=1.46*PI*t;
          const r=mix(reach*.92,radius+.31,t)+.2*Math.sin(a);
          return spoke(r,sign*(.35+.38*Math.sin(a-.72)+.26*t),.18+.16*Math.sin(t*PI));
        }),arc(12,t=>scale*(.044+.047*Math.sin(t*PI))),mat,5);
      }
    }
    if(detail){
      mesh.oval(spoke(radius-.16,0,.69),[.133*scale,.134*scale,.17*scale],rim,7,4,rot);
      // Granulated inner bead between the petal and the bezel.
      mesh.oval(spoke(radius+.13,.34,.31),[.114*scale,.114*scale,.113*scale],mat,6,4,rot);
    }
  }
}

function drops(mesh,duke,metal){
  const clasp={part:'clasp',bone:'clasp',type:'metal',color:metal};
  const claspZ=duke?9.41:10.18;
  badge(mesh,duke,clasp,[0,duke?157.6:157.8,claspZ],1,0,duke?.31:.565,duke?4.58:3.12,duke?4.26:3.48,true);
  // Hinge, setting and articulated lozenge below the central star.
  const drop={...clasp,part:'pendant',bone:'pendant'};
  const z=duke?11.44:14.62;
  const y=duke?151.44:151.71;
  const hinge=duke?10.91:12.64;
  mesh.tube([[0,155.19,duke?10.47:12.06],[0,154.47,hinge],[0,y+1.18,z]],.127,drop,6);
  for(const h of [0,1]){
    const c=hinge+(duke?.16:.46)*h;
    mesh.tube(arc(10,t=>[.259*Math.sin(t*tau),154.57-.43*h+.35*Math.cos(t*tau),c]),.089,drop,5);
  }
  if(!duke)mesh.gem([0,154.27,hinge+.41],[.23,.34,.21],{...drop,color:gemColor(duke)},4);
  mesh.tube([[0,y+1.49,z],[.69,y,z],[0,y-1.48,z],[-.69,y,z],[0,y+1.49,z]],.112,drop,6);
  mesh.gem([0,y,z],[.59,1.32,.5],{...drop,color:gemColor(duke)},4);
  // Inset side pins and freely swinging pendants fixed at the cloak corners.
  const pinZ=duke?11.2:10;
  for(const s of [-1,1]){
    const side=s<0?'L':'R',x=s*13.4;
    const metalPin={...clasp,part:'chain',bone:'chest'};
    badge(mesh,duke,metalPin,[x,154,pinZ],duke?.54:.59,s*.285,.18,3.6,3.45,false);
    const tassel={...metalPin,bone:'tassel'+side};
    const bottom=duke?145.9:149.85;
    const center=[x,bottom,pinZ+.82];
    mesh.tube([[x,152.92,pinZ+.26],[x,bottom+.7,pinZ+.82]],.094,tassel,5);
    for(let i=0;i<(duke?9:3);i++){
      const t=i/(duke?9:3);
      mesh.oval([x,mix(152.85,bottom+.68,t),pinZ+mix(.26,.82,t)],[.157,.22,.14],tassel,7,4);
    }
    mesh.gem(center,[.4,1.02,.34],{...tassel,color:gemColor(duke)},5);
    mesh.tube(arc(12,t=>[x+.51*Math.sin(t*tau),bottom+1.09*Math.cos(t*tau),pinZ+.8]),.083,tassel,5);
  }
  const buckle={part:'belt',bone:'hips',type:'metal',color:metal};
  if(!duke){
    const frame=[];
    for(let i=0;i<=4;i++){
      const sx=[1,1,-1,-1,1][i],sy=[-1,1,1,-1,-1][i];
      frame.push([sx*3.7,122+sy*2.07,9.12]);
    }
    mesh.tube(frame,.176,buckle,6);
  }
  badge(mesh,duke,buckle,[0,122,9.37],.732,0,0,duke?5.96:5.48,3.56,false);
}

// Uniform arc-length sampling keeps the chain links equally spaced even at
// the near-vertical ends of a deep drape. Adjacent links interlock at 90°.
function chain(mesh,mat,path,skin){
  const steps=84;
  const samples=arc(steps,path);
  const distance=[0];
  for(let i=1;i<=steps;i++){
    distance.push(distance[i-1]+Math.hypot(...sub(samples[i],samples[i-1])));
  }
  const length=distance[steps],count=Math.round(length/.655),span=length/count;
  let k=1;
  for(let i=0;i<count;i++){
    const start=(i+.5)*span;
    while(k<steps&&distance[k]<start)k++;
    const t=(start-distance[k-1])/(distance[k]-distance[k-1]);
    const c=lerp(samples[k-1],samples[k],t);
    const d=norm(sub(samples[k],samples[k-1]));
    const l=norm(cross([0,0,1],d)),n=cross(d,l);
    const a=.31+(i%2)*PI*.5;
    const v=l.map((f,j)=>f*Math.cos(a)+n[j]*Math.sin(a));
    const bone=skin((k-1+t)/steps);
    const points=arc(8,u=>{
      const broad=.162*Math.cos(u*tau),long=.603*span*Math.sin(u*tau);
      return c.map((x,j)=>x+long*d[j]+broad*v[j]);
    });
    mesh.tube(points,.067,{...mat,bone},4);
  }
}
function chains(mesh,duke,metal){
  const mat={part:'chain',color:metal,type:'metal',bone:'chest'};
  if(duke){
    for(const side of [-1,1])for(const depth of [3.87,5.83,8.23]){
      const path=t=>[side*mix(1.29,13.4,t),mix(156.27,154,t)-4*t*(1-t)*depth,
        mix(10.25,11.26,t)+(depth*.181+.16)*4*t*(1-t)];
      chain(mesh,mat,path,t=>['chest',side<0?'chainL':'chainR',Math.sin(t*PI)]);
    }
  }else{
    const skin=t=>t<.25?['chest','chainL',smooth(0,.25,t)]:t>.75?
      ['chainR','chest',smooth(.75,1,t)]:['chainL','chainR',smooth(.25,.75,t)];
    for(const [depth,dz,dx] of [[18.75,1.65,-1.24],[15.37,2.03,.74],[11.72,4.19,-.64]]){
      const path=t=>{
        const bow=4*t*(1-t);
        return [mix(-13.4,13.4,t)+bow*dx,154-bow*depth,10.29+dz*bow];
      };
      chain(mesh,mat,path,skin);
    }
  }
}
export function regalia(mesh,duke,metal){
  drops(mesh,duke,metal);
  chains(mesh,duke,metal);
}
