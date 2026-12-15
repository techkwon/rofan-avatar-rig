import {clamp} from './math.js';

const palettes={
  gold:{color:[1,.582,.206],accent:[.432,.561,1.]},
  moon:{color:[.212,.599,1.],accent:[.782,.413,1.]},
  rose:{color:[1.,.283,.464],accent:[.607,.282,1.]}
};

// The same moving source drives the atmosphere, rim, catchlights and bloom.
// x and y are normalized screen coordinates with their origin at top left.
export function stageLight({lamp='auto',light=0,environment=null,radiance=environment?1.2:0},duke,time=0){
  const north=environment?environment.tone<0:duke;
  const name=palettes[lamp]?lamp:north?'moon':'gold';
  const phi=light+.052*Math.sin(.414*time)+.026*Math.sin(.74*time);
  const x=.5+.378*Math.sin(phi-1.114);
  const y=.194-.062*Math.cos(phi+.16)+.007*Math.cos(.518*time);
  return {name,ice:name==='moon',time,power:clamp(radiance,0,2),x,y,...palettes[name]};
}
