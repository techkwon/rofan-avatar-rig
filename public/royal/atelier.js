import {add,sub,mul,dot,cross,norm,tau,PI,rotate,transform} from './math.js';

export const fabrics=['matte','silk','metal','jewel','velvet','leather','fur','lace','skin','hair','face','eye','mouth','eyelid','brow','strand'];
const waves=['still','cape','fur','tassel','hair','curl','blink','brow','lip'];
export const stride=20;
const white=[1,1,1],none=[0,0,0,0];
function rgb(color){
  if(!color)return white;
  if(typeof color!=='string')return color;
  const v=parseInt(color.slice(1),16);
  return [(v>>16)/255,(v>>8&255)/255,(v&255)/255];
}
function xyz(point){return point.p||point}
function frame(tangent){
  return norm(cross(tangent,Math.abs(tangent[1])>.85?[1,0,0]:[0,1,0]));
}

// Each surface is authored in rest space. Collapse equal layer/map pairs to
// one draw, keeping material, deformation and bone weights per vertex.
export class Atelier {
  constructor(){
    this.vertices=new Float32Array(stride*131072);
    this.facialNormals=null;
    this.count=0;this.groups=new Map();this.bones=new Map();this.textures=new Map();
  }
  texture(name,source){this.textures.set(name,source)}
  joint(key){
    if(!this.bones.has(key))this.bones.set(key,this.bones.size);
    return this.bones.get(key);
  }
  grid(cols,rows,mat,fn){
    const {part,map='',bone,wrap=false}=mat;
    if(!bone||!part)throw Error('재질 설정 누락 '+JSON.stringify(mat));
    const key=part+'|'+map;
    if(!this.groups.has(key))this.groups.set(key,{part,map,indices:[]});
    const group=this.groups.get(key);
    const first=this.count,w=cols+1;
    this.count+=w*(rows+1);
    if(this.vertices.length<this.count*stride){
      const v=new Float32Array(Math.max(this.count*stride,this.vertices.length*2));
      v.set(this.vertices);this.vertices=v;
    }
    const a=this.vertices,base=rgb(mat.color),kind=fabrics.indexOf(mat.type||'matte');
    const wave=waves.indexOf(mat.wave||'still');
    if(kind<0||wave<0)throw Error('재질 이름 '+mat.type+'/'+mat.wave);
    let k=first*stride;
    for(let j=0;j<=rows;j++){
      const v=j/rows;
      for(let i=0;i<=cols;i++){
        const u=i/cols,d=fn(u,v),p=xyz(d),b=d.bone||bone,c=d.c||white,other=d.aux||none;
        a[k]=p[0];a[k+1]=p[1];a[k+2]=p[2];
        a[k+6]=d.uv?d.uv[0]:u;a[k+7]=d.uv?d.uv[1]:v;
        for(let m=0;m<3;m++)a[k+8+m]=c[m]*base[m];
        a[k+11]=kind;
        const blend=Array.isArray(b);
        a[k+12]=this.joint(blend?b[0]:b);a[k+13]=blend?this.joint(b[1]):a[k+12];
        a[k+14]=blend?b[2]:0;a[k+15]=d.wave?waves.indexOf(d.wave):wave;
        for(let m=0;m<4;m++)a[k+16+m]=other[m]??0;
        k+=stride;
        if(i<cols&&j<rows){
          const n=first+j*w+i;
          group.indices.push(n,n+1,n+w,n+w,n+1,n+w+1);
        }
      }
    }
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const n=(first+j*w+i)*stride;
      let l=i?n-stride:wrap?n+(cols-1)*stride:n;
      let r=i<cols?n+stride:wrap?n-(cols-1)*stride:n;
      const t=j?n-w*stride:n,b=j<rows?n+w*stride:n;
      if(j===0||j===rows){
        if(Math.hypot(a[r]-a[l],a[r+1]-a[l+1],a[r+2]-a[l+2])<1e-6){
          const step=(j? -w:w)*stride;
          l+=step;r+=step;
        }
      }
      const ux=a[r]-a[l],uy=a[r+1]-a[l+1],uz=a[r+2]-a[l+2];
      const vx=a[b]-a[t],vy=a[b+1]-a[t+1],vz=a[b+2]-a[t+2];
      const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx,f=1/(Math.sqrt(x*x+y*y+z*z)||1);
      a[n+3]=x*f;a[n+4]=y*f;a[n+5]=z*f;
    }
  }
  oval(center,radii,mat,cols=20,rows=12,rotation=[0,0,0]){
    const m=rotate(...rotation);
    this.grid(cols,rows,{...mat,wrap:true},(u,v)=>{
      const a=tau*u,b=(v-.5)*PI,c=Math.cos(b);
      const p=transform(m,[Math.sin(a)*c*radii[0],Math.sin(b)*radii[1],Math.cos(a)*c*radii[2]]);
      return {p:add(center,p),uv:[u,1-v]};
    });
  }
  gem(center,radii,mat,sides=10,rotation=[0,0,0]){
    const m=rotate(...rotation);
    const rings=[[.001,-.96,0],[.985,-.12,0],[1,.11,0],[.76,.68,.5],[.46,.92,0],[.01,.92,0]];
    this.grid(sides,5,{...mat,wrap:true,type:'jewel'},(u,v)=>{
      const [rad,z,twist]=rings[Math.round(v*5)],a=tau*(u+twist/sides);
      return add(center,transform(m,[Math.sin(a)*rad*radii[0],Math.cos(a)*rad*radii[1],z*radii[2]]));
    });
  }
  tube(points,radius,mat,sides=7){
    const count=points.length;
    if(count<2)return;
    const p=points.map(xyz),frames=[];
    let axis;
    const closed=count>3&&Math.hypot(...sub(p[0],p[count-1]))<.0001;
    for(let j=0;j<count;j++){
      const before=j===0?closed?count-2:0:j-1,after=j===count-1?closed?1:j:j+1;
      let t=norm(sub(p[after],p[before]));
      if(dot(t,t)<.5)t=norm(sub(p[after],p[j]));
      if(!axis||Math.abs(dot(axis,t))>.995)axis=frame(t);
      else axis=norm(sub(axis,mul(t,dot(t,axis))));
      const b=cross(t,axis);
      frames.push([axis,b]);
    }
    if(closed)frames[count-1]=frames[0];
    this.grid(sides,count-1,{...mat,wrap:true},(u,v)=>{
      const j=Math.round(v*(count-1)),[a,b]=frames[j],r=typeof radius==='number'?radius:radius[j];
      const ref=points[j],x=mul(a,Math.cos(u*tau)*r),y=mul(b,Math.sin(u*tau)*r);
      return {p:add(p[j],add(x,y)),c:ref.c,uv:ref.uv,bone:ref.bone,aux:ref.aux};
    });
  }
  finish(){
    let count=0;
    for(const g of this.groups.values())count+=g.indices.length;
    const triangles=new Uint32Array(count),batches=[];
    let at=0;
    for(const {map,part,indices} of this.groups.values()){
      if(map&&!this.textures.has(map))throw Error('텍스처 누락 '+map);
      triangles.set(indices,at);
      batches.push({map,part,start:at,count:indices.length});
      at+=indices.length;
    }
    return {vertices:this.vertices.subarray(0,this.count*stride),indices:triangles,batches,
      joints:[...this.bones.keys()],textures:this.textures,facialNormals:this.facialNormals};
  }
}
