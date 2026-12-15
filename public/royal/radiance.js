// The light sits between the painted scenery and the actor. Keep the
// scattering maps in source space so a moving light never repaints them.
const cache=new Map();
function stamp(w,h){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  return canvas.getContext('2d');
}
function smooth(a,b,x){
  const u=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return u*u*(3-2*u);
}
function tint(rgb,white){
  return rgb.map(v=>Math.round(255*(v+white*(1-v))));
}
function glow(rgb,stops){
  const c=stamp(256,256);
  const gradient=c.createRadialGradient(128,128,0,128,128,128);
  for(const [distance,opacity,white] of stops){
    gradient.addColorStop(distance,'rgba('+tint(rgb,white).join(',')+','+opacity+')');
  }
  c.fillStyle=gradient;c.fillRect(0,0,256,256);
  return c.canvas;
}

// Each opening in the tracery transmits a different amount of light.
// Profiles overlap across the mullions. The finite source width keeps
// their shadows soft even at the near end of a shaft.
const windows=[
  [-.349,.061,.093],[-.293,.023,.225],[-.263,.014,.118],[-.21,.031,.32],
  [-.161,.017,.174],[-.088,.052,.272],[-.035,.024,.184],[.009,.073,.144],
  [.073,.034,.277],[.108,.013,.106],[.175,.036,.278],[.203,.014,.176],
  [.276,.029,.35],[.311,.015,.189],[.351,.052,.125]
];
const filaments=[
  [-.307,.021,.128],[-.206,.034,.139],[-.113,.012,.087],[-.046,.019,.135],
  [.016,.009,.092],[.041,.017,.085],[.155,.032,.128],[.201,.015,.096],
  [.282,.017,.166],[.345,.024,.079]
];
function beams(rgb,ice,detail,small,warm){
  const width=small?192:352,height=small?240:400;
  const c=stamp(width,height),image=c.createImageData(width,height);
  const profile=new Float32Array(1025);
  for(let i=0;i<profile.length;i++){
    const a=i/1024-.5;
    const aperture=detail?filaments:windows;
    let value=detail?0:.067*Math.exp(-12*a*a);
    for(const [center,radius,strength] of aperture){
      const d=(a-center)/(radius*(ice?1.26:1));
      value+=strength*Math.exp(-d*d);
    }
    // Leave a dark mullion between the outer pair of window lights. It
    // remains visible above the shoulder even in a tight portrait crop.
    const gap=(a<0?-.251:.233);
    const shadow=Math.exp(-(((a-gap)/.024)**2));
    profile[i]=value*(1-.62*shadow)*smooth(.49,.342,Math.abs(a));
  }
  for(let i=0;i<width;i++){
    // The luminous centre is 16% into the stamp. A diffuse lead-in
    // prevents a cut edge when the source moves down from the top.
    const t=((i+.5)/width-.16)/.84;
    const spread=(detail?.265:.308)+t*(detail?.724:.67);
    const density=smooth(-.187,.131,t)*smooth(.994,.243,t)*(1-.62*t);
    const tone=tint(rgb,(detail?.53:.31)*(warm?.56:1)*smooth(.83,-.1,t));
    for(let j=0;j<height;j++){
      const a=((j+.5)/height-.5)/spread;
      if(Math.abs(a)>=.49)continue;
      const f=(a+.5)*1024,k=Math.floor(f);
      const transmittance=profile[k]+(profile[k+1]-profile[k])*(f-k);
      const haze=1+.089*Math.sin(13*t+7*a)+.046*Math.sin(25*t-17*a);
      const at=(j*width+i)*4,p=image.data;
      p[at]=tone[0];p[at+1]=tone[1];p[at+2]=tone[2];
      p[at+3]=255*density*transmittance*haze;
    }
  }
  c.putImageData(image,0,0);
  return c.canvas;
}

function palette({color,accent,ice}){
  const small=globalThis.regaliaLowMemory===true;
  const key=[small,ice,...color,...accent].join(',');
  const ready=cache.get(key);
  if(ready)return ready;
  const warm=color[0]>color[1]&&color[1]>color[2];
  // Keep an amber core on the candlelit plate even over dark blue velvet.
  const white=warm?.43:1;
  const source=glow(color,[
    [0,.98,.85*white],[.046,.91,.72*white],[.114,.674,.48*white],[.208,.412,.25*white],
    [.355,.238,.09*white],[.576,.114,.02],[.82,.028,0],[1,0,0]
  ]);
  const reflected=glow(accent,[
    [0,.42,.17],[.22,.345,.08],[.51,.146,0],[.79,.037,0],[1,0,0]
  ]);
  const shade=glow(ice?[.033,.039,.118]:[.053,.025,.101],[
    [0,0,0],[.38,0,0],[.614,.088,0],[.808,.267,0],[1,.469,0]
  ]);
  const maps={source,reflected,shade,warm,
    rays:beams(color,ice,false,small,warm),veil:beams(color,ice,true,small,warm)};
  // Cache all three presets, with bounded storage for a custom palette.
  if(cache.size>=3)cache.delete(cache.keys().next().value);
  cache.set(key,maps);
  return maps;
}

export function drawRadiance(c,width,height,light){
  if(!(light?.power>0)||width<=0||height<=0)return;
  const {source,reflected,shade,rays,veil,warm}=palette(light);
  const {x=.125,y=.087,time=0,ice}=light;
  const energy=Math.min(2,light.power),alpha=c.globalAlpha;
  const sx=width*x,sy=height*y;
  const distance=Math.hypot(width,height),radius=distance*.396;
  const pulse=Math.sin(time*.53+.43),drift=Math.sin(time*.216);
  const level=alpha*energy*(.475+.017*pulse);
  c.save();
  c.imageSmoothingEnabled=true;
  c.globalCompositeOperation='source-over';
  c.globalAlpha=alpha*energy*.397;
  c.drawImage(shade,-width*.212,-height*.268,width*1.424,height*1.424);
  c.globalCompositeOperation='screen';
  c.globalAlpha=level*(ice?.94:.72);
  const returnX=width*(.901-.802*x),returnY=height*(.675-.23*y+.012*drift);
  c.drawImage(reflected,returnX-radius,returnY-.71*radius,2*radius,1.42*radius);
  c.globalAlpha=Math.min(alpha,level*(warm?1.44:1.22));
  c.drawImage(source,sx-.92*radius,sy-radius,1.84*radius,2*radius);

  // Fan the illumination towards the performer. Slow relative motion of
  // the two volumes gives depth without making the architecture flicker.
  const angle=Math.atan2((.584-y)*height,(.5-x)*width);
  const reach=distance*.939,span=Math.min(reach,Math.min(width,height)*1.51);
  c.translate(sx,sy);c.rotate(angle+.012*drift);
  c.globalAlpha=level;
  c.drawImage(rays,-.16*reach,-.5*span,reach,span);
  c.rotate(.034*Math.sin(time*.314+1.24)-.018*drift);
  c.globalAlpha=level*(.896+.089*Math.sin(time*.429));
  c.drawImage(veil,-.16*reach,-.51*span,reach,1.02*span);
  c.restore();
}
