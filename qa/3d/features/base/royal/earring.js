import {tau,curve} from './math.js';

export const pin=[6.49,173.316,-.637];
// A suspended setting points outwards, following the ear. Every part of
// the bezel and the anchor of the second joint uses the same local frame.
const turn=.892,co=Math.cos(turn),si=Math.sin(turn);
const at=(x,y,z=0)=>[pin[0]+co*x*1.163+si*z,pin[1]-y,pin[2]+co*z-si*x*1.163];
export const hinge=at(.13,2.78,.088);
const length=duke=>duke?4.03:3.988;
export const dropCenter=duke=>at(.13,length(duke),.186);

export function earring(mesh,duke){
  const shade=duke?'#aa93a1':'#dd9c36',light=duke?'#f5e5e6':'#ffda85';
  const dark=duke?'#6c4358':'#894523';
  const hue=duke?'#920523':'#102a9e';
  const metal=(bone='ear',color=shade)=>({part:bone==='drop'?'drop':'earring',bone,color,type:'metal'});
  const ball=(x,y,z,r,bone='ear',color=light)=>mesh.oval(at(x,y,z),[r,r,r],metal(bone,color),7,5);
  function link(x,y,z,rx,ry,bone='ear',side=false){
    const ring=Array.from({length:17},(_,i)=>{
      const a=tau*i/16,q=rx*Math.sin(a);
      return at(x+(side?q*.36:q),y+ry*Math.cos(a),z+(side?q:0));
    });
    mesh.tube(ring,.031,metal(bone),5);
  }
  function stone(x,y,r,h,bone='ear',depth=.175,pear=false){
    const oval=duke&&bone==='ear';
    const path=oval?Array.from({length:17},(_,i)=>[Math.sin(i*tau/16),-Math.cos(i*tau/16)]):
      pear?[[0,-1],[.52,-.46],[.875,-.01],[1,.353],[.874,.697],[.548,.916],[0,1],[-.548,.916],[-.874,.697],[-1,.353],[-.875,-.01],[-.52,-.46],[0,-1]]:
      [[0,-1],[1,0],[0,1],[-1,0],[0,-1]];
    const sides=path.length-1;
    const frame=path.map(([u,v])=>at(x+u*r,y+v*h,.091));
    mesh.tube(frame,.068,metal(bone,dark),6);
    mesh.tube(path.map(([u,v])=>at(x+u*r,y+v*h,.138)),.041,metal(bone,light),7);
    mesh.grid(sides,5,{...metal(bone,hue),type:'jewel',wrap:true},(u,v)=>{
      const [w,z]=[[.02,-1],[.96,-.48],[1,.17],[.7,.76],[.4,1],[.01,1]][Math.round(v*5)];
      const q=path[Math.round(u*sides)];
      return at(x+w*q[0]*r,y+w*q[1]*h,.098+depth*z);
    });
    // A second rail, tapered prongs and separately cut accents keep a
    // highlight visible from the side and from behind during a spin.
    if(r>.3){
      mesh.tube(path.map(([u,v])=>at(x+u*r*.89,y+v*h*.89,-.012)),.038,metal(bone),6);
      for(let i=0;i<sides;i+=oval?4:pear?3:1){
        const [u,v]=path[i];
        const tab=(k,z)=>at(x+u*r*k,y+v*h*k,z);
        mesh.tube([tab(.84,-.036),tab(1.11,.068),tab(1.039,.174),tab(.85,.212)],
          [.029,.06,.052,.026],metal(bone,light),6);
        ball(x+u*r,y+v*h,.19,.056,bone);
      }
    }
  }
  // Stud and the first ring are attached to the head.
  mesh.oval(at(0,0,-.071),[.204,.271,.167],metal('head',dark),12,9,[0,turn,0]);
  mesh.gem(at(0,.008,.059),[.141,.211,.126],metal('head',hue),9,[0,turn,0]);
  for(let i=0;i<8;i++)ball(.175*Math.sin(i*tau/8),.23*Math.cos(i*tau/8),.106,.046,'head');
  link(.035,.362,.079,.097,.14,'head',true);
  link(.054,.538,.098,.122,.163);
  if(duke){
    link(.078,.75,.098,.132,.176,'ear',true);
    ball(.093,.887,.078,.084);
    for(const s of [-1,1]){
      const path=[[.093,.89],[.13+s*.43,1.214],[.13+s*.59,1.65],[.13+s*.39,2.132],[.13,2.361]];
      mesh.tube(Array.from({length:19},(_,i)=>{
        const [x,y]=curve(path,i/18);
        return at(x,y,.072);
      }),.044,metal(),6);
      for(const t of [-1,1]){
        const ornament=[[.13+.406*s,1.627],[.13+.633*s,1.628+t*.117],
          [.13+.586*s,1.64+t*.389],[.13+.344*s,1.64+t*.415],
          [.13+.29*s,1.64+t*.296],[.13+.391*s,1.64+t*.273]];
        mesh.tube(Array.from({length:21},(_,i)=>{
          const [x,y]=curve(ornament,i/20);
          return at(x,y,.121);
        }),.032,metal('ear',light),5);
        ball(.13+.586*s,1.64+t*.389,.095,.068);
      }
      const x=.13+.641*s;
      ball(x,1.641,.096,.098);
      mesh.gem(at(x,1.641,.185),[.056,.077,.066],metal('ear',hue),6,[0,turn,0]);
    }
    stone(.13,1.648,.283,.489,'ear',.23);
    for(let i=0;i<16;i++){
      const t=i*tau/16;
      ball(.13+.401*Math.sin(t),1.648+.606*Math.cos(t),.166,.054,'ear',i%2?light:shade);
    }
    ball(.13,2.379,.111,.091);
  }else{
    stone(.08,.861,.218,.296,'ear',.119);
    link(.092,1.247,.098,.089,.138,'ear',true);
    stone(.13,1.766,.364,.483);
    mesh.tube([[0,-1],[1,0],[0,1],[-1,0],[0,-1]].map(([x,y])=>at(.13+.474*x,1.766+.606*y,.114)),
      .044,metal('ear',shade),6);
    for(const s of [-1,1]){
      for(const t of [-1,1])ball(.13+s*.294,1.765+t*.298,.084,.065);
      ball(.13+s*.488,1.758,.089,.086);
      ball(.13+s*.578,1.758,.103,.043);
    }
    ball(.13,2.388,.106,.101);
  }
  link(.13,2.544,.089,.102,.152);
  link(.13,2.785,.089,.081,.161,'ear',true);
  link(.13,3.029,.079,.109,.165,'drop');
  const center=length(duke);
  stone(.13,center,duke?.319:.428,duke?.767:.865,'drop',.298,!duke);
  ball(.13,center+(duke?.801:.899),.108,.058,'drop');
}
