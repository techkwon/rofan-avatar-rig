import {pin,hinge,dropCenter} from './earring.js';
import {selector,fragmentId} from './selection.js';
import {vertex,fragment,depthFragment,values} from './materials.js';
import {stride} from './atelier.js';
import {forehead} from './sculpt.js';
import {stageCamera} from './camera.js';
import {pose3D} from './pose.js';
import {stageLight} from './lights.js';
import {bloom} from './bloom.js';
import {transform,rotate,matMul,smooth,clamp} from './math.js';

function compile(gl,source){
  const program=gl.createProgram();
  for(const [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,source]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,code);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  const paths=['camera','shadow','casting','bones','duke','pulse','atlas','shadowMap','sun',
    'eye','up','right','wire','shade','penumbra','lighting','surface','studioMap','studioTone','outline',
    'lamp','lampColor','fillColor','faceDepth'];
  return {program,u:Object.fromEntries(paths.map(x=>[x,gl.getUniformLocation(program,x)]))};
}

function imageMap(gl,source){
  const texture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  if(source)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
  else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.generateMipmap(gl.TEXTURE_2D);
  return texture;
}

function upload(gl,model){
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,model.vertices,gl.STATIC_DRAW);
  let offset=0;
  [3,3,2,4,4,4].forEach((size,i)=>{
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,size,gl.FLOAT,false,stride*4,offset*4);
    offset+=size;
  });
  if(model.facialNormals){
    const {first,data}=model.facialNormals;
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,model.vertices.length/stride*9,gl.STATIC_DRAW);
    gl.bufferSubData(gl.ARRAY_BUFFER,first*9,data);
    for(let i=0;i<3;i++){
      gl.enableVertexAttribArray(6+i);
      gl.vertexAttribPointer(6+i,3,gl.BYTE,true,9,i*3);
    }
  }
  const faces=gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,faces);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,model.indices,gl.STATIC_DRAW);
  const maps=new Map();
  for(const {map} of model.batches){
    if(maps.has(map))continue;
    maps.set(map,imageMap(gl,map&&model.textures.get(map)));
  }
  let depth=maps.values().next().value;
  if(model.batches.some(b=>b.part==='fringe')){
    const {width,height,pixels}=forehead(model.duke);
    depth=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,depth);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,width,height,0,gl.RG,gl.UNSIGNED_BYTE,pixels);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  }
  return {vao,maps,faces,depth,edges:null};
}
function wireEdges(gl,indices){
  const edges=new Uint32Array(2*indices.length);
  for(let i=0;i<indices.length;i+=3){
    edges[2*i]=indices[i];edges[2*i+1]=indices[i+1];
    edges[2*i+2]=indices[i+1];edges[2*i+3]=indices[i+2];
    edges[2*i+4]=indices[i+2];edges[2*i+5]=indices[i];
  }
  const buffer=gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,edges,gl.STATIC_DRAW);
  return buffer;
}
function lightTarget(gl,size){
  const tex=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  let fb=null,ready=false;
  try{
    fb=gl.createFramebuffer();
    if(fb){
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,size,size,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,tex,0);
      gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
      ready=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    }
  }catch(error){
    console.warn('그림자 없이 렌더링합니다.',error);
  }finally{
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }
  if(!ready){
    if(fb)gl.deleteFramebuffer(fb);
    fb=null;
    // WebGL validates sampler2DShadow even when the lighting branch is off.
    gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT16,1,1,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_SHORT,null);
  }
  gl.bindTexture(gl.TEXTURE_2D,null);
  return {fb,tex,size};
}

export function perform(p,duke){
  const bones=pose3D(p,duke);
  for(const side of ['L','R']){
    const s=side==='L'?-1:1;
    const lock=p['lock'+side];
    bones['lock'+side]=matMul(bones.head,rotate(.041*lock,.037*p.hair,.059*lock,[s*5,184,1]));
  }
  bones.fringe=matMul(bones.head,rotate(.027*p.fringe,.029*p.hair,.084*p.fringe,[.54,185,6.8]));
  // A pair of gravity-aligned joints keeps the stud still while each drop lags.
  const m=bones.head;
  const angle=Math.atan2(m[1],m[5]),tip=Math.asin(clamp(-m[9],-1,1));
  bones.ear=matMul(m,rotate(-clamp(tip,-1,1)*.79,0,-angle*.86+p.earring*.42,pin));
  bones.drop=matMul(bones.ear,rotate(.062*p.jewel,0,p.earring*.12-.11*p.jewel,hinge));
  return bones;
}

export function theatre(canvas){
  const gl=canvas.getContext('webgl2',{antialias:true,preserveDrawingBuffer:true,alpha:true,premultipliedAlpha:true});
  if(!gl)throw Error('WebGL 2를 지원하는 브라우저가 필요합니다.');
  const scene=compile(gl,fragment);
  const select=compile(gl,fragmentId),readId=selector(gl);
  const compact=globalThis.regaliaLowMemory===true||globalThis.matchMedia?.('(pointer:coarse)').matches;
  const light=lightTarget(gl,Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),compact?1024:2048));
  const caster=light.fb?compile(gl,depthFragment):null;
  const cache=new Map(),studios=new WeakMap(),palette=new Float32Array(52*16);
  let expose;
  const uniform=new Float32Array(4*Math.ceil(values.length/4));
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.BLEND);
  gl.clearColor(0,0,0,0);
  return function paint(model,p,opts){
    gl.activeTexture(gl.TEXTURE0);
    if(!cache.has(model))cache.set(model,upload(gl,model));
    const buffers=cache.get(model),{vao,maps}=buffers,{duke,joints}=model;
    const bones=perform(p,duke);
    if(joints.length>52)throw Error('관절 한도 초과');
    for(let i=0;i<joints.length;i++){
      const m=bones[joints[i]];
      if(!m)throw Error('관절 누락 '+joints[i]);
      palette.set(m,i*16);
    }
    for(let i=0;i<values.length;i++)uniform[i]=p[values[i]]??0;
    const camera=stageCamera(opts,bones);
    const {matrix,shadow,project,sun,eye,right,up,scale,span}=camera;
    const {hidden,wire,shade:shadows=true,lighting=1,environment}=opts;
    const radiance=stageLight(opts,duke,p.time);
    const shade=shadows&&!!light.fb;
    gl.bindVertexArray(vao);
    function draw({program,u},casting,lines=false){
      gl.useProgram(program);
      gl.uniformMatrix4fv(u.camera,false,matrix);
      gl.uniformMatrix4fv(u.shadow,false,shadow);
      gl.uniformMatrix4fv(u.bones,false,palette);
      gl.uniform4fv(u.pulse,uniform);
      gl.uniform1i(u.casting,casting);
      gl.uniform1i(u.duke,duke);
      gl.uniform1i(u.atlas,0);
      gl.uniform1i(u.faceDepth,3);
      gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,buffers.depth);
      gl.activeTexture(gl.TEXTURE0);
      if(!casting){
        gl.uniform1i(u.wire,lines);
        gl.uniform1i(u.shade,shade);
        gl.uniform1f(u.penumbra,span/210);
        gl.uniform1f(u.lighting,lighting);
        gl.uniform3f(u.lamp,radiance.x,radiance.y,radiance.power);
        gl.uniform3fv(u.lampColor,radiance.color);
        gl.uniform3fv(u.fillColor,radiance.accent);
        gl.uniform3fv(u.sun,sun);gl.uniform3fv(u.eye,eye);
        gl.uniform3fv(u.right,right);gl.uniform3fv(u.up,up);
        gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,light.tex);
        gl.uniform1i(u.shadowMap,1);
        gl.uniform1f(u.studioTone,environment?.tone??0);
        gl.uniform1i(u.studioMap,environment?2:0);
        if(environment){
          gl.activeTexture(gl.TEXTURE2);
          if(!studios.has(environment))studios.set(environment,imageMap(gl,environment.image));
          gl.bindTexture(gl.TEXTURE_2D,studios.get(environment));
        }
        gl.activeTexture(gl.TEXTURE0);
      }
      let last=null,index=0;
      for(const {map,start,count,part} of model.batches){
        index++;
        if(hidden?.has(part))continue;
        if(u.surface)gl.uniform1i(u.surface,index);
        if(map!==last){gl.bindTexture(gl.TEXTURE_2D,maps.get(map));last=map}
        // Brow pigment feathers into the skin. Keep depth, picking, and
        // wireframe passes opaque, and don't change other materials.
        const feather=program===scene.program&&!lines&&(part==='browL'||part==='browR');
        if(feather){gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)}
        if(lines)gl.drawElements(gl.LINES,count*2,gl.UNSIGNED_INT,start*8);
        else gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,start*4);
        if(feather)gl.disable(gl.BLEND);
      }
    }
    if(shade){
      gl.bindFramebuffer(gl.FRAMEBUFFER,light.fb);
      gl.viewport(0,0,light.size,light.size);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.35,2);
      draw(caster,true);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    }
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    if(wire){gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(.9,1)}
    draw(scene,false);
    // A narrow back-face pass defines the chin against both snow and velvet.
    // Its joins use the same blended positions and normals as the lit skin.
    if(!wire&&scale>5){
      gl.enable(gl.CULL_FACE);gl.cullFace(gl.FRONT);
      gl.uniform1f(scene.u.outline,.053*smooth(5,12,scale));
      for(const {start,count,part} of model.batches){
        if((part==='head'||part==='neck')&&!hidden?.has(part))
          gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,start*4);
      }
      gl.uniform1f(scene.u.outline,0);
      gl.cullFace(gl.BACK);gl.disable(gl.CULL_FACE);
    }
    // A transparent or keyed take must keep its original alpha edge.
    if(!wire&&environment&&radiance.power>0&&expose!==null){
      if(!expose){
        try{expose=bloom(gl)}catch(error){expose=null;console.warn('빛 번짐 효과를 준비할 수 없습니다.',error)}
      }
      expose?.(radiance,vao);
    }
    if(wire){
      gl.disable(gl.POLYGON_OFFSET_FILL);
      buffers.edges??=wireEdges(gl,model.indices);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffers.edges);
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      draw(scene,false,true);
      gl.disable(gl.BLEND);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffers.faces);
    }
    const at=(key,position,r=1)=>project(transform(bones[key],position),r);
    const face=at('head',[0,176.1,5.45],8.7);
    const floor=project([0,0,0],30);
    const contact=[-1,1].map(s=>{
      const m=bones[s<0?'footL':'footR'];
      const end=z=>transform(m,[10*s,0,z]);
      const heel=end(-4.6),toe=end(16.9);
      const onFloor=q=>project([q[0],0,q[2]],6);
      const weight=1-smooth(.01,8,Math.min(heel[1],toe[1]));
      return [onFloor(heel),onFloor(toe),weight];
    });
    const front=at('chest',[0,146,14]).depth<at('chest',[0,146,0]).depth;
    const gems=[];
    if(front&& !hidden?.has('clasp'))gems.push(at('clasp',[0,157.7,10.5],1.63));
    const earring=at('drop',dropCenter(duke),.74);
    if(!hidden?.has('drop')&&earring.depth<at('head',[0,171,0]).depth)gems.push(earring);
    const findPart=(x,y)=>readId(x,y,opts.w,opts.h,()=>draw(select,false),model.batches);
    return {face,gems,scale,at,floor,contact,bones,camera,earring,front,findPart,jump:p.jump,
      radiance:wire?null:radiance,bloom:!!(expose&&environment&&!wire&&radiance.power>0)};
  };
}
export function spin(time){return Math.PI*2*smooth(.85,5.75,time)}
