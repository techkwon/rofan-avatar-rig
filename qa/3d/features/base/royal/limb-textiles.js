import {gold,argent,cloth,gradient,seam,leaflet,tendril,garland,brocade,braid} from './uniform-textiles.js';

export const gloveDye=duke=>duke?'#2d2733':'#f5e9e6';

// The cuffs, breeches, sleeves and boot shafts share the court's thread palette
// and jacquard weave. Dimensions in cm match the circumference of each pattern.
function band(g,y,w,ht,thread){
  g.save();g.translate(0,y);g.rotate(-Math.PI/2);
  braid(g,0,w,ht,thread);
  g.restore();
}

function cuffs(mesh,duke,thread){
  const w=27,h=8.3,g=cloth(mesh,'arm-cuff',1024,320,w,h);
  const dyes=duke?['#1d1926','#322a38','#171622','#2b2231','#211c29']:
    ['#171936','#25265c','#151a38','#2a2957','#171936'];
  brocade(g,w,h,dyes,thread);
  for(const y of [.43,h-.43])band(g,y,w,.55,thread);
  for(const y of [.91,h-.91])band(g,y,w,.092,thread);
  for(const cx of [w*.627,w*.127]){
    // The central stone and its raised bezel are set over this embroidery.
    for(const x of [-1,1])for(const y of [-1,1]){
      g.save();g.translate(cx,h*.5);g.scale(x,y);
      g.translate(.8,0);
      g.rotate(1.2);
      tendril(g,thread,0,0,.53,.64);
      g.restore();
      leaflet(g,thread,cx+.65*x,h*.5-1.11*y,y>0?.32*x:Math.PI-.32*x,1.66,.88);
    }
  }
  for(let i=0;i<2;i++){
    const x=w*(.377+.5*i);
    for(const sign of [-1,1]){
      g.save();g.translate(x,h/2);g.scale(sign,1);
      leaflet(g,thread,0,0,.28,2.15,.68);
      leaflet(g,thread,0,0,Math.PI-.28,2.15,.68);
      g.restore();
    }
  }
}

function sleeve(mesh,duke,thread){
  const w=32,h=57,g=cloth(mesh,'arm-satin',576,1024,w,h);
  const base=duke?['#1e1a24','#28222e','#17141d','#2c2734','#1e1a24']:
    ['#e4d5d8','#fff7ea','#e4d6d9','#fdefe9','#e4d5d8'];
  brocade(g,w,h,base,thread);
  // An ornamental side seam follows the arm from shoulder to wrist guard.
  const x=w*.73;
  braid(g,x,h,.21,thread);braid(g,x+.4,h,.083,thread);
  for(const [y,s] of [[55,.94],[48.7,.78],[43.5,.77],[38.3,.68]]){
    tendril(g,thread,x-.65,y,-s,s);
  }
  if(!duke){
    garland(g,thread,x-.9,30.2,.76,5);
    for(const x1 of [x-2.4,x+2.5])leaflet(g,thread,x1,15,.24,4,1.54);
  }
  for(const y of [5.7,6.05,6.27])band(g,y,w,.085,thread);
  seam(g,6,0,6,h,.1,duke?'#100d1d':'#ad98a4');
}

// Three narrow darts run from the metacarpals to the wrist. Emboss on the
// dorsal UV panel so each stitch bends with the hand and stays flush.
function glove(mesh,duke){
  const g=cloth(mesh,'arm-glove',512,256,17.6,5);
  g.fillStyle=gloveDye(duke);
  g.fillRect(0,0,17.6,5);
  for(let i=-1;i<=1;i++){
    g.save();g.translate(4.4,.55+Math.abs(i)*.21);
    const end=3.82-Math.abs(i)*.24;
    function emboss(dx,width,color){
      g.beginPath();g.moveTo(i*1.94+dx,0);
      g.quadraticCurveTo(i*1.51+dx,end*.55,i*1.08+dx,end);
      g.strokeStyle=color;g.lineWidth=width;g.stroke();
    }
    emboss(0,.142,duke?'#211b2966':'#aa84832b');
    emboss(-.033,.054,duke?'#1b131e':'#b49c9c');
    emboss(.018,.07,duke?'#524755':'#fff8f4');
    emboss(.066,.024,duke?'#201624':'#cab3b5');
    g.setLineDash([.073,.09]);
    seam(g,i*1.94+.021,0,i*1.08+.021,end,.027,duke?'#8c7f8c':'#d4bebe');
    g.restore();
  }
}

function breeches(mesh,duke,thread){
  const w=41,h=65,g=cloth(mesh,'arm-breeches',640,1024,w,h);
  const base=duke?['#1b1822','#292431','#201b27','#2f2733','#1b1822']:
    ['#d9c9ce','#f3e2df','#fcf1e9','#ece1de','#d9c9ce'];
  g.fillStyle=gradient(g,0,0,w,0,base);g.fillRect(0,0,w,h);
  const side=w*.728;
  for(const x of [w*.24,side]){
    seam(g,x,0,x,h,.24,'#25122836');
    seam(g,x+.13,0,x+.13,h,.063,'#fffbea59');
  }
  if(!duke){
    braid(g,side,h,.29,thread);
    braid(g,side+.48,h,.125,thread);
    garland(g,thread,side-1.64,57.66,.75,12);
  }
  // Centre press, continuing onto the back panel.
  for(const x of [.3,w*.5,w]){
    seam(g,x,0,x,h,.21,'#14091914');
    seam(g,x+.21,0,x+.21,h,.064,'#ffede728');
  }
}

function shaft(mesh,duke,thread){
  const w=31,h=44,g=cloth(mesh,'arm-shaft',768,1024,w,h);
  const base=duke?['#1c1823','#302837','#19151e','#2b2530','#1c1823']:
    ['#241c23','#3e3032','#271e24','#382c2e','#241c23'];
  g.fillStyle=gradient(g,0,0,w,0,base);g.fillRect(0,0,w,h);
  const x=w*.5;
  for(const s of [-1,1]){
    const seamX=x+s*w*.247;
    seam(g,seamX,0,seamX,h,.38,'#0a031077');
    seam(g,seamX-.16,0,seamX-.16,h,.086,'#f7ddce60');
    seam(g,x+s*14.8,0,x+s*14.8,h,.36,'#ffdbca2a');
    // Back gusset stitches.
    g.setLineDash([.21,.21]);
    seam(g,seamX+.33,0,seamX+.33,h,.073,'#fff0d756');
    g.setLineDash([]);
    for(const [y,scale] of [[12,.86],[8.1,.72],[5,.53]]){
      g.save();g.translate(x+s*.34,y);g.scale(s,1);
      g.rotate(.57);tendril(g,thread,0,0,scale,scale*1.18);
      g.restore();
    }
    leaflet(g,thread,x+s*.3,12,.29*s,5.2,.88);
    leaflet(g,thread,x+s*.15,8.1,1.1*s,4.4,1.2);
    if(duke){
      g.save();g.translate(x,h-1.8);g.scale(.63*s,.65);
      tendril(g,thread,0,0,.85,.99);g.restore();
    }
  }
  braid(g,x,h,duke?.075:.225,thread);
  for(const y of [.57,1.13])band(g,y,w,y<1?.59:.085,thread);
}

export function limbTextiles(mesh,duke){
  const thread=duke?argent:gold;
  sleeve(mesh,duke,thread);
  cuffs(mesh,duke,thread);
  glove(mesh,duke);
  breeches(mesh,duke,thread);
  shaft(mesh,duke,thread);
}
