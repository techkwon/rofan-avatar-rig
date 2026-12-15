// Draw the regular skinned mesh into a small ID target on press. The same
// texture mask and depth test as the performance decide which part is grasped.
export const fragmentId=`#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D atlas;
uniform int surface;
out vec4 color;
void main(){
  if(texture(atlas,uv).a<.45)discard;
  color=vec4(float(surface)/255.,0.,0.,1.);
}`;

export function selector(gl){
  const width=9,mid=width>>1,pixels=new Uint8Array(width*width*4);
  const fb=gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  for(const [attachment,format] of [[gl.COLOR_ATTACHMENT0,gl.RGBA8],[gl.DEPTH_ATTACHMENT,gl.DEPTH_COMPONENT24]]){
    const buffer=gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER,buffer);
    gl.renderbufferStorage(gl.RENDERBUFFER,format,width,width);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,attachment,gl.RENDERBUFFER,buffer);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  return function sample(x,y,w,h,draw,batches){
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.viewport(mid-Math.floor(x),mid-Math.floor(h-y),w,h);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DITHER);
    draw();
    gl.readPixels(0,0,width,width,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.enable(gl.DITHER);
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    let closest=null,best=100;
    for(let i=0;i<pixels.length;i+=4){
      const part=batches[pixels[i]-1]?.part;
      if(!part)continue;
      const k=i>>2,dist=(k%width-mid)**2+(Math.floor(k/width)-mid)**2;
      const score=dist-(['drop','earring','clasp','pendant'].includes(part)?13:0);
      if(score<best){best=score;closest=part}
    }
    return closest;
  };
}
