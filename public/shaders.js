// Each tile has its own mesh. Parameters are shared by the skin and the facial shader.
export const channels = ('time yaw pitch roll lookX lookY browL browR browAngle smile bodyX bodyY twist '+
 'armL armR wristL wristR stepL stepR sway cape hair jewel eyeL eyeR iris mouth blush tears bow salute '+
 'kneeL kneeR jump wind breath chain fringe lockL lockR earring brooch fluff footL footR glint '+
 'shoulderL shoulderR chainL chainR jewelL jewelR').split(' ');
const common = `#version 300 es
precision highp float;
precision highp int;
uniform vec4 rect;
uniform int part;
uniform bool duke;
uniform float values[${channels.length}];
${channels.map((name,i)=>'#define p_'+name+' values['+i+']').join('\n')}
float sat(float a){return clamp(a,0.,1.);}
float bell(float a){return exp(-a*a);}
float blob(vec2 d,vec2 r){vec2 s=d/r; return exp(-dot(s,s));}
vec2 spin(vec2 a,float theta){float s=sin(theta),c=cos(theta);return mat2(c,s,-s,c)*a;}
`;
export const vert=common+`
layout(location=0) in vec2 coord;
uniform vec4 camera; // pixels per model unit, center X, top, reference X
uniform vec2 screen;
uniform vec4 origin;
uniform vec4 elbow;
uniform vec3 ear;
out vec2 uv;
out vec2 local;
out float opacity;
out vec2 underJaw;
uniform vec4 skull;
uniform vec3 links;
vec2 head(vec2 a){
  vec2 q=a;
  if(part==10){
    float tip=smoothstep(226.,324.,a.y);
    float wave=sin(3.1*p_time+.055*a.x-.023*a.y);
    q.x+=tip*(7.*p_fringe+1.6*p_hair+2.7*p_wind+wave*(.63+1.45*p_wind)+1.3*p_yaw);
    q.y+=tip*(1.2*p_fringe+wave*.62-1.4*p_wind);
  }else if(part==7){
    float len=max(0.,a.y-links.z);
    q=ear.xy+spin(a-ear.xy-vec2(0.,len),links.x)+spin(vec2(0.,len),links.y);
  }else{
    float delta=a.x-origin.z,dx=abs(delta);
    float lock=delta<0.?p_lockL:p_lockR;
    float phase=delta*.049+a.y*.018;
    float flutter=sin(p_time*3.2+phase)*.7+sin(p_time*5.2+phase*.6)*.3;
    // Ease displacement to exactly zero before the brow, cheek and ear.
    float crown=1.-smoothstep(115.,212.,a.y);
    float edge=smoothstep(134.,180.,dx)*(1.-smoothstep(240.,314.,a.y));
    float loose=.47*crown+.81*edge;
    float front=bell(delta/85.)*smoothstep(46.,146.,a.y)*(1.-smoothstep(164.,217.,a.y));
    q.x+=loose*(11.*lock+7.*p_hair+flutter*(2.6+4.8*p_wind)+p_wind*11.-p_yaw*4.);
    q.y+=loose*(2.8*flutter+2.*p_hair-4.*p_wind-3.*p_pitch);
    q+=front*p_fringe*vec2(6.,2.5);
  }
  return skull.zw+mat2(skull.x,skull.y,-skull.y,skull.x)*q;
}
vec2 leg(vec2 q,bool right){
  float s=right?1.:-1.;
  float lift=right?p_kneeR:p_kneeL, stepF=right?p_stepR:p_stepL;
  float foot=right?p_footR:p_footL;
  float hip=smoothstep(824.,1180.,q.y), shin=smoothstep(1160.,1650.,q.y);
  float cx=duke?(right?551.:339.):(right?517.:334.);
  float knee=bell((q.y-1160.)/200.)*hip;
  vec2 v=q;
  v.x+=(q.x-cx)*(stepF*.124*hip+.145*knee*lift);
  v+=hip*vec2(s*(stepF*37.+lift*20.),stepF*33.);
  v.y-=lift*(knee*48.+shin*109.);
  v.x+=s*lift*knee*12.;
  vec2 ankle=vec2(cx,1615.);
  v+=shin*(spin(q-ankle,s*(-.25*foot-.17*lift))-q+ankle);
  return v;
}
vec2 arm(vec2 q,bool right){
  float s=right?1.:-1., wrist=right?p_wristR:p_wristL;
  float angle=right?p_armR:p_armL;
  float bend=right?0.:p_salute;
  vec2 v=q;
  if(part==8){
    vec2 center=duke?vec2(102.,192.):vec2(128.,190.);
    vec2 d=(q-center)*vec2(.373,.377);
    d.y*=.91;
    d.x*=1.-.095*sin(bend*3.14159);
    d+=smoothstep(190.,270.,d.x)*(spin(d-vec2(218.,0.),.16*wrist+.08*sin(3.*bend))-d+vec2(218.,0.));
    v=elbow.xy+spin(d,1.63-2.29*bend);
    opacity=smoothstep(.01,.13,bend);
  }else{
    float hand=smoothstep(791.,843.,q.y);
    v+=hand*(spin(q-elbow.zw,wrist*.46)-q+elbow.zw);
    float joint=smoothstep(elbow.y-9.,elbow.y+38.,q.y);
    v=elbow.xy+spin(v-elbow.xy,(-s*(angle*.35+max(angle,0.)*.28)-2.29*bend)*joint);
    opacity=1.-smoothstep(.01,.13,bend);
  }
  v.x+=s*angle*40.+bend*15.;
  v.y-=abs(angle)*10.+bend*22.;
  return v;
}
vec2 torso(vec2 q){
  float y=q.y, side=sign(q.x-440.), x=abs(q.x-440.);
  float s=side<0.?p_shoulderL:p_shoulderR;
  float capeWeight=smoothstep(115.,246.,x)*smoothstep(269.,1000.,y);
  float skirt=smoothstep(600.,1430.,y);
  float angle=side<0.?p_armL:p_armR;
  float armWeight;
  if(part==1){
    float centerX=duke?(side<0.?277.:612.):(side<0.?230.:609.);
    armWeight=blob(q-vec2(centerX,604.),vec2(63.,152.));
    float salute=side<0.?p_salute:0.;
    q.x+=armWeight*(side*angle*40.+salute*15.);
    q.y-=armWeight*(abs(angle)*10.+salute*22.);
    float fur=smoothstep(125.,220.,x)*bell((y-(duke?303.:363.))/99.);
    q.x+=fur*(p_fluff*(7.+3.*sin(y*.079))+p_wind*10.);
    q.y+=fur*(p_fluff*side*4.+sin(q.x*.075+p_time*3.)*(1.+p_wind*3.));
    float chainWeight=blob(q-(duke?vec2(444.,398.):vec2(435.,447.)),vec2(119.,71.));
    float strand=side<0.?p_chainL:p_chainR;
    float attachment=smoothstep(0.,65.,x)*(1.-smoothstep(75.,145.,x));
    q.y+=strand*12.*attachment*chainWeight;
    q.x+=p_chain*15.*chainWeight;
    q.y+=chainWeight*(7.*p_chain*sin(q.x*.041)+3.*sin(p_time*2.3+q.x*.042));
    vec2 center=duke?vec2(446.,302.):vec2(434.,269.);
    float brooch=blob(q-center,vec2(42.,61.));
    q+=brooch*vec2(8.*p_brooch,p_brooch*3.);
    for(int i=0;i<3;i++){
      vec2 base=i==0?center+vec2(0.,22.):(duke?vec2(i==1?329.:557.,362.):(i==1?vec2(262.,420.):vec2(563.,312.)));
      float weight=blob(q-base-vec2(0.,25.),vec2(15.,48.));
      q.x+=weight*(q.y-base.y)*(.25*p_jewel+.31*(i==1?p_jewelL:i==2?p_jewelR:0.)+.045*sin(p_time*3.1+float(i)*2.));
    }
  }
  if(part<=1){
    float ripple=sin(y*.013-p_time*3.+side)+.5*sin(y*.025-p_time*5.+q.x*.023);
    q.x+=capeWeight*(skirt*(67.*p_cape+52.*p_wind)+ripple*(5.+14.*p_wind));
    q.y+=capeWeight*skirt*(p_cape*10.*side+10.*ripple*p_wind-15.*p_wind);
  }
  float shoulders=bell((y-335.)/144.)*smoothstep(60.,172.,x);
  q.y+=s*27.*shoulders;
  return q;
}
void main(){
  uv=coord;local=rect.xy+coord*rect.zw;
  opacity=1.;
  vec2 q=local;
  if(part==6||part==7||part==10) q=head(q);
  else {
    if(part==9)q=origin.xy+vec2(q.x-origin.z,q.y)*origin.w;
    if(part==2||part==3) q=leg(q,part==3);
    if(part==4||part==5||part==8) q=arm(q,part==5);
    if(part==0||part==1) q=torso(q);
    float y=q.y, x=q.x-440.;
    float chest=1.-smoothstep(330.,810.,y), body=1.-smoothstep(755.,1640.,y);
    float lean=1.-smoothstep(30.,812.,y);
    float depth=1.-smoothstep(80.,328.,abs(x));
    q.x+=chest*(p_twist*(38.*depth-8.)-x*.095*p_twist*p_twist);
    q.x+=p_bodyX*(745.-y)*.123*body;
    q.y+=p_bodyX*x*.102*chest+p_twist*.023*x*chest;
    q.y+=p_bow*lean*(137.+.016*x);
    q.x+=x*chest*(.042*p_bow+.012*p_breath);
    q.y+=p_bodyY*body*48.-p_breath*chest*6.-p_jump*161.;
    q.x+=p_sway*89.*(.48+.52*body);
  }
  underJaw=mat2(skull.x,-skull.y,skull.y,skull.x)*(q-skull.zw)/dot(skull.xy,skull.xy);
  vec2 pos=vec2(camera.y,camera.z)+(q-vec2(camera.w,0.))*camera.x;
  gl_Position=vec4(pos/screen*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}`;

export const frag=common+`
in vec2 uv;
in vec2 local;
in float opacity;
in vec2 underJaw;
out vec4 color;
uniform sampler2D tex;
uniform sampler2D detail;
uniform int disabled;
bool off(int n){return (disabled&(1<<n))!=0;}
uniform vec3 eyes;
uniform vec3 lip;
uniform bool wire;
vec4 straight(vec4 c){return vec4(c.rgb/max(c.a,.001),c.a);}
vec4 pixel(vec2 at){return straight(texture(tex,(at-rect.xy)/rect.zw));}
// Animate the aperture over the irises. The lashes translate along the
// lid curve, so closing an eye never scales the iris or folds the eyebrow.
vec3 eyePaint(vec2 center,vec2 d,float side,vec3 original){
  float outer=side*d.x;
  float opening=side<0.?p_eyeL:p_eyeR;
  float u=outer/(duke?28.7:30.);
  float arc=sat(1.-u*u);
  float mid=(duke?.45:1.)-(duke?.16:.104)*outer;
  float upper=mid-(duke?6.25:6.4)*arc;
  float lower=mid+6.15*arc;
  float happy=smoothstep(.57,.92,p_smile);
  float closed=.66*mid+mix(6.25,-4.7,happy)*arc*(1.-.21*u);
  float lid=mix(closed,upper,opening);
  float bottom=mix(closed,lower,min(1.,opening));
  float line=d.y-lid;
  float sides=1.-smoothstep(27.,37.,abs(outer));
  float width=1.-smoothstep(14.,21.,abs(d.y-mid));
  float cover=sides*width;
  if(cover<.001)return original;

  float rise=lid-upper;
  float nearLid=smoothstep(-15.,-6.,d.y-upper);
  vec3 upperColor=pixel(center+vec2(d.x,d.y-rise*nearLid)).rgb;
  vec3 lowerColor=pixel(center+vec2(d.x,d.y-(bottom-lower)*(1.-smoothstep(0.,13.,d.y-bottom)))).rgb;

  // Sample between the painted lid margins. New sclera is revealed as the
  // pupil moves, without stretching its highlight across the eyelid.
  float iris=clamp(1.+(p_iris-1.)*.72,.75,1.25);
  vec2 gaze=vec2(6.4*p_lookX,1.75*p_lookY);
  vec2 src=(d-gaze)/iris;
  float horizontal=1.-smoothstep(18.,27.,abs(d.x));
  float aperture=smoothstep(-.35,1.55,line)*smoothstep(-.35,1.55,bottom-d.y);
  float inner=side*src.x;
  float sourceArc=sat(1.-inner*inner/(duke?825.:900.));
  float sourceMid=(duke?.45:1.)-(duke?.16:.104)*inner;
  src.y=clamp(src.y,sourceMid-5.52*sourceArc,sourceMid+5.23*sourceArc);
  vec3 irisColor=pixel(center+mix(d,src,horizontal)).rgb;
  vec3 c=mix(upperColor,lowerColor,smoothstep(-.55,.55,line));
  c=mix(c,irisColor,aperture);
  // A soft crease and tapered outer corner replace the visible sclera at closure.
  float shut=1.-smoothstep(.095,.39,opening);
  if(shut>.001){
    vec3 skin=pixel(center+vec2(d.x*.81,23.-outer*.069)).rgb;
    vec3 warmth=duke?vec3(.35,.081,.11):vec3(.51,.15,.103);
    float fold=line+5.+4.6*arc;
    float shadow=.21*bell((line+3.)/8.)+.19*bell((line+1.)/2.7);
    skin=mix(skin,warmth,(shadow+.18*bell(fold/1.1)+.075*bell((line-4.)/3.3))*arc);
    float wing=smoothstep(6.,30.,outer);
    float tip=smoothstep(22.,36.,outer);
    float curve=line+tip*3.55;
    float ink=(.18+1.17*arc+1.61*wing)*(1.-smoothstep(24.,36.,abs(outer)));
    float lash=1.-smoothstep(ink-.8,ink+.85,abs(curve));
    vec3 liner=duke?vec3(.104,.042,.065):vec3(.224,.092,.065);
    skin=mix(skin,liner,lash*(.72+.28*wing));
    for(int i=0;i<6;i++){
      float k=float(i);
      float base=10.+3.38*k;
      float along=(outer-base)/(2.7+.55*k);
      float stroke=abs(curve-1.-along*(2.9-.18*k));
      float hair=(1.-smoothstep(.04,1.,stroke))*smoothstep(-.1,.16,along)*(1.-smoothstep(.13,1.,along));
      skin=mix(skin,liner,hair*.85);
    }
    float fade=1.-smoothstep(9.,19.,abs(d.y-mid));
    c=mix(c,skin,shut*fade);
  }
  // At rest, sample the painted eye itself, including its fine lash detail.
  float activeEye=sat(6.*abs(1.-opening)+abs(p_lookX)+abs(p_lookY)+4.*abs(1.-iris));
  return mix(original,c,cover*activeEye);
}
vec4 face(vec2 pt){
  float s=pt.x<510.?-1.:1.;
  vec2 center=vec2(s<0.?eyes.x:eyes.y,eyes.z);
  vec2 d=pt-center;
  vec2 q=pt;
  float outer=s*d.x;
  float browLine=(duke?-21.:-23.)-.19*outer;
  float brow=(1.-smoothstep(23.,42.,abs(d.x)))*(1.-smoothstep(3.,14.,abs(d.y-browLine)));
  float tilt=(s<0.?p_browL:p_browR)*4.7-.198*outer*p_browAngle;
  q.y-=brow*clamp(tilt,-6.4,6.4);
  if(disabled!=0){
    if(abs(d.x)<35.&&abs(d.y)<13.&&off(s<0.?0:1))discard;
    if(abs(d.x)<38.&&abs(d.y-browLine)<8.&&off(s<0.?2:3))discard;
    if(abs(pt.x-lip.x)<50.&&abs(pt.y-lip.y)<21.&&off(4))discard;
    if(pt.y<177.&&off(5))discard;
  }
  vec2 l=pt-lip.xy;
  float dist=abs(l.x)/(lip.z*(1.+.054*p_smile));
  float ends=1.-smoothstep(.91,1.27,dist);
  float lipMask=ends*(1.-smoothstep(7.,30.,abs(l.y)));
  float arch=(min(1.,dist*dist)*8.6-1.8)*p_smile;
  float gap=p_mouth*8.45*pow(sat(1.-dist*dist),1.32);
  float seam=duke?(-1.45+2.55*dist*dist):(.95-2.4*dist*dist);
  float line=l.y+arch-seam-.40*gap;
  float push=clamp(line,-gap,gap)+.40*gap;
  q.y+=(arch-push)*lipMask;
  q.x-=p_smile*.054*l.x*lipMask;
  vec4 c=pixel(q);
  if(abs(d.x)<38.&&abs(d.y)<28.)c.rgb=eyePaint(center,d,s,c.rgb);
  if(gap>.01&&abs(line)<gap+.6){
    float t=sat(.5+.5*line/max(gap,.1));
    vec3 inner=mix(vec3(.242,.068,.095),vec3(.733,.303,.33),smoothstep(.45,1.04,t));
    float teeth=(1.-smoothstep(.112,.26,t))*smoothstep(3.,6.,gap);
    inner=mix(inner,vec3(.979,.861,.81),teeth*.86);
    inner*=.76+.24*smoothstep(0.,2.2,gap-abs(line));
    c.rgb=mix(c.rgb,inner,smoothstep(-.46,.82,gap-abs(line))*smoothstep(.0,.85,gap));
  }
  float cheek=blob(d-vec2(s*2.,37.),vec2(34.,18.));
  float bridge=blob(pt-vec2(lip.x,duke?332.:340.),vec2(21.,13.));
  float blush=p_blush*(.33*cheek+.13*bridge)*smoothstep(.32,.72,c.r);
  c.rgb=mix(c.rgb,duke?vec3(.92,.359,.409):vec3(.99,.398,.412),blush);
  if(p_tears>.01 && d.y>6.){
    float y=mod(p_time*24.+s*32.,80.);
    float off=outer-19.+d.y*.056;
    float trail=bell(off/1.45)*smoothstep(6.,12.,d.y)*smoothstep(0.,9.,y-d.y);
    float drop=blob(vec2(off,d.y-y),vec2(3.4,5.3));
    c.rgb=mix(c.rgb,vec3(.75,.86,1.),sat(.51*trail+drop)*p_tears);
    c.rgb+=p_tears*(.42*blob(vec2(off+1.,d.y-y+1.),vec2(1.4,2.5))+.16*trail);
  }
  return c;
}
void main(){
  vec4 c=part==6?face(local):straight(texture(tex,uv));
  if(part==9){
    float x=abs(underJaw.x-(duke?519.:512.));
    float edge=underJaw.y-(duke?452.:466.)+max(0.,sqrt(x*x+260.)-20.)*1.02;
    float shade=(1.-smoothstep(-6.,34.,edge))*(1.-smoothstep(duke?422.:438.,duke?459.:472.,local.y));
    c.rgb*=1.-vec3(.21,.27,.26)*shade;
  }
  if(part==1){
    vec2 root=duke?vec2(446.,302.):vec2(434.,269.);
    vec2 delta=local-root;
    vec2 pos=delta/(duke?vec2(.46,.457):vec2(.445,.439))+(duke?vec2(523.,630.):vec2(516.,605.));
    float area=(1.-smoothstep(137.,191.,abs(delta.x)))*smoothstep(duke?218.:207.,duke?238.:225.,local.y)*(1.-smoothstep(478.,535.,local.y));
    if(area>.001){
      vec4 sharp=straight(texture(detail,pos/vec2(1024.,1536.)));
      c.rgb=mix(c.rgb,sharp.rgb,area*sharp.a);
    }
    if(disabled!=0){
      if(off(6)&&length(delta/vec2(34.,45.))<1.)discard;
      if(off(7)&&abs(delta.x)<12.&&delta.y>28.&&delta.y<74.)discard;
      if(off(8)&&abs(delta.x)<132.&&delta.y>66.&&delta.y<158.)discard;
      if(off(9)&&local.y>519.&&abs(delta.x)>147.)discard;
    }
  }
  if(disabled!=0){
    if((part==2||part==3)&&local.y>1300.&&off(part==2?10:11))discard;
    if((part==4||part==5)&&local.y>819.&&off(part==4?12:13))discard;
    if(part==7&&local.y>390.&&off(14))discard;
  }
  c.a*=opacity;
  if(c.a<.003)discard;
  if(part==1||part==7||part==8){
    float reflection=smoothstep(.38,.88,c.r)*smoothstep(.0,.36,abs(c.r-c.b)+.08);
    float beam=bell((fract((local.x+.51*local.y)*.00088-p_time*.115)-.48)*20.);
    c.rgb+=p_glint*reflection*beam*.36;
  }
  if(wire){
    vec2 grid=local/(part==6?14.:28.);
    vec2 v=abs(fract(grid)-.5)/max(fwidth(grid),vec2(.0001));
    c.rgb=mix(c.rgb,vec3(.22,1.,.97),.72*(1.-smoothstep(.18,1.15,min(v.x,v.y))));
  }
  color=vec4(c.rgb*c.a,c.a);
}`;
