// Run from regalia after generating the score and the mono dialogue stem.
// Keep the orchestra full around the introductions and leave room for speech.
import {execFileSync} from 'node:child_process';
import {cue,actLength,period} from '../../public/performance.js';
import {scenes} from '../../public/choreography.js';

const sections=['prince','duke'].map((character,i)=>{
  const start=i*actLength-cue(i*actLength).sceneTime;
  const duration=scenes[character][0].lines.reduce((t,line)=>t+line.duration,0);
  const ramp=(t,d)=>'clip((t-'+t.toFixed(3)+')/'+d+',0,1)';
  return '('+ramp(start-.75,.86)+'-'+ramp(start+duration-.25,1.05)+')';
});
const score="[0:a]volume='0.82-0.62*("+sections.join('+')+")':eval=frame[music]";
const speech='[1:a]pan=stereo|c0=c0|c1=c0,volume=0.76[lines]';
const master='[music][lines]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.85:level=0:latency=1,atrim=end='+period+'[out]';
execFileSync('ffmpeg',['-v','error','-y','-i','deliverables/Reverie-Waltz.wav',
  '-i','qa/3d/dialogue.wav','-filter_complex',[score,speech,master].join(';'),
  '-map','[out]','-ar','48000','-c:a','pcm_s24le','qa/3d/scored.wav'],{stdio:'inherit'});
