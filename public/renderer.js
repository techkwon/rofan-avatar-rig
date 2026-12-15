import {headFrame} from './head.js';
import {vert,frag,channels} from './shaders.js';

function buildProgram(gl) {
  const program=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  return Object.fromEntries(['screen','camera','part','rect','elbow','origin','ear','eyes','lip','duke','wire','values','skull','links','detail','disabled']
    .map(name=>[name,gl.getUniformLocation(program,name)]));
}
function buildTile(gl,tile){
  const {cols,rows,source,type,x,y,w,h}=tile;
  const vertices=[],indices=[];
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    vertices.push(i/cols,j/rows);
    const a=j*(cols+1)+i,b=a+cols+1;
    if(j<rows&&i<cols)indices.push(a,b,a+1,a+1,b,b+1);
  }
  const vao=gl.createVertexArray();
  gl.bindVertexArray(vao);
  function buffer(target,data){
    gl.bindBuffer(target,gl.createBuffer());gl.bufferData(target,data,gl.STATIC_DRAW);
  }
  buffer(gl.ARRAY_BUFFER,new Float32Array(vertices));
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  buffer(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices));
  const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
  gl.generateMipmap(gl.TEXTURE_2D);
  return {vao,type,texture,rect:[x,y,w,h],count:indices.length};
}

export function renderer(canvas) {
  const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:true,preserveDrawingBuffer:true});
  if(!gl)throw Error('WebGL 2가 필요합니다. 브라우저의 그래픽 가속을 켜 주세요.');
  const uniform=buildProgram(gl);
  // Filter and mipmap premultiplied colors to avoid dark seams on fine hair.
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  const models=new Map();
  const smooth=(a,b,n)=>{const k=Math.max(0,Math.min(1,(n-a)/(b-a)));return k*k*(3-2*k)};
  return (model,p,w,h,zoom,shift,hidden,wire,reserve=0)=>{
    if(!models.has(model)){
      const surface=model.parts.map(tile=>buildTile(gl,tile));
      gl.activeTexture(gl.TEXTURE1);
      const detail=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,detail);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,model.portrait);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.activeTexture(gl.TEXTURE0);
      models.set(model,{surface,detail});
    }
    const {surface,detail}=models.get(model);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,detail);
    gl.uniform1i(uniform.detail,1);gl.activeTexture(gl.TEXTURE0);
    let disabled=0;
    for(const n of hidden)if(n>8)disabled|=1<<(n-9);
    gl.uniform1i(uniform.disabled,disabled);
    const spec=model.spec;
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    const full=Math.min(Math.max(h*.39,h-105-reserve)/1810,w/1040);
    const mid=Math.min((h-56)/605,w/480);
    const close=Math.min((h-44)/324,w/292);
    const scale=(zoom<=1?full+(mid-full)*zoom:mid+(close-mid)*(zoom-1));
    const cy=zoom<1?Math.max(27,(h-83-reserve-full*1774)/2)*(1-zoom)+h*.067*zoom:h*(.067-(zoom-1)*.048);
    const frame=headFrame(spec,p);
    const mx=spec.origin[0];
    const [fx,fy]=frame.map(spec.origin[2],282);
    // Let the performance travel freely, then track the face near a frame edge.
    const follow=smooth(1.1,1.9,zoom);
    const room=Math.max(6,w*.5-115*scale);
    const dx=(fx-mx)*scale;
    const pan=Math.sign(dx)*Math.max(0,Math.abs(dx)-room);
    const cx=w*.5+shift.x-follow*pan;
    const jumpRoom=Math.max(0,161*scale-cy+Math.max(14,26*scale));
    const y=cy+Math.min(jumpRoom,161*scale)*p.jump-Math.max(0,zoom-.45)*scale*36*p.bow;
    const faceY=y+fy*scale;
    const top=y+shift.y+follow*(Math.max(0,h*.30-faceY)-Math.max(0,faceY-h*.54));
    gl.uniform4f(uniform.camera,scale,cx,top,mx);
    gl.uniform2f(uniform.screen,w,h);
    gl.uniform1i(uniform.duke,model.name==='duke');
    gl.uniform1i(uniform.wire,wire);
    gl.uniform4fv(uniform.skull,frame.basis);
    gl.uniform3fv(uniform.links,frame.links);
    gl.uniform4fv(uniform.origin,spec.origin);
    for(const key of ['ear','eyes','lip'])gl.uniform3fv(uniform[key],spec[key]);
    gl.uniform1fv(uniform.values,channels.map(k=>p[k]??0));
    for(const {vao,type,rect,texture,count} of surface){
      if(hidden.has(type===9||type===10?6:type)||type===10&&hidden.has(14)||type===8&&p.salute<.01)continue;
      gl.uniform1i(uniform.part,type);
      gl.uniform4fv(uniform.elbow,spec.pivots[type===5?1:0]);
      gl.uniform4fv(uniform.rect,rect);
      gl.bindVertexArray(vao);
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0);
    }
    function anchor(x,y,r) {
      const chest=1-smooth(330,810,y);
      const dx=chest*(p.twist*(38*(1-smooth(80,328,Math.abs(x-440)))-8)-(x-440)*.095*p.twist*p.twist)+
        p.bodyX*(745-y)*.123+p.sway*89;
      const dy=p.bodyX*(x-440)*.102*chest+p.twist*.023*(x-440)*chest+
        p.bow*(1-smooth(30,812,y))*137+p.bodyY*48-p.breath*chest*6-p.jump*161;
      return {x:cx+(x+dx-mx)*scale,y:top+(y+dy)*scale,r:r*scale};
    }
    const gems=hidden.has(1)?[]:spec.jewels.map(([x,y],i)=>anchor(x+(i===0?p.brooch*8:0),y,i?8:13));
    function project(point,r){const [x,y]=point;return {x:cx+(x-mx)*scale,y:top+y*scale,r:r*scale}}
    const earring=hidden.has(7)?null:project(frame.tip,6);
    if(earring)gems.push(earring);
    const face=project([fx,fy],78);
    return {face,earring,gems,scale,cx,top};
  };
}
