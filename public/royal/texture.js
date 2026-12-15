// Keep stitches in their original coordinate system even when the backing
// store is smaller. GLB export and normal desktop views use the full atlas.
export function embroidery(width,height,unitsX=width,unitsY=height){
  const scale=globalThis.regaliaLowMemory===true ? .5 : 1;
  const canvas=document.createElement('canvas');
  canvas.width=Math.round(width*scale);
  canvas.height=Math.round(height*scale);
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('의상 텍스처를 만들 수 없습니다 ('+canvas.width+'×'+canvas.height+')');
  ctx.scale(canvas.width/unitsX,canvas.height/unitsY);
  ctx.lineJoin='round';ctx.lineCap='round';
  return ctx;
}
