import {fabrics} from './atelier.js';
import {jawLine} from './cranium.js';

export const values=('time lookX lookY eyeL eyeR browL browR browAngle smile mouth blush tears iris '+
  'hair wind fringe lockL lockR cape fluff glint jewelL jewelR breath round').split(' ');
const common=`#version 300 es
precision highp float;
precision highp int;
uniform bool duke;
uniform float outline;
uniform vec3 eye;
uniform vec4 pulse[${Math.ceil(values.length/4)}];
${values.map((key,i)=>'#define p_'+key+' pulse['+Math.floor(i/4)+'].'+'xyzw'[i%4]).join('\n')}
${fabrics.map((key,i)=>'#define M_'+key+' '+i).join('\n')}
float sat(float n){return clamp(n,0.,1.);}
float bell(float n){return exp(-n*n);}
float blob(vec2 d,vec2 width){vec2 q=d/width;return exp(-dot(q,q));}
float sq(float n){return n*n;}
`;
export const vertex=common+`
layout(location=0) in vec3 xyz;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 texCoord;
layout(location=3) in vec4 tint;
layout(location=4) in vec4 skin;
layout(location=5) in vec4 detail;
layout(location=6) in vec3 openingNormal;
layout(location=7) in vec3 smileNormal;
layout(location=8) in vec3 roundNormal;
uniform mat4 bones[52];
uniform highp sampler2D faceDepth;
uniform mat4 camera;
uniform mat4 shadow;
uniform bool casting;

out vec3 world;
out vec3 n;
out vec3 rest;
out vec2 uv;
out vec3 paint;
out vec4 aux;
flat out int material;
out vec3 shadowPoint;

void main(){
  vec3 p=xyz;
  int wave=int(skin.w);
  material=int(tint.a);
  aux=detail;
  uv=texCoord;
  paint=tint.rgb;
  if(wave==1){
    float hem=1.-smoothstep(25.,147.,xyz.y);
    float gust=sin(.122*xyz.x+.071*xyz.y-p_time*2.2);
    float ripple=sin(.27*xyz.x+.164*xyz.y-p_time*3.6);
    p.x+=hem*(.27+1.9*p_wind)*gust;
    p.z-=hem*(.39+2.6*p_wind+abs(p_cape)*.62)*(.55*gust+.29*ripple+.74);
    p.y+=hem*hem*(.62+1.6*p_wind)*(.72+.5*gust+.25*ripple);
  }
  if(wave==2||wave==3){
    float side=sign(xyz.x),droop=1.-smoothstep(138.,162.,p.y);
    float tip=wave==3?droop:smoothstep(9.,28.,abs(xyz.x));
    float puff=mix(wave==3?.7:.32,wave==3?1.4:1.,p_wind);
    float phase=xyz.y*.23+xyz.z*.33+side*1.4+p_time*3.32;
    p.x+=tip*(.4*p_fluff*side+puff*(.39*sin(phase)+.67*p_wind));
    p.y+=tip*puff*(.12*cos(phase)+.31*p_fluff);
    p.z+=tip*puff*(.22*sin(phase*.76)+.65*(side<0.?p_jewelL:p_jewelR));
  }
  if(wave==4||wave==5){
    float weight=detail.y;
    float flutter=sin(p_time*3.26+detail.x*17.+.38*p.y);
    float wind=p_wind*(.57+.29*flutter)+.071*flutter;
    p+=weight*vec3(.29*p_hair+wind,.14*flutter+.21*p_wind,-.42*p_wind+.12*p_hair);
  }
  if(wave==6){
    // detail: side, spread, relaxed and smiling closure depth offsets.
    float open=detail.x<0.?p_eyeL:p_eyeR;
    float t=(abs(xyz.x)-(duke?3.06:3.11))/(duke?1.689:1.735);
    float lift=smoothstep(.56,.94,p_smile);
    float spread=detail.y-.41*max(0.,1.-t*t)*lift;
    float delta=(open-1.)*spread;
    p.y+=delta;
    // Above the resting aperture the upper lid rolls over the brow.
    p.z+=(1.-open)*mix(detail.z,detail.w,lift)+max(0.,open-1.)*spread*spread;
    aux.y=delta;
  }
  if(wave==7){
    float dy=clamp(-.29*(detail.x<0.?p_browL:p_browR)+p_browAngle*detail.y*.32,-.47,.51);
    p.y+=dy;p.z+=dy*detail.w;
  }
  float rounding=p_round<0.?.55*p_round:p_round;
  if(wave==8){
    float smile=detail.z*p_smile;
    p.yz+=detail.yw*p_mouth+vec2(smile,.15*smile);
    // Same field as sculpt.lipForm, evaluated before the head rotation.
    float side=abs(xyz.x),height=abs(xyz.y-170.94);
    float mask=(1.-smoothstep(1.58,4.02,side))*(1.-smoothstep(.48,1.92,height));
    p.xz+=rounding*mask*vec2(-.241*xyz.x,.333*(1.-smoothstep(.34,2.77,side)));
    if(material==M_face)aux.yzw=vec3(0.);
  }
  mat4 m=bones[int(skin.x)]*(1.-skin.z)+bones[int(skin.y)]*skin.z;
  world=(m*vec4(p,1.)).xyz;
  if(wave==4&&detail.z>.5){
    // Test in the head frame after both animation layers. A soft contact
    // avoids snapping a fine lock on and off the nose during a turn.
    mat4 head=bones[int(skin.x)];
    vec3 local=transpose(mat3(head))*(world-head[3].xyz);
    vec2 q=vec2(abs(local.x),local.y-172.);
    float mask=(1.-smoothstep(3.36,4.4,q.x))*smoothstep(.1,1.32,q.y)*(1.-smoothstep(9.8,11.2,q.y));
    vec2 field=textureLod(faceDepth,(14.*q+.5)/vec2(64.,160.),0.).rg;
    float overlap=dot(field,vec2(255.,1.))/16.+.095-local.z;
    world+=head[2].xyz*(.5*mask*(overlap+sqrt(overlap*overlap+.0064)));
  }
  rest=material==M_face?xyz:p;
  vec3 shading=normal;
  if(wave==8&&material==M_face)
    shading=normalize(normal+p_mouth*openingNormal+p_smile*smileNormal+rounding*roundNormal);
  n=mat3(m)*shading;
  vec4 projected=shadow*vec4(world,1.);
  shadowPoint=projected.xyz*.5+.5;
  gl_Position=casting?projected:camera*vec4(world,1.);
  if(outline>0.){
    float nose=blob(vec2(xyz.y-175.06,xyz.x),vec2(1.886,1.33));
    float underside=(1.-smoothstep(167.23,167.62,xyz.y))*smoothstep(4.62,6.81,xyz.z)
       *(1.-smoothstep(6.85,7.52,xyz.z));
    // Avoid an extruded hook across the recessed lip corners.
    float lips=(1.-smoothstep(.94,1.44,abs(xyz.y-171.03)))*smoothstep(.26,.584,abs(xyz.x))
       *(1.-smoothstep(2.12,3.14,abs(xyz.x)))*smoothstep(6.25,7.71,xyz.z);
    float width=outline*(1.-.919*nose)*(1.-.94*underside)*(1.-lips);
    vec3 shell=world+n*width+normalize(world-eye)*(.235+.166*nose);
    gl_Position=camera*vec4(shell,1.);
  }
}`;
export const depthFragment=common+`
in vec2 uv;
uniform sampler2D atlas;
void main(){
  if(texture(atlas,uv).a<.45)discard;
}`;

export const fragment=common+`
in vec3 world;
in vec3 n;
in vec3 rest;
in vec2 uv;
in vec3 paint;
in vec4 aux;
in vec3 shadowPoint;
flat in int material;
out vec4 outColor;
uniform sampler2D atlas;
uniform highp sampler2DShadow shadowMap;
uniform sampler2D studioMap;
uniform float studioTone;
uniform vec3 sun;
uniform vec3 right;
uniform vec3 up;
uniform bool wire;
uniform bool shade;
uniform float penumbra;
uniform float lighting;
uniform vec3 lamp;
uniform vec3 lampColor;
uniform vec3 fillColor;

float hash(float v){return fract(sin(v*137.13)*717.423);}
float fibers(float x){
  float dx=fwidth(x);
  vec4 frequencies=vec4(81.,156.,343.,629.);
  vec4 aa=1.-smoothstep(vec4(.93),vec4(3.24),dx*frequencies);
  return dot(aa*sin(frequencies*x),vec4(.48,.25,.15,.12));
}
float sunlight(float ndl){
  if(!shade||any(lessThan(shadowPoint,vec3(0.)))||any(greaterThan(shadowPoint,vec3(1.))))return 1.;
  float bias=.00031+(.00017+penumbra*.0008)*(1.-sat(ndl));
  vec3 q=shadowPoint-vec3(0.,0.,bias);
  vec2 k=1.05/vec2(textureSize(shadowMap,0));
  if(material==M_face||material==M_skin){
    // The cheeks receive a much softer penumbra than polished jewellery.
    float blur=0.;
    float softness=.48/max(42.,penumbra*243.6);
    vec2 dir=vec2(.2673,0.);
    for(int i=0;i<16;i++){
      blur+=texture(shadowMap,q+vec3(dir*softness*sqrt(float(i)+.5),0.));
      dir=mat2(-.7374,.6755,-.6755,-.7374)*dir;
    }
    return .74+.26*blur/16.;
  }
  float pc=texture(shadowMap,q)*2.;
  pc+=texture(shadowMap,q+vec3(k.x,k.y*.45,0.));
  pc+=texture(shadowMap,q+vec3(-k.x,-k.y*.45,0.));
  pc+=texture(shadowMap,q+vec3(-k.x*.45,k.y,0.));
  pc+=texture(shadowMap,q+vec3(k.x*.45,-k.y,0.));
  return .48+.52*pc/6.;
}
vec3 eyeColor(){
  vec2 d=vec2(rest.x-aux.x*(duke?3.06:3.11),rest.y-176.7);
  float slope=duke?.0734:.0501;
  float upper=d.y-d.x*aux.x*slope-aux.y;
  float radius=(duke?.685:.729)*mix(1.,p_iris,.76);
  vec2 v=(d-vec2(.412*p_lookX,.089-.219*p_lookY))/radius;
  float r=length(v),a=atan(v.y,v.x);
  // Warm, translucent rim shading. The lacrimal reflection is anchored
  // to the inner lid while the pupil and catchlights follow the gaze.
  float corner=smoothstep(.625,1.711,abs(d.x));
  float sclera=(duke?.312:.253)+.429*corner+.463*smoothstep(-.356,.301,upper);
  vec3 white=mix(vec3(1.,.937,.916),vec3(.417,.222,.22),sclera);
  white+=vec3(-.011,.014,.053)*bell((d.x-.2)/1.18);
  white=mix(white,duke?vec3(.612,.325,.352):vec3(.835,.568,.506),.912*(1.-smoothstep(.083,.212,uv.x)));
  white+=vec3(.412,.338,.322)*blob(uv-vec2(.083,.318),vec2(.015,.097));
  vec3 hue=duke?vec3(.465,.054,.119):vec3(.137,.279,.766);
  vec3 rim=duke?vec3(.176,.028,.076):vec3(.048,.098,.207);
  vec3 crystal=mix(hue*.275,hue,1.-smoothstep(-.425,.196,v.y));
  crystal+=(duke?vec3(.157,.087,.144):vec3(.183,.247,.204))*blob(v-vec2(-.02,-.526),vec2(.792,.328));
  float fibres=sin(37.*a+sin(9.*r))+sin(16.*a+sin(5.*r));
  crystal*=1.+.052*fibres+.025*sin(77.*a+2.*r);
  crystal=mix(crystal,rim,smoothstep(.72,.997,r));
  crystal=mix(crystal,rim*.27,1.-smoothstep(.228,.334,r));
  crystal+=vec3(.163,.113,.151)*bell((r-.797)*18.)*smoothstep(-.14,.45,-v.y);
  float caustic=bell((r-.624-.035*sin(a*9.))/.116)*smoothstep(-.12,.51,-v.y);
  crystal+=(duke?vec3(.307,.064,.08):vec3(.117,.151,.235))*caustic*(.31+.211*fibres);
  // Break the radial spokes around the pupil into an irregular collarette.
  float scallop=.402+.038*sin(11.*a+r*4.)+.016*sin(27.*a);
  float petal=bell((r-scallop)/.068)*(1.-smoothstep(-.24,.48,v.y));
  crystal+=petal*(duke?vec3(.163,.052,.024):vec3(.052,.116,.189))*(.658+.208*fibres);
  crystal*=1.-.216*bell((r-.834)/.058)*smoothstep(.38,.969,abs(v.x));
  crystal+=(duke?vec3(.248,.071,.015):vec3(.21,.19,.097))*blob(v-vec2(.06,-.453),vec2(.497,.321));
  // Short reflected strokes break up the radial fibres under the pupil.
  float flecks=blob(v-vec2(.52,-.305),vec2(.186,.087))+.79*blob(v+vec2(.577,.268),vec2(.137,.096));
  crystal+=vec3(.173,.182,.294)*flecks+vec3(.207,.143,.146)*blob(v+vec2(.224,.558),vec2(.13,.081));
  crystal*=duke?vec3(.893,.924,.947):vec3(.982,.987,.966);
  vec3 color=mix(crystal,white,smoothstep(.882,1.048,r))*(1.-.41*smoothstep(.491,1.,uv.y));
  color=mix(color,duke?vec3(.307,.11,.157):vec3(.412,.178,.128),
    (.17+.218*corner)*(1.-smoothstep(0.,.208,uv.y)));
  // A soft reflected window and two tiny catchlights remain on the visible
  // cornea when the upper lid descends. The lens still tracks the gaze.
  color+=vec3(.137,.146,.175)*blob(v-vec2(-.21,.035),vec2(.232,.139));
  color+=vec3(.242,.237,.283)*blob(v-vec2(-.31,.042),vec2(.113,.038));
  float film=bell((uv.y-.078)/.038)*bell((uv.x-.443)/.257);
  color+=vec3(.224,.213,.193)*film*(.51+.49*sin(53.*uv.x+1.73*aux.x));
  color+=vec3(1.13,1.051,.989)*blob(v-vec2(-.202,.062),vec2(.081,.087));
  color+=vec3(.601,.711,.871)*blob(v-vec2(-.054,.13),vec2(.042,.038));
  color+=vec3(.471,.485,.563)*blob(v-vec2(.638,-.268),vec2(.137,.061));
  color+=vec3(.476,.427,.534)*blob(v-vec2(-.651,-.173),vec2(.086,.065));
  vec2 lightSpot=vec2((lamp.x-.5)*.927,-.084+.247*(.2-lamp.y));
  color+=lamp.z*mix(lampColor,vec3(1.),.537)*
    (.83*blob(v-lightSpot,vec2(.082,.067))+.135*blob(v-lightSpot,vec2(.237,.158)));
  return color;
}
vec3 mouth(){
  float t=uv.x,v=uv.y;
  vec3 line=duke?vec3(.208,.039,.062):vec3(.37,.121,.091);
  vec3 centre=duke?vec3(.291,.094,.113):vec3(.535,.207,.147);
  line=mix(line,centre,(1.-smoothstep(.35,.958,abs(t)))*(.82+.18*sq(2.*v-1.)));
  float depth=1.-smoothstep(.29,.89,abs(t));
  vec3 inside=mix(vec3(.222,.041,.07),vec3(.093,.019,.041),smoothstep(.08,.71,v));
  float arch=.13+.213*depth-.157*t*t+.022*sin(t*8.3);
  float tongue=depth*(1.-smoothstep(arch-.046,arch+.066,v))*smoothstep(.143,.679,p_mouth);
  inside=mix(inside,vec3(.508,.154,.183)+.063*bell((v-arch+.048)*10.),tongue);
  float strength=smoothstep(.024,.24,p_mouth)*(1.-smoothstep(.66,.99,abs(t)));
  // rest is the deformed head-local position for the aperture. Cut the
  // enamel at a fixed height on the maxilla so speech reveals it without
  // stretching the teeth along with the lips.
  float x=abs(rest.x);
  float seam=bell(x/.046)+bell((x-.812)/.057)+bell((x-1.438)/.049);
  float edge=170.958+.059*x*x+.02*seam+.033*smoothstep(.741,.925,x);
  float teeth=smoothstep(-.014,.024,rest.y-edge)*(1.-smoothstep(.91,1.,v));
  teeth*=smoothstep(.06,.22,p_mouth)*(1.-smoothstep(1.144,1.774,x));
  float enamel=.984-.147*x*x-.081*seam-.265*smoothstep(.734,.984,v);
  inside=mix(inside,vec3(.989,.906,.865)*enamel,teeth);
  return mix(line,inside,strength);
}
float jawHeight(vec3 p){
  return p.y-${jawLine.base}+(duke?${jawLine.duke}:${jawLine.prince})*(p.z-${jawLine.point});
}
vec3 complexion(vec3 skin){
  float side=sign(rest.x);
  float x=abs(rest.x),y=rest.y;
  float horiz=x-(duke?3.06:3.11);
  vec2 d=vec2(horiz,y-176.7);
  vec3 rouge=duke?vec3(.878,.352,.414):vec3(.988,.411,.408);
  float blush=.32*blob(d+vec2(-.08,1.67),vec2(1.9,.98))+.13*blob(vec2(x,y-173.54),vec2(1.1,.76));
  skin=mix(skin,rouge,p_blush*blush);
  vec3 lid=duke?vec3(.187,.045,.078):vec3(.386,.134,.075);
  float front=smoothstep(1.,5.5,rest.z);
  if(front>0.&&abs(d.y)<3.2){
    // Contact shadows ride the moving margins. The deeper orbital wash
    // remains in the socket when the lids meet or a brow lifts.
    float t=clamp(d.x/(duke?1.689:1.735),-1.,1.),arc=1.-t*t;
    float open=side<0.?p_eyeL:p_eyeR;
    float base=-.03+(duke?.124:.087)*t-.014*arc-.168*bell((t+1.)/.231)+.021*bell((t-.97)/.263);
    float closed=base+arc*(-.226+.41*smoothstep(.56,.94,p_smile));
    float top=base+pow(arc,.736-.123*bell((t+.835)/.217))*((duke?.349:.416)-.018*t+.032*sin(3.1*t)+.09*t*t-.051*bell((t-.672)/.349));
    float bottom=base-pow(arc,.93)*((duke?.318:.355)+.09*t)-.077*arc*bell((t+.739)/.227)+.026*arc*bell((t+.477)/.275)-.011*arc*bell((t-.03)/.38);
    float above=d.y-mix(closed,top,open),below=mix(closed,bottom,open)-d.y;
    float b=clamp(-.29*(side<0.?p_browL:p_browR)+p_browAngle*t*.25,-.47,.51);
    float socket=blob(d+vec2(1.548,-.219),vec2(.577,.743));
    float fold=blob(vec2(d.x-.219,above-.163),vec2(1.871,.252));
    float outer=blob(d-vec2(1.568,.013+.11*t),vec2(.738,.464));
    float arch=blob(vec2(d.x,d.y-(duke?.848:.953)-(duke?.142:.11)*d.x-.83*b),vec2(2.04,.395));
    float lower=blob(vec2(d.x-.373,below-.172),vec2(1.514,.241));
    float rimEdge=blob(vec2(d.x-.139,below-.381),vec2(1.201,.139));
    float k=front*(1.-smoothstep(2.36,3.2,abs(d.y)));
    vec3 warm=duke?vec3(.394,.148,.187):vec3(.657,.296,.191);
    skin=mix(skin,warm,k*(.301*lower+.229*socket+.232*arch+.261*outer));
    skin=mix(skin,lid,k*(.256*outer+.36*fold+(.068+.187*sat(open))*lower));
    float gleam=blob(vec2(d.x+.062,above-.221-.049*t),vec2(1.19,.064));
    // Small breaks in the light on the curved upper eyelid.
    gleam*=.563+.556*bell((d.x+.116)/.356)+.221*sin(26.2*d.x+1.82*sin(7.5*d.x))-.183*sin(39.1*d.x);
    skin+=k*(vec3(.075,.052,.048)*rimEdge+vec3(.244,.208,.185)*gleam*sat(open)+
        vec3(.117,.095,.088)*blob(vec2(d.x+.107,above-.398),vec2(1.231,.173)));
  }
  float alar=blob(vec2(x-1.015,y-172.808),vec2(.414,.144));
  float glabella=blob(vec2(x-.8,y-175.44),vec2(.46,1.49));
  float nasion=blob(vec2(x-.704,y-174.37),vec2(.33,1.33));
  float glint=blob(vec2(rest.x-.335,y-173.267),vec2(.127,.069));
  float ala=mix(x,(duke?10.607:10.56)-rest.z,.42);
  float arc=y-172.918+.873*sq(ala-1.079)+.066*(ala-1.079);
  float nostril=blob(vec2(ala-1.088,arc),vec2(.372,.086))*smoothstep(.437,.717,x);
  float alarEdge=blob(vec2(x-1.468+.978*sq(y-173.128),y-173.011),vec2(.085,.239));
  skin=mix(skin,lid,front*(.093*alar+.047*glabella+.036*nasion+.858*nostril+.071*alarEdge));
  skin+=vec3(.224,.177,.164)*front*glint;
  skin+=front*vec3(.067,.059,.055)*blob(vec2(x-1.334,y-173.21),vec2(.153,.282));
  skin+=vec3(.051,.048,.044)*front*blob(vec2(rest.x-.34,y-173.67),vec2(.338,.691));
  skin+=front*vec3(.047,.041,.039)*(.55*blob(d+vec2(.16,.795),vec2(1.4,.131))
        +.68*blob(vec2(x,y-174.5),vec2(.23,1.8)));
  // Pigment follows the resting vermilion, including an open smile.
  float arch=171.225+.131*bell((x-.547)/.329)-.064*x*x;
  float bow=blob(vec2(x,y-arch),vec2(1.374,.226));
  float cup=blob(vec2(x-.52,y-arch-.248),vec2(.57,.074));
  float curve=y-170.465-.11*x*x;
  float lip=blob(vec2(x,curve),vec2(1.238,.304));
  float base=blob(vec2(x,y-(duke?169.978:170.024)-.098*x*x),vec2(.854,.162));
  float gloss=blob(vec2(rest.x-.646,curve-.018),vec2(.153,.034))+
              .75*blob(vec2(rest.x-.912,curve-.002),vec2(.074,.032))+
              .69*blob(vec2(rest.x+.346,curve-.045),vec2(.126,.033))+
              .36*blob(vec2(rest.x-.17,curve-.034),vec2(.051,.023));
  skin=mix(skin,duke?vec3(.543,.178,.226):vec3(.77,.331,.256),front*(.179*bow+.133*lip));
  skin=mix(skin,lid,front*(duke?.152:.078)*base);
  skin+=front*vec3(.12,.103,.095)*(.32*cup+.32*lip+1.35*gloss);
  if(!duke)skin+=front*vec3(.052,.057,.05)*blob(vec2(x,y-170.36-.115*x*x),vec2(1.069,.53));
  float z=rest.z;
  float jaw=jawHeight(rest);
  float ramus=z-(duke?${jawLine.dukeBack}:${jawLine.princeBack})+.408*(y-170.19);
  float angle=min(jaw,ramus)-.178*sq(sat(1.-abs(jaw-ramus)/.712));
  float taper=smoothstep(.52,2.74,x)*smoothstep(0.,1.19,z+.31)*(1.-smoothstep(171.34,173.,y));
  float line=bell(angle/max(.066,fwidth(angle)*.895));
  skin=mix(skin,lid,taper*(.484*line+.129*bell((angle+.14)/.24)));
  // The shadow cast by the ear grows out of the angle of the jaw.
  float ear=blob(vec2(z+.56,y-174.015),vec2(1.11,2.42))*smoothstep(4.15,5.86,x);
  skin=mix(skin,lid,.379*ear);
  float cheek=blob(d-vec2(.704,-1.447),vec2(1.4,1.21));
  float lift=1.-sat(side<0.?p_eyeL:p_eyeR);
  float smile=sat(p_smile)*.166+lift*.069;
  skin=mix(skin,rouge,cheek*front*(.076+smile));
  skin+=front*cheek*(.033+.24*smile)*vec3(1.,.846,.812);
  float cornerLight=blob(d-vec2(-1.613,-.066),vec2(.168,.044));
  skin+=vec3(.183,.116,.109)*front*cornerLight;
  float grain=sin(71.7*rest.x+7.3*sin(9.21*y))*sin(79.5*y+.87*sin(75.*z));
  skin+=.008*grain*(1.-smoothstep(.016,.066,fwidth(y)))*smoothstep(168.,170.,y);
  if(p_tears>.001&&d.y<-.21&&front>.91){
    float f=mod(p_time*1.27+side*1.68,4.12);
    float delta=horiz-1.06-.09*d.y;
    float track=bell(delta/.063)*smoothstep(.21,.53,-d.y)*smoothstep(0.,.45,f+d.y);
    vec2 bead=vec2(delta,d.y+f);
    float alpha=blob(bead,vec2(.139,.237));
    skin=mix(skin,vec3(.77,.873,1.),p_tears*sat(track*.5+alpha));
    skin+=p_tears*(.39*blob(bead+vec2(.05,-.063),vec2(.067,.1))+.13*track);
  }
  return skin;
}
vec3 jewels(vec3 base,vec3 N,vec3 V,float facing){
  vec3 plane=normalize(cross(dFdx(world),dFdy(world)));
  vec3 R=reflect(-V,plane);
  float fleck=hash(floor(dot(plane,vec3(6.,8.,12.))*5.));
  float width=dot(R,right),height=dot(R,up);
  float cut=.65+.51*fleck+.28*height+.32*abs(width);
  float fire=pow(sat(dot(R,sun)),42.)+pow(sat(-width),24.);
  float glossy=.93*smoothstep(.69,.88,height)*(1.-smoothstep(.92,1.,height));
  return base*cut+.29*base*pow(1.-facing,2.)+(.13+.92*p_glint)*(fire+.88*glossy+.08*pow(1.-facing,2.))+N*.008;
}
vec3 metals(vec3 base,vec3 N,vec3 V,float lit,float facing){
  vec3 R=reflect(-V,N);
  float a=dot(R,up),b=dot(R,right);
  float horizon=.95*bell((a-.27)/.113)+.59*bell((a+.67)/.18);
  float window=.68*bell((b-.49)/.18)+.47*bell((b+.78)/.122);
  float glint=pow(sat(dot(R,sun)),42.)*1.1;
  vec3 metal=base*(.463+.19*a+.24*lit+.19*abs(b)+.09*pow(1.-facing,4.));
  metal+=mix(base,vec3(1.),.44)*(.192+.279*p_glint)*(horizon+glint+window)*(.69+.31*lit);
  return metal;
}
vec3 locks(vec3 base,vec3 N,vec3 V,float lambert,float facing,float light){
  float u=uv.x,t=uv.y;
  float seed=aux.x;
  if(material==M_strand){
    return base*(.72+.275*lambert)*(.76+.24*light)+vec3(.152,.141,.133)*smoothstep(.28,.94,dot(N,up));
  }
  float strand=u+.039*sin(t*5.7+seed*11.)+.019*sin(t*8.+u*13.+seed*10.)+.018*t+seed*4.;
  float strandNoise=fibers(strand);
  float micro=fibers(strand*2.+seed);
  float taper=smoothstep(.17,.78,t);
  float streaks=fibers((u+.018*sin(t*6.+seed*3.)+.028*t)*5.);
  strandNoise+=.384*streaks*(.36+.64*taper);
  float band=dot(N,up)+strandNoise*.052+.139*sin(rest.y*1.11+rest.x*.37+seed*3.79);
  float sheen=bell((t-.41-.064*sin(23.*seed+8.*u))/.176);
  float gleam=bell((band-.48)/.211)*(.4+.6*light);
  vec3 slope=dFdx(world)*dFdy(u)-dFdy(world)*dFdx(u);
  vec3 fibre=slope*inversesqrt(max(dot(slope,slope),1e-13));
  float silken=bell((abs(dot(fibre,normalize(sun+V)))-.123+.07*strandNoise)/.196);
  float tone=.56+.409*lambert+.064*dot(N,right);
  vec3 gloss=duke?vec3(.199,.161,.256):vec3(.351,.281,.254);
  vec3 c=base*(tone+strandNoise*.17+micro*.092)*(.498+.502*light);
  float threads=(.61+strandNoise*.59+micro*.43);
  c+=gloss*(.024+.571*gleam+.527*silken*lambert*light+.284*pow(sat(dot(reflect(-V,N),sun)),22.))*threads;
  // Broken, curved highlights across a group of hairs, with shorter
  // individual strokes. Both bands stay attached to the moving locks.
  float wave=.053*sin(11.8*u+seed*5.9)+.019*sin(34.*u+seed*8.);
  float strip=bell((t-.438-.231*seed-wave-strandNoise*.033)/.064);
  float crest=bell((abs(dot(fibre,normalize(V+.54*sun)))-.14+.055*strandNoise)/.148);
  float chalk=smoothstep(-.094,.439,streaks+.28*micro);
  c+=gloss*(.197+.905*chalk)*(.446*strip+.31*crest)*(.33+.67*light);
  float brush=bell((t-.631+.099*sin(19.*seed+7.*u)+.048*strandNoise)/.099);
  c+=gloss*brush*smoothstep(.061,.683,strandNoise+.21*micro)*(.41+.59*light)*.5;
  float contour=(1.-smoothstep(.02,.145,min(u,1.-u)))*smoothstep(.0,.19,t);
  c*=1.-.115*contour;
  if(duke){
    c*=vec3(.837,.813,.83);
    c+=vec3(.049,.041,.079)*sheen*light*(.62+.66*streaks);
    c+=vec3(.163,.268,.533)*pow(sat(dot(N,-right)),4.)*(.701+.44*streaks)*smoothstep(.14,.69,t);
  }
  else{
    c*=vec3(1.053,.969,.953);
    c=mix(c,c*vec3(.993,.797,.733),.42*(1.-lambert));
    c+=vec3(.079,.064,.061)*sheen*smoothstep(.07,.89,facing);
  }
  float thin=smoothstep(.55,.94,abs(strandNoise))*.078;
  c+=mix(gloss,vec3(.624,.683,.925),float(duke)*.56)*(thin+.072*pow(1.-facing,3.))*light;
  return c;
}
// Project the view-space reflection into the current set. Softer surfaces
// sample a lower mip so the picture reads as light, not a visible decal.
vec3 studio(vec3 c,vec3 N,vec3 V,float facing,float light,float key){
  bool jewel=material==M_jewel,metal=material==M_metal;
  bool hair=material==M_hair||material==M_strand;
  bool skin=material==M_face||material==M_skin;
  bool ice=studioTone<0.;
  vec3 R=reflect(-V,N);
  vec2 at=vec2(dot(R,right),-dot(R,up));
  vec3 env=textureLod(studioMap,vec2(.5)+at*vec2(.487,.459),jewel?.1:metal?1.1:hair?3.9:5.3).rgb;
  vec3 sky=ice?vec3(.41,.623,1.):vec3(1.,.724,.432);
  vec3 bounce=ice?vec3(.714,.817,1.02):vec3(.989,.823,.786);
  float high=dot(N,up),side=dot(N,right);
  float penumbra=1.-key*light;
  float left=smoothstep(.03,.95,-side+.46*high);
  float rim=pow(1.-facing,1.74)*(.39+.61*left)*smoothstep(-1.,-.02,high);
  float grazing=smoothstep(.37,.89,-side+.38*high);
  if(jewel||metal){
    vec3 reflection=env*(.588+1.29*env);
    c*=.8+.11*light;
    c+=reflection*(jewel?.47:.295)*(vec3(.41)+c*.69);
    c+=rim*sky*.34;
  }else if(skin){
    c*=mix(vec3(1.),bounce,.343*penumbra+.103*(1.-high));
    c+=vec3(1.,.442,.294)*.064*penumbra*(1.-facing);
    c+=rim*sky*.21+grazing*.051*env;
  }else if(hair||material==M_fur){
    float fibre=pow(sat(1.-facing),.79);
    c*=mix(vec3(.927),bounce,.28*penumbra);
    c+=sky*(.378*rim+.144*grazing*fibre)*(.67+.33*light);
    c+=env*(.044+(.14+.121*fibre)*grazing);
  }else if(material!=M_eye&&material!=M_eyelid&&material!=M_mouth&&material!=M_brow){
    c*=mix(vec3(.991),bounce,.24+.43*penumbra);
    c+=rim*sky*.264+env*(.026+.093*grazing+.031*high);
  }
  // Preserve the separation between threads and highlights in pale fabrics.
  vec3 top=max(c-.85,vec3(0.));
  return c-top+top/(1.+top*5.75);
}
// A moving light catches the tangent of the hair, the cut planes of
// the stones and the stitching of the coat. Each reacts to the camera.
vec3 illuminate(vec3 c,vec3 N,vec3 V,float facing,float light){
  if(lamp.z<=0.||material==M_eye||material==M_mouth||material==M_eyelid||material==M_brow)return c;
  vec3 back=cross(right,up);
  vec3 ray=normalize(right*((lamp.x-.5)*2.55)+up*((.53-lamp.y)*1.47)-back*.469);
  vec3 bounce=normalize(-right*1.51*(lamp.x-.5)+up*.42+back*.17);
  float ndl=dot(N,ray),secondary=sat(dot(N,bounce));
  float fresnel=pow(1.-facing,1.64);
  float rim=smoothstep(-.174,.636,ndl)*(.193+.807*fresnel);
  float soft=smoothstep(-.563,.637,ndl);
  float glossy=sat(dot(N,normalize(V+ray)));
  float opposite=secondary*(.091+.909*fresnel);
  vec3 hot=mix(lampColor,vec3(1.),.389);
  vec3 radiance=vec3(0.);
  if(material==M_face||material==M_skin){
    float edge=pow(1.-facing,2.46);
    float vitality=smoothstep(167.5,173.,rest.y);
    radiance=hot*(.624*rim*edge+.041*soft+.09*pow(glossy,29.)*vitality)
        +fillColor*(.102*opposite+.024*secondary);
    radiance+=vec3(1.,.359,.197)*edge*rim*.154;
    c*=1.-.046*lamp.z*(1.-soft);
  }else if(material==M_hair||material==M_strand||material==M_fur){
    float fibre=fibers(uv.x+.049*uv.y+.131*aux.x);
    float satin=pow(glossy,7.)*(.654+.317*fibre);
    float stripe=bell((dot(N,up)-.51+.062*fibre)*8.33);
    float lightBand=pow(glossy,51.)*(1.+.42*fibre);
    float edgeRim=pow(rim,1.51);
    radiance=lampColor*(edgeRim*(1.346+.501*fibre)+.205*satin+.123*stripe*soft)
        +fillColor*(.213*opposite+.044*secondary*stripe);
    radiance+=hot*(.443*lightBand+.145*edgeRim*fresnel);
    if(material==M_fur)radiance*=.689;
  }else if(material==M_jewel||material==M_metal){
    vec3 cut=normalize(cross(dFdx(world),dFdy(world)));
    float spark=abs(dot(cut,normalize(V+ray)));
    float beam=pow(spark,53.)+.413*pow(glossy,14.);
    float strength=material==M_jewel?.66+.597*p_glint:.91;
    float facet=bell((dot(cut,right)-.343*sin(p_time*1.93+world.y*.06))*13.);
    float sweep=pow(glossy,85.)+.74*facet*pow(soft,2.);
    radiance=strength*(hot*(beam*1.74+.685*rim+.061*soft+sweep)+.205*fillColor*opposite);
  }else{
    float width=material==M_silk?12.:6.;
    radiance=lampColor*(.478*rim+.101*pow(glossy,width)+.024*soft)+fillColor*.113*opposite;
  }
  radiance*=lamp.z*(.769+.231*light);
  // Compress only the light contribution, preserving the painted albedo.
  return c+(1.-min(c,vec3(1.)))*(1.-exp(-radiance*1.83));
}
void main(){
  if(outline>0.){
    vec3 ink=duke?vec3(.281,.119,.145):vec3(.537,.241,.143);
    float fade=1.-smoothstep(169.2,173.1,rest.y);
    float bridge=blob(vec2(rest.y-174.43,rest.x),vec2(1.925,1.452));
    ink=mix(ink,duke?vec3(.742,.522,.54):vec3(.91,.612,.487),.764*bridge);
    float oral=blob(vec2(rest.y-171.33,rest.x),vec2(.922,2.078))*smoothstep(6.,8.,rest.z);
    ink=mix(ink,duke?vec3(.676,.365,.37):vec3(.885,.522,.442),.669*oral);
    outColor=vec4(ink*(.891+.183*fade)*lighting,1.);
    return;
  }
  vec4 tex=texture(atlas,uv);
  if(tex.a<.45)discard;
  if(wire){outColor=vec4(.026,.225,.194,.265);return;}
  vec3 N=normalize(n),V=normalize(eye-world);
  N=dot(V,N)<0.?-N:N;
  float facing=sat(dot(V,N));
  float ndl=dot(N,sun);
  float bounce=dot(N,up);
  float light=sunlight(ndl);
  float lambert=smoothstep(-.58,.78,ndl);
  float spec=sat(dot(reflect(-V,N),sun));
  float rim=pow(1.-facing,2.9)*(.34+.66*abs(dot(N,right)));
  vec3 edge=duke?vec3(.415,.56,.91):vec3(1.,.78,.60);
  vec3 base=paint*tex.rgb;
  vec3 c=base;
  if(material==M_face||material==M_skin){
    if(material==M_face){
      vec3 cheek=texture(atlas,aux.zw,-.34).rgb;
      tex=texture(atlas,uv,-.375);
      c=complexion(mix(mix(paint,cheek,aux.y),tex.rgb,aux.x));
    }
    // The neck and the underside of the chin share a single occlusion
    // field in bind space. It crosses the two sets of vertices smoothly.
    float jaw=jawHeight(rest);
    float throat=(1.-smoothstep(-.81,.047,jaw))*smoothstep(163.29,167.13,rest.y);
    float under=(1.-smoothstep(167.08,169.021,rest.y))*smoothstep(-.69,3.24,rest.z);
    c=mix(c,duke?vec3(.286,.068,.112):vec3(.462,.184,.089),.25*throat*under);
    float shadeFace=.51*lambert+.49*facing;
    c*=mix(vec3(.806,.718,.747),vec3(1.032,1.019,1.011),shadeFace);
    c*=mix(vec3(.869,.785,.787),vec3(1.),light);
    float plane=blob(vec2(abs(rest.x)-3.7,rest.y-174.57),vec2(2.,2.1));
    c+=vec3(1.,.9,.8)*(.029*pow(spec,22.)+.014*pow(spec,7.))*(1.-.69*plane);
    c+=edge*rim*.108;
    float silhouette=facing*facing;
    float line=1.-smoothstep(.041,1.263,silhouette/max(.00027,fwidth(silhouette)));
    float interior=blob(vec2(abs(rest.x)-2.729,rest.y-172.531),vec2(1.8,2.96))*smoothstep(4.1,6.3,rest.z);
    float glaze=bell((facing-.213)/.132)*smoothstep(166.5,170.,rest.y)*(1.-.972*interior);
    c+=glaze*(duke?vec3(.094,.091,.123):vec3(.106,.082,.072));
    if(!duke&&material==M_face){
      // Reflected warm light from the collar follows the turning chin.
      float bounceLight=smoothstep(5.6,6.911,rest.z)*bell((rest.y-169.334)/1.385);
      c+=vec3(.165,.154,.139)*bounceLight*bell((facing-.195)/.215);
    }
    c=mix(c,duke?vec3(.26,.084,.146):vec3(.497,.214,.134),.413*line*(1.-.92*blob(vec2(abs(rest.x)-1.29,rest.y-171.05),vec2(1.13,.98))));
  }else if(material==M_eye){
    c=eyeColor();
  }else if(material==M_eyelid||material==M_brow||material==M_mouth){
    c*=.90+.10*lambert;
    if(material==M_brow)c*=.973+.118*fibers(uv.x*1.22-uv.y*(.068+.194*uv.x));
    if(material==M_mouth)c=mouth();
  }else if(material==M_metal){
    c=metals(base,N,V,light,facing);
  }else if(material==M_jewel){
    c=jewels(base,N,V,facing);
  }else if(material==M_hair||material==M_strand){
    c=locks(base,N,V,lambert,facing,light);
    c+=rim*edge*(material==M_strand?.083:.128+.29*smoothstep(-.4,.7,bounce))*(.65+.35*light);
  }else{
    if(material==M_lace)light=mix(light,1.,.42);
    float diffuse=.69+.307*lambert+.028*bounce;
    float satin=material==M_velvet?.043:material==M_leather?.19:material==M_lace?.064:.10;
    c*=diffuse*(.57+.43*light);
    c+=satin*pow(spec,material==M_leather?34.:15.)*light;
    if(material==M_fur){
      float hair=fibers(uv.x*1.24+.054*sin(uv.y*7.)+uv.y*.072);
      c*=.93+.24*hair;
      c+=edge*(.07+.127*rim)*smoothstep(-.15,.78,bounce)*light;
    }
    c+=edge*rim*(material==M_velvet?.22:.164)*(.68+.32*light);
    c*=1.-.19*(1.-smoothstep(.0,.105,facing));
  }
  c*=lighting;
  if(studioTone!=0.)c=studio(c,N,V,facing,light,lambert);
  c=illuminate(c,N,V,facing,light);
  float coverage=material==M_brow?aux.z:1.;
  outColor=vec4(clamp(c,0.,1.)*coverage,coverage);
}`;
