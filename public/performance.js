import {mix,smooth,tau} from './royal/math.js';

export const period=55;
export const actLength=period/2;
// The recorded clips have 150 ms of lead-in. If a stalled frame skips a
// fresh cue, move the scene clock back to it. Already playing lines keep
// their real-time clock, even when the renderer is late.
export function speechOverrun(previous,elapsed,lines,starting=false){
  let onset=0;
  for(const {duration} of lines){
    const distance=onset-previous;
    if(distance>1e-9||(starting&&onset===0&&Math.abs(distance)<1e-9)){
      const skipped=elapsed-Math.max(0,distance);
      return skipped>.1?skipped:0;
    }
    onset+=duration;
  }
  return 0;
}
export function cue(time){
  const t=time%actLength,duke=time%period>=actLength;
  const character=duke?'duke':'prince';
  const index=t<3.6?0:t<7?1:t<13.7?2:3;
  return {
    character,duke,t,index,step:index+(duke?4:0),
    motion:[1,3,duke?8:6,-1][index],motionTime:t-[0,3.6,7,13.7][index],
    emotion:[0,duke?3:(t>=4.53&&t<5.43?5:1),duke?8:1,0][index],zoom:[1,2,0,0][index],
    scene:index===3?0:-1,sceneTime:t-13.7
  };
}
export function direction(demoTime,progress,scene){
  if(demoTime!=null){
    const {t,duke,index}=cue(demoTime);
    let angle=0;
    const sign=duke?1:-1;
    if(index===0)angle=sign*mix(.804,-.174,smooth(0,3.6,t));
    else if(index===1)angle=sign*mix(-.174,.179,smooth(3.6,7,t));
    else if(index===2)angle=duke?.179+tau*smooth(8.67,13.61,t):mix(-.179,.19,smooth(7,13.61,t));
    if(index<3)return {angle,pitch:.049*Math.sin(t*1.26)};
  }
  return {angle:.245*Math.sin(progress*tau+1.8*Math.max(0,scene))-.081,pitch:.036*Math.cos(progress*tau)};
}
