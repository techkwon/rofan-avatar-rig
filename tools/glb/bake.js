import {fabrics,stride} from '../../public/royal/atelier.js';
import {jawHeight,ramusDepth} from '../../public/royal/cranium.js';
import {lidContour} from '../../public/royal/expression.js';
import {bell,clamp,mix,smooth} from '../../public/royal/math.js';

// Only albedo is baked. Specular highlights and cast shadows remain responsive
// to lights in the receiving application. All PNGs use glTF's top-left UVs.
function surface(width,height){
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  return canvas.getContext('2d');
}
function paint(width,height,shade,finish=null){
  const ctx=surface(width,height),image=ctx.createImageData(width,height);
  const rgb=[0,0,0];
  for(let y=0,k=0;y<height;y++)for(let x=0;x<width;x++){
    shade((x+.5)/width,(y+.5)/height,rgb);
    image.data[k++]=255*rgb[0];image.data[k++]=255*rgb[1];
    image.data[k++]=255*rgb[2];image.data[k++]=255;
  }
  if(finish)finish(image.data,width,height);
  ctx.putImageData(image,0,0);
  return ctx.canvas;
}
const blob=(x,y,rx,ry)=>Math.exp(-(x*x)/(rx*rx)-(y*y)/(ry*ry));

// Unfold the first material of a patch in its native grid. Eye whites and
// lashes share a batch, but only the whites carry the iris texture.
function grid(model,part,map,width,height,shade,finish=null){
  const {vertices:v,indices}=model;
  const batch=model.batches.find(b=>b.part===part&&b.map===map);
  const first=indices[batch.start],row=indices[batch.start+2]-first;
  const cols=row-1,kind=v[first*stride+11];
  if(cols<2)throw Error('얼굴 격자 확인 필요');
  let rows=0;
  while((rows+1)*6*cols<=batch.count&&v[(first+row*(rows+1))*stride+11]===kind)rows++;
  if(rows<1)throw Error('얼굴 격자 확인 필요');
  // In the face shader the three side-projection channels of lip vertices
  // are cleared before interpolation, leaving the frontal mask intact.
  // The separate mouth grid needs those channels for its opening displacement.
  const face=fabrics[kind]==='face';
  const read=(i,a)=>face&&a>=17&&v[i+15]===8?0:v[i+a];
  const texture=paint(width,height,(u,t,rgb)=>{
    const fx=(u*width-.5)*cols/(width-1),fy=((1-t)*height-.5)*rows/(height-1);
    const ix=clamp(Math.floor(fx),0,cols-1),iy=clamp(Math.floor(fy),0,rows-1);
    const rx=fx-ix,ry=fy-iy;
    // Follow Atelier.grid's diagonal exactly, including the folded lip.
    const flip=rx+ry>1,step=flip?-stride:stride;
    const i=(first+ix+iy*row+(flip?row+1:0))*stride;
    const a=flip?1-rx:rx,b=flip?1-ry:ry;
    function attr(k){
      return (1-a-b)*read(i,k)+a*read(i+step,k)+b*read(i+step*row,k);
    }
    shade(attr,fy,rgb);
  },finish);
  // Put the boundaries on texel centres, particularly the shared neck ring.
  return {texture,uv:index=>[
    (.5+(width-1)*((index-first)%row)/cols)/width,
    1-(.5+(height-1)*Math.floor((index-first)/row)/rows)/height
  ]};
}

// The frontal portrait supplies the lips and nose, the three-quarter view
// supplies the cheeks. Match linear filtering in both projections.
function skin(model){
  const {duke}=model;
  const portrait=model.textures.get('portrait');
  const w=portrait.width,h=portrait.height,source=surface(w,h);
  source.drawImage(portrait,0,0);
  const image=source.getImageData(0,0,w,h).data;
  function project(rgb,u,v,mask){
    const px=clamp(u*w-.5,0,w-1),py=clamp(v*h-.5,0,h-1);
    const a=Math.min(w-2,Math.floor(px)),b=Math.min(h-2,Math.floor(py));
    for(let k=0;k<3;k++){
      const m=4*(a+b*w)+k,n=m+4*w;
      const tex=mix(mix(image[m],image[m+4],px-a),mix(image[n],image[n+4],px-a),py-b)/255;
      rgb[k]=mix(rgb[k],tex,mask);
    }
  }
  const lid=duke?[.187,.045,.078]:[.386,.134,.075];
  const warm=duke?[.394,.148,.187]:[.657,.296,.191];
  const pigment=duke?[.543,.178,.226]:[.77,.331,.256];
  const rouge=duke?[.878,.352,.414]:[.988,.411,.408];
  const throat=duke?[.286,.068,.112]:[.462,.184,.089];
  return grid(model,'head','portrait',1536,768,(attr,row,rgb)=>{
    for(let k=0;k<3;k++)rgb[k]=attr(8+k);
    const mask=attr(16),side=attr(17);
    if(side>0)project(rgb,attr(18),attr(19),side);
    if(mask>0)project(rgb,attr(6),attr(7),mask);
    const sx=attr(0),x=Math.abs(sx),y=attr(1),z=attr(2),front=smooth(1,5.5,z);
    const dx=x-(duke?3.06:3.11),dy=y-176.7;
    if(front>0&&Math.abs(dy)<3.2){
      // Neutral eyes are fully open. Follow the same lid margins as the lashes.
      const t=clamp(dx/(duke?1.689:1.735),-1,1);
      const {upper,lower}=lidContour(t,duke),above=y-upper,below=lower-y;
      const socket=blob(dx+1.548,dy-.219,.577,.743),fold=blob(dx-.219,above-.163,1.871,.252);
      const outer=blob(dx-1.568,dy-.013-.11*t,.738,.464);
      const arch=blob(dx,dy-(duke?.848:.953)-(duke?.142:.11)*dx,2.04,.395);
      const bag=blob(dx-.373,below-.172,1.514,.241),rim=blob(dx-.139,below-.381,1.201,.139);
      const broken=.563+.556*bell((dx+.116)/.356)+.221*Math.sin(26.2*dx+1.82*Math.sin(7.5*dx))-.183*Math.sin(39.1*dx);
      const gleam=broken*blob(dx+.062,above-.221-.049*t,1.19,.064),lift=blob(dx+.107,above-.398,1.231,.173);
      const fade=front*(1-smooth(2.36,3.2,Math.abs(dy)));
      const wash=fade*(.301*bag+.229*socket+.232*arch+.261*outer);
      const shade=fade*(.256*outer+.36*fold+.255*bag);
      for(let k=0;k<3;k++){
        const c=mix(mix(rgb[k],warm[k],wash),lid[k],shade);
        rgb[k]=c+fade*([.075,.052,.048][k]*rim+[.244,.208,.185][k]*gleam+[.117,.095,.088][k]*lift);
      }
    }
    if(front>0&&y>169&&y<182){
      const alar=blob(x-1.015,y-172.808,.414,.144),glabella=blob(x-.8,y-175.44,.46,1.49);
      const nasion=blob(x-.704,y-174.37,.33,1.33);
      const ala=mix(x,(duke?10.607:10.56)-z,.42);
      const arc=y-172.918+.873*(ala-1.079)**2+.066*(ala-1.079);
      const nostril=blob(ala-1.088,arc,.372,.086)*smooth(.437,.717,x);
      const edge=blob(x-1.468+.978*(y-173.128)**2,y-173.011,.085,.239);
      const nose=front*(.093*alar+.047*glabella+.036*nasion+.858*nostril+.071*edge);
      const glint=blob(sx-.335,y-173.267,.127,.069),bridge=blob(sx-.34,y-173.67,.338,.691);
      const alaLight=blob(x-1.334,y-173.21,.153,.282);
      const light=.55*blob(dx+.16,dy+.795,1.4,.131)+.68*blob(x,y-174.5,.23,1.8);
      const arch=171.225+.131*bell((x-.547)/.329)-.064*x*x;
      const bow=blob(x,y-arch,1.374,.226),cup=blob(x-.52,y-arch-.248,.57,.074);
      const curve=y-170.465-.11*x*x,lip=blob(x,curve,1.238,.304);
      const base=blob(x,y-(duke?169.978:170.024)-.098*x*x,.854,.162);
      const lower=duke?0:blob(x,y-170.36-.115*x*x,1.069,.53);
      const gloss=blob(sx-.646,curve-.018,.153,.034)+.75*blob(sx-.912,curve-.002,.074,.032)+
        .69*blob(sx+.346,curve-.045,.126,.033)+.36*blob(sx-.17,curve-.034,.051,.023);
      for(let k=0;k<3;k++){
        const c=mix(rgb[k],lid[k],nose)+front*([.224,.177,.164][k]*glint+[.067,.059,.055][k]*alaLight+
          [.051,.048,.044][k]*bridge+[.047,.041,.039][k]*light);
        const tint=mix(c,pigment[k],front*(.179*bow+.133*lip));
        rgb[k]=mix(tint,lid[k],front*(duke?.152:.078)*base)+front*(
          [.12,.103,.095][k]*(.32*cup+.32*lip+1.35*gloss)+[.052,.057,.05][k]*lower);
      }
    }
    // The neck is exported with vertex colours. Taper the submental
    // occlusion into those same colours at the shared edge of the skull.
    const jaw=jawHeight(y,z,duke);
    const ramus=ramusDepth(y,z,duke);
    const angle=Math.min(jaw,ramus)-.178*clamp(1-Math.abs(jaw-ramus)/.712)**2;
    const taper=smooth(.52,2.74,x)*smooth(0,1.19,z+.31)*smooth(173,171.34,y);
    const line=taper*(.484*bell(angle/.066)+.129*bell((angle+.14)/.24));
    const ear=.379*blob(z+.56,y-174.015,1.11,2.42)*smooth(4.15,5.86,x);
    const under=.25*smooth(.047,-.81,jaw)*smooth(163.29,167.13,y)*
      smooth(169.021,167.08,y)*smooth(-.69,3.24,z);
    const cheek=front*blob(dx-.704,dy+1.447,1.4,1.21);
    const cornerLight=front*blob(dx+1.613,dy+.066,.168,.044);
    const seam=smooth(0,5,row);
    for(let k=0;k<3;k++){
      const c=mix(mix(rgb[k],lid[k],line*seam),lid[k],ear*seam);
      const tint=mix(c,rouge[k],.076*cheek)+.033*cheek*[1,.846,.812][k];
      rgb[k]=mix(tint+cornerLight*[.183,.116,.109][k],throat[k],under*seam);
    }
  });
}

function iris(model,part){
  const {duke}=model;
  const hue=duke?[.465,.054,.119]:[.137,.279,.766];
  const rim=duke?[.176,.028,.076]:[.048,.098,.207];
  const flare=duke?[.157,.087,.144]:[.183,.247,.204];
  const gleam=duke?[.307,.064,.08]:[.117,.151,.235];
  const collarette=duke?[.163,.052,.024]:[.052,.116,.189];
  const glow=duke?[.248,.071,.015]:[.21,.19,.097];
  const tint=duke?[.893,.924,.947]:[.982,.987,.966];
  const duct=duke?[.612,.325,.352]:[.835,.568,.506];
  const margin=duke?[.307,.11,.157]:[.412,.178,.128];
  const radius=duke?.685:.729;
  return grid(model,part,'',640,256,(attr,_row,rgb)=>{
    // At rest the gaze is centred, iris scale is one and blink delta is zero.
    const side=attr(16),x=attr(0)-side*(duke?3.06:3.11),y=attr(1)-176.7;
    const u=attr(6),v=attr(7),upper=y-x*side*(duke?.0734:.0501);
    const a=x/radius,b=(y-.089)/radius,r=Math.hypot(a,b),angle=Math.atan2(b,a);
    const corner=smooth(.625,1.711,Math.abs(x)),sclera=(duke?.312:.253)+.429*corner+.463*smooth(-.356,.301,upper);
    const tear=.912*(1-smooth(.083,.212,u)),wet=blob(u-.083,v-.318,.015,.097);
    const fibers=Math.sin(37*angle+Math.sin(9*r))+Math.sin(16*angle+Math.sin(5*r));
    const rays=1+.052*fibers+.025*Math.sin(77*angle+2*r);
    const crescent=bell((r-.797)*18)*smooth(-.14,.45,-b);
    const caustic=bell((r-.624-.035*Math.sin(angle*9))/.116)*smooth(-.12,.51,-b)*(.31+.211*fibers);
    const scallop=.402+.038*Math.sin(11*angle+r*4)+.016*Math.sin(27*angle);
    const petal=bell((r-scallop)/.068)*(1-smooth(-.24,.48,b))*(.658+.208*fibers);
    const shade=1-.216*bell((r-.834)/.058)*smooth(.38,.969,Math.abs(a));
    const bounce=blob(a-.06,b+.453,.497,.321),amber=blob(a+.224,b+.558,.13,.081);
    const flecks=blob(a-.52,b+.305,.186,.087)+.79*blob(a+.577,b+.268,.137,.096);
    const window=blob(a+.21,b-.035,.232,.139),spark=blob(a+.202,b-.062,.081,.087);
    const streak=blob(a+.31,b-.042,.113,.038);
    const film=bell((v-.078)/.038)*bell((u-.443)/.257)*(.51+.49*Math.sin(53*u+1.73*side));
    const point=blob(a+.054,b-.13,.042,.038),lower=blob(a-.638,b+.268,.137,.061);
    const inner=blob(a+.651,b+.173,.086,.065);
    const shadow=1-.41*smooth(.491,1,v),waterline=(.17+.218*corner)*(1-smooth(0,.208,v));
    for(let k=0;k<3;k++){
      const base=mix([1,.937,.916][k],[.417,.222,.22][k],sclera)+
        [-.011,.014,.053][k]*bell((x-.2)/1.18);
      const white=mix(base,duct[k],tear)+[.412,.338,.322][k]*wet;
      let crystal=hue[k]*mix(1,.275,smooth(-.425,.196,b));
      crystal=(crystal+flare[k]*blob(a+.02,b+.526,.792,.328))*rays;
      crystal=mix(crystal,rim[k],smooth(.72,.997,r));
      crystal=mix(rim[k]*.27,crystal,smooth(.228,.334,r));
      crystal+=[.163,.113,.151][k]*crescent+gleam[k]*caustic;
      crystal=(crystal+collarette[k]*petal)*shade;
      crystal+=glow[k]*bounce+[.173,.182,.294][k]*flecks+[.207,.143,.146][k]*amber;
      const color=mix(crystal*tint[k],white,smooth(.882,1.048,r))*shadow;
      // Only the painted reflections stay fixed. The lamp moves with the scene.
      rgb[k]=mix(color,margin[k],waterline)+[.137,.146,.175][k]*window+[.242,.237,.283][k]*streak+
        [.224,.213,.193][k]*film+[1.13,1.051,.989][k]*spark+[.601,.711,.871][k]*point+
        [.471,.485,.563][k]*lower+[.476,.427,.534][k]*inner;
    }
  });
}

function mouth(model){
  const line=model.duke?[.208,.039,.062]:[.37,.121,.091];
  const centre=model.duke?[.291,.094,.113]:[.535,.207,.147];
  const ink=(t,v,k)=>mix(line[k],centre[k],(1-smooth(.35,.958,Math.abs(t)))*(.82+.18*(2*v-1)**2));
  return grid(model,'mouth','',256,64,(attr,_row,rgb)=>{
    const t=attr(6),v=attr(7),depth=1-smooth(.29,.89,Math.abs(t));
    const arch=.13+.213*depth-.157*t*t+.022*Math.sin(t*8.3);
    const tongue=depth*(1-smooth(arch-.046,arch+.066,v));
    // Sample the maxillary edge at 68% opening using the actual morph delta.
    const x=Math.abs(attr(0)),y=attr(1)+.68*attr(17);
    const seam=bell(x/.046)+bell((x-.812)/.057)+bell((x-1.438)/.049);
    const edge=170.958+.059*x*x+.02*seam+.033*smooth(.741,.925,x);
    const teeth=smooth(-.014,.024,y-edge)*(1-smooth(.91,1,v))*(1-smooth(1.144,1.774,x));
    const enamel=.984-.147*x*x-.081*seam-.265*smooth(.734,.984,v);
    // The GLB has a single static texture for both resting and open lips.
    // Keep the neutral ink at the rim and soften the enamel so that closing
    // the mouth does not leave a bright stripe across the portrait.
    const strength=(1-smooth(.66,.99,Math.abs(t)))*smooth(0,.18,v)*(1-smooth(.87,1,v));
    for(let k=0;k<3;k++){
      let inside=mix([.222,.041,.07][k],[.093,.019,.041][k],smooth(.08,.71,v));
      inside=mix(inside,[.508,.154,.183][k]+.063*bell((v-arch+.048)*10),.78*tongue);
      inside=mix(inside,[.989,.906,.865][k]*enamel,.36*teeth);
      rgb[k]=mix(ink(t,v,k),inside,strength);
    }
  },(data,w,h)=>{
    // The closed lip is about a tenth of a centimetre high. Preserve its
    // ink colour when the renderer downsamples the open-mouth details.
    const linear=c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
    const srgb=c=>c<=.0031308?c*12.92:1.055*c**(1/2.4)-.055;
    for(let x=0;x<w;x++)for(let k=0;k<3;k++){
      const t=2*x/(w-1)-1;
      let energy=0,target=0;
      for(let y=0;y<h;y++){
        energy+=linear(data[4*(x+w*y)+k]/255);
        target+=linear(ink(t,1-y/(h-1),k));
      }
      const gain=target/energy;
      for(let p=4*x+k;p<data.length;p+=4*w)data[p]=255*srgb(linear(data[p]/255)*gain);
    }
  });
}

function locks(){
  const fibers=x=>.48*Math.sin(64*x)+.25*Math.sin(137*x)+.15*Math.sin(244*x)+.12*Math.sin(526*x);
  const texture=paint(512,512,(u,t,rgb)=>{
    const s=u+.038*Math.sin(t*6.2)+.012*Math.sin(t*11+u*13)+.06*t;
    const detail=.17*fibers(s)+.08*fibers(s*2)+.063*fibers(s*5);
    const root=mix(.89,1,smooth(0,.17,t));
    rgb[0]=rgb[1]=rgb[2]=(.884+detail)*root;
  });
  return {texture,uv:(_,v,i)=>[v[i+6]>1?v[i+6]*.25:v[i+6],v[i+7]]};
}

export function bake(model){
  const maps=new Map([
    ['eyeL',iris(model,'eyeL')],['eyeR',iris(model,'eyeR')],
    ['mouth',mouth(model)],['hair',locks()]
  ]);
  if(model.textures.has('portrait'))maps.set('face',skin(model));
  return maps;
}
