// Patterns are painted once onto the unfolded tailor's pieces. Coordinates
// here are in centimetres, with y down the weave and x around the cylinder.
import {embroidery} from './texture.js';
const tau=Math.PI*2;
const gold=['#81502c','#c78d42','#ffe4a0','#ad6929','#f6c379','#fff0c4'];
const argent=['#60535d','#a9969f','#f5ebdf','#86727c','#dfced3','#fff8f1'];

function cloth(mesh,name,w,h,width,height){
  const g=embroidery(w,h,width,height);
  mesh.texture(name,g.canvas);
  return g;
}
function gradient(g,x,y,x1,y1,colors){
  const paint=g.createLinearGradient(x,y,x1,y1);
  colors.forEach((c,i)=>paint.addColorStop(i/(colors.length-1),c));
  return paint;
}
function seam(g,x,y,dx,dy,width,color){
  g.beginPath();g.moveTo(x,y);g.lineTo(dx,dy);
  g.lineWidth=width;g.strokeStyle=color;g.stroke();
}

// Convex side and concave side of a curled acanthus leaflet. The asymmetric
// bevel is visible at close range even on panels that have no raised piping.
function leaflet(g,thread,x,y,a,length,breadth){
  g.save();g.translate(x,y);g.rotate(a);g.scale(breadth,length);
  g.beginPath();g.moveTo(0,0);
  g.bezierCurveTo(-.9,-.46,-.68,-.82,.28,-1.03);
  g.bezierCurveTo(-.11,-.72,.8,-.53,.31,-.27);
  g.bezierCurveTo(.27,-.39,.14,-.37,.11,-.35);
  g.quadraticCurveTo(.18,-.16,0,0);
  g.fillStyle=gradient(g,-.52,-.61,.55,-.49,thread);g.fill();
  g.lineWidth=.022;g.strokeStyle=thread[0];g.stroke();
  g.beginPath();g.moveTo(.02,-.05);g.quadraticCurveTo(-.28,-.55,.16,-.91);
  g.strokeStyle=thread[5];g.lineWidth=.044;g.stroke();
  g.restore();
}
function tendril(g,thread,x,y,sx,sy){
  g.save();g.translate(x,y);g.scale(sx,sy);
  g.beginPath();g.moveTo(0,0);
  g.bezierCurveTo(1.2,-2.2,-1.45,-3.12,.04,-5.24);
  g.bezierCurveTo(1.47,-7.1,3.43,-5.12,2.18,-4.38);
  g.bezierCurveTo(1.68,-4.08,1.26,-4.61,1.65,-4.93);
  g.strokeStyle=thread[0];g.lineWidth=.24;g.stroke();
  g.strokeStyle=thread[4];g.lineWidth=.14;g.stroke();
  g.strokeStyle=thread[5];g.lineWidth=.045;g.stroke();
  leaflet(g,thread,.15,-.5,1.06,2.42,1.04);
  leaflet(g,thread,.38,-.93,.57,2.13,.98);
  leaflet(g,thread,.2,-1.47,-.94,2.2,1.16);
  leaflet(g,thread,-.24,-2.62,-1.21,2.3,.84);
  leaflet(g,thread,-.42,-3.14,-.63,1.89,1.1);
  leaflet(g,thread,-.24,-3.76,.6,1.35,.91);
  leaflet(g,thread,.12,-5.44,.55,2.06,.86);
  leaflet(g,thread,1.03,-5.85,1.41,1.68,.65);
  g.beginPath();g.arc(1.65,-4.92,.206,0,tau);
  g.fillStyle=thread[2];g.fill();
  g.restore();
}
function garland(g,thread,x,y,scale,rows){
  for(let n=0;n<rows;n++)tendril(g,thread,x,y-6.4*n*scale,scale,scale);
}
function brocade(g,width,height,colors,thread){
  g.fillStyle=gradient(g,0,height*.15,width,height*.22,colors);
  g.fillRect(0,0,width,height);
  g.save();
  g.globalAlpha=.074;
  for(let y=-5;y<height+7;y+=6.8)for(let x=0;x<width+6;x+=6.5){
    for(const s of [-1,1]){
      g.save();g.translate(x,y);
      g.scale(.85*s,.6);
      g.beginPath();g.moveTo(0,0);g.bezierCurveTo(0,1.65,3,1.5,3,4);
      g.bezierCurveTo(3,6.4,.43,6.36,.68,4.21);
      g.quadraticCurveTo(.88,3.3,1.75,3.8);
      g.strokeStyle=thread[4];g.lineWidth=.135;g.stroke();
      g.restore();
    }
  }
  g.restore();
  // A subtle satin twill with a broad enough pitch to survive mipmapping.
  for(let k=-height;k<width;k+=.165){
    seam(g,k,0,k+height,height,.05,'#ffffff0b');
    seam(g,k+.065,0,k+.065+height,height,.045,'#2e192509');
  }
}
function braid(g,x,h,width,thread){
  g.fillStyle=gradient(g,x-width/2,0,x+width/2,0,thread);
  g.fillRect(x-width*.5,0,width,h);
  if(width>.18){
    for(let n=.04;n<h;n+=.22){
      seam(g,x-width*.44,n,x,n+.14,.054,thread[0]);
      seam(g,x+width*.44,n,x,n+.14,.048,thread[2]);
    }
  }
}
function bodyCloth(mesh,duke,thread){
  const width=16*tau,height=67;
  const g=cloth(mesh,'royal-jacquard',2048,1536,width,height);
  const light=duke?'#302935':'#fff9ef',mid=duke?'#24202b':'#f5e7e1',dark=duke?'#16131e':'#dfced1';
  brocade(g,width,height,[mid,dark,mid,dark,light,mid,light,dark,mid,dark,mid],thread);
  g.translate(width/2,0);
  g.fillStyle=duke?'#12101a':'#22213f';g.fillRect(-.6,0,1.2,height);
  braid(g,0,height,duke?.37:.14,thread);
  for(const sign of [-1,1]){
    g.save();g.scale(sign,1);
    // Front panels and the long narrow edge of each coattail.
    const x=duke?8.1:3.85;
    const s=duke?.97:.95;
    if(!duke){
      g.fillStyle=gradient(g,8,0,11.1,0,['#795334','#d39b51','#202344','#29274a','#201d36','#e8b96d']);
      g.fillRect(8.4,0,2.5,height);
      garland(g,thread,9.61,66,.32,29);
    }
    for(const dx of duke?[.38,4.9,11.42]:[.59,8.38,10.98]){
      seam(g,dx+.05,0,dx+.05,height,.47,'#21132354');
      braid(g,dx,height,dx<10?.275:.153,thread);
    }
    garland(g,thread,x,40.1,s,6);
    garland(g,thread,x,65.5,s,4);
    if(duke){
      // Paired velvet revers beneath the crimson ribbon and silver chains.
      g.save();g.translate(.37,3.72);g.rotate(Math.PI/2+.58);
      g.fillStyle=gradient(g,-1,0,1,0,['#43323a','#191222','#241d2a','#100e19']);
      g.fillRect(-1,-13.4,2,13.4);
      garland(g,thread,0,-.2,.36,6);
      for(const edge of [-.96,.96]){
        seam(g,edge,0,edge,-13.4,.27,thread[1]);
        seam(g,edge+.04,0,edge+.04,-13.4,.09,thread[5]);
      }
      g.restore();
      // Pointed, embroidered buttonholes under the four silver buttons.
      if(sign>0)for(const [px,py] of [[1.83,15.95],[2.06,22.4],[2.3,28.85],[2.43,35.3]]){
        for(const d of [-1,1]){
          seam(g,px,py+d*.37,px+1.32,py,.14,thread[1]);
          seam(g,px,py+d*.37,px-1.29,py,.11,thread[2]);
        }
      }
    }
    // Tapered vertical back darts repeat the seam rhythm from the front.
    for(const dx of [16,25.13,35.3,43.65]){
      seam(g,dx,0,dx,height,.33,'#110e2040');
      seam(g,dx+.12,0,dx+.12,height,.09,'#fbefe052');
      seam(g,dx-.23,0,dx-.23,height,.049,'#150d2270');
    }
    garland(g,thread,41.12,66,.68,4);
    garland(g,thread,47.35,21,.91,3);
    g.restore();
  }
  const shade=gradient(g,0,0,0,43,['#24112172','#26102a51','#1c101200','#29152100','#160b130d','#22122400','#29131d00','#180e1922']);
  g.fillStyle=shade;g.fillRect(-width/2,0,width,43);
  const bottom=gradient(g,0,43,0,49,['#1c121d6a','#20141520','#24142400']);
  g.fillStyle=bottom;g.fillRect(-width/2,43,width,6);
}
function highCollar(mesh,duke,thread){
  const w=39,h=7;
  const g=cloth(mesh,'royal-standing',1024,256,w,h);
  const color=duke?'#211d28':'#201e43';
  brocade(g,w,h,[color,duke?'#0f0e19':'#11152f',color],thread);
  for(const s of [-1,1]){
    g.save();if(s<0){g.translate(w,0);g.scale(-1,1)}
    braid(g,.29,h,.52,thread);braid(g,.79,h,.12,thread);
    g.save();g.translate(1.06,h-1.21);g.rotate(1.27);
    tendril(g,thread,0,0,.53,.96);
    g.restore();
    // Fine ground embroidery shows through the raised metal laurel.
    leaflet(g,thread,1.25,h-1.42,.35,2.07,.92);
    leaflet(g,thread,3.3,h-1.74,1.44,2.55,1.1);
    for(let i=0;i<3;i++)tendril(g,thread,8.94+i*4.18,h-.77,.78,.755);
    g.restore();
  }
  for(const y of [.29,6.72]){
    g.save();g.translate(0,y);g.rotate(-Math.PI/2);braid(g,0,w,.38,thread);g.restore();
  }
}
function sash(mesh,duke,thread){
  const w=16,h=4;
  const g=cloth(mesh,'royal-sash',512,160,w,h);
  if(duke){
    brocade(g,w,h,['#450c1e','#8d162d','#500e23','#75142e','#441022'],thread);
  }else{
    brocade(g,w,h,['#232044','#242147','#131332'],thread);
    g.save();g.translate(.25,2);g.rotate(Math.PI/2);
    garland(g,thread,0,0,.61,4);
    g.restore();
  }
  for(const y of [.16,3.82])seam(g,0,y,w,y,.16,thread[2]);
}
function leather(mesh,duke,thread){
  const w=72,h=4;
  const g=cloth(mesh,'royal-leather',1024,80,w,h);
  const light=duke?'#36303c':'#323259',dark=duke?'#15131f':'#15152f';
  g.fillStyle=gradient(g,0,0,0,h,[dark,light,dark,light,dark]);
  g.fillRect(0,0,w,h);
  for(const y of [.32,h-.32]){
    seam(g,0,y+.036,w,y+.036,.205,'#0b081985');
    g.setLineDash([.26,.104]);
    seam(g,0,y,w,y,.071,thread[1]);
    g.setLineDash([]);
  }
  g.globalAlpha=.21;
  for(let i=0;i<18;i++){
    const x=(i+.5)*4;
    for(const s of [-1,1]){
      seam(g,x-1.88,2,x,2+s*1.28,.056,thread[3]);
      seam(g,x+1.88,2,x,2+s*1.28,.056,thread[3]);
      leaflet(g,thread,x,2,1.06*s,1.18,.48);
    }
  }
  g.globalAlpha=1;
}
function jabotLace(mesh){
  const w=16,h=11;
  const g=cloth(mesh,'royal-lace',768,512,w,h);
  brocade(g,w,h,['#f2e5e7','#fffef7','#fff8f1','#f4e8e7','#fffdf7'],gold);
  // Woven floral sprigs, with the sheen kept much softer than the placket.
  g.globalAlpha=.19;
  for(let n=0;n<6;n++)garland(g,argent,1.2+n*2.74,9.24,.46,3);
  g.globalAlpha=.61;
  for(let i=0;i<12;i++){
    const x=(i+.5)*w/12;
    g.beginPath();g.ellipse(x,h-.49,.69,.44,0,0,tau);
    g.lineWidth=.098;g.strokeStyle='#c7ada8';g.stroke();
    g.lineWidth=.051;g.strokeStyle='#fffaf6';g.stroke();
    for(const side of [-1,1]){
      g.beginPath();g.ellipse(x+.17*side,h-1.13,.155,.474,.52*side,0,tau);
      g.lineWidth=.068;g.strokeStyle='#c4afac';g.stroke();
    }
    for(let k=-2;k<=2;k++){
      const a=k*.58;
      g.beginPath();g.arc(x+.69*Math.sin(a),h-.61-.72*Math.cos(a),.079,0,tau);
      g.fillStyle='#fffaf2';g.fill();
      g.strokeStyle='#af949d';g.lineWidth=.034;g.stroke();
    }
  }
  seam(g,0,h-.35,w,h-.35,.072,'#a99da2');
  seam(g,0,h-.29,w,h-.29,.08,'#ffffff');
  g.globalAlpha=1;
}
export function cutCloth(mesh,duke){
  const thread=duke?argent:gold;
  bodyCloth(mesh,duke,thread);
  highCollar(mesh,duke,thread);
  sash(mesh,duke,thread);
  leather(mesh,duke,thread);
  if(!duke)jabotLace(mesh);
}

// The same thread, weave and leaf pattern continue down the sleeves.
export {gold,argent,cloth,gradient,seam,leaflet,tendril,garland,brocade,braid};
