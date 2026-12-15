// A highlight pyramid in GPU memory. Capture the resolved, antialiased actor
// once. All later taps are on small linear-filtered textures.
const fullScreen=`#version 300 es
out vec2 tex;
void main(){
  tex=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(tex*2.-1.,0.,1.);
}`;
const glow=`#version 300 es
precision highp float;
in vec2 tex;
out vec4 color;
uniform sampler2D frame,nearMap,midMap,farMap;
uniform int pass;
uniform vec2 delta;
uniform vec3 tint,source;
vec4 tap(vec2 v){
  vec4 p=texture(frame,v);
  if(pass==0){
    float peak=max(max(p.r,p.g),p.b);
    float luma=dot(p.rgb,vec3(.24,.67,.09));
    float gate=.73*smoothstep(.841,.991,luma)+.27*smoothstep(.91,1.,peak);
    p.rgb*=gate*gate;
  }
  return p;
}
void main(){
  if(pass<2){
    vec2 d=delta*(pass==0?.825:1.31);
    color=(tap(tex+d)+tap(tex-d)+tap(tex+vec2(d.x,-d.y))+tap(tex+vec2(-d.x,d.y)))*.25;
    return;
  }
  vec4 a=texture(nearMap,tex),b=texture(midMap,tex),c=texture(farMap,tex);
  vec2 toSource=source.xy-tex;
  float distance2=dot(toSource,toSource);
  float proximity=exp(-distance2*3.7);
  float coverage=texture(frame,tex).a;
  float edge=clamp(coverage-c.a,0.,1.);
  // Wrap a little reflected colour onto the silhouette facing the lamp.
  float sky=1.-texture(midMap,tex+toSource*.139).a;
  float halo=max(0.,.64*c.a+.36*b.a-coverage);
  vec3 haze=mix(vec3(1.),tint,.678)*(a.rgb*.262+b.rgb*.322+c.rgb*.45);
  haze*=1.-.48*coverage;
  haze+=tint*(.289*halo+.273*edge*sky)*(.23+proximity*1.38);
  haze*=source.z;
  haze=haze/(1.+haze);
  color=vec4(haze,max(haze.r,max(haze.g,haze.b)));
}`;

export function bloom(gl){
  const program=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,fullScreen],[gl.FRAGMENT_SHADER,glow]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  const uniform=name=>gl.getUniformLocation(program,name);
  const pass=uniform('pass'),delta=uniform('delta'),source=uniform('source'),tint=uniform('tint');
  const fb=gl.createFramebuffer();
  const levels=[1,3,6,12,24].map(divisor=>({divisor,w:0,h:0,map:gl.createTexture()}));
  gl.useProgram(program);
  for(const [unit,name] of ['frame','nearMap','midMap','farMap'].entries())gl.uniform1i(uniform(name),unit);
  function bind(unit,level){
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,level.map);
  }
  function fit(w,h){
    for(const item of levels){
      const width=Math.max(1,Math.ceil(w/item.divisor)),height=Math.max(1,Math.ceil(h/item.divisor));
      if(width===item.w&&height===item.h)continue;
      bind(0,item);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      item.w=width;item.h=height;
    }
  }
  return function expose(light,vao){
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
    if(!w||!h)return;
    gl.useProgram(program);gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    fit(w,h);
    // No destination may still be bound to a sampler from the previous frame.
    for(let i=3;i>=0;i--)bind(i,levels[0]);
    gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,w,h);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    for(let i=1;i<levels.length;i++){
      const prev=levels[i-1],level=levels[i];
      bind(0,prev);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,level.map,0);
      gl.viewport(0,0,level.w,level.h);
      gl.uniform1i(pass,i===1?0:1);gl.uniform2f(delta,1/prev.w,1/prev.h);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,w,h);
    gl.uniform1i(pass,2);
    gl.uniform3f(source,light.x,1-light.y,light.power);
    gl.uniform3fv(tint,light.color);
    for(let i=1;i<=3;i++)bind(i,levels[i+1]);
    bind(0,levels[0]);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE,gl.ONE_MINUS_SRC_COLOR,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.bindVertexArray(vao);
  };
}
