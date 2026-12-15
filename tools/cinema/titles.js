// Vector titling is composited on the rendered film, never on the model.
import {smooth} from '../../public/royal/math.js';
const ivory='#fff5e2';
const korean='"KoPubWorldBatang","AppleMyungjo","Batang",serif';
const latin='Baskerville,Georgia,serif';
const diamond=(c,x,y,r)=>{
  c.beginPath();c.moveTo(x,y-r);c.lineTo(x+r*.7,y);c.lineTo(x,y+r);c.lineTo(x-r*.7,y);c.closePath();c.fill();
};
function rule(c,x,y,w,tint){
  c.fillStyle=tint;diamond(c,x,y,6.8);
  for(const s of [-1,1]){
    const grad=c.createLinearGradient(x,y,x+s*w,y);
    grad.addColorStop(0,tint);grad.addColorStop(1,tint+'00');
    c.fillStyle=grad;c.fillRect(x+s*13,y-.7,s*(w-13),1.4);
    diamond(c,x+s*19,y,2.9);
  }
}
function type(c,x,y,text,size,space,color,family=korean){
  c.font=size+'px '+family;c.fillStyle=color;
  c.textBaseline='middle';c.textAlign='center';
  const chars=[...text];
  let start=x-(c.measureText(text).width+space*(chars.length-1))/2;
  for(const ch of chars){
    const width=c.measureText(ch).width;
    c.fillText(ch,start+width*.5,y);start+=width+space;
  }
}
function split(c,line,size){
  c.font=size+'px '+korean;
  if(c.measureText(line).width<650)return [line];
  const words=line.split(' ');
  let i=1,error=1e5;
  for(let k=1;k<words.length;k++){
    const first=words.slice(0,k).join(' '),second=words.slice(k).join(' ');
    let distance=Math.abs(c.measureText(first).width-c.measureText(second).width);
    if(/[?.,…]$/.test(first))distance-=83;
    if(distance<error){i=k;error=distance}
  }
  return [words.slice(0,i).join(' '),words.slice(i).join(' ')];
}
export function titles(c,info,crest){
  const {duke,t,text,sceneTitle,local,duration}=info;
  const tint=duke?'#d1e4ff':'#f1d39a';
  const x=duke?1462:458,dir=duke?-1:1;
  const intro=smooth(.1,.76,t)*smooth(3.63,3.07,t);
  const dialogue=smooth(12.91,13.92,t)*smooth(27.3,26.79,t);
  const alpha=Math.max(intro,dialogue);
  c.save();
  c.scale(c.canvas.width/1920,c.canvas.height/1080);
  const vignette=c.createRadialGradient(960,505,285,960,521,1114);
  vignette.addColorStop(.09,'#0c111e00');vignette.addColorStop(.69,'#0c102221');vignette.addColorStop(1,'#070516b8');
  c.fillStyle=vignette;c.fillRect(0,0,1920,1080);
  if(alpha>.001){
    c.globalAlpha=alpha;
    const veil=c.createLinearGradient(duke?1920:0,0,duke?837:1083,0);
    veil.addColorStop(0,'#090819d9');veil.addColorStop(.44,'#0c1024bc');veil.addColorStop(1,'#0b122900');
    c.fillStyle=veil;c.fillRect(0,0,1920,1080);
    c.shadowColor='#050619d1';c.shadowBlur=19;c.shadowOffsetY=4;
    if(intro>.001){
      c.translate(dir*21*(intro-1),0);
      c.drawImage(crest,x-39,290,78,78);
      type(c,x,415,'RÊVERIE',29,11,tint,latin);
      rule(c,x,466,218,tint);
      type(c,x,548,duke?'북부대공':'황태자',40,7,tint);
      type(c,x,650,duke?'카시안':'카이엘',113,8,ivory);
      type(c,x,769,duke?'CASSIAN':'KAEL',28,12,tint,latin);
    }else if(text){
      type(c,x,387,sceneTitle,29,3.5,tint);
      rule(c,x,438,242,tint);
      const vis=smooth(.01,.41,local)*smooth(duration,duration-.38,local);
      type(c,x,710,duke?'카시안':'카이엘',28,8,tint);
      c.globalAlpha=alpha*vis;
      const lines=split(c,text,51);
      for(let i=0;i<lines.length;i++){
        type(c,x,557+(i-(lines.length-1)*.5)*79+(1-vis)*13,lines[i],51,.31,ivory);
      }
    }
  }
  c.globalAlpha=1;
  const edge=1-smooth(.0,.66,t)*smooth(27.49,26.8,t);
  if(edge>0){c.fillStyle='rgba(8,9,22,'+edge+')';c.fillRect(0,0,1920,1080)}
  c.restore();
}
