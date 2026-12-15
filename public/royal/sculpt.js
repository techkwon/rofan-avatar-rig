import {tau,bell,smooth,lerp,mix,clamp,profile,cross,dot,norm,sub} from './math.js';

import {stride} from './atelier.js';
import {browDepth,facialPlane,hinge,jawTravel,jawHeight,ramusDepth} from './cranium.js';

// Skull sections. The lower contour comes forward below the jaw hinge,
// leaving a true under-chin plane that meets the neck in a three-quarter view.
// y, lateral radius, brow plane, occiput
const head=[
  [167.27,.014,7.768,7.73],[167.34,.899,8.069,6.67],[167.62,1.529,8.455,5.18],
  [168.15,2.169,8.655,3.01],[169.18,3.26,8.461,-.38],[169.91,4.08,8.559,-4.35],
  [170.34,4.58,8.769,-6.18],[170.65,4.81,8.801,-6.41],[171.12,5.04,8.891,-6.62],
  [171.69,5.33,9.109,-6.92],[172.35,5.62,9.027,-7.25],[173.32,5.96,8.842,-7.76],
  [174.76,6.35,8.243,-8.5],[175.61,6.48,7.787,-8.85],[176.7,6.54,7.55,-9.06],[178.02,6.73,7.78,-9.12],
  [179.1,6.93,8.03,-8.94],
  [180.45,7.09,8,-8.54],[182,7.,7.46,-8.02],[184,6.48,6.62,-7.08],
  [185.8,5.42,5.20,-6.04],[187.18,3.77,3.41,-4.71],[188.21,1.95,1.30,-2.72],
  [188.46,.01,-.71,-.72]
];
const nose=[
  [171.62,0,.58],[172.02,.078,.52],[172.27,.163,.6],[172.53,.433,.731],
  [172.73,.937,.845],[172.88,1.24,.957],[173.07,1.503,1.063],[173.34,1.623,1.098],
  [173.62,1.537,1.014],[174.42,1.286,.786],[175.48,.877,.729],
  [176.47,.439,.772],[177.65,.179,.929],[178.51,0,1]
];
function planes(y,duke){
  const v=profile(head,y);
  // Carry the temple laterally past the outer canthus without moving
  // the cornea forward or changing the distance between the pupils.
  v[0]+=.184*bell((y-176.77)/1.47);
  if(duke){
    v[0]*=1.-.009*bell((y-175)/4)+.046*bell((y-169.8)/1.9);
    v[1]-=.139*bell((y-168.78)/1.4)+.063*bell((y-169.84)/.43);
  }
  return v;
}
function relief(x,y,duke){
  const q=Math.abs(x),a=duke?3.06:3.11;
  const [bridge,width]=profile(nose,y+(duke?-.04:0));
  // The tip, soft triangle and ala overlap in a three-quarter portrait.
  // Shape the lower rim in depth so its shadow also reads in profile.
  const wing=(duke?.305:.288)*bell((q-1.123)/.5)*bell((y-173.124)/.481)
    -.033*bell((q-.967)/.381)*bell((y-172.86+.47*(q-1.005)**2)/.155);
  const cheek=.141*bell((q-4.08)/2.19)*bell((y-174.58-.106*(q-3.91))/1.72)
    +(duke?.161:.179)*bell((q-3.81)/2.14)*bell((y-173.18)/2.23)
    -(duke?.313:.363)*bell((q-4.55)/1.364)*bell((y-173.13)/1.454);
  const brow=.194*bell((q-a)/2.11)*bell((y-178.03)/.619)
    +.054*bell((q-1.37)/.568)*bell((y-176.54)/.995);
  const hollow=-.672*bell((q-a+.151)/2.975)*bell((y-176.855)/1.33);
  // The temporal edge rolls away from the cornea. This leaves room for
  // the iris in profile without changing the interpupillary distance.
  const temporal=smooth(2.183,4.248,q)*(.246+.373*smooth(4.16,5.304,q));
  const globe=.289*bell((q-a+.206)/1.32)*bell((y-176.72)/.952)
    -temporal*bell((y-176.997)/1.714);
  const lid=.058*bell((q-a)/1.3)*bell((y-176.03-.075*(q-a))/.17);
  // Each lip has a rolled edge. The philtrum draws in before the ala.
  // Draw the corner back into the cheek to keep it visible in a profile.
  // The paired lobes turn towards the corners.
  const roll=smooth(.375,.762,q)*smooth(1.86,1.145,q);
  const pads=roll*((duke?.085:.068)*bell((y-171.312+.059*q*q)/.261)
    +(duke?.081:.096)*bell((y-170.438-.078*q*q)/.324));
  // Lift the prince's lower vermilion roll, then blend the hollow into
  // the chin pad. The oblique silhouette runs lateral to the midline.
  let transition=0;
  if(!duke&&q<2.85&&y>167.27&&y<170.94){
    const centre=smooth(.794,.193,q);
    const rim=.074*centre*bell((y-170.823)/.452);
    const pad=(.081*centre+.056*bell((q-1.029)/.479))*bell((y-170.321)/.411);
    const fold=(.048*centre+.105*bell((q-1.735)/.706))*bell((y-169.207)/.697);
    const plane=.242*smooth(.119,1.016,q)*bell((y-168.036)/.815);
    transition=((rim-pad+fold)*smooth(168.29,168.736,y)-plane)
      *smooth(170.94,170.811,y)*smooth(2.85,2.284,q);
  }
  const lip=pads+transition+bell(x/1.765)*((duke?.496:.459)*bell((y-171.32)/.334)
    +(duke?.331:.299)*bell((y-170.379)/.416)-.058*bell((y-169.91)/.331)-.03*bell((y-171.92)/.37))
    -.177*bell(x/3.08)*bell((y-170.894)/1.03);
  const corner=(duke?-1.032:-1.07)*smooth(.13,2.983,q)*smooth(6.014,3.35,q)*bell((y-171.03)/2.113)
    -(duke?.376:.295)*bell((q-2.516)/1.515)*bell((y-171.03)/1.29);
  const philtrum=.054*bell((q-.272)/.165)*bell((y-171.99)/.43);
  // Roll the paired mental tubercles away from the middle of the chin.
  // The side profile stays fixed as the jaw turns away from the camera.
  const chin=-(duke?.341:.411)*smooth(.087,1.353,q)*smooth(3.57,1.799,q)*bell((y-168.581)/1.244);
  return browDepth(x,y,duke)+bridge*bell(x/width)*(duke?1.075:1.048)+wing+cheek+brow+hollow+globe+lid+lip+philtrum+corner+chin;
}
function contour(center,front,k,x,y,duke){
  // The orbital rim and the zygoma define broad frontal planes. Rolling
  // them around an ellipsoid hides the far eye long before the profile.
  // Keep the lateral canthus on the front of the skull. The flatter eye
  // socket transitions into a narrower cheek, then the planes of the jaw.
  const plane=(.347*smooth(168,173.7,y)+.486*bell((y-176.98)/1.98))*smooth(183,178.7,y);
  const z=center+(front-center)*k*(1+plane*(1-k))+relief(x,y,duke)*smooth(.1,.55,k);
  return k>0?facialPlane(z,x,y,duke):z;
}
// Section of the mandible measured from the frontal and side drawings.
// A ring rolls from the point of the chin, past the masseter to the nape.
// No horizontal plane is left below the head when it rotates.
const jaw=[
  [0,0,167.27,7.751],[.212,.849,167.371,7.642],[.417,1.542,167.765,7.135],
  [.627,2.169,168.361,6.161],[.837,2.829,169.061,4.842],
  [1.053,3.482,169.51,3.417],[1.254,4.042,169.871,2.163],
  [1.444,4.412,170.304,1.014],[1.664,4.61,170.2,-.42],[1.93,4.4,169.71,-2.478],
  [2.28,3.69,169.48,-4.381],[2.67,2.06,169.31,-5.77],[Math.PI,0,169.22,-6.19]
];
const seam=166.35,columns=256,neckRows=38;
function neckRing(angle,y){
  const ca=Math.cos(angle),sa=Math.sin(angle),q=Math.abs(angle);
  const [rx,rz,z]=profile([[158.3,5.953,5.77,.01],[161.7,4.77,5.22,-.075],[164.57,4.604,4.962,-.341],
    [165.73,4.684,5.013,-.693],[166.35,4.713,5.1,-.712]],y);
  const h=y+smooth(164.5,seam,y)*(.47+1.16*smooth(.25,2.34,q));
  const tendon=.205*bell((q-.39-.106*(y-160.4))/.167)*smooth(160,164,y);
  const larynx=.293*bell(q/.262)*bell((y-164.17)/1.34);
  return [(rx+tendon)*sa,h,z+(rz+tendon)*ca+larynx];
}
function mandible(angle,duke){
  const q=Math.abs(angle),sa=Math.sin(angle),ca=Math.cos(angle);
  const [w,floor,depth]=profile(jaw,q);
  const bend=smooth(.412,1.43,q)*smooth(2.63,1.51,q);
  const base=floor+(duke?.219:.303)*bend;
  const z0=depth-(duke?.517:.303)*bend-.13*bell((q-.456)/.25)*smooth(0,.32,q);
  const x0=w*Math.sign(angle)*(duke?1.018+.044*bell((q-.39)/.31):.998);
  const lower=neckRing(angle,seam),back=smooth(1.315,2.068,q);
  // Let the cheek meet the jaw with a continuous tangent. This removes a
  // specular ridge near mouth height without blurring the mental crease.
  const target=y=>{
    const [r,f,b]=planes(y,duke),x=sa*r;
    return [x,contour((f+b)*.5,f,ca,x,y,duke)];
  };
  const stop=172.7,span=stop-base,cap=target(stop),tangent=target(stop+.02);
  const cheek=smooth(.24,.743,q)*smooth(1.81,1.34,q);
  function roll(start,i,t){
    const change=cap[i]-start;
    const first=change*(i===0?.891:1.58),last=(tangent[i]-cap[i])*50*span;
    return start+change*t*t*(3-2*t)+t*(1-t)*(first*(1-t)-last*t);
  }
  const frame=h=>{
    const y=h+(base-167.27)*Math.max(0,(172.7-h)/5.43)**(1.72-.29*smooth(.95,1.45,q));
    const [rx,f,b]=planes(y,duke);
    const rear=y<170.65?-6.41+(170.65-y)*.514:b;
    const radius=y<170.65?(duke?4.992:4.81)-(170.65-y)*(duke?.417:.472):rx;
    const mid=(f+rear)*.5,delta=h-167.27;
    const x=mix(x0,sa*radius,smooth(167.27,170.48,h));
    const end=ca<=0?mid+(f-mid)*ca:contour(mid,f,ca,x,y,duke);
    const t=1-Math.exp(-delta/(.056+.147*smooth(0,.42,q)+.83*smooth(.24,1.21,q)));
    const z=mix(z0,end,t);
    const u=clamp((y-base)/span),weight=cheek*(1-smooth(stop,stop+.13,y));
    const rounding=(duke?.158:.19)*bell((q-.837)/.297)*bell((y-171.024)/.89);
    return [h,mix(x,roll(x0,0,u),weight),y,mix(z,roll(z0,1,u)+rounding,weight)];
  };
  const mid=frame(167.27),crown=frame(stop);
  // The submental surface rises slightly behind the chin and rolls through
  // a rounded corner into the throat. Preserve a vertical tangent at the seam.
  const throat=smooth(.98,.16,q);
  const turn=(h,tx,ty,tz,lift,forward)=>[h,mix(lower[0],x0,tx),
    mix(lower[1],base,ty)+lift*throat,mix(lower[2],z0,mix(tz,forward,throat))];
  const guide=[[seam,...lower],
    turn(166.49,.09,.23,.046,.148,.016),
    turn(166.63,.217,.429,.111,.279,.078),
    turn(166.79,.359,.612,.216,.372,.225),
    turn(167.005,.628,.824,.47,.212,.531),
    turn(167.148,.837,.939,.754,.073,.791),mid];
  for(let i=1;i<=70;i++)guide.push(frame(167.27+i*.081));
  for(let i=1;i<guide.length;i++){
    const t=guide[i][0],h=mix(lower[1],172.7,clamp((t-seam)/(172.7-seam)));
    const f=back*(1-smooth(167.6,172.65,t));
    if(f>0)for(let j=1;j<=3;j++){
      const target=mix(lower[j-1],crown[j],(h-lower[1])/(stop-lower[1]));
      guide[i][j]=mix(guide[i][j],target,f);
    }
  }
  return guide;
}
export function zAt(x,y,duke){
  const [rx,front,back]=planes(y,duke);
  return contour((front+back)/2,front,Math.sqrt(Math.max(0,1-(x/rx)**2)),x,y,duke);
}

// The fringe can swing across the nose after bone rotation and wind.
// A linearly filterable, symmetric depth field is 20 KiB per face.
export function forehead(duke){
  const width=64,height=160,pixels=new Uint8Array(width*height*2);
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const z=zAt(i/14,172+j/14,duke)*16,k=2*(j*width+i);
    pixels[k]=Math.floor(z);
    pixels[k+1]=Math.round(255*(z-pixels[k]));
  }
  return {width,height,pixels};
}
export function facePoint(x,y,dz,duke){
  return [x,y,zAt(x,y,duke)+dz];
}
export function gradient(x,y,duke){
  return (zAt(x,y+.021,duke)-zAt(x,y-.021,duke))/.042;
}

// The enamel, lower lip and skin share this boundary. Aperture and
// commissure weights therefore have the same limit from either surface.
export function lipLine(x,duke){
  const r=Math.abs(x)/(duke?1.985:2.203),t=clamp(r),arc=1-t*t;
  const cupid=(duke?.063:.049)*bell((t-.296)/.18)-.026*bell(t/.149);
  const y=170.941+cupid+(duke?-.158*t*t:.046*t*t+.174*t**5);
  const edge=smooth(1,.86,r),gap=(.037-.01*arc+.006*bell(t/.241))*edge;
  // Preserve the central indentation in profile. The lateral pads
  // meet almost flush, without an open slit at three quarters.
  const crease=.068+(duke?.105:.192)*smooth(1.243,.082,Math.abs(x));
  return {r,y,gap,crease,opening:arc**1.31,smile:(.419*t*t-.062)*smooth(1.55,1,r)};
}

// Centimetres at full lip rounding. Compress both corners and project the
// central pads. Fall off before the nostrils, jaw crease and outer cheeks.
// The aperture and the skin use the same field, including when closed.
export function lipForm(x,y){
  const side=Math.abs(x),height=Math.abs(y-170.94);
  const mask=smooth(4.02,1.58,side)*smooth(1.92,.48,height);
  return [-.241*x*mask,.333*mask*smooth(2.77,.34,side)];
}

function skull(mesh,duke){
  const warm=duke?[.903,.766,.746]:[.995,.885,.816];
  const shade=duke?[.548,.339,.341]:[.718,.43,.35];
  const glow=duke?[1.,.907,.89]:[1.,.96,.928];
  // Eyes and lips measured on the first head in each illustrated turnaround.
  const px=duke?312:324,py=duke?341:327,ppu=duke?24.63:24.91;
  const map=mesh.textures.has('portrait')?'portrait':'';
  const {width,height}=mesh.textures.get('portrait')||{width:1,height:1};
  const guides=Array.from({length:columns+1},(_,i)=>mandible((i/columns-.5)*tau,duke));
  mesh.grid(columns,224,{part:'head',bone:'head',type:'face',map,wrap:true},(u,v)=>{
    const h=v<.75?mix(seam,179.9,v/.75):mix(179.9,188.46,(v-.75)*4);
    const t=(u-.5)*tau,[rx,front,back]=planes(h,duke);
    const xx=rx*Math.sin(t),a=Math.cos(t),mid=(front+back)*.5;
    const zz=a<=0?mid+(front-mid)*a:contour(mid,front,a,xx,h,duke);
    let [x,y,z]=h<172.7?profile(guides[Math.round(u*columns)],h):[xx,h,zz];
    const b=Math.abs(x);
    const oral=lipLine(x,duke);
    const mobile=h>seam&&a>.13&&h<173.13&&b<(h<171.42?4.63:4.13);
    let driver;
    if(mobile){
      const row=Math.round(v*224)-57;
      const anchor=smooth(1.48,1,oral.r)*smooth(15,2,Math.abs(row));
      const move=Math.sign(row)*(Math.max(.023,oral.gap)+Math.max(0,Math.abs(row)-1)*.084);
      y=mix(y,oral.y+move,anchor);
      const distance=y-oral.y;
      // A small fold when closed, a deeper pocket behind the teeth
      // during speech. The mouth mesh follows the same change in depth.
      const pocket=oral.opening*bell(distance/.109);
      const recess=oral.crease*pocket;
      const cheek=smooth(4.128,2.438,b)*smooth(17,4,Math.abs(row));
      z=mix(z,zAt(x,y,duke),Math.max(anchor,cheek))-recess;
      const slide=(row<0?-.616:row>0?.24:-.188)*oral.opening*bell(distance/.971);
      const weight=smooth(-.265,-1.56,distance)*smooth(166.45,167.36,h)*
        smooth(hinge[0]-.127,1.61,b)*smooth(hinge[2]+.3,hinge[2]+3.01,z);
      const [drop,retreat]=jawTravel(y,z);
      const dy=slide+weight*drop;
      const smile=oral.smile*bell(distance/1.12);
      // Opening rotates the jaw. A smile travels along the lip instead.
      driver=[dy,smile,slide*.15+weight*retreat-(.31-oral.crease)*pocket];
    }
    const orbit=bell((b-3.11)/2.051)*bell((y-176.97)/.931);
    const outer=smooth(3.6,7.,b)*.226+smooth(174,168,y)*.043;
    const temple=.24*bell((b-5.4)/1.34)*bell((y-178.2)/2.74);
    const falloff=1-smooth(.1,.97,a);
    const warmth=outer+temple+(duke?.539:.437)*orbit+.191*falloff+.34*smooth(180,184,y);
    const skin=lerp(warm,shade,clamp(warmth));
    const tint=lerp(skin,glow,.23*bell((y-174.9)/1.52)*bell((b-3.46)/2.4));
    // Keep the ink line on the turning edge of the mandible. The angle
    // here is in the skull's rest space, so the line follows the jaw.
    const q=Math.abs(t);
    // The horizontal body turns up into the ramus just forward of the ear.
    // Project neither of the two planes onto the screen. Their rounded
    // intersection is attached to the cheek through speech and head motion.
    const slope=jawHeight(y,z,duke);
    const ramus=ramusDepth(y,z,duke);
    const ridge=Math.min(slope,ramus)-.178*clamp(1-Math.abs(slope-ramus)/.712)**2;
    const along=smooth(.39,1.018,q);
    const level=mix(h-167.247,ridge,along);
    const branch=smooth(1.932,1.682,q)*smooth(173.31,171.91,y);
    const edge=bell(level/(.124+.209*along))*branch;
    const fade=mix(smooth(166.5,168,h),smooth(-.517,.537,level),branch);
    const under=lerp(neckTone(t,seam,duke),shade,.285*branch*smooth(166.41,166.99,h));
    const chin=lerp(lerp(under,tint,fade),duke?[.322,.123,.149]:[.526,.225,.149],(.492-.25*along)*edge);
    const c=lerp(neckTone(t,seam,duke),chin,smooth(seam,166.673,h));
    // Keep the drawn colour of the bridge. The frontal painting's
    // nostril shadow would duplicate and stretch over the side of the ala.
    const nosePaint=smooth(175.04,173.53,y)*smooth(171.57,172.26,y)*smooth(1.89,.96,b)
      *(1-.888*bell((b-.692)/.556)*bell((y-172.717)/.346));
    const lipPaint=smooth(172.21,171.52,y)*smooth(169.35,170.12,y)*smooth(3.05,1.93,b);
    // Project the clear cheek from the three-quarter drawing into the
    // open area between the mobile eyelids, mouth and ear. Stay inside
    // the illustrated jaw at every height.
    const cheek=.55*bell((b-3.58)/1.36)*bell((y-174.16-.23*(b-3.58))/1.02)*
      smooth(175.61,174.86,y)*smooth(172.91,173.55,h)*smooth(.28,.74,a);
    const sx=duke?943:956,sy=duke?325:319;
    const uSide=(sx+(b-z)*17.3)/width,vSide=(sy+(176.7-y)*24.9+(3.1-b)*1.9)/height;
    const p=[x,y,z];
    const faceMap=map?smooth(.32,.72,a)*Math.max(.91*nosePaint,lipPaint):0;
    // The illustrated lip seam is shallower than both rigged expressions.
    // Re-centre the local UVs on the aperture so only one crease opens.
    const paintSeam=duke
      ?171.026+.081*bell((b-.617)/.49)-.084*oral.r**2
      :170.968+.065*bell((b-.866)/.49)+.14*oral.r**5;
    const follow=smooth(2.843,2.237,b)*bell((y-oral.y)/.714);
    // Map the painted vermilion over the curved pads, with the same
    // central seam on the two banks throughout speech.
    const spread=(y-oral.y)*(y>oral.y?.113:.131)*smooth(1.92,.819,b);
    const yn=py+(176.7-y+(spread-paintSeam+oral.y)*follow)*ppu;
    const bone=h<167.54?['neck','head',smooth(165.02,167.54,h)]:'head';
    return {p,c,bone,wave:driver?'lip':'still',uv:[(px+x*ppu)/width,clamp(yn,150,570)/height],
      aux:driver?[faceMap,...driver]:[faceMap,map?cheek:0,uSide,vSide]};
  });
}

function neckTone(a,y,duke){
  const side=smooth(.13,1.75,Math.abs(a));
  const cord=bell((Math.abs(a)-.23-.104*(y-160))/.161)*smooth(160,163,y);
  const ao=.026+.222*cord+(.327-.185*side)*smooth(163.51,166.4,y);
  const skin=lerp(duke?[.933,.777,.747]:[1.,.875,.822],duke?[.505,.282,.293]:[.686,.37,.278],ao*1.67);
  return lerp(skin,[1,.94,.892],.379*bell((Math.abs(a)-.61-.086*(y-161))/.18));
}
function neck(mesh,duke){
  mesh.grid(columns,neckRows,{type:'skin',part:'neck',bone:'neck',wrap:true},(u,v)=>{
    const y=mix(158.3,seam,v),a=(u-.5)*tau;
    const bone=y<165.02?['chest','neck',smooth(161.5,165.02,y)]:['neck','head',smooth(165.02,167.54,y)];
    return {p:neckRing(a,y),c:neckTone(a,y,duke),bone};
  });
}

// Sample only the pigment in the concha from the third drawing. The pinna,
// including the rolled rim and the fork of the antihelix, is a closed mesh.
// It keeps the same vertex colour in a standalone GLB and in the viewer.
function cartilage(mesh,duke){
  const art=mesh.textures.get('portrait');
  if(!art?.naturalWidth||typeof document==='undefined')return null;
  const c=document.createElement('canvas');c.width=116;c.height=148;
  const ctx=c.getContext('2d');
  if(!ctx)return null;
  try{
    ctx.drawImage(art,duke?1580:1575,duke?298:282,116,148,0,0,116,148);
    const px=ctx.getImageData(0,0,116,148).data;
    return (b,h)=>{
      const x=Math.round(53+15.4*h+39.8*b),y=Math.round(76-58*h);
      const i=(y*116+x)*4;
      return [px[i]/255,px[i+1]/255,px[i+2]/255];
    };
  }catch{return null}
}

function ears(mesh,duke){
  const pigment=cartilage(mesh,duke);
  const tones=duke?[[.422,.189,.219],[.962,.776,.772]]:[[.654,.296,.201],[1,.877,.808]];
  const mat={type:'skin',bone:'head',part:'head',wrap:true};
  for(const s of [-1,1]){
    mesh.grid(112,72,mat,(u,v)=>{
      const a=tau*u*s,r=Math.sin(Math.PI*v),b=r*Math.sin(a),h=r*Math.cos(a);
      const d=Math.cos(Math.PI*v),lobe=bell((h+.773)/.308);
      const front=smooth(.015,.273,d);
      const helix=.292*bell((r-.855)/.113)*smooth(-.89,-.043,h+.366*b);
      const helixRoot=.173*bell((h-.309+.499*b+.465*b*b)/.091)*bell((b+.143)/.418);
      const fork=.193*bell((b+.104-.455*h)/.112)*bell((h-.448)/.283);
      const anti=.234*bell((b-.409+.649*h*h-.223*h)/.126)*bell((h-.035)/.623);
      const canal=bell((b+.278)/.314)*bell((h+.219)/.265);
      const concha=.194*bell((b+.012)/.293)*bell((h+.043)/.278)+.212*canal;
      const tragus=.248*bell((b+.558)/.132)*bell((h+.133)/.18);
      const antiTragus=.116*bell((b-.011)/.158)*bell((h+.427)/.119);
      const relief=front*(helix+helixRoot+fork+anti-concha+tragus+antiTragus);
      const x=6.57+b*(.929+.113*h)+.568*h+.584*d+.723*relief+.156*lobe;
      const y=175.286+2.273*h+.139*b;
      const z=-1.4-.712*h-b*(1.657+.152*h-.262*lobe)+.392*d+.391*relief+.178*lobe;
      const rimLight=.055*bell((r-.86)/.085),fold=bell((r-.685)/.147)*smooth(-.68,-.05,h);
      const tone=clamp(.163+.429*d+1.137*relief-.293*fold+.291*lobe+1.78*rimLight-.399*canal);
      let c=lerp(tones[0],tones[1],tone);
      if(pigment){
        const k=front*smooth(.9,.61,r)*smooth(-.739,-.438,h)*smooth(.63,.247,h)*smooth(-.653,-.458,b);
        c=lerp(c,pigment(b,h),.631*k);
      }
      return {p:[s*x,y,z],c};
    });
  }
}
function blendJaw(mesh,start){
  const width=columns+1,first=start+neckRows*width;
  const v=mesh.vertices,offset=(i,j)=>(first+i+j*width)*stride;
  // Average the lighting normals across the shared boundary of the two
  // independently switchable panels. Preserve the contours above the lip.
  const sample=v.slice(offset(0,-9),offset(0,87));
  for(let j=-4;j<=81;j++)for(let i=0;i<width;i++){
    const at=offset(i,j),y=v[at+1],x=Math.abs(v[at]);
    // Carry the soft cheek normal past the smile crease without
    // rounding the ink line where the lips actually meet.
    const cheek=smooth(1.65,2.85,x)*smooth(4.76,3.45,x)*smooth(4.41,6.27,v[at+2])*smooth(172.82,171.64,y);
    const amount=Math.max(smooth(171.75,170.29,y),cheek)*smooth(-5,-1,j);
    if(!amount)continue;
    const center=(j===0?1:j)+9;
    for(let k=3;k<6;k++){
      let sum=0;
      for(let n=-4;n<=4;n++){
        const row=(n+center)*width;
        const pair=step=>sample[stride*(row+(i+columns-step)%columns)+k]+sample[stride*(row+(i+step)%columns)+k];
        const sides=cheek>0?mix(pair(2),pair(4),cheek):pair(2);
        sum+=(5-Math.abs(n))*(sides+2*sample[stride*(row+i)+k]);
      }
      v[at+k]=mix(v[at+k],sum/100,amount);
    }
    const l=Math.hypot(v[at+3],v[at+4],v[at+5])||1;
    for(let k=3;k<6;k++)v[at+k]/=l;
  }
}
// Transfer each surface rotation to the smooth portrait normal, preserving
// the painted bevel at the mouth and the continuous neck seam. Three SNORM8
// vectors per moving vertex drive both WebGL and the exported morphs.
function lipNormals(mesh,first){
  const v=mesh.vertices,row=columns+1;
  const data=new Int8Array(9*(mesh.count-first));
  function point(i,mouth,smile,round){
    const a=i*stride;
    if(v[a+15]!==8)return [v[a],v[a+1],v[a+2]];
    const dy=smile*v[a+18];
    const [dx,dz]=round?lipForm(v[a],v[a+1]):[0,0];
    return [v[a]+dx,v[a+1]+mouth*v[a+17]+dy,v[a+2]+mouth*v[a+19]+.15*dy+dz];
  }
  function surface(i,mouth,smile,round=false){
    const tangent=d=>sub(point(i+d,mouth,smile,round),point(i-d,mouth,smile,round));
    return norm(cross(tangent(1),tangent(row)));
  }
  for(let i=first+row;i<mesh.count-row;i++){
    const a=i*stride;
    if(v[a+15]!==8)continue;
    const rest=surface(i,0,0),soft=[v[a+3],v[a+4],v[a+5]];
    for(let k=0;k<3;k++){
      const moved=surface(i,Number(k===0),Number(k===1),k===2),axis=cross(rest,moved);
      const turn=cross(axis,soft),bend=cross(axis,turn);
      const divide=1/(1+dot(rest,moved));
      for(let c=0;c<3;c++){
        const delta=turn[c]+bend[c]*divide;
        data[(i-first)*9+3*k+c]=Math.round(127*clamp(delta,-1,1));
      }
    }
  }
  mesh.facialNormals={first,data};
}
export function sculpt(mesh,duke){
  const start=mesh.count;
  neck(mesh,duke);
  const first=mesh.count;
  skull(mesh,duke);
  blendJaw(mesh,start);
  lipNormals(mesh,first);
  ears(mesh,duke);
}
