// A demonstration of the articulated rig. Each cue runs on the same clock
// as the pose solver so slow motion, stepping and pausing remain in sync.
const score=[
 // Seconds, gesture, expression, camera
 [4.66,10,1,0], [2.18,0,9,2], [4.44,3,2,1], [5.04,9,8,0],
 [6.87,6,1,0], [2.98,1,5,2],
 [4.6,8,8,0], [3.02,1,10,2], [4.72,11,4,1], [3.36,5,0,0],
 [2.43,7,6,0], [4.65,2,11,2], [4.38,4,1,0]
];
const duration=score.reduce((s,[d])=>s+d,0);
export function motionReel(start,play) {
 const button=document.querySelector('#reel');
 let begin=null,prior=-1;
 function signal(on){
   button.setAttribute('aria-pressed',String(on));
   button.querySelector('span').textContent=on?'시연 정지':'모션 시연';
 }
 function launch(){
   if(begin!==null){start(false);return}
   const time=start(true);
   if(!Number.isFinite(time))return;
   begin=time;prior=-1;signal(true);
 }
 button.onclick=launch;
 return {
   get active(){return begin!==null},
   launch,
   stop(){if(begin===null)return;begin=null;signal(false)},
   advance(time){
     if(begin===null)return;
     let t=(time-begin)%duration,index=0;
     while(index+1<score.length&&t>=score[index][0])t-=score[index++][0];
     if(index===prior)return;
     prior=index;
     const [,motion,emotion,zoom]=score[index];
     play({character:index<6?'prince':'duke',motion,emotion,zoom,offset:t});
   }
 };
}
