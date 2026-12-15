// The illustrator drew each view separately. Register the near iris and
// mouth in each painting without mirroring, contour fitting or stretching.
// For each detail use a centre and the horizontal span in original pixels.
export function featureArt(ctx,image,actor,index,right){
  const frames=right?{
    prince:[[303,315,171,382,461,160],[965,312,171,1027,462,162],[1671,303,171,1704,456,164]],
    duke:[[306,327,170,389,476,159],[976,323,168,1047,472,158],[1710,321,163,1762,474,158]]
  }:{
    prince:[[400,318,170,325,469,162],[895,308,172,843,467,165],[1412,302,177,1375,458,168]],
    duke:[[387,331,168,312,482,159],[882,316,168,817,471,162],[1415,321,171,1376,475,163]]
  };
  const [ex,ey,ew,mx,my,mw]=frames[actor][index];
  const crop=(x,y,w,top,h)=>ctx.drawImage(image,x-w/2,y-w*h/1080,w,w*h/540,0,top,540,h);
  ctx.fillStyle='#191926';ctx.fillRect(0,0,540,510);
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  crop(ex,ey,ew,0,264);crop(mx,my,mw,270,240);
}
