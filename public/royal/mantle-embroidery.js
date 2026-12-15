// Vector embroidery painted once at load time. The metallic thread uses several
// overlaid stitch weights so the thinner detail survives reduction into mipmaps.
import {tau} from './math.js';
import {embroidery} from './texture.js';
const gold=['#75502e','#bd8242','#ebbd75','#fff0be','#ffd489','#b4804e'];
const silver=['#554652','#95838f','#cec1bc','#fff5ee','#d4c5c8','#918592'];
const ink=duke=>duke?'#211b27':'#11194a';
function place(c,x,y,sx,sy,r,paint){
  c.save();c.translate(x,y);c.rotate(r);c.scale(sx,sy);
  paint();
  c.restore();
}
function stripe(c,a,b,colors,vertical=false){
  const g=vertical?c.createLinearGradient(0,a,0,b):c.createLinearGradient(a,0,b,0);
  colors.forEach((color,k)=>g.addColorStop(k/(colors.length-1),color));
  return g;
}
function stroke(c,d,color,w){
  c.strokeStyle=color;c.lineWidth=w;c.stroke(new Path2D(d));
}
function fill(c,d,color){
  c.fillStyle=color;c.fill(new Path2D(d));
}
function pip(c,x,y,r,color){
  c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=color;c.fill();
}
function cord(c,d,m,w){
  stroke(c,d,m[0],w+2);
  stroke(c,d,m[2],w);
  stroke(c,d,m[4],w*.4);
}
function faceted(c,m,duke,x,y,r){
  const line='M0 -1 L.72 0 0 1 -.72 0Z';
  place(c,x,y,r,r,0,()=>{
    fill(c,line,duke?'#750c25':'#0c2476');
    fill(c,'M0 -1L-.13 .18L-.72 0Z',duke?'#ef6384':'#a6dafe');
    fill(c,'M0 -1L-.13 .18L.72 0Z',duke?'#4d1024':'#192768');
    fill(c,'M-.13 .18L.72 0L0 1Z',duke?'#e62948':'#3764f9');
    stroke(c,line,m[5],.14);
    stroke(c,line,m[3],.058);
    pip(c,-.21,-.3,.089,'#fff8ed');
  });
}
function leaf(c,m,x,y,r=0,s=1,side=1){
  place(c,x,y,side*s,s,r,()=>{
    const d='M0 0 C-1 -14 -20 -16 -12 -34 Q-11 -27 -6 -27 C-4 -43 9 -43 10 -60 Q17 -50 13 -40 Q19 -41 21 -47 C25 -31 15 -26 12 -24 Q17 -23 22 -26 C20 -17 4 -17 0 0Z';
    fill(c,d,stripe(c,-14,22,m));stroke(c,d,m[1],1);
    stroke(c,'M0 0Q-2 -16 7 -38L10 -52M1 -14L-6 -26M4 -27L15 -32',m[0],1.55);
    stroke(c,'M-1 -3Q-3 -17 5 -39M-1 -15L-7 -25M6 -31L15 -35',m[3],.83);
  });
}
function vine(c,m){
  cord(c,'M0 0C-43 -65 50 -84 19 -136 Q4 -164 0 -186',m,4.4);
  cord(c,'M-9 -40C-4 -66 -46 -64 -39 -93C-35 -108 -19 -101 -22 -91Q-25 -86 -29 -90',m,2.5);
  cord(c,'M20 -97 Q27 -111 46 -125M12 -139Q-9 -165 -23 -146Q-30 -132 -20 -131',m,2.1);
  leaf(c,m,-8,-29,-.28,.84,-1);
  leaf(c,m,-5,-42,.78,.9,1);
  leaf(c,m,12,-87,-.58,.72,-1);
  leaf(c,m,23,-121,.26,.82,1);
  leaf(c,m,0,-147,-.48,.72,-1);
  leaf(c,m,-27,-60,-.78,.47,-1);
  for(const [x,y] of [[-29,-92],[-19,-133],[35,-164],[37,-122]]){
    pip(c,x,y,3.9,m[1]);pip(c,x-1,y-1,2.2,m[3]);
  }
}
function flourish(c,m){
  cord(c,'M0 0 Q28 -172 115 -177 C226 -184 199 -60 132 -80 C83 -94 122 -153 144 -126 Q151 -114 143 -111',m,7);
  cord(c,'M18 -45 Q132 -12 166 -55 C176 -66 205 -52 201 -33 Q195 -21 184 -28',m,4);
  cord(c,'M4 -39C14 -167 29 -204 76 -257C105 -294 79 -365 43 -341Q23 -327 41 -316',m,4.4);
  leaf(c,m,2,-10,.89,1.64);
  leaf(c,m,32,-96,.86,1.2);
  leaf(c,m,46,-128,-.19,1.53,-1);
  leaf(c,m,97,-173,.38,1.42);
  leaf(c,m,137,-176,.79,1.65);
  leaf(c,m,178,-150,1.34,1.29);
  leaf(c,m,74,-251,.43,1.54);
  leaf(c,m,83,-283,-.22,1.75,-1);
  leaf(c,m,93,-207,.99,.91);
  leaf(c,m,125,-35,1.23,1.2);
  leaf(c,m,165,-42,.82,.73);
}
function fleurs(c,m,s=1){
  const d='M0 -85 C25 -44 21 -39 9 -14 C-4 15 8 35 22 43 L8 40 L0 70 L-8 40 L-22 43 Q4 22 -9 -14 C-21 -39 -25 -44 0 -85Z';
  place(c,0,0,s,s,0,()=>{
    fill(c,d,stripe(c,-22,23,m));stroke(c,d,m[0],1.3);
    for(const sign of [-1,1])place(c,0,0,sign,1,0,()=>{
      const wing='M9 12 C14 -19 41 -48 61 -27 C78 -12 58 10 48 11 C55 -6 39 -12 27 -1 C11 15 17 33 31 28 C23 44 5 36 9 12Z';
      fill(c,wing,stripe(c,10,65,m));stroke(c,wing,m[0],1.6);
      stroke(c,'M10 12Q41 -40 60 -19',m[3],1.9);
    });
    cord(c,'M-24 14H24M-23 21H23',m,3.3);
  });
}

export function weave(duke){
  const m=duke?silver:gold,c=embroidery(2048,2048);
  c.fillStyle=stripe(c,0,2048,duke?
    ['#342c3c','#191721','#2e2737','#24202c','#30293a','#17161f','#342d3b']:
    ['#303888','#1b205e','#303a84','#252f72','#303985','#151d56','#31378a']);
  c.fillRect(0,0,2048,2048);
  // Tone-on-tone jacquard visible in the lit ridges of the moving velvet.
  c.save();
  c.globalAlpha=duke?.045:.063;
  const damask='M0 -85C0 -48 32 -39 35 -10Q44 -18 54 -8Q25 8 16 39L0 81L-16 39Q-25 8 -54 -8Q-44 -18 -35 -10C-32 -39 0 -48 0 -85Z';
  for(let r=0;r<25;r++)for(let j=0;j<14;j++){
    place(c,76+153*j+76.5*(r%2),89*r,.89,.96,0,()=>{
      stroke(c,damask,m[3],2.1);
      fill(c,'M0 -41L10 -4L0 32L-10 -4Z',m[3]);
      for(const side of [-1,1])place(c,0,0,side,1,0,()=>{
        fill(c,'M10 15Q27 -5 12 -25C35 -11 25 8 10 15Z',m[3]);
      });
    });
  }
  c.restore();
  for(const side of [-1,1])place(c,side===1?0:2048,0,side,1,0,()=>{
    c.fillStyle=ink(duke);c.fillRect(0,0,126,2048);
    c.fillStyle=stripe(c,0,18,m);c.fillRect(0,0,18,2048);
    c.fillStyle=stripe(c,115,130,m);c.fillRect(115,0,15,2048);
    for(let i=0;i<12;i++)place(c,66,172+i*170,.88,.923,0,()=>vine(c,m));
    for(const x of [9,121])for(let y=-8;y<2048;y+=10){
      stroke(c,'M'+(x-4)+' '+(y+5)+'l8 -8',m[0],1.7);
      stroke(c,'M'+(x-4)+' '+(y+7)+'l8 -8',m[3],1.4);
    }
    // Baroque corner embroidery on the outside of each trailing panel.
    place(c,132,1990,1.08,1.14,0,()=>flourish(c,m));
    place(c,133,2006,1.14,.92,Math.PI*.5,()=>flourish(c,m));
    place(c,213,1748,.67,.92,0,()=>fleurs(c,m));
    faceted(c,m,duke,217,1812,23);
  });
  for(const side of [-1,1])place(c,1024,1988,side*1.33,1.24,0,()=>flourish(c,m));
  place(c,1024,1620,1.32,1.58,0,()=>fleurs(c,m));
  cord(c,'M0 1975H2048M0 1987H2048M0 2037H2048',m,7);
  c.fillStyle=ink(duke);c.fillRect(0,1991,2048,41);
  for(let x=0;x<2048;x+=32)place(c,x,2011,1,1,0,()=>{
    stroke(c,'M0 0L16 -14L32 0L16 14Z',m[2],3.1);
    pip(c,16,0,4,m[3]);
  });
  return c.canvas;
}
function crown(c,m,duke){
  for(const side of [-1,1])place(c,0,0,side,1,0,()=>{
    const rim='M-3 67 Q98 68 173 98 L250 -82 Q211 -124 200 -54 Q210 -35 193 -3 Q152 32 145 -18 Q171 -94 117 -122 Q64 -69 101 -27 Q122 6 64 -5 Q20 -24 -3 -97Z';
    fill(c,rim,stripe(c,-3,245,m));stroke(c,rim,m[3],4);
    cord(c,'M0 79 Q101 78 175 112',m,11);
    cord(c,'M0 31 Q109 29 189 60',m,7);
    for(let i=1;i<7;i++)pip(c,25*i,53+26*(i/6)**2,7,m[0]);
    faceted(c,m,duke,120,-64,27);
    faceted(c,m,duke,248,-103,21);
  });
  place(c,0,-98,.92,1.1,0,()=>fleurs(c,m));
  faceted(c,m,duke,0,21,46);
}
function north(c,m){
  for(let i=0;i<8;i++)place(c,0,0,i%2?.72:1,i%2?.78:1,tau*i/8,()=>{
    fill(c,'M0 -300L30 -82L0 -34L-30 -82Z',m[1]);
    fill(c,'M0 -300L0 -34L-30 -82Z',m[3]);
    for(const s of [-1,1])place(c,0,0,s,1,0,()=>{
      cord(c,'M8 -155L51 -227M12 -107L77 -171',m,6);
      pip(c,52,-228,9,m[3]);
    });
  });
}
function solar(c,m){
  for(let i=0;i<24;i++)place(c,0,0,1,i%2?.86:1,tau*i/24,()=>{
    const d=i%2?'M0 -266 Q-37 -238 0 -138 Q24 -174 0 -266Z':'M0 -282 L19 -150 L0 -136 L-19 -150Z';
    fill(c,d,stripe(c,-17,17,m));
  });
  pip(c,0,0,144,m[3]);pip(c,0,0,134,ink(false));pip(c,0,0,126,m[1]);pip(c,0,0,119,ink(false));
  place(c,0,-6,1.6,1.34,0,()=>fleurs(c,m));
}
export function heraldry(duke){
  const c=embroidery(1024,2048),m=duke?silver:gold;
  c.translate(512,873);
  const shield='M0 -391C123 -390 249 -348 307 -273L289 54Q274 288 0 429Q-274 288 -289 54L-307 -273C-249 -348 -123 -390 0 -391Z';
  fill(c,shield,ink(duke));cord(c,shield,m,20);
  place(c,0,0,.922,.936,0,()=>stroke(c,shield,m[2],5.1));
  place(c,0,-5,.81,.94,0,()=>{
    if(duke){north(c,m);faceted(c,m,true,0,0,103)}
    else solar(c,m);
  });
  for(const s of [-1,1])place(c,0,0,s,1,0,()=>{
    cord(c,'M-43 537C245 377 444 168 369 -208Q351 -291 397 -352',m,11);
    for(let i=0;i<10;i++){
      const t=i/10,x=50+324*Math.sin(1.9*t),y=476-776*t;
      leaf(c,m,x,y,1.23-1.28*t,1.78);
      leaf(c,m,x+15,y-36,.61-.99*t,1.17,-1);
    }
    place(c,150,510,.83,.93,Math.PI*.77,()=>flourish(c,m));
    cord(c,'M29 501C81 609 50 727 0 820',m,4);
    faceted(c,m,duke,404,-381,42);
  });
  place(c,0,-503,1.02,1.08,0,()=>crown(c,m,duke));
  faceted(c,m,duke,0,492,62);
  cord(c,'M0 558V855',m,6);
  faceted(c,m,duke,0,714,34);
  place(c,0,864,.57,.93,0,()=>fleurs(c,m));
  return c.canvas;
}
